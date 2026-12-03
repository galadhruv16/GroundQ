/**
 * GroundQ Offline CLI Ablation Benchmark Harness (PRD §28).
 * Strictly CLI-only (never exposed to browser UI).
 *
 * Usage:
 *   corepack pnpm --filter @groundq/api exec tsx src/scripts/benchmark-ablation.ts [--live] [--provider ollama|gemini|groq] [--count 5]
 */
import { performance } from 'node:perf_hooks';
import { getAIProvider } from '../ai/providers/ai-provider.js';
import {
  evaluateBloomAndStyleAlignment,
  evaluateGrounding,
  evaluateSemanticDuplicate,
  validateStructureAndMcq,
  type PriorQuestionItem,
} from '../services/question-validator.js';

interface AblationStageResult {
  avgGrounding: number;
  avgLatencyMs: number;
  bloomCompliancePct: number;
  duplicateRatePct: number;
  itemsEvaluated: number;
  stage: string;
  structuralPassPct: number;
}

const SAMPLE_CORPUS_CHUNKS = [
  {
    chunkId: 'os-chunk-1',
    text: 'A state is safe if the system can allocate resources to each process in some order and still avoid a deadlock. More formally, a system is in a safe state only if there exists a safe sequence <P1, P2, ..., Pn> where for each Pi, the resource requests Pi can still make can be satisfied by currently available resources plus resources held by all Pj with j < i. Banker’s Algorithm simulates allocation and verifies safe sequence existence before granting requests.',
    topic: 'Deadlock Avoidance & Banker Algorithm',
  },
  {
    chunkId: 'os-chunk-2',
    text: 'Raft achieves consensus by electing a distinguished leader and giving it complete responsibility for managing the replicated log. Each term begins with an election. A server wins an election if it receives votes from a majority of servers in the cluster. Log Matching guarantees that if two entries in different logs have the same index and term, they store the same command and the logs are identical in all preceding entries.',
    topic: 'Distributed Consensus & Raft',
  },
  {
    chunkId: 'os-chunk-3',
    text: 'Thrashing occurs when a process spends more time paging than executing instructions because its working set of active pages exceeds the number of physical frames allocated to it. Working-set models estimate locality over a window delta, whereas Page-Fault Frequency (PFF) dynamically adjusts frame allocation when fault rates cross upper or lower bounds.',
    topic: 'Virtual Memory & Thrashing',
  },
];

const BUILTIN_EVALUATION_SAMPLES: Array<{
  bloom: string;
  chunkIdx: number;
  options: Array<{ is_correct: boolean; option_text: string }>;
  stage: 'A0_DIRECT' | 'A4_GROUNDQ';
  stem: string;
  style: string;
}> = [
  {
    bloom: 'analyze',
    chunkIdx: 0,
    options: [
      {
        is_correct: false,
        option_text: 'Immediate allocation vector stays positive.',
      },
      {
        is_correct: true,
        option_text:
          'A safe sequence exists where each thread need is satisfied by available plus preceding allocations.',
      },
      {
        is_correct: false,
        option_text: 'Resource graph has no undirected cycles.',
      },
      { is_correct: false, option_text: 'CPU utilization remains above 80%.' },
    ],
    stage: 'A0_DIRECT',
    stem: 'What is the definition of a safe state in operating systems?',
    style: 'SCENARIO',
  },
  {
    bloom: 'analyze',
    chunkIdx: 0,
    options: [
      {
        is_correct: false,
        option_text: 'Immediate allocation vector stays positive.',
      },
      {
        is_correct: true,
        option_text:
          'A safe sequence exists where each thread need is satisfied by available plus preceding allocations.',
      },
      {
        is_correct: false,
        option_text: 'Resource graph has no undirected cycles.',
      },
      { is_correct: false, option_text: 'CPU utilization remains above 80%.' },
    ],
    stage: 'A0_DIRECT',
    stem: 'What is the definition of a safe state in an operating system?',
    style: 'SCENARIO',
  },
  {
    bloom: 'analyze',
    chunkIdx: 0,
    options: [
      {
        is_correct: false,
        option_text: 'Grant immediately whenever Request <= Available.',
      },
      {
        is_correct: true,
        option_text:
          'Simulate allocation and accept only if a safe sequence <P1..Pn> remains valid.',
      },
      {
        is_correct: false,
        option_text: 'Preempt all held frames from lower-priority threads.',
      },
      {
        is_correct: false,
        option_text: 'Disable mutual exclusion on non-shareable devices.',
      },
    ],
    stage: 'A4_GROUNDQ',
    stem: 'Suppose a kernel receives a resource request where Request <= Available. Why must Banker’s Algorithm still simulate the state and verify a safe sequence before granting?',
    style: 'SCENARIO',
  },
  {
    bloom: 'evaluate',
    chunkIdx: 1,
    options: [
      {
        is_correct: false,
        option_text:
          'Any two servers with matching indices must share identical terms.',
      },
      {
        is_correct: true,
        option_text:
          'Matching index and term across two logs implies identical commands and identical preceding entries.',
      },
      {
        is_correct: false,
        option_text:
          'Split votes force the leader to overwrite uncommitted entries.',
      },
      {
        is_correct: false,
        option_text: 'Followers commit entries prior to majority replication.',
      },
    ],
    stage: 'A4_GROUNDQ',
    stem: 'Given a 5-node Raft cluster recovering from a network partition, how does the Log Matching property justify truncating divergent follower logs at the point of conflict?',
    style: 'SCENARIO',
  },
  {
    bloom: 'analyze',
    chunkIdx: 2,
    options: [
      {
        is_correct: false,
        option_text:
          'Allocate fewer frames when page fault frequency increases.',
      },
      {
        is_correct: true,
        option_text:
          'Increase frame allocation when fault rate exceeds upper threshold or suspend processes when total working sets exceed RAM.',
      },
      {
        is_correct: false,
        option_text:
          'Replace LRU with FIFO to guarantee zero Belady anomalies.',
      },
      {
        is_correct: false,
        option_text: 'Flush TLB entries on every page hit.',
      },
    ],
    stage: 'A4_GROUNDQ',
    stem: 'Analyze why increasing multiprogramming degree triggers thrashing when aggregate working-set demand exceeds physical frames, and compare PFF control against static allocation.',
    style: 'ANALYTICAL',
  },
];

async function evaluateStage(
  stageName: string,
  items: typeof BUILTIN_EVALUATION_SAMPLES,
  useEmbeddings: boolean,
): Promise<AblationStageResult> {
  const prior: PriorQuestionItem[] = [];
  const cache = new Map<string, number[]>();

  let groundingSum = 0;
  let bloomPasses = 0;
  let structuralPasses = 0;
  let duplicates = 0;
  let latencySum = 0;

  for (const item of items) {
    const start = performance.now();
    const chunk = SAMPLE_CORPUS_CHUNKS[item.chunkIdx]!;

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
    const dup = await evaluateSemanticDuplicate({
      candidateStem: item.stem,
      duplicatePolicy: 'PREVENT',
      embeddingCache: cache,
      priorItems: prior,
      useEmbeddings,
    });

    const elapsed = performance.now() - start;
    latencySum += elapsed;
    groundingSum += gCheck.score ?? 0;
    if (bloomCheck.result === 'PASS') bloomPasses++;
    if (structuralCheck.result === 'PASS' && mcqCheck.result === 'PASS') {
      structuralPasses++;
    }
    if (dup.decision === 'DUPLICATE') {
      duplicates++;
    } else {
      prior.push({ stem: item.stem });
    }
  }

  const n = Math.max(1, items.length);
  return {
    avgGrounding: Number((groundingSum / n).toFixed(3)),
    avgLatencyMs: Number((latencySum / n).toFixed(1)),
    bloomCompliancePct: Number(((bloomPasses / n) * 100).toFixed(1)),
    duplicateRatePct: Number(((duplicates / n) * 100).toFixed(1)),
    itemsEvaluated: items.length,
    stage: stageName,
    structuralPassPct: Number(((structuralPasses / n) * 100).toFixed(1)),
  };
}

async function runLiveProbe(
  providerName: 'ollama' | 'gemini' | 'groq',
  count: number,
) {
  const provider = getAIProvider(providerName);
  const generated: Array<{
    bloom: string;
    chunkIdx: number;
    options: Array<{ is_correct: boolean; option_text: string }>;
    stage: 'A4_GROUNDQ';
    stem: string;
    style: string;
  }> = [];

  for (let i = 0; i < count; i++) {
    const chunkIdx = i % SAMPLE_CORPUS_CHUNKS.length;
    const chunk = SAMPLE_CORPUS_CHUNKS[chunkIdx]!;
    const raw = await provider.generate({
      format: 'json',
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
          chunkIdx,
          options: parsed.options,
          stage: 'A4_GROUNDQ',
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
  const useEmbeddings = args.includes('--embeddings');
  const providerArgIdx = args.indexOf('--provider');
  const providerName = (
    providerArgIdx >= 0 ? args[providerArgIdx + 1] : 'ollama'
  ) as 'ollama' | 'gemini' | 'groq';
  const countIdx = args.indexOf('--count');
  const count = countIdx >= 0 ? Number(args[countIdx + 1] || 3) : 3;

  const a0Items = BUILTIN_EVALUATION_SAMPLES.filter(
    (x) => x.stage === 'A0_DIRECT',
  );
  const a4Items = isLive
    ? await runLiveProbe(providerName, count)
    : BUILTIN_EVALUATION_SAMPLES.filter((x) => x.stage === 'A4_GROUNDQ');

  const results = [
    await evaluateStage('A0 (Baseline Direct)', a0Items, useEmbeddings),
    await evaluateStage(
      isLive ? `A4 Live (${providerName})` : 'A4 (GroundQ Validated)',
      a4Items,
      useEmbeddings,
    ),
  ];

  console.log('\n=== GroundQ CLI Ablation Benchmark ===');
  console.table(results);
}

main().catch((err) => {
  console.error('Benchmark failed:', err);
  process.exit(1);
});
