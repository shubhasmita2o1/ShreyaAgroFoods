import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

import authRoutes from './routes/auth.js';
import dashboardRoutes from './routes/dashboard.js';
import inventoryRoutes from './routes/inventory.js';
import locationRoutes from './routes/locations.js';
import procurementRoutes from './routes/procurement.js';
import salesRoutes from './routes/sales.js';
import hrmsRoutes from './routes/hrms.js';
import fieldVisitRoutes from './routes/fieldVisits.js';
import reportRoutes from './routes/reports.js';
import governanceRoutes from './routes/governance.js';
import demoRoutes from './routes/demo.js';
import { errorHandler } from './middleware/errorHandler.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(morgan('dev'));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'Shreya Agro ERP API' });
});

app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/locations', locationRoutes);
app.use('/api/procurement', procurementRoutes);
app.use('/api/sales', salesRoutes);
app.use('/api/hrms', hrmsRoutes);
app.use('/api/field-force', fieldVisitRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/governance', governanceRoutes);
app.use('/api/demo', demoRoutes);

// Serve built React frontend in production / unified Replit mode
const distDir = path.resolve(__dirname, '../../frontend/dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use(errorHandler);

export default app;
