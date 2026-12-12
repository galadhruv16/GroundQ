import { Link } from 'react-router-dom';
import { Icon } from '../../app/components/ui';
import {
  getDefaultMarks,
  type ExportFontSize,
  type ExportGridFormat,
  type ExportSections,
} from './export-serializers';

export interface ExamPaperPreviewProps {
  assessmentTitle: string;
  courseCode: string;
  department: string;
  durationMins: number;
  examDate: string;
  fontSize: ExportFontSize;
  gridFormat: ExportGridFormat;
  hasAnyQuestions: boolean;
  includeBloom: boolean;
  printMargin: string;
  proctorGuidelines: string;
  projectId?: string;
  questionMarks: Record<string, number>;
  renderCandidateBox: boolean;
  sections: ExportSections;
  shuffleVariantB: boolean;
  totalCalculatedMarks: number;
}

function getMarginPaddingClass(printMargin: string): string {
  if (printMargin.startsWith('0.75')) return 'p-8 sm:p-10';
  if (printMargin.startsWith('1.25')) return 'p-14 sm:p-16';
  return 'p-10 sm:p-12';
}

export function ExamPaperPreview({
  assessmentTitle,
  courseCode,
  department,
  durationMins,
  examDate,
  fontSize,
  gridFormat,
  hasAnyQuestions,
  includeBloom,
  printMargin,
  proctorGuidelines,
  projectId,
  questionMarks,
  renderCandidateBox,
  sections,
  shuffleVariantB,
  totalCalculatedMarks,
}: ExamPaperPreviewProps) {
  const fontSizeClass =
    fontSize === '10pt'
      ? 'text-[13px] leading-relaxed'
      : fontSize === '12pt'
        ? 'text-[15px] leading-relaxed'
        : 'text-[14px] leading-relaxed';

  const marginPaddingClass = getMarginPaddingClass(printMargin);
  const totalSelected = sections.sectionA.length + sections.sectionB.length;
  const ruledLineCount = gridFormat === 'ruled' ? 6 : 3;

  return (
    <article
      className={`max-w-[850px] w-full bg-white shadow-xl rounded-sm ${marginPaddingClass} border border-[#e2e8f0] text-[#0f172a] relative font-serif print:shadow-none print:border-none print:p-0 print:max-w-none ${fontSizeClass}`}
    >
      {/* Header Corner Watermark */}
      <div className="absolute top-4 right-5 font-mono text-[10px] text-[#94a3b8] uppercase tracking-wider flex items-center gap-1">
        <span>
          ABET ACCREDITED • EXAM BOOKLET {shuffleVariantB ? 'B' : 'A'}
        </span>
      </div>

      {/* Institutional Crest & Formal Title */}
      <div className="text-center space-y-1.5 pb-6 border-b border-[#0f172a]/20">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#f8fafc] mb-1 border border-[#e2e8f0]">
          <Icon name="school" size={24} />
        </div>
        <h1 className="font-serif text-2xl font-bold tracking-tight text-[#0f172a] uppercase">
          {department}
        </h1>
        <p className="font-sans text-sm font-semibold text-[#0f172a] tracking-wide uppercase">
          {courseCode} — {assessmentTitle}
        </p>
        <p className="font-mono text-xs text-[#64748b] uppercase tracking-widest pt-1">
          SEMESTER I ({examDate.toUpperCase()}) • TIME ALLOWED: {durationMins}{' '}
          MINUTES • TOTAL MARKS: {totalCalculatedMarks}
        </p>
      </div>

      {/* Candidate Identification Fill Box */}
      {renderCandidateBox && (
        <div className="my-6 p-4 rounded border border-[#0f172a]/40 bg-[#fbf8fc]/50 font-sans text-xs">
          <div className="grid grid-cols-2 gap-y-4 gap-x-8">
            <div className="flex items-end gap-2">
              <span className="font-semibold text-[#0f172a] shrink-0">
                Candidate Name:
              </span>
              <div className="flex-1 border-b border-dotted border-[#0f172a]/60 h-4" />
            </div>
            <div className="flex items-end gap-2">
              <span className="font-semibold text-[#0f172a] shrink-0">
                Student Roll No:
              </span>
              <div className="flex-1 border-b border-dotted border-[#0f172a]/60 h-4" />
            </div>
            <div className="flex items-end gap-2">
              <span className="font-semibold text-[#0f172a] shrink-0">
                Signature:
              </span>
              <div className="flex-1 border-b border-dotted border-[#0f172a]/60 h-4" />
            </div>
            <div className="flex items-end gap-2">
              <span className="font-semibold text-[#0f172a] shrink-0">
                Desk / Seat No:
              </span>
              <div className="flex-1 border-b border-dotted border-[#0f172a]/60 h-4" />
            </div>
          </div>
        </div>
      )}

      {/* Instructions Box */}
      <div className="p-3.5 bg-[#f8fafc] rounded border border-[#e2e8f0] font-sans text-xs space-y-1.5 text-[#475569] mb-8">
        <div className="font-bold uppercase tracking-wider text-[11px] text-[#0f172a] font-mono flex items-center gap-1.5">
          <Icon name="alert" size={13} />
          <span>Instructions to Candidates</span>
        </div>
        <p className="text-[12px] leading-relaxed whitespace-pre-line">
          {proctorGuidelines}
        </p>
      </div>

      {totalSelected === 0 ? (
        <div className="my-12 p-8 rounded-lg border border-dashed border-[#cbd5e1] bg-[#f8fafc] text-center font-sans space-y-3">
          <p className="text-sm font-semibold text-[#0f172a]">
            {hasAnyQuestions
              ? 'No questions selected for this booklet.'
              : 'No generated questions in this project yet.'}
          </p>
          <p className="text-xs text-[#64748b]">
            {hasAnyQuestions
              ? 'Select one or more items from the Paper Blueprint sidebar to assemble the exam sheet.'
              : 'Generate and accept grounded questions in Generation Studio before building your printable paper.'}
          </p>
          {!hasAnyQuestions && projectId && (
            <Link
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#3157d5] text-white text-xs font-semibold hover:bg-[#2544ab] transition-colors"
              to={`/app/projects/${projectId}/generation`}
            >
              <span>Go to Generation Studio</span>
            </Link>
          )}
        </div>
      ) : (
        <>
          {/* SECTION A: MULTIPLE CHOICE */}
          {sections.sectionA.length > 0 && (
            <div className="mb-8">
              <div className="mb-5 pb-1 border-b-2 border-[#0f172a] flex items-baseline justify-between font-sans">
                <h2 className="font-serif text-base font-bold uppercase tracking-wide text-[#0f172a]">
                  Section A: Multiple Choice Questions
                </h2>
                <span className="font-mono text-xs font-bold text-[#0f172a] uppercase">
                  [{sections.sectionAMarks} Marks]
                </span>
              </div>

              <div
                className={
                  gridFormat === 'two-col'
                    ? 'grid grid-cols-2 gap-6'
                    : 'space-y-6'
                }
              >
                {sections.sectionA.map((q, qIndex) => {
                  const marks =
                    questionMarks[q.id] ??
                    getDefaultMarks(q.current_version?.question_types?.slug);
                  const bloom =
                    q.current_version?.bloom_levels?.name || 'Analyze';

                  return (
                    <div className="space-y-2.5 break-inside-avoid" key={q.id}>
                      <div className="flex items-baseline justify-between font-sans">
                        <span className="font-bold text-sm text-[#0f172a]">
                          Q{qIndex + 1}.{' '}
                          <span className="font-mono text-xs font-semibold text-[#3157d5] ml-1">
                            [{marks} Marks]
                          </span>
                        </span>
                        {includeBloom && (
                          <span className="font-mono text-[10px] text-[#64748b] uppercase tracking-wider">
                            Bloom: {bloom}
                          </span>
                        )}
                      </div>

                      <p className="font-serif text-justify text-[#0f172a] leading-relaxed">
                        {q.current_version?.question_text || ''}
                      </p>

                      <div className="space-y-1.5 pt-1 pl-2 font-sans text-xs">
                        {(q.current_version?.question_options ?? []).map(
                          (opt, oIdx) => (
                            <div
                              className="flex items-start gap-2.5"
                              key={opt.id || `opt-${q.id}-${oIdx}`}
                            >
                              <span className="w-5 h-5 rounded-full border border-[#64748b] flex items-center justify-center font-mono text-[11px] font-bold shrink-0 mt-0.5">
                                {String.fromCharCode(65 + oIdx)}
                              </span>
                              <p className="leading-snug text-[#1e293b]">
                                {opt.option_text}
                              </p>
                            </div>
                          ),
                        )}
                      </div>

                      {gridFormat === 'ruled' && (
                        <div className="pt-2 space-y-3 font-sans">
                          <div className="border-b border-dotted border-[#cbd5e1] w-full h-3" />
                          <div className="border-b border-dotted border-[#cbd5e1] w-full h-3" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* SECTION B: SHORT & LONG ANSWER / CONCEPTUAL */}
          {sections.sectionB.length > 0 && (
            <div className="mb-8">
              <div className="mb-5 pb-1 border-b-2 border-[#0f172a] flex items-baseline justify-between font-sans">
                <h2 className="font-serif text-base font-bold uppercase tracking-wide text-[#0f172a]">
                  Section B: Conceptual &amp; Architectural Proofs
                </h2>
                <span className="font-mono text-xs font-bold text-[#0f172a] uppercase">
                  [{sections.sectionBMarks} Marks]
                </span>
              </div>

              <div className="space-y-6">
                {sections.sectionB.map((q, qIndex) => {
                  const marks =
                    questionMarks[q.id] ??
                    getDefaultMarks(q.current_version?.question_types?.slug);
                  const bloom =
                    q.current_version?.bloom_levels?.name || 'Evaluate';

                  return (
                    <div className="space-y-3 break-inside-avoid" key={q.id}>
                      <div className="flex items-baseline justify-between font-sans">
                        <span className="font-bold text-sm text-[#0f172a]">
                          Q{sections.sectionA.length + qIndex + 1}.{' '}
                          <span className="font-mono text-xs font-semibold text-[#3157d5] ml-1">
                            [{marks} Marks]
                          </span>
                        </span>
                        {includeBloom && (
                          <span className="font-mono text-[10px] text-[#64748b] uppercase tracking-wider">
                            Bloom: {bloom}
                          </span>
                        )}
                      </div>

                      <p className="font-serif text-justify text-[#0f172a] leading-relaxed">
                        {q.current_version?.question_text || ''}
                      </p>

                      <div className="pt-2 space-y-4 font-sans">
                        {Array.from({ length: ruledLineCount }).map(
                          (_, lineIdx) => (
                            <div
                              className="border-b border-dotted border-[#cbd5e1] w-full h-4"
                              key={`line-${q.id}-${lineIdx}`}
                            />
                          ),
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {/* Academic Footer */}
      <div className="mt-12 pt-4 border-t border-[#0f172a]/20 flex items-center justify-between font-mono text-[11px] text-[#64748b]">
        <span>
          SHA-256: {projectId ? projectId.substring(0, 12) : 'gq-exam-v1'}
        </span>
        <span className="font-serif italic text-center">
          {courseCode} — {assessmentTitle} • Page 1 of 1
        </span>
        <span className="font-semibold">[End of Examination Paper]</span>
      </div>
    </article>
  );
}
