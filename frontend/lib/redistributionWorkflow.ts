import { redistributionAmount } from './amountField';
import { today } from './format';
import type { AddEntryPayload } from './types';

export interface RedistributionDraft { source: string; target: string; amount: string }

type RedistributionProblem = { field: 'source' | 'target' | 'amount'; reason: string };

/** Financial form rules; a framework may supply its own reactive draft. */
export function createRedistributionWorkflow(draft: RedistributionDraft = { source: '', target: '', amount: '' }) {
  const date = today();
  function validate(): { problem: RedistributionProblem } | { value: number } {
    if (!draft.source) return { problem: { field: 'source', reason: 'Choose a source Category.' } };
    if (!draft.target) return { problem: { field: 'target', reason: 'Choose a target Category.' } };
    if (draft.source === draft.target) return { problem: { field: 'target', reason: 'Choose different Categories.' } };
    const amount = redistributionAmount.validate(draft.amount);
    return 'error' in amount ? { problem: { field: 'amount', reason: amount.error } } : amount;
  }
  return {
    get source() { return draft.source; }, set source(value: string) { draft.source = value; },
    get target() { return draft.target; }, set target(value: string) { draft.target = value; },
    get amount() { return draft.amount; }, set amount(value: string) { draft.amount = value; },
    get problem() { const result = validate(); return 'problem' in result ? result.problem : null; },
    get submitDisabled() { return 'problem' in validate(); },
    reset() { draft.source = ''; draft.target = ''; draft.amount = ''; },
    buildPayloads(): AddEntryPayload[] {
      const result = validate();
      if ('problem' in result) throw new Error('Invalid redistribution');
      return [
        { date, tag: draft.source, description: '[REDISTRIBUTE]', direction: 'I', amount: -result.value },
        { date, tag: draft.target, description: '[REDISTRIBUTE]', direction: 'I', amount: result.value },
      ];
    },
  };
}
