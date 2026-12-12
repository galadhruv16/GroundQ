import { Icon } from '../../app/components/ui';
import type { QuestionItem } from '../../types/domain';
import {
  getDefaultMarks,
  type ExportFontSize,
  type ExportGridFormat,
} from './export-serializers';

export interface ExportConfigSidebarProps {
  assessmentTitle: string;
  courseCode: string;
  department: string;
  durationDraft: string;
  examDate: string;
  fontSize: ExportFontSize;
  gridFormat: ExportGridFormat;
  includeBloom: boolean;
  includeGrounding: boolean;
  onAssessmentTitleChange: (value: string) => void;
  onCourseCodeChange: (value: string) => void;
  onDepartmentChange: (value: string) => void;
  onDurationBlur: () => void;
  onDurationChange: (value: string) => void;
  onExamDateChange: (value: string) => void;
  onFontSizeChange: (value: ExportFontSize) => void;
  onGridFormatChange: (value: ExportGridFormat) => void;
  onIncludeBloomChange: (value: boolean) => void;
  onIncludeGroundingChange: (value: boolean) => void;
  onPrintMarginChange: (value: string) => void;
  onProctorGuidelinesChange: (value: string) => void;
  onRenderCandidateBoxChange: (value: boolean) => void;
  onSelectAllAccepted: () => void;
  onShuffleVariantBChange: (value: boolean) => void;
  onToggleQuestion: (questionId: string) => void;
  onUpdateMarks: (questionId: string, rawValue: string) => void;
  printMargin: string;
  proctorGuidelines: string;
  questionMarks: Record<string, number>;
  questions: QuestionItem[];
  renderCandidateBox: boolean;
  selectedIds: Set<string>;
  shuffleVariantB: boolean;
  totalCalculatedMarks: number;
}

export function ExportConfigSidebar({
  assessmentTitle,
  courseCode,
  department,
  durationDraft,
  examDate,
  fontSize,
  gridFormat,
  includeBloom,
  includeGrounding,
  onAssessmentTitleChange,
  onCourseCodeChange,
  onDepartmentChange,
  onDurationBlur,
  onDurationChange,
  onExamDateChange,
  onFontSizeChange,
  onGridFormatChange,
  onIncludeBloomChange,
  onIncludeGroundingChange,
  onPrintMarginChange,
  onProctorGuidelinesChange,
  onRenderCandidateBoxChange,
  onSelectAllAccepted,
  onShuffleVariantBChange,
  onToggleQuestion,
  onUpdateMarks,
  printMargin,
  proctorGuidelines,
  questionMarks,
  questions,
  renderCandidateBox,
  selectedIds,
  shuffleVariantB,
  totalCalculatedMarks,
}: ExportConfigSidebarProps) {
  return (
    <aside className="w-full lg:w-[400px] shrink-0 bg-white border-r border-[#e2e8f0] overflow-y-auto p-6 space-y-6 text-xs print:hidden">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-[#e2e8f0]">
        <div className="flex items-center gap-2">
          <Icon name="tune" size={18} />
          <h2 className="font-serif font-bold text-base text-[#0f172a]">
            Paper Blueprint
          </h2>
        </div>
        <span className="font-mono text-[10px] font-bold bg-[#f1f5f9] text-[#64748b] px-2 py-0.5 rounded">
          STUDIO CONTROLS
        </span>
      </div>

      {/* Section 1: Institutional Metadata */}
      <div className="space-y-3">
        <div className="font-mono text-xs uppercase tracking-wider font-semibold text-[#0f172a] flex items-center gap-1.5">
          <Icon name="school" size={14} />
          <span>1. Institutional Metadata</span>
        </div>

        <div className="space-y-2.5">
          <div>
            <label
              className="block font-mono text-[11px] text-[#64748b] mb-1"
              htmlFor="export-department"
            >
              Department / Faculty
            </label>
            <input
              className="w-full px-3 py-1.5 bg-[#f8fafc] border border-[#cbd5e1] rounded text-xs text-[#0f172a] focus:border-[#3157d5] focus:outline-none"
              id="export-department"
              onChange={(e) => onDepartmentChange(e.target.value)}
              type="text"
              value={department}
            />
          </div>

          <div>
            <label
              className="block font-mono text-[11px] text-[#64748b] mb-1"
              htmlFor="export-course-code"
            >
              Course Code &amp; Module Name
            </label>
            <input
              className="w-full px-3 py-1.5 bg-[#f8fafc] border border-[#cbd5e1] rounded text-xs text-[#0f172a] font-mono focus:border-[#3157d5] focus:outline-none"
              id="export-course-code"
              onChange={(e) => onCourseCodeChange(e.target.value)}
              type="text"
              value={courseCode}
            />
          </div>

          <div>
            <label
              className="block font-mono text-[11px] text-[#64748b] mb-1"
              htmlFor="export-assessment-title"
            >
              Assessment Title
            </label>
            <input
              className="w-full px-3 py-1.5 bg-[#f8fafc] border border-[#cbd5e1] rounded text-xs text-[#0f172a] focus:border-[#3157d5] focus:outline-none"
              id="export-assessment-title"
              onChange={(e) => onAssessmentTitleChange(e.target.value)}
              type="text"
              value={assessmentTitle}
            />
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1">
            <div>
              <label
                className="block font-mono text-[10px] text-[#64748b] mb-1"
                htmlFor="export-exam-date"
              >
                Exam Date
              </label>
              <input
                className="w-full px-2 py-1.5 bg-[#f8fafc] border border-[#cbd5e1] rounded text-[11px] font-mono text-[#0f172a] focus:border-[#3157d5] focus:outline-none"
                id="export-exam-date"
                onChange={(e) => onExamDateChange(e.target.value)}
                type="text"
                value={examDate}
              />
            </div>
            <div>
              <label
                className="block font-mono text-[10px] text-[#64748b] mb-1"
                htmlFor="export-duration-mins"
              >
                Duration (Min)
              </label>
              <input
                className="w-full px-2 py-1.5 bg-[#f8fafc] border border-[#cbd5e1] rounded text-[11px] font-mono text-[#0f172a] focus:border-[#3157d5] focus:outline-none"
                id="export-duration-mins"
                min={1}
                onBlur={onDurationBlur}
                onChange={(e) => onDurationChange(e.target.value)}
                type="number"
                value={durationDraft}
              />
            </div>
            <div>
              <span className="block font-mono text-[10px] text-[#64748b] mb-1">
                Total Marks
              </span>
              <div className="w-full px-2 py-1.5 bg-[#eef2ff] border border-[#3157d5]/30 rounded text-[11px] font-mono font-bold text-[#3157d5] text-center">
                {totalCalculatedMarks} M
              </div>
            </div>
          </div>

          <label className="flex items-center justify-between p-2.5 rounded bg-[#f8fafc] border border-[#e2e8f0] cursor-pointer hover:bg-slate-100 transition-colors">
            <span className="flex items-center gap-2 font-mono text-xs text-[#0f172a]">
              <Icon name="badge" size={14} />
              <span>Render Candidate ID &amp; Signature Box</span>
            </span>
            <input
              checked={renderCandidateBox}
              className="rounded border-[#cbd5e1] text-[#3157d5] focus:ring-0"
              onChange={(e) => onRenderCandidateBoxChange(e.target.checked)}
              type="checkbox"
            />
          </label>
        </div>
      </div>

      <div className="h-px bg-[#f1f5f9]" />

      {/* Section 2: Instructions & Honor Code */}
      <div className="space-y-2">
        <label
          className="font-mono text-xs uppercase tracking-wider font-semibold text-[#0f172a] flex items-center gap-1.5"
          htmlFor="export-proctor-guidelines"
        >
          <Icon name="shield" size={14} />
          <span>2. Proctor Guidelines &amp; Honor Code</span>
        </label>
        <textarea
          className="w-full p-2.5 bg-[#f8fafc] border border-[#cbd5e1] rounded text-xs text-[#0f172a] focus:border-[#3157d5] focus:outline-none leading-relaxed"
          id="export-proctor-guidelines"
          onChange={(e) => onProctorGuidelinesChange(e.target.value)}
          rows={4}
          value={proctorGuidelines}
        />
      </div>

      <div className="h-px bg-[#f1f5f9]" />

      {/* Section 3: Typography & Geometry */}
      <div className="space-y-3">
        <div className="font-mono text-xs uppercase tracking-wider font-semibold text-[#0f172a] flex items-center gap-1.5">
          <Icon name="sliders" size={14} />
          <span>3. Typography &amp; Page Geometry</span>
        </div>

        <div className="space-y-2">
          <span className="block font-mono text-[11px] text-[#64748b]">
            Grid Formatting
          </span>
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#f8fafc] rounded border border-[#e2e8f0] font-mono text-[11px]">
            {(
              [
                { id: 'single', label: 'Single Col' },
                { id: 'two-col', label: 'Two-Col Eco' },
                { id: 'ruled', label: 'Ruled Lines' },
              ] as const
            ).map((option) => (
              <button
                className={`py-1 rounded text-center transition-all ${
                  gridFormat === option.id
                    ? 'bg-white shadow-xs font-semibold text-[#3157d5] border border-[#cbd5e1]'
                    : 'text-[#64748b] hover:text-[#0f172a]'
                }`}
                key={option.id}
                onClick={() => onGridFormatChange(option.id)}
                type="button"
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <span className="block font-mono text-[10px] text-[#64748b] mb-1">
                Body Scale
              </span>
              <div className="flex items-center border border-[#cbd5e1] rounded overflow-hidden font-mono text-[11px]">
                {(['10pt', '11pt', '12pt'] as const).map((size) => (
                  <button
                    className={`flex-1 py-1 text-center transition-colors ${
                      fontSize === size
                        ? 'bg-[#3157d5] text-white font-semibold'
                        : 'text-[#64748b] hover:bg-[#f8fafc]'
                    }`}
                    key={size}
                    onClick={() => onFontSizeChange(size)}
                    type="button"
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                className="block font-mono text-[10px] text-[#64748b] mb-1"
                htmlFor="export-print-margin"
              >
                Print Margin
              </label>
              <select
                className="w-full py-1 px-2 font-mono text-[11px] bg-[#f8fafc] border border-[#cbd5e1] rounded text-[#0f172a] focus:outline-none"
                id="export-print-margin"
                onChange={(e) => onPrintMarginChange(e.target.value)}
                value={printMargin}
              >
                <option>1.0 in (Standard)</option>
                <option>0.75 in (Compact)</option>
                <option>1.25 in (Editorial)</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      <div className="h-px bg-[#f1f5f9]" />

      {/* Section 4: Grounding & Provenance Toggles */}
      <div className="space-y-3">
        <div className="font-mono text-xs uppercase tracking-wider font-semibold text-[#0f172a] flex items-center gap-1.5">
          <Icon name="verified" size={14} />
          <span>4. Assessment &amp; Provenance Protocol</span>
        </div>

        <div className="space-y-2 font-mono text-[11px]">
          <label className="flex items-center justify-between p-2 rounded hover:bg-[#f8fafc] transition-colors cursor-pointer border border-transparent hover:border-[#e2e8f0]">
            <div>
              <span className="font-semibold text-[#0f172a] block">
                Source Grounding Citations
              </span>
              <span className="text-[#64748b] text-[10px] block">
                Include PDF page &amp; chunk references in Answer Key
              </span>
            </div>
            <input
              checked={includeGrounding}
              className="rounded border-[#cbd5e1] text-[#3157d5] focus:ring-0"
              onChange={(e) => onIncludeGroundingChange(e.target.checked)}
              type="checkbox"
            />
          </label>

          <label className="flex items-center justify-between p-2 rounded hover:bg-[#f8fafc] transition-colors cursor-pointer border border-transparent hover:border-[#e2e8f0]">
            <div>
              <span className="font-semibold text-[#0f172a] block">
                Bloom&apos;s Taxonomy Badges
              </span>
              <span className="text-[#64748b] text-[10px] block">
                Display cognitive depth (L1 - L6) on questions
              </span>
            </div>
            <input
              checked={includeBloom}
              className="rounded border-[#cbd5e1] text-[#3157d5] focus:ring-0"
              onChange={(e) => onIncludeBloomChange(e.target.checked)}
              type="checkbox"
            />
          </label>

          <label className="flex items-center justify-between p-2 rounded hover:bg-[#f8fafc] transition-colors cursor-pointer border border-transparent hover:border-[#e2e8f0]">
            <div>
              <span className="font-semibold text-[#0f172a] block">
                Shuffle Questions (Anti-Cheat Set B)
              </span>
              <span className="text-[#64748b] text-[10px] block">
                Generates reverse/interleaved sequence
              </span>
            </div>
            <input
              checked={shuffleVariantB}
              className="rounded border-[#cbd5e1] text-[#3157d5] focus:ring-0"
              onChange={(e) => onShuffleVariantBChange(e.target.checked)}
              type="checkbox"
            />
          </label>
        </div>
      </div>

      <div className="h-px bg-[#f1f5f9]" />

      {/* Section 5: Question Mark Customizer & Selection */}
      <div className="space-y-3 pb-6">
        <div className="flex items-center justify-between">
          <div className="font-mono text-xs uppercase tracking-wider font-semibold text-[#0f172a] flex items-center gap-1.5">
            <Icon name="layers" size={14} />
            <span>5. Question Selection &amp; Custom Marks</span>
          </div>
          <button
            className="text-[10px] font-mono text-[#3157d5] hover:underline"
            onClick={onSelectAllAccepted}
            type="button"
          >
            Reset to Accepted
          </button>
        </div>

        <p className="text-[11px] text-[#64748b] leading-tight">
          Customize marks per question. Total exam marks calculate
          automatically.
        </p>

        {questions.length === 0 ? (
          <div className="p-4 rounded-lg border border-dashed border-[#cbd5e1] bg-[#f8fafc] text-center text-[#64748b] font-mono text-[11px]">
            No questions available in this project yet.
          </div>
        ) : (
          <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
            {questions.map((q, idx) => {
              const isSelected = selectedIds.has(q.id);
              const currentMarks =
                questionMarks[q.id] ??
                getDefaultMarks(q.current_version?.question_types?.slug);
              const isAccepted = q.status === 'ACCEPTED';
              const displayOrder = q.sort_order || idx + 1;
              const marksInputId = `export-marks-${q.id}`;

              return (
                <div
                  className={`p-2.5 rounded-lg border transition-all text-xs ${
                    isSelected
                      ? 'bg-white border-[#cbd5e1] shadow-xs'
                      : 'bg-[#f8fafc] border-[#e2e8f0] opacity-60'
                  }`}
                  key={q.id}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      <input
                        aria-label={`Include question ${displayOrder}`}
                        checked={isSelected}
                        className="mt-1 rounded border-[#cbd5e1] text-[#3157d5] focus:ring-0 cursor-pointer"
                        onChange={() => onToggleQuestion(q.id)}
                        type="checkbox"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-mono text-[10px] mb-0.5">
                          <span className="font-bold text-[#0f172a]">
                            #{String(displayOrder).padStart(2, '0')}
                          </span>
                          {isAccepted && (
                            <span className="text-emerald-700 bg-emerald-50 border border-emerald-200 px-1 py-0.5 rounded font-semibold">
                              ACCEPTED
                            </span>
                          )}
                          <span className="text-[#64748b] truncate">
                            {q.current_version?.question_types?.name || 'MCQ'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#334155] line-clamp-2 leading-snug">
                          {q.current_version?.question_text || ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <label
                        className="font-mono text-[10px] text-[#64748b]"
                        htmlFor={marksInputId}
                      >
                        Marks:
                      </label>
                      <input
                        aria-label={`Marks for question ${displayOrder}`}
                        className="w-12 px-1.5 py-0.5 bg-[#f8fafc] border border-[#cbd5e1] rounded font-mono text-xs text-center font-bold text-[#3157d5] focus:border-[#3157d5] focus:outline-none"
                        disabled={!isSelected}
                        id={marksInputId}
                        min={1}
                        onChange={(e) => onUpdateMarks(q.id, e.target.value)}
                        type="number"
                        value={currentMarks}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
