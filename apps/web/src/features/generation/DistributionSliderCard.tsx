export interface DistributionSliderCardProps {
  accent?: boolean;
  allocatedCount: number;
  description: string;
  make100Label: string;
  onItemCountChange: (count: number) => void;
  onMake100: () => void;
  onSliderChange: (pct: number) => void;
  percentage: number;
  title: string;
  totalQuestions: number;
}

/**
 * Reusable distribution slider card with exact largest-remainder allocated item count,
 * percentage slider, and 100% shortcut button.
 */
export function DistributionSliderCard({
  accent = false,
  allocatedCount,
  description,
  make100Label,
  onItemCountChange,
  onMake100,
  onSliderChange,
  percentage,
  title,
  totalQuestions,
}: DistributionSliderCardProps) {
  return (
    <div
      className={`p-3.5 rounded bg-surface-container-low flex flex-col gap-2 transition-all ${
        percentage > 0
          ? accent
            ? 'ring-1 ring-primary/40 bg-primary/[0.02]'
            : 'ring-1 ring-primary/30'
          : 'opacity-60 ring-1 ring-outline/10'
      }`}
    >
      <div className="flex justify-between items-center">
        <div>
          <span
            className={`font-body-sm text-body-sm font-semibold ${
              accent ? 'text-primary' : 'text-on-surface'
            }`}
          >
            {title}
          </span>
          <p className="font-label-sm text-[11px] text-on-surface-variant">
            {description}
          </p>
        </div>
        <span
          className={`px-2 py-0.5 rounded font-bold text-sm ${
            accent
              ? 'bg-primary text-on-primary'
              : 'bg-surface-container-highest text-on-surface'
          }`}
        >
          {percentage}%
        </span>
      </div>

      <div className="flex items-center justify-between gap-2 pt-1 font-label-sm text-xs">
        <span className="text-on-surface-variant font-medium">
          Allocated Questions:
        </span>
        <div className="flex items-center gap-1.5">
          <input
            aria-label={`Allocated questions for ${title}`}
            className="w-14 px-2 py-1 text-center font-bold text-xs rounded bg-surface-container-highest border border-outline/20 text-on-surface focus:outline-none focus:ring-1 focus:ring-primary"
            max={totalQuestions}
            min={0}
            onChange={(e) => onItemCountChange(Number(e.target.value))}
            type="number"
            value={allocatedCount}
          />
          <span className="text-on-surface-variant text-[11px]">
            / {totalQuestions}
          </span>
        </div>
      </div>

      <input
        aria-label={`${title} percentage`}
        className="w-full accent-primary cursor-pointer h-1.5 bg-surface-container rounded"
        max={100}
        min={0}
        onChange={(e) => onSliderChange(Number(e.target.value))}
        type="range"
        value={percentage}
      />

      <button
        className="text-[11px] text-primary hover:underline font-semibold text-right transition-colors"
        onClick={onMake100}
        type="button"
      >
        {make100Label}
      </button>
    </div>
  );
}
