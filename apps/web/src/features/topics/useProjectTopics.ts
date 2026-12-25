import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../../hooks/useToast';
import { ApiError, apiRequest } from '../../lib/api-client';
import {
  getCachedProject,
  updateProjectCache,
} from '../../app/services/session-store';
import {
  INFERENCE_ENGINE_OPTIONS,
  type EvidenceChunk,
  type InferenceProvider,
  type ProjectInfo,
  type ResourceItem,
  type TopicWithSubtopics,
} from '../../types/domain';

export interface ProjectResourceOption {
  chunk_count?: number;
  id: string;
  original_filename: string;
  status: string;
}

export interface SelectedSubtopicRef {
  moduleName: string;
  subtopic: TopicWithSubtopics['subtopics'][number];
}

export function useProjectTopics(
  projectId: string | undefined,
  initialModules?: TopicWithSubtopics[],
  initialReadyCount?: number,
  initialTotalCount?: number,
) {
  const navigate = useNavigate();
  const { dismissToast, showToast, toast } = useToast(3500);

  const cached = projectId ? getCachedProject(projectId) : null;
  const initialCachedModules: TopicWithSubtopics[] =
    initialModules ?? (Array.isArray(cached?.topics) ? cached.topics : []);
  const cachedResourcesList = Array.isArray(cached?.resources)
    ? cached.resources
    : [];
  const initialCachedReady =
    initialReadyCount ??
    cachedResourcesList.filter((r) => r?.status === 'READY').length;
  const initialCachedTotal = initialTotalCount ?? cachedResourcesList.length;

  const [viewMode, setViewMode] = useState<'empty' | 'normal' | 'zero'>(
    initialCachedModules.length > 0
      ? 'normal'
      : cached && initialCachedReady === 0 && initialCachedTotal === 0
        ? 'zero'
        : 'normal',
  );

  const [project, setProject] = useState<ProjectInfo | null>(
    (cached?.project as ProjectInfo | null) ?? null,
  );
  const [modules, setModules] =
    useState<TopicWithSubtopics[]>(initialCachedModules);
  const [sortAlphabetical, setSortAlphabetical] = useState(false);
  const [readyResourceCount, setReadyResourceCount] =
    useState<number>(initialCachedReady);
  const [totalResourceCount, setTotalResourceCount] =
    useState<number>(initialCachedTotal);
  const [isInferring, setIsInferring] = useState(false);
  const [isInferModalOpen, setIsInferModalOpen] = useState(false);
  const [inferProvider, setInferProvider] =
    useState<InferenceProvider>('ollama');
  const [searchFilter, setSearchFilter] = useState('');
  const [selectedSubtopic, setSelectedSubtopic] =
    useState<SelectedSubtopicRef | null>(() => {
      const firstMod = initialCachedModules[0];
      const firstSub = firstMod?.subtopics?.[0];
      return firstMod && firstSub
        ? { moduleName: firstMod.name, subtopic: firstSub }
        : null;
    });

  const [evidenceList, setEvidenceList] = useState<EvidenceChunk[]>([]);
  const [collapsedModuleIds, setCollapsedModuleIds] = useState<
    Record<string, boolean>
  >({});

  // Add Topic Drawer State
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [newTopicParentId, setNewTopicParentId] =
    useState<string>('NEW_MODULE');
  const [newTopicDescription, setNewTopicDescription] = useState('');

  // Race guard for topic evidence fetches
  const latestTopicIdRef = useRef<string | null>(null);

  const loadEvidence = useCallback(
    async (topicId: string) => {
      latestTopicIdRef.current = topicId;
      if (!projectId || initialModules) {
        return;
      }

      try {
        const evPayload = await apiRequest<{ data?: EvidenceChunk[] }>(
          `/projects/${projectId}/topics/${topicId}/evidence`,
          { requireAuth: true },
        );
        if (latestTopicIdRef.current !== topicId) return;
        if (Array.isArray(evPayload.data)) {
          setEvidenceList(evPayload.data);
          return;
        }
      } catch {
        // Fallback to empty evidence list on error
      }
      if (latestTopicIdRef.current === topicId) {
        setEvidenceList([]);
      }
    },
    [initialModules, projectId],
  );

  // Parallel initial fetch with AbortController (skipped when initialModules fixture is provided)
  useEffect(() => {
    if (!projectId || initialModules) return;

    const controller = new AbortController();

    const loadData = async () => {
      try {
        const [projectPayload, resPayload, topicsPayload] = await Promise.all([
          apiRequest<{ data?: ProjectInfo }>(`/projects/${projectId}`, {
            requireAuth: true,
            signal: controller.signal,
          }),
          apiRequest<{ data?: ResourceItem[] }>(
            `/projects/${projectId}/resources`,
            { requireAuth: true, signal: controller.signal },
          ),
          apiRequest<{ data?: TopicWithSubtopics[] }>(
            `/projects/${projectId}/topics`,
            { requireAuth: true, signal: controller.signal },
          ),
        ]);

        if (projectPayload.data) {
          setProject(projectPayload.data);
        }

        const fetchedResources = Array.isArray(resPayload.data)
          ? resPayload.data
          : [];
        const currentTotal = fetchedResources.length;
        const currentReady = fetchedResources.filter(
          (r) => r.status === 'READY',
        ).length;
        setTotalResourceCount(currentTotal);
        setReadyResourceCount(currentReady);

        const fetchedTopics = Array.isArray(topicsPayload.data)
          ? topicsPayload.data
          : [];
        setModules(fetchedTopics);

        updateProjectCache(projectId, {
          project: projectPayload.data,
          resources: fetchedResources,
          topics: fetchedTopics,
        });

        if (currentTotal === 0 || currentReady === 0) {
          setViewMode('zero');
        } else if (fetchedTopics.length === 0) {
          setViewMode('empty');
        } else {
          setViewMode('normal');
          const firstMod = fetchedTopics[0];
          const firstSub = firstMod?.subtopics[0];
          if (firstMod && firstSub) {
            setSelectedSubtopic({
              moduleName: firstMod.name,
              subtopic: firstSub,
            });
            void loadEvidence(firstSub.id);
          }
        }
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (err instanceof ApiError && err.code === 'UNAUTHENTICATED') {
          navigate(
            `/sign-in?redirectTo=${encodeURIComponent(window.location.pathname)}`,
          );
        }
      }
    };

    void loadData();
    return () => controller.abort();
  }, [initialModules, loadEvidence, navigate, projectId]);

  const openAddTopicModal = useCallback((parentId = 'NEW_MODULE') => {
    setNewTopicTitle('');
    setNewTopicDescription('');
    setNewTopicParentId(parentId);
    setIsDrawerOpen(true);
  }, []);

  const closeDrawer = useCallback(() => {
    setNewTopicTitle('');
    setNewTopicDescription('');
    setIsDrawerOpen(false);
  }, []);

  const handleSelectSubtopic = useCallback(
    (moduleName: string, sub: TopicWithSubtopics['subtopics'][number]) => {
      setSelectedSubtopic({ moduleName, subtopic: sub });
      void loadEvidence(sub.id);
      showToast(
        `Active topic shifted to "${sub.name}" · Re-indexing evidence.`,
        'info',
      );
    },
    [loadEvidence, showToast],
  );

  const toggleModuleCollapse = useCallback((moduleId: string) => {
    setCollapsedModuleIds((prev) => ({
      ...prev,
      [moduleId]: !prev[moduleId],
    }));
  }, []);

  const handleToggleSortHierarchy = useCallback(() => {
    setSortAlphabetical((prev) => {
      const next = !prev;
      showToast(
        next
          ? 'Modules sorted alphabetically (A–Z).'
          : 'Modules restored to curriculum order.',
        'info',
      );
      return next;
    });
  }, [showToast]);

  const handleStartTopicInference = useCallback(async () => {
    if (!projectId) return;
    setIsInferring(true);
    const engine =
      INFERENCE_ENGINE_OPTIONS.find((e) => e.id === inferProvider) ??
      INFERENCE_ENGINE_OPTIONS[0]!;
    showToast(`Extracting topics via ${engine.name}...`, 'info');

    try {
      const inferPayload = await apiRequest<{
        data?: {
          fallback_reason?: string;
          is_fallback?: boolean;
          model_used?: string;
        };
      }>(`/projects/${projectId}/topics/infer`, {
        body: JSON.stringify({
          model_name: engine.model,
          model_provider: engine.id,
        }),
        method: 'POST',
        requireAuth: true,
      });
      setIsInferModalOpen(false);
      const topicsPayload = await apiRequest<{ data?: TopicWithSubtopics[] }>(
        `/projects/${projectId}/topics`,
        { requireAuth: true },
      );
      if (Array.isArray(topicsPayload.data)) {
        setModules(topicsPayload.data);
        updateProjectCache(projectId, { topics: topicsPayload.data });
      }
      if (inferPayload?.data?.is_fallback) {
        showToast(
          `Topic extraction used heuristic fallback (${inferPayload.data.fallback_reason || 'model unavailable'}).`,
          'info',
        );
      } else {
        showToast('Taxonomy updated with 100% corpus grounding.', 'success');
      }
      setViewMode('normal');
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : 'Topic inference failed.',
        'error',
      );
    } finally {
      setIsInferring(false);
    }
  }, [inferProvider, projectId, showToast]);

  const handleCreateTopic = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const trimmedTitle = newTopicTitle.trim();
      if (!trimmedTitle) return;

      try {
        if (projectId && !initialModules) {
          const parentId =
            newTopicParentId === 'NEW_MODULE' ? null : newTopicParentId;
          await apiRequest(`/projects/${projectId}/topics`, {
            body: JSON.stringify({
              description: newTopicDescription.trim() || undefined,
              name: trimmedTitle,
              parent_id: parentId,
            }),
            method: 'POST',
            requireAuth: true,
          });

          const reload = await apiRequest<{ data?: TopicWithSubtopics[] }>(
            `/projects/${projectId}/topics`,
            { requireAuth: true },
          );
          if (Array.isArray(reload.data)) {
            setModules(reload.data);
            updateProjectCache(projectId, { topics: reload.data });
            if (!selectedSubtopic) {
              const firstSub = reload.data[0]?.subtopics?.[0];
              if (firstSub && reload.data[0]) {
                setSelectedSubtopic({
                  moduleName: reload.data[0].name,
                  subtopic: firstSub,
                });
                void loadEvidence(firstSub.id);
              }
            }
          }
        } else {
          const now = new Date().toISOString();
          setModules((prev) => {
            const next =
              newTopicParentId === 'NEW_MODULE'
                ? [
                    ...prev,
                    {
                      archived_at: null,
                      chunk_count: 0,
                      confidence_avg: 1.0,
                      created_at: now,
                      description: newTopicDescription.trim() || null,
                      id: `mod_${Date.now()}`,
                      is_active: true,
                      name: trimmedTitle,
                      parent_id: null,
                      project_id: projectId ?? 'proj_local',
                      sort_order: prev.length + 1,
                      source: 'USER_DEFINED' as const,
                      subtopics: [],
                      updated_at: now,
                    },
                  ]
                : prev.map((m) =>
                    m.id === newTopicParentId
                      ? {
                          ...m,
                          subtopics: [
                            ...m.subtopics,
                            {
                              archived_at: null,
                              chunk_count: 0,
                              confidence_avg: 1.0,
                              created_at: now,
                              description: newTopicDescription.trim() || null,
                              id: `top_${Date.now()}`,
                              is_active: true,
                              name: trimmedTitle,
                              parent_id: newTopicParentId,
                              project_id: projectId ?? 'proj_local',
                              sort_order: m.subtopics.length + 1,
                              source: 'USER_DEFINED' as const,
                              updated_at: now,
                            },
                          ],
                        }
                      : m,
                  );
            if (projectId) updateProjectCache(projectId, { topics: next });
            return next;
          });
        }

        showToast(`Topic "${trimmedTitle}" saved and locked.`, 'success');
        closeDrawer();
        setViewMode('normal');
      } catch (err: unknown) {
        showToast(
          err instanceof Error ? err.message : 'Failed to create topic.',
          'error',
        );
      }
    },
    [
      closeDrawer,
      initialModules,
      loadEvidence,
      newTopicDescription,
      newTopicParentId,
      newTopicTitle,
      projectId,
      selectedSubtopic,
      showToast,
    ],
  );

  const handleRenameTopic = useCallback(
    async (topicId: string, name: string, description: string | null) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const prevModules = modules;
      const nextModules = modules.map((m) => {
        if (m.id === topicId) {
          return { ...m, description, name: trimmed };
        }
        return {
          ...m,
          subtopics: m.subtopics.map((s) =>
            s.id === topicId ? { ...s, description, name: trimmed } : s,
          ),
        };
      });
      setModules(nextModules);

      try {
        if (projectId && !initialModules) {
          await apiRequest(`/projects/${projectId}/topics/${topicId}`, {
            body: JSON.stringify({ description, name: trimmed }),
            method: 'PATCH',
            requireAuth: true,
          });
        }
        if (projectId) updateProjectCache(projectId, { topics: nextModules });
        setSelectedSubtopic((curr) =>
          curr?.subtopic.id === topicId
            ? {
                ...curr,
                subtopic: { ...curr.subtopic, description, name: trimmed },
              }
            : curr,
        );
        showToast(`Topic updated to "${trimmed}".`, 'success');
      } catch (err: unknown) {
        setModules(prevModules);
        showToast(
          err instanceof Error ? err.message : 'Failed to update topic.',
          'error',
        );
      }
    },
    [initialModules, modules, projectId, showToast],
  );

  const handleArchiveTopic = useCallback(
    async (topicId: string, e: React.MouseEvent) => {
      e.stopPropagation();
      try {
        if (projectId && !initialModules) {
          await apiRequest(`/projects/${projectId}/topics/${topicId}/archive`, {
            method: 'POST',
            requireAuth: true,
          });
        }
        setModules((prev) => {
          const next = prev
            .filter((m) => m.id !== topicId)
            .map((m) => ({
              ...m,
              subtopics: m.subtopics.filter((s) => s.id !== topicId),
            }));
          if (projectId) updateProjectCache(projectId, { topics: next });
          return next;
        });
        showToast('Topic archived successfully.', 'info');
      } catch {
        showToast('Failed to archive topic.', 'error');
      }
    },
    [initialModules, projectId, showToast],
  );

  const filteredModules = useMemo(() => {
    const ordered = sortAlphabetical
      ? [...modules].sort((a, b) => a.name.localeCompare(b.name))
      : [...modules].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));

    const term = searchFilter.trim().toLowerCase();
    if (!term) return ordered;

    return ordered
      .map((mod) => {
        if (mod.name.toLowerCase().includes(term)) return mod;
        return {
          ...mod,
          subtopics: mod.subtopics.filter(
            (s) =>
              s.name.toLowerCase().includes(term) ||
              s.description?.toLowerCase().includes(term),
          ),
        };
      })
      .filter(
        (mod) =>
          mod.name.toLowerCase().includes(term) || mod.subtopics.length > 0,
      );
  }, [modules, searchFilter, sortAlphabetical]);

  const totalMappedChunks = useMemo(
    () => modules.reduce((acc, m) => acc + (m.chunk_count ?? 0), 0),
    [modules],
  );

  const totalSubtopics = useMemo(
    () => modules.reduce((acc, m) => acc + m.subtopics.length, 0),
    [modules],
  );

  return {
    closeDrawer,
    collapsedModuleIds,
    dismissToast,
    evidenceList,
    filteredModules,
    handleArchiveTopic,
    handleCreateTopic,
    handleRenameTopic,
    handleSelectSubtopic,
    handleStartTopicInference,
    handleToggleSortHierarchy,
    inferProvider,
    isDrawerOpen,
    isInferModalOpen,
    isInferring,
    modules,
    newTopicDescription,
    newTopicParentId,
    newTopicTitle,
    openAddTopicModal,
    project,
    readyResourceCount,
    searchFilter,
    selectedSubtopic,
    setCollapsedModuleIds,
    setInferProvider,
    setIsInferModalOpen,
    setNewTopicDescription,
    setNewTopicParentId,
    setNewTopicTitle,
    setSearchFilter,
    sortAlphabetical,
    toast,
    toggleModuleCollapse,
    totalMappedChunks,
    totalResourceCount,
    totalSubtopics,
    viewMode,
  };
}
