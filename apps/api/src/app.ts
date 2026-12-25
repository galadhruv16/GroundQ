import cors from 'cors';
import express from 'express';
import { env } from './config/env.js';
import { errorHandler } from './middleware/error-handler.js';
import { apiRouter } from './routes.js';

export const isAllowedOrigin = (
  origin: string,
  allowedOriginConfig: string,
  nodeEnv: string = env.NODE_ENV,
): boolean => {
  const normalizedOrigin = origin.trim().replace(/\/+$/, '');
  if (!normalizedOrigin) return false;

  const allowedOrigins = allowedOriginConfig
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  if (allowedOrigins.includes('*') && nodeEnv !== 'production') {
    return true;
  }

  if (
    allowedOrigins.some(
      (allowed) => allowed !== '*' && allowed === normalizedOrigin,
    )
  ) {
    return true;
  }

  if (nodeEnv !== 'production') {
    try {
      const parsed = new URL(normalizedOrigin);
      if (
        (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
      ) {
        return true;
      }
    } catch {
      return false;
    }
  }

  return false;
};

export const createApp = () => {
  const app = express();
  const allowedOrigin = env.WEB_ORIGIN;
  app.use(
    cors({
      credentials: true,
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (isAllowedOrigin(origin, allowedOrigin, env.NODE_ENV)) {
          return callback(null, true);
        }
        return callback(
          new Error('CORS request rejected: unauthorized origin'),
        );
      },
    }),
  );
  app.use(express.json({ limit: '10mb' }));

  app.use('/api/v1', apiRouter);
  app.use(errorHandler);
  return app;
};
