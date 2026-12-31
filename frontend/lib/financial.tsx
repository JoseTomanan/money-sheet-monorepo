"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { createFinancialWorkflow } from "./financialWorkflow";
import type { FinancialEnvironment } from "./financialWorkflow";
import { createConnectionWorkflow } from "./connectionWorkflow";
import { MockAdapter } from "./adapter-mock";
import { RealAdapter, userMessage } from "./adapter-real";
import { createQueueStorage } from "./queue";
import { createCacheStorage } from "./cache";
import { createSnapshotStore } from "./cacheSync";
import { storageKey } from "./storage-key";
import { MockDataSwitch } from "../components/mock-data-switch";
import { readMockFixture, type MockFixture } from "./mock-stress-data";
import { selectMockFixture } from "./mock";

type Workflow = ReturnType<typeof createFinancialWorkflow>;
type Environment = {
  fixture: MockFixture;
  workflow: Workflow;
  savedGasUrl: () => string | undefined;
  connections: ReturnType<typeof createConnectionWorkflow>;
};
const Context = createContext<Environment | null>(null);
type Toast = FinancialEnvironment["toast"];
type Notice = {
  message: string;
  action: Parameters<Toast["show"]>[1];
  heading?: string;
};

function createWorkflow(toast: Toast, fixture: MockFixture | null) {
  const storage = {
    getItem: (key: string) => localStorage.getItem(storageKey(key)),
    setItem: (key: string, value: string) =>
      localStorage.setItem(storageKey(key), value),
  };
  function savedGasUrl(): string | undefined {
    return readConnection()?.gasUrl;
  }
  function readConnection() {
    try {
      return JSON.parse(storage.getItem("ms_connection") || "null");
    } catch {
      return null;
    }
  }
  const connections = createConnectionWorkflow({
    storage,
    readInitial: readConnection,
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
  const selectedFixture = process.env.NODE_ENV === "development"
    ? fixture ?? readMockFixture(params.get("data"))
    : "demo";
  if (process.env.NODE_ENV === "development" && connections.mockMode.current) {
    selectMockFixture(selectedFixture);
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
  return { workflow, connections, savedGasUrl, fixture: selectedFixture };
}
export function FinancialProvider({ children }: { children: React.ReactNode }) {
  const [workflow, setWorkflow] = useState<Environment | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [fixture, setFixture] = useState<MockFixture | null>(null);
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
    }, fixture);
    setWorkflow(instance);
    void instance.workflow.init();
    return () => instance.workflow.dispose();
  }, [fixture]);
  return (
    <Context.Provider value={workflow}>
      {children}
      {process.env.NODE_ENV === "development" && workflow && (
        <MockDataSwitch
          fixture={workflow.fixture}
          onChange={setFixture}
        />
      )}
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
