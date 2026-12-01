import { connection, mockMode, onConnectionChange } from './connection.svelte';
import { captureGateway } from './api';
import { loadSnapshot, saveSnapshot } from './cacheSync';
import { toast } from './toast.svelte';
import { queueFor, hasLegacyWork, associateLegacyWork } from './queue';
import { createFinancialWorkflow } from './financialWorkflow';

function reactive<T extends object>(value: T): T {
  const state = $state(value);
  return state;
}

export const store = createFinancialWorkflow({
  connection, mockMode, onConnectionChange, captureGateway, toast,
  online: () => navigator.onLine, events: window,
  queueFor, hasLegacyWork, associateLegacyWork, loadSnapshot, saveSnapshot,
}, reactive);
