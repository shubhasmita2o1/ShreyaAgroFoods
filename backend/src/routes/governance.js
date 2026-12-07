import express from 'express';
import { query } from '../config/db.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();
router.use(authenticate);

router.get('/notifications', async (req, res, next) => {
  try {
    const { category = '', unreadOnly = '' } = req.query;
    const { rows } = await query(
      `SELECT * FROM notifications
       WHERE ($1 = '' OR category = $1)
         AND ($2 != 'true' OR is_read = FALSE)
       ORDER BY is_read ASC, CASE severity WHEN 'CRITICAL' THEN 1 WHEN 'WARNING' THEN 2 ELSE 3 END, created_at DESC
       LIMIT 60`,
      [category, unreadOnly]
    );
    res.json({ notifications: rows });
  } catch (err) {
    next(err);
  }
});

router.patch('/notifications/:id/read', async (req, res, next) => {
  try {
    const { rows } = await query(
      `UPDATE notifications SET is_read = TRUE WHERE id = $1 RETURNING *`,
      [req.params.id]
    );
    res.json({ notification: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.post('/notifications/read-all', async (_req, res, next) => {
  try {
    await query(`UPDATE notifications SET is_read = TRUE WHERE is_read = FALSE`);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get('/audit-logs', async (req, res, next) => {
  try {
    const { module = '', limit = 100 } = req.query;
    const { rows } = await query(
      `SELECT * FROM audit_logs
       WHERE ($1 = '' OR module = $1)
       ORDER BY created_at DESC, id DESC
       LIMIT $2`,
      [module, Math.min(Number(limit) || 100, 300)]
    );
    res.json({ logs: rows });
  } catch (err) {
    next(err);
  }
});

export default router;
