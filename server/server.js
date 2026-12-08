import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { errorHandler } from './middleware/errorHandler.js';
import { emptyRequestSchema, validateRequest } from './middleware/zodValidation.js';
import { logger } from './utils/logger.js';
import authRoutes from './routes/authRoutes.js';
import itemRoutes from './routes/itemRoutes.js';
import claimRoutes from './routes/claimRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);

// Security Middlewares
app.use(
  helmet({
    // Google Identity Services uses a popup/postMessage flow for sign-in.
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' }
  })
);

const allowedOrigins = env.CORS_ORIGIN.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      const err = new Error('Origin not allowed by CORS policy');
      err.code = 'CORS_NOT_ALLOWED';
      return callback(err, false);
    },
    credentials: true
  })
);

// General Rate Limiter
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'Too many requests, please try again later.'
    }
  }
});
app.use(globalLimiter);

app.use(express.json({ limit: '10mb' }));

// Health Endpoint
app.get('/health', validateRequest(emptyRequestSchema), (req, res) => {
  res.status(200).json({ success: true, message: 'Server healthy' });
});

// Ensure MongoDB connection before handling API routes in serverless environments
app.use('/api', async (req, res, next) => {
  if (env.NODE_ENV === 'test') return next();
  try {
    await connectDB();
    return next();
  } catch (err) {
    return next(err);
  }
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/items', itemRoutes);
app.use('/api/claims', claimRoutes);

// 404 Handler for unknown API routes
app.use('/api', (req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} not found`
    }
  });
});

// Serve built React frontend in production if present
const publicDir = path.join(__dirname, 'public');
if (fs.existsSync(publicDir)) {
  app.use(express.static(publicDir));
  app.get('*', (req, res) => {
    res.sendFile(path.join(publicDir, 'index.html'));
  });
} else {
  app.use((req, res) => {
    res.status(404).json({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: `Route ${req.method} ${req.originalUrl} not found`
      }
    });
  });
}

// Central Error Handler
app.use(errorHandler);

// Connect DB & Start Server when running outside Vercel/test
if (env.NODE_ENV !== 'test' && !process.env.VERCEL) {
  connectDB().then(() => {
    app.listen(env.PORT, () => {
      logger.info('Server listening', { mode: env.NODE_ENV, port: env.PORT });
    });
  });
}

export default app;
