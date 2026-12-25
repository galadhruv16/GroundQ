import type { Preset, PyqAnalysisPattern } from '@groundq/contracts';
import { Icon } from '../../app/components/ui';

export interface PresetArchetypeGridProps {
  activePresetName: string;
  onApplyPyqPattern: (pattern: PyqAnalysisPattern) => void;
  onArchivePreset: (presetId: string) => void;
  onLoadCustomPreset: (preset: Preset) => void;
  onSelectPreset: (name: string) => void;
  presets: Preset[];
  pyqPatterns: PyqAnalysisPattern[];
  selectedPyqPattern: PyqAnalysisPattern | null;
}

export function PresetArchetypeGrid({
  activePresetName,
  onApplyPyqPattern,
  onArchivePreset,
  onLoadCustomPreset,
  onSelectPreset,
  presets,
  pyqPatterns,
  selectedPyqPattern,
}: PresetArchetypeGridProps) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="font-headline-sm text-headline-sm text-on-surface tracking-tight">
          Curricular Blueprint Archetypes
        </h2>
        <span className="font-label-sm text-label-sm text-on-surface-variant">
          Presets calibrate generation invariants
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {[
          {
            badges: [
              '15 Questions',
              'MCQ 50% · SA 30% · Long 20%',
              'Bloom L3–L5',
            ],
            desc: 'Comprehensive mid-semester syllabus coverage across standard assessment modalities.',
            name: 'Balanced Exam Prep',
          },
          {
            badges: ['10 Questions', 'Scenario & Proof', 'Bloom L4–L6'],
            desc: 'Heavy focus on scenario reasoning, edge cases, invariants, and evaluation proofs.',
            name: 'High-Order Analytical',
          },
          {
            badges: ['20 Questions', 'MCQ 80% · SA 20%', 'Bloom L1–L3'],
            desc: 'Syntax tracing, terminology definitions, and conceptual workflow identification.',
            name: 'Foundational Recall',
          },
          {
            badges: ['Configurable Output', 'Manual Override'],
            desc: 'Unlocked fine-grained slider manual controls across all distribution vectors.',
            name: 'Custom Blueprint',
          },
        ].map((card) => {
          const isActive = activePresetName === card.name;
          return (
            <button
              className={`text-left p-4 rounded bg-surface-container-lowest flex flex-col justify-between gap-3 transition-all ${
                isActive
                  ? 'shadow-md ring-2 ring-primary'
                  : 'shadow-sm hover:shadow-md'
              }`}
              key={card.name}
              onClick={() => onSelectPreset(card.name)}
              type="button"
            >
              <div>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`font-headline-sm text-headline-sm font-bold ${
                      isActive ? 'text-primary' : 'text-on-surface'
                    }`}
                  >
                    {card.name}
                  </span>
                  {isActive && (
                    <span className="text-primary font-bold">✓</span>
                  )}
                </div>
                <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
                  {card.desc}
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap font-label-sm text-label-sm">
                {card.badges.map((badge) => (
                  <span
                    className="px-1.5 py-0.5 rounded bg-surface-container text-on-surface"
                    key={badge}
                  >
                    {badge}
                  </span>
                ))}
              </div>
            </button>
          );
        })}

        <button
          className={`text-left p-4 rounded bg-surface-container-lowest flex flex-col justify-between gap-3 transition-all md:col-span-2 ${
            activePresetName === 'PYQ Blueprint Synthesis'
              ? 'shadow-md ring-2 ring-purple-600 bg-purple-500/5'
              : 'shadow-sm hover:shadow-md'
          }`}
          onClick={() => onSelectPreset('PYQ Blueprint Synthesis')}
          type="button"
        >
          <div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className={`font-headline-sm text-headline-sm font-bold flex items-center gap-2 ${
                  activePresetName === 'PYQ Blueprint Synthesis'
                    ? 'text-purple-600'
                    : 'text-on-surface'
                }`}
              >
                <span>PYQ Blueprint Synthesis</span>
                <span className="px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-700 font-label-sm text-label-sm font-semibold">
                  EXAM CALIBRATED
                </span>
              </span>
              {activePresetName === 'PYQ Blueprint Synthesis' && (
                <span className="text-purple-600 font-bold">✓</span>
              )}
            </div>
            <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
              Calibrate assessment parameters strictly to real-world past year
              exam blueprints while generating fresh questions grounded in
              current study material.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap font-label-sm text-label-sm">
            <span className="px-2 py-0.5 rounded bg-purple-500/10 text-purple-700 font-medium">
              {selectedPyqPattern
                ? `${selectedPyqPattern.resource_name} (${selectedPyqPattern.total_detected_questions} Qs · ${selectedPyqPattern.detected_marks_total}M)`
                : pyqPatterns.length > 0
                  ? `${pyqPatterns.length} PYQ Blueprint${pyqPatterns.length > 1 ? 's' : ''} Available`
                  : 'Past Year Blueprint'}
            </span>
            <span className="px-2 py-0.5 rounded bg-surface-container text-on-surface">
              Bloom{' '}
              {selectedPyqPattern
                ? `L1(${selectedPyqPattern.bloom_distribution.remember}%)–L6(${selectedPyqPattern.bloom_distribution.create}%)`
                : 'L1–L6 Calibrated'}
            </span>
            <span className="px-2 py-0.5 rounded bg-surface-container text-on-surface">
              MCQ{' '}
              {selectedPyqPattern
                ? selectedPyqPattern.format_distribution.mcq
                : 45}
              % · SA{' '}
              {selectedPyqPattern
                ? selectedPyqPattern.format_distribution.short_answer
                : 30}
              % · Long{' '}
              {selectedPyqPattern
                ? selectedPyqPattern.format_distribution.long_answer
                : 25}
              %
            </span>
          </div>
        </button>

        {presets
          .filter((p) => !p.is_system)
          .map((customPreset) => (
            <div
              className={`rounded bg-surface-container-lowest flex items-start justify-between gap-2 p-4 transition-all ${
                activePresetName === customPreset.name
                  ? 'shadow-md ring-2 ring-primary'
                  : 'shadow-sm hover:shadow-md'
              }`}
              key={customPreset.id}
            >
              <button
                className="text-left flex-1 min-w-0"
                onClick={() => onLoadCustomPreset(customPreset)}
                type="button"
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className={`font-headline-sm text-headline-sm font-bold truncate ${
                      activePresetName === customPreset.name
                        ? 'text-primary'
                        : 'text-on-surface'
                    }`}
                  >
                    {customPreset.name}
                  </span>
                </div>
                <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
                  {customPreset.description || 'User-defined blueprint preset'}
                </p>
              </button>
              <button
                aria-label={`Archive preset ${customPreset.name}`}
                className="p-1.5 rounded text-on-surface-variant hover:text-error hover:bg-surface-container transition-colors shrink-0"
                onClick={() => onArchivePreset(customPreset.id)}
                title="Archive Preset"
                type="button"
              >
                <Icon name="archive" size={16} />
              </button>
            </div>
          ))}
      </div>

      {activePresetName === 'PYQ Blueprint Synthesis' && (
        <div className="p-4 rounded-xl bg-purple-500/5 border border-purple-500/25 flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-purple-500/10 text-purple-600 flex items-center justify-center shrink-0 border border-purple-500/20">
                <Icon name="chart" size={18} />
              </div>
              <div>
                <span className="font-headline-sm text-headline-sm font-semibold text-on-surface block">
                  Active Exam Blueprint:{' '}
                  {selectedPyqPattern?.resource_name ?? 'Past Year Exam Paper'}
                </span>
                <span className="font-label-sm text-label-sm text-purple-700">
                  {selectedPyqPattern
                    ? `${selectedPyqPattern.total_detected_questions} Detected Questions · ${selectedPyqPattern.detected_marks_total} Total Marks`
                    : 'Default Past Year Blueprint'}
                </span>
              </div>
            </div>

            {pyqPatterns.length > 1 && (
              <div className="flex items-center gap-2">
                <span className="font-label-sm text-label-sm text-on-surface-variant">
                  Switch Paper:
                </span>
                <select
                  aria-label="Switch PYQ Paper"
                  className="bg-surface-container rounded px-2.5 py-1 text-on-surface font-body-sm text-body-sm border border-outline-variant/40 focus:outline-none"
                  onChange={(e) => {
                    const found = pyqPatterns.find(
                      (p) => p.resource_id === e.target.value,
                    );
                    if (found) onApplyPyqPattern(found);
                  }}
                  value={selectedPyqPattern?.resource_id ?? ''}
                >
                  {pyqPatterns.map((p) => (
                    <option key={p.resource_id} value={p.resource_id}>
                      {p.resource_name} ({p.total_detected_questions} Qs ·{' '}
                      {p.detected_marks_total}M)
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="p-3 rounded-lg bg-purple-500/10 border border-purple-500/20 flex items-start gap-2.5 text-body-sm text-purple-900">
            <div className="mt-0.5 shrink-0 text-purple-600">
              <Icon name="shield" size={16} />
            </div>
            <div className="text-body-sm leading-relaxed">
              <strong className="font-semibold">
                Grounding Subordination Rule:
              </strong>{' '}
              All newly synthesized questions will be grounded strictly in your
              current syllabus notes and textbooks. The PYQ pattern is utilized
              solely for cognitive distributions so past questions are never
              duplicated.
            </div>
          </div>

          {selectedPyqPattern &&
            selectedPyqPattern.recurring_themes.length > 0 && (
              <div className="flex items-center gap-2 flex-wrap pt-1">
                <span className="font-label-sm text-label-sm text-on-surface-variant">
                  PYQ Focus Areas:
                </span>
                {selectedPyqPattern.recurring_themes.map((th) => (
                  <span
                    className="px-2 py-0.5 rounded bg-purple-500/15 text-purple-700 font-label-sm text-label-sm"
                    key={th}
                  >
                    {th}
                  </span>
                ))}
              </div>
            )}
        </div>
      )}
    </section>
  );
}
