import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiRequest, getApiBaseUrl } from '../src/lib/api-client';

describe('getApiBaseUrl', () => {
  it('avoids duplicating /api/v1 when VITE_API_BASE_URL or VITE_API_URL already includes it', () => {
    expect(
      getApiBaseUrl({ VITE_API_BASE_URL: 'http://localhost:3001/api/v1/' }),
    ).toBe('http://localhost:3001/api/v1');
    expect(
      getApiBaseUrl({ VITE_API_URL: 'https://api.example.com/api/v1' }),
    ).toBe('https://api.example.com/api/v1');
    expect(getApiBaseUrl({ VITE_API_URL: 'https://api.example.com/' })).toBe(
      'https://api.example.com/api/v1',
    );
  });

  it('uses relative /api/v1 in production and localhost in development', () => {
    expect(getApiBaseUrl({ MODE: 'production' })).toBe('/api/v1');
    expect(getApiBaseUrl({ MODE: 'development' })).toBe(
      'http://localhost:3001/api/v1',
    );
  });
});

describe('apiRequest error and status handling', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns undefined cleanly on 204 No Content', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(null, { status: 204 }),
    );
    const result = await apiRequest('/projects/123', { method: 'DELETE' });
    expect(result).toBeUndefined();
  });

  it('handles non-JSON 502 HTML gateway error bodies without SyntaxError', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('<html><body>502 Bad Gateway</body></html>', {
        headers: { 'content-type': 'text/html' },
        status: 502,
      }),
    );

    await expect(apiRequest('/projects')).rejects.toThrow(ApiError);
    await expect(apiRequest('/projects')).rejects.toMatchObject({
      status: 502,
    });
  });

  it('extracts structured { error: { code, message } } from JSON errors', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: 'PROJECT_NOT_FOUND',
            message: 'Project could not be found.',
          },
        }),
        {
          headers: { 'content-type': 'application/json' },
          status: 404,
        },
      ),
    );

    await expect(apiRequest('/projects/missing')).rejects.toMatchObject({
      code: 'PROJECT_NOT_FOUND',
      message: 'Project could not be found.',
      status: 404,
    });
  });
});
