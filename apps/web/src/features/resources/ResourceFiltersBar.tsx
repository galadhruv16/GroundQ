import { useId } from 'react';
import { Icon } from '../../app/components/ui';
import { formatBytes } from './useProjectResources';

export interface ResourceFiltersBarProps {
  filteredCount: number;
  onSearchChange: (val: string) => void;
  onStatusFilterChange: (val: string) => void;
  onTypeFilterChange: (val: string) => void;
  searchTerm: string;
  statusFilter: string;
  totalBytes: number;
  totalCount: number;
  typeFilter: string;
}

export function ResourceFiltersBar({
  filteredCount,
  onSearchChange,
  onStatusFilterChange,
  onTypeFilterChange,
  searchTerm,
  statusFilter,
  totalBytes,
  totalCount,
  typeFilter,
}: ResourceFiltersBarProps) {
  const searchInputId = useId();
  const typeSelectId = useId();
  const statusSelectId = useId();

  return (
    <div className="w-full bg-surface-container-lowest rounded p-3.5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3 border border-outline-variant/30">
      <div className="relative flex-1 max-w-md">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant">
          <Icon name="search" size={16} />
        </span>
        <input
          className="w-full pl-9 pr-10 py-1.5 bg-surface text-on-surface placeholder:text-outline rounded text-body-sm font-body-sm focus:outline-none focus:ring-1 focus:ring-primary border border-outline-variant/40"
          id={searchInputId}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Filter by document name or SHA hash..."
          type="text"
          value={searchTerm}
        />
        <label className="sr-only" htmlFor={searchInputId}>
          Filter by document name or SHA hash
        </label>
        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 font-label-sm text-label-sm text-on-surface-variant bg-surface-container px-1 py-0.5 rounded">
          /
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 bg-surface rounded p-0.5 border border-outline-variant/40">
          <label
            className="font-label-sm text-label-sm text-on-surface-variant px-2"
            htmlFor={typeSelectId}
          >
            Type:
          </label>
          <select
            className="bg-transparent text-on-surface font-body-sm text-body-sm py-1 pr-6 pl-1 focus:outline-none cursor-pointer"
            id={typeSelectId}
            onChange={(e) => onTypeFilterChange(e.target.value)}
            value={typeFilter}
          >
            <option value="all">All Types</option>
            <option value="STUDY_MATERIAL">Study Material</option>
            <option value="PRESENTATION">Presentation (Slides)</option>
            <option value="PYQ">PYQ (Exams)</option>
            <option value="SYLLABUS">Syllabus</option>
            <option value="OTHER">Reference</option>
          </select>
        </div>

        <div className="flex items-center gap-1 bg-surface rounded p-0.5 border border-outline-variant/40">
          <label
            className="font-label-sm text-label-sm text-on-surface-variant px-2"
            htmlFor={statusSelectId}
          >
            Status:
          </label>
          <select
            className="bg-transparent text-on-surface font-body-sm text-body-sm py-1 pr-6 pl-1 focus:outline-none cursor-pointer"
            id={statusSelectId}
            onChange={(e) => onStatusFilterChange(e.target.value)}
            value={statusFilter}
          >
            <option value="all">All States</option>
            <option value="READY">Ready</option>
            <option value="PROCESSING">Processing</option>
            <option value="READY_TO_PROCESS">Ready to process</option>
            <option value="FAILED">Failed</option>
          </select>
        </div>

        <div className="h-5 w-px bg-surface-variant hidden sm:block" />
        <span className="font-label-sm text-label-sm text-on-surface-variant ml-1">
          Showing <strong>{filteredCount}</strong> of {totalCount} resources (
          {formatBytes(totalBytes)})
        </span>
      </div>
    </div>
  );
}
