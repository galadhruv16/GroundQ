import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, isAllowedOrigin } from '../src/app.js';
import * as routeHelpers from '../src/lib/route-helpers.js';
import * as supabaseLib from '../src/lib/supabase.js';
import { registerResourceUploadRoutes } from '../src/routes/resources/upload.js';

describe('TASK-01 security hardening', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('isAllowedOrigin', () => {
    it('rejects arbitrary *.vercel.app origins in production', () => {
      expect(
        isAllowedOrigin(
          'https://attacker.vercel.app',
          'https://groundq.vercel.app',
          'production',
        ),
      ).toBe(false);
    });

    it('rejects wildcard WEB_ORIGIN="*" in production', () => {
      expect(
        isAllowedOrigin('https://attacker.vercel.app', '*', 'production'),
      ).toBe(false);
    });

    it('accepts exact origin and multiple comma-separated origins', () => {
      const config =
        'https://groundq.vercel.app, https://staging.groundq.example/';
      expect(
        isAllowedOrigin('https://groundq.vercel.app', config, 'production'),
      ).toBe(true);
      expect(
        isAllowedOrigin('https://groundq.vercel.app/', config, 'production'),
      ).toBe(true);
      expect(
        isAllowedOrigin(
          'https://staging.groundq.example',
          config,
          'production',
        ),
      ).toBe(true);
      expect(
        isAllowedOrigin('https://other.groundq.example', config, 'production'),
      ).toBe(false);
    });

    it('rejects localhost in production unless explicitly listed', () => {
      expect(
        isAllowedOrigin(
          'http://localhost:5173',
          'https://groundq.vercel.app',
          'production',
        ),
      ).toBe(false);
      expect(
        isAllowedOrigin(
          'http://127.0.0.1:5173',
          'https://groundq.vercel.app',
          'production',
        ),
      ).toBe(false);
      expect(
        isAllowedOrigin(
          'http://localhost:5173',
          'https://groundq.vercel.app,http://localhost:5173',
          'production',
        ),
      ).toBe(true);
    });

    it('accepts localhost and 127.0.0.1 in development and test', () => {
      expect(
        isAllowedOrigin(
          'http://localhost:5173',
          'https://groundq.vercel.app',
          'development',
        ),
      ).toBe(true);
      expect(
        isAllowedOrigin(
          'http://127.0.0.1:5173',
          'https://groundq.vercel.app',
          'test',
        ),
      ).toBe(true);
    });

    it('rejects non-http or malformed origins in development', () => {
      expect(
        isAllowedOrigin(
          'file://localhost',
          'https://groundq.vercel.app',
          'development',
        ),
      ).toBe(false);
      expect(
        isAllowedOrigin(
          'not-a-url',
          'https://groundq.vercel.app',
          'development',
        ),
      ).toBe(false);
    });
  });

  describe('CORS middleware on createApp()', () => {
    it('returns 403 FORBIDDEN for unauthorized Origin header', async () => {
      const response = await request(createApp())
        .get('/api/v1/health')
        .set('Origin', 'https://attacker.vercel.app');

      expect(response.status).toBe(403);
      expect(response.body.error?.code).toBe('FORBIDDEN');
    });

    it('allows localhost origin in test environment with credentials header', async () => {
      const response = await request(createApp())
        .get('/api/v1/health')
        .set('Origin', 'http://localhost:5173');

      expect(response.status).toBe(200);
      expect(response.headers['access-control-allow-origin']).toBe(
        'http://localhost:5173',
      );
      expect(response.headers['access-control-allow-credentials']).toBe('true');
    });
  });

  describe('upload-init storage path prefix', () => {
    it('prefixes bucketObjectKey and storage_path with authUser.id', async () => {
      const userId = '11111111-1111-4111-8111-111111111111';
      const projectId = '22222222-2222-4222-8222-222222222222';
      let insertedRow: Record<string, unknown> | undefined;
      let signedUploadKey: string | undefined;

      const mockClient = {
        from: () => ({
          insert: (row: Record<string, unknown>) => {
            insertedRow = row;
            return {
              select: () => ({
                single: async () => ({ data: row, error: null }),
              }),
            };
          },
        }),
        storage: {
          from: () => ({
            createSignedUploadUrl: async (key: string) => {
              signedUploadKey = key;
              return {
                data: {
                  signedUrl: `https://example.supabase.co/storage/v1/object/upload/sign/resources/${key}`,
                  token: 'signed-token',
                },
                error: null,
              };
            },
          }),
        },
      };

      vi.spyOn(routeHelpers, 'getAuthContext').mockReturnValue({
        accessToken: 'fake-token',
        authUser: { id: userId, email: 'instructor@example.com' },
      });
      vi.spyOn(routeHelpers, 'ensureProjectAccess').mockResolvedValue({
        id: projectId,
      } as never);
      vi.spyOn(supabaseLib, 'createSupabaseUserClient').mockReturnValue(
        mockClient as never,
      );

      const app = express();
      app.use(express.json());
      const router = express.Router({ mergeParams: true });
      registerResourceUploadRoutes(router);
      app.use('/api/v1/projects/:projectId/resources', router);

      const response = await request(app)
        .post(`/api/v1/projects/${projectId}/resources/upload-init`)
        .send({
          file_size_bytes: 2048,
          filename: 'week 1 notes.pdf',
          mime_type: 'application/pdf',
          resource_kind: 'STUDY_MATERIAL',
        });

      expect(response.status).toBe(200);
      const { resource_id, storage_path } = response.body.data;
      const expectedKey = `${userId}/${projectId}/${resource_id}/week_1_notes.pdf`;
      expect(storage_path).toBe(`resources/${expectedKey}`);
      expect(insertedRow?.storage_path).toBe(`resources/${expectedKey}`);
      expect(signedUploadKey).toBe(expectedKey);
    });
  });
});
