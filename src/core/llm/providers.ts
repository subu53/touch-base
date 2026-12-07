import type { ProviderConfig } from '../types';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface Completion {
  text: string;
  inTokens: number;
  outTokens: number;
}

export class ProviderError extends Error {
  constructor(message: string, public retryable: boolean, public status?: number) {
    super(message);
  }
}

const TIMEOUT_MS = 90_000;

/** Turns a provider failure into a sentence the user acts on. The raw detail stays at the end for support. */
export function explain(status: number, raw: string): string {
  let detail = raw.slice(0, 200);
  try {
    const j = JSON.parse(raw);
    detail = String(j.error?.message ?? j.message ?? j.error ?? detail).slice(0, 200);
  } catch { /* keep raw */ }
  const modelGone = /model|not.?found|does not exist|deprecat|decommission/i.test(detail);
  let msg: string;
  if (status === 401 || status === 403) msg = 'The provider rejected the API key. Paste it again in Settings and click Test.';
  else if (status === 402) msg = 'Your provider account is out of credit. Top it up, or let the route fall back to the next provider.';
  else if (status === 429) msg = 'Rate limit hit. Wait a minute, or add a second provider to the route as a fallback.';
  else if ((status === 404 || status === 400) && modelGone) msg = 'This model name is unknown or retired. Change it in Settings under Model and prices.';
  else if (status >= 500) msg = 'The provider is having an outage. touch-base tries the next provider on your route.';
  else msg = `The provider refused the request (HTTP ${status}).`;
  return `${msg}\nDetail: HTTP ${status} ${detail}`.trim();
}

async function post(url: string, headers: Record<string, string>, body: unknown): Promise<any> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
  } catch (e: any) {
    if (e?.name === 'AbortError') throw new ProviderError('Timed out after 90 seconds.', true);
    throw new ProviderError(
      'Network or CORS block. If the web app fails here, use the Chrome extension or a provider that allows browser calls (Gemini, OpenRouter).',
      true,
    );
  } finally {
    clearTimeout(timer);
  }
  const raw = await res.text();
  if (!res.ok) {
    const retryable = res.status === 429 || res.status >= 500;
    throw new ProviderError(explain(res.status, raw), retryable, res.status);
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new ProviderError('Provider sent a response the app could not read.', true);
  }
}

export async function complete(p: ProviderConfig, apiKey: string, messages: ChatMessage[], maxTokens = 1500): Promise<Completion> {
  if (p.kind === 'anthropic') {
    const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
    const data = await post(
      `${p.baseUrl.replace(/\/$/, '')}/v1/messages`,
      {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      {
        model: p.model,
        max_tokens: maxTokens,
        system,
        messages: messages.filter((m) => m.role !== 'system'),
      },
    );
    const text = (data.content || []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('');
    return { text, inTokens: data.usage?.input_tokens ?? 0, outTokens: data.usage?.output_tokens ?? 0 };
  }

  const data = await post(
    `${p.baseUrl.replace(/\/$/, '')}/chat/completions`,
    { authorization: `Bearer ${apiKey}` },
    { model: p.model, messages, temperature: 0.9, max_tokens: maxTokens },
  );
  const text = data.choices?.[0]?.message?.content ?? '';
  if (!text) throw new ProviderError('Empty answer from the model.', true);
  return { text, inTokens: data.usage?.prompt_tokens ?? 0, outTokens: data.usage?.completion_tokens ?? 0 };
}
