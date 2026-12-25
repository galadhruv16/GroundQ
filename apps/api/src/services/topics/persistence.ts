import type { SupabaseClient } from '@supabase/supabase-js';
import { STOPWORDS, isContentChunk } from '../../lib/text-constants.js';
import type { InferenceChunk, InferredModule } from './extractive-fallback.js';

export interface InferenceResult {
  chunkCount: number;
  fallbackReason?: string;
  isFallback?: boolean;
  modelUsed: string;
  modules: InferredModule[];
}

const UPSERT_BATCH_SIZE = 500;
const MAX_PARENT_CHUNK_LINKS = 30;

function sampleUpTo<T>(items: T[], limit: number): T[] {
  if (items.length <= limit) return items;
  const sampled: T[] = [];
  const step = (items.length - 1) / (limit - 1);
  for (let i = 0; i < limit; i++) {
    sampled.push(items[Math.round(i * step)]!);
  }
  return sampled;
}

/**
 * Persists inferred modules and subtopics into public.topics and bulk-links them
 * (including parent module roll-ups) to public.chunk_topics in batched upserts.
 *
 * Idempotent: archives prior active INFERRED topics before inserting the new set,
 * preserves USER_DEFINED/IMPORTED topics untouched (reusing colliding root module IDs),
 * and deduplicates inferred sibling names case-insensitively to prevent 23505 conflicts.
 */
export async function persistInferredTopics(
  supabase: SupabaseClient,
  projectId: string,
  inference: InferenceResult,
  chunks: InferenceChunk[],
): Promise<void> {
  // 1. Archive prior active INFERRED topics (archive-first; preserves historical question FKs)
  const archiveTime = new Date().toISOString();
  const { error: archiveError } = await supabase
    .from('topics')
    .update({
      archived_at: archiveTime,
      is_active: false,
      updated_at: archiveTime,
    })
    .eq('project_id', projectId)
    .eq('source', 'INFERRED')
    .is('archived_at', null);

  if (archiveError) {
    throw new Error(
      `Failed to archive prior inferred topics: ${archiveError.message}`,
    );
  }

  // 2. Load remaining active non-inferred topics (USER_DEFINED / IMPORTED)
  const { data: existingTopics, error: existingError } = await supabase
    .from('topics')
    .select('id, name, parent_id, sort_order')
    .eq('project_id', projectId)
    .is('archived_at', null);

  if (existingError) {
    throw new Error(
      `Failed to fetch existing active topics: ${existingError.message}`,
    );
  }

  const activeRootByName = new Map<string, string>();
  const activeChildNamesByParent = new Map<string, Set<string>>();
  const maxChildOrderByParent = new Map<string, number>();
  let maxRootOrder = 0;

  for (const row of existingTopics ?? []) {
    const lowerName = String(row.name ?? '')
      .trim()
      .toLowerCase();
    if (!lowerName) continue;
    const order = typeof row.sort_order === 'number' ? row.sort_order : 0;

    if (row.parent_id == null) {
      activeRootByName.set(lowerName, row.id);
      if (order > maxRootOrder) maxRootOrder = order;
    } else {
      const siblingSet =
        activeChildNamesByParent.get(row.parent_id) ?? new Set<string>();
      siblingSet.add(lowerName);
      activeChildNamesByParent.set(row.parent_id, siblingSet);

      const currentMax = maxChildOrderByParent.get(row.parent_id) ?? 0;
      if (order > currentMax) {
        maxChildOrderByParent.set(row.parent_id, order);
      }
    }
  }

  // Hoist content-chunk filtering and lowercase text precomputation outside loops
  const contentChunks = chunks.filter((c) => isContentChunk(c.text, 60));
  const validChunks = (contentChunks.length > 0 ? contentChunks : chunks).map(
    (c) => ({
      chunk: c,
      lowerText: c.text.toLowerCase(),
    }),
  );

  const chunkTopicRows: Array<{
    chunk_id: string;
    confidence: number;
    source: 'AUTO_INFERRED';
    topic_id: string;
  }> = [];

  let sortOrder = maxRootOrder + 1;
  const seenModuleNames = new Set<string>();

  for (let modIdx = 0; modIdx < inference.modules.length; modIdx++) {
    const mod = inference.modules[modIdx]!;
    const modName = mod.name.trim();
    const modLower = modName.toLowerCase();
    if (!modName || seenModuleNames.has(modLower)) continue;
    seenModuleNames.add(modLower);

    let parentTopicId: string | undefined = activeRootByName.get(modLower);
    if (!parentTopicId) {
      const { data: parentTopic, error: parentError } = await supabase
        .from('topics')
        .insert({
          description: mod.description ?? null,
          is_active: true,
          name: modName,
          parent_id: null,
          project_id: projectId,
          sort_order: sortOrder++,
          source: 'INFERRED',
        })
        .select('id')
        .single();

      if (parentError) {
        throw new Error(
          `Failed to persist inferred parent topic "${modName}": ${parentError.message}`,
        );
      }
      if (!parentTopic) continue;
      const insertedParentId = String(parentTopic.id);
      parentTopicId = insertedParentId;
      activeRootByName.set(modLower, insertedParentId);
    }
    const resolvedParentId: string = parentTopicId;

    const modWords = modName
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 3 && !STOPWORDS.has(w));

    const siblingNames =
      activeChildNamesByParent.get(resolvedParentId) ?? new Set<string>();
    activeChildNamesByParent.set(resolvedParentId, siblingNames);

    let subOrder = (maxChildOrderByParent.get(resolvedParentId) ?? 0) + 1;
    const parentChunkMap = new Map<string, (typeof validChunks)[number]>();

    for (const sub of mod.subtopics) {
      const subName = sub.name.trim();
      const subLower = subName.toLowerCase();
      if (!subName || siblingNames.has(subLower)) continue;
      siblingNames.add(subLower);

      const { data: subTopic, error: subError } = await supabase
        .from('topics')
        .insert({
          description: sub.description ?? null,
          is_active: true,
          name: subName,
          parent_id: resolvedParentId,
          project_id: projectId,
          sort_order: subOrder++,
          source: 'INFERRED',
        })
        .select('id')
        .single();

      if (subError) {
        throw new Error(
          `Failed to persist inferred subtopic "${subName}": ${subError.message}`,
        );
      }
      if (!subTopic) continue;

      const subWords = `${subName} ${sub.description ?? ''}`
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length > 3 && !STOPWORDS.has(w));

      let matched = validChunks.filter((c) =>
        subWords.some((w) => c.lowerText.includes(w)),
      );

      if (matched.length === 0 && modWords.length > 0) {
        matched = validChunks.filter((c) =>
          modWords.some((w) => c.lowerText.includes(w)),
        );
      }

      let targets: typeof validChunks;
      if (matched.length > 0) {
        targets = sampleUpTo(matched, 15);
      } else {
        const sliceSize = Math.max(
          1,
          Math.floor(
            validChunks.length / Math.max(1, inference.modules.length),
          ),
        );
        const modSlice = validChunks.slice(
          modIdx * sliceSize,
          (modIdx + 1) * sliceSize,
        );
        const candidateSlice = modSlice.length > 0 ? modSlice : validChunks;
        targets = sampleUpTo(candidateSlice, 15);
      }

      for (const target of targets) {
        chunkTopicRows.push({
          chunk_id: target.chunk.id,
          confidence: 0.95,
          source: 'AUTO_INFERRED',
          topic_id: subTopic.id,
        });
        parentChunkMap.set(target.chunk.id, target);
      }
    }

    maxChildOrderByParent.set(resolvedParentId, subOrder - 1);

    // Link parent module to the union of its mapped child chunks (capped at 30 evenly sampled)
    const parentTargets = sampleUpTo(
      Array.from(parentChunkMap.values()),
      MAX_PARENT_CHUNK_LINKS,
    );
    for (const target of parentTargets) {
      chunkTopicRows.push({
        chunk_id: target.chunk.id,
        confidence: 0.95,
        source: 'AUTO_INFERRED',
        topic_id: resolvedParentId,
      });
    }
  }

  // Deduplicate by (chunk_id, topic_id) and bulk-upsert in batches of 500
  const seenKeys = new Set<string>();
  const uniqueRows = chunkTopicRows.filter((row) => {
    const key = `${row.chunk_id}:${row.topic_id}`;
    if (seenKeys.has(key)) return false;
    seenKeys.add(key);
    return true;
  });

  for (let i = 0; i < uniqueRows.length; i += UPSERT_BATCH_SIZE) {
    const batch = uniqueRows.slice(i, i + UPSERT_BATCH_SIZE);
    const { error: upsertError } = await supabase
      .from('chunk_topics')
      .upsert(batch, { onConflict: 'chunk_id,topic_id' });

    if (upsertError) {
      throw new Error(
        `Failed to persist chunk_topics batch ${i}..${i + batch.length}: ${upsertError.message}`,
      );
    }
  }
}
