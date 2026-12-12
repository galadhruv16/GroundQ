import { Icon } from '../../app/components/ui';
import type { InferenceProvider } from '../../types/domain';

export interface QualityInvariantsSectionProps {
  onRequireCitationChange: (val: boolean) => void;
  onStrictDedupChange: (val: boolean) => void;
  onTargetEngineChange: (provider: InferenceProvider, model: string) => void;
  requireCitationAnchors: boolean;
  strictDeduplication: boolean;
  targetModel: string;
  targetProvider: InferenceProvider;
}

export function QualityInvariantsSection({
  onRequireCitationChange,
  onStrictDedupChange,
  onTargetEngineChange,
  requireCitationAnchors,
  strictDeduplication,
  targetModel,
  targetProvider,
}: QualityInvariantsSectionProps) {
  return (
    <section className="p-5 rounded bg-surface-container-lowest shadow-sm flex flex-col gap-4">
      <div className="flex items-center justify-between pb-2 bg-surface-container-low p-3 rounded">
        <div>
          <span className="font-label-sm text-label-sm text-secondary font-bold uppercase tracking-wider">
            Quality Safeguards
          </span>
          <h2 className="font-headline-md text-headline-md text-on-surface">
            4. Grounding Policy &amp; Quality Invariants
          </h2>
        </div>
        <Icon name="shield" size={20} />
      </div>

      <div className="flex flex-col gap-3">
        <div className="p-3.5 rounded bg-surface-container-low flex items-start justify-between gap-4">
          <div>
            <h3 className="font-headline-sm text-headline-sm text-on-surface">
              Duplicate Prevention Policy
            </h3>
            <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
              Strict Zero-Duplicate: Rejects candidates with semantic cosine
              similarity &gt; 0.82 against existing questions in this project.
            </p>
          </div>
          <input
            aria-label="Enable strict duplicate prevention"
            checked={strictDeduplication}
            className="accent-primary w-5 h-5 cursor-pointer mt-1"
            onChange={(e) => onStrictDedupChange(e.target.checked)}
            type="checkbox"
          />
        </div>

        <div className="p-3.5 rounded bg-surface-container-low flex items-start justify-between gap-4">
          <div>
            <h3 className="font-headline-sm text-headline-sm text-on-surface">
              Grounding Citation Anchors
            </h3>
            <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
              Require verified chunk byte-span on question stem AND each
              distractor rationale.
            </p>
          </div>
          <input
            aria-label="Require grounding citation anchors"
            checked={requireCitationAnchors}
            className="accent-secondary w-5 h-5 cursor-pointer mt-1"
            onChange={(e) => onRequireCitationChange(e.target.checked)}
            type="checkbox"
          />
        </div>

        <div className="p-3.5 rounded bg-surface-container-low flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-headline-sm text-headline-sm text-on-surface">
              Local Inference Determinism
            </h3>
            <span className="font-label-sm text-label-sm text-on-surface-variant">
              Deterministic Mode (Temp: 0.15, Seed: 42)
            </span>
          </div>
          <div className="font-label-sm text-label-sm bg-surface-container-lowest px-3 py-1.5 rounded shadow-sm flex items-center gap-2">
            <span className="text-on-surface-variant font-medium">Engine:</span>
            <select
              aria-label="Target Model"
              className="bg-transparent font-bold text-primary border-none outline-none cursor-pointer"
              onChange={(e) => {
                const firstColon = e.target.value.indexOf(':');
                if (firstColon !== -1) {
                  const prov = e.target.value.slice(
                    0,
                    firstColon,
                  ) as InferenceProvider;
                  const mod = e.target.value.slice(firstColon + 1);
                  onTargetEngineChange(prov, mod);
                }
              }}
              value={`${targetProvider}:${targetModel}`}
            >
              <option value="ollama:mistral:latest">
                🖥️ Mistral 7B (Localhost Offline Recommended)
              </option>
              <option value="ollama:phi3:latest">
                🖥️ Phi-3 3.8B (Localhost Offline Lightweight)
              </option>
              <option value="gemini:gemini-flash-lite-latest">
                ⚡ Gemini Flash Lite (Cloud Fast ~1s)
              </option>
              <option value="gemini:gemini-flash-latest">
                ⚡ Gemini Flash (Cloud ~2s)
              </option>
              <option value="groq:llama-3.3-70b-versatile">
                🚀 Groq Llama 3.3 70B (Cloud ~0.5s)
              </option>
            </select>
          </div>
        </div>
      </div>
    </section>
  );
}
