import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { pool } from '../config/db.js';
import { runSeed } from './seed.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function ensureDatabaseInitialized() {
  const { rows: tblCheck } = await pool.query(`SELECT to_regclass('public.products') AS tbl`);
  if (!tblCheck[0].tbl) {
    const schemaPath = path.join(__dirname, 'schema.sql');
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    await pool.query(schemaSql);
  }

  const { rows } = await pool.query(`SELECT COUNT(*)::int AS cnt FROM products`);
  if (rows[0].cnt === 0) {
    console.log('[DB] Empty database detected — seeding Shreya Agro Foods Ltd. demo dataset...');
    await runSeed({ reset: false });
  }
}
