import { describe, expect, it } from 'vitest';
import {
  buildAssessmentJson,
  buildQtiXml,
  buildWordHtml,
  getDefaultMarks,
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
});
