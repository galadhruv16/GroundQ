import cors from 'cors';
import express from 'express';
import { env } from './config/env.js';
import { errorHandler } from './middleware/error-handler.js';
import { apiRouter } from './routes.js';

const isAllowedOrigin = (origin: string, allowedOrigin: string): boolean => {
  if (origin === allowedOrigin) return true;
  try {
    const parsed = new URL(origin);
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
      return true;
    }
    if (
      allowedOrigin.endsWith('.vercel.app') &&
      parsed.protocol === 'https:' &&
      parsed.hostname.endsWith('.vercel.app')
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
};

export const createApp = () => {
  const app = express();
  const allowedOrigin = env.WEB_ORIGIN;
  app.use(
    cors({
      credentials: true,
      origin:
        allowedOrigin === '*'
          ? true
          : (origin, callback) => {
              if (!origin) return callback(null, true);
              if (isAllowedOrigin(origin, allowedOrigin)) {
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
