import { STOPWORDS } from '../../lib/text-constants.js';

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
