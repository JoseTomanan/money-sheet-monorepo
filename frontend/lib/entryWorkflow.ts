import { today as todayStr } from './format';
import { initSplitState, addLeg, removeLeg, updateLeg, validateSplit, toAddEntryPayloads, previewLegAmount, type SplitState } from './splitEntry';
import type { CategoryMap, Entry, Direction, EntryMutation } from './types';

export interface EntryDraft { date: string; direction: Direction; description: string; split: SplitState; isEditing: boolean }
export function initialEntryDraft(date = todayStr()): EntryDraft {
  return { date, direction: 'O', description: '', split: initSplitState(), isEditing: false };
}

export function createEntryWorkflow(getCategories: () => CategoryMap, draft: EntryDraft = initialEntryDraft(), getEntries: () => Entry[] = () => []) {
  const today = draft.date;
  let original: Entry | null = null;
  function originalSplitLegs() {
    const entries = getEntries();
    return (original?.remainder?.originalIds ?? []).flatMap((id) => entries.find((entry) => entry.id === id) ?? []);
  }
  function firstProblem() {
    if (!draft.date) return { field: 'date' as const, reason: 'Choose a date.' };
    const validity = validateSplit(draft.split, draft.direction, getCategories());
    if (validity.ok === true) {
      const legIndex = draft.split.legs.findIndex((leg) => leg.remainder !== undefined);
      return legIndex >= 0 && previewLegAmount(draft.split, legIndex, getEntries()) === undefined
        ? { field: 'amount' as const, legIndex, reason: 'Remainder must resolve to a finite amount.' }
        : null;
    }
    const { field, reason, legIndex } = validity;
    return { field, reason, legIndex };
  }

  return {
    get date() { return draft.date; }, set date(v: string) { draft.date = v; },
    get direction() { return draft.direction; },
    get description() { return draft.description; }, set description(v: string) { draft.description = v; },
    get split() { return draft.split; }, set split(v: SplitState) { draft.split = v; },
    get problem() { return firstProblem(); },
    get saveDisabled() { return firstProblem() !== null; },
    get saveDisabledReason() { return firstProblem()?.reason ?? null; },
    get title() { return (draft.isEditing ? 'Edit' : 'New') + (draft.direction === 'I' ? ' Incoming' : ' Outgoing'); },
    reset(entry?: Entry | null, defaultDirection: Direction = 'O') {
      original = entry ?? null;
      draft.isEditing = entry != null; draft.date = entry?.date ?? today;
      draft.direction = entry?.direction ?? defaultDirection; draft.description = entry?.description ?? '';
      const remainder = entry?.remainder;
      const surviving = getEntries();
      draft.split = entry != null ? { legs: [{
        tag: entry.tag,
        amount: entry.amountExpression ?? String(remainder?.total ?? entry.amount),
        ...(remainder && { remainder: { linkedIds: remainder.linkedIds.filter((id) => surviving.some((leg) => leg.id === id)) } }),
      }] } : initSplitState();
    },
    previewAmount(index: number) { return previewLegAmount(draft.split, index, getEntries()); },
    get originalSplitLegs() { return originalSplitLegs(); },
    buildMutation(entryId?: number): EntryMutation {
      const payloads = toAddEntryPayloads(draft.split, { date: draft.date, description: draft.description, direction: draft.direction }, getEntries());
      if (entryId != null) {
        const { amount, amountExpression, remainder, ...metadata } = payloads[0];
        if (remainder) {
          const surviving = originalSplitLegs().map(({ id }) => id);
          const linkedIds = surviving.filter((id) => remainder.linkedIds?.includes(id));
          const previous = original?.remainder;
          const sameLinks = previous?.linkedIds.filter((id) => surviving.includes(id)).every((id, index) => id === linkedIds[index])
            && linkedIds.every((id) => previous.linkedIds.includes(id));
          const patch = previous?.total === remainder.total && sameLinks ? metadata
            : { ...payloads[0], remainder: { total: remainder.total, linkedIds } };
          return { type: 'edit', id: entryId, patch };
        }
        const sameAmount = original && original.remainder === undefined && original.amountExpression === amountExpression
          && (amountExpression !== undefined || amount === original.amount);
        return { type: 'edit', id: entryId, patch: sameAmount ? metadata : payloads[0] };
      }
      return { type: 'add', payload: draft.split.legs.length === 1 ? payloads[0] : payloads };
    },
    setDirection(d: Direction) { if (draft.direction !== d) { draft.direction = d; draft.split = initSplitState(); } },
    addLeg() { draft.split = addLeg(draft.split); },
    removeLeg(i: number) { draft.split = removeLeg(draft.split, i); },
    updateLeg(i: number, patch: Parameters<typeof updateLeg>[2]) { draft.split = updateLeg(draft.split, i, patch); },
  };
}
