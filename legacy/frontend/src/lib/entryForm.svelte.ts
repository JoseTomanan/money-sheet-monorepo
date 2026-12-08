import { createEntryWorkflow, initialEntryDraft } from './entryWorkflow';
import type { CategoryMap } from './types';

export function createEntryForm(getCategories: () => CategoryMap) {
  const draft = $state(initialEntryDraft());
  return createEntryWorkflow(getCategories, draft);
}
