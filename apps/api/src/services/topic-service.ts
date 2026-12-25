import type { SupabaseClient } from '@supabase/supabase-js';
import { HttpError } from '../lib/http-error.js';

export interface TopicRow {
  archived_at: string | null;
  created_at: string;
  description: string | null;
  id: string;
  is_active: boolean;
  name: string;
  parent_id: string | null;
  project_id: string;
  sort_order: number;
  source: string;
  updated_at: string;
}

export interface TopicTreeNode extends TopicRow {
  chunk_count: number;
  subtopics: Array<TopicRow & { chunk_count: number }>;
}

/**
 * Assembles a 2-level hierarchy (Parent Modules -> Subtopics) with aggregated chunk counts.
 */
export function buildTopicTree(
  topics: TopicRow[],
  chunkCounts: Record<string, number>,
  topicChunkIds?: Record<string, Set<string>>,
): TopicTreeNode[] {
  const parentTopics = topics.filter((t) => !t.parent_id);
  const subtopicMap = new Map<string, TopicRow[]>();

  for (const t of topics) {
    if (t.parent_id) {
      const existing = subtopicMap.get(t.parent_id) ?? [];
      existing.push(t);
      subtopicMap.set(t.parent_id, existing);
    }
  }

  return parentTopics.map((parent) => {
    const children = subtopicMap.get(parent.id) ?? [];
    let parentChunkCount: number;

    if (topicChunkIds) {
      const uniqueChunkIds = new Set<string>(topicChunkIds[parent.id] ?? []);
      for (const child of children) {
        const childIds = topicChunkIds[child.id];
        if (childIds) {
          for (const id of childIds) {
            uniqueChunkIds.add(id);
          }
        }
      }
      parentChunkCount = uniqueChunkIds.size;
    } else {
      parentChunkCount =
        (chunkCounts[parent.id] ?? 0) +
        children.reduce((acc, c) => acc + (chunkCounts[c.id] ?? 0), 0);
    }

    return {
      ...parent,
      chunk_count: parentChunkCount,
      subtopics: children.map((c) => ({
        ...c,
        chunk_count: topicChunkIds
          ? (topicChunkIds[c.id]?.size ?? chunkCounts[c.id] ?? 0)
          : (chunkCounts[c.id] ?? 0),
      })),
    };
  });
}

/**
 * Validates that setting `parentId` on a topic (or creating a topic under `parentId`)
 * preserves project ownership, non-archived status, acyclicity, and max depth = 2.
 */
export async function validateTopicParentAssignment(params: {
  client: SupabaseClient;
  parentId: string | null;
  projectId: string;
  topicId?: string;
}): Promise<void> {
  const { client, parentId, projectId, topicId } = params;
  if (!parentId) return;

  if (topicId && parentId === topicId) {
    throw new HttpError(
      400,
      'VALIDATION_ERROR',
      'A topic cannot be assigned as its own parent.',
    );
  }

  const { data: parentTopic, error: parentError } = await client
    .from('topics')
    .select('id, parent_id, project_id')
    .eq('id', parentId)
    .eq('project_id', projectId)
    .is('archived_at', null)
    .maybeSingle();

  if (parentError) throw parentError;
  if (!parentTopic) {
    throw new HttpError(
      400,
      'VALIDATION_ERROR',
      'Parent topic not found in this project.',
    );
  }

  if (parentTopic.parent_id) {
    throw new HttpError(
      400,
      'VALIDATION_ERROR',
      'GroundQ V1 supports a maximum of 2 hierarchy levels (Module -> Subtopic).',
    );
  }

  // If moving an existing topic under a parent, ensure it does not already have active children (which would create depth 3)
  if (topicId) {
    const { count: childCount, error: childErr } = await client
      .from('topics')
      .select('id', { count: 'exact', head: true })
      .eq('parent_id', topicId)
      .eq('project_id', projectId)
      .is('archived_at', null);

    if (childErr) throw childErr;
    if ((childCount ?? 0) > 0) {
      throw new HttpError(
        400,
        'VALIDATION_ERROR',
        'Cannot nest a module that already contains subtopics (maximum hierarchy depth is 2).',
      );
    }
  }
}

/**
 * Validates a full bulk-reorder request against the project's active topics:
 * rejects self-cycles, cross-project/archived parents, and depth > 2.
 */
export async function validateTopicReorderItems(params: {
  client: SupabaseClient;
  items: Array<{ id: string; parent_id: string | null; sort_order: number }>;
  projectId: string;
}): Promise<void> {
  const { client, items, projectId } = params;
  if (items.length === 0) return;

  const { data: activeTopics, error } = await client
    .from('topics')
    .select('id, parent_id')
    .eq('project_id', projectId)
    .is('archived_at', null);

  if (error) throw error;

  const activeMap = new Map<string, string | null>();
  for (const t of activeTopics ?? []) {
    activeMap.set(t.id, t.parent_id);
  }

  // Simulate the resulting parent map after reorder
  const nextParentMap = new Map<string, string | null>(activeMap);
  for (const item of items) {
    if (!activeMap.has(item.id)) {
      throw new HttpError(
        400,
        'VALIDATION_ERROR',
        `Topic ${item.id} does not exist in this project or is archived.`,
      );
    }
    if (item.parent_id === item.id) {
      throw new HttpError(
        400,
        'VALIDATION_ERROR',
        'A topic cannot be its own parent.',
      );
    }
    if (item.parent_id && !activeMap.has(item.parent_id)) {
      throw new HttpError(
        400,
        'VALIDATION_ERROR',
        `Parent topic ${item.parent_id} does not exist in this project or is archived.`,
      );
    }
    nextParentMap.set(item.id, item.parent_id);
  }

  // Verify acyclicity and max depth <= 2 for every topic
  for (const [id, parentId] of nextParentMap.entries()) {
    if (!parentId) continue;
    if (parentId === id) {
      throw new HttpError(
        400,
        'VALIDATION_ERROR',
        'Topic hierarchy cannot contain cycles.',
      );
    }
    const grandParent = nextParentMap.get(parentId);
    if (grandParent) {
      throw new HttpError(
        400,
        'VALIDATION_ERROR',
        'GroundQ V1 supports a maximum of 2 hierarchy levels (Module -> Subtopic).',
      );
    }
  }
}
