import { describe, expect, it } from 'vitest';
import { assistantGate } from '../../../../worker/assistant/gate/assistantGate';
import type { Env } from '../../../../worker/worker-types';

type FakeEnvOptions = { enabled?: string; allowed?: boolean; onLimit?: (key: string) => void };

function fakeEnv(options: FakeEnvOptions = {}): Env {
  return {
    ASSISTANT_ENABLED: options.enabled ?? 'true',
    ASSISTANT_RATE_LIMIT: {
      limit: async ({ key }: { key: string }) => {
        options.onLimit?.(key);
        return { success: options.allowed ?? true };
      }
    }
  } as unknown as Env;
}

function request(ip?: string): Request {
  return new Request('https://example.test/api/assistant', {
    method: 'POST',
    headers: ip ? { 'CF-Connecting-IP': ip } : {}
  });
}

describe('assistantGate', () => {
  it('refuses with disabled when the kill switch is off or missing, without touching the limiter', async () => {
    const keys: string[] = [];
    const onLimit = (key: string) => keys.push(key);

    expect(await assistantGate(request('1.2.3.4'), fakeEnv({ enabled: 'false', onLimit }))).toEqual(
      {
        pass: false,
        code: 'disabled'
      }
    );
    expect(
      await assistantGate(request('1.2.3.4'), {
        ...fakeEnv({ onLimit }),
        ASSISTANT_ENABLED: undefined
      })
    ).toEqual({
      pass: false,
      code: 'disabled'
    });
    expect(keys).toEqual([]);
  });

  it('refuses with rate_limited when the limiter says no', async () => {
    expect(await assistantGate(request('1.2.3.4'), fakeEnv({ allowed: false }))).toEqual({
      pass: false,
      code: 'rate_limited'
    });
  });

  it('passes and limits by the caller IP, or unknown without one', async () => {
    const keys: string[] = [];
    const env = fakeEnv({ onLimit: (key) => keys.push(key) });

    expect(await assistantGate(request('1.2.3.4'), env)).toEqual({ pass: true });
    await assistantGate(request(), env);
    expect(keys).toEqual(['1.2.3.4', 'unknown']);
  });
});
