import { allocateFefoStock, deductFefoDispatchedStock } from './inventoryEngine.js';
import { createNotification, generateLowStockAlertIfNeeded } from './notifications.js';
import { recordAudit } from '../middleware/audit.js';

function genCode(prefix) {
  const rand = Math.floor(1000 + Math.random() * 9000);
  const ts = Date.now().toString().slice(-4);
  return `${prefix}-${ts}${rand}`;
}

export async function createSalesOrderService(
  client,
  { distributorId, fulfillingLocationId, salesExecutiveId, items, notes, user }
) {
  const distRes = await client.query(`SELECT * FROM distributors WHERE id = $1`, [distributorId]);
  if (distRes.rows.length === 0) {
    throw Object.assign(new Error('Distributor not found.'), { statusCode: 404 });
  }
  const distributor = distRes.rows[0];
  const locationId = fulfillingLocationId || distributor.assigned_ss_id || distributor.assigned_cnf_id;
  if (!locationId) {
    throw Object.assign(new Error('No fulfilling SS/C&F location assigned.'), { statusCode: 400 });
  }

  let subtotal = 0;
  let discountTotal = 0;
  let taxTotal = 0;
  const enrichedItems = [];

  for (const item of items) {
    const prodRes = await client.query(`SELECT * FROM products WHERE id = $1`, [item.product_id]);
    if (prodRes.rows.length === 0) {
      throw Object.assign(new Error(`Product ID ${item.product_id} not found.`), { statusCode: 404 });
    }
    const product = prodRes.rows[0];
    const qty = Number(item.ordered_qty);
    if (!qty || qty <= 0) {
      throw Object.assign(new Error(`Invalid quantity for ${product.name}.`), { statusCode: 400 });
    }
    const basePrice =
      distributor.price_tier === 'WHOLESALE'
        ? Number(product.wholesale_price)
        : Number(product.distributor_price);
    const unitPrice = item.unit_price != null ? Number(item.unit_price) : basePrice;
    const discountPct = Number(item.discount_pct || (distributor.price_tier === 'GOLD' ? 3 : 0));
    const gross = qty * unitPrice;
    const disc = (gross * discountPct) / 100;
    const taxable = gross - disc;
    const tax = (taxable * Number(product.gst_percent)) / 100;

    subtotal += gross;
    discountTotal += disc;
    taxTotal += tax;

    enrichedItems.push({
      productId: product.id,
      orderedQty: qty,
      unitPrice,
      discountPct,
      lineTotal: Number((taxable + tax).toFixed(2)),
    });
  }

  const totalAmount = Number((subtotal - discountTotal + taxTotal).toFixed(2));
  const projectedExposure = Number(distributor.outstanding_balance) + totalAmount;
  const creditLimit = Number(distributor.credit_limit);

  let creditCheckStatus = 'PASSED';
  if (projectedExposure > creditLimit * 1.15) {
    creditCheckStatus = 'HOLD';
  } else if (projectedExposure > creditLimit) {
    creditCheckStatus = 'WARNING_LIMIT';
  }

  const orderNumber = genCode('SO');
  const orderRes = await client.query(
    `INSERT INTO sales_orders
      (order_number, distributor_id, fulfilling_location_id, sales_executive_id, subtotal, discount_amount, tax_amount, total_amount, credit_check_status, status, notes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'PENDING_APPROVAL', $10)
     RETURNING *`,
    [
      orderNumber,
      distributor.id,
      locationId,
      salesExecutiveId || null,
      subtotal.toFixed(2),
      discountTotal.toFixed(2),
      taxTotal.toFixed(2),
      totalAmount.toFixed(2),
      creditCheckStatus,
      notes || null,
    ]
  );
  const order = orderRes.rows[0];

  for (const li of enrichedItems) {
    await client.query(
      `INSERT INTO sales_order_items
        (sales_order_id, product_id, ordered_qty, unit_price, discount_pct, line_total)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [order.id, li.productId, li.orderedQty, li.unitPrice, li.discountPct, li.lineTotal]
    );
  }

  await createNotification(client, {
    category: 'PENDING_SO',
    severity: creditCheckStatus === 'HOLD' ? 'CRITICAL' : 'INFO',
    title: `New Sales Order ${orderNumber}`,
    message: `${distributor.business_name} placed order worth ₹${totalAmount.toLocaleString('en-IN')} (Credit check: ${creditCheckStatus}).`,
    targetRole: 'SALES_MANAGER',
    linkPath: '/sales',
  });

  await recordAudit(client, {
    user,
    action: 'CREATE_SALES_ORDER',
    module: 'SALES',
    entityType: 'sales_order',
    entityId: order.id,
    updatedValue: { orderNumber, totalAmount, creditCheckStatus },
  });

  return order;
}

export async function approveAndReserveOrderService(client, { orderId, user, overrideCredit = false }) {
  const { rows: orderRows } = await client.query(
    `SELECT * FROM sales_orders WHERE id = $1 FOR UPDATE`,
    [orderId]
  );
  if (orderRows.length === 0) {
    throw Object.assign(new Error('Sales order not found.'), { statusCode: 404 });
  }
  const order = orderRows[0];
  if (!['PENDING_APPROVAL', 'APPROVED'].includes(order.status)) {
    throw Object.assign(
      new Error(`Order ${order.order_number} is already in status ${order.status}.`),
      { statusCode: 400 }
    );
  }
  if (order.credit_check_status === 'HOLD' && !overrideCredit) {
    throw Object.assign(
      new Error('Order is on CREDIT HOLD. Enable credit override or settle distributor balance first.'),
      { statusCode: 400 }
    );
  }

  const { rows: items } = await client.query(
    `SELECT * FROM sales_order_items WHERE sales_order_id = $1`,
    [order.id]
  );

  for (const item of items) {
    const qtyToReserve = item.ordered_qty - item.reserved_qty;
    if (qtyToReserve <= 0) continue;

    const allocations = await allocateFefoStock(client, {
      productId: item.product_id,
      locationId: order.fulfilling_location_id,
      requiredQty: qtyToReserve,
      referenceCode: order.order_number,
      performedBy: user?.full_name || 'System',
      reserveOnly: true,
    });

    const existingAlloc = Array.isArray(item.fefo_allocations) ? item.fefo_allocations : [];
    const merged = [...existingAlloc, ...allocations];

    await client.query(
      `UPDATE sales_order_items
       SET reserved_qty = reserved_qty + $1, fefo_allocations = $2
       WHERE id = $3`,
      [qtyToReserve, JSON.stringify(merged), item.id]
    );
  }

  const updated = await client.query(
    `UPDATE sales_orders SET status = 'RESERVED' WHERE id = $1 RETURNING *`,
    [order.id]
  );

  await recordAudit(client, {
    user,
    action: 'APPROVE_AND_RESERVE_FEFO',
    module: 'SALES',
    entityType: 'sales_order',
    entityId: order.id,
    previousValue: { status: order.status },
    updatedValue: { status: 'RESERVED' },
  });

  return updated.rows[0];
}

export async function dispatchSalesOrderService(
  client,
  { orderId, transporterName, vehicleNumber, lrNumber, itemQuantities, user }
) {
  const { rows: orderRows } = await client.query(
    `SELECT * FROM sales_orders WHERE id = $1 FOR UPDATE`,
    [orderId]
  );
  if (orderRows.length === 0) {
    throw Object.assign(new Error('Sales order not found.'), { statusCode: 404 });
  }
  const order = orderRows[0];
  if (!['RESERVED', 'PARTIALLY_DISPATCHED'].includes(order.status)) {
    throw Object.assign(
      new Error(`Order must be RESERVED or PARTIALLY_DISPATCHED before dispatch (current: ${order.status}).`),
      { statusCode: 400 }
    );
  }

  const { rows: items } = await client.query(
    `SELECT * FROM sales_order_items WHERE sales_order_id = $1`,
    [order.id]
  );

  const dispatchNumber = genCode('DSP');
  const expectedDelivery = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  const dispatchRes = await client.query(
    `INSERT INTO dispatches
      (dispatch_number, sales_order_id, from_location_id, distributor_id, transporter_name, vehicle_number, lr_number, expected_delivery_date, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'DISPATCHED')
     RETURNING *`,
    [
      dispatchNumber,
      order.id,
      order.fulfilling_location_id,
      order.distributor_id,
      transporterName || 'Shreya Express Logistics',
      vehicleNumber || 'MH-04-DK-4821',
      lrNumber || genCode('LR'),
      expectedDelivery,
    ]
  );
  const dispatch = dispatchRes.rows[0];

  let totalDispatchedThisRun = 0;
  let dispatchValueRatio = 0;
  let totalOrderQty = 0;

  for (const item of items) {
    totalOrderQty += item.ordered_qty;
    const pendingQty = item.ordered_qty - item.dispatched_qty;
    if (pendingQty <= 0) continue;

    const requestedDispatch =
      itemQuantities && itemQuantities[item.id] != null
        ? Math.min(pendingQty, Number(itemQuantities[item.id]))
        : pendingQty;

    if (requestedDispatch <= 0) continue;

    // Pick from reserved FEFO allocations (or allocate fresh if partial)
    const reservedAllocs = Array.isArray(item.fefo_allocations) ? item.fefo_allocations : [];
    let needed = requestedDispatch;
    const toDeduct = [];
    const remainingAllocs = [];

    for (const alloc of reservedAllocs) {
      if (needed <= 0) {
        remainingAllocs.push(alloc);
        continue;
      }
      const take = Math.min(alloc.qty, needed);
      if (take > 0) {
        toDeduct.push({ ...alloc, qty: take });
        needed -= take;
      }
      if (alloc.qty - take > 0) {
        remainingAllocs.push({ ...alloc, qty: alloc.qty - take });
      }
    }

    if (needed > 0) {
      throw Object.assign(
        new Error(`Reserved FEFO allocation insufficient for item ID ${item.id}.`),
        { statusCode: 400 }
      );
    }

    await deductFefoDispatchedStock(client, {
      allocations: toDeduct,
      productId: item.product_id,
      locationId: order.fulfilling_location_id,
      movementType: 'DISPATCH',
      referenceType: 'DISPATCH',
      referenceCode: dispatchNumber,
      remarks: `Dispatched against ${order.order_number}`,
      performedBy: user?.full_name || 'System',
      fromReserved: true,
    });

    for (const d of toDeduct) {
      await client.query(
        `INSERT INTO dispatch_items (dispatch_id, sales_order_item_id, product_id, batch_id, batch_number, quantity)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [dispatch.id, item.id, item.product_id, d.batchId, d.batchNumber, d.qty]
      );
    }

    await client.query(
      `UPDATE sales_order_items
       SET dispatched_qty = dispatched_qty + $1, fefo_allocations = $2
       WHERE id = $3`,
      [requestedDispatch, JSON.stringify(remainingAllocs), item.id]
    );

    await generateLowStockAlertIfNeeded(client, item.product_id, order.fulfilling_location_id);
    totalDispatchedThisRun += requestedDispatch;
    dispatchValueRatio += requestedDispatch;
  }

  if (totalDispatchedThisRun === 0) {
    throw Object.assign(new Error('No item quantities selected for dispatch.'), { statusCode: 400 });
  }

  // Re-check overall order dispatch completeness
  const { rows: updatedItems } = await client.query(
    `SELECT ordered_qty, dispatched_qty FROM sales_order_items WHERE sales_order_id = $1`,
    [order.id]
  );
  const allDispatched = updatedItems.every((r) => r.dispatched_qty >= r.ordered_qty);
  const newOrderStatus = allDispatched ? 'DISPATCHED' : 'PARTIALLY_DISPATCHED';

  await client.query(`UPDATE sales_orders SET status = $1 WHERE id = $2`, [newOrderStatus, order.id]);

  // Generate GST Invoice proportional to dispatched qty
  const invoiceAmount = Number(
    ((Number(order.total_amount) * dispatchValueRatio) / Math.max(totalOrderQty, 1)).toFixed(2)
  );
  const invoiceNumber = genCode('INV');
  const dueDate = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

  const invRes = await client.query(
    `INSERT INTO invoices (invoice_number, sales_order_id, dispatch_id, distributor_id, due_date, total_amount, status)
     VALUES ($1, $2, $3, $4, $5, $6, 'OPEN')
     RETURNING *`,
    [invoiceNumber, order.id, dispatch.id, order.distributor_id, dueDate, invoiceAmount]
  );

  await client.query(
    `UPDATE distributors SET outstanding_balance = outstanding_balance + $1 WHERE id = $2`,
    [invoiceAmount, order.distributor_id]
  );

  await recordAudit(client, {
    user,
    action: 'DISPATCH_AND_INVOICE',
    module: 'SALES',
    entityType: 'dispatch',
    entityId: dispatch.id,
    previousValue: { orderStatus: order.status },
    updatedValue: { orderStatus: newOrderStatus, dispatchNumber, invoiceNumber, invoiceAmount },
  });

  return { dispatch, invoice: invRes.rows[0], orderStatus: newOrderStatus };
}
