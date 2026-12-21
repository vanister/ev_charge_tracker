import type { Env } from '../../worker-types';

export type GateOutcome = { pass: true } | { pass: false; code: 'disabled' | 'rate_limited' };

// Runs before the body is read, so a refused request costs almost nothing
export async function assistantGate(request: Request, env: Env): Promise<GateOutcome> {
  if (env.ASSISTANT_ENABLED !== 'true') {
    return { pass: false, code: 'disabled' };
  }

  const key = request.headers.get('CF-Connecting-IP') || 'unknown';
  const { success } = await env.ASSISTANT_RATE_LIMIT.limit({ key });

  const outcome: GateOutcome = success ? { pass: true } : { pass: false, code: 'rate_limited' };

  return outcome;
}
