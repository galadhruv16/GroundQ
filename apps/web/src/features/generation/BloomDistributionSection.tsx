import { Icon } from '../../app/components/ui';
import { BLOOM_LEVELS } from '../../lib/domain-meta';

export interface BloomDistributionSectionProps {
  bloomDistribution: Record<string, number>;
  onApplyPreset: (next: Record<string, number>) => void;
  onBloomChange: (slug: string, value: number) => void;
}

export function BloomDistributionSection({
  bloomDistribution,
  onApplyPreset,
  onBloomChange,
}: BloomDistributionSectionProps) {
  const total = Object.values(bloomDistribution).reduce((a, b) => a + b, 0);

  return (
    <section className="p-5 rounded bg-surface-container-lowest shadow-sm flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 bg-surface-container-low p-3 rounded">
        <div>
          <span className="font-label-sm text-label-sm text-primary font-bold uppercase tracking-wider">
            Vector Matrix 02
          </span>
          <h2 className="font-headline-md text-headline-md text-on-surface">
            2. Pedagogical Depth (Bloom&apos;s Taxonomy)
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 px-3 py-1 rounded bg-emerald-500/10 text-emerald-600 font-label-sm text-label-sm font-semibold">
            <span>Total: {total}%</span>
          </span>
          <div className="flex items-center gap-1.5 px-3 py-1 rounded bg-primary/10 text-primary font-label-sm text-label-sm font-semibold">
            <Icon name="sliders" size={14} />
            <span>Cognitive Span: L1–L6</span>
          </div>
        </div>
      </div>
      <p className="font-body-sm text-body-sm text-on-surface-variant -mt-1">
        Calibrate cognitive complexity. Higher tiers require synthetic scenario
        setups and multi-hop grounding deductions. Sliders automatically
        auto-balance across remaining tiers to preserve a strict 100% total.
      </p>

      <div className="flex items-center gap-1.5 flex-wrap font-label-sm text-label-sm pb-1">
        <span className="text-on-surface-variant text-xs font-semibold mr-1">
          Quick Presets:
        </span>
        {[
          {
            label: '100% Analyze (Core)',
            values: {
              analyze: 100,
              apply: 0,
              create: 0,
              evaluate: 0,
              remember: 0,
              understand: 0,
            },
          },
          {
            label: 'High-Order (L4–L6)',
            values: {
              analyze: 40,
              apply: 0,
              create: 25,
              evaluate: 35,
              remember: 0,
              understand: 0,
            },
          },
          {
            label: 'Balanced (L1–L6)',
            values: {
              analyze: 30,
              apply: 25,
              create: 5,
              evaluate: 15,
              remember: 10,
              understand: 15,
            },
          },
          {
            label: 'Foundational (L1–L3)',
            values: {
              analyze: 0,
              apply: 30,
              create: 0,
              evaluate: 0,
              remember: 35,
              understand: 35,
            },
          },
        ].map((preset) => (
          <button
            className="px-2.5 py-1 rounded bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-medium transition-all"
            key={preset.label}
            onClick={() => onApplyPreset(preset.values)}
            type="button"
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
        {BLOOM_LEVELS.map((tier) => {
          const val = bloomDistribution[tier.slug] ?? 0;
          const isAnalyze = tier.slug === 'analyze';
          return (
            <div
              className={`p-3 rounded bg-surface-container-low flex flex-col gap-1.5 transition-all ${
                val > 0
                  ? isAnalyze
                    ? 'ring-1 ring-primary/40 bg-primary/[0.02]'
                    : 'ring-1 ring-outline/20'
                  : 'opacity-60'
              }`}
              key={tier.slug}
            >
              <div className="flex justify-between items-center font-label-sm text-label-sm">
                <span
                  className={
                    isAnalyze
                      ? 'text-primary font-bold'
                      : 'text-on-surface font-semibold'
                  }
                >
                  {tier.studioLabel}
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded font-bold ${
                    isAnalyze
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container-highest text-on-surface'
                  }`}
                >
                  {val}%
                </span>
              </div>
              <p className="font-body-sm text-body-sm text-on-surface-variant text-[12px] leading-tight">
                {tier.description}
              </p>
              <input
                aria-label={`${tier.studioLabel} percentage`}
                className="w-full accent-primary cursor-pointer h-1.5 bg-surface-container rounded"
                max={100}
                min={0}
                onChange={(e) =>
                  onBloomChange(tier.slug, Number(e.target.value))
                }
                type="range"
                value={val}
              />
            </div>
          );
        })}
      </div>
    </section>
  );
}
