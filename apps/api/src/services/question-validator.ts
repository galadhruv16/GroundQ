import type { SupabaseClient } from '@supabase/supabase-js';
import { defaultAIProvider } from '../ai/providers/ollama-provider.js';
import { HttpError } from '../lib/http-error.js';
import {
  DISTRACTOR_SIMILARITY_MAX,
  DISTRACTOR_SIMILARITY_MIN,
  evaluateBloomAndStyleAlignment,
  evaluateDistractorQuality,
  evaluateGrounding,
  validateStructureAndMcq,
  type DistractorCosineScore,
} from './validation/checks.js';
import { evaluateSemanticDuplicate } from './validation/duplicate-detector.js';
import { persistValidationOutcome } from './validation/persistence.js';
import {
  computeCosineSimilarity,
  computeLexicalSimilarity,
  tokenizeContent,
} from './validation/text-metrics.js';
import {
  DUPLICATE_REVIEW_THRESHOLD,
  DUPLICATE_THRESHOLD,
  VALIDATOR_VERSION,
  type CheckResultStatus,
  type DuplicateDecision,
  type DuplicateEvaluationResult,
  type PriorQuestionItem,
  type QuestionValidationSummary,
  type ValidationCheckRecord,
  type ValidationOverallResult,
} from './validation/types.js';

export {
  DISTRACTOR_SIMILARITY_MAX,
  DISTRACTOR_SIMILARITY_MIN,
  DUPLICATE_REVIEW_THRESHOLD,
  DUPLICATE_THRESHOLD,
  VALIDATOR_VERSION,
  computeCosineSimilarity,
  computeLexicalSimilarity,
  evaluateBloomAndStyleAlignment,
  evaluateDistractorQuality,
  evaluateGrounding,
  evaluateSemanticDuplicate,
  persistValidationOutcome,
  tokenizeContent,
  validateStructureAndMcq,
  type CheckResultStatus,
  type DistractorCosineScore,
  type DuplicateDecision,
  type DuplicateEvaluationResult,
  type PriorQuestionItem,
  type QuestionValidationSummary,
  type ValidationCheckRecord,
  type ValidationOverallResult,
};

/**
 * Runs the complete multi-gate validation suite for a candidate or existing question version.
 */
export async function validateQuestionCandidate(params: {
  chunkText?: string | null;
  citationAnchor?: string | null;
  duplicatePolicy?: 'PREVENT' | 'ALLOW';
  embedFn?: (text: string) => Promise<number[] | null>;
  embeddingCache?: Map<string, number[]>;
  explanation?: string | null;
  modelAnswer?: string | null;
  options?: Array<{
    explanation?: string | null;
    is_correct: boolean;
    option_text: string;
  }>;
  priorItems: PriorQuestionItem[];
  questionType: string;
  requestedBloom: string;
  requestedStyle: string;
  semanticChunkSimilarity?: number | null;
  stem: string;
  useEmbeddings?: boolean;
}): Promise<QuestionValidationSummary> {
  const groundingCheck = evaluateGrounding({
    chunkText: params.chunkText,
    citationAnchor: params.citationAnchor,
    explanation: params.explanation,
    modelAnswer: params.modelAnswer,
    semanticChunkSimilarity: params.semanticChunkSimilarity,
    stem: params.stem,
  });

  const { structuralCheck, mcqCheck } = validateStructureAndMcq({
    modelAnswer: params.modelAnswer,
    options: params.options,
    questionType: params.questionType,
    stem: params.stem,
  });

  if (
    params.questionType.toUpperCase() === 'MCQ' &&
    params.useEmbeddings &&
    mcqCheck.result !== 'FAIL'
  ) {
    const distractorQuality = await evaluateDistractorQuality({
      embedFn: params.embedFn ?? ((text) => defaultAIProvider.embed(text)),
      embeddingCache: params.embeddingCache,
      options: params.options,
      questionType: params.questionType,
      useEmbeddings: params.useEmbeddings,
    });
    if (distractorQuality.scores.length > 0) {
      mcqCheck.evidence = {
        ...(mcqCheck.evidence ?? {}),
        distractor_cosine_scores: distractorQuality.scores,
      };
      if (
        distractorQuality.result === 'WARNING' &&
        mcqCheck.result === 'PASS'
      ) {
        mcqCheck.result = 'WARNING';
        mcqCheck.score = Math.min(mcqCheck.score ?? 1.0, 0.72);
        mcqCheck.reason =
          `${mcqCheck.reason} ${distractorQuality.reason ?? ''}`.trim();
      }
    }
  }

  const { bloomCheck, styleCheck } = evaluateBloomAndStyleAlignment({
    questionType: params.questionType,
    requestedBloom: params.requestedBloom,
    requestedStyle: params.requestedStyle,
    stem: params.stem,
  });

  const duplicate = await evaluateSemanticDuplicate({
    candidateStem: params.stem,
    duplicatePolicy: params.duplicatePolicy,
    embedFn: params.embedFn,
    embeddingCache: params.embeddingCache,
    priorItems: params.priorItems,
    useEmbeddings: params.useEmbeddings,
  });

  const checks: ValidationCheckRecord[] = [
    groundingCheck,
    bloomCheck,
    styleCheck,
    structuralCheck,
    ...(params.questionType.toUpperCase() === 'MCQ' ? [mcqCheck] : []),
    duplicate.check,
  ];

  const hasCriticalFail =
    groundingCheck.result === 'FAIL' ||
    structuralCheck.result === 'FAIL' ||
    mcqCheck.result === 'FAIL' ||
    duplicate.check.result === 'FAIL';

  const hasReviewSignal = checks.some(
    (c) => c.result === 'WARNING' || c.result === 'FAIL',
  );

  const overallResult: ValidationOverallResult = hasCriticalFail
    ? 'FAIL'
    : hasReviewSignal
      ? 'REVIEW'
      : 'PASS';

  return {
    checks,
    duplicate,
    groundingScore: groundingCheck.score ?? 0.5,
    overallResult,
    validatorVersion: VALIDATOR_VERSION,
  };
}

/**
 * Revalidates the current version of a question against its cited chunk and project bank,
 * persisting a fresh validation_run, validation_checks, duplicate_matches, and updated relevance_score.
 */
export async function revalidateQuestionById(params: {
  client: SupabaseClient;
  projectId: string;
  questionId: string;
}): Promise<{
  summary: QuestionValidationSummary;
  validationRunId: string | null;
}> {
  const { client, projectId, questionId } = params;

  const { data: questionRow, error: qErr } = await client
    .from('questions')
    .select(
      `
      id,
      project_id,
      current_version_id,
      current_version:question_versions!fk_questions_current_version (
        id,
        question_text,
        model_answer,
        explanation,
        bloom_levels (slug),
        question_types (slug),
        question_styles (slug),
        question_options (option_text, is_correct, explanation),
        question_source_refs (
          id,
          chunk_id,
          evidence_text,
          resource_chunks (text)
        )
      )
    `,
    )
    .eq('id', questionId)
    .eq('project_id', projectId)
    .is('archived_at', null)
    .maybeSingle();

  if (qErr) throw qErr;
  if (!questionRow || !questionRow.current_version_id) {
    throw new HttpError(404, 'NOT_FOUND', 'Question not found.');
  }

  const ver = (
    questionRow as unknown as {
      current_version?: {
        bloom_levels?: { slug?: string } | null;
        explanation?: string | null;
        id: string;
        model_answer?: string | null;
        question_options?: Array<{
          explanation?: string | null;
          is_correct: boolean;
          option_text: string;
        }>;
        question_source_refs?: Array<{
          chunk_id: string;
          evidence_text?: string | null;
          id: string;
          resource_chunks?: { text?: string } | null;
        }>;
        question_styles?: { slug?: string } | null;
        question_text: string;
        question_types?: { slug?: string } | null;
      } | null;
    }
  ).current_version;

  if (!ver) {
    throw new HttpError(
      404,
      'NOT_FOUND',
      'Current question version not found.',
    );
  }

  const { data: otherQuestions, error: otherErr } = await client
    .from('questions')
    .select(
      `
      id,
      current_version:question_versions!fk_questions_current_version (
        id,
        question_text
      )
    `,
    )
    .eq('project_id', projectId)
    .neq('id', questionId)
    .is('archived_at', null);

  if (otherErr) throw otherErr;

  const priorItems: PriorQuestionItem[] = (otherQuestions ?? [])
    .map((row): PriorQuestionItem | null => {
      const cv = (
        row as unknown as {
          current_version?: { id?: string; question_text?: string } | null;
        }
      ).current_version;
      return cv?.question_text
        ? {
            stem: cv.question_text,
            ...(cv.id ? { versionId: cv.id } : {}),
          }
        : null;
    })
    .filter((x): x is PriorQuestionItem => x !== null);

  const firstRef = ver.question_source_refs?.[0];
  const summary = await validateQuestionCandidate({
    chunkText: firstRef?.resource_chunks?.text ?? null,
    citationAnchor: firstRef?.evidence_text ?? null,
    duplicatePolicy: 'PREVENT',
    explanation: ver.explanation ?? null,
    modelAnswer: ver.model_answer ?? null,
    options: ver.question_options ?? [],
    priorItems,
    questionType: ver.question_types?.slug ?? 'MCQ',
    requestedBloom: ver.bloom_levels?.slug ?? 'understand',
    requestedStyle: ver.question_styles?.slug ?? 'SCENARIO',
    stem: ver.question_text,
    useEmbeddings: true,
  });

  if (firstRef?.id) {
    const { error: refUpdateErr } = await client
      .from('question_source_refs')
      .update({ relevance_score: summary.groundingScore })
      .eq('id', firstRef.id);
    if (refUpdateErr) {
      console.warn(
        `[QuestionValidator] Failed to update source ref relevance_score for ${firstRef.id}:`,
        refUpdateErr.message,
      );
    }
  }

  const { validationRunId } = await persistValidationOutcome({
    client,
    questionVersionId: ver.id,
    summary,
  });

  return { summary, validationRunId };
}
