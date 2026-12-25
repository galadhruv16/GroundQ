import { describe, expect, it } from 'vitest';
import {
  buildAssessmentJson,
  buildQtiXml,
  buildWordHtml,
  getDefaultMarks,
  shuffleVariantBOptions,
  type ExportMetadata,
} from '../src/features/export/export-serializers';
import type { QuestionItem } from '../src/types/domain';

const sampleMetadata: ExportMetadata = {
  assessmentTitle: 'Midterm Exam',
  courseCode: 'CS-101',
  department: 'Computer Science',
  durationMins: 90,
  examDate: 'Oct 24, 2026',
  includeBloom: true,
  includeGrounding: true,
  proctorGuidelines: 'Closed book.',
  projectId: 'proj-1',
  shuffleVariantB: false,
  totalMarks: 12,
};

const lowercaseMcq: QuestionItem = {
  current_version: {
    bloom_levels: { name: 'Analyze', slug: 'analyze' },
    difficulty_levels: { name: 'Medium', slug: 'medium' },
    explanation: 'Option B holds by definition.',
    question_options: [
      { id: 'o1', is_correct: false, option_text: 'False A' },
      { id: 'o2', is_correct: true, option_text: 'True B' },
    ],
    question_source_refs: [
      {
        chunk_id: 'chk-42',
        resource_chunks: {
          page_number: 12,
          resources: { original_filename: 'syllabus.pdf' },
        },
      },
    ],
    question_text: 'Which statement holds?',
    question_types: { name: 'Multiple Choice', slug: 'mcq' },
  },
  id: 'q1',
  sort_order: 1,
  status: 'ACCEPTED',
};

describe('export-serializers', () => {
  it('computes consistent default marks across MCQ, SHORT, LONG, and SCENARIO', () => {
    expect(getDefaultMarks('mcq')).toBe(4);
    expect(getDefaultMarks('SHORT_ANSWER')).toBe(5);
    expect(getDefaultMarks('long_answer')).toBe(8);
    expect(getDefaultMarks('SCENARIO')).toBe(8);
  });

  it('handles lowercase mcq slug in QTI XML and omits resprocessing when no option is correct', () => {
    const unscoredMcq: QuestionItem = {
      ...lowercaseMcq,
      current_version: {
        ...lowercaseMcq.current_version!,
        question_options: [
          { id: 'u1', is_correct: false, option_text: 'Option A' },
          { id: 'u2', is_correct: false, option_text: 'Option B' },
        ],
      },
      id: 'q-unscored',
    };

    const xml = buildQtiXml({
      includedQuestions: [lowercaseMcq, unscoredMcq],
      metadata: sampleMetadata,
      questionMarks: { 'q-unscored': 4, q1: 4 },
    });

    // Lowercase 'mcq' must render as response_lid with opt_0_1 correct
    expect(xml).toContain('<response_lid ident="resp_0"');
    expect(xml).toContain('opt_0_1');

    // Unscored MCQ must NOT silently mark opt_1_0 (Option A) correct
    expect(xml).toContain('<response_lid ident="resp_1"');
    expect(xml).not.toContain('opt_1_0</varequal>');
  });

  it('respects includeGrounding and includeBloom in Word HTML export', () => {
    const withBoth = buildWordHtml({
      includedQuestions: [lowercaseMcq],
      metadata: {
        ...sampleMetadata,
        includeBloom: true,
        includeGrounding: true,
      },
      questionMarks: { q1: 4 },
      sections: {
        sectionA: [lowercaseMcq],
        sectionAMarks: 4,
        sectionB: [],
        sectionBMarks: 0,
      },
      viewMode: 'answer-key',
    });
    expect(withBoth).toContain('Bloom: Analyze');
    expect(withBoth).toContain('syllabus.pdf');

    const withNeither = buildWordHtml({
      includedQuestions: [lowercaseMcq],
      metadata: {
        ...sampleMetadata,
        includeBloom: false,
        includeGrounding: false,
        shuffleVariantB: true,
      },
      questionMarks: { q1: 4 },
      sections: {
        sectionA: [lowercaseMcq],
        sectionAMarks: 4,
        sectionB: [],
        sectionBMarks: 0,
      },
      viewMode: 'answer-key',
    });
    expect(withNeither).toContain('Exam Booklet B');
    expect(withNeither).not.toContain('Bloom: Analyze');
    expect(withNeither).not.toContain('syllabus.pdf');
  });

  it('builds structured JSON payload respecting grounding toggle', () => {
    const raw = buildAssessmentJson({
      includedQuestions: [lowercaseMcq],
      metadata: { ...sampleMetadata, includeGrounding: false },
      questionMarks: { q1: 6 },
    });
    const parsed = JSON.parse(raw) as {
      questions: Array<{ grounding: unknown; marks: number }>;
    };
    expect(parsed.questions[0]?.marks).toBe(6);
    expect(parsed.questions[0]?.grounding).toBeNull();
  });

  it('orders Word answer-key strictly as Section A + Section B on interleaved inputs', () => {
    const shortQ = (id: string, text: string): QuestionItem => ({
      current_version: {
        question_text: text,
        question_types: { name: 'Short Answer', slug: 'SHORT_ANSWER' },
      },
      id,
      sort_order: 1,
      status: 'ACCEPTED',
    });
    const mcqQ = (id: string, text: string): QuestionItem => ({
      current_version: {
        question_options: [
          { id: `${id}-a`, is_correct: false, option_text: 'Wrong' },
          { id: `${id}-b`, is_correct: true, option_text: 'Right' },
        ],
        question_text: text,
        question_types: { name: 'Multiple Choice', slug: 'MCQ' },
      },
      id,
      sort_order: 2,
      status: 'ACCEPTED',
    });

    const sa1 = shortQ('sa1', 'Short Answer Alpha');
    const m1 = mcqQ('m1', 'MCQ First');
    const sa2 = shortQ('sa2', 'Short Answer Beta');
    const m2 = mcqQ('m2', 'MCQ Second');

    const html = buildWordHtml({
      includedQuestions: [sa1, m1, sa2, m2], // raw interleaved order
      metadata: sampleMetadata,
      questionMarks: {},
      sections: {
        sectionA: [m1, m2],
        sectionAMarks: 8,
        sectionB: [sa1, sa2],
        sectionBMarks: 10,
      },
      viewMode: 'answer-key',
    });

    const idxM1 = html.indexOf('MCQ First');
    const idxM2 = html.indexOf('MCQ Second');
    const idxSA1 = html.indexOf('Short Answer Alpha');
    const idxSA2 = html.indexOf('Short Answer Beta');
    expect(idxM1).toBeGreaterThan(-1);
    expect(idxM1).toBeLessThan(idxM2);
    expect(idxM2).toBeLessThan(idxSA1);
    expect(idxSA1).toBeLessThan(idxSA2);
  });

  it('deterministically shuffles Variant B MCQ options while preserving is_correct text', () => {
    const options = [
      { id: '1', is_correct: false, option_text: 'Alpha' },
      { id: '2', is_correct: true, option_text: 'Beta (Correct)' },
      { id: '3', is_correct: false, option_text: 'Gamma' },
      { id: '4', is_correct: false, option_text: 'Delta' },
    ];
    const run1 = shuffleVariantBOptions(options, 'q-variant-seed-99');
    const run2 = shuffleVariantBOptions(options, 'q-variant-seed-99');
    expect(run1).toEqual(run2);
    expect(run1.find((o) => o.is_correct)?.option_text).toBe('Beta (Correct)');
    // Verify original array is not mutated
    expect(options[0]?.option_text).toBe('Alpha');
    expect(run1.map((o) => o.id).sort()).toEqual(['1', '2', '3', '4']);
  });
});
