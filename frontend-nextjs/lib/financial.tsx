"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { createFinancialWorkflow } from "../../frontend/src/lib/financialWorkflow";
import { MockAdapter } from "../../frontend/src/lib/adapter-mock";
import { queueFor } from "../../frontend/src/lib/queue";

type Workflow = ReturnType<typeof createFinancialWorkflow>;
const Context = createContext<Workflow | null>(null);
function createWorkflow() {
  const adapter = new MockAdapter();
  return createFinancialWorkflow({
    connection: { current: null },
    mockMode: { current: true },
    onConnectionChange: () => () => {},
    captureGateway: () => adapter,
    toast: { show: () => {}, dismiss: () => {} },
    online: () => navigator.onLine,
    events: window,
    queueFor,
    hasLegacyWork: () => false,
    associateLegacyWork: () => {},
    loadSnapshot: () => null,
    saveSnapshot: () => {},
  });
}
export function FinancialProvider({ children }: { children: React.ReactNode }) {
  const [workflow, setWorkflow] = useState<Workflow | null>(null);
  useEffect(() => {
    const instance = createWorkflow();
    setWorkflow(instance);
    void instance.init();
    return () => instance.dispose();
  }, []);
  return <Context.Provider value={workflow}>{children}</Context.Provider>;
}
const noSubscribe = () => () => {};
const zero = () => 0;
export function useFinancial() {
  const workflow = useContext(Context);
  useSyncExternalStore(
    workflow?.subscribe ?? noSubscribe,
    workflow?.getSnapshot ?? zero,
    zero,
  );
  return workflow;
}
