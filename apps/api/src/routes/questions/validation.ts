import type { Router } from 'express';
import {
  ensureProjectAccess,
  getAuthContext,
  parseParamUuid,
  sendNotFound,
  sendValidationError,
} from '../../lib/route-helpers.js';
import { createSupabaseUserClient } from '../../lib/supabase.js';
import { revalidateQuestionById } from '../../services/question-validator.js';

export function registerQuestionValidationRoutes(router: Router): void {
  /**
   * GET /api/v1/projects/:projectId/questions/:questionId/validation
   * Returns the latest validation run and check ledger for the question's current version
   */
  router.get('/:questionId/validation', async (request, response, next) => {
    const projectId = parseParamUuid(request, 'projectId');
    const questionId = parseParamUuid(request, 'questionId');
    if (!projectId || !questionId) {
      return sendValidationError(
        response,
        'Invalid project or question ID format.',
      );
    }

    try {
      const { accessToken, authUser } = getAuthContext(request);
      const client = createSupabaseUserClient(accessToken);

      const project = await ensureProjectAccess(client, projectId, authUser.id);
      if (!project) {
        return sendNotFound(response, 'Project not found or archived.');
      }

      const { data: question, error: qErr } = await client
        .from('questions')
        .select('id, current_version_id')
        .eq('id', questionId)
        .eq('project_id', projectId)
        .maybeSingle();

      if (qErr) throw qErr;
      if (!question || !question.current_version_id) {
        return sendNotFound(response, 'Question not found.');
      }

      const { data: valRun, error: valErr } = await client
        .from('validation_runs')
        .select(
          `
          id,
          overall_result,
          status,
          validator_version,
          created_at,
          validation_checks (
            id,
            check_type,
            result,
            score,
            reason,
            evidence
          )
        `,
        )
        .eq('question_version_id', question.current_version_id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (valErr) throw valErr;

      return response.json({
        data: valRun ?? {
          overall_result: 'REVIEW',
          status: 'NOT_RUN',
          validation_checks: [],
        },
      });
    } catch (error) {
      return next(error);
    }
  });

  /**
   * POST /api/v1/projects/:projectId/questions/:questionId/revalidate
   * Re-runs multi-gate validation and semantic duplicate checking on the current question version
   */
  router.post('/:questionId/revalidate', async (request, response, next) => {
    const projectId = parseParamUuid(request, 'projectId');
    const questionId = parseParamUuid(request, 'questionId');
    if (!projectId || !questionId) {
      return sendValidationError(
        response,
        'Invalid project or question ID format.',
      );
    }

    try {
      const { accessToken, authUser } = getAuthContext(request);
      const client = createSupabaseUserClient(accessToken);

      const project = await ensureProjectAccess(client, projectId, authUser.id);
      if (!project) {
        return sendNotFound(response, 'Project not found or archived.');
      }

      const { summary, validationRunId } = await revalidateQuestionById({
        client,
        projectId,
        questionId,
      });

      return response.status(202).json({
        data: {
          checks: summary.checks,
          grounding_score: summary.groundingScore,
          overall_result: summary.overallResult,
          status: 'COMPLETED',
          validation_run_id: validationRunId,
          validator_version: summary.validatorVersion,
        },
      });
    } catch (error) {
      return next(error);
    }
  });
}
