import { useParams } from 'react-router-dom';
import { Icon } from '../components/ui';
import { InferenceEngineModal } from '../../components/layout/InferenceEngineModal';
import { ProjectPipelineShell } from '../../components/layout/ProjectPipelineShell';
import { ToastBanner } from '../../components/ui/ToastBanner';
import { PyqBlueprintModal } from '../../features/resources/PyqBlueprintModal';
import { ResourceFiltersBar } from '../../features/resources/ResourceFiltersBar';
import { ResourceInspectorDrawer } from '../../features/resources/ResourceInspectorDrawer';
import { ResourcesTable } from '../../features/resources/ResourcesTable';
import { ScannedDocumentAlert } from '../../features/resources/ScannedDocumentAlert';
import { UploadResourceModal } from '../../features/resources/UploadResourceModal';
import { useProjectResources } from '../../features/resources/useProjectResources';
import type {
  DrawerStatusDetails,
  ProcessingRunItem,
  ResourceItem,
} from '../../types/domain';

export type { DrawerStatusDetails, ProcessingRunItem, ResourceItem };

export function ProjectResourcesPage({
  initialResources,
}: {
  initialResources?: ResourceItem[];
} = {}) {
  const { projectId } = useParams<{ projectId: string }>();
  const resolvedProjectId = projectId ?? 'demo';
  const res = useProjectResources(projectId, initialResources);

  const isEmpty = !res.isLoading && res.resources.length === 0;

  return (
    <ProjectPipelineShell
      activeStep="resources"
      breadcrumbRootLabel="All projects"
      projectId={resolvedProjectId}
      projectName={res.project?.name ?? 'Study Corpus'}
      subHeaderRight={
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-surface-container font-label-sm text-label-sm text-on-surface">
            <span className="w-2 h-2 rounded-full bg-secondary" />
            <span>
              Active Corpus:{' '}
              <strong className="font-semibold text-on-surface">
                {res.readyCount} / {res.resources.length} Ready
              </strong>
            </span>
          </div>
          <div className="hidden md:flex items-center gap-1 font-label-sm text-label-sm text-on-surface-variant">
            <Icon name="check" size={14} />
            <span>Local-First Grounding</span>
          </div>
        </div>
      }
    >
      <main className="w-full px-4 sm:px-8 py-8 flex-1">
        <div className="max-w-[1440px] mx-auto flex flex-col gap-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl">
              <div className="flex items-center gap-1.5 mb-1">
                <Icon name="database" size={15} />
                <span className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
                  Project Resources · Local-First Ingestion
                </span>
              </div>
              <h1 className="font-headline-lg text-headline-lg text-on-surface">
                Study resources
              </h1>
              <p className="font-body-md text-body-md text-on-surface-variant mt-1.5">
                Uploaded PDFs, DOCX documents, and slide decks become the
                project&apos;s authoritative source material for grounded
                question generation.
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                className="flex items-center gap-1.5 px-3.5 py-2 rounded bg-surface-container-lowest text-on-surface hover:bg-surface-container font-body-sm text-body-sm shadow-sm transition-all border border-outline-variant/40"
                onClick={() => void res.loadData()}
                type="button"
              >
                <Icon name="refresh" size={16} />
                <span>Refresh resources</span>
              </button>
              {res.readyCount > 0 && (
                <button
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded bg-primary/10 text-primary hover:bg-primary/20 font-body-sm text-body-sm font-semibold transition-all border border-primary/20"
                  onClick={() => res.setIsInferModalOpen(true)}
                  type="button"
                >
                  <Icon name="spark" size={16} />
                  <span>Infer Topics</span>
                </button>
              )}
              <button
                className="flex items-center gap-1.5 px-4 py-2 rounded bg-primary text-on-primary font-body-sm text-body-sm font-medium shadow-sm hover:opacity-95 transition-all"
                onClick={() => res.setIsUploadOpen(true)}
                type="button"
              >
                <Icon name="upload" size={16} />
                <span>+ Upload Resource</span>
              </button>
            </div>
          </div>

          {res.scannedFailedResource && !res.dismissedBanner && (
            <ScannedDocumentAlert
              onDismiss={() => res.setDismissedBanner(true)}
              onUploadClick={() => res.setIsUploadOpen(true)}
              resource={res.scannedFailedResource}
            />
          )}

          {res.pyqAnalysisError && (
            <div
              className="p-3.5 rounded-lg bg-error-container/80 text-on-error-container border border-error/30 flex items-center justify-between gap-3 text-body-sm"
              role="alert"
            >
              <div className="flex items-center gap-2">
                <Icon name="alert" size={16} />
                <span>{res.pyqAnalysisError}</span>
              </div>
              <button
                aria-label="Dismiss error"
                className="p-1 rounded hover:bg-black/10 transition-colors"
                onClick={() => res.setPyqAnalysisError(null)}
                type="button"
              >
                <Icon name="close" size={14} />
              </button>
            </div>
          )}

          {res.isLoading && (
            <div className="w-full py-16 flex flex-col items-center justify-center text-on-surface-variant">
              <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mb-3" />
              <span className="font-body-sm text-body-sm text-outline">
                Loading project resources...
              </span>
            </div>
          )}

          {isEmpty && (
            <div className="w-full bg-surface-container-lowest rounded p-12 text-center shadow-sm flex flex-col items-center border border-outline-variant/30">
              <div className="w-16 h-16 rounded-full bg-surface-container-low text-primary flex items-center justify-center mb-4">
                <Icon name="upload" size={30} />
              </div>
              <h2 className="font-headline-md text-headline-md text-on-surface">
                Upload study resources to begin
              </h2>
              <p className="font-body-md text-body-md text-on-surface-variant max-w-md mt-1 mb-6">
                GroundQ relies on local study material to guarantee
                hallucination-free question generation. Ingest your lecture
                slides, textbooks, or course syllabi.
              </p>
              <button
                className="flex items-center gap-2 px-5 py-2.5 rounded bg-primary text-on-primary font-body-sm text-body-sm font-medium shadow-sm hover:opacity-95 transition-all"
                onClick={() => res.setIsUploadOpen(true)}
                type="button"
              >
                <Icon name="upload" size={18} />
                <span>+ Upload study resources</span>
              </button>
            </div>
          )}

          {!res.isLoading && res.resources.length > 0 && (
            <div className="flex flex-col gap-4">
              <ResourceFiltersBar
                filteredCount={res.filteredResources.length}
                onSearchChange={res.setSearchTerm}
                onStatusFilterChange={res.setStatusFilter}
                onTypeFilterChange={res.setTypeFilter}
                searchTerm={res.searchTerm}
                statusFilter={res.statusFilter}
                totalBytes={res.totalBytes}
                totalCount={res.resources.length}
                typeFilter={res.typeFilter}
              />

              <ResourcesTable
                analyzingPyqResourceId={res.analyzingPyqResourceId}
                onAnalyzePyq={(item) => void res.handleAnalyzePyq(item)}
                onArchive={(id) => void res.handleArchiveResource(id)}
                onCancelProcessing={res.handleCancelProcessingLocally}
                onSelectResource={res.setSelectedDrawerResource}
                onStartProcessing={(id) => void res.handleStartProcessing(id)}
                resources={res.filteredResources}
                totalBytes={res.totalBytes}
              />
            </div>
          )}
        </div>
      </main>

      <ResourceInspectorDrawer
        analyzingPyqResourceId={res.analyzingPyqResourceId}
        drawerDetails={res.drawerDetails}
        onAnalyzePyq={(item) => void res.handleAnalyzePyq(item)}
        onArchive={(id) => void res.handleArchiveResource(id)}
        onClose={() => res.setSelectedDrawerResource(null)}
        onCopyChecksum={(cs) => void res.handleCopyChecksum(cs)}
        onExportManifest={res.handleExportManifest}
        onReprocess={(id) => void res.handleStartProcessing(id)}
        resource={res.selectedDrawerResource}
      />

      <UploadResourceModal
        isOpen={res.isUploadOpen}
        onClose={() => {
          res.setIsUploadOpen(false);
          res.setStagedFile(null);
          res.setUploadError(null);
        }}
        onConfirmUpload={() => void res.confirmStagedUpload()}
        onFileDrop={res.handleFileDrop}
        onFileInput={res.handleFileInput}
        onRemoveStagedFile={() => res.setStagedFile(null)}
        onUploadKindChange={res.setUploadKind}
        projectName={res.project?.name}
        stagedFile={res.stagedFile}
        uploadError={res.uploadError}
        uploadKind={res.uploadKind}
        uploadProgress={res.uploadProgress}
      />

      <InferenceEngineModal
        confirmLabel="Start Extraction"
        isBusy={res.isInferringTopics}
        isOpen={res.isInferModalOpen}
        onClose={() => res.setIsInferModalOpen(false)}
        onConfirm={() => void res.handleStartTopicInference()}
        onSelectProvider={res.setInferProvider}
        selectedProvider={res.inferProvider}
        subtitle="Synthesize an academic curriculum hierarchy from your indexed resources."
        title="Select AI Topic Extraction Engine"
      />

      <PyqBlueprintModal
        isOpen={res.showPyqBlueprintModal}
        onClose={() => res.setShowPyqBlueprintModal(false)}
        pattern={res.activePyqPattern}
        projectId={resolvedProjectId}
      />

      <ToastBanner onDismiss={res.dismissToast} toast={res.toast} />
    </ProjectPipelineShell>
  );
}
