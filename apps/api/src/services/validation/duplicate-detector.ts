import { defaultAIProvider } from '../../ai/providers/ollama-provider.js';
import {
  computeCosineSimilarity,
  computeLexicalSimilarity,
} from './text-metrics.js';
import {
  DUPLICATE_REVIEW_THRESHOLD,
  DUPLICATE_THRESHOLD,
  type CheckResultStatus,
  type DuplicateDecision,
  type DuplicateEvaluationResult,
  type PriorQuestionItem,
} from './types.js';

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
