export type CheckResultStatus = 'PASS' | 'FAIL' | 'WARNING' | 'NOT_APPLICABLE';
export type ValidationOverallResult = 'PASS' | 'FAIL' | 'REVIEW';
export type DuplicateDecision = 'DUPLICATE' | 'NOT_DUPLICATE' | 'REVIEW';

export interface ValidationCheckRecord {
  check_type:
    | 'GROUNDING'
    | 'BLOOM_ALIGNMENT'
    | 'STYLE_ALIGNMENT'
    | 'STRUCTURAL'
    | 'MCQ_VALIDITY'
    | 'DUPLICATE';
  evidence: Record<string, unknown>;
  reason: string;
  result: CheckResultStatus;
  score: number | null;
}

export interface PriorQuestionItem {
  embedding?: number[] | null;
  stem: string;
  versionId?: string;
}

export interface DuplicateEvaluationResult {
  check: ValidationCheckRecord;
  decision: DuplicateDecision;
  matchedStem: string | null;
  matchedVersionId: string | null;
  maxSimilarity: number;
  method: 'embedding_cosine' | 'lexical_jaccard';
}

export interface QuestionValidationSummary {
  checks: ValidationCheckRecord[];
  duplicate: DuplicateEvaluationResult;
  groundingScore: number;
  overallResult: ValidationOverallResult;
  validatorVersion: string;
}

export const VALIDATOR_VERSION = 'v1.2.0';
export const DUPLICATE_THRESHOLD = 0.82;
export const DUPLICATE_REVIEW_THRESHOLD = 0.68;
