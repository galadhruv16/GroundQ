import type { Router } from 'express';
import { questionStatusSchema } from '@groundq/contracts';
import { z } from 'zod';
import {
  ensureProjectAccess,
  getAuthContext,
  parseParamUuid,
  sendNotFound,
  sendValidationError,
} from '../../lib/route-helpers.js';
import { createSupabaseUserClient } from '../../lib/supabase.js';

const questionsQuerySchema = z.object({
  cursor: z.string().optional(),
  generation_run_id: z.string().uuid().optional(),
  include_archived: z.enum(['true', 'false']).default('false'),
  limit: z.coerce.number().int().min(1).max(1000).default(250),
  search: z.string().trim().max(200).optional(),
  status: questionStatusSchema.optional(),
  topic_id: z.string().uuid().optional(),
});

const QUESTION_VERSION_FIELDS = `
    id,
    version_number,
    question_text,
    model_answer,
    explanation,
    rubric_criteria,
    topic_id,
    origin,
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
      chunk_id,
      resource_chunks (
        id,
        page_number,
        resource_id,
        resources (
          original_filename
        )
      )
    ),
    validation_runs (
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
    )
`;

export const QUESTION_DETAIL_SELECT = `
  id,
  project_id,
  generation_run_id,
  status,
  sort_order,
  created_at,
  archived_at,
  current_version:question_versions!fk_questions_current_version (${QUESTION_VERSION_FIELDS}
  )
`;

const QUESTION_DETAIL_INNER_SELECT = `
  id,
  project_id,
  generation_run_id,
  status,
  sort_order,
  created_at,
  archived_at,
  current_version:question_versions!fk_questions_current_version!inner (${QUESTION_VERSION_FIELDS}
  )
`;

function escapeIlikePattern(input: string): string {
  return input.replace(/[%_\\]/g, (char) => `\\${char}`);
}

export function sortValidationRunsDesc<T extends { current_version?: unknown }>(
  question: T,
): T {
  const cv = question.current_version as
    | { validation_runs?: Array<{ created_at?: string | null }> }
    | null
    | undefined;
  if (
    cv &&
    Array.isArray(cv.validation_runs) &&
    cv.validation_runs.length > 1
  ) {
    cv.validation_runs = [...cv.validation_runs].sort((a, b) => {
      const ta = a.created_at ? Date.parse(a.created_at) : 0;
      const tb = b.created_at ? Date.parse(b.created_at) : 0;
      return tb - ta;
    });
  }
  return question;
}

export function registerQuestionQueryRoutes(router: Router): void {
  /**
   * GET /api/v1/projects/:projectId/questions
   */
  router.get('/', async (request, response, next) => {
    const projectId = parseParamUuid(request, 'projectId');
    if (!projectId) {
      return sendValidationError(response, 'Invalid project ID format.');
    }

    const parsedQuery = questionsQuerySchema.safeParse(request.query);
    if (!parsedQuery.success) {
      return sendValidationError(
        response,
        'Invalid query parameters.',
        parsedQuery.error.flatten(),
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
        generation_run_id,
        include_archived,
        limit,
        search,
        status,
        topic_id,
      } = parsedQuery.data;

      const hasVersionFilter = Boolean(
        topic_id || (search && search.length > 0),
      );

      let query = client
        .from('questions')
        .select(
          hasVersionFilter
            ? QUESTION_DETAIL_INNER_SELECT
            : QUESTION_DETAIL_SELECT,
        )
        .eq('project_id', projectId)
        .not('current_version_id', 'is', null)
        .order('sort_order', { ascending: true })
        .limit(limit);

      if (include_archived === 'false') {
        query = query.is('archived_at', null);
      }
      if (generation_run_id) {
        query = query.eq('generation_run_id', generation_run_id);
      }
      if (status) {
        query = query.eq('status', status);
      }
      if (topic_id) {
        query = query.eq('current_version.topic_id', topic_id);
      }
      if (search && search.length > 0) {
        query = query.ilike(
          'current_version.question_text',
          `%${escapeIlikePattern(search)}%`,
        );
      }

      const { data: questions, error } = await query;
      if (error) throw error;

      const validQuestions = (
        (questions ?? []) as unknown as Array<{ current_version?: unknown }>
      )
        .filter((q) => q.current_version != null)
        .map(sortValidationRunsDesc);

      return response.json({
        data: validQuestions,
      });
    } catch (error) {
      return next(error);
    }
  });

  /**
   * GET /api/v1/projects/:projectId/questions/:questionId
   */
  router.get('/:questionId', async (request, response, next) => {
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

      const { data: question, error } = await client
        .from('questions')
        .select(QUESTION_DETAIL_SELECT)
        .eq('id', questionId)
        .eq('project_id', projectId)
        .maybeSingle();

      if (error) throw error;
      if (!question) {
        return sendNotFound(response, 'Question not found.');
      }

      return response.json({
        data: sortValidationRunsDesc(
          question as unknown as { current_version?: unknown },
        ),
      });
    } catch (error) {
      return next(error);
    }
  });
}
