import { Icon } from '../../app/components/ui';
import { Modal } from '../../components/ui/Modal';
import type { QuestionVersionData } from '../../types/domain';

export interface QuestionVersionHistoryItem extends QuestionVersionData {
  created_at?: string;
}

export interface QuestionVersionHistoryModalProps {
  currentVersionNumber?: number;
  error: string | null;
  isLoading: boolean;
  isOpen: boolean;
  onClose: () => void;
  questionLabel?: string;
  versions: QuestionVersionHistoryItem[];
}

function formatOriginLabel(origin?: string): string {
  if (origin === 'INSTRUCTOR_EDITED') return 'Instructor Edited';
  if (origin === 'AI_REGENERATED') return 'AI Regenerated';
  return 'AI Generated';
}

export function QuestionVersionHistoryModal({
  currentVersionNumber,
  error,
  isLoading,
  isOpen,
  onClose,
  questionLabel,
  versions,
}: QuestionVersionHistoryModalProps) {
  const sortedVersions = [...versions].sort(
    (a, b) => (b.version_number ?? 0) - (a.version_number ?? 0),
  );

  return (
    <Modal
      ariaLabelledBy="version-history-modal-title"
      containerClassName="w-full max-w-2xl max-h-[88vh] flex flex-col"
      isOpen={isOpen}
      onClose={onClose}
    >
      <div className="px-6 py-4 bg-[#f8fafc] border-b border-[#e2e8f0] flex items-center justify-between shrink-0">
        <div>
          <h3
            className="font-serif text-lg font-semibold text-[#0f172a]"
            id="version-history-modal-title"
          >
            Version History{questionLabel ? ` · ${questionLabel}` : ''}
          </h3>
          <p className="font-mono text-xs text-[#64748b]">
            Immutable audit trail of generated, regenerated, and edited
            revisions
          </p>
        </div>
        <button
          aria-label="Close version history modal"
          className="p-1.5 rounded text-[#64748b] hover:text-[#0f172a] hover:bg-[#e2e8f0]/60 transition-colors"
          onClick={onClose}
          type="button"
        >
          <Icon name="close" size={18} />
        </button>
      </div>

      <div className="p-6 overflow-y-auto flex-1 space-y-4 bg-[#fbf8fc]">
        {isLoading && (
          <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs font-mono text-[#64748b]">
            <div className="w-6 h-6 border-2 border-[#3157d5] border-t-transparent rounded-full animate-spin" />
            <span>Loading version history...</span>
          </div>
        )}

        {!isLoading && error && (
          <div
            className="p-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-mono flex items-center gap-2"
            role="alert"
          >
            <Icon name="alert" size={16} />
            <span>{error}</span>
          </div>
        )}

        {!isLoading && !error && sortedVersions.length === 0 && (
          <div className="py-10 text-center text-xs font-mono text-[#64748b]">
            No version snapshots found for this question.
          </div>
        )}

        {!isLoading &&
          !error &&
          sortedVersions.map((ver) => {
            const isCurrent =
              currentVersionNumber !== undefined &&
              ver.version_number === currentVersionNumber;
            const opts = ver.question_options ?? ver.options ?? [];

            return (
              <article
                className={`p-4 rounded-lg bg-white border space-y-2.5 ${
                  isCurrent
                    ? 'border-[#3157d5]/50 shadow-sm'
                    : 'border-[#e2e8f0]'
                }`}
                key={ver.id || `ver-${ver.version_number}`}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 font-mono text-xs">
                    <span className="px-2 py-0.5 rounded bg-[#eef2ff] text-[#3157d5] font-bold">
                      v{ver.version_number ?? 1}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#f1f5f9] text-[#334155] border border-[#e2e8f0]">
                      {formatOriginLabel(ver.origin)}
                    </span>
                    {isCurrent && (
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-[10px]">
                        CURRENT
                      </span>
                    )}
                  </div>
                  {ver.created_at && (
                    <span className="font-mono text-[11px] text-[#64748b]">
                      {new Date(ver.created_at).toLocaleString()}
                    </span>
                  )}
                </div>

                <p className="text-sm text-[#0f172a] leading-relaxed">
                  {ver.question_text}
                </p>

                {opts.length > 0 && (
                  <ul className="space-y-1 pl-1">
                    {opts.map((opt, idx) => (
                      <li
                        className={`text-xs flex items-start gap-2 ${
                          opt.is_correct
                            ? 'text-emerald-800 font-medium'
                            : 'text-[#475569]'
                        }`}
                        key={opt.id || `opt-${idx}`}
                      >
                        <span className="font-mono font-semibold shrink-0">
                          {String.fromCharCode(65 + idx)}.
                        </span>
                        <span>{opt.option_text}</span>
                        {opt.is_correct && (
                          <span className="text-[10px] font-mono bg-emerald-50 text-emerald-700 border border-emerald-200 px-1.5 rounded shrink-0">
                            KEY
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}

                {ver.model_answer && (
                  <div className="p-2.5 rounded bg-[#f8fafc] border border-[#e2e8f0] text-xs text-[#334155]">
                    <span className="font-mono font-semibold text-[#0f172a]">
                      Model Answer:{' '}
                    </span>
                    {ver.model_answer}
                  </div>
                )}
              </article>
            );
          })}
      </div>

      <div className="px-6 py-3 bg-[#f8fafc] border-t border-[#e2e8f0] flex justify-end shrink-0">
        <button
          className="px-4 py-1.5 rounded bg-white border border-[#cbd5e1] text-xs font-medium text-[#0f172a] hover:bg-[#f1f5f9] transition-colors"
          onClick={onClose}
          type="button"
        >
          Close
        </button>
      </div>
    </Modal>
  );
}
