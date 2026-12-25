import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../../hooks/useToast';
import { ApiError, apiRequest } from '../../lib/api-client';
import { triggerBlobDownload } from '../../lib/download';
import { getSupabaseClient } from '../../lib/supabase';
import {
  getCachedProject,
  updateProjectCache,
} from '../../app/services/session-store';
import {
  INFERENCE_ENGINE_OPTIONS,
  type DrawerStatusDetails,
  type InferenceProvider,
  type ProjectInfo,
  type PyqAnalysisPattern,
  type ResourceItem,
  type ResourceKind,
} from '../../types/domain';

const ACCEPTED_EXTENSIONS = ['.pdf', '.docx', '.pptx'];

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0 || Number.isNaN(bytes)) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(
    sizes.length - 1,
    Math.floor(Math.log(bytes) / Math.log(k)),
  );
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i] || 'B'}`;
}

function getFileMimeType(file: File): string {
  if (file.type && file.type !== 'application/octet-stream') {
    return file.type;
  }
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.pptx'))
    return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  if (lower.endsWith('.docx'))
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  return 'application/pdf';
}

function formatStageLabel(
  stage: string,
  meta: Record<string, unknown>,
  fallback?: string,
): string | undefined {
  switch (stage) {
    case 'DOWNLOADING_FILE':
      return 'Stage 1 of 4: Retrieving document';
    case 'EXTRACTING_TEXT':
      return 'Stage 1 of 4: Digital text extraction';
    case 'PARSING_PRESENTATION':
      return 'Stage 1 of 4: Parsing presentation slides';
    case 'PARSING_DOCX':
      return 'Stage 1 of 4: Parsing Word document';
    case 'CHUNKING':
      return 'Stage 3 of 4: Semantic chunking';
    case 'EMBEDDING':
      return `Stage 4 of 4: Vector embedding (${meta.progress_percent ?? 0}%)`;
    case 'PERSISTING_CHUNKS':
      return 'Stage 4 of 4: Persisting indexed chunks';
    default:
      return fallback;
  }
}

function normalizeResource(r: Partial<ResourceItem>): ResourceItem {
  const id = r.id || 'pending';
  return {
    ...r,
    checksum_sha256: r.checksum_sha256 || id.substring(0, 8),
    created_at: r.created_at || new Date().toISOString(),
    file_size_bytes:
      typeof r.file_size_bytes === 'number' ? r.file_size_bytes : 0,
    id,
    original_filename: r.original_filename || 'Document.pdf',
    page_count: r.page_count ?? null,
    resource_kind: r.resource_kind || 'STUDY_MATERIAL',
    status: r.status || 'READY_TO_PROCESS',
    storage_path: r.storage_path || '',
  };
}

function enrichEvidenceSummary(r: ResourceItem): ResourceItem {
  const failureReason = r.failure_reason;
  const isScanned =
    failureReason?.toLowerCase().includes('scanned') ||
    failureReason?.toLowerCase().includes('ocr') ||
    failureReason?.toLowerCase().includes('extractable');

  return {
    ...r,
    checksum_sha256: r.checksum_sha256 || r.id.substring(0, 8),
    evidence_summary:
      r.evidence_summary ??
      (r.status === 'READY'
        ? `${r.page_count ?? 1} pp indexed · text anchors locked`
        : r.status === 'READY_TO_PROCESS'
          ? 'Uploaded · Manual start required to prevent unneeded tokenization'
          : r.status === 'PROCESSING'
            ? (r.processing_stage ?? 'Extracting text and structure')
            : r.status === 'FAILED'
              ? isScanned
                ? 'Scanned document · No selectable digital text'
                : (failureReason ?? 'Processing failed')
              : undefined),
  };
}

export function useProjectResources(
  projectId: string | undefined,
  initialResources?: ResourceItem[],
) {
  const navigate = useNavigate();
  const { dismissToast, showToast, toast } = useToast(4000);

  const cached = projectId ? getCachedProject(projectId) : null;
  const initialList = (
    initialResources ??
    (Array.isArray(cached?.resources) ? cached.resources : [])
  ).map((r) => normalizeResource(r));

  const [project, setProject] = useState<ProjectInfo | null>(
    (cached?.project as ProjectInfo | null) ?? null,
  );
  const [resources, setResources] = useState<ResourceItem[]>(initialList);
  const [isLoading, setIsLoading] = useState(
    !initialResources && initialList.length === 0,
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [dismissedBanner, setDismissedBanner] = useState(false);

  // Modals & Drawers
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [selectedDrawerResource, setSelectedDrawerResource] =
    useState<ResourceItem | null>(null);
  const [drawerDetails, setDrawerDetails] =
    useState<DrawerStatusDetails | null>(null);

  // Upload Form
  const [uploadKind, setUploadKind] = useState<ResourceKind>('STUDY_MATERIAL');
  const [stagedFile, setStagedFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Inference Engine Modal
  const [isInferModalOpen, setIsInferModalOpen] = useState(false);
  const [inferProvider, setInferProvider] =
    useState<InferenceProvider>('ollama');
  const [isInferringTopics, setIsInferringTopics] = useState(false);

  // PYQ Pattern Analysis
  const [analyzingPyqResourceId, setAnalyzingPyqResourceId] = useState<
    string | null
  >(null);
  const [activePyqPattern, setActivePyqPattern] =
    useState<PyqAnalysisPattern | null>(null);
  const [showPyqBlueprintModal, setShowPyqBlueprintModal] = useState(false);
  const [pyqAnalysisError, setPyqAnalysisError] = useState<string | null>(null);

  const isPollingRef = useRef(false);

  const fetchProcessingDetails = useCallback(
    async (
      rawList: ResourceItem[],
      signal?: AbortSignal,
      onlyProcessing = false,
    ): Promise<ResourceItem[]> => {
      if (!projectId) return rawList;
      return Promise.all(
        rawList.map(async (raw) => {
          const r = normalizeResource(raw);
          let failureReason = r.failure_reason;
          let processingStage = r.processing_stage;

          const shouldFetchStatus = onlyProcessing
            ? r.status === 'PROCESSING'
            : r.status === 'PROCESSING' || r.status === 'FAILED';

          if (shouldFetchStatus) {
            try {
              const statusPayload = await apiRequest<{
                data?: DrawerStatusDetails;
              }>(`/projects/${projectId}/resources/${r.id}/status`, {
                requireAuth: true,
                signal,
              });
              const run = statusPayload.data?.processing_run;
              if (run?.error_message) {
                failureReason = run.error_message;
              }
              if (run?.metadata?.stage) {
                processingStage = formatStageLabel(
                  String(run.metadata.stage),
                  run.metadata,
                  processingStage,
                );
              }
            } catch {
              // Keep existing values if status lookup fails
            }
          }

          return enrichEvidenceSummary({
            ...r,
            failure_reason: failureReason,
            processing_stage: processingStage,
          });
        }),
      );
    },
    [projectId],
  );

  const loadData = useCallback(
    async (signal?: AbortSignal) => {
      if (!projectId) return;
      try {
        const [projectPayload, resourcesPayload] = await Promise.all([
          apiRequest<{ data?: ProjectInfo }>(`/projects/${projectId}`, {
            requireAuth: true,
            signal,
          }),
          apiRequest<{ data?: ResourceItem[] }>(
            `/projects/${projectId}/resources`,
            { requireAuth: true, signal },
          ),
        ]);

        if (projectPayload.data) {
          setProject(projectPayload.data);
        }

        if (Array.isArray(resourcesPayload.data)) {
          const detailed = await fetchProcessingDetails(
            resourcesPayload.data,
            signal,
            false,
          );
          setResources(detailed);
          updateProjectCache(projectId, {
            project: projectPayload.data,
            resources: detailed,
          });
        }
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (
          err instanceof ApiError &&
          err.code === 'UNAUTHENTICATED' &&
          !initialResources
        ) {
          navigate(
            `/sign-in?redirectTo=${encodeURIComponent(window.location.pathname)}`,
          );
        }
      } finally {
        setIsLoading(false);
      }
    },
    [fetchProcessingDetails, initialResources, navigate, projectId],
  );

  // Initial load (skip network fetch when initialResources fixture is injected in tests)
  useEffect(() => {
    if (initialResources) {
      setIsLoading(false);
      return;
    }
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => controller.abort();
  }, [initialResources, loadData]);

  // Targeted polling ONLY when at least one resource is PROCESSING or UPLOADING
  const hasActiveProcessing = useMemo(
    () =>
      resources.some(
        (r) => r.status === 'PROCESSING' || r.status === 'UPLOADING',
      ),
    [resources],
  );

  useEffect(() => {
    if (!hasActiveProcessing || !projectId || initialResources) return;

    const controller = new AbortController();
    const interval = setInterval(() => {
      if (isPollingRef.current) return;
      isPollingRef.current = true;

      void apiRequest<{ data?: ResourceItem[] }>(
        `/projects/${projectId}/resources`,
        { requireAuth: true, signal: controller.signal },
      )
        .then(async (payload) => {
          if (!Array.isArray(payload.data)) return;
          const updated = await fetchProcessingDetails(
            payload.data,
            controller.signal,
            true,
          );
          setResources(updated);
          updateProjectCache(projectId, { resources: updated });
        })
        .catch(() => {
          // Transient poll error; retry on next tick
        })
        .finally(() => {
          isPollingRef.current = false;
        });
    }, 2500);

    return () => {
      clearInterval(interval);
      controller.abort();
      isPollingRef.current = false;
    };
  }, [
    fetchProcessingDetails,
    hasActiveProcessing,
    initialResources,
    projectId,
  ]);

  // Fetch drawer status details when a resource is selected
  useEffect(() => {
    if (!selectedDrawerResource || !projectId || initialResources) {
      setDrawerDetails(null);
      return;
    }

    const controller = new AbortController();
    void apiRequest<{ data?: DrawerStatusDetails }>(
      `/projects/${projectId}/resources/${selectedDrawerResource.id}/status`,
      { requireAuth: true, signal: controller.signal },
    )
      .then((payload) => {
        if (payload.data) {
          setDrawerDetails(payload.data);
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      });

    return () => controller.abort();
  }, [initialResources, projectId, selectedDrawerResource]);

  const scannedFailedResource = useMemo(
    () =>
      resources.find(
        (r) =>
          r.status === 'FAILED' &&
          (r.failure_reason?.includes('Scanned') ||
            r.failure_reason?.includes('OCR') ||
            r.failure_reason?.includes('extractable')),
      ) ?? null,
    [resources],
  );

  const filteredResources = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return resources.filter((item) => {
      if (
        q &&
        !item.original_filename.toLowerCase().includes(q) &&
        !(item.checksum_sha256 || item.id).toLowerCase().includes(q)
      ) {
        return false;
      }
      if (typeFilter !== 'all' && item.resource_kind !== typeFilter) {
        return false;
      }
      if (statusFilter !== 'all' && item.status !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [resources, searchTerm, statusFilter, typeFilter]);

  const totalBytes = useMemo(
    () => resources.reduce((acc, r) => acc + (r.file_size_bytes || 0), 0),
    [resources],
  );
  const readyCount = useMemo(
    () => resources.filter((r) => r.status === 'READY').length,
    [resources],
  );

  const handleAnalyzePyq = useCallback(
    async (res: ResourceItem) => {
      if (!projectId) return;
      setAnalyzingPyqResourceId(res.id);
      setPyqAnalysisError(null);
      const engine =
        INFERENCE_ENGINE_OPTIONS.find((e) => e.id === inferProvider) ??
        INFERENCE_ENGINE_OPTIONS[0]!;
      try {
        const resPayload = await apiRequest<{ data?: PyqAnalysisPattern }>(
          `/projects/${projectId}/resources/${res.id}/analyze-pyq`,
          {
            body: JSON.stringify({
              bypass_cache: true,
              model: engine.model,
              provider: engine.id,
            }),
            method: 'POST',
            requireAuth: true,
          },
        );
        if (resPayload?.data) {
          setActivePyqPattern(resPayload.data);
          setShowPyqBlueprintModal(true);
          if (resPayload.data.is_fallback) {
            showToast(
              `PYQ analysis used heuristic fallback (${resPayload.data.fallback_reason || 'model unavailable'}).`,
              'info',
            );
          }
        } else {
          setPyqAnalysisError(
            `No blueprint pattern was returned for "${res.original_filename}".`,
          );
        }
      } catch (err: unknown) {
        const message =
          err instanceof Error
            ? err.message
            : 'Failed to analyze exam blueprint pattern.';
        setPyqAnalysisError(
          `Could not analyze "${res.original_filename}": ${message}`,
        );
      } finally {
        setAnalyzingPyqResourceId(null);
      }
    },
    [inferProvider, projectId, showToast],
  );

  const handleStartTopicInference = useCallback(async () => {
    if (!projectId) return;
    setIsInferringTopics(true);
    const engine =
      INFERENCE_ENGINE_OPTIONS.find((e) => e.id === inferProvider) ??
      INFERENCE_ENGINE_OPTIONS[0]!;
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
      if (inferPayload?.data?.is_fallback) {
        showToast(
          `Topic extraction used heuristic fallback (${inferPayload.data.fallback_reason || 'model unavailable'}).`,
          'info',
        );
        return;
      }
      navigate(`/app/projects/${projectId}/topics`);
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : 'Topic inference failed.',
        'error',
      );
    } finally {
      setIsInferringTopics(false);
    }
  }, [inferProvider, navigate, projectId, showToast]);

  const handleStartProcessing = useCallback(
    async (id: string) => {
      try {
        if (projectId) {
          await apiRequest(`/projects/${projectId}/resources/${id}/process`, {
            method: 'POST',
            requireAuth: true,
          });
        }
        setResources((prev) => {
          const next = prev.map((r) =>
            r.id === id
              ? {
                  ...r,
                  processing_stage: 'Stage 1 of 4: Retrieving document',
                  status: 'PROCESSING' as const,
                }
              : r,
          );
          if (projectId) updateProjectCache(projectId, { resources: next });
          return next;
        });
        showToast('Resource processing started.', 'info');
      } catch (err: unknown) {
        showToast(
          err instanceof Error
            ? err.message
            : 'Failed to trigger resource processing.',
          'error',
        );
        void loadData();
      }
    },
    [loadData, projectId, showToast],
  );

  const handleArchiveResource = useCallback(
    async (id: string) => {
      try {
        if (projectId) {
          await apiRequest(`/projects/${projectId}/resources/${id}/archive`, {
            method: 'POST',
            requireAuth: true,
          });
        }
        setResources((prev) => {
          const next = prev.filter((r) => r.id !== id);
          if (projectId) updateProjectCache(projectId, { resources: next });
          return next;
        });
        setSelectedDrawerResource((curr) => (curr?.id === id ? null : curr));
        showToast('Resource archived.', 'info');
      } catch (err: unknown) {
        showToast(
          err instanceof Error ? err.message : 'Failed to archive resource.',
          'error',
        );
        void loadData();
      }
    },
    [loadData, projectId, showToast],
  );

  const validateAndStageFile = useCallback((file: File) => {
    const lower = file.name.toLowerCase();
    const isValid = ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext));

    if (!isValid) {
      setUploadError(
        'Supported formats: selectable digital PDF, DOCX documents, and PPTX presentations.',
      );
      return;
    }
    if (file.size > 100 * 1024 * 1024) {
      setUploadError('File exceeds the 100 MB limit for document uploads.');
      return;
    }

    if (lower.endsWith('.pptx')) {
      setUploadKind('PRESENTATION');
    }

    setStagedFile(file);
  }, []);

  const handleFileDrop = useCallback(
    (e: DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setUploadError(null);
      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        validateAndStageFile(e.dataTransfer.files[0]);
      }
    },
    [validateAndStageFile],
  );

  const handleFileInput = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      setUploadError(null);
      if (e.target.files && e.target.files[0]) {
        validateAndStageFile(e.target.files[0]);
      }
    },
    [validateAndStageFile],
  );

  const confirmStagedUpload = useCallback(async () => {
    if (!stagedFile || !projectId) return;

    try {
      setUploadError(null);
      setUploadProgress(20);
      const mimeType = getFileMimeType(stagedFile);

      const initPayload = await apiRequest<{
        data: { resource_id: string; storage_path: string };
      }>(`/projects/${projectId}/resources/upload-init`, {
        body: JSON.stringify({
          file_size_bytes: stagedFile.size,
          filename: stagedFile.name,
          mime_type: mimeType,
          resource_kind: uploadKind,
        }),
        method: 'POST',
        requireAuth: true,
      });

      const { resource_id, storage_path } = initPayload.data;
      setUploadProgress(50);

      const bucketObjectKey = storage_path.startsWith('resources/')
        ? storage_path.slice('resources/'.length)
        : storage_path;

      const { error: storageError } = await getSupabaseClient()
        .storage.from('resources')
        .upload(bucketObjectKey, stagedFile, {
          contentType: mimeType,
          upsert: true,
        });

      if (storageError) {
        const errorMsg = storageError.message ?? '';
        const isBucketNotFound =
          errorMsg.toLowerCase().includes('bucket not found') ||
          (storageError as unknown as { statusCode?: string }).statusCode ===
            '404';
        if (isBucketNotFound) {
          throw new Error(
            "Storage bucket 'resources' does not exist in Supabase. Please create the 'resources' bucket in your Supabase Dashboard under Storage.",
          );
        }
        throw new Error(`Storage upload failed: ${errorMsg}`);
      }

      setUploadProgress(85);

      const finalizePayload = await apiRequest<{ data: ResourceItem }>(
        `/projects/${projectId}/resources`,
        {
          body: JSON.stringify({
            original_filename: stagedFile.name,
            resource_id,
            resource_kind: uploadKind,
          }),
          method: 'POST',
          requireAuth: true,
        },
      );

      setUploadProgress(100);
      const newResource = enrichEvidenceSummary(
        normalizeResource({
          ...finalizePayload.data,
          evidence_summary:
            'Uploaded · Manual start required to prevent unneeded tokenization',
        }),
      );

      setResources((prev) => {
        const next = [newResource, ...prev];
        updateProjectCache(projectId, { resources: next });
        return next;
      });
      setStagedFile(null);
      setUploadProgress(null);
      setIsUploadOpen(false);
      showToast(`Uploaded "${newResource.original_filename}".`, 'success');
    } catch (err: unknown) {
      setUploadError(
        err instanceof Error ? err.message : 'Upload failed. Please try again.',
      );
      setUploadProgress(null);
    }
  }, [projectId, showToast, stagedFile, uploadKind]);

  const handleExportManifest = useCallback(
    (resource: ResourceItem) => {
      const manifest = {
        checksum_sha256: resource.checksum_sha256,
        chunk_count:
          drawerDetails?.chunk_count ?? resource.evidence_tokens ?? 0,
        created_at: resource.created_at,
        exported_at: new Date().toISOString(),
        file_size_bytes: resource.file_size_bytes,
        id: resource.id,
        original_filename: resource.original_filename,
        page_count: resource.page_count,
        processing_runs:
          drawerDetails?.processing_runs ??
          (drawerDetails?.processing_run ? [drawerDetails.processing_run] : []),
        resource_kind: resource.resource_kind,
        status: resource.status,
        storage_path: resource.storage_path,
      };
      const safeName = resource.original_filename.replace(
        /[^a-z0-9._-]+/gi,
        '_',
      );
      triggerBlobDownload(
        JSON.stringify(manifest, null, 2),
        `${safeName}.manifest.json`,
        'application/json',
      );
      showToast(
        `Exported manifest for "${resource.original_filename}".`,
        'success',
      );
    },
    [drawerDetails, showToast],
  );

  const handleCopyChecksum = useCallback(
    async (checksum: string) => {
      try {
        await navigator.clipboard.writeText(checksum);
        showToast('SHA-256 checksum copied to clipboard.', 'success');
      } catch {
        showToast('Could not copy checksum to clipboard.', 'error');
      }
    },
    [showToast],
  );

  return {
    activePyqPattern,
    analyzingPyqResourceId,
    confirmStagedUpload,
    dismissToast,
    dismissedBanner,
    drawerDetails,
    filteredResources,
    handleAnalyzePyq,
    handleArchiveResource,
    handleCopyChecksum,
    handleExportManifest,
    handleFileDrop,
    handleFileInput,
    handleStartProcessing,
    handleStartTopicInference,
    inferProvider,
    isInferModalOpen,
    isInferringTopics,
    isLoading,
    isUploadOpen,
    loadData,
    project,
    pyqAnalysisError,
    readyCount,
    resources,
    scannedFailedResource,
    searchTerm,
    selectedDrawerResource,
    setDismissedBanner,
    setInferProvider,
    setIsInferModalOpen,
    setIsUploadOpen,
    setPyqAnalysisError,
    setSearchTerm,
    setSelectedDrawerResource,
    setShowPyqBlueprintModal,
    setStagedFile,
    setStatusFilter,
    setTypeFilter,
    setUploadError,
    setUploadKind,
    showPyqBlueprintModal,
    stagedFile,
    statusFilter,
    toast,
    totalBytes,
    typeFilter,
    uploadError,
    uploadKind,
    uploadProgress,
  };
}
