import type { Router } from 'express';
import { createQuestionVersionSchema } from '@groundq/contracts';
import {
  ensureProjectAccess,
  getAuthContext,
  parseParamUuid,
  sendNotFound,
  sendValidationError,
} from '../../lib/route-helpers.js';
import { createSupabaseUserClient } from '../../lib/supabase.js';
import { QUESTION_DETAIL_SELECT, sortValidationRunsDesc } from './queries.js';

const VERSION_SELECT = `
  id,
  version_number,
  question_text,
  model_answer,
  explanation,
  rubric_criteria,
  origin,
  created_at,
  bloom_levels (slug, name),
  difficulty_levels (slug, name),
  question_types (slug, name),
  question_styles (slug, name),
  question_options (id, option_index, option_text, is_correct, explanation)
`;

export function registerQuestionVersionRoutes(router: Router): void {
  /**
   * POST /api/v1/projects/:projectId/questions/:questionId/versions
   * Creates a new manual revision of a question, preserving provenance and version history
   */
  router.post('/:questionId/versions', async (request, response, next) => {
    const projectId = parseParamUuid(request, 'projectId');
    const questionId = parseParamUuid(request, 'questionId');
    if (!projectId || !questionId) {
      return sendValidationError(
        response,
        'Invalid project or question ID format.',
      );
    }

    const parsedBody = createQuestionVersionSchema.safeParse(request.body);
    if (!parsedBody.success) {
      return sendValidationError(
        response,
        'Invalid question version payload.',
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

      const { data: currentQ, error: fetchErr } = await client
        .from('questions')
        .select(
          `
        id,
        current_version_id,
        current_version:question_versions!fk_questions_current_version (
          version_number,
          bloom_level_id,
          difficulty_level_id,
          question_type_id,
          style_id,
          topic_id,
          rubric_criteria,
          question_source_refs (
            chunk_id,
            relevance_score,
            evidence_text,
            display_order
          )
        )
      `,
        )
        .eq('id', questionId)
        .eq('project_id', projectId)
        .is('archived_at', null)
        .maybeSingle();

      if (fetchErr) throw fetchErr;
      if (!currentQ) {
        return sendNotFound(response, 'Question not found.');
      }

      const curVer = (
        currentQ as unknown as {
          current_version?: {
            bloom_level_id: string | null;
            difficulty_level_id: string | null;
            question_source_refs?: Array<{
              chunk_id: string;
              display_order?: number;
              evidence_text: string | null;
              relevance_score: number | null;
            }>;
            question_type_id: string | null;
            rubric_criteria?: unknown;
            style_id: string | null;
            topic_id: string | null;
            version_number: number;
          };
        }
      ).current_version;

      const nextVersionNumber = (curVer?.version_number ?? 1) + 1;

      const { data: newVersion, error: vInsertError } = await client
        .from('question_versions')
        .insert({
          bloom_level_id: curVer?.bloom_level_id || null,
          created_by: authUser.id,
          difficulty_level_id: curVer?.difficulty_level_id || null,
          explanation: parsedBody.data.explanation || null,
          model_answer: parsedBody.data.model_answer || null,
          origin: 'INSTRUCTOR_EDITED',
          question_id: questionId,
          question_text: parsedBody.data.question_text,
          question_type_id: curVer?.question_type_id || null,
          rubric_criteria:
            parsedBody.data.rubric_criteria !== undefined
              ? (parsedBody.data.rubric_criteria as unknown as object)
              : ((curVer?.rubric_criteria as object | null | undefined) ??
                null),
          style_id: curVer?.style_id || null,
          topic_id: curVer?.topic_id || null,
          version_number: nextVersionNumber,
        })
        .select('id')
        .single();

      if (vInsertError) throw vInsertError;

      if (parsedBody.data.options && parsedBody.data.options.length > 0) {
        const optionsToInsert = parsedBody.data.options.map((opt, idx) => ({
          explanation: opt.explanation || null,
          is_correct: opt.is_correct,
          option_index: opt.option_index ?? idx,
          option_text: opt.option_text,
          question_version_id: newVersion.id,
        }));

        const { error: optErr } = await client
          .from('question_options')
          .insert(optionsToInsert);

        if (optErr) throw optErr;
      }

      if (
        curVer?.question_source_refs &&
        curVer.question_source_refs.length > 0
      ) {
        const refRows = curVer.question_source_refs.map((r, idx) => ({
          chunk_id: r.chunk_id,
          display_order: r.display_order ?? idx + 1,
          evidence_text: r.evidence_text ?? null,
          question_version_id: newVersion.id,
          relevance_score: r.relevance_score ?? null,
        }));
        const { error: refErr } = await client
          .from('question_source_refs')
          .insert(refRows);
        if (refErr) throw refErr;
      }

      const { error: updateQErr } = await client
        .from('questions')
        .update({
          current_version_id: newVersion.id,
          updated_at: new Date().toISOString(),
        })
        .eq('id', questionId)
        .eq('project_id', projectId);

      if (updateQErr) throw updateQErr;

      const { data: fullQuestion, error: fullQErr } = await client
        .from('questions')
        .select(QUESTION_DETAIL_SELECT)
        .eq('id', questionId)
        .single();

      if (fullQErr) throw fullQErr;

      return response.status(201).json({
        data: sortValidationRunsDesc(
          fullQuestion as unknown as { current_version?: unknown },
        ),
      });
    } catch (error) {
      return next(error);
    }
  });

  /**
   * GET /api/v1/projects/:projectId/questions/:questionId/versions
   * Returns version history newest-first
   */
  router.get('/:questionId/versions', async (request, response, next) => {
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
        .select('id')
        .eq('id', questionId)
        .eq('project_id', projectId)
        .maybeSingle();

      if (qErr) throw qErr;
      if (!question) {
        return sendNotFound(response, 'Question not found.');
      }

      const { data: versions, error: verErr } = await client
        .from('question_versions')
        .select(VERSION_SELECT)
        .eq('question_id', questionId)
        .order('version_number', { ascending: false });

      if (verErr) throw verErr;

      return response.json({ data: versions ?? [] });
    } catch (error) {
      return next(error);
    }
  });

  /**
   * GET /api/v1/projects/:projectId/questions/:questionId/versions/:versionId
   * Returns a specific version snapshot
   */
  router.get(
    '/:questionId/versions/:versionId',
    async (request, response, next) => {
      const projectId = parseParamUuid(request, 'projectId');
      const questionId = parseParamUuid(request, 'questionId');
      const versionId = parseParamUuid(request, 'versionId');
      if (!projectId || !questionId || !versionId) {
        return sendValidationError(
          response,
          'Invalid project, question, or version ID format.',
        );
      }

      try {
        const { accessToken, authUser } = getAuthContext(request);
        const client = createSupabaseUserClient(accessToken);

        const project = await ensureProjectAccess(
          client,
          projectId,
          authUser.id,
        );
        if (!project) {
          return sendNotFound(response, 'Project not found or archived.');
        }

        const { data: question, error: qErr } = await client
          .from('questions')
          .select('id')
          .eq('id', questionId)
          .eq('project_id', projectId)
          .maybeSingle();

        if (qErr) throw qErr;
        if (!question) {
          return sendNotFound(response, 'Question not found.');
        }

        const { data: version, error: verErr } = await client
          .from('question_versions')
          .select(VERSION_SELECT)
          .eq('id', versionId)
          .eq('question_id', questionId)
          .maybeSingle();

        if (verErr) throw verErr;
        if (!version) {
          return sendNotFound(response, 'Question version not found.');
        }

        return response.json({ data: version });
      } catch (error) {
        return next(error);
      }
    },
  );
}
