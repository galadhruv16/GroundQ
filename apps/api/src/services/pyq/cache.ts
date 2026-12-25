import type { PyqAnalysisPattern } from '@groundq/contracts';

const MAX_CACHE_ENTRIES = 100;
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

export type PyqCacheSource = 'ai' | 'heuristic';

export interface PyqCacheKeyOptions {
  model?: string;
  provider?: string;
  requireAi?: boolean;
}

export interface PyqCacheSetOptions {
  model?: string;
  provider?: string;
  source?: PyqCacheSource;
}

interface CacheEntry {
  expiresAt: number;
  pattern: PyqAnalysisPattern;
  source: PyqCacheSource;
}

// Bounded, project-scoped in-memory cache for PYQ patterns
const pyqPatternCache = new Map<string, CacheEntry>();

function buildResourcePrefix(resourceId: string, projectId?: string): string {
  return projectId ? `${projectId}:${resourceId}` : resourceId;
}

function buildCacheKey(
  resourceId: string,
  projectId?: string,
  provider?: string,
  model?: string,
): string {
  const base = buildResourcePrefix(resourceId, projectId);
  if (provider || model) {
    return `${base}:${provider || 'default'}:${model || 'default'}`;
  }
  return base;
}

function readValidEntry(key: string): CacheEntry | undefined {
  const entry = pyqPatternCache.get(key);
  if (!entry) return undefined;

  if (Date.now() > entry.expiresAt) {
    pyqPatternCache.delete(key);
    return undefined;
  }

  // Refresh LRU order
  pyqPatternCache.delete(key);
  pyqPatternCache.set(key, entry);
  return entry;
}

export function getCachedPyqPattern(
  resourceId: string,
  projectId?: string,
  options?: PyqCacheKeyOptions,
): PyqAnalysisPattern | undefined {
  const { model, provider, requireAi } = options ?? {};

  // When provider/model are specified, strictly require an exact cache-key match
  if (provider || model) {
    const key = buildCacheKey(resourceId, projectId, provider, model);
    const entry = readValidEntry(key);
    if (!entry) return undefined;
    if (requireAi && entry.source !== 'ai') return undefined;
    return entry.pattern;
  }

  // Backward-compatible lookup without provider/model
  const baseKey = buildResourcePrefix(resourceId, projectId);
  const exact = readValidEntry(baseKey);
  if (exact && (!requireAi || exact.source === 'ai')) {
    return exact.pattern;
  }

  // Also check provider/model-scoped keys for this resource, preferring AI entries
  const scopedPrefix = `${baseKey}:`;
  let fallbackHeuristic: CacheEntry | undefined;
  for (const key of Array.from(pyqPatternCache.keys()).reverse()) {
    if (!key.startsWith(scopedPrefix)) continue;
    const entry = readValidEntry(key);
    if (!entry) continue;
    if (entry.source === 'ai') return entry.pattern;
    if (!requireAi && !fallbackHeuristic) {
      fallbackHeuristic = entry;
    }
  }

  return requireAi ? undefined : fallbackHeuristic?.pattern;
}

export function setCachedPyqPattern(
  resourceId: string,
  pattern: PyqAnalysisPattern,
  projectId?: string,
  options?: PyqCacheSetOptions,
): void {
  const key = buildCacheKey(
    resourceId,
    projectId,
    options?.provider,
    options?.model,
  );
  const source: PyqCacheSource =
    options?.source ?? (pattern.is_fallback ? 'heuristic' : 'ai');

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
    source,
  });
}

export function invalidatePyqCache(
  projectId: string,
  resourceId?: string,
): void {
  if (resourceId) {
    const baseKey = buildResourcePrefix(resourceId, projectId);
    const scopedPrefix = `${baseKey}:`;
    pyqPatternCache.delete(baseKey);
    pyqPatternCache.delete(resourceId);
    for (const key of Array.from(pyqPatternCache.keys())) {
      if (key.startsWith(scopedPrefix)) {
        pyqPatternCache.delete(key);
      }
    }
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
