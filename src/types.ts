export const CRITERION_KEYS = [
  'accuracy',
  'relevance',
  'clarity',
  'completeness',
  'helpfulness',
] as const;

export type CriterionKey = (typeof CRITERION_KEYS)[number];

export type StrictnessLevel = 'balanced' | 'strict' | 'lenient';
export type ThemePreference = 'light' | 'dark' | 'system';
export type VerdictType = 'strong' | 'adequate' | 'needs_improvement';
export type ReviewStatus = 'pending' | 'agreed' | 'adjusted' | 'disagreed';
export type NavView =
  | 'dashboard'
  | 'evaluate'
  | 'compare'
  | 'history'
  | 'templates'
  | 'analytics'
  | 'reports'
  | 'settings';

export const CRITERION_META: Record<CriterionKey, { label: string; description: string }> = {
  accuracy: {
    label: 'Accuracy',
    description: 'Factual correctness, logical soundness, and absence of unsupported claims.',
  },
  relevance: {
    label: 'Relevance',
    description: 'Direct alignment with the question asked without filler or evasion.',
  },
  clarity: {
    label: 'Clarity',
    description: 'Readability, clean structure, concise phrasing, and tone consistency.',
  },
  completeness: {
    label: 'Completeness',
    description: 'Coverage of explicit requirements, context, and practical caveats.',
  },
  helpfulness: {
    label: 'Helpfulness',
    description: 'Actionability and real-world usefulness of the response for the reader.',
  },
};

export interface CriterionConfig {
  key: string;
  label: string;
  description: string;
  weight: number;
}

export interface CriterionResult {
  key: string;
  label: string;
  score: number;
  weight: number;
  reason: string;
}

export interface ComparisonCriterionResult {
  key: string;
  label: string;
  weight: number;
  scoreA: number;
  scoreB: number;
}

export interface FlaggedExcerpt {
  quote: string;
  issue: string;
  severity: 'high' | 'medium' | 'low';
}

export interface EvaluationTemplate {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  strictness: StrictnessLevel;
  criteria: CriterionConfig[];
  createdAtMs: number;
  updatedAtMs: number;
}

export const VERDICT_META: Record<VerdictType, { label: string; colorClass: string }> = {
  strong: {
    label: 'Strong',
    colorClass: 'text-[#15803D] dark:text-[#4ADE80]',
  },
  adequate: {
    label: 'Adequate',
    colorClass: 'text-[#B45309] dark:text-[#FBBF24]',
  },
  needs_improvement: {
    label: 'Needs Review',
    colorClass: 'text-[#B91C1C] dark:text-[#F87171]',
  },
};

export const REVIEW_STATUS_META: Record<ReviewStatus, { label: string; colorClass: string }> = {
  pending: {
    label: 'AI Only',
    colorClass: 'text-slate-500 dark:text-slate-400',
  },
  agreed: {
    label: 'Human Agreed',
    colorClass: 'text-[#15803D] dark:text-[#4ADE80]',
  },
  adjusted: {
    label: 'Human Adjusted',
    colorClass: 'text-[#2563EB] dark:text-blue-400',
  },
  disagreed: {
    label: 'Human Disagreed',
    colorClass: 'text-[#B91C1C] dark:text-[#F87171]',
  },
};

export const FIELD_LIMITS = {
  displayName: 100,
  roleTitle: 80,
  organization: 100,
  title: 140,
  prompt: 8000,
  response: 16000,
  label: 80,
  reason: 1200,
  summary: 2000,
  winnerReason: 2500,
  disclaimer: 500,
  humanComment: 1500,
  templateName: 100,
  templateDescription: 400,
  weaknesses: 10,
  suggestions: 10,
  comparePoints: 8,
} as const;

export const AUTOMATED_DISCLAIMER =
  'Automated evaluation is an AI-generated estimate based on the selected rubric and may miss subtle factual errors or domain nuances. Verify high-stakes outputs with human review.';

export interface UserProfile {
  ownerId: string;
  displayName: string;
  email: string;
  photoURL: string;
  roleTitle: string;
  organization: string;
  themePreference: ThemePreference;
  defaultCriteria: CriterionKey[];
  strictness: StrictnessLevel;
  autoSave: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface EvaluationRecord {
  id: string;
  ownerId: string;
  title: string;
  prompt: string;
  responseText: string;
  modelLabel: string;
  selectedCriteria: string[];
  accuracyScore: number;
  relevanceScore: number;
  clarityScore: number;
  completenessScore: number;
  helpfulnessScore: number;
  accuracyReason: string;
  relevanceReason: string;
  clarityReason: string;
  completenessReason: string;
  helpfulnessReason: string;
  overallScore: number;
  verdict: VerdictType;
  summary: string;
  weaknesses: string[];
  suggestions: string[];
  disclaimer: string;
  strictness: StrictnessLevel;
  templateName?: string;
  criterionResults?: CriterionResult[];
  flaggedExcerpts?: FlaggedExcerpt[];
  reviewStatus?: ReviewStatus;
  humanOverallScore?: number;
  humanCriterionScores?: Record<string, number>;
  humanComment?: string;
  reviewedAtMs?: number;
  createdAtMs: number;
  updatedAtMs?: number;
}

export interface ComparisonRecord {
  id: string;
  ownerId: string;
  title: string;
  prompt: string;
  labelA: string;
  labelB: string;
  responseA: string;
  responseB: string;
  selectedCriteria: string[];
  overallScoreA: number;
  overallScoreB: number;
  accuracyScoreA: number;
  relevanceScoreA: number;
  clarityScoreA: number;
  completenessScoreA: number;
  helpfulnessScoreA: number;
  accuracyScoreB: number;
  relevanceScoreB: number;
  clarityScoreB: number;
  completenessScoreB: number;
  helpfulnessScoreB: number;
  strengthsA: string[];
  weaknessesA: string[];
  strengthsB: string[];
  weaknessesB: string[];
  winner: 'A' | 'B' | 'tie';
  winnerReason: string;
  summary: string;
  disclaimer: string;
  strictness: StrictnessLevel;
  templateName?: string;
  criterionResults?: ComparisonCriterionResult[];
  blindMode?: boolean;
  humanPick?: '' | 'A' | 'B' | 'tie';
  createdAtMs: number;
  updatedAtMs?: number;
}

export interface ApiEvaluateResult {
  title: string;
  scores: Record<CriterionKey, number>;
  reasons: Record<CriterionKey, string>;
  criterionResults: CriterionResult[];
  flaggedExcerpts: FlaggedExcerpt[];
  overallScore: number;
  verdict: VerdictType;
  weaknesses: string[];
  suggestions: string[];
  summary: string;
  disclaimer: string;
}

export interface ApiCompareResult {
  title: string;
  scoresA: Record<CriterionKey, number>;
  scoresB: Record<CriterionKey, number>;
  criterionResults: ComparisonCriterionResult[];
  overallScoreA: number;
  overallScoreB: number;
  strengthsA: string[];
  weaknessesA: string[];
  strengthsB: string[];
  weaknessesB: string[];
  winner: 'A' | 'B' | 'tie';
  winnerReason: string;
  summary: string;
  disclaimer: string;
}

export function buildEqualCriteriaConfig(keys: CriterionKey[]): CriterionConfig[] {
  const unique = Array.from(new Set(keys));
  const list = unique.length > 0 ? unique : [...CRITERION_KEYS];
  const baseWeight = Math.floor((100 / list.length) * 10) / 10;
  return list.map((key, idx) => ({
    key,
    label: CRITERION_META[key].label,
    description: CRITERION_META[key].description,
    weight:
      idx === list.length - 1
        ? Math.round((100 - baseWeight * (list.length - 1)) * 10) / 10
        : baseWeight,
  }));
}

export function balanceWeightsTo100(criteria: CriterionConfig[]): CriterionConfig[] {
  if (criteria.length === 0) return criteria;
  const base = Math.floor((100 / criteria.length) * 10) / 10;
  return criteria.map((item, idx) => ({
    ...item,
    weight:
      idx === criteria.length - 1
        ? Math.round((100 - base * (criteria.length - 1)) * 10) / 10
        : base,
  }));
}

export function totalCriteriaWeight(criteria: CriterionConfig[]): number {
  return Math.round(criteria.reduce((sum, c) => sum + (Number.isFinite(c.weight) ? c.weight : 0), 0) * 10) / 10;
}

export function computeWeightedScore(items: Array<{ score: number; weight: number }>): number {
  const totalWeight = items.reduce((sum, item) => sum + item.weight, 0);
  if (totalWeight <= 0) return 0;
  const weighted = items.reduce((sum, item) => sum + (Math.max(0, Math.min(10, item.score)) / 10) * (item.weight / totalWeight), 0);
  return Math.round(Math.max(0, Math.min(100, weighted * 100)));
}

export function getEffectiveScore(record: EvaluationRecord): number {
  if (typeof record.humanOverallScore === 'number' && record.humanOverallScore >= 0) {
    return record.humanOverallScore;
  }
  return record.overallScore;
}

export function getNormalizedCriterionResults(record: EvaluationRecord): CriterionResult[] {
  if (record.criterionResults && record.criterionResults.length > 0) {
    return record.criterionResults;
  }
  const activeKeys = record.selectedCriteria.filter((k): k is CriterionKey =>
    CRITERION_KEYS.includes(k as CriterionKey)
  );
  const weight = activeKeys.length > 0 ? Math.round((100 / activeKeys.length) * 10) / 10 : 20;
  return activeKeys
    .map((key) => ({
      key,
      label: CRITERION_META[key].label,
      score: getCriterionScoreValue(record, key),
      weight,
      reason: getCriterionReasonValue(record, key),
    }))
    .filter((item) => item.score >= 0);
}

export function getNormalizedComparisonResults(record: ComparisonRecord): ComparisonCriterionResult[] {
  if (record.criterionResults && record.criterionResults.length > 0) {
    return record.criterionResults;
  }
  const activeKeys = record.selectedCriteria.filter((k): k is CriterionKey =>
    CRITERION_KEYS.includes(k as CriterionKey)
  );
  const weight = activeKeys.length > 0 ? Math.round((100 / activeKeys.length) * 10) / 10 : 20;
  return activeKeys
    .map((key) => ({
      key,
      label: CRITERION_META[key].label,
      weight,
      scoreA: getCompareScoreA(record, key),
      scoreB: getCompareScoreB(record, key),
    }))
    .filter((item) => item.scoreA >= 0 && item.scoreB >= 0);
}

export function getScoreColorClass(scoreOutOf100: number): string {
  if (scoreOutOf100 >= 80) return 'text-[#15803D] dark:text-[#4ADE80]';
  if (scoreOutOf100 >= 60) return 'text-[#B45309] dark:text-[#FBBF24]';
  return 'text-[#B91C1C] dark:text-[#F87171]';
}

export function getCriterionScoreValue(record: EvaluationRecord, key: CriterionKey): number {
  switch (key) {
    case 'accuracy':
      return record.accuracyScore;
    case 'relevance':
      return record.relevanceScore;
    case 'clarity':
      return record.clarityScore;
    case 'completeness':
      return record.completenessScore;
    case 'helpfulness':
      return record.helpfulnessScore;
  }
}

export function getCriterionReasonValue(record: EvaluationRecord, key: CriterionKey): string {
  switch (key) {
    case 'accuracy':
      return record.accuracyReason;
    case 'relevance':
      return record.relevanceReason;
    case 'clarity':
      return record.clarityReason;
    case 'completeness':
      return record.completenessReason;
    case 'helpfulness':
      return record.helpfulnessReason;
  }
}

export function getCompareScoreA(record: ComparisonRecord, key: CriterionKey): number {
  switch (key) {
    case 'accuracy':
      return record.accuracyScoreA;
    case 'relevance':
      return record.relevanceScoreA;
    case 'clarity':
      return record.clarityScoreA;
    case 'completeness':
      return record.completenessScoreA;
    case 'helpfulness':
      return record.helpfulnessScoreA;
  }
}

export function getCompareScoreB(record: ComparisonRecord, key: CriterionKey): number {
  switch (key) {
    case 'accuracy':
      return record.accuracyScoreB;
    case 'relevance':
      return record.relevanceScoreB;
    case 'clarity':
      return record.clarityScoreB;
    case 'completeness':
      return record.completenessScoreB;
    case 'helpfulness':
      return record.helpfulnessScoreB;
  }
}

export function formatShortDate(ms: number): string {
  if (!ms) return 'Just now';
  return new Date(ms).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateTime(ms: number): string {
  if (!ms) return 'Just now';
  return new Date(ms).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}
