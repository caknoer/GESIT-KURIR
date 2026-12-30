import Dexie, { type Table } from 'dexie';
import type { AppSettings, DeliveryHistory, DeliveryPackage, PackageStatus } from './types';

export type RestoreMode = 'merge' | 'replace';
export interface BackupSummary { packages: number; deliveryHistory: number; settings: number; }

class GesitDatabase extends Dexie {
  packages!: Table<DeliveryPackage, string>;
  deliveryHistory!: Table<DeliveryHistory, string>;
  settings!: Table<AppSettings, string>;
  constructor() {
    // Keep the legacy database name to preserve existing browser data.
    super('GESIT_LITE_DB');
    this.version(1).stores({
      packages: 'id, status, recipient, createdAt, updatedAt',
      deliveryHistory: 'id, packageId, status, changedAt',
      settings: 'key'
    });
  }
}
export const db = new GesitDatabase();

const record = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const date = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));
const status = (v: unknown): v is PackageStatus => v === 'pending' || v === 'success' || v === 'failed';

function validateBackup(payload: unknown) {
  if (!record(payload) || payload.app !== 'GESIT' || payload.format !== 'gesit-local-backup' || payload.version !== 1) {
    throw new Error('Format backup tidak dikenali atau versinya tidak didukung.');
  }
  if (!date(payload.exportedAt) || !record(payload.data)) throw new Error('Metadata atau struktur backup tidak valid.');
  // Metadata ini ditambahkan pada backup yang lebih baru; backup v1 lama tetap diterima.
  if (payload.schemaVersion !== undefined && payload.schemaVersion !== 1) throw new Error('Schema backup tidak didukung.');
  if (payload.backupId !== undefined && !text(payload.backupId)) throw new Error('ID backup tidak valid.');
  const { packages, deliveryHistory, settings } = payload.data;
  if (!Array.isArray(packages) || !Array.isArray(deliveryHistory) || !Array.isArray(settings)) throw new Error('Struktur backup tidak lengkap.');
  if (![...packages, ...deliveryHistory, ...settings].every(record)) throw new Error('Ada baris data backup yang tidak valid.');
  const packageIds = new Set<string>(), historyIds = new Set<string>(), settingKeys = new Set<string>();
  for (const p of packages as Record<string, unknown>[]) {
    if (!text(p.id) || !text(p.recipient) || !text(p.address) || !status(p.status) || !date(p.createdAt) || !date(p.updatedAt)) throw new Error('Ada data paket yang tidak valid.');
    if (packageIds.has(p.id)) throw new Error('ID paket duplikat: ' + p.id);
    packageIds.add(p.id);
    if (p.deliveredAt !== null && p.deliveredAt !== undefined && !date(p.deliveredAt)) throw new Error('Tanggal pengiriman tidak valid.');
    for (const k of ['phone','trackingNumber','village','hamlet','notes','photoDataUrl']) if (p[k] !== undefined && typeof p[k] !== 'string') throw new Error('Kolom paket ' + k + ' tidak valid.');
    for (const k of ['latitude','longitude']) if (p[k] !== undefined && (typeof p[k] !== 'number' || !Number.isFinite(p[k]))) throw new Error('Koordinat paket tidak valid.');
    if (typeof p.latitude === 'number' && (p.latitude < -90 || p.latitude > 90)) throw new Error('Latitude di luar batas.');
    if (typeof p.longitude === 'number' && (p.longitude < -180 || p.longitude > 180)) throw new Error('Longitude di luar batas.');
  }
  for (const h of deliveryHistory as Record<string, unknown>[]) {
    if (!text(h.id) || !text(h.packageId) || !status(h.status) || !date(h.changedAt)) throw new Error('Ada riwayat pengiriman yang tidak valid.');
    if (historyIds.has(h.id)) throw new Error('ID riwayat duplikat: ' + h.id);
    historyIds.add(h.id);
    if (!packageIds.has(h.packageId)) throw new Error('Riwayat merujuk paket yang tidak ada: ' + h.packageId);
  }
  for (const s of settings as Record<string, unknown>[]) {
    if (!text(s.key) || typeof s.value !== 'string') throw new Error('Ada pengaturan aplikasi yang tidak valid.');
    if (settingKeys.has(s.key)) throw new Error('Pengaturan duplikat: ' + s.key);
    settingKeys.add(s.key);
  }
  return { packages: packages as DeliveryPackage[], deliveryHistory: deliveryHistory as DeliveryHistory[], settings: settings as AppSettings[] };
}

export async function exportDatabase() {
  const [packages, deliveryHistory, allSettings] = await Promise.all([db.packages.toArray(), db.deliveryHistory.toArray(), db.settings.toArray()]);
  // Authentication, lockout, and device-bound biometric metadata must never enter portable backups.
  const settings = allSettings.filter(item => !['local_auth_v1', 'local_auth_lockout_v1', 'local_auth_biometric_v1'].includes(item.key));
  return {
    app: 'GESIT', format: 'gesit-local-backup', version: 1, schemaVersion: 1,
    backupId: crypto.randomUUID(), exportedAt: new Date().toISOString(),
    data: { packages, deliveryHistory, settings }
  } as const;
}
export function inspectBackup(payload: unknown): BackupSummary {
  const data = validateBackup(payload);
  return { packages: data.packages.length, deliveryHistory: data.deliveryHistory.length, settings: data.settings.length };
}
export async function importDatabase(payload: unknown, mode: RestoreMode = 'merge'): Promise<BackupSummary> {
  if (mode !== 'merge' && mode !== 'replace') throw new Error('Mode pemulihan tidak valid.');
  const data = validateBackup(payload);
  await db.transaction('rw', db.packages, db.deliveryHistory, db.settings, async () => {
    const protectedSettings = (await db.settings.toArray()).filter(item =>
      item.key === 'local_auth_v1' || item.key === 'local_auth_lockout_v1' || item.key === 'local_auth_biometric_v1'
    );
    const portableSettings = data.settings.filter(item =>
      !['local_auth_v1', 'local_auth_lockout_v1', 'local_auth_biometric_v1'].includes(item.key)
    );
    if (mode === 'replace') {
      await Promise.all([db.packages.clear(), db.deliveryHistory.clear(), db.settings.clear()]);
      await db.settings.bulkPut(protectedSettings);
    }
    await db.packages.bulkPut(data.packages);
    await db.deliveryHistory.bulkPut(data.deliveryHistory);
    await db.settings.bulkPut(portableSettings);
  });
  return { packages: data.packages.length, deliveryHistory: data.deliveryHistory.length, settings: data.settings.length };
}
