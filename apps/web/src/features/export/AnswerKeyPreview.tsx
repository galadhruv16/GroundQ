import { Icon } from '../../app/components/ui';
import type { QuestionItem } from '../../types/domain';
import { getDefaultMarks, type ExportFontSize } from './export-serializers';

export interface AnswerKeyPreviewProps {
  courseCode: string;
  fontSize: ExportFontSize;
  includeBloom: boolean;
  includeGrounding: boolean;
  includedQuestions: QuestionItem[];
  printMargin: string;
  questionMarks: Record<string, number>;
  totalCalculatedMarks: number;
}

function getMarginPaddingClass(printMargin: string): string {
  if (printMargin.startsWith('0.75')) return 'p-8 sm:p-10';
  if (printMargin.startsWith('1.25')) return 'p-14 sm:p-16';
  return 'p-10 sm:p-12';
}

export function AnswerKeyPreview({
  courseCode,
  fontSize,
  includeBloom,
  includeGrounding,
  includedQuestions,
  printMargin,
  questionMarks,
  totalCalculatedMarks,
}: AnswerKeyPreviewProps) {
  const fontSizeClass =
    fontSize === '10pt'
      ? 'text-[13px] leading-relaxed'
      : fontSize === '12pt'
        ? 'text-[15px] leading-relaxed'
        : 'text-[14px] leading-relaxed';

  const marginPaddingClass = getMarginPaddingClass(printMargin);

  return (
    <article
      className={`max-w-[850px] w-full bg-white shadow-xl rounded-sm ${marginPaddingClass} border border-[#e2e8f0] text-[#0f172a] relative font-sans print:shadow-none print:border-none print:p-0 print:max-w-none ${fontSizeClass}`}
    >
      {/* Confidential Banner */}
      <div className="p-3 rounded bg-rose-50 border border-rose-300 text-rose-800 flex items-center justify-between mb-6 font-mono text-xs">
        <div className="flex items-center gap-2 font-bold uppercase tracking-wider">
          <Icon name="lock" size={14} />
          <span>
            Confidential — Instructor Answer Key &amp; Provenance Ledger
          </span>
        </div>
        <span className="px-2 py-0.5 bg-rose-700 text-white rounded font-bold uppercase text-[10px]">
          Internal Faculty Only
        </span>
      </div>

      <div className="flex items-baseline justify-between border-b border-[#e2e8f0] pb-3 mb-6">
        <div>
          <h2 className="font-serif text-xl font-bold text-[#0f172a]">
            GroundQ Syllabus Anchors &amp; Grading Solutions
          </h2>
          <p className="font-mono text-xs text-[#64748b] mt-0.5">
            Course: {courseCode} • Total Items: {includedQuestions.length} •
            Total Marks: {totalCalculatedMarks}
          </p>
        </div>
        <span className="font-mono text-xs text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 px-2 py-1 rounded">
          100% Grounded
        </span>
      </div>

      {includedQuestions.length === 0 ? (
        <div className="my-12 p-8 rounded-lg border border-dashed border-[#cbd5e1] bg-[#f8fafc] text-center text-xs text-[#64748b]">
          No questions selected to include in this Answer Key.
        </div>
      ) : (
        <div className="space-y-6">
          {includedQuestions.map((q, idx) => {
            const marks =
              questionMarks[q.id] ??
              getDefaultMarks(q.current_version?.question_types?.slug);
            const opts = q.current_version?.question_options ?? [];
            const correctIdx = opts.findIndex((o) => o.is_correct);
            const correctOpt = correctIdx >= 0 ? opts[correctIdx] : undefined;
            const correctLetter =
              correctIdx >= 0 ? String.fromCharCode(65 + correctIdx) : null;
            const sourceRef = q.current_version?.question_source_refs?.[0];

            return (
              <div
                className="p-4 bg-[#f8fafc] rounded-lg border border-[#e2e8f0] space-y-3"
                key={q.id}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                    <span className="font-bold text-white bg-[#3157d5] px-2 py-0.5 rounded">
                      Q{idx + 1}
                    </span>
                    <span className="font-bold text-[#0f172a]">
                      [{marks} Marks]
                    </span>
                    {includeBloom && (
                      <>
                        <span className="text-[#64748b]">
                          Bloom:{' '}
                          {q.current_version?.bloom_levels?.name || 'Apply'}
                        </span>
                        <span className="text-[#cbd5e1]">•</span>
                      </>
                    )}
                    <span className="text-[#64748b]">
                      Difficulty:{' '}
                      {q.current_version?.difficulty_levels?.name || 'Medium'}
                    </span>
                  </div>

                  {correctOpt && correctLetter && (
                    <span className="font-mono text-xs font-bold text-emerald-800 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded shrink-0">
                      Correct: Option {correctLetter}
                    </span>
                  )}
                </div>

                {/* Question Stem */}
                <p className="font-serif text-sm text-[#0f172a] font-medium leading-snug">
                  {q.current_version?.question_text || ''}
                </p>

                {/* Correct Answer & Distractor Explanation */}
                {correctOpt && correctLetter && (
                  <div className="p-2.5 bg-emerald-50/60 border border-emerald-200 rounded text-xs text-[#065f46] space-y-1">
                    <span className="font-mono font-bold block">
                      Correct Option: {correctLetter} — {correctOpt.option_text}
                    </span>
                    {correctOpt.explanation && (
                      <p className="text-[11px] text-[#047857]">
                        {correctOpt.explanation}
                      </p>
                    )}
                  </div>
                )}

                {/* Model Answer / Solution for Subjective */}
                {q.current_version?.model_answer && (
                  <div className="p-2.5 bg-white border border-[#e2e8f0] rounded text-xs space-y-1">
                    <span className="font-mono font-semibold text-[#0f172a] block">
                      Model Answer / Solution:
                    </span>
                    <p className="text-[#334155] leading-relaxed">
                      {q.current_version.model_answer}
                    </p>
                  </div>
                )}

                {/* Pedagogical Explanation */}
                {q.current_version?.explanation && !correctOpt?.explanation && (
                  <div className="p-2.5 bg-white border border-[#e2e8f0] rounded text-xs space-y-1">
                    <span className="font-mono font-semibold text-[#0f172a] block">
                      Pedagogical Explanation:
                    </span>
                    <p className="text-[#334155] leading-relaxed">
                      {q.current_version.explanation}
                    </p>
                  </div>
                )}

                {/* Verbatim Grounding Citation */}
                {includeGrounding && sourceRef && (
                  <div className="p-2 bg-[#f1f5f9] rounded font-mono text-[11px] text-[#475569] flex items-center justify-between">
                    <div className="flex items-center gap-1.5 truncate">
                      <Icon name="file" size={13} />
                      <span className="truncate max-w-[280px]">
                        {sourceRef.resource_chunks?.resources
                          ?.original_filename || 'Curriculum PDF'}
                      </span>
                      <span className="text-[#cbd5e1]">•</span>
                      <span>
                        Page {sourceRef.resource_chunks?.page_number ?? 1}
                      </span>
                      <span className="text-[#cbd5e1]">•</span>
                      <code className="text-[#3157d5] bg-white px-1 py-0.5 rounded border border-[#e2e8f0]">
                        #{sourceRef.chunk_id}
                      </code>
                    </div>
                    <span className="text-emerald-700 font-semibold shrink-0">
                      Verified Grounding
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Footer */}
      <div className="mt-12 pt-4 border-t border-[#0f172a]/20 flex items-center justify-between font-mono text-[11px] text-[#64748b]">
        <span>Internal Grading Ledger</span>
        <span className="font-serif italic text-center">
          CONFIDENTIAL • DO NOT DISTRIBUTE TO CANDIDATES
        </span>
        <span>[Page 1 of 1]</span>
      </div>
    </article>
  );
}
