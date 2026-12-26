import { Link, useParams } from 'react-router-dom';
import { Icon } from '../components/ui';
import { ProjectPipelineShell } from '../../components/layout/ProjectPipelineShell';
import { ToastBanner } from '../../components/ui/ToastBanner';
import { BulkRegenerateModal } from '../../features/questions/BulkRegenerateModal';
import { EditQuestionVersionModal } from '../../features/questions/EditQuestionVersionModal';
import { QuestionFeedList } from '../../features/questions/QuestionFeedList';
import { QuestionFiltersSidebar } from '../../features/questions/QuestionFiltersSidebar';
import { QuestionInspectorPane } from '../../features/questions/QuestionInspectorPane';
import { QuestionVersionHistoryModal } from '../../features/questions/QuestionVersionHistoryModal';
import { RegenerateTweakDrawer } from '../../features/questions/RegenerateTweakDrawer';
import { useQuestionsBank } from '../../features/questions/useQuestionsBank';
import type { QuestionItem } from '../../types/domain';

export type { QuestionItem };

export function ProjectQuestionsPage({
  initialQuestions,
}: {
  initialQuestions?: QuestionItem[];
} = {}) {
  const { projectId } = useParams<{ projectId: string }>();
  const resolvedProjectId = projectId ?? 'demo';
  const qb = useQuestionsBank(projectId, initialQuestions);

  return (
    <ProjectPipelineShell
      activeStep="questions"
      breadcrumbRootLabel="Workspaces"
      lockViewportHeight={true}
      numberStyle="padded"
      projectId={resolvedProjectId}
      projectName={qb.project?.name ?? 'Course Workspace'}
      stepLabels={{
        export: 'Export & Paper Builder',
        generation: 'Generation Studio',
        practice: 'Practice & Mock Studio',
        questions: 'Question Review',
        topics: 'Topic Map',
      }}
      subHeaderRight={
        <div className="flex items-center space-x-2 text-xs font-mono text-[#64748b]">
          <div className="flex items-center space-x-2 bg-[#f8fafc] border border-[#e2e8f0] text-xs font-mono px-3 py-1 rounded-full text-[#64748b]">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600" />
            </span>
            <span>{qb.questions.length} Questions Synthesized</span>
            <span className="text-[#cbd5e1]">•</span>
            <span className="text-emerald-700 font-semibold">
              100% Grounded
            </span>
          </div>
          <Link
            className="hidden md:inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-lg border border-[#e2e8f0] hover:bg-[#f8fafc] text-[#334155] font-mono text-xs font-semibold transition-all"
            to={`/app/projects/${resolvedProjectId}/practice`}
          >
            <Icon name="school" size={13} />
            <span>Practice &amp; Mock</span>
          </Link>
          <Link
            className="hidden md:inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-[#3157d5] hover:bg-[#2544ab] text-white font-mono text-xs font-semibold transition-all"
            to={`/app/projects/${resolvedProjectId}/export`}
          >
            <Icon name="print" size={13} />
            <span>Export Paper</span>
          </Link>
        </div>
      }
    >
      <main className="flex-1 min-h-0 flex overflow-hidden bg-[#fbf8fc]">
        <QuestionFiltersSidebar
          counts={qb.counts}
          distinctRuns={qb.distinctRuns}
          distinctTopics={qb.distinctTopics}
          onResetTopics={() => qb.setSelectedTopics(new Set())}
          onSearchChange={qb.setSearchQuery}
          onSelectBloomToggle={(slug, checked) =>
            qb.setSelectedBlooms((prev) => {
              const next = new Set(prev);
              if (checked) next.add(slug);
              else next.delete(slug);
              return next;
            })
          }
          onSelectDifficulty={qb.setSelectedDifficulty}
          onSelectRun={qb.setSelectedRunId}
          onSelectTopicToggle={(topicName, checked) =>
            qb.setSelectedTopics((prev) => {
              const next = new Set(prev);
              if (checked) next.add(topicName);
              else next.delete(topicName);
              return next;
            })
          }
          onSelectType={qb.setSelectedType}
          onStatusChange={qb.setStatusFilter}
          onVerifiedOnlyChange={qb.setVerifiedOnly}
          searchQuery={qb.searchQuery}
          selectedBlooms={qb.selectedBlooms}
          selectedDifficulty={qb.selectedDifficulty}
          selectedRunId={qb.selectedRunId}
          selectedTopics={qb.selectedTopics}
          selectedType={qb.selectedType}
          statusFilter={qb.statusFilter}
          totalQuestions={qb.questions.length}
          verifiedOnly={qb.verifiedOnly}
        />

        <QuestionFeedList
          activeQuestionId={qb.activeQuestion?.id ?? null}
          bulkSelectedIds={qb.bulkSelectedIds}
          filteredQuestions={qb.filteredQuestions}
          hasDuplicateSortOrders={qb.hasDuplicateSortOrders}
          isLoading={qb.isLoading}
          onBulkAccept={() => void qb.handleBulkAccept()}
          onOpenBulkRegen={() => qb.setIsBulkRegenModalOpen(true)}
          onOpenTweak={qb.handleOpenTweakDrawer}
          onSelectAll={qb.handleSelectAll}
          onSelectQuestion={qb.setSelectedQuestionId}
          onSortOrderChange={qb.setSortOrder}
          onToggleBulkSelect={qb.toggleBulkSelect}
          onUpdateStatus={(id, status) =>
            void qb.handleUpdateStatus(id, status)
          }
          projectId={resolvedProjectId}
          sortOrder={qb.sortOrder}
          totalQuestions={qb.questions.length}
        />

        <QuestionInspectorPane
          activeQuestion={qb.activeQuestion}
          isRevalidating={qb.isRevalidating}
          onArchiveQuestion={(id) => void qb.handleArchiveQuestion(id)}
          onOpenEditModal={qb.handleOpenEditModal}
          onOpenTweakDrawer={qb.handleOpenTweakDrawer}
          onOpenVersionHistory={() => void qb.handleOpenVersionHistory()}
          onRevalidate={() => void qb.handleRevalidateQuestion()}
          onToggleAnswer={() => qb.setShowAnswer((p) => !p)}
          onToggleGrounding={() => qb.setShowGrounding((p) => !p)}
          onUpdateStatus={(id, status) =>
            void qb.handleUpdateStatus(id, status)
          }
          showAnswer={qb.showAnswer}
          showGrounding={qb.showGrounding}
          totalQuestions={qb.questions.length}
        />
      </main>

      <EditQuestionVersionModal
        editExplanation={qb.editExplanation}
        editModelAnswer={qb.editModelAnswer}
        editOptions={qb.editOptions}
        editStem={qb.editStem}
        isOpen={qb.isEditingModalOpen}
        isSaving={qb.isSavingEdit}
        onClose={() => qb.setIsEditingModalOpen(false)}
        onExplanationChange={qb.setEditExplanation}
        onModelAnswerChange={qb.setEditModelAnswer}
        onOptionsChange={qb.setEditOptions}
        onStemChange={qb.setEditStem}
        onSubmit={(e) => void qb.handleSaveEditedVersion(e)}
      />

      <RegenerateTweakDrawer
        isOpen={qb.isTweakDrawerOpen}
        isRegenerating={qb.isRegenerating}
        onBloomChange={qb.setTweakBloom}
        onCancel={qb.handleCancelRegenerate}
        onClose={() => qb.setIsTweakDrawerOpen(false)}
        onDifficultyChange={qb.setTweakDifficulty}
        onEngineChange={(engine) => {
          qb.setTweakEngine(engine);
          qb.setTweakError(null);
        }}
        onExecute={() => void qb.handleExecuteRegenerate()}
        onGuidanceChange={qb.setTweakGuidance}
        tweakBloom={qb.tweakBloom}
        tweakDifficulty={qb.tweakDifficulty}
        tweakEngine={qb.tweakEngine}
        tweakError={qb.tweakError}
        tweakGuidance={qb.tweakGuidance}
        tweakQuestion={qb.tweakQuestion}
      />

      <BulkRegenerateModal
        bulkRegenEngine={qb.bulkRegenEngine}
        bulkRegenError={qb.bulkRegenError}
        bulkRegenGuidance={qb.bulkRegenGuidance}
        isOpen={qb.isBulkRegenModalOpen}
        isRegenerating={qb.isBulkRegenerating}
        onCancel={qb.handleCancelBulkRegenerate}
        onClose={() => qb.setIsBulkRegenModalOpen(false)}
        onEngineChange={(engine) => {
          qb.setBulkRegenEngine(engine);
          qb.setBulkRegenError(null);
        }}
        onExecute={() => void qb.handleExecuteBulkRegenerate()}
        onGuidanceChange={qb.setBulkRegenGuidance}
        selectedCount={qb.bulkSelectedIds.size}
      />

      <QuestionVersionHistoryModal
        currentVersionNumber={
          qb.activeQuestion?.current_version?.version_number
        }
        error={qb.versionHistoryError}
        isLoading={qb.isLoadingVersionHistory}
        isOpen={qb.isVersionHistoryOpen}
        onClose={() => qb.setIsVersionHistoryOpen(false)}
        questionLabel={
          qb.activeQuestion
            ? `Question #${String(qb.activeQuestion.sort_order).padStart(2, '0')}`
            : undefined
        }
        versions={qb.versionHistoryItems}
      />

      <ToastBanner onDismiss={qb.dismissToast} toast={qb.toast} />
    </ProjectPipelineShell>
  );
}
