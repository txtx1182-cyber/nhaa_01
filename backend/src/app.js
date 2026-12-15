import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { checkDbConnection } from './db/pool.js';
import { getSarvamHealthStatus } from './services/sarvamService.js';
import { errorHandler } from './middleware/errorHandler.js';

import authRoutes from './routes/authRoutes.js';
import supportRoutes from './routes/supportRoutes.js';
import sessionRoutes from './routes/sessionRoutes.js';
import caseRoutes from './routes/caseRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import adminRoutes from './routes/adminRoutes.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.frontendOrigin === '*' ? true : env.frontendOrigin.split(',').map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 500,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use('/api', apiLimiter);

  app.get('/api/health', async (req, res) => {
    const db = await checkDbConnection();
    res.json({
      service: 'NHAA (National Helpline Against Atrocities) API',
      status: db.connected ? 'healthy' : 'degraded',
      database: db,
      sarvam: getSarvamHealthStatus(),
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/support', supportRoutes);
  app.use('/api/sessions', sessionRoutes);
  app.use('/api/cases', caseRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/admin', adminRoutes);

  app.use((req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  app.use(errorHandler);
  return app;
}
