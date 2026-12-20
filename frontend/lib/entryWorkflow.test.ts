import { expect, it } from 'vitest';
import { createEntryWorkflow } from './entryWorkflow';

it('builds a split submission from an unblurred amount', () => {
  const form = createEntryWorkflow(() => ({ FOOD: ['Dining'], TRANSIT: ['Fuel'] }));
  form.split = { legs: [{ tag: 'Dining', amount: '100-30' }, { tag: 'Fuel', amount: '5' }] };
  expect(form.saveDisabled).toBe(false);
  expect(form.buildMutation()).toMatchObject({ type: 'add', payload: [{ amount: 70, amountExpression: '100-30' }, { amount: 5, description: '^^' }] });
});
