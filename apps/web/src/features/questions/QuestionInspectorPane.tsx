import type { QuestionStatus } from '@groundq/contracts';
import { Icon } from '../../app/components/ui';
import type { QuestionItem } from '../../types/domain';

export interface QuestionInspectorPaneProps {
  activeQuestion: QuestionItem | null;
  isRevalidating: boolean;
  onArchiveQuestion: (id: string) => void;
  onOpenEditModal: () => void;
  onOpenTweakDrawer: (q: QuestionItem) => void;
  onOpenVersionHistory: () => void;
  onRevalidate: () => void;
  onToggleAnswer: () => void;
  onToggleGrounding: () => void;
  onUpdateStatus: (id: string, status: QuestionStatus) => void;
  showAnswer: boolean;
  showGrounding: boolean;
  totalQuestions: number;
}

export function QuestionInspectorPane({
  activeQuestion,
  isRevalidating,
  onArchiveQuestion,
  onOpenEditModal,
  onOpenTweakDrawer,
  onOpenVersionHistory,
  onRevalidate,
  onToggleAnswer,
  onToggleGrounding,
  onUpdateStatus,
  showAnswer,
  showGrounding,
  totalQuestions,
}: QuestionInspectorPaneProps) {
  if (!activeQuestion) {
    return (
      <section className="flex-1 min-w-0 h-full min-h-0 bg-white flex flex-col items-center justify-center p-8 text-[#64748b] font-mono text-xs gap-3">
        <Icon name="search" size={24} />
        <p>
          {totalQuestions === 0
            ? 'Synthesize questions from your course curriculum to inspect provenance & verification metrics.'
            : 'Select a question from the feed to inspect provenance.'}
        </p>
      </section>
    );
  }

  if (!activeQuestion.current_version) {
    return (
      <section className="flex-1 min-w-0 h-full min-h-0 bg-white flex flex-col items-center justify-center p-8 text-[#64748b] font-mono text-xs gap-3">
        <div className="w-6 h-6 border-2 border-[#3157d5] border-t-transparent rounded-full animate-spin" />
        <p>
          Question #{String(activeQuestion.sort_order).padStart(2, '0')} details
          are currently hydrating...
        </p>
      </section>
    );
  }

  const version = activeQuestion.current_version;
  const options = version.question_options ?? [];
  const sRef = version.question_source_refs?.[0];
  const latestValRun = version.validation_runs?.[0];
  const groundingPct =
    typeof sRef?.relevance_score === 'number'
      ? `${Math.round(sRef.relevance_score * 100)}%`
      : null;

  return (
    <section className="flex-1 min-w-0 h-full min-h-0 bg-white flex flex-col overflow-hidden">
      <div className="h-12 border-b border-[#e2e8f0] bg-[#f8fafc] px-5 flex items-center justify-between shrink-0">
        <div className="flex items-center space-x-3">
          <span className="font-serif font-semibold text-base text-[#0f172a]">
            Question #{String(activeQuestion.sort_order).padStart(2, '0')}
          </span>
          <span className="text-[#cbd5e1]">|</span>
          <span className="font-mono text-[11px] bg-white text-[#64748b] border border-[#e2e8f0] px-2 py-0.5 rounded shadow-sm">
            v{version.version_number ?? 1} (
            {version.origin === 'INSTRUCTOR_EDITED'
              ? 'Instructor Edited'
              : 'AI-Generated'}
            )
          </span>
          <span className="text-[#cbd5e1]">|</span>
          <span className="font-mono text-xs text-[#64748b]">
            UUID:{' '}
            <span className="text-[#1e293b] font-medium">
              {activeQuestion.id.slice(0, 14)}...
            </span>
          </span>
        </div>

        <div className="flex items-center space-x-2">
          {activeQuestion.status === 'ACCEPTED' ? (
            <span className="font-mono text-xs uppercase font-semibold bg-emerald-50 text-emerald-700 border border-emerald-300 px-2.5 py-1 rounded flex items-center space-x-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
              <span>ACCEPTED</span>
            </span>
          ) : activeQuestion.status === 'REJECTED' ? (
            <span className="font-mono text-xs uppercase font-semibold bg-rose-50 text-rose-700 border border-rose-300 px-2.5 py-1 rounded">
              REJECTED
            </span>
          ) : activeQuestion.status === 'FLAGGED' ? (
            <span className="font-mono text-xs uppercase font-semibold bg-amber-50 text-amber-700 border border-amber-300 px-2.5 py-1 rounded">
              FLAGGED
            </span>
          ) : (
            <span className="font-mono text-xs uppercase font-semibold bg-amber-50 text-amber-700 border border-amber-300 px-2.5 py-1 rounded flex items-center space-x-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              <span>AVAILABLE</span>
            </span>
          )}

          <button
            className="px-2.5 py-1 rounded bg-white hover:bg-[#f1f5f9] border border-[#cbd5e1] text-[#334155] font-medium text-xs flex items-center space-x-1.5 transition-colors shadow-sm"
            onClick={onOpenVersionHistory}
            type="button"
          >
            <Icon name="replay" size={14} />
            <span>History</span>
          </button>

          <button
            className="px-2.5 py-1 rounded bg-white hover:bg-[#f1f5f9] border border-[#cbd5e1] text-[#0f172a] font-medium text-xs flex items-center space-x-1.5 transition-colors shadow-sm"
            onClick={onOpenEditModal}
            type="button"
          >
            <Icon name="edit" size={14} />
            <span>Edit Version</span>
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-5 bg-[#fbf8fc]">
        <div className="p-4 rounded-lg bg-white border border-[#e2e8f0] shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-[#f1f5f9] pb-2.5">
            <span className="text-xs font-mono uppercase tracking-wider text-[#3157d5] font-semibold flex items-center space-x-1.5">
              <Icon name="spark" size={14} />
              <span className="font-serif normal-case text-sm text-[#0f172a] font-semibold">
                Question Stem &amp; Pedagogical Rationale
              </span>
            </span>
            <div className="text-[11px] font-mono text-[#64748b]">
              <span>Bloom: </span>
              <span className="text-[#3157d5] font-semibold">
                {version.bloom_levels?.name || 'Analyze'}
              </span>
              <span className="text-[#cbd5e1] mx-1">•</span>
              <span>Format: </span>
              <span className="text-[#0f172a] font-medium">
                {version.question_types?.name || 'Multiple Choice'}
              </span>
            </div>
          </div>

          <div className="p-3.5 rounded bg-[#f8fafc] border border-[#e2e8f0] text-sm leading-relaxed text-[#0f172a]">
            {version.question_text}
          </div>

          <div className="flex items-center space-x-2.5 pt-1">
            <button
              className={`px-3 py-1.5 rounded text-xs font-semibold flex items-center space-x-1.5 transition-all shadow-sm ${
                showAnswer
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-emerald-500/20'
                  : 'bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#334155] border border-[#cbd5e1]'
              }`}
              onClick={onToggleAnswer}
              type="button"
            >
              <Icon name="verified" size={13} />
              <span>{showAnswer ? 'Hide Answer' : 'Show Answer'}</span>
            </button>

            <button
              className={`px-3 py-1.5 rounded text-xs font-semibold flex items-center space-x-1.5 transition-all shadow-sm ${
                showGrounding
                  ? 'bg-[#3157d5] text-white hover:bg-[#2544ab] shadow-blue-500/20'
                  : 'bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#334155] border border-[#cbd5e1]'
              }`}
              onClick={onToggleGrounding}
              type="button"
            >
              <Icon name="search" size={13} />
              <span>{showGrounding ? 'Hide Grounding' : 'Show Grounding'}</span>
            </button>
          </div>

          {options.length > 0 ? (
            <div className="space-y-2.5">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#64748b] font-semibold flex items-center justify-between">
                <span>Assessment Options</span>
                {!showAnswer && (
                  <span className="text-[10px] text-[#94a3b8] normal-case font-normal italic">
                    Click &quot;Show Answer&quot; to reveal correct key &amp;
                    rationale
                  </span>
                )}
              </div>
              {options.map((opt, idx) => {
                const letter = String.fromCharCode(65 + idx);
                const optKey = opt.id || `${activeQuestion.id}-opt-${idx}`;

                if (!showAnswer) {
                  return (
                    <div
                      className="p-3 rounded border border-[#e2e8f0] bg-white text-xs space-y-1.5 transition-all hover:border-[#cbd5e1]"
                      key={optKey}
                    >
                      <div className="flex items-start space-x-2.5">
                        <div className="w-5 h-5 rounded-full border border-[#cbd5e1] mt-0.5 flex items-center justify-center shrink-0 bg-[#f8fafc]">
                          <span className="text-[10px] font-mono text-[#64748b] font-semibold">
                            {letter}
                          </span>
                        </div>
                        <p className="text-[#1e293b] font-sans leading-relaxed pt-0.5">
                          {opt.option_text}
                        </p>
                      </div>
                    </div>
                  );
                }

                if (opt.is_correct) {
                  return (
                    <div
                      className="p-3.5 rounded border-2 border-emerald-500 bg-emerald-50/50 text-xs space-y-2 shadow-sm ring-1 ring-emerald-500/20"
                      key={optKey}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex items-start space-x-2.5">
                          <div className="w-5 h-5 rounded-full bg-emerald-600 text-white mt-0.5 flex items-center justify-center shrink-0 shadow-sm">
                            <Icon name="verified" size={12} />
                          </div>
                          <p className="text-emerald-950 font-medium font-sans leading-relaxed pt-0.5">
                            {opt.option_text}
                          </p>
                        </div>
                        <span className="font-mono text-[10px] font-bold text-emerald-800 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded flex items-center space-x-1 shrink-0">
                          <Icon name="verified" size={12} />
                          <span>CORRECT ANSWER</span>
                        </span>
                      </div>
                      {opt.explanation && (
                        <div className="pl-6 text-[11px] text-emerald-900 font-sans border-l-2 border-emerald-600 ml-2">
                          <span className="font-mono text-emerald-700 font-semibold">
                            Strict Proof Explanation:
                          </span>{' '}
                          {opt.explanation}
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <div
                    className="p-3 rounded border border-[#e2e8f0] bg-white text-xs space-y-1.5 transition-all hover:border-[#cbd5e1]"
                    key={optKey}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-start space-x-2.5">
                        <div className="w-5 h-5 rounded-full border border-[#94a3b8] mt-0.5 flex items-center justify-center shrink-0 bg-[#f8fafc]">
                          <span className="text-[10px] font-mono text-[#64748b] font-semibold">
                            {letter}
                          </span>
                        </div>
                        <p className="text-[#334155] font-sans leading-relaxed pt-0.5">
                          {opt.option_text}
                        </p>
                      </div>
                      <span className="text-[10px] font-mono text-[#64748b] uppercase px-1.5 py-0.5 bg-[#f8fafc] rounded border border-[#e2e8f0] shrink-0 font-medium">
                        Distractor
                      </span>
                    </div>
                    {opt.explanation && (
                      <div className="pl-6 text-[11px] text-[#64748b] italic border-l-2 border-[#cbd5e1] ml-2">
                        <span className="font-mono text-rose-600 not-italic font-medium">
                          Distractor Rationale:
                        </span>{' '}
                        {opt.explanation}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3">
              {showAnswer ? (
                <>
                  {version.model_answer && (
                    <div className="p-3 rounded border border-[#e2e8f0] bg-[#f8fafc] text-xs space-y-1">
                      <span className="font-mono text-emerald-700 font-semibold uppercase text-[10px]">
                        Exemplary Model Answer
                      </span>
                      <p className="text-[#0f172a] leading-relaxed font-sans">
                        {version.model_answer}
                      </p>
                    </div>
                  )}
                  {version.explanation && (
                    <div className="p-3 rounded border border-[#e2e8f0] bg-[#f8fafc] text-xs space-y-1">
                      <span className="font-mono text-[#3157d5] font-semibold uppercase text-[10px]">
                        Pedagogical Rationale
                      </span>
                      <p className="text-[#334155] leading-relaxed font-sans">
                        {version.explanation}
                      </p>
                    </div>
                  )}
                </>
              ) : (
                <div className="p-3 rounded border border-dashed border-[#cbd5e1] bg-[#f8fafc] text-xs text-[#64748b] text-center font-mono">
                  Click &quot;Show Answer&quot; to reveal exemplary model answer
                  &amp; rationale.
                </div>
              )}
            </div>
          )}

          {version.rubric_criteria && version.rubric_criteria.length > 0 && (
            <div className="pt-2 border-t border-[#f1f5f9] space-y-1.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[#64748b]">
                Rubric Criteria
              </div>
              <div className="flex flex-wrap gap-1.5">
                {version.rubric_criteria.map((rc) => (
                  <span
                    className="px-2 py-0.5 rounded bg-[#f8fafc] border border-[#e2e8f0] text-[#475569] text-[11px] font-mono"
                    key={rc}
                  >
                    • {rc}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {showGrounding && (
          <div className="p-4 rounded-lg bg-white border border-[#e2e8f0] shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-mono uppercase tracking-wider text-emerald-700 font-semibold flex items-center space-x-1.5">
                <Icon name="verified" size={14} />
                <span className="font-serif normal-case text-sm text-[#0f172a] font-semibold">
                  Grounding Evidence &amp; PDF Citation
                </span>
              </span>
              <div className="flex items-center gap-2">
                <span
                  className={`text-[10px] px-2 py-0.5 rounded border font-mono font-medium ${
                    latestValRun?.overall_result === 'FAIL'
                      ? 'text-rose-800 bg-rose-50 border-rose-300'
                      : latestValRun?.overall_result === 'REVIEW'
                        ? 'text-amber-800 bg-amber-50 border-amber-300'
                        : 'text-emerald-800 bg-emerald-50 border-emerald-300'
                  }`}
                >
                  {latestValRun
                    ? `${latestValRun.overall_result}${groundingPct ? ` · ${groundingPct}` : ''}`
                    : sRef
                      ? 'Corpus Verified'
                      : 'Unverified'}
                </span>
                <button
                  className="text-[11px] font-mono px-2 py-0.5 rounded border border-[#cbd5e1] bg-[#f8fafc] hover:bg-[#e2e8f0] text-[#334155] transition-colors disabled:opacity-50"
                  disabled={isRevalidating}
                  onClick={onRevalidate}
                  type="button"
                >
                  {isRevalidating ? 'Validating...' : 'Revalidate'}
                </button>
              </div>
            </div>

            {sRef ? (
              <>
                <div className="text-xs font-mono text-[#64748b] flex items-center space-x-2 bg-[#f8fafc] p-2 rounded border border-[#e2e8f0]">
                  <span className="text-emerald-700 font-semibold truncate max-w-[200px]">
                    {sRef.resource_chunks?.resources?.original_filename ||
                      'Source Document'}
                  </span>
                  {sRef.resource_chunks?.page_number != null && (
                    <>
                      <span className="text-[#cbd5e1]">•</span>
                      <span className="text-[#0f172a] font-medium">
                        Page {sRef.resource_chunks.page_number}
                      </span>
                    </>
                  )}
                  <span className="text-[#cbd5e1]">•</span>
                  <span>
                    Chunk{' '}
                    <code className="text-[#0f172a] bg-white px-1.5 py-0.5 rounded border border-[#cbd5e1]">
                      #{sRef.chunk_id}
                    </code>
                  </span>
                </div>

                <div className="p-3.5 rounded bg-[#f8fafc] border-l-4 border-emerald-600 border-y border-r border-[#e2e8f0] text-xs text-[#334155] leading-relaxed font-serif italic">
                  &quot;
                  {sRef.evidence_text ||
                    'No verbatim evidence excerpt available for this question.'}
                  &quot;
                </div>
              </>
            ) : (
              <div className="p-3 rounded bg-amber-50 border border-amber-200 text-xs text-amber-800 font-mono">
                Unverified / No source citation attached to this question
                version.
              </div>
            )}

            {latestValRun?.validation_checks &&
              latestValRun.validation_checks.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {latestValRun.validation_checks.map((chk) => (
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
                        chk.result === 'FAIL'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : chk.result === 'WARNING'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : chk.result === 'NOT_APPLICABLE'
                              ? 'bg-slate-50 text-slate-500 border-slate-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                      key={chk.id || chk.check_type}
                      title={chk.reason ?? undefined}
                    >
                      {chk.check_type}: {chk.result}
                      {typeof chk.score === 'number'
                        ? ` (${Math.round(chk.score * 100)}%)`
                        : ''}
                    </span>
                  ))}
                </div>
              )}
          </div>
        )}
      </div>

      <div className="h-14 border-t border-[#e2e8f0] bg-white px-5 flex items-center justify-between shrink-0 text-xs shadow-[0_-1px_3px_rgba(0,0,0,0.03)]">
        <div className="flex items-center space-x-2">
          <button
            className="px-2.5 py-1.5 rounded bg-white hover:bg-rose-50 border border-[#cbd5e1] hover:border-rose-300 text-[#64748b] hover:text-rose-700 font-medium flex items-center space-x-1.5 transition-colors shadow-sm"
            onClick={() => onUpdateStatus(activeQuestion.id, 'REJECTED')}
            type="button"
          >
            <Icon name="delete" size={14} />
            <span>Reject</span>
          </button>

          <button
            className="px-2.5 py-1.5 rounded bg-white hover:bg-amber-50 border border-[#cbd5e1] hover:border-amber-300 text-amber-700 font-medium flex items-center space-x-1.5 transition-colors shadow-sm"
            onClick={() => onUpdateStatus(activeQuestion.id, 'FLAGGED')}
            type="button"
          >
            <Icon name="alert" size={14} />
            <span>Flag</span>
          </button>

          <button
            className="px-2.5 py-1.5 rounded bg-white hover:bg-slate-100 border border-[#cbd5e1] text-[#64748b] hover:text-[#0f172a] font-medium flex items-center space-x-1.5 transition-colors shadow-sm"
            onClick={() => onArchiveQuestion(activeQuestion.id)}
            type="button"
          >
            <Icon name="archive" size={14} />
            <span>Archive</span>
          </button>

          {activeQuestion.status === 'ACCEPTED' ? (
            <div
              className="px-3 py-1.5 rounded bg-slate-50 border border-slate-200 text-[#94a3b8] font-medium flex items-center space-x-1.5 cursor-not-allowed text-xs"
              title="Accepted questions are locked from mutation to preserve assessment integrity"
            >
              <Icon name="lock" size={13} />
              <span>Locked (Accepted)</span>
            </div>
          ) : (
            <button
              className="px-3 py-1.5 rounded-lg bg-[#3157d5] hover:bg-[#2544ab] text-white font-medium flex items-center space-x-1.5 transition-colors shadow-sm"
              onClick={() => onOpenTweakDrawer(activeQuestion)}
              type="button"
            >
              <Icon name="spark" size={13} />
              <span>Regenerate in Place</span>
            </button>
          )}
        </div>

        <button
          className="px-4 py-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center space-x-2 shadow-sm transition-colors"
          onClick={() => onUpdateStatus(activeQuestion.id, 'ACCEPTED')}
          type="button"
        >
          <Icon name="verified" size={16} />
          <span>Accept Question to Bank</span>
        </button>
      </div>
    </section>
  );
}
