export type Tier = 'buyer' | 'peer' | 'aspirational' | 'other';

export interface Person {
  id: string;
  name: string;
  profileUrl?: string;
  headline?: string;
  tier: Tier;
  connected: boolean;
  notes?: string;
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

export interface VoiceSettings {
  about: string;
  bannedWords: string[];
  bannedPatterns: string[];
  receipts: Receipt[];
  receiptEvery: number;
  samples: string[];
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
