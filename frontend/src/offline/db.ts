import Dexie, { Table } from 'dexie';

export type OfflineEntityType =
  | 'DSR'
  | 'MEASUREMENT'
  | 'STOCK_MOVEMENT'
  | 'MANPOWER_LOG'
  | 'EQUIPMENT_LOG';

export interface OfflineMutationRecord {
  clientSyncId: string;
  projectId: string;
  entityType: OfflineEntityType;
  clientUpdatedAt: string;
  payload: Record<string, unknown>;
  status: 'PENDING' | 'CONFLICT';
  conflictReason?: string;
  serverRecord?: unknown;
}

export interface ProjectBootstrapCache {
  projectId: string;
  syncedAt: string;
  data: unknown;
}

class BillxOfflineDb extends Dexie {
  mutations!: Table<OfflineMutationRecord, string>;
  bootstrap!: Table<ProjectBootstrapCache, string>;

  constructor() {
    super('billx_v3_offline');
    this.version(1).stores({
      mutations: 'clientSyncId, projectId, entityType, status',
      bootstrap: 'projectId',
    });
  }
}

export const offlineDb = new BillxOfflineDb();
