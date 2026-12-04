import type { Entry, MasterRow, CategoryMap, Config, StatsData } from './types';
import { financialScope, scopedKey } from './financialScope';

export interface CachePayload {
  // Metadata-only records never claim a confirmed financial baseline.
  financialAvailable?: boolean;
  categoriesAvailable?: boolean;
  categoriesFetchedAt?: number;
  configFetchedAt?: number;
  lastUpdated?: number;
  statsStale?: boolean;
  statsAvailable?: boolean;
  acknowledged?: { entries: Entry[]; deletedIds: number[] };
  entries: Entry[];
  master: MasterRow;
  categories: CategoryMap;
  config?: Config;
  stats?: StatsData;
}

export function createCacheStorage(storage: Pick<Storage, 'getItem' | 'setItem'>) {
  function readCache(scope = financialScope()): CachePayload | null {
    if (scope === null) return null;
    try {
      const raw = storage.getItem(scopedKey('ms_cache', scope));
      return raw ? (JSON.parse(raw) as CachePayload) : null;
    } catch { return null; }
  }
  function writeCache(data: CachePayload, scope = financialScope()): void {
    if (scope === null) return;
    try { storage.setItem(scopedKey('ms_cache', scope), JSON.stringify(data)); } catch {}
  }
  return { readCache, writeCache };
}
const defaults = createCacheStorage({ getItem: key => localStorage.getItem(key), setItem: (key, value) => localStorage.setItem(key, value) });
export const { readCache, writeCache } = defaults;
