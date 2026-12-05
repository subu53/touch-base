import type { LlmCall, ProviderConfig, Task } from '../types';
import { complete, ProviderError, type ChatMessage, type Completion } from './providers';

export interface RouteResult extends Completion {
  provider: string;
  model: string;
}

export interface RouterDeps {
  providers: ProviderConfig[];
  route: string[];
  getKey: (providerId: string) => string | undefined;
  log: (call: LlmCall) => void;
  completeFn?: typeof complete;
}

const uid = () => crypto.randomUUID();

export function costOf(p: ProviderConfig, inTok: number, outTok: number): number {
  return ((p.priceInPerM ?? 0) * inTok + (p.priceOutPerM ?? 0) * outTok) / 1_000_000;
}

/** Tries each provider on the route in order. Moves on when a provider has no key or fails with a retryable error. */
export async function routeCompletion(task: Task, messages: ChatMessage[], deps: RouterDeps): Promise<RouteResult> {
  const run = deps.completeFn ?? complete;
  const errors: string[] = [];
  for (const id of deps.route) {
    const p = deps.providers.find((x) => x.id === id);
    const key = deps.getKey(id);
    if (!p || !key) continue;
    const t0 = performance.now();
    try {
      const r = await run(p, key, messages);
      deps.log({
        id: uid(), task, provider: p.id, model: p.model, inTokens: r.inTokens, outTokens: r.outTokens,
        costUsd: costOf(p, r.inTokens, r.outTokens), ms: Math.round(performance.now() - t0), ok: true, at: Date.now(),
      });
      return { ...r, provider: p.id, model: p.model };
    } catch (e: any) {
      const msg = e?.message ?? String(e);
      deps.log({
        id: uid(), task, provider: p.id, model: p.model, inTokens: 0, outTokens: 0, costUsd: 0,
        ms: Math.round(performance.now() - t0), ok: false, error: msg, at: Date.now(),
      });
      errors.push(`${p.label}: ${msg}`);
      if (e instanceof ProviderError && !e.retryable && e.status !== 401 && e.status !== 402) break;
    }
  }
  if (!errors.length) throw new Error('No provider on this route has a key. Add one in Settings.');
  throw new Error(errors.join('\n'));
}
