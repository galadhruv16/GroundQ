import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import {
  computeCosineSimilarity,
  evaluateBloomAndStyleAlignment,
  evaluateDistractorQuality,
  evaluateGrounding,
  evaluateSemanticDuplicate,
  validateQuestionCandidate,
  validateStructureAndMcq,
} from '../src/services/question-validator.js';

describe('question-validator multi-gate suite', () => {
  it('computes real grounding scores from chunk overlap and anchor matches', () => {
    const chunkText =
      'Banker algorithm checks whether a safe sequence of threads exists so every thread need can be satisfied using available and predecessor allocated resources.';

    const strong = evaluateGrounding({
      chunkText,
      citationAnchor: 'safe sequence of threads exists',
      explanation: 'Safe sequences prevent circular wait deadlocks.',
      stem: 'Why does Banker algorithm verify a safe sequence of threads before allocating resources?',
    });

    expect(strong.check_type).toBe('GROUNDING');
    expect(strong.result).toBe('PASS');
    expect(strong.score).not.toBeNull();
    expect(strong.score!).toBeGreaterThan(0.5);
    expect(strong.score!).not.toBe(0.994);

    const weak = evaluateGrounding({
      chunkText,
      citationAnchor: 'unrelated quantum entanglement theorem',
      stem: 'Explain how superconducting qubits achieve topological error correction.',
    });

    expect(weak.result).toBe('FAIL');
    expect(weak.score!).toBeLessThan(0.25);
  });

  it('validates MCQ option count, uniqueness, single correct key, and giveaway patterns', () => {
    const valid = validateStructureAndMcq({
      options: [
        { is_correct: false, option_text: 'FIFO paging' },
        { is_correct: true, option_text: 'Banker safe sequence check' },
        { is_correct: false, option_text: 'Round robin scheduling' },
        { is_correct: false, option_text: 'Spinlock busy wait' },
      ],
      questionType: 'MCQ',
      stem: 'Which mechanism ensures deadlock avoidance across multi-instance resource classes?',
    });

    expect(valid.structuralCheck.result).toBe('PASS');
    expect(valid.mcqCheck.result).toBe('PASS');

    const badMcq = validateStructureAndMcq({
      options: [
        { is_correct: true, option_text: 'Option A' },
        { is_correct: true, option_text: 'Option A' },
        { is_correct: false, option_text: 'All of the above' },
      ],
      questionType: 'MCQ',
      stem: 'Which option applies in Microsoft Word?',
    });

    expect(badMcq.structuralCheck.result).toBe('FAIL');
    expect(badMcq.mcqCheck.result).toBe('FAIL');
  });

  it('flags L1 recall collapse on high-order Bloom requests', () => {
    const recallCollapse = evaluateBloomAndStyleAlignment({
      questionType: 'MCQ',
      requestedBloom: 'analyze',
      requestedStyle: 'SCENARIO',
      stem: 'What is the definition of deadlock?',
    });
    expect(recallCollapse.bloomCheck.result).toBe('WARNING');
    expect(recallCollapse.styleCheck.result).toBe('WARNING');

    const trueAnalyze = evaluateBloomAndStyleAlignment({
      questionType: 'MCQ',
      requestedBloom: 'analyze',
      requestedStyle: 'SCENARIO',
      stem: 'Suppose two threads hold mutually exclusive locks. Analyze why introducing a total lock ordering prevents circular wait.',
    });
    expect(trueAnalyze.bloomCheck.result).toBe('PASS');
    expect(trueAnalyze.styleCheck.result).toBe('PASS');
  });

  it('detects semantic paraphrased duplicates via embedding cosine similarity even when lexical Jaccard is low', async () => {
    const mockEmbed = async (text: string): Promise<number[]> => {
      if (text.includes('Banker') || text.includes('resource safety')) {
        return [0.9, 0.4, 0.1, 0.0];
      }
      return [0.0, 0.1, 0.9, 0.4];
    };

    const simSame = computeCosineSimilarity(
      [0.9, 0.4, 0.1, 0.0],
      [0.9, 0.4, 0.1, 0.0],
    );
    expect(simSame).toBeCloseTo(1.0, 4);

    const dupResult = await evaluateSemanticDuplicate({
      candidateStem:
        'Describe how the resource safety algorithm checks thread allocations.',
      duplicatePolicy: 'PREVENT',
      embedFn: mockEmbed,
      priorItems: [
        {
          stem: 'How does Banker prevent circular blocking?',
          versionId: 'ver-123',
        },
      ],
      useEmbeddings: true,
    });

    expect(dupResult.method).toBe('embedding_cosine');
    expect(dupResult.decision).toBe('DUPLICATE');
    expect(dupResult.matchedVersionId).toBe('ver-123');
    expect(dupResult.check.result).toBe('FAIL');
  });

  it('computes full multi-gate candidate validation summary cleanly', async () => {
    const summary = await validateQuestionCandidate({
      chunkText:
        'Raft elects a leader via majority quorum votes and guarantees Log Matching across replicated entries.',
      citationAnchor: 'majority quorum votes',
      duplicatePolicy: 'PREVENT',
      explanation: 'Majority quorum ensures at most one leader per term.',
      options: [
        { is_correct: false, option_text: 'Single node vote' },
        { is_correct: true, option_text: 'Majority cluster quorum' },
        { is_correct: false, option_text: 'Round-robin token ring' },
        { is_correct: false, option_text: 'Static DNS lease' },
      ],
      priorItems: [],
      questionType: 'MCQ',
      requestedBloom: 'evaluate',
      requestedStyle: 'SCENARIO',
      stem: 'Given a 5-node Raft cluster experiencing a split, justify why a leader requires a majority cluster quorum to commit entries.',
      useEmbeddings: false,
    });

    expect(summary.overallResult).toBe('PASS');
    expect(summary.checks.map((c) => c.check_type)).toEqual([
      'GROUNDING',
      'BLOOM_ALIGNMENT',
      'STYLE_ALIGNMENT',
      'STRUCTURAL',
      'MCQ_VALIDITY',
      'DUPLICATE',
    ]);
  });

  it('evaluates MCQ distractor cosine band [0.35, 0.80] and downgrades PASS to WARNING when out of band', async () => {
    const keyVec = [1, 0];
    // cos([1,0], [0.6, 0.8]) = 0.60 (in band)
    const inBandVec = [0.6, 0.8];
    // cos([1,0], [0.95, 0.312]) ~= 0.95 (too close to key)
    const tooCloseVec = [0.95, Math.sqrt(1 - 0.95 * 0.95)];
    // cos([1,0], [0.1, 0.995]) ~= 0.10 (too unrelated)
    const tooFarVec = [0.1, Math.sqrt(1 - 0.1 * 0.1)];

    const inBandResult = await evaluateDistractorQuality({
      embedFn: async (text) => (text === 'KEY' ? keyVec : inBandVec),
      options: [
        { is_correct: true, option_text: 'KEY' },
        { is_correct: false, option_text: 'D1' },
        { is_correct: false, option_text: 'D2' },
        { is_correct: false, option_text: 'D3' },
      ],
      questionType: 'MCQ',
      useEmbeddings: true,
    });
    expect(inBandResult.result).toBe('PASS');
    expect(inBandResult.scores).toHaveLength(3);
    expect(inBandResult.scores.every((s) => s.in_band)).toBe(true);

    const outOfBandSummary = await validateQuestionCandidate({
      chunkText:
        'Raft elects a leader via majority quorum votes and guarantees Log Matching across replicated entries.',
      citationAnchor: 'majority quorum votes',
      duplicatePolicy: 'PREVENT',
      embedFn: async (text) => {
        if (text === 'Majority cluster quorum') return keyVec;
        if (text === 'Near-identical quorum phrase') return tooCloseVec;
        if (text === 'Totally unrelated cheese') return tooFarVec;
        return inBandVec;
      },
      explanation: 'Majority quorum ensures at most one leader per term.',
      options: [
        { is_correct: false, option_text: 'Near-identical quorum phrase' },
        { is_correct: true, option_text: 'Majority cluster quorum' },
        { is_correct: false, option_text: 'Totally unrelated cheese' },
        { is_correct: false, option_text: 'Balanced distractor phrase' },
      ],
      priorItems: [],
      questionType: 'MCQ',
      requestedBloom: 'evaluate',
      requestedStyle: 'SCENARIO',
      stem: 'Given a 5-node Raft cluster experiencing a split, justify why a leader requires a majority cluster quorum to commit entries.',
      useEmbeddings: true,
    });

    const mcqCheck = outOfBandSummary.checks.find(
      (c) => c.check_type === 'MCQ_VALIDITY',
    );
    expect(mcqCheck?.result).toBe('WARNING');
    expect(Array.isArray(mcqCheck?.evidence?.distractor_cosine_scores)).toBe(
      true,
    );
    expect(outOfBandSummary.overallResult).toBe('REVIEW');
  });
});

describe('protected question validation and version routes', () => {
  const dummyProjectId = '123e4567-e89b-12d3-a456-426614174000';
  const dummyQuestionId = '223e4567-e89b-12d3-a456-426614174000';

  it('rejects unauthenticated GET versions requests', async () => {
    const res = await request(createApp()).get(
      `/api/v1/projects/${dummyProjectId}/questions/${dummyQuestionId}/versions`,
    );
    expect(res.status).toBe(401);
  });

  it('rejects unauthenticated GET validation requests', async () => {
    const res = await request(createApp()).get(
      `/api/v1/projects/${dummyProjectId}/questions/${dummyQuestionId}/validation`,
    );
    expect(res.status).toBe(401);
  });

  it('rejects unauthenticated POST revalidate requests', async () => {
    const res = await request(createApp()).post(
      `/api/v1/projects/${dummyProjectId}/questions/${dummyQuestionId}/revalidate`,
    );
    expect(res.status).toBe(401);
  });
});
