import type { SupabaseClient } from '@supabase/supabase-js';
import type { GeneratedQuestionItem } from '@groundq/contracts';
import {
  persistValidationOutcome,
  validateQuestionCandidate,
  type QuestionValidationSummary,
} from '../question-validator.js';
import type { PlanTarget } from './planner.js';
import type { ReferenceTables } from './references.js';
import type { RawSynthesizedQuestion } from './synthesizer.js';

export class DatabasePersistenceError extends Error {
  constructor(
    message: string,
    public override readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'DatabasePersistenceError';
  }
}

/**
 * Recalculates and updates accepted_count and review_count on a generation run.
 * Keeps accepted_count aligned with generation-time semantics (total non-archived
 * questions produced by the run) and review_count = max(0, requested_count - accepted_count),
 * so curating question statuses never clobbers generation completion badges.
 */
export async function updateRunCounters(
  client: SupabaseClient,
  runId: string,
): Promise<void> {
  const [runRes, generatedRes] = await Promise.all([
    client
      .from('generation_runs')
      .select('requested_count')
      .eq('id', runId)
      .maybeSingle(),
    client
      .from('questions')
      .select('id', { count: 'exact', head: true })
      .eq('generation_run_id', runId)
      .is('archived_at', null),
  ]);

  if (runRes.error) {
    throw new Error(
      `Failed to fetch generation run ${runId}: ${runRes.error.message}`,
    );
  }
  if (generatedRes.error) {
    throw new Error(
      `Failed to count generated questions for run ${runId}: ${generatedRes.error.message}`,
    );
  }

  const generatedCount = generatedRes.count ?? 0;
  const requestedCount =
    typeof runRes.data?.requested_count === 'number'
      ? runRes.data.requested_count
      : generatedCount;

  const { error: updateErr } = await client
    .from('generation_runs')
    .update({
      accepted_count: generatedCount,
      review_count: Math.max(0, requestedCount - generatedCount),
    })
    .eq('id', runId);

  if (updateErr) {
    throw new Error(
      `Failed to update generation run counters for run ${runId}: ${updateErr.message}`,
    );
  }
}

/**
 * Persists a generated question, its initial version, already-shuffled MCQ options,
 * source reference, and multi-gate validation outcome.
 */
export async function persistGeneratedQuestion(params: {
  baseSortOrder?: number;
  client: SupabaseClient;
  item: RawSynthesizedQuestion;
  persistedIndex?: number;
  planItemId: string;
  projectId: string;
  refs: ReferenceTables;
  runId: string;
  selectedChunkId?: string;
  target: PlanTarget;
  validationSummary?: QuestionValidationSummary;
}): Promise<(GeneratedQuestionItem & { version_id?: string }) | null> {
  const {
    baseSortOrder = 0,
    client,
    item,
    persistedIndex,
    planItemId,
    projectId,
    refs,
    runId,
    selectedChunkId,
    target,
    validationSummary,
  } = params;

  // 1. Insert question shell with strictly contiguous monotonic sort order
  const { data: qData, error: qErr } = await client
    .from('questions')
    .insert({
      generation_plan_item_id: planItemId,
      generation_run_id: runId,
      project_id: projectId,
      sort_order: baseSortOrder + (persistedIndex ?? target.sequenceNumber),
      status: 'AVAILABLE',
    })
    .select('id')
    .single();

  if (qErr || !qData) {
    throw new DatabasePersistenceError(
      `Failed to persist question shell: ${qErr?.message || 'No data returned'}`,
      qErr,
    );
  }
  const questionId = qData.id;

  // 2. Insert initial question version
  const { data: vData, error: vErr } = await client
    .from('question_versions')
    .insert({
      bloom_level_id: refs.bloom.get(target.bloomSlug) || null,
      difficulty_level_id: refs.difficulty.get(target.difficultySlug) || null,
      explanation: item.explanation || null,
      model_answer: item.model_answer || null,
      origin: 'AI_GENERATED',
      question_id: questionId,
      question_text: item.stem,
      question_type_id: refs.types.get(target.typeSlug) || null,
      rubric_criteria: item.rubric_criteria
        ? (item.rubric_criteria as unknown as object)
        : null,
      style_id: refs.styles.get(target.styleSlug) || null,
      topic_id: target.topicId,
      version_number: 1,
    })
    .select('id')
    .single();

  if (vErr || !vData) {
    throw new DatabasePersistenceError(
      `Failed to persist question version: ${vErr?.message || 'No data returned'}`,
      vErr,
    );
  }
  const versionId = vData.id;

  // 3. Persist already-shuffled MCQ options in exact deterministic order (no double-shuffle)
  const persistedOptions = item.options?.map((opt, idx) => ({
    explanation: opt.explanation || null,
    is_correct: Boolean(opt.is_correct),
    option_index: idx,
    option_text: opt.option_text || `Option ${idx + 1}`,
  }));

  if (persistedOptions && persistedOptions.length > 0) {
    const optionRows = persistedOptions.map((opt) => ({
      ...opt,
      question_version_id: versionId,
    }));
    const { error: optErr } = await client
      .from('question_options')
      .insert(optionRows);
    if (optErr) {
      throw new DatabasePersistenceError(
        `Failed to insert question options: ${optErr.message}`,
        optErr,
      );
    }
  }

  const computedGroundingScore = validationSummary?.groundingScore ?? 0.5;

  // 4. Insert source reference with computed grounding relevance score
  if (selectedChunkId) {
    const { error: refErr } = await client.from('question_source_refs').insert({
      chunk_id: selectedChunkId,
      evidence_text: item.citation_anchor || item.evidence_quote || null,
      question_version_id: versionId,
      relevance_score: computedGroundingScore,
    });
    if (refErr) {
      console.warn(
        `[QuestionPersistence] Failed to insert source ref for version ${versionId}:`,
        refErr.message,
      );
    }
  }

  // 5. Record validation run, multi-gate checks, and semantic duplicate matches
  if (validationSummary) {
    await persistValidationOutcome({
      client,
      questionVersionId: versionId,
      summary: validationSummary,
    });
  } else {
    const fallbackSummary = await validateQuestionCandidate({
      citationAnchor: item.citation_anchor,
      explanation: item.explanation,
      modelAnswer: item.model_answer,
      options: item.options,
      priorItems: [],
      questionType: target.typeSlug,
      requestedBloom: target.bloomSlug,
      requestedStyle: target.styleSlug,
      stem: item.stem,
      useEmbeddings: false,
    });
    await persistValidationOutcome({
      client,
      questionVersionId: versionId,
      summary: fallbackSummary,
    });
  }

  // 6. Publish current_version_id ONLY after options, source refs, and validation are persisted
  const { error: curVerErr } = await client
    .from('questions')
    .update({ current_version_id: versionId })
    .eq('id', questionId);

  if (curVerErr) {
    throw new DatabasePersistenceError(
      `Failed to set current_version_id: ${curVerErr.message}`,
      curVerErr,
    );
  }

  return {
    attribution_score: computedGroundingScore,
    bloom_level: target.bloomSlug,
    citation_anchor: item.citation_anchor,
    correct_answer: persistedOptions?.find((o) => o.is_correct)?.option_text,
    difficulty: target.difficultySlug,
    evidence_quote: item.evidence_quote,
    explanation: item.explanation,
    id: questionId,
    model_answer: item.model_answer,
    options: persistedOptions?.map((o) => ({
      is_correct: o.is_correct,
      option_index: o.option_index,
      option_text: o.option_text,
    })),
    question_type: target.typeSlug,
    status: 'AVAILABLE',
    stem: item.stem,
    style: target.styleSlug,
    topic_id: target.topicId,
    version_id: versionId,
    version_number: 1,
  };
}
