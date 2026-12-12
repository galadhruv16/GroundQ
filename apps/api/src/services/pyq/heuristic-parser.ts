import type { PyqAnalysisPattern } from '@groundq/contracts';

// Precompiled Bloom taxonomy verb patterns hoisted to module scope
const BLOOM_VERB_REGEXES = {
  analyze:
    /\b(?:analyze|compare|contrast|derive|differentiate|investigate|examine)\b/gi,
  apply:
    /\b(?:calculate|compute|implement|solve|demonstrate|determine|apply)\b/gi,
  create:
    /\b(?:design|synthesize|formulate|construct|propose|create|develop)\b/gi,
  evaluate: /\b(?:evaluate|justify|critique|assess|verify|defend|appraise)\b/gi,
  remember: /\b(?:define|state|list|name|identify|recall|what is)\b/gi,
  understand:
    /\b(?:explain|describe|discuss|summarize|distinguish|classify|clarify)\b/gi,
} as const;

/**
 * Normalizes a numeric distribution using the Largest Remainder (Hamilton) method
 * so that all required keys from `defaults` are present, values stay in [0, 100],
 * and the sum ALWAYS equals exactly 100.
 */
export function normalizePercentages<T extends Record<string, number>>(
  dist: Partial<Record<string, number>>,
  defaults: T,
): T {
  const defaultKeys = Object.keys(defaults);
  const inputKeys = Object.keys(dist);
  const keys =
    defaultKeys.length > 0 && inputKeys.every((k) => k in defaults)
      ? defaultKeys
      : Array.from(new Set([...defaultKeys, ...inputKeys]));

  const sanitizedEntries = keys.map((key) => {
    const raw = dist[key];
    const value =
      typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, raw) : 0;
    return { key, value };
  });

  const sum = sanitizedEntries.reduce((acc, item) => acc + item.value, 0);
  if (sum <= 0) {
    return { ...defaults };
  }

  const exactItems = sanitizedEntries.map((item) => {
    const exact = (item.value / sum) * 100;
    const base = Math.floor(exact);
    return {
      base,
      key: item.key,
      remainder: exact - base,
    };
  });

  let allocated = exactItems.reduce((acc, item) => acc + item.base, 0);
  const remaining = 100 - allocated;

  const sortedByRemainder = [...exactItems].sort(
    (a, b) => b.remainder - a.remainder,
  );
  for (let i = 0; i < remaining && i < sortedByRemainder.length; i++) {
    sortedByRemainder[i]!.base += 1;
    allocated += 1;
  }

  const result: Record<string, number> = {};
  for (const item of exactItems) {
    result[item.key] = item.base;
  }

  return result as T;
}

function countPatternMatches(text: string, regex: RegExp): number {
  const matches = text.match(regex);
  return matches ? matches.length : 0;
}

/**
 * Deterministic heuristic rule-based analyzer for previous year question papers.
 * Evaluates question numbering, marks tags, Bloom action verbs, and format structures.
 */
export function parsePyqHeuristically(
  fullText: string,
  resourceId: string,
  resourceName: string,
): PyqAnalysisPattern {
  const lines = fullText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // 1. Detect question counts using numbering patterns
  const questionMatches =
    fullText.match(
      /(?:^|\n)\s*(?:Q(?:uestion)?\s*\.?\s*(\d+)|(\d+)[.)])\s+/gi,
    ) || [];
  const detectedCount = Math.max(questionMatches.length, 10);

  // 2. Detect marks allocations
  const headerTotalMatch = fullText.match(
    /(?:maximum|max\.?|total)\s*marks?\s*[:=-]?\s*(\d+)/i,
  );
  let totalMarks = headerTotalMatch
    ? parseInt(headerTotalMatch[1] || '0', 10)
    : 0;

  if (totalMarks === 0) {
    const markMatches = [
      ...fullText.matchAll(
        /(?:^|\n)[^\n]*?(?:\[|\()(\d+)\s*(?:m|marks?|pts?|points?)(?:\]|\))\s*$/gim,
      ),
    ];
    for (const m of markMatches) {
      const val = parseInt(m[1] || '0', 10);
      if (val > 0 && val <= 50) {
        totalMarks += val;
      }
    }
  }

  if (totalMarks === 0) {
    totalMarks = detectedCount * 4;
  }

  // 3. Detect Question Formats
  const mcqOptionMatches =
    fullText.match(/(?:^|\n)\s*(?:\([a-d]\)|[a-d]\))\s+[^\n]+/gi) || [];
  const estimatedMcqCount = Math.floor(mcqOptionMatches.length / 4);

  const perQuestionMarks = [
    ...fullText.matchAll(
      /(?:\[|\()(\d+)\s*(?:m|marks?|pts?|points?)(?:\]|\))/gi,
    ),
  ];
  let shortCount = 0;
  let longCount = 0;
  for (const m of perQuestionMarks) {
    const val = parseInt(m[1] || '0', 10);
    if (val >= 10 && val <= 50) longCount++;
    else if (val >= 2 && val < 10) shortCount++;
  }

  const rawFormat = {
    long_answer: Math.max(longCount, 2),
    mcq: Math.max(estimatedMcqCount, 4),
    short_answer: Math.max(shortCount, 4),
  };

  const formatDistribution = normalizePercentages(rawFormat, {
    long_answer: 20,
    mcq: 50,
    short_answer: 30,
  });

  // 4. Detect Bloom Taxonomy levels via precompiled verb patterns
  const rawBloom = {
    analyze: Math.max(
      countPatternMatches(fullText, BLOOM_VERB_REGEXES.analyze),
      3,
    ),
    apply: Math.max(countPatternMatches(fullText, BLOOM_VERB_REGEXES.apply), 3),
    create: Math.max(
      countPatternMatches(fullText, BLOOM_VERB_REGEXES.create),
      1,
    ),
    evaluate: Math.max(
      countPatternMatches(fullText, BLOOM_VERB_REGEXES.evaluate),
      1,
    ),
    remember: Math.max(
      countPatternMatches(fullText, BLOOM_VERB_REGEXES.remember),
      2,
    ),
    understand: Math.max(
      countPatternMatches(fullText, BLOOM_VERB_REGEXES.understand),
      2,
    ),
  };

  const bloomDistribution = normalizePercentages(rawBloom, {
    analyze: 30,
    apply: 25,
    create: 5,
    evaluate: 15,
    remember: 10,
    understand: 15,
  });

  // 5. Detect Difficulty Distribution (based on Bloom cognitive weights)
  const easyWeight =
    bloomDistribution.remember + bloomDistribution.understand * 0.5;
  const mediumWeight =
    bloomDistribution.apply +
    bloomDistribution.understand * 0.5 +
    bloomDistribution.analyze * 0.4;
  const hardWeight =
    bloomDistribution.analyze * 0.6 +
    bloomDistribution.evaluate +
    bloomDistribution.create;

  const difficultyDistribution = normalizePercentages(
    {
      easy: Math.round(easyWeight),
      hard: Math.round(hardWeight),
      medium: Math.round(mediumWeight),
    },
    { easy: 20, hard: 30, medium: 50 },
  );

  // 6. Detect Topic Frequency and Themes
  const themeCandidates = new Set<string>();
  for (const line of lines) {
    const lower = line.toLowerCase();
    if (
      line.length > 5 &&
      line.length < 80 &&
      /^[A-Z][A-Za-z0-9\s,&:-]+$/.test(line) &&
      !lower.includes('page') &&
      !lower.includes('university') &&
      !lower.includes('time') &&
      !lower.includes('marks') &&
      !lower.includes('question')
    ) {
      themeCandidates.add(line);
    }
  }

  const themesArray = Array.from(themeCandidates).slice(0, 5);
  if (themesArray.length === 0) {
    themesArray.push(
      'Core Theoretical Foundations',
      'System Architecture & Mechanisms',
      'Analytical Proofs & Computational Problem Solving',
    );
  }

  const rawTopics: Record<string, number> = {};
  for (const theme of themesArray) {
    rawTopics[theme] = 1;
  }
  const topicWeights = normalizePercentages(rawTopics, rawTopics);

  // 7. Structural Section Breakdown (Part A, Part B, Part C)
  const sectionHeaders = lines.filter((l) =>
    /^(?:part|section|module)\s+[a-z0-9]+/i.test(l),
  );
  const slicedHeaders = sectionHeaders.slice(0, 4);

  const sections =
    slicedHeaders.length > 0
      ? slicedHeaders.map((title, idx) => ({
          format:
            idx === 0
              ? 'MCQ / Objective'
              : idx === 1
                ? 'Short Answer'
                : 'Long Answer / Analytical',
          marks_per_question: idx === 0 ? 2 : idx === 1 ? 5 : 10,
          question_count: Math.round(detectedCount / slicedHeaders.length),
          title,
        }))
      : [
          {
            format: 'Objective & Short Recall',
            marks_per_question: 2,
            question_count: Math.round(detectedCount * 0.4),
            title: 'Section I: Foundational Concepts',
          },
          {
            format: 'Analytical & Problem Solving',
            marks_per_question: 6,
            question_count: Math.round(detectedCount * 0.4),
            title: 'Section II: Applied Analysis',
          },
          {
            format: 'Comprehensive Design & Proofs',
            marks_per_question: 12,
            question_count: Math.round(detectedCount * 0.2),
            title: 'Section III: Synthesis & Design',
          },
        ];

  return {
    analyzed_at: new Date().toISOString(),
    bloom_distribution: bloomDistribution,
    detected_marks_total: Math.max(totalMarks, 50),
    difficulty_distribution: difficultyDistribution,
    format_distribution: formatDistribution,
    recurring_themes: themesArray,
    resource_id: resourceId,
    resource_name: resourceName,
    sections,
    topic_distribution: topicWeights,
    total_detected_questions: detectedCount,
  };
}
