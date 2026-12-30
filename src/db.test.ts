import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db, exportDatabase, importDatabase, inspectBackup } from './db';

const stamp = '2026-12-30T08:00:00.000Z';
const packageRow = (id: string, recipient = 'Penerima Uji') => ({
  id, recipient, phone: '08123456789', trackingNumber: 'RESI-' + id,
  address: 'Jl. Uji No. 1', village: 'Konang', hamlet: 'Dusun 1',
  notes: '', status: 'pending' as const, createdAt: stamp, updatedAt: stamp, deliveredAt: null
});
const historyRow = (id: string, packageId: string) => ({ id, packageId, status: 'pending' as const, changedAt: stamp });
const backup = (packages = [packageRow('p1')]) => ({
  app: 'GESIT', format: 'gesit-local-backup', version: 1, exportedAt: stamp,
  data: { packages, deliveryHistory: [historyRow('h1', packages[0].id)], settings: [{ key: 'theme', value: 'dark' }] }
});

describe('GESIT backup and restore', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
  });
  afterEach(() => db.close());

  it('exports all three stores in the supported backup format', async () => {
    await db.packages.put(packageRow('p1'));
    await db.deliveryHistory.put(historyRow('h1', 'p1'));
    await db.settings.put({ key: 'theme', value: 'dark' });
    const result = await exportDatabase();
    expect(result.format).toBe('gesit-local-backup');
    expect(result.version).toBe(1);
    expect(result.data.packages).toHaveLength(1);
    expect(result.data.deliveryHistory).toHaveLength(1);
    expect(result.data.settings).toHaveLength(1);
  });

  it('excludes device-bound authentication and biometric records from portable backups', async () => {
    await db.settings.bulkPut([
      { key: 'local_auth_v1', value: 'account' },
      { key: 'local_auth_lockout_v1', value: 'lockout' },
      { key: 'local_auth_biometric_v1', value: 'device credential' },
      { key: 'theme', value: 'dark' }
    ]);
    const result = await exportDatabase();
    expect(result.data.settings.map(item => item.key)).toEqual(['theme']);
  });

  it('preserves this device biometric enrollment during replace restore', async () => {
    await db.settings.put({ key: 'local_auth_biometric_v1', value: 'this device credential' });
    await importDatabase(backup(), 'replace');
    expect(await db.settings.get('local_auth_biometric_v1')).toEqual({
      key: 'local_auth_biometric_v1', value: 'this device credential'
    });
  });

  it('previews record counts without changing local data', async () => {
    await db.packages.put(packageRow('local'));
    expect(inspectBackup(backup())).toEqual({ packages: 1, deliveryHistory: 1, settings: 1 });
    expect(await db.packages.count()).toBe(1);
    expect((await db.packages.toArray())[0].id).toBe('local');
  });

  it('merges records and preserves unrelated local records', async () => {
    await db.packages.bulkPut([packageRow('keep'), packageRow('same', 'Old name')]);
    await importDatabase(backup([packageRow('same', 'New name'), packageRow('added')]), 'merge');
    expect((await db.packages.toArray()).map(x => x.id).sort()).toEqual(['added', 'keep', 'same']);
    expect((await db.packages.get('same'))?.recipient).toBe('New name');
  });

  it('replaces all stores with the backup contents', async () => {
    await db.packages.put(packageRow('old'));
    await db.deliveryHistory.put(historyRow('old-history', 'old'));
    await db.settings.put({ key: 'old-setting', value: 'x' });
    await importDatabase(backup(), 'replace');
    expect((await db.packages.toArray()).map(x => x.id)).toEqual(['p1']);
    expect((await db.deliveryHistory.toArray()).map(x => x.id)).toEqual(['h1']);
    expect((await db.settings.toArray()).map(x => x.key)).toEqual(['theme']);
  });

  it('rejects an orphan history reference before modifying the database', async () => {
    await db.packages.put(packageRow('local'));
    const invalid = backup();
    invalid.data.deliveryHistory[0].packageId = 'missing';
    expect(() => inspectBackup(invalid)).toThrow(/paket yang tidak ada/);
    await expect(importDatabase(invalid, 'replace')).rejects.toThrow(/paket yang tidak ada/);
    expect((await db.packages.toArray()).map(x => x.id)).toEqual(['local']);
  });

  it('rejects duplicate package IDs and malformed coordinates', async () => {
    const duplicate = backup([packageRow('p1'), packageRow('p1')]);
    expect(() => inspectBackup(duplicate)).toThrow(/ID paket duplikat/);
    const invalidCoordinates = backup();
    (invalidCoordinates.data.packages[0] as any).latitude = 95;
    expect(() => inspectBackup(invalidCoordinates)).toThrow(/Latitude di luar batas/);
  });

  it('accepts legacy version-1 backups without newer optional metadata', async () => {
    const legacy = backup();
    expect('schemaVersion' in legacy).toBe(false);
    expect('backupId' in legacy).toBe(false);
    expect(inspectBackup(legacy)).toEqual({ packages: 1, deliveryHistory: 1, settings: 1 });
    await importDatabase(legacy, 'replace');
    expect((await db.packages.toArray()).map(x => x.id)).toEqual(['p1']);
  });

  it('rejects unsupported optional schema metadata', async () => {
    const invalid = { ...backup(), schemaVersion: 2 };
    expect(() => inspectBackup(invalid)).toThrow(/Schema backup tidak didukung/);
  });

  it('rejects an invalid restore mode without changing local data', async () => {
    await db.packages.put(packageRow('keep'));
    await expect(importDatabase(backup(), 'invalid' as any)).rejects.toThrow(/Mode pemulihan tidak valid/);
    expect((await db.packages.toArray()).map(x => x.id)).toEqual(['keep']);
  });

  it('rejects an invalid backup ID when optional metadata is present', () => {
    const invalid = { ...backup(), backupId: '   ' };
    expect(() => inspectBackup(invalid)).toThrow(/ID backup tidak valid/);
  });

  it('rejects an unsupported backup format', async () => {
    expect(() => inspectBackup({ app: 'OTHER', version: 9 })).toThrow(/Format backup/);
  });
});
