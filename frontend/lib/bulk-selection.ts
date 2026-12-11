import type { useFinancial } from "./financial";

export type BulkDeleteProposal = {
  ids: number[];
  lifetime: number;
  pointer: boolean;
  onAccepted: () => void;
};

export function eligibleBulkEntryIds(store: ReturnType<typeof useFinancial>) {
  if (!store) return new Set<number>();
  const { busyIds, deletePendingIds } = store;
  return new Set(
    store.entries
      .filter(({ id }) => id >= 0 && !busyIds.has(id) && !deletePendingIds.has(id))
      .map(({ id }) => id),
  );
}
