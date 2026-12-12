import { Icon } from '../../app/components/ui';
import {
  INFERENCE_ENGINE_OPTIONS,
  type InferenceProvider,
} from '../../types/domain';
import { Modal } from '../ui/Modal';

export interface InferenceEngineModalProps {
  confirmLabel?: string;
  isBusy?: boolean;
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  onSelectProvider: (provider: InferenceProvider) => void;
  selectedProvider: InferenceProvider;
  subtitle?: string;
  title?: string;
}

/**
 * Shared AI Inference Engine picker modal (Gemini / Groq / Local Ollama)
 * used before topic extraction and curriculum synthesis operations.
 */
export function InferenceEngineModal({
  confirmLabel = 'Confirm & Extract Topics',
  isBusy = false,
  isOpen,
  onClose,
  onConfirm,
  onSelectProvider,
  selectedProvider,
  subtitle = 'Select the AI engine for syllabus-grounded topic extraction.',
  title = 'Select AI Inference Engine',
}: InferenceEngineModalProps) {
  return (
    <Modal
      ariaLabelledBy="inference-engine-modal-title"
      containerClassName="w-full max-w-xl"
      isOpen={isOpen}
      onClose={onClose}
    >
      <div className="px-6 py-4 border-b border-outline-variant/40 flex items-center justify-between bg-surface-container-low">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-lg bg-primary-container text-primary flex items-center justify-center">
            <Icon name="spark" size={16} />
          </span>
          <div>
            <h2
              className="text-base font-semibold text-on-surface"
              id="inference-engine-modal-title"
            >
              {title}
            </h2>
            <p className="text-xs text-on-surface-variant">{subtitle}</p>
          </div>
        </div>
        <button
          aria-label="Close inference engine modal"
          className="p-1.5 rounded-md text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
          onClick={onClose}
          type="button"
        >
          <Icon name="close" size={16} />
        </button>
      </div>

      <div
        aria-label="Inference provider options"
        className="p-6 space-y-3"
        role="radiogroup"
      >
        {INFERENCE_ENGINE_OPTIONS.map((option) => {
          const isSelected = selectedProvider === option.id;
          return (
            <button
              key={option.id}
              aria-checked={isSelected}
              className={`w-full text-left p-4 rounded-xl border transition-all flex items-start gap-3 ${
                isSelected
                  ? 'border-primary bg-primary-container/25 ring-2 ring-primary/20'
                  : 'border-outline-variant/60 bg-surface-container-lowest hover:border-primary/40 hover:bg-surface-container-low'
              }`}
              onClick={() => onSelectProvider(option.id)}
              role="radio"
              type="button"
            >
              <span
                className={`mt-0.5 w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                  isSelected
                    ? 'border-primary bg-primary'
                    : 'border-outline-variant'
                }`}
              >
                {isSelected && (
                  <span className="w-1.5 h-1.5 rounded-full bg-on-primary" />
                )}
              </span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center flex-wrap gap-2 mb-1">
                  <span className="font-semibold text-sm text-on-surface">
                    {option.name}
                  </span>
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-surface-container text-on-surface-variant">
                    {option.badge}
                  </span>
                </div>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  {option.description}
                </p>
                <p className="mt-1.5 font-mono text-[11px] text-primary">
                  Model: {option.model}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      <div className="px-6 py-4 border-t border-outline-variant/40 bg-surface-container-low flex items-center justify-end gap-3">
        <button
          className="px-4 py-2 rounded-lg text-xs font-medium text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
          disabled={isBusy}
          onClick={onClose}
          type="button"
        >
          Cancel
        </button>
        <button
          className="px-4 py-2 rounded-lg bg-primary text-on-primary text-xs font-semibold hover:bg-primary/90 disabled:opacity-60 transition-colors inline-flex items-center gap-2"
          disabled={isBusy}
          onClick={onConfirm}
          type="button"
        >
          <Icon name="spark" size={14} />
          <span>{isBusy ? 'Running…' : confirmLabel}</span>
        </button>
      </div>
    </Modal>
  );
}
