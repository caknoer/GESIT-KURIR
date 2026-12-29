import Dexie, { type Table } from 'dexie';
import type { AppSettings, DeliveryHistory, DeliveryPackage } from './types';

class GesitDatabase extends Dexie {
  packages!: Table<DeliveryPackage, string>;
  deliveryHistory!: Table<DeliveryHistory, string>;
  settings!: Table<AppSettings, string>;

  constructor() {
    super('GESIT_LITE_DB');
    this.version(1).stores({
      packages: 'id, status, recipient, createdAt, updatedAt',
      deliveryHistory: 'id, packageId, status, changedAt',
      settings: 'key'
    });
  }
}

export const db = new GesitDatabase();

export async function exportDatabase() {
  const [packages, deliveryHistory, settings] = await Promise.all([
    db.packages.toArray(),
    db.deliveryHistory.toArray(),
    db.settings.toArray()
  ]);
  return {
    app: 'GESIT',
    format: 'gesit-local-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: { packages, deliveryHistory, settings }
  } as const;
}

export async function importDatabase(payload: unknown) {
  if (!payload || typeof payload !== 'object') throw new Error('File backup tidak valid.');
  const backup = payload as Record<string, unknown>;
  if (backup.app !== 'GESIT' || backup.format !== 'gesit-local-backup' || backup.version !== 1) {
    throw new Error('Format backup tidak dikenali atau versinya tidak didukung.');
  }
  const data = backup.data as Record<string, unknown> | undefined;
  if (!data || !Array.isArray(data.packages) || !Array.isArray(data.deliveryHistory) || !Array.isArray(data.settings)) {
    throw new Error('Struktur data backup tidak lengkap.');
  }
  const packages = data.packages as DeliveryPackage[];
  const history = data.deliveryHistory as DeliveryHistory[];
  const settings = data.settings as AppSettings[];
  for (const item of packages) {
    if (!item.id || !item.recipient || !item.address || !['pending', 'success', 'failed'].includes(item.status)) {
      throw new Error('Ada data paket yang tidak valid. Tidak ada data yang diimpor.');
    }
  }
  await db.transaction('rw', db.packages, db.deliveryHistory, db.settings, async () => {
    await db.packages.bulkPut(packages);
    await db.deliveryHistory.bulkPut(history);
    await db.settings.bulkPut(settings);
  });
  return packages.length;
}