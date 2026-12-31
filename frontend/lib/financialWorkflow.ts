import { createMutationId } from './mutationId';
import { isAuthError, isQueueable } from './adapter-real';
import { metadataIsFresh } from './metadataFreshness';
import { buildEntry, patchLocalEntry } from './domain';
import { QueuePersistenceError } from './queueErrors';
import type { QueueItem, DrainItemResult, queueFor as queueForType } from './queue';
import { compareEntriesForDisplay } from './groupEntries';
import type { Entry, MasterRow, CategoryMap, Config, StatsData, AddEntryPayload, UpdateEntryPatch, EntrySubmission, Connection, GatewayAdapter } from './types';
import type { loadSnapshot as loadSnapshotType, saveSnapshot as saveSnapshotType } from './cacheSync';

export interface FinancialEnvironment {
  connection: { readonly current: Connection | null };
  mockMode: { readonly current: boolean };
  onConnectionChange(listener: () => void): () => void;
  captureGateway(): GatewayAdapter;
  toast: { show(message: unknown, action?: { label: string; run: () => void }, variant?: 'default' | 'destructive', presentation?: { heading: string; isConnection?: boolean }): void; dismiss(): void };
  online(): boolean;
  events: Pick<Window, 'addEventListener' | 'removeEventListener'>;
  queueFor: typeof queueForType;
  hasLegacyWork(): boolean;
  associateLegacyWork(scope: string): void;
  loadSnapshot: typeof loadSnapshotType;
  saveSnapshot: typeof saveSnapshotType;
}

/** The default state adapter exposes a revision for useSyncExternalStore consumers. */
export function createFinancialWorkflow(env: FinancialEnvironment, makeState?: <T extends object>(state: T) => T) {
  const listeners = new Set<() => void>();
  let revision = 0;
  const proxies = new WeakMap<object, object>();
  function observable<T extends object>(value: T): T {
    const cached = proxies.get(value);
    if (cached) return cached as T;
    const proxy = new Proxy(value, {
      get(target, key, receiver) {
        const result = Reflect.get(target, key, receiver);
        if (result && typeof result === 'object' && (Array.isArray(result) || Object.getPrototypeOf(result) === Object.prototype)) return observable(result);
        return result;
      },
      set(target, key, next, receiver) {
        const previous = Reflect.get(target, key, receiver);
        const ok = Reflect.set(target, key, next, receiver);
        if (ok && !Object.is(previous, next)) { revision++; for (const listener of [...listeners]) listener(); }
        return ok;
      },
    });
    proxies.set(value, proxy);
    return proxy;
  }
  const { connection, mockMode, onConnectionChange, captureGateway, toast, online, events, queueFor, hasLegacyWork, associateLegacyWork, loadSnapshot, saveSnapshot } = env;
  const state = (makeState ?? observable)({
    online: online(),
    disposed: false,
    readFailed: false,
    coreReadFailed: false,
    readFailure: '',
    statsPending: false,
    metadata: emptyMetadata(),
    entries: ([]) as Entry[],
    master: ({ onHand: 0, budgets: {} }) as MasterRow,
    homeProjection: null as MasterRow | null,
    categories: ({}) as CategoryMap,
    config: ({ currency: "₱" }) as Config,
    stats: ({ categoryMonthChange: [], spendingPace: [], windowTotals: [], windowCategorySpend: [] }) as StatsData,
    loading: false,
    error: (null) as string | null,
    errorIsConnection: false,
    masterLoading: false,
    activeOperations: 0,
    hasSnapshot: false,
    hasStats: false,
    statsStale: true,
    financialDirty: false,
    lastUpdated: (null) as number | null,
    operations: new Map<symbol, Operation>(),
    acknowledgmentsPending: false,
    pendingIds: new Set<number>(),
    deletePendingIds: new Set<number>(),
    localIds: (new Set()) as Set<number>,
    queueCount: 0,
    draining: false,
    syncing: false,
    legacyWork: hasLegacyWork(),
  });
  type MetadataResource = 'categories' | 'config';
  function emptyMetadata() {
    return {
      categories: { loaded: false, fetchedAt: undefined as number | undefined, pending: false, failure: '', rejection: null as PromiseRejectedResult | null },
      config: { loaded: false, fetchedAt: undefined as number | undefined, pending: false, failure: '', rejection: null as PromiseRejectedResult | null },
    };
  }

  let metadataRequests: Partial<Record<MetadataResource, Promise<void>>> = {};
  let forceMetadata = false;
  function resetSyncStatus() {
    state.readFailed = false; state.coreReadFailed = false; state.readFailure = ''; state.statsPending = false; state.metadata = emptyMetadata(); metadataRequests = {}; forceMetadata = false;
  }

  let activeRefresh: { lifetime: number; completion: Promise<void> } | null = null;
  let refreshDirty = false;
  interface Operation { ids: Set<number>; deletion: boolean; phase: 'delivery' | 'waiting' | 'reconciliation'; failed: boolean; failure?: string; revision: number; }

  function waiting() { return state.readFailed || !!state.metadata.categories.failure || !!state.metadata.config.failure || [...state.operations.values()].some(operation => operation.failed); }
  function publishOperations() {
    state.operations = new Map(state.operations);
    state.activeOperations = state.operations.size;
  }
  let baseline: Entry[] = [];

  const acknowledgedEntries = new Map<number, Entry>();
  const acknowledgedDeletes = new Set<number>();

  let activeDrain: { lifetime: number; completion: Promise<void>; retry: boolean } | null = null;

  let nextTemporaryId = -1;
  // Discard snapshots begun before an operation changed or settled. Pending
  // rows are overlaid on snapshots begun during the operation below.
  let mutationRevision = 0;
  let refreshSequence = 0;
  const confirmedIds = new Set<number>();

  let lifetime = 0;
  let initialized = false;

  type HomeChange = { id: number; before?: Entry; after?: Entry };
  let homeBase: MasterRow | null = null;
  const homeChanges = new Map<symbol, { changes: HomeChange[]; confirmed: boolean }>();
  let homeUncertain = false;

  function budgetCategory(entry: Entry): string {
    return entry.direction === 'I' ? entry.tag : entry.mainCategory;
  }

  function resetHomeProjection(uncertain = false) {
    homeUncertain = uncertain;
    homeBase = null;
    homeChanges.clear();
    state.homeProjection = null;
  }

  function publishHomeProjection() {
    if (!homeBase || homeChanges.size === 0) {
      state.homeProjection = null;
      return;
    }
    const result = { onHand: homeBase.onHand, budgets: { ...homeBase.budgets } };
    const applyEntry = (entry: Entry | undefined, sign: number): boolean => {
      if (!entry) return true;
      const category = budgetCategory(entry);
      if (!Object.prototype.hasOwnProperty.call(result.budgets, category)) return false;
      const amount = sign * (entry.direction === 'I' ? entry.amount : -entry.amount);
      result.onHand += amount;
      result.budgets[category] += amount;
      return Number.isFinite(result.onHand) && Number.isFinite(result.budgets[category]);
    };
    for (const group of homeChanges.values()) {
      for (const change of group.changes) {
        if (!applyEntry(change.before, -1) || !applyEntry(change.after, 1)) {
          resetHomeProjection(true);
          return;
        }
      }
    }
    state.homeProjection = [...homeChanges.values()].some(group => group.changes.length > 0) ? result : null;
  }

  function beginHomeChanges(changes: HomeChange[], uncertain = false) {
    const generation = lifetime;
    const key = Symbol('home change');
    changes = changes.filter(({ before, after }) => !before || !after
      || before.amount !== after.amount || before.direction !== after.direction
      || budgetCategory(before) !== budgetCategory(after));
    const cleanBaseline = state.localIds.size === 0 && !state.acknowledgmentsPending && state.activeOperations === 0;
    if (uncertain) resetHomeProjection(true);
    if (!homeUncertain && state.hasSnapshot && (homeBase || cleanBaseline)) {
      // A pending change with no balance effect can safely use a newer MASTER read.
      if (!state.homeProjection) homeBase = { onHand: state.master.onHand, budgets: { ...state.master.budgets } };
      homeChanges.set(key, { changes, confirmed: false });
      publishHomeProjection();
    }
    return {
      rollback(id: number) {
        if (generation !== lifetime) return;
        const group = homeChanges.get(key);
        if (!group) return;
        group.changes = group.changes.filter(change => change.id !== id);
        if (!group.changes.length) homeChanges.delete(key);
        if (!homeChanges.size) homeBase = null;
        publishHomeProjection();
      },
      confirm() {
        if (generation !== lifetime) return;
        const group = homeChanges.get(key);
        if (group) group.confirmed = true;
      },
      uncertain() {
        if (generation === lifetime) resetHomeProjection(true);
      },
    };
  }

  function activeScope() { return mockMode.current ? null : connection.current?.gasUrl ?? null; }
  function readQueue() { return queueFor(activeScope()).readQueue(); }
  function getLocalEntryIds() { return queueFor(activeScope()).getLocalEntryIds(); }
  function session() {
    const generation = lifetime;
    const scope = activeScope();
    return { scope, api: captureGateway(), queue: queueFor(scope), current: () => generation === lifetime };
  }
  function activate() {
    resetSyncStatus();
    lifetime++;
    refreshSequence++;
    mutationRevision++;
    baseline = []; acknowledgedEntries.clear(); acknowledgedDeletes.clear(); state.acknowledgmentsPending = false;
    state.entries = []; state.master = { onHand: 0, budgets: {} }; state.categories = {};
    resetHomeProjection();
    state.config = { currency: '\u20b1' };
    state.stats = { categoryMonthChange: [], spendingPace: [], windowTotals: [], windowCategorySpend: [] };
    state.pendingIds = new Set(); state.deletePendingIds = new Set(); state.localIds = new Set(); state.queueCount = 0;
    confirmedIds.clear(); state.operations = new Map(); state.activeOperations = 0;
    state.hasSnapshot = false; state.hasStats = false; state.statsStale = true; state.financialDirty = false; state.lastUpdated = null; activeRefresh = null; activeDrain = null; refreshDirty = false;
    state.loading = false; state.error = null; state.errorIsConnection = false;
    state.masterLoading = false; state.draining = false; state.syncing = false; nextTemporaryId = -1;
    toast.dismiss();
    void init();
  }
  let stopConnection: (() => void) | null = onConnectionChange(activate);

  const QUEUED_ADD_FROZEN_MESSAGE = "This entry is waiting to sync — sync it first, then try again.";

  function notifyQueuedError(error: unknown): void {
    if (isAuthError(error) || error instanceof QueuePersistenceError) toast.show(error, undefined, 'destructive');
  }

  function mutationInFlight(id: number): boolean {
    return ((state.pendingIds.has(id) || state.deletePendingIds.has(id)) && !confirmedIds.has(id)) || (state.draining && state.localIds.has(id));
  }

  interface RefreshFailure {
    label: string;
    rejection: PromiseRejectedResult;
  }

  function rejectionMessage(rejection: PromiseRejectedResult): string {
    return rejection.reason instanceof Error ? rejection.reason.message : String(rejection.reason);
  }

  function isRejected<T>(result: PromiseSettledResult<T>): result is PromiseRejectedResult {
    return result.status === 'rejected';
  }

  function notifyRefreshFailures(failures: RefreshFailure[], record = true): void {
    if (record) {
      state.readFailed = true;
      state.readFailure = failures.map(({ label, rejection }) => `${label}: ${rejectionMessage(rejection)}`).join('; ');
    }

    // The page owns recovery until the first usable snapshot is available.
    if (!state.hasSnapshot) return;

    // Independently settled metadata still belongs in the shared recovery report.
    const combined = new Map(failures.map(failure => [failure.label, failure]));
    for (const resource of ['categories', 'config'] as const) {
      const rejection = state.metadata[resource].rejection;
      if (rejection) {
        const label = resource === 'config' ? 'settings' : resource;
        combined.set(label, { label, rejection });
      }
    }
    const order = ['entries', 'balances', 'categories', 'settings', 'statistics'];
    const reported = [...combined.values()].sort((a, b) => order.indexOf(a.label) - order.indexOf(b.label));
    if (reported.every(({ rejection }) => isQueueable(rejection.reason) && !isAuthError(rejection.reason))) {
      return;
    }
    const message = `Not updated: ${reported.map(({ label }) => label).join(', ')}.`;
    toast.show(message, {
      label: 'Retry',
      run: () => {
        toast.dismiss();
        void refreshAll();
      },
    }, 'destructive', {
      heading: "Couldn't refresh your data",
      isConnection: reported.some(({ rejection }) => isQueueable(rejection.reason)),
    });
  }

  function handleCoreRefreshFailures(failures: RefreshFailure[]): void {
    state.coreReadFailed = true;
    if (!state.hasSnapshot) {
      state.error = rejectionMessage(failures[0].rejection);
      state.errorIsConnection = isQueueable(failures[0].rejection.reason);
    }
    notifyRefreshFailures(failures);
  }

  // Svelte 5 requires full reassignment to trigger reactivity on Set state.
  function addPending(id: number): void { state.pendingIds = new Set([...state.pendingIds, id]); }
  function removePending(id: number): void { state.pendingIds = new Set([...state.pendingIds].filter((p) => p !== id)); }
  function addDeletePending(id: number): void { state.deletePendingIds = new Set([...state.deletePendingIds, id]); }
  function removeDeletePending(id: number): void { state.deletePendingIds = new Set([...state.deletePendingIds].filter((p) => p !== id)); }

  // Operations retain presentation overlays through reconciliation; confirmation
  // releases interaction guards before reads finish. Valid snapshots supply sheet rows.
  // Closures belong to a Connection lifetime, so old completions cannot release
  // pending state or balance work in a newly activated Connection.
  // Acknowledgments are confirmed cache metadata, not unsent work. Preserve them
  // across reload while the coherent core snapshot still contains older values.
  function acknowledge(saved: Entry[], deletedIds: number[], scope = activeScope()): void {
    for (const entry of saved) { acknowledgedEntries.set(entry.id, entry); acknowledgedDeletes.delete(entry.id); }
    for (const id of deletedIds) { acknowledgedEntries.delete(id); acknowledgedDeletes.add(id); }
    state.acknowledgmentsPending = acknowledgedEntries.size > 0 || acknowledgedDeletes.size > 0;
    const changed = new Set([...saved.map(entry => entry.id), ...deletedIds]);
    baseline = [...baseline.filter(entry => !changed.has(entry.id)), ...saved].sort(compareEntriesForDisplay);
    const cache = loadSnapshot(scope);
    if (cache) saveSnapshot({ ...cache, acknowledged: { entries: [...acknowledgedEntries.values()], deletedIds: [...acknowledgedDeletes] }, statsStale: true }, scope);
  }

  function beginOperation(ids: number[] = [], deletion = false) {
    const generation = lifetime;
    const key = Symbol('operation');
    const tracked = new Set(ids);
    const mark = deletion ? addDeletePending : addPending;
    const unmark = deletion ? removeDeletePending : removePending;
    for (const id of tracked) {
      for (const [key, earlier] of state.operations) {
        earlier.ids.delete(id);
        if (!earlier.ids.size) state.operations.delete(key);
      }
      confirmedIds.delete(id);
      mark(id);
    }
    mutationRevision++;
    state.statsStale = true; state.financialDirty = true;
    const record: Operation = { ids: tracked, deletion, phase: 'delivery', failed: false, revision: mutationRevision };
    state.operations.set(key, record);
    publishOperations();

    return {
      confirm(replacements?: Entry[]) {
        if (generation !== lifetime) return;
        if (replacements) {
          const temporaryIds = [...tracked];
          replacements.forEach((entry, index) => { replaceEntry(temporaryIds[index], entry); unmark(temporaryIds[index]); });
          tracked.clear();
          for (const entry of replacements) { tracked.add(entry.id); mark(entry.id); }
        }
        for (const id of tracked) confirmedIds.add(id);
        const queued = getLocalEntryIds();
        const acknowledged = [...tracked].filter(id => !queued.has(id));
        acknowledge(deletion ? [] : state.entries.filter(entry => acknowledged.includes(entry.id)), deletion ? acknowledged : []);
        record.phase = 'reconciliation';
        record.failed = false;
        record.revision = ++mutationRevision;
        publishOperations();

      },
      wait(error?: unknown) {
        if (generation !== lifetime) return;
        record.phase = 'waiting'; record.failed ||= !!error;
        if (error) record.failure = error instanceof Error ? error.message : String(error);
        publishOperations();
      },
      rollback(previous: Entry) {
        if (generation !== lifetime) return;
        state.entries = [...state.entries.filter(entry => entry.id !== previous.id), previous].sort(compareEntriesForDisplay);
        unmark(previous.id); tracked.delete(previous.id);
        mutationRevision++;
      },
      finish() {
        if (generation !== lifetime) return;
        if (record.phase !== 'reconciliation') for (const id of tracked) unmark(id);
        if (record.phase === 'delivery') state.operations.delete(key);
        publishOperations();
        if (state.activeOperations === 0 && state.localIds.size === 0 && !state.acknowledgmentsPending && !homeBase) {
          homeUncertain = false;
        }
        // A read during another in-flight write could not retire the pinned base.
        // Once that write fails, request one fresh reconciliation for confirmed work.
        const homeReadyToReconcile = homeBase && homeChanges.size > 0
          && [...homeChanges.values()].every(group => group.confirmed)
          && state.activeOperations === 0 && state.localIds.size === 0;
        if (homeReadyToReconcile) void reconcile();
        if (state.activeOperations === 0 && state.localIds.size === 0 && !state.acknowledgmentsPending && !state.statsPending && !state.readFailed) state.financialDirty = false;

      },
    };
  }

  function beginSnapshot(silent: boolean) {
    const owner = session();
    const revision = mutationRevision;
    const sequence = ++refreshSequence;
    if (!silent) { state.loading = !state.hasSnapshot; state.error = null; state.errorIsConnection = false; }
    return {
      owner,
      current: () => owner.current() && sequence === refreshSequence,
      changed: () => revision !== mutationRevision,
      revision,
      finish() {
        // The newest read inherits foreground loading, including silent retries
        // and mutation reconciliation that supersede a visible refresh.
        if (owner.current() && sequence === refreshSequence) state.loading = false;
      },
    };
  }

  function acceptSnapshot(snapshot: { entries: Entry[]; master: MasterRow }, scope: string | null, revision: number): void {
    const queue = readQueue();
    // The cache is the confirmed server baseline, never the presentation overlay.
    baseline = snapshot.entries; acknowledgedEntries.clear(); acknowledgedDeletes.clear(); state.acknowledgmentsPending = false;
    state.hasSnapshot = true;
    state.coreReadFailed = false;
    state.lastUpdated = Date.now();
    saveSnapshot({ ...snapshot, ...metadataCacheFields(), financialAvailable: true, stats: state.hasStats ? state.stats : undefined, lastUpdated: state.lastUpdated, statsStale: state.statsStale, statsAvailable: state.hasStats }, scope);
    for (const [key, operation] of state.operations) {
      if (operation.phase === 'reconciliation' && operation.revision <= revision) {
        for (const id of operation.ids) { confirmedIds.delete(id); removePending(id); removeDeletePending(id); }
        state.operations.delete(key);
      }
    }
    publishOperations();
    if (!state.statsStale && state.activeOperations === 0 && queue.length === 0) state.financialDirty = false;
    const overlayIds = new Set([...state.operations.values()].filter(op => !op.deletion).flatMap(op => [...op.ids]));
    const hiddenIds = new Set([...state.operations.values()].filter(op => op.deletion).flatMap(op => [...op.ids]));
    const overlays = state.entries.filter(entry => overlayIds.has(entry.id));
    state.entries = snapshot.entries; state.master = snapshot.master;
    if (queue.length === 0 && [...homeChanges.values()].every(group => group.confirmed)
      && ![...state.operations.values()].some(operation => operation.phase !== 'reconciliation')) {
      resetHomeProjection();
    }
    injectQueue(queue);
    const byId = new Map(overlays.map(entry => [entry.id, entry]));
    state.entries = state.entries.map(entry => byId.get(entry.id) ?? entry);
    state.entries = [...state.entries, ...overlays.filter(entry => !state.entries.some(current => current.id === entry.id))]
      .filter(entry => !hiddenIds.has(entry.id));
    syncLocalIds();
  }

  // Metadata is owned by the Connection lifetime, independently of financial revisions.
  function metadataCacheFields() {
    return {
      categories: state.categories, categoriesAvailable: state.metadata.categories.loaded,
      categoriesFetchedAt: state.metadata.categories.fetchedAt,
      config: state.metadata.config.loaded ? state.config : undefined,
      configFetchedAt: state.metadata.config.fetchedAt,
    };
  }
  function persistMetadata(scope: string | null) {
    const cache = loadSnapshot(scope);
    saveSnapshot({
      ...(cache ?? { entries: [], master: { onHand: 0, budgets: {} }, financialAvailable: false }),
      ...metadataCacheFields(),
    }, scope);
  }
  function refreshMetadata(resource: MetadataResource, owner: ReturnType<typeof session>, force = false): Promise<void> {
    if (metadataRequests[resource]) return metadataRequests[resource]!;
    const resourceState = state.metadata[resource];
    if (!force && !resourceState.failure && resourceState.loaded && metadataIsFresh(resourceState.fetchedAt)) return Promise.resolve();
    resourceState.pending = true;
    resourceState.failure = ''; resourceState.rejection = null;
    const request = resource === 'categories' ? owner.api.getCategories() : owner.api.getConfig();
    const completion = request.then(value => {
      if (!owner.current()) return;
      if (resource === 'categories') state.categories = value as CategoryMap;
      else state.config = value as Config;
      resourceState.loaded = true; resourceState.fetchedAt = Date.now(); resourceState.failure = '';
      persistMetadata(owner.scope);
    }, cause => {
      if (!owner.current()) return;
      resourceState.rejection = { status: 'rejected', reason: cause };
      resourceState.failure = `${resource === 'config' ? 'settings' : resource}: ${cause instanceof Error ? cause.message : String(cause)}`;
      notifyRefreshFailures([{ label: resource === 'config' ? 'settings' : resource, rejection: { status: 'rejected', reason: cause } }], false);
    }).finally(() => {
      if (!owner.current()) return;
      resourceState.pending = false;
      delete metadataRequests[resource];
    });
    metadataRequests[resource] = completion;
    return completion;
  }

  function reconcile(): Promise<void> {
    if (activeRefresh?.lifetime === lifetime) { refreshDirty = true; return Promise.resolve(); }
    return refreshAll(true);
  }

  function refreshAll(silent = false): Promise<void> {
    state.disposed = false;
    if (!mockMode.current && !connection.current) return Promise.resolve();
    if (activeRefresh?.lifetime === lifetime) {
      if (forceMetadata) {
        forceMetadata = false;
        const owner = session();
        void refreshMetadata('categories', owner, true);
        void refreshMetadata('config', owner, true);
      }
      return activeRefresh.completion;
    }
    const generation = lifetime;
    const metadataAttempted = new Set<MetadataResource>();
    const completion = (async () => {
      do {
        refreshDirty = false;
        await refreshCycle(silent, metadataAttempted);
      } while (generation === lifetime && refreshDirty);
    })().finally(() => { if (generation === lifetime) { activeRefresh = null; state.syncing = false; } });
    activeRefresh = { lifetime: generation, completion };
    state.syncing = true;
    state.readFailed = false; state.readFailure = '';
    return completion;
  }

  async function refreshCycle(silent: boolean, metadataAttempted: Set<MetadataResource>): Promise<void> {
    const snapshot = beginSnapshot(silent);
    const { owner } = snapshot;
    const cycleFailures: RefreshFailure[] = [];
    const report = (failures: RefreshFailure[]) => { cycleFailures.push(...failures); notifyRefreshFailures(cycleFailures); };
    const optionalCurrent = () => snapshot.current() && !snapshot.changed();
    const releaseObsoleteStats = () => {
      if (!snapshot.current()) return;
      state.statsPending = false;
      if (state.activeOperations === 0 && state.localIds.size === 0 && !state.acknowledgmentsPending) state.financialDirty = false;

    };
    // Optional reads have their own publication lifetime and never gate the core.
    const forced = forceMetadata;
    forceMetadata = false;
    const metadataRead = (resource: MetadataResource) => {
      // A trailing financial revision is not a retry trigger for failed metadata.
      if (!forced && metadataAttempted.has(resource)) return metadataRequests[resource] ?? Promise.resolve();
      metadataAttempted.add(resource);
      return refreshMetadata(resource, owner, forced);
    };
    const categoriesRead = metadataRead('categories');
    void metadataRead('config');
    state.statsStale = true; state.statsPending = true;
    void owner.api.getStats().then(value => {
      if (!optionalCurrent()) { releaseObsoleteStats(); return; }
      state.stats = value; state.hasStats = true; state.statsStale = false; state.statsPending = false;
      if (state.activeOperations === 0 && state.localIds.size === 0 && !state.acknowledgmentsPending) state.financialDirty = false;

      const cache = loadSnapshot(owner.scope);
      if (cache) saveSnapshot({ ...cache, stats: state.stats, statsStale: false, statsAvailable: true }, owner.scope);
    }, cause => {
      if (!optionalCurrent()) { releaseObsoleteStats(); return; }
      if (optionalCurrent()) { state.statsPending = false; report([{ label: 'statistics', rejection: { status: 'rejected', reason: cause } }]); }
    });
    try {
      const [e, m] = await Promise.allSettled([owner.api.getEntries(), owner.api.getMaster()]);
      // Confirmed Categories allow financial reads to publish during metadata failure
      // or delay. On cold start, wait for an actual successful Categories load.
      if (!state.metadata.categories.loaded) await categoriesRead;
      if (!snapshot.current()) return;
      const failures: RefreshFailure[] = [];
      if (isRejected(e)) failures.push({ label: 'entries', rejection: e });
      if (isRejected(m)) failures.push({ label: 'balances', rejection: m });
      if (!state.metadata.categories.loaded) failures.push({ label: 'categories', rejection: state.metadata.categories.rejection ?? { status: 'rejected', reason: new Error('Categories unavailable') } });
      if (failures.length) { handleCoreRefreshFailures([...failures, ...cycleFailures]); return; }
      if (e.status !== 'fulfilled' || m.status !== 'fulfilled') return;
      if (snapshot.changed()) { refreshDirty = true; return; }
      const firstSnapshot = !state.hasSnapshot;
      acceptSnapshot({ entries: e.value, master: m.value }, owner.scope, snapshot.revision);
      state.error = null; state.errorIsConnection = false; state.readFailed = cycleFailures.length > 0;
      // Optional reads can settle before the core. Publish their recovery action once data is usable.
      if (firstSnapshot && (cycleFailures.length || state.metadata.config.rejection)) {
        notifyRefreshFailures(cycleFailures, false);
      }
    } catch (cause) {
      if (!snapshot.current()) return;
      state.readFailed = true; state.coreReadFailed = true;
      state.readFailure = cause instanceof Error ? cause.message : String(cause);

      if (state.hasSnapshot) toast.show(cause, undefined, 'destructive');
      else {
        state.error = state.readFailure;
        state.errorIsConnection = isQueueable(cause);
      }
    } finally { snapshot.finish(); }
  }

  function replaceEntry(id: number, next: Entry): void {
    state.entries = state.entries.map((entry) => entry.id === id ? next : entry);
  }

  function syncLocalIds(): void {
    try { state.queueCount = readQueue().length; state.localIds = getLocalEntryIds(); }
    catch (error) { toast.show(error, undefined, 'destructive'); }
  }

  function reserveRehydratedTemporaryIds(): void {
    const restoredIds = state.entries.filter((entry) => entry.id < 0).map((entry) => entry.id);
    if (restoredIds.length > 0) {
      nextTemporaryId = Math.min(nextTemporaryId, Math.min(...restoredIds) - 1);
    }
  }

  function submitAddEntry(payload: AddEntryPayload | AddEntryPayload[]): EntrySubmission {
    const owner = session();
    const legs = Array.isArray(payload) ? payload : [payload];
    const tempIds = legs.map(() => nextTemporaryId--);
    const item: QueueItem = Array.isArray(payload)
      ? { op: 'addBatch', tempIds, payloads: legs, mutationId: createMutationId() }
      : { op: 'add', tempId: tempIds[0], payload, mutationId: createMutationId() };
    const admission = owner.queue.admit<Entry | Entry[]>(item, saved => saved.op === 'add'
      ? owner.api.addEntry(saved.payload, saved.mutationId)
      : owner.api.addEntries((saved as Extract<QueueItem, { op: 'addBatch' }>).payloads, (saved as Extract<QueueItem, { op: 'addBatch' }>).mutationId));
    if (!admission.accepted) return refused(admission.error);
    const added = legs.map((leg, index) => buildEntry(tempIds[index], leg, state.categories));
    state.entries = [...state.entries, ...added];
    const home = beginHomeChanges(added.map(after => ({ id: after.id, after })));
    const operation = beginOperation(tempIds);
    syncLocalIds();
    const completion = (async () => {
      try {
        const outcome = await admission.completion;
        if (!owner.current()) return false;
        syncLocalIds();
        if (outcome.status === 'confirmed') {
          home.confirm();
          operation.confirm(Array.isArray(outcome.value) ? outcome.value : [outcome.value]);
          await reconcile();
          void drainQueue(true);
        } else if (outcome.status === 'queued') {
          home.uncertain();
          operation.wait(outcome.error);
          notifyQueuedError(outcome.error);
          if (!outcome.error) void drainQueue(true);
        } else {
          for (const id of tempIds) home.rollback(id);
          state.entries = state.entries.filter(entry => !tempIds.includes(entry.id));
          toast.show(outcome.error, undefined, 'destructive');
          return false;
        }
        return true;
      } finally { if (owner.current()) syncLocalIds(); operation.finish(); }
    })();
    return { accepted: true, completion };
  }
  function addEntry(payload: AddEntryPayload | AddEntryPayload[]): Promise<boolean> {
    return submitAddEntry(payload).completion;
  }

  function refused(message?: unknown): EntrySubmission {
    // The submitting form keeps its draft and presents the refusal inline.
    return { accepted: false, error: message ? (message instanceof Error ? message.message : String(message)) : 'This entry is waiting to sync. Try again after it finishes.', completion: Promise.resolve(false) };
  }
  function submitExisting(ids: number[], patch?: UpdateEntryPatch, bulk = false): EntrySubmission {
    const owner = session();
    const unique = [...new Set(ids)];
    if (unique.length === 0 || unique.some(id => !state.entries.some(entry => entry.id === id) || mutationInFlight(id))) return refused();
    try {
      if (unique.some(id => owner.queue.isQueuedAddId(id))) return refused(QUEUED_ADD_FROZEN_MESSAGE);
    } catch (error) {
      return refused(error);
    }
    const previous = new Map(state.entries.filter(entry => unique.includes(entry.id)).map(entry => [entry.id, entry]));
    const items: QueueItem[] = unique.map(id => patch ? { op: 'edit', id, patch } : { op: 'delete', id });
    const deliver = (saved: QueueItem) => saved.op === 'edit' ? owner.api.updateEntry(saved.id, saved.patch) : owner.api.deleteEntry((saved as Extract<QueueItem, { op: 'delete' }>).id);
    const admission = bulk ? owner.queue.admitMany(items, (saved) => owner.api.deleteEntry((saved as Extract<QueueItem, { op: 'delete' }>).id)) : (() => {
      const result = owner.queue.admit(items[0], deliver);
      return { accepted: result.accepted, error: result.error, completions: [result.completion] };
    })();
    if (!admission.accepted) return refused(admission.error);
    if (patch) {
      const entry = previous.get(unique[0])!;
      replaceEntry(entry.id, patchLocalEntry(entry, patch, state.categories));
    } else state.entries = state.entries.filter(entry => !previous.has(entry.id));
    const canAffectRemainder = Boolean(patch?.remainder) || ((!patch || patch.amount !== undefined || patch.amountExpression !== undefined)
      && state.entries.some((entry) => entry.remainder?.linkedIds.some((id) => previous.has(id))));
    const home = beginHomeChanges(unique.map(id => ({
      id,
      before: previous.get(id),
      after: patch ? state.entries.find(entry => entry.id === id) : undefined,
    })), canAffectRemainder);
    const operation = beginOperation(unique, !patch);
    syncLocalIds();
    const completion = (async () => {
      let failed = 0;
      let confirmed = false;
      const confirmedEntries: Entry[] = [];
      try {
        await Promise.all(admission.completions.map(async (completion, index) => {
          const outcome = await completion;
          if (!owner.current()) return;
          if (outcome.status === 'failed') {
            home.rollback(unique[index]);
            operation.rollback(previous.get(unique[index])!);
            failed++;
            if (!bulk) toast.show(outcome.error, undefined, 'destructive');
          } else if (outcome.status === 'confirmed') {
            confirmed = true;
            if (outcome.value) confirmedEntries.push(outcome.value);
          }
          else {
            home.uncertain();
            operation.wait(outcome.error);
            notifyQueuedError(outcome.error);
            if (!outcome.error) void drainQueue(true);
          }
        }));
        if (!owner.current()) return false;
        syncLocalIds();
        if (failed && bulk) toast.show(`Failed to delete ${failed} entr${failed === 1 ? 'y' : 'ies'}.`, undefined, 'destructive');
        if (confirmed) {
          const confirmedEntry = confirmedEntries[0];
          if (confirmedEntry) {
            if (state.entries.find((entry) => entry.id === confirmedEntry.id)?.amount !== confirmedEntry.amount) home.uncertain();
            replaceEntry(confirmedEntry.id, confirmedEntry);
          } else if (patch?.amountExpression !== undefined || patch?.remainder) {
            const before = previous.get(unique[0])!;
            const confirmedAmount = baseline.find((entry) => entry.id === before.id)?.amount ?? before.amount;
            replaceEntry(before.id, { ...patchLocalEntry(before, patch, state.categories), amount: confirmedAmount });
          }
          home.confirm();
          operation.confirm();
          await reconcile();
          void drainQueue(true);
        }
        return failed === 0;
      } finally { if (owner.current()) syncLocalIds(); operation.finish(); }
    })();
    return { accepted: true, completion };
  }
  function submitUpdateEntry(id: number, patch: UpdateEntryPatch): EntrySubmission { return submitExisting([id], patch); }
  function updateEntry(id: number, patch: UpdateEntryPatch): Promise<boolean> { return submitUpdateEntry(id, patch).completion; }
  function submitDeleteEntry(id: number): EntrySubmission { return submitExisting([id]); }
  function deleteEntry(id: number): Promise<boolean> { return submitDeleteEntry(id).completion; }
  function submitDeleteEntries(ids: number[]): EntrySubmission { return submitExisting(ids, undefined, true); }
  async function deleteEntries(ids: number[]): Promise<void> { await submitDeleteEntries(ids).completion; }

  function drainQueue(automatic = false): Promise<void> {
    if (activeDrain?.lifetime === lifetime) {
      if (!automatic) activeDrain.retry = true;
      return activeDrain.completion;
    }
    const generation = lifetime;
    const run = { lifetime: generation, retry: false, completion: Promise.resolve() };
    run.completion = (async () => {
      do {
        run.retry = false;
        await drainCycle(automatic);
        if (run.retry) automatic = false;
      } while (generation === lifetime && run.retry);
    })().finally(() => { if (generation === lifetime) activeDrain = null; });
    activeDrain = run;
    return run.completion;
  }

  function applyReplayResult(result: DrainItemResult): void {
    if (result.status === 'drained') {
      const stillQueued = getLocalEntryIds();
      const item = result.item;
      const ids = item.op === 'add' ? [item.tempId] : item.op === 'addBatch' ? item.tempIds : [item.id];
      const replacements = item.op === 'add' ? [result.entry!] : item.op === 'addBatch' ? result.entries! : [];
      for (const record of state.operations.values()) {
        if (!ids.some(id => record.ids.has(id)) || ids.some(id => stillQueued.has(id))) continue;
        for (const id of ids) { record.ids.delete(id); removePending(id); removeDeletePending(id); confirmedIds.delete(id); }
        for (const entry of replacements) { record.ids.add(entry.id); confirmedIds.add(entry.id); }
        if (replacements.length === 0) for (const id of ids) { record.ids.add(id); confirmedIds.add(id); }
        record.phase = 'reconciliation'; record.failed = false; record.revision = ++mutationRevision;
      }
      if (item.op === 'add') {
        acknowledge([result.entry!], []);
        replaceEntry(item.tempId, result.entry!);
      } else if (item.op === 'addBatch') {
        acknowledge(result.entries!, []);
        for (let index = 0; index < item.tempIds.length; index++) {
          replaceEntry(item.tempIds[index], result.entries![index]);
        }
      } else if (item.op === 'delete') {
        acknowledge([], [item.id]);
        state.entries = state.entries.filter((entry) => entry.id !== item.id);
      } else if (item.op === 'edit') {
        const previous = baseline.find(entry => entry.id === item.id);
        if (result.entry) {
          acknowledge([result.entry], []);
          replaceEntry(item.id, result.entry);
          injectQueue();
        } else if (previous) {
          const updated = patchLocalEntry(previous, item.patch, state.categories);
          const needsSheetAmount = item.patch.amountExpression !== undefined || item.patch.remainder !== undefined;
          if (needsSheetAmount) updated.amount = previous.amount;
          acknowledge([updated], []);
          if (needsSheetAmount) {
            replaceEntry(item.id, updated);
            injectQueue();
          }
        }
      }
    } else if (result.status === 'rejected') {
      const item = result.item;
      const ids = item.op === 'add' ? [item.tempId] : item.op === 'addBatch' ? item.tempIds : [item.id];
      for (const [key, record] of state.operations) {
        for (const id of ids) record.ids.delete(id);
        if (!record.ids.size) state.operations.delete(key);
      }
      state.entries = state.entries.filter(entry => !ids.includes(entry.id));
      state.entries = [...state.entries, ...baseline.filter(entry => ids.includes(entry.id))].sort(compareEntriesForDisplay);
      for (const id of ids) { removePending(id); removeDeletePending(id); confirmedIds.delete(id); }
      injectQueue();
      mutationRevision++;
      toast.show(result.error, undefined, 'destructive');
    } else if (isAuthError(result.error) || !isQueueable(result.error)) {
      toast.show(result.error, undefined, 'destructive');
    }
    syncLocalIds();
    publishOperations();

  }

  async function drainCycle(automatic: boolean): Promise<void> {
    const owner = session();
    if (state.draining) return;
    try {
      if (getLocalEntryIds().size === 0) return;
    } catch (error) {
      toast.show(error, undefined, 'destructive');
      return;
    }
    for (const [key, record] of state.operations) if (!record.ids.size && record.phase === 'waiting') state.operations.delete(key);
    state.draining = true;
    const operation = beginOperation();
    try {
      const results = await owner.queue.requestDrain({
        isCurrent: owner.current,
        automatic,
        onResult: result => { if (owner.current()) applyReplayResult(result); },
        add: (payload, mutationId) => owner.api.addEntry(payload, mutationId),
        addEntries: (payloads, mutationId) => owner.api.addEntries(payloads, mutationId),
        edit: (id, patch) => owner.api.updateEntry(id, patch),
        delete: (id) => owner.api.deleteEntry(id),
      });
      if (!owner.current()) return;
      syncLocalIds();
      const stopped = results.find(result => result.status === 'stopped');
      if (results.some(result => result.status === 'drained')) operation.confirm();
      // A later failure still owns the status after earlier items were confirmed.
      if (stopped?.status === 'stopped') operation.wait(stopped.error);
      if (results.some(result => result.status === 'drained')) await reconcile();
    } catch (error) {
      if (!owner.current()) return;
      toast.show(error, undefined, 'destructive');
    } finally {
      if (owner.current()) {
        state.draining = false;
      }
      operation.finish();
    }
  }

  const offlineHandler = () => { state.online = false; };
  const onlineHandler = () => { state.online = true; if (state.localIds.size > 0) void drainQueue(); else if (state.readFailed || state.metadata.categories.failure || state.metadata.config.failure) void refreshAll(true); };
  let initialization: { lifetime: number; completion: Promise<void> } | null = null;

  async function recoverLegacyWork(): Promise<void> {
    const scope = activeScope();
    if (scope === null) return;
    try {
      associateLegacyWork(scope);
      state.legacyWork = hasLegacyWork();
      initialization = null;
      await init();
    } catch (error) { toast.show(error, undefined, 'destructive'); }
  }
  function init(): Promise<void> {
    state.disposed = false;
    stopConnection ??= onConnectionChange(activate);
    if (initialization?.lifetime === lifetime) return initialization.completion;
    const completion = initialize();
    initialization = { lifetime, completion };
    return completion;
  }

  async function initialize(): Promise<void> {
    const owner = session();
    const finish = () => {
      if (owner.current()) { state.syncing = false; state.masterLoading = false; }
    };
    if (!initialized) {
      initialized = true;
      state.online = online();
      events.addEventListener('online', onlineHandler);
      events.addEventListener('offline', offlineHandler);
    }
    try {
      const cache = loadSnapshot(owner.scope);
      if (cache) {
        baseline = cache.entries.filter(entry => entry.id >= 0);
        const ack = cache.acknowledged;
        if (ack) {
          state.acknowledgmentsPending = ack.entries.length > 0 || ack.deletedIds.length > 0;
          const changed = new Set([...ack.entries.map(entry => entry.id), ...ack.deletedIds]);
          baseline = [...baseline.filter(entry => !changed.has(entry.id)), ...ack.entries].sort(compareEntriesForDisplay);
          for (const entry of ack.entries) acknowledgedEntries.set(entry.id, entry);
          for (const id of ack.deletedIds) acknowledgedDeletes.add(id);
          for (const [ids, deletion] of [[ack.entries.map(entry => entry.id), false], [ack.deletedIds, true]] as const) {
            if (ids.length === 0) continue;
            state.operations.set(Symbol('restored acknowledgment'), { ids: new Set(ids), deletion, phase: 'reconciliation', failed: false, revision: ++mutationRevision });
            for (const id of ids) confirmedIds.add(id);
          }
          publishOperations();
        }
        state.entries = baseline;
        state.master = cache.master; state.categories = cache.categories ?? {};
        state.metadata.categories.loaded = !!cache.categories && (cache.categoriesAvailable ?? true);
        state.metadata.categories.fetchedAt = cache.categoriesFetchedAt;
        state.metadata.config.loaded = !!cache.config;
        state.metadata.config.fetchedAt = cache.configFetchedAt;
        state.hasSnapshot = cache.financialAvailable !== false && state.metadata.categories.loaded; state.lastUpdated = cache.lastUpdated ?? null; state.hasStats = cache.statsAvailable ?? !!cache.stats; state.statsStale = cache.statsStale ?? false;
        if (cache.config) state.config = cache.config;
        if (cache.stats) state.stats = cache.stats;
      }
      injectQueue();
      syncLocalIds();
      state.financialDirty = state.localIds.size > 0 || state.activeOperations > 0;
      state.syncing = !!cache;
      state.masterLoading = !!cache;

      // Metadata can be cached before the first confirmed financial snapshot.
      const refreshing = refreshAll(state.hasSnapshot);
      if (state.localIds.size > 0 && online()) void drainQueue();
      if (cache) {
        void refreshing.finally(finish);
        return;
      }
      await refreshing;
      finish();
    } catch (error) {
      if (owner.current()) toast.show(error, undefined, 'destructive');
      finish();
    }
  }

  function injectQueue(queue: QueueItem[] = readQueue()): void {
    for (const item of queue) {
      if (item.op === 'add') {
        if (!state.entries.some((entry) => entry.id === item.tempId)) {
          state.entries = [...state.entries, buildEntry(item.tempId, item.payload, state.categories)];
        }
      } else if (item.op === 'addBatch') {
        for (let index = 0; index < item.tempIds.length; index++) {
          if (!state.entries.some((entry) => entry.id === item.tempIds[index])) {
            state.entries = [...state.entries, buildEntry(item.tempIds[index], item.payloads[index], state.categories)];
          }
        }
      } else if (item.op === 'edit') {
        const previous = state.entries.find((entry) => entry.id === item.id);
        if (previous) {
          replaceEntry(item.id, patchLocalEntry(previous, item.patch, state.categories));
        }
      } else if (item.op === 'delete') {
        state.entries = state.entries.filter(entry => entry.id !== item.id);
      }
    }
    reserveRehydratedTemporaryIds();
  }

  function syncStatus(): { phase: 'ready' | 'busy' | 'waiting' | 'inactive'; detail: string; action: string } {
    if (state.disposed) return { phase: 'inactive', detail: 'Sync is stopped.', action: '' };
    const busy = state.syncing || state.draining || state.statsPending || state.metadata.categories.pending || state.metadata.config.pending || state.activeOperations > 0 || state.acknowledgmentsPending || state.queueCount > 0;
    const failure = [state.readFailed ? state.readFailure : '', state.metadata.categories.failure, state.metadata.config.failure, [...state.operations.values()].find(op => op.failed)?.failure].filter(Boolean).join('; ');
    if (mockMode.current) return {
      phase: waiting() ? 'waiting' : busy ? 'busy' : 'inactive',
      detail: waiting() ? `Demo Mode. Unable to update demo data. ${failure || 'Retry pending work.'} ${state.queueCount ? `${state.queueCount} pending demo change${state.queueCount === 1 ? '' : 's'} for this session.` : ''}`.trim() :
        busy ? 'Demo Mode. Updating demo data; changes last for this session.' : 'Demo Mode. No spreadsheet is connected; changes last for this session.',
      action: state.queueCount > 0 ? 'Sync now' : 'Refresh demo',
    };
    if (!connection.current) return { phase: 'inactive', detail: 'No Connection. Open Settings to connect your spreadsheet.', action: '' };
    const action = state.queueCount > 0 ? 'Sync now' : 'Refresh data';
    const pending = state.queueCount > 0
      ? `${state.queueCount} pending change${state.queueCount === 1 ? '' : 's'} saved on this device; not yet confirmed in Sheets.`
      : state.acknowledgmentsPending ? 'Confirmed in Sheets; updating balances and statistics.' : '';
    if (!state.online) return { phase: 'waiting', detail: `Offline. ${pending || 'Showing the last confirmed data.'}`, action };
    if (waiting()) {
      return { phase: 'waiting', detail: `Unable to sync. ${failure || 'Retry to resume pending work.'} ${pending}`.trim(), action };
    }
    if (busy) {
      return { phase: 'busy', detail: pending || 'Refreshing data from Sheets.', action };
    }
    if (!state.hasSnapshot) return { phase: 'waiting', detail: 'Data unavailable. Refresh to load confirmed data from Sheets.', action };
    return { phase: 'ready', detail: 'Up to date. Confirmed data from Sheets.', action };
  }

  return {
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    getSnapshot() { return revision; },
    get connectionLifetime() { return lifetime; },
    get syncStatus() { return syncStatus(); },
    get legacyWork() { return state.legacyWork; },
    recoverLegacyWork,
    get entries() { return state.entries; },
    get master() { return state.master; },
    get homeMaster() { return state.homeProjection ?? state.master; },
    get homeBalancesEstimated() { return state.homeProjection !== null; },
    get categories() { return state.categories; },
    get config() { return state.config; },
    get stats() { return state.stats; },
    get loading() { return state.loading; },
    get error() { return state.error; },
    get errorIsConnection() { return state.errorIsConnection; },
    get masterLoading() { return state.masterLoading || state.activeOperations > 0; },
    get hasSnapshot() { return state.hasSnapshot; },
    get hasStats() { return state.hasStats; },
    get statsPending() { return state.statsPending; },
    get statsStale() { return state.statsStale; },
    get statisticsAwaitingSync() { return state.financialDirty && state.statsStale; },
    get lastUpdated() { return state.lastUpdated; },
    get balancesStale() { return state.coreReadFailed || state.acknowledgmentsPending || state.activeOperations > 0 || state.localIds.size > 0; },
    get pendingIds() { return state.pendingIds; },
    get busyIds() { state.operations; return new Set([...state.pendingIds, ...state.deletePendingIds].filter(id => !confirmedIds.has(id)).concat(state.draining ? [...state.localIds] : [])); },
    get deletePendingIds() { return state.deletePendingIds; },
    get localIds() { return state.localIds; },
    get draining() { return state.draining; },
    get syncing() { return state.syncing; },
    get syncWaiting() { return waiting(); },

    init,
    refreshAll,
    async retrySync() {
      const owner = session();
      forceMetadata = true;
      if (state.queueCount > 0) {
        await drainQueue();
        // Definitively rejected work can empty the queue without reconciliation.
        if (owner.current() && forceMetadata && state.queueCount === 0) await refreshAll(true);
      } else await refreshAll(true);
    },
    addEntry,
    submitAddEntry,
    dispose() {
      state.disposed = true;
      resetSyncStatus(); lifetime++; refreshSequence++;
      stopConnection?.(); stopConnection = null;
      events.removeEventListener('online', onlineHandler);
      events.removeEventListener('offline', offlineHandler);
      initialized = false; initialization = null; activeRefresh = null; activeDrain = null;
      state.operations = new Map(); confirmedIds.clear(); state.activeOperations = 0;
      resetHomeProjection(true);
      state.pendingIds = new Set(); state.deletePendingIds = new Set(); state.draining = false; state.syncing = false;
    },
    updateEntry,
    submitUpdateEntry,
    deleteEntry,
    submitDeleteEntry,
    submitDeleteEntries,
    deleteEntries,
    drainQueue,
  };

}
