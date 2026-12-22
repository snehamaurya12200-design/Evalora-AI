import type {
  ApiCompareResult,
  ApiEvaluateResult,
  CriterionConfig,
  CriterionKey,
  StrictnessLevel,
} from '../types.ts';

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('Unexpected server response. Please try again.');
  }
  const data = (await res.json()) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}.`);
  }
  return data;
}

export async function requestSingleEvaluation(input: {
  prompt: string;
  responseText: string;
  criteria?: CriterionKey[];
  criteriaConfig?: CriterionConfig[];
  templateName?: string;
  modelLabel?: string;
  strictness: StrictnessLevel;
}): Promise<ApiEvaluateResult> {
  const res = await fetch('/api/evaluate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await parseJsonResponse<{ ok: boolean; evaluation: ApiEvaluateResult }>(res);
  return data.evaluation;
}

export async function requestComparison(input: {
  prompt: string;
  labelA: string;
  labelB: string;
  responseA: string;
  responseB: string;
  criteria?: CriterionKey[];
  criteriaConfig?: CriterionConfig[];
  templateName?: string;
  blindMode?: boolean;
  strictness: StrictnessLevel;
}): Promise<ApiCompareResult> {
  const res = await fetch('/api/compare', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await parseJsonResponse<{ ok: boolean; comparison: ApiCompareResult }>(res);
  return data.comparison;
}
