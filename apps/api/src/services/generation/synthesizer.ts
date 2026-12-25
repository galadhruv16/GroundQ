import type { BlueprintConfiguration } from '@groundq/contracts';
import { getAIProvider } from '../../ai/providers/ai-provider.js';
import { env } from '../../config/env.js';
import {
  extractJsonPayload,
  safeParseJson,
  stripMarkdownCodeFence,
} from '../../lib/json-utils.js';
import { resolveDefaultModel } from '../../lib/route-helpers.js';
import type { StudyChunk } from './chunk-selector.js';
import { shuffleOptions, type PlanTarget } from './planner.js';

export interface SynthesizedOption {
  explanation?: string;
  is_correct: boolean;
  option_index: number;
  option_text: string;
}

export interface RawSynthesizedQuestion {
  citation_anchor?: string;
  evidence_quote?: string;
  explanation?: string;
  model_answer?: string;
  options?: SynthesizedOption[];
  question_type: string;
  rubric_criteria?: string[];
  stem: string;
}

export const BLOOM_GUIDANCE: Record<string, string> = {
  analyze:
    'Analyze (L4): break down mechanisms, contrast competing approaches, diagnose causes, or trace edge cases.',
  apply:
    'Apply (L3): calculate, solve, trace, execute, or implement a principle in a concrete new scenario.',
  create:
    'Create (L6): design, formulate, construct, or propose a novel architecture, proof, or protocol meeting constraints.',
  evaluate:
    'Evaluate (L5): critique, justify, assess, verify, or weigh trade-offs against explicit criteria.',
  remember:
    'Remember (L1): recall, identify, define, or state an exact concept, invariant, or terminology from the text.',
  understand:
    'Understand (L2): explain, summarize, interpret, classify, or distinguish concepts in your own words.',
};

export interface SynthesizeParams {
  attempt?: number;
  blueprint: Partial<BlueprintConfiguration> & {
    model_name?: string;
    model_provider?: 'gemini' | 'groq' | 'ollama';
    seed?: number;
    temperature?: number;
  };
  chunk?: StudyChunk;
  instructorGuidance?: string;
  maxExcerptChars?: number;
  priorStems?: string[];
  target: PlanTarget;
  topicName: string;
  validationFeedback?: string[];
}

/**
 * Normalizes raw LLM JSON into a structured candidate question.
 * Preserves already-valid single-correct MCQ flags without overwriting them via
 * loose model_answer matching, and does NOT fabricate Option A as correct when
 * none is marked.
 */
export function normalizeSynthesizedQuestion(
  raw: Record<string, unknown> | null,
  target: PlanTarget,
): RawSynthesizedQuestion | null {
  if (!raw || typeof raw !== 'object') return null;

  const stem = String(raw.stem || raw.question || raw.prompt || '').trim();
  if (stem.length < 8) return null;

  let options: SynthesizedOption[] | undefined;

  if (target.typeSlug === 'MCQ') {
    const rawOptions = raw.options || raw.choices || raw.alternatives;
    let optionList: Array<{
      explanation: string;
      isCorrect: boolean;
      text: string;
    }> = [];

    if (Array.isArray(rawOptions)) {
      optionList = rawOptions.map((opt, idx) => {
        if (typeof opt === 'string') {
          return { explanation: '', isCorrect: false, text: opt.trim() };
        }
        if (opt && typeof opt === 'object') {
          const optObj = opt as Record<string, unknown>;
          const text = String(
            optObj.option_text ||
              optObj.text ||
              optObj.choice ||
              optObj.label ||
              `Option ${idx + 1}`,
          ).trim();
          const rawCorrect =
            optObj.is_correct ?? optObj.isCorrect ?? optObj.correct;
          const isCorrect =
            typeof rawCorrect === 'string'
              ? rawCorrect.toLowerCase() === 'true'
              : Boolean(rawCorrect);
          const explanation = String(
            optObj.explanation || optObj.reason || '',
          ).trim();
          return { explanation, isCorrect, text };
        }
        return { explanation: '', isCorrect: false, text: `Option ${idx + 1}` };
      });
    } else if (rawOptions && typeof rawOptions === 'object') {
      const entries = Object.entries(rawOptions as Record<string, unknown>);
      optionList = entries.map(([key, val]) => {
        if (typeof val === 'string') {
          return { explanation: '', isCorrect: false, text: val.trim() };
        }
        if (val && typeof val === 'object') {
          const vObj = val as Record<string, unknown>;
          const text = String(
            vObj.option_text || vObj.text || vObj.choice || key,
          ).trim();
          const rawCorrect = vObj.is_correct ?? vObj.isCorrect ?? vObj.correct;
          const isCorrect =
            typeof rawCorrect === 'string'
              ? rawCorrect.toLowerCase() === 'true'
              : Boolean(rawCorrect);
          const explanation = String(vObj.explanation || '').trim();
          return { explanation, isCorrect, text };
        }
        return { explanation: '', isCorrect: false, text: String(val) };
      });
    }

    const validCorrectCount = optionList.filter((o) => o.isCorrect).length;
    const rootAnswer = String(
      raw.answer || raw.correct_answer || raw.model_answer || '',
    ).trim();

    // Only infer correct option from root answer if options do NOT already have a single valid correct flag
    if (validCorrectCount !== 1 && rootAnswer) {
      const matchIdx = rootAnswer.match(/^[A-Da-d]$/)
        ? rootAnswer.toUpperCase().charCodeAt(0) - 65
        : rootAnswer.match(/^\d+$/)
          ? parseInt(rootAnswer, 10)
          : -1;

      if (matchIdx >= 0 && matchIdx < optionList.length) {
        optionList.forEach((o, i) => {
          o.isCorrect = i === matchIdx;
        });
      } else {
        const rootLower = rootAnswer.toLowerCase();
        const found = optionList.findIndex(
          (o) =>
            o.text.toLowerCase() === rootLower ||
            (o.text.length >= 6 && rootLower.includes(o.text.toLowerCase())),
        );
        if (found >= 0) {
          optionList.forEach((o, i) => {
            o.isCorrect = i === found;
          });
        }
      }
    }

    if (optionList.length >= 2) {
      options = optionList.map((opt, idx) => ({
        explanation: opt.explanation,
        is_correct: opt.isCorrect,
        option_index: idx,
        option_text: opt.text,
      }));
    }
  }

  const model_answer =
    typeof raw.model_answer === 'string'
      ? raw.model_answer
      : typeof raw.answer === 'string'
        ? raw.answer
        : undefined;

  const explanation =
    typeof raw.explanation === 'string'
      ? raw.explanation
      : typeof raw.rationale === 'string'
        ? raw.rationale
        : undefined;

  const citation_anchor =
    typeof raw.citation_anchor === 'string'
      ? raw.citation_anchor
      : typeof raw.source_reference === 'string'
        ? raw.source_reference
        : undefined;

  const rubric_criteria = Array.isArray(raw.rubric_criteria)
    ? (raw.rubric_criteria as unknown[]).map(String)
    : undefined;

  return {
    citation_anchor,
    explanation,
    model_answer,
    options,
    question_type: target.typeSlug,
    rubric_criteria,
    stem,
  };
}

export async function synthesizeQuestionBatch(params: {
  batch: Array<{
    chunk?: StudyChunk;
    target: PlanTarget;
    topicName: string;
  }>;
  blueprint: BlueprintConfiguration & { seed?: number };
}): Promise<Map<number, RawSynthesizedQuestion>> {
  const { batch, blueprint } = params;
  const resultMap = new Map<number, RawSynthesizedQuestion>();
  if (batch.length === 0) return resultMap;

  const chosenProvider = blueprint.model_provider || 'ollama';
  const chosenModel = resolveDefaultModel(chosenProvider, blueprint.model_name);

  const promptSystem = `You are an expert assessment item designer creating curriculum-grounded university exam questions.
Generate distinct questions strictly adhering to the specified target specifications and excerpts.

CRITICAL RULES:
1. Return strictly valid JSON with no markdown backticks or markdown formatting.
2. Return a JSON object matching this schema:
{
  "questions": [
    {
      "sequence_number": <target sequence number>,
      "stem": "Detailed question stem...",
      "question_type": "MCQ" | "SHORT_ANSWER" | "LONG_ANSWER",
      "options": [
        { "option_index": 0, "option_text": "...", "is_correct": false, "explanation": "..." },
        { "option_index": 1, "option_text": "...", "is_correct": true, "explanation": "..." },
        { "option_index": 2, "option_text": "...", "is_correct": false, "explanation": "..." },
        { "option_index": 3, "option_text": "...", "is_correct": false, "explanation": "..." }
      ],
      "model_answer": "Comprehensive model answer...",
      "explanation": "Pedagogical rationale explaining the assessed concept...",
      "rubric_criteria": ["Criterion 1 (40%)", "Criterion 2 (40%)", "Criterion 3 (20%)"],
      "citation_anchor": "Brief source sentence or concept anchoring this question..."
    }
  ]
}
3. Ground each question conceptually in its provided source excerpt. The question must test authentic principles and relationships.
4. For MCQ questions: provide exactly 4 distinct options with plausible, educative distractors and exactly ONE marked correct (is_correct: true). CRITICAL: Naturally vary the position of the correct option (index 0, 1, 2, or 3) across questions (never always place it in the same position).
5. For SHORT_ANSWER and LONG_ANSWER questions: provide an exemplary model_answer and rubric_criteria.
6. NEVER use software brand names (Microsoft Word, Mozilla Firefox, etc.), generic headings, or author names.`;

  const targetDescriptions = batch
    .map((item) => {
      const cleanTopic = item.topicName
        .replace(/^(?:chapter|section|module|unit|\d+[.:])\s*/i, '')
        .replace(/^Module \d+[:\s-]*/i, '')
        .trim();
      const bloomRubric =
        BLOOM_GUIDANCE[item.target.bloomSlug.toLowerCase()] ??
        `Bloom ${item.target.bloomSlug.toUpperCase()}`;
      const excerpt = (item.chunk?.text ?? '').slice(0, 1000);
      return `[Target #${item.target.sequenceNumber}]
Topic: "${cleanTopic}"
Cognitive Level: ${bloomRubric}
Difficulty: ${item.target.difficultySlug}
Question Type: ${item.target.typeSlug}
Style: ${item.target.styleSlug}
Source Excerpt:
"${excerpt}"`;
    })
    .join('\n\n---\n\n');

  const promptUser = `${targetDescriptions}\n\nGenerate JSON containing the array of ${batch.length} questions:`;

  const aiProvider = getAIProvider(chosenProvider, chosenModel);
  const isLocal = chosenProvider === 'ollama';

  const timeoutMs =
    chosenProvider === 'gemini' || chosenProvider === 'groq' ? 35000 : 180000;
  const baseSeed = blueprint.seed ?? 42;
  const dynamicSeed =
    baseSeed + (batch[0]?.target.sequenceNumber ?? 1) * 37 + batch.length * 101;
  const rawOutput = await aiProvider.generate({
    format: 'json',
    model: chosenModel,
    prompt: `${promptSystem}\n\n${promptUser}`,
    seed: dynamicSeed,
    temperature: isLocal ? 0.2 : (blueprint.temperature ?? 0.15),
    timeoutMs,
  });

  const cleaned = stripMarkdownCodeFence(rawOutput);
  const parsed = safeParseJson(cleaned) as {
    questions?: Array<Record<string, unknown>>;
  } | null;

  if (parsed && Array.isArray(parsed.questions)) {
    for (let i = 0; i < parsed.questions.length; i++) {
      const rawItem = parsed.questions[i];
      if (!rawItem || typeof rawItem !== 'object') continue;
      const seq =
        typeof rawItem.sequence_number === 'number'
          ? rawItem.sequence_number
          : batch[i]?.target.sequenceNumber;
      const matchedEntry = batch.find((b) => b.target.sequenceNumber === seq);
      if (typeof seq !== 'number' || !matchedEntry) continue;

      const normalized = normalizeSynthesizedQuestion(
        rawItem,
        matchedEntry.target,
      );
      if (!normalized || normalized.stem.trim().length <= 10) continue;

      if (
        matchedEntry.target.typeSlug === 'MCQ' &&
        normalized.options &&
        normalized.options.length >= 2
      ) {
        const shuffled = shuffleOptions(normalized.options, seq).map(
          (opt, idx) => ({
            ...opt,
            option_index: idx,
          }),
        );
        normalized.options = shuffled;
      }

      resultMap.set(seq, normalized);
    }
  }

  return resultMap;
}

export async function synthesizeQuestionItem(
  params: SynthesizeParams,
): Promise<RawSynthesizedQuestion> {
  const { blueprint, chunk, target, topicName } = params;
  const chunkText = chunk?.text ?? '';

  const cleanTopic = topicName
    .replace(/^(?:chapter|section|module|unit|\d+[.:])\s*/i, '')
    .replace(/^Module \d+[:\s-]*/i, '')
    .trim();

  const guidanceNotice = params.instructorGuidance?.trim()
    ? `\n\nINSTRUCTOR PEDAGOGICAL GUIDANCE (CRITICAL DIRECTION):\n"${params.instructorGuidance.trim()}"\nYou must strictly incorporate this specific guidance into the question stem, distractors, and explanation.`
    : '';

  const feedbackNotice =
    params.validationFeedback && params.validationFeedback.length > 0
      ? `\n\nPREVIOUS ATTEMPT FAILED VALIDATION — FIX THESE ISSUES:\n${params.validationFeedback.map((f) => `- ${f}`).join('\n')}`
      : '';

  const bloomRubric =
    BLOOM_GUIDANCE[target.bloomSlug.toLowerCase()] ??
    `Bloom ${target.bloomSlug.toUpperCase()}`;

  const chosenProvider = blueprint.model_provider || 'ollama';
  const chosenModel = resolveDefaultModel(chosenProvider, blueprint.model_name);

  const aiProvider = getAIProvider(chosenProvider, chosenModel);
  const isLocal = chosenProvider === 'ollama';

  const timeoutMs = isLocal ? env.OLLAMA_TIMEOUT_MS : 25000;
  const maxTokens = isLocal ? 900 : undefined;

  const priorStemsNotice =
    params.priorStems && params.priorStems.length > 0
      ? `\n\nCRITICAL DEDUPLICATION RULE: The following questions ALREADY exist in this exam bank. You MUST create a question on a COMPLETELY DIFFERENT principle, concept, formula, or relationship. DO NOT repeat or rephrase any of these:\n` +
        params.priorStems
          .slice(isLocal ? -2 : -5)
          .map((s) => `- ${s.slice(0, isLocal ? 80 : 100)}`)
          .join('\n')
      : '';

  const isMcq = target.typeSlug.toUpperCase() === 'MCQ';

  const promptSystem = `You are an expert assessment item designer creating curriculum-grounded university exam questions.
Generate a single rigorous question strictly adhering to:
- Topic: "${cleanTopic}"
- Cognitive Level: ${bloomRubric}
- Difficulty: ${target.difficultySlug}
- Question Type: ${target.typeSlug}
- Style: ${target.styleSlug}${guidanceNotice}${feedbackNotice}

CRITICAL RULES:
1. Return strictly valid JSON with no markdown backticks or text outside the JSON object.
2. Ground the question conceptually in the provided source excerpt. The question must test authentic principles and relationships.
${
  isMcq
    ? `3. For MCQ questions:
   - Provide exactly 4 distinct options with plausible, educative distractors and exactly ONE marked correct (is_correct: true).
   - Naturally vary the position of the correct option (index 0, 1, 2, or 3) across questions.
   - Each option must have a detailed explanation describing why it is correct or what specific conceptual error makes it incorrect.
   - NEVER use document headings, software brand names (Microsoft Word, Mozilla Firefox, etc.), or author names as stems or options.`
    : `3. For ${target.typeSlug} questions:
   - Provide an exemplary, comprehensive model_answer demonstrating complete conceptual mastery.
   - Provide an array of rubric_criteria detailing point distribution (e.g. 40%, 40%, 20%).
   - Do NOT generate multiple choice options.`
}
4. Provide a citation_anchor representing the source fact or concept supporting the question.${priorStemsNotice}`;

  const charLimit = params.maxExcerptChars ?? (isLocal ? 1000 : 1500);
  const excerpt = chunkText.slice(0, charLimit);

  const jsonSchemaFormat = isMcq
    ? `{
  "stem": "Detailed question stem...",
  "question_type": "MCQ",
  "options": [
    { "option_index": 0, "option_text": "...", "is_correct": false, "explanation": "Why this distractor is incorrect..." },
    { "option_index": 1, "option_text": "...", "is_correct": false, "explanation": "Why this distractor is incorrect..." },
    { "option_index": 2, "option_text": "...", "is_correct": true, "explanation": "Why this option is correct based on the excerpt..." },
    { "option_index": 3, "option_text": "...", "is_correct": false, "explanation": "Why this distractor is incorrect..." }
  ],
  "explanation": "Pedagogical rationale explaining the assessed concept...",
  "citation_anchor": "Brief source sentence or concept anchoring this question..."
}`
    : `{
  "stem": "Detailed question stem...",
  "question_type": "${target.typeSlug}",
  "model_answer": "Comprehensive model answer...",
  "explanation": "Pedagogical rationale explaining the assessed concept...",
  "rubric_criteria": ["Criterion 1 (40%)", "Criterion 2 (40%)", "Criterion 3 (20%)"],
  "citation_anchor": "Brief source sentence or concept anchoring this question..."
}`;

  const promptUser = `Source Excerpt:
"${excerpt}"

Return JSON schema:
${jsonSchemaFormat} `;

  const baseSeed = blueprint.seed ?? 42;
  const dynamicSeed =
    baseSeed + target.sequenceNumber * 37 + (params.attempt ?? 1) * 101;
  const rawOutput = await aiProvider.generate({
    format: 'json',
    maxTokens,
    model: chosenModel,
    prompt: `${promptSystem}\n\n${promptUser}`,
    seed: dynamicSeed,
    temperature: isLocal
      ? (blueprint.temperature ?? 0.2)
      : (blueprint.temperature ?? 0.15),
    timeoutMs,
  });

  const cleaned = extractJsonPayload(rawOutput || '');
  const parsed = safeParseJson(cleaned);

  if (!parsed || !parsed.stem) {
    throw new Error(
      `AI generation returned malformed or unparseable JSON for topic "${cleanTopic}". Raw snippet: ${cleaned.slice(0, 140)}`,
    );
  }

  const normalized = normalizeSynthesizedQuestion(parsed, target);

  if (normalized && normalized.stem.length > 10) {
    if (
      target.typeSlug === 'MCQ' &&
      normalized.options &&
      normalized.options.length >= 2
    ) {
      normalized.options = shuffleOptions(
        normalized.options,
        target.sequenceNumber,
      ).map((opt, idx) => ({
        ...opt,
        option_index: idx,
      }));
    }
    return normalized;
  }

  throw new Error(
    `AI generation did not yield a valid schema-compliant question for topic "${cleanTopic}". Response: ${cleaned.slice(0, 120)}`,
  );
}
