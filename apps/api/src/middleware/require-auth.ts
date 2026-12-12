import type { NextFunction, Request, Response } from 'express';
import { createSupabaseUserClient } from '../lib/supabase.js';

export type AuthenticatedRequest = Request & {
  accessToken: string;
  authUser: { email?: string; id: string };
};

const unauthenticated = (response: Response) =>
  response.status(401).json({
    error: { code: 'UNAUTHENTICATED', message: 'Authentication is required.' },
  });

export const requireAuth = async (
  request: Request,
  response: Response,
  next: NextFunction,
) => {
  // Short-circuit when already authenticated by a parent router (e.g. projectsRouter)
  if (request.authUser && request.accessToken) {
    return next();
  }

  const [scheme, accessToken] =
    request.header('authorization')?.split(' ') ?? [];

  if (scheme?.toLowerCase() !== 'bearer' || !accessToken) {
    return unauthenticated(response);
  }

  let client;
  try {
    client = createSupabaseUserClient(accessToken);
  } catch {
    return response.status(503).json({
      error: {
        code: 'SERVICE_UNAVAILABLE',
        message: 'Authentication service is not configured.',
      },
    });
  }

  try {
    const { data, error } = await client.auth.getUser(accessToken);

    if (error || !data.user) {
      return unauthenticated(response);
    }

    request.accessToken = accessToken;
    request.authUser = {
      email: data.user.email,
      id: data.user.id,
    };
    return next();
  } catch {
    return response.status(503).json({
      error: {
        code: 'SERVICE_UNAVAILABLE',
        message: 'Authentication service is temporarily unavailable.',
      },
    });
  }
};
