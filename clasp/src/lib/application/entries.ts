import { checkTagDirection, type CategoryMap } from "../domain/category";
import { entryInvariantViolation, type Direction, type Entry } from "../domain/entry";
import { parseManualAmount } from "../domain/amountExpression";
import { remainderAmount, type EntryRemainder, type RemainderIntent } from "../domain/remainder";

export interface AddEntryPayload {
  date: string;
  tag: string;
  description: string;
  direction: Direction;
  amount: number;
  amountExpression?: string;
  remainder?: RemainderIntent;
}

export interface AddEntryRequest extends AddEntryPayload {
  mutationId: string;
}

export interface AddEntriesPayload {
  entries: AddEntryPayload[];
  mutationId: string;
}

export interface UpdateEntryPatch {
  date?: string;
  tag?: string;
  description?: string;
  direction?: Direction;
  amount?: number;
  amountExpression?: string;
  remainder?: RemainderIntent;
}

export type IdempotentAddEntryResult =
  | { status: "created" | "duplicate"; entry: Entry }
  | { status: "mismatch" }
  | { status: "validation"; message: string };

export type IdempotentAddEntriesResult =
  | { status: "created" | "duplicate"; entries: Entry[] }
  | { status: "mismatch" }
  | { status: "validation"; message: string };

/**
 * Application port for Entry persistence. Implementations preserve sheet-row
 * identity, exclude separator rows, and keep Entry and Mutation IDs intact.
 */
export interface EntryRepository {
  list(): Entry[];
  findByMutationId(mutationId: string): Entry[];
  matchesCreation?(entry: Entry, payload: AddEntryPayload, batchSize: number): boolean | undefined;
  insert(request: AddEntryRequest): Entry;
  insertMany(request: AddEntriesPayload): Entry[];
  update(id: number, patch: UpdateEntryPatch, remainder?: EntryRemainder): boolean;
  remove(id: number): boolean;
}

export interface EntryTransaction {
  <T>(work: (repository: EntryRepository) => T): T;
}

export interface EntryApplication {
  list(): Entry[];
  find(id: number): Entry | null;
  add(request: AddEntryRequest): IdempotentAddEntryResult;
  addMany(request: AddEntriesPayload): IdempotentAddEntriesResult;
  update(id: number, patch: UpdateEntryPatch): EntryChangeResult;
  remove(id: number): EntryChangeResult;
}

export type EntryChangeResult =
  | { status: "updated"; id: number; entry?: Entry }
  | { status: "deleted"; id: number }
  | { status: "not_found"; id: number }
  | { status: "validation"; message: string };

export function matchesEntryPayload(entry: Entry, payload: AddEntryPayload): boolean {
  return entry.remainder === undefined && payload.remainder === undefined && entry.date === payload.date
    && entry.tag === payload.tag
    && entry.description === payload.description
    && entry.direction === payload.direction
    && (entry.amountExpression !== undefined || payload.amountExpression !== undefined
      ? entry.amountExpression === payload.amountExpression
      : entry.amount === payload.amount);
}

export function validatedAmountExpression(raw: unknown): { amount: number; amountExpression: string } | null {
  if (typeof raw !== "string") return null;
  const parsed = parseManualAmount(raw);
  return "value" in parsed && parsed.expression !== undefined
    ? { amount: parsed.value, amountExpression: parsed.expression }
    : null;
}

export function createEntryApplication(deps: {
  repository: EntryRepository;
  transact: EntryTransaction;
  getCategories: () => CategoryMap;
}): EntryApplication {
  return {
    list: () => deps.repository.list(),
    find: (id) => deps.repository.list().find((entry) => entry.id === id) ?? null,
    add: (request) => deps.transact((repository) => {
      if (request.remainder) return { status: "validation", message: "Remainder requires a Split Entry." };
      const message = entryInvariantViolation(request, deps.getCategories());
      if (message) return { status: "validation", message };
      const existing = repository.findByMutationId(request.mutationId);
      if (existing.length > 0) {
        return existing.length === 1 && (repository.matchesCreation?.(existing[0], request, 1) ?? matchesEntryPayload(existing[0], request))
          ? { status: "duplicate", entry: existing[0] }
          : { status: "mismatch" };
      }
      return { status: "created", entry: repository.insert(request) };
    }),
    addMany: (request) => deps.transact((repository) => {
      const categories = deps.getCategories();
      for (const [index, entry] of request.entries.entries()) {
        const message = entryInvariantViolation(entry, categories);
        if (message) return { status: "validation", message };
        if (entry.remainder && (index === 0 || index !== request.entries.length - 1 || entry.remainder.linkedIds !== undefined)) {
          return { status: "validation", message: "Remainder must be the final leg of a Split Entry." };
        }
      }
      const existing = repository.findByMutationId(request.mutationId)
        .sort((left, right) => left.id - right.id);
      if (existing.length > 0) {
        return existing.length === request.entries.length
          && existing.every((entry, index) => repository.matchesCreation?.(entry, request.entries[index], request.entries.length)
            ?? matchesEntryPayload(entry, request.entries[index]))
          ? { status: "duplicate", entries: existing }
          : { status: "mismatch" };
      }
      const remainder = request.entries[request.entries.length - 1]?.remainder;
      if (remainder && !Number.isFinite(remainderAmount(remainder.total, request.entries.slice(0, -1).map(({ amount }) => amount)))) {
        return { status: "validation", message: "Remainder must resolve to a finite amount." };
      }
      return { status: "created", entries: repository.insertMany(request) };
    }),
    update: (id, patch) => deps.transact((repository) => {
      const entries = repository.list();
      const existing = entries.find((entry) => entry.id === id);
      if (!existing) return { status: "not_found", id };
      const message = checkTagDirection(
        patch.tag ?? existing.tag,
        patch.direction ?? existing.direction,
        deps.getCategories(),
      );
      if (message) return { status: "validation", message };
      let remainder: EntryRemainder | undefined;
      if (patch.remainder) {
        const originalIds = existing.remainder?.originalIds;
        const { total, linkedIds } = patch.remainder;
        const selected = linkedIds?.map((linkedId) => entries.find((entry) => entry.id === linkedId));
        if (!originalIds || !linkedIds || linkedIds.some((linkedId) => linkedId === id || !originalIds.includes(linkedId))
          || !selected?.every((entry) => entry && !entry.remainder)) {
          return { status: "validation", message: "Select only surviving original Split Entry legs." };
        }
        if (!Number.isFinite(remainderAmount(total, selected.map((entry) => entry!.amount)))) {
          return { status: "validation", message: "Remainder must resolve to a finite amount." };
        }
        remainder = { total, originalIds, linkedIds: originalIds.filter((linkedId) => linkedIds.includes(linkedId)) };
      }
      if (!(remainder ? repository.update(id, patch, remainder) : repository.update(id, patch))) {
        return { status: "not_found", id };
      }
      if (remainder || patch.amountExpression !== undefined) {
        try {
          const entry = repository.list().find((candidate) => candidate.id === id);
          if (entry) return { status: "updated", id, entry };
        } catch {
          // The write succeeded. A failed calculation read belongs to reconciliation.
        }
      }
      return { status: "updated", id };
    }),
    remove: (id) => deps.transact((repository) => repository.remove(id))
      ? { status: "deleted", id }
      : { status: "not_found", id },
  };
}
