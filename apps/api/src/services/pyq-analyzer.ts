import type { SupabaseClient } from '@supabase/supabase-js';
import {
  pyqAnalysisPatternSchema,
  type PyqAnalysisPattern,
} from '@groundq/contracts';
import { getAIProvider } from '../ai/providers/ai-provider.js';
import { env } from '../config/env.js';
import { HttpError } from '../lib/http-error.js';
import { safeParseJson, stripMarkdownCodeFence } from '../lib/json-utils.js';
import { resolveDefaultModel } from '../lib/route-helpers.js';
import {
  clearPyqPatternCache,
  getCachedPyqPattern,
  invalidatePyqCache,
  setCachedPyqPattern,
} from './pyq/cache.js';
import {
  normalizePercentages,
  parsePyqHeuristically,
} from './pyq/heuristic-parser.js';

export {
  clearPyqPatternCache,
  getCachedPyqPattern,
  invalidatePyqCache,
  normalizePercentages,
  parsePyqHeuristically,
  setCachedPyqPattern,
};

export interface AnalyzePyqOptions {
  bypassCache?: boolean;
  client: SupabaseClient;
  model?: string;
  projectId: string;
  provider?: 'gemini' | 'ollama' | 'groq';
  resourceId: string;
}

/**
 * Analyzes a Previous Year Question (PYQ) paper using Dual-Engine AI with deterministic heuristic fallback.
 * Strictly verifies project ownership BEFORE consulting the in-memory cache.
 */
export async function analyzePyqPattern(
  options: AnalyzePyqOptions,
): Promise<PyqAnalysisPattern> {
  const { bypassCache, client, projectId, resourceId, provider, model } =
    options;

  // 1. ALWAYS verify resource belongs to project and is unarchived BEFORE touching cache
  const { data: resource, error: resError } = await client
    .from('resources')
    .select('id, original_filename, resource_kind, status, project_id')
    .eq('id', resourceId)
    .eq('project_id', projectId)
    .is('archived_at', null)
    .maybeSingle();

  if (resError) {
    throw resError;
  }
  if (!resource) {
    throw new HttpError(
      404,
      'NOT_FOUND',
      'Resource not found or does not belong to this project.',
    );
  }

  const chosenProvider = provider || 'ollama';
  const chosenModel = resolveDefaultModel(chosenProvider, model);

  // 2. Check project- and provider/model-scoped in-memory cache (AI results only)
  if (!bypassCache) {
    const cached = getCachedPyqPattern(resourceId, projectId, {
      model: chosenModel,
      provider: chosenProvider,
      requireAi: true,
    });
    if (cached) {
      return cached;
    }
  }

  // 3. Fetch resource chunks from Supabase
  const { data: chunks, error: chunksError } = await client
    .from('resource_chunks')
    .select('id, chunk_index, text, page_number')
    .eq('resource_id', resourceId)
    .order('chunk_index', { ascending: true });

  if (chunksError) {
    throw new Error(
      `Failed to retrieve resource chunks: ${chunksError.message}`,
    );
  }

  if (!chunks || chunks.length === 0) {
    throw new HttpError(
      400,
      'RESOURCE_NOT_READY',
      'No text chunks found for this resource. Ensure the resource processing run has completed successfully.',
    );
  }

  // Assemble full text (capping at 50,000 characters to keep within fast reasoning bounds)
  const fullText = chunks
    .map((c) => c.text.trim())
    .filter(Boolean)
    .join('\n\n')
    .slice(0, 50000);

  const fallbackPattern = parsePyqHeuristically(
    fullText,
    resourceId,
    resource.original_filename,
  );

  // 4. Execute AI Extraction via configured provider
  const timeoutMs = chosenProvider === 'ollama' ? env.OLLAMA_TIMEOUT_MS : 45000;

  const systemPrompt = `You are a university academic dean and psychometrician specializing in Bloom's Revised Taxonomy (Remember, Understand, Apply, Analyze, Evaluate, Create) and exam blueprint analysis.
Analyze the provided previous-year question (PYQ) paper and extract its exact structural, cognitive, and difficulty blueprint.
Your output MUST be a strict, raw JSON object matching the exact schema requested without markdown formatting.`;

  const userPrompt = `Analyze this previous-year exam paper and extract its structural blueprint:
Filename: "${resource.original_filename}"

--- EXAM PAPER TEXT START ---
${fullText.slice(0, 24000)}
--- EXAM PAPER TEXT END ---

Output ONLY a single JSON object with these exact keys:
{
  "total_detected_questions": <total number of distinct questions/subquestions, e.g. 15>,
  "detected_marks_total": <total marks of the assessment, e.g. 100>,
  "topic_distribution": {
    "<Topic Name 1>": <percentage weight 0-100>,
    "<Topic Name 2>": <percentage weight 0-100>
  },
  "bloom_distribution": {
    "remember": <percentage weight 0-100>,
    "understand": <percentage weight 0-100>,
    "apply": <percentage weight 0-100>,
    "analyze": <percentage weight 0-100>,
    "evaluate": <percentage weight 0-100>,
    "create": <percentage weight 0-100>
  },
  "format_distribution": {
    "mcq": <percentage weight 0-100>,
    "short_answer": <percentage weight 0-100>,
    "long_answer": <percentage weight 0-100>
  },
  "difficulty_distribution": {
    "easy": <percentage weight 0-100>,
    "medium": <percentage weight 0-100>,
    "hard": <percentage weight 0-100>
  },
  "recurring_themes": [
    "<Key recurring conceptual problem or theme 1>",
    "<Key recurring conceptual problem or theme 2>"
  ],
  "sections": [
    { "title": "<e.g. Part A - Objective>", "question_count": <number>, "marks_per_question": <number>, "format": "<e.g. MCQ>" }
  ]
}

Important Rules:
- All percentage distributions (bloom, format, difficulty, topics) MUST each sum to 100.
- Do NOT output preamble, explanations, or code blocks. Output pure JSON only.`;

  try {
    const aiProvider = getAIProvider(chosenProvider, chosenModel);
    const rawResponse = await aiProvider.generate({
      format: 'json',
      prompt: userPrompt,
      system: systemPrompt,
      temperature: 0.1,
      timeoutMs,
    });

    const cleaned = stripMarkdownCodeFence(rawResponse);
    const parsedJson = safeParseJson(cleaned);
    if (!parsedJson) {
      throw new Error('Malformed JSON returned by PYQ AI analyzer');
    }

    const bloomNormalized = normalizePercentages(
      (parsedJson.bloom_distribution as Record<string, number>) ?? {},
      fallbackPattern.bloom_distribution,
    );
    const formatNormalized = normalizePercentages(
      (parsedJson.format_distribution as Record<string, number>) ?? {},
      fallbackPattern.format_distribution,
    );
    const difficultyNormalized = normalizePercentages(
      (parsedJson.difficulty_distribution as Record<string, number>) ?? {},
      fallbackPattern.difficulty_distribution,
    );
    const rawTopicDist = parsedJson.topic_distribution as
      Record<string, number> | undefined;
    const topicNormalized =
      rawTopicDist && Object.keys(rawTopicDist).length > 0
        ? normalizePercentages(rawTopicDist, rawTopicDist)
        : fallbackPattern.topic_distribution;

    const candidatePattern: PyqAnalysisPattern = {
      analyzed_at: new Date().toISOString(),
      bloom_distribution: bloomNormalized,
      detected_marks_total:
        typeof parsedJson.detected_marks_total === 'number' &&
        parsedJson.detected_marks_total > 0
          ? parsedJson.detected_marks_total
          : fallbackPattern.detected_marks_total,
      difficulty_distribution: difficultyNormalized,
      format_distribution: formatNormalized,
      is_fallback: false,
      model_used: chosenModel,
      recurring_themes:
        Array.isArray(parsedJson.recurring_themes) &&
        parsedJson.recurring_themes.length > 0
          ? parsedJson.recurring_themes
              .map((t: unknown) => String(t).trim())
              .filter(Boolean)
          : fallbackPattern.recurring_themes,
      resource_id: resourceId,
      resource_name: resource.original_filename,
      sections:
        Array.isArray(parsedJson.sections) && parsedJson.sections.length > 0
          ? parsedJson.sections.map((s: Record<string, unknown>) => ({
              format: String(s.format || 'Mixed'),
              marks_per_question: Number(s.marks_per_question) || 5,
              question_count: Math.max(
                0,
                Math.round(Number(s.question_count) || 5),
              ),
              title: String(s.title || 'General Section'),
            }))
          : fallbackPattern.sections,
      topic_distribution: topicNormalized,
      total_detected_questions:
        typeof parsedJson.total_detected_questions === 'number' &&
        parsedJson.total_detected_questions > 0
          ? Math.round(parsedJson.total_detected_questions)
          : fallbackPattern.total_detected_questions,
    };

    const validated = pyqAnalysisPatternSchema.safeParse(candidatePattern);
    const pattern: PyqAnalysisPattern = validated.success
      ? validated.data
      : {
          ...fallbackPattern,
          fallback_reason: 'AI response failed PYQ pattern schema validation',
          is_fallback: true,
          model_used: `${chosenModel}-heuristic-fallback`,
        };

    setCachedPyqPattern(resourceId, pattern, projectId, {
      model: chosenModel,
      provider: chosenProvider,
      source: pattern.is_fallback ? 'heuristic' : 'ai',
    });

    // Persist non-fallback AI pattern into latest resource_processing_runs metadata if a run exists
    if (!pattern.is_fallback) {
      try {
        const { data: latestRun, error: latestRunErr } = await client
          .from('resource_processing_runs')
          .select('id, metadata')
          .eq('resource_id', resourceId)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (!latestRunErr && latestRun) {
          const existingMeta =
            (latestRun.metadata as Record<string, unknown>) || {};
          const { error: metaErr } = await client
            .from('resource_processing_runs')
            .update({
              metadata: {
                ...existingMeta,
                pyq_pattern: pattern,
              },
            })
            .eq('id', latestRun.id);

          if (metaErr) {
            console.warn(
              `[PyqAnalyzer] Failed to persist pattern metadata for run ${latestRun.id}:`,
              metaErr.message,
            );
          }
        }
      } catch {
        // Non-fatal metadata update
      }
    }

    return pattern;
  } catch (err) {
    const fallbackReason =
      err instanceof Error
        ? err.message
        : String(err || 'PYQ AI analysis failed');
    const fallbackResult: PyqAnalysisPattern = {
      ...fallbackPattern,
      fallback_reason: fallbackReason,
      is_fallback: true,
      model_used: `${chosenModel}-heuristic-fallback`,
    };
    console.warn(
      `[PyqAnalyzer] Model analysis (${chosenProvider}/${chosenModel}) failed, using heuristic fallback: ${fallbackReason}`,
    );
    setCachedPyqPattern(resourceId, fallbackResult, projectId, {
      model: chosenModel,
      provider: chosenProvider,
      source: 'heuristic',
    });
    return fallbackResult;
  }
}

/**
 * Lists all analyzed PYQ patterns for a given project.
 * Batches DB queries (no N+1) and uses cached/persisted patterns or fast heuristics
 * without triggering slow LLM calls inside GET requests.
 */
export async function listProjectPyqPatterns(
  client: SupabaseClient,
  projectId: string,
): Promise<PyqAnalysisPattern[]> {
  const { data: pyqResources, error: resError } = await client
    .from('resources')
    .select('id, original_filename, resource_kind, status')
    .eq('project_id', projectId)
    .eq('resource_kind', 'PYQ')
    .eq('status', 'READY')
    .is('archived_at', null);

  if (resError) {
    throw resError;
  }
  if (!pyqResources || pyqResources.length === 0) {
    return [];
  }

  const patternByResourceId = new Map<string, PyqAnalysisPattern>();
  const uncachedResources: typeof pyqResources = [];

  for (const res of pyqResources) {
    const cached = getCachedPyqPattern(res.id, projectId);
    if (cached) {
      patternByResourceId.set(res.id, cached);
    } else {
      uncachedResources.push(res);
    }
  }

  if (uncachedResources.length > 0) {
    const uncachedIds = uncachedResources.map((r) => r.id);

    // Batch-fetch processing runs for all uncached PYQ resources in a single query
    const { data: runs, error: runsError } = await client
      .from('resource_processing_runs')
      .select('id, resource_id, metadata, created_at')
      .in('resource_id', uncachedIds)
      .order('created_at', { ascending: false });

    if (runsError) {
      throw runsError;
    }

    const latestRunByResource = new Map<
      string,
      { id: string; metadata: Record<string, unknown> | null }
    >();
    for (const run of runs ?? []) {
      if (!latestRunByResource.has(run.resource_id)) {
        latestRunByResource.set(run.resource_id, {
          id: run.id,
          metadata: (run.metadata as Record<string, unknown> | null) ?? null,
        });
      }
    }

    const needsHeuristicResources: typeof pyqResources = [];
    for (const res of uncachedResources) {
      const latestRun = latestRunByResource.get(res.id);
      const storedPattern = latestRun?.metadata?.pyq_pattern;
      if (storedPattern) {
        const parsed = pyqAnalysisPatternSchema.safeParse(storedPattern);
        if (parsed.success) {
          setCachedPyqPattern(res.id, parsed.data, projectId, {
            source: parsed.data.is_fallback ? 'heuristic' : 'ai',
          });
          patternByResourceId.set(res.id, parsed.data);
          continue;
        }
      }
      needsHeuristicResources.push(res);
    }

    // For unanalyzed PYQ resources, compute fast deterministic heuristics in one batched chunk fetch (no slow LLM inside GET)
    if (needsHeuristicResources.length > 0) {
      const heuristicIds = needsHeuristicResources.map((r) => r.id);
      const { data: chunks, error: chunksError } = await client
        .from('resource_chunks')
        .select('resource_id, chunk_index, text')
        .in('resource_id', heuristicIds)
        .order('chunk_index', { ascending: true });

      if (chunksError) {
        throw chunksError;
      }

      const textByResource = new Map<string, string[]>();
      for (const chunk of chunks ?? []) {
        const list = textByResource.get(chunk.resource_id) ?? [];
        const trimmed = chunk.text.trim();
        if (trimmed) list.push(trimmed);
        textByResource.set(chunk.resource_id, list);
      }

      for (const res of needsHeuristicResources) {
        const parts = textByResource.get(res.id);
        if (!parts || parts.length === 0) continue;
        const fullText = parts.join('\n\n').slice(0, 50000);
        const heuristic = parsePyqHeuristically(
          fullText,
          res.id,
          res.original_filename,
        );
        setCachedPyqPattern(res.id, heuristic, projectId, {
          source: 'heuristic',
        });
        patternByResourceId.set(res.id, heuristic);
      }
    }
  }

  return pyqResources
    .map((r) => patternByResourceId.get(r.id))
    .filter((p): p is PyqAnalysisPattern => Boolean(p));
}
