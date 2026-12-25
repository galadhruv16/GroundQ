import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  BlueprintConfiguration,
  GeneratedQuestionItem,
} from '@groundq/contracts';
import {
  OllamaProvider,
  normalizeModelTag,
} from '../ai/providers/ollama-provider.js';
import { env } from '../config/env.js';
import { extractJsonPayload, safeParseJson } from '../lib/json-utils.js';
import { uuidSchema } from '../lib/route-helpers.js';
import {
  validateQuestionCandidate,
  type PriorQuestionItem,
} from './question-validator.js';
import {
  fetchStudyChunks,
  fetchTopicVectorScores,
  selectChunkForTarget,
  type StudyChunk,
} from './generation/chunk-selector.js';
import {
  DatabasePersistenceError,
  persistGeneratedQuestion,
  updateRunCounters,
} from './generation/persistence.js';
import {
  allocateCounts,
  buildGenerationPlan,
  computeStemSimilarity,
  shuffleOptions,
  type PlanTarget,
} from './generation/planner.js';
import { loadReferences } from './generation/references.js';
import {
  regenerateQuestionInPlace,
  type RegenerateQuestionOptions,
} from './generation/regenerator.js';
import {
  normalizeSynthesizedQuestion,
  synthesizeQuestionBatch,
  synthesizeQuestionItem,
  type RawSynthesizedQuestion,
} from './generation/synthesizer.js';

export {
  DatabasePersistenceError,
  allocateCounts,
  buildGenerationPlan,
  computeStemSimilarity,
  extractJsonPayload,
  normalizeSynthesizedQuestion,
  regenerateQuestionInPlace,
  safeParseJson,
  shuffleOptions,
  updateRunCounters,
  type PlanTarget,
  type RegenerateQuestionOptions,
};

const MAX_VALIDATION_RETRIES = 2;

export function logGen(msg: string, data?: unknown): void {
  if (env.NODE_ENV === 'test') return;
  if (data !== undefined) {
    console.debug(`[QuestionGenerator] ${msg}`, data);
  } else {
    console.debug(`[QuestionGenerator] ${msg}`);
  }
}

export interface RunGenerationOptions {
  blueprint: BlueprintConfiguration;
  client: SupabaseClient;
  projectId: string;
  runId: string;
  userId: string;
}

export async function executeGenerationRun(
  options: RunGenerationOptions,
): Promise<{
  acceptedCount: number;
  questions: GeneratedQuestionItem[];
}> {
  const { blueprint, client, projectId, runId } = options;
  const generatedQuestions: GeneratedQuestionItem[] = [];
  let planTargets: PlanTarget[] = [];

  try {
    // 1. Update run to PLANNING
    logGen('Starting generation run', {
      model: blueprint.model_name,
      projectId,
      provider: blueprint.model_provider,
      questionsRequested: blueprint.question_count,
      runId,
    });
    const { error: startErr } = await client
      .from('generation_runs')
      .update({ started_at: new Date().toISOString(), status: 'PLANNING' })
      .eq('id', runId);
    if (startErr) {
      throw new Error(
        `Failed to update run status to PLANNING: ${startErr.message}`,
      );
    }

    const chosenProvider = blueprint.model_provider || 'ollama';
    const isLocal = chosenProvider === 'ollama';

    // Preflight health and model verification for local runs
    if (isLocal) {
      const chosenModel =
        blueprint.model_name || env.OLLAMA_MODEL || 'mistral:latest';
      const resolvedModel = normalizeModelTag(chosenModel);
      blueprint.model_name = resolvedModel;

      const ollama = new OllamaProvider(env.OLLAMA_BASE_URL, resolvedModel);
      const preflight = await ollama.checkPreflight(
        resolvedModel,
        env.EMBEDDING_MODEL,
      );
      if (!preflight.available) {
        const preflightErr = `Ollama preflight check failed: ${preflight.error}`;
        console.error(`[QuestionGenerator] ${preflightErr}`);
        await client
          .from('generation_runs')
          .update({
            error_message: preflightErr,
            status: 'FAILED',
          })
          .eq('id', runId);
        throw new Error(preflightErr);
      }
    }

    const refs = await loadReferences(client);

    // 2. Fetch active topics in project
    const { data: dbTopics, error: topicsErr } = await client
      .from('topics')
      .select('id, name')
      .eq('project_id', projectId)
      .is('archived_at', null);

    if (topicsErr) {
      throw new Error(`Failed to fetch project topics: ${topicsErr.message}`);
    }

    const topicMap = new Map<string, string>();
    for (const t of dbTopics ?? []) {
      topicMap.set(t.id, t.name);
    }
    const availableTopicIds = (dbTopics ?? []).map((t) => t.id);

    // 3. Plan targets
    planTargets = buildGenerationPlan(blueprint, availableTopicIds);

    // Sanitize topicId so non-UUID or cross-project IDs never violate DB foreign keys
    for (const target of planTargets) {
      if (
        target.topicId &&
        (!uuidSchema.safeParse(target.topicId).success ||
          !topicMap.has(target.topicId))
      ) {
        target.topicId =
          availableTopicIds.length > 0
            ? availableTopicIds[
                (target.sequenceNumber - 1) % availableTopicIds.length
              ]!
            : null;
      }
    }

    // 4. Insert Plan Items into database
    const planItemInserts = planTargets.map((target) => ({
      bloom_level_id: refs.bloom.get(target.bloomSlug) || null,
      difficulty_level_id: refs.difficulty.get(target.difficultySlug) || null,
      generation_run_id: runId,
      question_type_id: refs.types.get(target.typeSlug) || null,
      sequence_number: target.sequenceNumber,
      status: 'PLANNED',
      style_id: refs.styles.get(target.styleSlug) || null,
      topic_id: target.topicId,
    }));

    const { data: planItems, error: planError } = await client
      .from('generation_plan_items')
      .insert(planItemInserts)
      .select('id, sequence_number');

    if (planError) {
      logGen('Failed to create plan items', planError);
      throw new Error(`Failed to create plan items: ${planError.message}`);
    }

    const planItemMap = new Map<number, string>();
    for (const item of planItems ?? []) {
      planItemMap.set(item.sequence_number, item.id);
    }

    // 5. Update run to RETRIEVING and load grounding chunks + prior stems
    const { error: retErr } = await client
      .from('generation_runs')
      .update({ status: 'RETRIEVING' })
      .eq('id', runId);
    if (retErr) {
      throw new Error(
        `Failed to update run status to RETRIEVING: ${retErr.message}`,
      );
    }

    const { data: maxOrderData, error: maxOrderErr } = await client
      .from('questions')
      .select('sort_order')
      .eq('project_id', projectId)
      .order('sort_order', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (maxOrderErr) {
      console.warn(
        '[QuestionGenerator] Could not fetch max sort_order:',
        maxOrderErr.message,
      );
    }

    const baseSortOrder =
      (maxOrderData as { sort_order?: number } | null)?.sort_order ?? 0;

    const sortedPoolChunks = await fetchStudyChunks(client, projectId);

    const chunkTopicLinksResult =
      availableTopicIds.length > 0
        ? await client
            .from('chunk_topics')
            .select('chunk_id, topic_id')
            .in('topic_id', availableTopicIds)
            .range(0, 9999)
        : { data: [], error: null };

    if (chunkTopicLinksResult.error) {
      console.warn(
        '[QuestionGenerator] Could not fetch chunk_topics links:',
        chunkTopicLinksResult.error.message,
      );
    }
    const chunkTopicLinks = chunkTopicLinksResult.data ?? [];

    const topicToChunkIds = new Map<string, string[]>();
    const chunkToTopicIds = new Map<string, string[]>();
    for (const link of chunkTopicLinks) {
      const tArr = topicToChunkIds.get(link.topic_id) ?? [];
      tArr.push(link.chunk_id);
      topicToChunkIds.set(link.topic_id, tArr);

      const cArr = chunkToTopicIds.get(link.chunk_id) ?? [];
      cArr.push(link.topic_id);
      chunkToTopicIds.set(link.chunk_id, cArr);
    }

    const chunkById = new Map<string, StudyChunk>();
    for (const c of sortedPoolChunks) {
      chunkById.set(c.id, c);
    }

    const { error: genStatusErr } = await client
      .from('generation_runs')
      .update({ status: 'GENERATING' })
      .eq('id', runId);
    if (genStatusErr) {
      throw new Error(
        `Failed to update run status to GENERATING: ${genStatusErr.message}`,
      );
    }

    // Fetch existing project stems for cross-batch deduplication
    const existingStems: string[] = [];
    const existingPriorItems: PriorQuestionItem[] = [];
    try {
      const { data: projectQuestions, error: pqErr } = await client
        .from('questions')
        .select('id, current_version_id')
        .eq('project_id', projectId)
        .is('archived_at', null);

      if (pqErr) throw pqErr;

      const versionIds = (projectQuestions ?? [])
        .map((q) => q.current_version_id)
        .filter((id): id is string => Boolean(id));

      if (versionIds.length > 0) {
        const { data: versionData, error: vdErr } = await client
          .from('question_versions')
          .select('id, question_text')
          .in('id', versionIds);

        if (vdErr) throw vdErr;

        for (const v of versionData ?? []) {
          if (v.question_text) {
            existingStems.push(v.question_text);
            existingPriorItems.push({
              stem: v.question_text,
              versionId: v.id,
            });
          }
        }
      }
    } catch (stemFetchErr) {
      console.warn(
        '[QuestionGenerator] Could not fetch prior question stems:',
        stemFetchErr instanceof Error
          ? stemFetchErr.message
          : String(stemFetchErr),
      );
    }

    const inRunStems: string[] = [];
    const inRunPriorItems: PriorQuestionItem[] = [];
    const inRunEmbeddingCache = new Map<string, number[]>();

    const uniqueTopicIds = Array.from(
      new Set(
        planTargets
          .map((t) => t.topicId)
          .filter((id): id is string => Boolean(id)),
      ),
    );
    const topicVectorScores = await fetchTopicVectorScores({
      client,
      projectId,
      topicMap,
      uniqueTopicIds,
    });

    // 6. Partition targets with selected chunks into batches
    const isCloud = chosenProvider === 'gemini' || chosenProvider === 'groq';
    const BATCH_SIZE = isCloud ? 3 : 1;
    const totalTargets = planTargets.length;

    const batchList: Array<
      Array<{
        chunk?: StudyChunk;
        planItemId: string;
        semanticChunkSimilarity: number | null;
        target: PlanTarget;
        topicName: string;
      }>
    > = [];

    const usedChunkIds = new Set<string>();
    let currentBatch: (typeof batchList)[0] = [];

    for (let tIdx = 0; tIdx < planTargets.length; tIdx++) {
      const target = planTargets[tIdx]!;
      const planItemId = planItemMap.get(target.sequenceNumber);
      if (!planItemId) continue;

      const selected = selectChunkForTarget({
        chunkById,
        chunkToTopicIds,
        sortedPoolChunks,
        tIdx,
        target,
        topicMap,
        topicToChunkIds,
        topicVectorScores,
        totalTargets,
        usedChunkIds,
      });

      currentBatch.push({
        chunk: selected.chunk,
        planItemId,
        semanticChunkSimilarity: selected.semanticChunkSimilarity,
        target,
        topicName: selected.topicName,
      });

      if (currentBatch.length >= BATCH_SIZE) {
        batchList.push(currentBatch);
        currentBatch = [];
      }
    }
    if (currentBatch.length > 0) {
      batchList.push(currentBatch);
    }

    let lastTargetError: string | null = null;
    let budgetExceeded = false;
    let persistenceFailed = false;
    const runStartTime = Date.now();
    const MAX_RUN_BUDGET_MS = isLocal
      ? env.OLLAMA_RUN_BUDGET_MS
      : 15 * 60 * 1000;

    batchLoop: for (let bIdx = 0; bIdx < batchList.length; bIdx++) {
      if (budgetExceeded || persistenceFailed) break;
      const batch = batchList[bIdx]!;

      if (isCloud && bIdx > 0) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }

      let batchResults = new Map<number, RawSynthesizedQuestion>();
      if (batch.length > 1) {
        try {
          batchResults = await synthesizeQuestionBatch({
            batch,
            blueprint,
          });
        } catch (batchErr) {
          const errMsg =
            batchErr instanceof Error ? batchErr.message : String(batchErr);
          if (
            /401|403|429|quota|unauthorized|forbidden|api.?key/i.test(errMsg)
          ) {
            console.error(
              `[QuestionGenerator] Fatal provider error in batch synthesis: ${errMsg}`,
            );
            throw batchErr;
          }
          console.warn(
            `[QuestionGenerator] Batch synthesis failed (${errMsg}). Falling back to individual generation...`,
          );
        }
      }

      for (const itemParam of batch) {
        if (Date.now() - runStartTime > MAX_RUN_BUDGET_MS) {
          const budgetMins = Math.round(MAX_RUN_BUDGET_MS / 60000);
          const unresolved = totalTargets - generatedQuestions.length;
          lastTargetError = `[RUN_TIME_BUDGET_EXCEEDED] Execution budget of ${budgetMins} minutes reached. Generated ${generatedQuestions.length} of ${totalTargets} requested questions (${unresolved} unresolved).`;
          console.warn(`[QuestionGenerator] ${lastTargetError}`);
          budgetExceeded = true;
          break batchLoop;
        }

        const {
          chunk: selectedChunk,
          planItemId,
          semanticChunkSimilarity,
          target,
          topicName,
        } = itemParam;

        try {
          let item: RawSynthesizedQuestion | null =
            batchResults.get(target.sequenceNumber) ?? null;
          let lastItemError: string | null = null;

          if (!item) {
            const maxRetries = 2;
            for (let attempt = 1; attempt <= maxRetries; attempt++) {
              try {
                logGen(
                  `Synthesizing Item #${target.sequenceNumber} (Attempt ${attempt}/${maxRetries}, Topic: "${topicName.slice(0, 35)}", Type: ${target.typeSlug})`,
                );
                const maxExcerptChars = isLocal
                  ? attempt === 1
                    ? 1000
                    : 800
                  : 1500;
                const effectiveTemperature = isLocal
                  ? 0.2
                  : (blueprint.temperature ?? 0.15);

                item = await synthesizeQuestionItem({
                  attempt,
                  blueprint: {
                    ...blueprint,
                    temperature: effectiveTemperature,
                  },
                  chunk: selectedChunk,
                  maxExcerptChars,
                  priorStems: [...existingStems, ...inRunStems],
                  target,
                  topicName,
                });

                if (item) break;
              } catch (attemptErr) {
                lastItemError =
                  attemptErr instanceof Error
                    ? attemptErr.message
                    : String(attemptErr);
                console.warn(
                  `[QuestionGenerator] Item #${target.sequenceNumber} attempt ${attempt} failed: ${lastItemError}`,
                );
                if (attempt < maxRetries) {
                  await new Promise((r) => setTimeout(r, isLocal ? 1500 : 800));
                }
              }
            }
          }

          if (item) {
            const allPriorItems: PriorQuestionItem[] = [
              ...existingPriorItems,
              ...inRunPriorItems,
            ];
            let activeChunkForRef = selectedChunk;
            let activeChunkSimilarity = semanticChunkSimilarity ?? null;

            let validationSummary = await validateQuestionCandidate({
              chunkText: activeChunkForRef?.text,
              citationAnchor: item.citation_anchor,
              duplicatePolicy: blueprint.duplicate_policy,
              embeddingCache: inRunEmbeddingCache,
              explanation: item.explanation,
              modelAnswer: item.model_answer,
              options: item.options,
              priorItems: allPriorItems,
              questionType: target.typeSlug,
              requestedBloom: target.bloomSlug,
              requestedStyle: target.styleSlug,
              semanticChunkSimilarity: activeChunkSimilarity,
              stem: item.stem,
              useEmbeddings: true,
            });

            let valAttempt = 0;
            while (
              item &&
              validationSummary.overallResult === 'FAIL' &&
              valAttempt < MAX_VALIDATION_RETRIES
            ) {
              valAttempt++;
              const failedChecks = validationSummary.checks.filter(
                (c) => c.result === 'FAIL',
              );
              const failedReasons = failedChecks.map(
                (c) =>
                  `[${c.check_type}] ${c.reason || 'Validation check failed.'}`,
              );
              const needsAltChunk = failedChecks.some(
                (c) =>
                  c.check_type === 'GROUNDING' || c.check_type === 'DUPLICATE',
              );
              console.warn(
                `[QuestionGenerator] Item #${target.sequenceNumber} failed validation (retry ${valAttempt}/${MAX_VALIDATION_RETRIES}): ${failedReasons.join('; ')}`,
              );

              const retryChunk = needsAltChunk
                ? sortedPoolChunks.find(
                    (c) =>
                      !usedChunkIds.has(c.id) && c.id !== activeChunkForRef?.id,
                  ) ||
                  sortedPoolChunks[
                    ((target.sequenceNumber + valAttempt) * 3) %
                      sortedPoolChunks.length
                  ] ||
                  activeChunkForRef
                : activeChunkForRef;

              try {
                const retryItem = await synthesizeQuestionItem({
                  attempt: valAttempt + 1,
                  blueprint: {
                    ...blueprint,
                    temperature: isLocal
                      ? 0.2
                      : (blueprint.temperature ?? 0.15),
                  },
                  chunk: retryChunk,
                  maxExcerptChars: isLocal ? 800 : 1200,
                  priorStems: [...existingStems, ...inRunStems],
                  target,
                  topicName,
                  validationFeedback: failedReasons,
                });
                const retryValidation = await validateQuestionCandidate({
                  chunkText: retryChunk?.text,
                  citationAnchor: retryItem.citation_anchor,
                  duplicatePolicy: blueprint.duplicate_policy,
                  embeddingCache: inRunEmbeddingCache,
                  explanation: retryItem.explanation,
                  modelAnswer: retryItem.model_answer,
                  options: retryItem.options,
                  priorItems: allPriorItems,
                  questionType: target.typeSlug,
                  requestedBloom: target.bloomSlug,
                  requestedStyle: target.styleSlug,
                  semanticChunkSimilarity: needsAltChunk
                    ? null
                    : activeChunkSimilarity,
                  stem: retryItem.stem,
                  useEmbeddings: true,
                });
                item = retryItem;
                activeChunkForRef = retryChunk;
                if (needsAltChunk) activeChunkSimilarity = null;
                validationSummary = retryValidation;
              } catch (retryErr) {
                lastItemError =
                  retryErr instanceof Error
                    ? retryErr.message
                    : String(retryErr);
              }
            }

            if (item && validationSummary.overallResult === 'FAIL') {
              lastItemError = validationSummary.checks
                .filter((c) => c.result === 'FAIL')
                .map((c) => `[${c.check_type}] ${c.reason || 'failed'}`)
                .join('; ');
              item = null;
            }

            if (item) {
              const savedQuestion = await persistGeneratedQuestion({
                baseSortOrder,
                client,
                item,
                persistedIndex: generatedQuestions.length + 1,
                planItemId,
                projectId,
                refs,
                runId,
                selectedChunkId: activeChunkForRef?.id,
                target,
                validationSummary,
              });

              if (savedQuestion) {
                inRunStems.push(item.stem);
                inRunPriorItems.push({
                  embedding: inRunEmbeddingCache.get(item.stem) ?? null,
                  stem: item.stem,
                  versionId: savedQuestion.version_id,
                });
                generatedQuestions.push(savedQuestion);

                const [planCompRes, runAccRes] = await Promise.all([
                  client
                    .from('generation_plan_items')
                    .update({ status: 'COMPLETED' })
                    .eq('id', planItemId),
                  client
                    .from('generation_runs')
                    .update({ accepted_count: generatedQuestions.length })
                    .eq('id', runId),
                ]);

                if (planCompRes.error) {
                  console.warn(
                    `[QuestionGenerator] Failed to mark plan item ${planItemId} as COMPLETED:`,
                    planCompRes.error.message,
                  );
                }
                if (runAccRes.error) {
                  console.warn(
                    `[QuestionGenerator] Failed to update accepted_count on run ${runId}:`,
                    runAccRes.error.message,
                  );
                }
              }
            }
          }

          if (!item) {
            lastTargetError =
              lastItemError || 'Failed to generate schema-compliant question';
            console.error(
              `[QuestionGenerator] Item #${target.sequenceNumber} generation failed:`,
              lastTargetError,
            );
            const [planFailRes, runRevRes] = await Promise.all([
              client
                .from('generation_plan_items')
                .update({ status: 'FAILED' })
                .eq('id', planItemId),
              client
                .from('generation_runs')
                .update({
                  review_count: planTargets.length - generatedQuestions.length,
                })
                .eq('id', runId),
            ]);
            if (planFailRes.error) {
              console.warn(
                `[QuestionGenerator] Failed to mark plan item ${planItemId} as FAILED:`,
                planFailRes.error.message,
              );
            }
            if (runRevRes.error) {
              console.warn(
                `[QuestionGenerator] Failed to update review_count on run ${runId}:`,
                runRevRes.error.message,
              );
            }
          }
        } catch (genErr) {
          if (genErr instanceof DatabasePersistenceError) {
            lastTargetError = `Database persistence failure on item #${target.sequenceNumber}: ${genErr.message}`;
            console.error(`[QuestionGenerator] ${lastTargetError}`);
            const { error: planFailErr } = await client
              .from('generation_plan_items')
              .update({ status: 'FAILED' })
              .eq('id', planItemId);
            if (planFailErr) {
              console.warn(
                `[QuestionGenerator] Failed to mark plan item ${planItemId} as FAILED:`,
                planFailErr.message,
              );
            }
            // Halt BOTH inner and outer loops and skip replenishment pass
            persistenceFailed = true;
            break batchLoop;
          }

          lastTargetError =
            genErr instanceof Error ? genErr.message : String(genErr);
          console.error(
            `[QuestionGenerator] Item #${target.sequenceNumber} unexpected error:`,
            lastTargetError,
          );
          const [planFailRes, runRevRes] = await Promise.all([
            client
              .from('generation_plan_items')
              .update({ status: 'FAILED' })
              .eq('id', planItemId),
            client
              .from('generation_runs')
              .update({
                review_count: planTargets.length - generatedQuestions.length,
              })
              .eq('id', runId),
          ]);
          if (planFailRes.error) {
            console.warn(
              `[QuestionGenerator] Failed to mark plan item ${planItemId} as FAILED:`,
              planFailRes.error.message,
            );
          }
          if (runRevRes.error) {
            console.warn(
              `[QuestionGenerator] Failed to update review_count on run ${runId}:`,
              runRevRes.error.message,
            );
          }
        }
      }
    }

    // Automatic deficit replenishment pass (skipped on budget exceeded or DB persistence failure)
    if (
      generatedQuestions.length < planTargets.length &&
      !budgetExceeded &&
      !persistenceFailed
    ) {
      const deficit = planTargets.length - generatedQuestions.length;
      const maxReplenishmentAttempts = Math.min(deficit * 2, 5);
      let replenishmentAttempts = 0;

      console.log(
        `[QuestionGenerator] Starting deficit replenishment pass: ${deficit} items needed to reach requested volume of ${planTargets.length}`,
      );

      while (
        generatedQuestions.length < planTargets.length &&
        replenishmentAttempts < maxReplenishmentAttempts &&
        Date.now() - runStartTime < MAX_RUN_BUDGET_MS
      ) {
        replenishmentAttempts++;
        const replSeqNum = planTargets.length + replenishmentAttempts;

        const candidateTarget =
          planTargets[replenishmentAttempts % planTargets.length] ||
          planTargets[0]!;

        const replChunk =
          sortedPoolChunks.find((c) => !usedChunkIds.has(c.id)) ||
          sortedPoolChunks[(replSeqNum * 7) % sortedPoolChunks.length] ||
          sortedPoolChunks[0];

        if (replChunk) usedChunkIds.add(replChunk.id);

        let replTopicName = 'Curriculum Topic';
        let replTopicId = candidateTarget.topicId;
        if (replChunk) {
          const linked = chunkToTopicIds.get(replChunk.id);
          if (
            linked &&
            linked.length > 0 &&
            linked[0] &&
            topicMap.has(linked[0])
          ) {
            replTopicId = linked[0];
            replTopicName = topicMap.get(linked[0])!;
          }
        }
        if (replTopicId && topicMap.has(replTopicId)) {
          replTopicName = topicMap.get(replTopicId)!;
        }

        const replTarget: PlanTarget = {
          bloomSlug: candidateTarget.bloomSlug,
          difficultySlug: candidateTarget.difficultySlug,
          sequenceNumber: replSeqNum,
          styleSlug: candidateTarget.styleSlug,
          topicId: replTopicId,
          typeSlug: candidateTarget.typeSlug,
        };

        const { data: replPlanItem, error: replPlanErr } = await client
          .from('generation_plan_items')
          .insert({
            bloom_level_id:
              refs.bloom.get(replTarget.bloomSlug.toLowerCase()) || null,
            difficulty_level_id:
              refs.difficulty.get(replTarget.difficultySlug.toUpperCase()) ||
              null,
            generation_run_id: runId,
            question_type_id:
              refs.types.get(replTarget.typeSlug.toUpperCase()) || null,
            sequence_number: replSeqNum,
            status: 'PLANNED',
            style_id:
              refs.styles.get(replTarget.styleSlug.toUpperCase()) ||
              refs.styles.get(replTarget.styleSlug.toLowerCase()) ||
              null,
            topic_id: replTarget.topicId,
          })
          .select('id')
          .single();

        if (replPlanErr || !replPlanItem?.id) {
          console.error(
            `[QuestionGenerator] Aborting replenishment item #${replSeqNum}: failed to create plan item (${replPlanErr?.message ?? 'missing id'})`,
          );
          break;
        }

        const replPlanItemId = replPlanItem.id;

        let replItem: RawSynthesizedQuestion | null = null;
        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            replItem = await synthesizeQuestionItem({
              attempt,
              blueprint: {
                ...blueprint,
                temperature: isLocal ? 0.2 : (blueprint.temperature ?? 0.15),
              },
              chunk: replChunk,
              maxExcerptChars: isLocal ? (attempt === 1 ? 1000 : 800) : 1200,
              priorStems: [...existingStems, ...inRunStems],
              target: replTarget,
              topicName: replTopicName,
            });
            if (replItem) break;
          } catch (rErr) {
            logGen(
              `Replacement item #${replSeqNum} attempt ${attempt} failed`,
              rErr instanceof Error ? rErr.message : String(rErr),
            );
          }
        }

        if (replItem) {
          const allPriorItems: PriorQuestionItem[] = [
            ...existingPriorItems,
            ...inRunPriorItems,
          ];
          let activeReplChunk = replChunk;
          let replValidation = await validateQuestionCandidate({
            chunkText: activeReplChunk?.text,
            citationAnchor: replItem.citation_anchor,
            duplicatePolicy: blueprint.duplicate_policy,
            embeddingCache: inRunEmbeddingCache,
            explanation: replItem.explanation,
            modelAnswer: replItem.model_answer,
            options: replItem.options,
            priorItems: allPriorItems,
            questionType: replTarget.typeSlug,
            requestedBloom: replTarget.bloomSlug,
            requestedStyle: replTarget.styleSlug,
            semanticChunkSimilarity: replTarget.topicId
              ? (topicVectorScores
                  .get(replTarget.topicId)
                  ?.get(activeReplChunk?.id ?? '') ?? null)
              : null,
            stem: replItem.stem,
            useEmbeddings: true,
          });

          let replValAttempt = 0;
          while (
            replValidation.overallResult === 'FAIL' &&
            replValAttempt < MAX_VALIDATION_RETRIES
          ) {
            replValAttempt++;
            const failedChecks = replValidation.checks.filter(
              (c) => c.result === 'FAIL',
            );
            const failedReasons = failedChecks.map(
              (c) =>
                `[${c.check_type}] ${c.reason || 'Validation check failed.'}`,
            );
            const needsAltChunk = failedChecks.some(
              (c) =>
                c.check_type === 'GROUNDING' || c.check_type === 'DUPLICATE',
            );
            const nextReplChunk = needsAltChunk
              ? sortedPoolChunks.find(
                  (c) =>
                    !usedChunkIds.has(c.id) && c.id !== activeReplChunk?.id,
                ) ||
                sortedPoolChunks[
                  ((replSeqNum + replValAttempt) * 3) % sortedPoolChunks.length
                ] ||
                activeReplChunk
              : activeReplChunk;
            try {
              const retryReplItem = await synthesizeQuestionItem({
                attempt: replValAttempt + 1,
                blueprint: {
                  ...blueprint,
                  temperature: isLocal ? 0.2 : (blueprint.temperature ?? 0.15),
                },
                chunk: nextReplChunk,
                maxExcerptChars: isLocal ? 800 : 1200,
                priorStems: [...existingStems, ...inRunStems],
                target: replTarget,
                topicName: replTopicName,
                validationFeedback: failedReasons,
              });
              const retryReplValidation = await validateQuestionCandidate({
                chunkText: nextReplChunk?.text,
                citationAnchor: retryReplItem.citation_anchor,
                duplicatePolicy: blueprint.duplicate_policy,
                embeddingCache: inRunEmbeddingCache,
                explanation: retryReplItem.explanation,
                modelAnswer: retryReplItem.model_answer,
                options: retryReplItem.options,
                priorItems: allPriorItems,
                questionType: replTarget.typeSlug,
                requestedBloom: replTarget.bloomSlug,
                requestedStyle: replTarget.styleSlug,
                semanticChunkSimilarity: null,
                stem: retryReplItem.stem,
                useEmbeddings: true,
              });
              replItem = retryReplItem;
              activeReplChunk = nextReplChunk;
              replValidation = retryReplValidation;
            } catch (rRetryErr) {
              logGen(
                `Replacement item #${replSeqNum} validation retry ${replValAttempt} failed`,
                rRetryErr instanceof Error
                  ? rRetryErr.message
                  : String(rRetryErr),
              );
            }
          }

          if (replValidation.overallResult === 'FAIL') {
            const { error: replValFailErr } = await client
              .from('generation_plan_items')
              .update({ status: 'FAILED' })
              .eq('id', replPlanItemId);
            if (replValFailErr) {
              console.warn(
                `[QuestionGenerator] Failed to mark invalid replenishment plan item ${replPlanItemId} as FAILED:`,
                replValFailErr.message,
              );
            }
          } else {
            try {
              const saved = await persistGeneratedQuestion({
                baseSortOrder,
                client,
                item: replItem,
                persistedIndex: generatedQuestions.length + 1,
                planItemId: replPlanItemId,
                projectId,
                refs,
                runId,
                selectedChunkId: activeReplChunk?.id,
                target: replTarget,
                validationSummary: replValidation,
              });

              if (saved) {
                inRunStems.push(replItem.stem);
                inRunPriorItems.push({
                  embedding: inRunEmbeddingCache.get(replItem.stem) ?? null,
                  stem: replItem.stem,
                  versionId: saved.version_id,
                });
                generatedQuestions.push(saved);

                const [planDoneRes, runAccRes] = await Promise.all([
                  client
                    .from('generation_plan_items')
                    .update({ status: 'COMPLETED' })
                    .eq('id', replPlanItemId),
                  client
                    .from('generation_runs')
                    .update({ accepted_count: generatedQuestions.length })
                    .eq('id', runId),
                ]);
                if (planDoneRes.error) {
                  console.warn(
                    `[QuestionGenerator] Failed to mark replenishment plan item ${replPlanItemId} as COMPLETED:`,
                    planDoneRes.error.message,
                  );
                }
                if (runAccRes.error) {
                  console.warn(
                    `[QuestionGenerator] Failed to update accepted_count during replenishment on run ${runId}:`,
                    runAccRes.error.message,
                  );
                }
              }
            } catch (replPersistErr) {
              if (replPersistErr instanceof DatabasePersistenceError) {
                lastTargetError = `Database persistence failure during replenishment #${replSeqNum}: ${replPersistErr.message}`;
                console.error(`[QuestionGenerator] ${lastTargetError}`);
                break;
              }
              throw replPersistErr;
            }
          }
        } else {
          const { error: replFailErr } = await client
            .from('generation_plan_items')
            .update({ status: 'FAILED' })
            .eq('id', replPlanItemId);
          if (replFailErr) {
            console.warn(
              `[QuestionGenerator] Failed to mark replenishment plan item ${replPlanItemId} as FAILED:`,
              replFailErr.message,
            );
          }
        }
      }
    }

    // Mark any remaining unprocessed plan items as FAILED
    const { error: remainingPlanErr } = await client
      .from('generation_plan_items')
      .update({ status: 'FAILED' })
      .eq('generation_run_id', runId)
      .eq('status', 'PLANNED');
    if (remainingPlanErr) {
      console.warn(
        `[QuestionGenerator] Failed to clean up remaining PLANNED plan items on run ${runId}:`,
        remainingPlanErr.message,
      );
    }

    const finalStatus =
      generatedQuestions.length === planTargets.length
        ? 'COMPLETED'
        : generatedQuestions.length > 0
          ? 'NEEDS_REVIEW'
          : 'FAILED';

    let runError =
      generatedQuestions.length < planTargets.length
        ? lastTargetError ||
          `Generated ${generatedQuestions.length} of ${planTargets.length} requested items.`
        : null;

    if (remainingPlanErr) {
      const diag = `(Plan item cleanup diagnostic: ${remainingPlanErr.message})`;
      runError = runError ? `${runError} ${diag}` : diag;
    }

    // 7. Mark run finalized
    const { error: finalErr } = await client
      .from('generation_runs')
      .update({
        accepted_count: generatedQuestions.length,
        completed_at: new Date().toISOString(),
        error_message: runError,
        review_count: planTargets.length - generatedQuestions.length,
        status: finalStatus,
      })
      .eq('id', runId);

    if (finalErr) {
      console.error(
        '[QuestionGenerator] Failed to finalize generation run status:',
        finalErr.message,
      );
      throw new DatabasePersistenceError(
        `Failed to finalize generation run: ${finalErr.message}`,
        finalErr,
      );
    }

    return {
      acceptedCount: generatedQuestions.length,
      questions: generatedQuestions,
    };
  } catch (err: unknown) {
    const errorMsg =
      err instanceof Error ? err.message : 'Unknown generation error';
    const catchStatus =
      generatedQuestions.length > 0 ? 'NEEDS_REVIEW' : 'FAILED';
    const reviewCount = Math.max(
      0,
      planTargets.length - generatedQuestions.length,
    );
    try {
      await client
        .from('generation_runs')
        .update({
          accepted_count: generatedQuestions.length,
          completed_at: new Date().toISOString(),
          error_message: errorMsg,
          review_count: reviewCount,
          status: catchStatus,
        })
        .eq('id', runId);
    } catch (catchUpdateErr) {
      console.error(
        `[QuestionGenerator] Emergency fallback failed to persist terminal status for run ${runId}:`,
        catchUpdateErr,
      );
    }

    throw err;
  }
}
