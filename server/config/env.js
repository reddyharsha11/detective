import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { z } from 'zod';

import { logger } from '../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const envSchema = z.object({
  PORT: z.string().default('8080'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  MONGO_URI: z.string().url().or(z.string().min(1, 'MONGO_URI is required')),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  GEMINI_API_KEY: z.string().min(1, 'GEMINI_API_KEY is required'),
  GEMINI_MODEL: z.string().default('gemini-2.5-flash'),
  CORS_ORIGIN: z.string().default('*'),
  MIN_MATCH_THRESHOLD: z.string().default('0.60').transform((val) => parseFloat(val)),
  GOOGLE_CLIENT_ID: z.string().optional().default('')
});

const _env = envSchema.safeParse(process.env);

if (!_env.success) {
  logger.error('Invalid environment variables', { errors: _env.error.format() });
  process.exit(1);
}

export const env = _env.data;
