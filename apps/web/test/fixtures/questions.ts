import type { QuestionItem } from '../../src/types/domain';

export const demoQuestions: QuestionItem[] = [
  {
    archived_at: null,
    created_at: '2026-10-12T10:00:00Z',
    current_version: {
      bloom_levels: { name: 'Analyze', slug: 'analyze' },
      difficulty_levels: { name: 'Hard', slug: 'HARD' },
      explanation:
        'Option B is the correct formulation. Under Banker’s Algorithm, safety requires that there exists a sequence of all threads wherein every thread can finish using current available plus allocations of preceding threads.',
      id: 'ver-842-01',
      model_answer:
        'Option B mathematically defines the safe sequence topological order.',
      origin: 'AI_GENERATED',
      question_options: [
        {
          explanation:
            'Tests superficial availability check. Confuses immediate vector positivity with long-term safe sequence existence.',
          is_correct: false,
          option_index: 0,
          option_text:
            'The requested allocation vector satisfies R_k ≤ Available, and the remaining system available vector satisfies Available - R_k ≥ 0.',
        },
        {
          explanation:
            'Verifies the formal definition of a safe sequence. Students must deduce that temporary state transition is speculative until a valid termination topological sort is confirmed.',
          is_correct: true,
          option_index: 1,
          option_text:
            'There exists at least one permutation sequence of all currently active threads ⟨T₁, T₂, ..., Tₙ⟩ such that for every thread Tᵢ, its maximum remaining need Need[i] ≤ Available + ∑ Allocation[j] for all predecessors j < i.',
        },
        {
          explanation:
            'Cycle-freedom in RAG is only sufficient when all resource types have exactly 1 instance, failing for multi-instance kernels.',
          is_correct: false,
          option_index: 2,
          option_text:
            'The Resource Allocation Graph (RAG) contains no immediate directed cycles involving node T₃ after hypothetical assignment edge insertion.',
        },
        {
          explanation:
            'Confuses dynamic avoidance (Banker’s) with static prevention (hold-and-wait elimination protocol).',
          is_correct: false,
          option_index: 3,
          option_text:
            'Thread T₃ releases at least one held lock instance before requesting additional units in vector R_k.',
        },
      ],
      question_source_refs: [
        {
          chunk_id: 'chk-092',
          evidence_text:
            'A state is safe if the system can allocate resources to each thread in some order and still avoid a deadlock. More formally, a state is safe only if there exists a safe sequence ⟨T₁, T₂, ..., Tₙ⟩ of threads such that for each Tᵢ, the resources that Tᵢ can still request can be satisfied by the currently available resources plus the resources already held by all preceding threads Tⱼ with j < i.',
          id: 'ref-01',
          relevance_score: 0.994,
          resource_chunks: {
            id: 'chk-092',
            page_number: 14,
            resource_id: 'res-sync-01',
            resources: { original_filename: 'lecture_04_sync.pdf' },
          },
        },
      ],
      question_styles: { name: 'Analytical', slug: 'ANALYTICAL' },
      question_text:
        "Under the Banker's Algorithm for deadlock avoidance in an asynchronous multi-threaded kernel, assume the system state currently satisfies the safety criterion. If thread T₃ requests allocation of resource vector R_k, which invariant mathematically proves that granting R_k maintains a strictly safe state?",
      question_types: { name: 'Multiple Choice', slug: 'MCQ' },
      rubric_criteria: [
        'Correct identification of safe sequence formulation',
        'Distinguishes avoidance from single-instance RAG cycle check',
      ],
      topic_id: 'top-1',
      topics: { name: 'Process Synchronization & Deadlock Avoidance' },
      validation_runs: [
        {
          id: 'val-01',
          overall_result: 'PASS',
          status: 'COMPLETED',
          validation_checks: [
            {
              check_type: 'GROUNDING',
              evidence: { similarity: 0.994 },
              id: 'chk-1-1',
              reason:
                'Verified against source PDF byte-span (100% anchor match).',
              result: 'PASS',
              score: 0.994,
            },
            {
              check_type: 'DEDUPLICATION',
              evidence: { max_similarity: 0.12 },
              id: 'chk-1-2',
              reason:
                'Cosine similarity 0.12 < 0.82 threshold against question bank.',
              result: 'PASS',
              score: 0.12,
            },
            {
              check_type: 'SCHEMA',
              evidence: { distinct_options: 4 },
              id: 'chk-1-3',
              reason:
                'Valid JSON schema, 4 distinct options, single correct key.',
              result: 'PASS',
              score: 1.0,
            },
          ],
          validator_version: 'v1.0.0',
        },
      ],
      version_number: 1,
    },
    generation_run_id: 'run-842-1',
    id: 'qst-842-0194e',
    project_id: 'proj-842',
    sort_order: 1,
    status: 'AVAILABLE',
  },
  {
    archived_at: null,
    created_at: '2026-10-12T10:02:00Z',
    current_version: {
      bloom_levels: { name: 'Apply', slug: 'apply' },
      difficulty_levels: { name: 'Medium', slug: 'MEDIUM' },
      explanation:
        'In Raft, a leader must secure a majority quorum (3 of 5 nodes) before committing an entry. In the partitioned partition {1, 2}, Node 1 can only reach 2 nodes, falling short of quorum. Nodes {3, 4, 5} form a 3-node majority.',
      id: 'ver-842-02',
      model_answer:
        'A Raft write requires acknowledgment from ⌊N/2⌋ + 1 nodes. In partition {1, 2}, max acknowledgments is 2 < 3, preventing log commit.',
      origin: 'AI_GENERATED',
      question_options: [],
      question_source_refs: [
        {
          chunk_id: 'chk-112',
          evidence_text:
            'Raft ensures that each leader commits an entry only after a majority of the cluster has written the entry to their logs. For a 5-node cluster, a majority is 3 servers.',
          id: 'ref-02',
          relevance_score: 0.998,
          resource_chunks: {
            id: 'chk-112',
            page_number: 6,
            resource_id: 'res-raft-01',
            resources: { original_filename: 'raft_protocol_paper.pdf' },
          },
        },
      ],
      question_styles: { name: 'Scenario', slug: 'SCENARIO' },
      question_text:
        'Given a Raft consensus cluster with 5 nodes experiencing a network partition separating Nodes {1, 2} from Nodes {3, 4, 5}, trace why a client write request to Node 1 will fail to commit while writes to Node 4 succeed.',
      question_types: { name: 'Short Answer', slug: 'SHORT_ANSWER' },
      rubric_criteria: [
        'States cluster quorum calculation N/2 + 1 = 3',
        'Explains why minority partition {1, 2} cannot commit',
        'Validates majority progress in partition {3, 4, 5}',
      ],
      topic_id: 'top-3',
      topics: { name: 'Consensus Protocols & Quorums' },
      validation_runs: [
        {
          id: 'val-02',
          overall_result: 'PASS',
          status: 'COMPLETED',
          validation_checks: [
            {
              check_type: 'GROUNDING',
              evidence: { similarity: 0.998 },
              id: 'chk-2-1',
              reason:
                'Directly grounded in Raft Section 5.3 Leader AppendEntries.',
              result: 'PASS',
              score: 0.998,
            },
            {
              check_type: 'DEDUPLICATION',
              evidence: { max_similarity: 0.08 },
              id: 'chk-2-2',
              reason: 'Cosine similarity 0.08 < 0.82 threshold.',
              result: 'PASS',
              score: 0.08,
            },
            {
              check_type: 'SCHEMA',
              evidence: {},
              id: 'chk-2-3',
              reason: 'Schema conforms to short answer specifications.',
              result: 'PASS',
              score: 1.0,
            },
          ],
          validator_version: 'v1.0.0',
        },
      ],
      version_number: 1,
    },
    generation_run_id: 'run-842-1',
    id: 'qst-842-0218b',
    project_id: 'proj-842',
    sort_order: 2,
    status: 'ACCEPTED',
  },
  {
    archived_at: null,
    created_at: '2026-10-12T10:04:00Z',
    current_version: {
      bloom_levels: { name: 'Evaluate', slug: 'evaluate' },
      difficulty_levels: { name: 'Hard', slug: 'HARD' },
      explanation:
        'If client retry timeout is shorter than idempotency cache retention, duplicate requests arriving after cache eviction will be re-executed, causing double execution of non-idempotent operations.',
      id: 'ver-842-03',
      model_answer:
        'Early client timeout causes the client to reissue while the server evicts request record, leading to duplicate side effects.',
      origin: 'AI_GENERATED',
      question_options: [
        {
          explanation:
            'Incorrect: Network round trip times do not automatically compress cache leases.',
          is_correct: false,
          option_index: 0,
          option_text:
            'The client incurs spurious TCP resets on subsequent retransmission packets.',
        },
        {
          explanation:
            'Correct: When retry interval expires before cache eviction, retransmissions are treated as brand-new requests after cache flush, violating at-most-once guarantees.',
          is_correct: true,
          option_index: 1,
          option_text:
            'If the client retries after the server evicts the transaction ID from its duplicate cache, the server re-executes the operation, violating at-most-once semantics.',
        },
        {
          explanation:
            'Incorrect: Deadlock does not happen across decoupled RPC boundaries in this pattern.',
          is_correct: false,
          option_index: 2,
          option_text:
            'A circular wait deadlock occurs between the client serialization lock and the server RPC worker thread.',
        },
        {
          explanation:
            'Incorrect: Marshalling errors are format-related, not time-dependent.',
          is_correct: false,
          option_index: 3,
          option_text:
            'Payload deserialization fails due to inconsistent timestamp headers.',
        },
      ],
      question_source_refs: [
        {
          chunk_id: 'chk-311',
          evidence_text:
            'To provide at-most-once semantics, the server must keep a history of past request IDs and their results. If this history expires while a client is still retrying, duplicate execution cannot be prevented.',
          id: 'ref-03',
          relevance_score: 0.989,
          resource_chunks: {
            id: 'chk-311',
            page_number: 88,
            resource_id: 'res-ipc-01',
            resources: { original_filename: 'tanenbaum_dist_systems.pdf' },
          },
        },
      ],
      question_styles: { name: 'Analytical', slug: 'ANALYTICAL' },
      question_text:
        "In at-least-once RPC semantics with duplicate request filtering, evaluate the safety violation that arises if the client retry timeout is set strictly smaller than the server's idempotency lease expiration window.",
      question_types: { name: 'Multiple Choice', slug: 'MCQ' },
      rubric_criteria: [
        'Understands duplicate filtering window dynamics',
        'Identifies at-most-once safety violation upon premature expiration',
      ],
      topic_id: 'top-2',
      topics: { name: 'Distributed IPC & RPC Semantics' },
      validation_runs: [
        {
          id: 'val-03',
          overall_result: 'PASS',
          status: 'COMPLETED',
          validation_checks: [
            {
              check_type: 'GROUNDING',
              evidence: { similarity: 0.989 },
              id: 'chk-3-1',
              reason: 'Verified against RPC idempotency protocol text.',
              result: 'PASS',
              score: 0.989,
            },
            {
              check_type: 'DEDUPLICATION',
              evidence: { max_similarity: 0.14 },
              id: 'chk-3-2',
              reason: 'Cosine similarity 0.14 < 0.82 threshold.',
              result: 'PASS',
              score: 0.14,
            },
            {
              check_type: 'SCHEMA',
              evidence: {},
              id: 'chk-3-3',
              reason: 'Valid schema with 4 options and rationale.',
              result: 'PASS',
              score: 1.0,
            },
          ],
          validator_version: 'v1.0.0',
        },
      ],
      version_number: 1,
    },
    generation_run_id: 'run-842-1',
    id: 'qst-842-0342c',
    project_id: 'proj-842',
    sort_order: 3,
    status: 'AVAILABLE',
  },
  {
    archived_at: null,
    created_at: '2026-10-12T10:05:00Z',
    current_version: {
      bloom_levels: { name: 'Understand', slug: 'understand' },
      difficulty_levels: { name: 'Easy', slug: 'EASY' },
      explanation:
        "Mutual Exclusion, Hold and Wait, and No Preemption are all necessary conditions, but circular wait is the definitive structural condition that completes Coffman's deadlock criteria.",
      id: 'ver-842-04',
      model_answer:
        'Mutual exclusion alone is insufficient without hold-and-wait and lack of preemption.',
      origin: 'AI_GENERATED',
      question_options: [
        {
          explanation: 'Incorrect: Preemption breaks circular wait.',
          is_correct: false,
          option_index: 0,
          option_text: 'Resource preemption by higher priority threads.',
        },
        {
          explanation:
            'Correct: Mutual exclusion is necessary so threads cannot share instances simultaneously, but deadlock will not occur without hold-and-wait and circular wait.',
          is_correct: true,
          option_index: 1,
          option_text:
            'Mutual exclusion: at least one resource must be held in a non-shareable mode.',
        },
        {
          explanation: 'Incorrect: Starvation is distinct from deadlock.',
          is_correct: false,
          option_index: 2,
          option_text: 'Indefinite starvation in the ready dispatch queue.',
        },
        {
          explanation:
            'Incorrect: Safe sequences indicate the absence of deadlock.',
          is_correct: false,
          option_index: 3,
          option_text:
            'Presence of at least one topological safe sequence in the resource graph.',
        },
      ],
      question_source_refs: [
        {
          chunk_id: 'chk-088',
          evidence_text:
            'A deadlock situation can arise if and only if the four conditions hold simultaneously in a system: Mutual exclusion, Hold and wait, No preemption, and Circular wait.',
          id: 'ref-04',
          relevance_score: 0.991,
          resource_chunks: {
            id: 'chk-088',
            page_number: 8,
            resource_id: 'res-sync-01',
            resources: { original_filename: 'lecture_04_sync.pdf' },
          },
        },
      ],
      question_styles: { name: 'Conceptual', slug: 'CONCEPTUAL' },
      question_text:
        "Which of the following conditions is strictly necessary but insufficient on its own to precipitate circular wait deadlock in Coffman's formal taxonomy?",
      question_types: { name: 'Multiple Choice', slug: 'MCQ' },
      rubric_criteria: ["Identifies Coffman's four necessary conditions"],
      topic_id: 'top-1',
      topics: { name: 'Process Synchronization & Deadlock Avoidance' },
      validation_runs: [
        {
          id: 'val-04',
          overall_result: 'PASS',
          status: 'COMPLETED',
          validation_checks: [
            {
              check_type: 'GROUNDING',
              evidence: { similarity: 0.991 },
              id: 'chk-4-1',
              reason: 'Direct textbook match on Coffman conditions.',
              result: 'PASS',
              score: 0.991,
            },
            {
              check_type: 'DEDUPLICATION',
              evidence: { max_similarity: 0.05 },
              id: 'chk-4-2',
              reason: 'Similarity 0.05 < 0.82 threshold.',
              result: 'PASS',
              score: 0.05,
            },
            {
              check_type: 'SCHEMA',
              evidence: {},
              id: 'chk-4-3',
              reason: 'Passed JSON schema check.',
              result: 'PASS',
              score: 1.0,
            },
          ],
          validator_version: 'v1.0.0',
        },
      ],
      version_number: 1,
    },
    generation_run_id: 'run-842-1',
    id: 'qst-842-0487a',
    project_id: 'proj-842',
    sort_order: 4,
    status: 'ACCEPTED',
  },
  {
    archived_at: null,
    created_at: '2026-10-12T10:07:00Z',
    current_version: {
      bloom_levels: { name: 'Analyze', slug: 'analyze' },
      difficulty_levels: { name: 'Hard', slug: 'HARD' },
      explanation:
        'In asynchronous networks, distinguishing between a crashed validator and a network partition requires explicit monotonicity invariants like Raft terms or Paxos ballot numbers.',
      id: 'ver-842-05',
      model_answer:
        'The invariant requires monotonic epoch counter tracking and quorum intersection validation: Quorum(A) ∩ Quorum(B) ≠ ∅.',
      origin: 'AI_GENERATED',
      question_options: [],
      question_source_refs: [
        {
          chunk_id: 'chk-408',
          evidence_text:
            'A leader election safety property requires that at most one leader can be elected in a given term. Raft enforces this by requiring candidate votes from a majority of servers.',
          id: 'ref-05',
          relevance_score: 0.995,
          resource_chunks: {
            id: 'chk-408',
            page_number: 12,
            resource_id: 'res-raft-01',
            resources: { original_filename: 'raft_protocol_paper.pdf' },
          },
        },
      ],
      question_styles: { name: 'Scenario', slug: 'SCENARIO' },
      question_text:
        'Design an invariant guard in TLA+ style logic that prevents Byzantine quorum confusion when three validator nodes in a Raft derivative fail concurrently without sending explicit negative acknowledgments.',
      question_types: { name: 'Long Answer', slug: 'LONG_ANSWER' },
      rubric_criteria: [
        'Formulates monotonic epoch/term invariant',
        'Proves quorum intersection theorem (majority overlap)',
        'Addresses unacknowledged Byzantine fail-stop behavior',
      ],
      topic_id: 'top-3',
      topics: { name: 'Consensus Protocols & Quorums' },
      validation_runs: [
        {
          id: 'val-05',
          overall_result: 'PASS',
          status: 'COMPLETED',
          validation_checks: [
            {
              check_type: 'GROUNDING',
              evidence: { similarity: 0.995 },
              id: 'chk-5-1',
              reason: 'Raft paper Section 5.4 election safety proven.',
              result: 'PASS',
              score: 0.995,
            },
            {
              check_type: 'DEDUPLICATION',
              evidence: { max_similarity: 0.11 },
              id: 'chk-5-2',
              reason: 'Cosine similarity 0.11 < 0.82 threshold.',
              result: 'PASS',
              score: 0.11,
            },
            {
              check_type: 'SCHEMA',
              evidence: {},
              id: 'chk-5-3',
              reason: 'Conforms to long scenario rubric schema.',
              result: 'PASS',
              score: 1.0,
            },
          ],
          validator_version: 'v1.0.0',
        },
      ],
      version_number: 1,
    },
    generation_run_id: 'run-842-1',
    id: 'qst-842-0599f',
    project_id: 'proj-842',
    sort_order: 5,
    status: 'AVAILABLE',
  },
];
