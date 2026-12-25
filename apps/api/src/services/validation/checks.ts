import { BANNED_BRAND_NOISE } from '../../lib/text-constants.js';
import { computeCosineSimilarity, tokenizeContent } from './text-metrics.js';
import type { CheckResultStatus, ValidationCheckRecord } from './types.js';

export const DISTRACTOR_SIMILARITY_MIN = 0.35;
export const DISTRACTOR_SIMILARITY_MAX = 0.8;

export interface DistractorCosineScore {
  in_band: boolean;
  option_text: string;
  similarity_to_key: number;
}

const GIVEAWAY_OPTION_PATTERNS = [
  /^all of the above$/i,
  /^none of the above$/i,
  /^both [a-d] and [a-d]$/i,
  /^all of these$/i,
  /^none of these$/i,
];

const HIGH_ORDER_BLOOM_LEVELS = new Set([
  'apply',
  'analyze',
  'evaluate',
  'create',
]);

const PURE_RECALL_REGEX =
  /^(what is the definition of|define |state the |list the |name the )/i;

const HIGH_ORDER_MARKERS_REGEX =
  /(compar|analy|evaluat|diagnos|fail|trade[- ]?off|design|propos|predict|scenario|given|suppose|if |why |how would|calculate|deduce|justify|critique)/i;

const SCENARIO_SETUP_REGEX =
  /(suppose|consider|scenario|given a|imagine|cluster|system|engineer|patient|company|when |if )/i;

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
  const chunkTokens = tokenizeContent(chunkText);
  const anchor = (params.citationAnchor ?? '').trim();
  const anchorLower = anchor.toLowerCase().replace(/\s+/g, ' ');

  // 1. Check direct or partial anchor match inside source chunk
  let anchorMatchScore = 0;
  if (anchorLower.length >= 12) {
    if (chunkLower.includes(anchorLower)) {
      anchorMatchScore = 1.0;
    } else {
      const anchorTokens = tokenizeContent(anchor);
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

  let overlapCount = 0;
  for (const t of qTokens) {
    if (chunkTokens.has(t)) overlapCount++;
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
  const isPureRecallPattern = PURE_RECALL_REGEX.test(params.stem.trim());

  let bloomResult: CheckResultStatus = 'PASS';
  let bloomScore = 0.9;
  let bloomReason = `Stem framing aligns with requested Bloom level (${bloomLower}).`;

  if (HIGH_ORDER_BLOOM_LEVELS.has(bloomLower) && isPureRecallPattern) {
    bloomResult = 'WARNING';
    bloomScore = 0.45;
    bloomReason = `Requested high-order Bloom (${bloomLower}), but stem uses direct recall framing.`;
  } else if (
    HIGH_ORDER_BLOOM_LEVELS.has(bloomLower) &&
    !HIGH_ORDER_MARKERS_REGEX.test(stemLower)
  ) {
    bloomResult = 'WARNING';
    bloomScore = 0.68;
    bloomReason = `High-order Bloom (${bloomLower}) markers are weak; verify reasoning demand.`;
  }

  const styleUpper = params.requestedStyle.toUpperCase();
  const hasScenarioSetup =
    SCENARIO_SETUP_REGEX.test(stemLower) || params.stem.length >= 90;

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
 * Evaluates MCQ distractor-to-key cosine similarity against the [0.35, 0.80] plausibility band.
 * Emits NOT_APPLICABLE when embeddings are unavailable or item is not MCQ, and WARNING
 * (non-fatal) when any distractor is either too unrelated (< 0.35) or too close to the key (> 0.80).
 */
export async function evaluateDistractorQuality(params: {
  embedFn?: (text: string) => Promise<number[] | null>;
  embeddingCache?: Map<string, number[]>;
  options?: Array<{ is_correct: boolean; option_text: string }>;
  questionType: string;
  useEmbeddings?: boolean;
}): Promise<{
  reason: string | null;
  result: CheckResultStatus;
  scores: DistractorCosineScore[];
}> {
  if (
    params.questionType.toUpperCase() !== 'MCQ' ||
    !params.useEmbeddings ||
    !params.embedFn
  ) {
    return { reason: null, result: 'NOT_APPLICABLE', scores: [] };
  }

  const opts = params.options ?? [];
  const correctOpts = opts.filter((o) => o.is_correct);
  const distractors = opts.filter((o) => !o.is_correct);
  if (correctOpts.length !== 1 || distractors.length === 0) {
    return { reason: null, result: 'NOT_APPLICABLE', scores: [] };
  }

  const getEmbedding = async (text: string): Promise<number[] | null> => {
    const trimmed = text.trim();
    if (!trimmed) return null;
    const cached = params.embeddingCache?.get(trimmed);
    if (cached) return cached;
    const vec = await params.embedFn!(trimmed).catch(() => null);
    if (vec && params.embeddingCache) {
      params.embeddingCache.set(trimmed, vec);
    }
    return vec;
  };

  const keyVec = await getEmbedding(correctOpts[0]!.option_text);
  if (!keyVec) {
    return { reason: null, result: 'NOT_APPLICABLE', scores: [] };
  }

  const scores: DistractorCosineScore[] = [];
  for (const d of distractors) {
    const vec = await getEmbedding(d.option_text);
    if (!vec) continue;
    const sim = Number(computeCosineSimilarity(keyVec, vec).toFixed(3));
    scores.push({
      in_band:
        sim >= DISTRACTOR_SIMILARITY_MIN && sim <= DISTRACTOR_SIMILARITY_MAX,
      option_text: d.option_text,
      similarity_to_key: sim,
    });
  }

  if (scores.length === 0) {
    return { reason: null, result: 'NOT_APPLICABLE', scores: [] };
  }

  const outOfBand = scores.filter((s) => !s.in_band);
  if (outOfBand.length > 0) {
    const details = outOfBand
      .map(
        (s) =>
          `"${s.option_text.slice(0, 32)}"=${s.similarity_to_key.toFixed(2)}`,
      )
      .join(', ');
    return {
      reason: `Distractor cosine similarity outside [${DISTRACTOR_SIMILARITY_MIN.toFixed(2)}, ${DISTRACTOR_SIMILARITY_MAX.toFixed(2)}] band (${details}).`,
      result: 'WARNING',
      scores,
    };
  }

  return {
    reason: null,
    result: 'PASS',
    scores,
  };
}
