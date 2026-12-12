import type { FormEvent } from 'react';
import { Icon } from '../../app/components/ui';
import { Modal } from '../../components/ui/Modal';
import type { EditableQuestionOption } from './useQuestionsBank';

export interface EditQuestionVersionModalProps {
  editExplanation: string;
  editModelAnswer: string;
  editOptions: EditableQuestionOption[];
  editStem: string;
  isOpen: boolean;
  isSaving: boolean;
  onClose: () => void;
  onExplanationChange: (val: string) => void;
  onModelAnswerChange: (val: string) => void;
  onOptionsChange: (
    updater: (prev: EditableQuestionOption[]) => EditableQuestionOption[],
  ) => void;
  onStemChange: (val: string) => void;
  onSubmit: (e: FormEvent) => void;
}

export function EditQuestionVersionModal({
  editExplanation,
  editModelAnswer,
  editOptions,
  editStem,
  isOpen,
  isSaving,
  onClose,
  onExplanationChange,
  onModelAnswerChange,
  onOptionsChange,
  onStemChange,
  onSubmit,
}: EditQuestionVersionModalProps) {
  return (
    <Modal
      ariaLabelledBy="edit-question-modal-title"
      containerClassName="max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto text-[#0f172a]"
      isOpen={isOpen}
      onClose={onClose}
    >
      <div className="flex items-center justify-between border-b border-[#e2e8f0] pb-3">
        <div className="flex items-center gap-2">
          <Icon name="edit" size={18} />
          <h3
            className="font-semibold text-base font-serif text-[#0f172a]"
            id="edit-question-modal-title"
          >
            Edit Question Stem &amp; Distractors
          </h3>
        </div>
        <button
          aria-label="Close edit modal"
          className="text-[#64748b] hover:text-[#0f172a] p-1"
          onClick={onClose}
          type="button"
        >
          <Icon name="close" size={16} />
        </button>
      </div>

      <form className="space-y-4" onSubmit={onSubmit}>
        <div>
          <label
            className="block text-xs font-mono text-[#64748b] mb-1"
            htmlFor="edit-stem-textarea"
          >
            Question Stem
          </label>
          <textarea
            className="w-full bg-[#f8fafc] border border-[#e2e8f0] rounded-lg p-2.5 text-xs text-[#0f172a] focus:border-[#3157d5] focus:outline-none"
            id="edit-stem-textarea"
            onChange={(e) => onStemChange(e.target.value)}
            rows={3}
            value={editStem}
          />
        </div>

        {editOptions.length > 0 && (
          <div className="space-y-3">
            <span className="block text-xs font-mono text-[#64748b]">
              Options &amp; Distractor Explanations
            </span>
            {editOptions.map((opt, idx) => (
              <div
                className="p-2.5 rounded bg-[#f8fafc] border border-[#e2e8f0] space-y-1.5 text-xs"
                key={opt._key}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-[#334155]">
                    Option {String.fromCharCode(65 + idx)}
                  </span>
                  <label className="flex items-center space-x-1.5 text-emerald-700 font-mono text-[11px] cursor-pointer">
                    <input
                      checked={opt.is_correct}
                      className="rounded border-[#cbd5e1] text-emerald-600 focus:ring-0"
                      name="correct_option_radio"
                      onChange={() =>
                        onOptionsChange((prev) =>
                          prev.map((o) => ({
                            ...o,
                            is_correct: o._key === opt._key,
                          })),
                        )
                      }
                      type="radio"
                    />
                    <span>Correct Answer</span>
                  </label>
                </div>
                <input
                  aria-label={`Option ${String.fromCharCode(65 + idx)} text`}
                  className="w-full bg-white border border-[#e2e8f0] rounded px-2 py-1 text-xs text-[#0f172a]"
                  onChange={(e) => {
                    const val = e.target.value;
                    onOptionsChange((prev) =>
                      prev.map((o) =>
                        o._key === opt._key ? { ...o, option_text: val } : o,
                      ),
                    );
                  }}
                  type="text"
                  value={opt.option_text}
                />
                <input
                  aria-label={`Option ${String.fromCharCode(65 + idx)} rationale`}
                  className="w-full bg-white border border-[#e2e8f0] rounded px-2 py-1 text-[11px] text-[#64748b] placeholder-[#94a3b8]"
                  onChange={(e) => {
                    const val = e.target.value;
                    onOptionsChange((prev) =>
                      prev.map((o) =>
                        o._key === opt._key ? { ...o, explanation: val } : o,
                      ),
                    );
                  }}
                  placeholder="Pedagogical distractor rationale..."
                  type="text"
                  value={opt.explanation || ''}
                />
              </div>
            ))}
          </div>
        )}

        <div>
          <label
            className="block text-xs font-mono text-[#64748b] mb-1"
            htmlFor="edit-model-answer-textarea"
          >
            Exemplary Model Answer
          </label>
          <textarea
            className="w-full bg-[#f8fafc] border border-[#e2e8f0] rounded-lg p-2.5 text-xs text-[#0f172a] focus:border-[#3157d5] focus:outline-none"
            id="edit-model-answer-textarea"
            onChange={(e) => onModelAnswerChange(e.target.value)}
            rows={2}
            value={editModelAnswer}
          />
        </div>

        <div>
          <label
            className="block text-xs font-mono text-[#64748b] mb-1"
            htmlFor="edit-explanation-textarea"
          >
            Explanation &amp; Curriculum Grounding Note
          </label>
          <textarea
            className="w-full bg-[#f8fafc] border border-[#e2e8f0] rounded-lg p-2.5 text-xs text-[#0f172a] focus:border-[#3157d5] focus:outline-none"
            id="edit-explanation-textarea"
            onChange={(e) => onExplanationChange(e.target.value)}
            rows={2}
            value={editExplanation}
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#e2e8f0]">
          <button
            className="px-3 py-1.5 rounded-lg border border-[#cbd5e1] text-xs text-[#64748b] hover:text-[#0f172a]"
            onClick={onClose}
            type="button"
          >
            Cancel
          </button>
          <button
            className="px-4 py-2 rounded-lg bg-[#3157d5] hover:bg-[#2544ab] text-white font-semibold text-xs shadow-md"
            disabled={isSaving || !editStem.trim()}
            type="submit"
          >
            {isSaving ? 'Saving Version...' : 'Save as New Immutable Version'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
