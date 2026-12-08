import dns from 'dns';
import mongoose from 'mongoose';
import { env } from './env.js';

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
      console.log(`MongoDB Connected: ${conn.connection.host} (db: ${conn.connection.name})`);
    }
    return conn;
  } catch (error) {
    console.error(`Error connecting to MongoDB: ${error.message}`);
    if (!process.env.VERCEL) {
      process.exit(1);
    }
    throw error;
  }
};
