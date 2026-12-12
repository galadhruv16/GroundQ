import { useParams } from 'react-router-dom';
import { ProjectPipelineShell } from '../../components/layout/ProjectPipelineShell';
import { AnswerKeyPreview } from '../../features/export/AnswerKeyPreview';
import { ExportConfigSidebar } from '../../features/export/ExportConfigSidebar';
import { ExamPaperPreview } from '../../features/export/ExamPaperPreview';
import { sanitizeExportFilename } from '../../features/export/export-serializers';
import { useExportStudio } from '../../features/export/useExportStudio';
import type { QuestionItem } from '../../types/domain';
import { Icon } from '../components/ui';

export function ProjectExportStudioPage({
  initialQuestions,
}: {
  initialQuestions?: QuestionItem[];
} = {}) {
  const { projectId = '' } = useParams<{ projectId: string }>();
  const studio = useExportStudio({ initialQuestions, projectId });

  const headerRight = (
    <div className="flex items-center space-x-2.5 shrink-0">
      <div className="hidden lg:flex items-center space-x-2.5 px-3 py-1 rounded-full bg-[#f8fafc] border border-[#e2e8f0] font-mono text-xs text-[#64748b]">
        <span className="font-semibold text-[#3157d5] flex items-center gap-1">
          <Icon name="verified" size={13} />
          <span>{studio.includedQuestions.length} Questions</span>
        </span>
        <span className="text-[#cbd5e1]">•</span>
        <span className="font-bold text-[#0f172a]">
          {studio.totalCalculatedMarks} Marks
        </span>
        <span className="text-[#cbd5e1]">•</span>
        <span>{studio.durationMins} Mins</span>
      </div>

      <button
        className="px-3 py-1.5 rounded-lg border border-[#e2e8f0] hover:bg-[#f8fafc] text-[#64748b] hover:text-[#0f172a] text-xs font-mono transition-colors flex items-center space-x-1"
        onClick={studio.handleResetLayout}
        type="button"
      >
        <Icon name="refresh" size={13} />
        <span>Reset Layout</span>
      </button>

      <div className="flex items-center space-x-1.5">
        <button
          className="px-3 py-1.5 rounded-lg bg-[#3157d5] hover:bg-[#2544ab] text-white text-xs font-semibold flex items-center space-x-1.5 shadow-sm transition-all"
          onClick={studio.handlePrint}
          type="button"
        >
          <Icon name="print" size={14} />
          <span>Print / Save PDF</span>
        </button>
        <button
          aria-label="Download Word document"
          className="px-2.5 py-1.5 rounded-lg border border-[#e2e8f0] hover:bg-[#f8fafc] text-[#334155] text-xs font-mono font-medium transition-colors"
          onClick={studio.handleExportWord}
          title="Download Word document (.doc)"
          type="button"
        >
          <Icon name="download" size={14} />
        </button>
        <button
          className="px-2.5 py-1.5 rounded-lg border border-[#e2e8f0] hover:bg-[#f8fafc] text-[#334155] text-xs font-mono font-medium transition-colors"
          onClick={studio.handleExportQTI}
          title="Export LMS QTI 1.2 XML"
          type="button"
        >
          <span>QTI</span>
        </button>
        <button
          aria-label="Export Assessment JSON package"
          className="px-2.5 py-1.5 rounded-lg border border-[#e2e8f0] hover:bg-[#f8fafc] text-[#334155] text-xs font-mono font-medium transition-colors"
          onClick={studio.handleExportJSON}
          title="Export Assessment JSON package"
          type="button"
        >
          <Icon name="layers" size={14} />
        </button>
      </div>
    </div>
  );

  return (
    <div className="bg-[#fbf8fc] text-[#0f172a] font-sans antialiased min-h-screen flex flex-col overflow-x-hidden print:bg-white print:text-black">
      <ProjectPipelineShell
        activeStep="export"
        breadcrumbRootLabel="Workspaces"
        headerRight={headerRight}
        numberStyle="padded"
        projectId={projectId}
        projectName={studio.projectTitle}
        showSignOut={true}
        stepLabels={{
          export: 'Export & Paper Builder',
          generation: 'Generation Studio',
          practice: 'Practice & Mock Studio',
          topics: 'Topic Map',
        }}
      >
        {/* Studio Sub-Header Ribbon */}
        <div className="bg-white border-b border-[#e2e8f0] px-6 py-3 shrink-0 print:hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono text-xs font-bold text-[#3157d5] bg-[#eef2ff] border border-[#3157d5]/30 px-2 py-0.5 rounded flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#3157d5] animate-pulse" />
                STUDIO V1.4
              </span>
              <span className="text-[#cbd5e1]">•</span>
              <span className="font-mono text-xs text-[#334155] font-semibold flex items-center gap-1">
                <Icon name="file" size={14} />
                <span>
                  {sanitizeExportFilename(studio.assessmentTitle)}_Draft.gnd
                </span>
              </span>
              <span className="text-[#cbd5e1]">•</span>
              <span className="font-mono text-xs text-emerald-700 flex items-center gap-1 font-medium">
                <Icon name="verified" size={13} />
                <span>
                  All {studio.includedQuestions.length} Items Grounded
                </span>
              </span>
            </div>

            {/* Deliverable Mode Switcher */}
            <div className="flex items-center bg-[#f8fafc] border border-[#e2e8f0] rounded-lg p-0.5 font-mono text-xs">
              <button
                className={`px-3 py-1 rounded font-medium transition-all ${
                  studio.viewMode === 'paper'
                    ? 'bg-white text-[#3157d5] font-semibold shadow-xs border border-[#e2e8f0]'
                    : 'text-[#64748b] hover:text-[#0f172a]'
                }`}
                onClick={() => studio.setViewMode('paper')}
                type="button"
              >
                Student Question Paper
              </button>
              <button
                className={`px-3 py-1 rounded font-medium transition-all flex items-center gap-1.5 ${
                  studio.viewMode === 'answer-key'
                    ? 'bg-rose-50 text-rose-800 font-semibold shadow-xs border border-rose-200'
                    : 'text-[#64748b] hover:text-[#0f172a]'
                }`}
                onClick={() => studio.setViewMode('answer-key')}
                type="button"
              >
                <Icon name="lock" size={12} />
                <span>Instructor Answer Key &amp; Rubric</span>
              </button>
            </div>
          </div>
        </div>

        {/* Main Split Studio Workspace */}
        <main className="flex-1 flex flex-col lg:flex-row overflow-hidden bg-[#f1f5f9] print:bg-white print:overflow-visible">
          <ExportConfigSidebar
            assessmentTitle={studio.assessmentTitle}
            courseCode={studio.courseCode}
            department={studio.department}
            durationDraft={studio.durationDraft}
            examDate={studio.examDate}
            fontSize={studio.fontSize}
            gridFormat={studio.gridFormat}
            includeBloom={studio.includeBloom}
            includeGrounding={studio.includeGrounding}
            onAssessmentTitleChange={studio.setAssessmentTitle}
            onCourseCodeChange={studio.setCourseCode}
            onDepartmentChange={studio.setDepartment}
            onDurationBlur={studio.handleDurationBlur}
            onDurationChange={studio.handleDurationChange}
            onExamDateChange={studio.setExamDate}
            onFontSizeChange={studio.setFontSize}
            onGridFormatChange={studio.setGridFormat}
            onIncludeBloomChange={studio.setIncludeBloom}
            onIncludeGroundingChange={studio.setIncludeGrounding}
            onPrintMarginChange={studio.setPrintMargin}
            onProctorGuidelinesChange={studio.setProctorGuidelines}
            onRenderCandidateBoxChange={studio.setRenderCandidateBox}
            onSelectAllAccepted={studio.handleSelectAllAccepted}
            onShuffleVariantBChange={studio.setShuffleVariantB}
            onToggleQuestion={studio.handleToggleQuestion}
            onUpdateMarks={studio.handleUpdateMarks}
            printMargin={studio.printMargin}
            proctorGuidelines={studio.proctorGuidelines}
            questionMarks={studio.questionMarks}
            questions={studio.questions}
            renderCandidateBox={studio.renderCandidateBox}
            selectedIds={studio.selectedIds}
            shuffleVariantB={studio.shuffleVariantB}
            totalCalculatedMarks={studio.totalCalculatedMarks}
          />

          {/* Live Print Preview Canvas */}
          <section className="flex-1 p-6 lg:p-10 overflow-y-auto flex flex-col items-center space-y-6 relative print:p-0 print:space-y-0 print:overflow-visible">
            {/* Floating Live Control Toolbar */}
            <div className="sticky top-0 z-20 flex items-center gap-3 px-4 py-2 rounded-full bg-white/95 backdrop-blur-md border border-[#cbd5e1] shadow-md text-[#0f172a] text-xs font-mono print:hidden">
              <div className="flex items-center gap-1">
                <button
                  aria-label="Zoom out"
                  className="w-6 h-6 flex items-center justify-center rounded-full hover:bg-slate-100 transition-colors"
                  onClick={() =>
                    studio.setZoomLevel((z) => Math.max(75, z - 10))
                  }
                  title="Zoom Out"
                  type="button"
                >
                  -
                </button>
                <span className="w-10 text-center font-semibold">
                  {studio.zoomLevel}%
                </span>
                <button
                  aria-label="Zoom in"
                  className="w-6 h-6 flex items-center justify-center rounded-full hover:bg-slate-100 transition-colors"
                  onClick={() =>
                    studio.setZoomLevel((z) => Math.min(130, z + 10))
                  }
                  title="Zoom In"
                  type="button"
                >
                  +
                </button>
              </div>

              <div className="h-4 w-px bg-[#e2e8f0]" />

              <div className="flex items-center gap-1">
                <span className="text-[#64748b]">Viewing:</span>
                <span
                  className={`font-semibold px-2 py-0.5 rounded ${
                    studio.viewMode === 'paper'
                      ? 'bg-[#eef2ff] text-[#3157d5]'
                      : 'bg-rose-50 text-rose-800'
                  }`}
                >
                  {studio.viewMode === 'paper'
                    ? 'Student Question Paper'
                    : 'Confidential Answer Key'}
                </span>
              </div>

              <div className="h-4 w-px bg-[#e2e8f0]" />

              <div className="flex items-center gap-1.5">
                <button
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#f8fafc] hover:bg-slate-100 border border-[#e2e8f0] text-[#0f172a] font-medium transition-colors"
                  onClick={studio.handlePrint}
                  type="button"
                >
                  <Icon name="print" size={13} />
                  <span>Print</span>
                </button>
                <button
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#3157d5] text-white font-medium shadow-sm hover:bg-[#2544ab] transition-all"
                  onClick={studio.handleExportWord}
                  type="button"
                >
                  <Icon name="download" size={13} />
                  <span>Download Doc</span>
                </button>
              </div>
            </div>

            {studio.loading ? (
              <div className="w-full max-w-[850px] bg-white rounded-sm p-12 border border-[#e2e8f0] text-center font-mono text-xs text-[#64748b]">
                Loading project questions for paper preview…
              </div>
            ) : (
              <div
                className="w-full flex justify-center transition-transform origin-top print:transform-none"
                style={{ transform: `scale(${studio.zoomLevel / 100})` }}
              >
                {studio.viewMode === 'paper' ? (
                  <ExamPaperPreview
                    assessmentTitle={studio.assessmentTitle}
                    courseCode={studio.courseCode}
                    department={studio.department}
                    durationMins={studio.durationMins}
                    examDate={studio.examDate}
                    fontSize={studio.fontSize}
                    gridFormat={studio.gridFormat}
                    hasAnyQuestions={studio.questions.length > 0}
                    includeBloom={studio.includeBloom}
                    printMargin={studio.printMargin}
                    proctorGuidelines={studio.proctorGuidelines}
                    projectId={projectId}
                    questionMarks={studio.questionMarks}
                    renderCandidateBox={studio.renderCandidateBox}
                    sections={studio.sections}
                    shuffleVariantB={studio.shuffleVariantB}
                    totalCalculatedMarks={studio.totalCalculatedMarks}
                  />
                ) : (
                  <AnswerKeyPreview
                    courseCode={studio.courseCode}
                    fontSize={studio.fontSize}
                    includeBloom={studio.includeBloom}
                    includeGrounding={studio.includeGrounding}
                    includedQuestions={studio.includedQuestions}
                    printMargin={studio.printMargin}
                    questionMarks={studio.questionMarks}
                    totalCalculatedMarks={studio.totalCalculatedMarks}
                  />
                )}
              </div>
            )}
          </section>
        </main>
      </ProjectPipelineShell>
    </div>
  );
}
