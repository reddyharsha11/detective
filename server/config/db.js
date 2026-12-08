import dns from 'dns';
import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

let cachedPromise = null;

export const connectDB = async () => {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  try {
    if (
      env.MONGO_URI.startsWith('mongodb+srv://') &&
      dns.getServers().every((ip) => ip === '127.0.0.1' || ip === '::1')
    ) {
      dns.setServers(['8.8.8.8', '1.1.1.1']);
    }

    if (!cachedPromise) {
      cachedPromise = mongoose.connect(env.MONGO_URI).catch((err) => {
        cachedPromise = null;
        throw err;
      });
    }

    const conn = await cachedPromise;
    if (env.NODE_ENV !== 'test') {
      logger.info('MongoDB connected', {
        host: conn.connection.host,
        database: conn.connection.name
      });
    }
    return conn;
  } catch (error) {
    logger.error('Failed to connect to MongoDB', { error: error.message });
    if (!process.env.VERCEL) {
      process.exit(1);
    }
    throw error;
  }
};
