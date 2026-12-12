import { Link, useParams } from 'react-router-dom';
import { ProjectPipelineShell } from '../../components/layout/ProjectPipelineShell';
import { MockExamTimer } from '../../features/practice/MockExamTimer';
import { PracticeQuestionCard } from '../../features/practice/PracticeQuestionCard';
import { PracticeQuestionMatrix } from '../../features/practice/PracticeQuestionMatrix';
import { PracticeScorecardView } from '../../features/practice/PracticeScorecardView';
import { ScientificCalculatorModal } from '../../features/practice/ScientificCalculatorModal';
import { SubmitConfirmModal } from '../../features/practice/SubmitConfirmModal';
import { usePracticeSession } from '../../features/practice/usePracticeSession';
import type { QuestionItem } from '../../types/domain';
import { Icon } from '../components/ui';

export interface ProjectPracticeStudioPageProps {
  initialQuestions?: QuestionItem[];
}

export function ProjectPracticeStudioPage({
  initialQuestions,
}: ProjectPracticeStudioPageProps = {}) {
  const { projectId = '' } = useParams<{ projectId: string }>();
  const session = usePracticeSession({ initialQuestions, projectId });

  const headerRight = (
    <div className="flex items-center space-x-2.5 shrink-0">
      <span className="hidden md:inline-flex text-[#3157d5] font-mono text-xs font-semibold bg-[#eef2ff] px-2 py-0.5 rounded border border-[#3157d5]/30">
        Interactive Practice Mode
      </span>

      {session.mode === 'mock' ? (
        <div className="flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-[#fef2f2] text-[#991b1b] border border-[#fecaca] font-mono text-xs font-semibold">
          <span className="w-2 h-2 rounded-full bg-[#ef4444] animate-pulse" />
          <span>Timed Mock Exam</span>
        </div>
      ) : (
        <div className="flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-[#ecfdf5] text-[#065f46] border border-[#a7f3d0] font-mono text-xs font-semibold">
          <span className="w-2 h-2 rounded-full bg-[#10b981]" />
          <span>Self-Paced Practice</span>
        </div>
      )}

      <MockExamTimer
        initialSeconds={session.timerInitialSeconds}
        isActive={
          session.mode === 'mock' &&
          !session.isSubmitted &&
          session.totalCount > 0
        }
        onExpire={session.handleTimerExpire}
        resetKey={session.timerResetKey}
        secondsRemainingRef={session.secondsRemainingRef}
      />

      {session.totalCount > 0 &&
        (!session.isSubmitted ? (
          <button
            className="px-3.5 py-1.5 rounded-lg bg-[#3157d5] hover:bg-[#2544ab] text-white font-mono text-xs font-semibold shadow-sm transition-all flex items-center space-x-1.5 active:scale-[0.98]"
            onClick={() => session.setIsSubmitModalOpen(true)}
            type="button"
          >
            <Icon name="check" size={14} />
            <span>Submit Assessment</span>
          </button>
        ) : (
          <button
            className="px-3 py-1.5 rounded-lg border border-[#3157d5] text-[#3157d5] hover:bg-[#eef2ff] font-mono text-xs font-semibold transition-all flex items-center space-x-1"
            onClick={session.handleRetakeExam}
            type="button"
          >
            <Icon name="refresh" size={13} />
            <span>Retake Exam</span>
          </button>
        ))}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#fbf8fc] text-[#1b1b1e] font-sans flex flex-col selection:bg-[#3157d5]/15 selection:text-[#3157d5]">
      <ProjectPipelineShell
        activeStep="practice"
        breadcrumbRootLabel="Workspaces"
        headerRight={headerRight}
        numberStyle="inline"
        projectId={projectId}
        projectName={session.projectTitle}
        showSignOut={true}
        stepLabels={{
          export: 'Export Studio',
          generation: 'Generation',
          practice: 'Practice Studio',
          questions: 'Question Bank',
          resources: 'Resources',
          topics: 'Topics',
        }}
      >
        {/* Mode Switcher & Telemetry Strip */}
        <section className="w-full bg-[#f8fafc] border-b border-[#e2e8f0] px-4 lg:px-8 py-2.5">
          <div className="max-w-[1560px] mx-auto flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* Mode Switcher Tabs */}
            <div className="flex items-center space-x-1 p-1 bg-[#e2e8f0]/60 rounded-lg self-start">
              <button
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-md font-mono text-xs font-semibold transition-all ${
                  session.mode === 'practice'
                    ? 'bg-white text-[#3157d5] shadow-sm'
                    : 'text-[#64748b] hover:text-[#0f172a] hover:bg-white/50'
                }`}
                onClick={() => session.setMode('practice')}
                type="button"
              >
                <Icon name="school" size={14} />
                <span>Self-Paced Practice</span>
                <span className="px-1.5 py-0.5 rounded text-[10px] bg-[#eef2ff] text-[#3157d5] font-bold">
                  Feedback Active
                </span>
              </button>

              <button
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-md font-mono text-xs font-semibold transition-all ${
                  session.mode === 'mock'
                    ? 'bg-white text-[#0f172a] shadow-sm'
                    : 'text-[#64748b] hover:text-[#0f172a] hover:bg-white/50'
                }`}
                onClick={() => session.setMode('mock')}
                type="button"
              >
                <Icon name="timer" size={14} />
                <span>Timed Mock Exam</span>
                <span className="px-1.5 py-0.5 rounded text-[10px] bg-[#f1f5f9] text-[#64748b] font-medium">
                  Sim
                </span>
              </button>
            </div>

            {/* Telemetry Strip */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs text-[#64748b]">
              <div className="flex items-center space-x-1">
                <span className="text-[#94a3b8]">Course:</span>
                <span className="font-semibold text-[#0f172a] truncate max-w-[200px]">
                  {session.projectTitle}
                </span>
              </div>
              <span className="text-[#cbd5e1] hidden sm:inline">•</span>
              <div className="flex items-center space-x-1">
                <span className="text-[#94a3b8]">Section:</span>
                <span className="font-medium text-[#334155]">
                  {session.activeQuestion?.current_version?.question_types
                    ?.name || 'Core Assessment'}
                </span>
              </div>
              <span className="text-[#cbd5e1] hidden sm:inline">•</span>
              <div className="flex items-center space-x-1 text-[#059669]">
                <Icon name="checkCircle" size={13} />
                <span>Saved {session.lastSavedTime}</span>
              </div>

              <div className="ml-auto flex items-center space-x-2">
                <button
                  className="flex items-center space-x-1 px-2.5 py-1 rounded bg-white hover:bg-[#f1f5f9] text-[#334155] border border-[#e2e8f0] font-mono text-xs font-medium shadow-sm transition-all"
                  onClick={() => session.setIsCalcOpen(true)}
                  title="Launch Scientific Utility Calculator"
                  type="button"
                >
                  <Icon name="calculator" size={13} />
                  <span>Calculator</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Main Split Stage, Empty State, or Results View */}
        <main className="w-full max-w-[1560px] mx-auto px-4 lg:px-8 py-6 flex-1 flex flex-col">
          {session.loading ? (
            <div className="w-full bg-white rounded-xl border border-[#e2e8f0] p-12 text-center font-mono text-xs text-[#64748b]">
              Loading practice questions…
            </div>
          ) : session.totalCount === 0 ? (
            <div className="w-full max-w-xl mx-auto my-12 bg-white rounded-xl border border-dashed border-[#cbd5e1] p-10 text-center space-y-4">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#eef2ff] text-[#3157d5]">
                <Icon name="school" size={24} />
              </div>
              <h1 className="font-serif text-xl font-bold text-[#0f172a]">
                No Practice Questions Available Yet
              </h1>
              <p className="text-xs text-[#64748b] leading-relaxed">
                This project does not have any generated questions ready for
                practice yet. Generate and accept grounded questions in the
                Generation Studio to unlock interactive practice and timed mock
                exams.
              </p>
              {projectId && (
                <Link
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#3157d5] text-white text-xs font-mono font-semibold hover:bg-[#2544ab] transition-colors"
                  to={`/app/projects/${projectId}/generation`}
                >
                  <span>Open Generation Studio</span>
                </Link>
              )}
            </div>
          ) : session.isSubmitted ? (
            <PracticeScorecardView
              evaluation={session.evaluation}
              mode={session.mode}
              onRetake={session.handleRetakeExam}
              onReviewInPractice={() => {
                session.setIsSubmitted(false);
                session.setMode('practice');
              }}
              questions={session.questions}
              selectedAnswers={session.selectedAnswers}
            />
          ) : session.activeQuestion ? (
            <div className="flex flex-col lg:flex-row gap-6 items-start w-full">
              <PracticeQuestionCard
                activeOptions={session.activeOptions}
                activeQuestion={session.activeQuestion}
                currentIndex={session.currentIndex}
                freeResponseText={
                  session.freeResponseAnswers[session.activeQuestion.id] || ''
                }
                isFlagged={session.isQuestionFlagged}
                isVerified={session.isQuestionVerified}
                mode={session.mode}
                onClearResponse={session.handleClearResponse}
                onFreeResponseChange={session.handleFreeResponseChange}
                onNext={session.handleNext}
                onPrev={session.handlePrev}
                onSelectOption={session.handleOptionSelect}
                onToggleFlag={session.handleToggleFlag}
                selectedOptionId={session.selectedOptionId}
                selectedOptionObj={session.selectedOptionObj}
                totalQuestions={session.totalCount}
              />

              <PracticeQuestionMatrix
                answeredCount={session.answeredCount}
                completionPercentage={session.completionPercentage}
                currentIndex={session.currentIndex}
                flaggedCount={session.flaggedCount}
                flaggedIds={session.flaggedIds}
                flaggedUnansweredCount={session.flaggedUnansweredCount}
                onOpenSubmitModal={() => session.setIsSubmitModalOpen(true)}
                onSelectQuestion={session.handleSelectQuestion}
                questions={session.questions}
                selectedAnswers={session.selectedAnswers}
                unvisitedCount={session.unvisitedCount}
              />
            </div>
          ) : null}
        </main>

        <ScientificCalculatorModal
          isOpen={session.isCalcOpen}
          onClose={() => session.setIsCalcOpen(false)}
        />

        <SubmitConfirmModal
          answeredCount={session.answeredCount}
          flaggedCount={session.flaggedCount}
          isOpen={session.isSubmitModalOpen}
          onClose={() => session.setIsSubmitModalOpen(false)}
          onConfirm={() => {
            session.setIsSubmitModalOpen(false);
            session.setIsSubmitted(true);
          }}
          totalCount={session.totalCount}
        />

        <footer className="w-full bg-[#f8fafc] border-t border-[#e2e8f0] py-3 mt-auto">
          <div className="max-w-[1560px] mx-auto px-4 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-[#64748b] font-mono text-xs">
            <div>
              © 2026 GroundQ Academic Learning Engine. Localhost Modular
              Monolith.
            </div>
            <div className="flex items-center space-x-3">
              <span>Deterministic Grounding v2.4</span>
              <span className="text-[#cbd5e1]">•</span>
              <span>Academic Integrity Confinement Safe</span>
            </div>
          </div>
        </footer>
      </ProjectPipelineShell>
    </div>
  );
}
