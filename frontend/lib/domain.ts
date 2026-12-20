import type { Direction, CategoryMap, Entry, AddEntryPayload } from './types';
import type { UpdateEntryPatch } from './types';

export function getMainCategory(tag: string, categories: CategoryMap): string {
  for (const [cat, subs] of Object.entries(categories)) {
    if (subs.includes(tag)) return cat;
  }
  return tag;
}

export function buildEntry(id: number, payload: AddEntryPayload, categories: CategoryMap): Entry {
  const { remainder: _remainder, ...fields } = payload;
  return { id, mainCategory: getMainCategory(payload.tag, categories), ...fields };
}

export function patchLocalEntry(entry: Entry, patch: UpdateEntryPatch, categories: CategoryMap): Entry {
  const { remainder, ...fields } = patch;
  const next = { ...entry, ...fields, mainCategory: fields.tag ? getMainCategory(fields.tag, categories) : entry.mainCategory };
  if (fields.amount !== undefined || fields.amountExpression !== undefined || remainder) {
    next.amountExpression = fields.amountExpression;
    next.remainder = remainder && entry.remainder && remainder.linkedIds !== undefined
      ? { ...entry.remainder, total: remainder.total, linkedIds: remainder.linkedIds }
      : undefined;
  }
  return next;
}

export function isValidTag(
  tag: string,
  direction: Direction,
  categories: CategoryMap
): boolean {
  if (direction === 'I') return Object.keys(categories).includes(tag);
  // Outgoing: a Subcategory is valid, and so is its bare parent Category —
  // Subcategory is optional on Outgoing (#123).
  return Object.values(categories).flat().includes(tag)
    || Object.keys(categories).includes(tag);
}
