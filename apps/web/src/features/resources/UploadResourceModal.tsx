import type { ChangeEvent, DragEvent } from 'react';
import { Icon } from '../../app/components/ui';
import { Modal } from '../../components/ui/Modal';
import type { ResourceKind } from '../../types/domain';
import { formatBytes } from './useProjectResources';

export interface UploadResourceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmUpload: () => void;
  onFileDrop: (e: DragEvent<HTMLDivElement>) => void;
  onFileInput: (e: ChangeEvent<HTMLInputElement>) => void;
  onRemoveStagedFile: () => void;
  onUploadKindChange: (kind: ResourceKind) => void;
  projectName?: string;
  stagedFile: File | null;
  uploadError: string | null;
  uploadKind: ResourceKind;
  uploadProgress: number | null;
}

const CLASSIFICATION_OPTIONS: Array<{
  icon: 'book' | 'chart' | 'file' | 'layers' | 'verified';
  id: ResourceKind;
  label: string;
}> = [
  { icon: 'book', id: 'STUDY_MATERIAL', label: 'Study Material' },
  { icon: 'layers', id: 'PRESENTATION', label: 'Presentation (Slides)' },
  { icon: 'chart', id: 'PYQ', label: 'PYQ (Exams)' },
  { icon: 'verified', id: 'SYLLABUS', label: 'Syllabus' },
  { icon: 'file', id: 'OTHER', label: 'Reference' },
];

export function UploadResourceModal({
  isOpen,
  onClose,
  onConfirmUpload,
  onFileDrop,
  onFileInput,
  onRemoveStagedFile,
  onUploadKindChange,
  projectName,
  stagedFile,
  uploadError,
  uploadKind,
  uploadProgress,
}: UploadResourceModalProps) {
  return (
    <Modal
      ariaLabelledBy="upload-resource-modal-title"
      containerClassName="w-full max-w-2xl max-h-[calc(100dvh-2rem)] flex flex-col"
      isOpen={isOpen}
      onClose={onClose}
    >
      <div className="shrink-0 px-5 sm:px-6 py-3.5 sm:py-4 bg-surface-container-low flex items-center justify-between gap-3 border-b border-outline-variant/30">
        <div className="min-w-0">
          <h3
            className="font-headline-md text-headline-md text-on-surface"
            id="upload-resource-modal-title"
          >
            Upload study resource
          </h3>
          <p className="font-body-sm text-body-sm text-on-surface-variant truncate">
            Deterministically anchored to project{' '}
            {projectName ?? 'Study Corpus'}
          </p>
        </div>
        <button
          aria-label="Close upload modal"
          className="shrink-0 p-1 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-all"
          onClick={onClose}
          type="button"
        >
          <Icon name="close" size={20} />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 flex flex-col gap-4">
        <div>
          <span className="block font-label-sm text-label-sm uppercase text-on-surface-variant mb-2 font-semibold">
            Resource Classification
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {CLASSIFICATION_OPTIONS.map((option) => (
              <label
                className={`min-w-0 flex flex-col items-center justify-center px-2 py-2.5 rounded cursor-pointer transition-colors border ${
                  uploadKind === option.id
                    ? 'bg-primary/10 border-primary text-primary font-medium'
                    : 'bg-surface-container border-transparent text-on-surface hover:bg-surface-container-high'
                }`}
                key={option.id}
              >
                <input
                  checked={uploadKind === option.id}
                  className="sr-only"
                  name="res-type"
                  onChange={() => onUploadKindChange(option.id)}
                  type="radio"
                  value={option.id}
                />
                <Icon name={option.icon} size={20} />
                <span className="font-label-sm text-[11px] leading-tight text-center mt-1.5 break-words">
                  {option.label}
                </span>
              </label>
            ))}
          </div>
        </div>

        <div
          className="p-5 sm:p-6 rounded bg-surface-container-low border-2 border-dashed border-outline-variant flex flex-col items-center justify-center text-center cursor-pointer hover:bg-surface-container transition-all relative"
          onDragOver={(e) => e.preventDefault()}
          onDrop={onFileDrop}
        >
          <input
            accept=".pdf,.docx,.doc,.pptx,.ppt"
            className="absolute inset-0 opacity-0 cursor-pointer"
            onChange={onFileInput}
            type="file"
          />
          <div className="w-10 h-10 rounded-full bg-surface-container-lowest text-primary flex items-center justify-center mb-2 shadow-sm border border-outline-variant/20">
            <Icon name="upload" size={20} />
          </div>
          <p className="font-body-md text-body-md text-on-surface font-medium">
            Drop study document here, or{' '}
            <span className="text-primary underline">browse local files</span>
          </p>
          <span className="font-label-sm text-label-sm text-on-surface-variant mt-1">
            Selectable PDF, PPTX Presentations, DOCX Documents (Max 100 MB)
          </span>
          <span className="font-label-sm text-[11px] text-primary font-medium mt-1">
            ✦ Upload selectable digital text documents (PDF, DOCX, PPTX) for
            deterministic chunk anchoring.
          </span>
        </div>

        {uploadError && (
          <div
            className="p-3 bg-error-container text-on-error-container rounded text-body-sm font-body-sm flex items-center gap-2"
            role="alert"
          >
            <Icon name="alert" size={18} />
            <span>{uploadError}</span>
          </div>
        )}

        {stagedFile && (
          <div className="bg-surface-container-lowest rounded p-3.5 shadow-sm flex flex-col gap-2 border border-outline-variant/30">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="text-primary">
                  <Icon name="pdf" size={20} />
                </div>
                <div className="min-w-0">
                  <p className="font-body-sm text-body-sm font-medium text-on-surface truncate">
                    {stagedFile.name}
                  </p>
                  <span className="font-label-sm text-label-sm text-on-surface-variant">
                    {formatBytes(stagedFile.size)}
                  </span>
                </div>
              </div>
              <button
                aria-label="Remove staged file"
                className="text-on-surface-variant hover:text-error p-1"
                onClick={onRemoveStagedFile}
                type="button"
              >
                <Icon name="close" size={16} />
              </button>
            </div>
            {uploadProgress !== null && (
              <div className="w-full bg-surface-container rounded-full h-1.5 overflow-hidden">
                <div
                  className="bg-primary h-1.5 rounded-full transition-all duration-300"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            )}
          </div>
        )}

        <div className="p-3 bg-surface-container-low rounded flex items-start gap-2 font-body-sm text-body-sm text-on-surface-variant border border-outline-variant/20">
          <div className="text-secondary mt-0.5 shrink-0">
            <Icon name="shield" size={18} />
          </div>
          <p className="text-[12px] leading-relaxed">
            <strong className="text-on-surface">Local-First Guard:</strong>{' '}
            Uploading stores the file directly in the workspace. Parsing starts
            manually upon confirmation to prevent unneeded tokenization and
            background cost.
          </p>
        </div>
      </div>

      <div className="shrink-0 px-5 sm:px-6 py-3.5 sm:py-4 bg-surface-container-low flex items-center justify-between gap-3 border-t border-outline-variant/30">
        <span className="font-label-sm text-label-sm text-outline">
          SHA verification on commit
        </span>
        <div className="flex items-center gap-2.5">
          <button
            className="px-3.5 py-1.5 rounded bg-surface-container-lowest hover:bg-surface-container text-on-surface font-body-sm text-body-sm transition-all border border-outline-variant/30"
            onClick={onClose}
            type="button"
          >
            Cancel
          </button>
          <button
            className="px-4 py-1.5 rounded bg-primary text-on-primary font-body-sm text-body-sm font-medium shadow-sm hover:opacity-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            disabled={!stagedFile || uploadProgress !== null}
            onClick={onConfirmUpload}
            type="button"
          >
            {uploadProgress !== null ? 'Uploading…' : 'Confirm & Staging'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
