export class QueuePersistenceError extends Error {
  constructor(action: 'read' | 'write', cause: unknown) {
    super(`Couldn't ${action} pending saves on this device. Restore browser storage and try again.`, { cause });
    this.name = 'QueuePersistenceError';
  }
}
