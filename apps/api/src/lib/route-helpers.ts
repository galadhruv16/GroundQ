import type { SupabaseClient } from '@supabase/supabase-js';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { HttpError } from './http-error.js';

export const uuidSchema = z.string().uuid();

export function parseUuid(value: unknown): string | null {
  const parsed = uuidSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function parseParamUuid(request: Request, name: string): string | null {
  const params = request.params as Record<string, unknown>;
  return parseUuid(params[name]);
}

export function getAuthContext(request: Request): {
  accessToken: string;
  authUser: { email?: string; id: string };
} {
  if (!request.accessToken || !request.authUser) {
    throw new HttpError(401, 'UNAUTHENTICATED', 'Authentication is required.');
  }
  return {
    accessToken: request.accessToken,
    authUser: request.authUser,
  };
}

export async function ensureProjectAccess(
  client: SupabaseClient,
  projectId: string,
  userId: string,
): Promise<{
  archived_at: string | null;
  id: string;
  owner_id: string;
} | null> {
  const { data: project, error } = await client
    .from('projects')
    .select('id, owner_id, archived_at')
    .eq('id', projectId)
    .eq('owner_id', userId)
    .is('archived_at', null)
    .maybeSingle();

  if (error) throw error;
  return project ?? null;
}

export const encodeCursor = (createdAt: string, id: string): string =>
  Buffer.from(JSON.stringify({ created_at: createdAt, id })).toString(
    'base64url',
  );

export const decodeCursor = (
  cursor: string,
): { created_at: string; id: string } | null => {
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString());
    return z
      .object({ created_at: z.string().datetime(), id: uuidSchema })
      .parse(parsed);
  } catch {
    return null;
  }
};

export type SupportedProvider = 'gemini' | 'groq' | 'ollama';

export function resolveDefaultModel(
  provider?: SupportedProvider | string,
  requestedModel?: string,
): string {
  const trimmed = requestedModel?.trim();
  if (trimmed && trimmed !== 'llama3') {
    return trimmed;
  }
  if (provider === 'gemini') {
    return env.GEMINI_MODEL || 'gemini-flash-lite-latest';
  }
  if (provider === 'groq') {
    return env.GROQ_MODEL || 'llama-3.3-70b-versatile';
  }
  return env.OLLAMA_MODEL || 'mistral:latest';
}

export function sendValidationError(
  response: Response,
  message: string,
  details: Record<string, unknown> = {},
) {
  return response.status(400).json({
    error: {
      code: 'VALIDATION_ERROR',
      details,
      message,
    },
  });
}

export function sendNotFound(
  response: Response,
  message = 'The requested resource was not found.',
) {
  return response.status(404).json({
    error: {
      code: 'NOT_FOUND',
      details: {},
      message,
    },
  });
}

export function sendError(
  response: Response,
  status: number,
  code: string,
  message: string,
  details: Record<string, unknown> = {},
) {
  return response.status(status).json({
    error: {
      code,
      details,
      message,
    },
  });
}
