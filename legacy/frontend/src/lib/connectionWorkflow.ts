import type { Connection } from './types';

export interface ConnectionEnvironment {
  storage: Pick<Storage, 'getItem' | 'setItem'>;
  readInitial(): Connection | null;
  usesMock(connection: Connection | null): boolean;
}

/** Persistence and lifetime notifications shared by frontend bindings. */
export function createConnectionWorkflow(env: ConnectionEnvironment, makeState: <T extends object>(value: T) => T = value => value) {
  let initial: Connection | null;
  try { initial = env.readInitial(); } catch { initial = null; }
  const state = makeState({ current: initial });
  const listeners = new Set<() => void>();
  if (initial != null && !env.storage.getItem('ms_mock_dismissed')) env.storage.setItem('ms_mock_dismissed', '1');
  return {
    connection: { get current() { return state.current; } },
    mockMode: { get current() { return env.usesMock(state.current); } },
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    setConnection(connection: Connection) {
      env.storage.setItem('ms_connection', JSON.stringify(connection));
      if (state.current?.gasUrl === connection.gasUrl && state.current.apiSecret === connection.apiSecret) return;
      state.current = connection;
      for (const listener of listeners) listener();
    },
  };
}
