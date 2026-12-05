import commentTpl from '../../prompts/comment.md?raw';
import replyTpl from '../../prompts/reply.md?raw';
import { hasErrors, lint, type LintIssue } from './lint';
import type { ChatMessage } from './llm/providers';
import type { Receipt, VoiceSettings } from './types';

export interface Variant {
  angle: string;
  text: string;
  issues: LintIssue[];
}

export interface DraftInput {
  mode: 'comment' | 'reply';
  author: string;
  post: string;
  myComment?: string;
  theirReply?: string;
  receipt: Receipt | null;
  repliesLeftAfterThis: number;
}

export function fill(tpl: string, vars: Record<string, string>): string {
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? '');
}

export function buildMessages(input: DraftInput, voice: VoiceSettings, feedback = ''): ChatMessage[] {
  const samples = voice.samples.filter(Boolean).length
    ? `\nEXAMPLES OF THEIR OWN WRITING (match the voice, never copy):\n${voice.samples.filter(Boolean).map((s) => `- ${s}`).join('\n')}\n`
    : '';
  const vars: Record<string, string> = {
    about: voice.about || 'A professional who comments to build real relationships.',
    banned: voice.bannedWords.join(', '),
    samples,
    author: input.author,
    post: input.post.slice(0, 6000),
    my_comment: input.myComment ?? '',
    their_reply: input.theirReply ?? '',
    receipt_rule: input.receipt
      ? `Mention this piece of your own work in one short clause, only as it relates to their point: "${input.receipt.text}". Never lead with it.`
      : 'Do not mention your own work or results in this comment.',
    close_rule:
      input.repliesLeftAfterThis > 0
        ? 'Leave a light opening for them to answer, without forcing a question.'
        : 'This is your last reply in this thread. Close warmly. Do not ask a question.',
    feedback: feedback ? `\nYOUR LAST DRAFTS BROKE THESE RULES. FIX THEM:\n${feedback}\n` : '',
  };
  const tpl = input.mode === 'comment' ? commentTpl : replyTpl;
  return [
    { role: 'system', content: 'You are a precise ghostwriter. You follow every rule and answer with valid JSON only.' },
    { role: 'user', content: fill(tpl, vars) },
  ];
}

export function parseVariants(raw: string): { angle: string; text: string }[] {
  const cleaned = raw.replace(/```(?:json)?/g, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('Model did not return JSON.');
  const data = JSON.parse(cleaned.slice(start, end + 1));
  const list = Array.isArray(data.variants) ? data.variants : [];
  const out = list
    .map((v: any) => ({ angle: String(v.angle ?? '').trim(), text: String(v.text ?? '').trim() }))
    .filter((v: { text: string }) => v.text.length > 0);
  if (!out.length) throw new Error('Model returned no drafts.');
  return out.slice(0, 3);
}

export function lintVariants(list: { angle: string; text: string }[], voice: VoiceSettings): Variant[] {
  return list.map((v) => ({ ...v, issues: lint(v.text, voice) }));
}

export function feedbackFor(variants: Variant[]): string {
  const msgs = new Set<string>();
  variants.forEach((v) => v.issues.filter((i) => i.severity === 'error').forEach((i) => msgs.add(i.message)));
  return [...msgs].map((m) => `- ${m}`).join('\n');
}

/** Draft, lint, and retry once with the broken rules named. */
export async function draft(
  input: DraftInput,
  voice: VoiceSettings,
  ask: (messages: ChatMessage[]) => Promise<string>,
): Promise<{ variants: Variant[]; retried: boolean }> {
  let variants = lintVariants(parseVariants(await ask(buildMessages(input, voice))), voice);
  if (variants.every((v) => hasErrors(v.issues))) {
    try {
      const second = lintVariants(parseVariants(await ask(buildMessages(input, voice, feedbackFor(variants)))), voice);
      const score = (vs: Variant[]) => vs.filter((v) => !hasErrors(v.issues)).length;
      if (score(second) >= score(variants)) variants = second;
      return { variants, retried: true };
    } catch {
      return { variants, retried: true };
    }
  }
  return { variants, retried: false };
}
