import { getAIProvider } from '../ai/providers/ai-provider.js';
import { env } from '../config/env.js';
import { safeParseJson, stripMarkdownCodeFence } from '../lib/json-utils.js';
import { resolveDefaultModel } from '../lib/route-helpers.js';
import {
  DISALLOWED_BRANDS,
  STOPWORDS,
  isContentChunk,
} from '../lib/text-constants.js';
import {
  extractIntelligentModules,
  type InferenceChunk,
  type InferredModule,
  type InferredSubtopic,
} from './topics/extractive-fallback.js';
import {
  persistInferredTopics,
  type InferenceResult,
} from './topics/persistence.js';

export {
  STOPWORDS,
  extractIntelligentModules,
  persistInferredTopics,
  type InferenceChunk,
  type InferenceResult,
  type InferredModule,
  type InferredSubtopic,
};

/**
 * Extracts candidate 2-level topic hierarchy from indexed text chunks using Dual-Engine AI.
 */
export async function inferTopicsFromChunks(
  chunks: InferenceChunk[],
  model?: string,
  timeoutMs?: number,
  provider?: 'gemini' | 'ollama' | 'groq',
): Promise<InferenceResult> {
  const chosenProvider = provider || 'ollama';
  const chosenModel = resolveDefaultModel(chosenProvider, model);

  if (chunks.length === 0) {
    return {
      chunkCount: 0,
      isFallback: false,
      modelUsed: chosenModel,
      modules: [],
    };
  }

  const contentChunks = chunks.filter((c) => isContentChunk(c.text, 60));
  const validChunks = contentChunks.length > 0 ? contentChunks : chunks;

  const sampleLimit = Math.min(
    validChunks.length,
    validChunks.length > 200 ? 54 : 36,
  );
  const step = Math.max(1, Math.floor(validChunks.length / sampleLimit));
  const sampledChunks: typeof validChunks = [];
  for (
    let i = 0;
    i < validChunks.length && sampledChunks.length < sampleLimit;
    i += step
  ) {
    const chunk = validChunks[i];
    if (chunk) {
      sampledChunks.push(chunk);
    }
  }

  const pageNumbers = validChunks.map((c) => c.page_number || 1);
  const maxPage = Math.max(...pageNumbers, 1);
  const minPage = Math.min(...pageNumbers);

  const contextText = sampledChunks
    .map(
      (c) =>
        `[Document Page ${c.page_number ?? 'N/A'} of ${maxPage}]\n${c.text.slice(0, 550)}`,
    )
    .join('\n\n---\n\n');

  const systemPrompt = `You are an expert academic curriculum extraction assistant.
Analyze the following course material excerpts which span the entire document from Page ${minPage} to Page ${maxPage}, and extract a natural topic hierarchy covering the FULL syllabus:
- Level 1: Overarching modules or subject chapters reflecting the core thematic divisions of the course material.
  CRITICAL RULE: The number of modules must naturally reflect the distinct subject divisions present in the document. Short documents may have 2 to 4 modules; comprehensive textbooks or extensive notes should have 5 to 10+ modules as needed to cover all subjects.
  CRITICAL: You MUST extract modules for ALL major subject areas found throughout the entire document, from early pages through to the final pages. Do NOT stop at introductory concepts (such as basic syntax or variables); ensure intermediate and later chapters are thoroughly represented.
- Level 2: Specific core technical concepts and subtopics within each module (e.g. key mechanisms, methods, architectures, or algorithms). Each module should contain 2 to 5 subtopics.

CRITICAL CONSTRAINTS:
1. Return strictly valid JSON with no markdown formatting or markdown backticks.
2. The JSON structure MUST be:
{
  "modules": [
    {
      "name": "Distinct Module Subject Name",
      "description": "Short module scope description",
      "subtopics": [
        {
          "name": "Subtopic Concept Name",
          "description": "Key assertion or definition"
        }
      ]
    }
  ]
}
3. ANTI-BRAND & ANTI-NOISE INVARIANT:
   - NEVER extract desktop application brand names such as Microsoft Word, Mozilla Firefox, Lotus Notes, LibreOffice, Adobe Acrobat, etc.
   - NEVER extract chapter title headers as concepts if they are generic book titles (e.g. "JavaScript for Beginners").
   - Exclude author names, copyright notices, and table of contents boilerplate.
4. Each parent module must have a UNIQUE, DISTINCT name based on its subject matter. Never name multiple modules identically.
5. Subtopic names must be genuine technical concepts, NOT random fragments.
6. Keep names concise, academic, and grounded exclusively in the educational content.`;

  const userPrompt = `Course material context:\n${contextText}\n\nExtract the JSON topic hierarchy:`;

  const effectiveTimeout = timeoutMs ?? (env.NODE_ENV === 'test' ? 50 : 60000);

  try {
    const aiProvider = getAIProvider(chosenProvider, chosenModel);
    const rawResponse = await aiProvider.generate({
      format: 'json',
      model: chosenModel,
      prompt: `${systemPrompt}\n\n${userPrompt}`,
      temperature: 0.15,
      timeoutMs: effectiveTimeout,
    });

    const cleanedResponse = stripMarkdownCodeFence(rawResponse);
    const parsed = safeParseJson(cleanedResponse) as {
      modules?: InferredModule[];
    } | null;

    const rawModules = Array.isArray(parsed?.modules)
      ? parsed.modules.filter(
          (m) =>
            m &&
            typeof m.name === 'string' &&
            m.name.trim().length > 0 &&
            !DISALLOWED_BRANDS.has(m.name.toLowerCase().trim()),
        )
      : [];

    const seenNames = new Set<string>();
    const modules: InferredModule[] = [];
    for (const m of rawModules) {
      const lower = m.name.toLowerCase().trim();
      if (!seenNames.has(lower) && !DISALLOWED_BRANDS.has(lower)) {
        seenNames.add(lower);
        const validSubtopics = (m.subtopics || []).filter(
          (s) =>
            s &&
            typeof s.name === 'string' &&
            s.name.trim().length > 0 &&
            !DISALLOWED_BRANDS.has(s.name.toLowerCase().trim()),
        );
        modules.push({
          ...m,
          subtopics: validSubtopics,
        });
      }
    }

    if (modules.length > 0) {
      return {
        chunkCount: chunks.length,
        isFallback: false,
        modelUsed: chosenModel,
        modules,
      };
    }
    throw new Error('AI returned empty module list');
  } catch (err: unknown) {
    const fallbackReason = err instanceof Error ? err.message : String(err);
    console.warn(
      `[TopicInferencer] Model inference (${chosenModel}) failed, using domain-grounded extractor:`,
      fallbackReason,
    );
    const fallbackModules = extractIntelligentModules(chunks);
    return {
      chunkCount: chunks.length,
      fallbackReason,
      isFallback: true,
      modelUsed: `${chosenModel}-extractive-fallback`,
      modules: fallbackModules,
    };
  }
}
