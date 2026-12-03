import type { SupabaseClient } from '@supabase/supabase-js';
import { defaultAIProvider } from '../ai/providers/ollama-provider.js';
import { STOPWORDS } from './topic-inferencer.js';

export type CheckResultStatus = 'PASS' | 'FAIL' | 'WARNING' | 'NOT_APPLICABLE';
export type ValidationOverallResult = 'PASS' | 'FAIL' | 'REVIEW';
export type DuplicateDecision = 'DUPLICATE' | 'NOT_DUPLICATE' | 'REVIEW';

export interface ValidationCheckRecord {
  check_type:
    | 'GROUNDING'
    | 'BLOOM_ALIGNMENT'
    | 'STYLE_ALIGNMENT'
    | 'STRUCTURAL'
    | 'MCQ_VALIDITY'
    | 'DUPLICATE';
  evidence: Record<string, unknown>;
  reason: string;
  result: CheckResultStatus;
  score: number | null;
}

export interface PriorQuestionItem {
  embedding?: number[] | null;
  stem: string;
  versionId?: string;
}

export interface DuplicateEvaluationResult {
  check: ValidationCheckRecord;
  decision: DuplicateDecision;
  matchedStem: string | null;
  matchedVersionId: string | null;
  maxSimilarity: number;
  method: 'embedding_cosine' | 'lexical_jaccard';
}

export interface QuestionValidationSummary {
  checks: ValidationCheckRecord[];
  duplicate: DuplicateEvaluationResult;
  groundingScore: number;
  overallResult: ValidationOverallResult;
  validatorVersion: string;
}

export const VALIDATOR_VERSION = 'v1.2.0';
export const DUPLICATE_THRESHOLD = 0.82;
export const DUPLICATE_REVIEW_THRESHOLD = 0.68;

const BANNED_BRAND_NOISE = [
  'microsoft word',
  'mozilla firefox',
  'libreoffice',
  'adobe acrobat',
  'wps office',
];

const GIVEAWAY_OPTION_PATTERNS = [
  /^all of the above$/i,
  /^none of the above$/i,
  /^both [a-d] and [a-d]$/i,
  /^all of these$/i,
  /^none of these$/i,
];

/**
 * Normalizes text into a set of meaningful lowercase content tokens.
 */
export function tokenizeContent(text: string): Set<string> {
  const normalized = text
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .trim();
  if (!normalized) return new Set();
  return new Set(
    normalized.split(/\s+/).filter((w) => w.length > 2 && !STOPWORDS.has(w)),
  );
}

/**
 * Computes lexical Jaccard similarity on normalized word sets (>2 chars).
 */
export function computeLexicalSimilarity(a: string, b: string): number {
  const normA = a
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .trim();
  const normB = b
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .trim();
  if (!normA || !normB) return 0;
  if (normA === normB) return 1.0;

  const wordsA = new Set(normA.split(/\s+/).filter((w) => w.length > 2));
  const wordsB = new Set(normB.split(/\s+/).filter((w) => w.length > 2));
  if (wordsA.size === 0 || wordsB.size === 0) return 0;

  let intersection = 0;
  for (const w of wordsA) {
    if (wordsB.has(w)) intersection++;
  }
  const union = wordsA.size + wordsB.size - intersection;
  return union > 0 ? intersection / union : 0;
}

/**
 * Computes cosine similarity in [0, 1] for two equal-length dense vectors.
 */
export function computeCosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const va = a[i] ?? 0;
    const vb = b[i] ?? 0;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  if (normA === 0 || normB === 0) return 0;
  const raw = dot / (Math.sqrt(normA) * Math.sqrt(normB));
  return Math.max(0, Math.min(1, raw));
}

/**
 * Evaluates source grounding of a question against its cited chunk text and optional vector similarity.
 */
export function evaluateGrounding(params: {
  chunkText?: string | null;
  citationAnchor?: string | null;
  explanation?: string | null;
  modelAnswer?: string | null;
  semanticChunkSimilarity?: number | null;
  stem: string;
}): ValidationCheckRecord {
  const chunkText = params.chunkText?.trim() ?? '';
  if (!chunkText) {
    return {
      check_type: 'GROUNDING',
      evidence: {
        chunk_available: false,
        semantic_similarity: params.semanticChunkSimilarity ?? null,
      },
      reason:
        'Source chunk text unavailable for automated byte-span verification.',
      result: 'WARNING',
      score:
        typeof params.semanticChunkSimilarity === 'number'
          ? Number(params.semanticChunkSimilarity.toFixed(3))
          : 0.5,
    };
  }

  const chunkLower = chunkText.toLowerCase().replace(/\s+/g, ' ');
  const anchor = (params.citationAnchor ?? '').trim();
  const anchorLower = anchor.toLowerCase().replace(/\s+/g, ' ');

  // 1. Check direct or partial anchor match inside source chunk
  let anchorMatchScore = 0;
  if (anchorLower.length >= 12) {
    if (chunkLower.includes(anchorLower)) {
      anchorMatchScore = 1.0;
    } else {
      const anchorTokens = tokenizeContent(anchor);
      const chunkTokens = tokenizeContent(chunkText);
      if (anchorTokens.size > 0) {
        let hits = 0;
        for (const t of anchorTokens) {
          if (chunkTokens.has(t)) hits++;
        }
        anchorMatchScore = hits / anchorTokens.size;
      }
    }
  }

  // 2. Compute content token recall of the question + rationale against the source chunk
  const combinedQuestionText = [
    params.stem,
    params.modelAnswer ?? '',
    params.explanation ?? '',
    anchor,
  ]
    .filter(Boolean)
    .join(' ');
  const qTokens = tokenizeContent(combinedQuestionText);
  const cTokens = tokenizeContent(chunkText);

  let overlapCount = 0;
  for (const t of qTokens) {
    if (cTokens.has(t)) overlapCount++;
  }
  const lexicalRecall =
    qTokens.size > 0
      ? Math.min(1, overlapCount / Math.min(qTokens.size, 18))
      : 0;

  // 3. Combine lexical coverage, citation anchor verification, and optional semantic vector similarity
  const semanticSim =
    typeof params.semanticChunkSimilarity === 'number'
      ? Math.max(0, Math.min(1, params.semanticChunkSimilarity))
      : null;

  let compositeScore: number;
  if (semanticSim !== null) {
    compositeScore =
      0.45 * semanticSim + 0.35 * lexicalRecall + 0.2 * anchorMatchScore;
  } else {
    compositeScore =
      anchorLower.length >= 12
        ? 0.55 * lexicalRecall + 0.45 * anchorMatchScore
        : lexicalRecall;
  }

  // Reward verified exact quote matches appropriately without saturating to a fake constant
  if (anchorMatchScore === 1.0 && compositeScore < 0.78) {
    compositeScore = Math.max(compositeScore, 0.78);
  }

  const roundedScore = Number(
    Math.max(0, Math.min(1, compositeScore)).toFixed(3),
  );
  const result: CheckResultStatus =
    roundedScore >= 0.42 || anchorMatchScore >= 0.65
      ? 'PASS'
      : roundedScore >= 0.24
        ? 'WARNING'
        : 'FAIL';

  return {
    check_type: 'GROUNDING',
    evidence: {
      anchor_match: Number(anchorMatchScore.toFixed(3)),
      lexical_overlap_tokens: overlapCount,
      semantic_similarity:
        semanticSim !== null ? Number(semanticSim.toFixed(3)) : null,
    },
    reason:
      result === 'PASS'
        ? `Grounded in source chunk (score ${roundedScore.toFixed(2)}, ${overlapCount} overlapping domain terms).`
        : result === 'WARNING'
          ? `Moderate grounding overlap (${roundedScore.toFixed(2)}); verify conceptual alignment manually.`
          : `Low grounding alignment (${roundedScore.toFixed(2)}) against cited source chunk.`,
    result,
    score: roundedScore,
  };
}

/**
 * Validates question structure, brand-noise hygiene, and MCQ option/distractor integrity.
 */
export function validateStructureAndMcq(params: {
  modelAnswer?: string | null;
  options?: Array<{
    explanation?: string | null;
    is_correct: boolean;
    option_text: string;
  }>;
  questionType: string;
  stem: string;
}): {
  mcqCheck: ValidationCheckRecord;
  structuralCheck: ValidationCheckRecord;
} {
  const stemTrimmed = params.stem.trim();
  const combinedLower = [
    stemTrimmed,
    params.modelAnswer ?? '',
    ...(params.options ?? []).map((o) => o.option_text),
  ]
    .join(' ')
    .toLowerCase();

  const detectedBrand = BANNED_BRAND_NOISE.find((b) =>
    combinedLower.includes(b),
  );
  const isStemTooShort = stemTrimmed.length < 15;
  const typeUpper = params.questionType.toUpperCase();
  const isMcq = typeUpper === 'MCQ';

  const hasModelAnswer = Boolean(
    params.modelAnswer && params.modelAnswer.trim().length >= 10,
  );

  let structuralResult: CheckResultStatus = 'PASS';
  let structuralScore = 1.0;
  let structuralReason = 'Question structure and content hygiene passed.';

  if (isStemTooShort || detectedBrand) {
    structuralResult = 'FAIL';
    structuralScore = 0.0;
    structuralReason = detectedBrand
      ? `Detected non-curriculum brand noise ("${detectedBrand}").`
      : 'Question stem is too short (< 15 characters).';
  } else if (!isMcq && !hasModelAnswer) {
    structuralResult = 'WARNING';
    structuralScore = 0.65;
    structuralReason = `${typeUpper} question is missing a detailed model_answer.`;
  }

  const structuralCheck: ValidationCheckRecord = {
    check_type: 'STRUCTURAL',
    evidence: {
      brand_noise_detected: detectedBrand ?? null,
      has_model_answer: hasModelAnswer,
      question_type: typeUpper,
      stem_length: stemTrimmed.length,
    },
    reason: structuralReason,
    result: structuralResult,
    score: structuralScore,
  };

  if (!isMcq) {
    return {
      mcqCheck: {
        check_type: 'MCQ_VALIDITY',
        evidence: { question_type: typeUpper },
        reason: 'Not applicable for non-MCQ question format.',
        result: 'NOT_APPLICABLE',
        score: null,
      },
      structuralCheck,
    };
  }

  const opts = params.options ?? [];
  const normalizedTexts = opts.map((o) =>
    o.option_text.trim().toLowerCase().replace(/\s+/g, ' '),
  );
  const distinctCount = new Set(normalizedTexts.filter(Boolean)).size;
  const correctCount = opts.filter((o) => o.is_correct).length;
  const giveawayMatch = opts.find((o) =>
    GIVEAWAY_OPTION_PATTERNS.some((rx) => rx.test(o.option_text.trim())),
  );

  let mcqResult: CheckResultStatus = 'PASS';
  let mcqScore = 1.0;
  let mcqReason =
    '4 distinct options with 1 verified correct answer and valid distractors.';

  if (opts.length !== 4 || correctCount !== 1 || distinctCount < opts.length) {
    mcqResult = 'FAIL';
    mcqScore = 0.25;
    mcqReason = `MCQ constraint failed: ${opts.length} options, ${distinctCount} distinct, ${correctCount} marked correct.`;
  } else if (giveawayMatch) {
    mcqResult = 'WARNING';
    mcqScore = 0.7;
    mcqReason = `Avoid generic giveaway option ("${giveawayMatch.option_text.trim()}").`;
  }

  return {
    mcqCheck: {
      check_type: 'MCQ_VALIDITY',
      evidence: {
        correct_count: correctCount,
        distinct_count: distinctCount,
        giveaway_option: giveawayMatch?.option_text ?? null,
        option_count: opts.length,
      },
      reason: mcqReason,
      result: mcqResult,
      score: mcqScore,
    },
    structuralCheck,
  };
}

/**
 * Evaluates cognitive Bloom depth and pedagogical style alignment.
 */
export function evaluateBloomAndStyleAlignment(params: {
  questionType: string;
  requestedBloom: string;
  requestedStyle: string;
  stem: string;
}): {
  bloomCheck: ValidationCheckRecord;
  styleCheck: ValidationCheckRecord;
} {
  const bloomLower = params.requestedBloom.toLowerCase();
  const stemLower = params.stem.toLowerCase();
  const isPureRecallPattern =
    /^(what is the definition of|define |state the |list the |name the )/i.test(
      params.stem.trim(),
    );

  const highOrderLevels = new Set(['apply', 'analyze', 'evaluate', 'create']);
  const highOrderMarkers =
    /(compar|analy|evaluat|diagnos|fail|trade[- ]?off|design|propos|predict|scenario|given|suppose|if |why |how would|calculate|deduce|justify|critique)/i;

  let bloomResult: CheckResultStatus = 'PASS';
  let bloomScore = 0.9;
  let bloomReason = `Stem framing aligns with requested Bloom level (${bloomLower}).`;

  if (highOrderLevels.has(bloomLower) && isPureRecallPattern) {
    bloomResult = 'WARNING';
    bloomScore = 0.45;
    bloomReason = `Requested high-order Bloom (${bloomLower}), but stem uses direct recall framing.`;
  } else if (
    highOrderLevels.has(bloomLower) &&
    !highOrderMarkers.test(stemLower)
  ) {
    bloomResult = 'WARNING';
    bloomScore = 0.68;
    bloomReason = `High-order Bloom (${bloomLower}) markers are weak; verify reasoning demand.`;
  }

  const styleUpper = params.requestedStyle.toUpperCase();
  const hasScenarioSetup =
    /(suppose|consider|scenario|given a|imagine|cluster|system|engineer|patient|company|when |if )/i.test(
      stemLower,
    ) || params.stem.length >= 90;

  let styleResult: CheckResultStatus = 'PASS';
  let styleScore = 0.9;
  let styleReason = `Question framing matches ${styleUpper} style.`;

  if (
    (styleUpper.includes('SCENARIO') || styleUpper.includes('CASE')) &&
    !hasScenarioSetup
  ) {
    styleResult = 'WARNING';
    styleScore = 0.65;
    styleReason = `Requested ${styleUpper} style, but stem lacks explicit contextual setup.`;
  }

  return {
    bloomCheck: {
      check_type: 'BLOOM_ALIGNMENT',
      evidence: {
        pure_recall_pattern: isPureRecallPattern,
        requested_bloom: bloomLower,
      },
      reason: bloomReason,
      result: bloomResult,
      score: bloomScore,
    },
    styleCheck: {
      check_type: 'STYLE_ALIGNMENT',
      evidence: {
        requested_style: styleUpper,
        scenario_setup_detected: hasScenarioSetup,
      },
      reason: styleReason,
      result: styleResult,
      score: styleScore,
    },
  };
}

/**
 * Evaluates semantic and lexical similarity against existing project questions.
 * Uses local 768-d embeddings when available, with automatic fallback to lexical Jaccard.
 */
export async function evaluateSemanticDuplicate(params: {
  candidateStem: string;
  duplicatePolicy?: 'PREVENT' | 'ALLOW';
  embedFn?: (text: string) => Promise<number[] | null>;
  embeddingCache?: Map<string, number[]>;
  priorItems: PriorQuestionItem[];
  useEmbeddings?: boolean;
}): Promise<DuplicateEvaluationResult> {
  const {
    candidateStem,
    duplicatePolicy = 'PREVENT',
    embedFn = (text: string) => defaultAIProvider.embed(text),
    embeddingCache,
    priorItems,
    useEmbeddings = true,
  } = params;

  if (priorItems.length === 0) {
    return {
      check: {
        check_type: 'DUPLICATE',
        evidence: { method: 'lexical_jaccard', prior_count: 0 },
        reason: 'No existing project questions to compare against.',
        result: 'PASS',
        score: 0,
      },
      decision: 'NOT_DUPLICATE',
      matchedStem: null,
      matchedVersionId: null,
      maxSimilarity: 0,
      method: 'lexical_jaccard',
    };
  }

  // 1. Compute fast lexical Jaccard across all prior stems
  const scoredPrior = priorItems.map((item) => ({
    item,
    lexical: computeLexicalSimilarity(candidateStem, item.stem),
  }));

  let candidateEmbedding: number[] | null =
    embeddingCache?.get(candidateStem) ?? null;
  let method: 'embedding_cosine' | 'lexical_jaccard' = 'lexical_jaccard';

  if (useEmbeddings) {
    if (!candidateEmbedding) {
      candidateEmbedding = await embedFn(candidateStem).catch(() => null);
      if (candidateEmbedding && embeddingCache) {
        embeddingCache.set(candidateStem, candidateEmbedding);
      }
    }

    if (candidateEmbedding) {
      method = 'embedding_cosine';
      // Prioritize items already cached, top lexical candidates, and most recent 20 items to bound latency
      const recentSlice = scoredPrior.slice(-20);
      const topLexical = [...scoredPrior]
        .sort((a, b) => b.lexical - a.lexical)
        .slice(0, 8);
      const toEmbedSet = new Set([...recentSlice, ...topLexical]);

      for (const entry of toEmbedSet) {
        if (entry.item.embedding) continue;
        const cached = embeddingCache?.get(entry.item.stem);
        if (cached) {
          entry.item.embedding = cached;
          continue;
        }
        const vec = await embedFn(entry.item.stem).catch(() => null);
        if (vec) {
          entry.item.embedding = vec;
          embeddingCache?.set(entry.item.stem, vec);
        } else {
          // Stop trying further embeddings if the local embedding service became unreachable
          break;
        }
      }
    }
  }

  let maxSimilarity = 0;
  let matchedStem: string | null = null;
  let matchedVersionId: string | null = null;

  for (const entry of scoredPrior) {
    let cosine = 0;
    if (candidateEmbedding && entry.item.embedding) {
      cosine = computeCosineSimilarity(
        candidateEmbedding,
        entry.item.embedding,
      );
    }
    const sim = Math.max(entry.lexical, cosine);
    if (sim > maxSimilarity) {
      maxSimilarity = sim;
      matchedStem = entry.item.stem;
      matchedVersionId = entry.item.versionId ?? null;
    }
  }

  const roundedSim = Number(maxSimilarity.toFixed(3));
  const decision: DuplicateDecision =
    roundedSim >= DUPLICATE_THRESHOLD
      ? 'DUPLICATE'
      : roundedSim >= DUPLICATE_REVIEW_THRESHOLD
        ? 'REVIEW'
        : 'NOT_DUPLICATE';

  const result: CheckResultStatus =
    decision === 'DUPLICATE'
      ? duplicatePolicy === 'PREVENT'
        ? 'FAIL'
        : 'WARNING'
      : decision === 'REVIEW'
        ? 'WARNING'
        : 'PASS';

  return {
    check: {
      check_type: 'DUPLICATE',
      evidence: {
        matched_stem_preview: matchedStem ? matchedStem.slice(0, 120) : null,
        matched_version_id: matchedVersionId,
        max_similarity: roundedSim,
        method,
        threshold: DUPLICATE_THRESHOLD,
      },
      reason:
        decision === 'DUPLICATE'
          ? `Similarity ${roundedSim.toFixed(2)} >= ${DUPLICATE_THRESHOLD} threshold (${method}).`
          : decision === 'REVIEW'
            ? `Moderate similarity ${roundedSim.toFixed(2)} (${method}); review for conceptual overlap.`
            : `Unique within project (${roundedSim.toFixed(2)} < ${DUPLICATE_THRESHOLD} via ${method}).`,
      result,
      score: roundedSim,
    },
    decision,
    matchedStem,
    matchedVersionId,
    maxSimilarity: roundedSim,
    method,
  };
}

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
 * Persists validation_runs, validation_checks, and duplicate_matches for a question version.
 */
export async function persistValidationOutcome(params: {
  client: SupabaseClient;
  generationAttemptId?: string | null;
  questionVersionId: string;
  summary: QuestionValidationSummary;
}): Promise<{ validationRunId: string | null }> {
  const { client, generationAttemptId, questionVersionId, summary } = params;

  const { data: valRun, error: runErr } = await client
    .from('validation_runs')
    .insert({
      completed_at: new Date().toISOString(),
      generation_attempt_id: generationAttemptId ?? null,
      overall_result: summary.overallResult,
      question_version_id: questionVersionId,
      status: 'COMPLETED',
      validator_version: summary.validatorVersion,
    })
    .select('id')
    .single();

  if (runErr || !valRun) {
    console.warn(
      `[QuestionValidator] Failed to insert validation_run for version ${questionVersionId}:`,
      runErr?.message,
    );
    return { validationRunId: null };
  }

  const checkRows = summary.checks.map((c) => ({
    check_type: c.check_type,
    evidence: c.evidence,
    reason: c.reason,
    result: c.result,
    score: c.score,
    validation_run_id: valRun.id,
  }));

  const { error: checksErr } = await client
    .from('validation_checks')
    .insert(checkRows);
  if (checksErr) {
    console.warn(
      `[QuestionValidator] Failed to insert validation_checks for run ${valRun.id}:`,
      checksErr.message,
    );
  }

  if (
    summary.duplicate.matchedVersionId &&
    summary.duplicate.matchedVersionId !== questionVersionId
  ) {
    const { error: dupErr } = await client.from('duplicate_matches').insert({
      decision: summary.duplicate.decision,
      matched_question_version_id: summary.duplicate.matchedVersionId,
      question_version_id: questionVersionId,
      similarity_score: summary.duplicate.maxSimilarity,
    });
    if (dupErr) {
      console.warn(
        `[QuestionValidator] Failed to insert duplicate_matches for version ${questionVersionId}:`,
        dupErr.message,
      );
    }
  }

  return { validationRunId: valRun.id };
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
    const err = new Error('Question not found.');
    (err as unknown as { statusCode: number }).statusCode = 404;
    throw err;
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
    const err = new Error('Current question version not found.');
    (err as unknown as { statusCode: number }).statusCode = 404;
    throw err;
  }

  const { data: otherQuestions } = await client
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
    await client
      .from('question_source_refs')
      .update({ relevance_score: summary.groundingScore })
      .eq('id', firstRef.id);
  }

  const { validationRunId } = await persistValidationOutcome({
    client,
    questionVersionId: ver.id,
    summary,
  });

  return { summary, validationRunId };
}
