export type Tier = 'buyer' | 'peer' | 'aspirational' | 'other';

export interface Person {
  id: string;
  name: string;
  profileUrl?: string;
  headline?: string;
  tier: Tier;
  connected: boolean;
  notes?: string;
  /** Human memory: what they are focused on right now. */
  focus?: string;
  /** A real detail they shared. */
  detail?: string;
  /** Why you respect them. */
  respect?: string;
  createdAt: number;
}

export interface Post {
  id: string;
  personId: string;
  url?: string;
  text: string;
  capturedAt: number;
}

export type TouchType = 'like' | 'comment' | 'reply' | 'question' | 'author_reply' | 'request' | 'dm';

export interface Touch {
  id: string;
  personId: string;
  postId?: string;
  type: TouchType;
  text?: string;
  receiptId?: string;
  at: number;
}

export interface Receipt {
  id: string;
  label: string;
  text: string;
  lastUsed?: number;
}

/** The relational move a comment makes. */
export type Move = 'experience' | 'question' | 'tension' | 'story';

export interface BankEntry {
  id: string;
  text: string;
  move: Move;
  tags: string[];
  /** own = written by the user; edited = an AI draft the user rewrote by 25% or more. */
  source: 'own' | 'edited';
  at: number;
}

/** Measurable writing habits. Short on purpose: it rides in every prompt. */
export interface VoiceDna {
  targetWords: number;
  sentenceWords: number;
  contractions: 'often' | 'rarely';
  questions: 'often' | 'rarely';
  openers: string;
  habits: string[];
}

export interface Worldview {
  building: string;
  opinions: string;
  experiences: string;
}

export interface EditRecord {
  id: string;
  generated: string;
  final: string;
  changed: number;
  at: number;
}

export interface VoiceSettings {
  about: string;
  bannedWords: string[];
  bannedPatterns: string[];
  receipts: Receipt[];
  receiptEvery: number;
  /** Legacy free-form examples. Moved into the bank on load. */
  samples: string[];
  dna: VoiceDna | null;
  worldview: Worldview;
  bank: BankEntry[];
  edits: EditRecord[];
  /** Edits already reviewed by "Refine my voice card". */
  editsReviewed: number;
}

export interface RuleSettings {
  maxCommentsPerThread: number;
  maxRepliesPerThread: number;
  maxTouchesPerMonth: number;
}

export type ProviderKind = 'openai' | 'anthropic';

export interface ProviderConfig {
  id: string;
  label: string;
  kind: ProviderKind;
  baseUrl: string;
  model: string;
  priceInPerM?: number;
  priceOutPerM?: number;
}

export type Task = 'comment' | 'reply';

export interface Settings {
  voice: VoiceSettings;
  rules: RuleSettings;
  providers: ProviderConfig[];
  routes: Record<Task, string[]>;
}

export interface LlmCall {
  id: string;
  task: Task;
  provider: string;
  model: string;
  inTokens: number;
  outTokens: number;
  costUsd: number;
  ms: number;
  ok: boolean;
  error?: string;
  at: number;
}
