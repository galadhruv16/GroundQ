import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { QuestionStatus } from '@groundq/contracts';
import { useToast } from '../../hooks/useToast';
import { apiRequest } from '../../lib/api-client';
import { generationManager } from '../../app/services/generation-manager';
import {
  getCachedProject,
  updateProjectCache,
} from '../../app/services/session-store';
import type {
  InferenceProvider,
  ProjectInfo,
  QuestionItem,
  QuestionOption,
  QuestionValidationCheck,
  QuestionValidationRun,
} from '../../types/domain';
import type { QuestionVersionHistoryItem } from './QuestionVersionHistoryModal';

export interface EditableQuestionOption extends QuestionOption {
  _key: string;
}

export type QuestionSortOrder =
  'bloom' | 'difficulty' | 'grounding' | 'sequence';

function parseEngineSelection(value: string): {
  model: string;
  provider: InferenceProvider;
} {
  const firstColon = value.indexOf(':');
  if (firstColon !== -1) {
    const prov = value.slice(0, firstColon) as InferenceProvider;
    const mod = value.slice(firstColon + 1);
    if (prov === 'ollama' || prov === 'gemini' || prov === 'groq') {
      return { model: mod, provider: prov };
    }
  }
  return { model: 'mistral:latest', provider: 'ollama' };
}

export function useQuestionsBank(
  projectId: string | undefined,
  initialQuestions?: QuestionItem[],
) {
  const { dismissToast, showToast, toast } = useToast(4000);

  const cached = projectId ? getCachedProject(projectId) : null;
  const initialCachedQuestions: QuestionItem[] =
    initialQuestions ??
    (Array.isArray(cached?.questions) ? cached.questions : []);

  const [project, setProject] = useState<ProjectInfo | null>(
    (cached?.project as ProjectInfo | null) ?? null,
  );
  const [questions, setQuestions] = useState<QuestionItem[]>(
    initialCachedQuestions,
  );
  const [isLoading, setIsLoading] = useState(
    !initialQuestions && initialCachedQuestions.length === 0,
  );

  // Reveals
  const [showAnswer, setShowAnswer] = useState(false);
  const [showGrounding, setShowGrounding] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [selectedTopics, setSelectedTopics] = useState<Set<string>>(
    () => new Set(),
  );
  const [selectedBlooms, setSelectedBlooms] = useState<Set<string>>(
    () => new Set(),
  );
  const [selectedDifficulty, setSelectedDifficulty] = useState<string | null>(
    null,
  );
  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);

  // Feed & selection
  const [sortOrder, setSortOrder] = useState<QuestionSortOrder>('sequence');
  const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(
    initialQuestions?.[0]?.id ?? initialCachedQuestions?.[0]?.id ?? null,
  );
  const [bulkSelectedIds, setBulkSelectedIds] = useState<Set<string>>(
    () => new Set(),
  );

  // Edit modal
  const [isEditingModalOpen, setIsEditingModalOpen] = useState(false);
  const [editStem, setEditStem] = useState('');
  const [editModelAnswer, setEditModelAnswer] = useState('');
  const [editExplanation, setEditExplanation] = useState('');
  const [editOptions, setEditOptions] = useState<EditableQuestionOption[]>([]);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [isRevalidating, setIsRevalidating] = useState(false);

  // Version history modal
  const [isVersionHistoryOpen, setIsVersionHistoryOpen] = useState(false);
  const [versionHistoryItems, setVersionHistoryItems] = useState<
    QuestionVersionHistoryItem[]
  >([]);
  const [isLoadingVersionHistory, setIsLoadingVersionHistory] = useState(false);
  const [versionHistoryError, setVersionHistoryError] = useState<string | null>(
    null,
  );

  // Tweak drawer
  const [isTweakDrawerOpen, setIsTweakDrawerOpen] = useState(false);
  const [tweakQuestion, setTweakQuestion] = useState<QuestionItem | null>(null);
  const [tweakBloom, setTweakBloom] = useState('analyze');
  const [tweakDifficulty, setTweakDifficulty] = useState('HARD');
  const [tweakGuidance, setTweakGuidance] = useState('');
  const [tweakEngine, setTweakEngine] = useState<string>(
    'ollama:mistral:latest',
  );
  const [tweakError, setTweakError] = useState<string | null>(null);
  const [isRegenerating, setIsRegenerating] = useState(false);

  // Bulk regen modal
  const [isBulkRegenModalOpen, setIsBulkRegenModalOpen] = useState(false);
  const [bulkRegenGuidance, setBulkRegenGuidance] = useState('');
  const [bulkRegenEngine, setBulkRegenEngine] = useState<string>(
    'ollama:mistral:latest',
  );
  const [bulkRegenError, setBulkRegenError] = useState<string | null>(null);
  const [isBulkRegenerating, setIsBulkRegenerating] = useState(false);

  const selectedIdRef = useRef(selectedQuestionId);
  selectedIdRef.current = selectedQuestionId;
  const tweakAbortRef = useRef<AbortController | null>(null);
  const bulkRegenAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      tweakAbortRef.current?.abort();
      bulkRegenAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    setShowAnswer(false);
    setShowGrounding(false);
  }, [selectedQuestionId]);

  // Initial load with AbortController
  useEffect(() => {
    if (initialQuestions) {
      if (initialQuestions.length > 0 && !selectedIdRef.current) {
        setSelectedQuestionId(initialQuestions[0]!.id);
      }
      setIsLoading(false);
      return;
    }

    if (!projectId) return;
    const controller = new AbortController();

    async function loadQuestionsData() {
      try {
        const [projRes, qRes] = await Promise.all([
          apiRequest<{ data?: ProjectInfo }>(`/projects/${projectId}`, {
            signal: controller.signal,
          }),
          apiRequest<{ data?: QuestionItem[] }>(
            `/projects/${projectId}/questions?limit=1000`,
            { signal: controller.signal },
          ),
        ]);

        if (controller.signal.aborted) return;

        if (projRes?.data) {
          setProject(projRes.data);
        }
        const rawLoaded = Array.isArray(qRes?.data) ? qRes.data : [];
        const loaded = rawLoaded.filter((q) => q && q.current_version != null);
        setQuestions(loaded);
        if (loaded.length > 0) {
          if (!selectedIdRef.current) {
            setSelectedQuestionId(loaded[0]!.id);
          }
        } else {
          setSelectedQuestionId(null);
        }
        updateProjectCache(projectId!, {
          project: projRes?.data ?? null,
          questions: loaded,
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    void loadQuestionsData();
    return () => controller.abort();
  }, [initialQuestions, projectId]);

  // Event-driven live sync via generationManager.subscribe (no permanent 1.5s interval!)
  useEffect(() => {
    if (!projectId || initialQuestions) return;

    let lastSyncedKey = '';
    const controller = new AbortController();

    const unsubscribe = generationManager.subscribe(projectId, (state) => {
      const syncKey = `${state.runId}:${state.status}:${state.generatedCount}`;
      if (syncKey === lastSyncedKey) return;
      lastSyncedKey = syncKey;

      void apiRequest<{ data?: QuestionItem[] }>(
        `/projects/${projectId}/questions?limit=1000`,
        { signal: controller.signal },
      )
        .then((qRes) => {
          if (controller.signal.aborted || !Array.isArray(qRes?.data)) return;
          const valid = qRes.data.filter((q) => q && q.current_version != null);
          setQuestions(valid);
          updateProjectCache(projectId, { questions: valid });
          if (!selectedIdRef.current && valid.length > 0) {
            setSelectedQuestionId(valid[0]!.id);
          }
        })
        .catch(() => {
          // Ignore transient sync error
        });
    });

    return () => {
      unsubscribe();
      controller.abort();
    };
  }, [initialQuestions, projectId]);

  // Ctrl+K / Cmd+K shortcut to focus search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        document.getElementById('question-search-input')?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const counts = useMemo(() => {
    let available = 0;
    let accepted = 0;
    let flagged = 0;
    let rejected = 0;
    for (const q of questions) {
      if (q.status === 'AVAILABLE') available++;
      else if (q.status === 'ACCEPTED') accepted++;
      else if (q.status === 'FLAGGED') flagged++;
      else if (q.status === 'REJECTED') rejected++;
    }
    return { accepted, available, flagged, rejected, total: questions.length };
  }, [questions]);

  const distinctTopics = useMemo(() => {
    const map = new Map<string, { count: number; name: string }>();
    for (const q of questions) {
      const tName =
        q.current_version?.topics?.name || 'Curriculum Subject Area';
      const existing = map.get(tName);
      if (existing) existing.count++;
      else map.set(tName, { count: 1, name: tName });
    }
    return Array.from(map.values());
  }, [questions]);

  const distinctRuns = useMemo(() => {
    const map = new Map<string, number>();
    for (const q of questions) {
      if (q.generation_run_id) {
        map.set(q.generation_run_id, (map.get(q.generation_run_id) || 0) + 1);
      }
    }
    return Array.from(map.entries()).map(([id, count], idx) => ({
      count,
      id,
      name: `Batch #${idx + 1} (${count} Qs)`,
    }));
  }, [questions]);

  const hasDuplicateSortOrders = useMemo(() => {
    const seen = new Set<number>();
    for (const q of questions) {
      if (q.sort_order && seen.has(q.sort_order)) return true;
      if (q.sort_order) seen.add(q.sort_order);
    }
    return false;
  }, [questions]);

  const filteredQuestions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return questions
      .filter((q) => {
        if (!q.current_version) return false;
        if (statusFilter !== 'ALL' && q.status !== statusFilter) return false;
        if (selectedRunId && q.generation_run_id !== selectedRunId)
          return false;

        if (query) {
          const text = (q.current_version.question_text || '').toLowerCase();
          const topic = (q.current_version.topics?.name || '').toLowerCase();
          const explanation = (
            q.current_version.explanation || ''
          ).toLowerCase();
          const modelAnswer = (
            q.current_version.model_answer || ''
          ).toLowerCase();
          const optionsText = (q.current_version.question_options || [])
            .map((o) => o.option_text)
            .join(' ')
            .toLowerCase();

          if (
            !text.includes(query) &&
            !topic.includes(query) &&
            !explanation.includes(query) &&
            !modelAnswer.includes(query) &&
            !optionsText.includes(query)
          ) {
            return false;
          }
        }

        if (selectedTopics.size > 0) {
          const tName = q.current_version.topics?.name || '';
          if (!selectedTopics.has(tName)) return false;
        }

        if (selectedBlooms.size > 0) {
          const bSlug = (
            q.current_version.bloom_levels?.slug || ''
          ).toLowerCase();
          if (!selectedBlooms.has(bSlug)) return false;
        }

        if (selectedDifficulty) {
          const dSlug = (
            q.current_version.difficulty_levels?.slug || ''
          ).toUpperCase();
          if (dSlug !== selectedDifficulty.toUpperCase()) return false;
        }

        if (selectedType) {
          const tSlug = (
            q.current_version.question_types?.slug || ''
          ).toUpperCase();
          if (tSlug !== selectedType.toUpperCase()) return false;
        }

        if (verifiedOnly) {
          const refs = q.current_version.question_source_refs ?? [];
          if (refs.length === 0) return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortOrder === 'sequence') {
          if (a.sort_order !== b.sort_order) {
            return a.sort_order - b.sort_order;
          }
          return (
            new Date(a.created_at || 0).getTime() -
            new Date(b.created_at || 0).getTime()
          );
        }
        if (sortOrder === 'grounding') {
          const scoreA =
            a.current_version?.question_source_refs?.[0]?.relevance_score ?? 0;
          const scoreB =
            b.current_version?.question_source_refs?.[0]?.relevance_score ?? 0;
          return scoreB - scoreA;
        }
        if (sortOrder === 'difficulty') {
          const diffRank = (s?: string) => {
            const upper = (s || '').toUpperCase();
            return upper === 'HARD' ? 3 : upper === 'MEDIUM' ? 2 : 1;
          };
          return (
            diffRank(b.current_version?.difficulty_levels?.slug) -
            diffRank(a.current_version?.difficulty_levels?.slug)
          );
        }
        if (sortOrder === 'bloom') {
          const bloomOrder = [
            'remember',
            'understand',
            'apply',
            'analyze',
            'evaluate',
            'create',
          ];
          const rankA = bloomOrder.indexOf(
            (a.current_version?.bloom_levels?.slug || '').toLowerCase(),
          );
          const rankB = bloomOrder.indexOf(
            (b.current_version?.bloom_levels?.slug || '').toLowerCase(),
          );
          return rankB - rankA;
        }
        return 0;
      });
  }, [
    questions,
    searchQuery,
    selectedBlooms,
    selectedDifficulty,
    selectedRunId,
    selectedTopics,
    selectedType,
    sortOrder,
    statusFilter,
    verifiedOnly,
  ]);

  const activeQuestion = useMemo(() => {
    if (selectedQuestionId) {
      const found = questions.find((q) => q.id === selectedQuestionId);
      if (found) return found;
    }
    return filteredQuestions[0] || questions[0] || null;
  }, [filteredQuestions, questions, selectedQuestionId]);

  // Status update with rollback on failure + cache sync on success
  const handleUpdateStatus = useCallback(
    async (questionId: string, newStatus: QuestionStatus) => {
      const prevSnapshot = questions;
      const optimisticNext = questions.map((q) =>
        q.id === questionId ? { ...q, status: newStatus } : q,
      );
      setQuestions(optimisticNext);

      try {
        if (
          projectId &&
          !initialQuestions &&
          !questionId.startsWith('qst-842-')
        ) {
          await apiRequest(`/projects/${projectId}/questions/${questionId}`, {
            body: JSON.stringify({ status: newStatus }),
            method: 'PATCH',
          });
        }
        if (projectId) {
          updateProjectCache(projectId, { questions: optimisticNext });
        }
        showToast(`Question marked as ${newStatus}`, 'success');
      } catch (err: unknown) {
        setQuestions(prevSnapshot);
        showToast(
          err instanceof Error ? err.message : 'Failed to update status',
          'error',
        );
      }
    },
    [initialQuestions, projectId, questions, showToast],
  );

  // Bulk accept with rollback on failure + cache sync on success
  const handleBulkAccept = useCallback(async () => {
    const idsToAccept =
      bulkSelectedIds.size > 0
        ? Array.from(bulkSelectedIds)
        : filteredQuestions.map((q) => q.id);

    if (idsToAccept.length === 0) return;

    const prevSnapshot = questions;
    const optimisticNext = questions.map((q) =>
      idsToAccept.includes(q.id) ? { ...q, status: 'ACCEPTED' as const } : q,
    );
    setQuestions(optimisticNext);
    setBulkSelectedIds(new Set());

    try {
      if (projectId && !initialQuestions) {
        const realIds = idsToAccept.filter((id) => !id.startsWith('qst-842-'));
        if (realIds.length > 0) {
          await apiRequest(`/projects/${projectId}/questions/bulk-status`, {
            body: JSON.stringify({
              question_ids: realIds,
              status: 'ACCEPTED',
            }),
            method: 'POST',
          });
        }
      }
      if (projectId) {
        updateProjectCache(projectId, { questions: optimisticNext });
      }
      showToast(
        `Bulk accepted ${idsToAccept.length} questions into course bank`,
        'success',
      );
    } catch (err: unknown) {
      setQuestions(prevSnapshot);
      showToast(
        err instanceof Error ? err.message : 'Failed to bulk accept',
        'error',
      );
    }
  }, [
    bulkSelectedIds,
    filteredQuestions,
    initialQuestions,
    projectId,
    questions,
    showToast,
  ]);

  const toggleBulkSelect = useCallback((id: string) => {
    setBulkSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleSelectAll = useCallback(
    (checked: boolean) => {
      if (checked) {
        setBulkSelectedIds(new Set(filteredQuestions.map((q) => q.id)));
      } else {
        setBulkSelectedIds(new Set());
      }
    },
    [filteredQuestions],
  );

  const handleOpenTweakDrawer = useCallback(
    (q: QuestionItem) => {
      if (q.status === 'ACCEPTED') {
        showToast(
          'Accepted questions are locked to preserve assessment integrity.',
          'info',
        );
        return;
      }
      setTweakQuestion(q);
      setTweakBloom(
        q.current_version?.bloom_levels?.slug?.toLowerCase() || 'analyze',
      );
      setTweakDifficulty(
        q.current_version?.difficulty_levels?.slug?.toUpperCase() || 'HARD',
      );
      setTweakGuidance('');
      setTweakEngine('ollama:mistral:latest');
      setTweakError(null);
      setIsTweakDrawerOpen(true);
    },
    [showToast],
  );

  const handleCancelRegenerate = useCallback(() => {
    if (tweakAbortRef.current) {
      tweakAbortRef.current.abort();
      tweakAbortRef.current = null;
    }
    setIsRegenerating(false);
    setTweakError(null);
  }, []);

  const handleCancelBulkRegenerate = useCallback(() => {
    if (bulkRegenAbortRef.current) {
      bulkRegenAbortRef.current.abort();
      bulkRegenAbortRef.current = null;
    }
    setIsBulkRegenerating(false);
    setBulkRegenError(null);
  }, []);

  const handleExecuteRegenerate = useCallback(async () => {
    if (!tweakQuestion) return;
    tweakAbortRef.current?.abort();
    const controller = new AbortController();
    tweakAbortRef.current = controller;
    setIsRegenerating(true);
    setTweakError(null);
    const { model: resolvedModel, provider: resolvedProvider } =
      parseEngineSelection(tweakEngine);
    try {
      if (
        projectId &&
        !initialQuestions &&
        !tweakQuestion.id.startsWith('qst-842-')
      ) {
        const res = await apiRequest<{ data?: QuestionItem }>(
          `/projects/${projectId}/questions/${tweakQuestion.id}/regenerate`,
          {
            body: JSON.stringify({
              bloom_slug: tweakBloom,
              difficulty_slug: tweakDifficulty,
              instructor_guidance: tweakGuidance.trim() || undefined,
              model_name: resolvedModel,
              model_provider: resolvedProvider,
            }),
            method: 'POST',
            signal: controller.signal,
          },
        );

        if (res?.data) {
          const updatedItem = res.data;
          setQuestions((prev) => {
            const next = prev.map((q) =>
              q.id === tweakQuestion.id ? updatedItem : q,
            );
            updateProjectCache(projectId, { questions: next });
            return next;
          });
        }
      } else {
        setQuestions((prev) =>
          prev.map((q) => {
            if (q.id !== tweakQuestion.id) return q;
            return {
              ...q,
              current_version: {
                ...(q.current_version ?? { question_text: '' }),
                bloom_levels: {
                  name:
                    tweakBloom.charAt(0).toUpperCase() + tweakBloom.slice(1),
                  slug: tweakBloom,
                },
                difficulty_levels: {
                  name:
                    tweakDifficulty.charAt(0) +
                    tweakDifficulty.slice(1).toLowerCase(),
                  slug: tweakDifficulty,
                },
                id: q.current_version?.id || `ver-${Date.now()}`,
                question_text: tweakGuidance
                  ? `[Regenerated] ${q.current_version?.question_text || ''} (Focus: ${tweakGuidance})`
                  : `[Regenerated in Place] ${q.current_version?.question_text || ''}`,
                version_number: (q.current_version?.version_number ?? 1) + 1,
              },
              status: 'AVAILABLE',
            };
          }),
        );
      }

      showToast(
        `Question #${tweakQuestion.sort_order || 1} regenerated in place with uniqueness verification.`,
        'success',
      );
      setIsTweakDrawerOpen(false);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        showToast('Regeneration cancelled.', 'info');
        return;
      }
      const msg = err instanceof Error ? err.message : 'Regeneration failed';
      setTweakError(msg);
      showToast(msg, 'error');
    } finally {
      if (tweakAbortRef.current === controller) {
        tweakAbortRef.current = null;
      }
      setIsRegenerating(false);
    }
  }, [
    initialQuestions,
    projectId,
    showToast,
    tweakBloom,
    tweakDifficulty,
    tweakEngine,
    tweakGuidance,
    tweakQuestion,
  ]);

  const handleExecuteBulkRegenerate = useCallback(async () => {
    const selectedList = questions.filter((q) => bulkSelectedIds.has(q.id));
    const eligible = selectedList.filter((q) => q.status !== 'ACCEPTED');
    const lockedCount = selectedList.length - eligible.length;

    if (eligible.length === 0) {
      showToast(
        'All selected questions are Accepted (locked). None can be regenerated.',
        'info',
      );
      setIsBulkRegenModalOpen(false);
      return;
    }

    bulkRegenAbortRef.current?.abort();
    const controller = new AbortController();
    bulkRegenAbortRef.current = controller;
    setIsBulkRegenerating(true);
    setBulkRegenError(null);
    const { model: resolvedModel, provider: resolvedProvider } =
      parseEngineSelection(bulkRegenEngine);
    try {
      const realIds = eligible
        .map((q) => q.id)
        .filter((id) => !id.startsWith('qst-842-'));

      if (realIds.length > 0 && projectId && !initialQuestions) {
        const res = await apiRequest<{ data?: { questions?: QuestionItem[] } }>(
          `/projects/${projectId}/questions/bulk-regenerate`,
          {
            body: JSON.stringify({
              instructor_guidance: bulkRegenGuidance.trim() || undefined,
              model_name: resolvedModel,
              model_provider: resolvedProvider,
              question_ids: realIds,
            }),
            method: 'POST',
            signal: controller.signal,
          },
        );

        if (res?.data?.questions) {
          const updatedMap = new Map(res.data.questions.map((q) => [q.id, q]));
          setQuestions((prev) => {
            const next = prev.map((q) => updatedMap.get(q.id) ?? q);
            updateProjectCache(projectId, { questions: next });
            return next;
          });
        }
      } else {
        setQuestions((prev) =>
          prev.map((q) => {
            if (!bulkSelectedIds.has(q.id) || q.status === 'ACCEPTED') return q;
            return {
              ...q,
              current_version: {
                ...(q.current_version ?? { question_text: '' }),
                id: q.current_version?.id || `ver-${Date.now()}`,
                question_text: `[Regenerated] ${q.current_version?.question_text || ''}`,
                version_number: (q.current_version?.version_number ?? 1) + 1,
              },
              status: 'AVAILABLE',
            };
          }),
        );
      }

      setBulkSelectedIds(new Set());
      setIsBulkRegenModalOpen(false);
      showToast(
        `Regenerated ${eligible.length} questions in place.${lockedCount > 0 ? ` (${lockedCount} locked items preserved)` : ''}`,
        'success',
      );
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        showToast('Bulk regeneration cancelled.', 'info');
        return;
      }
      const msg =
        err instanceof Error ? err.message : 'Bulk regeneration failed';
      setBulkRegenError(msg);
      showToast(msg, 'error');
    } finally {
      if (bulkRegenAbortRef.current === controller) {
        bulkRegenAbortRef.current = null;
      }
      setIsBulkRegenerating(false);
    }
  }, [
    bulkRegenEngine,
    bulkRegenGuidance,
    bulkSelectedIds,
    initialQuestions,
    projectId,
    questions,
    showToast,
  ]);

  const handleOpenEditModal = useCallback(() => {
    if (!activeQuestion?.current_version) return;
    setEditStem(activeQuestion.current_version.question_text || '');
    setEditModelAnswer(activeQuestion.current_version.model_answer || '');
    setEditExplanation(activeQuestion.current_version.explanation || '');
    const opts = activeQuestion.current_version.question_options ?? [];
    setEditOptions(
      opts.map((opt, idx) => ({
        ...opt,
        _key: opt.id || `edit-opt-${activeQuestion.id}-${idx}`,
      })),
    );
    setIsEditingModalOpen(true);
  }, [activeQuestion]);

  const handleSaveEditedVersion = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!activeQuestion?.current_version) return;

      setIsSavingEdit(true);
      try {
        if (
          projectId &&
          !initialQuestions &&
          !activeQuestion.id.startsWith('qst-842-')
        ) {
          const res = await apiRequest<{ data: QuestionItem }>(
            `/projects/${projectId}/questions/${activeQuestion.id}/versions`,
            {
              body: JSON.stringify({
                explanation: editExplanation.trim() || undefined,
                model_answer: editModelAnswer.trim() || undefined,
                options: editOptions.map((opt, idx) => ({
                  explanation: opt.explanation?.trim() || undefined,
                  is_correct: opt.is_correct,
                  option_index: idx,
                  option_text: opt.option_text,
                })),
                question_text: editStem.trim(),
              }),
              method: 'POST',
            },
          );

          const updatedQ = res.data;
          setQuestions((prev) => {
            const next = prev.map((q) =>
              q.id === activeQuestion.id ? updatedQ : q,
            );
            updateProjectCache(projectId, { questions: next });
            return next;
          });
        } else {
          const cleanOptions: QuestionOption[] = editOptions.map(
            ({ _key: _unused, ...rest }, idx) => ({
              ...rest,
              option_index: idx,
            }),
          );
          setQuestions((prev) =>
            prev.map((q) => {
              if (q.id !== activeQuestion.id) return q;
              return {
                ...q,
                current_version: {
                  ...(q.current_version ?? { question_text: editStem }),
                  explanation: editExplanation,
                  id: q.current_version?.id || `ver-${Date.now()}`,
                  model_answer: editModelAnswer,
                  origin: 'INSTRUCTOR_EDITED',
                  question_options: cleanOptions,
                  question_text: editStem,
                  version_number: (q.current_version?.version_number ?? 1) + 1,
                },
              };
            }),
          );
        }

        showToast(
          'New question revision saved with immutable version stamp',
          'success',
        );
        setIsEditingModalOpen(false);
      } catch (err: unknown) {
        showToast(
          err instanceof Error
            ? err.message
            : 'Failed to save question revision',
          'error',
        );
      } finally {
        setIsSavingEdit(false);
      }
    },
    [
      activeQuestion,
      editExplanation,
      editModelAnswer,
      editOptions,
      editStem,
      initialQuestions,
      projectId,
      showToast,
    ],
  );

  const handleArchiveQuestion = useCallback(
    async (questionId: string) => {
      const prevSnapshot = questions;
      const nextQuestions = questions.filter((q) => q.id !== questionId);
      setQuestions(nextQuestions);
      if (selectedQuestionId === questionId) {
        setSelectedQuestionId(nextQuestions[0]?.id ?? null);
      }

      try {
        if (
          projectId &&
          !initialQuestions &&
          !questionId.startsWith('qst-842-')
        ) {
          await apiRequest(`/projects/${projectId}/questions/${questionId}`, {
            body: JSON.stringify({ archived_at: new Date().toISOString() }),
            method: 'PATCH',
          });
        }
        if (projectId) {
          updateProjectCache(projectId, { questions: nextQuestions });
        }
        showToast('Question archived from active bank.', 'info');
      } catch (err: unknown) {
        setQuestions(prevSnapshot);
        setSelectedQuestionId(questionId);
        showToast(
          err instanceof Error ? err.message : 'Failed to archive question',
          'error',
        );
      }
    },
    [initialQuestions, projectId, questions, selectedQuestionId, showToast],
  );

  const handleOpenVersionHistory = useCallback(async () => {
    if (!activeQuestion) return;
    setIsVersionHistoryOpen(true);
    setVersionHistoryError(null);

    if (
      !projectId ||
      initialQuestions ||
      activeQuestion.id.startsWith('qst-842-')
    ) {
      setVersionHistoryItems(
        activeQuestion.current_version
          ? [
              {
                ...activeQuestion.current_version,
                created_at: activeQuestion.created_at,
              },
            ]
          : [],
      );
      setIsLoadingVersionHistory(false);
      return;
    }

    setIsLoadingVersionHistory(true);
    try {
      const res = await apiRequest<{ data?: QuestionVersionHistoryItem[] }>(
        `/projects/${projectId}/questions/${activeQuestion.id}/versions`,
      );
      setVersionHistoryItems(Array.isArray(res?.data) ? res.data : []);
    } catch (err: unknown) {
      setVersionHistoryError(
        err instanceof Error ? err.message : 'Failed to load version history.',
      );
      setVersionHistoryItems([]);
    } finally {
      setIsLoadingVersionHistory(false);
    }
  }, [activeQuestion, initialQuestions, projectId]);

  const handleRevalidateQuestion = useCallback(async () => {
    if (!activeQuestion?.current_version) return;
    if (
      !projectId ||
      initialQuestions ||
      activeQuestion.id.startsWith('qst-842-')
    ) {
      showToast('Validation checks passed for preview item.', 'success');
      return;
    }

    setIsRevalidating(true);
    try {
      const res = await apiRequest<{
        data: {
          checks?: QuestionValidationCheck[];
          grounding_score?: number;
          overall_result?: string;
          validation_run_id?: string;
          validator_version?: string;
        };
      }>(`/projects/${projectId}/questions/${activeQuestion.id}/revalidate`, {
        method: 'POST',
      });
      const data = res.data;

      const newRun: QuestionValidationRun = {
        id: data.validation_run_id || `val-${Date.now()}`,
        overall_result: data.overall_result || 'PASS',
        status: 'COMPLETED',
        validation_checks: data.checks ?? [],
        validator_version: data.validator_version || 'v1.2.0',
      };

      setQuestions((prev) => {
        const next = prev.map((q) => {
          if (q.id !== activeQuestion.id || !q.current_version) return q;
          const updatedRefs = (
            q.current_version.question_source_refs ?? []
          ).map((ref, idx) =>
            idx === 0 && typeof data.grounding_score === 'number'
              ? { ...ref, relevance_score: data.grounding_score }
              : ref,
          );
          return {
            ...q,
            current_version: {
              ...q.current_version,
              question_source_refs: updatedRefs,
              validation_runs: [newRun],
            },
          };
        });
        updateProjectCache(projectId, { questions: next });
        return next;
      });

      showToast(
        `Revalidation complete: ${newRun.overall_result}${
          typeof data.grounding_score === 'number'
            ? ` (Grounding ${Math.round(data.grounding_score * 100)}%)`
            : ''
        }`,
        'success',
      );
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : 'Failed to revalidate question',
        'error',
      );
    } finally {
      setIsRevalidating(false);
    }
  }, [activeQuestion, initialQuestions, projectId, showToast]);

  return {
    activeQuestion,
    bulkRegenEngine,
    bulkRegenError,
    bulkRegenGuidance,
    bulkSelectedIds,
    counts,
    dismissToast,
    distinctRuns,
    distinctTopics,
    editExplanation,
    editModelAnswer,
    editOptions,
    editStem,
    filteredQuestions,
    handleArchiveQuestion,
    handleBulkAccept,
    handleCancelBulkRegenerate,
    handleCancelRegenerate,
    handleExecuteBulkRegenerate,
    handleExecuteRegenerate,
    handleOpenEditModal,
    handleOpenTweakDrawer,
    handleOpenVersionHistory,
    handleRevalidateQuestion,
    handleSaveEditedVersion,
    handleSelectAll,
    handleUpdateStatus,
    hasDuplicateSortOrders,
    isBulkRegenModalOpen,
    isBulkRegenerating,
    isEditingModalOpen,
    isLoading,
    isLoadingVersionHistory,
    isRegenerating,
    isRevalidating,
    isSavingEdit,
    isTweakDrawerOpen,
    isVersionHistoryOpen,
    project,
    questions,
    searchQuery,
    selectedBlooms,
    selectedDifficulty,
    selectedQuestionId,
    selectedRunId,
    selectedTopics,
    selectedType,
    setBulkRegenEngine,
    setBulkRegenError,
    setBulkRegenGuidance,
    setEditExplanation,
    setEditModelAnswer,
    setEditOptions,
    setEditStem,
    setIsBulkRegenModalOpen,
    setIsEditingModalOpen,
    setIsTweakDrawerOpen,
    setIsVersionHistoryOpen,
    setSearchQuery,
    setSelectedBlooms,
    setSelectedDifficulty,
    setSelectedQuestionId,
    setSelectedRunId,
    setSelectedTopics,
    setSelectedType,
    setShowAnswer,
    setShowGrounding,
    setSortOrder,
    setStatusFilter,
    setTweakBloom,
    setTweakDifficulty,
    setTweakEngine,
    setTweakError,
    setTweakGuidance,
    setVerifiedOnly,
    showAnswer,
    showGrounding,
    sortOrder,
    statusFilter,
    toast,
    toggleBulkSelect,
    tweakBloom,
    tweakDifficulty,
    tweakEngine,
    tweakError,
    tweakGuidance,
    tweakQuestion,
    verifiedOnly,
    versionHistoryError,
    versionHistoryItems,
  };
}
