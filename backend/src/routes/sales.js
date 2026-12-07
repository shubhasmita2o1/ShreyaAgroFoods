import express from 'express';
import { query, withTransaction } from '../config/db.js';
import { authenticate, requireRoles, ROLES } from '../middleware/auth.js';
import { recordAudit } from '../middleware/audit.js';
import {
  createSalesOrderService,
  approveAndReserveOrderService,
  dispatchSalesOrderService,
} from '../services/salesWorkflow.js';

const router = express.Router();
router.use(authenticate);

// Sales Orders List
router.get('/orders', async (req, res, next) => {
  try {
    const { status = '', distributorId = '', search = '' } = req.query;
    const effDistId = req.user.role === ROLES.DISTRIBUTOR ? String(req.user.distributor_id) : distributorId;

    const { rows } = await query(
      `SELECT so.*,
              d.code AS distributor_code, d.business_name AS distributor_name, d.city, d.state, d.territory,
              d.credit_limit, d.outstanding_balance,
              l.name AS fulfilling_location_name, l.code AS fulfilling_location_code,
              e.full_name AS sales_exec_name,
              COALESCE(json_agg(json_build_object(
                'id', soi.id, 'product_id', soi.product_id, 'product_name', p.name, 'sku', p.sku,
                'ordered_qty', soi.ordered_qty, 'reserved_qty', soi.reserved_qty, 'dispatched_qty', soi.dispatched_qty,
                'unit_price', soi.unit_price, 'discount_pct', soi.discount_pct, 'line_total', soi.line_total,
                'fefo_allocations', soi.fefo_allocations
              )) FILTER (WHERE soi.id IS NOT NULL), '[]') AS items
       FROM sales_orders so
       JOIN distributors d ON d.id = so.distributor_id
       JOIN locations l ON l.id = so.fulfilling_location_id
       LEFT JOIN employees e ON e.id = so.sales_executive_id
       LEFT JOIN sales_order_items soi ON soi.sales_order_id = so.id
       LEFT JOIN products p ON p.id = soi.product_id
       WHERE ($1 = '' OR so.status = $1)
         AND ($2 = '' OR so.distributor_id::text = $2)
         AND ($3 = '' OR so.order_number ILIKE $3 OR d.business_name ILIKE $3)
       GROUP BY so.id, d.id, l.id, e.id
       ORDER BY so.created_at DESC, so.id DESC`,
      [status, effDistId, search ? `%${search}%` : '']
    );
    res.json({ orders: rows });
  } catch (err) {
    next(err);
  }
});

// Create Sales Order
router.post(
  '/orders',
  requireRoles(ROLES.DISTRIBUTOR, ROLES.SALES_EXECUTIVE, ROLES.SALES_MANAGER, ROLES.SS_MANAGER),
  async (req, res, next) => {
    try {
      const { distributor_id, fulfilling_location_id, items, notes } = req.body;
      const distId = req.user.role === ROLES.DISTRIBUTOR ? req.user.distributor_id : Number(distributor_id);
      if (!distId || !items || items.length === 0) {
        return res.status(400).json({ error: 'Distributor and at least one product item are required.' });
      }
      const order = await withTransaction((client) =>
        createSalesOrderService(client, {
          distributorId: distId,
          fulfillingLocationId: fulfilling_location_id ? Number(fulfilling_location_id) : null,
          salesExecutiveId: req.user.employee_id || null,
          items,
          notes,
          user: req.user,
        })
      );
      return res.status(201).json({ order });
    } catch (err) {
      return next(err);
    }
  }
);

// Approve & Reserve Stock using FEFO
router.post(
  '/orders/:id/approve-reserve',
  requireRoles(ROLES.SALES_MANAGER, ROLES.SS_MANAGER, ROLES.CNF_MANAGER, ROLES.INVENTORY_MANAGER),
  async (req, res, next) => {
    try {
      const order = await withTransaction((client) =>
        approveAndReserveOrderService(client, {
          orderId: Number(req.params.id),
          user: req.user,
          overrideCredit: Boolean(req.body?.override_credit),
        })
      );
      res.json({ order });
    } catch (err) {
      next(err);
    }
  }
);

// Dispatch (Full or Partial) + Stock Deduction + Invoice Generation
router.post(
  '/orders/:id/dispatch',
  requireRoles(ROLES.SS_MANAGER, ROLES.CNF_MANAGER, ROLES.INVENTORY_MANAGER, ROLES.SALES_MANAGER),
  async (req, res, next) => {
    try {
      const { transporter_name, vehicle_number, lr_number, item_quantities } = req.body || {};
      const result = await withTransaction((client) =>
        dispatchSalesOrderService(client, {
          orderId: Number(req.params.id),
          transporterName: transporter_name,
          vehicleNumber: vehicle_number,
          lrNumber: lr_number,
          itemQuantities: item_quantities,
          user: req.user,
        })
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

// Dispatches & Delivery POD
router.get('/dispatches', async (_req, res, next) => {
  try {
    const { rows } = await query(`
      SELECT dp.*, so.order_number, d.business_name AS distributor_name, d.city, d.state,
             l.name AS from_location_name
      FROM dispatches dp
      JOIN sales_orders so ON so.id = dp.sales_order_id
      JOIN distributors d ON d.id = dp.distributor_id
      JOIN locations l ON l.id = dp.from_location_id
      ORDER BY dp.dispatch_date DESC, dp.id DESC
    `);
    res.json({ dispatches: rows });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/dispatches/:id/pod',
  requireRoles(ROLES.DISTRIBUTOR, ROLES.SS_MANAGER, ROLES.CNF_MANAGER, ROLES.SALES_MANAGER, ROLES.SALES_EXECUTIVE),
  async (req, res, next) => {
    try {
      const { pod_signed_by, pod_remarks } = req.body;
      const result = await withTransaction(async (client) => {
        const { rows } = await client.query(
          `UPDATE dispatches
           SET status = 'DELIVERED', delivered_at = NOW(), pod_signed_by = $1, pod_remarks = $2
           WHERE id = $3 RETURNING *`,
          [pod_signed_by || req.user.full_name, pod_remarks || 'Delivered in good condition', req.params.id]
        );
        if (rows.length === 0) throw Object.assign(new Error('Dispatch not found'), { statusCode: 404 });
        const dsp = rows[0];
        await client.query(
          `UPDATE sales_orders SET status = 'DELIVERED' WHERE id = $1 AND status = 'DISPATCHED'`,
          [dsp.sales_order_id]
        );
        await recordAudit(client, {
          user: req.user,
          action: 'CONFIRM_DELIVERY_POD',
          module: 'SALES',
          entityType: 'dispatch',
          entityId: dsp.id,
          updatedValue: { status: 'DELIVERED', pod_signed_by },
        });
        return dsp;
      });
      res.json({ dispatch: result });
    } catch (err) {
      next(err);
    }
  }
);

// Invoices & Payment Tracking
router.get('/invoices', async (req, res, next) => {
  try {
    const effDistId = req.user.role === ROLES.DISTRIBUTOR ? String(req.user.distributor_id) : '';
    const { rows } = await query(
      `SELECT inv.*, so.order_number, d.business_name AS distributor_name, d.code AS distributor_code
       FROM invoices inv
       JOIN sales_orders so ON so.id = inv.sales_order_id
       JOIN distributors d ON d.id = inv.distributor_id
       WHERE ($1 = '' OR inv.distributor_id::text = $1)
       ORDER BY inv.created_at DESC, inv.id DESC`,
      [effDistId]
    );
    res.json({ invoices: rows });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/invoices/:id/payments',
  requireRoles(ROLES.DISTRIBUTOR, ROLES.SALES_MANAGER, ROLES.SS_MANAGER),
  async (req, res, next) => {
    try {
      const { amount, payment_mode, reference_utr } = req.body;
      const result = await withTransaction(async (client) => {
        const { rows: invRows } = await client.query(`SELECT * FROM invoices WHERE id = $1 FOR UPDATE`, [req.params.id]);
        if (invRows.length === 0) throw Object.assign(new Error('Invoice not found'), { statusCode: 404 });
        const inv = invRows[0];
        const pending = Number(inv.total_amount) - Number(inv.paid_amount);
        const payAmt = Math.min(pending, Number(amount || pending));
        if (payAmt <= 0) throw Object.assign(new Error('Invoice is already settled.'), { statusCode: 400 });

        const payNum = `PAY-${Date.now().toString().slice(-6)}`;
        const { rows: payRows } = await client.query(
          `INSERT INTO payments (payment_number, invoice_id, distributor_id, amount, payment_mode, reference_utr, recorded_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
          [payNum, inv.id, inv.distributor_id, payAmt.toFixed(2), payment_mode || 'DEMO_SETTLEMENT', reference_utr || `DEMO-UTR-${Date.now().toString().slice(-5)}`, req.user.full_name]
        );

        const newPaid = Number(inv.paid_amount) + payAmt;
        const invStatus = newPaid >= Number(inv.total_amount) - 0.01 ? 'PAID' : 'PARTIAL';
        await client.query(`UPDATE invoices SET paid_amount = $1, status = $2 WHERE id = $3`, [newPaid.toFixed(2), invStatus, inv.id]);
        await client.query(`UPDATE sales_orders SET payment_status = $1 WHERE id = $2`, [invStatus, inv.sales_order_id]);
        await client.query(
          `UPDATE distributors SET outstanding_balance = GREATEST(0, outstanding_balance - $1) WHERE id = $2`,
          [payAmt.toFixed(2), inv.distributor_id]
        );

        await recordAudit(client, {
          user: req.user,
          action: 'RECORD_INVOICE_PAYMENT',
          module: 'SALES',
          entityType: 'invoice',
          entityId: inv.id,
          updatedValue: { payNum, payAmt, invStatus },
        });

        return { payment: payRows[0], invoiceStatus: invStatus };
      });
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

// Sales Returns & Credit Notes
router.get('/returns', async (_req, res, next) => {
  try {
    const { rows } = await query(`
      SELECT sr.*, d.business_name AS distributor_name, l.name AS location_name, p.sku, p.name AS product_name
      FROM sales_returns sr
      JOIN distributors d ON d.id = sr.distributor_id
      JOIN locations l ON l.id = sr.location_id
      JOIN products p ON p.id = sr.product_id
      ORDER BY sr.created_at DESC
    `);
    res.json({ returns: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/returns', async (req, res, next) => {
  try {
    const { distributor_id, location_id, product_id, batch_number, quantity, reason, credit_amount } = req.body;
    const retNum = `RET-${Date.now().toString().slice(-6)}`;
    const { rows } = await query(
      `INSERT INTO sales_returns (return_number, distributor_id, location_id, product_id, batch_number, quantity, reason, credit_amount)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [retNum, distributor_id, location_id, product_id, batch_number || null, Number(quantity), reason, Number(credit_amount || 0)]
    );
    res.status(201).json({ salesReturn: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.patch('/returns/:id/approve', requireRoles(ROLES.SALES_MANAGER, ROLES.SS_MANAGER), async (req, res, next) => {
  try {
    const cnNum = `CN-${Date.now().toString().slice(-6)}`;
    const { rows } = await query(
      `UPDATE sales_returns SET status = 'APPROVED', credit_note_number = $1 WHERE id = $2 RETURNING *`,
      [cnNum, req.params.id]
    );
    res.json({ salesReturn: rows[0] });
  } catch (err) {
    next(err);
  }
});

// State-wise & Territory-wise Sales Reports
router.get('/reports/geo', async (_req, res, next) => {
  try {
    const [byState, byTerritory] = await Promise.all([
      query(`
        SELECT d.state, COUNT(DISTINCT d.id)::int AS distributor_count,
               COUNT(so.id)::int AS order_count,
               COALESCE(SUM(so.total_amount), 0)::numeric(14,2) AS total_sales,
               COALESCE(SUM(d.outstanding_balance), 0)::numeric(14,2) AS outstanding
        FROM distributors d
        LEFT JOIN sales_orders so ON so.distributor_id = d.id AND so.status != 'CANCELLED'
        GROUP BY d.state ORDER BY total_sales DESC
      `),
      query(`
        SELECT d.territory, d.state,
               COUNT(so.id)::int AS order_count,
               COALESCE(SUM(so.total_amount), 0)::numeric(14,2) AS total_sales
        FROM distributors d
        LEFT JOIN sales_orders so ON so.distributor_id = d.id AND so.status != 'CANCELLED'
        GROUP BY d.territory, d.state ORDER BY total_sales DESC LIMIT 15
      `),
    ]);
    res.json({ byState: byState.rows, byTerritory: byTerritory.rows });
  } catch (err) {
    next(err);
  }
});

export default router;
