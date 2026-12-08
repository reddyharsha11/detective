import multer from 'multer';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

const looksLikeRawUpstreamJson = (msg) =>
  typeof msg === 'string' &&
  msg.trim().startsWith('{') &&
  (msg.includes('"error"') || msg.includes('UNAVAILABLE') || msg.includes('high demand'));

export const errorHandler = (err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Uploaded image exceeds the 5 MB size limit'
        : err.message;
    return res.status(400).json({
      success: false,
      error: {
        code: err.code || 'UPLOAD_ERROR',
        message
      }
    });
  }

  if (err.code === 'INVALID_FILE_TYPE' || err.code === 'CORS_NOT_ALLOWED') {
    return res.status(err.code === 'CORS_NOT_ALLOWED' ? 403 : 400).json({
      success: false,
      error: {
        code: err.code,
        message: err.message
      }
    });
  }

  const statusCode =
    err.statusCode ||
    (looksLikeRawUpstreamJson(err.message) ? 503 : res.statusCode !== 200 ? res.statusCode : 500);

  if (env.NODE_ENV !== 'test' && statusCode >= 500) {
    logger.error('Unhandled server error', {
      code: err.code || statusCode,
      error: err.message
    });
  }

  let safeMessage = err.message || 'An unexpected error occurred';
  let safeCode = err.code || 'INTERNAL_SERVER_ERROR';

  if (looksLikeRawUpstreamJson(safeMessage)) {
    safeCode = 'AI_SERVICE_BUSY';
    safeMessage =
      'Our verification assistant is temporarily busy. Please try again in a few seconds.';
  } else if (env.NODE_ENV === 'production' && statusCode === 500) {
    safeMessage = 'An unexpected error occurred';
  }

  return res.status(statusCode).json({
    success: false,
    error: {
      code: safeCode,
      message: safeMessage,
      ...(env.NODE_ENV === 'development' && statusCode !== 503 && { stack: err.stack })
    }
  });
};
