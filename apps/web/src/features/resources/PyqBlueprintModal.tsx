import { useNavigate } from 'react-router-dom';
import { Icon } from '../../app/components/ui';
import { Modal } from '../../components/ui/Modal';
import type { PyqAnalysisPattern } from '../../types/domain';

export interface PyqBlueprintModalProps {
  isOpen: boolean;
  onClose: () => void;
  pattern: PyqAnalysisPattern | null;
  projectId: string;
}

export function PyqBlueprintModal({
  isOpen,
  onClose,
  pattern,
  projectId,
}: PyqBlueprintModalProps) {
  const navigate = useNavigate();

  if (!pattern) return null;

  const bloomRows = [
    {
      color: 'bg-slate-500',
      key: 'remember',
      label: 'Remember (L1)',
      val: pattern.bloom_distribution.remember,
    },
    {
      color: 'bg-blue-500',
      key: 'understand',
      label: 'Understand (L2)',
      val: pattern.bloom_distribution.understand,
    },
    {
      color: 'bg-emerald-500',
      key: 'apply',
      label: 'Apply (L3)',
      val: pattern.bloom_distribution.apply,
    },
    {
      color: 'bg-indigo-500',
      key: 'analyze',
      label: 'Analyze (L4)',
      val: pattern.bloom_distribution.analyze,
    },
    {
      color: 'bg-amber-500',
      key: 'evaluate',
      label: 'Evaluate (L5)',
      val: pattern.bloom_distribution.evaluate,
    },
    {
      color: 'bg-purple-500',
      key: 'create',
      label: 'Create (L6)',
      val: pattern.bloom_distribution.create,
    },
  ];

  return (
    <Modal
      ariaLabelledBy="pyq-blueprint-modal-title"
      containerClassName="w-full max-w-3xl max-h-[92vh] flex flex-col"
      isOpen={isOpen}
      onClose={onClose}
    >
      <div className="px-6 py-5 bg-surface-container-low border-b border-outline-variant/20 flex items-center justify-between shrink-0">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-600 flex items-center justify-center shrink-0 border border-purple-500/20">
            <Icon name="chart" size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3
                className="font-headline-md text-headline-md text-on-surface font-semibold"
                id="pyq-blueprint-modal-title"
              >
                Exam Blueprint Analysis
              </h3>
              <span
                className={`px-2 py-0.5 rounded-full font-label-sm text-label-sm font-semibold ${
                  pattern.is_fallback
                    ? 'bg-amber-500/15 text-amber-800'
                    : 'bg-purple-500/15 text-purple-700'
                }`}
              >
                {pattern.is_fallback ? 'HEURISTIC FALLBACK' : 'PYQ PATTERN'}
              </span>
              {pattern.model_used && (
                <span className="px-2 py-0.5 rounded bg-surface-container text-on-surface-variant font-mono text-[11px]">
                  {pattern.model_used}
                </span>
              )}
            </div>
            <p className="font-body-sm text-body-sm text-on-surface-variant truncate max-w-lg mt-0.5">
              {pattern.resource_name}
            </p>
          </div>
        </div>
        <button
          aria-label="Close blueprint modal"
          className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
          onClick={onClose}
          type="button"
        >
          <Icon name="close" size={20} />
        </button>
      </div>

      <div className="p-6 flex flex-col gap-6 overflow-y-auto flex-1">
        {pattern.is_fallback && (
          <div
            className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-900 flex items-start gap-2.5 text-body-sm"
            role="status"
          >
            <div className="mt-0.5 shrink-0 text-amber-700">
              <Icon name="alert" size={16} />
            </div>
            <div>
              <strong className="font-semibold">
                Heuristic Fallback Active:
              </strong>{' '}
              AI blueprint extraction was unavailable, so these distributions
              were derived using the deterministic rule-based parser.
              {pattern.fallback_reason ? ` (${pattern.fallback_reason})` : ''}
            </div>
          </div>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/20 flex flex-col">
            <span className="font-label-sm text-label-sm uppercase text-outline">
              Total Questions
            </span>
            <span className="font-headline-md text-headline-md font-bold text-on-surface mt-1">
              {pattern.total_detected_questions}
            </span>
            <span className="font-label-sm text-[11px] text-on-surface-variant mt-0.5">
              Detected items
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/20 flex flex-col">
            <span className="font-label-sm text-label-sm uppercase text-outline">
              Detected Marks
            </span>
            <span className="font-headline-md text-headline-md font-bold text-primary mt-1">
              {pattern.detected_marks_total} M
            </span>
            <span className="font-label-sm text-[11px] text-on-surface-variant mt-0.5">
              Total assessment
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/20 flex flex-col">
            <span className="font-label-sm text-label-sm uppercase text-outline">
              Format Mix
            </span>
            <span className="font-headline-md text-headline-md font-bold text-secondary mt-1">
              MCQ {pattern.format_distribution.mcq}%
            </span>
            <span className="font-label-sm text-[11px] text-on-surface-variant mt-0.5">
              SA {pattern.format_distribution.short_answer}% · Long{' '}
              {pattern.format_distribution.long_answer}%
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/20 flex flex-col">
            <span className="font-label-sm text-label-sm uppercase text-outline">
              Difficulty Balance
            </span>
            <span className="font-headline-md text-headline-md font-bold text-amber-600 mt-1">
              Med {pattern.difficulty_distribution.medium}%
            </span>
            <span className="font-label-sm text-[11px] text-on-surface-variant mt-0.5">
              Easy {pattern.difficulty_distribution.easy}% · Hard{' '}
              {pattern.difficulty_distribution.hard}%
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/20 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="font-headline-sm text-headline-sm font-semibold text-on-surface">
                Bloom&apos;s Cognitive Demands
              </span>
              <span className="font-label-sm text-label-sm text-outline">
                Levels L1–L6
              </span>
            </div>
            <div className="space-y-2">
              {bloomRows.map((b) => (
                <div className="space-y-1" key={b.key}>
                  <div className="flex justify-between font-label-sm text-label-sm">
                    <span className="text-on-surface">{b.label}</span>
                    <span className="font-semibold text-on-surface">
                      {b.val}%
                    </span>
                  </div>
                  <div className="w-full bg-surface-container rounded-full h-2 overflow-hidden">
                    <div
                      className={`h-2 rounded-full ${b.color} transition-all duration-500`}
                      style={{ width: `${b.val}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/20 flex flex-col gap-2.5">
              <span className="font-headline-sm text-headline-sm font-semibold text-on-surface">
                Exam Structural Sections
              </span>
              <div className="space-y-2">
                {pattern.sections.map((sec, idx) => (
                  <div
                    className="p-2.5 rounded-lg bg-surface-container flex items-center justify-between text-body-sm"
                    key={`${sec.title}-${idx}`}
                  >
                    <div className="min-w-0">
                      <span className="font-medium text-on-surface block truncate">
                        {sec.title}
                      </span>
                      <span className="text-label-sm text-on-surface-variant">
                        {sec.format || 'Mixed'} · ~{sec.marks_per_question ?? 5}{' '}
                        marks/q
                      </span>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-surface-container-highest font-label-sm text-label-sm text-on-surface font-semibold shrink-0 ml-2">
                      {sec.question_count} Qs
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/20 flex flex-col gap-2">
              <span className="font-headline-sm text-headline-sm font-semibold text-on-surface">
                Recurring Conceptual Themes
              </span>
              <div className="flex flex-wrap gap-1.5">
                {pattern.recurring_themes.map((th) => (
                  <span
                    className="px-2.5 py-1 rounded-md bg-purple-500/10 text-purple-700 font-label-sm text-label-sm font-medium border border-purple-500/20"
                    key={th}
                  >
                    {th}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="px-6 py-4 bg-surface-container-low border-t border-outline-variant/20 flex items-center justify-end gap-3 shrink-0">
        <button
          className="px-4 py-2 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface text-body-sm transition-colors"
          onClick={onClose}
          type="button"
        >
          Close
        </button>
        <button
          className="px-4 py-2 rounded-lg bg-primary text-on-primary text-body-sm font-semibold hover:bg-primary/90 transition-colors flex items-center gap-2"
          onClick={() => {
            onClose();
            navigate(
              `/app/projects/${projectId}/generation?pyqId=${encodeURIComponent(pattern.resource_id)}`,
            );
          }}
          type="button"
        >
          <Icon name="spark" size={16} />
          <span>Generate from PYQ Blueprint</span>
        </button>
      </div>
    </Modal>
  );
}
