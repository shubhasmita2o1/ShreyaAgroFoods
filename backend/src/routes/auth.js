import express from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../config/db.js';
import config from '../config/env.js';
import { authenticate, signToken } from '../middleware/auth.js';
import { recordAudit } from '../middleware/audit.js';

const router = express.Router();

router.get('/demo-accounts', async (_req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT u.id, u.username, u.email, u.full_name, u.role, u.location_id, u.distributor_id, u.employee_id,
              l.name AS location_name, d.business_name AS distributor_name, e.assigned_territory
       FROM users u
       LEFT JOIN locations l ON l.id = u.location_id
       LEFT JOIN distributors d ON d.id = u.distributor_id
       LEFT JOIN employees e ON e.id = u.employee_id
       WHERE u.is_active = TRUE
       ORDER BY u.id ASC`
    );
    res.json({ demoMode: config.demoMode, accounts: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const { identifier, password } = req.body;
    if (!identifier || !password) {
      return res.status(400).json({ error: 'Email/username and password are required.' });
    }
    const { rows } = await query(
      `SELECT u.*, l.name AS location_name, d.business_name AS distributor_name, e.assigned_territory
       FROM users u
       LEFT JOIN locations l ON l.id = u.location_id
       LEFT JOIN distributors d ON d.id = u.distributor_id
       LEFT JOIN employees e ON e.id = u.employee_id
       WHERE (LOWER(u.email) = LOWER($1) OR LOWER(u.username) = LOWER($1)) AND u.is_active = TRUE`,
      [identifier.trim()]
    );
    if (rows.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }
    const user = rows[0];
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const token = signToken(user);
    const { password_hash: _ph, ...safeUser } = user;
    await recordAudit(null, {
      user: safeUser,
      action: 'USER_LOGIN',
      module: 'AUTH',
      entityType: 'user',
      entityId: user.id,
      updatedValue: { role: user.role },
    });
    return res.json({ token, user: safeUser });
  } catch (err) {
    return next(err);
  }
});

router.post('/demo-switch', async (req, res, next) => {
  try {
    if (!config.demoMode) {
      return res.status(403).json({ error: 'Demo role switching is disabled in production mode.' });
    }
    const { role, userId } = req.body;
    const { rows } = await query(
      `SELECT u.*, l.name AS location_name, d.business_name AS distributor_name, e.assigned_territory
       FROM users u
       LEFT JOIN locations l ON l.id = u.location_id
       LEFT JOIN distributors d ON d.id = u.distributor_id
       LEFT JOIN employees e ON e.id = u.employee_id
       WHERE ($1::int IS NOT NULL AND u.id = $1) OR ($2::text IS NOT NULL AND u.role = $2)
       ORDER BY u.id ASC LIMIT 1`,
      [userId || null, role || null]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Demo account not found.' });
    }
    const user = rows[0];
    const token = signToken(user);
    const { password_hash: _ph, ...safeUser } = user;

    await recordAudit(null, {
      user: safeUser,
      action: 'DEMO_ROLE_SWITCH',
      module: 'DEMO',
      entityType: 'user',
      entityId: user.id,
      updatedValue: { role: user.role },
    });

    return res.json({ token, user: safeUser });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', authenticate, async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT u.id, u.username, u.email, u.full_name, u.role, u.location_id, u.distributor_id, u.employee_id,
              l.name AS location_name, d.business_name AS distributor_name, e.assigned_territory
       FROM users u
       LEFT JOIN locations l ON l.id = u.location_id
       LEFT JOIN distributors d ON d.id = u.distributor_id
       LEFT JOIN employees e ON e.id = u.employee_id
       WHERE u.id = $1`,
      [req.user.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }
    return res.json({ user: rows[0] });
  } catch (err) {
    return next(err);
  }
});

export default router;
