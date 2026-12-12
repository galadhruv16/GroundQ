import { DistributionSliderCard } from './DistributionSliderCard';
import { AVAILABLE_STYLES } from './useGenerationStudio';

export interface DifficultyAndFormatSectionProps {
  difficultyItemCounts: Record<'easy' | 'hard' | 'medium', number>;
  difficultyWeights: { easy: number; hard: number; medium: number };
  onDifficultyItemCountChange: (
    key: 'easy' | 'hard' | 'medium',
    items: number,
  ) => void;
  onDifficultySliderChange: (
    key: 'easy' | 'hard' | 'medium',
    value: number,
  ) => void;
  onSetDifficultyWeights: (next: {
    easy: number;
    hard: number;
    medium: number;
  }) => void;
  onSetTypeWeights: (next: Record<string, number>) => void;
  onToggleStyle: (styleId: string) => void;
  onTypeItemCountChange: (key: string, items: number) => void;
  onTypeSliderChange: (key: string, value: number) => void;
  questionCount: number;
  stylesWeights: Record<string, number>;
  typeItemCounts: Record<'long_answer' | 'mcq' | 'short_answer', number>;
  typeWeights: Record<string, number>;
}

export function DifficultyAndFormatSection({
  difficultyItemCounts,
  difficultyWeights,
  onDifficultyItemCountChange,
  onDifficultySliderChange,
  onSetDifficultyWeights,
  onSetTypeWeights,
  onToggleStyle,
  onTypeItemCountChange,
  onTypeSliderChange,
  questionCount,
  stylesWeights,
  typeItemCounts,
  typeWeights,
}: DifficultyAndFormatSectionProps) {
  const activeFormatsCount = Object.entries(typeWeights).filter(
    ([, w]) => typeof w === 'number' && w > 0,
  ).length;

  return (
    <section className="p-5 rounded bg-surface-container-lowest shadow-sm flex flex-col gap-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 bg-surface-container-low p-3 rounded">
        <div>
          <span className="font-label-sm text-label-sm text-primary font-bold uppercase tracking-wider">
            Vector Matrix 03
          </span>
          <h2 className="font-headline-md text-headline-md text-on-surface">
            3. Difficulty &amp; Question Formats
          </h2>
        </div>
        <div className="flex items-center gap-1.5 px-3 py-1 rounded bg-surface-container-highest text-on-surface-variant font-label-sm text-label-sm font-semibold">
          <span>{activeFormatsCount} Formats Active</span>
        </div>
      </div>

      {/* 3A: Difficulty Calibration */}
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
          <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider font-semibold">
            Difficulty Calibration:
          </span>
          <span className="text-xs font-semibold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600">
            Total:{' '}
            {difficultyWeights.easy +
              difficultyWeights.medium +
              difficultyWeights.hard}
            % · {questionCount} Items
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap font-label-sm text-label-sm">
          <span className="text-on-surface-variant text-xs font-semibold mr-1">
            Presets:
          </span>
          {[
            {
              active: difficultyWeights.hard === 100,
              label: 'All Hard (100%)',
              val: { easy: 0, hard: 100, medium: 0 },
            },
            {
              active: difficultyWeights.medium === 100,
              label: 'All Medium (100%)',
              val: { easy: 0, hard: 0, medium: 100 },
            },
            {
              active: difficultyWeights.easy === 100,
              label: 'All Easy (100%)',
              val: { easy: 100, hard: 0, medium: 0 },
            },
            {
              active: false,
              label: 'Hard-Heavy (10/30/60)',
              val: { easy: 10, hard: 60, medium: 30 },
            },
            {
              active: false,
              label: 'Balanced (20/50/30)',
              val: { easy: 20, hard: 30, medium: 50 },
            },
            {
              active: false,
              label: 'Even Split (33/34/33)',
              val: { easy: 33, hard: 34, medium: 33 },
            },
          ].map((preset) => (
            <button
              className={`px-2.5 py-1 rounded text-xs font-medium transition-all ${
                preset.active
                  ? 'bg-primary text-on-primary font-bold shadow-sm'
                  : 'bg-surface-container hover:bg-surface-container-high text-on-surface'
              }`}
              key={preset.label}
              onClick={() => onSetDifficultyWeights(preset.val)}
              type="button"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
          <DistributionSliderCard
            allocatedCount={difficultyItemCounts.easy}
            description="Direct foundational recall"
            make100Label="Make 100% Easy"
            onItemCountChange={(c) => onDifficultyItemCountChange('easy', c)}
            onMake100={() =>
              onSetDifficultyWeights({ easy: 100, hard: 0, medium: 0 })
            }
            onSliderChange={(v) => onDifficultySliderChange('easy', v)}
            percentage={difficultyWeights.easy}
            title="Easy"
            totalQuestions={questionCount}
          />
          <DistributionSliderCard
            allocatedCount={difficultyItemCounts.medium}
            description="Standard multi-step reasoning"
            make100Label="Make 100% Medium"
            onItemCountChange={(c) => onDifficultyItemCountChange('medium', c)}
            onMake100={() =>
              onSetDifficultyWeights({ easy: 0, hard: 0, medium: 100 })
            }
            onSliderChange={(v) => onDifficultySliderChange('medium', v)}
            percentage={difficultyWeights.medium}
            title="Medium"
            totalQuestions={questionCount}
          />
          <DistributionSliderCard
            accent
            allocatedCount={difficultyItemCounts.hard}
            description="Synthesis, proofs & edge cases"
            make100Label="Make 100% Hard"
            onItemCountChange={(c) => onDifficultyItemCountChange('hard', c)}
            onMake100={() =>
              onSetDifficultyWeights({ easy: 0, hard: 100, medium: 0 })
            }
            onSliderChange={(v) => onDifficultySliderChange('hard', v)}
            percentage={difficultyWeights.hard}
            title="Hard (Advanced)"
            totalQuestions={questionCount}
          />
        </div>
      </div>

      {/* 3B: Question Format Distribution */}
      <div className="flex flex-col gap-2.5 pt-2 border-t border-outline-variant/20">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
          <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider font-semibold">
            Format Distribution:
          </span>
          <span className="text-xs font-semibold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600">
            Total:{' '}
            {(typeWeights.mcq ?? 0) +
              (typeWeights.short_answer ?? 0) +
              (typeWeights.long_answer ?? 0)}
            % · {questionCount} Items
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap font-label-sm text-label-sm">
          <span className="text-on-surface-variant text-xs font-semibold mr-1">
            Presets:
          </span>
          {[
            {
              active: typeWeights.mcq === 100,
              label: '100% MCQ',
              val: { long_answer: 0, mcq: 100, short_answer: 0 },
            },
            {
              active: typeWeights.short_answer === 100,
              label: '100% Short Answer',
              val: { long_answer: 0, mcq: 0, short_answer: 100 },
            },
            {
              active: typeWeights.long_answer === 100,
              label: '100% Long Scenario',
              val: { long_answer: 100, mcq: 0, short_answer: 0 },
            },
            {
              active: false,
              label: '50/50 MCQ & Short',
              val: { long_answer: 0, mcq: 50, short_answer: 50 },
            },
            {
              active: false,
              label: '50/50 MCQ & Long',
              val: { long_answer: 50, mcq: 50, short_answer: 0 },
            },
            {
              active: false,
              label: 'Default Mix (50/30/20)',
              val: { long_answer: 20, mcq: 50, short_answer: 30 },
            },
          ].map((preset) => (
            <button
              className={`px-2.5 py-1 rounded text-xs font-medium transition-all ${
                preset.active
                  ? 'bg-primary text-on-primary font-bold shadow-sm'
                  : 'bg-surface-container hover:bg-surface-container-high text-on-surface'
              }`}
              key={preset.label}
              onClick={() => onSetTypeWeights(preset.val)}
              type="button"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
          <DistributionSliderCard
            accent
            allocatedCount={typeItemCounts.mcq}
            description="4-distractor rationale synthesis"
            make100Label="Make 100% MCQ"
            onItemCountChange={(c) => onTypeItemCountChange('mcq', c)}
            onMake100={() =>
              onSetTypeWeights({ long_answer: 0, mcq: 100, short_answer: 0 })
            }
            onSliderChange={(v) => onTypeSliderChange('mcq', v)}
            percentage={typeWeights.mcq ?? 0}
            title="Multiple Choice (MCQ)"
            totalQuestions={questionCount}
          />
          <DistributionSliderCard
            allocatedCount={typeItemCounts.short_answer}
            description="Rubric-grounded criteria key"
            make100Label="Make 100% Short Answer"
            onItemCountChange={(c) => onTypeItemCountChange('short_answer', c)}
            onMake100={() =>
              onSetTypeWeights({ long_answer: 0, mcq: 0, short_answer: 100 })
            }
            onSliderChange={(v) => onTypeSliderChange('short_answer', v)}
            percentage={typeWeights.short_answer ?? 0}
            title="Short Answer / Proofs"
            totalQuestions={questionCount}
          />
          <DistributionSliderCard
            allocatedCount={typeItemCounts.long_answer}
            description="Architecture failure injection"
            make100Label="Make 100% Long Scenario"
            onItemCountChange={(c) => onTypeItemCountChange('long_answer', c)}
            onMake100={() =>
              onSetTypeWeights({ long_answer: 100, mcq: 0, short_answer: 0 })
            }
            onSliderChange={(v) => onTypeSliderChange('long_answer', v)}
            percentage={typeWeights.long_answer ?? 0}
            title="Long Scenario Analysis"
            totalQuestions={questionCount}
          />
        </div>
      </div>

      {/* 3C: Style Constraints */}
      <div className="flex flex-col gap-2 pt-2 border-t border-outline-variant/20">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
          <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider font-semibold">
            Style Constraints:
          </span>
          <span className="text-xs text-on-surface-variant">
            Click to toggle on/off. Active styles share equal weight.
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap font-label-sm text-label-sm">
          {AVAILABLE_STYLES.map((style) => {
            const isActive = (stylesWeights[style.id] || 0) > 0;
            const weight = stylesWeights[style.id] || 0;
            return (
              <button
                className={`px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm ${
                  isActive
                    ? 'bg-primary text-on-primary ring-1 ring-primary'
                    : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high border border-outline-variant/30 hover:text-on-surface'
                }`}
                key={style.id}
                onClick={() => onToggleStyle(style.id)}
                title={style.description}
                type="button"
              >
                <span className="font-bold">{isActive ? '✓' : '+'}</span>
                <span>{style.label}</span>
                {isActive && (
                  <span className="px-1.5 py-0.5 rounded bg-on-primary/20 text-[11px]">
                    {weight}%
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
