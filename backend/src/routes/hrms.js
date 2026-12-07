import express from 'express';
import { query } from '../config/db.js';
import { authenticate, requireRoles, ROLES } from '../middleware/auth.js';
import { recordAudit } from '../middleware/audit.js';

const router = express.Router();
router.use(authenticate);

// Employees
router.get('/employees', async (req, res, next) => {
  try {
    const { search = '', category = '', state = '' } = req.query;
    const { rows } = await query(
      `SELECT e.*, m.full_name AS reporting_manager_name
       FROM employees e
       LEFT JOIN employees m ON m.id = e.reporting_manager_id
       WHERE ($1 = '' OR e.full_name ILIKE $1 OR e.employee_code ILIKE $1 OR e.assigned_territory ILIKE $1)
         AND ($2 = '' OR e.category = $2)
         AND ($3 = '' OR e.state = $3)
       ORDER BY e.id ASC`,
      [search ? `%${search}%` : '', category, state]
    );
    res.json({ employees: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/employees', requireRoles(ROLES.HR_MANAGER), async (req, res, next) => {
  try {
    const { employee_code, full_name, department, category, designation, reporting_manager_id, mobile, email, assigned_territory, state, city, joining_date } = req.body;
    const { rows } = await query(
      `INSERT INTO employees (employee_code, full_name, department, category, designation, reporting_manager_id, mobile, email, assigned_territory, state, city, joining_date)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
      [employee_code, full_name, department, category, designation, reporting_manager_id || null, mobile, email, assigned_territory, state, city, joining_date || new Date().toISOString().slice(0, 10)]
    );
    await recordAudit(null, {
      user: req.user,
      action: 'CREATE_EMPLOYEE',
      module: 'HRMS',
      entityType: 'employee',
      entityId: rows[0].id,
      updatedValue: rows[0],
    });
    res.status(201).json({ employee: rows[0] });
  } catch (err) {
    next(err);
  }
});

// Attendance Records
router.get('/attendance', async (req, res, next) => {
  try {
    const { date = '', employeeId = '', status = '' } = req.query;
    const { rows } = await query(
      `SELECT a.*, e.employee_code, e.full_name, e.department, e.category, e.designation, e.assigned_territory, e.state, e.city
       FROM attendance_records a
       JOIN employees e ON e.id = a.employee_id
       WHERE ($1 = '' OR a.attendance_date::text = $1)
         AND ($2 = '' OR a.employee_id::text = $2)
         AND ($3 = '' OR a.attendance_status = $3)
       ORDER BY a.attendance_date DESC, a.punch_in_at DESC NULLS LAST`,
      [date, employeeId, status]
    );
    res.json({ attendance: rows });
  } catch (err) {
    next(err);
  }
});

// Simulated Face + Browser Geolocation Punch In
router.post('/attendance/punch-in', async (req, res, next) => {
  try {
    const { employee_id, latitude, longitude, location_accuracy, face_snapshot_captured, consent_given, notes } = req.body;
    const empId = Number(employee_id || req.user.employee_id);
    if (!empId) {
      return res.status(400).json({ error: 'Employee ID is required for attendance punch-in.' });
    }
    if (!consent_given) {
      return res.status(400).json({ error: 'Explicit user consent is required for camera & GPS demo verification.' });
    }
    const now = new Date();
    const isLate = now.getHours() > 9 || (now.getHours() === 9 && now.getMinutes() > 45);
    const attStatus = isLate ? 'LATE' : 'PRESENT';

    const { rows } = await query(
      `INSERT INTO attendance_records
        (employee_id, attendance_date, punch_in_at, latitude, longitude, location_accuracy, verification_status, face_snapshot_captured, consent_given, attendance_status, late_arrival, notes)
       VALUES ($1, CURRENT_DATE, NOW(), $2, $3, $4, 'SIMULATED_FACE_VERIFIED', $5, TRUE, $6, $7, $8)
       ON CONFLICT (employee_id, attendance_date) DO UPDATE SET
         punch_in_at = COALESCE(attendance_records.punch_in_at, NOW()),
         latitude = EXCLUDED.latitude,
         longitude = EXCLUDED.longitude,
         location_accuracy = EXCLUDED.location_accuracy,
         verification_status = 'SIMULATED_FACE_VERIFIED',
         face_snapshot_captured = EXCLUDED.face_snapshot_captured,
         consent_given = TRUE,
         attendance_status = EXCLUDED.attendance_status,
         late_arrival = EXCLUDED.late_arrival,
         notes = EXCLUDED.notes
       RETURNING *`,
      [
        empId,
        latitude != null ? Number(latitude) : null,
        longitude != null ? Number(longitude) : null,
        location_accuracy != null ? Number(location_accuracy) : null,
        Boolean(face_snapshot_captured),
        attStatus,
        isLate,
        notes || 'Demo simulated face verification + browser GPS punch-in',
      ]
    );

    await recordAudit(null, {
      user: req.user,
      action: 'ATTENDANCE_PUNCH_IN',
      module: 'HRMS',
      entityType: 'attendance',
      entityId: rows[0].id,
      updatedValue: { empId, latitude, longitude, verification: 'SIMULATED_FACE_VERIFIED' },
    });

    res.status(201).json({ record: rows[0] });
  } catch (err) {
    next(err);
  }
});

// Simulated Face + Browser Geolocation Punch Out
router.post('/attendance/punch-out', async (req, res, next) => {
  try {
    const { employee_id, latitude, longitude, notes } = req.body;
    const empId = Number(employee_id || req.user.employee_id);
    if (!empId) {
      return res.status(400).json({ error: 'Employee ID is required.' });
    }

    const existing = await query(
      `SELECT * FROM attendance_records WHERE employee_id = $1 AND attendance_date = CURRENT_DATE`,
      [empId]
    );
    if (existing.rows.length === 0 || !existing.rows[0].punch_in_at) {
      return res.status(400).json({ error: 'No active Punch In found for today.' });
    }
    const rec = existing.rows[0];
    const hours = Math.max(0.1, Number(((Date.now() - new Date(rec.punch_in_at).getTime()) / 3600000).toFixed(2)));
    const earlyDeparture = new Date().getHours() < 17;

    const { rows } = await query(
      `UPDATE attendance_records
       SET punch_out_at = NOW(), punch_out_lat = $1, punch_out_lng = $2,
           working_hours = $3, early_departure = $4,
           attendance_status = CASE WHEN attendance_status = 'MISSED_PUNCH_OUT' THEN 'PRESENT' ELSE attendance_status END,
           notes = COALESCE($5, notes)
       WHERE id = $6 RETURNING *`,
      [
        latitude != null ? Number(latitude) : rec.latitude,
        longitude != null ? Number(longitude) : rec.longitude,
        hours,
        earlyDeparture,
        notes || null,
        rec.id,
      ]
    );

    await recordAudit(null, {
      user: req.user,
      action: 'ATTENDANCE_PUNCH_OUT',
      module: 'HRMS',
      entityType: 'attendance',
      entityId: rec.id,
      updatedValue: { empId, working_hours: hours },
    });

    res.json({ record: rows[0] });
  } catch (err) {
    next(err);
  }
});

// Leave Management
router.get('/leaves', async (_req, res, next) => {
  try {
    const { rows } = await query(`
      SELECT lr.*, e.employee_code, e.full_name, e.department, e.designation
      FROM leave_requests lr
      JOIN employees e ON e.id = lr.employee_id
      ORDER BY lr.created_at DESC
    `);
    res.json({ leaves: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/leaves', async (req, res, next) => {
  try {
    const { employee_id, leave_type, start_date, end_date, days_count, reason } = req.body;
    const empId = Number(employee_id || req.user.employee_id);
    const { rows } = await query(
      `INSERT INTO leave_requests (employee_id, leave_type, start_date, end_date, days_count, reason)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [empId, leave_type || 'CASUAL', start_date, end_date, Number(days_count || 1), reason]
    );
    res.status(201).json({ leave: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.patch('/leaves/:id', requireRoles(ROLES.HR_MANAGER, ROLES.SALES_MANAGER), async (req, res, next) => {
  try {
    const { status } = req.body;
    const { rows } = await query(
      `UPDATE leave_requests SET status = $1, approved_by = $2 WHERE id = $3 RETURNING *`,
      [status, req.user.full_name, req.params.id]
    );
    res.json({ leave: rows[0] });
  } catch (err) {
    next(err);
  }
});

export default router;
