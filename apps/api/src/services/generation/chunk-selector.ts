import type { SupabaseClient } from '@supabase/supabase-js';
import { defaultAIProvider } from '../../ai/providers/ollama-provider.js';
import { STOPWORDS, isContentChunk } from '../../lib/text-constants.js';
import type { PlanTarget } from './planner.js';

export interface StudyChunk {
  chunk_index: number;
  id: string;
  page_number: number | null;
  resource_id: string;
  text: string;
}

/**
 * Fetches non-PYQ embedded study chunks without pulling 768-d embedding vectors into Node RAM.
 */
export async function fetchStudyChunks(
  client: SupabaseClient,
  projectId: string,
): Promise<StudyChunk[]> {
  const { data: studyResources, error: resErr } = await client
    .from('resources')
    .select('id')
    .eq('project_id', projectId)
    .neq('resource_kind', 'PYQ')
    .is('archived_at', null);

  if (resErr) {
    throw new Error(`Failed to fetch study resources: ${resErr.message}`);
  }

  const studyResourceIds = (studyResources ?? []).map((r) => r.id);
  if (studyResourceIds.length === 0) {
    throw new Error(
      'No processed study material resources found for this project. Past exam questions (PYQs) cannot be used as study grounding.',
    );
  }

  // Resolve each study resource's latest READY processing_run_id so superseded cited chunks
  // retained for historical provenance are excluded from new generation runs.
  const { data: readyRuns, error: readyRunsErr } = await client
    .from('resource_processing_runs')
    .select('id, resource_id, created_at')
    .in('resource_id', studyResourceIds)
    .eq('status', 'READY')
    .order('created_at', { ascending: false });

  if (readyRunsErr) {
    throw new Error(
      `Failed to fetch active processing runs: ${readyRunsErr.message}`,
    );
  }

  const latestRunByResource = new Map<string, string>();
  for (const run of readyRuns ?? []) {
    if (
      run.resource_id &&
      run.id &&
      !latestRunByResource.has(run.resource_id)
    ) {
      latestRunByResource.set(run.resource_id, run.id);
    }
  }

  const allResourcesHaveReadyRun =
    studyResourceIds.every((id) => latestRunByResource.has(id)) &&
    latestRunByResource.size > 0;
  const activeRunIds = Array.from(latestRunByResource.values());

  // Filter non-null embeddings at the database level so 768-d vectors are never transferred into memory
  let chunksQuery = client
    .from('resource_chunks')
    .select(
      'id, resource_id, processing_run_id, text, page_number, chunk_index',
    )
    .eq('project_id', projectId)
    .in('resource_id', studyResourceIds)
    .not('embedding', 'is', null)
    .order('chunk_index', { ascending: true })
    .range(0, 9999);

  if (allResourcesHaveReadyRun) {
    chunksQuery = chunksQuery.in('processing_run_id', activeRunIds);
  }

  const { data: rawChunks, error: chunksErr } = await chunksQuery;

  if (chunksErr) {
    throw new Error(`Failed to fetch resource chunks: ${chunksErr.message}`);
  }

  const studyChunks = (rawChunks ?? []).filter((c) => {
    if (!c.text || c.text.trim().length === 0) return false;
    const latestRunId = latestRunByResource.get(c.resource_id);
    if (latestRunId && c.processing_run_id !== latestRunId) {
      return false;
    }
    return true;
  });

  const validContentChunks = studyChunks.filter((c) =>
    isContentChunk(c.text, 80),
  );
  const poolChunks =
    validContentChunks.length > 0 ? validContentChunks : studyChunks;

  if (poolChunks.length === 0) {
    throw new Error(
      'No usable embedded study resource chunks found for this project. Please upload and parse course materials before generating questions.',
    );
  }

  return [...poolChunks].sort((a, b) => {
    if (a.resource_id !== b.resource_id) {
      return a.resource_id.localeCompare(b.resource_id);
    }
    const pageA = a.page_number ?? 0;
    const pageB = b.page_number ?? 0;
    if (pageA !== pageB) return pageA - pageB;
    return a.chunk_index - b.chunk_index;
  });
}

/**
 * Fetches pgvector semantic similarity scores per unique topic via match_resource_chunks RPC.
 */
export async function fetchTopicVectorScores(params: {
  client: SupabaseClient;
  projectId: string;
  topicMap: Map<string, string>;
  uniqueTopicIds: string[];
}): Promise<Map<string, Map<string, number>>> {
  const { client, projectId, topicMap, uniqueTopicIds } = params;
  const topicVectorScores = new Map<string, Map<string, number>>();

  for (const tid of uniqueTopicIds) {
    const tName = topicMap.get(tid);
    if (!tName) continue;
    try {
      const queryVec = await defaultAIProvider.embed(tName);
      if (!queryVec) continue;
      const { data: matchedRows, error: rpcErr } = await client.rpc(
        'match_resource_chunks',
        {
          exclude_pyq: true,
          filter_topic_id: null,
          match_count: 50,
          match_project_id: projectId,
          query_embedding: JSON.stringify(queryVec),
        },
      );
      if (!rpcErr && Array.isArray(matchedRows)) {
        const scoreMap = new Map<string, number>();
        for (const row of matchedRows as Array<{
          id: string;
          similarity: number;
        }>) {
          if (row?.id && typeof row.similarity === 'number') {
            scoreMap.set(row.id, row.similarity);
          }
        }
        topicVectorScores.set(tid, scoreMap);
      }
    } catch {
      // Gracefully fall back to deterministic stratum + keyword matching
    }
  }

  return topicVectorScores;
}

/**
 * Selects the optimal grounding chunk for a given plan target using proportional document
 * stratification, chunk_topics links, keyword matches, and pgvector relevance scores.
 */
export function selectChunkForTarget(params: {
  chunkById: Map<string, StudyChunk>;
  chunkToTopicIds: Map<string, string[]>;
  sortedPoolChunks: StudyChunk[];
  tIdx: number;
  target: PlanTarget;
  topicMap: Map<string, string>;
  topicToChunkIds: Map<string, string[]>;
  topicVectorScores: Map<string, Map<string, number>>;
  totalTargets: number;
  usedChunkIds: Set<string>;
}): {
  chunk: StudyChunk | undefined;
  semanticChunkSimilarity: number | null;
  topicName: string;
} {
  const {
    chunkById,
    chunkToTopicIds,
    sortedPoolChunks,
    tIdx,
    target,
    topicMap,
    topicToChunkIds,
    topicVectorScores,
    totalTargets,
    usedChunkIds,
  } = params;

  const totalPool = sortedPoolChunks.length;
  let topicName = target.topicId
    ? topicMap.get(target.topicId) || 'Curriculum Subject'
    : 'Core Subject Area';

  const mappedChunkIds = target.topicId
    ? (topicToChunkIds.get(target.topicId) ?? [])
    : [];
  const mappedChunks = mappedChunkIds
    .map((id) => chunkById.get(id))
    .filter((c): c is StudyChunk => Boolean(c));

  const windowStart = Math.floor((tIdx * totalPool) / totalTargets);
  const windowEnd = Math.min(
    totalPool - 1,
    Math.floor(((tIdx + 1) * totalPool) / totalTargets) - 1,
  );
  const effectiveWindowEnd = Math.max(windowStart, windowEnd);
  const stratumChunks = sortedPoolChunks.slice(
    windowStart,
    effectiveWindowEnd + 1,
  );

  const topicWords = topicName
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 3 && !STOPWORDS.has(w));

  const mappedChunkIdSet = new Set(mappedChunkIds);
  const stratumTopicLinked = stratumChunks.filter((c) =>
    mappedChunkIdSet.has(c.id),
  );
  const stratumKeywordMatched = stratumChunks.filter((c) => {
    const lower = c.text.toLowerCase();
    return topicWords.some((w) => lower.includes(w));
  });

  const unusedStratumTopic = stratumTopicLinked.filter(
    (c) => !usedChunkIds.has(c.id),
  );
  const unusedStratumKeyword = stratumKeywordMatched.filter(
    (c) => !usedChunkIds.has(c.id),
  );
  const unusedStratum = stratumChunks.filter((c) => !usedChunkIds.has(c.id));
  const unusedMapped = mappedChunks.filter((c) => !usedChunkIds.has(c.id));

  const pickBestSemantic = (candidates: StudyChunk[]) => {
    if (candidates.length === 0) return undefined;
    const vecMap = target.topicId
      ? topicVectorScores.get(target.topicId)
      : undefined;
    if (!vecMap || vecMap.size === 0) {
      return candidates[tIdx % candidates.length];
    }
    return [...candidates].sort(
      (a, b) => (vecMap.get(b.id) ?? 0) - (vecMap.get(a.id) ?? 0),
    )[0];
  };

  let selectedChunk: StudyChunk | undefined;

  if (unusedStratumTopic.length > 0) {
    selectedChunk = pickBestSemantic(unusedStratumTopic);
  } else if (unusedMapped.length > 0) {
    const vecMap = target.topicId
      ? topicVectorScores.get(target.topicId)
      : undefined;
    if (vecMap && vecMap.size > 0) {
      selectedChunk = pickBestSemantic(unusedMapped);
    } else {
      selectedChunk = unusedMapped.reduce((best, curr) => {
        const bestDist = Math.abs(best.chunk_index - windowStart);
        const currDist = Math.abs(curr.chunk_index - windowStart);
        return currDist < bestDist ? curr : best;
      }, unusedMapped[0]!);
    }
  } else if (stratumTopicLinked.length > 0) {
    selectedChunk = pickBestSemantic(stratumTopicLinked);
  } else if (unusedStratumKeyword.length > 0) {
    selectedChunk = pickBestSemantic(unusedStratumKeyword);
  } else if (stratumKeywordMatched.length > 0) {
    selectedChunk = pickBestSemantic(stratumKeywordMatched);
  } else if (unusedStratum.length > 0) {
    const vecMap = target.topicId
      ? topicVectorScores.get(target.topicId)
      : undefined;
    selectedChunk =
      vecMap && vecMap.size > 0
        ? pickBestSemantic(unusedStratum)
        : unusedStratum[Math.floor(unusedStratum.length / 2)];
  } else if (mappedChunks.length > 0) {
    const closestMapped = mappedChunks.reduce((best, curr) => {
      const bestDist = Math.abs(best.chunk_index - windowStart);
      const currDist = Math.abs(curr.chunk_index - windowStart);
      return currDist < bestDist ? curr : best;
    }, mappedChunks[0]!);

    const maxAllowedDistance = Math.max(6, Math.floor(totalPool * 0.35));
    if (
      Math.abs(closestMapped.chunk_index - windowStart) <= maxAllowedDistance
    ) {
      selectedChunk = closestMapped;
    } else {
      selectedChunk =
        stratumChunks[Math.floor(stratumChunks.length / 2)] ||
        sortedPoolChunks[windowStart];
    }
  } else {
    selectedChunk =
      sortedPoolChunks.find((c) => !usedChunkIds.has(c.id)) ||
      stratumChunks[Math.floor(stratumChunks.length / 2)] ||
      sortedPoolChunks[windowStart];
  }

  if (selectedChunk) {
    usedChunkIds.add(selectedChunk.id);
    // Only fill topicId when the target had no explicit topic assigned
    if (!target.topicId) {
      const linkedTopics = chunkToTopicIds.get(selectedChunk.id);
      if (linkedTopics && linkedTopics.length > 0 && linkedTopics[0]) {
        const linkedId = linkedTopics[0];
        if (topicMap.has(linkedId)) {
          topicName = topicMap.get(linkedId)!;
          target.topicId = linkedId;
        }
      }
    }
  }

  const semanticChunkSimilarity =
    selectedChunk && target.topicId
      ? (topicVectorScores.get(target.topicId)?.get(selectedChunk.id) ?? null)
      : null;

  return {
    chunk: selectedChunk,
    semanticChunkSimilarity,
    topicName,
  };
}
