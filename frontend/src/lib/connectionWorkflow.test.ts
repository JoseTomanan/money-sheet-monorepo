import { expect, it } from 'vitest';
import { createConnectionWorkflow } from './connectionWorkflow';

it('persists a Connection and notifies only when credentials change', () => {
  const values = new Map<string, string>();
  const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
  const workflow = createConnectionWorkflow({ storage, readInitial: () => null, usesMock: current => current === null });
  let changes = 0;
  workflow.subscribe(() => changes++);
  workflow.setConnection({ gasUrl: 'https://example.test', apiSecret: 'one' });
  workflow.setConnection({ gasUrl: 'https://example.test', apiSecret: 'one' });
  expect(changes).toBe(1);
  expect(JSON.parse(values.get('ms_connection')!)).toEqual(workflow.connection.current);
  expect(workflow.mockMode.current).toBe(false);
});
