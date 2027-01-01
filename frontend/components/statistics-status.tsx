"use client";

import { useFinancial } from "../lib/financial";

export function StatisticsStatus() {
  const store = useFinancial();
  const message = !store?.hasStats ? null
    : !store.hasSnapshot
      ? "Balances awaiting first update"
      : store.balancesStale || store.statisticsAwaitingSync
        ? "Balances awaiting sync"
        : store.statsStale
          ? "Statistics awaiting sync"
          : null;
  return message
    ? <p className="stats-status" role="status">{message}</p>
    : null;
}

export function StatisticsUnavailable({ retry }: { retry: () => void }) {
  return (
    <p className="stats-unavailable">
      Statistics unavailable.{" "}
      <button type="button" onClick={retry}>Retry</button>
    </p>
  );
}
