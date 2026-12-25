import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as routeHelpers from '../src/lib/route-helpers.js';
import * as supabaseLib from '../src/lib/supabase.js';
import { DISALLOWED_BRANDS } from '../src/lib/text-constants.js';
import { topicsRouter } from '../src/routes/topics.js';
import {
  buildTopicTree,
  type TopicRow,
} from '../src/services/topic-service.js';
import {
  extractIntelligentModules,
  type InferenceChunk,
} from '../src/services/topics/extractive-fallback.js';
import {
  persistInferredTopics,
  type InferenceResult,
} from '../src/services/topics/persistence.js';

interface MockTopicRow {
  archived_at: string | null;
  description: string | null;
  id: string;
  is_active: boolean;
  name: string;
  parent_id: string | null;
  project_id: string;
  sort_order: number;
  source: string;
  updated_at?: string;
}

interface MockChunkTopicRow {
  chunk_id: string;
  confidence: number;
  source: string;
  topic_id: string;
}

function createInMemoryTopicsSupabase(initialTopics: MockTopicRow[]) {
  const topics: MockTopicRow[] = initialTopics.map((t) => ({ ...t }));
  const chunkTopics: MockChunkTopicRow[] = [];
  let seq = 1;

  const client = {
    from: (table: string) => {
      if (table === 'topics') {
        return {
          insert: (payload: Partial<MockTopicRow>) => {
            // Simulate Postgres unique sibling constraint (23505) on active topics
            const lowerName = String(payload.name ?? '')
              .trim()
              .toLowerCase();
            const duplicate = topics.find(
              (t) =>
                t.project_id === payload.project_id &&
                t.archived_at === null &&
                (t.parent_id ?? null) === (payload.parent_id ?? null) &&
                t.name.trim().toLowerCase() === lowerName,
            );
            const row: MockTopicRow = {
              archived_at: null,
              description: payload.description ?? null,
              id: `topic-${seq++}`,
              is_active: payload.is_active ?? true,
              name: String(payload.name ?? ''),
              parent_id: payload.parent_id ?? null,
              project_id: String(payload.project_id ?? ''),
              sort_order: payload.sort_order ?? 1,
              source: String(payload.source ?? 'INFERRED'),
            };
            if (!duplicate) {
              topics.push(row);
            }
            return {
              select: () => ({
                single: async () =>
                  duplicate
                    ? {
                        data: null,
                        error: {
                          code: '23505',
                          message: `duplicate key value violates unique sibling constraint for "${payload.name}"`,
                        },
                      }
                    : { data: { id: row.id }, error: null },
              }),
            };
          },
          select: () => {
            const filters: Array<(t: MockTopicRow) => boolean> = [];
            const builder = {
              eq: (col: keyof MockTopicRow, val: unknown) => {
                filters.push((t) => t[col] === val);
                return builder;
              },
              is: (col: keyof MockTopicRow, val: unknown) => {
                filters.push((t) => t[col] === val);
                return builder;
              },
              then: (
                resolve: (value: {
                  data: MockTopicRow[];
                  error: null;
                }) => unknown,
              ) =>
                resolve({
                  data: topics.filter((t) => filters.every((fn) => fn(t))),
                  error: null,
                }),
            };
            return builder;
          },
          update: (patch: Partial<MockTopicRow>) => {
            const filters: Array<(t: MockTopicRow) => boolean> = [];
            const builder = {
              eq: (col: keyof MockTopicRow, val: unknown) => {
                filters.push((t) => t[col] === val);
                return builder;
              },
              is: (col: keyof MockTopicRow, val: unknown) => {
                filters.push((t) => t[col] === val);
                return builder;
              },
              then: (resolve: (value: { error: null }) => unknown) => {
                for (const t of topics) {
                  if (filters.every((fn) => fn(t))) {
                    Object.assign(t, patch);
                  }
                }
                return resolve({ error: null });
              },
            };
            return builder;
          },
        };
      }

      if (table === 'chunk_topics') {
        return {
          upsert: async (rows: MockChunkTopicRow[]) => {
            for (const row of rows) {
              const existingIdx = chunkTopics.findIndex(
                (ct) =>
                  ct.chunk_id === row.chunk_id && ct.topic_id === row.topic_id,
              );
              if (existingIdx >= 0) {
                chunkTopics[existingIdx] = row;
              } else {
                chunkTopics.push(row);
              }
            }
            return { error: null };
          },
        };
      }

      throw new Error(`Unexpected table: ${table}`);
    },
  };

  return { chunkTopics, client, topics };
}

describe('TASK-03 notes and PYQ topic inference fixes', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('POST /topics/infer excludes PYQ resources, paginates .range(0, 9999), and returns 400 when no non-PYQ chunks exist', async () => {
    const projectId = '123e4567-e89b-12d3-a456-426614174000';
    let selectedFields = '';
    const neqCalls: Array<[string, unknown]> = [];
    const rangeCalls: Array<[number, number]> = [];

    const mockQuery = {
      eq: () => mockQuery,
      in: () => mockQuery,
      is: () => mockQuery,
      neq: (col: string, val: unknown) => {
        neqCalls.push([col, val]);
        return mockQuery;
      },
      order: () => mockQuery,
      range: (from: number, to: number) => {
        rangeCalls.push([from, to]);
        return Promise.resolve({ data: [], error: null });
      },
      select: (fields: string) => {
        selectedFields = fields;
        return mockQuery;
      },
    };

    vi.spyOn(routeHelpers, 'getAuthContext').mockReturnValue({
      accessToken: 'fake-token',
      authUser: { email: 'test@example.com', id: 'user-1' },
    });
    vi.spyOn(routeHelpers, 'ensureProjectAccess').mockResolvedValue({
      id: projectId,
    } as never);
    vi.spyOn(supabaseLib, 'createSupabaseUserClient').mockReturnValue({
      from: () => mockQuery,
    } as never);

    const app = express();
    app.use(express.json());
    app.use('/api/v1/projects/:projectId/topics', topicsRouter);

    const response = await request(app)
      .post(`/api/v1/projects/${projectId}/topics/infer`)
      .send({});

    expect(response.status).toBe(400);
    expect(response.body.error?.code).toBe('RESOURCE_NOT_READY');
    expect(selectedFields).toContain(
      'resources!inner(archived_at, resource_kind)',
    );
    expect(neqCalls).toContainEqual(['resources.resource_kind', 'PYQ']);
    expect(rangeCalls).toContainEqual([0, 9999]);
  });

  it('removes "operating system" from DISALLOWED_BRANDS while keeping desktop app noise', () => {
    expect(DISALLOWED_BRANDS.has('operating system')).toBe(false);
    expect(DISALLOWED_BRANDS.has('microsoft word')).toBe(true);
    expect(DISALLOWED_BRANDS.has('mozilla firefox')).toBe(true);
    expect(DISALLOWED_BRANDS.has('adobe acrobat')).toBe(true);
  });

  it('retains "Operating System" headings in extractIntelligentModules', () => {
    const chunks: InferenceChunk[] = [
      {
        chunk_index: 0,
        id: 'c1',
        page_number: 1,
        text: 'Chapter 1: Operating System\nAn operating system manages CPU scheduling, memory paging, and hardware interrupts across concurrent user processes.',
      },
      {
        chunk_index: 1,
        id: 'c2',
        page_number: 2,
        text: 'Chapter 2: Deadlock Handling\nDeadlock avoidance relies on Banker Algorithm safety sequences and resource allocation graphs for safe process execution.',
      },
    ];

    const modules = extractIntelligentModules(chunks);
    const names = modules.map((m) => m.name.toLowerCase());
    expect(names).toContain('operating system');
  });

  it('archives prior INFERRED topics, preserves USER_DEFINED topics, deduplicates siblings, and links parent chunk_topics', async () => {
    const projectId = 'proj-1';
    const otherProjectId = 'proj-other';

    const { chunkTopics, client, topics } = createInMemoryTopicsSupabase([
      {
        archived_at: null,
        description: 'Old inferred root',
        id: 'old-inferred-1',
        is_active: true,
        name: 'Legacy Module',
        parent_id: null,
        project_id: projectId,
        sort_order: 1,
        source: 'INFERRED',
      },
      {
        archived_at: null,
        description: 'Instructor custom module',
        id: 'user-mod-1',
        is_active: true,
        name: 'Operating System',
        parent_id: null,
        project_id: projectId,
        sort_order: 2,
        source: 'USER_DEFINED',
      },
      {
        archived_at: null,
        description: 'Instructor custom subtopic',
        id: 'user-sub-1',
        is_active: true,
        name: 'CPU Scheduling',
        parent_id: 'user-mod-1',
        project_id: projectId,
        sort_order: 1,
        source: 'USER_DEFINED',
      },
      {
        archived_at: null,
        description: 'Another project inferred topic (must remain untouched)',
        id: 'other-inferred',
        is_active: true,
        name: 'Other Module',
        parent_id: null,
        project_id: otherProjectId,
        sort_order: 1,
        source: 'INFERRED',
      },
    ]);

    const chunks: InferenceChunk[] = Array.from({ length: 40 }, (_, i) => ({
      chunk_index: i,
      id: `chunk-${i}`,
      page_number: i + 1,
      text: `Detailed university lecture notes on virtual memory paging, CPU scheduling queues, and distributed consensus protocols chunk ${i}.`,
    }));

    const inference: InferenceResult = {
      chunkCount: chunks.length,
      modelUsed: 'mistral:latest',
      modules: [
        {
          description: 'Matches existing USER_DEFINED root',
          name: 'operating system',
          subtopics: [
            {
              description: 'Collides with user subtopic',
              name: 'cpu scheduling',
            },
            { description: 'Duplicate within batch', name: 'Virtual Memory' },
            {
              description: 'Duplicate case-insensitive',
              name: 'virtual memory',
            },
            {
              description: 'Second new subtopic',
              name: 'Distributed Consensus',
            },
          ],
        },
        {
          description: 'Duplicate root within batch',
          name: 'Operating System',
          subtopics: [{ description: 'Ignored', name: 'Should Skip' }],
        },
        {
          description: 'Fresh module',
          name: 'Storage Systems',
          subtopics: [
            { description: 'Fresh subtopic', name: 'Virtual Memory Paging' },
          ],
        },
      ],
    };

    // First run
    await persistInferredTopics(client as never, projectId, inference, chunks);

    // Prior INFERRED topic archived (not deleted); other project's INFERRED topic untouched
    expect(
      topics.find((t) => t.id === 'old-inferred-1')?.archived_at,
    ).not.toBeNull();
    expect(
      topics.find((t) => t.id === 'other-inferred')?.archived_at,
    ).toBeNull();

    // USER_DEFINED topics remain active and unarchived
    expect(topics.find((t) => t.id === 'user-mod-1')?.archived_at).toBeNull();
    expect(topics.find((t) => t.id === 'user-sub-1')?.archived_at).toBeNull();

    // Inferred subtopics attached under reused USER_DEFINED module 'user-mod-1' without 23505
    const activeOsChildren = topics.filter(
      (t) =>
        t.project_id === projectId &&
        t.parent_id === 'user-mod-1' &&
        t.archived_at === null,
    );
    expect(activeOsChildren.map((t) => t.name.toLowerCase()).sort()).toEqual([
      'cpu scheduling',
      'distributed consensus',
      'virtual memory',
    ]);

    // Both parent modules and subtopics received chunk_topics links; parent capped at <= 30
    const parentLinks = chunkTopics.filter(
      (ct) => ct.topic_id === 'user-mod-1',
    );
    expect(parentLinks.length).toBeGreaterThan(0);
    expect(parentLinks.length).toBeLessThanOrEqual(30);

    const freshParent = topics.find(
      (t) =>
        t.project_id === projectId &&
        t.name === 'Storage Systems' &&
        t.archived_at === null,
    );
    expect(freshParent).toBeDefined();
    expect(chunkTopics.some((ct) => ct.topic_id === freshParent?.id)).toBe(
      true,
    );

    // Re-running persistInferredTopics is idempotent (no 23505)
    await expect(
      persistInferredTopics(client as never, projectId, inference, chunks),
    ).resolves.toBeUndefined();
    expect(freshParent?.archived_at).not.toBeNull();
  });

  it('buildTopicTree deduplicates overlapping chunk_ids shared between parent module and subtopics', () => {
    const baseTopic = {
      archived_at: null,
      created_at: '2026-12-25T00:00:00.000Z',
      description: null,
      is_active: true,
      project_id: 'proj-1',
      source: 'INFERRED',
      updated_at: '2026-12-25T00:00:00.000Z',
    };
    const topics: TopicRow[] = [
      {
        ...baseTopic,
        id: 'mod-1',
        name: 'Module 1',
        parent_id: null,
        sort_order: 1,
      },
      {
        ...baseTopic,
        id: 'sub-a',
        name: 'Subtopic A',
        parent_id: 'mod-1',
        sort_order: 1,
      },
      {
        ...baseTopic,
        id: 'sub-b',
        name: 'Subtopic B',
        parent_id: 'mod-1',
        sort_order: 2,
      },
    ];
    const chunkCounts = { 'mod-1': 2, 'sub-a': 2, 'sub-b': 2 };
    const topicChunkIds: Record<string, Set<string>> = {
      'mod-1': new Set(['c1', 'c2']),
      'sub-a': new Set(['c1', 'c2']),
      'sub-b': new Set(['c2', 'c3']),
    };

    const tree = buildTopicTree(topics, chunkCounts, topicChunkIds);
    expect(tree).toHaveLength(1);
    expect(tree[0]?.chunk_count).toBe(3);
    expect(tree[0]?.subtopics.find((s) => s.id === 'sub-a')?.chunk_count).toBe(
      2,
    );
    expect(tree[0]?.subtopics.find((s) => s.id === 'sub-b')?.chunk_count).toBe(
      2,
    );
  });

  it('GET /topics returns deduplicated parent chunk_count when chunk_topics rows overlap', async () => {
    const projectId = '123e4567-e89b-12d3-a456-426614174000';
    const baseTopic = {
      archived_at: null,
      created_at: '2026-12-25T00:00:00.000Z',
      description: null,
      is_active: true,
      project_id: projectId,
      source: 'INFERRED',
      updated_at: '2026-12-25T00:00:00.000Z',
    };
    const topicRows = [
      {
        ...baseTopic,
        id: 'mod-1',
        name: 'Module 1',
        parent_id: null,
        sort_order: 1,
      },
      {
        ...baseTopic,
        id: 'sub-a',
        name: 'Subtopic A',
        parent_id: 'mod-1',
        sort_order: 1,
      },
      {
        ...baseTopic,
        id: 'sub-b',
        name: 'Subtopic B',
        parent_id: 'mod-1',
        sort_order: 2,
      },
    ];
    const mappings = [
      { chunk_id: 'c1', topic_id: 'mod-1' },
      { chunk_id: 'c2', topic_id: 'mod-1' },
      { chunk_id: 'c1', topic_id: 'sub-a' },
      { chunk_id: 'c2', topic_id: 'sub-a' },
      { chunk_id: 'c2', topic_id: 'sub-b' },
      { chunk_id: 'c3', topic_id: 'sub-b' },
    ];

    const mockClient = {
      from: (table: string) => {
        if (table === 'topics') {
          const chain = {
            eq: () => chain,
            is: () => chain,
            order: (() => {
              let orderCount = 0;
              return () => {
                orderCount += 1;
                return orderCount === 2
                  ? Promise.resolve({ data: topicRows, error: null })
                  : chain;
              };
            })(),
            select: () => chain,
          };
          return chain;
        }
        if (table === 'chunk_topics') {
          return {
            select: () => ({
              in: async () => ({ data: mappings, error: null }),
            }),
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      },
    };

    vi.spyOn(routeHelpers, 'getAuthContext').mockReturnValue({
      accessToken: 'fake-token',
      authUser: { email: 'test@example.com', id: 'user-1' },
    });
    vi.spyOn(routeHelpers, 'ensureProjectAccess').mockResolvedValue({
      id: projectId,
    } as never);
    vi.spyOn(supabaseLib, 'createSupabaseUserClient').mockReturnValue(
      mockClient as never,
    );

    const app = express();
    app.use('/api/v1/projects/:projectId/topics', topicsRouter);

    const response = await request(app).get(
      `/api/v1/projects/${projectId}/topics`,
    );

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].chunk_count).toBe(3);
    expect(response.body.data[0].subtopics[0].chunk_count).toBe(2);
    expect(response.body.data[0].subtopics[1].chunk_count).toBe(2);
  });
});
