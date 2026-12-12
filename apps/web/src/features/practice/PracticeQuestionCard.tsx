import { Icon } from '../../app/components/ui';
import type { QuestionItem } from '../../types/domain';
import {
  getCorrectOptionLetter,
  type NormalizedQuestionOption,
} from './practice-utils';

export interface PracticeQuestionCardProps {
  activeOptions: NormalizedQuestionOption[];
  activeQuestion: QuestionItem;
  currentIndex: number;
  freeResponseText: string;
  isFlagged: boolean;
  isVerified: boolean;
  mode: 'mock' | 'practice';
  onClearResponse: () => void;
  onFreeResponseChange: (text: string) => void;
  onNext: () => void;
  onPrev: () => void;
  onSelectOption: (optId: string) => void;
  onToggleFlag: () => void;
  selectedOptionId?: string;
  selectedOptionObj?: NormalizedQuestionOption;
  totalQuestions: number;
}

export function PracticeQuestionCard({
  activeOptions,
  activeQuestion,
  currentIndex,
  freeResponseText,
  isFlagged,
  isVerified,
  mode,
  onClearResponse,
  onFreeResponseChange,
  onNext,
  onPrev,
  onSelectOption,
  onToggleFlag,
  selectedOptionId,
  selectedOptionObj,
  totalQuestions,
}: PracticeQuestionCardProps) {
  const correctLetter = getCorrectOptionLetter(activeOptions);
  const sourceRef = activeQuestion.current_version?.question_source_refs?.[0];

  return (
    <section className="w-full lg:w-[65%] flex flex-col gap-5">
      {/* Question Workspace Card */}
      <article className="w-full bg-white rounded-xl border border-[#e2e8f0] shadow-sm p-6 lg:p-8 flex flex-col gap-6 relative overflow-hidden">
        <div className="absolute right-0 top-0 translate-x-10 -translate-y-10 w-48 h-48 rounded-full bg-[#3157d5]/[0.02] pointer-events-none" />

        {/* Question Metadata Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#f1f5f9]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-serif text-lg font-bold text-[#0f172a]">
              Question {currentIndex + 1}{' '}
              <span className="text-sm font-sans font-normal text-[#64748b]">
                of {totalQuestions}
              </span>
            </span>
            <span className="px-2.5 py-0.5 rounded bg-[#f1f5f9] text-[#475569] font-mono text-xs">
              {activeQuestion.current_version?.question_types?.name ||
                'Section A: Core'}
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-[#eef2ff] text-[#3157d5] font-mono text-xs font-semibold">
              {activeQuestion.current_version?.bloom_levels?.name || 'Analyze'}
            </span>
            <span className="px-2.5 py-0.5 rounded bg-[#f8fafc] border border-[#e2e8f0] text-[#64748b] font-mono text-xs">
              4 Marks
            </span>
          </div>

          <button
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg font-mono text-xs font-semibold transition-all shadow-sm ${
              isFlagged
                ? 'bg-[#fee2e2] text-[#991b1b] border border-[#fca5a5] hover:bg-[#fecaca]'
                : 'bg-[#f8fafc] text-[#64748b] border border-[#e2e8f0] hover:text-[#0f172a] hover:bg-[#f1f5f9]'
            }`}
            onClick={onToggleFlag}
            type="button"
          >
            <Icon name="flag" size={13} />
            <span>{isFlagged ? 'Flagged for Review' : 'Flag for Review'}</span>
          </button>
        </header>

        {/* Question Stem */}
        <div className="flex flex-col gap-4">
          <p className="font-serif text-lg lg:text-xl text-[#0f172a] leading-relaxed">
            {activeQuestion.current_version?.question_text}
          </p>
        </div>

        {/* Multiple Choice Options Matrix */}
        {activeOptions.length > 0 && (
          <div className="flex flex-col gap-2.5 pt-1">
            <span className="font-mono text-xs uppercase tracking-wider text-[#64748b]">
              Select Candidate Premise
            </span>

            {activeOptions.map((opt, optIndex) => {
              const letter = String.fromCharCode(65 + optIndex);
              const isSelected = selectedOptionId === opt.id;

              return (
                <label
                  className={`group flex items-start space-x-3.5 p-3.5 rounded-lg cursor-pointer transition-all border ${
                    isSelected
                      ? 'bg-[#3157d5]/[0.05] border-[#3157d5] shadow-sm'
                      : 'bg-white hover:bg-[#f8fafc] border-[#e2e8f0]'
                  }`}
                  key={opt.id}
                >
                  <div className="pt-0.5 shrink-0">
                    <input
                      checked={isSelected}
                      className="w-4 h-4 text-[#3157d5] focus:ring-0 cursor-pointer"
                      name={`practice_q_${activeQuestion.id}`}
                      onChange={() => onSelectOption(opt.id)}
                      type="radio"
                      value={opt.id}
                    />
                  </div>

                  <div className="flex flex-col gap-0.5 flex-1">
                    <div className="flex items-center space-x-2">
                      <span
                        className={`font-mono text-xs font-bold transition-colors ${
                          isSelected
                            ? 'text-[#3157d5]'
                            : 'text-[#64748b] group-hover:text-[#3157d5]'
                        }`}
                      >
                        [{letter}]
                      </span>
                      {isSelected && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-[#3157d5] text-white font-mono font-bold uppercase tracking-wider">
                          Selected
                        </span>
                      )}
                    </div>
                    <span className="text-sm font-sans text-[#1e293b] leading-relaxed">
                      {opt.option_text}
                    </span>
                  </div>
                </label>
              );
            })}
          </div>
        )}

        {/* PRACTICE MODE ONLY: Immediate Feedback & Grounding Citation Card */}
        {mode === 'practice' && isVerified && selectedOptionObj && (
          <div
            className={`p-4 rounded-xl border flex flex-col gap-2 transition-all ${
              selectedOptionObj.is_correct
                ? 'bg-[#ecfdf5]/80 border-[#a7f3d0]'
                : 'bg-[#fef2f2]/80 border-[#fecaca]'
            }`}
          >
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center space-x-2">
                {selectedOptionObj.is_correct ? (
                  <div className="flex items-center space-x-1.5 text-[#065f46] font-semibold text-sm">
                    <Icon name="checkCircle" size={16} />
                    <span>Correct Answer Validated</span>
                  </div>
                ) : (
                  <div className="flex items-center space-x-1.5 text-[#991b1b] font-semibold text-sm">
                    <Icon name="crossCircle" size={16} />
                    <span>Incorrect Choice — Correct is [{correctLetter}]</span>
                  </div>
                )}
              </div>
              <span className="px-2 py-0.5 rounded-full bg-white text-[#475569] font-mono text-[11px] border border-black/5 font-medium">
                Deterministic Grounding
              </span>
            </div>

            {activeQuestion.current_version?.explanation && (
              <p className="text-xs text-[#334155] leading-relaxed">
                <strong className="text-[#0f172a]">
                  Pedagogical Rationale:
                </strong>{' '}
                {activeQuestion.current_version.explanation}
              </p>
            )}

            {sourceRef && (
              <div className="flex items-start space-x-1.5 pt-1 text-[#64748b] font-mono text-xs">
                <Icon name="book" size={13} />
                <span>
                  <strong className="text-[#0f172a]">Source:</strong>{' '}
                  {sourceRef.resource_chunks?.resources?.original_filename ||
                    'Course Textbook'}
                  , Page {sourceRef.resource_chunks?.page_number ?? 1}, Chunk{' '}
                  <code className="bg-white px-1 py-0.5 rounded text-[#3157d5] border border-black/5">
                    #{sourceRef.chunk_id}
                  </code>
                </span>
              </div>
            )}
          </div>
        )}

        {/* Collapsible Sandbox / Derivation Pad */}
        <div className="rounded-lg bg-[#f8fafc] border border-[#e2e8f0] p-4 flex flex-col gap-2">
          <details className="group cursor-pointer">
            <summary className="flex items-center justify-between font-mono text-xs font-semibold text-[#0f172a] list-none select-none">
              <div className="flex items-center space-x-1.5">
                <Icon name="edit" size={13} />
                <span>
                  Student Scratchpad &amp; Mathematical Derivation Sandbox
                </span>
              </div>
              <span className="text-[#64748b] group-open:rotate-180 transition-transform">
                ▼
              </span>
            </summary>

            <div className="mt-3 pt-2 flex flex-col gap-2 cursor-default">
              <div className="flex items-center justify-between text-[11px] font-mono text-[#64748b]">
                <span>
                  Free-response scratch notes are automatically saved to your
                  session.
                </span>
                <span className="text-[#059669] flex items-center gap-1 font-medium">
                  <Icon name="checkCircle" size={11} /> Auto-saved
                </span>
              </div>
              <textarea
                aria-label="Student scratchpad"
                className="w-full bg-white rounded-lg p-3 font-mono text-xs text-[#0f172a] border border-[#e2e8f0] focus:outline-none focus:ring-1 focus:ring-[#3157d5] shadow-sm leading-relaxed"
                onChange={(e) => onFreeResponseChange(e.target.value)}
                placeholder="Write informal notes, derivation steps, or scratch calculations here..."
                rows={3}
                value={freeResponseText}
              />
            </div>
          </details>
        </div>
      </article>

      {/* Bottom Question Stepper Toolbar */}
      <nav
        aria-label="Question Navigation"
        className="w-full bg-white rounded-xl border border-[#e2e8f0] p-4 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3"
      >
        <div className="flex items-center space-x-2 w-full sm:w-auto justify-between sm:justify-start">
          <button
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg border border-[#e2e8f0] hover:bg-[#f8fafc] text-[#0f172a] font-mono text-xs font-medium transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            disabled={currentIndex === 0}
            onClick={onPrev}
            type="button"
          >
            <span>← Previous Question</span>
          </button>

          <button
            className="text-[#64748b] hover:text-[#dc2626] px-2 py-1 font-mono text-xs transition-colors"
            onClick={onClearResponse}
            type="button"
          >
            Clear Response
          </button>
        </div>

        <div className="hidden xl:flex items-center space-x-2 px-3 py-1 rounded-full bg-[#f8fafc] border border-[#e2e8f0] font-mono text-[11px] text-[#64748b]">
          <span className="font-bold text-[#0f172a]">[1-4]</span> Option
          <span className="text-[#cbd5e1]">•</span>
          <span className="font-bold text-[#0f172a]">[F]</span> Flag
          <span className="text-[#cbd5e1]">•</span>
          <span className="font-bold text-[#0f172a]">[Enter]</span> Next
        </div>

        <button
          className="w-full sm:w-auto flex items-center justify-center space-x-1.5 px-4 py-2 rounded-lg bg-[#3157d5] text-white hover:bg-[#2544ab] font-mono text-xs font-semibold shadow-sm transition-all active:scale-[0.98]"
          onClick={onNext}
          type="button"
        >
          <span>
            {currentIndex === totalQuestions - 1
              ? 'Review & Submit'
              : 'Save & Next Question'}
          </span>
          <span>→</span>
        </button>
      </nav>
    </section>
  );
}
