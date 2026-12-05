"use client";
import * as Dialog from "@radix-ui/react-dialog";
import { useFinancial } from "../lib/financial";
import { useShell } from "../lib/shell-contract";

export function SyncStatus() {
  const workflow = useFinancial();
  const { setExternalOverlay } = useShell();
  const status = workflow?.syncStatus;
  if (!status) return null;
  return (
    <Dialog.Root
      onOpenChange={(open) => setExternalOverlay(open ? "sync" : null)}
    >
      <Dialog.Trigger asChild>
        <button
          className="sync-trigger"
          aria-label={`Sync status: ${status.phase}`}
        >
          <span className={`sync-dot ${status.phase}`} aria-hidden="true" />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content className="settings">
          <div className="settings-heading">
            <Dialog.Title>Sync status</Dialog.Title>
            <Dialog.Close asChild>
              <button className="icon-button" aria-label="Close sync status">
                ×
              </button>
            </Dialog.Close>
          </div>
          <Dialog.Description>{status.detail}</Dialog.Description>
          {status.action && (
            <button onClick={() => void workflow.retrySync()}>
              {status.action}
            </button>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
