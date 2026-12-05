"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { createFinancialWorkflow } from "../../frontend/src/lib/financialWorkflow";
import type { FinancialEnvironment } from "../../frontend/src/lib/financialWorkflow";
import { createConnectionWorkflow } from "../../frontend/src/lib/connectionWorkflow";
import { MockAdapter } from "../../frontend/src/lib/adapter-mock";
import { RealAdapter, userMessage } from "../../frontend/src/lib/adapter-real";
import { createQueueStorage } from "../../frontend/src/lib/queue";
import { createCacheStorage } from "../../frontend/src/lib/cache";
import { createSnapshotStore } from "../../frontend/src/lib/cacheSync";

type Workflow = ReturnType<typeof createFinancialWorkflow>;
type Environment = {
  workflow: Workflow;
  connections: ReturnType<typeof createConnectionWorkflow>;
};
const Context = createContext<Environment | null>(null);
type Toast = FinancialEnvironment["toast"];
type Notice = {
  message: string;
  action: Parameters<Toast["show"]>[1];
  heading?: string;
};

function createWorkflow(toast: Toast) {
  // Opt-in for synthetic Svelte fixtures only; ordinary builds remain isolated.
  const prefix =
    process.env.NEXT_PUBLIC_STORAGE_MODE === "fixture-svelte" ? "" : "next_";
  const storage = {
    getItem: (key: string) => localStorage.getItem(`${prefix}${key}`),
    setItem: (key: string, value: string) =>
      localStorage.setItem(`${prefix}${key}`, value),
  };
  const connections = createConnectionWorkflow({
    storage,
    readInitial: () => {
      try {
        return JSON.parse(storage.getItem("ms_connection") || "null");
      } catch {
        return null;
      }
    },
    usesMock: (connection) =>
      connection === null && !storage.getItem("ms_mock_dismissed"),
  });
  const params = new URLSearchParams(window.location.search);
  const gasUrl = params.get("gasUrl");
  const apiSecret = params.get("apiSecret");
  if (gasUrl && apiSecret) {
    connections.setConnection({ gasUrl, apiSecret });
    params.delete("gasUrl");
    params.delete("apiSecret");
    const search = params.toString();
    history.replaceState(
      history.state,
      "",
      window.location.pathname +
        (search ? `?${search}` : "") +
        window.location.hash,
    );
  }
  const queues = createQueueStorage(storage);
  const mock = new MockAdapter();
  const workflow = createFinancialWorkflow({
    connection: connections.connection,
    mockMode: connections.mockMode,
    onConnectionChange: connections.subscribe,
    captureGateway: () => {
      const saved = connections.connection.current
        ? { ...connections.connection.current }
        : null;
      return connections.mockMode.current ? mock : new RealAdapter(() => saved);
    },
    toast,
    online: () => navigator.onLine,
    events: window,
    ...queues,
    ...createSnapshotStore(createCacheStorage(storage)),
  });
  return { workflow, connections };
}
export function FinancialProvider({ children }: { children: React.ReactNode }) {
  const [workflow, setWorkflow] = useState<Environment | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  useEffect(() => {
    const instance = createWorkflow({
      show: (message, action, _variant, presentation) => {
        setNotice({
          message:
            typeof message === "string"
              ? message
              : message instanceof Error
                ? message.message
                : userMessage(message),
          action,
          heading: presentation?.heading,
        });
      },
      dismiss: () => setNotice(null),
    });
    setWorkflow(instance);
    void instance.workflow.init();
    return () => instance.workflow.dispose();
  }, []);
  return (
    <Context.Provider value={workflow}>
      {children}
      {notice && (
        <div className="financial-error" role="alert">
          <div>
            {notice.heading && <strong>{notice.heading}</strong>}
            <p>{notice.message}</p>
            {notice.action && (
              <button
                className="financial-action"
                type="button"
                onClick={notice.action.run}
              >
                {notice.action.label}
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss error"
          >
            ×
          </button>
        </div>
      )}
    </Context.Provider>
  );
}
const noSubscribe = () => () => {};
const zero = () => 0;
export function useFinancial() {
  const workflow = useContext(Context)?.workflow;
  useSyncExternalStore(
    workflow?.subscribe ?? noSubscribe,
    workflow?.getSnapshot ?? zero,
    zero,
  );
  return workflow;
}

export function useConnectionEnvironment() {
  return useContext(Context);
}
