import { liveQuery } from 'dexie';
import { useEffect, useState } from 'react';
import { db, loadSettings, saveSettings } from '../core/db';
import { unseal, seal, type SealedVault } from '../core/vault';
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

// ---------- key vault ----------
// Unlocked keys sit in memory. In the extension they also sit in chrome.storage.session,
// which lives in memory and clears when Chrome closes.
let unlocked: Record<string, string> | null = null;
const vaultListeners = new Set<() => void>();
const notifyVault = () => vaultListeners.forEach((l) => l());

export const getKey = (id: string) => unlocked?.[id] || undefined;

export async function vaultState(): Promise<'none' | 'locked' | 'open'> {
  if (unlocked) return 'open';
  if (IS_EXT) {
    const got = (await chrome.storage.session.get('keys')) as { keys?: Record<string, string> };
    if (got.keys) {
      unlocked = got.keys;
      return 'open';
    }
  }
  return (await db.kv.get('vault')) ? 'locked' : 'none';
}

export async function unlockVault(passphrase: string): Promise<void> {
  const row = await db.kv.get('vault');
  if (!row) throw new Error('No saved keys yet.');
  unlocked = await unseal(row.value as SealedVault, passphrase);
  if (IS_EXT) await chrome.storage.session.set({ keys: unlocked });
  notifyVault();
}

export async function saveVault(keys: Record<string, string>, passphrase: string): Promise<void> {
  const clean = Object.fromEntries(Object.entries(keys).filter(([, v]) => v.trim()));
  await db.kv.put({ key: 'vault', value: await seal(clean, passphrase) });
  unlocked = clean;
  if (IS_EXT) await chrome.storage.session.set({ keys: unlocked });
  notifyVault();
}

export async function lockVault(): Promise<void> {
  unlocked = null;
  if (IS_EXT) await chrome.storage.session.remove('keys');
  notifyVault();
}

export function useVault(): ['none' | 'locked' | 'open' | 'loading', Record<string, string>] {
  const [state, setState] = useState<'none' | 'locked' | 'open' | 'loading'>('loading');
  useEffect(() => {
    const refresh = () => vaultState().then(setState);
    vaultListeners.add(refresh);
    refresh();
    return () => void vaultListeners.delete(refresh);
  }, []);
  return [state, unlocked ?? {}];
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
