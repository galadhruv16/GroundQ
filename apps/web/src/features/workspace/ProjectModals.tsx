import type { FormEvent } from 'react';
import { Icon } from '../../app/components/ui';
import { Modal } from '../../components/ui/Modal';
import type { Project } from '../../types/domain';

export interface ProjectModalsProps {
  archiveError: string | null;
  archivingProject: Project | null;
  description: string;
  editName: string;
  editingProject: Project | null;
  isArchiving: boolean;
  isCreateOpen: boolean;
  isRenaming: boolean;
  isSaving: boolean;
  name: string;
  onArchiveConfirm: () => void;
  onCloseArchive: () => void;
  onCloseCreate: () => void;
  onCloseRename: () => void;
  onCreateSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onDescriptionChange: (value: string) => void;
  onEditNameChange: (value: string) => void;
  onNameChange: (value: string) => void;
  onRenameSubmit: (event: FormEvent<HTMLFormElement>) => void;
  renameError: string | null;
}

export function ProjectModals({
  archiveError,
  archivingProject,
  description,
  editName,
  editingProject,
  isArchiving,
  isCreateOpen,
  isRenaming,
  isSaving,
  name,
  onArchiveConfirm,
  onCloseArchive,
  onCloseCreate,
  onCloseRename,
  onCreateSubmit,
  onDescriptionChange,
  onEditNameChange,
  onNameChange,
  onRenameSubmit,
  renameError,
}: ProjectModalsProps) {
  return (
    <>
      <Modal
        ariaLabelledBy="create-project-modal-title"
        containerClassName="w-full max-w-lg"
        isOpen={isCreateOpen}
        onClose={onCloseCreate}
      >
        <div className="px-6 py-4 flex items-center justify-between border-b border-outline-variant/20">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary-fixed flex items-center justify-center text-primary">
              <Icon name="folder" size={18} />
            </div>
            <div>
              <h3
                className="font-headline-sm text-headline-sm text-on-surface"
                id="create-project-modal-title"
              >
                Create Course Project
              </h3>
              <p className="font-label-sm text-label-sm text-on-surface-variant">
                Initialize an isolated academic inference scope
              </p>
            </div>
          </div>
          <button
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-outline hover:text-on-surface hover:bg-surface-container transition-colors"
            onClick={onCloseCreate}
            type="button"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <form className="p-6 flex flex-col gap-4" onSubmit={onCreateSubmit}>
          <div className="flex flex-col gap-1">
            <label
              className="font-label-md text-label-md text-on-surface font-medium"
              htmlFor="course-title-input"
            >
              Course Name / Title
            </label>
            <input
              className="w-full bg-surface-container-low text-on-surface placeholder:text-outline font-body-sm text-body-sm px-3 py-2 rounded-lg border border-outline-variant/20 focus:outline-none focus:ring-2 focus:ring-primary/20"
              id="course-title-input"
              onChange={(e) => onNameChange(e.target.value)}
              placeholder="e.g., Distributed Systems: Consensus & Fault Tolerance"
              required
              type="text"
              value={name}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              className="font-label-md text-label-md text-on-surface font-medium flex items-center justify-between"
              htmlFor="course-desc-input"
            >
              <span>Description / Curriculum Scope</span>
              <span className="font-label-sm text-label-sm text-outline">
                Optional
              </span>
            </label>
            <textarea
              className="w-full bg-surface-container-low text-on-surface placeholder:text-outline font-body-sm text-body-sm px-3 py-2 rounded-lg border border-outline-variant/20 focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none"
              id="course-desc-input"
              onChange={(e) => onDescriptionChange(e.target.value)}
              placeholder="Specify semester notes, primary textbooks, and milestone examination requirements..."
              rows={3}
              value={description}
            />
          </div>

          <div className="flex flex-col gap-1 p-3 bg-surface-container-low rounded-lg border border-outline-variant/20">
            <div className="flex items-center justify-between">
              <span className="font-label-sm text-label-sm font-semibold text-on-surface uppercase tracking-wider">
                Grounding Pipeline
              </span>
              <span className="font-label-sm text-label-sm text-secondary font-medium flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-secondary" />
                Deterministic
              </span>
            </div>
            <div className="flex items-center justify-between text-on-surface-variant font-label-sm text-label-sm">
              <span>Engine: Local Ollama + Vector Index</span>
              <span className="font-mono text-outline">Isolated</span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              className="px-4 py-2 rounded-lg font-label-md text-label-md font-medium text-on-surface-variant hover:bg-surface-container transition-colors"
              onClick={onCloseCreate}
              type="button"
            >
              Cancel
            </button>
            <button
              className="flex items-center gap-2 bg-primary text-on-primary px-5 py-2 rounded-lg font-label-md text-label-md font-semibold shadow-sm hover:bg-primary/90 active:scale-[0.985] transition-all disabled:opacity-50"
              disabled={isSaving || !name.trim()}
              type="submit"
            >
              {isSaving ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-on-primary border-t-transparent rounded-full animate-spin" />
                  <span>Creating…</span>
                </>
              ) : (
                <span>Create Project</span>
              )}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        ariaLabelledBy="rename-project-modal-title"
        containerClassName="w-full max-w-md"
        isOpen={Boolean(editingProject)}
        onClose={onCloseRename}
      >
        <div className="px-6 py-4 flex items-center justify-between border-b border-outline-variant/20">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary-fixed flex items-center justify-center text-primary">
              <Icon name="edit" size={18} />
            </div>
            <div>
              <h3
                className="font-headline-sm text-headline-sm text-on-surface"
                id="rename-project-modal-title"
              >
                Rename Course Project
              </h3>
              <p className="font-label-sm text-label-sm text-on-surface-variant">
                Update course environment title
              </p>
            </div>
          </div>
          <button
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-outline hover:text-on-surface hover:bg-surface-container transition-colors"
            onClick={onCloseRename}
            type="button"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <form className="p-6 flex flex-col gap-4" onSubmit={onRenameSubmit}>
          {renameError && (
            <div
              className="p-3 rounded-lg bg-error-container text-on-error-container font-body-sm text-body-sm border border-error/20"
              role="alert"
            >
              {renameError}
            </div>
          )}

          <div className="flex flex-col gap-1">
            <label
              className="font-label-md text-label-md text-on-surface font-medium"
              htmlFor="rename-project-input"
            >
              Course Name / Title
            </label>
            <input
              autoFocus
              className="w-full bg-surface-container-low text-on-surface placeholder:text-outline font-body-sm text-body-sm px-3 py-2 rounded-lg border border-outline-variant/20 focus:outline-none focus:ring-2 focus:ring-primary/20"
              id="rename-project-input"
              maxLength={120}
              onChange={(e) => onEditNameChange(e.target.value)}
              placeholder="Course name"
              required
              type="text"
              value={editName}
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              className="px-4 py-2 rounded-lg font-label-md text-label-md font-medium text-on-surface-variant hover:bg-surface-container transition-colors"
              onClick={onCloseRename}
              type="button"
            >
              Cancel
            </button>
            <button
              className="flex items-center gap-2 bg-primary text-on-primary px-5 py-2 rounded-lg font-label-md text-label-md font-semibold shadow-sm hover:bg-primary/90 active:scale-[0.985] transition-all disabled:opacity-50"
              disabled={isRenaming || !editName.trim()}
              type="submit"
            >
              {isRenaming ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-on-primary border-t-transparent rounded-full animate-spin" />
                  <span>Saving…</span>
                </>
              ) : (
                <span>Save Changes</span>
              )}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        ariaLabelledBy="archive-project-modal-title"
        containerClassName="w-full max-w-md"
        isOpen={Boolean(archivingProject)}
        onClose={onCloseArchive}
      >
        <div className="px-6 py-4 flex items-center justify-between border-b border-outline-variant/20">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-error-container text-error flex items-center justify-center">
              <Icon name="delete" size={18} />
            </div>
            <div>
              <h3
                className="font-headline-sm text-headline-sm text-on-surface"
                id="archive-project-modal-title"
              >
                Archive Project
              </h3>
              <p className="font-label-sm text-label-sm text-on-surface-variant">
                Archive-first lifecycle retention
              </p>
            </div>
          </div>
          <button
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-outline hover:text-on-surface hover:bg-surface-container transition-colors"
            onClick={onCloseArchive}
            type="button"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <div className="p-6 flex flex-col gap-4">
          {archiveError && (
            <div
              className="p-3 rounded-lg bg-error-container text-on-error-container font-body-sm text-body-sm border border-error/20"
              role="alert"
            >
              {archiveError}
            </div>
          )}

          <div className="flex flex-col gap-2" id="archive-project-modal-desc">
            <p className="font-body-md text-body-md text-on-surface">
              Are you sure you want to delete and archive{' '}
              <span className="font-semibold text-primary">
                &quot;{archivingProject?.name}&quot;
              </span>
              ?
            </p>
            <div className="p-3 bg-surface-container-low rounded-lg border border-outline-variant/20 flex flex-col gap-1 text-on-surface-variant font-body-sm text-body-sm">
              <div className="flex items-center gap-1.5 font-medium text-on-surface">
                <Icon name="archive" size={15} />
                <span>Safe Archive Guarantee</span>
              </div>
              <p>
                This project will disappear from your Active Projects list and
                move to the Archived view. All uploaded syllabus documents,
                extracted curriculum topics, and question generation history
                remain securely preserved in the database. Data is not
                permanently erased.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              className="px-4 py-2 rounded-lg font-label-md text-label-md font-medium text-on-surface-variant hover:bg-surface-container transition-colors"
              onClick={onCloseArchive}
              type="button"
            >
              Cancel
            </button>
            <button
              className="flex items-center gap-2 bg-error text-on-error px-5 py-2 rounded-lg font-label-md text-label-md font-semibold shadow-sm hover:bg-error/90 active:scale-[0.985] transition-all disabled:opacity-50"
              disabled={isArchiving}
              onClick={onArchiveConfirm}
              type="button"
            >
              {isArchiving ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-on-error border-t-transparent rounded-full animate-spin" />
                  <span>Archiving…</span>
                </>
              ) : (
                <span>Archive Project</span>
              )}
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
