import { Icon } from '../../app/components/ui';
import { Modal } from '../../components/ui/Modal';

export interface BulkRegenerateModalProps {
  bulkRegenEngine: string;
  bulkRegenError: string | null;
  bulkRegenGuidance: string;
  isOpen: boolean;
  isRegenerating: boolean;
  onCancel?: () => void;
  onClose: () => void;
  onEngineChange: (engine: string) => void;
  onExecute: () => void;
  onGuidanceChange: (val: string) => void;
  selectedCount: number;
}

export function BulkRegenerateModal({
  bulkRegenEngine,
  bulkRegenError,
  bulkRegenGuidance,
  isOpen,
  isRegenerating,
  onCancel,
  onClose,
  onEngineChange,
  onExecute,
  onGuidanceChange,
  selectedCount,
}: BulkRegenerateModalProps) {
  return (
    <Modal
      ariaLabelledBy="bulk-regen-modal-title"
      containerClassName="max-w-lg w-full p-6 space-y-5 text-[#0f172a]"
      isOpen={isOpen}
      onClose={() => !isRegenerating && onClose()}
    >
      <div className="flex items-center justify-between border-b border-[#e2e8f0] pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#eef2ff] text-[#3157d5] flex items-center justify-center font-bold">
            <Icon name="spark" size={18} />
          </div>
          <div>
            <h3
              className="font-semibold text-base font-serif text-[#0f172a]"
              id="bulk-regen-modal-title"
            >
              Bulk Regenerate Selected Questions
            </h3>
            <p className="text-xs text-[#64748b] font-mono">
              Re-synthesize {selectedCount} selected items in place
            </p>
          </div>
        </div>
        <button
          aria-label="Close modal"
          className="text-[#64748b] hover:text-[#0f172a] p-1 rounded hover:bg-slate-100"
          disabled={isRegenerating}
          onClick={onClose}
          type="button"
        >
          <Icon name="close" size={16} />
        </button>
      </div>

      <div className="space-y-4 text-xs">
        {bulkRegenError && (
          <div
            className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-mono flex items-start space-x-2"
            role="alert"
          >
            <div className="shrink-0 mt-0.5">
              <Icon name="alert" size={14} />
            </div>
            <div className="flex-1 space-y-1">
              <div className="font-semibold uppercase tracking-wider text-[10px]">
                Bulk Regeneration Error
              </div>
              <p className="font-sans leading-relaxed text-[#334155]">
                {bulkRegenError}
              </p>
            </div>
          </div>
        )}

        <div className="p-3 bg-[#f8fafc] border border-[#e2e8f0] rounded-lg space-y-1.5 font-mono text-[11px] text-[#475569]">
          <div>
            • Selected items:{' '}
            <strong className="text-[#0f172a]">
              {selectedCount} questions
            </strong>
          </div>
          <div>
            • Guardrail: Locked{' '}
            <strong className="text-emerald-700">ACCEPTED</strong> questions
            will be automatically preserved without alteration.
          </div>
          <div>
            • Uniqueness: Each candidate will be checked against the project
            bank (&lt;0.82 similarity lock).
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            className="block font-mono font-semibold text-[#64748b] uppercase tracking-wider text-[11px]"
            htmlFor="bulk-regen-engine-select"
          >
            AI Inference Engine
          </label>
          <select
            className="w-full bg-white border border-[#cbd5e1] rounded-lg p-2.5 text-xs text-[#0f172a] font-sans focus:border-[#3157d5] focus:outline-none"
            id="bulk-regen-engine-select"
            onChange={(e) => onEngineChange(e.target.value)}
            value={bulkRegenEngine}
          >
            <option value="ollama:mistral:latest">
              🖥️ Local Ollama — Mistral 7B (Default, ~1.5–2.5 min/q on CPU)
            </option>
            <option value="ollama:phi3:latest">
              ⚡ Local Ollama — Phi-3 3.8B (Fast Offline CPU)
            </option>
            <option value="gemini:gemini-flash-lite-latest">
              ⚡ Google Gemini Cloud Turbo (sub-2s latency, high fidelity)
            </option>
            <option value="groq:llama-3.3-70b-versatile">
              🚀 Groq Cloud Llama 3.3 70B (14,400 RPD high-speed cloud)
            </option>
          </select>
        </div>

        <div className="space-y-1.5">
          <label
            className="block font-mono font-semibold text-[#64748b] uppercase tracking-wider text-[11px]"
            htmlFor="bulk-regen-guidance-textarea"
          >
            Instructor Direction for Batch (Optional)
          </label>
          <textarea
            className="w-full bg-white border border-[#cbd5e1] rounded-lg p-2.5 text-xs text-[#0f172a] focus:border-[#3157d5] focus:outline-none placeholder:text-[#94a3b8]"
            id="bulk-regen-guidance-textarea"
            onChange={(e) => onGuidanceChange(e.target.value)}
            placeholder="e.g., Increase conceptual rigor and eliminate superficial recall distractors."
            rows={3}
            value={bulkRegenGuidance}
          />
        </div>
      </div>

      <div className="flex items-center justify-end space-x-2.5 pt-3 border-t border-[#e2e8f0]">
        <button
          className="px-4 py-2 rounded-lg text-xs font-medium text-[#64748b] hover:text-[#0f172a] hover:bg-slate-100 transition-colors"
          onClick={() => {
            if (isRegenerating) {
              onCancel?.();
            } else {
              onClose();
            }
          }}
          type="button"
        >
          {isRegenerating ? 'Cancel Request' : 'Cancel'}
        </button>
        <button
          className="px-5 py-2.5 rounded-lg bg-[#3157d5] hover:bg-[#2544ab] text-white text-xs font-semibold flex items-center space-x-2 shadow-sm transition-all disabled:opacity-60"
          disabled={isRegenerating}
          onClick={onExecute}
          type="button"
        >
          {isRegenerating ? (
            <>
              <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              <span>Regenerating Batch in Place...</span>
            </>
          ) : (
            <>
              <Icon name="spark" size={14} />
              <span>Execute Bulk Regeneration</span>
            </>
          )}
        </button>
      </div>
    </Modal>
  );
}
