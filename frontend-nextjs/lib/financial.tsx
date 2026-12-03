"use client";
import { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";
import { createFinancialWorkflow } from "../../frontend/src/lib/financialWorkflow";
import { createConnectionWorkflow } from "../../frontend/src/lib/connectionWorkflow";
import { MockAdapter } from "../../frontend/src/lib/adapter-mock";
import { RealAdapter } from "../../frontend/src/lib/adapter-real";
import { createQueueStorage } from "../../frontend/src/lib/queue";
import { scopedKey } from "../../frontend/src/lib/financialScope";
import { dedupeEntries } from "../../frontend/src/lib/dedupe";
import type { CachePayload } from "../../frontend/src/lib/cache";

type Workflow = ReturnType<typeof createFinancialWorkflow>;
type Environment = { workflow: Workflow; connections: ReturnType<typeof createConnectionWorkflow> };
const Context = createContext<Environment | null>(null);
function createWorkflow() {
  const storage = {
    getItem: (key: string) => localStorage.getItem(`next_${key}`),
    setItem: (key: string, value: string) => localStorage.setItem(`next_${key}`, value),
  };
  const connections = createConnectionWorkflow({
    storage,
    readInitial: () => { try { return JSON.parse(storage.getItem('ms_connection') || 'null'); } catch { return null; } },
    usesMock: connection => connection === null && !storage.getItem('ms_mock_dismissed'),
  });
  const params = new URLSearchParams(window.location.search);
  const gasUrl = params.get('gasUrl');
  const apiSecret = params.get('apiSecret');
  if (gasUrl && apiSecret) {
    connections.setConnection({ gasUrl, apiSecret });
    params.delete('gasUrl'); params.delete('apiSecret');
    const search = params.toString();
    history.replaceState(null, '', window.location.pathname + (search ? `?${search}` : '') + window.location.hash);
  }
  const queues = createQueueStorage(storage);
  const mock = new MockAdapter();
  const workflow = createFinancialWorkflow({
    connection: connections.connection,
    mockMode: connections.mockMode,
    onConnectionChange: connections.subscribe,
    captureGateway: () => {
      const saved = connections.connection.current ? { ...connections.connection.current } : null;
      return connections.mockMode.current ? mock : new RealAdapter(() => saved);
    },
    toast: { show: () => {}, dismiss: () => {} }, online: () => navigator.onLine, events: window,
    ...queues,
    loadSnapshot: (scope) => {
      if (!scope) return null;
      try {
        const raw = storage.getItem(scopedKey('ms_cache', scope));
        if (!raw) return null;
        const cache = JSON.parse(raw) as CachePayload;
        return { ...cache, statsAvailable: cache.statsAvailable ?? !!cache.stats, entries: dedupeEntries(cache.entries), stats: cache.stats ?? { categoryMonthChange: [], spendingPace: [], windowTotals: [], windowCategorySpend: [] } };
      } catch { return null; }
    },
    saveSnapshot: (data, scope) => { if (scope) try { storage.setItem(scopedKey('ms_cache', scope), JSON.stringify(data)); } catch {} },
  });
  return { workflow, connections };
}
export function FinancialProvider({ children }: { children: React.ReactNode }) {
  const [workflow, setWorkflow] = useState<Environment | null>(null);
  useEffect(() => { const instance = createWorkflow(); setWorkflow(instance); void instance.workflow.init(); return () => instance.workflow.dispose(); }, []);
  return <Context.Provider value={workflow}>{children}</Context.Provider>;
}
const noSubscribe = () => () => {};
const zero = () => 0;
export function useFinancial() {
  const workflow = useContext(Context)?.workflow;
  useSyncExternalStore(workflow?.subscribe ?? noSubscribe, workflow?.getSnapshot ?? zero, zero);
  return workflow;
}

export function useConnectionEnvironment() { return useContext(Context); }
