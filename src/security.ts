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
  for (const char of input.replace(/=|\s/g, '').toUpperCase()) {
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
  if (!/^\d{6}$/.test(code)) return false;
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

export interface EncryptedBackupEnvelope {
  app: 'GESIT';
  format: 'gesit-encrypted-backup';
  version: 1;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
}

export async function encryptBackupPayload(payload: unknown, password: string): Promise<EncryptedBackupEnvelope> {
  if (password.length < 10) throw new Error('Password backup minimal 10 karakter.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const iterations = PBKDF2_ITERATIONS;
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );
  const additionalData = encoder.encode('GESIT|gesit-encrypted-backup|1');
  const plaintext = encoder.encode(JSON.stringify(payload));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData }, key, plaintext);
  return {
    app: 'GESIT',
    format: 'gesit-encrypted-backup',
    version: 1,
    kdf: 'PBKDF2-SHA256',
    iterations,
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(ciphertext))
  };
}

export async function decryptBackupPayload(envelope: unknown, password: string): Promise<unknown> {
  if (!recordLike(envelope) || envelope.app !== 'GESIT' || envelope.format !== 'gesit-encrypted-backup' ||
      envelope.version !== 1 || envelope.kdf !== 'PBKDF2-SHA256' ||
      typeof envelope.iterations !== 'number' || !Number.isInteger(envelope.iterations) || envelope.iterations < 100_000 || envelope.iterations > 2_000_000 ||
      typeof envelope.salt !== 'string' || typeof envelope.iv !== 'string' || typeof envelope.ciphertext !== 'string') {
    throw new Error('Format backup terenkripsi tidak valid atau tidak didukung.');
  }
  const salt = fromBase64(envelope.salt);
  const iv = fromBase64(envelope.iv);
  const ciphertext = fromBase64(envelope.ciphertext);
  if (salt.length !== 16 || iv.length !== 12 || ciphertext.length < 17 || ciphertext.length > 150 * 1024 * 1024) {
    throw new Error('Ukuran data backup terenkripsi tidak valid.');
  }
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: envelope.iterations, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );
  try {
    const plaintext = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv, additionalData: encoder.encode('GESIT|gesit-encrypted-backup|1') },
      key,
      ciphertext
    );
    return JSON.parse(decoder.decode(plaintext)) as unknown;
  } catch {
    throw new Error('Password salah atau file backup telah berubah/rusak.');
  }
}

function recordLike(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
