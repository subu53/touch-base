// Cold start, sample mode and the voice review. Static data and pure helpers.
import type { ChatMessage } from './llm/providers';
import type { EditRecord, Move, VoiceDna } from './types';
import { dnaText } from './voice';

export const SAMPLE_AUTHOR = 'Amina Wanjiru';
export const SAMPLE_POST = `We cut our customer support backlog from 1,400 tickets to 300 in six weeks.

No new hires. No chatbot.

We read 200 tickets by hand and found 41% came from one confusing step in onboarding. We rewrote that one screen.

Most backlogs are a product problem wearing a support costume.`;

/** Three mock drafts for sample mode, one per move. Written to pass the default style rules. */
export const SAMPLE_DRAFTS: { move: Move; angle: string; text: string }[] = [
  {
    move: 'experience',
    angle: 'Same pattern seen in sales data',
    text: 'Reading 200 tickets by hand is the step most teams skip. We saw it in sales too. One unclear pricing line drove a third of all lost deals. Nobody found it in the dashboard.',
  },
  {
    move: 'question',
    angle: 'How they kept the fix from slipping',
    text: 'The 41% figure is the part I keep thinking about. Once the screen changed, how did you stop the next confusing step from creeping back in? Do you still read tickets by hand each month?',
  },
  {
    move: 'tension',
    angle: 'Where the rule breaks',
    text: 'Agree on most backlogs. The exception I hit is regulated products, where the confusing step is a legal requirement and the screen cannot change. There the fix sits in support scripts. Did any of your 41% fall in this bucket?',
  },
];

export interface CalRound {
  question: string;
  options: { label: string; text: string; apply: (d: VoiceDna) => VoiceDna }[];
}

/** Path B: three rounds of picks on the sample post. Each pick sets one habit. */
export const CAL_ROUNDS: CalRound[] = [
  {
    question: 'Which length feels like you?',
    options: [
      { label: 'A', text: 'Reading 200 tickets by hand beats any dashboard. Which step surprised you most?', apply: (d) => ({ ...d, targetWords: 25, sentenceWords: 8 }) },
      { label: 'B', text: 'Reading 200 tickets by hand is the step most teams skip. We found the same in a sales pipeline, where one pricing line drove a third of lost deals. Which step surprised you most?', apply: (d) => ({ ...d, targetWords: 45, sentenceWords: 13 }) },
      { label: 'C', text: 'Reading 200 tickets by hand is the step most teams skip, and it is why the 41% number exists at all. We found the same pattern in a sales pipeline last year. One pricing line drove a third of all lost deals, and no dashboard showed it. Which step surprised your team most once you started reading?', apply: (d) => ({ ...d, targetWords: 70, sentenceWords: 17 }) },
    ],
  },
  {
    question: 'How do you like to open?',
    options: [
      { label: 'A', text: 'Product problem in a support costume. Exactly what we found in sales.', apply: (d) => ({ ...d, openers: 'often opens by naming their point in a few words' }) },
      { label: 'B', text: 'We saw this in a sales pipeline last year. One pricing line drove a third of lost deals.', apply: (d) => ({ ...d, openers: 'often opens with a short line from own experience' }) },
      { label: 'C', text: 'The 41% is the number to watch here. One screen, almost half the tickets.', apply: (d) => ({ ...d, openers: 'often opens on a specific number or detail from their post' }) },
    ],
  },
  {
    question: 'How do you like to end?',
    options: [
      { label: 'A', text: '...Which step surprised you most?', apply: (d) => ({ ...d, questions: 'often' }) },
      { label: 'B', text: '...Most teams never read the tickets, so they never find the screen.', apply: (d) => ({ ...d, questions: 'rarely' }) },
      { label: 'C', text: '...Happy to compare notes on how we found ours.', apply: (d) => ({ ...d, questions: 'rarely', habits: [...d.habits, 'Ends with a light open door, never a hard ask.'] }) },
    ],
  },
];

export const BLANK_DNA: VoiceDna = { targetWords: 45, sentenceWords: 12, contractions: 'often', questions: 'often', openers: '', habits: [] };

// ---------- voice review ----------

export interface Suggestion {
  habit: string;
  why: string;
}

/** One call that reads the last edits and proposes two or three habit changes. */
export function buildRefineMessages(edits: EditRecord[], dna: VoiceDna | null): ChatMessage[] {
  const pairs = edits
    .map((e, i) => `#${i + 1}\nAI DRAFT: ${e.generated}\nWHAT THEY POSTED: ${e.final}`)
    .join('\n\n');
  return [
    { role: 'system', content: 'You are a precise writing coach. You answer with valid JSON only.' },
    {
      role: 'user',
      content: `A person edits AI drafts before posting LinkedIn comments. Compare each AI draft with what they posted and find the habits behind their edits.

THEIR CURRENT VOICE CARD:
${dnaText(dna) || '(empty)'}

EDITS:
${pairs}

Propose 2 or 3 new habits for the voice card. Each habit is one short instruction a writer follows, based on a pattern you saw in at least two edits. Skip anything already on the card.
Answer with JSON only: {"suggestions":[{"habit":"short instruction","why":"which edits show it"}]}`,
    },
  ];
}

export function parseSuggestions(raw: string): Suggestion[] {
  const cleaned = raw.replace(/```(?:json)?/g, '');
  const s = cleaned.indexOf('{');
  const e = cleaned.lastIndexOf('}');
  if (s === -1 || e <= s) throw new Error('Model did not return JSON.');
  const data = JSON.parse(cleaned.slice(s, e + 1));
  return (Array.isArray(data.suggestions) ? data.suggestions : [])
    .map((x: any) => ({ habit: String(x.habit ?? '').trim(), why: String(x.why ?? '').trim() }))
    .filter((x: Suggestion) => x.habit)
    .slice(0, 3);
}
