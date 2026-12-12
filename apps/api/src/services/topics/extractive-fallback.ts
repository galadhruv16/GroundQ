import {
  DISALLOWED_BRANDS,
  STOPWORDS,
  isContentChunk,
} from '../../lib/text-constants.js';

export interface InferredSubtopic {
  description?: string;
  name: string;
}

export interface InferredModule {
  description?: string;
  name: string;
  subtopics: InferredSubtopic[];
}

export interface InferenceChunk {
  chunk_index: number;
  id: string;
  page_number: number | null;
  text: string;
}

function cleanTextString(str: string): string {
  return str
    .replace(
      /[\u2300-\u23FF\u25A0-\u25FF\u2600-\u26FF\u2700-\u27BF\uF000-\uFFFF]/g,
      ' ',
    )
    .replace(/^[•\-*–—\s\d.:)]+/, '')
    .replace(/[.;,:\s]+$/, '')
    .trim();
}

function isValidTitle(str: string): boolean {
  if (!str) return false;
  const clean = cleanTextString(str);
  if (clean.length < 4 || clean.length > 55) return false;
  if (DISALLOWED_BRANDS.has(clean.toLowerCase())) return false;
  if (/[()=/{}[\];<>\\`"']/.test(clean)) return false;
  if (/\.{2,}|…/.test(clean)) return false;
  if (/^(?:please|try again|note:|warning:|key points)/i.test(clean)) {
    return false;
  }
  const words = clean.split(/\s+/);
  if (words.length > 7) return false;
  if (!/^[A-Z]/.test(clean)) return false;
  return true;
}

/**
 * Intelligent domain extractor that derives authentic curriculum modules and subtopics
 * directly from document section headings and capitalized domain phrases.
 * Dynamically scales module count according to actual document structure and length.
 */
export function extractIntelligentModules(
  chunks: InferenceChunk[],
): InferredModule[] {
  if (!chunks || chunks.length === 0) return [];

  const contentChunks = chunks.filter((c) => isContentChunk(c.text, 80));
  const activeChunks = contentChunks.length > 0 ? contentChunks : chunks;

  const detectedHeadings: Array<{ chunkId: string; heading: string }> = [];
  const headingRegex =
    /(?:^|\n)(?:#{1,3}\s+|(?:\d+\.?\s+)?\b(?:chapter|unit|section|part|module)\b\s*[:\s\d.]*)\s*([^\n\r.]+)/gi;

  for (const c of activeChunks) {
    for (const m of c.text.matchAll(headingRegex)) {
      const raw = (m[1] ?? '').trim();
      const clean = cleanTextString(
        raw.replace(/^(?:chapter|unit|section|part|module|\d+[.:])\s*/i, ''),
      );
      if (isValidTitle(clean) && !STOPWORDS.has(clean.toLowerCase())) {
        detectedHeadings.push({ chunkId: c.id, heading: clean });
      }
    }
  }

  const uniqueHeadings: Array<{ chunkId: string; heading: string }> = [];
  const seenHeadings = new Set<string>();
  for (const item of detectedHeadings) {
    const lower = item.heading.toLowerCase();
    if (!seenHeadings.has(lower)) {
      seenHeadings.add(lower);
      uniqueHeadings.push(item);
    }
  }

  const globalUsedSubtopics = new Set<string>();

  const extractSubtopicsForSlice = (
    sliceChunks: InferenceChunk[],
    moduleTitle: string,
  ): InferredSubtopic[] => {
    const subtopics: InferredSubtopic[] = [];
    const lowerTitle = moduleTitle.toLowerCase();
    const sliceText = sliceChunks.map((c) => c.text).join('\n\n');

    const bulletMatches = sliceText.matchAll(/(?:^|\n)\s*[-*•]\s+([^\n\r.]+)/g);
    for (const m of bulletMatches) {
      const raw = (m[1] ?? '').trim();
      const clean = cleanTextString(raw.split(/[:–—]/)[0] || raw);
      if (isValidTitle(clean)) {
        const lower = clean.toLowerCase();
        if (!globalUsedSubtopics.has(lower) && !lowerTitle.includes(lower)) {
          globalUsedSubtopics.add(lower);
          subtopics.push({
            description: `Core principles and practical implementation of ${clean}.`,
            name: clean,
          });
          if (subtopics.length >= 3) break;
        }
      }
    }

    if (subtopics.length < 3) {
      const capMatches = sliceText.matchAll(
        /\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3})\b/g,
      );
      for (const m of capMatches) {
        const phrase = cleanTextString(m[1] ?? '');
        if (isValidTitle(phrase)) {
          const lower = phrase.toLowerCase();
          if (
            !globalUsedSubtopics.has(lower) &&
            !lowerTitle.includes(lower) &&
            !STOPWORDS.has(lower)
          ) {
            globalUsedSubtopics.add(lower);
            subtopics.push({
              description: `Detailed analysis and architectural rules covering ${phrase}.`,
              name: phrase,
            });
            if (subtopics.length >= 3) break;
          }
        }
      }
    }

    if (subtopics.length === 0) {
      subtopics.push(
        {
          description: `Core conceptual definitions, architecture, and principles of ${moduleTitle}.`,
          name: `${moduleTitle} Foundations`,
        },
        {
          description: `Key algorithmic operations, best practices, and procedures in ${moduleTitle}.`,
          name: `${moduleTitle} Applied Operations`,
        },
      );
    }

    return subtopics;
  };

  const modules: InferredModule[] = [];

  if (uniqueHeadings.length >= 2) {
    const maxModules = Math.min(
      uniqueHeadings.length,
      activeChunks.length > 100 ? 10 : activeChunks.length > 40 ? 8 : 6,
    );
    const step = (uniqueHeadings.length - 1) / Math.max(1, maxModules - 1);
    for (let i = 0; i < maxModules; i++) {
      const headingIdx = Math.round(i * step);
      const item = uniqueHeadings[headingIdx]!;
      const relevantChunks = activeChunks.filter(
        (c) =>
          c.id === item.chunkId ||
          c.text.toLowerCase().includes(item.heading.toLowerCase()),
      );
      const slice = relevantChunks.length > 0 ? relevantChunks : activeChunks;
      const subtopics = extractSubtopicsForSlice(slice, item.heading);
      modules.push({
        description: `Comprehensive curriculum module covering ${item.heading}.`,
        name: item.heading,
        subtopics,
      });
    }
  } else {
    const numModules = Math.min(
      6,
      Math.max(1, Math.ceil(activeChunks.length / 3)),
    );
    const chunkSize = Math.max(1, Math.ceil(activeChunks.length / numModules));
    for (let i = 0; i < numModules; i++) {
      const slice = activeChunks.slice(i * chunkSize, (i + 1) * chunkSize);
      if (slice.length === 0) continue;
      const sliceText = slice.map((c) => c.text).join('\n\n');

      let sliceTitle = `Module ${i + 1}`;
      const capMatches = sliceText.matchAll(
        /\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+)+)\b/g,
      );
      for (const m of capMatches) {
        const candidate = cleanTextString(m[1] ?? '');
        if (
          isValidTitle(candidate) &&
          !seenHeadings.has(candidate.toLowerCase())
        ) {
          seenHeadings.add(candidate.toLowerCase());
          sliceTitle = candidate;
          break;
        }
      }
      const subtopics = extractSubtopicsForSlice(slice, sliceTitle);
      modules.push({
        description: `Curriculum module focused on ${sliceTitle} and associated principles.`,
        name: sliceTitle,
        subtopics,
      });
    }
  }

  return modules;
}
