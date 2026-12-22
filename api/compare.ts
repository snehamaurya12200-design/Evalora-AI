import type { IncomingMessage, ServerResponse } from 'http';
import { EvaluatorApiError, runComparisonEvaluation } from '../server/evaluator.ts';

interface VercelRequest extends IncomingMessage {
  method?: string;
  body?: unknown;
}

interface VercelResponse extends ServerResponse {
  status: (code: number) => VercelResponse;
  json: (payload: unknown) => void;
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  try {
    const { result, validatedInput } = await runComparisonEvaluation(req.body);
    res.status(200).json({ ok: true, input: validatedInput, comparison: result });
  } catch (err) {
    if (err instanceof EvaluatorApiError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    console.error('Unexpected Vercel /api/compare error:', err);
    res.status(500).json({ error: 'Internal comparison error. Please try again.' });
  }
}
