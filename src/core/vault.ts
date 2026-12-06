// API keys, encrypted at rest with AES-GCM under a device key.
// The device key is a non-extractable WebCrypto key kept in IndexedDB: scripts on this
// origin use it, but nobody copies it out of the browser, and exported backups never hold it.

export interface Sealed {
  iv: string;
  data: string;
}

const enc = new TextEncoder();
const dec = new TextDecoder();
const b64 = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export const newDeviceKey = () =>
  crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']) as Promise<CryptoKey>;

export async function seal(keys: Record<string, string>, key: CryptoKey): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(keys)));
  return { iv: b64(iv), data: b64(data) };
}

export async function unseal(s: Sealed, key: CryptoKey): Promise<Record<string, string>> {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(s.iv) }, key, unb64(s.data));
  return JSON.parse(dec.decode(plain));
}

/** Strips spaces, line breaks and quotes picked up when copying a key. */
export const cleanKey = (k: string) => k.replace(/[\s"'`]/g, '');

/** Returns a reason when a pasted value is clearly not an API key, otherwise null. */
export function keyProblem(providerId: string, raw: string): string | null {
  const k = cleanKey(raw);
  if (!k) return null;
  if (/^https?:|:\/\/|\/$/.test(k)) return 'This looks like a web link, not an API key. Copy the key itself from your provider dashboard.';
  if (k.length < 20) return 'Too short for an API key. Copy the whole key.';
  if (providerId === 'deepseek' && !k.startsWith('sk-')) return 'DeepSeek keys start with "sk-". Copy it from platform.deepseek.com/api_keys.';
  return null;
}
