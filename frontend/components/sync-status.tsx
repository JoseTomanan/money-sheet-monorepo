"use client";
import { CircleCheckBig, RefreshCw, RefreshCwOff, X } from "lucide-react";
import { Icon } from "./ui/icon";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as Dialog from "@radix-ui/react-dialog";
import { useFinancial } from "../lib/financial";
import { useShell } from "../lib/shell-contract";
import "./sync-status.css";

const phaseGlyphs = {
  ready: CircleCheckBig,
  busy: RefreshCw,
  waiting: RefreshCwOff,
  inactive: null,
};

export function SyncStatus({ desktop, desktopSlot }: { desktop: boolean; desktopSlot: HTMLDivElement | null }) {
  const workflow = useFinancial();
  const { setExternalOverlay } = useShell();
  const status = workflow?.syncStatus;
  const [open, setOpen] = useState(false);
  const [motion, setMotion] = useState(false);
  const interaction = useRef<"pointer" | "keyboard">("keyboard");
  const content = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const closing = useRef<Promise<unknown> | null>(null);

  useEffect(
    () => () => {
      closing.current = null;
    },
    [],
  );

  function finishClose() {
    closing.current = null;
    setOpen(false);
    setExternalOverlay(null);
  }

  function changeOpen(next: boolean) {
    if (next) {
      setMotion(interaction.current === "pointer");
      setOpen(true);
      setExternalOverlay("sync");
      return;
    }
    if (
      interaction.current !== "pointer" ||
      !content.current ||
      !overlay.current
    ) {
      finishClose();
      return;
    }
    if (closing.current) return;
    const surfaces = [content.current, overlay.current];
    content.current.style.pointerEvents = "none";
    for (const surface of surfaces) surface.dataset.syncClosing = "";
    const transitions = surfaces.flatMap((surface) => surface.getAnimations());
    const finished = Promise.allSettled(transitions.map((transition) => transition.finished));
    closing.current = finished;
    void finished.then(() => {
      if (closing.current === finished) finishClose();
    });
  }

  if (!status) return null;
  const phaseLabel = {
    ready: "Up to date",
    busy: "Syncing",
    waiting: "Waiting to sync",
    inactive: "Sync inactive",
  }[status.phase];
  const glyph = phaseGlyphs[status.phase];
  const trigger = (
    <Dialog.Trigger asChild>
      <button
        onClick={(event) => {
          interaction.current = event.detail > 0 ? "pointer" : "keyboard";
        }}
        className={desktop ? "sync-trigger sidebar-sync" : "sync-trigger"}
        aria-label={`Sync status: ${phaseLabel}`}
        aria-description={status.detail}
        title={status.detail}
        data-sync-phase={status.phase}
      >
        {desktop || !glyph ? (
          <span className={`sync-dot ${status.phase}`} data-sync-dot aria-hidden="true" />
        ) : (
          <span className={`sync-badge ${status.phase}`}>
            <Icon glyph={glyph} size="prominent" />
          </span>
        )}
        {desktop && <span>{phaseLabel}</span>}
      </button>
    </Dialog.Trigger>
  );
  return (
    <Dialog.Root open={open} onOpenChange={changeOpen}>
      {desktop ? desktopSlot && createPortal(trigger, desktopSlot) : trigger}
      <Dialog.Portal>
        <Dialog.Overlay
          ref={overlay}
          className="sync-overlay"
          data-sync-motion={motion ? "pointer" : undefined}
          onPointerDown={() => {
            interaction.current = "pointer";
          }}
        />
        <Dialog.Content
          ref={content}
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
          <div className="sync-heading">
            <Dialog.Title>Sync status</Dialog.Title>
            <Dialog.Close asChild>
              <button className="sync-close" aria-label="Close sync status">
                <Icon glyph={X} />
              </button>
            </Dialog.Close>
          </div>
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
            <button className="sync-action" onClick={() => void workflow.retrySync()}>
              {status.action}
            </button>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
