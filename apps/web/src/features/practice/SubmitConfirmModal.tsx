import { Icon } from '../../app/components/ui';
import { Modal } from '../../components/ui/Modal';

export interface SubmitConfirmModalProps {
  answeredCount: number;
  flaggedCount: number;
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  totalCount: number;
}

export function SubmitConfirmModal({
  answeredCount,
  flaggedCount,
  isOpen,
  onClose,
  onConfirm,
  totalCount,
}: SubmitConfirmModalProps) {
  const unansweredCount = Math.max(0, totalCount - answeredCount);

  return (
    <Modal
      ariaLabel="Confirm Assessment Submission"
      containerClassName="w-full max-w-md"
      isOpen={isOpen}
      onClose={onClose}
    >
      <div className="p-6 flex flex-col gap-4">
        <div className="flex items-center space-x-2 pb-2 border-b border-[#f1f5f9]">
          <Icon name="alert" size={18} />
          <h3 className="font-serif font-bold text-base text-[#0f172a]">
            Confirm Assessment Submission
          </h3>
        </div>

        <p className="text-xs text-[#64748b] leading-relaxed">
          Are you sure you want to finalize and submit your assessment paper?
          Your answers will be locked and graded against the verified knowledge
          base.
        </p>

        <div className="grid grid-cols-3 gap-2 font-mono text-xs py-2 text-center bg-[#f8fafc] rounded-lg p-3 border border-[#e2e8f0]">
          <div>
            <span className="block font-bold text-[#3157d5] text-sm">
              {answeredCount}
            </span>
            <span className="text-[10px] text-[#64748b]">Answered</span>
          </div>
          <div>
            <span className="block font-bold text-[#ef4444] text-sm">
              {flaggedCount}
            </span>
            <span className="text-[10px] text-[#64748b]">Flagged</span>
          </div>
          <div>
            <span className="block font-bold text-[#64748b] text-sm">
              {unansweredCount}
            </span>
            <span className="text-[10px] text-[#64748b]">Unanswered</span>
          </div>
        </div>

        {unansweredCount > 0 && (
          <div className="p-2.5 rounded-lg bg-[#fffbeb] border border-[#fef3c7] text-[#92400e] text-xs font-mono">
            Warning: You have {unansweredCount} unanswered questions remaining.
          </div>
        )}

        <div className="flex items-center justify-end space-x-2 pt-2">
          <button
            className="px-3 py-1.5 rounded-lg border border-[#e2e8f0] hover:bg-[#f8fafc] text-xs font-mono font-medium text-[#334155]"
            onClick={onClose}
            type="button"
          >
            Return to Exam
          </button>
          <button
            className="px-4 py-1.5 rounded-lg bg-[#3157d5] hover:bg-[#2544ab] text-white text-xs font-mono font-semibold shadow-sm transition-all"
            onClick={onConfirm}
            type="button"
          >
            Confirm &amp; Submit Paper
          </button>
        </div>
      </div>
    </Modal>
  );
}
