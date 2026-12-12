import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../../hooks/useToast';
import { ApiError, apiRequest } from '../../lib/api-client';
import { getSupabaseClient } from '../../lib/supabase';
import { clearProjectCache } from '../../app/services/session-store';
import type { Project } from '../../types/domain';

export function useWorkspaceProjects(initialProjects?: Project[]) {
  const navigate = useNavigate();
  const { dismissToast, showToast, toast } = useToast(4000);

  const [projects, setProjects] = useState<Project[]>(initialProjects ?? []);
  const [activeTab, setActiveTab] = useState<'active' | 'archived'>('active');
  const [searchFilter, setSearchFilter] = useState('');
  const [userEmail, setUserEmail] = useState<string>(
    'instructor@groundq.local',
  );
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(!initialProjects);

  // Create Modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Rename Modal
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [editName, setEditName] = useState('');
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);

  // Archive Modal
  const [archivingProject, setArchivingProject] = useState<Project | null>(
    null,
  );
  const [isArchiving, setIsArchiving] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  // Card context menu
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const runAuthedRequest = useCallback(
    async <T>(path: string, init?: RequestInit): Promise<T> => {
      try {
        return await apiRequest<T>(path, { ...init, requireAuth: true });
      } catch (err) {
        if (err instanceof ApiError && err.code === 'UNAUTHENTICATED') {
          navigate('/sign-in?redirectTo=/app');
        }
        throw err;
      }
    },
    [navigate],
  );

  useEffect(() => {
    let mounted = true;
    const controller = new AbortController();

    if (!initialProjects) {
      setIsLoading(true);
      void runAuthedRequest<{ data?: Project[] }>(
        '/projects?include_archived=true',
        { signal: controller.signal },
      )
        .then((payload) => {
          if (mounted) {
            setProjects(payload.data || []);
          }
        })
        .catch((requestError: unknown) => {
          if (!mounted) return;
          if (
            requestError instanceof DOMException &&
            requestError.name === 'AbortError'
          ) {
            return;
          }
          if (
            requestError instanceof ApiError &&
            requestError.code === 'UNAUTHENTICATED'
          ) {
            return;
          }
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Could not load your projects.',
          );
        })
        .finally(() => {
          if (mounted) {
            setIsLoading(false);
          }
        });
    } else {
      setIsLoading(false);
    }

    void getSupabaseClient()
      .auth.getUser()
      .then(({ data }) => {
        if (mounted && data.user?.email) {
          setUserEmail(data.user.email);
        }
      })
      .catch(() => {
        // Fallback default email stays displayed if offline
      });

    return () => {
      mounted = false;
      controller.abort();
    };
  }, [initialProjects, runAuthedRequest]);

  // Close open card dropdown on outside click or Escape
  useEffect(() => {
    if (!openMenuId) return;

    const handleClickOutside = () => setOpenMenuId(null);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenMenuId(null);
      }
    };

    document.addEventListener('click', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('click', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenuId]);

  const createProject = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      setError(null);
      setIsSaving(true);

      try {
        const payload = await runAuthedRequest<{ data: Project }>('/projects', {
          body: JSON.stringify({
            description: description.trim() || undefined,
            name: name.trim(),
          }),
          method: 'POST',
        });
        setProjects((current) => [payload.data, ...current]);
        setName('');
        setDescription('');
        setIsCreateOpen(false);
        showToast(`Created project "${payload.data.name}".`, 'success');
      } catch (requestError) {
        setError(
          requestError instanceof Error
            ? requestError.message
            : 'Could not create project.',
        );
      } finally {
        setIsSaving(false);
      }
    },
    [description, name, runAuthedRequest, showToast],
  );

  const openRenameModal = useCallback((project: Project) => {
    setEditingProject(project);
    setEditName(project.name);
    setRenameError(null);
    setOpenMenuId(null);
  }, []);

  const closeRenameModal = useCallback(() => {
    setEditingProject(null);
    setEditName('');
    setRenameError(null);
  }, []);

  const handleRenameSubmit = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (!editingProject) return;

      const trimmed = editName.trim();
      if (!trimmed) {
        setRenameError('Project name cannot be empty.');
        return;
      }
      if (trimmed.length > 120) {
        setRenameError('Project name cannot exceed 120 characters.');
        return;
      }

      setRenameError(null);
      setIsRenaming(true);

      try {
        const payload = await runAuthedRequest<{ data: Project }>(
          `/projects/${editingProject.id}`,
          {
            body: JSON.stringify({ name: trimmed }),
            method: 'PATCH',
          },
        );
        const updated = payload.data;
        setProjects((current) =>
          current.map((p) =>
            p.id === editingProject.id ? { ...p, name: updated.name } : p,
          ),
        );
        closeRenameModal();
        showToast(`Project renamed to "${updated.name}".`, 'success');
      } catch (requestError) {
        setRenameError(
          requestError instanceof Error
            ? requestError.message
            : 'Failed to rename project.',
        );
      } finally {
        setIsRenaming(false);
      }
    },
    [closeRenameModal, editName, editingProject, runAuthedRequest, showToast],
  );

  const openArchiveModal = useCallback((project: Project) => {
    setArchivingProject(project);
    setArchiveError(null);
    setOpenMenuId(null);
  }, []);

  const closeArchiveModal = useCallback(() => {
    setArchivingProject(null);
    setArchiveError(null);
  }, []);

  const handleArchiveConfirm = useCallback(async () => {
    if (!archivingProject) return;

    setIsArchiving(true);
    setArchiveError(null);

    try {
      const payload = await runAuthedRequest<{
        data?: { archived_at?: string };
      }>(`/projects/${archivingProject.id}/archive`, {
        method: 'POST',
      });
      const archivedAtTimestamp =
        payload.data?.archived_at || new Date().toISOString();
      const archivedName = archivingProject.name;
      const archivedId = archivingProject.id;

      clearProjectCache(archivedId);
      setProjects((current) =>
        current.map((p) =>
          p.id === archivedId ? { ...p, archived_at: archivedAtTimestamp } : p,
        ),
      );
      closeArchiveModal();
      showToast(`Project "${archivedName}" was archived.`, 'info');
    } catch (requestError) {
      setArchiveError(
        requestError instanceof Error
          ? requestError.message
          : 'Failed to archive project.',
      );
    } finally {
      setIsArchiving(false);
    }
  }, [archivingProject, closeArchiveModal, runAuthedRequest, showToast]);

  const filteredProjects = useMemo(() => {
    const query = searchFilter.trim().toLowerCase();
    return projects.filter((project) => {
      const isArchived = Boolean(project.archived_at);
      if (activeTab === 'active' && isArchived) return false;
      if (activeTab === 'archived' && !isArchived) return false;

      if (query) {
        const matchName = project.name.toLowerCase().includes(query);
        const matchDesc = project.description?.toLowerCase().includes(query);
        if (!matchName && !matchDesc) return false;
      }

      return true;
    });
  }, [activeTab, projects, searchFilter]);

  const telemetry = useMemo(() => {
    let activeCount = 0;
    let archivedCount = 0;
    let totalResources = 0;
    let totalTopics = 0;

    for (const p of projects) {
      if (p.archived_at) {
        archivedCount += 1;
      } else {
        activeCount += 1;
      }
      totalResources += p.resource_count ?? p.pdf_count ?? 0;
      totalTopics += p.topic_count ?? 0;
    }

    return {
      activeCount,
      archivedCount,
      totalResources,
      totalTopics,
    };
  }, [projects]);

  return {
    activeTab,
    archiveError,
    archivingProject,
    closeArchiveModal,
    closeRenameModal,
    createProject,
    description,
    dismissToast,
    editName,
    editingProject,
    error,
    filteredProjects,
    handleArchiveConfirm,
    handleRenameSubmit,
    isArchiving,
    isCreateOpen,
    isLoading,
    isRenaming,
    isSaving,
    name,
    openArchiveModal,
    openMenuId,
    openRenameModal,
    projects,
    renameError,
    searchFilter,
    setActiveTab,
    setDescription,
    setEditName,
    setError,
    setIsCreateOpen,
    setName,
    setOpenMenuId,
    setSearchFilter,
    telemetry,
    toast,
    userEmail,
  };
}
