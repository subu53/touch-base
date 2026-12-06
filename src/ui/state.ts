import { liveQuery } from 'dexie';
import { useEffect, useState } from 'react';
import { db, loadSettings, saveSettings } from '../core/db';
import { cleanKey, newDeviceKey, seal, unseal, type Sealed } from '../core/vault';
import type { Settings } from '../core/types';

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
