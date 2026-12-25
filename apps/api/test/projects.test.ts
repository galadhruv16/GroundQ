import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import * as routeHelpers from '../src/lib/route-helpers.js';
import * as supabaseLib from '../src/lib/supabase.js';

describe('protected project routes', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const dummyProjectId = '123e4567-e89b-12d3-a456-426614174000';

  it('rejects unauthenticated project list requests', async () => {
    const response = await request(createApp()).get('/api/v1/projects');

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: {
        code: 'UNAUTHENTICATED',
        message: 'Authentication is required.',
      },
    });
  });

  it('rejects unauthenticated project update requests', async () => {
    const response = await request(createApp())
      .patch(`/api/v1/projects/${dummyProjectId}`)
      .send({ name: 'Renamed Project' });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: {
        code: 'UNAUTHENTICATED',
        message: 'Authentication is required.',
      },
    });
  });

  it('rejects unauthenticated project archive requests via POST', async () => {
    const response = await request(createApp()).post(
      `/api/v1/projects/${dummyProjectId}/archive`,
    );

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: {
        code: 'UNAUTHENTICATED',
        message: 'Authentication is required.',
      },
    });
  });

  it('rejects unauthenticated project delete/archive requests via DELETE', async () => {
    const response = await request(createApp()).delete(
      `/api/v1/projects/${dummyProjectId}`,
    );

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: {
        code: 'UNAUTHENTICATED',
        message: 'Authentication is required.',
      },
    });
  });

  it('GET /projects/:projectId filters by owner_id and returns 404 when not owned', async () => {
    const eqCalls: Array<[string, unknown]> = [];
    const mockClient = {
      auth: {
        getUser: async () => ({
          data: { user: { email: 'owner@example.com', id: 'user-owner-1' } },
          error: null,
        }),
      },
      from: () => ({
        select: () => {
          const chain = {
            eq: (col: string, val: unknown) => {
              eqCalls.push([col, val]);
              return chain;
            },
            maybeSingle: async () => ({ data: null, error: null }),
          };
          return chain;
        },
      }),
    };

    vi.spyOn(supabaseLib, 'createSupabaseUserClient').mockReturnValue(
      mockClient as never,
    );
    vi.spyOn(routeHelpers, 'getAuthContext').mockReturnValue({
      accessToken: 'fake-token',
      authUser: { email: 'owner@example.com', id: 'user-owner-1' },
    });

    const response = await request(createApp())
      .get(`/api/v1/projects/${dummyProjectId}`)
      .set('Authorization', 'Bearer fake-token');

    expect(response.status).toBe(404);
    expect(response.body.error?.code).toBe('NOT_FOUND');
    expect(eqCalls).toContainEqual(['id', dummyProjectId]);
    expect(eqCalls).toContainEqual(['owner_id', 'user-owner-1']);
  });
});
