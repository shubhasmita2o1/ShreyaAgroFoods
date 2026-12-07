import express from 'express';
import { query } from '../config/db.js';
import { authenticate } from '../middleware/auth.js';
import { recordAudit } from '../middleware/audit.js';

const router = express.Router();
router.use(authenticate);

function haversineKm(lat1, lon1, lat2, lon2) {
  if ([lat1, lon1, lat2, lon2].some((v) => v == null || Number.isNaN(Number(v)))) return 0;
  const toRad = (deg) => (Number(deg) * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// List Field Visits with Date & Employee Filters
router.get('/visits', async (req, res, next) => {
  try {
    const { date = '', employeeId = '', status = '' } = req.query;
    const { rows } = await query(
      `SELECT v.*, e.employee_code, e.full_name AS employee_name, e.mobile AS employee_mobile, e.assigned_territory
       FROM field_visits v
       JOIN employees e ON e.id = v.employee_id
       WHERE ($1 = '' OR v.visit_date::text = $1)
         AND ($2 = '' OR v.employee_id::text = $2)
         AND ($3 = '' OR v.status = $3)
       ORDER BY v.visit_date DESC, v.employee_id ASC, v.visit_sequence ASC`,
      [date, employeeId, status]
    );
    res.json({ visits: rows });
  } catch (err) {
    next(err);
  }
});

// Manager Field Force Dashboard Summary & Checkpoint Distance (Strictly from Actual Checkpoints)
router.get('/summary', async (req, res, next) => {
  try {
    const targetDate = req.query.date || new Date().toISOString().slice(0, 10);
    const employeeId = req.query.employeeId || '';

    const [execsRes, punchedRes, visitsRes, todayAllRes] = await Promise.all([
      query(`SELECT id, employee_code, full_name, assigned_territory, city, state FROM employees WHERE category = 'Sales Executive' ORDER BY id`),
      query(`
        SELECT a.*, e.employee_code, e.full_name, e.assigned_territory
        FROM attendance_records a
        JOIN employees e ON e.id = a.employee_id
        WHERE a.attendance_date = $1 AND e.category = 'Sales Executive'
      `, [targetDate]),
      query(`
        SELECT v.*, e.employee_code, e.full_name AS employee_name, e.assigned_territory
        FROM field_visits v
        JOIN employees e ON e.id = v.employee_id
        WHERE v.visit_date = $1
          AND ($2 = '' OR v.employee_id::text = $2)
        ORDER BY v.employee_id ASC, v.visit_sequence ASC
      `, [targetDate, employeeId]),
      query(`
        SELECT
          COUNT(*)::int AS total_visits,
          COUNT(*) FILTER (WHERE status = 'COMPLETED')::int AS completed_visits,
          COUNT(*) FILTER (WHERE status IN ('ACTIVE','PLANNED'))::int AS pending_visits,
          COUNT(*) FILTER (WHERE outcome = 'ORDER_GENERATED')::int AS orders_generated,
          COALESCE(SUM(order_value), 0)::numeric(14,2) AS total_order_value
        FROM field_visits
        WHERE visit_date = $1
      `, [targetDate]),
    ]);

    // Compute checkpoint-to-checkpoint distance strictly from actual recorded punch-in + visit coordinates
    const punchMap = new Map();
    for (const p of punchedRes.rows) {
      punchMap.set(p.employee_id, p);
    }

    const visitsByEmp = new Map();
    for (const v of visitsRes.rows) {
      if (!visitsByEmp.has(v.employee_id)) visitsByEmp.set(v.employee_id, []);
      visitsByEmp.get(v.employee_id).push(v);
    }

    const employeeMetrics = execsRes.rows.map((emp) => {
      const att = punchMap.get(emp.id);
      const empVisits = visitsByEmp.get(emp.id) || [];
      const points = [];
      if (att?.latitude && att?.longitude) {
        points.push({ lat: Number(att.latitude), lng: Number(att.longitude) });
      }
      for (const v of empVisits) {
        if (v.latitude && v.longitude) {
          points.push({ lat: Number(v.latitude), lng: Number(v.longitude) });
        }
      }
      let checkpointDistanceKm = 0;
      for (let i = 1; i < points.length; i++) {
        checkpointDistanceKm += haversineKm(points[i - 1].lat, points[i - 1].lng, points[i].lat, points[i].lng);
      }
      return {
        ...emp,
        punched_in: Boolean(att?.punch_in_at),
        punch_in_at: att?.punch_in_at || null,
        punch_in_lat: att?.latitude ? Number(att.latitude) : null,
        punch_in_lng: att?.longitude ? Number(att.longitude) : null,
        visit_count: empVisits.length,
        completed_count: empVisits.filter((v) => v.status === 'COMPLETED').length,
        orders_generated: empVisits.filter((v) => v.outcome === 'ORDER_GENERATED').length,
        order_value: empVisits.reduce((acc, v) => acc + Number(v.order_value || 0), 0),
        checkpoint_distance_km: Number(checkpointDistanceKm.toFixed(2)),
        checkpoint_samples: points.length,
      };
    });

    res.json({
      date: targetDate,
      kpis: {
        totalFieldForce: execsRes.rows.length,
        punchedInCount: punchedRes.rows.filter((r) => r.punch_in_at).length,
        onFieldActiveCount: punchedRes.rows.filter((r) => r.punch_in_at && !r.punch_out_at).length,
        ...todayAllRes.rows[0],
        totalOrderValue: Number(todayAllRes.rows[0].total_order_value),
      },
      employeeMetrics,
      visits: visitsRes.rows,
      punchCheckpoints: punchedRes.rows,
    });
  } catch (err) {
    next(err);
  }
});

// Start Field Customer Visit
router.post('/visits/start', async (req, res, next) => {
  try {
    const {
      employee_id, customer_name, shop_address, city, state, territory,
      purpose, sales_pitch, visit_notes, latitude, longitude, location_accuracy,
    } = req.body;

    const empId = Number(employee_id || req.user.employee_id);
    if (!empId || !customer_name || !shop_address) {
      return res.status(400).json({ error: 'Employee, customer name, and shop address are required.' });
    }

    const seqRes = await query(
      `SELECT COALESCE(MAX(visit_sequence), 0)::int + 1 AS next_seq
       FROM field_visits WHERE employee_id = $1 AND visit_date = CURRENT_DATE`,
      [empId]
    );
    const visitCode = `VIS-${Date.now().toString().slice(-6)}`;

    const { rows } = await query(
      `INSERT INTO field_visits
        (visit_code, employee_id, visit_date, visit_sequence, customer_name, shop_address, city, state, territory, purpose, sales_pitch, visit_notes, outcome, latitude, longitude, location_accuracy, status)
       VALUES ($1,$2,CURRENT_DATE,$3,$4,$5,$6,$7,$8,$9,$10,$11,'IN_PROGRESS',$12,$13,$14,'ACTIVE')
       RETURNING *`,
      [
        visitCode, empId, seqRes.rows[0].next_seq, customer_name, shop_address,
        city || null, state || null, territory || null,
        purpose || 'Order Collection', sales_pitch || null, visit_notes || null,
        latitude != null ? Number(latitude) : null,
        longitude != null ? Number(longitude) : null,
        location_accuracy != null ? Number(location_accuracy) : null,
      ]
    );

    await recordAudit(null, {
      user: req.user,
      action: 'START_FIELD_VISIT',
      module: 'FIELD_FORCE',
      entityType: 'field_visit',
      entityId: rows[0].id,
      updatedValue: { visitCode, customer_name, latitude, longitude },
    });

    res.status(201).json({ visit: rows[0] });
  } catch (err) {
    next(err);
  }
});

// End Field Customer Visit
router.post('/visits/:id/end', async (req, res, next) => {
  try {
    const { outcome, order_value, sales_pitch, visit_notes } = req.body;
    const { rows } = await query(
      `UPDATE field_visits
       SET status = 'COMPLETED',
           ended_at = NOW(),
           outcome = COALESCE($1, outcome),
           order_value = COALESCE($2, order_value),
           sales_pitch = COALESCE($3, sales_pitch),
           visit_notes = COALESCE($4, visit_notes)
       WHERE id = $5 RETURNING *`,
      [outcome || 'DEMO_COMPLETED', order_value != null ? Number(order_value) : 0, sales_pitch || null, visit_notes || null, req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Visit not found.' });

    await recordAudit(null, {
      user: req.user,
      action: 'END_FIELD_VISIT',
      module: 'FIELD_FORCE',
      entityType: 'field_visit',
      entityId: rows[0].id,
      updatedValue: { outcome: rows[0].outcome, order_value: rows[0].order_value },
    });

    res.json({ visit: rows[0] });
  } catch (err) {
    next(err);
  }
});

export default router;
