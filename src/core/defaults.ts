import type { Settings } from './types';

// Words and phrases that make writing read as machine-made.
// Every user edits this list in Settings. These ship as a starting point.
export const DEFAULT_BANNED_WORDS = [
  'can', 'may', 'just', 'that', 'very', 'really', 'literally', 'actually', 'certainly',
  'probably', 'basically', 'could', 'maybe', 'delve', 'embark', 'enlightening', 'esteemed',
  'shed light', 'craft', 'crafting', 'imagine', 'realm', 'game-changer', 'unlock', 'discover',
  'skyrocket', 'skyrocketing', 'abyss', 'not alone', 'in a world where', 'revolutionize',
  'disruptive', 'utilize', 'utilizing', 'dive deep', 'tapestry', 'illuminate', 'unveil',
  'pivotal', 'intricate', 'elucidate', 'hence', 'furthermore', 'however', 'harness',
  'exciting', 'groundbreaking', 'cutting-edge', 'remarkable', 'it remains to be seen',
  'glimpse into', 'navigating', 'landscape', 'stark', 'testament', 'in summary', 'moreover',
  'boost', 'opened up', 'powerful', 'inquiries', 'ever-evolving', 'conclusion',
];

// Regular expressions, case-insensitive.
export const DEFAULT_BANNED_PATTERNS = [
  '\\bgreat (post|share|insight)s?\\b',
  '\\bthanks? (you )?for sharing\\b',
  '\\blove this\\b',
  '\\bnot just\\b.{0,60}\\bbut\\b',
  "\\bit'?s not\\b.{0,60}[,.]\\s*it'?s\\b",
  "\\bhere'?s the thing\\b",
  '\\blet that sink in\\b',
  '\\bkey takeaway\\b',
  '#\\w+',
  '\\bin today\'?s (fast-paced|digital)\\b',
  '\\bat the end of the day\\b',
  '\\bthis resonates\\b',
];

// Starting prices in USD per 1M tokens, from the providers' public price pages. Providers change them, so every value stays editable.
export const PRICES_NOTE = 'Starting prices. Check your provider page, they change.';

export const DEFAULT_SETTINGS: Settings = {
  voice: {
    about: '',
    bannedWords: DEFAULT_BANNED_WORDS,
    bannedPatterns: DEFAULT_BANNED_PATTERNS,
    receipts: [],
    receiptEvery: 4,
    samples: [],
    dna: null,
    worldview: { building: '', opinions: '', experiences: '' },
    bank: [],
    edits: [],
    editsReviewed: 0,
  },
  rules: {
    maxCommentsPerThread: 1,
    maxRepliesPerThread: 2,
    maxTouchesPerMonth: 3,
  },
  providers: [
    { id: 'deepseek', label: 'DeepSeek', kind: 'openai', baseUrl: 'https://api.deepseek.com', model: 'deepseek-chat', priceInPerM: 0.28, priceOutPerM: 0.42 },
    { id: 'gemini', label: 'Google Gemini', kind: 'openai', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash', priceInPerM: 0.3, priceOutPerM: 2.5 },
    { id: 'openrouter', label: 'OpenRouter', kind: 'openai', baseUrl: 'https://openrouter.ai/api/v1', model: 'openrouter/auto' },
    { id: 'openai', label: 'OpenAI', kind: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', priceInPerM: 0.15, priceOutPerM: 0.6 },
    { id: 'anthropic', label: 'Anthropic', kind: 'anthropic', baseUrl: 'https://api.anthropic.com', model: 'claude-sonnet-4-5', priceInPerM: 3, priceOutPerM: 15 },
  ],
  routes: {
    comment: ['deepseek', 'gemini', 'openrouter'],
    reply: ['deepseek', 'gemini', 'openrouter'],
  },
};
