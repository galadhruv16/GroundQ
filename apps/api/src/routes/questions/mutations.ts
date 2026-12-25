import type { Router } from 'express';
import {
  bulkRegenerateQuestionsSchema,
  bulkUpdateQuestionsStatusSchema,
  regenerateQuestionSchema,
  updateQuestionStatusSchema,
} from '@groundq/contracts';
import { HttpError } from '../../lib/http-error.js';
import {
  ensureProjectAccess,
  getAuthContext,
  parseParamUuid,
  sendError,
  sendNotFound,
  sendValidationError,
} from '../../lib/route-helpers.js';
import { createSupabaseUserClient } from '../../lib/supabase.js';
import { updateRunCounters } from '../../services/generation/persistence.js';
import { regenerateQuestionInPlace } from '../../services/question-generator.js';
import { QUESTION_DETAIL_SELECT, sortValidationRunsDesc } from './queries.js';

export function registerQuestionMutationRoutes(router: Router): void {
  /**
   * POST /api/v1/projects/:projectId/questions/bulk-status
   */
  router.post('/bulk-status', async (request, response, next) => {
    const projectId = parseParamUuid(request, 'projectId');
    if (!projectId) {
      return sendValidationError(response, 'Invalid project ID format.');
    }

    const parsedBody = bulkUpdateQuestionsStatusSchema.safeParse(request.body);
    if (!parsedBody.success) {
      return sendValidationError(
        response,
        'Invalid bulk update request.',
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

      const { question_ids, status } = parsedBody.data;

      const { data: updatedQuestions, error: updateError } = await client
        .from('questions')
        .update({ status, updated_at: new Date().toISOString() })
        .in('id', question_ids)
        .eq('project_id', projectId)
        .is('archived_at', null)
        .select('id, generation_run_id');

      if (updateError) throw updateError;

      const runIds = Array.from(
        new Set(
          (updatedQuestions ?? [])
            .map((q) => q.generation_run_id)
            .filter((id): id is string => Boolean(id)),
        ),
      );

      await Promise.all(runIds.map((rId) => updateRunCounters(client, rId)));

      return response.json({
        data: {
          updated_count: updatedQuestions?.length ?? 0,
        },
      });
    } catch (error) {
      return next(error);
    }
  });

  /**
   * POST /api/v1/projects/:projectId/questions/bulk-regenerate
   * Sequentially regenerates unaccepted questions with a single batched detail fetch afterwards
   */
  router.post('/bulk-regenerate', async (request, response, next) => {
    const projectId = parseParamUuid(request, 'projectId');
    if (!projectId) {
      return sendValidationError(response, 'Invalid project ID format.');
    }

    const parsedBody = bulkRegenerateQuestionsSchema.safeParse(request.body);
    if (!parsedBody.success) {
      return sendValidationError(
        response,
        'Invalid bulk regenerate request payload.',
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
        bloom_slug,
        difficulty_slug,
        instructor_guidance,
        model_name,
        model_provider,
        question_ids,
      } = parsedBody.data;

      const { data: questionsToRegen, error: fetchErr } = await client
        .from('questions')
        .select('id, status')
        .in('id', question_ids)
        .eq('project_id', projectId)
        .is('archived_at', null);

      if (fetchErr) throw fetchErr;

      const eligible = (questionsToRegen ?? []).filter(
        (q) => q.status !== 'ACCEPTED',
      );
      const skippedAccepted = (questionsToRegen ?? []).filter(
        (q) => q.status === 'ACCEPTED',
      );

      const regeneratedIds: string[] = [];
      for (const q of eligible) {
        await regenerateQuestionInPlace({
          bloomSlug: bloom_slug,
          client,
          difficultySlug: difficulty_slug,
          instructorGuidance: instructor_guidance,
          modelName: model_name,
          modelProvider: model_provider,
          projectId,
          questionId: q.id,
          userId: authUser.id,
        });
        regeneratedIds.push(q.id);
      }

      // Single batched detail fetch (eliminates N+1 query after regeneration loop)
      let regeneratedQuestions: Array<{ id: string }> = [];
      if (regeneratedIds.length > 0) {
        const { data: fetchedQuestions, error: detailErr } = await client
          .from('questions')
          .select(QUESTION_DETAIL_SELECT)
          .in('id', regeneratedIds)
          .eq('project_id', projectId);

        if (detailErr) throw detailErr;

        const byId = new Map(
          ((fetchedQuestions ?? []) as unknown as Array<{ id: string }>).map(
            (q) => [q.id, q],
          ),
        );
        regeneratedQuestions = regeneratedIds
          .map((id) => byId.get(id))
          .filter((q): q is { id: string } => Boolean(q))
          .map((q) =>
            sortValidationRunsDesc(
              q as unknown as { id: string; current_version?: unknown },
            ),
          );
      }

      return response.json({
        data: {
          questions: regeneratedQuestions,
          regenerated_count: regeneratedQuestions.length,
          skipped_accepted_count: skippedAccepted.length,
        },
      });
    } catch (error) {
      return next(error);
    }
  });

  /**
   * PATCH /api/v1/projects/:projectId/questions/:questionId
   * Update status or archive question
   */
  router.patch('/:questionId', async (request, response, next) => {
    const projectId = parseParamUuid(request, 'projectId');
    const questionId = parseParamUuid(request, 'questionId');
    if (!projectId || !questionId) {
      return sendValidationError(
        response,
        'Invalid project or question ID format.',
      );
    }

    const parsedBody = updateQuestionStatusSchema.safeParse(request.body);
    if (!parsedBody.success || !Object.keys(parsedBody.data).length) {
      return sendValidationError(
        response,
        'Invalid update body.',
        !parsedBody.success ? parsedBody.error.flatten() : {},
      );
    }

    try {
      const { accessToken, authUser } = getAuthContext(request);
      const client = createSupabaseUserClient(accessToken);

      const project = await ensureProjectAccess(client, projectId, authUser.id);
      if (!project) {
        return sendNotFound(response, 'Project not found or archived.');
      }

      const updatePayload: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };
      if (parsedBody.data.status !== undefined) {
        updatePayload.status = parsedBody.data.status;
      }
      if (parsedBody.data.archived_at !== undefined) {
        updatePayload.archived_at = parsedBody.data.archived_at;
      }

      const { data: updatedQuestion, error: updateError } = await client
        .from('questions')
        .update(updatePayload)
        .eq('id', questionId)
        .eq('project_id', projectId)
        .select('id, generation_run_id')
        .maybeSingle();

      if (updateError) throw updateError;
      if (!updatedQuestion) {
        return sendNotFound(response, 'Question not found.');
      }

      if (updatedQuestion.generation_run_id) {
        await updateRunCounters(client, updatedQuestion.generation_run_id);
      }

      const { data: fullQuestion, error: fetchError } = await client
        .from('questions')
        .select(QUESTION_DETAIL_SELECT)
        .eq('id', questionId)
        .single();

      if (fetchError) throw fetchError;

      return response.json({
        data: sortValidationRunsDesc(
          fullQuestion as unknown as { current_version?: unknown },
        ),
      });
    } catch (error) {
      return next(error);
    }
  });

  /**
   * POST /api/v1/projects/:projectId/questions/:questionId/regenerate
   * Regenerates an existing unaccepted question as a new version and resets status to AVAILABLE
   */
  router.post('/:questionId/regenerate', async (request, response, next) => {
    const projectId = parseParamUuid(request, 'projectId');
    const questionId = parseParamUuid(request, 'questionId');
    if (!projectId || !questionId) {
      return sendValidationError(
        response,
        'Invalid project or question ID format.',
      );
    }

    const parsedBody = regenerateQuestionSchema.safeParse(request.body);
    if (!parsedBody.success) {
      return sendValidationError(
        response,
        'Invalid regeneration payload.',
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
        bloom_slug,
        difficulty_slug,
        instructor_guidance,
        model_name,
        model_provider,
      } = parsedBody.data;

      await regenerateQuestionInPlace({
        bloomSlug: bloom_slug,
        client,
        difficultySlug: difficulty_slug,
        instructorGuidance: instructor_guidance,
        modelName: model_name,
        modelProvider: model_provider,
        projectId,
        questionId,
        userId: authUser.id,
      });

      const { data: fullQuestion, error: fetchErr } = await client
        .from('questions')
        .select(QUESTION_DETAIL_SELECT)
        .eq('id', questionId)
        .single();

      if (fetchErr) throw fetchErr;

      return response.json({
        data: sortValidationRunsDesc(
          fullQuestion as unknown as { current_version?: unknown },
        ),
      });
    } catch (error: unknown) {
      if (error instanceof HttpError) {
        return next(error);
      }
      console.error('[RegenerateQuestionInPlace Error]:', error);
      const message =
        error instanceof Error ? error.message : 'Internal server error';
      return sendError(response, 500, 'REGENERATION_FAILED', message);
    }
  });
}
