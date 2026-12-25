import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as routeHelpers from '../src/lib/route-helpers.js';
import * as supabaseLib from '../src/lib/supabase.js';
import { registerResourceProcessingRoutes } from '../src/routes/resources/processing.js';
import { registerQuestionVersionRoutes } from '../src/routes/questions/versions.js';
import {
  persistGeneratedQuestion,
  updateRunCounters,
} from '../src/services/generation/persistence.js';
import { persistValidationOutcome } from '../src/services/validation/persistence.js';
import type { QuestionValidationSummary } from '../src/services/validation/types.js';

function makeSummary(
  decision: 'NOT_DUPLICATE' | 'REVIEW' | 'DUPLICATE',
  matchedVersionId: string | null = 'ver-other',
): QuestionValidationSummary {
  return {
    checks: [
      {
        check_type: 'GROUNDING',
        evidence: {},
        reason: 'Grounded.',
        result: 'PASS',
        score: 0.85,
      },
    ],
    duplicate: {
      check: {
        check_type: 'DUPLICATE',
        evidence: {},
        reason: decision,
        result:
          decision === 'DUPLICATE'
            ? 'FAIL'
            : decision === 'REVIEW'
              ? 'WARNING'
              : 'PASS',
        score:
          decision === 'DUPLICATE' ? 0.91 : decision === 'REVIEW' ? 0.72 : 0.1,
      },
      decision,
      matchedStem: matchedVersionId ? 'Prior stem' : null,
      matchedVersionId,
      maxSimilarity:
        decision === 'DUPLICATE' ? 0.91 : decision === 'REVIEW' ? 0.72 : 0.1,
      method: 'embedding_cosine',
    },
    groundingScore: 0.85,
    overallResult: decision === 'DUPLICATE' ? 'FAIL' : 'PASS',
    validatorVersion: 'v2-test',
  };
}

describe('TASK-06 persistence safety, atomicity, and run counters', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('persistValidationOutcome skips duplicate_matches for NOT_DUPLICATE and inserts for REVIEW/DUPLICATE', async () => {
    const duplicateInserts: Array<Record<string, unknown>> = [];

    const mockClient = {
      from: (table: string) => {
        if (table === 'validation_runs') {
          return {
            insert: () => ({
              select: () => ({
                single: async () => ({
                  data: { id: 'val-run-1' },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'validation_checks') {
          return {
            insert: async () => ({ error: null }),
          };
        }
        if (table === 'duplicate_matches') {
          return {
            insert: async (row: Record<string, unknown>) => {
              duplicateInserts.push(row);
              return { error: null };
            },
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    };

    await persistValidationOutcome({
      client: mockClient as never,
      questionVersionId: 'ver-1',
      summary: makeSummary('NOT_DUPLICATE', 'ver-prior'),
    });
    expect(duplicateInserts).toHaveLength(0);

    await persistValidationOutcome({
      client: mockClient as never,
      questionVersionId: 'ver-2',
      summary: makeSummary('REVIEW', 'ver-prior'),
    });
    expect(duplicateInserts).toHaveLength(1);
    expect(duplicateInserts[0]?.decision).toBe('REVIEW');

    await persistValidationOutcome({
      client: mockClient as never,
      questionVersionId: 'ver-3',
      summary: makeSummary('DUPLICATE', 'ver-prior'),
    });
    expect(duplicateInserts).toHaveLength(2);
    expect(duplicateInserts[1]?.decision).toBe('DUPLICATE');
  });

  it('persistGeneratedQuestion sets current_version_id strictly AFTER options, source refs, and validation', async () => {
    const opOrder: string[] = [];

    const mockClient = {
      from: (table: string) => {
        if (table === 'questions') {
          return {
            insert: () => ({
              select: () => ({
                single: async () => {
                  opOrder.push('questions.insert');
                  return { data: { id: 'q-1' }, error: null };
                },
              }),
            }),
            update: (patch: Record<string, unknown>) => ({
              eq: async () => {
                if ('current_version_id' in patch) {
                  opOrder.push('questions.update.current_version_id');
                }
                return { error: null };
              },
            }),
          };
        }
        if (table === 'question_versions') {
          return {
            insert: () => ({
              select: () => ({
                single: async () => {
                  opOrder.push('question_versions.insert');
                  return { data: { id: 'v-1' }, error: null };
                },
              }),
            }),
          };
        }
        if (table === 'question_options') {
          return {
            insert: async () => {
              opOrder.push('question_options.insert');
              return { error: null };
            },
          };
        }
        if (table === 'question_source_refs') {
          return {
            insert: async () => {
              opOrder.push('question_source_refs.insert');
              return { error: null };
            },
          };
        }
        if (table === 'validation_runs') {
          return {
            insert: () => ({
              select: () => ({
                single: async () => {
                  opOrder.push('validation_runs.insert');
                  return { data: { id: 'vr-1' }, error: null };
                },
              }),
            }),
          };
        }
        if (table === 'validation_checks') {
          return {
            insert: async () => {
              opOrder.push('validation_checks.insert');
              return { error: null };
            },
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    };

    await persistGeneratedQuestion({
      client: mockClient as never,
      item: {
        citation_anchor: 'safe sequence',
        explanation: 'Explanation',
        options: [
          { is_correct: true, option_index: 0, option_text: 'A' },
          { is_correct: false, option_index: 1, option_text: 'B' },
          { is_correct: false, option_index: 2, option_text: 'C' },
          { is_correct: false, option_index: 3, option_text: 'D' },
        ],
        question_type: 'MCQ',
        stem: 'Which option ensures safe execution?',
      },
      planItemId: 'plan-1',
      projectId: 'proj-1',
      refs: {
        bloom: new Map([['analyze', 'b1']]),
        difficulty: new Map([['HARD', 'd1']]),
        styles: new Map([['SCENARIO', 's1']]),
        types: new Map([['MCQ', 't1']]),
      },
      runId: 'run-1',
      selectedChunkId: 'chunk-1',
      target: {
        bloomSlug: 'analyze',
        difficultySlug: 'HARD',
        sequenceNumber: 1,
        styleSlug: 'SCENARIO',
        topicId: 'topic-1',
        typeSlug: 'MCQ',
      },
      validationSummary: makeSummary('NOT_DUPLICATE', null),
    });

    const curVerIdx = opOrder.indexOf('questions.update.current_version_id');
    expect(curVerIdx).toBeGreaterThan(
      opOrder.indexOf('question_options.insert'),
    );
    expect(curVerIdx).toBeGreaterThan(
      opOrder.indexOf('question_source_refs.insert'),
    );
    expect(curVerIdx).toBeGreaterThan(
      opOrder.indexOf('validation_runs.insert'),
    );
    expect(curVerIdx).toBeGreaterThan(
      opOrder.indexOf('validation_checks.insert'),
    );
  });

  it('updateRunCounters preserves accepted_count as total non-archived generated questions', async () => {
    let savedPatch: Record<string, unknown> | undefined;

    const mockClient = {
      from: (table: string) => {
        if (table === 'generation_runs') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { requested_count: 5 },
                  error: null,
                }),
              }),
            }),
            update: (patch: Record<string, unknown>) => ({
              eq: async () => {
                savedPatch = patch;
                return { error: null };
              },
            }),
          };
        }
        if (table === 'questions') {
          return {
            select: () => ({
              eq: () => ({
                is: async () => ({ count: 3, error: null }),
              }),
            }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    };

    await updateRunCounters(mockClient as never, 'run-1');
    expect(savedPatch).toEqual({
      accepted_count: 3,
      review_count: 2,
    });
  });

  it('POST /process returns 409 CONFLICT atomically when conditional update affects zero rows', async () => {
    const projectId = '123e4567-e89b-12d3-a456-426614174000';
    const resourceId = '223e4567-e89b-12d3-a456-426614174000';
    const neqCalls: Array<[string, unknown]> = [];

    const mockClient = {
      from: (table: string) => {
        if (table === 'resources') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({
                    data: {
                      archived_at: null,
                      id: resourceId,
                      project_id: projectId,
                      status: 'READY',
                      storage_path: 'resources/u/p/r/file.pdf',
                    },
                    error: null,
                  }),
                }),
              }),
            }),
            update: () => {
              const chain = {
                eq: () => chain,
                is: () => chain,
                neq: (col: string, val: unknown) => {
                  neqCalls.push([col, val]);
                  return chain;
                },
                select: () => ({
                  maybeSingle: async () => ({ data: null, error: null }),
                }),
              };
              return chain;
            },
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    };

    vi.spyOn(routeHelpers, 'getAuthContext').mockReturnValue({
      accessToken: 'fake-token',
      authUser: { email: 'user@example.com', id: 'user-1' },
    });
    vi.spyOn(routeHelpers, 'ensureProjectAccess').mockResolvedValue({
      id: projectId,
    } as never);
    vi.spyOn(supabaseLib, 'createSupabaseUserClient').mockReturnValue(
      mockClient as never,
    );

    const app = express();
    app.use(express.json());
    const router = express.Router({ mergeParams: true });
    registerResourceProcessingRoutes(router);
    app.use('/api/v1/projects/:projectId/resources', router);

    const res = await request(app).post(
      `/api/v1/projects/${projectId}/resources/${resourceId}/process`,
    );

    expect(res.status).toBe(409);
    expect(res.body.error?.code).toBe('CONFLICT');
    expect(neqCalls).toContainEqual(['status', 'PROCESSING']);
  });

  it('POST /questions/:id/versions preserves rubric_criteria when omitted and sorts validation_runs descending', async () => {
    const projectId = '123e4567-e89b-12d3-a456-426614174000';
    const questionId = '223e4567-e89b-12d3-a456-426614174000';
    const existingRubric = ['Defines invariant (50%)', 'Proves safety (50%)'];
    let insertedVersion: Record<string, unknown> | undefined;

    const mockClient = {
      from: (table: string) => {
        if (table === 'questions') {
          return {
            select: (fields: string) => {
              if (fields.includes('validation_runs')) {
                return {
                  eq: () => ({
                    single: async () => ({
                      data: {
                        current_version: {
                          rubric_criteria: existingRubric,
                          validation_runs: [
                            {
                              created_at: '2026-12-20T00:00:00.000Z',
                              id: 'vr-old',
                              overall_result: 'REVIEW',
                            },
                            {
                              created_at: '2026-12-25T00:00:00.000Z',
                              id: 'vr-new',
                              overall_result: 'PASS',
                            },
                          ],
                          version_number: 2,
                        },
                        id: questionId,
                      },
                      error: null,
                    }),
                  }),
                };
              }
              return {
                eq: () => ({
                  eq: () => ({
                    is: () => ({
                      maybeSingle: async () => ({
                        data: {
                          current_version: {
                            bloom_level_id: 'b-1',
                            difficulty_level_id: 'd-1',
                            question_source_refs: [],
                            question_type_id: 't-1',
                            rubric_criteria: existingRubric,
                            style_id: 's-1',
                            topic_id: 'top-1',
                            version_number: 1,
                          },
                          current_version_id: 'v-1',
                          id: questionId,
                        },
                        error: null,
                      }),
                    }),
                  }),
                }),
              };
            },
            update: () => ({
              eq: () => ({
                eq: async () => ({ error: null }),
              }),
            }),
          };
        }
        if (table === 'question_versions') {
          return {
            insert: (row: Record<string, unknown>) => {
              insertedVersion = row;
              return {
                select: () => ({
                  single: async () => ({ data: { id: 'v-2' }, error: null }),
                }),
              };
            },
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    };

    vi.spyOn(routeHelpers, 'getAuthContext').mockReturnValue({
      accessToken: 'fake-token',
      authUser: { email: 'user@example.com', id: 'user-1' },
    });
    vi.spyOn(routeHelpers, 'ensureProjectAccess').mockResolvedValue({
      id: projectId,
    } as never);
    vi.spyOn(supabaseLib, 'createSupabaseUserClient').mockReturnValue(
      mockClient as never,
    );

    const app = express();
    app.use(express.json());
    const router = express.Router({ mergeParams: true });
    registerQuestionVersionRoutes(router);
    app.use('/api/v1/projects/:projectId/questions', router);

    const res = await request(app)
      .post(`/api/v1/projects/${projectId}/questions/${questionId}/versions`)
      .send({
        question_text: 'Updated question stem preserving rubric.',
      });

    expect(res.status).toBe(201);
    expect(insertedVersion?.rubric_criteria).toEqual(existingRubric);
    expect(
      res.body.data.current_version.validation_runs.map(
        (r: { id: string }) => r.id,
      ),
    ).toEqual(['vr-new', 'vr-old']);
  });
});
