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
 * to public.chunk_topics in batched upserts (no N+1 loop).
 */
export async function persistInferredTopics(
  supabase: SupabaseClient,
  projectId: string,
  inference: InferenceResult,
  chunks: InferenceChunk[],
): Promise<void> {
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

  let sortOrder = 1;

  for (let modIdx = 0; modIdx < inference.modules.length; modIdx++) {
    const mod = inference.modules[modIdx]!;

    const { data: parentTopic, error: parentError } = await supabase
      .from('topics')
      .insert({
        description: mod.description ?? null,
        is_active: true,
        name: mod.name,
        parent_id: null,
        project_id: projectId,
        sort_order: sortOrder++,
        source: 'INFERRED',
      })
      .select('id')
      .single();

    if (parentError) {
      throw new Error(
        `Failed to persist inferred parent topic "${mod.name}": ${parentError.message}`,
      );
    }
    if (!parentTopic) continue;

    const modWords = mod.name
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 3 && !STOPWORDS.has(w));

    let subOrder = 1;
    for (const sub of mod.subtopics) {
      const { data: subTopic, error: subError } = await supabase
        .from('topics')
        .insert({
          description: sub.description ?? null,
          is_active: true,
          name: sub.name,
          parent_id: parentTopic.id,
          project_id: projectId,
          sort_order: subOrder++,
          source: 'INFERRED',
        })
        .select('id')
        .single();

      if (subError) {
        throw new Error(
          `Failed to persist inferred subtopic "${sub.name}": ${subError.message}`,
        );
      }
      if (!subTopic) continue;

      const subWords = `${sub.name} ${sub.description ?? ''}`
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
      }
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
