import { createRedistributionWorkflow } from './redistributionWorkflow';

export function createRedistributionForm() {
  const draft = $state({ source: '', target: '', amount: '' });
  return createRedistributionWorkflow(draft);
}
