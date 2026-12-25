import type { NextFunction, Request, Response, Router } from 'express';
import { analyzePyqRequestSchema } from '@groundq/contracts';
import {
  ensureProjectAccess,
  getAuthContext,
  parseParamUuid,
  sendError,
  sendNotFound,
  sendValidationError,
} from '../../lib/route-helpers.js';
import {
  createSupabaseAdminClient,
  createSupabaseUserClient,
} from '../../lib/supabase.js';
import {
  analyzePyqPattern,
  invalidatePyqCache,
} from '../../services/pyq-analyzer.js';
import { processResourcePipeline } from '../../services/resource-processor.js';
import { RESOURCE_FIELDS } from './upload.js';

export function registerResourceProcessingRoutes(router: Router): void {
  // Get resource processing status (single chunk query + full error checks)
  router.get('/:resourceId/status', async (request, response, next) => {
    const projectId = parseParamUuid(request, 'projectId');
    const resourceId = parseParamUuid(request, 'resourceId');
    if (!projectId || !resourceId) {
      return sendValidationError(
        response,
        'Invalid project ID or resource ID format.',
      );
    }

    try {
      const { accessToken, authUser } = getAuthContext(request);
      const client = createSupabaseUserClient(accessToken);

      const project = await ensureProjectAccess(client, projectId, authUser.id);
      if (!project) {
        return sendNotFound(response, 'Project not found or archived.');
      }

      const { data: resource, error: resourceError } = await client
        .from('resources')
        .select('id, status')
        .eq('id', resourceId)
        .eq('project_id', projectId)
        .maybeSingle();

      if (resourceError) throw resourceError;
      if (!resource) {
        return sendNotFound(response, 'Resource not found.');
      }

      const [runsResult, chunksResult] = await Promise.all([
        client
          .from('resource_processing_runs')
          .select(
            'id, resource_id, status, parser_version, chunking_version, embedding_model, metadata, error_message, started_at, completed_at, created_at',
          )
          .eq('resource_id', resourceId)
          .order('created_at', { ascending: false })
          .limit(5),
        client
          .from('resource_chunks')
          .select('token_count')
          .eq('resource_id', resourceId),
      ]);

      if (runsResult.error) throw runsResult.error;
      if (chunksResult.error) throw chunksResult.error;

      const runs = runsResult.data ?? [];
      const chunksData = chunksResult.data ?? [];
      const chunkCount = chunksData.length;
      const totalTokens = chunksData.reduce(
        (acc, c) => acc + (c.token_count ?? 0),
        0,
      );
      const avgTokens =
        chunkCount > 0 ? Math.round(totalTokens / chunkCount) : 0;

      return response.json({
        data: {
          avg_token_length: avgTokens,
          chunk_count: chunkCount,
          processing_run: runs[0] ?? null,
          processing_runs: runs,
          resource_id: resource.id,
          resource_status: resource.status,
        },
      });
    } catch (error) {
      return next(error);
    }
  });

  // Start processing / reprocess resource
  const handleProcess = async (
    request: Request,
    response: Response,
    next: NextFunction,
  ) => {
    const projectId = parseParamUuid(request, 'projectId');
    const resourceId = parseParamUuid(request, 'resourceId');
    if (!projectId || !resourceId) {
      return sendValidationError(
        response,
        'Invalid project ID or resource ID format.',
      );
    }

    try {
      const { accessToken, authUser } = getAuthContext(request);
      const client = createSupabaseUserClient(accessToken);

      const project = await ensureProjectAccess(client, projectId, authUser.id);
      if (!project) {
        return sendNotFound(response, 'Project not found or archived.');
      }

      const { data: resource, error: resourceError } = await client
        .from('resources')
        .select(RESOURCE_FIELDS)
        .eq('id', resourceId)
        .eq('project_id', projectId)
        .maybeSingle();

      if (resourceError) throw resourceError;
      if (!resource || resource.archived_at) {
        return sendNotFound(response, 'Resource not found or archived.');
      }

      // Invalidate any cached PYQ analysis pattern prior to reprocessing
      invalidatePyqCache(projectId, resourceId);

      // Atomically transition status to PROCESSING to prevent concurrent duplicate runs
      const { data: updatedResource, error: updateError } = await client
        .from('resources')
        .update({ status: 'PROCESSING' })
        .eq('id', resourceId)
        .eq('project_id', projectId)
        .neq('status', 'PROCESSING')
        .is('archived_at', null)
        .select(RESOURCE_FIELDS)
        .maybeSingle();

      if (updateError) throw updateError;
      if (!updatedResource) {
        return sendError(
          response,
          409,
          'CONFLICT',
          'Resource is already being processed. Wait for the active processing run to complete.',
        );
      }

      const { data: newRun, error: runError } = await client
        .from('resource_processing_runs')
        .insert({
          chunking_version: 'token-sliding-v1',
          metadata: { stage: 'QUEUED' },
          parser_version: 'pdf-extractor-v1',
          resource_id: resourceId,
          started_at: new Date().toISOString(),
          status: 'RUNNING',
        })
        .select(
          'id, resource_id, status, parser_version, chunking_version, embedding_model, metadata, error_message, started_at, completed_at, created_at',
        )
        .single();

      if (runError) throw runError;

      let backgroundClient;
      try {
        backgroundClient = createSupabaseAdminClient();
      } catch (adminClientErr) {
        const configErrMsg =
          adminClientErr instanceof Error
            ? adminClientErr.message
            : 'Backend service-role client configuration failed.';
        console.error(
          `[ResourceProcess] Cannot initialize background admin client for run ${newRun.id}:`,
          configErrMsg,
        );
        await client
          .from('resource_processing_runs')
          .update({
            completed_at: new Date().toISOString(),
            error_message: configErrMsg,
            status: 'FAILED',
          })
          .eq('id', newRun.id);

        await client
          .from('resources')
          .update({
            status: 'FAILED',
          })
          .eq('id', resourceId);

        return sendError(
          response,
          500,
          'CONFIGURATION_ERROR',
          'Background resource processing cannot be initialized: SUPABASE_SERVICE_ROLE_KEY is missing or invalid on the server.',
        );
      }

      void processResourcePipeline({
        client: backgroundClient,
        projectId,
        resourceId,
        runId: newRun.id,
        storagePath: resource.storage_path,
      }).catch((pipelineErr) => {
        console.error(
          `[ResourceProcess] Unhandled error in detached pipeline for resource ${resourceId} (run ${newRun.id}):`,
          pipelineErr,
        );
      });

      return response.status(200).json({
        data: {
          processing_run: newRun,
          resource: updatedResource,
        },
      });
    } catch (error) {
      return next(error);
    }
  };

  router.post('/:resourceId/process', handleProcess);
  router.post('/:resourceId/reprocess', handleProcess);

  // Archive resource
  router.post('/:resourceId/archive', async (request, response, next) => {
    const projectId = parseParamUuid(request, 'projectId');
    const resourceId = parseParamUuid(request, 'resourceId');
    if (!projectId || !resourceId) {
      return sendValidationError(
        response,
        'Invalid project ID or resource ID format.',
      );
    }

    try {
      const { accessToken, authUser } = getAuthContext(request);
      const client = createSupabaseUserClient(accessToken);

      const project = await ensureProjectAccess(client, projectId, authUser.id);
      if (!project) {
        return sendNotFound(response, 'Project not found or archived.');
      }

      const { data: archivedResource, error: archiveError } = await client
        .from('resources')
        .update({
          archived_at: new Date().toISOString(),
          status: 'ARCHIVED',
        })
        .eq('id', resourceId)
        .eq('project_id', projectId)
        .is('archived_at', null)
        .select(RESOURCE_FIELDS)
        .single();

      if (archiveError) throw archiveError;

      invalidatePyqCache(projectId, resourceId);

      return response.json({ data: archivedResource });
    } catch (error) {
      return next(error);
    }
  });

  // Analyze blueprint patterns from a specific PYQ resource
  router.post('/:resourceId/analyze-pyq', async (request, response, next) => {
    const projectId = parseParamUuid(request, 'projectId');
    const resourceId = parseParamUuid(request, 'resourceId');
    if (!projectId || !resourceId) {
      return sendValidationError(
        response,
        'Invalid project ID or resource ID format.',
      );
    }

    const parsedBody = analyzePyqRequestSchema.safeParse(request.body ?? {});
    if (!parsedBody.success) {
      return sendValidationError(
        response,
        'Invalid PYQ analysis parameters.',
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

      const pattern = await analyzePyqPattern({
        bypassCache: parsedBody.data.bypass_cache,
        client,
        model: parsedBody.data.model,
        projectId,
        provider: parsedBody.data.provider,
        resourceId,
      });

      return response.json({ data: pattern });
    } catch (error) {
      return next(error);
    }
  });
}
