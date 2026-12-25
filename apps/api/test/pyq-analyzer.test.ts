import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  analyzePyqRequestSchema,
  pyqAnalysisPatternSchema,
} from '@groundq/contracts';
import * as aiProviderModule from '../src/ai/providers/ai-provider.js';
import {
  analyzePyqPattern,
  clearPyqPatternCache,
  getCachedPyqPattern,
  parsePyqHeuristically,
  setCachedPyqPattern,
} from '../src/services/pyq-analyzer.js';

describe('PYQ Pattern Analyzer Service', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    clearPyqPatternCache();
  });

  const sampleExamPaper = `
UNIVERSITY EXAMINATION - COMPUTER SCIENCE & ENGINEERING
CS842: DISTRIBUTED SYSTEMS & CONCURRENCY
Time Allowed: 3 Hours                                  Maximum Marks: 100

PART A: OBJECTIVE & CONCEPTUAL RECALL (20 Marks)
Answer all questions. Each question carries 2 marks.

1. Define the term mutual exclusion in concurrent distributed systems. [2 marks]
2. State the four Coffman conditions necessary for deadlock to occur. [2 marks]
3. Which of the following best describes Lamport logical timestamps? [2 marks]
   (a) Physical wall-clock synchronization
   (b) Partial ordering of distributed events based on happened-before relation
   (c) Network NTP round-trip time estimator
   (d) Hardware cycle counter
4. Explain how Ricart-Agrawala algorithm reduces message complexity compared to Lamport. [2 marks]
5. List two differences between blocking and non-blocking RPC communication. [2 marks]

PART B: APPLIED PROBLEM SOLVING & ANALYSIS (40 Marks)
Answer any 4 questions. Each question carries 10 marks.

6. Calculate the effective memory access time in a paging system with a TLB hit ratio of 95%, TLB lookup time of 10ns, and main memory access time of 100ns. [10 marks]
7. Solve the following allocation state using Banker's Algorithm and determine whether the system is in a safe state. [10 marks]
8. Analyze the message overhead of the Bully election algorithm under worst-case network failure scenarios. Compare with the Ring election algorithm. [10 marks]
9. Derive the conditions under which Belady's anomaly occurs in FIFO page replacement compared to LRU. [10 marks]

PART C: ADVANCED EVALUATION & SYSTEM SYNTHESIS (40 Marks)
Answer both questions. Each question carries 20 marks.

10. Evaluate the Byzantine Fault Tolerant (PBFT) consensus protocol under asynchronous network partitions. Justify whether safety or liveness is preserved. [20 marks]
11. Design and construct a fault-tolerant distributed transaction coordinator using 2-Phase Commit (2PC) with persistent write-ahead logging (WAL). Formulate the recovery protocol when the coordinator crashes during the PREPARE phase. [20 marks]
`;

  it('accurately extracts blueprint distributions using heuristic parser', () => {
    const pattern = parsePyqHeuristically(
      sampleExamPaper,
      '00000000-0000-0000-0000-000000000001',
      'CS842_Midterm_Exam_2024.pdf',
    );

    // Schema fidelity
    const validation = pyqAnalysisPatternSchema.safeParse(pattern);
    expect(validation.success).toBe(true);

    // Question count and marks
    expect(pattern.total_detected_questions).toBeGreaterThanOrEqual(10);
    expect(pattern.detected_marks_total).toBe(100);

    // Percentage normalizations sum to 100
    const bloomSum = Object.values(pattern.bloom_distribution).reduce(
      (a, b) => a + b,
      0,
    );
    expect(bloomSum).toBe(100);

    const formatSum = Object.values(pattern.format_distribution).reduce(
      (a, b) => a + b,
      0,
    );
    expect(formatSum).toBe(100);

    const diffSum = Object.values(pattern.difficulty_distribution).reduce(
      (a, b) => a + b,
      0,
    );
    expect(diffSum).toBe(100);

    // Cognitive balance captures higher order questions
    expect(pattern.bloom_distribution.apply).toBeGreaterThan(0);
    expect(pattern.bloom_distribution.analyze).toBeGreaterThan(0);
    expect(pattern.bloom_distribution.evaluate).toBeGreaterThan(0);

    // Format captures MCQs, Short, and Long answer components
    expect(pattern.format_distribution.mcq).toBeGreaterThan(0);
    expect(pattern.format_distribution.short_answer).toBeGreaterThan(0);
    expect(pattern.format_distribution.long_answer).toBeGreaterThan(0);

    // Sections breakdown contains detected parts
    expect(pattern.sections.length).toBeGreaterThanOrEqual(3);
    expect(pattern.sections[0].title).toContain('PART A');
  });

  it('manages pattern in-memory caching correctly', () => {
    clearPyqPatternCache();
    const id = '00000000-0000-0000-0000-000000000042';
    expect(getCachedPyqPattern(id)).toBeUndefined();

    const pattern = parsePyqHeuristically(
      sampleExamPaper,
      id,
      'Cached_Exam.pdf',
    );
    setCachedPyqPattern(id, pattern);

    const retrieved = getCachedPyqPattern(id);
    expect(retrieved).toBeDefined();
    expect(retrieved?.resource_name).toBe('Cached_Exam.pdf');
    expect(retrieved?.total_detected_questions).toBe(
      pattern.total_detected_questions,
    );

    clearPyqPatternCache();
    expect(getCachedPyqPattern(id)).toBeUndefined();
  });

  it('skips heuristic cache entries when requireAi is true', () => {
    const projectId = '00000000-0000-0000-0000-000000000010';
    const resourceId = '00000000-0000-0000-0000-000000000043';
    const heuristic = parsePyqHeuristically(
      sampleExamPaper,
      resourceId,
      'Heuristic_Only.pdf',
    );
    expect(heuristic.is_fallback).toBe(true);

    setCachedPyqPattern(resourceId, heuristic, projectId, {
      model: 'mistral:latest',
      provider: 'ollama',
      source: 'heuristic',
    });

    // Non-AI reads (GET /pyq-patterns) may see the cached heuristic
    expect(getCachedPyqPattern(resourceId, projectId)).toBeDefined();
    // AI-required reads (POST /analyze-pyq) MUST skip heuristic cache entries
    expect(
      getCachedPyqPattern(resourceId, projectId, {
        model: 'mistral:latest',
        provider: 'ollama',
        requireAi: true,
      }),
    ).toBeUndefined();
    expect(
      getCachedPyqPattern(resourceId, projectId, { requireAi: true }),
    ).toBeUndefined();
  });

  it('isolates cached entries by provider and model', () => {
    const projectId = '00000000-0000-0000-0000-000000000010';
    const resourceId = '00000000-0000-0000-0000-000000000044';
    const ollamaPattern = {
      ...parsePyqHeuristically(sampleExamPaper, resourceId, 'Exam.pdf'),
      is_fallback: false,
      model_used: 'mistral:latest',
    };
    const geminiPattern = {
      ...parsePyqHeuristically(sampleExamPaper, resourceId, 'Exam.pdf'),
      is_fallback: false,
      model_used: 'gemini-flash-lite-latest',
      total_detected_questions: 20,
    };

    setCachedPyqPattern(resourceId, ollamaPattern, projectId, {
      model: 'mistral:latest',
      provider: 'ollama',
      source: 'ai',
    });
    setCachedPyqPattern(resourceId, geminiPattern, projectId, {
      model: 'gemini-flash-lite-latest',
      provider: 'gemini',
      source: 'ai',
    });

    expect(
      getCachedPyqPattern(resourceId, projectId, {
        model: 'mistral:latest',
        provider: 'ollama',
        requireAi: true,
      })?.model_used,
    ).toBe('mistral:latest');

    expect(
      getCachedPyqPattern(resourceId, projectId, {
        model: 'gemini-flash-lite-latest',
        provider: 'gemini',
        requireAi: true,
      })?.total_detected_questions,
    ).toBe(20);

    expect(
      getCachedPyqPattern(resourceId, projectId, {
        model: 'phi3:latest',
        provider: 'ollama',
        requireAi: true,
      }),
    ).toBeUndefined();
  });

  it('reports mcq: 0 for descriptive-only exam papers with zero MCQ options', () => {
    const descriptiveOnlyPaper = `
UNIVERSITY EXAMINATION - OPERATING SYSTEMS
Maximum Marks: 60

1. Explain virtual memory paging and page fault handling. [6 marks]
2. Compare preemptive and non-preemptive CPU scheduling algorithms. [6 marks]
3. Analyze deadlock avoidance using Banker's algorithm. [12 marks]
4. Design a file allocation strategy supporting fast random reads. [12 marks]
5. Evaluate write-ahead logging recovery semantics after crash. [12 marks]
6. Discuss inode indirection and directory indexing overhead. [12 marks]
`;

    const pattern = parsePyqHeuristically(
      descriptiveOnlyPaper,
      '00000000-0000-0000-0000-000000000045',
      'OS_Descriptive_Only.pdf',
    );
    expect(pyqAnalysisPatternSchema.safeParse(pattern).success).toBe(true);
    expect(pattern.format_distribution.mcq).toBe(0);
    expect(pattern.format_distribution.short_answer).toBeGreaterThan(0);
    expect(pattern.format_distribution.long_answer).toBeGreaterThan(0);
    const sum =
      pattern.format_distribution.mcq +
      pattern.format_distribution.short_answer +
      pattern.format_distribution.long_answer;
    expect(sum).toBe(100);
  });

  it('validates bypass_cache and fallback metadata in contracts and invokes AI over heuristic cache', async () => {
    expect(
      analyzePyqRequestSchema.safeParse({
        bypass_cache: true,
        model: 'mistral:latest',
        provider: 'ollama',
      }).success,
    ).toBe(true);

    const projectId = '00000000-0000-0000-0000-000000000099';
    const resourceId = '00000000-0000-0000-0000-000000000098';

    // Pre-populate a heuristic entry as GET /pyq-patterns would
    setCachedPyqPattern(
      resourceId,
      parsePyqHeuristically(sampleExamPaper, resourceId, 'CS842.pdf'),
      projectId,
      { model: 'mistral:latest', provider: 'ollama', source: 'heuristic' },
    );

    const generateMock = vi.fn().mockResolvedValue(
      JSON.stringify({
        bloom_distribution: {
          analyze: 30,
          apply: 20,
          create: 10,
          evaluate: 20,
          remember: 10,
          understand: 10,
        },
        detected_marks_total: 100,
        difficulty_distribution: { easy: 20, hard: 40, medium: 40 },
        format_distribution: { long_answer: 40, mcq: 0, short_answer: 60 },
        recurring_themes: ['Consensus', 'Scheduling'],
        sections: [
          {
            format: 'Short Answer',
            marks_per_question: 6,
            question_count: 10,
            title: 'Part A',
          },
        ],
        topic_distribution: { Consensus: 50, Scheduling: 50 },
        total_detected_questions: 12,
      }),
    );

    vi.spyOn(aiProviderModule, 'getAIProvider').mockReturnValue({
      generate: generateMock,
      name: 'ollama',
    } as never);

    const mockClient = {
      from: (table: string) => {
        if (table === 'resources') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  is: () => ({
                    maybeSingle: async () => ({
                      data: {
                        id: resourceId,
                        original_filename: 'CS842.pdf',
                        project_id: projectId,
                        resource_kind: 'PYQ',
                        status: 'READY',
                      },
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'resource_chunks') {
          return {
            select: () => ({
              eq: () => ({
                order: async () => ({
                  data: [
                    {
                      chunk_index: 0,
                      id: 'chunk-1',
                      page_number: 1,
                      text: sampleExamPaper,
                    },
                  ],
                  error: null,
                }),
              }),
            }),
          };
        }
        return {
          select: () => ({
            eq: () => ({
              order: () => ({
                limit: () => ({
                  maybeSingle: async () => ({ data: null, error: null }),
                }),
              }),
            }),
          }),
        };
      },
    };

    const result = await analyzePyqPattern({
      client: mockClient as never,
      model: 'mistral:latest',
      projectId,
      provider: 'ollama',
      resourceId,
    });

    expect(generateMock).toHaveBeenCalledTimes(1);
    expect(result.is_fallback).toBe(false);
    expect(result.model_used).toBe('mistral:latest');
    expect(result.format_distribution.mcq).toBe(0);

    // Subsequent AI call hits the AI cache without re-invoking generate
    await analyzePyqPattern({
      client: mockClient as never,
      model: 'mistral:latest',
      projectId,
      provider: 'ollama',
      resourceId,
    });
    expect(generateMock).toHaveBeenCalledTimes(1);

    // bypassCache: true forces a fresh AI call
    await analyzePyqPattern({
      bypassCache: true,
      client: mockClient as never,
      model: 'mistral:latest',
      projectId,
      provider: 'ollama',
      resourceId,
    });
    expect(generateMock).toHaveBeenCalledTimes(2);
  });

  it('returns explicit is_fallback metadata when AI provider fails', async () => {
    const projectId = '00000000-0000-0000-0000-000000000097';
    const resourceId = '00000000-0000-0000-0000-000000000096';

    vi.spyOn(aiProviderModule, 'getAIProvider').mockReturnValue({
      generate: vi.fn().mockRejectedValue(new Error('Ollama daemon offline')),
      name: 'ollama',
    } as never);

    const mockClient = {
      from: (table: string) => {
        if (table === 'resources') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  is: () => ({
                    maybeSingle: async () => ({
                      data: {
                        id: resourceId,
                        original_filename: 'Fallback.pdf',
                        project_id: projectId,
                        resource_kind: 'PYQ',
                        status: 'READY',
                      },
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          };
        }
        return {
          select: () => ({
            eq: () => ({
              order: async () => ({
                data: [
                  {
                    chunk_index: 0,
                    id: 'chunk-1',
                    page_number: 1,
                    text: sampleExamPaper,
                  },
                ],
                error: null,
              }),
            }),
          }),
        };
      },
    };

    const result = await analyzePyqPattern({
      client: mockClient as never,
      model: 'mistral:latest',
      projectId,
      provider: 'ollama',
      resourceId,
    });

    expect(result.is_fallback).toBe(true);
    expect(result.fallback_reason).toContain('Ollama daemon offline');
    expect(result.model_used).toBe('mistral:latest-heuristic-fallback');
    // Cached entry must NOT satisfy requireAi: true
    expect(
      getCachedPyqPattern(resourceId, projectId, {
        model: 'mistral:latest',
        provider: 'ollama',
        requireAi: true,
      }),
    ).toBeUndefined();
  });
});
