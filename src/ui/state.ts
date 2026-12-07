import { liveQuery } from 'dexie';
import { useEffect, useState } from 'react';
import { db, loadSettings, saveSettings } from '../core/db';
import { cleanKey, newDeviceKey, seal, unseal, type Sealed } from '../core/vault';
import type { ProviderConfig, Settings } from '../core/types';

declare const __SHELL__: 'web' | 'extension';
export const SHELL = __SHELL__;
export const IS_EXT = SHELL === 'extension' && typeof chrome !== 'undefined' && !!chrome.storage;

export function useLive<T>(query: () => Promise<T>, deps: unknown[], initial: T): T {
  const [value, setValue] = useState<T>(initial);
  useEffect(() => {
    const sub = liveQuery(query).subscribe({ next: setValue, error: (e) => console.error(e) });
    return () => sub.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return value;
}

// ---------- settings ----------
type Listener = (s: Settings) => void;
let current: Settings | null = null;
const listeners = new Set<Listener>();

export async function initSettings(): Promise<Settings> {
  current = await loadSettings();
  return current;
}

export async function updateSettings(fn: (s: Settings) => Settings): Promise<void> {
  if (!current) current = await loadSettings();
  current = fn(structuredClone(current));
  await saveSettings(current);
  listeners.forEach((l) => l(current!));
}

export function useSettings(): Settings | null {
  const [s, setS] = useState<Settings | null>(current);
  useEffect(() => {
    listeners.add(setS);
    if (!current) initSettings().then(setS);
    return () => void listeners.delete(setS);
  }, []);
  return s;
}

// ---------- keys ----------
let keyCache: Record<string, string> | null = null;
const keyListeners = new Set<() => void>();

async function deviceKey(): Promise<CryptoKey> {
  const row = await db.kv.get('deviceKey');
  if (row?.value) return row.value as CryptoKey;
  const k = await newDeviceKey();
  await db.kv.put({ key: 'deviceKey', value: k });
  return k;
}

export async function loadKeys(): Promise<Record<string, string>> {
  if (keyCache) return keyCache;
  const row = await db.kv.get('keys');
  if (!row?.value) return (keyCache = {});
  try {
    keyCache = await unseal(row.value as Sealed, await deviceKey());
  } catch {
    keyCache = {};
  }
  return keyCache;
}

export const getKey = (id: string) => keyCache?.[id] || undefined;

export async function setKey(id: string, value: string): Promise<void> {
  const keys = { ...(await loadKeys()) };
  const v = cleanKey(value);
  if (v) keys[id] = v;
  else delete keys[id];
  await db.kv.put({ key: 'keys', value: await seal(keys, await deviceKey()) });
  keyCache = keys;
  keyListeners.forEach((l) => l());
}

export function useKeys(): Record<string, string> | null {
  const [keys, setKeys] = useState<Record<string, string> | null>(keyCache);
  useEffect(() => {
    const refresh = () => loadKeys().then((k) => setKeys({ ...k }));
    keyListeners.add(refresh);
    refresh();
    return () => void keyListeners.delete(refresh);
  }, []);
  return keys;
}

export function copy(text: string) {
  return navigator.clipboard.writeText(text);
}

export function ago(ts: number): string {
  const d = Math.floor((Date.now() - ts) / 86_400_000);
  if (d <= 0) return 'today';
  if (d === 1) return 'yesterday';
  return `${d} days ago`;
}

// ---------- provider access (extension only) ----------
// Provider hosts are optional permissions. Chrome asks the user once per provider, at the moment they save its key.

export const originOf = (p: ProviderConfig) => `${new URL(p.baseUrl).origin}/*`;

export async function hasHost(p: ProviderConfig): Promise<boolean> {
  if (!IS_EXT || !chrome.permissions) return true;
  try {
    return await chrome.permissions.contains({ origins: [originOf(p)] });
  } catch {
    return false;
  }
}

/** Must run inside a click. Returns false when the user says no. */
export async function requestHost(p: ProviderConfig): Promise<boolean> {
  if (!IS_EXT || !chrome.permissions) return true;
  try {
    return await chrome.permissions.request({ origins: [originOf(p)] });
  } catch {
    return false;
  }
}

/**
 * Asks for every provider on a route which has a key. Call it first thing in a click handler:
 * Chrome only shows the prompt inside a user gesture. Origins already granted resolve at once, with no prompt.
 * Returns the labels the user refused.
 */
export async function ensureRouteAccess(providers: ProviderConfig[], route: string[]): Promise<string[]> {
  if (!IS_EXT || !chrome.permissions) return [];
  const withKey = route.map((id) => providers.find((p) => p.id === id)).filter((p): p is ProviderConfig => !!p && !!getKey(p.id));
  if (!withKey.length) return [];
  try {
    const ok = await chrome.permissions.request({ origins: withKey.map(originOf) });
    if (ok) return [];
  } catch { /* fall through to a per-provider check */ }
  const refused: string[] = [];
  for (const p of withKey) if (!(await hasHost(p))) refused.push(p.label);
  return refused;
}

// ---------- small flags kept with the data ----------
export async function getFlag(key: string): Promise<boolean> {
  return !!(await db.kv.get(`flag:${key}`))?.value;
}
export const setFlag = (key: string, on = true) => db.kv.put({ key: `flag:${key}`, value: on });
