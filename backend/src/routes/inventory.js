import express from 'express';
import { query, withTransaction } from '../config/db.js';
import { authenticate, requireRoles, ROLES } from '../middleware/auth.js';
import { recordAudit } from '../middleware/audit.js';
import {
  recordStockInward,
  allocateFefoStock,
  deductFefoDispatchedStock,
  adjustBatchStock,
} from '../services/inventoryEngine.js';

const router = express.Router();
router.use(authenticate);

// Product Master
router.get('/products', async (req, res, next) => {
  try {
    const { search = '', category = '' } = req.query;
    const { rows } = await query(
      `SELECT p.*,
              COALESCE(SUM(CASE WHEN b.status = 'AVAILABLE' THEN b.quantity - b.reserved_qty ELSE 0 END), 0)::int AS available_stock,
              COALESCE(SUM(b.reserved_qty), 0)::int AS reserved_stock,
              COALESCE(SUM(CASE WHEN b.status = 'IN_TRANSIT' THEN b.quantity ELSE 0 END), 0)::int AS in_transit_stock
       FROM products p
       LEFT JOIN inventory_batches b ON b.product_id = p.id
       WHERE ($1 = '' OR p.name ILIKE $1 OR p.sku ILIKE $1 OR p.brand ILIKE $1)
         AND ($2 = '' OR p.category = $2)
       GROUP BY p.id
       ORDER BY p.id ASC`,
      [search ? `%${search}%` : '', category]
    );
    res.json({ products: rows });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/products',
  requireRoles(ROLES.INVENTORY_MANAGER, ROLES.SUPER_ADMIN),
  async (req, res, next) => {
    try {
      const {
        sku, name, category, brand, pack_size, uom, carton_config,
        units_per_carton, distributor_price, wholesale_price, retail_price,
        gst_percent, minimum_stock, batch_tracking = true, expiry_tracking = true,
      } = req.body;
      if (!sku || !name || !category || !distributor_price) {
        return res.status(400).json({ error: 'SKU, product name, category, and distributor price are required.' });
      }
      const { rows } = await query(
        `INSERT INTO products
          (sku, name, category, brand, pack_size, uom, carton_config, units_per_carton, distributor_price, wholesale_price, retail_price, gst_percent, minimum_stock, batch_tracking, expiry_tracking)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
         RETURNING *`,
        [
          sku.trim(), name.trim(), category, brand || 'Shreya Gold',
          pack_size || '1 kg', uom || 'POUCH', carton_config || '20 Pouches / Carton',
          Number(units_per_carton || 20), Number(distributor_price),
          Number(wholesale_price || distributor_price * 1.08),
          Number(retail_price || distributor_price * 1.22),
          Number(gst_percent || 5), Number(minimum_stock || 100),
          Boolean(batch_tracking), Boolean(expiry_tracking),
        ]
      );
      await recordAudit(null, {
        user: req.user,
        action: 'CREATE_PRODUCT',
        module: 'INVENTORY',
        entityType: 'product',
        entityId: rows[0].id,
        updatedValue: rows[0],
      });
      return res.status(201).json({ product: rows[0] });
    } catch (err) {
      return next(err);
    }
  }
);

// Batch Master + FEFO Ordering
router.get('/batches', async (req, res, next) => {
  try {
    const { locationId = '', productId = '', status = '', search = '' } = req.query;
    const { rows } = await query(
      `SELECT b.*, p.sku, p.name AS product_name, p.category, p.distributor_price,
              l.code AS location_code, l.name AS location_name, l.type AS location_type,
              (b.quantity - b.reserved_qty) AS free_qty,
              (b.expiry_date - CURRENT_DATE)::int AS days_to_expiry
       FROM inventory_batches b
       JOIN products p ON p.id = b.product_id
       JOIN locations l ON l.id = b.location_id
       WHERE ($1 = '' OR b.location_id::text = $1)
         AND ($2 = '' OR b.product_id::text = $2)
         AND ($3 = '' OR b.status = $3)
         AND ($4 = '' OR b.batch_number ILIKE $4 OR p.name ILIKE $4 OR p.sku ILIKE $4)
       ORDER BY b.expiry_date ASC, b.id ASC`,
      [locationId, productId, status, search ? `%${search}%` : '']
    );
    res.json({ batches: rows });
  } catch (err) {
    next(err);
  }
});

// Inventory Alerts (Low Stock, Near Expiry, Expired)
router.get('/alerts', async (_req, res, next) => {
  try {
    const [lowStock, nearExpiry, expired] = await Promise.all([
      query(`
        SELECT p.id, p.sku, p.name, p.category, p.minimum_stock,
               COALESCE(SUM(CASE WHEN b.status = 'AVAILABLE' THEN b.quantity - b.reserved_qty ELSE 0 END), 0)::int AS available_qty
        FROM products p
        LEFT JOIN inventory_batches b ON b.product_id = p.id
        GROUP BY p.id
        HAVING COALESCE(SUM(CASE WHEN b.status = 'AVAILABLE' THEN b.quantity - b.reserved_qty ELSE 0 END), 0) < p.minimum_stock * 1.5
        ORDER BY available_qty ASC
      `),
      query(`
        SELECT b.id, b.batch_number, b.expiry_date, b.quantity, b.reserved_qty,
               (b.expiry_date - CURRENT_DATE)::int AS days_to_expiry,
               p.sku, p.name AS product_name, l.name AS location_name
        FROM inventory_batches b
        JOIN products p ON p.id = b.product_id
        JOIN locations l ON l.id = b.location_id
        WHERE b.status = 'AVAILABLE' AND b.quantity > 0
          AND b.expiry_date >= CURRENT_DATE AND b.expiry_date <= CURRENT_DATE + INTERVAL '30 days'
        ORDER BY b.expiry_date ASC
      `),
      query(`
        SELECT b.id, b.batch_number, b.expiry_date, b.quantity, b.status,
               p.sku, p.name AS product_name, l.name AS location_name
        FROM inventory_batches b
        JOIN products p ON p.id = b.product_id
        JOIN locations l ON l.id = b.location_id
        WHERE (b.status = 'EXPIRED' OR b.expiry_date < CURRENT_DATE) AND b.quantity > 0
        ORDER BY b.expiry_date ASC
      `),
    ]);
    res.json({
      lowStock: lowStock.rows,
      nearExpiry: nearExpiry.rows,
      expired: expired.rows,
    });
  } catch (err) {
    next(err);
  }
});

// Location-wise Stock Report
router.get('/stock-by-location', async (req, res, next) => {
  try {
    const { locationId = '', type = '' } = req.query;
    const { rows } = await query(
      `SELECT l.id AS location_id, l.code AS location_code, l.name AS location_name, l.type AS location_type, l.state,
              p.id AS product_id, p.sku, p.name AS product_name, p.category, p.distributor_price,
              COALESCE(SUM(CASE WHEN b.status = 'AVAILABLE' THEN b.quantity - b.reserved_qty ELSE 0 END), 0)::int AS available_qty,
              COALESCE(SUM(b.reserved_qty), 0)::int AS reserved_qty,
              COALESCE(SUM(CASE WHEN b.status = 'IN_TRANSIT' THEN b.quantity ELSE 0 END), 0)::int AS in_transit_qty,
              COALESCE(SUM(CASE WHEN b.status IN ('QUALITY_HOLD','DAMAGED','EXPIRED') THEN b.quantity ELSE 0 END), 0)::int AS blocked_qty
       FROM inventory_batches b
       JOIN locations l ON l.id = b.location_id
       JOIN products p ON p.id = b.product_id
       WHERE ($1 = '' OR l.id::text = $1) AND ($2 = '' OR l.type = $2)
       GROUP BY l.id, p.id
       ORDER BY l.type, l.name, p.name`,
      [locationId, type]
    );
    res.json({ stock: rows });
  } catch (err) {
    next(err);
  }
});

// Inventory Movement Ledger
router.get('/ledger', async (req, res, next) => {
  try {
    const { locationId = '', movementType = '', limit = 100 } = req.query;
    const { rows } = await query(
      `SELECT il.*, p.sku, p.name AS product_name, l.code AS location_code, l.name AS location_name
       FROM inventory_ledger il
       JOIN products p ON p.id = il.product_id
       JOIN locations l ON l.id = il.location_id
       WHERE ($1 = '' OR il.location_id::text = $1)
         AND ($2 = '' OR il.movement_type = $2)
       ORDER BY il.created_at DESC, il.id DESC
       LIMIT $3`,
      [locationId, movementType, Math.min(Number(limit) || 100, 300)]
    );
    res.json({ ledger: rows });
  } catch (err) {
    next(err);
  }
});

// Direct Stock Inward / Outward / Adjustment
router.post(
  '/inward',
  requireRoles(ROLES.INVENTORY_MANAGER, ROLES.CNF_MANAGER, ROLES.SS_MANAGER),
  async (req, res, next) => {
    try {
      const { product_id, location_id, batch_number, mfg_date, expiry_date, quantity, source_type, remarks } = req.body;
      const result = await withTransaction(async (client) => {
        const resIn = await recordStockInward(client, {
          productId: Number(product_id),
          locationId: Number(location_id),
          batchNumber: batch_number || `BCH-${Date.now().toString().slice(-6)}`,
          mfgDate: mfg_date || new Date().toISOString().slice(0, 10),
          expiryDate: expiry_date || new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10),
          quantity: Number(quantity),
          sourceType: source_type || 'DIRECT_PURCHASE',
          sourceReference: `INW-${Date.now().toString().slice(-5)}`,
          movementType: 'STOCK_INWARD',
          referenceType: 'STOCK_INWARD',
          referenceCode: `INW-${Date.now().toString().slice(-5)}`,
          remarks: remarks || 'Manual stock inward',
          performedBy: req.user.full_name,
        });
        await recordAudit(client, {
          user: req.user,
          action: 'STOCK_INWARD',
          module: 'INVENTORY',
          entityType: 'inventory_batch',
          entityId: resIn.batchId,
          updatedValue: { product_id, location_id, quantity },
        });
        return resIn;
      });
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/outward',
  requireRoles(ROLES.INVENTORY_MANAGER, ROLES.CNF_MANAGER, ROLES.SS_MANAGER),
  async (req, res, next) => {
    try {
      const { product_id, location_id, quantity, remarks } = req.body;
      const result = await withTransaction(async (client) => {
        const refCode = `OUT-${Date.now().toString().slice(-5)}`;
        const allocations = await allocateFefoStock(client, {
          productId: Number(product_id),
          locationId: Number(location_id),
          requiredQty: Number(quantity),
          referenceCode: refCode,
          performedBy: req.user.full_name,
          reserveOnly: false,
        });
        await deductFefoDispatchedStock(client, {
          allocations,
          productId: Number(product_id),
          locationId: Number(location_id),
          movementType: 'STOCK_OUTWARD',
          referenceType: 'STOCK_OUTWARD',
          referenceCode: refCode,
          remarks: remarks || 'FEFO Stock outward dispatch',
          performedBy: req.user.full_name,
          fromReserved: false,
        });
        await recordAudit(client, {
          user: req.user,
          action: 'STOCK_OUTWARD_FEFO',
          module: 'INVENTORY',
          entityType: 'inventory_ledger',
          entityId: refCode,
          updatedValue: { product_id, location_id, quantity, allocations },
        });
        return { refCode, allocations };
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/adjust',
  requireRoles(ROLES.INVENTORY_MANAGER, ROLES.CNF_MANAGER, ROLES.SS_MANAGER),
  async (req, res, next) => {
    try {
      const { batch_id, delta_qty, new_status, remarks } = req.body;
      const result = await withTransaction(async (client) => {
        const adj = await adjustBatchStock(client, {
          batchId: Number(batch_id),
          deltaQty: Number(delta_qty || 0),
          newStatus: new_status,
          movementType: 'ADJUSTMENT',
          referenceCode: `ADJ-${Date.now().toString().slice(-5)}`,
          remarks: remarks || 'Inventory stock adjustment',
          performedBy: req.user.full_name,
        });
        await recordAudit(client, {
          user: req.user,
          action: 'STOCK_ADJUSTMENT',
          module: 'INVENTORY',
          entityType: 'inventory_batch',
          entityId: batch_id,
          previousValue: { qty: adj.previousQty },
          updatedValue: { qty: adj.updatedQty, status: adj.status, remarks },
        });
        return adj;
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

// Warehouse Transfers (e.g. C&F -> SS)
router.get('/transfers', async (_req, res, next) => {
  try {
    const { rows } = await query(`
      SELECT t.*,
             fl.name AS from_location_name, fl.code AS from_location_code,
             tl.name AS to_location_name, tl.code AS to_location_code,
             COALESCE(json_agg(json_build_object(
               'id', ti.id, 'product_id', ti.product_id, 'product_name', p.name, 'sku', p.sku,
               'batch_number', ti.batch_number, 'quantity', ti.quantity, 'received_qty', ti.received_qty
             )) FILTER (WHERE ti.id IS NOT NULL), '[]') AS items
      FROM stock_transfers t
      JOIN locations fl ON fl.id = t.from_location_id
      JOIN locations tl ON tl.id = t.to_location_id
      LEFT JOIN stock_transfer_items ti ON ti.transfer_id = t.id
      LEFT JOIN products p ON p.id = ti.product_id
      GROUP BY t.id, fl.id, tl.id
      ORDER BY t.created_at DESC
    `);
    res.json({ transfers: rows });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/transfers',
  requireRoles(ROLES.INVENTORY_MANAGER, ROLES.CNF_MANAGER, ROLES.SS_MANAGER),
  async (req, res, next) => {
    try {
      const { from_location_id, to_location_id, product_id, quantity, vehicle_no, driver_name, remarks } = req.body;
      if (Number(from_location_id) === Number(to_location_id)) {
        return res.status(400).json({ error: 'Source and destination warehouses must be different.' });
      }
      const transfer = await withTransaction(async (client) => {
        const transferNum = `TRN-${Date.now().toString().slice(-6)}`;
        const allocations = await allocateFefoStock(client, {
          productId: Number(product_id),
          locationId: Number(from_location_id),
          requiredQty: Number(quantity),
          referenceCode: transferNum,
          performedBy: req.user.full_name,
          reserveOnly: false,
        });

        await deductFefoDispatchedStock(client, {
          allocations,
          productId: Number(product_id),
          locationId: Number(from_location_id),
          movementType: 'TRANSFER_OUT',
          referenceType: 'STOCK_TRANSFER',
          referenceCode: transferNum,
          remarks: remarks || `Warehouse transfer to location ${to_location_id}`,
          performedBy: req.user.full_name,
          fromReserved: false,
        });

        const tRes = await client.query(
          `INSERT INTO stock_transfers (transfer_number, from_location_id, to_location_id, status, vehicle_no, driver_name, remarks, created_by)
           VALUES ($1,$2,$3,'IN_TRANSIT',$4,$5,$6,$7) RETURNING *`,
          [transferNum, from_location_id, to_location_id, vehicle_no || 'MH-04-TR-5512', driver_name || 'Ramesh Singh', remarks || null, req.user.id]
        );
        const trn = tRes.rows[0];

        for (const alloc of allocations) {
          await client.query(
            `INSERT INTO stock_transfer_items (transfer_id, product_id, batch_id, batch_number, quantity)
             VALUES ($1,$2,$3,$4,$5)`,
            [trn.id, product_id, alloc.batchId, alloc.batchNumber, alloc.qty]
          );
          // Create IN_TRANSIT batch visibility at destination
          await recordStockInward(client, {
            productId: Number(product_id),
            locationId: Number(to_location_id),
            batchNumber: alloc.batchNumber,
            mfgDate: alloc.mfgDate,
            expiryDate: alloc.expiryDate,
            quantity: alloc.qty,
            sourceType: 'TRANSFER',
            sourceReference: transferNum,
            unitCost: alloc.unitCost,
            status: 'IN_TRANSIT',
            movementType: 'STOCK_INWARD',
            referenceType: 'STOCK_TRANSFER',
            referenceCode: transferNum,
            remarks: `In-transit stock from location ${from_location_id}`,
            performedBy: req.user.full_name,
          });
        }

        await recordAudit(client, {
          user: req.user,
          action: 'CREATE_STOCK_TRANSFER',
          module: 'INVENTORY',
          entityType: 'stock_transfer',
          entityId: trn.id,
          updatedValue: { transferNum, from_location_id, to_location_id, quantity, allocations },
        });
        return trn;
      });
      return res.status(201).json({ transfer });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/transfers/:id/receive',
  requireRoles(ROLES.INVENTORY_MANAGER, ROLES.CNF_MANAGER, ROLES.SS_MANAGER),
  async (req, res, next) => {
    try {
      const transferId = Number(req.params.id);
      const result = await withTransaction(async (client) => {
        const { rows: trnRows } = await client.query(
          `SELECT * FROM stock_transfers WHERE id = $1 FOR UPDATE`,
          [transferId]
        );
        if (trnRows.length === 0) {
          throw Object.assign(new Error('Transfer not found.'), { statusCode: 404 });
        }
        const trn = trnRows[0];
        if (trn.status !== 'IN_TRANSIT') {
          throw Object.assign(new Error(`Transfer is already ${trn.status}.`), { statusCode: 400 });
        }

        const { rows: items } = await client.query(
          `SELECT ti.*, b.mfg_date, b.expiry_date, b.unit_cost
           FROM stock_transfer_items ti
           LEFT JOIN inventory_batches b ON b.id = ti.batch_id
           WHERE ti.transfer_id = $1`,
          [transferId]
        );

        for (const item of items) {
          // Remove IN_TRANSIT batch at destination if present
          const inTransitRes = await client.query(
            `SELECT id, mfg_date, expiry_date, unit_cost, quantity FROM inventory_batches
             WHERE batch_number = $1 AND product_id = $2 AND location_id = $3 AND status = 'IN_TRANSIT'`,
            [item.batch_number, item.product_id, trn.to_location_id]
          );
          let mfgDate = item.mfg_date || new Date().toISOString().slice(0, 10);
          let expiryDate = item.expiry_date || new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10);
          let unitCost = item.unit_cost || 100;

          if (inTransitRes.rows.length > 0) {
            const itb = inTransitRes.rows[0];
            mfgDate = itb.mfg_date;
            expiryDate = itb.expiry_date;
            unitCost = itb.unit_cost;
            await client.query(`DELETE FROM inventory_batches WHERE id = $1`, [itb.id]);
          }

          await recordStockInward(client, {
            productId: item.product_id,
            locationId: trn.to_location_id,
            batchNumber: item.batch_number,
            mfgDate,
            expiryDate,
            quantity: item.quantity,
            sourceType: 'TRANSFER',
            sourceReference: trn.transfer_number,
            unitCost,
            status: 'AVAILABLE',
            movementType: 'TRANSFER_IN',
            referenceType: 'STOCK_TRANSFER',
            referenceCode: trn.transfer_number,
            remarks: `Received transfer ${trn.transfer_number}`,
            performedBy: req.user.full_name,
          });

          await client.query(
            `UPDATE stock_transfer_items SET received_qty = $1 WHERE id = $2`,
            [item.quantity, item.id]
          );
        }

        const updated = await client.query(
          `UPDATE stock_transfers SET status = 'RECEIVED', received_date = NOW() WHERE id = $1 RETURNING *`,
          [transferId]
        );
        await recordAudit(client, {
          user: req.user,
          action: 'RECEIVE_STOCK_TRANSFER',
          module: 'INVENTORY',
          entityType: 'stock_transfer',
          entityId: transferId,
          previousValue: { status: 'IN_TRANSIT' },
          updatedValue: { status: 'RECEIVED' },
        });
        return updated.rows[0];
      });
      res.json({ transfer: result });
    } catch (err) {
      next(err);
    }
  }
);

// Physical Verification & Reconciliation
router.get('/verifications', async (_req, res, next) => {
  try {
    const { rows } = await query(`
      SELECT sv.*, l.name AS location_name, p.sku, p.name AS product_name, b.batch_number
      FROM stock_verifications sv
      JOIN locations l ON l.id = sv.location_id
      JOIN products p ON p.id = sv.product_id
      LEFT JOIN inventory_batches b ON b.id = sv.batch_id
      ORDER BY sv.created_at DESC
    `);
    res.json({ verifications: rows });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/verifications',
  requireRoles(ROLES.INVENTORY_MANAGER, ROLES.CNF_MANAGER, ROLES.SS_MANAGER),
  async (req, res, next) => {
    try {
      const { batch_id, physical_qty, remarks } = req.body;
      const verification = await withTransaction(async (client) => {
        const { rows: bRows } = await client.query(`SELECT * FROM inventory_batches WHERE id = $1`, [batch_id]);
        if (bRows.length === 0) throw Object.assign(new Error('Batch not found'), { statusCode: 404 });
        const b = bRows[0];
        const variance = Number(physical_qty) - b.quantity;
        const verNum = `VER-${Date.now().toString().slice(-6)}`;
        const { rows } = await client.query(
          `INSERT INTO stock_verifications
            (verification_number, location_id, product_id, batch_id, system_qty, physical_qty, variance_qty, remarks, verified_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
          [verNum, b.location_id, b.product_id, b.id, b.quantity, Number(physical_qty), variance, remarks || 'Physical cycle count', req.user.full_name]
        );
        return rows[0];
      });
      res.status(201).json({ verification });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/verifications/:id/reconcile',
  requireRoles(ROLES.INVENTORY_MANAGER, ROLES.SUPER_ADMIN),
  async (req, res, next) => {
    try {
      const verId = Number(req.params.id);
      const result = await withTransaction(async (client) => {
        const { rows } = await client.query(`SELECT * FROM stock_verifications WHERE id = $1 FOR UPDATE`, [verId]);
        if (rows.length === 0) throw Object.assign(new Error('Verification record not found'), { statusCode: 404 });
        const sv = rows[0];
        if (sv.reconciled) throw Object.assign(new Error('Already reconciled.'), { statusCode: 400 });

        if (sv.variance_qty !== 0 && sv.batch_id) {
          await adjustBatchStock(client, {
            batchId: sv.batch_id,
            deltaQty: sv.variance_qty,
            movementType: 'RECONCILIATION',
            referenceType: 'VERIFICATION',
            referenceCode: sv.verification_number,
            remarks: `Physical count reconciliation (${sv.verification_number})`,
            performedBy: req.user.full_name,
          });
        }
        const upd = await client.query(
          `UPDATE stock_verifications SET reconciled = TRUE WHERE id = $1 RETURNING *`,
          [verId]
        );
        return upd.rows[0];
      });
      res.json({ verification: result });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
