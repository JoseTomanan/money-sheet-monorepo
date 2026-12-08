# Offline Queue Uses Coalescing, Not Append-Only

When a mutation fails to reach GAS (network error or timeout), it is queued in localStorage (`ms_queue`) for later replay. We chose a **coalescing** strategy: a later operation on the same logical entry merges into or cancels the earlier queue item rather than appending a new one.

Coalescing rules:
- add A + edit A → single addEntry with the merged fields
- add A + delete A → net zero; both are removed from the queue
- edit #N + edit #N → single updateEntry with the latest patch
- edit #N + delete #N → single deleteEntry(#N)

## Considered Options

**Disallow edits on Local Entries** — while the simplest to implement, it means the user cannot fix a typo in an entry they just added offline. This is frustrating UX for the most common offline scenario (commute, poor signal).

**Append operations and rewrite IDs at sync time** — queue `addEntry` and `updateEntry(-tempId)` as separate items, then rewrite the dependent operation's ID after the add resolves and returns a real Entry ID. Brittle: the rewrite logic must handle every dependency shape, and a crash mid-sync can leave the queue in an inconsistent state.

Coalescing was chosen because it keeps the queue always in a valid, replayable state with no inter-item dependencies, while allowing the user to interact with Local Entries normally.

## Amendment (issue #111): the `addBatch` item is frozen, not coalesced

A Split Entry / Fund Redistribution now submits as one atomic `addEntries` call (see the batch-add ADR) instead of N independent `addEntry` calls. When that single call fails to reach GAS, it queues as one **`addBatch`** item — `{ tempIds: number[], payloads: AddEntryPayload[] }` — rather than N separate `add` items.

`addBatch` is a deliberate, **self-contained** exception to "every queue item is independently replayable": all the data needed to replay the whole batch as one `addEntries` call lives on that single item, so there is still no inter-item dependency — just one item covering N legs instead of N items covering one leg each.

**Freeze rule:** while a batch's legs sit in the queue (unsynced), those legs are **read-only** Local Entries. Editing or deleting an individual leg is blocked with a user-facing message asking the user to sync first, rather than being queued. This keeps the existing four coalescing rules untouched — no new merge rule is introduced for a batch leg, because a batch leg is never allowed to reach `enqueue()` for an edit or delete in the first place. Once the batch drains successfully, its legs become ordinary synced Entries and the freeze no longer applies.

## Amendment (issue #149): pending new saves are immutable

A timed-out `addEntry` can have committed at GAS before the browser receives a response. Its queue item now retains the original payload and Mutation ID so replay can use the server's idempotency lookup. A queued single add is therefore frozen just like `addBatch`; edit/delete is blocked until it syncs. Coalescing remains available for operations on already-confirmed Entries.

## Amendment (issue #220): the Offline Queue owns pending work

`legacy/frontend/src/lib/queue.ts` owns persistence, submission, ordered replay, coalescing, and new-save immutability. `offlineMutation.ts` is a compatibility facade. The store owns optimistic presentation and notifications; its frozen-entry guards are convenience checks, not correctness enforcement.

- Persist each submission before its first delivery. A failed initial write returns `failed` and makes no request. New saves wait behind existing work. Unrelated confirmed-entry operations retain independent initial delivery while earlier submissions are in flight; work behind an offline item or active replay remains queued.
- One replay may be active in this browser module at a time. Overlapping replay calls return no results, and replay does not run while initial submissions are active. A later operation targeting an entry already being delivered remains queued. This coordinates callers in one tab; cross-tab synchronization remains outside this decision.
- Never coalesce into an item awaiting delivery. Later confirmed-entry edits/deletes remain separate pending work and may coalesce with each other. Initial submissions remove only their unchanged request from the freshly read queue; ordered replay removes only its current head. Both retain everything enqueued during the await, including when unrelated initial submissions settle out of order.
- Storage read/write errors are observable. Unreadable work is never treated as an empty queue. Failed removal retains the retry item and reports a storage error rather than successful draining; a submission whose removal fails reports `queued` because its original item was durably recorded.
- Reject all negative-ID edit/delete submissions, including direct `enqueue` calls, and reject reuse of a pending temporary ID. Single adds and whole batches retain their payload and Mutation ID until confirmation. A legacy save receives a successfully persisted key before any replay attempt.
- Raw writes are private. `restoreQueueForRecovery` explicitly replaces or discards pending work for administrative recovery and rejects use during delivery. It is not an ordinary mutation path.

An ambiguous delivery or failed removal can cause another network attempt. New-save retries use the original Mutation ID and payload; this is not a promise of exactly-once network delivery. Destination identity and queue association follow [ADR-0017](0017-connection-financial-lifetimes.md) (issue #222). The same queue owner now exists once per exact GAS URL; replay and acknowledgment remain in their originating scope.
