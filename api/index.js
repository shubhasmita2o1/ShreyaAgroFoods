import app from '../backend/src/app.js';
import { ensureDatabaseInitialized } from '../backend/src/db/init.js';

let initPromise = null;

export default async function handler(req, res) {
  try {
    if (!initPromise) {
      initPromise = ensureDatabaseInitialized().catch((err) => {
        initPromise = null;
        throw err;
      });
    }
    await initPromise;
    return app(req, res);
  } catch (err) {
    console.error('[Vercel API Init Error]', err);
    return res.status(500).json({
      error: 'Database connection or initialization failed. Check DATABASE_URL in Vercel Environment Variables.',
      detail: err.message,
    });
  }
}
