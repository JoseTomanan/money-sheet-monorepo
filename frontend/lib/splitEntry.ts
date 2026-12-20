import type { AddEntryPayload, CategoryMap, Direction } from "./types";
import { entryAmount } from "./amountField";
import { isValidTag } from "./domain";
import { remainderAmount } from "../../clasp/src/lib/domain/remainder";
import type { Entry } from "./types";

/** Sentinel description for all-but-first legs of a Split Entry. Detection is purely by this constant — see CONTEXT.md. */
export const DITTO_DESCRIPTION = '^^';

/** True when a description marks a non-first Split Entry leg. Looser than equality:
 *  any description that starts with the ditto marker counts. */
export function isDitto(description: string): boolean {
  return description.startsWith(DITTO_DESCRIPTION);
}

export interface Leg {
  tag: string;
  amount: string;
  /** Set when the amount field contains a formula that failed to evaluate. */
  error?: string;
  remainder?: { linkedIds?: number[] };
}

export interface SplitState {
  legs: Leg[];
}

export function initSplitState(): SplitState {
  return { legs: [{ tag: "", amount: "" }] };
}

export function addLeg(state: SplitState): SplitState {
  const legs = [...state.legs];
  legs.splice(legs.at(-1)?.remainder ? legs.length - 1 : legs.length, 0, { tag: "", amount: "" });
  return { legs };
}

export function removeLeg(state: SplitState, index: number): SplitState {
  if (state.legs.length <= 1) return state;
  const legs = state.legs.filter((_, i) => i !== index);
  if (legs.length === 1 && legs[0].remainder) legs[0] = { ...legs[0], remainder: undefined };
  return { legs };
}

export function updateLeg(state: SplitState, index: number, patch: Partial<Leg>): SplitState {
  return {
    legs: state.legs.map((leg, i) => (i === index ? { ...leg, ...patch } : leg)),
  };
}

type LegProblem = { ok: false; field: "tag" | "amount"; reason: string };
export type LegValidity = { ok: true } | LegProblem;

/**
 * Validates one Leg, returning *why* it fails so the UI can explain a disabled
 * Save button instead of just greying it out (the original ADR-0012 complaint).
 * Checks in order, first failure wins: tag present -> tag valid for direction
 * (delegates to isValidTag, which is pinned to the GAS backend's
 * checkTagDirection by parity.test.ts -- never reimplemented here) -> no
 * pending formula error -> amount acceptable under the entryAmount policy.
 */
export function validateLeg(leg: Leg, direction: Direction, categories: CategoryMap): LegValidity {
  if (leg.tag.trim() === "") return { ok: false, field: "tag", reason: "Pick a tag" };
  if (!isValidTag(leg.tag, direction, categories)) {
    return {
      ok: false,
      field: "tag",
      reason: direction === 'I' ? "Tag must be a Category" : "Tag must be a Subcategory or Category",
    };
  }
  if (leg.error) return { ok: false, field: "amount", reason: leg.error };
  if (leg.amount.trim() === "") return { ok: false, field: "amount", reason: "Enter an amount" };
  const amount = entryAmount.validate(leg.amount);
  if ('error' in amount) return { ok: false, field: "amount", reason: amount.error };
  if (leg.remainder && amount.expression !== undefined) {
    return { ok: false, field: "amount", reason: "Enter the transaction total as a number." };
  }
  return { ok: true };
}

type SplitValidity = { ok: true } | (LegProblem & { legIndex: number });

/** Returns the first problem in the split's current Leg order. */
export function validateSplit(state: SplitState, direction: Direction, categories: CategoryMap): SplitValidity {
  for (const [legIndex, leg] of state.legs.entries()) {
    const result = validateLeg(leg, direction, categories);
    if (result.ok === false) return { ...result, legIndex };
  }
  return { ok: true };
}

export function toAddEntryPayloads(
  state: SplitState,
  shared: { date: string; description: string; direction: Direction },
  entries: Entry[] = [],
): AddEntryPayload[] {
  return state.legs.map((leg, i) => {
    if (leg.error) throw new Error(leg.error);
    const amount = entryAmount.validate(leg.amount);
    if ('error' in amount) throw new Error(amount.error);
    const preview = leg.remainder ? previewLegAmount(state, i, entries) : amount.value;
    if (preview === undefined) throw new Error("Enter a valid transaction total and leg amounts.");
    return {
      date: shared.date,
      tag: leg.tag,
      description: i === 0 ? shared.description : DITTO_DESCRIPTION,
      direction: shared.direction,
      amount: preview,
      ...(amount.expression !== undefined && { amountExpression: amount.expression }),
      ...(leg.remainder && { remainder: { total: amount.value, ...leg.remainder } }),
    };
  });
}

export function previewLegAmount(state: SplitState, index: number, entries: Entry[]): number | undefined {
  const leg = state.legs[index];
  const amount = entryAmount.validate(leg.amount);
  if ("error" in amount) return undefined;
  if (!leg.remainder) return amount.expression !== undefined ? amount.value : undefined;
  if (amount.expression !== undefined) return undefined;
  const ids = leg.remainder.linkedIds;
  const amounts = ids !== undefined
    ? entries.filter((entry) => ids.includes(entry.id)).map((entry) => entry.amount)
    : state.legs.slice(0, index).map((other) => {
      const value = entryAmount.validate(other.amount);
      return "value" in value ? value.value : NaN;
    });
  const result = remainderAmount(amount.value, amounts);
  return Number.isFinite(result) ? result : undefined;
}
