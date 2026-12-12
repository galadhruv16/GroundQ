import { getSupabaseClient } from './supabase';

export class ApiError extends Error {
  public readonly code?: string;
  public readonly status: number;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

/**
 * Resolves the canonical `/api/v1` base URL without duplicating `/api/v1`.
 * Priority: VITE_API_BASE_URL -> VITE_API_URL (+ /api/v1) -> production `/api/v1` or local dev `http://localhost:3001/api/v1`.
 */
export function getApiBaseUrl(
  env: {
    MODE?: string;
    VITE_API_BASE_URL?: string;
    VITE_API_URL?: string;
  } = import.meta.env,
): string {
  const normalize = (raw: string): string => {
    const trimmed = raw.trim().replace(/\/+$/, '');
    if (!trimmed) return '/api/v1';
    if (trimmed.endsWith('/api/v1')) return trimmed;
    return `${trimmed}/api/v1`;
  };

  if (env.VITE_API_BASE_URL && env.VITE_API_BASE_URL.trim().length > 0) {
    return normalize(env.VITE_API_BASE_URL);
  }

  if (env.VITE_API_URL && env.VITE_API_URL.trim().length > 0) {
    return normalize(env.VITE_API_URL);
  }

  if (env.MODE === 'production') {
    return '/api/v1';
  }

  return 'http://localhost:3001/api/v1';
}

export interface ApiRequestOptions extends RequestInit {
  /** If true, throws ApiError('UNAUTHENTICATED', 401) when no active Supabase session exists. */
  requireAuth?: boolean;
}

/**
 * Unified authenticated API helper for `/api/v1/*` routes.
 * - Injects Supabase Bearer token when available
 * - Supports AbortSignal
 * - Handles `204 No Content` and non-JSON (HTML/text 500/502/504) error responses safely
 */
export async function apiRequest<T = unknown>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const {
    requireAuth = false,
    headers: customHeaders,
    body,
    ...rest
  } = options;

  let token: string | undefined;
  try {
    const { data } = await getSupabaseClient().auth.getSession();
    token = data.session?.access_token;
  } catch {
    if (requireAuth) {
      throw new ApiError('UNAUTHENTICATED', 401, 'UNAUTHENTICATED');
    }
  }

  if (requireAuth && !token) {
    throw new ApiError('UNAUTHENTICATED', 401, 'UNAUTHENTICATED');
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const cleanPath = normalizedPath.startsWith('/api/v1/')
    ? normalizedPath.slice('/api/v1'.length)
    : normalizedPath;
  const url = `${getApiBaseUrl()}${cleanPath}`;

  const headers = new Headers(customHeaders);
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const isFormData =
    typeof FormData !== 'undefined' && body instanceof FormData;
  if (!isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, {
    ...rest,
    body,
    headers,
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers?.get?.('content-type') || '';
  const isJson = contentType.includes('application/json');

  if (!response.ok) {
    let errorMessage = `Request failed (${response.status})`;
    let errorCode: string | undefined;

    if (isJson) {
      try {
        const errPayload = (await response.json()) as {
          error?: { code?: string; message?: string };
          message?: string;
        };
        errorMessage =
          errPayload?.error?.message || errPayload?.message || errorMessage;
        errorCode = errPayload?.error?.code;
      } catch {
        // Fallback to default message if JSON body was malformed
      }
    } else {
      try {
        const text = (await response.text()).trim();
        if (text && !text.startsWith('<')) {
          errorMessage = text.slice(0, 240);
        } else if (response.status >= 500) {
          errorMessage = `Server error (${response.status}). Please verify the backend service is running.`;
        }
      } catch {
        // Ignore body read error
      }
    }

    throw new ApiError(errorMessage, response.status, errorCode);
  }

  if (isJson) {
    return (await response.json()) as T;
  }

  // Some tests mock fetch without setting a content-type header
  if (typeof response.json === 'function') {
    try {
      return (await response.json()) as T;
    } catch {
      return undefined as T;
    }
  }

  return undefined as T;
}
