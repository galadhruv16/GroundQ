import type { BlueprintConfiguration } from '@groundq/contracts';
import { computeLexicalSimilarity } from '../question-validator.js';

export interface PlanTarget {
  bloomSlug: string;
  difficultySlug: string;
  sequenceNumber: number;
  styleSlug: string;
  topicId: string | null;
  typeSlug: string;
}

/**
 * Allocates discrete integer counts from fractional percentage weights using the
 * Largest Remainder (Hamilton) method. Guarantees that:
 * 1. Zero-weight items are NEVER allocated (count = 0).
 * 2. If a single item has >0 weight, 100% of items are that single choice.
 * 3. Sum of allocations strictly equals count.
 */
export function allocateCounts(
  weights: Record<string, number> | [string, number][],
  count: number,
  fallbackKey: string,
): string[] {
  if (count <= 0) return [];
  const rawEntries = Array.isArray(weights) ? weights : Object.entries(weights);
  const active = rawEntries.filter(([, w]) => typeof w === 'number' && w > 0);

  if (active.length === 0) {
    return Array(count).fill(fallbackKey);
  }
  if (active.length === 1) {
    return Array(count).fill(active[0]![0]);
  }

  const totalWeight = active.reduce((acc, [, w]) => acc + w, 0);
  if (totalWeight <= 0) {
    return Array(count).fill(active[0]![0]);
  }

  // Largest Remainder Method (Hamilton Method)
  const items = active.map(([key, w]) => {
    const exact = (w / totalWeight) * count;
    const base = Math.floor(exact);
    return {
      base,
      exact,
      key,
      remainder: exact - base,
    };
  });

  let allocated = items.reduce((sum, item) => sum + item.base, 0);
  const remaining = count - allocated;

  items.sort((a, b) => b.remainder - a.remainder);
  for (let i = 0; i < remaining && i < items.length; i++) {
    items[i]!.base += 1;
    allocated += 1;
  }

  while (allocated < count) {
    items[0]!.base += 1;
    allocated += 1;
  }

  const pool: string[] = [];
  for (const item of items) {
    for (let c = 0; c < item.base; c++) {
      pool.push(item.key);
    }
  }

  if (pool.length <= 1) return pool;

  // Interleave pool smoothly across sequence indices
  const result: string[] = new Array(count);
  const step = 3;
  let resIdx = 0;
  const used = new Set<number>();
  for (let i = 0; i < count; i++) {
    while (used.has(resIdx)) {
      resIdx = (resIdx + 1) % count;
    }
    result[resIdx] = pool[i]!;
    used.add(resIdx);
    resIdx = (resIdx + step) % count;
  }

  return result;
}

/**
 * Decomposes blueprint configuration distributions into discrete per-question plan targets.
 * Honors positive percentage weights on `config.topics` via `allocateCounts`.
 */
export function buildGenerationPlan(
  config: BlueprintConfiguration,
  availableTopicIds: string[],
): PlanTarget[] {
  const count = config.question_count || 10;
  const targets: PlanTarget[] = [];

  const topicWeights = config.topics || {};
  const activeTopicEntries = Object.entries(topicWeights).filter(
    ([, w]) => typeof w === 'number' && w > 0,
  );

  const topicAllocations: Array<string | null> =
    activeTopicEntries.length > 0
      ? allocateCounts(activeTopicEntries, count, activeTopicEntries[0]![0])
      : availableTopicIds.length > 0
        ? Array.from(
            { length: count },
            (_, idx) => availableTopicIds[idx % availableTopicIds.length]!,
          )
        : Array<string | null>(count).fill(null);

  const bloomAllocations = allocateCounts(
    config.bloom || { analyze: 50, apply: 50 },
    count,
    'analyze',
  );
  const diffAllocations = allocateCounts(
    config.difficulty || { EASY: 20, HARD: 30, MEDIUM: 50 },
    count,
    'MEDIUM',
  );
  const typeAllocations = allocateCounts(
    config.types || { LONG_ANSWER: 20, MCQ: 50, SHORT_ANSWER: 30 },
    count,
    'MCQ',
  );
  const styleAllocations = allocateCounts(
    config.styles || { ANALYTICAL: 40, CONCEPTUAL: 20, SCENARIO: 40 },
    count,
    'SCENARIO',
  );

  for (let i = 1; i <= count; i++) {
    const topicId = topicAllocations[i - 1] ?? null;
    const bloomSlug = (bloomAllocations[i - 1] || 'analyze').toLowerCase();
    const difficultySlug = (diffAllocations[i - 1] || 'MEDIUM').toUpperCase();
    const typeSlug = (typeAllocations[i - 1] || 'MCQ').toUpperCase();
    const styleSlug = (styleAllocations[i - 1] || 'SCENARIO').toUpperCase();

    targets.push({
      bloomSlug,
      difficultySlug,
      sequenceNumber: i,
      styleSlug,
      topicId,
      typeSlug,
    });
  }

  return targets;
}

export function computeStemSimilarity(a: string, b: string): number {
  return computeLexicalSimilarity(a, b);
}

function createPrng(seed: number) {
  let s = (seed * 1664525 + 1013904223) >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function shuffleOptions<T extends { is_correct: boolean }>(
  options: T[],
  seed?: number,
): T[] {
  if (!options || options.length <= 1) return options;
  const cloned = [...options];
  const rng = seed !== undefined ? createPrng(seed) : Math.random;
  for (let i = cloned.length - 1; i > 0; i--) {
    const r = Math.floor(rng() * (i + 1));
    const temp = cloned[i]!;
    cloned[i] = cloned[r]!;
    cloned[r] = temp;
  }
  return cloned;
}
