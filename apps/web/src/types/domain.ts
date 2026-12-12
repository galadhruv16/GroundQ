import type {
  BlueprintConfiguration,
  GenerationRunStatus,
  PyqAnalysisPattern,
  QuestionStatus,
  ResourceKind,
  ResourceStatus,
  Topic,
  TopicWithSubtopics,
} from '@groundq/contracts';

export type {
  BlueprintConfiguration,
  GenerationRunStatus,
  PyqAnalysisPattern,
  QuestionStatus,
  ResourceKind,
  ResourceStatus,
  Topic,
  TopicWithSubtopics,
};

export interface Project {
  archived_at?: string | null;
  created_at: string;
  description: string | null;
  id: string;
  name: string;
  pdf_count?: number;
  resource_count?: number;
  topic_count?: number;
  updated_at?: string;
}

export interface ProjectInfo {
  created_at: string;
  description: string | null;
  id: string;
  name: string;
}

export interface ResourceItem {
  checksum_sha256: string;
  created_at: string;
  evidence_summary?: string;
  evidence_tokens?: number;
  failure_reason?: string;
  file_extension?: string;
  file_size_bytes: number;
  id: string;
  metadata?: Record<string, unknown>;
  original_filename: string;
  page_count: number | null;
  processing_stage?: string;
  resource_kind: ResourceKind;
  status: ResourceStatus;
  storage_path: string;
}

export interface ProcessingRunItem {
  chunking_version?: string;
  completed_at?: string;
  error_message?: string;
  id: string;
  metadata?: Record<string, unknown>;
  parser_version?: string;
  started_at?: string;
  status: string;
}

export interface DrawerStatusDetails {
  avg_token_length?: number;
  chunk_count?: number;
  processing_run?: ProcessingRunItem | null;
  processing_runs?: ProcessingRunItem[];
}

export type TopicItem = Topic;

export interface EvidenceChunk {
  chunk_id: string;
  chunk_index: number;
  confidence: number;
  page_number: number | null;
  resource_id: string;
  resource_name: string;
  section_title: string | null;
  source: string;
  text: string;
}

export interface QuestionOption {
  explanation?: string | null;
  id?: string;
  is_correct: boolean;
  option_index?: number;
  option_text: string;
  sort_order?: number;
}

export interface QuestionSourceRef {
  chunk_id: string;
  evidence_text?: string | null;
  id?: string;
  relevance_score?: number | null;
  resource_chunks?: {
    id?: string;
    page_number?: number | null;
    resource_id?: string;
    resources?: { original_filename?: string } | null;
  } | null;
}

export interface QuestionValidationCheck {
  check_type: string;
  evidence: Record<string, unknown> | null;
  id: string;
  reason: string | null;
  result: string;
  score: number | null;
}

export interface QuestionValidationRun {
  id: string;
  overall_result: string;
  status: string;
  validation_checks: QuestionValidationCheck[];
  validator_version: string;
}

export interface QuestionVersionData {
  bloom_levels?: { level_number?: number; name: string; slug: string } | null;
  difficulty_levels?: { name: string; slug: string } | null;
  explanation?: string | null;
  id?: string;
  model_answer?: string | null;
  options?: QuestionOption[];
  origin?: string;
  question_options?: QuestionOption[];
  question_source_refs?: QuestionSourceRef[];
  question_styles?: { name: string; slug: string } | null;
  question_text: string;
  question_types?: { name: string; slug: string } | null;
  rubric_criteria?: string[] | null;
  topic_id?: string | null;
  topics?: { name: string } | null;
  validation_runs?: QuestionValidationRun[];
  version_number?: number;
}

export interface QuestionItem {
  archived_at?: string | null;
  created_at?: string;
  current_version?: QuestionVersionData | null;
  generation_run_id?: string | null;
  id: string;
  project_id?: string;
  sort_order: number;
  status: QuestionStatus;
}

export interface GenerationRunItem {
  accepted_count?: number;
  blueprint_id?: string | null;
  blueprint_snapshot?: BlueprintConfiguration;
  completed_at?: string | null;
  created_at: string;
  error_message?: string | null;
  id: string;
  model_name?: string;
  model_provider?: string;
  project_id?: string;
  requested_count: number;
  review_count?: number;
  started_at?: string | null;
  status: GenerationRunStatus;
}

export type PyqPatternItem = PyqAnalysisPattern;

export type InferenceProvider = 'gemini' | 'groq' | 'ollama';

export interface InferenceEngineOption {
  badge: string;
  description: string;
  id: InferenceProvider;
  model: string;
  name: string;
}

export const INFERENCE_ENGINE_OPTIONS: InferenceEngineOption[] = [
  {
    badge: 'RECOMMENDED · CLOUD',
    description:
      'Instantaneous (1–3s) pedagogical synthesis with 500 RPD free quota and strong JSON schema adherence.',
    id: 'gemini',
    model: 'gemini-flash-lite-latest',
    name: 'Google Gemini Flash-Lite',
  },
  {
    badge: 'HIGH QUOTA · 14,400 RPD',
    description:
      'Ultra-fast Llama 3.3 70B inference on Groq Cloud with high daily rate limits for heavy iteration.',
    id: 'groq',
    model: 'llama-3.3-70b-versatile',
    name: 'Groq Cloud (Llama 3.3 70B)',
  },
  {
    badge: 'LOCAL · 100% PRIVATE',
    description:
      'Runs completely offline on local Ollama hardware. Zero external API calls or cloud data transfer.',
    id: 'ollama',
    model: 'qwen2.5:7b',
    name: 'Local Ollama (Qwen 2.5)',
  },
];
