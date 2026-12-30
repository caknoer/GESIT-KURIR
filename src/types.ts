export type PackageStatus = 'pending' | 'success' | 'failed';

export interface DeliveryPackage {
  id: string;
  recipient: string;
  phone: string;
  trackingNumber?: string;
  address: string;
  village?: string;
  hamlet?: string;
  notes: string;
  photoDataUrl?: string;
  latitude?: number;
  longitude?: number;
  status: PackageStatus;
  createdAt: string;
  updatedAt: string;
  deliveredAt: string | null;
}

export interface DeliveryHistory {
  id: string;
  packageId: string;
  status: PackageStatus;
  changedAt: string;
}

export interface AppSettings {
  key: string;
  value: string;
}

export interface GesitBackup {
  app: 'GESIT';
  format: 'gesit-local-backup';
  version: 1;
  schemaVersion?: 1;
  backupId?: string;
  exportedAt: string;
  data: {
    packages: DeliveryPackage[];
    deliveryHistory: DeliveryHistory[];
    settings: AppSettings[];
  };
}
