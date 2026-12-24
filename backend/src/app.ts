import './config/expressAsyncPatch';
import express, { NextFunction, Request, Response } from 'express';
import cookieParser from 'cookie-parser';
import multer from 'multer';
import { apiRateLimiter, corsMiddleware, helmetMiddleware } from './middleware/security';
import authRoutes from './modules/auth/auth.routes';
import auditRoutes from './modules/audit/audit.routes';
import projectRoutes from './modules/projects/projects.routes';
import boqRoutes from './modules/boq/boq.routes';
import siteReportRoutes from './modules/site-reports/siteReports.routes';
import measurementRoutes from './modules/measurements/measurements.routes';
import billingRoutes from './modules/billing/billing.routes';
import inventoryRoutes from './modules/inventory/inventory.routes';
import inventoryMastersRoutes from './modules/inventory/inventoryMasters.routes';
import inventoryReportsRoutes from './modules/inventory/inventoryReports.routes';
import poolRoutes from './modules/pool/pool.routes';
import fleetRoutes from './modules/fleet/fleet.routes';
import manpowerRoutes from './modules/manpower/manpower.routes';
import expenseRoutes from './modules/expenses/expenses.routes';
import analyticsRoutes from './modules/analytics/analytics.routes';
import reportRoutes from './modules/reports/reports.routes';
import syncRoutes from './modules/sync/sync.routes';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmetMiddleware);
  app.use(corsMiddleware);
  app.use(cookieParser());
  app.use(express.json({ limit: '15mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use('/api', apiRateLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({
      success: true,
      service: 'BillX V3 API',
      version: '3.0.0',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/audit', auditRoutes);
  app.use('/api/projects', projectRoutes);
  app.use('/api/boq', boqRoutes);
  app.use('/api/site-reports', siteReportRoutes);
  app.use('/api/measurements', measurementRoutes);
  app.use('/api/billing', billingRoutes);
  app.use('/api/inventory/masters', inventoryMastersRoutes);
  app.use('/api/inventory/reports', inventoryReportsRoutes);
  app.use('/api/inventory', inventoryRoutes);
  app.use('/api/pool', poolRoutes);
  app.use('/api/fleet', fleetRoutes);
  app.use('/api/manpower', manpowerRoutes);
  app.use('/api/expenses', expenseRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/sync', syncRoutes);

  app.use((req, res) => {
    res.status(404).json({
      success: false,
      error: `Route not found: ${req.method} ${req.path}`,
    });
  });

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      const message =
        err.code === 'LIMIT_FILE_SIZE'
          ? 'Uploaded file exceeds maximum allowed size (15 MB).'
          : err.message;
      res.status(status).json({ success: false, error: message });
      return;
    }
    if (
      err.message.includes('Unsupported attachment') ||
      err.message.includes('Invalid file extension')
    ) {
      res.status(400).json({ success: false, error: err.message });
      return;
    }
    const status = err.message.includes('CORS') ? 403 : 500;
    res.status(status).json({
      success: false,
      error: err.message || 'Internal server error',
    });
  });

  return app;
}
