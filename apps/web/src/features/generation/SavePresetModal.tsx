import type { FormEvent } from 'react';
import { Modal } from '../../components/ui/Modal';

export interface SavePresetModalProps {
  description: string;
  isOpen: boolean;
  name: string;
  onClose: () => void;
  onDescriptionChange: (val: string) => void;
  onNameChange: (val: string) => void;
  onSubmit: (e: FormEvent) => void;
}

export function SavePresetModal({
  description,
  isOpen,
  name,
  onClose,
  onDescriptionChange,
  onNameChange,
  onSubmit,
}: SavePresetModalProps) {
  return (
    <Modal
      ariaLabelledBy="save-preset-modal-title"
      containerClassName="w-full max-w-md p-6 flex flex-col gap-4"
      isOpen={isOpen}
      onClose={onClose}
    >
      <div className="flex justify-between items-center">
        <h3
          className="font-headline-sm text-headline-sm text-on-surface"
          id="save-preset-modal-title"
        >
          Save Blueprint as Preset
        </h3>
        <button
          aria-label="Close save preset modal"
          className="text-on-surface-variant hover:text-on-surface"
          onClick={onClose}
          type="button"
        >
          ✕
        </button>
      </div>
      <form className="flex flex-col gap-4" onSubmit={onSubmit}>
        <div className="flex flex-col gap-1">
          <label
            className="font-label-sm text-label-sm text-on-surface-variant"
            htmlFor="save-preset-name"
          >
            Preset Name
          </label>
          <input
            className="px-3 py-2 rounded bg-surface-container-low border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary"
            id="save-preset-name"
            onChange={(e) => onNameChange(e.target.value)}
            placeholder="e.g., Midterm Advanced Analysis"
            required
            type="text"
            value={name}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label
            className="font-label-sm text-label-sm text-on-surface-variant"
            htmlFor="save-preset-desc"
          >
            Description
          </label>
          <textarea
            className="px-3 py-2 rounded bg-surface-container-low border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary resize-none h-20"
            id="save-preset-desc"
            onChange={(e) => onDescriptionChange(e.target.value)}
            placeholder="Briefly describe the pedagogical intention of this preset..."
            value={description}
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button
            className="px-4 py-2 rounded bg-surface-container hover:bg-surface-container-high text-on-surface text-body-sm font-medium"
            onClick={onClose}
            type="button"
          >
            Cancel
          </button>
          <button
            className="px-4 py-2 rounded bg-primary text-on-primary text-body-sm font-medium hover:bg-primary/90"
            type="submit"
          >
            Save Preset
          </button>
        </div>
      </form>
    </Modal>
  );
}
