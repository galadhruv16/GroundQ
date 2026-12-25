import { Router } from 'express';
import { startGenerationRunSchema } from '@groundq/contracts';
import {
  ensureProjectAccess,
  getAuthContext,
  parseParamUuid,
  sendError,
  sendNotFound,
  sendValidationError,
} from '../lib/route-helpers.js';
import {
  createSupabaseAdminClient,
  createSupabaseUserClient,
} from '../lib/supabase.js';
import { resolveGenerationRunConfig } from '../services/generation/config-resolver.js';
import { executeGenerationRun } from '../services/question-generator.js';

const GENERATION_RUN_LIST_FIELDS =
  'id, project_id, blueprint_id, created_by, status, model_provider, model_name, duplicate_policy, requested_count, accepted_count, review_count, error_message, started_at, completed_at, created_at, updated_at';

const GENERATION_RUN_DETAIL_FIELDS = `${GENERATION_RUN_LIST_FIELDS}, blueprint_snapshot`;

export const generationRunsRouter = Router({ mergeParams: true });

/**
 * POST /api/v1/projects/:projectId/generation-runs
 * Start an asynchronous question generation run
 */
generationRunsRouter.post('/', async (request, response, next) => {
  const projectId = parseParamUuid(request, 'projectId');
  if (!projectId) {
    return sendValidationError(response, 'Invalid project ID format.');
  }

  const parsedBody = startGenerationRunSchema.safeParse(request.body);
  if (!parsedBody.success) {
    return sendValidationError(
      response,
      'Invalid generation run request.',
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

    const {
      blueprintId,
      config,
      effectiveModel,
      effectiveProvider,
      requestedCount,
    } = await resolveGenerationRunConfig({
      body: parsedBody.data,
      client,
      projectId,
    });

    const { data: run, error: runError } = await client
      .from('generation_runs')
      .insert({
        blueprint_id: blueprintId,
        blueprint_snapshot: config,
        created_by: authUser.id,
        duplicate_policy: config.duplicate_policy || 'PREVENT',
        model_name: effectiveModel,
        model_provider: effectiveProvider,
        project_id: projectId,
        requested_count: requestedCount,
        status: 'QUEUED',
      })
      .select('id')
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
        `[GenerationRun] Cannot initialize background admin client for run ${run.id}:`,
        configErrMsg,
      );
      await client
        .from('generation_runs')
        .update({
          completed_at: new Date().toISOString(),
          error_message: configErrMsg,
          status: 'FAILED',
        })
        .eq('id', run.id);

      return sendError(
        response,
        500,
        'CONFIGURATION_ERROR',
        'Background persistence cannot be initialized: SUPABASE_SERVICE_ROLE_KEY is missing or invalid on the server.',
      );
    }

    void executeGenerationRun({
      blueprint: config,
      client: backgroundClient,
      projectId,
      runId: run.id,
      userId: authUser.id,
    }).catch(async (err) => {
      console.error(
        `[GenerationRun] Background run ${run.id} encountered error:`,
        err,
      );
      try {
        const errorMsg = err instanceof Error ? err.message : String(err);

        const { data: currentRun } = await backgroundClient
          .from('generation_runs')
          .select('status, accepted_count')
          .eq('id', run.id)
          .maybeSingle();

        if (
          currentRun?.status === 'COMPLETED' ||
          currentRun?.status === 'NEEDS_REVIEW'
        ) {
          return;
        }

        const terminalStatus =
          currentRun?.accepted_count && currentRun.accepted_count > 0
            ? 'NEEDS_REVIEW'
            : 'FAILED';

        await backgroundClient
          .from('generation_runs')
          .update({
            completed_at: new Date().toISOString(),
            error_message: errorMsg,
            status: terminalStatus,
          })
          .eq('id', run.id);
      } catch (dbErr) {
        console.error(
          `[GenerationRun] Failed to persist fatal run error for ${run.id}:`,
          dbErr,
        );
      }
    });

    return response.status(202).json({
      data: {
        accepted_count: 0,
        id: run.id,
        requested_count: requestedCount,
        review_count: 0,
        status: 'QUEUED',
      },
    });
  } catch (error) {
    return next(error);
  }
});

/**
 * GET /api/v1/projects/:projectId/generation-runs
 */
generationRunsRouter.get('/', async (request, response, next) => {
  const projectId = parseParamUuid(request, 'projectId');
  if (!projectId) {
    return sendValidationError(response, 'Invalid project ID format.');
  }

  try {
    const { accessToken, authUser } = getAuthContext(request);
    const client = createSupabaseUserClient(accessToken);

    const project = await ensureProjectAccess(client, projectId, authUser.id);
    if (!project) {
      return sendNotFound(response, 'Project not found or archived.');
    }

    const { data: runs, error } = await client
      .from('generation_runs')
      .select(GENERATION_RUN_LIST_FIELDS)
      .eq('project_id', projectId)
      .order('created_at', { ascending: false });

    if (error) throw error;

    return response.json({
      data: runs ?? [],
    });
  } catch (error) {
    return next(error);
  }
});

/**
 * GET /api/v1/projects/:projectId/generation-runs/:runId
 */
generationRunsRouter.get('/:runId', async (request, response, next) => {
  const projectId = parseParamUuid(request, 'projectId');
  const runId = parseParamUuid(request, 'runId');
  if (!projectId || !runId) {
    return sendValidationError(response, 'Invalid project or run ID format.');
  }

  try {
    const { accessToken, authUser } = getAuthContext(request);
    const client = createSupabaseUserClient(accessToken);

    const project = await ensureProjectAccess(client, projectId, authUser.id);
    if (!project) {
      return sendNotFound(response, 'Project not found or archived.');
    }

    const { data: run, error } = await client
      .from('generation_runs')
      .select(GENERATION_RUN_DETAIL_FIELDS)
      .eq('id', runId)
      .eq('project_id', projectId)
      .maybeSingle();

    if (error) throw error;
    if (!run) {
      return sendNotFound(response, 'Generation run not found.');
    }

    const [
      completedRes,
      totalRes,
      acceptedStatusRes,
      availableStatusRes,
      flaggedStatusRes,
      rejectedStatusRes,
    ] = await Promise.all([
      client
        .from('generation_plan_items')
        .select('id', { count: 'exact', head: true })
        .eq('generation_run_id', runId)
        .eq('status', 'COMPLETED'),
      client
        .from('generation_plan_items')
        .select('id', { count: 'exact', head: true })
        .eq('generation_run_id', runId),
      client
        .from('questions')
        .select('id', { count: 'exact', head: true })
        .eq('generation_run_id', runId)
        .eq('project_id', projectId)
        .eq('status', 'ACCEPTED')
        .is('archived_at', null),
      client
        .from('questions')
        .select('id', { count: 'exact', head: true })
        .eq('generation_run_id', runId)
        .eq('project_id', projectId)
        .eq('status', 'AVAILABLE')
        .is('archived_at', null),
      client
        .from('questions')
        .select('id', { count: 'exact', head: true })
        .eq('generation_run_id', runId)
        .eq('project_id', projectId)
        .eq('status', 'FLAGGED')
        .is('archived_at', null),
      client
        .from('questions')
        .select('id', { count: 'exact', head: true })
        .eq('generation_run_id', runId)
        .eq('project_id', projectId)
        .eq('status', 'REJECTED')
        .is('archived_at', null),
    ]);

    if (completedRes.error) throw completedRes.error;
    if (totalRes.error) throw totalRes.error;
    if (acceptedStatusRes.error) throw acceptedStatusRes.error;
    if (availableStatusRes.error) throw availableStatusRes.error;
    if (flaggedStatusRes.error) throw flaggedStatusRes.error;
    if (rejectedStatusRes.error) throw rejectedStatusRes.error;

    return response.json({
      data: {
        ...run,
        progress: {
          completed_plan_items: completedRes.count ?? run.accepted_count,
          total_plan_items: totalRes.count ?? run.requested_count,
        },
        status_counts: {
          accepted: acceptedStatusRes.count ?? 0,
          available: availableStatusRes.count ?? 0,
          flagged: flaggedStatusRes.count ?? 0,
          rejected: rejectedStatusRes.count ?? 0,
        },
      },
    });
  } catch (error) {
    return next(error);
  }
});

/**
 * GET /api/v1/projects/:projectId/generation-runs/:runId/plan
 */
generationRunsRouter.get('/:runId/plan', async (request, response, next) => {
  const projectId = parseParamUuid(request, 'projectId');
  const runId = parseParamUuid(request, 'runId');
  if (!projectId || !runId) {
    return sendValidationError(response, 'Invalid project or run ID format.');
  }

  try {
    const { accessToken, authUser } = getAuthContext(request);
    const client = createSupabaseUserClient(accessToken);

    const project = await ensureProjectAccess(client, projectId, authUser.id);
    if (!project) {
      return sendNotFound(response, 'Project not found or archived.');
    }

    // Verify generation run belongs to this project
    const { data: run, error: runErr } = await client
      .from('generation_runs')
      .select('id')
      .eq('id', runId)
      .eq('project_id', projectId)
      .maybeSingle();

    if (runErr) throw runErr;
    if (!run) {
      return sendNotFound(response, 'Generation run not found.');
    }

    const { data: items, error } = await client
      .from('generation_plan_items')
      .select(
        `
        id,
        sequence_number,
        status,
        topic_id,
        topics (name),
        bloom_levels (slug, name),
        difficulty_levels (slug, name),
        question_types (slug, name),
        question_styles (slug, name)
      `,
      )
      .eq('generation_run_id', runId)
      .order('sequence_number', { ascending: true });

    if (error) throw error;

    return response.json({
      data: items ?? [],
    });
  } catch (error) {
    return next(error);
  }
});

/**
 * GET /api/v1/projects/:projectId/generation-runs/:runId/questions
 */
generationRunsRouter.get(
  '/:runId/questions',
  async (request, response, next) => {
    const projectId = parseParamUuid(request, 'projectId');
    const runId = parseParamUuid(request, 'runId');
    if (!projectId || !runId) {
      return sendValidationError(response, 'Invalid project or run ID format.');
    }

    try {
      const { accessToken, authUser } = getAuthContext(request);
      const client = createSupabaseUserClient(accessToken);

      const project = await ensureProjectAccess(client, projectId, authUser.id);
      if (!project) {
        return sendNotFound(response, 'Project not found or archived.');
      }

      const { data: questions, error } = await client
        .from('questions')
        .select(
          `
        id,
        project_id,
        status,
        sort_order,
        created_at,
        current_version:question_versions!fk_questions_current_version (
          id,
          version_number,
          question_text,
          model_answer,
          explanation,
          rubric_criteria,
          topic_id,
          topics (name),
          bloom_levels (slug, name),
          difficulty_levels (slug, name),
          question_types (slug, name),
          question_styles (slug, name),
          question_options (id, option_index, option_text, is_correct, explanation),
          question_source_refs (
            id,
            evidence_text,
            relevance_score,
            chunk_id
          )
        )
      `,
        )
        .eq('generation_run_id', runId)
        .eq('project_id', projectId)
        .is('archived_at', null)
        .not('current_version_id', 'is', null)
        .order('sort_order', { ascending: true });

      if (error) throw error;

      const validQuestions = (questions ?? []).filter(
        (q: { current_version?: unknown }) => q.current_version != null,
      );

      return response.json({
        data: validQuestions,
      });
    } catch (error) {
      return next(error);
    }
  },
);
