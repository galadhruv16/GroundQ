import type { QuestionItem, QuestionOption } from '../../types/domain';

export interface NormalizedQuestionOption {
  explanation?: string | null;
  id: string;
  is_correct: boolean;
  option_text: string;
  sort_order: number;
}

/**
 * Normalizes question options from either `question_options` or `options`
 * into a deterministic, sorted list with guaranteed stable IDs.
 * Shared across option rendering, live verification, and post-submit grading.
 */
export function normalizeQuestionOptions(
  question?: QuestionItem | null,
): NormalizedQuestionOption[] {
  if (!question?.current_version) return [];
  const rawOptions: QuestionOption[] =
    question.current_version.question_options ??
    question.current_version.options ??
    [];

  return rawOptions
    .map((opt, idx) => ({
      explanation: opt.explanation ?? null,
      id: opt.id || `opt-${idx}`,
      is_correct: Boolean(opt.is_correct),
      option_text: opt.option_text,
      sort_order: opt.sort_order ?? opt.option_index ?? idx,
    }))
    .sort((a, b) => a.sort_order - b.sort_order);
}

/**
 * Returns the letter label (A, B, C...) of the first correct option,
 * or '—' if no option is flagged as correct (never '@').
 */
export function getCorrectOptionLetter(
  options: NormalizedQuestionOption[],
): string {
  const idx = options.findIndex((o) => o.is_correct);
  return idx >= 0 ? String.fromCharCode(65 + idx) : '—';
}

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}

export function formatSavedTimestamp(timestamp: number): string {
  try {
    return new Date(timestamp).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return 'Just now';
  }
}

export interface PracticeEvaluation {
  autoGradableCount: number;
  bloomStats: Array<{ correct: number; name: string; total: number }>;
  correctCount: number;
  earnedMarks: number;
  gradeLabel: string;
  pendingSelfReviewCount: number;
  percent: number;
  totalCount: number;
  totalMarks: number;
}

export function evaluatePracticeAttempt(
  questions: QuestionItem[],
  selectedAnswers: Record<string, string>,
): PracticeEvaluation {
  let correctCount = 0;
  let earnedMarks = 0;
  let totalMarks = 0;
  let autoGradableCount = 0;
  let pendingSelfReviewCount = 0;

  const bloomStats: Record<
    string,
    { correct: number; name: string; total: number }
  > = {};

  for (const q of questions) {
    const opts = normalizeQuestionOptions(q);
    if (opts.length === 0) {
      pendingSelfReviewCount += 1;
      continue;
    }

    autoGradableCount += 1;
    const qMarks = 4;
    totalMarks += qMarks;

    const correctOpt = opts.find((o) => o.is_correct);
    const studentAnsId = selectedAnswers[q.id];
    const isCorrect = Boolean(correctOpt && studentAnsId === correctOpt.id);

    if (isCorrect) {
      correctCount += 1;
      earnedMarks += qMarks;
    }

    const bloomName = q.current_version?.bloom_levels?.name || 'Cognitive';
    if (!bloomStats[bloomName]) {
      bloomStats[bloomName] = { correct: 0, name: bloomName, total: 0 };
    }
    bloomStats[bloomName].total += 1;
    if (isCorrect) {
      bloomStats[bloomName].correct += 1;
    }
  }

  const percent =
    totalMarks > 0 ? Math.round((earnedMarks / totalMarks) * 100) : 0;

  let gradeLabel = 'Needs Review';
  if (autoGradableCount === 0) {
    gradeLabel = 'Pending Self-Review';
  } else if (percent >= 90) {
    gradeLabel = 'Exemplary / High Distinction';
  } else if (percent >= 80) {
    gradeLabel = 'Distinction / Grade A';
  } else if (percent >= 70) {
    gradeLabel = 'Proficient / Grade B';
  } else if (percent >= 60) {
    gradeLabel = 'Pass / Grade C';
  }

  return {
    autoGradableCount,
    bloomStats: Object.values(bloomStats),
    correctCount,
    earnedMarks,
    gradeLabel,
    pendingSelfReviewCount,
    percent,
    totalCount: questions.length,
    totalMarks,
  };
}

// ============================================================================
// Safe Recursive-Descent Arithmetic Expression Evaluator (CSP-safe, no eval)
// ============================================================================

type Token =
  | { type: 'number'; value: number }
  | { type: 'op'; value: '^' | '*' | '/' | '+' | '-' }
  | { type: 'lparen' }
  | { type: 'rparen' };

function tokenizeMathExpression(raw: string): Token[] {
  const normalized = raw
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/\s+/g, '');

  if (!normalized) {
    throw new Error('Empty expression');
  }

  const tokens: Token[] = [];
  let i = 0;

  while (i < normalized.length) {
    const ch = normalized[i]!;

    if ((ch >= '0' && ch <= '9') || ch === '.') {
      const start = i;
      let dotCount = 0;
      while (i < normalized.length) {
        const c = normalized[i]!;
        if (c >= '0' && c <= '9') {
          i += 1;
        } else if (c === '.') {
          dotCount += 1;
          if (dotCount > 1) throw new Error('Invalid number');
          i += 1;
        } else {
          break;
        }
      }
      const numStr = normalized.slice(start, i);
      if (numStr === '.') throw new Error('Invalid number');
      const value = Number(numStr);
      if (!Number.isFinite(value)) throw new Error('Invalid number');
      tokens.push({ type: 'number', value });
    } else if (
      ch === '+' ||
      ch === '-' ||
      ch === '*' ||
      ch === '/' ||
      ch === '^'
    ) {
      tokens.push({ type: 'op', value: ch });
      i += 1;
    } else if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i += 1;
    } else if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i += 1;
    } else {
      throw new Error(`Unexpected character: ${ch}`);
    }
  }

  return tokens;
}

/**
 * Evaluates a standard arithmetic expression supporting +, -, *, /, ^,
 * unary +/-, and nested parentheses without using eval() or Function().
 */
export function evaluateMathExpression(raw: string): number {
  const tokens = tokenizeMathExpression(raw);
  let pos = 0;

  function peek(): Token | undefined {
    return tokens[pos];
  }

  function consume(): Token {
    const tok = tokens[pos];
    if (!tok) throw new Error('Unexpected end of expression');
    pos += 1;
    return tok;
  }

  function parseExpression(): number {
    let left = parseTerm();
    while (true) {
      const tok = peek();
      if (tok?.type === 'op' && (tok.value === '+' || tok.value === '-')) {
        consume();
        const right = parseTerm();
        left = tok.value === '+' ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePower();
    while (true) {
      const tok = peek();
      if (tok?.type === 'op' && (tok.value === '*' || tok.value === '/')) {
        consume();
        const right = parsePower();
        if (tok.value === '/') {
          if (right === 0) throw new Error('Division by zero');
          left = left / right;
        } else {
          left = left * right;
        }
      } else {
        break;
      }
    }
    return left;
  }

  function parsePower(): number {
    const base = parseUnary();
    const tok = peek();
    if (tok?.type === 'op' && tok.value === '^') {
      consume();
      const exponent = parsePower();
      return Math.pow(base, exponent);
    }
    return base;
  }

  function parseUnary(): number {
    const tok = peek();
    if (tok?.type === 'op' && (tok.value === '+' || tok.value === '-')) {
      consume();
      const val = parseUnary();
      return tok.value === '-' ? -val : val;
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    const tok = peek();
    if (!tok) throw new Error('Unexpected end of expression');

    if (tok.type === 'number') {
      consume();
      return tok.value;
    }

    if (tok.type === 'lparen') {
      consume();
      const val = parseExpression();
      const close = peek();
      if (close?.type !== 'rparen') {
        throw new Error('Missing closing parenthesis');
      }
      consume();
      return val;
    }

    throw new Error('Unexpected token');
  }

  const result = parseExpression();
  if (pos !== tokens.length || !Number.isFinite(result)) {
    throw new Error('Invalid expression');
  }
  return result;
}

function formatNumericResult(value: number): string {
  if (!Number.isFinite(value)) return 'Error';
  if (Object.is(value, -0)) return '0';
  return String(Number(value.toPrecision(12)));
}

export interface CalculatorState {
  display: string;
  expression: string;
  justEvaluated: boolean;
}

export const INITIAL_CALCULATOR_STATE: CalculatorState = {
  display: '0',
  expression: '',
  justEvaluated: false,
};

const BINARY_OPERATORS = new Set(['+', '-', '×', '÷', '^', '*', '/']);

/**
 * Pure calculator state transition supporting post-equals chaining
 * (e.g. `7+5=` -> `12`, then `+3=` -> `15`) and safe negative sqrt handling.
 */
export function applyCalculatorInput(
  state: CalculatorState,
  char: string,
): CalculatorState {
  if (char === 'C') {
    return INITIAL_CALCULATOR_STATE;
  }

  if (char === '=') {
    const exprToEval = state.expression || state.display;
    try {
      const value = evaluateMathExpression(exprToEval);
      return {
        display: formatNumericResult(value),
        expression: '',
        justEvaluated: true,
      };
    } catch {
      return {
        display: 'Error',
        expression: '',
        justEvaluated: true,
      };
    }
  }

  if (char === '√') {
    try {
      const target = state.expression || state.display;
      const val = evaluateMathExpression(target);
      if (!Number.isFinite(val) || val < 0) {
        return {
          display: 'Error',
          expression: '',
          justEvaluated: true,
        };
      }
      return {
        display: formatNumericResult(Math.sqrt(val)),
        expression: '',
        justEvaluated: true,
      };
    } catch {
      return {
        display: 'Error',
        expression: '',
        justEvaluated: true,
      };
    }
  }

  if (BINARY_OPERATORS.has(char)) {
    if (state.display === 'Error') {
      return INITIAL_CALCULATOR_STATE;
    }
    if (state.justEvaluated) {
      const nextExpr = `${state.display}${char}`;
      return {
        display: nextExpr,
        expression: nextExpr,
        justEvaluated: false,
      };
    }
    const base = state.expression || state.display;
    const nextExpr = `${base}${char}`;
    return {
      display: nextExpr,
      expression: nextExpr,
      justEvaluated: false,
    };
  }

  // Digits, decimal point, or parentheses
  if (state.justEvaluated || state.display === 'Error') {
    const startVal = char === '.' ? '0.' : char;
    return {
      display: startVal,
      expression: startVal,
      justEvaluated: false,
    };
  }

  if (state.display === '0' && state.expression === '') {
    const startVal = char === '.' ? '0.' : char;
    return {
      display: startVal,
      expression: startVal,
      justEvaluated: false,
    };
  }

  const nextDisplay = `${state.display}${char}`;
  const nextExpr = `${state.expression || state.display}${char}`;
  return {
    display: nextDisplay,
    expression: nextExpr,
    justEvaluated: false,
  };
}
