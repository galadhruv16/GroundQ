import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { useSearchParams } from 'react-router-dom';
import type {
  BlueprintConfiguration,
  GeneratedQuestionItem,
  GenerationRun,
  Preset,
  PyqAnalysisPattern,
} from '@groundq/contracts';
import { useToast } from '../../hooks/useToast';
import { apiRequest } from '../../lib/api-client';
import { triggerBlobDownload } from '../../lib/download';
import { generationManager } from '../../app/services/generation-manager';
import {
  getCachedProject,
  updateProjectCache,
} from '../../app/services/session-store';
import {
  largestRemainderAllocate,
  rebalancePercentages,
} from '../../app/utils/distribution';
import type {
  InferenceProvider,
  ProjectInfo,
  ResourceItem,
  TopicWithSubtopics,
} from '../../types/domain';

export const AVAILABLE_STYLES = [
  {
    description: 'Realistic application scenario or hypothetical state',
    id: 'scenario',
    label: 'Scenario-Based',
  },
  {
    description: 'Rigorous step-by-step mathematical or algorithmic analysis',
    id: 'analytical',
    label: 'Direct Analytical',
  },
  {
    description: 'Explicit contrast and trade-off comparison between options',
    id: 'comparative',
    label: 'Comparative Case',
  },
  {
    description: 'Foundational syllabus concepts and principle definitions',
    id: 'conceptual',
    label: 'Direct Conceptual',
  },
  {
    description: 'In-depth situational case requiring structured deduction',
    id: 'case_based',
    label: 'Case-Based',
  },
  {
    description: 'Constructive protocol or system architecture design problem',
    id: 'design_synthesis',
    label: 'Design & Synthesis',
  },
] as const;

const TOPIC_MATCH_STOPWORDS = new Set([
  'and',
  'for',
  'from',
  'into',
  'the',
  'with',
]);

function tokenizeTopicName(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 3 && !TOPIC_MATCH_STOPWORDS.has(token));
}

export function matchPyqTopicDistribution(
  distribution: Record<string, number>,
  topics: TopicWithSubtopics[],
): { matchedIds: string[]; normalizedWeights: Record<string, number> } | null {
  const candidates: Array<{ id: string; lower: string; tokens: Set<string> }> =
    [];
  for (const mod of topics) {
    candidates.push({
      id: mod.id,
      lower: mod.name.trim().toLowerCase(),
      tokens: new Set(tokenizeTopicName(mod.name)),
    });
    for (const sub of mod.subtopics ?? []) {
      candidates.push({
        id: sub.id,
        lower: sub.name.trim().toLowerCase(),
        tokens: new Set(tokenizeTopicName(sub.name)),
      });
    }
  }

  if (candidates.length === 0) return null;

  const matchedRaw: Record<string, number> = {};
  for (const [pyqKey, rawWeight] of Object.entries(distribution)) {
    const weight = Number(rawWeight);
    if (!Number.isFinite(weight) || weight <= 0) continue;

    const pyqLower = pyqKey.trim().toLowerCase();
    if (!pyqLower) continue;
    const pyqTokens = tokenizeTopicName(pyqKey);

    let bestId: string | null = null;
    let bestScore = 0;

    for (const cand of candidates) {
      let score = 0;
      if (cand.lower === pyqLower) {
        score = 100;
      } else if (
        Math.min(cand.lower.length, pyqLower.length) >= 4 &&
        (cand.lower.includes(pyqLower) || pyqLower.includes(cand.lower))
      ) {
        score = 80;
      } else if (pyqTokens.length > 0 && cand.tokens.size > 0) {
        let overlap = 0;
        for (const tok of pyqTokens) {
          if (cand.tokens.has(tok)) overlap += 1;
        }
        const ratio = overlap / Math.min(pyqTokens.length, cand.tokens.size);
        if (overlap > 0 && ratio >= 0.5) {
          score = ratio * 60;
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestId = cand.id;
      }
    }

    if (bestId) {
      matchedRaw[bestId] = (matchedRaw[bestId] ?? 0) + weight;
    }
  }

  const matchedIds = Object.keys(matchedRaw);
  if (matchedIds.length === 0) return null;

  const normalizedWeights = largestRemainderAllocate(100, matchedRaw);
  return { matchedIds, normalizedWeights };
}

export function computeActiveTopicMap(
  topics: TopicWithSubtopics[],
  selectedTopicIds: Set<string>,
  topicWeights: Record<string, number>,
): Record<string, number> {
  const result: Record<string, number> = {};
  const knownIds = new Set<string>();

  for (const mod of topics) {
    knownIds.add(mod.id);
    const subtopics = mod.subtopics ?? [];
    for (const s of subtopics) knownIds.add(s.id);

    const modSelected = selectedTopicIds.has(mod.id);
    const selectedSubs = subtopics.filter((s) => selectedTopicIds.has(s.id));
    if (!modSelected && selectedSubs.length === 0) continue;

    const explicitSubs = selectedSubs.filter(
      (s) => typeof topicWeights[s.id] === 'number' && topicWeights[s.id]! > 0,
    );

    if (explicitSubs.length > 0) {
      for (const s of explicitSubs) {
        result[s.id] = topicWeights[s.id]!;
      }
      if (
        modSelected &&
        typeof topicWeights[mod.id] === 'number' &&
        topicWeights[mod.id]! > 0
      ) {
        result[mod.id] = topicWeights[mod.id]!;
      }
      continue;
    }

    const modWeight =
      typeof topicWeights[mod.id] === 'number' && topicWeights[mod.id]! > 0
        ? topicWeights[mod.id]!
        : 0;
    if (modWeight <= 0) continue;

    if (selectedSubs.length > 0) {
      const shares = largestRemainderAllocate(
        modWeight,
        Object.fromEntries(selectedSubs.map((s) => [s.id, 1])),
      );
      for (const [subId, share] of Object.entries(shares)) {
        if (share > 0) result[subId] = share;
      }
    } else {
      result[mod.id] = modWeight;
    }
  }

  // Preserve explicit positive weights for selected IDs outside current topics list (e.g. preset loaded early)
  for (const id of selectedTopicIds) {
    if (!knownIds.has(id)) {
      const w = topicWeights[id];
      if (typeof w === 'number' && w > 0) {
        result[id] = w;
      }
    }
  }

  return result;
}

export function useGenerationStudio(projectId: string | undefined) {
  const [searchParams] = useSearchParams();
  const pyqIdParam = searchParams.get('pyq_id') ?? searchParams.get('pyqId');
  const { dismissToast, showToast, toast } = useToast(4000);

  const cached = projectId ? getCachedProject(projectId) : null;
  const initialActiveGen = projectId
    ? generationManager.getActiveRun(projectId)
    : null;
  const isInitiallyActive = Boolean(
    initialActiveGen &&
    initialActiveGen.status !== 'COMPLETED' &&
    initialActiveGen.status !== 'FAILED' &&
    initialActiveGen.status !== 'NEEDS_REVIEW',
  );

  // PYQ Pattern state
  const [pyqPatterns, setPyqPatterns] = useState<PyqAnalysisPattern[]>([]);
  const [selectedPyqPattern, setSelectedPyqPattern] =
    useState<PyqAnalysisPattern | null>(null);

  // Project context state
  const [project, setProject] = useState<ProjectInfo | null>(
    (cached?.project as ProjectInfo | null) ?? null,
  );
  const [topics, setTopics] = useState<TopicWithSubtopics[]>(
    Array.isArray(cached?.topics) ? cached.topics : [],
  );
  const [resources, setResources] = useState<ResourceItem[]>(
    Array.isArray(cached?.resources) ? cached.resources : [],
  );
  const [presets, setPresets] = useState<Preset[]>([]);
  const [recentRuns, setRecentRuns] = useState<GenerationRun[]>([]);
  const [isLoading, setIsLoading] = useState(
    !Array.isArray(cached?.topics) || cached.topics.length === 0,
  );
  const [collapsedModuleIds, setCollapsedModuleIds] = useState<
    Record<string, boolean>
  >({});

  // Blueprint configuration
  const [activePresetName, setActivePresetName] =
    useState<string>('Balanced Exam Prep');
  const [questionCount, setQuestionCount] = useState<number>(() =>
    isInitiallyActive && initialActiveGen?.targetCount
      ? initialActiveGen.targetCount
      : 15,
  );
  const [topicWeights, setTopicWeights] = useState<Record<string, number>>({});
  const [selectedTopicIds, setSelectedTopicIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [bloomDistribution, setBloomDistribution] = useState<
    Record<string, number>
  >({
    analyze: 30,
    apply: 25,
    create: 5,
    evaluate: 15,
    remember: 10,
    understand: 15,
  });
  const [difficultyWeights, setDifficultyWeights] = useState<{
    easy: number;
    hard: number;
    medium: number;
  }>({
    easy: 20,
    hard: 30,
    medium: 50,
  });
  const [typeWeights, setTypeWeights] = useState<Record<string, number>>({
    long_answer: 20,
    mcq: 60,
    short_answer: 20,
  });
  const [stylesWeights, setStylesWeights] = useState<Record<string, number>>({
    analytical: 50,
    scenario: 50,
  });
  const [strictDeduplication, setStrictDeduplication] = useState(true);
  const [targetProvider, setTargetProvider] =
    useState<InferenceProvider>('ollama');
  const [targetModel, setTargetModel] = useState('mistral:latest');

  // Generation run execution state
  const [isGenerating, setIsGenerating] = useState(isInitiallyActive);
  const [currentRun, setCurrentRun] = useState<GenerationRun | null>(
    initialActiveGen
      ? ({
          accepted_count: initialActiveGen.generatedCount,
          id: initialActiveGen.runId,
          requested_count: initialActiveGen.targetCount,
          status: initialActiveGen.status,
        } as unknown as GenerationRun)
      : null,
  );
  const [activeStreamQuestion, setActiveStreamQuestion] =
    useState<GeneratedQuestionItem | null>(null);
  const [executionStep, setExecutionStep] = useState<number>(
    initialActiveGen ? initialActiveGen.step : 0,
  );

  // Save Preset modal state
  const [showSavePresetModal, setShowSavePresetModal] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');
  const [newPresetDesc, setNewPresetDesc] = useState('');

  const topicsRef = useRef<TopicWithSubtopics[]>(topics);
  useEffect(() => {
    topicsRef.current = topics;
  }, [topics]);

  const applyPyqPattern = useCallback(
    (pattern: PyqAnalysisPattern, availableTopics?: TopicWithSubtopics[]) => {
      setSelectedPyqPattern(pattern);
      setActivePresetName('PYQ Blueprint Synthesis');
      setQuestionCount(Math.min(pattern.total_detected_questions || 15, 25));
      setBloomDistribution({ ...pattern.bloom_distribution });
      setTypeWeights({ ...pattern.format_distribution });
      setDifficultyWeights({ ...pattern.difficulty_distribution });

      const topicMatch = matchPyqTopicDistribution(
        pattern.topic_distribution ?? {},
        availableTopics ?? topicsRef.current,
      );
      if (topicMatch) {
        setTopicWeights(topicMatch.normalizedWeights);
        setSelectedTopicIds(new Set(topicMatch.matchedIds));
        showToast(
          `Calibrated from PYQ Blueprint: ${pattern.resource_name} (${pattern.total_detected_questions} Qs · ${pattern.detected_marks_total} Marks · ${topicMatch.matchedIds.length} topics matched)`,
          'info',
        );
      } else {
        showToast(
          `Calibrated from PYQ Blueprint: ${pattern.resource_name} (${pattern.total_detected_questions} Qs · ${pattern.detected_marks_total} Marks · no matching project topics; existing topic selection preserved)`,
          'info',
        );
      }
    },
    [showToast],
  );

  // Parallel initial data loading with AbortController
  useEffect(() => {
    if (!projectId) return;
    const controller = new AbortController();

    async function loadData() {
      try {
        const [
          projectResult,
          resourcesResult,
          topicsResult,
          presetsResult,
          runsResult,
          pyqResult,
        ] = await Promise.allSettled([
          apiRequest<{ data?: ProjectInfo }>(`/projects/${projectId}`, {
            signal: controller.signal,
          }),
          apiRequest<{ data?: ResourceItem[] }>(
            `/projects/${projectId}/resources`,
            { signal: controller.signal },
          ),
          apiRequest<{ data?: TopicWithSubtopics[] }>(
            `/projects/${projectId}/topics`,
            { signal: controller.signal },
          ),
          apiRequest<{ data?: Preset[] }>(`/projects/${projectId}/presets`, {
            signal: controller.signal,
          }),
          apiRequest<{ data?: GenerationRun[] }>(
            `/projects/${projectId}/generation-runs`,
            { signal: controller.signal },
          ),
          apiRequest<{ data?: PyqAnalysisPattern[] }>(
            `/projects/${projectId}/pyq-patterns`,
            { signal: controller.signal },
          ),
        ]);

        if (controller.signal.aborted) return;

        const loadedProject =
          projectResult.status === 'fulfilled'
            ? (projectResult.value?.data ?? null)
            : null;
        if (loadedProject) setProject(loadedProject);

        const loadedResources =
          resourcesResult.status === 'fulfilled' &&
          Array.isArray(resourcesResult.value?.data)
            ? resourcesResult.value.data
            : undefined;
        if (loadedResources) setResources(loadedResources);

        const loadedTopics =
          topicsResult.status === 'fulfilled' &&
          Array.isArray(topicsResult.value?.data)
            ? topicsResult.value.data
            : undefined;

        if (loadedTopics) {
          setTopics(loadedTopics);
          const initialWeights: Record<string, number> = {};
          const initialSelected = new Set<string>();
          const topicCount = loadedTopics.length;
          const baseShare = topicCount > 0 ? Math.floor(100 / topicCount) : 0;
          const remainder = topicCount > 0 ? 100 - baseShare * topicCount : 0;
          loadedTopics.forEach((t, idx) => {
            initialSelected.add(t.id);
            (t.subtopics ?? []).forEach((s) => initialSelected.add(s.id));
            initialWeights[t.id] = baseShare + (idx < remainder ? 1 : 0);
          });
          setTopicWeights(initialWeights);
          setSelectedTopicIds(initialSelected);
        }

        if (loadedProject || loadedResources || loadedTopics) {
          updateProjectCache(projectId!, {
            ...(loadedProject ? { project: loadedProject } : {}),
            ...(loadedResources ? { resources: loadedResources } : {}),
            ...(loadedTopics ? { topics: loadedTopics } : {}),
          });
        }

        if (
          presetsResult.status === 'fulfilled' &&
          Array.isArray(presetsResult.value?.data)
        ) {
          setPresets(presetsResult.value.data);
        }

        if (
          runsResult.status === 'fulfilled' &&
          Array.isArray(runsResult.value?.data)
        ) {
          setRecentRuns(runsResult.value.data);
        }

        const loadedPatterns =
          pyqResult.status === 'fulfilled' &&
          Array.isArray(pyqResult.value?.data)
            ? pyqResult.value.data
            : [];
        setPyqPatterns(loadedPatterns);

        if (pyqIdParam && loadedPatterns.length > 0) {
          const matched =
            loadedPatterns.find((p) => p.resource_id === pyqIdParam) ||
            loadedPatterns[0];
          if (matched) {
            applyPyqPattern(matched, loadedTopics ?? []);
          }
        } else if (pyqIdParam) {
          try {
            const singlePyqRes = await apiRequest<{
              data?: PyqAnalysisPattern;
            }>(`/projects/${projectId}/resources/${pyqIdParam}/analyze-pyq`, {
              method: 'POST',
              signal: controller.signal,
            });
            if (singlePyqRes?.data && !controller.signal.aborted) {
              setPyqPatterns([singlePyqRes.data]);
              applyPyqPattern(singlePyqRes.data, loadedTopics ?? []);
            }
          } catch (pyqErr) {
            if (!(
              pyqErr instanceof DOMException && pyqErr.name === 'AbortError'
            )) {
              showToast(
                pyqErr instanceof Error
                  ? `PYQ blueprint analysis failed: ${pyqErr.message}`
                  : 'Failed to analyze the selected PYQ blueprint.',
                'error',
              );
            }
          }
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    void loadData();
    return () => controller.abort();
  }, [applyPyqPattern, projectId, pyqIdParam, showToast]);

  // Subscribe to background generation manager (only sync questionCount while active)
  useEffect(() => {
    if (!projectId) return;

    const unsubscribe = generationManager.subscribe(
      projectId,
      async (state) => {
        const active =
          state.status !== 'COMPLETED' &&
          state.status !== 'FAILED' &&
          state.status !== 'NEEDS_REVIEW';
        setIsGenerating(active);
        setExecutionStep(state.step);
        setCurrentRun(
          (prev) =>
            ({
              ...(prev ?? ({} as GenerationRun)),
              accepted_count: state.generatedCount,
              error_message: state.error || prev?.error_message,
              id: state.runId,
              requested_count: state.targetCount || prev?.requested_count,
              status: state.status,
            }) as GenerationRun,
        );
        if (active && state.targetCount > 0) {
          setQuestionCount(state.targetCount);
        }

        if (!active) {
          try {
            const [runsRes, qRes] = await Promise.all([
              apiRequest<{ data?: GenerationRun[] }>(
                `/projects/${projectId}/generation-runs`,
              ),
              apiRequest<{
                data?: Array<{
                  current_version?: {
                    bloom_levels?: { name: string } | null;
                    difficulty_levels?: { name: string } | null;
                    model_answer?: string | null;
                    question_options?: GeneratedQuestionItem['options'];
                    question_styles?: { name: string } | null;
                    question_text?: string;
                    question_types?: { name: string } | null;
                  };
                  id: string;
                }>;
              }>(
                `/projects/${projectId}/generation-runs/${state.runId}/questions`,
              ),
            ]);
            if (Array.isArray(runsRes?.data)) setRecentRuns(runsRes.data);
            if (Array.isArray(qRes?.data) && qRes.data.length > 0) {
              const first = qRes.data[0]!;
              const version = first.current_version;
              setActiveStreamQuestion({
                bloom_level: version?.bloom_levels?.name || 'Analyze',
                difficulty: version?.difficulty_levels?.name || 'Hard',
                id: first.id,
                model_answer: version?.model_answer ?? undefined,
                options: version?.question_options,
                question_type:
                  version?.question_types?.name || 'Multiple Choice',
                status: 'AVAILABLE',
                stem: version?.question_text || '',
                style: version?.question_styles?.name || 'Scenario',
                version_number: 1,
              });
            }
          } catch {
            // Non-fatal post-completion telemetry fetch failure
          }
        }
      },
    );

    return () => unsubscribe();
  }, [projectId]);

  const handleToggleStyle = useCallback(
    (styleId: string) => {
      const activeKeys = Object.entries(stylesWeights)
        .filter(([, w]) => typeof w === 'number' && w > 0)
        .map(([k]) => k);

      const isCurrentlyActive = (stylesWeights[styleId] || 0) > 0;

      if (isCurrentlyActive) {
        if (activeKeys.length <= 1) {
          showToast(
            'At least one style constraint must remain active.',
            'info',
          );
          return;
        }
        const remaining = activeKeys.filter((k) => k !== styleId);
        const share = Math.floor(100 / remaining.length);
        const rem = 100 - share * remaining.length;
        const next: Record<string, number> = {};
        for (const k of Object.keys(stylesWeights)) {
          next[k] = 0;
        }
        remaining.forEach((k, idx) => {
          next[k] = share + (idx < rem ? 1 : 0);
        });
        setStylesWeights(next);
        showToast('Deactivated style constraint.', 'info');
      } else {
        const nextActive = [...activeKeys, styleId];
        const share = Math.floor(100 / nextActive.length);
        const rem = 100 - share * nextActive.length;
        const next: Record<string, number> = { ...stylesWeights };
        for (const k of Object.keys(next)) {
          next[k] = 0;
        }
        nextActive.forEach((k, idx) => {
          next[k] = share + (idx < rem ? 1 : 0);
        });
        setStylesWeights(next);
        showToast('Activated style constraint.', 'info');
      }
    },
    [showToast, stylesWeights],
  );

  const handleDifficultySliderChange = useCallback(
    (key: 'easy' | 'medium' | 'hard', value: number) => {
      setDifficultyWeights((prev) => rebalancePercentages(prev, key, value));
    },
    [],
  );

  const handleDifficultyItemCountChange = useCallback(
    (key: 'easy' | 'medium' | 'hard', items: number) => {
      if (questionCount <= 0) return;
      const clampedItems = Math.max(
        0,
        Math.min(questionCount, Math.round(Number.isFinite(items) ? items : 0)),
      );
      const pct = Math.round((clampedItems / questionCount) * 100);
      setDifficultyWeights((prev) => rebalancePercentages(prev, key, pct));
    },
    [questionCount],
  );

  const handleTypeSliderChange = useCallback((key: string, value: number) => {
    setTypeWeights((prev) => rebalancePercentages(prev, key, value));
  }, []);

  const handleTypeItemCountChange = useCallback(
    (key: string, items: number) => {
      if (questionCount <= 0) return;
      const clampedItems = Math.max(
        0,
        Math.min(questionCount, Math.round(Number.isFinite(items) ? items : 0)),
      );
      const pct = Math.round((clampedItems / questionCount) * 100);
      setTypeWeights((prev) => rebalancePercentages(prev, key, pct));
    },
    [questionCount],
  );

  const handleBloomChange = useCallback((key: string, value: number) => {
    setBloomDistribution((prev) => rebalancePercentages(prev, key, value));
  }, []);

  const handleSelectPreset = useCallback(
    (presetName: string) => {
      if (presetName !== 'PYQ Blueprint Synthesis') {
        setActivePresetName(presetName);
      }

      if (presetName === 'Balanced Exam Prep') {
        setQuestionCount(15);
        setBloomDistribution({
          analyze: 30,
          apply: 25,
          create: 5,
          evaluate: 15,
          remember: 10,
          understand: 15,
        });
        setDifficultyWeights({ easy: 20, hard: 30, medium: 50 });
        setTypeWeights({ long_answer: 20, mcq: 50, short_answer: 30 });
        showToast(
          'Loaded archetype: Balanced Exam Prep (15 Questions)',
          'info',
        );
      } else if (presetName === 'High-Order Analytical') {
        setQuestionCount(10);
        setBloomDistribution({
          analyze: 40,
          apply: 20,
          create: 10,
          evaluate: 20,
          remember: 0,
          understand: 10,
        });
        setDifficultyWeights({ easy: 0, hard: 60, medium: 40 });
        setTypeWeights({ long_answer: 30, mcq: 40, short_answer: 30 });
        showToast(
          'Loaded archetype: High-Order Analytical (10 Questions)',
          'info',
        );
      } else if (presetName === 'Foundational Recall') {
        setQuestionCount(20);
        setBloomDistribution({
          analyze: 0,
          apply: 20,
          create: 0,
          evaluate: 0,
          remember: 40,
          understand: 40,
        });
        setDifficultyWeights({ easy: 50, hard: 10, medium: 40 });
        setTypeWeights({ long_answer: 0, mcq: 80, short_answer: 20 });
        showToast(
          'Loaded archetype: Foundational Recall (20 Questions)',
          'info',
        );
      } else if (presetName === 'PYQ Blueprint Synthesis') {
        if (pyqPatterns.length > 0) {
          applyPyqPattern(selectedPyqPattern || pyqPatterns[0]!);
        } else {
          showToast(
            'No analyzed PYQ paper found. Upload a Past Year Question Paper (PYQ) in Resources first.',
            'info',
          );
        }
      } else {
        showToast('Custom Blueprint unlocked for manual calibration.', 'info');
      }
    },
    [applyPyqPattern, pyqPatterns, selectedPyqPattern, showToast],
  );

  const handleLoadCustomPreset = useCallback(
    (customPreset: Preset) => {
      setActivePresetName(customPreset.name);
      const cfg = customPreset.configuration;
      if (cfg.question_count) setQuestionCount(cfg.question_count);
      if (cfg.bloom) setBloomDistribution(cfg.bloom);
      if (cfg.difficulty) {
        setDifficultyWeights({
          easy: cfg.difficulty.easy ?? 20,
          hard: cfg.difficulty.hard ?? 30,
          medium: cfg.difficulty.medium ?? 50,
        });
      }
      if (cfg.types) setTypeWeights(cfg.types);
      if (cfg.styles) setStylesWeights(cfg.styles);
      if (cfg.topics && Object.keys(cfg.topics).length > 0) {
        setTopicWeights(cfg.topics);
        setSelectedTopicIds(new Set(Object.keys(cfg.topics)));
      }
      if (cfg.duplicate_policy) {
        setStrictDeduplication(cfg.duplicate_policy === 'PREVENT');
      }
      if (cfg.model_provider) setTargetProvider(cfg.model_provider);
      if (cfg.model_name) setTargetModel(cfg.model_name);
      showToast(`Loaded custom preset: ${customPreset.name}`, 'info');
    },
    [showToast],
  );

  const buildActiveTopicMap = useCallback(() => {
    return computeActiveTopicMap(topics, selectedTopicIds, topicWeights);
  }, [selectedTopicIds, topicWeights, topics]);

  const handleStartGeneration = useCallback(async () => {
    if (!projectId) return;
    setIsGenerating(true);
    setExecutionStep(1);

    const config: BlueprintConfiguration = {
      bloom: bloomDistribution,
      difficulty: difficultyWeights,
      duplicate_policy: strictDeduplication ? 'PREVENT' : 'ALLOW',
      model_name: targetModel,
      model_provider: targetProvider,
      question_count: questionCount,
      styles: stylesWeights,
      temperature: targetProvider === 'ollama' ? 0.2 : 0.15,
      topics: buildActiveTopicMap(),
      types: typeWeights,
    };

    try {
      const res = await apiRequest<{ data: GenerationRun }>(
        `/projects/${projectId}/generation-runs`,
        {
          body: JSON.stringify({
            configuration: config,
            model_name: targetModel,
            model_provider: targetProvider,
          }),
          method: 'POST',
        },
      );

      setCurrentRun(res.data);
      generationManager.registerRun(projectId, res.data.id, questionCount);
      showToast(
        `Synthesis pipeline started: ${questionCount} questions requested.`,
        'success',
      );
    } catch (err: unknown) {
      setIsGenerating(false);
      setExecutionStep(0);
      showToast(
        err instanceof Error ? err.message : 'Failed to start generation.',
        'error',
      );
    }
  }, [
    bloomDistribution,
    buildActiveTopicMap,
    difficultyWeights,
    projectId,
    questionCount,
    showToast,
    strictDeduplication,
    stylesWeights,
    targetModel,
    targetProvider,
    typeWeights,
  ]);

  const handleSavePreset = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      if (!projectId || !newPresetName.trim()) return;

      const config: BlueprintConfiguration = {
        bloom: bloomDistribution,
        difficulty: difficultyWeights,
        duplicate_policy: strictDeduplication ? 'PREVENT' : 'ALLOW',
        model_name: targetModel,
        model_provider: targetProvider,
        question_count: questionCount,
        styles: stylesWeights,
        temperature: targetProvider === 'ollama' ? 0.2 : 0.15,
        topics: buildActiveTopicMap(),
        types: typeWeights,
      };

      try {
        const res = await apiRequest<{ data: Preset }>(
          `/projects/${projectId}/presets`,
          {
            body: JSON.stringify({
              configuration: config,
              description: newPresetDesc.trim() || undefined,
              name: newPresetName.trim(),
            }),
            method: 'POST',
          },
        );

        setPresets((prev) => [res.data, ...prev]);
        setShowSavePresetModal(false);
        setNewPresetName('');
        setNewPresetDesc('');
        showToast(`Saved preset "${res.data.name}" successfully.`, 'success');
      } catch (err: unknown) {
        showToast(
          err instanceof Error ? err.message : 'Failed to save preset.',
          'error',
        );
      }
    },
    [
      bloomDistribution,
      buildActiveTopicMap,
      difficultyWeights,
      newPresetDesc,
      newPresetName,
      projectId,
      questionCount,
      showToast,
      strictDeduplication,
      stylesWeights,
      targetModel,
      targetProvider,
      typeWeights,
    ],
  );

  const handleArchivePreset = useCallback(
    async (presetId: string) => {
      if (!projectId) return;
      const prevPresets = presets;
      const target = presets.find((p) => p.id === presetId);
      setPresets((curr) => curr.filter((p) => p.id !== presetId));
      try {
        await apiRequest(`/projects/${projectId}/presets/${presetId}/archive`, {
          method: 'POST',
          requireAuth: true,
        });
        showToast(
          `Archived preset${target ? ` "${target.name}"` : ''}.`,
          'info',
        );
      } catch (err: unknown) {
        setPresets(prevPresets);
        showToast(
          err instanceof Error ? err.message : 'Failed to archive preset.',
          'error',
        );
      }
    },
    [presets, projectId, showToast],
  );

  const handleExportSpec = useCallback(() => {
    const config = {
      blueprint_name: activePresetName,
      exported_at: new Date().toISOString(),
      project_id: projectId,
      spec: {
        bloom: bloomDistribution,
        difficulty: difficultyWeights,
        duplicate_policy: strictDeduplication ? 'PREVENT' : 'ALLOW',
        model: targetModel,
        question_count: questionCount,
        styles: stylesWeights,
        temperature: targetProvider === 'ollama' ? 0.2 : 0.15,
        topics: buildActiveTopicMap(),
        types: typeWeights,
      },
    };
    triggerBlobDownload(
      JSON.stringify(config, null, 2),
      `groundq-blueprint-${activePresetName.toLowerCase().replace(/\s+/g, '-')}.json`,
      'application/json',
    );
    showToast('Blueprint specification exported as JSON.', 'success');
  }, [
    activePresetName,
    bloomDistribution,
    buildActiveTopicMap,
    difficultyWeights,
    projectId,
    questionCount,
    showToast,
    strictDeduplication,
    stylesWeights,
    targetModel,
    typeWeights,
  ]);

  const difficultyItemCounts = useMemo(
    () => largestRemainderAllocate(questionCount, difficultyWeights),
    [difficultyWeights, questionCount],
  );

  const typeItemCounts = useMemo(
    () =>
      largestRemainderAllocate(questionCount, {
        long_answer: typeWeights.long_answer ?? 0,
        mcq: typeWeights.mcq ?? 0,
        short_answer: typeWeights.short_answer ?? 0,
      }),
    [questionCount, typeWeights],
  );

  const readyResourcesCount = useMemo(
    () => resources.filter((r) => r.status === 'READY').length,
    [resources],
  );
  const totalChunksCount = useMemo(
    () => topics.reduce((acc, t) => acc + (t.chunk_count || 0), 0),
    [topics],
  );
  const totalSubtopicsCount = useMemo(
    () => topics.reduce((acc, t) => acc + (t.subtopics?.length || 0), 0),
    [topics],
  );

  return {
    activePresetName,
    activeStreamQuestion,
    applyPyqPattern,
    bloomDistribution,
    collapsedModuleIds,
    currentRun,
    difficultyItemCounts,
    difficultyWeights,
    dismissToast,
    executionStep,
    handleArchivePreset,
    handleBloomChange,
    handleDifficultyItemCountChange,
    handleDifficultySliderChange,
    handleExportSpec,
    handleLoadCustomPreset,
    handleSavePreset,
    handleSelectPreset,
    handleStartGeneration,
    handleToggleStyle,
    handleTypeItemCountChange,
    handleTypeSliderChange,
    isGenerating,
    isLoading,
    newPresetDesc,
    newPresetName,
    presets,
    project,
    pyqPatterns,
    questionCount,
    readyResourcesCount,
    recentRuns,
    resources,
    selectedPyqPattern,
    selectedTopicIds,
    setBloomDistribution,
    setCollapsedModuleIds,
    setDifficultyWeights,
    setNewPresetDesc,
    setNewPresetName,
    setQuestionCount,
    setSelectedTopicIds,
    setShowSavePresetModal,
    setStrictDeduplication,
    setTargetModel,
    setTargetProvider,
    setTopicWeights,
    setTypeWeights,
    showSavePresetModal,
    strictDeduplication,
    stylesWeights,
    targetModel,
    targetProvider,
    toast,
    topicWeights,
    topics,
    totalChunksCount,
    totalSubtopicsCount,
    typeItemCounts,
    typeWeights,
  };
}
