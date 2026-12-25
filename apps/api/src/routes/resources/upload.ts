import { randomUUID } from 'node:crypto';
import type { Router } from 'express';
import {
  finalizeResourceRequestSchema,
  uploadInitRequestSchema,
} from '@groundq/contracts';
import { env } from '../../config/env.js';
import {
  ensureProjectAccess,
  getAuthContext,
  parseParamUuid,
  sendError,
  sendNotFound,
  sendValidationError,
} from '../../lib/route-helpers.js';
import { createSupabaseUserClient } from '../../lib/supabase.js';

export const RESOURCE_FIELDS =
  'id, project_id, original_filename, storage_path, mime_type, file_extension, file_size_bytes, resource_kind, status, page_count, checksum_sha256, created_at, updated_at, archived_at';

const sanitizeFilename = (filename: string) =>
  filename.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/_{2,}/g, '_');

export function registerResourceUploadRoutes(router: Router): void {
  // 1. Upload initialization
  router.post('/upload-init', async (request, response, next) => {
    const projectId = parseParamUuid(request, 'projectId');
    if (!projectId) {
      return sendValidationError(response, 'Invalid project ID format.');
    }

    const parsedBody = uploadInitRequestSchema.safeParse(request.body);
    if (!parsedBody.success) {
      return sendValidationError(
        response,
        'Resource upload parameters are invalid.',
        parsedBody.error.flatten(),
      );
    }

    try {
      const { accessToken, authUser } = getAuthContext(request);
      const client = createSupabaseUserClient(accessToken);

      const project = await ensureProjectAccess(client, projectId, authUser.id);
      if (!project) {
        return sendNotFound(response, 'Project not found or archived.');
      }

      const { file_size_bytes, filename, mime_type, resource_kind } =
        parsedBody.data;
      const resourceId = randomUUID();
      const safeFilename = sanitizeFilename(filename);
      const bucketObjectKey = `${authUser.id}/${projectId}/${resourceId}/${safeFilename}`;
      const storagePath = `resources/${bucketObjectKey}`;

      const extMatch = filename.match(/\.([a-zA-Z0-9]+)$/);
      const fileExtension =
        extMatch && extMatch[1] ? extMatch[1].toLowerCase() : 'pdf';

      const { error: insertError } = await client
        .from('resources')
        .insert({
          file_extension: fileExtension,
          file_size_bytes,
          id: resourceId,
          mime_type,
          original_filename: filename,
          project_id: projectId,
          resource_kind,
          status: 'UPLOADING',
          storage_path: storagePath,
          uploaded_by: authUser.id,
        })
        .select(RESOURCE_FIELDS)
        .single();

      if (insertError) throw insertError;

      let uploadDetails: { method: string; token?: string; url: string } = {
        method: 'POST',
        url: `${env.SUPABASE_URL ?? ''}/storage/v1/object/resources/${bucketObjectKey}`,
      };

      try {
        const { data: signedUpload } = await client.storage
          .from('resources')
          .createSignedUploadUrl(bucketObjectKey);
        if (signedUpload?.signedUrl) {
          uploadDetails = {
            method: 'POST',
            url: signedUpload.signedUrl,
            ...(signedUpload.token ? { token: signedUpload.token } : {}),
          };
        }
      } catch {
        // Fallback url preserved when signed upload URL is unsupported
      }

      return response.status(200).json({
        data: {
          resource_id: resourceId,
          storage_path: storagePath,
          upload: uploadDetails,
        },
      });
    } catch (error) {
      return next(error);
    }
  });

  // 2. Finalize resource upload
  router.post('/', async (request, response, next) => {
    const projectId = parseParamUuid(request, 'projectId');
    if (!projectId) {
      return sendValidationError(response, 'Invalid project ID format.');
    }

    const parsedBody = finalizeResourceRequestSchema.safeParse(request.body);
    if (!parsedBody.success) {
      return sendValidationError(
        response,
        'Resource finalization parameters are invalid.',
        parsedBody.error.flatten(),
      );
    }

    try {
      const { accessToken, authUser } = getAuthContext(request);
      const client = createSupabaseUserClient(accessToken);

      const project = await ensureProjectAccess(client, projectId, authUser.id);
      if (!project) {
        return sendNotFound(response, 'Project not found or archived.');
      }

      const { checksum_sha256, original_filename, resource_id, resource_kind } =
        parsedBody.data;

      const { data: existing, error: fetchError } = await client
        .from('resources')
        .select(RESOURCE_FIELDS)
        .eq('id', resource_id)
        .eq('project_id', projectId)
        .is('archived_at', null)
        .maybeSingle();

      if (fetchError) throw fetchError;
      if (!existing) {
        return sendNotFound(
          response,
          'Resource upload initialization not found or archived.',
        );
      }

      const bucketObjectKey = existing.storage_path.startsWith('resources/')
        ? existing.storage_path.slice('resources/'.length)
        : existing.storage_path;

      const parentPath = bucketObjectKey.split('/').slice(0, -1).join('/');
      const filename = bucketObjectKey.split('/').pop();

      const { data: fileData, error: fileCheckError } = await client.storage
        .from('resources')
        .list(parentPath, {
          search: filename,
        });

      const fileExists =
        !fileCheckError &&
        Array.isArray(fileData) &&
        fileData.some((f) => f.name === filename);

      if (!fileExists) {
        return sendError(
          response,
          422,
          'UNPROCESSABLE_RESOURCE',
          'Uploaded file not found in storage. Ensure file was successfully uploaded to Supabase Storage before finalization.',
          fileCheckError ? { storage_error: fileCheckError.message } : {},
        );
      }

      const updatePayload: Record<string, unknown> = {
        original_filename,
        resource_kind,
        status: 'READY_TO_PROCESS',
      };
      if (checksum_sha256) {
        updatePayload.checksum_sha256 = checksum_sha256;
      }

      const { data: updatedResource, error: updateError } = await client
        .from('resources')
        .update(updatePayload)
        .eq('id', resource_id)
        .eq('project_id', projectId)
        .is('archived_at', null)
        .select(RESOURCE_FIELDS)
        .single();

      if (updateError) throw updateError;

      return response.status(201).json({ data: updatedResource });
    } catch (error) {
      return next(error);
    }
  });
}
