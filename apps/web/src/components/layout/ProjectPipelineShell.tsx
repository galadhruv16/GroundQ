import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { WorkspaceHeader } from './WorkspaceHeader';

export type PipelineStepId =
  'resources' | 'topics' | 'generation' | 'questions' | 'export' | 'practice';

export interface ProjectPipelineShellProps {
  activeStep: PipelineStepId;
  breadcrumbRootLabel?: string;
  children?: ReactNode;
  headerCenter?: ReactNode;
  headerRight?: ReactNode;
  lockViewportHeight?: boolean;
  numberStyle?: 'dot' | 'inline' | 'padded';
  projectId: string;
  projectName?: string;
  showSignOut?: boolean;
  stepLabels?: Partial<Record<PipelineStepId, string>>;
  subHeaderRight?: ReactNode;
}

const DEFAULT_STEP_CONFIG: Array<{
  dotPrefix: string;
  id: PipelineStepId;
  label: string;
  paddedPrefix: string;
  path: string;
}> = [
  {
    dotPrefix: '1.',
    id: 'resources',
    label: 'Resources',
    paddedPrefix: '01',
    path: 'resources',
  },
  {
    dotPrefix: '2.',
    id: 'topics',
    label: 'Topics',
    paddedPrefix: '02',
    path: 'topics',
  },
  {
    dotPrefix: '3.',
    id: 'generation',
    label: 'Generation',
    paddedPrefix: '03',
    path: 'generation',
  },
  {
    dotPrefix: '4.',
    id: 'questions',
    label: 'Question Bank',
    paddedPrefix: '04',
    path: 'questions',
  },
  {
    dotPrefix: '5.',
    id: 'export',
    label: 'Export Studio',
    paddedPrefix: '05',
    path: 'export',
  },
  {
    dotPrefix: '6.',
    id: 'practice',
    label: 'Practice Studio',
    paddedPrefix: '06',
    path: 'practice',
  },
];

/**
 * Canonical 6-step project navigation shell unifying top header, breadcrumbs,
 * and workflow pipeline tabs across all project pages.
 */
export function ProjectPipelineShell({
  activeStep,
  breadcrumbRootLabel = 'Workspaces',
  children,
  headerCenter,
  headerRight,
  lockViewportHeight = false,
  numberStyle = 'padded',
  projectId,
  projectName,
  showSignOut = true,
  stepLabels,
  subHeaderRight,
}: ProjectPipelineShellProps) {
  const breadcrumb = (
    <>
      <Link
        className="hover:text-primary transition-colors font-medium whitespace-nowrap"
        to="/app"
      >
        {breadcrumbRootLabel}
      </Link>
      {projectName && (
        <>
          <span className="text-outline-variant">/</span>
          <span className="text-on-surface font-semibold truncate max-w-[260px]">
            {projectName}
          </span>
        </>
      )}
    </>
  );

  return (
    <div
      className={
        lockViewportHeight
          ? 'h-dvh overflow-hidden bg-surface text-on-surface flex flex-col'
          : 'min-h-screen bg-surface text-on-surface flex flex-col'
      }
    >
      <WorkspaceHeader
        breadcrumb={breadcrumb}
        centerSlot={headerCenter}
        rightSlot={headerRight}
        showSignOut={showSignOut}
      />

      <nav
        aria-label="Project pipeline navigation"
        className="shrink-0 bg-surface-container-low border-b border-outline-variant/40 px-4 sm:px-6 print:hidden"
      >
        <div className="max-w-[1600px] mx-auto flex items-center justify-between gap-4 overflow-x-auto">
          <div className="flex items-center gap-1 py-1.5">
            {DEFAULT_STEP_CONFIG.map((step) => {
              const isActive = step.id === activeStep;
              const label = stepLabels?.[step.id] ?? step.label;
              const to = `/app/projects/${projectId}/${step.path}`;

              return (
                <Link
                  key={step.id}
                  aria-current={isActive ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                    isActive
                      ? 'bg-primary-container/70 text-primary font-semibold'
                      : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                  }`}
                  to={to}
                >
                  {numberStyle === 'padded' ? (
                    <>
                      <span
                        className={`font-mono text-[10px] ${
                          isActive ? 'text-primary' : 'text-outline'
                        }`}
                      >
                        {step.paddedPrefix}
                      </span>
                      <span>{label}</span>
                    </>
                  ) : numberStyle === 'dot' ? (
                    <span>{`${step.dotPrefix} ${label}`}</span>
                  ) : (
                    <span>{`${step.paddedPrefix} ${label}`}</span>
                  )}
                </Link>
              );
            })}
          </div>
          {subHeaderRight && (
            <div className="shrink-0 flex items-center gap-2 py-1">
              {subHeaderRight}
            </div>
          )}
        </div>
      </nav>

      {children}
    </div>
  );
}
