import { beforeEach, expect, it, vi } from 'vitest';
import { render } from '@testing-library/svelte';
import BalanceStatus from './BalanceStatus.svelte';

const mockStore = vi.hoisted(() => ({ hasSnapshot: true, hasStats: true, statsPending: false, statsStale: true, balancesStale: false, statisticsAwaitingSync: false, lastUpdated: 1_792_000_000_000 }));
vi.mock('../../lib/store.svelte', () => ({ store: mockStore }));
beforeEach(() => { mockStore.hasSnapshot = true; mockStore.hasStats = true; mockStore.balancesStale = false; mockStore.statisticsAwaitingSync = false; });
it('keeps the balance status area clear during an ordinary refresh', () => {
  const { queryByRole } = render(BalanceStatus, { statistics: true });
  expect(queryByRole('status')).not.toBeInTheDocument();
});
it('identifies write-stale statistics even after core balances reconcile', () => {
  mockStore.statisticsAwaitingSync = true;
  const { getByRole } = render(BalanceStatus, { statistics: true });
  expect(getByRole('status')).toHaveTextContent('Balances awaiting sync');
});
it('identifies Home balances as estimates while a change is pending', () => {
  mockStore.balancesStale = true;
  const { getByRole } = render(BalanceStatus, { estimated: true });
  expect(getByRole('status')).toHaveTextContent('Estimated balances');
});
it('identifies unavailable statistics without suggesting zero balances', () => {
  mockStore.hasStats = false;
  const { getByRole } = render(BalanceStatus, { statistics: true });
  expect(getByRole('status')).toHaveTextContent('Statistics unavailable');
});
