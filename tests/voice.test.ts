import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/core/defaults';
import { buildMessages, parseVariants } from '../src/core/draft';
import { hasErrors, lint } from '../src/core/lint';
import { explain } from '../src/core/llm/providers';
import { CAL_ROUNDS, BLANK_DNA, parseSuggestions, SAMPLE_DRAFTS } from '../src/core/calibrate';
import {
  addToBank, changedRatio, computeDna, conversationsStarted, migrateVoice, newEntry, pendingReview,
  pickExamples, recordEdit, shouldPromote, warmthOf,
} from '../src/core/voice';
import type { Person, Touch, VoiceSettings } from '../src/core/types';

const voice: VoiceSettings = { ...DEFAULT_SETTINGS.voice };

describe('edit diff and anti-collapse', () => {
  it('measures word changes', () => {
    expect(changedRatio('one two three four', 'one two three four')).toBe(0);
    expect(changedRatio('one two three four', 'one two five four')).toBeCloseTo(0.25);
    expect(changedRatio('a b', 'x y z w')).toBe(1);
  });
  it('never promotes an untouched AI draft, promotes real rewrites and seeded drafts', () => {
    const d = 'We read every ticket by hand and found the one screen behind most of them.';
    expect(shouldPromote(d, d, false)).toBe(false);
    expect(shouldPromote(d, d.replace('every ticket by hand', 'two hundred tickets ourselves'), false)).toBe(true);
    expect(shouldPromote(d, d, true)).toBe(true);
  });
  it('records edits and only banks rewrites', () => {
    const d = 'Reading tickets by hand beats any dashboard for finding the broken step.';
    let v = recordEdit(voice, d, d, false, 'experience');
    expect(v.bank).toHaveLength(0);
    expect(v.edits).toHaveLength(1);
    v = recordEdit(v, d, 'Our team found the broken step only after reading tickets ourselves for a week.', false, 'experience');
    expect(v.bank).toHaveLength(1);
    expect(v.bank[0].source).toBe('edited');
    expect(pendingReview(v)).toBe(1);
  });
});

describe('comment bank retrieval', () => {
  it('picks the closest examples with varied moves', () => {
    let bank = [
      newEntry('Pricing pages lose more deals than sales calls ever do in my data.', 'own', 'experience'),
      newEntry('How did your support team find the onboarding screen behind the tickets?', 'own', 'question'),
      newEntry('Chess openings teach kids patience faster than any lecture.', 'own', 'story'),
      newEntry('The catch with ticket backlogs is regulated steps you cannot remove.', 'own', 'tension'),
    ];
    bank = addToBank(bank, bank[0]);
    expect(bank).toHaveLength(4);
    const picked = pickExamples(bank, 'Our support backlog of tickets came from one onboarding screen.', 3);
    expect(picked).toHaveLength(3);
    expect(picked.slice(0, 2).map((p) => p.move).sort()).toEqual(['question', 'tension']);
    expect(picked.slice(0, 2).map((p) => p.text)).not.toContain('Chess openings teach kids patience faster than any lecture.');
  });
});

describe('voice card', () => {
  it('measures habits from real writing', () => {
    const d = computeDna([
      "Two weeks in and we've already cut the queue in half. What broke first for you?",
      "We don't track vanity metrics anymore. Reply rate is the only number I watch.",
      "Tried this with a client last year. It's slower at first, then it compounds?",
    ])!;
    expect(d.targetWords).toBeGreaterThan(10);
    expect(d.contractions).toBe('often');
    expect(d.questions).toBe('often');
  });
  it('moves legacy samples into the bank once', () => {
    const m = migrateVoice({ samples: ['I write short comments with one number in them.'] });
    expect(m.bank).toHaveLength(1);
    expect(m.samples).toHaveLength(0);
    expect(m.dna).not.toBeNull();
    expect(m.worldview.building).toBe('');
  });
  it('calibration rounds produce a usable card', () => {
    let d = BLANK_DNA;
    for (const r of CAL_ROUNDS) d = r.options[0].apply(d);
    expect(d.targetWords).toBe(25);
    expect(d.questions).toBe('often');
  });
});

describe('prompts', () => {
  it('carries seed, warmth, voice card and examples with no leftover placeholders', () => {
    const v: VoiceSettings = {
      ...voice,
      dna: computeDna(['We cut the backlog by reading tickets ourselves for a week.', 'Reply rate is the only number I watch now.']),
      worldview: { building: 'An AI sales agent', opinions: '', experiences: '' },
      bank: [newEntry('Reading tickets by hand beats any dashboard for support work.', 'own', 'experience')],
    };
    for (const mode of ['comment', 'reply'] as const) {
      const msgs = buildMessages(
        { mode, author: 'Ann', post: 'Support tickets doubled last month.', myComment: 'x', theirReply: 'y', receipt: null, repliesLeftAfterThis: 1, seed: 'tickets are a product bug', warmth: warmthOf(undefined, []) },
        v,
      );
      const body = msgs[1].content;
      expect(body).not.toMatch(/\{\{\w+\}\}/);
      expect(body).toContain('tickets are a product bug');
      expect(body).toContain('First contact');
      expect(body).toContain('An AI sales agent');
      expect(body).toContain('REAL COMMENTS THEY WROTE');
    }
  });
  it('assigns moves when the model leaves them out', () => {
    const out = parseVariants('{"variants":[{"text":"a b c"},{"text":"d e f"},{"move":"tension","text":"g h i"}]}');
    expect(out.map((v) => v.move)).toEqual(['experience', 'question', 'tension']);
  });
});

describe('linter upgrades', () => {
  it('flags triads and length drift as warnings', () => {
    const issues = lint('We need speed, focus and grit here.', { ...voice, dna: { ...BLANK_DNA, targetWords: 10 } });
    expect(issues.some((i) => i.rule === 'triad')).toBe(true);
    const long = Array.from({ length: 30 }, () => 'word').join(' ');
    expect(lint(long, { ...voice, dna: { ...BLANK_DNA, targetWords: 10 } }).some((i) => i.rule === 'length')).toBe(true);
  });
  it('sample drafts pass the default style rules', () => {
    for (const d of SAMPLE_DRAFTS) expect(hasErrors(lint(d.text, voice))).toBe(false);
  });
});

describe('relationships', () => {
  const p: Person = { id: 'p', name: 'Ann', tier: 'buyer', connected: false, createdAt: 0 };
  const t = (type: Touch['type'], postId = 'x'): Touch => ({ id: Math.random().toString(36), personId: 'p', postId, type, at: 1 });
  it('warms up with history', () => {
    expect(warmthOf(p, []).stage).toBe('first');
    expect(warmthOf(p, [t('comment')]).stage).toBe('seen');
    expect(warmthOf(p, [t('comment'), t('author_reply')]).stage).toBe('warm');
  });
  it('counts conversations once per thread', () => {
    expect(conversationsStarted([t('author_reply', 'a'), t('author_reply', 'a'), t('author_reply', 'b')])).toBe(2);
  });
});

describe('provider errors and review', () => {
  it('explains common failures in plain words', () => {
    expect(explain(401, '{"error":{"message":"bad key"}}')).toMatch(/rejected the API key/);
    expect(explain(402, '')).toMatch(/out of credit/);
    expect(explain(429, '')).toMatch(/Rate limit/);
    expect(explain(404, '{"error":{"message":"The model x does not exist"}}')).toMatch(/model name/);
  });
  it('parses voice suggestions', () => {
    expect(parseSuggestions('```json\n{"suggestions":[{"habit":"Cut the first sentence","why":"#1 #3"}]}\n```')).toHaveLength(1);
  });
});
