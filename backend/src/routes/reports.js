import express from 'express';
import { query } from '../config/db.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();
router.use(authenticate);

router.get('/hr-sales', async (req, res, next) => {
  try {
    const { fromDate = '', toDate = '', employeeId = '', department = '', state = '', territory = '', managerId = '' } = req.query;

    const [attendanceSummary, fieldSummary, pitchOutcomes, stateFilters] = await Promise.all([
      query(`
        SELECT e.id AS employee_id, e.employee_code, e.full_name, e.department, e.category,
               e.state, e.assigned_territory, m.full_name AS reporting_manager,
               COUNT(a.id)::int AS logged_days,
               COUNT(a.id) FILTER (WHERE a.attendance_status IN ('PRESENT','LATE'))::int AS present_days,
               COUNT(a.id) FILTER (WHERE a.late_arrival = TRUE)::int AS late_arrivals,
               COUNT(a.id) FILTER (WHERE a.attendance_status = 'MISSED_PUNCH_OUT')::int AS missed_punch_outs,
               COALESCE(SUM(a.working_hours), 0)::numeric(8,2) AS total_working_hours,
               COUNT(DISTINCT v.id)::int AS total_visits,
               COUNT(DISTINCT v.id) FILTER (WHERE v.outcome = 'ORDER_GENERATED')::int AS productive_visits,
               COALESCE(SUM(v.order_value), 0)::numeric(14,2) AS sales_generated
        FROM employees e
        LEFT JOIN employees m ON m.id = e.reporting_manager_id
        LEFT JOIN attendance_records a ON a.employee_id = e.id
          AND ($1 = '' OR a.attendance_date >= $1::date)
          AND ($2 = '' OR a.attendance_date <= $2::date)
        LEFT JOIN field_visits v ON v.employee_id = e.id
          AND ($1 = '' OR v.visit_date >= $1::date)
          AND ($2 = '' OR v.visit_date <= $2::date)
        WHERE ($3 = '' OR e.id::text = $3)
          AND ($4 = '' OR e.department = $4)
          AND ($5 = '' OR e.state = $5)
          AND ($6 = '' OR e.assigned_territory ILIKE $6)
          AND ($7 = '' OR e.reporting_manager_id::text = $7)
        GROUP BY e.id, m.full_name
        ORDER BY sales_generated DESC, e.id ASC
      `, [fromDate, toDate, employeeId, department, state, territory ? `%${territory}%` : '', managerId]),

      query(`
        SELECT v.territory, v.state,
               COUNT(*)::int AS total_visits,
               COUNT(*) FILTER (WHERE v.status = 'COMPLETED')::int AS completed_visits,
               COUNT(*) FILTER (WHERE v.outcome = 'ORDER_GENERATED')::int AS orders_generated,
               COALESCE(SUM(v.order_value), 0)::numeric(14,2) AS order_value
        FROM field_visits v
        JOIN employees e ON e.id = v.employee_id
        WHERE ($1 = '' OR v.visit_date >= $1::date)
          AND ($2 = '' OR v.visit_date <= $2::date)
          AND ($3 = '' OR v.employee_id::text = $3)
          AND ($4 = '' OR v.state = $4)
        GROUP BY v.territory, v.state
        ORDER BY order_value DESC
      `, [fromDate, toDate, employeeId, state]),

      query(`
        SELECT outcome, COUNT(*)::int AS count, COALESCE(SUM(order_value), 0)::numeric(14,2) AS value
        FROM field_visits
        GROUP BY outcome
        ORDER BY count DESC
      `),

      query(`
        SELECT DISTINCT state FROM employees WHERE state IS NOT NULL ORDER BY state
      `),
    ]);

    res.json({
      employeeProductivity: attendanceSummary.rows.map((r) => ({
        ...r,
        total_working_hours: Number(r.total_working_hours),
        sales_generated: Number(r.sales_generated),
      })),
      territoryCoverage: fieldSummary.rows.map((r) => ({
        ...r,
        order_value: Number(r.order_value),
      })),
      pitchOutcomes: pitchOutcomes.rows.map((r) => ({
        ...r,
        value: Number(r.value),
      })),
      states: stateFilters.rows.map((r) => r.state),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/export', async (req, res, next) => {
  try {
    const type = req.query.type || 'productivity';
    let rows = [];
    if (type === 'attendance') {
      const r = await query(`
        SELECT a.attendance_date, e.employee_code, e.full_name, e.department, e.state, e.assigned_territory,
               a.punch_in_at, a.punch_out_at, a.attendance_status, a.late_arrival, a.working_hours, a.verification_status
        FROM attendance_records a
        JOIN employees e ON e.id = a.employee_id
        ORDER BY a.attendance_date DESC, e.id ASC
      `);
      rows = r.rows;
    } else if (type === 'visits') {
      const r = await query(`
        SELECT v.visit_code, v.visit_date, e.full_name AS employee_name, v.customer_name, v.city, v.state,
               v.territory, v.purpose, v.outcome, v.order_value, v.status, v.latitude, v.longitude
        FROM field_visits v
        JOIN employees e ON e.id = v.employee_id
        ORDER BY v.visit_date DESC
      `);
      rows = r.rows;
    } else {
      const r = await query(`
        SELECT e.employee_code, e.full_name, e.department, e.designation, e.state, e.assigned_territory,
               COUNT(DISTINCT a.id)::int AS attendance_days,
               COUNT(DISTINCT a.id) FILTER (WHERE a.late_arrival = TRUE)::int AS late_arrivals,
               COALESCE(SUM(a.working_hours), 0)::numeric(8,2) AS working_hours,
               COUNT(DISTINCT v.id)::int AS visits,
               COALESCE(SUM(v.order_value), 0)::numeric(14,2) AS sales_generated
        FROM employees e
        LEFT JOIN attendance_records a ON a.employee_id = e.id
        LEFT JOIN field_visits v ON v.employee_id = e.id
        GROUP BY e.id ORDER BY e.id
      `);
      rows = r.rows;
    }

    if (rows.length === 0) {
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="shreya-agro-${type}.csv"`);
      return res.send('No records found\n');
    }

    const headers = Object.keys(rows[0]);
    const escapeCell = (val) => {
      if (val == null) return '';
      const str = String(val);
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };
    const csv = [
      headers.join(','),
      ...rows.map((row) => headers.map((h) => escapeCell(row[h])).join(',')),
    ].join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="shreya-agro-${type}-report.csv"`);
    return res.send(csv);
  } catch (err) {
    return next(err);
  }
});

export default router;
