import type { SupabaseClient } from '@supabase/supabase-js';
import {
  OllamaProvider,
  normalizeModelTag,
} from '../../ai/providers/ollama-provider.js';
import { env } from '../../config/env.js';
import { HttpError } from '../../lib/http-error.js';
import { resolveDefaultModel } from '../../lib/route-helpers.js';
import {
  persistValidationOutcome,
  validateQuestionCandidate,
  type PriorQuestionItem,
} from '../question-validator.js';
import { updateRunCounters } from './persistence.js';
import type { PlanTarget } from './planner.js';
import { loadReferences } from './references.js';
import {
  synthesizeQuestionItem,
  type RawSynthesizedQuestion,
} from './synthesizer.js';

export interface RegenerateQuestionOptions {
  bloomSlug?: string;
  client: SupabaseClient;
  difficultySlug?: string;
  instructorGuidance?: string;
  modelName?: string;
  modelProvider?: string;
  projectId: string;
  questionId: string;
  userId?: string;
}

const MAX_VALIDATION_RETRIES = 2;

/**
 * Regenerates an existing unaccepted question by creating a NEW immutable question_versions
 * record (version_number + 1, origin: 'AI_REGENERATED') and advancing current_version_id,
 * preserving full version history and enforcing strict intra-project deduplication (< 0.82).
 */
export async function regenerateQuestionInPlace(
  params: RegenerateQuestionOptions,
): Promise<{
  dedupScore: number;
  questionId: string;
  regenerated: boolean;
}> {
  const {
    bloomSlug,
    client,
    difficultySlug,
    instructorGuidance,
    modelName,
    modelProvider,
    projectId,
    questionId,
    userId,
  } = params;

  // 1. Fetch active unarchived question and its current version details
  const { data: existingQ, error: fetchErr } = await client
    .from('questions')
    .select(
      `
      id,
      project_id,
      generation_run_id,
      status,
      sort_order,
      current_version_id,
      current_version:question_versions!fk_questions_current_version (
        id,
        version_number,
        question_text,
        topic_id,
        bloom_level_id,
        difficulty_level_id,
        question_type_id,
        style_id,
        bloom_levels (slug),
        difficulty_levels (slug),
        question_types (slug),
        question_styles (slug),
        topics (name),
        question_source_refs (
          id,
          chunk_id,
          evidence_text,
          resource_chunks (
            id,
            page_number,
            resource_id,
            text,
            resources (
              original_filename
            )
          )
        )
      )
    `,
    )
    .eq('id', questionId)
    .eq('project_id', projectId)
    .is('archived_at', null)
    .maybeSingle();

  if (fetchErr) throw fetchErr;
  if (!existingQ) {
    throw new HttpError(404, 'NOT_FOUND', 'Question not found.');
  }

  // 2. Lock guardrail: Accepted questions cannot be regenerated
  if (existingQ.status === 'ACCEPTED') {
    throw new HttpError(
      400,
      'QUESTION_LOCKED',
      'Accepted questions are locked to preserve assessment integrity and cannot be regenerated.',
    );
  }

  const curVer = (
    existingQ as unknown as {
      current_version?: {
        bloom_level_id?: string | null;
        bloom_levels?: { slug: string };
        difficulty_level_id?: string | null;
        difficulty_levels?: { slug: string };
        id: string;
        question_text?: string;
        question_source_refs?: Array<{
          chunk_id: string;
          evidence_text: string | null;
          id: string;
          resource_chunks?: {
            id: string;
            page_number: number | null;
            resource_id: string;
            text: string;
          };
        }>;
        question_styles?: { slug: string };
        question_type_id?: string | null;
        question_types?: { slug: string };
        style_id?: string | null;
        topic_id: string | null;
        topics?: { name: string };
        version_number: number;
      };
    }
  ).current_version;

  const currentChunkRef = curVer?.question_source_refs?.[0];
  const chunkData = currentChunkRef?.resource_chunks;

  // 3. Load reference tables
  const refs = await loadReferences(client);

  const activeBloomSlug = (
    bloomSlug ||
    curVer?.bloom_levels?.slug ||
    'analyze'
  ).toLowerCase();
  const activeDifficultySlug = (
    difficultySlug ||
    curVer?.difficulty_levels?.slug ||
    'MEDIUM'
  ).toUpperCase();
  const activeTypeSlug = (curVer?.question_types?.slug || 'MCQ').toUpperCase();
  const activeStyleSlug = (
    curVer?.question_styles?.slug || 'SCENARIO'
  ).toUpperCase();
  const activeTopicId = curVer?.topic_id || null;
  const activeTopicName = curVer?.topics?.name || 'Curriculum Module';

  // 4. Resolve non-archived, non-PYQ grounding chunk content
  let chunkContent = chunkData?.text || '';
  let selectedChunkId = currentChunkRef?.chunk_id;
  let pageNumber = chunkData?.page_number ?? 1;
  let resourceId = chunkData?.resource_id || '';

  if (!chunkContent && selectedChunkId) {
    const { data: cRow, error: cRowErr } = await client
      .from('resource_chunks')
      .select('id, text, page_number, resource_id')
      .eq('id', selectedChunkId)
      .maybeSingle();
    if (cRowErr) throw cRowErr;
    if (cRow) {
      chunkContent = cRow.text;
      pageNumber = cRow.page_number;
      resourceId = cRow.resource_id;
    }
  }

  if (!chunkContent) {
    const { data: fallbackChunk, error: fallbackErr } = await client
      .from('resource_chunks')
      .select(
        'id, text, page_number, resource_id, resources!inner(project_id, archived_at, resource_kind)',
      )
      .eq('resources.project_id', projectId)
      .is('resources.archived_at', null)
      .neq('resources.resource_kind', 'PYQ')
      .limit(1)
      .maybeSingle();
    if (fallbackErr) throw fallbackErr;
    if (fallbackChunk) {
      chunkContent = fallbackChunk.text;
      selectedChunkId = fallbackChunk.id;
      pageNumber = fallbackChunk.page_number;
      resourceId = fallbackChunk.resource_id;
    }
  }

  // 5. Gather existing question stems & version IDs in the project for semantic deduplication
  const { data: projectQuestions, error: pqErr } = await client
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

  if (pqErr) throw pqErr;

  const existingPriorItems: PriorQuestionItem[] = (projectQuestions ?? [])
    .map((q): PriorQuestionItem | null => {
      const ver = (
        q as unknown as {
          current_version?: { id?: string; question_text?: string };
        }
      ).current_version;
      return ver?.question_text
        ? {
            stem: ver.question_text,
            ...(ver.id ? { versionId: ver.id } : {}),
          }
        : null;
    })
    .filter((x): x is PriorQuestionItem => x !== null);

  // 6. Build Target & Blueprint
  const target: PlanTarget = {
    bloomSlug: activeBloomSlug,
    difficultySlug: activeDifficultySlug,
    sequenceNumber: existingQ.sort_order || 1,
    styleSlug: activeStyleSlug,
    topicId: activeTopicId,
    typeSlug: activeTypeSlug,
  };

  let origProvider: 'gemini' | 'groq' | 'ollama' | undefined;
  let origModel: string | undefined;

  if (existingQ.generation_run_id) {
    const { data: runData, error: runErr } = await client
      .from('generation_runs')
      .select('model_provider, model_name')
      .eq('id', existingQ.generation_run_id)
      .maybeSingle();
    if (runErr) throw runErr;
    if (runData) {
      origProvider = runData.model_provider as 'gemini' | 'groq' | 'ollama';
      origModel = runData.model_name;
    }
  }

  const resolvedProvider: 'gemini' | 'groq' | 'ollama' =
    (modelProvider as 'gemini' | 'groq' | 'ollama') || origProvider || 'ollama';

  const rawModel = resolveDefaultModel(
    resolvedProvider,
    modelName || origModel,
  );
  const resolvedModel: string =
    resolvedProvider === 'ollama' ? normalizeModelTag(rawModel) : rawModel;

  if (resolvedProvider === 'ollama' && env.NODE_ENV !== 'test') {
    const ollamaPreflight = await new OllamaProvider(
      env.OLLAMA_BASE_URL,
      resolvedModel,
    ).checkPreflight(resolvedModel);
    if (!ollamaPreflight.available) {
      throw new HttpError(
        503,
        'SERVICE_UNAVAILABLE',
        ollamaPreflight.error || 'Local Ollama service is unavailable.',
      );
    }
  }

  const nextVersionNumber = (curVer?.version_number ?? 1) + 1;
  const regenSeed = 42 + nextVersionNumber * 997;
  const isLocal = resolvedProvider === 'ollama';

  const blueprint = {
    model_name: resolvedModel,
    model_provider: resolvedProvider,
    seed: regenSeed,
    temperature: isLocal ? 0.2 : 0.15,
  };

  const priorStemsForPrompt = [
    curVer?.question_text,
    ...existingPriorItems.map((p) => p.stem),
  ].filter((s): s is string => Boolean(s && s.trim()));

  const chunkPayload = {
    chunk_index: 0,
    id: selectedChunkId || 'chk-01',
    page_number: pageNumber,
    resource_id: resourceId,
    text: chunkContent,
  };

  // 7. Synthesize question candidate (options already shuffled once inside synthesizeQuestionItem)
  let synthesized: RawSynthesizedQuestion = await synthesizeQuestionItem({
    blueprint,
    chunk: chunkPayload,
    instructorGuidance,
    maxExcerptChars: isLocal ? 750 : undefined,
    priorStems: priorStemsForPrompt,
    target,
    topicName: activeTopicName,
  });

  const regenEmbeddingCache = new Map<string, number[]>();
  let regenValidation = await validateQuestionCandidate({
    chunkText: chunkContent,
    citationAnchor: synthesized.citation_anchor,
    duplicatePolicy: 'PREVENT',
    embeddingCache: regenEmbeddingCache,
    explanation: synthesized.explanation,
    modelAnswer: synthesized.model_answer,
    options: synthesized.options,
    priorItems: existingPriorItems,
    questionType: activeTypeSlug,
    requestedBloom: activeBloomSlug,
    requestedStyle: activeStyleSlug,
    stem: synthesized.stem,
    useEmbeddings: true,
  });
  let maxSimilarity = regenValidation.duplicate.maxSimilarity;

  const maxValRetries = isLocal ? 1 : MAX_VALIDATION_RETRIES;
  let valAttempt = 0;
  while (
    regenValidation.overallResult === 'FAIL' &&
    valAttempt < maxValRetries
  ) {
    valAttempt++;
    const failedReasons = regenValidation.checks
      .filter((c) => c.result === 'FAIL')
      .map(
        (c) => `[${c.check_type}] ${c.reason || 'Validation check failed.'}`,
      );

    synthesized = await synthesizeQuestionItem({
      attempt: valAttempt + 1,
      blueprint: {
        ...blueprint,
        seed: regenSeed + valAttempt * 313,
        temperature: isLocal ? 0.25 : 0.25,
      },
      chunk: chunkPayload,
      instructorGuidance: instructorGuidance
        ? `${instructorGuidance} (Ensure the question framing, distractors, and phrasing are completely distinct from existing test items)`
        : 'Ensure the question framing, distractors, and phrasing are completely distinct from existing test items.',
      maxExcerptChars: isLocal ? 750 : undefined,
      priorStems: priorStemsForPrompt,
      target,
      topicName: activeTopicName,
      validationFeedback: failedReasons,
    });

    regenValidation = await validateQuestionCandidate({
      chunkText: chunkContent,
      citationAnchor: synthesized.citation_anchor,
      duplicatePolicy: 'PREVENT',
      embeddingCache: regenEmbeddingCache,
      explanation: synthesized.explanation,
      modelAnswer: synthesized.model_answer,
      options: synthesized.options,
      priorItems: existingPriorItems,
      questionType: activeTypeSlug,
      requestedBloom: activeBloomSlug,
      requestedStyle: activeStyleSlug,
      stem: synthesized.stem,
      useEmbeddings: true,
    });
    maxSimilarity = regenValidation.duplicate.maxSimilarity;
  }

  if (regenValidation.overallResult === 'FAIL') {
    const failedChecks = regenValidation.checks.filter(
      (c) => c.result === 'FAIL',
    );
    const hasDuplicateFail = failedChecks.some(
      (c) => c.check_type === 'DUPLICATE',
    );
    if (hasDuplicateFail) {
      throw new HttpError(
        409,
        'DUPLICATE_DETECTED',
        'Regeneration produced a duplicate question exceeding similarity threshold (0.82).',
      );
    }
    const reasons = failedChecks
      .map((c) => `[${c.check_type}] ${c.reason || 'failed'}`)
      .join('; ');
    throw new HttpError(
      422,
      'VALIDATION_FAILED',
      `Regeneration failed validation after ${maxValRetries} retries: ${reasons}`,
    );
  }

  // 8. Preserve version history: insert a NEW question_versions row instead of mutating in place
  const { data: newVersion, error: vInsertErr } = await client
    .from('question_versions')
    .insert({
      bloom_level_id:
        refs.bloom.get(activeBloomSlug) || curVer?.bloom_level_id || null,
      ...(userId ? { created_by: userId } : {}),
      difficulty_level_id:
        refs.difficulty.get(activeDifficultySlug) ||
        curVer?.difficulty_level_id ||
        null,
      explanation: synthesized.explanation || null,
      model_answer: synthesized.model_answer || null,
      origin: 'AI_REGENERATED',
      question_id: questionId,
      question_text: synthesized.stem,
      question_type_id:
        refs.types.get(activeTypeSlug) || curVer?.question_type_id || null,
      rubric_criteria: synthesized.rubric_criteria
        ? (synthesized.rubric_criteria as unknown as object)
        : null,
      style_id: refs.styles.get(activeStyleSlug) || curVer?.style_id || null,
      topic_id: activeTopicId,
      version_number: nextVersionNumber,
    })
    .select('id')
    .single();

  if (vInsertErr || !newVersion) {
    throw new Error(
      `Failed to create regenerated question version: ${vInsertErr?.message || 'No data returned'}`,
    );
  }

  const newVersionId = newVersion.id;

  // Insert options for the new version (preserving exact order produced by synthesizeQuestionItem)
  if (synthesized.options && synthesized.options.length > 0) {
    const optionRows = synthesized.options.map((opt, idx) => ({
      explanation: opt.explanation || null,
      is_correct: Boolean(opt.is_correct),
      option_index: idx,
      option_text: opt.option_text,
      question_version_id: newVersionId,
    }));
    const { error: insertOptErr } = await client
      .from('question_options')
      .insert(optionRows);
    if (insertOptErr) {
      throw new Error(
        `Failed to save regenerated question options: ${insertOptErr.message}`,
      );
    }
  }

  // Insert source provenance on the new version
  if (selectedChunkId) {
    const { error: insertRefErr } = await client
      .from('question_source_refs')
      .insert({
        chunk_id: selectedChunkId,
        evidence_text:
          synthesized.citation_anchor || synthesized.evidence_quote || null,
        question_version_id: newVersionId,
        relevance_score: regenValidation.groundingScore,
      });
    if (insertRefErr) {
      throw new Error(
        `Failed to insert question source reference: ${insertRefErr.message}`,
      );
    }
  }

  await persistValidationOutcome({
    client,
    questionVersionId: newVersionId,
    summary: regenValidation,
  });

  // 9. Advance question.current_version_id and reset status to AVAILABLE
  const { error: updateQuestionErr } = await client
    .from('questions')
    .update({
      current_version_id: newVersionId,
      status: 'AVAILABLE',
      updated_at: new Date().toISOString(),
    })
    .eq('id', questionId)
    .eq('project_id', projectId);

  if (updateQuestionErr) {
    throw new Error(
      `Failed to update question current version and status: ${updateQuestionErr.message}`,
    );
  }

  // 10. Update generation run counters
  if (existingQ.generation_run_id) {
    await updateRunCounters(client, existingQ.generation_run_id);
  }

  return {
    dedupScore: maxSimilarity,
    questionId,
    regenerated: true,
  };
}
