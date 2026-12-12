import type { PyqAnalysisPattern } from '@groundq/contracts';

const MAX_CACHE_ENTRIES = 100;
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

interface CacheEntry {
  expiresAt: number;
  pattern: PyqAnalysisPattern;
}

// Bounded, project-scoped in-memory cache for PYQ patterns
const pyqPatternCache = new Map<string, CacheEntry>();

function buildCacheKey(resourceId: string, projectId?: string): string {
  return projectId ? `${projectId}:${resourceId}` : resourceId;
}

export function getCachedPyqPattern(
  resourceId: string,
  projectId?: string,
): PyqAnalysisPattern | undefined {
  const key = buildCacheKey(resourceId, projectId);
  const entry = pyqPatternCache.get(key);
  if (!entry) return undefined;

  if (Date.now() > entry.expiresAt) {
    pyqPatternCache.delete(key);
    return undefined;
  }

  // Refresh LRU order
  pyqPatternCache.delete(key);
  pyqPatternCache.set(key, entry);
  return entry.pattern;
}

export function setCachedPyqPattern(
  resourceId: string,
  pattern: PyqAnalysisPattern,
  projectId?: string,
): void {
  const key = buildCacheKey(resourceId, projectId);

  if (pyqPatternCache.has(key)) {
    pyqPatternCache.delete(key);
  } else if (pyqPatternCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = pyqPatternCache.keys().next().value;
    if (oldestKey !== undefined) {
      pyqPatternCache.delete(oldestKey);
    }
  }

  pyqPatternCache.set(key, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    pattern,
  });
}

export function invalidatePyqCache(
  projectId: string,
  resourceId?: string,
): void {
  if (resourceId) {
    pyqPatternCache.delete(buildCacheKey(resourceId, projectId));
    pyqPatternCache.delete(resourceId);
    return;
  }

  const prefix = `${projectId}:`;
  for (const key of Array.from(pyqPatternCache.keys())) {
    if (key.startsWith(prefix)) {
      pyqPatternCache.delete(key);
    }
  }
}

export function clearPyqPatternCache(): void {
  pyqPatternCache.clear();
}
