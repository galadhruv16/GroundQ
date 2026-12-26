import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as aiProviderModule from '../src/ai/providers/ai-provider.js';
import * as synthesizerModule from '../src/services/generation/synthesizer.js';
import * as validatorModule from '../src/services/question-validator.js';
import { regenerateQuestionInPlace } from '../src/services/generation/regenerator.js';
import { computeOllamaNumCtx } from '../src/ai/providers/ollama-provider.js';
import { createApp } from '../src/app.js';
import {
  selectChunkForTarget,
  type StudyChunk,
} from '../src/services/generation/chunk-selector.js';
import { synthesizeQuestionItem } from '../src/services/generation/synthesizer.js';
import {
  allocateCounts,
  buildGenerationPlan,
  computeStemSimilarity,
  safeParseJson,
  shuffleOptions,
} from '../src/services/question-generator.js';

describe('generation planner and routes', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const dummyProjectId = '123e4567-e89b-12d3-a456-426614174000';
  const dummyRunId = '223e4567-e89b-12d3-a456-426614174000';

  it('accurately computes stem similarity for deduplication policy enforcement', () => {
    // 1. Exact match returns 1.0
    const exact = computeStemSimilarity(
      'How does the Banker algorithm prevent deadlock?',
      'How does the Banker algorithm prevent deadlock?',
    );
    expect(exact).toBe(1.0);

    // 2. Normalization: different casing and punctuation returns 1.0
    const normalized = computeStemSimilarity(
      'How does the Banker Algorithm prevent deadlock?!',
      'how does the banker algorithm prevent deadlock',
    );
    expect(normalized).toBe(1.0);

    // 3. High overlap returns > 0.82
    const highOverlap = computeStemSimilarity(
      'In distributed systems how does the Banker algorithm prevent deadlock in threads',
      'In distributed systems how does the Banker algorithm prevent deadlock for threads',
    );
    expect(highOverlap).toBeGreaterThan(0.82);

    // 4. Distinct concepts return low similarity
    const distinct = computeStemSimilarity(
      'Explain how singly linked lists implement pointer reversal',
      'Describe Coffman conditions required for mutual exclusion deadlocks',
    );
    expect(distinct).toBeLessThan(0.25);
  });

  it('deterministically shuffles MCQ options and eliminates Option B predictability bias', () => {
    const rawOptions = [
      { explanation: 'Incorrect A', is_correct: false, text: 'Distractor 1' },
      { explanation: 'Correct B', is_correct: true, text: 'Correct Answer' },
      { explanation: 'Incorrect C', is_correct: false, text: 'Distractor 2' },
      { explanation: 'Incorrect D', is_correct: false, text: 'Distractor 3' },
    ];

    // 1. Determinism check: same seed gives identical shuffle
    const shuffle1 = shuffleOptions(rawOptions, 42);
    const shuffle2 = shuffleOptions(rawOptions, 42);
    expect(shuffle1.map((o) => o.text)).toEqual(shuffle2.map((o) => o.text));

    // 2. Integrity check: preserves all items and exactly 1 correct answer
    expect(shuffle1).toHaveLength(4);
    expect(shuffle1.filter((o) => o.is_correct)).toHaveLength(1);

    // 3. Distribution check: correct option lands across diverse indices, not stuck at index 1 (Option B)
    const positionCounts: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };
    for (let seq = 1; seq <= 40; seq++) {
      const res = shuffleOptions(rawOptions, seq);
      const correctIdx = res.findIndex((o) => o.is_correct);
      positionCounts[correctIdx] = (positionCounts[correctIdx] || 0) + 1;
    }

    // Must have hits on all 4 positions (A, B, C, D)
    expect(positionCounts[0]).toBeGreaterThan(2);
    expect(positionCounts[1]).toBeGreaterThan(2);
    expect(positionCounts[2]).toBeGreaterThan(2);
    expect(positionCounts[3]).toBeGreaterThan(2);
  });

  it('decomposes blueprint configuration into discrete per-question plan targets', () => {
    const config = {
      bloom: { analyze: 50, apply: 50 },
      difficulty: { EASY: 20, HARD: 30, MEDIUM: 50 },
      duplicate_policy: 'PREVENT' as const,
      model_name: 'llama3',
      question_count: 5,
      styles: { ANALYTICAL: 50, SCENARIO: 50 },
      temperature: 0.15,
      topics: { topic1: 60, topic2: 40 },
      types: { MCQ: 60, SHORT_ANSWER: 40 },
    };

    const targets = buildGenerationPlan(config, ['topic1', 'topic2']);
    expect(targets).toHaveLength(5);
    expect(targets[0]!.sequenceNumber).toBe(1);
    expect(targets[4]!.sequenceNumber).toBe(5);
    for (const t of targets) {
      expect(['analyze', 'apply']).toContain(t.bloomSlug);
      expect(['EASY', 'MEDIUM', 'HARD']).toContain(t.difficultySlug);
      expect(['MCQ', 'SHORT_ANSWER']).toContain(t.typeSlug);
    }
  });

  it('guarantees 100% single-option allocation and completely excludes 0% weight options', () => {
    // 1. 100% Hard difficulty calibration
    const hardOnlyConfig = {
      bloom: { analyze: 100, apply: 0, evaluate: 0 },
      difficulty: { easy: 0, hard: 100, medium: 0 },
      duplicate_policy: 'PREVENT' as const,
      model_name: 'mistral:latest',
      question_count: 5,
      styles: { scenario: 100 },
      temperature: 0.15,
      topics: { t1: 100 },
      types: { long_answer: 0, mcq: 100, short_answer: 0 },
    };

    const targets = buildGenerationPlan(hardOnlyConfig, ['t1']);
    expect(targets).toHaveLength(5);
    for (const t of targets) {
      expect(t.difficultySlug).toBe('HARD');
      expect(t.typeSlug).toBe('MCQ');
      expect(t.bloomSlug).toBe('analyze');
      expect(t.styleSlug).toBe('SCENARIO');
    }

    // 2. 50/50 split across 2 options, excluding the 3rd
    const splitConfig = {
      bloom: { analyze: 50, apply: 50 },
      difficulty: { easy: 50, hard: 50, medium: 0 },
      duplicate_policy: 'PREVENT' as const,
      model_name: 'mistral:latest',
      question_count: 6,
      styles: { analytical: 50, scenario: 50 },
      temperature: 0.15,
      topics: { t1: 100 },
      types: { long_answer: 0, mcq: 50, short_answer: 50 },
    };

    const splitTargets = buildGenerationPlan(splitConfig, ['t1']);
    expect(splitTargets).toHaveLength(6);

    const difficulties = splitTargets.map((t) => t.difficultySlug);
    expect(difficulties.filter((d) => d === 'EASY')).toHaveLength(3);
    expect(difficulties.filter((d) => d === 'HARD')).toHaveLength(3);
    expect(difficulties.filter((d) => d === 'MEDIUM')).toHaveLength(0);

    const types = splitTargets.map((t) => t.typeSlug);
    expect(types.filter((t) => t === 'MCQ')).toHaveLength(3);
    expect(types.filter((t) => t === 'SHORT_ANSWER')).toHaveLength(3);
    expect(types.filter((t) => t === 'LONG_ANSWER')).toHaveLength(0);
  });

  it('allocates discrete integer counts using Hamilton largest remainder method', () => {
    // 5 items with 20% / 40% / 40%
    const counts = allocateCounts(
      { EASY: 20, HARD: 40, MEDIUM: 40 },
      5,
      'MEDIUM',
    );
    expect(counts).toHaveLength(5);
    expect(counts.filter((c) => c === 'EASY')).toHaveLength(1);
    expect(counts.filter((c) => c === 'HARD')).toHaveLength(2);
    expect(counts.filter((c) => c === 'MEDIUM')).toHaveLength(2);

    // Single item 100%
    const single = allocateCounts({ HARD: 100, MEDIUM: 0 }, 7, 'MEDIUM');
    expect(single).toHaveLength(7);
    expect(single.every((c) => c === 'HARD')).toBe(true);
  });

  it('rejects unauthenticated presets list requests', async () => {
    const response = await request(createApp()).get(
      `/api/v1/projects/${dummyProjectId}/presets`,
    );

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: {
        code: 'UNAUTHENTICATED',
        message: 'Authentication is required.',
      },
    });
  });

  it('rejects unauthenticated presets create requests', async () => {
    const response = await request(createApp())
      .post(`/api/v1/projects/${dummyProjectId}/presets`)
      .send({
        configuration: {
          question_count: 10,
        },
        name: 'Custom Preset',
      });

    expect(response.status).toBe(401);
  });

  it('rejects unauthenticated blueprints list requests', async () => {
    const response = await request(createApp()).get(
      `/api/v1/projects/${dummyProjectId}/blueprints`,
    );

    expect(response.status).toBe(401);
  });

  it('rejects unauthenticated blueprints create requests', async () => {
    const response = await request(createApp())
      .post(`/api/v1/projects/${dummyProjectId}/blueprints`)
      .send({
        configuration: {
          question_count: 10,
        },
        name: 'Test Blueprint',
      });

    expect(response.status).toBe(401);
  });

  it('rejects unauthenticated generation-runs start requests', async () => {
    const response = await request(createApp())
      .post(`/api/v1/projects/${dummyProjectId}/generation-runs`)
      .send({
        configuration: {
          question_count: 10,
        },
      });

    expect(response.status).toBe(401);
  });

  it('rejects unauthenticated generation-runs get request', async () => {
    const response = await request(createApp()).get(
      `/api/v1/projects/${dummyProjectId}/generation-runs/${dummyRunId}`,
    );

    expect(response.status).toBe(401);
  });

  it('rejects unauthenticated questions list requests', async () => {
    const response = await request(createApp()).get(
      `/api/v1/projects/${dummyProjectId}/questions`,
    );

    expect(response.status).toBe(401);
  });

  it('rejects unauthenticated questions patch status requests', async () => {
    const response = await request(createApp())
      .patch(`/api/v1/projects/${dummyProjectId}/questions/${dummyRunId}`)
      .send({ status: 'ACCEPTED' });

    expect(response.status).toBe(401);
  });

  it('rejects unauthenticated questions bulk-status requests', async () => {
    const response = await request(createApp())
      .post(`/api/v1/projects/${dummyProjectId}/questions/bulk-status`)
      .send({
        question_ids: [dummyRunId],
        status: 'ACCEPTED',
      });

    expect(response.status).toBe(401);
  });

  it('rejects unauthenticated questions versions creation requests', async () => {
    const response = await request(createApp())
      .post(
        `/api/v1/projects/${dummyProjectId}/questions/${dummyRunId}/versions`,
      )
      .send({
        question_text: 'What is a distributed commit protocol?',
      });

    expect(response.status).toBe(401);
  });

  it('rejects unauthenticated questions regenerate requests', async () => {
    const response = await request(createApp())
      .post(
        `/api/v1/projects/${dummyProjectId}/questions/${dummyRunId}/regenerate`,
      )
      .send({
        bloom_slug: 'analyze',
        difficulty_slug: 'HARD',
      });

    expect(response.status).toBe(401);
  });

  it('rejects unauthenticated questions bulk-regenerate requests', async () => {
    const response = await request(createApp())
      .post(`/api/v1/projects/${dummyProjectId}/questions/bulk-regenerate`)
      .send({
        question_ids: [dummyRunId],
        bloom_slug: 'analyze',
      });

    expect(response.status).toBe(401);
  });

  describe('safeParseJson truncation repair', () => {
    it('parses valid JSON string', () => {
      const parsed = safeParseJson(
        '{"stem": "What is latent heat?", "question_type": "SHORT_ANSWER"}',
      );
      expect(parsed).toEqual({
        stem: 'What is latent heat?',
        question_type: 'SHORT_ANSWER',
      });
    });

    it('automatically repairs JSON missing closing braces', () => {
      const truncated =
        '{"stem": "Explain dehumidification process in cooling towers.", "model_answer": "It involves heat exchange."';
      const parsed = safeParseJson(truncated);
      expect(parsed).toBeDefined();
      expect(parsed?.stem).toBe(
        'Explain dehumidification process in cooling towers.',
      );
      expect(parsed?.model_answer).toBe('It involves heat exchange.');
    });

    it('repairs JSON with unclosed trailing string and open brace', () => {
      const cutOff =
        '{"stem": "In the context of dehumidification, consider a situation where you need to choose';
      const parsed = safeParseJson(cutOff);
      expect(parsed).toBeDefined();
      expect(parsed?.stem).toContain('In the context of dehumidification');
    });
  });

  describe('TASK-05 local LLM accuracy & chunk selection fixes', () => {
    it('computes dynamic Ollama num_ctx (4096 default, 8192 for long prompts)', () => {
      expect(computeOllamaNumCtx('system', 'short prompt')).toBe(4096);
      const longPrompt = 'a'.repeat(10000); // ~2858 estimated tokens > 2600
      expect(computeOllamaNumCtx('system', longPrompt)).toBe(8192);
    });

    it('selectChunkForTarget prioritizes unusedMapped over unrelated unusedStratum and preserves explicit topicId', () => {
      const chunks: StudyChunk[] = [
        {
          chunk_index: 0,
          id: 'c-unrelated',
          page_number: 1,
          resource_id: 'r1',
          text: 'Introduction to computer graphics and polygon shading pipelines.',
        },
        {
          chunk_index: 1,
          id: 'c-mapped',
          page_number: 12,
          resource_id: 'r1',
          text: 'Deadlock avoidance via Banker algorithm safe sequence verification.',
        },
      ];
      const chunkById = new Map(chunks.map((c) => [c.id, c]));
      const target = {
        bloomSlug: 'analyze',
        difficultySlug: 'HARD',
        sequenceNumber: 1,
        styleSlug: 'SCENARIO',
        topicId: 'topic-deadlock',
        typeSlug: 'MCQ',
      };

      const selected = selectChunkForTarget({
        chunkById,
        chunkToTopicIds: new Map([
          ['c-unrelated', ['topic-graphics']],
          ['c-mapped', ['topic-other-first', 'topic-deadlock']],
        ]),
        sortedPoolChunks: chunks,
        tIdx: 0,
        target,
        topicMap: new Map([
          ['topic-deadlock', 'Deadlocks'],
          ['topic-other-first', 'Concurrency'],
          ['topic-graphics', 'Graphics'],
        ]),
        topicToChunkIds: new Map([['topic-deadlock', ['c-mapped']]]),
        topicVectorScores: new Map(),
        totalTargets: 2,
        usedChunkIds: new Set(),
      });

      expect(selected.chunk?.id).toBe('c-mapped');
      // Must NOT overwrite explicit non-null target.topicId with chunk's first linked topic
      expect(target.topicId).toBe('topic-deadlock');
      expect(selected.topicName).toBe('Deadlocks');
    });

    it('injects Bloom operational verb rubrics and validationFeedback into synthesizer prompt', async () => {
      const generateMock = vi.fn().mockResolvedValue(
        JSON.stringify({
          citation_anchor: 'safe sequence verification',
          explanation: 'Checks if deadlock can be avoided.',
          options: [
            { is_correct: true, option_text: 'Verify safe sequence' },
            { is_correct: false, option_text: 'Ignore requests' },
            { is_correct: false, option_text: 'Kill all threads' },
            { is_correct: false, option_text: 'Disable interrupts' },
          ],
          question_type: 'MCQ',
          stem: 'Analyze why Banker algorithm checks for a safe sequence before granting resources.',
        }),
      );
      vi.spyOn(aiProviderModule, 'getAIProvider').mockReturnValue({
        generate: generateMock,
        name: 'ollama',
      } as never);

      await synthesizeQuestionItem({
        blueprint: {
          model_name: 'mistral:latest',
          model_provider: 'ollama',
        },
        chunk: {
          chunk_index: 0,
          id: 'c1',
          page_number: 1,
          resource_id: 'r1',
          text: 'Banker algorithm performs safe sequence verification prior to granting resource requests.',
        },
        target: {
          bloomSlug: 'analyze',
          difficultySlug: 'HARD',
          sequenceNumber: 1,
          styleSlug: 'SCENARIO',
          topicId: 't1',
          typeSlug: 'MCQ',
        },
        topicName: 'Deadlocks',
        validationFeedback: [
          '[GROUNDING] Low grounding alignment against cited source chunk.',
          '[MCQ_VALIDITY] Only 3 options provided.',
        ],
      });

      expect(generateMock).toHaveBeenCalledTimes(1);
      const callArgs = generateMock.mock.calls[0]![0] as {
        prompt: string;
        temperature: number;
      };
      expect(callArgs.temperature).toBe(0.2);
      expect(callArgs.prompt).toContain('Analyze (L4):');
      expect(callArgs.prompt).toContain(
        'PREVIOUS ATTEMPT FAILED VALIDATION — FIX THESE ISSUES:',
      );
      expect(callArgs.prompt).toContain('[GROUNDING] Low grounding alignment');
      expect(callArgs.prompt).toContain('[MCQ_VALIDITY] Only 3 options');
    });

    it('regenerateQuestionInPlace uses a fresh seed, includes prior question_text, and trims local excerpt to 750 chars', async () => {
      const synthSpy = vi
        .spyOn(synthesizerModule, 'synthesizeQuestionItem')
        .mockResolvedValue({
          citation_anchor: 'safe sequence verification',
          explanation: 'Checks safety before granting resources.',
          options: [
            { is_correct: true, option_text: 'Verify safe sequence' },
            { is_correct: false, option_text: 'Disable interrupts' },
            { is_correct: false, option_text: 'Ignore allocation limits' },
            { is_correct: false, option_text: 'Preempt all locks' },
          ],
          question_type: 'MCQ',
          stem: 'Given a resource request inside available bounds, analyze why Banker algorithm still simulates a safe sequence.',
        });
      vi.spyOn(validatorModule, 'validateQuestionCandidate').mockResolvedValue({
        checks: [],
        duplicate: {
          check: {
            check_type: 'DUPLICATE',
            evidence: {},
            reason: 'Unique',
            result: 'PASS',
            score: 0.12,
          },
          decision: 'NOT_DUPLICATE',
          matchedStem: null,
          matchedVersionId: null,
          maxSimilarity: 0.12,
          method: 'lexical_jaccard',
        },
        groundingScore: 0.85,
        overallResult: 'PASS',
        validatorVersion: 'v1.2.0',
      });
      vi.spyOn(validatorModule, 'persistValidationOutcome').mockResolvedValue({
        validationRunId: 'vr-1',
      });

      const originalStem = 'Original stem about deadlock safe states';
      const mockClient = {
        from: (table: string) => {
          if (
            [
              'bloom_levels',
              'difficulty_levels',
              'question_types',
              'question_styles',
            ].includes(table)
          ) {
            return {
              select: async () => ({
                data: [
                  {
                    id: `${table}-1`,
                    slug:
                      table === 'bloom_levels'
                        ? 'analyze'
                        : table === 'difficulty_levels'
                          ? 'HARD'
                          : table === 'question_types'
                            ? 'MCQ'
                            : 'SCENARIO',
                  },
                ],
                error: null,
              }),
            };
          }
          if (table === 'questions') {
            return {
              select: (fields: string) => {
                if (fields.includes('generation_run_id')) {
                  return {
                    eq: () => ({
                      eq: () => ({
                        is: () => ({
                          maybeSingle: async () => ({
                            data: {
                              current_version: {
                                bloom_levels: { slug: 'analyze' },
                                difficulty_levels: { slug: 'HARD' },
                                id: 'v-1',
                                question_source_refs: [
                                  {
                                    chunk_id: 'c-1',
                                    evidence_text: 'safe sequence',
                                    id: 'ref-1',
                                    resource_chunks: {
                                      id: 'c-1',
                                      page_number: 1,
                                      resource_id: 'r-1',
                                      text: 'Banker algorithm checks safe sequences before allocating resources.',
                                    },
                                  },
                                ],
                                question_styles: { slug: 'SCENARIO' },
                                question_text: originalStem,
                                question_types: { slug: 'MCQ' },
                                topic_id: 'top-1',
                                topics: { name: 'Deadlocks' },
                                version_number: 1,
                              },
                              current_version_id: 'v-1',
                              generation_run_id: null,
                              id: 'q-1',
                              project_id: 'p-1',
                              sort_order: 1,
                              status: 'AVAILABLE',
                            },
                            error: null,
                          }),
                        }),
                      }),
                    }),
                  };
                }
                return {
                  eq: () => ({
                    neq: () => ({
                      is: async () => ({
                        data: [
                          {
                            current_version: {
                              id: 'v-other',
                              question_text: 'Another existing question',
                            },
                            id: 'q-other',
                          },
                        ],
                        error: null,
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
              insert: () => ({
                select: () => ({
                  single: async () => ({ data: { id: 'v-2' }, error: null }),
                }),
              }),
            };
          }
          if (
            table === 'question_options' ||
            table === 'question_source_refs'
          ) {
            return {
              insert: async () => ({ error: null }),
            };
          }
          throw new Error(`Unexpected table ${table}`);
        },
      };

      const res = await regenerateQuestionInPlace({
        client: mockClient as never,
        modelName: 'mistral:latest',
        modelProvider: 'ollama',
        projectId: 'p-1',
        questionId: 'q-1',
      });

      expect(res.regenerated).toBe(true);
      expect(synthSpy).toHaveBeenCalledTimes(1);
      const args = synthSpy.mock.calls[0]![0];
      expect(args.blueprint.seed).toBeDefined();
      expect(args.blueprint.seed).not.toBe(42);
      expect(args.maxExcerptChars).toBe(750);
      expect(args.priorStems).toContain(originalStem);
      expect(args.priorStems).toContain('Another existing question');
    });
  });
});
