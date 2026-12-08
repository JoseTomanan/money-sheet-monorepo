import { readSavedConnection, usesMock } from './financialScope';
import { createConnectionWorkflow } from './connectionWorkflow';

function reactive<T extends object>(value: T): T {
  const state = $state(value);
  return state;
}
const workflow = createConnectionWorkflow({ storage: localStorage, readInitial: readSavedConnection, usesMock }, reactive);
export const connection = workflow.connection;
export const mockMode = workflow.mockMode;
export const onConnectionChange = workflow.subscribe;
export const setConnection = workflow.setConnection;

export function importFromUrl(): void {
  const params = new URLSearchParams(window.location.search);
  const gasUrl = params.get('gasUrl');
  const apiSecret = params.get('apiSecret');
  if (gasUrl && apiSecret) {
    setConnection({ gasUrl, apiSecret });
    history.replaceState(null, '', window.location.pathname + window.location.hash);
  }
}

export function exitMockMode(): void {
  localStorage.setItem('ms_mock_dismissed', '1');
  localStorage.removeItem('ms_cache');
  window.location.reload();
}

export function generateSetupUrl(): string {
  const conn = connection.current;
  if (!conn) return '';
  const params = new URLSearchParams({ gasUrl: conn.gasUrl, apiSecret: conn.apiSecret });
  return `${window.location.origin}${window.location.pathname}?${params}`;
}
