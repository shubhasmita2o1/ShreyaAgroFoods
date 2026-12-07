import app from './app.js';
import config from './config/env.js';
import { ensureDatabaseInitialized } from './db/init.js';

async function start() {
  try {
    await ensureDatabaseInitialized();
    app.listen(config.port, '0.0.0.0', () => {
      console.log(`[Server] Shreya Agro Foods ERP running on http://localhost:${config.port}`);
    });
  } catch (err) {
    console.error('[Server] Startup failed:', err);
    process.exit(1);
  }
}

start();
