import express from 'express';
import { query } from '../config/db.js';
import { authenticate, requireRoles, ROLES } from '../middleware/auth.js';
import { recordAudit } from '../middleware/audit.js';

const router = express.Router();
router.use(authenticate);

// A. C&F MANAGEMENT
router.get('/cnf', async (req, res, next) => {
  try {
    const { search = '', state = '' } = req.query;
    const { rows } = await query(
      `SELECT l.*,
              COALESCE(SUM(CASE WHEN b.status = 'AVAILABLE' THEN b.quantity - b.reserved_qty ELSE 0 END), 0)::int AS available_units,
              COALESCE(SUM(CASE WHEN b.status IN ('AVAILABLE','RESERVED') THEN b.quantity * p.distributor_price ELSE 0 END), 0)::numeric(14,2) AS stock_value,
              COUNT(DISTINCT ss.id)::int AS mapped_ss_count
       FROM locations l
       LEFT JOIN inventory_batches b ON b.location_id = l.id
       LEFT JOIN products p ON p.id = b.product_id
       LEFT JOIN locations ss ON ss.parent_cnf_id = l.id AND ss.type = 'SS'
       WHERE l.type = 'CNF'
         AND ($1 = '' OR l.name ILIKE $1 OR l.code ILIKE $1 OR l.city ILIKE $1)
         AND ($2 = '' OR l.state = $2)
       GROUP BY l.id
       ORDER BY l.id ASC`,
      [search ? `%${search}%` : '', state]
    );
    res.json({ cnfs: rows });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/cnf',
  requireRoles(ROLES.INVENTORY_MANAGER, ROLES.CNF_MANAGER),
  async (req, res, next) => {
    try {
      const { code, name, business_name, gstin, contact_person, mobile, email, address, city, state, pin_code, territory, warehouse_area_sqft, capacity_cartons } = req.body;
      const { rows } = await query(
        `INSERT INTO locations (code, name, type, business_name, gstin, contact_person, mobile, email, address, city, state, pin_code, territory, warehouse_area_sqft, capacity_cartons)
         VALUES ($1,$2,'CNF',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
        [code, name, business_name, gstin, contact_person, mobile, email, address, city, state, pin_code, territory, Number(warehouse_area_sqft || 25000), Number(capacity_cartons || 40000)]
      );
      await recordAudit(null, {
        user: req.user,
        action: 'REGISTER_CNF',
        module: 'CNF',
        entityType: 'location',
        entityId: rows[0].id,
        updatedValue: rows[0],
      });
      res.status(201).json({ cnf: rows[0] });
    } catch (err) {
      next(err);
    }
  }
);

// B. SS MANAGEMENT
router.get('/ss', async (req, res, next) => {
  try {
    const { search = '', state = '' } = req.query;
    const { rows } = await query(
      `SELECT l.*,
              cnf.name AS parent_cnf_name, cnf.code AS parent_cnf_code,
              COALESCE(SUM(CASE WHEN b.status = 'AVAILABLE' THEN b.quantity - b.reserved_qty ELSE 0 END), 0)::int AS available_units,
              COALESCE(SUM(CASE WHEN b.status IN ('AVAILABLE','RESERVED') THEN b.quantity * p.distributor_price ELSE 0 END), 0)::numeric(14,2) AS stock_value,
              COUNT(DISTINCT d.id)::int AS distributor_count
       FROM locations l
       LEFT JOIN locations cnf ON cnf.id = l.parent_cnf_id
       LEFT JOIN inventory_batches b ON b.location_id = l.id
       LEFT JOIN products p ON p.id = b.product_id
       LEFT JOIN distributors d ON d.assigned_ss_id = l.id
       WHERE l.type = 'SS'
         AND ($1 = '' OR l.name ILIKE $1 OR l.code ILIKE $1 OR l.city ILIKE $1 OR l.territory ILIKE $1)
         AND ($2 = '' OR l.state = $2)
       GROUP BY l.id, cnf.id
       ORDER BY l.id ASC`,
      [search ? `%${search}%` : '', state]
    );
    res.json({ superStockists: rows });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/ss',
  requireRoles(ROLES.INVENTORY_MANAGER, ROLES.SS_MANAGER, ROLES.CNF_MANAGER),
  async (req, res, next) => {
    try {
      const { code, name, business_name, gstin, contact_person, mobile, email, address, city, state, pin_code, territory, parent_cnf_id, credit_limit } = req.body;
      const { rows } = await query(
        `INSERT INTO locations (code, name, type, business_name, gstin, contact_person, mobile, email, address, city, state, pin_code, territory, parent_cnf_id, credit_limit)
         VALUES ($1,$2,'SS',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
        [code, name, business_name, gstin, contact_person, mobile, email, address, city, state, pin_code, territory, parent_cnf_id || null, Number(credit_limit || 1500000)]
      );
      await recordAudit(null, {
        user: req.user,
        action: 'REGISTER_SS',
        module: 'SS',
        entityType: 'location',
        entityId: rows[0].id,
        updatedValue: rows[0],
      });
      res.status(201).json({ ss: rows[0] });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/ss/replenishments', async (_req, res, next) => {
  try {
    const { rows } = await query(`
      SELECT r.*, ss.name AS ss_name, ss.code AS ss_code, cnf.name AS cnf_name, p.sku, p.name AS product_name
      FROM replenishment_requests r
      JOIN locations ss ON ss.id = r.ss_location_id
      JOIN locations cnf ON cnf.id = r.cnf_location_id
      JOIN products p ON p.id = r.product_id
      ORDER BY r.created_at DESC
    `);
    res.json({ requests: rows });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/ss/replenishments',
  requireRoles(ROLES.SS_MANAGER, ROLES.INVENTORY_MANAGER),
  async (req, res, next) => {
    try {
      const { ss_location_id, cnf_location_id, product_id, requested_qty, notes } = req.body;
      const reqNum = `REQ-SS-${Date.now().toString().slice(-5)}`;
      const { rows } = await query(
        `INSERT INTO replenishment_requests (request_number, ss_location_id, cnf_location_id, product_id, requested_qty, notes, requested_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [reqNum, ss_location_id, cnf_location_id, product_id, Number(requested_qty), notes || null, req.user.full_name]
      );
      res.status(201).json({ request: rows[0] });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/ss/replenishments/:id',
  requireRoles(ROLES.CNF_MANAGER, ROLES.INVENTORY_MANAGER),
  async (req, res, next) => {
    try {
      const { status, approved_qty } = req.body;
      const { rows } = await query(
        `UPDATE replenishment_requests SET status = $1, approved_qty = COALESCE($2, requested_qty)
         WHERE id = $3 RETURNING *`,
        [status, approved_qty || null, req.params.id]
      );
      res.json({ request: rows[0] });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/all-warehouses', async (_req, res, next) => {
  try {
    const { rows } = await query(`SELECT id, code, name, type, city, state, parent_cnf_id FROM locations ORDER BY type, id`);
    res.json({ locations: rows });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/details', async (req, res, next) => {
  try {
    const locId = Number(req.params.id);
    const [locRes, stockRes, ledgerRes, transfersRes] = await Promise.all([
      query(`SELECT * FROM locations WHERE id = $1`, [locId]),
      query(`
        SELECT p.id AS product_id, p.sku, p.name AS product_name, p.category, p.distributor_price,
               COALESCE(SUM(CASE WHEN b.status = 'AVAILABLE' THEN b.quantity - b.reserved_qty ELSE 0 END), 0)::int AS available_qty,
               COALESCE(SUM(b.reserved_qty), 0)::int AS reserved_qty,
               COALESCE(SUM(CASE WHEN b.status = 'IN_TRANSIT' THEN b.quantity ELSE 0 END), 0)::int AS in_transit_qty
        FROM inventory_batches b
        JOIN products p ON p.id = b.product_id
        WHERE b.location_id = $1
        GROUP BY p.id
        ORDER BY p.name
      `, [locId]),
      query(`
        SELECT il.*, p.sku, p.name AS product_name
        FROM inventory_ledger il
        JOIN products p ON p.id = il.product_id
        WHERE il.location_id = $1
        ORDER BY il.created_at DESC LIMIT 30
      `, [locId]),
      query(`
        SELECT t.*, fl.name AS from_name, tl.name AS to_name
        FROM stock_transfers t
        JOIN locations fl ON fl.id = t.from_location_id
        JOIN locations tl ON tl.id = t.to_location_id
        WHERE t.from_location_id = $1 OR t.to_location_id = $1
        ORDER BY t.created_at DESC LIMIT 20
      `, [locId]),
    ]);
    if (locRes.rows.length === 0) return res.status(404).json({ error: 'Location not found' });
    res.json({
      location: locRes.rows[0],
      stock: stockRes.rows,
      ledger: ledgerRes.rows,
      transfers: transfersRes.rows,
    });
  } catch (err) {
    next(err);
  }
});

// C. DISTRIBUTOR MANAGEMENT
router.get('/distributors', async (req, res, next) => {
  try {
    const { search = '', state = '' } = req.query;
    const { rows } = await query(
      `SELECT d.*,
              ss.name AS assigned_ss_name, ss.code AS assigned_ss_code,
              cnf.name AS assigned_cnf_name,
              COUNT(so.id)::int AS total_orders,
              COALESCE(SUM(so.total_amount) FILTER (WHERE so.status != 'CANCELLED'), 0)::numeric(14,2) AS total_sales_value
       FROM distributors d
       LEFT JOIN locations ss ON ss.id = d.assigned_ss_id
       LEFT JOIN locations cnf ON cnf.id = d.assigned_cnf_id
       LEFT JOIN sales_orders so ON so.distributor_id = d.id
       WHERE ($1 = '' OR d.business_name ILIKE $1 OR d.code ILIKE $1 OR d.city ILIKE $1 OR d.gstin ILIKE $1)
         AND ($2 = '' OR d.state = $2)
       GROUP BY d.id, ss.id, cnf.id
       ORDER BY d.id ASC`,
      [search ? `%${search}%` : '', state]
    );
    res.json({ distributors: rows });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/distributors',
  requireRoles(ROLES.SALES_MANAGER, ROLES.SS_MANAGER, ROLES.INVENTORY_MANAGER),
  async (req, res, next) => {
    try {
      const {
        code, business_name, gstin, contact_person, mobile, email,
        address, city, state, pin_code, territory,
        assigned_ss_id, assigned_cnf_id, price_tier, credit_limit, payment_terms,
      } = req.body;
      const { rows } = await query(
        `INSERT INTO distributors
          (code, business_name, gstin, contact_person, mobile, email, address, city, state, pin_code, territory, assigned_ss_id, assigned_cnf_id, price_tier, credit_limit, payment_terms)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING *`,
        [
          code, business_name, gstin, contact_person, mobile, email,
          address, city, state, pin_code, territory,
          assigned_ss_id || null, assigned_cnf_id || null,
          price_tier || 'STANDARD', Number(credit_limit || 500000),
          payment_terms || '30 Days Credit',
        ]
      );
      await recordAudit(null, {
        user: req.user,
        action: 'REGISTER_DISTRIBUTOR',
        module: 'DISTRIBUTOR',
        entityType: 'distributor',
        entityId: rows[0].id,
        updatedValue: rows[0],
      });
      res.status(201).json({ distributor: rows[0] });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/distributors/:id/details', async (req, res, next) => {
  try {
    const distId = Number(req.params.id);
    const [distRes, ordersRes, returnsRes, invoicesRes] = await Promise.all([
      query(`
        SELECT d.*, ss.name AS assigned_ss_name, cnf.name AS assigned_cnf_name
        FROM distributors d
        LEFT JOIN locations ss ON ss.id = d.assigned_ss_id
        LEFT JOIN locations cnf ON cnf.id = d.assigned_cnf_id
        WHERE d.id = $1
      `, [distId]),
      query(`SELECT * FROM sales_orders WHERE distributor_id = $1 ORDER BY order_date DESC LIMIT 20`, [distId]),
      query(`SELECT sr.*, p.name AS product_name FROM sales_returns sr JOIN products p ON p.id = sr.product_id WHERE sr.distributor_id = $1 ORDER BY sr.created_at DESC`, [distId]),
      query(`SELECT * FROM invoices WHERE distributor_id = $1 ORDER BY invoice_date DESC LIMIT 20`, [distId]),
    ]);
    if (distRes.rows.length === 0) return res.status(404).json({ error: 'Distributor not found' });
    res.json({
      distributor: distRes.rows[0],
      orders: ordersRes.rows,
      returns: returnsRes.rows,
      invoices: invoicesRes.rows,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
