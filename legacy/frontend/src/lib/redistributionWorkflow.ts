import { redistributionAmount } from './amountField';
import { today } from './format';
import type { AddEntryPayload } from './types';

export interface RedistributionDraft { source: string; target: string; amount: string }

/** Financial form rules; a framework may supply its own reactive draft. */
export function createRedistributionWorkflow(draft: RedistributionDraft = { source: '', target: '', amount: '' }) {
  const date = today();
  function valid() {
    return !!draft.source && !!draft.target && draft.source !== draft.target && !('error' in redistributionAmount.validate(draft.amount));
  }
  return {
    get source() { return draft.source; }, set source(value: string) { draft.source = value; },
    get target() { return draft.target; }, set target(value: string) { draft.target = value; },
    get amount() { return draft.amount; }, set amount(value: string) { draft.amount = value; },
    get submitDisabled() { return !valid(); },
    reset() { draft.source = ''; draft.target = ''; draft.amount = ''; },
    buildPayloads(): AddEntryPayload[] {
      const amount = redistributionAmount.validate(draft.amount);
      if (!valid() || 'error' in amount) throw new Error('Invalid redistribution');
      return [
        { date, tag: draft.source, description: '[REDISTRIBUTE]', direction: 'I', amount: -amount.value },
        { date, tag: draft.target, description: '[REDISTRIBUTE]', direction: 'I', amount: amount.value },
      ];
    },
  };
}
