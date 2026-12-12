import { Link, useParams } from 'react-router-dom';
import { Icon } from '../components/ui';
import { InferenceEngineModal } from '../../components/layout/InferenceEngineModal';
import { ProjectPipelineShell } from '../../components/layout/ProjectPipelineShell';
import { ToastBanner } from '../../components/ui/ToastBanner';
import { AddTopicDrawer } from '../../features/topics/AddTopicDrawer';
import { TopicEvidenceInspector } from '../../features/topics/TopicEvidenceInspector';
import { TopicHierarchyTree } from '../../features/topics/TopicHierarchyTree';
import { useProjectTopics } from '../../features/topics/useProjectTopics';
import type { TopicWithSubtopics } from '../../types/domain';

export function ProjectTopicsPage({
  initialModules,
  initialReadyCount,
  initialTotalCount,
}: {
  initialModules?: TopicWithSubtopics[];
  initialReadyCount?: number;
  initialTotalCount?: number;
} = {}) {
  const { projectId } = useParams<{ projectId: string }>();
  const resolvedProjectId = projectId ?? 'demo';
  const tp = useProjectTopics(
    projectId,
    initialModules,
    initialReadyCount,
    initialTotalCount,
  );

  return (
    <ProjectPipelineShell
      activeStep="topics"
      breadcrumbRootLabel="Projects"
      projectId={resolvedProjectId}
      projectName={tp.project?.name ?? 'Course Workspace'}
      subHeaderRight={
        <div className="flex items-center gap-3 text-label-sm font-label-sm">
          <span className="text-on-surface-variant">
            Active Corpus:{' '}
            <strong className="text-on-surface">
              {tp.readyResourceCount} / {tp.totalResourceCount} Ready
            </strong>
          </span>
          <span className="hidden md:inline text-secondary font-medium">
            Grounding Index: 100% Locked
          </span>
          <span className="hidden lg:inline text-on-surface-variant">
            Mapped Chunks: <strong>{tp.totalMappedChunks} Units</strong>
          </span>
        </div>
      }
    >
      <main className="w-full flex-1 flex flex-col">
        <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-8 py-8 flex flex-col gap-6">
          {/* Live Telemetry Summary Strip */}
          <div className="flex flex-wrap items-center gap-4 p-3 rounded-lg bg-surface-container-low border border-outline-variant/30">
            <div className="flex flex-col pr-4">
              <span className="font-label-sm text-label-sm text-on-surface-variant uppercase">
                Active Corpus
              </span>
              <span className="font-headline-sm text-headline-sm text-on-surface flex items-center gap-1">
                <span className="text-secondary font-bold">✓</span>
                {tp.readyResourceCount} / {tp.totalResourceCount} Ready
              </span>
            </div>
            <div className="w-px h-8 bg-surface-variant" />
            <div className="flex flex-col pr-4">
              <span className="font-label-sm text-label-sm text-on-surface-variant uppercase">
                Grounding Index
              </span>
              <span className="font-headline-sm text-headline-sm text-secondary flex items-center gap-1">
                <Icon name="verified" size={16} />
                100% Locked
              </span>
            </div>
            <div className="w-px h-8 bg-surface-variant" />
            <div className="flex flex-col">
              <span className="font-label-sm text-label-sm text-on-surface-variant uppercase">
                Mapped Chunks
              </span>
              <span className="font-headline-sm text-headline-sm text-on-surface font-label-sm">
                {tp.totalMappedChunks} Units
              </span>
            </div>
          </div>

          {tp.viewMode === 'zero' && (
            <div className="p-4 rounded-lg bg-error-container text-on-error-container flex items-start gap-4 shadow-sm border border-error/20">
              <Icon name="alert" size={24} />
              <div className="flex-1">
                <h2 className="font-headline-sm text-headline-sm font-semibold">
                  Zero Processed Resources Ingested
                </h2>
                <p className="font-body-sm text-body-sm mt-1">
                  GroundQ requires at least one processed syllabus, PDF
                  textbook, or lecture note transcript to deterministically
                  infer knowledge nodes. Please navigate to the Resources stage.
                </p>
                <Link
                  className="mt-3 px-4 py-1.5 rounded bg-error text-on-error font-body-sm text-body-sm font-medium hover:bg-error/90 transition-colors inline-flex items-center gap-2"
                  to={`/app/projects/${resolvedProjectId}/resources`}
                >
                  <Icon name="upload" size={16} />
                  <span>Go to Resources Workspace</span>
                </Link>
              </div>
            </div>
          )}

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-1">
              <span className="font-label-sm text-label-sm uppercase tracking-widest text-outline">
                Curriculum Architecture · Deterministic Taxonomy
              </span>
              <h1 className="font-headline-lg text-headline-lg text-on-surface">
                Topic map &amp; knowledge coverage
              </h1>
              <p className="font-body-md text-body-md text-on-surface-variant max-w-2xl">
                Review and structure the concept hierarchy inferred from your
                processed resources. This map determines the blueprint targets
                for question generation.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap shrink-0">
              <button
                className="px-4 py-2 rounded-lg bg-primary text-on-primary font-headline-sm text-headline-sm hover:bg-primary/90 transition-all shadow-sm flex items-center gap-2 active:scale-[0.985] disabled:opacity-50"
                disabled={tp.isInferring}
                onClick={() => tp.setIsInferModalOpen(true)}
                type="button"
              >
                <Icon name="spark" size={18} />
                <span>
                  {tp.isInferring
                    ? 'Extracting Topics...'
                    : 'Infer Topics from Resources'}
                </span>
              </button>
              <button
                className="px-4 py-2 rounded-lg bg-surface-container-lowest text-on-surface hover:bg-surface-container font-headline-sm text-headline-sm shadow-sm transition-all flex items-center gap-2 border border-outline-variant/30"
                onClick={() => tp.openAddTopicModal('NEW_MODULE')}
                type="button"
              >
                <span>+</span>
                <span>Add Topic Manually</span>
              </button>
              <button
                aria-label="Sort topic hierarchy"
                className={`p-2 rounded-lg shadow-sm transition-colors border border-outline-variant/30 ${
                  tp.sortAlphabetical
                    ? 'bg-primary-container text-primary'
                    : 'bg-surface-container-lowest text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                }`}
                onClick={tp.handleToggleSortHierarchy}
                title={
                  tp.sortAlphabetical
                    ? 'Restore curriculum order'
                    : 'Sort modules alphabetically'
                }
                type="button"
              >
                <Icon name="sort" size={20} />
              </button>
            </div>
          </div>

          {tp.viewMode === 'empty' && (
            <div className="w-full py-16 px-6 rounded-2xl bg-surface-container-lowest shadow-sm flex flex-col items-center justify-center text-center border border-outline-variant/30">
              <div className="w-16 h-16 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-4">
                <Icon name="tree" size={36} />
              </div>
              <span className="font-label-sm text-label-sm uppercase tracking-widest text-outline">
                Deterministic Extraction Required
              </span>
              <h2 className="font-headline-lg text-headline-lg text-on-surface mt-2 max-w-lg">
                No topics mapped yet
              </h2>
              <p className="font-body-md text-body-md text-on-surface-variant max-w-xl mt-2 mb-6">
                GroundQ has verified {tp.readyResourceCount} processed documents
                ready in your corpus. Click below to deterministically infer the
                hierarchical concept tree.
              </p>
              <div className="flex items-center gap-4 flex-wrap justify-center">
                <button
                  className="px-6 py-2.5 rounded-lg bg-primary text-on-primary font-headline-sm text-headline-sm shadow hover:bg-primary/90 transition-all flex items-center gap-2"
                  disabled={tp.isInferring}
                  onClick={() => tp.setIsInferModalOpen(true)}
                  type="button"
                >
                  <Icon name="spark" size={20} />
                  <span>Infer Topics from Resources</span>
                </button>
                <button
                  className="px-6 py-2.5 rounded-lg bg-surface-container text-on-surface font-headline-sm text-headline-sm hover:bg-surface-container-high transition-colors"
                  onClick={() => tp.openAddTopicModal('NEW_MODULE')}
                  type="button"
                >
                  Create Empty Hierarchy
                </button>
              </div>
            </div>
          )}

          {tp.viewMode === 'normal' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <TopicHierarchyTree
                collapsedModuleIds={tp.collapsedModuleIds}
                filteredModules={tp.filteredModules}
                modules={tp.modules}
                onArchiveTopic={(id, e) => void tp.handleArchiveTopic(id, e)}
                onCollapseAll={() => {
                  const allCollapsed: Record<string, boolean> = {};
                  tp.modules.forEach((m) => (allCollapsed[m.id] = true));
                  tp.setCollapsedModuleIds(allCollapsed);
                }}
                onExpandAll={() => tp.setCollapsedModuleIds({})}
                onOpenAddSubtopic={tp.openAddTopicModal}
                onSearchChange={tp.setSearchFilter}
                onSelectSubtopic={tp.handleSelectSubtopic}
                onToggleCollapse={tp.toggleModuleCollapse}
                searchFilter={tp.searchFilter}
                selectedSubtopic={tp.selectedSubtopic}
              />

              <TopicEvidenceInspector
                evidenceList={tp.evidenceList}
                selectedSubtopic={tp.selectedSubtopic}
              />
            </div>
          )}
        </div>
      </main>

      <AddTopicDrawer
        bloomDepth={tp.newTopicBloomDepth}
        description={tp.newTopicDescription}
        isOpen={tp.isDrawerOpen}
        modules={tp.modules}
        onBloomDepthChange={tp.setNewTopicBloomDepth}
        onClose={tp.closeDrawer}
        onDescriptionChange={tp.setNewTopicDescription}
        onParentChange={tp.setNewTopicParentId}
        onSourceChange={tp.setNewTopicSourceResource}
        onSubmit={(e) => void tp.handleCreateTopic(e)}
        onTitleChange={tp.setNewTopicTitle}
        parentId={tp.newTopicParentId}
        projectResources={tp.projectResources}
        sourceResource={tp.newTopicSourceResource}
        title={tp.newTopicTitle}
      />

      <InferenceEngineModal
        confirmLabel="Confirm & Extract Topics"
        isBusy={tp.isInferring}
        isOpen={tp.isInferModalOpen}
        onClose={() => tp.setIsInferModalOpen(false)}
        onConfirm={() => void tp.handleStartTopicInference()}
        onSelectProvider={tp.setInferProvider}
        selectedProvider={tp.inferProvider}
        subtitle="Select the AI reasoning engine to analyze your processed documents."
        title="Infer Knowledge Topics"
      />

      <ToastBanner onDismiss={tp.dismissToast} toast={tp.toast} />
    </ProjectPipelineShell>
  );
}
