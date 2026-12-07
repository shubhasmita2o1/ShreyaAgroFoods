import express from 'express';
import config from '../config/env.js';
import { runSeed } from '../db/seed.js';
import { authenticate } from '../middleware/auth.js';
import { recordAudit } from '../middleware/audit.js';

const router = express.Router();

router.get('/status', (_req, res) => {
  res.json({
    demoMode: config.demoMode,
    client: 'SHREYA AGRO FOODS LTD.',
    product: 'Integrated FMCG Inventory & Workforce Management System',
    disclaimers: [
      'Demo Mode active: no real financial transactions or GST filings are executed.',
      'Face attendance uses simulated verification with explicit browser camera/GPS permission.',
      'Field force distance uses actual recorded punch-in and visit GPS checkpoints only.',
    ],
  });
});

router.post('/reset', authenticate, async (req, res, next) => {
  try {
    if (!config.demoMode) {
      return res.status(403).json({ error: 'Demo reset is disabled in production mode.' });
    }
    await runSeed({ reset: true });
    await recordAudit(null, {
      user: req.user,
      action: 'DEMO_DATA_RESET',
      module: 'DEMO',
      entityType: 'database',
      entityId: 'reset',
      updatedValue: { resetBy: req.user.full_name },
    });
    return res.json({ ok: true, message: 'Demo dataset restored to initial baseline.' });
  } catch (err) {
    return next(err);
  }
});

export default router;
