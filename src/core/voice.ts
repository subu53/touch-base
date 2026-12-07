// The local voice engine. Plain code: habits measured from the user's own writing,
// a bank of their real comments, and retrieval by keyword overlap. No model, no server.
import type { BankEntry, EditRecord, Move, Person, Touch, VoiceDna, VoiceSettings, Worldview } from './types';

const STOP = new Set(
  'a an and are as at be but by for from has have i if in into is it its me my of on or our so than the their them then there these they this to was we were what when which who will with you your not no do does did all any more most out about over also only one how why'.split(' '),
);

export const words = (t: string) => t.trim().split(/\s+/).filter(Boolean);

const sentences = (t: string) =>
  t.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => words(s).length > 0);

/** Content words, lowercased, for tagging and retrieval. */
export function tagsOf(text: string, max = 12): string[] {
  const counts = new Map<string, number>();
  for (const w of text.toLowerCase().match(/[a-z][a-z0-9'-]{2,}/g) ?? []) {
    const k = w.replace(/'s$/, '').replace(/(?<=\w{3})(ies)$/, 'y').replace(/(?<=\w{3})s$/, '');
    if (STOP.has(k)) continue;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, max).map(([k]) => k);
}

const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

/** Measures habits from real writing. Medians, so one odd comment does not skew the card. */
export function computeDna(texts: string[], keepHabits: string[] = []): VoiceDna | null {
  const clean = texts.map((t) => t.trim()).filter((t) => words(t).length >= 4);
  if (!clean.length) return null;
  const all = clean.join(' ');
  const sents = clean.flatMap(sentences);
  const contractionRate = (all.match(/\b\w+'(s|t|re|ve|ll|d|m)\b/gi) ?? []).length / Math.max(1, words(all).length);
  const qRate = clean.filter((t) => t.includes('?')).length / clean.length;
  const firstWords = clean.map((t) => words(t)[0]?.toLowerCase().replace(/[^a-z']/g, '') ?? '').filter(Boolean);
  const top = [...new Set(firstWords)].slice(0, 3);
  return {
    targetWords: median(clean.map((t) => words(t).length)),
    sentenceWords: median(sents.map((s) => words(s).length)),
    contractions: contractionRate > 0.015 ? 'often' : 'rarely',
    questions: qRate >= 0.5 ? 'often' : 'rarely',
    openers: top.length ? `often opens with: ${top.join(', ')}` : '',
    habits: keepHabits,
  };
}

/** Compact card for the prompt, roughly 60 to 150 tokens. */
export function dnaText(d: VoiceDna | null): string {
  if (!d) return '';
  const lines = [
    `- Typical length: about ${d.targetWords} words. Stay within 1.5 times of it.`,
    `- Typical sentence: about ${d.sentenceWords} words, mixed with shorter ones.`,
    `- Contractions: ${d.contractions === 'often' ? "uses them (it's, don't)" : 'rarely uses them'}.`,
    `- Questions: ${d.questions === 'often' ? 'usually asks one' : 'asks only when it earns its place'}.`,
  ];
  if (d.openers) lines.push(`- ${d.openers[0].toUpperCase()}${d.openers.slice(1)}.`);
  d.habits.filter(Boolean).forEach((h) => lines.push(`- ${h}`));
  return lines.join('\n');
}

export function worldviewText(w: Worldview): string {
  const parts: string[] = [];
  if (w.building.trim()) parts.push(`What I am building now: ${w.building.trim()}`);
  if (w.opinions.trim()) parts.push(`Opinions I hold: ${w.opinions.trim()}`);
  if (w.experiences.trim()) parts.push(`Real experiences I can draw on: ${w.experiences.trim()}`);
  return parts.join('\n');
}

/** Word-level edit distance as a share of the longer text. 0 = untouched, 1 = rewritten. */
export function changedRatio(a: string, b: string): number {
  const x = words(a.toLowerCase());
  const y = words(b.toLowerCase());
  if (!x.length && !y.length) return 0;
  let prev = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const cur = [i];
    for (let j = 1; j <= y.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[y.length] / Math.max(x.length, y.length);
}

export const PROMOTE_AT = 0.25;

/**
 * Anti-collapse rule: an untouched AI draft never enters the bank.
 * Only the user's own words, or a draft they rewrote by 25% or more.
 */
export function shouldPromote(generated: string, final: string, fromSeed: boolean): boolean {
  return fromSeed || changedRatio(generated, final) >= PROMOTE_AT;
}

/** Picks the closest real examples: tag overlap with the post, a nudge for the wanted move, a small one for recency. */
export function pickExamples(bank: BankEntry[], postText: string, k = 3, move?: Move): BankEntry[] {
  if (!bank.length) return [];
  const want = new Set(tagsOf(postText, 25));
  const newest = Math.max(...bank.map((b) => b.at));
  const scored = bank.map((b) => {
    const overlap = b.tags.filter((t) => want.has(t)).length;
    const own = b.source === 'own' ? 0.5 : 0;
    const fresh = newest ? (b.at / newest) * 0.3 : 0;
    return { b, s: overlap + own + fresh + (move && b.move === move ? 1 : 0) };
  });
  scored.sort((p, q) => q.s - p.s);
  // Among relevant entries, keep the moves varied so the model sees range, not one template.
  const out: BankEntry[] = [];
  const seen = new Set<Move>();
  for (const { b, s } of scored) if (out.length < k && s >= 1 && !seen.has(b.move)) { out.push(b); seen.add(b.move); }
  for (const { b } of scored) if (out.length < k && !out.includes(b)) out.push(b);
  return out;
}

/** Rough guess at the move of a comment the user wrote, for tagging. */
export function guessMove(text: string): Move {
  const t = text.toLowerCase();
  if (/\b(but|disagree|edge case|counter|push back|unless|the catch)\b/.test(t)) return 'tension';
  if (/\b(when i|we once|last (year|month|week)|i remember|years ago)\b/.test(t)) return 'story';
  if (t.trim().endsWith('?')) return 'question';
  return 'experience';
}

export const newEntry = (text: string, source: BankEntry['source'], move?: Move): BankEntry => ({
  id: crypto.randomUUID(),
  text: text.trim(),
  move: move ?? guessMove(text),
  tags: tagsOf(text),
  source,
  at: Date.now(),
});

export const BANK_MAX = 40;

/** Adds to the bank, newest first, deduped, capped. */
export function addToBank(bank: BankEntry[], entry: BankEntry): BankEntry[] {
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
  const rest = bank.filter((b) => norm(b.text) !== norm(entry.text));
  return [entry, ...rest].slice(0, BANK_MAX);
}

export function recordEdit(voice: VoiceSettings, generated: string, final: string, fromSeed: boolean, move?: Move): VoiceSettings {
  const changed = changedRatio(generated, final);
  const edits: EditRecord[] = [{ id: crypto.randomUUID(), generated, final, changed, at: Date.now() }, ...voice.edits].slice(0, 50);
  let bank = voice.bank;
  if (shouldPromote(generated, final, fromSeed)) bank = addToBank(bank, newEntry(final, fromSeed ? 'own' : 'edited', move));
  return { ...voice, edits, bank };
}

/** Edited comments waiting for a voice review. Counts only real rewrites. */
export const pendingReview = (v: VoiceSettings) =>
  v.edits.filter((e) => e.changed >= PROMOTE_AT).length - v.editsReviewed;

export const REVIEW_EVERY = 10;

/** Moves old free-form samples into the bank once, and fills missing fields. */
export function migrateVoice(v: Partial<VoiceSettings>): Pick<VoiceSettings, 'bank' | 'samples' | 'dna' | 'worldview' | 'edits' | 'editsReviewed'> {
  let bank = v.bank ?? [];
  const samples = v.samples ?? [];
  for (const s of samples) if (s.trim()) bank = addToBank(bank, newEntry(s, 'own'));
  return {
    bank,
    samples: [],
    dna: v.dna ?? computeDna(bank.map((b) => b.text)),
    worldview: { building: '', opinions: '', experiences: '', ...(v.worldview ?? {}) },
    edits: v.edits ?? [],
    editsReviewed: v.editsReviewed ?? 0,
  };
}

// ---------- relationship warmth ----------

export interface Warmth {
  stage: 'first' | 'seen' | 'warm' | 'connected';
  line: string;
}

export function warmthOf(person: Person | undefined, touches: Touch[]): Warmth {
  if (!person) return { stage: 'first', line: 'First contact. You do not know them yet. Grounded and respectful, no false familiarity.' };
  const theirs = touches.filter((t) => t.personId === person.id);
  const replied = theirs.some((t) => t.type === 'author_reply');
  const mine = theirs.filter((t) => ['comment', 'reply', 'like', 'question', 'dm'].includes(t.type)).length;
  if (person.connected && replied) return { stage: 'connected', line: 'Connected, and they have talked with you before. Warm and direct, like a colleague.' };
  if (replied) return { stage: 'warm', line: 'They have replied to you before. Warmer and conversational, still no inside jokes.' };
  if (mine > 0) return { stage: 'seen', line: `You have touched their posts ${mine} time(s), with no reply yet. Friendly, grounded, no assumed rapport.` };
  return { stage: 'first', line: 'First contact. You do not know them yet. Grounded and respectful, no false familiarity.' };
}

export function personText(p: Person | undefined): string {
  if (!p) return '';
  const parts: string[] = [];
  if (p.headline) parts.push(`Headline: ${p.headline}`);
  if (p.focus) parts.push(`What they focus on now: ${p.focus}`);
  if (p.detail) parts.push(`A real detail they shared: ${p.detail}`);
  if (p.respect) parts.push(`Why I respect them: ${p.respect}`);
  if (p.notes) parts.push(`My notes: ${p.notes}`);
  return parts.join('\n');
}

/** Threads where the author answered you. The number touch-base exists to grow. */
export function conversationsStarted(touches: Touch[], since = 0): number {
  return new Set(touches.filter((t) => t.type === 'author_reply' && t.at >= since).map((t) => t.postId ?? t.id)).size;
}
