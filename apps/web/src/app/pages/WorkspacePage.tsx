import { Icon } from '../components/ui';
import { WorkspaceHeader } from '../../components/layout/WorkspaceHeader';
import { ToastBanner } from '../../components/ui/ToastBanner';
import { ProjectCard } from '../../features/workspace/ProjectCard';
import { ProjectModals } from '../../features/workspace/ProjectModals';
import { useWorkspaceProjects } from '../../features/workspace/useWorkspaceProjects';
import { WorkspaceTelemetryStrip } from '../../features/workspace/WorkspaceTelemetryStrip';
import type { Project } from '../../types/domain';

export type { Project };

export function WorkspacePage({
  initialProjects,
}: {
  initialProjects?: Project[];
} = {}) {
  const ws = useWorkspaceProjects(initialProjects);

  return (
    <div className="min-h-screen bg-surface font-body-md text-on-surface flex flex-col antialiased">
      <WorkspaceHeader
        breadcrumb={
          <>
            <span className="text-on-surface-variant">Workspace</span>
            <span className="text-outline-variant">/</span>
            <span className="text-primary font-medium">Projects</span>
          </>
        }
        rightSlot={
          <div className="hidden lg:flex items-center gap-2 px-3 py-1 bg-surface-container-high rounded-full border border-surface-variant">
            <span className="w-2 h-2 rounded-full bg-secondary animate-pulse" />
            <span className="font-label-sm text-label-sm text-on-surface font-medium">
              Local Ollama Inference: Online
            </span>
          </div>
        }
        userEmail={ws.userEmail}
      />

      <main className="w-full flex-1 flex flex-col">
        <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-8 py-8 flex flex-col gap-6">
          <section className="flex flex-col gap-4">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="flex flex-col gap-1 max-w-3xl">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-tertiary-fixed text-on-tertiary-fixed w-fit font-label-sm text-label-sm uppercase tracking-widest font-semibold">
                  <Icon name="school" size={13} />
                  <span>Academic Curriculum Workspaces</span>
                </div>
                <h1 className="font-headline-lg text-headline-lg text-on-surface tracking-tight mt-1">
                  Your Study Projects
                </h1>
                <p className="font-body-md text-body-md text-on-surface-variant">
                  Isolated course environments for syllabus-grounded PDF
                  ingestion, topic extraction, and exam question generation.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  className="flex items-center gap-2 bg-primary text-on-primary px-4 py-2.5 rounded-lg font-headline-sm text-headline-sm shadow-sm hover:bg-primary/90 active:scale-[0.985] transition-all"
                  onClick={() => ws.setIsCreateOpen(true)}
                  type="button"
                >
                  <span className="text-lg leading-none">+</span>
                  <span>New Project</span>
                </button>
              </div>
            </div>

            <WorkspaceTelemetryStrip
              activeCount={ws.telemetry.activeCount}
              totalResources={ws.telemetry.totalResources}
              totalTopics={ws.telemetry.totalTopics}
            />
          </section>

          <section className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-outline">
                <Icon name="search" size={16} />
              </span>
              <input
                aria-label="Filter projects by course name"
                className="w-full bg-surface-container-lowest text-on-surface placeholder:text-outline font-body-sm text-body-sm pl-9 pr-3 py-2 rounded-lg shadow-sm border border-outline-variant/30 focus:outline-none focus:ring-2 focus:ring-primary/20"
                onChange={(e) => ws.setSearchFilter(e.target.value)}
                placeholder="Filter projects by course name..."
                type="text"
                value={ws.searchFilter}
              />
            </div>

            <div className="flex items-center bg-surface-container-high p-1 rounded-lg border border-outline-variant/20 self-start sm:self-auto">
              <button
                className={`px-3 py-1.5 rounded-md font-label-md text-label-md font-medium transition-all ${
                  ws.activeTab === 'active'
                    ? 'bg-surface-container-lowest text-on-surface shadow-sm font-semibold'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
                onClick={() => ws.setActiveTab('active')}
                type="button"
              >
                Active Projects ({ws.telemetry.activeCount})
              </button>
              <button
                className={`px-3 py-1.5 rounded-md font-label-md text-label-md font-medium transition-all ${
                  ws.activeTab === 'archived'
                    ? 'bg-surface-container-lowest text-on-surface shadow-sm font-semibold'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
                onClick={() => ws.setActiveTab('archived')}
                type="button"
              >
                Archived ({ws.telemetry.archivedCount})
              </button>
            </div>
          </section>

          {ws.error && (
            <div
              className="p-4 rounded-lg bg-error-container text-on-error-container font-body-sm text-body-sm border border-error/20 flex items-center justify-between"
              role="alert"
            >
              <span>{ws.error}</span>
              <button
                className="text-error font-medium underline"
                onClick={() => ws.setError(null)}
                type="button"
              >
                Dismiss
              </button>
            </div>
          )}

          {ws.isLoading && (
            <div className="py-20 flex flex-col items-center justify-center gap-3">
              <span className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              <span className="font-body-md text-body-md text-on-surface-variant">
                Loading academic workspaces…
              </span>
            </div>
          )}

          {!ws.isLoading && ws.filteredProjects.length === 0 && (
            <div className="flex flex-col items-center justify-center py-16 px-4 bg-surface-container-lowest rounded-xl shadow-sm border border-outline-variant/30 text-center">
              <div className="w-16 h-16 rounded-2xl bg-surface-container-high flex items-center justify-center mb-4 text-primary">
                <Icon name="folder" size={32} />
              </div>
              <h2 className="font-headline-lg text-headline-lg text-on-surface tracking-tight mb-1">
                {ws.activeTab === 'archived'
                  ? 'No archived projects'
                  : 'No course projects yet'}
              </h2>
              <p className="font-body-md text-body-md text-on-surface-variant max-w-md mb-6">
                {ws.activeTab === 'archived'
                  ? 'All of your course projects are currently active and available.'
                  : 'Create a project to upload your syllabus and textbooks for verified question generation, deterministic citation graphs, and student mastery exams.'}
              </p>
              {ws.activeTab === 'active' && (
                <button
                  className="flex items-center gap-2 bg-primary text-on-primary px-6 py-2.5 rounded-lg font-headline-sm text-headline-sm shadow-sm hover:bg-primary/90 active:scale-[0.985] transition-all mb-8"
                  onClick={() => ws.setIsCreateOpen(true)}
                  type="button"
                >
                  <span className="text-lg leading-none">+</span>
                  <span>Create Your First Project</span>
                </button>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full max-w-2xl bg-surface-container-low p-4 rounded-xl text-left border border-outline-variant/20">
                <div className="flex items-start gap-2">
                  <span className="font-label-sm text-label-sm font-semibold text-primary px-2 py-0.5 rounded bg-primary-fixed">
                    01
                  </span>
                  <div>
                    <h4 className="font-headline-sm text-body-sm text-on-surface">
                      Upload PDFs
                    </h4>
                    <p className="font-body-sm text-body-sm text-on-surface-variant">
                      Ingest syllabi, lecture slides, and textbook chapters.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <span className="font-label-sm text-label-sm font-semibold text-primary px-2 py-0.5 rounded bg-primary-fixed">
                    02
                  </span>
                  <div>
                    <h4 className="font-headline-sm text-body-sm text-on-surface">
                      Extract Topics
                    </h4>
                    <p className="font-body-sm text-body-sm text-on-surface-variant">
                      Deterministic parsing maps verified curriculum concepts.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <span className="font-label-sm text-label-sm font-semibold text-primary px-2 py-0.5 rounded bg-primary-fixed">
                    03
                  </span>
                  <div>
                    <h4 className="font-headline-sm text-body-sm text-on-surface">
                      Synthesize
                    </h4>
                    <p className="font-body-sm text-body-sm text-on-surface-variant">
                      Generate locked questions with exact page references.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {!ws.isLoading && ws.filteredProjects.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {ws.filteredProjects.map((project) => (
                <ProjectCard
                  key={project.id}
                  isMenuOpen={ws.openMenuId === project.id}
                  onArchive={ws.openArchiveModal}
                  onRename={ws.openRenameModal}
                  onToggleMenu={(id) =>
                    ws.setOpenMenuId(ws.openMenuId === id ? null : id)
                  }
                  project={project}
                />
              ))}
            </div>
          )}
        </div>
      </main>

      <ProjectModals
        archiveError={ws.archiveError}
        archivingProject={ws.archivingProject}
        description={ws.description}
        editName={ws.editName}
        editingProject={ws.editingProject}
        isArchiving={ws.isArchiving}
        isCreateOpen={ws.isCreateOpen}
        isRenaming={ws.isRenaming}
        isSaving={ws.isSaving}
        name={ws.name}
        onArchiveConfirm={() => void ws.handleArchiveConfirm()}
        onCloseArchive={ws.closeArchiveModal}
        onCloseCreate={() => ws.setIsCreateOpen(false)}
        onCloseRename={ws.closeRenameModal}
        onCreateSubmit={(e) => void ws.createProject(e)}
        onDescriptionChange={ws.setDescription}
        onEditNameChange={ws.setEditName}
        onNameChange={ws.setName}
        onRenameSubmit={(e) => void ws.handleRenameSubmit(e)}
        renameError={ws.renameError}
      />

      <ToastBanner onDismiss={ws.dismissToast} toast={ws.toast} />
    </div>
  );
}
