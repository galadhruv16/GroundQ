import type { QuestionStatus } from '@groundq/contracts';

export type BloomSlug =
  'remember' | 'understand' | 'apply' | 'analyze' | 'evaluate' | 'create';

export interface BloomMeta {
  badge: string;
  description: string;
  level: number;
  name: string;
  shortLabel: string;
  slug: BloomSlug;
  studioLabel: string;
}

export const BLOOM_LEVELS: BloomMeta[] = [
  {
    badge: 'L1',
    description: 'Recall facts, definitions, and fundamental concepts',
    level: 1,
    name: 'Remember',
    shortLabel: 'L1 · Remember',
    slug: 'remember',
    studioLabel: 'L1: Remember',
  },
  {
    badge: 'L2',
    description: 'Explain ideas, compare principles, and interpret meaning',
    level: 2,
    name: 'Understand',
    shortLabel: 'L2 · Understand',
    slug: 'understand',
    studioLabel: 'L2: Understand',
  },
  {
    badge: 'L3',
    description: 'Use methods and concepts in concrete technical situations',
    level: 3,
    name: 'Apply',
    shortLabel: 'L3 · Apply',
    slug: 'apply',
    studioLabel: 'L3: Apply',
  },
  {
    badge: 'L4',
    description:
      'Deconstruct mechanisms, identify causes, and trace edge cases',
    level: 4,
    name: 'Analyze',
    shortLabel: 'L4 · Analyze',
    slug: 'analyze',
    studioLabel: 'L4: Analyze (Core)',
  },
  {
    badge: 'L5',
    description:
      'Judge trade-offs, critique architectures, and justify decisions',
    level: 5,
    name: 'Evaluate',
    shortLabel: 'L5 · Evaluate',
    slug: 'evaluate',
    studioLabel: 'L5: Evaluate',
  },
  {
    badge: 'L6',
    description: 'Synthesize original designs, protocols, or solutions',
    level: 6,
    name: 'Create',
    shortLabel: 'L6 · Create',
    slug: 'create',
    studioLabel: 'L6: Synthesize',
  },
];

export const BLOOM_BY_SLUG: Record<string, BloomMeta> = Object.fromEntries(
  BLOOM_LEVELS.map((b) => [b.slug, b]),
);

export const DIFFICULTY_META: Record<
  string,
  { badgeClass: string; label: string; slug: 'easy' | 'medium' | 'hard' }
> = {
  easy: {
    badgeClass: 'bg-secondary/10 text-secondary border-secondary/20',
    label: 'Easy',
    slug: 'easy',
  },
  medium: {
    badgeClass: 'bg-primary-container/60 text-primary border-primary/20',
    label: 'Medium',
    slug: 'medium',
  },
  hard: {
    badgeClass: 'bg-error-container/60 text-on-error-container border-error/20',
    label: 'Hard',
    slug: 'hard',
  },
};

export const QUESTION_TYPE_LABELS: Record<string, string> = {
  mcq: 'Multiple Choice',
  short_answer: 'Short Answer',
  long_answer: 'Long Answer',
  scenario: 'Scenario Analysis',
};

export const QUESTION_STATUS_META: Record<
  QuestionStatus,
  { badgeClass: string; label: string }
> = {
  ACCEPTED: {
    badgeClass: 'bg-secondary/10 text-secondary border-secondary/30',
    label: 'ACCEPTED',
  },
  AVAILABLE: {
    badgeClass: 'bg-primary-container/50 text-primary border-primary/20',
    label: 'AVAILABLE',
  },
  FLAGGED: {
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
    label: 'FLAGGED',
  },
  REJECTED: {
    badgeClass: 'bg-error-container/60 text-on-error-container border-error/30',
    label: 'REJECTED',
  },
};

export function getBloomMeta(slug?: string | null): BloomMeta {
  const key = (slug || 'understand').toLowerCase();
  return BLOOM_BY_SLUG[key] ?? BLOOM_LEVELS[1]!;
}

export function getDifficultyMeta(slug?: string | null) {
  const key = (slug || 'medium').toLowerCase();
  return DIFFICULTY_META[key] ?? DIFFICULTY_META.medium!;
}

export function getQuestionTypeLabel(slug?: string | null): string {
  const key = (slug || 'mcq').toLowerCase();
  return QUESTION_TYPE_LABELS[key] ?? (slug || 'MCQ');
}
