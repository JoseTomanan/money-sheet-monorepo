import { expect, it } from 'vitest';
import { createRedistributionWorkflow } from './redistributionWorkflow';

it('builds an atomic redistribution from a framework-independent draft', () => {
  const form = createRedistributionWorkflow();
  form.source = 'FOOD'; form.target = 'FINANCE'; form.amount = '100-30';
  expect(form.submitDisabled).toBe(false);
  expect(form.buildPayloads().map(entry => entry.amount)).toEqual([-70, 70]);
});
