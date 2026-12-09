import { today as todayStr } from './format';
import { initSplitState, addLeg, removeLeg, updateLeg, validateSplit, toAddEntryPayloads, type SplitState } from './splitEntry';
import type { CategoryMap, Entry, Direction, EntryMutation } from './types';

export interface EntryDraft { date: string; direction: Direction; description: string; split: SplitState; isEditing: boolean }
export function initialEntryDraft(date = todayStr()): EntryDraft {
  return { date, direction: 'O', description: '', split: initSplitState(), isEditing: false };
}

export function createEntryWorkflow(getCategories: () => CategoryMap, draft: EntryDraft = initialEntryDraft()) {
  const today = draft.date;
  function firstProblem() {
    if (!draft.date) return { field: 'date' as const, reason: 'Choose a date.' };
    const validity = validateSplit(draft.split, draft.direction, getCategories());
    if (validity.ok === true) return null;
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
      draft.isEditing = entry != null; draft.date = entry?.date ?? today;
      draft.direction = entry?.direction ?? defaultDirection; draft.description = entry?.description ?? '';
      draft.split = entry != null ? { legs: [{ tag: entry.tag, amount: String(entry.amount) }] } : initSplitState();
    },
    buildMutation(entryId?: number): EntryMutation {
      const payloads = toAddEntryPayloads(draft.split, { date: draft.date, description: draft.description, direction: draft.direction });
      if (entryId != null) return { type: 'edit', id: entryId, patch: payloads[0] };
      return { type: 'add', payload: draft.split.legs.length === 1 ? payloads[0] : payloads };
    },
    setDirection(d: Direction) { if (draft.direction !== d) { draft.direction = d; draft.split = initSplitState(); } },
    addLeg() { draft.split = addLeg(draft.split); },
    removeLeg(i: number) { draft.split = removeLeg(draft.split, i); },
    updateLeg(i: number, patch: Parameters<typeof updateLeg>[2]) { draft.split = updateLeg(draft.split, i, patch); },
  };
}
