import { readCache, writeCache } from './cache';
import type { CachePayload } from './cache';
import { dedupeEntries } from './dedupe';
import { financialScope } from './financialScope';

const EMPTY_STATS = { categoryMonthChange: [], spendingPace: [], windowTotals: [], windowCategorySpend: [] };

export function createSnapshotStore(cache: { readCache: typeof readCache; writeCache: typeof writeCache }) {
  function loadSnapshot(scope = financialScope()): CachePayload | null {
    const saved = cache.readCache(scope);
    if (!saved) return null;
    return { ...saved, statsAvailable: saved.statsAvailable ?? !!saved.stats, entries: dedupeEntries(saved.entries), stats: saved.stats ?? EMPTY_STATS };
  }
  function saveSnapshot(data: CachePayload, scope = financialScope()): void { cache.writeCache(data, scope); }
  return { loadSnapshot, saveSnapshot };
}
export const { loadSnapshot, saveSnapshot } = createSnapshotStore({ readCache, writeCache });
