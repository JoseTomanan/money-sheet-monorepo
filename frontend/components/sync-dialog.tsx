"use client";
import { useAnimatedDismissal } from "./ui/use-animated-dismissal";
import { useRef, type RefObject } from "react";
import * as Dialog from "./ui/dialog";
import { useFinancial } from "../lib/financial";

export default function SyncDialog({
  trigger,
  phaseLabel,
  motion,
  close,
}: {
  trigger: RefObject<HTMLButtonElement | null>;
  phaseLabel: string;
  motion: boolean;
  close: () => void;
}) {
  const workflow = useFinancial();
  const status = workflow?.syncStatus;
  const interaction = useRef(motion ? "pointer" : "keyboard");
  const content = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const { dismiss: animateDismissal, finishClose, closing } = useAnimatedDismissal(close, content, overlay);

  function changeOpen(next: boolean) {
    if (next) return;
    animateDismissal(interaction.current === "pointer", (panel, backdrop) => {
      panel.dataset.syncClosing = "";
      backdrop.dataset.syncClosing = "";
    });
  }

  if (!status) return null;
  return (
    <Dialog.Root open onOpenChange={changeOpen}>
      <Dialog.Content
        overlay={{
          ref: overlay,
          className: "sync-overlay",
          "data-sync-motion": motion ? "pointer" : undefined,
          onPointerDown: () => {
            interaction.current = "pointer";
          },
        }}
        ref={content}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          trigger.current?.focus();
        }}
        className="sync-panel"
        data-sync-motion={motion ? "pointer" : undefined}
        onEscapeKeyDown={() => {
          interaction.current = "keyboard";
        }}
        onPointerDownCapture={() => {
          interaction.current = "pointer";
        }}
        onKeyDownCapture={() => {
          interaction.current = "keyboard";
          if (closing.current) finishClose();
        }}
      >
        <Dialog.Header title="Sync status" closeLabel="Close sync status" className="sync-heading" />
        <section className="sync-details" role="status" aria-label="Sync details">
          <h3 className={`sync-phase ${status.phase}`}>{phaseLabel}</h3>
          <Dialog.Description className="sync-description">
            {status.detail}
            {workflow.homeBalancesEstimated && " Home is showing estimated balances."}
          </Dialog.Description>
          {workflow.lastUpdated != null && (
            <p className="sync-updated">
              Last updated <time dateTime={new Date(workflow.lastUpdated).toISOString()}>{new Date(workflow.lastUpdated).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" })}</time>
            </p>
          )}
        </section>
        {status.action && (
          <button className="sync-action" onClick={() => {
            content.current?.querySelector<HTMLButtonElement>(".dialog-close")?.focus();
            void workflow.retrySync();
          }}>
            {status.action}
          </button>
        )}
      </Dialog.Content>
    </Dialog.Root>
  );
}
