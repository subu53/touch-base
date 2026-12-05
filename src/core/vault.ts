// API keys, encrypted at rest with a passphrase (PBKDF2 -> AES-GCM, WebCrypto).
// Unlocked keys live in memory only. Closing the app locks them again.

export interface SealedVault {
  salt: string;
  iv: string;
  data: string;
}

const ITERATIONS = 310_000;
const enc = new TextEncoder();
const dec = new TextDecoder();

const b64 = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function seal(keys: Record<string, string>, passphrase: string): Promise<SealedVault> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt);
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(keys)));
  return { salt: b64(salt), iv: b64(iv), data: b64(data) };
}

export async function unseal(v: SealedVault, passphrase: string): Promise<Record<string, string>> {
  const key = await deriveKey(passphrase, unb64(v.salt));
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(v.iv) }, key, unb64(v.data));
    return JSON.parse(dec.decode(plain));
  } catch {
    throw new Error('Wrong passphrase.');
  }
}
