const PBKDF2_ITERATIONS = 310_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export interface LocalAuthRecord {
  version: 1;
  username: string;
  salt: string;
  passwordHash: string;
  iterations: number;
  totp?: { iv: string; ciphertext: string };
}

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (value: string) => Uint8Array.from(atob(value), c => c.charCodeAt(0));
const toHex = (bytes: Uint8Array) => [...bytes].map(x => x.toString(16).padStart(2, '0')).join('');
const fromHex = (value: string) => Uint8Array.from(value.match(/.{2}/g) ?? [], x => parseInt(x, 16));

async function derivePasswordKey(password: string, salt: Uint8Array, iterations: number) {
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, material, 256));
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bits));
  const aesKey = await crypto.subtle.importKey('raw', bits, 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { passwordHash: toHex(hash), aesKey };
}

export async function createLocalAuth(username: string, password: string): Promise<LocalAuthRecord> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iterations = PBKDF2_ITERATIONS;
  const derived = await derivePasswordKey(password, salt, iterations);
  return { version: 1, username: username.trim(), salt: toBase64(salt), passwordHash: derived.passwordHash, iterations };
}

export function generateTotpSecret() {
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0, value = 0, output = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) { output += alphabet[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) output += alphabet[(value << (5 - bits)) & 31];
  return output;
}

function decodeBase32(input: string) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0, value = 0;
  const output: number[] = [];
  for (const char of input.replace(/=|\\s/g, '').toUpperCase()) {
    const index = alphabet.indexOf(char);
    if (index < 0) throw new Error('Secret authenticator tidak valid.');
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) { output.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return new Uint8Array(output);
}

export function authenticatorUri(secret: string, username: string) {
  const label = encodeURIComponent('GESIT:' + username);
  const issuer = encodeURIComponent('GESIT');
  return `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
}

export async function createTotpCode(secret: string, timestamp = Date.now()) {
  const counter = Math.floor(timestamp / 30_000);
  const message = new Uint8Array(8);
  let n = counter;
  for (let i = 7; i >= 0; i--) { message[i] = n & 255; n = Math.floor(n / 256); }
  const key = await crypto.subtle.importKey('raw', decodeBase32(secret), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const digest = new Uint8Array(await crypto.subtle.sign('HMAC', key, message));
  const offset = digest[digest.length - 1] & 15;
  const binary = ((digest[offset] & 127) << 24) | ((digest[offset + 1] & 255) << 16) | ((digest[offset + 2] & 255) << 8) | (digest[offset + 3] & 255);
  return String(binary % 1_000_000).padStart(6, '0');
}

export async function verifyTotpCode(secret: string, code: string, timestamp = Date.now()) {
  if (!/^\\d{6}$/.test(code)) return false;
  for (const drift of [-30_000, 0, 30_000]) {
    if (await createTotpCode(secret, timestamp + drift) === code) return true;
  }
  return false;
}

export async function addTotpToAuth(record: LocalAuthRecord, password: string, secret: string): Promise<LocalAuthRecord> {
  const derived = await derivePasswordKey(password, fromBase64(record.salt), record.iterations);
  if (derived.passwordHash !== record.passwordHash) throw new Error('Password tidak cocok.');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, derived.aesKey, encoder.encode(secret));
  return { ...record, totp: { iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(ciphertext)) } };
}

export async function verifyLocalAuth(record: LocalAuthRecord, password: string, otp?: string): Promise<boolean> {
  try {
    const derived = await derivePasswordKey(password, fromBase64(record.salt), record.iterations);
    if (derived.passwordHash !== record.passwordHash) return false;
    if (!record.totp) return true;
    if (!otp) return false;
    const plaintext = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(record.totp.iv) },
      derived.aesKey,
      fromBase64(record.totp.ciphertext)
    );
    return verifyTotpCode(decoder.decode(plaintext), otp);
  } catch {
    return false;
  }
}
