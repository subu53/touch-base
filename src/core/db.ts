import Dexie, { type Table } from 'dexie';
import { DEFAULT_SETTINGS } from './defaults';
import { migrateVoice } from './voice';
import type { LlmCall, Person, Post, Settings, Touch } from './types';

interface KV {
  key: string;
  value: unknown;
}

class TouchBaseDB extends Dexie {
  people!: Table<Person, string>;
  posts!: Table<Post, string>;
  touches!: Table<Touch, string>;
  calls!: Table<LlmCall, string>;
  kv!: Table<KV, string>;

  constructor() {
    super('touch-base');
    this.version(1).stores({
      people: 'id, name, profileUrl, tier',
      posts: 'id, personId, url, capturedAt',
      touches: 'id, personId, postId, type, at',
      calls: 'id, at, provider',
      kv: 'key',
    });
  }
}

export const db = new TouchBaseDB();
export const uid = () => crypto.randomUUID();

export async function loadSettings(): Promise<Settings> {
  const row = await db.kv.get('settings');
  const saved = (row?.value ?? {}) as Partial<Settings>;
  return {
    ...DEFAULT_SETTINGS,
    ...saved,
    voice: { ...DEFAULT_SETTINGS.voice, ...(saved.voice ?? {}), ...migrateVoice(saved.voice ?? {}) },
    rules: { ...DEFAULT_SETTINGS.rules, ...(saved.rules ?? {}) },
    routes: { ...DEFAULT_SETTINGS.routes, ...(saved.routes ?? {}) },
    providers: mergeProviders(saved.providers),
  };
}

const nonNeg = (n?: number) => (typeof n === 'number' && n >= 0 ? n : undefined);

function mergeProviders(saved?: Settings['providers']): Settings['providers'] {
  if (!saved?.length) return DEFAULT_SETTINGS.providers;
  const def = new Map(DEFAULT_SETTINGS.providers.map((p) => [p.id, p]));
  saved = saved.map((p) => {
    const d = def.get(p.id);
    const sameModel = d && d.model === p.model;
    return {
      ...p,
      priceInPerM: nonNeg(p.priceInPerM) ?? (sameModel ? d.priceInPerM : undefined),
      priceOutPerM: nonNeg(p.priceOutPerM) ?? (sameModel ? d.priceOutPerM : undefined),
    };
  });
  const ids = new Set(saved.map((p) => p.id));
  return [...saved, ...DEFAULT_SETTINGS.providers.filter((p) => !ids.has(p.id))];
}

export const saveSettings = (s: Settings) => db.kv.put({ key: 'settings', value: s });

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

export async function findOrCreatePerson(name: string, profileUrl?: string): Promise<Person> {
  const all = await db.people.toArray();
  const hit =
    (profileUrl && all.find((p) => p.profileUrl && norm(p.profileUrl) === norm(profileUrl))) ||
    all.find((p) => norm(p.name) === norm(name));
  if (hit) {
    if (profileUrl && !hit.profileUrl) await db.people.update(hit.id, { profileUrl });
    return { ...hit, profileUrl: hit.profileUrl ?? profileUrl };
  }
  const person: Person = { id: uid(), name: name.trim(), profileUrl, tier: 'other', connected: false, createdAt: Date.now() };
  await db.people.add(person);
  return person;
}

/** Matches by URL first, then by the opening of the text, so the same post pasted twice stays one post. */
export async function findOrCreatePost(personId: string, text: string, url?: string): Promise<Post> {
  const mine = await db.posts.where('personId').equals(personId).toArray();
  const head = norm(text).slice(0, 160);
  const hit = (url && mine.find((p) => p.url === url)) || mine.find((p) => norm(p.text).slice(0, 160) === head);
  if (hit) {
    if (url && !hit.url) await db.posts.update(hit.id, { url });
    return hit;
  }
  const post: Post = { id: uid(), personId, url, text, capturedAt: Date.now() };
  await db.posts.add(post);
  return post;
}

export const BACKUP_VERSION = 2;
declare const __APP_VERSION__: string;
const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';

export async function exportAll(): Promise<string> {
  const [people, posts, touches, kv] = await Promise.all([
    db.people.toArray(), db.posts.toArray(), db.touches.toArray(), db.kv.where('key').noneOf(['vault', 'keys', 'deviceKey']).toArray(),
  ]);
  return JSON.stringify({ app: 'touch-base', version: BACKUP_VERSION, appVersion: APP_VERSION, exportedAt: new Date().toISOString(), people, posts, touches, kv }, null, 2);
}

export async function importAll(json: string): Promise<void> {
  const data = JSON.parse(json);
  if (data.app !== 'touch-base') throw new Error('This file is not a touch-base backup.');
  if (typeof data.version === 'number' && data.version > BACKUP_VERSION) {
    throw new Error('This backup comes from a newer touch-base. Update the app, then import again.');
  }
  for (const k of ['people', 'posts', 'touches', 'kv'] as const) {
    if (data[k] !== undefined && !Array.isArray(data[k])) throw new Error(`Backup is damaged: "${k}" is not a list.`);
  }
  await db.transaction('rw', [db.people, db.posts, db.touches, db.kv], async () => {
    if (data.people) await db.people.bulkPut(data.people);
    if (data.posts) await db.posts.bulkPut(data.posts);
    if (data.touches) await db.touches.bulkPut(data.touches);
    if (data.kv) await db.kv.bulkPut(data.kv.filter((r: KV) => !['vault', 'keys', 'deviceKey'].includes(r.key)));
    if (data.settings) await db.kv.put({ key: 'settings', value: data.settings });
  });
}
