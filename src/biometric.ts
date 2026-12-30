import { db } from './db';

const BIOMETRIC_KEY = 'local_auth_biometric_v1';
type BiometricRecord = { version: 1; credentialId: string; publicKey: string; counter: number; rpId: string; username: string };

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
const unb64url = (value: string) => Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4)), c => c.charCodeAt(0));
const buffer = (bytes: Uint8Array) => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
const challengeBytes = () => crypto.getRandomValues(new Uint8Array(32));

export async function isBiometricAvailable() {
  return window.isSecureContext && !!navigator.credentials &&
    typeof navigator.credentials.create === 'function' &&
    typeof navigator.credentials.get === 'function' &&
    typeof PublicKeyCredential !== 'undefined';
}

export async function readBiometricRecord(): Promise<BiometricRecord | null> {
  const saved = await db.settings.get(BIOMETRIC_KEY);
  if (!saved?.value) return null;
  try {
    const value: unknown = JSON.parse(saved.value);
    if (typeof value === 'object' && value !== null) {
      const item = value as Partial<BiometricRecord>;
      if (item.version === 1 && typeof item.credentialId === 'string' && typeof item.publicKey === 'string' &&
          Number.isInteger(item.counter) && typeof item.rpId === 'string' && typeof item.username === 'string') return item as BiometricRecord;
    }
  } catch { /* Invalid metadata is never trusted. */ }
  throw new Error('Data biometrik rusak. Masuk dengan password dan daftarkan ulang.');
}

async function validateClientData(data: ArrayBuffer, type: string, challenge: Uint8Array) {
  const value = JSON.parse(new TextDecoder().decode(data)) as { type?: string; challenge?: string; origin?: string; crossOrigin?: boolean };
  return value.type === type && value.challenge === b64url(challenge) && value.origin === location.origin && value.crossOrigin !== true;
}

async function validateAuthenticatorData(data: ArrayBuffer, rpId: string) {
  const bytes = new Uint8Array(data);
  if (bytes.length < 37) throw new Error('Data autentikator tidak lengkap.');
  const expected = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(rpId)));
  for (let i = 0; i < 32; i++) if (bytes[i] !== expected[i]) throw new Error('Domain autentikator tidak cocok.');
  if ((bytes[32] & 0x04) === 0) throw new Error('Perangkat tidak mengonfirmasi verifikasi pengguna.');
  return new DataView(data).getUint32(33, false);
}

function derToRaw(input: Uint8Array) {
  if (input.length === 64) return input;
  if (input[0] !== 0x30) throw new Error('Format tanda tangan biometrik tidak didukung.');
  let i = 2;
  if (input[1] & 0x80) i += input[1] & 0x7f;
  if (input[i++] !== 0x02) throw new Error('Tanda tangan tidak valid.');
  const rl = input[i++]; let r = input.slice(i, i + rl); i += rl;
  if (input[i++] !== 0x02) throw new Error('Tanda tangan tidak valid.');
  const sl = input[i++]; let s = input.slice(i, i + sl);
  while (r.length > 32 && r[0] === 0) r = r.slice(1);
  while (s.length > 32 && s[0] === 0) s = s.slice(1);
  if (r.length > 32 || s.length > 32) throw new Error('Panjang tanda tangan tidak valid.');
  const output = new Uint8Array(64); output.set(r, 32 - r.length); output.set(s, 64 - s.length);
  return output;
}

export async function registerBiometric(username: string) {
  if (!await isBiometricAvailable()) throw new Error('WebAuthn tidak tersedia. Gunakan GESIT melalui HTTPS di browser Android yang mendukung.');
  const rpId = location.hostname;
  const challenge = challengeBytes();
  const userId = challengeBytes();
  const created = await navigator.credentials.create({ publicKey: {
    challenge: buffer(challenge),
    rp: { name: 'GESIT', id: rpId },
    user: { id: buffer(userId), name: username, displayName: username },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'discouraged', userVerification: 'required' },
    timeout: 60000,
    attestation: 'none'
  } }) as PublicKeyCredential | null;
  if (!created) throw new Error('Pendaftaran biometrik dibatalkan.');
  const response = created.response as AuthenticatorAttestationResponse & { getPublicKey?: () => ArrayBuffer | null; getPublicKeyAlgorithm?: () => number };
  if (!await validateClientData(response.clientDataJSON, 'webauthn.create', challenge)) throw new Error('Asal pendaftaran biometrik tidak valid.');
  const publicKey = response.getPublicKey?.();
  if (!publicKey || response.getPublicKeyAlgorithm?.() !== -7) throw new Error('Perangkat tidak menyediakan kunci publik ES256 yang didukung GESIT.');
  const counter = await validateAuthenticatorData(response.getAuthenticatorData(), rpId);
  const record: BiometricRecord = {
    version: 1, credentialId: b64url(new Uint8Array(created.rawId)),
    publicKey: b64url(new Uint8Array(publicKey)), counter, rpId, username
  };
  await db.settings.put({ key: BIOMETRIC_KEY, value: JSON.stringify(record) });
}

export async function verifyBiometric(): Promise<boolean> {
  const saved = await readBiometricRecord();
  if (!saved || !await isBiometricAvailable()) return false;
  const challenge = challengeBytes();
  const assertion = await navigator.credentials.get({ publicKey: {
    challenge: buffer(challenge), rpId: saved.rpId,
    allowCredentials: [{ type: 'public-key', id: buffer(unb64url(saved.credentialId)) }],
    userVerification: 'required', timeout: 60000
  } }) as PublicKeyCredential | null;
  if (!assertion) return false;
  const response = assertion.response as AuthenticatorAssertionResponse;
  if (b64url(new Uint8Array(assertion.rawId)) !== saved.credentialId) return false;
  if (!await validateClientData(response.clientDataJSON, 'webauthn.get', challenge)) return false;
  const counter = await validateAuthenticatorData(response.authenticatorData, saved.rpId);
  if (saved.counter > 0 && counter > 0 && counter <= saved.counter) return false;
  const key = await crypto.subtle.importKey('spki', buffer(unb64url(saved.publicKey)), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  const clientHash = new Uint8Array(await crypto.subtle.digest('SHA-256', response.clientDataJSON));
  const authData = new Uint8Array(response.authenticatorData);
  const signed = new Uint8Array(authData.length + clientHash.length);
  signed.set(authData); signed.set(clientHash, authData.length);
  const valid = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, buffer(derToRaw(new Uint8Array(response.signature))), buffer(signed));
  if (!valid) return false;
  if (counter > saved.counter) await db.settings.put({ key: BIOMETRIC_KEY, value: JSON.stringify({ ...saved, counter }) });
  return true;
}

export async function removeBiometric() { await db.settings.delete(BIOMETRIC_KEY); }
