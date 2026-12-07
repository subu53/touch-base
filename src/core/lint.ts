// Style linter. Plain code, no model involved, so it never drifts.

export type Severity = 'error' | 'warn';

export interface LintIssue {
  rule: string;
  message: string;
  severity: Severity;
  match?: string;
  index?: number;
}

export interface LintOptions {
  bannedWords: string[];
  bannedPatterns: string[];
  /** Typical word count from the voice card. Drives the length check. */
  dna?: { targetWords: number } | null;
}

export const DRIFT = 1.8;

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'])/)
    .map((s) => s.trim())
    .filter((s) => s.split(' ').length >= 2);
}

export function lint(text: string, opts: LintOptions): LintIssue[] {
  const issues: LintIssue[] = [];

  for (const m of text.matchAll(/[—–]|\s--\s/g)) {
    issues.push({ rule: 'dash', message: 'Long dash. Use a full stop or a comma.', severity: 'error', match: m[0], index: m.index });
  }
  for (const m of text.matchAll(/;/g)) {
    issues.push({ rule: 'semicolon', message: 'Semicolon. Split into two sentences.', severity: 'error', match: ';', index: m.index });
  }

  for (const word of opts.bannedWords) {
    const w = word.trim();
    if (!w) continue;
    const re = new RegExp(`(?<![\\w-])${escapeRe(w)}(?![\\w-])`, 'gi');
    for (const m of text.matchAll(re)) {
      issues.push({ rule: 'banned-word', message: `Banned word: "${m[0]}"`, severity: 'error', match: m[0], index: m.index });
    }
  }

  for (const pattern of opts.bannedPatterns) {
    let re: RegExp;
    try {
      re = new RegExp(pattern, 'gi');
    } catch {
      continue;
    }
    for (const m of text.matchAll(re)) {
      issues.push({ rule: 'banned-pattern', message: `Banned phrase: "${m[0]}"`, severity: 'error', match: m[0], index: m.index });
    }
  }

  const exclaims = (text.match(/!/g) || []).length;
  if (exclaims > 1) {
    issues.push({ rule: 'exclaim', message: `${exclaims} exclamation marks. Keep one at most.`, severity: 'warn' });
  }

  // Rhetorical triad: "X, Y and Z" built from short parallel items.
  for (const m of text.matchAll(/\b(\w+(?: \w+)?), (\w+(?: \w+)?),? and (\w+(?: \w+)?)\b/g)) {
    issues.push({ rule: 'triad', message: `Group of three: "${m[0]}". Two items or four read more human.`, severity: 'warn', match: m[0], index: m.index });
  }

  const n = text.trim().split(/\s+/).filter(Boolean).length;
  const target = opts.dna?.targetWords ?? 0;
  if (target >= 8 && n > target * DRIFT) {
    issues.push({ rule: 'length', message: `${n} words. You usually write about ${target}. Cut it down.`, severity: 'warn' });
  }

  const sentences = splitSentences(text);
  if (sentences.length >= 3) {
    const lens = sentences.map((s) => s.split(' ').length);
    const mean = lens.reduce((a, b) => a + b, 0) / lens.length;
    const sd = Math.sqrt(lens.reduce((a, b) => a + (b - mean) ** 2, 0) / lens.length);
    if (mean > 0 && sd / mean < 0.25) {
      issues.push({ rule: 'rhythm', message: 'Sentences run at the same length. Vary them.', severity: 'warn' });
    }
    const openers = sentences.map((s) => s.split(' ')[0].toLowerCase());
    const counts = new Map<string, number>();
    openers.forEach((o) => counts.set(o, (counts.get(o) || 0) + 1));
    for (const [o, n] of counts) {
      if (n >= 3) issues.push({ rule: 'openers', message: `${n} sentences open with "${o}".`, severity: 'warn' });
    }
  }

  return issues.sort((a, b) => (a.index ?? 1e9) - (b.index ?? 1e9));
}

export const hasErrors = (issues: LintIssue[]) => issues.some((i) => i.severity === 'error');
