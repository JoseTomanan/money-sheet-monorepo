import { QueuePersistenceError } from './queueErrors';
export { QueuePersistenceError } from './queueErrors';
import { isQueueable, isAuthError } from './adapter-real';
import { createMutationId } from './mutationId';
import type { AddEntryPayload, Entry, UpdateEntryPatch } from './types';

import { financialScope, scopedKey } from './financialScope';

function mergeEntryPatches(previous: UpdateEntryPatch, next: UpdateEntryPatch): UpdateEntryPatch {
  if (next.amount === undefined && next.amountExpression === undefined && next.remainder === undefined) {
    return { ...previous, ...next };
  }
  const { amount: _amount, amountExpression: _expression, remainder: _remainder, ...metadata } = previous;
  return { ...metadata, ...next };
}

export type QueueItem =
  | { op: "add"; tempId: number; payload: AddEntryPayload; mutationId?: string }
  // A Split Entry / Fund Redistribution batch that failed to reach GAS online.
  // Self-contained: all data needed to replay it as one addEntries lives on
  // this item — see ADR-0004's amendment. Frozen until synced (issue #111):
  // no per-leg edit/delete coalescing is introduced for it.
  | { op: "addBatch"; tempIds: number[]; payloads: AddEntryPayload[]; mutationId?: string }
  | { op: "edit"; id: number; patch: UpdateEntryPatch }
  | { op: "delete"; id: number };

export type AddOutcome =
  | { status: 'confirmed'; entry: Entry }
  | { status: 'queued'; error?: unknown }
  | { status: 'failed'; error: unknown };

export type AddBatchOutcome =
  | { status: 'confirmed'; entries: Entry[] }
  | { status: 'queued'; error?: unknown }
  | { status: 'failed'; error: unknown };

export type MutateOutcome =
  | { status: 'confirmed' }
  | { status: 'queued'; error?: unknown }
  | { status: 'failed'; error: unknown };

export type DrainItemResult =
  | { item: QueueItem; status: 'drained'; entry?: Entry; entries?: Entry[] }
  | { item: QueueItem; status: 'stopped'; error: unknown }
  | { item: QueueItem; status: 'rejected'; error: unknown };

export function isLocalEntryId(id: number): boolean {
  return id < 0;
}

export function localEntryIdsFromQueue(queue: QueueItem[]): Set<number> {
  return new Set(
    queue.flatMap((item) => {
      if (item.op === 'add') return [item.tempId];
      if (item.op === 'addBatch') return item.tempIds;
      return [item.id];
    }),
  );
}

function createQueue(scope: string | null, persistentStorage: Pick<Storage, 'getItem' | 'setItem'>, readLegacyAssociation: () => { scope: string; raw: string } | null) {
  const KEY = scopedKey('ms_queue', scope);
  const memory = new Map<string, string>();
  const storage = scope === null ? { getItem: (key: string) => memory.get(key) ?? null, setItem: (key: string, value: string) => { memory.set(key, value); } } : persistentStorage;


  let staged: QueueItem[] | null = null;
  let replaying = false;
  let blocked = false;
  const idleWaiters = new Set<() => void>();
  const activeSubmissions = new Set<string>();

  // Queue snapshots are detached JSON values. Match only the first occurrence
  // of each active request so an identical later edit still remains pending.
  function activeIndices(queue: QueueItem[]): Set<number> {
    return new Set([...activeSubmissions].map(key => queue.findIndex(item => JSON.stringify(item) === key)));
  }

  function removeDelivered(item: QueueItem): void {
    const queue = readQueue();
    const key = JSON.stringify(item);
    const index = queue.findIndex(pending => JSON.stringify(pending) === key);
    if (index === -1) throw new Error('The pending request changed during delivery.');
    writeQueue(queue.filter((_, i) => i !== index));
  }

  function readQueue(): QueueItem[] {
    if (staged !== null) return staged;
    try {
      const raw = storage.getItem(KEY);
      const association = scope === null ? null : readLegacyAssociation();
      const recovered = !raw && association?.scope === scope ? association.raw : null;
      const queue = raw ? JSON.parse(raw) : recovered ? JSON.parse(recovered) : [];
      if (!Array.isArray(queue)) throw new Error('Expected an Offline Queue array');
      if (recovered) writeQueue(queue);
      return queue;
    } catch (cause) {
      throw new QueuePersistenceError('read', cause);
    }
  }

  function writeQueue(q: QueueItem[]): void {
    if (staged !== null) { staged = q; return; }
    try {
      storage.setItem(KEY, JSON.stringify(q));
    } catch (cause) {
      throw new QueuePersistenceError('write', cause);
    }
  }

  /** Administrative recovery only: intentionally replaces/discards pending work. */
  function restoreQueueForRecovery(queue: QueueItem[]): void {
    if (replaying || activeSubmissions.size > 0) throw new Error('Wait for pending delivery before restoring the Offline Queue.');
    writeQueue(queue);
  }

  function enqueue(item: QueueItem): void {
    const q = readQueue();

    if (item.op === "add" || item.op === "addBatch") {
      const pendingIds = localEntryIdsFromQueue(q);
      const ids = item.op === 'add' ? [item.tempId] : item.tempIds;
      if (ids.some(id => !Number.isSafeInteger(id) || id >= 0)) {
        throw new Error('New saves require negative temporary Entry IDs.');
      }
      if (ids.some(id => pendingIds.has(id))) {
        throw new Error('A pending save already owns this temporary Entry ID.');
      }
      writeQueue([...q, item]);
      return;
    }

    const key = item.id;
    if (key < 0) throw new Error('This entry is waiting to sync — sync it first, then try again.');
    const active = activeIndices(q);
    const existingIdx = q.findLastIndex(
      (qi, index) => !active.has(index) && (!replaying || index !== 0) && (
        (qi.op === "edit" && qi.id === key) ||
        (qi.op === "delete" && qi.id === key))
    );

    if (existingIdx === -1) {
      writeQueue([...q, item]);
      return;
    }

    const existing = q[existingIdx];

    if (item.op === "edit") {
      const merged = [...q];
      if (existing.op === "edit") {
        merged[existingIdx] = {
          op: "edit",
          id: existing.id,
          patch: mergeEntryPatches(existing.patch, item.patch),
        };
      } else {
        merged.push(item); // existing is delete — shouldn't happen, safety fallback
      }
      writeQueue(merged);
      return;
    }

    // item.op === "delete"
    const merged = [...q];
    merged[existingIdx] = item;
    writeQueue(merged);
  }

  /** Pending single saves and all legs of pending atomic batches are frozen. */
  function isQueuedAddId(id: number): boolean {
    return readQueue().some((item) =>
      (item.op === 'add' && item.tempId === id)
      || (item.op === 'addBatch' && item.tempIds.includes(id)),
    );
  }

  function getLocalEntryIds(): Set<number> {
    return localEntryIdsFromQueue(readQueue());
  }

  type Submission<T> =
    | { status: 'confirmed'; value: T }
    | { status: 'queued'; error?: unknown }
    | { status: 'failed'; error: unknown };

  // Persist before delivery. Unrelated confirmed-entry operations can retain
  // their independent online lifecycle; work behind an offline/replay item waits.
  function admitItem<T>(item: QueueItem, deliver: (saved: QueueItem) => Promise<T>, persisted = false, group: Set<string> = new Set()): { accepted: boolean; error?: unknown; completion: Promise<Submission<T>> } {
    let saved: QueueItem;
    try {
      const queue = persisted ? readQueue().filter(pending => !group.has(JSON.stringify(pending))) : readQueue();
      const active = activeIndices(queue);
      const independent = (item.op === 'edit' || item.op === 'delete')
        && queue.every((pending, index) => active.has(index)
          && !((pending.op === 'edit' || pending.op === 'delete') && pending.id === item.id));
      const hasPending = queue.length > 0 && !independent;
      // Delivery receives a detached snapshot, never a caller-owned mutable object.
      saved = JSON.parse(JSON.stringify(item)) as QueueItem;
      if (!persisted) enqueue(saved);
      if (hasPending || replaying) return { accepted: true, completion: Promise.resolve({ status: 'queued' }) };
    } catch (error) {
      return { accepted: false, error, completion: Promise.resolve({ status: 'failed', error }) };
    }
    const key = JSON.stringify(saved);
    activeSubmissions.add(key);
    const completion = (async (): Promise<Submission<T>> => {
      try {
        let value: T;
        try {
          value = await deliver(saved);
        } catch (error) {
          if (isQueueable(error)) { blocked = true; return { status: 'queued', error }; }
          // Definitive validation failures need not be retried. A failed removal
          // still leaves durable pending work, so never report that it disappeared.
          try { removeDelivered(saved); }
          catch (error) { blocked = true; return { status: 'queued', error }; }
          return { status: 'failed', error };
        }
        try { removeDelivered(saved); }
        catch (error) { blocked = true; return { status: 'queued', error }; }
        return { status: 'confirmed', value };
      } finally {
        activeSubmissions.delete(key);
        if (activeSubmissions.size === 0) { for (const resume of idleWaiters) resume(); idleWaiters.clear(); }
      }
    })();
    return { accepted: true, completion };
  }

  function admit<T>(item: QueueItem, deliver: (saved: QueueItem) => Promise<T>) {
    return admitItem(item, deliver);
  }

  function submit<T>(item: QueueItem, deliver: (saved: QueueItem) => Promise<T>): Promise<Submission<T>> {
    return admitItem(item, deliver).completion;
  }

  /** Admit a bulk gesture with one durable write before any request is sent. */
  function admitMany(items: QueueItem[], deliver: (saved: QueueItem) => Promise<void>) {
    let mustWait = false;
    try {
      const existing = readQueue();
      const active = activeIndices(existing);
      mustWait = replaying || existing.some((pending, index) => !active.has(index)
        || items.some(item => (item.op === 'edit' || item.op === 'delete')
          && (pending.op === 'edit' || pending.op === 'delete') && pending.id === item.id));
      staged = existing;
      for (const item of items) enqueue(item);
      const saved = staged;
      staged = null;
      writeQueue(saved);
    } catch (error) {
      staged = null;
      return { accepted: false, error, completions: items.map(() => Promise.resolve<Submission<void>>({ status: 'failed', error })) };
    }
    // Bulk confirmed-entry requests may deliver independently; older failed
    // work still prevents any new request from bypassing it.
    if (mustWait) return { accepted: true, completions: items.map(() => Promise.resolve<Submission<void>>({ status: 'queued' })) };
    const admissions = items.map(item => admitItem(item, deliver, true, new Set(items.map(item => JSON.stringify(item)))));
    return { accepted: true, completions: admissions.map(admission => admission.completion) };
  }

  type AddDelivery = (payload: AddEntryPayload, mutationId: string) => Promise<Entry>;
  type BatchDelivery = (payloads: AddEntryPayload[], mutationId: string) => Promise<Entry[]>;

  async function submitAdd(
    tempId: number,
    payload: AddEntryPayload,
    mutationIdOrTryAdd: string | AddDelivery,
    maybeTryAdd?: AddDelivery,
  ): Promise<AddOutcome> {
    const mutationId = typeof mutationIdOrTryAdd === 'string' ? mutationIdOrTryAdd : createMutationId();
    const deliver = typeof mutationIdOrTryAdd === 'function' ? mutationIdOrTryAdd : maybeTryAdd!;
    const outcome = await submit({ op: 'add', tempId, payload, mutationId }, saved => {
      if (saved.op !== 'add') throw new Error('Expected a single save');
      return deliver(saved.payload, saved.mutationId!);
    });
    return outcome.status === 'confirmed' ? { status: 'confirmed', entry: outcome.value } : outcome;
  }

  async function submitAddBatch(
    tempIds: number[],
    payloads: AddEntryPayload[],
    mutationIdOrTryAddBatch: string | BatchDelivery,
    maybeTryAddBatch?: BatchDelivery,
  ): Promise<AddBatchOutcome> {
    const mutationId = typeof mutationIdOrTryAddBatch === 'string' ? mutationIdOrTryAddBatch : createMutationId();
    const deliver = typeof mutationIdOrTryAddBatch === 'function' ? mutationIdOrTryAddBatch : maybeTryAddBatch!;
    const outcome = await submit({ op: 'addBatch', tempIds, payloads, mutationId }, saved => {
      if (saved.op !== 'addBatch') throw new Error('Expected an atomic batch');
      return deliver(saved.payloads, saved.mutationId!);
    });
    return outcome.status === 'confirmed' ? { status: 'confirmed', entries: outcome.value } : outcome;
  }

  async function submitEdit(
    id: number,
    patch: UpdateEntryPatch,
    tryEdit: (id: number, patch: UpdateEntryPatch) => Promise<void>,
  ): Promise<MutateOutcome> {
    const outcome = await submit({ op: 'edit', id, patch }, saved => {
      if (saved.op !== 'edit') throw new Error('Expected an edit');
      return tryEdit(saved.id, saved.patch);
    });
    return outcome.status === 'confirmed' ? { status: 'confirmed' } : outcome;
  }

  async function submitDelete(
    id: number,
    tryDelete: (id: number) => Promise<void>,
  ): Promise<MutateOutcome> {
    const outcome = await submit({ op: 'delete', id }, saved => {
      if (saved.op !== 'delete') throw new Error('Expected a delete');
      return tryDelete(saved.id);
    });
    return outcome.status === 'confirmed' ? { status: 'confirmed' } : outcome;
  }

  async function drain(callbacks: {
    add: (payload: AddEntryPayload, mutationId: string) => Promise<Entry>;
    addEntries: (payloads: AddEntryPayload[], mutationId: string) => Promise<Entry[]>;
    edit: (id: number, patch: UpdateEntryPatch) => Promise<Entry | void>;
    delete: (id: number) => Promise<void>;
    isCurrent?: () => boolean;
    automatic?: boolean;
    onResult?: (result: DrainItemResult) => void;
  }): Promise<DrainItemResult[]> {
    if (activeSubmissions.size > 0 || replaying || !(callbacks.isCurrent?.() ?? true) || (callbacks.automatic && blocked)) return [];
    blocked = false;
    const results: DrainItemResult[] = [];
    let q = readQueue();

    while (q.length > 0 && (callbacks.isCurrent?.() ?? true)) {
      let item = q[0];
      try {
        replaying = true;
        // Queues created before #149 have no key. Give one a durable identity
        // before the first replay attempt, so a timeout during that replay cannot
        // cause a later attempt to create the Entry twice.
        if ((item.op === 'add' || item.op === 'addBatch') && !item.mutationId) {
          item = { ...item, mutationId: createMutationId() };
          q = [item, ...q.slice(1)];
          writeQueue(q);
        }
        let entry: Entry | undefined;
        let entries: Entry[] | undefined;
        if (item.op === 'add') {
          entry = await callbacks.add(item.payload, item.mutationId);
        } else if (item.op === 'addBatch') {
          entries = await callbacks.addEntries(item.payloads, item.mutationId);
        } else if (item.op === 'edit') {
          const updated = await callbacks.edit(item.id, item.patch);
          if (updated) entry = updated;
        } else {
          await callbacks.delete(item.id);
        }
        q = readQueue().slice(1);
        writeQueue(q);
        results.push({ item, status: 'drained', entry, entries });
      } catch (err) {
        blocked = true;
        if (!isQueueable(err) && !isAuthError(err) && !(err instanceof QueuePersistenceError)) {
          try { removeDelivered(item); results.push({ item, status: 'rejected', error: err }); }
          catch (error) { results.push({ item, status: 'stopped', error }); }
        } else results.push({ item, status: 'stopped', error: err });
        break;
      } finally {
        try { if (results.length) callbacks.onResult?.(results.at(-1)!); }
        finally {
          replaying = false;
          if (activeSubmissions.size === 0) { for (const resume of idleWaiters) resume(); idleWaiters.clear(); }
        }
      }
    }

    return results;
  }

  /** A drain request is latched through active initial delivery. */
  async function requestDrain(callbacks: Parameters<typeof drain>[0]): Promise<DrainItemResult[]> {
    if (activeSubmissions.size > 0 || replaying) await new Promise<void>(resolve => idleWaiters.add(resolve));
    return drain(callbacks);
  }

  return { admit, admitMany, requestDrain, readQueue, restoreQueueForRecovery, enqueue, isQueuedAddId, getLocalEntryIds, submitAdd, submitAddBatch, submitEdit, submitDelete, drain };
}

type QueueOwner = ReturnType<typeof createQueue>;

export function createQueueStorage(persistentStorage: Pick<Storage, 'getItem' | 'setItem'>) {
const owners = new Map<string | null, QueueOwner>();
function queueFor(scope: string | null = financialScope()) {
  let owner = owners.get(scope);
  if (!owner) { owner = createQueue(scope, persistentStorage, readLegacyAssociation); owners.set(scope, owner); }
  return owner;
}

const LEGACY_OWNER = 'ms_queue_legacy_owner';
function readLegacyAssociation(): { scope: string; raw: string } | null {
  const raw = persistentStorage.getItem(LEGACY_OWNER);
  return raw ? JSON.parse(raw) : null;
}

/** One bounded quarantine: retain the original unscoped bytes, never auto-deliver. */
function hasLegacyWork(): boolean {
  const raw = persistentStorage.getItem('ms_queue');
  return raw !== null && raw !== '[]' && !persistentStorage.getItem(LEGACY_OWNER);
}

/** Caller must explicitly confirm the original destination before association. */
function associateLegacyWork(scope: string): void {
  if (!hasLegacyWork()) return;
  const owner = queueFor(scope);
  if (owner.readQueue().length > 0) throw new Error('Sync this Connection’s pending saves before recovering older work.');
  const raw = persistentStorage.getItem('ms_queue')!;
  const items = JSON.parse(raw);
  if (!Array.isArray(items) || items.some(item => !item || !['add', 'addBatch', 'edit', 'delete'].includes(item.op))) {
    throw new Error('Older pending work is unreadable. Its original data is retained on this device.');
  }
  // The durable association is the recovery journal. A crash before the scoped
  // queue is written resumes from these exact bytes, including Mutation IDs.
  persistentStorage.setItem(LEGACY_OWNER, JSON.stringify({ scope, raw }));
  owner.readQueue();
}
return { queueFor, hasLegacyWork, associateLegacyWork };
}

// Resolve browser storage on demand so importing this module works during static export.
const defaultStorage = { getItem: (key: string) => localStorage.getItem(key), setItem: (key: string, value: string) => localStorage.setItem(key, value) };
const defaults = createQueueStorage(defaultStorage);
export const { queueFor, hasLegacyWork, associateLegacyWork } = defaults;
export const readQueue: QueueOwner["readQueue"] = (...args) => queueFor().readQueue(...args);
export const restoreQueueForRecovery: QueueOwner["restoreQueueForRecovery"] = (...args) => queueFor().restoreQueueForRecovery(...args);
export const enqueue: QueueOwner["enqueue"] = (...args) => queueFor().enqueue(...args);
export const isQueuedAddId: QueueOwner["isQueuedAddId"] = (...args) => queueFor().isQueuedAddId(...args);
export const getLocalEntryIds: QueueOwner["getLocalEntryIds"] = (...args) => queueFor().getLocalEntryIds(...args);
export const submitAdd: QueueOwner["submitAdd"] = async (...args) => {
  try { return await queueFor().submitAdd(...args); }
  catch (error) { return { status: 'failed', error }; }
};
export const submitAddBatch: QueueOwner["submitAddBatch"] = async (...args) => {
  try { return await queueFor().submitAddBatch(...args); }
  catch (error) { return { status: 'failed', error }; }
};
export const submitEdit: QueueOwner["submitEdit"] = async (...args) => {
  try { return await queueFor().submitEdit(...args); }
  catch (error) { return { status: 'failed', error }; }
};
export const submitDelete: QueueOwner["submitDelete"] = async (...args) => {
  try { return await queueFor().submitDelete(...args); }
  catch (error) { return { status: 'failed', error }; }
};
export const drain: QueueOwner["drain"] = (...args) => queueFor().drain(...args);
