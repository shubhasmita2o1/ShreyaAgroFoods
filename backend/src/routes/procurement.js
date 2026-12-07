import express from 'express';
import { query, withTransaction } from '../config/db.js';
import { authenticate, requireRoles, ROLES } from '../middleware/auth.js';
import { recordAudit } from '../middleware/audit.js';
import { recordStockInward } from '../services/inventoryEngine.js';

const router = express.Router();
router.use(authenticate);

// Suppliers + Comparison
router.get('/suppliers', async (req, res, next) => {
  try {
    const { type = '' } = req.query;
    const { rows } = await query(
      `SELECT s.*,
              COUNT(DISTINCT po.id)::int AS total_pos,
              COALESCE(SUM(po.total_amount), 0)::numeric(14,2) AS total_spend
       FROM suppliers s
       LEFT JOIN purchase_orders po ON po.supplier_id = s.id
       WHERE ($1 = '' OR s.supplier_type = $1)
       GROUP BY s.id
       ORDER BY s.rating DESC, s.id ASC`,
      [type]
    );
    res.json({ suppliers: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/suppliers', requireRoles(ROLES.INVENTORY_MANAGER), async (req, res, next) => {
  try {
    const { code, name, supplier_type, gstin, contact_person, mobile, email, city, state, monthly_capacity_units } = req.body;
    const { rows } = await query(
      `INSERT INTO suppliers (code, name, supplier_type, gstin, contact_person, mobile, email, city, state, monthly_capacity_units)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [code, name, supplier_type, gstin, contact_person, mobile, email, city, state, Number(monthly_capacity_units || 50000)]
    );
    res.status(201).json({ supplier: rows[0] });
  } catch (err) {
    next(err);
  }
});

// Purchase Requests
router.get('/purchase-requests', async (_req, res, next) => {
  try {
    const { rows } = await query(`
      SELECT pr.*, l.name AS location_name, p.sku, p.name AS product_name
      FROM purchase_requests pr
      JOIN locations l ON l.id = pr.location_id
      JOIN products p ON p.id = pr.product_id
      ORDER BY pr.created_at DESC
    `);
    res.json({ purchaseRequests: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/purchase-requests', requireRoles(ROLES.INVENTORY_MANAGER, ROLES.CNF_MANAGER), async (req, res, next) => {
  try {
    const { location_id, product_id, requested_qty, required_by, priority, notes } = req.body;
    const prNumber = `PR-${Date.now().toString().slice(-6)}`;
    const { rows } = await query(
      `INSERT INTO purchase_requests (pr_number, location_id, product_id, requested_qty, required_by, priority, requested_by, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [prNumber, location_id, product_id, Number(requested_qty), required_by || null, priority || 'NORMAL', req.user.full_name, notes || null]
    );
    res.status(201).json({ purchaseRequest: rows[0] });
  } catch (err) {
    next(err);
  }
});

// Purchase Orders
router.get('/purchase-orders', async (_req, res, next) => {
  try {
    const { rows } = await query(`
      SELECT po.*, s.name AS supplier_name, s.code AS supplier_code, l.name AS destination_name,
             COALESCE(json_agg(json_build_object(
               'id', poi.id, 'product_id', poi.product_id, 'product_name', p.name, 'sku', p.sku,
               'ordered_qty', poi.ordered_qty, 'received_qty', poi.received_qty, 'unit_price', poi.unit_price, 'line_total', poi.line_total
             )) FILTER (WHERE poi.id IS NOT NULL), '[]') AS items
      FROM purchase_orders po
      JOIN suppliers s ON s.id = po.supplier_id
      JOIN locations l ON l.id = po.destination_location_id
      LEFT JOIN purchase_order_items poi ON poi.po_id = po.id
      LEFT JOIN products p ON p.id = poi.product_id
      GROUP BY po.id, s.id, l.id
      ORDER BY po.created_at DESC
    `);
    res.json({ purchaseOrders: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/purchase-orders', requireRoles(ROLES.INVENTORY_MANAGER), async (req, res, next) => {
  try {
    const { supplier_id, destination_location_id, sourcing_method, expected_date, items, remarks } = req.body;
    const po = await withTransaction(async (client) => {
      const poNum = `PO-${Date.now().toString().slice(-6)}`;
      let totalAmount = 0;
      const itemRows = [];
      for (const item of items || []) {
        const lineTotal = Number(item.ordered_qty) * Number(item.unit_price);
        totalAmount += lineTotal;
        itemRows.push({ ...item, lineTotal });
      }
      const { rows } = await client.query(
        `INSERT INTO purchase_orders (po_number, supplier_id, destination_location_id, sourcing_method, expected_date, total_amount, status, remarks, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,'APPROVED',$7,$8) RETURNING *`,
        [poNum, supplier_id, destination_location_id, sourcing_method || 'DIRECT_PURCHASE', expected_date || null, totalAmount.toFixed(2), remarks || null, req.user.full_name]
      );
      const createdPo = rows[0];
      for (const it of itemRows) {
        await client.query(
          `INSERT INTO purchase_order_items (po_id, product_id, ordered_qty, unit_price, line_total)
           VALUES ($1,$2,$3,$4,$5)`,
          [createdPo.id, it.product_id, Number(it.ordered_qty), Number(it.unit_price), it.lineTotal.toFixed(2)]
        );
      }
      await recordAudit(client, {
        user: req.user,
        action: 'CREATE_PURCHASE_ORDER',
        module: 'PROCUREMENT',
        entityType: 'purchase_order',
        entityId: createdPo.id,
        updatedValue: { poNum, totalAmount },
      });
      return createdPo;
    });
    res.status(201).json({ purchaseOrder: po });
  } catch (err) {
    next(err);
  }
});

router.post('/purchase-orders/:id/approve', requireRoles(ROLES.INVENTORY_MANAGER), async (req, res, next) => {
  try {
    const { rows } = await query(
      `UPDATE purchase_orders SET status = 'APPROVED' WHERE id = $1 RETURNING *`,
      [req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'PO not found' });
    await recordAudit(null, {
      user: req.user,
      action: 'APPROVE_PO',
      module: 'PROCUREMENT',
      entityType: 'purchase_order',
      entityId: req.params.id,
      updatedValue: { status: 'APPROVED' },
    });
    res.json({ purchaseOrder: rows[0] });
  } catch (err) {
    next(err);
  }
});

// GRN -> Feeds Common Inventory Engine
router.get('/grns', async (_req, res, next) => {
  try {
    const { rows } = await query(`
      SELECT g.*, s.name AS supplier_name, l.name AS location_name,
             COALESCE(json_agg(json_build_object(
               'id', gi.id, 'product_id', gi.product_id, 'product_name', p.name, 'sku', p.sku,
               'batch_number', gi.batch_number, 'mfg_date', gi.mfg_date, 'expiry_date', gi.expiry_date,
               'received_qty', gi.received_qty, 'accepted_qty', gi.accepted_qty, 'rejected_qty', gi.rejected_qty
             )) FILTER (WHERE gi.id IS NOT NULL), '[]') AS items
      FROM grns g
      LEFT JOIN suppliers s ON s.id = g.supplier_id
      JOIN locations l ON l.id = g.location_id
      LEFT JOIN grn_items gi ON gi.grn_id = g.id
      LEFT JOIN products p ON p.id = gi.product_id
      GROUP BY g.id, s.id, l.id
      ORDER BY g.received_at DESC
    `);
    res.json({ grns: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/grns', requireRoles(ROLES.INVENTORY_MANAGER, ROLES.CNF_MANAGER), async (req, res, next) => {
  try {
    const { po_id, source_type, reference_number, supplier_id, location_id, qc_status, product_id, batch_number, mfg_date, expiry_date, received_qty, accepted_qty, remarks } = req.body;
    const grn = await withTransaction(async (client) => {
      const grnNumber = `GRN-${Date.now().toString().slice(-6)}`;
      const recQty = Number(received_qty);
      const accQty = Number(accepted_qty ?? recQty);
      const rejQty = Math.max(0, recQty - accQty);

      const grnRes = await client.query(
        `INSERT INTO grns (grn_number, source_type, reference_id, reference_number, supplier_id, location_id, qc_status, received_by, remarks)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [
          grnNumber,
          source_type || 'DIRECT_PURCHASE',
          po_id || null,
          reference_number || null,
          supplier_id || null,
          location_id,
          qc_status || 'PASSED',
          req.user.full_name,
          remarks || null,
        ]
      );
      const createdGrn = grnRes.rows[0];
      const batchNo = batch_number || `BCH-${Date.now().toString().slice(-6)}`;
      const mfg = mfg_date || new Date().toISOString().slice(0, 10);
      const exp = expiry_date || new Date(Date.now() + 240 * 86400000).toISOString().slice(0, 10);

      await client.query(
        `INSERT INTO grn_items (grn_id, product_id, batch_number, mfg_date, expiry_date, received_qty, accepted_qty, rejected_qty)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [createdGrn.id, product_id, batchNo, mfg, exp, recQty, accQty, rejQty]
      );

      if (accQty > 0) {
        const targetStatus = qc_status === 'PENDING' ? 'QUALITY_HOLD' : 'AVAILABLE';
        await recordStockInward(client, {
          productId: Number(product_id),
          locationId: Number(location_id),
          batchNumber: batchNo,
          mfgDate: mfg,
          expiryDate: exp,
          quantity: accQty,
          sourceType: source_type || 'DIRECT_PURCHASE',
          sourceReference: grnNumber,
          status: targetStatus,
          movementType: 'GRN',
          referenceType: 'GRN',
          referenceCode: grnNumber,
          remarks: `GRN receipt (${qc_status || 'PASSED'})`,
          performedBy: req.user.full_name,
        });
      }

      if (po_id) {
        await client.query(
          `UPDATE purchase_order_items SET received_qty = received_qty + $1 WHERE po_id = $2 AND product_id = $3`,
          [accQty, po_id, product_id]
        );
        await client.query(
          `UPDATE purchase_orders SET status = 'RECEIVED' WHERE id = $1`,
          [po_id]
        );
      }

      await recordAudit(client, {
        user: req.user,
        action: 'CREATE_GRN',
        module: 'PROCUREMENT',
        entityType: 'grn',
        entityId: createdGrn.id,
        updatedValue: { grnNumber, product_id, location_id, accQty, batchNo },
      });

      return createdGrn;
    });
    res.status(201).json({ grn });
  } catch (err) {
    next(err);
  }
});

// Self-Manufacturing: BOM & Production Orders
router.get('/manufacturing', async (_req, res, next) => {
  try {
    const [boms, orders] = await Promise.all([
      query(`
        SELECT b.*, p.sku, p.name AS product_name
        FROM bom_headers b
        JOIN products p ON p.id = b.product_id
        ORDER BY b.id ASC
      `),
      query(`
        SELECT po.*, p.sku, p.name AS product_name, l.name AS plant_name, b.bom_code
        FROM production_orders po
        JOIN products p ON p.id = po.product_id
        JOIN locations l ON l.id = po.plant_location_id
        LEFT JOIN bom_headers b ON b.id = po.bom_id
        ORDER BY po.created_at DESC
      `),
    ]);
    res.json({ boms: boms.rows, productionOrders: orders.rows });
  } catch (err) {
    next(err);
  }
});

router.post('/manufacturing/orders', requireRoles(ROLES.INVENTORY_MANAGER), async (req, res, next) => {
  try {
    const { bom_id, product_id, plant_location_id, planned_qty } = req.body;
    const prodNum = `PRD-${Date.now().toString().slice(-6)}`;
    const batchNum = `BCH-MFG-${Date.now().toString().slice(-4)}`;
    const { rows } = await query(
      `INSERT INTO production_orders (prod_order_number, bom_id, product_id, plant_location_id, planned_qty, status, batch_number)
       VALUES ($1,$2,$3,$4,$5,'IN_PROGRESS',$6) RETURNING *`,
      [prodNum, bom_id || null, product_id, plant_location_id, Number(planned_qty), batchNum]
    );
    res.status(201).json({ productionOrder: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.post('/manufacturing/orders/:id/receive', requireRoles(ROLES.INVENTORY_MANAGER, ROLES.CNF_MANAGER), async (req, res, next) => {
  try {
    const { produced_qty, wastage_qty, target_location_id } = req.body;
    const result = await withTransaction(async (client) => {
      const { rows } = await client.query(`SELECT * FROM production_orders WHERE id = $1 FOR UPDATE`, [req.params.id]);
      if (rows.length === 0) throw Object.assign(new Error('Production order not found'), { statusCode: 404 });
      const po = rows[0];
      if (po.status === 'RECEIVED_TO_INVENTORY') {
        throw Object.assign(new Error('Production batch already received into inventory.'), { statusCode: 400 });
      }
      const prodQty = Number(produced_qty || po.planned_qty);
      const waste = Number(wastage_qty ?? Math.round(prodQty * 0.02));
      const destLoc = Number(target_location_id || po.plant_location_id);
      const batchNo = po.batch_number || `BCH-MFG-${po.id}`;

      await recordStockInward(client, {
        productId: po.product_id,
        locationId: destLoc,
        batchNumber: batchNo,
        mfgDate: new Date().toISOString().slice(0, 10),
        expiryDate: new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10),
        quantity: prodQty,
        sourceType: 'SELF_MANUFACTURING',
        sourceReference: po.prod_order_number,
        movementType: 'GRN',
        referenceType: 'PRODUCTION_ORDER',
        referenceCode: po.prod_order_number,
        remarks: `Finished goods receipt from production ${po.prod_order_number} (Wastage: ${waste})`,
        performedBy: req.user.full_name,
      });

      const upd = await client.query(
        `UPDATE production_orders
         SET produced_qty = $1, wastage_qty = $2, status = 'RECEIVED_TO_INVENTORY', completion_date = CURRENT_DATE
         WHERE id = $3 RETURNING *`,
        [prodQty, waste, po.id]
      );
      await recordAudit(client, {
        user: req.user,
        action: 'PRODUCTION_FG_RECEIPT',
        module: 'PROCUREMENT',
        entityType: 'production_order',
        entityId: po.id,
        updatedValue: { prodQty, waste, destLoc, batchNo },
      });
      return upd.rows[0];
    });
    res.json({ productionOrder: result });
  } catch (err) {
    next(err);
  }
});

// Third-Party Job Work
router.get('/job-work', async (_req, res, next) => {
  try {
    const { rows } = await query(`
      SELECT jw.*, s.name AS supplier_name, s.monthly_capacity_units, p.sku, p.name AS product_name, l.name AS destination_name
      FROM job_work_orders jw
      JOIN suppliers s ON s.id = jw.supplier_id
      JOIN products p ON p.id = jw.product_id
      JOIN locations l ON l.id = jw.destination_location_id
      ORDER BY jw.created_at DESC
    `);
    res.json({ jobWorkOrders: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/job-work', requireRoles(ROLES.INVENTORY_MANAGER), async (req, res, next) => {
  try {
    const { supplier_id, product_id, destination_location_id, material_issued, material_qty_kg, ordered_units, job_charge_per_unit, expected_date } = req.body;
    const jwNum = `JW-${Date.now().toString().slice(-6)}`;
    const batchNum = `BCH-JW-${Date.now().toString().slice(-4)}`;
    const { rows } = await query(
      `INSERT INTO job_work_orders
        (jw_number, supplier_id, product_id, destination_location_id, material_issued, material_qty_kg, ordered_units, job_charge_per_unit, status, batch_number, expected_date)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'IN_PRODUCTION',$9,$10) RETURNING *`,
      [jwNum, supplier_id, product_id, destination_location_id, material_issued, Number(material_qty_kg), Number(ordered_units), Number(job_charge_per_unit || 8.5), batchNum, expected_date || null]
    );
    res.status(201).json({ jobWorkOrder: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.post('/job-work/:id/receive', requireRoles(ROLES.INVENTORY_MANAGER, ROLES.CNF_MANAGER), async (req, res, next) => {
  try {
    const { received_units } = req.body;
    const result = await withTransaction(async (client) => {
      const { rows } = await client.query(`SELECT * FROM job_work_orders WHERE id = $1 FOR UPDATE`, [req.params.id]);
      if (rows.length === 0) throw Object.assign(new Error('Job work order not found'), { statusCode: 404 });
      const jw = rows[0];
      if (jw.status === 'RECEIVED_TO_INVENTORY') {
        throw Object.assign(new Error('Job work finished goods already received.'), { statusCode: 400 });
      }
      const qty = Number(received_units || jw.ordered_units);
      const batchNo = jw.batch_number || `BCH-JW-${jw.id}`;

      await recordStockInward(client, {
        productId: jw.product_id,
        locationId: jw.destination_location_id,
        batchNumber: batchNo,
        mfgDate: new Date().toISOString().slice(0, 10),
        expiryDate: new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10),
        quantity: qty,
        sourceType: 'JOB_WORK',
        sourceReference: jw.jw_number,
        movementType: 'GRN',
        referenceType: 'JOB_WORK',
        referenceCode: jw.jw_number,
        remarks: `Finished goods received from job-work partner (${jw.jw_number})`,
        performedBy: req.user.full_name,
      });

      const upd = await client.query(
        `UPDATE job_work_orders SET received_units = $1, status = 'RECEIVED_TO_INVENTORY' WHERE id = $2 RETURNING *`,
        [qty, jw.id]
      );
      return upd.rows[0];
    });
    res.json({ jobWorkOrder: result });
  } catch (err) {
    next(err);
  }
});

export default router;
