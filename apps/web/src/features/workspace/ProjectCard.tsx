import { Link } from 'react-router-dom';
import { Icon } from '../../app/components/ui';
import type { Project } from '../../types/domain';

export interface ProjectCardProps {
  isMenuOpen: boolean;
  onArchive: (project: Project) => void;
  onRename: (project: Project) => void;
  onToggleMenu: (projectId: string) => void;
  project: Project;
}

export function ProjectCard({
  isMenuOpen,
  onArchive,
  onRename,
  onToggleMenu,
  project,
}: ProjectCardProps) {
  const isArchived = Boolean(project.archived_at);
  const resourceCount = project.resource_count ?? project.pdf_count;
  const topicCount = project.topic_count;

  return (
    <article className="flex flex-col justify-between bg-surface-container-lowest rounded-xl p-5 shadow-sm hover:shadow-md transition-all duration-200 border border-outline-variant/30 group">
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          {isArchived ? (
            <span className="font-label-sm text-label-sm font-semibold tracking-wider px-2 py-0.5 rounded bg-surface-container-high text-on-surface-variant uppercase">
              ARCHIVED
            </span>
          ) : (
            <span className="font-label-sm text-label-sm font-semibold tracking-wider px-2 py-0.5 rounded bg-primary-fixed text-on-primary-fixed uppercase">
              COURSE
            </span>
          )}

          <div className="flex items-center gap-1">
            {!isArchived && (
              <>
                <button
                  aria-label={`Edit ${project.name}`}
                  className="p-1.5 rounded text-outline hover:text-on-surface hover:bg-surface-container transition-colors"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRename(project);
                  }}
                  title="Rename Course Project"
                  type="button"
                >
                  <Icon name="edit" size={16} />
                </button>
                <button
                  aria-label={`Delete ${project.name}`}
                  className="p-1.5 rounded text-outline hover:text-error hover:bg-error-container/20 transition-colors"
                  onClick={(e) => {
                    e.stopPropagation();
                    onArchive(project);
                  }}
                  title="Delete / Archive Project"
                  type="button"
                >
                  <Icon name="delete" size={16} />
                </button>
              </>
            )}

            <div className="relative">
              <button
                aria-expanded={isMenuOpen}
                aria-haspopup="menu"
                aria-label={`Options for ${project.name}`}
                className="p-1.5 rounded text-outline hover:text-on-surface hover:bg-surface-container transition-colors"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleMenu(project.id);
                }}
                type="button"
              >
                <Icon name="more_horiz" size={18} />
              </button>

              {isMenuOpen && (
                <div
                  className="absolute right-0 mt-1 w-44 bg-surface-container-lowest rounded-lg shadow-xl py-1 z-20 border border-outline-variant/30"
                  onClick={(e) => e.stopPropagation()}
                  role="menu"
                >
                  {!isArchived && (
                    <>
                      <button
                        className="w-full text-left px-3 py-1.5 font-label-sm text-label-sm text-on-surface-variant hover:bg-surface-container-high flex items-center gap-2 transition-colors"
                        onClick={() => onRename(project)}
                        role="menuitem"
                        type="button"
                      >
                        <Icon name="edit" size={14} />
                        <span>Rename Project</span>
                      </button>
                      <button
                        className="w-full text-left px-3 py-1.5 font-label-sm text-label-sm text-error hover:bg-error-container/20 flex items-center gap-2 transition-colors"
                        onClick={() => onArchive(project)}
                        role="menuitem"
                        type="button"
                      >
                        <Icon name="delete" size={14} />
                        <span>Delete Project</span>
                      </button>
                    </>
                  )}
                  <Link
                    className="w-full text-left px-3 py-1.5 font-label-sm text-label-sm text-on-surface-variant hover:bg-surface-container-high flex items-center gap-2 transition-colors"
                    role="menuitem"
                    to={`/app/projects/${project.id}/resources`}
                  >
                    <Icon name="file" size={14} />
                    <span>View Resources</span>
                  </Link>
                  <Link
                    className="w-full text-left px-3 py-1.5 font-label-sm text-label-sm text-on-surface-variant hover:bg-surface-container-high flex items-center gap-2 transition-colors"
                    role="menuitem"
                    to={`/app/projects/${project.id}/topics`}
                  >
                    <Icon name="tree" size={14} />
                    <span>Topic Map</span>
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <h2 className="font-headline-md text-headline-md text-on-surface tracking-tight group-hover:text-primary transition-colors">
            {project.name}
          </h2>
          <p className="font-body-md text-body-md text-on-surface-variant line-clamp-2">
            {project.description ||
              'Verified course environment with localized knowledge grounding.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-secondary-fixed/50 text-on-secondary-fixed-variant font-label-sm text-label-sm">
            <Icon name="pdf" size={13} />
            <span>
              {typeof resourceCount === 'number'
                ? `${resourceCount} Resources`
                : 'Grounded PDFs'}
            </span>
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-tertiary-fixed/60 text-on-tertiary-fixed font-label-sm text-label-sm">
            <Icon name="tree" size={13} />
            <span>
              {typeof topicCount === 'number'
                ? `${topicCount} Topics`
                : 'Curriculum Topics'}
            </span>
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-secondary-fixed text-on-secondary-fixed-variant font-label-sm text-label-sm font-semibold">
            <Icon name="verified" size={13} />
            <span>100% Grounded</span>
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between pt-4 mt-4 border-t border-outline-variant/20">
        <div className="flex items-center gap-1 font-label-sm text-label-sm text-outline">
          <span>
            {new Date(project.created_at).toLocaleDateString('en-US', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}
          </span>
        </div>
        <Link
          className="inline-flex items-center gap-1 font-label-md text-label-md font-semibold text-primary hover:text-primary/80 transition-colors"
          to={`/app/projects/${project.id}/resources`}
        >
          <span>Open Workspace</span>
          <Icon name="arrow" size={14} />
        </Link>
      </div>
    </article>
  );
}
