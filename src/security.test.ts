import { beforeEach, describe, expect, it } from 'vitest';
import {
  addTotpToAuth, createLocalAuth, createTotpCode, generateTotpSecret,
  verifyLocalAuth, verifyTotpCode, encryptBackupPayload, decryptBackupPayload
} from './security';

describe('GESIT local authentication', () => {
  beforeEach(() => {
    if (!globalThis.crypto?.subtle) throw new Error('Web Crypto API is required by the test runtime.');
  });

  it('creates a salted password verifier and accepts only the correct password', async () => {
    const account = await createLocalAuth('kurir', 'password-aman-123');
    expect(account.salt).not.toBe('');
    expect(account.passwordHash).not.toBe('password-aman-123');
    expect(await verifyLocalAuth(account, 'password-aman-123')).toBe(true);
    expect(await verifyLocalAuth(account, 'password-salah')).toBe(false);
  });

  it('matches the RFC 6238 SHA-1 test vector', async () => {
    expect(await createTotpCode('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 59_000)).toBe('287082');
  });

  it('generates and verifies time-based one-time passwords', async () => {
    const secret = generateTotpSecret();
    const now = 1_700_000_000_000;
    const code = await createTotpCode(secret, now);
    expect(code).toMatch(/^\d{6}$/);
    expect(await verifyTotpCode(secret, code, now)).toBe(true);
    expect(await verifyTotpCode(secret, '000000', now)).toBe(false);
  });

  it('encrypts the authenticator secret with the account password', async () => {
    const account = await createLocalAuth('kurir', 'password-aman-123');
    const secret = generateTotpSecret();
    const secured = await addTotpToAuth(account, 'password-aman-123', secret);
    const now = Date.now();
    const code = await createTotpCode(secret, now);
    expect(secured.totp?.ciphertext).toBeTruthy();
    expect(await verifyLocalAuth(secured, 'password-aman-123', code)).toBe(true);
    expect(await verifyLocalAuth(secured, 'password-aman-123', '123456')).toBe(false);
    expect(await verifyLocalAuth(secured, 'password-salah', code)).toBe(false);
  });

  it('encrypts backup data and rejects wrong passwords or tampering', async () => {
    const payload = { app: 'GESIT', data: { packages: [{ id: 'p1', recipient: 'Uji' }] } };
    const encrypted = await encryptBackupPayload(payload, 'password-backup-aman');
    expect(encrypted.ciphertext).not.toContain('Uji');
    await expect(decryptBackupPayload(encrypted, 'password-salah')).rejects.toThrow();
    expect(await decryptBackupPayload(encrypted, 'password-backup-aman')).toEqual(payload);
    const tampered = { ...encrypted, ciphertext: encrypted.ciphertext.slice(0, -4) + 'AAAA' };
    await expect(decryptBackupPayload(tampered, 'password-backup-aman')).rejects.toThrow();
  });

  it('rejects weak passwords for encrypted backups', async () => {
    await expect(encryptBackupPayload({ data: [] }, 'short')).rejects.toThrow();
  });
});
