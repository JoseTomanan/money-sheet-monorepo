import { it, expect } from 'vitest';
import { createFinancialWorkflow } from './financialWorkflow';

it('exposes financial state without a Svelte runtime', () => {
  const owner = createFinancialWorkflow({
    connection: { current: null }, mockMode: { current: false },
    onConnectionChange: () => () => {},
    captureGateway: () => { throw new Error('unexpected request'); },
    toast: { show() {}, dismiss() {} },
    online: () => true, events: { addEventListener() {}, removeEventListener() {} },
    queueFor: () => { throw new Error('unexpected queue'); },
    hasLegacyWork: () => false, associateLegacyWork() {},
    loadSnapshot: () => null, saveSnapshot() {},
  });
  expect(owner.syncStatus.phase).toBe('inactive');
  expect(owner.entries).toEqual([]);
  owner.dispose();
});

it('notifies non-Svelte consumers when financial state changes', () => {
  const owner = createFinancialWorkflow({
    connection: { current: null }, mockMode: { current: false },
    onConnectionChange: () => () => {}, captureGateway: () => { throw new Error('unexpected request'); },
    toast: { show() {}, dismiss() {} }, online: () => true,
    events: { addEventListener() {}, removeEventListener() {} },
    queueFor: () => { throw new Error('unexpected queue'); },
    hasLegacyWork: () => false, associateLegacyWork() {}, loadSnapshot: () => null, saveSnapshot() {},
  });
  const changes: number[] = [];
  const unsubscribe = owner.subscribe(() => changes.push(owner.getSnapshot()));
  owner.dispose();
  expect(changes.length).toBeGreaterThan(0);
  expect(owner.getSnapshot()).toBeGreaterThan(0);
  unsubscribe();
});

it('retains admitted work at its destination when a Connection changes during delivery', async () => {
  const { queueFor, hasLegacyWork, associateLegacyWork } = await import('./queue');
  const { loadSnapshot, saveSnapshot } = await import('./cacheSync');
  localStorage.clear();
  let complete!: (entry: any) => void;
  const write = new Promise<any>(resolve => { complete = resolve; });
  const payload = { date: '2026-10-11', tag: 'FOOD', description: 'Lunch', direction: 'I' as const, amount: 10 };
  const adapter = {
    getEntries: async () => [], getMaster: async () => ({ onHand: 0, budgets: {} }),
    getCategories: async () => ({ FOOD: [] }), getConfig: async () => ({ currency: 'P' }),
    getStats: async () => ({ categoryMonthChange: [], spendingPace: [], windowTotals: [], windowCategorySpend: [] }),
    addEntry: () => write, addEntries: async () => [], updateEntry: async () => {}, deleteEntry: async () => {}, validateConnection: async () => {},
  };
  const connection = { current: { gasUrl: 'https://workflow-a.example', apiSecret: 'secret' } };
  let changed = () => {};
  const owner = createFinancialWorkflow({ connection, mockMode: { current: false }, onConnectionChange: listener => { changed = listener; return () => {}; },
    captureGateway: () => adapter, toast: { show() {}, dismiss() {} }, online: () => true, events: window,
    queueFor, hasLegacyWork, associateLegacyWork, loadSnapshot, saveSnapshot });
  await owner.refreshAll();
  const submission = owner.submitAddEntry(payload);
  expect(submission.accepted).toBe(true);
  const queued = queueFor('https://workflow-a.example').readQueue();
  expect(queued).toHaveLength(1);
  expect(queued[0]).toMatchObject({ op: 'add', payload, mutationId: expect.any(String) });
  connection.current = { gasUrl: 'https://workflow-b.example', apiSecret: 'other' };
  changed();
  complete({ ...payload, id: 1, row: 3, mainCategory: 'FOOD' });
  await submission.completion;
  expect(owner.entries).toEqual([]);
  expect(queueFor('https://workflow-b.example').readQueue()).toEqual([]);
  owner.dispose();
});
