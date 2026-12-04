import { scopedKey } from './financialScope';
import { describe, it, expect, beforeEach } from "vitest";
import { readQueue, restoreQueueForRecovery, enqueue } from "./queue";
import type { QueueItem } from "./queue";
import { createQueueStorage } from './queue';

const ADD_A: QueueItem = {
  op: "add",
  tempId: -1001,
  payload: { date: "2026-01-01", tag: "Groceries", description: "buy stuff", direction: "O", amount: 50 },
};

const EDIT_A: QueueItem = {
  op: "edit",
  id: -1001,
  patch: { amount: 75 },
};

const DELETE_A: QueueItem = {
  op: "delete",
  id: -1001,
};

const EDIT_REAL: QueueItem = {
  op: "edit",
  id: 42,
  patch: { description: "first edit" },
};

const EDIT_REAL2: QueueItem = {
  op: "edit",
  id: 42,
  patch: { description: "second edit", amount: 100 },
};

const DELETE_REAL: QueueItem = {
  op: "delete",
  id: 42,
};

describe("queue", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('ms_connection', JSON.stringify({ gasUrl: 'https://unit.example', apiSecret: 'test' }));
  });

  it('isolates queue owners and recovery journals for separate storage adapters', () => {
    const other = new Map<string, string>();
    const storage = { getItem: (key: string) => other.get(key) ?? null, setItem: (key: string, value: string) => { other.set(key, value); } };
    const queues = createQueueStorage(storage);
    queues.queueFor('https://unit.example').enqueue(ADD_A);
    expect(queues.queueFor('https://unit.example').readQueue()).toEqual([ADD_A]);
    expect(readQueue()).toEqual([]);
  });

  it("readQueue returns [] when localStorage is empty", () => {
    expect(readQueue()).toEqual([]);
  });

  it("restoreQueueForRecovery + readQueue round-trips the queue", () => {
    restoreQueueForRecovery([ADD_A]);
    expect(readQueue()).toEqual([ADD_A]);
  });

  it("enqueue add: appends a new add item", () => {
    enqueue(ADD_A);
    expect(readQueue()).toEqual([ADD_A]);
  });

  it.each([EDIT_A, DELETE_A])("rejects mutation of a frozen new save", item => {
    enqueue(ADD_A);
    expect(() => enqueue(item)).toThrow('sync');
    expect(readQueue()).toEqual([ADD_A]);
  });

  it("enqueue edit + edit(same id): merges patches, keeping latest values", () => {
    enqueue(EDIT_REAL);
    enqueue(EDIT_REAL2);
    const q = readQueue();
    expect(q).toHaveLength(1);
    expect(q[0].op).toBe("edit");
    if (q[0].op === "edit") {
      expect(q[0].id).toBe(42);
      expect(q[0].patch.description).toBe("second edit");
      expect(q[0].patch.amount).toBe(100);
    }
  });

  it("enqueue edit + delete(same id): replaces edit with a single delete", () => {
    enqueue(EDIT_REAL);
    enqueue(DELETE_REAL);
    const q = readQueue();
    expect(q).toHaveLength(1);
    expect(q[0]).toEqual(DELETE_REAL);
  });

  it("enqueue two different adds: both present in order", () => {
    const addB: QueueItem = { op: "add", tempId: -2002, payload: { ...ADD_A.payload, amount: 99 } };
    enqueue(ADD_A);
    enqueue(addB);
    const q = readQueue();
    expect(q).toHaveLength(2);
    expect(q[0].op === "add" && q[0].tempId).toBe(-1001);
    expect(q[1].op === "add" && q[1].tempId).toBe(-2002);
  });

  it("enqueue addBatch: appends a new addBatch item (no coalescing target)", () => {
    const legPayload = { date: "2026-01-01", tag: "Groceries", description: "split", direction: "O" as const, amount: 40 };
    const batch: QueueItem = {
      op: "addBatch",
      tempIds: [-1, -2],
      payloads: [legPayload, { ...legPayload, description: "^^" }],
    };
    enqueue(batch);
    expect(readQueue()).toEqual([batch]);
  });

  it("enqueue addBatch then a real add: both present, batch untouched", () => {
    const legPayload = { date: "2026-01-01", tag: "Groceries", description: "split", direction: "O" as const, amount: 40 };
    const batch: QueueItem = { op: "addBatch", tempIds: [-1, -2], payloads: [legPayload, legPayload] };
    enqueue(batch);
    enqueue(ADD_A);
    const q = readQueue();
    expect(q).toHaveLength(2);
    expect(q[0]).toEqual(batch);
    expect(q[1]).toEqual(ADD_A);
  });

  it("administrative recovery: empties the queue", () => {
    enqueue(ADD_A);
    enqueue(EDIT_REAL);
    restoreQueueForRecovery([]);
    expect(readQueue()).toEqual([]);
  });

  it("readQueue reports corrupted JSON without discarding it", () => {
    localStorage.setItem(scopedKey('ms_queue'), "{invalid-json}");
    expect(() => readQueue()).toThrow('pending saves');
  });

  it("enqueue edit after delete on same id: appends as safety fallback", () => {
    enqueue(DELETE_REAL);
    enqueue(EDIT_REAL);
    const q = readQueue();
    expect(q).toHaveLength(2);
    expect(q[0]).toEqual(DELETE_REAL);
    expect(q[1]).toEqual(EDIT_REAL);
  });
});
