export async function getLocationProductStock(client, productId, locationId) {
  const { rows } = await client.query(
    `SELECT COALESCE(SUM(quantity), 0)::int AS total_qty,
            COALESCE(SUM(reserved_qty), 0)::int AS reserved_qty,
            COALESCE(SUM(CASE WHEN status = 'AVAILABLE' THEN quantity - reserved_qty ELSE 0 END), 0)::int AS available_qty
     FROM inventory_batches
     WHERE product_id = $1 AND location_id = $2`,
    [productId, locationId]
  );
  return rows[0];
}

export async function recordStockInward(
  client,
  {
    productId,
    locationId,
    batchNumber,
    mfgDate,
    expiryDate,
    quantity,
    sourceType,
    sourceReference,
    unitCost = 0,
    status = 'AVAILABLE',
    movementType = 'GRN',
    referenceType = 'GRN',
    referenceCode,
    remarks,
    performedBy,
  }
) {
  if (!quantity || quantity <= 0) {
    throw Object.assign(new Error('Inward quantity must be greater than zero.'), { statusCode: 400 });
  }

  const existing = await client.query(
    `SELECT id, quantity FROM inventory_batches
     WHERE batch_number = $1 AND product_id = $2 AND location_id = $3 AND status = $4`,
    [batchNumber, productId, locationId, status]
  );

  let batchId;
  if (existing.rows.length > 0) {
    batchId = existing.rows[0].id;
    await client.query(
      `UPDATE inventory_batches SET quantity = quantity + $1 WHERE id = $2`,
      [quantity, batchId]
    );
  } else {
    const inserted = await client.query(
      `INSERT INTO inventory_batches
        (batch_number, product_id, location_id, mfg_date, expiry_date, source_type, source_reference, unit_cost, quantity, reserved_qty, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 0, $10)
       RETURNING id`,
      [batchNumber, productId, locationId, mfgDate, expiryDate, sourceType, sourceReference || null, unitCost, quantity, status]
    );
    batchId = inserted.rows[0].id;
  }

  const balance = await getLocationProductStock(client, productId, locationId);

  await client.query(
    `INSERT INTO inventory_ledger
      (product_id, batch_id, batch_number, location_id, movement_type, quantity_change, balance_after, reference_type, reference_code, remarks, performed_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [
      productId,
      batchId,
      batchNumber,
      locationId,
      movementType,
      quantity,
      balance.total_qty,
      referenceType,
      referenceCode || sourceReference || null,
      remarks || `Stock inward via ${movementType}`,
      performedBy || 'System',
    ]
  );

  return { batchId, balance };
}

/**
 * FEFO (First Expiry First Out) stock allocation.
 * Selects non-expired AVAILABLE batches ordered by earliest expiry_date ASC.
 */
export async function allocateFefoStock(
  client,
  { productId, locationId, requiredQty, referenceCode, performedBy, reserveOnly = true }
) {
  if (!requiredQty || requiredQty <= 0) {
    throw Object.assign(new Error('Required quantity must be positive.'), { statusCode: 400 });
  }

  const { rows: batches } = await client.query(
    `SELECT id, batch_number, mfg_date, expiry_date, quantity, reserved_qty, unit_cost
     FROM inventory_batches
     WHERE product_id = $1
       AND location_id = $2
       AND status = 'AVAILABLE'
       AND expiry_date >= CURRENT_DATE
       AND (quantity - reserved_qty) > 0
     ORDER BY expiry_date ASC, id ASC
     FOR UPDATE`,
    [productId, locationId]
  );

  let remaining = requiredQty;
  const allocations = [];

  for (const batch of batches) {
    if (remaining <= 0) break;
    const freeQty = batch.quantity - batch.reserved_qty;
    const takeQty = Math.min(freeQty, remaining);
    if (takeQty <= 0) continue;

    if (reserveOnly) {
      await client.query(
        `UPDATE inventory_batches SET reserved_qty = reserved_qty + $1 WHERE id = $2`,
        [takeQty, batch.id]
      );
    }

    allocations.push({
      batchId: batch.id,
      batchNumber: batch.batch_number,
      mfgDate: batch.mfg_date,
      expiryDate: batch.expiry_date,
      qty: takeQty,
      unitCost: Number(batch.unit_cost),
    });

    remaining -= takeQty;
  }

  if (remaining > 0) {
    throw Object.assign(
      new Error(
        `Insufficient non-expired available stock at location ID ${locationId} for product ID ${productId}. Short by ${remaining} units.`
      ),
      { statusCode: 400 }
    );
  }

  if (reserveOnly) {
    const balance = await getLocationProductStock(client, productId, locationId);
    await client.query(
      `INSERT INTO inventory_ledger
        (product_id, batch_id, batch_number, location_id, movement_type, quantity_change, balance_after, reference_type, reference_code, remarks, performed_by)
       VALUES ($1, $2, $3, $4, 'RESERVATION', 0, $5, 'SALES_ORDER', $6, $7, $8)`,
      [
        productId,
        allocations[0]?.batchId || null,
        allocations.map((a) => `${a.batchNumber}(${a.qty})`).join(', '),
        locationId,
        balance.total_qty,
        referenceCode || null,
        `FEFO reserved ${requiredQty} units across ${allocations.length} batch(es)`,
        performedBy || 'System',
      ]
    );
  }

  return allocations;
}

export async function deductFefoDispatchedStock(
  client,
  {
    allocations,
    productId,
    locationId,
    movementType = 'DISPATCH',
    referenceType = 'DISPATCH',
    referenceCode,
    remarks,
    performedBy,
    fromReserved = true,
  }
) {
  for (const alloc of allocations) {
    const { rows } = await client.query(
      `SELECT id, quantity, reserved_qty FROM inventory_batches WHERE id = $1 FOR UPDATE`,
      [alloc.batchId]
    );
    if (rows.length === 0) {
      throw Object.assign(new Error(`Batch ${alloc.batchNumber} not found.`), { statusCode: 404 });
    }
    const batch = rows[0];
    if (batch.quantity < alloc.qty) {
      throw Object.assign(
        new Error(`Insufficient batch quantity in ${alloc.batchNumber}.`),
        { statusCode: 400 }
      );
    }

    const newReserved = fromReserved
      ? Math.max(0, batch.reserved_qty - alloc.qty)
      : batch.reserved_qty;

    await client.query(
      `UPDATE inventory_batches
       SET quantity = quantity - $1, reserved_qty = $2
       WHERE id = $3`,
      [alloc.qty, newReserved, alloc.batchId]
    );

    const balance = await getLocationProductStock(client, productId, locationId);

    await client.query(
      `INSERT INTO inventory_ledger
        (product_id, batch_id, batch_number, location_id, movement_type, quantity_change, balance_after, reference_type, reference_code, remarks, performed_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        productId,
        alloc.batchId,
        alloc.batchNumber,
        locationId,
        movementType,
        -alloc.qty,
        balance.total_qty,
        referenceType,
        referenceCode || null,
        remarks || `FEFO ${movementType} of ${alloc.qty} units`,
        performedBy || 'System',
      ]
    );
  }
}

export async function adjustBatchStock(
  client,
  { batchId, deltaQty, newStatus, movementType = 'ADJUSTMENT', referenceType = 'ADJUSTMENT', referenceCode, remarks, performedBy }
) {
  const { rows } = await client.query(
    `SELECT * FROM inventory_batches WHERE id = $1 FOR UPDATE`,
    [batchId]
  );
  if (rows.length === 0) {
    throw Object.assign(new Error('Batch not found.'), { statusCode: 404 });
  }
  const batch = rows[0];
  const updatedQty = batch.quantity + Number(deltaQty || 0);
  if (updatedQty < batch.reserved_qty) {
    throw Object.assign(
      new Error(`Cannot reduce stock below reserved quantity (${batch.reserved_qty}).`),
      { statusCode: 400 }
    );
  }

  const targetStatus = newStatus || batch.status;
  await client.query(
    `UPDATE inventory_batches SET quantity = $1, status = $2 WHERE id = $3`,
    [updatedQty, targetStatus, batchId]
  );

  const balance = await getLocationProductStock(client, batch.product_id, batch.location_id);

  await client.query(
    `INSERT INTO inventory_ledger
      (product_id, batch_id, batch_number, location_id, movement_type, quantity_change, balance_after, reference_type, reference_code, remarks, performed_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [
      batch.product_id,
      batch.id,
      batch.batch_number,
      batch.location_id,
      movementType,
      Number(deltaQty || 0),
      balance.total_qty,
      referenceType,
      referenceCode || batch.batch_number,
      remarks || `Stock ${movementType.toLowerCase()}`,
      performedBy || 'System',
    ]
  );

  return { previousQty: batch.quantity, updatedQty, status: targetStatus };
}
