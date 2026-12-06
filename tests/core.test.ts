import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/core/defaults';
import { lint, hasErrors } from '../src/core/lint';
import { cadenceStatus, connectionRequestDue, dueToday, pickReceipt, threadStatus } from '../src/core/rules';
import { buildMessages, parseVariants } from '../src/core/draft';
import { cleanKey, keyProblem, newDeviceKey, seal, unseal } from '../src/core/vault';
import { routeCompletion } from '../src/core/llm/router';
import { ProviderError } from '../src/core/llm/providers';
import type { Person, Post, Touch } from '../src/core/types';

const voice = DEFAULT_SETTINGS.voice;
const rules = DEFAULT_SETTINGS.rules;
const DAY = 86_400_000;
const NOW = 1_800_000_000_000;

const t = (type: Touch['type'], postId?: string, daysAgo = 1, personId = 'p1'): Touch => ({
  id: Math.random().toString(36), personId, postId, type, at: NOW - daysAgo * DAY,
});
const person: Person = { id: 'p1', name: 'Ann', tier: 'buyer', connected: false, createdAt: 0 };

describe('lint', () => {
  it('flags dashes, semicolons, banned words and praise openers', () => {
    const issues = lint('Great post! This is a game-changer — really; we should talk.', voice);
    const rulesHit = new Set(issues.map((i) => i.rule));
    expect(rulesHit.has('dash')).toBe(true);
    expect(rulesHit.has('semicolon')).toBe(true);
    expect(issues.some((i) => i.match?.toLowerCase() === 'game-changer')).toBe(true);
    expect(issues.some((i) => i.match?.toLowerCase() === 'great post')).toBe(true);
    expect(hasErrors(issues)).toBe(true);
  });
  it('passes clean text and leaves word parts alone', () => {
    const text = 'Your churn point holds in fintech too. Thatched roofs aside, which signal moved first for your team?';
    expect(hasErrors(lint(text, voice))).toBe(false);
  });
  it('flags hashtags', () => {
    expect(lint('Nice work #AI', voice).some((i) => i.rule === 'banned-pattern')).toBe(true);
  });
});

describe('thread rules', () => {
  it('allows one comment, then replies only after author replies, max two', () => {
    expect(threadStatus('x', [], rules).canComment).toBe(true);
    const one = [t('comment', 'x')];
    expect(threadStatus('x', one, rules).canComment).toBe(false);
    expect(threadStatus('x', one, rules).canReply).toBe(false);
    const answered = [...one, t('author_reply', 'x')];
    expect(threadStatus('x', answered, rules).canReply).toBe(true);
    const r1 = [...answered, t('reply', 'x')];
    expect(threadStatus('x', r1, rules).canReply).toBe(false);
    const r2 = [...r1, t('author_reply', 'x'), t('reply', 'x'), t('author_reply', 'x')];
    expect(threadStatus('x', r2, rules).canReply).toBe(false);
  });
});

describe('cadence', () => {
  const posts: Post[] = [
    { id: 'old', personId: 'p1', text: 'a', capturedAt: NOW - 20 * DAY },
    { id: 'new', personId: 'p1', text: 'b', capturedAt: NOW - 2 * DAY },
  ];
  it('blocks a post older than one already touched', () => {
    const s = cadenceStatus('p1', 'old', [t('comment', 'new')], posts, rules, NOW);
    expect(s.allowed).toBe(false);
  });
  it('caps distinct touches per 30 days', () => {
    const touches = [t('comment', 'a'), t('comment', 'b'), t('like', 'c')];
    const s = cadenceStatus('p1', 'new', touches, posts, rules, NOW);
    expect(s.touchesThisMonth).toBe(3);
    expect(s.allowed).toBe(false);
  });
  it('counts a whole thread as one touch', () => {
    const touches = [t('comment', 'new'), t('reply', 'new'), t('reply', 'new')];
    expect(cadenceStatus('p1', 'new', touches, posts, rules, NOW).touchesThisMonth).toBe(1);
  });
});

describe('connection and due list', () => {
  it('queues a request once the author replies', () => {
    expect(connectionRequestDue(person, [t('author_reply', 'x')])).toBe(true);
    expect(connectionRequestDue(person, [t('author_reply', 'x'), t('request')])).toBe(false);
    expect(connectionRequestDue({ ...person, connected: true }, [t('author_reply', 'x')])).toBe(false);
  });
  it('lists requests first', () => {
    const other: Person = { ...person, id: 'p2', name: 'Bo' };
    const due = dueToday([other, person], [t('author_reply', 'x')], rules, NOW);
    expect(due[0].kind).toBe('request');
  });
});

describe('receipts', () => {
  const receipts = [
    { id: 'r1', label: 'fraud', text: 'fraud model', lastUsed: 5 },
    { id: 'r2', label: 'agent', text: 'sales agent', lastUsed: 1 },
  ];
  it('skips receipts until enough plain comments pass, then picks least recent', () => {
    expect(pickReceipt(receipts, [{ ...t('comment'), receiptId: 'r1' }], 4)).toBeNull();
    const plain = [t('comment', 'a', 1), t('comment', 'b', 2), t('comment', 'c', 3), { ...t('comment', 'd', 4), receiptId: 'r1' }];
    expect(pickReceipt(receipts, plain, 4)?.id).toBe('r2');
  });
});

describe('draft helpers', () => {
  it('parses fenced JSON', () => {
    const raw = '```json\n{"variants":[{"angle":"a","text":"one"},{"angle":"b","text":"two"}]}\n```';
    expect(parseVariants(raw).map((v) => v.text)).toEqual(['one', 'two']);
  });
  it('fills the prompt with no leftover placeholders', () => {
    const msgs = buildMessages({ mode: 'comment', author: 'Ann', post: 'Post body', receipt: null, repliesLeftAfterThis: 2 }, voice);
    expect(msgs[1].content).toContain('Post body');
    expect(msgs[1].content).not.toMatch(/\{\{\w+\}\}/);
    const reply = buildMessages({ mode: 'reply', author: 'Ann', post: 'P', myComment: 'C', theirReply: 'R', receipt: null, repliesLeftAfterThis: 0 }, voice);
    expect(reply[1].content).toContain('last reply');
    expect(reply[1].content).not.toMatch(/\{\{\w+\}\}/);
  });
});

describe('vault', () => {
  it('round-trips under a device key and cleans pasted keys', async () => {
    const k = await newDeviceKey();
    const sealed = await seal({ deepseek: 'sk-test' }, k);
    expect(await unseal(sealed, k)).toEqual({ deepseek: 'sk-test' });
    await expect(unseal(sealed, await newDeviceKey())).rejects.toThrow();
    expect(cleanKey('  "sk-abc 123"\n')).toBe('sk-abc123');
    expect(keyProblem('deepseek', 'https://subu53.github.io/touch-base/')).toMatch(/web link/);
    expect(keyProblem('deepseek', 'sk-' + 'x'.repeat(32))).toBeNull();
    expect(keyProblem('deepseek', 'abc0123456789abcdef0123456789')).toMatch(/sk-/);
  });
});

describe('router', () => {
  it('skips providers with no key and falls back on retryable errors', async () => {
    const calls: string[] = [];
    const result = await routeCompletion('comment', [], {
      providers: DEFAULT_SETTINGS.providers,
      route: ['openai', 'deepseek', 'gemini'],
      getKey: (id) => (id === 'openai' ? undefined : 'k'),
      log: () => {},
      completeFn: async (p) => {
        calls.push(p.id);
        if (p.id === 'deepseek') throw new ProviderError('busy', true, 429);
        return { text: 'ok', inTokens: 1, outTokens: 1 };
      },
    });
    expect(calls).toEqual(['deepseek', 'gemini']);
    expect(result.provider).toBe('gemini');
  });
});
