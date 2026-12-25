/**
 * GroundQ Reproducible CLI Ablation Benchmark Harness (A0-A4).
 * Strictly CLI-only (never exposed to browser UI).
 *
 * Usage:
 *   corepack pnpm benchmark:ablation -- [--stage A0|A1|A2|A3|A4|ALL] [--dataset path.json]
 *     [--live] [--provider ollama|gemini|groq] [--model <name>] [--count 3]
 *     [--no-embeddings] [--out report.json]
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { getAIProvider } from '../ai/providers/ai-provider.js';
import { defaultAIProvider } from '../ai/providers/ollama-provider.js';
import { env } from '../config/env.js';
import {
  DUPLICATE_THRESHOLD,
  computeLexicalSimilarity,
  evaluateBloomAndStyleAlignment,
  evaluateGrounding,
  evaluateSemanticDuplicate,
  validateStructureAndMcq,
  type PriorQuestionItem,
} from '../services/question-validator.js';

type AblationStageId = 'A0' | 'A1' | 'A2' | 'A3' | 'A4';

interface AblationChunk {
  chunkId: string;
  text: string;
  topic: string;
}

interface AblationSample {
  bloom: string;
  chunkId: string;
  options: Array<{ is_correct: boolean; option_text: string }>;
  stage: AblationStageId;
  stem: string;
  style: string;
}

interface AblationDataset {
  chunks: AblationChunk[];
  description?: string;
  name?: string;
  samples: AblationSample[];
}

interface AblationItemDiagnostic {
  duplicateDecision: string;
  embeddingSimilarity: number | null;
  lexicalSimilarityMax: number;
  normalizedTrigramSimilarityMax: number;
  stem: string;
}

interface AblationStageResult {
  avgGrounding: number;
  avgLatencyMs: number;
  bloomCompliancePct: number;
  duplicateRatePct: number;
  embeddingDuplicateRatePct: number | null;
  groundingScoreAvg: number;
  itemDiagnostics: AblationItemDiagnostic[];
  itemsEvaluated: number;
  maxPairwiseSimilarity: number;
  stage: string;
  stageId: AblationStageId;
  structuralPassPct: number;
  yieldPct: number;
}

interface AblationReport {
  cpu_info: string;
  dataset: string;
  duplicate_threshold: number;
  embeddings_enabled: boolean;
  embeddings_reachable: boolean;
  mode: 'live' | 'offline';
  model: string;
  node_version: string;
  provider: string;
  ram_gb: number;
  results: AblationStageResult[];
  timestamp: string;
}

const ALL_STAGES: AblationStageId[] = ['A0', 'A1', 'A2', 'A3', 'A4'];

const STAGE_LABELS: Record<AblationStageId, string> = {
  A0: 'A0 (Baseline Direct)',
  A1: 'A1 (Blueprint Constraints)',
  A2: 'A2 (RAG + Constraints)',
  A3: 'A3 (RAG + Multi-Gate Validator)',
  A4: 'A4 (Full GroundQ + Dedup)',
};

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DATASET_PATH = path.join(
  __dirname,
  'ablation-dataset.sample.json',
);

function getFlagValue(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx < 0) return undefined;
  return args[idx + 1];
}

function buildStemTrigrams(text: string): Set<string> {
  const normalized = text
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .map((w) => (w.length > 4 && w.endsWith('s') ? w.slice(0, -1) : w))
    .join(' ');
  const grams = new Set<string>();
  if (normalized.length < 3) {
    if (normalized) grams.add(normalized);
    return grams;
  }
  for (let i = 0; i <= normalized.length - 3; i++) {
    grams.add(normalized.slice(i, i + 3));
  }
  return grams;
}

function computeNormalizedTrigramSimilarity(a: string, b: string): number {
  const setA = buildStemTrigrams(a);
  const setB = buildStemTrigrams(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const g of setA) {
    if (setB.has(g)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union > 0 ? Number((intersection / union).toFixed(3)) : 0;
}

async function probeOllamaEmbeddings(): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(`${env.OLLAMA_BASE_URL}/api/tags`, {
      signal: controller.signal,
    });
    if (!res.ok) return false;
    const vec = await defaultAIProvider
      .embed('GroundQ ablation probe')
      .catch(() => null);
    return Array.isArray(vec) && vec.length > 0;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function loadDataset(datasetPath: string): Promise<AblationDataset> {
  const raw = await readFile(datasetPath, 'utf8');
  const parsed = JSON.parse(raw) as AblationDataset;
  if (!Array.isArray(parsed.chunks) || !Array.isArray(parsed.samples)) {
    throw new Error(
      `Invalid ablation dataset at ${datasetPath}: expected { chunks: [], samples: [] }`,
    );
  }
  return parsed;
}

function resolveDefaultModel(provider: 'ollama' | 'gemini' | 'groq'): string {
  if (provider === 'gemini') return env.GEMINI_MODEL;
  if (provider === 'groq') return env.GROQ_MODEL;
  return env.OLLAMA_MODEL;
}

async function evaluateStage(
  stageId: AblationStageId,
  stageLabel: string,
  items: AblationSample[],
  chunkMap: Map<string, AblationChunk>,
  useEmbeddings: boolean,
): Promise<AblationStageResult> {
  const prior: PriorQuestionItem[] = [];
  const cache = new Map<string, number[]>();
  const itemDiagnostics: AblationItemDiagnostic[] = [];

  let groundingSum = 0;
  let bloomPasses = 0;
  let structuralPasses = 0;
  let duplicates = 0;
  let embeddingDuplicates = 0;
  let accepted = 0;
  let maxPairwiseSimilarity = 0;
  let latencySum = 0;

  for (const item of items) {
    const start = performance.now();
    const chunk =
      chunkMap.get(item.chunkId) ?? Array.from(chunkMap.values())[0]!;

    const gCheck = evaluateGrounding({
      chunkText: chunk.text,
      citationAnchor: chunk.text.slice(0, 80),
      stem: item.stem,
    });
    const { mcqCheck, structuralCheck } = validateStructureAndMcq({
      options: item.options,
      questionType: 'MCQ',
      stem: item.stem,
    });
    const { bloomCheck } = evaluateBloomAndStyleAlignment({
      questionType: 'MCQ',
      requestedBloom: item.bloom,
      requestedStyle: item.style,
      stem: item.stem,
    });

    let lexicalMax = 0;
    let trigramMax = 0;
    for (const prev of prior) {
      const lex = computeLexicalSimilarity(item.stem, prev.stem);
      if (lex > lexicalMax) lexicalMax = lex;
      const tri = computeNormalizedTrigramSimilarity(item.stem, prev.stem);
      if (tri > trigramMax) trigramMax = tri;
    }

    const dup = await evaluateSemanticDuplicate({
      candidateStem: item.stem,
      duplicatePolicy: 'PREVENT',
      embeddingCache: cache,
      priorItems: prior,
      useEmbeddings,
    });

    const embeddingSim =
      dup.method === 'embedding_cosine' ? dup.maxSimilarity : null;
    const effectiveSim = Math.max(dup.maxSimilarity, trigramMax);
    if (effectiveSim > maxPairwiseSimilarity) {
      maxPairwiseSimilarity = effectiveSim;
    }

    const isEmbeddingDuplicate =
      embeddingSim !== null && embeddingSim >= DUPLICATE_THRESHOLD;
    const isDuplicate =
      dup.decision === 'DUPLICATE' || trigramMax >= DUPLICATE_THRESHOLD;

    if (isEmbeddingDuplicate) embeddingDuplicates++;
    if (isDuplicate) {
      duplicates++;
    } else {
      prior.push({ stem: item.stem });
    }

    const elapsed = performance.now() - start;
    latencySum += elapsed;
    groundingSum += gCheck.score ?? 0;

    const bloomOk = bloomCheck.result === 'PASS';
    const structOk =
      structuralCheck.result === 'PASS' && mcqCheck.result === 'PASS';
    if (bloomOk) bloomPasses++;
    if (structOk) structuralPasses++;
    if (gCheck.result !== 'FAIL' && structOk && !isDuplicate) {
      accepted++;
    }

    itemDiagnostics.push({
      duplicateDecision: isDuplicate ? 'DUPLICATE' : dup.decision,
      embeddingSimilarity: embeddingSim,
      lexicalSimilarityMax: Number(lexicalMax.toFixed(3)),
      normalizedTrigramSimilarityMax: trigramMax,
      stem: item.stem,
    });
  }

  const n = Math.max(1, items.length);
  const avgGrounding = Number((groundingSum / n).toFixed(3));
  return {
    avgGrounding,
    avgLatencyMs: Number((latencySum / n).toFixed(1)),
    bloomCompliancePct: Number(((bloomPasses / n) * 100).toFixed(1)),
    duplicateRatePct: Number(((duplicates / n) * 100).toFixed(1)),
    embeddingDuplicateRatePct: useEmbeddings
      ? Number(((embeddingDuplicates / n) * 100).toFixed(1))
      : null,
    groundingScoreAvg: avgGrounding,
    itemDiagnostics,
    itemsEvaluated: items.length,
    maxPairwiseSimilarity: Number(maxPairwiseSimilarity.toFixed(3)),
    stage: stageLabel,
    stageId,
    structuralPassPct: Number(((structuralPasses / n) * 100).toFixed(1)),
    yieldPct: Number(((accepted / n) * 100).toFixed(1)),
  };
}

async function runLiveProbe(
  providerName: 'ollama' | 'gemini' | 'groq',
  model: string,
  chunks: AblationChunk[],
  count: number,
): Promise<AblationSample[]> {
  const provider = getAIProvider(providerName, model);
  const generated: AblationSample[] = [];

  for (let i = 0; i < count; i++) {
    const chunk = chunks[i % chunks.length]!;
    const raw = await provider.generate({
      format: 'json',
      model,
      prompt: `Generate 1 Analyze-level MCQ JSON grounded in: "${chunk.text}". Schema: {"stem": "...", "options": [{"option_text": "...", "is_correct": true|false}]}`,
      temperature: 0.2,
    });
    try {
      const parsed = JSON.parse(raw) as {
        options?: Array<{ is_correct: boolean; option_text: string }>;
        stem?: string;
      };
      if (parsed.stem && Array.isArray(parsed.options)) {
        generated.push({
          bloom: 'analyze',
          chunkId: chunk.chunkId,
          options: parsed.options,
          stage: 'A4',
          stem: parsed.stem,
          style: 'SCENARIO',
        });
      }
    } catch {
      // Skip malformed response in benchmark summary
    }
  }
  return generated;
}

async function main() {
  const args = process.argv.slice(2);
  const isLive = args.includes('--live');
  const requestedEmbeddings = !args.includes('--no-embeddings');
  const baseCwd = process.env.INIT_CWD || process.cwd();
  const datasetPath = path.resolve(
    baseCwd,
    getFlagValue(args, '--dataset') ?? DEFAULT_DATASET_PATH,
  );
  const outPath = getFlagValue(args, '--out');
  const stageArg = (getFlagValue(args, '--stage') ?? 'ALL').toUpperCase();
  const providerName = (getFlagValue(args, '--provider') ?? 'ollama') as
    'ollama' | 'gemini' | 'groq';
  const model =
    getFlagValue(args, '--model') ?? resolveDefaultModel(providerName);
  const countRaw = Number(getFlagValue(args, '--count') ?? 3);
  const count = Number.isFinite(countRaw) && countRaw > 0 ? countRaw : 3;

  const selectedStages: AblationStageId[] =
    stageArg === 'ALL'
      ? ALL_STAGES
      : ALL_STAGES.includes(stageArg as AblationStageId)
        ? [stageArg as AblationStageId]
        : (() => {
            throw new Error(
              `Invalid --stage "${stageArg}". Expected A0, A1, A2, A3, A4, or ALL.`,
            );
          })();

  const dataset = await loadDataset(datasetPath);
  const chunkMap = new Map(dataset.chunks.map((c) => [c.chunkId, c]));

  let embeddingsReachable = false;
  if (requestedEmbeddings) {
    embeddingsReachable = await probeOllamaEmbeddings();
    if (!embeddingsReachable) {
      console.log(
        '[benchmark-ablation] Ollama embeddings unreachable; falling back gracefully to lexical + normalized-stem trigram diagnostics.',
      );
    }
  }
  const useEmbeddings = requestedEmbeddings && embeddingsReachable;

  const results: AblationStageResult[] = [];
  for (const stageId of selectedStages) {
    let items: AblationSample[];
    let label = STAGE_LABELS[stageId];
    if (isLive && stageId === 'A4') {
      items = await runLiveProbe(providerName, model, dataset.chunks, count);
      label = `A4 Live (${providerName}:${model})`;
    } else {
      items = dataset.samples.filter((s) => s.stage === stageId);
    }
    if (items.length === 0) continue;
    results.push(
      await evaluateStage(stageId, label, items, chunkMap, useEmbeddings),
    );
  }

  const cpus = os.cpus();
  const report: AblationReport = {
    cpu_info: cpus[0]?.model ?? 'unknown',
    dataset: path.relative(process.cwd(), datasetPath) || datasetPath,
    duplicate_threshold: DUPLICATE_THRESHOLD,
    embeddings_enabled: requestedEmbeddings,
    embeddings_reachable: embeddingsReachable,
    mode: isLive ? 'live' : 'offline',
    model,
    node_version: process.version,
    provider: providerName,
    ram_gb: Number((os.totalmem() / 1024 ** 3).toFixed(1)),
    results,
    timestamp: new Date().toISOString(),
  };

  console.log('\n=== GroundQ CLI Ablation Benchmark (A0-A4) ===');
  console.log(
    `Mode: ${report.mode} | Provider: ${report.provider} (${report.model}) | Embeddings: ${useEmbeddings ? 'enabled' : 'fallback'} | Threshold: ${DUPLICATE_THRESHOLD}`,
  );
  console.table(
    results.map((r) => ({
      stage: r.stage,
      items: r.itemsEvaluated,
      avgGrounding: r.avgGrounding,
      bloomPct: r.bloomCompliancePct,
      structPct: r.structuralPassPct,
      dupPct: r.duplicateRatePct,
      embDupPct: r.embeddingDuplicateRatePct ?? 'n/a',
      maxSim: r.maxPairwiseSimilarity,
      yieldPct: r.yieldPct,
      latencyMs: r.avgLatencyMs,
    })),
  );

  if (outPath) {
    const resolvedOut = path.resolve(baseCwd, outPath);
    await mkdir(path.dirname(resolvedOut), { recursive: true });
    await writeFile(
      resolvedOut,
      `${JSON.stringify(report, null, 2)}\n`,
      'utf8',
    );
    console.log(`[benchmark-ablation] Wrote report JSON to ${resolvedOut}`);
  }
}

main().catch((err) => {
  console.error('Benchmark failed:', err);
  process.exit(1);
});
