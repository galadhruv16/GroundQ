import { useParams } from 'react-router-dom';
import { Icon } from '../components/ui';
import { ProjectPipelineShell } from '../../components/layout/ProjectPipelineShell';
import { ToastBanner } from '../../components/ui/ToastBanner';
import { BloomDistributionSection } from '../../features/generation/BloomDistributionSection';
import { CockpitSidebar } from '../../features/generation/CockpitSidebar';
import { DifficultyAndFormatSection } from '../../features/generation/DifficultyAndFormatSection';
import { PresetArchetypeGrid } from '../../features/generation/PresetArchetypeGrid';
import { QualityInvariantsSection } from '../../features/generation/QualityInvariantsSection';
import { SavePresetModal } from '../../features/generation/SavePresetModal';
import { TopicTargetsSection } from '../../features/generation/TopicTargetsSection';
import { useGenerationStudio } from '../../features/generation/useGenerationStudio';
import { VolumeSection } from '../../features/generation/VolumeSection';

export function ProjectGenerationPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const resolvedProjectId = projectId ?? 'demo';
  const gen = useGenerationStudio(projectId);

  return (
    <ProjectPipelineShell
      activeStep="generation"
      breadcrumbRootLabel="Projects"
      numberStyle="dot"
      projectId={resolvedProjectId}
      projectName={gen.project?.name ?? 'Course Workspace'}
      stepLabels={{
        generation: 'Generation Studio',
        resources: `Resources (${gen.resources.length})`,
        topics: `Topics (${
          gen.totalSubtopicsCount > 0
            ? `${gen.topics.length} Modules · ${gen.totalSubtopicsCount} Topics`
            : gen.topics.length
        })`,
      }}
      subHeaderRight={
        <div className="flex items-center gap-2 font-label-sm text-label-sm">
          <span className="px-2 py-0.5 rounded bg-secondary/10 text-secondary font-semibold">
            Corpus: {gen.readyResourcesCount} / {gen.resources.length} Ready
          </span>
          <span className="hidden lg:inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface-container text-on-surface-variant">
            <Icon name="verified" size={13} />
            <span>Grounding Index: 100% Locked</span>
          </span>
        </div>
      }
    >
      <main className="w-full px-4 sm:px-8 py-6 flex-1">
        <div className="max-w-[1440px] mx-auto flex flex-col gap-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <h1 className="font-headline-lg text-headline-lg text-on-surface tracking-tight">
                  Generation Studio
                </h1>
                <span className="px-2 py-0.5 rounded bg-primary/10 text-primary font-label-sm text-label-sm font-semibold">
                  Taxonomy Active
                </span>
                <span className="px-2 py-0.5 rounded bg-secondary/15 text-secondary font-label-sm text-label-sm font-semibold">
                  {gen.targetProvider === 'gemini'
                    ? 'GEMINI CLOUD TURBO: READY'
                    : gen.targetProvider === 'groq'
                      ? 'GROQ CLOUD ENGINE: READY'
                      : 'LOCAL OLLAMA ENGINE: READY'}
                </span>
              </div>
              <p className="font-body-md text-body-md text-on-surface-variant max-w-3xl">
                Controllable blueprint builder and deterministic RAG question
                synthesizer for syllabus-grounded assessment.
              </p>
            </div>
            <div className="flex items-center gap-2 text-label-sm font-label-sm text-on-surface-variant">
              <Icon name="database" size={14} />
              <span>Full Syllabus ({gen.totalChunksCount} Chunks Mapped)</span>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <div className="xl:col-span-7 flex flex-col gap-6 min-w-0">
              <PresetArchetypeGrid
                activePresetName={gen.activePresetName}
                onApplyPyqPattern={gen.applyPyqPattern}
                onLoadCustomPreset={gen.handleLoadCustomPreset}
                onSelectPreset={gen.handleSelectPreset}
                presets={gen.presets}
                pyqPatterns={gen.pyqPatterns}
                selectedPyqPattern={gen.selectedPyqPattern}
              />

              <VolumeSection
                onQuestionCountChange={gen.setQuestionCount}
                questionCount={gen.questionCount}
              />

              <TopicTargetsSection
                collapsedModuleIds={gen.collapsedModuleIds}
                isLoading={gen.isLoading}
                onSelectTopicIdsChange={gen.setSelectedTopicIds}
                onToggleCollapse={(id) =>
                  gen.setCollapsedModuleIds((prev) => ({
                    ...prev,
                    [id]: !prev[id],
                  }))
                }
                onTopicWeightChange={(id, weight) =>
                  gen.setTopicWeights((prev) => ({ ...prev, [id]: weight }))
                }
                projectId={resolvedProjectId}
                selectedTopicIds={gen.selectedTopicIds}
                topicWeights={gen.topicWeights}
                topics={gen.topics}
                totalSubtopicsCount={gen.totalSubtopicsCount}
              />

              <BloomDistributionSection
                bloomDistribution={gen.bloomDistribution}
                onApplyPreset={gen.setBloomDistribution}
                onBloomChange={gen.handleBloomChange}
              />

              <DifficultyAndFormatSection
                difficultyItemCounts={gen.difficultyItemCounts}
                difficultyWeights={gen.difficultyWeights}
                onDifficultyItemCountChange={
                  gen.handleDifficultyItemCountChange
                }
                onDifficultySliderChange={gen.handleDifficultySliderChange}
                onSetDifficultyWeights={gen.setDifficultyWeights}
                onSetTypeWeights={gen.setTypeWeights}
                onToggleStyle={gen.handleToggleStyle}
                onTypeItemCountChange={gen.handleTypeItemCountChange}
                onTypeSliderChange={gen.handleTypeSliderChange}
                questionCount={gen.questionCount}
                stylesWeights={gen.stylesWeights}
                typeItemCounts={gen.typeItemCounts}
                typeWeights={gen.typeWeights}
              />

              <QualityInvariantsSection
                onRequireCitationChange={gen.setRequireCitationAnchors}
                onStrictDedupChange={gen.setStrictDeduplication}
                onTargetEngineChange={(prov, mod) => {
                  gen.setTargetProvider(prov);
                  gen.setTargetModel(mod);
                }}
                requireCitationAnchors={gen.requireCitationAnchors}
                strictDeduplication={gen.strictDeduplication}
                targetModel={gen.targetModel}
                targetProvider={gen.targetProvider}
              />
            </div>

            <CockpitSidebar
              activeStreamQuestion={gen.activeStreamQuestion}
              currentRun={gen.currentRun}
              executionStep={gen.executionStep}
              isGenerating={gen.isGenerating}
              onExportSpec={gen.handleExportSpec}
              onOpenSavePreset={() => gen.setShowSavePresetModal(true)}
              onStartGeneration={() => void gen.handleStartGeneration()}
              questionCount={gen.questionCount}
              recentRuns={gen.recentRuns}
              selectedTopicsCount={gen.selectedTopicIds.size}
              strictDeduplication={gen.strictDeduplication}
              targetModel={gen.targetModel}
              targetProvider={gen.targetProvider}
              totalChunksCount={gen.totalChunksCount}
            />
          </div>
        </div>
      </main>

      <SavePresetModal
        description={gen.newPresetDesc}
        isOpen={gen.showSavePresetModal}
        name={gen.newPresetName}
        onClose={() => gen.setShowSavePresetModal(false)}
        onDescriptionChange={gen.setNewPresetDesc}
        onNameChange={gen.setNewPresetName}
        onSubmit={(e) => void gen.handleSavePreset(e)}
      />

      <ToastBanner onDismiss={gen.dismissToast} toast={gen.toast} />
    </ProjectPipelineShell>
  );
}
