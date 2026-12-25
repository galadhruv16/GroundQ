import { describe, expect, it } from 'vitest';
import {
  applyCalculatorInput,
  evaluateMathExpression,
  evaluatePracticeAttempt,
  getCorrectOptionLetter,
  INITIAL_CALCULATOR_STATE,
  normalizeQuestionOptions,
} from '../src/features/practice/practice-utils';
import type { QuestionItem } from '../src/types/domain';

function pressKeys(keys: string[]) {
  return keys.reduce(
    (state, key) => applyCalculatorInput(state, key),
    INITIAL_CALCULATOR_STATE,
  );
}

describe('practice-utils safe arithmetic evaluator & calculator', () => {
  it('evaluates expressions with standard precedence, unary minus, power, and parentheses', () => {
    expect(evaluateMathExpression('7 + 5 * 2')).toBe(17);
    expect(evaluateMathExpression('(7 + 5) × 2')).toBe(24);
    expect(evaluateMathExpression('18 ÷ 3 - 2')).toBe(4);
    expect(evaluateMathExpression('2 ^ 3 ^ 2')).toBe(512);
    expect(evaluateMathExpression('-5 + 12')).toBe(7);
  });

  it('rejects division by zero and arbitrary code/identifiers safely', () => {
    expect(() => evaluateMathExpression('10 / 0')).toThrow(/Division by zero/);
    expect(() => evaluateMathExpression('window.alert(1)')).toThrow();
    expect(() => evaluateMathExpression('(2 + 3')).toThrow();
  });

  it('chains operations after equals (7+5= then +3= -> 15)', () => {
    const state = pressKeys(['7', '+', '5', '=', '+', '3', '=']);
    expect(state.display).toBe('15');
  });

  it('starts a fresh number when typing a digit after equals', () => {
    const state = pressKeys(['7', '+', '5', '=', '9']);
    expect(state.display).toBe('9');
  });

  it('handles positive and negative square roots safely', () => {
    const ok = pressKeys(['9', '√']);
    expect(ok.display).toBe('3');

    const negative = pressKeys(['-', '9', '√']);
    expect(negative.display).toBe('Error');
  });
});

describe('practice-utils option normalization & grading', () => {
  it('assigns deterministic option IDs shared between display and grading when backend omits IDs', () => {
    const question: QuestionItem = {
      current_version: {
        bloom_levels: { name: 'Apply', slug: 'apply' },
        question_options: [
          { is_correct: false, option_index: 1, option_text: 'Wrong' },
          { is_correct: true, option_index: 2, option_text: 'Right' },
        ],
        question_text: 'Test stem',
      },
      id: 'q-no-opt-ids',
      sort_order: 1,
      status: 'ACCEPTED',
    };

    const opts = normalizeQuestionOptions(question);
    expect(opts[0]!.id).toBe('opt-0');
    expect(opts[1]!.id).toBe('opt-1');

    const result = evaluatePracticeAttempt([question], {
      'q-no-opt-ids': opts[1]!.id,
    });
    expect(result.correctCount).toBe(1);
    expect(result.percent).toBe(100);
  });

  it('returns "—" instead of "@" when no option is marked correct', () => {
    const letter = getCorrectOptionLetter([
      { id: 'a', is_correct: false, option_text: 'A', sort_order: 0 },
      { id: 'b', is_correct: false, option_text: 'B', sort_order: 1 },
    ]);
    expect(letter).toBe('—');
  });

  it('excludes subjective items from auto-graded MCQ percentage and reports pendingSelfReviewCount', () => {
    const mcq: QuestionItem = {
      current_version: {
        bloom_levels: { name: 'Apply', slug: 'apply' },
        question_options: [
          { id: 'o1', is_correct: true, option_text: 'Correct' },
          { id: 'o2', is_correct: false, option_text: 'Wrong' },
        ],
        question_text: 'MCQ question',
        question_types: { name: 'MCQ', slug: 'MCQ' },
      },
      id: 'q-mcq',
      sort_order: 1,
      status: 'ACCEPTED',
    };
    const subjective: QuestionItem = {
      current_version: {
        bloom_levels: { name: 'Evaluate', slug: 'evaluate' },
        model_answer: 'Detailed rubric answer.',
        question_options: [],
        question_text: 'Explain deadlock prevention trade-offs.',
        question_types: { name: 'Short Answer', slug: 'SHORT_ANSWER' },
      },
      id: 'q-sa',
      sort_order: 2,
      status: 'ACCEPTED',
    };

    const mixed = evaluatePracticeAttempt([mcq, subjective], { 'q-mcq': 'o1' });
    expect(mixed.autoGradableCount).toBe(1);
    expect(mixed.pendingSelfReviewCount).toBe(1);
    expect(mixed.correctCount).toBe(1);
    expect(mixed.percent).toBe(100);
    expect(mixed.totalMarks).toBe(4);
    expect(mixed.gradeLabel).toBe('Exemplary / High Distinction');

    const subjectiveOnly = evaluatePracticeAttempt([subjective], {});
    expect(subjectiveOnly.autoGradableCount).toBe(0);
    expect(subjectiveOnly.pendingSelfReviewCount).toBe(1);
    expect(subjectiveOnly.gradeLabel).toBe('Pending Self-Review');
  });
});
