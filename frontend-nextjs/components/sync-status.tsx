"use client";
import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useFinancial } from "../lib/financial";
import { useShell } from "../lib/shell-contract";
import "./sync-status.css";

export function SyncStatus() {
  const workflow = useFinancial();
  const { setExternalOverlay } = useShell();
  const status = workflow?.syncStatus;
  const [open, setOpen] = useState(false);
  const [motion, setMotion] = useState(false);
  const interaction = useRef<"pointer" | "keyboard">("keyboard");
  const content = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const timer = useRef<number | null>(null);
  const openingFrames = useRef<number[]>([]);
  const baseTransform = useRef("");

  function stopOpening() {
    openingFrames.current.forEach(cancelAnimationFrame);
    openingFrames.current = [];
  }

  useEffect(
    () => () => {
      stopOpening();
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );

  function finishClose() {
    setOpen(false);
    setExternalOverlay(null);
    timer.current = null;
  }

  function changeOpen(next: boolean) {
    if (next) {
      setMotion(interaction.current === "pointer");
      setOpen(true);
      setExternalOverlay("sync");
      return;
    }
    stopOpening();
    if (
      interaction.current !== "pointer" ||
      !content.current ||
      !overlay.current
    ) {
      finishClose();
      return;
    }
    if (timer.current !== null) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = reduced ? 80 : 200;
    if (!motion) {
      baseTransform.current = getComputedStyle(content.current).transform;
      if (baseTransform.current === "none") baseTransform.current = "";
    }
    content.current.style.pointerEvents = "none";
    content.current.style.transition = reduced
      ? `opacity ${duration}ms cubic-bezier(.23,1,.32,1)`
      : `opacity ${duration}ms cubic-bezier(.23,1,.32,1), transform ${duration}ms cubic-bezier(.23,1,.32,1)`;
    overlay.current.style.transition = `opacity ${duration}ms cubic-bezier(.23,1,.32,1)`;
    content.current.style.opacity = "0";
    if (!reduced)
      content.current.style.transform = `${baseTransform.current} scale(.97)`;
    overlay.current.style.opacity = "0";
    timer.current = window.setTimeout(finishClose, duration);
  }

  function enter() {
    if (!motion || !content.current || !overlay.current) return;
    const node = content.current;
    const shade = overlay.current;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = reduced ? 80 : 200;
    baseTransform.current = getComputedStyle(node).transform;
    if (baseTransform.current === "none") baseTransform.current = "";
    node.style.transition = "none";
    shade.style.transition = "none";
    node.style.opacity = "0";
    shade.style.opacity = "0";
    if (!reduced) node.style.transform = `${baseTransform.current} scale(.97)`;
    const first = requestAnimationFrame(() => {
      const second = requestAnimationFrame(() => {
        node.style.transition = reduced
          ? `opacity ${duration}ms cubic-bezier(.23,1,.32,1)`
          : `opacity ${duration}ms cubic-bezier(.23,1,.32,1), transform ${duration}ms cubic-bezier(.23,1,.32,1)`;
        shade.style.transition = `opacity ${duration}ms cubic-bezier(.23,1,.32,1)`;
        node.style.opacity = "1";
        node.style.transform = baseTransform.current;
        shade.style.opacity = "1";
      });
      openingFrames.current.push(second);
    });
    openingFrames.current.push(first);
  }

  if (!status) return null;
  const phaseLabel = {
    ready: "Up to date",
    busy: "Syncing",
    waiting: "Waiting to sync",
    inactive: "Sync inactive",
  }[status.phase];
  return (
    <Dialog.Root open={open} onOpenChange={changeOpen}>
      <Dialog.Trigger asChild>
        <button
          onPointerDown={() => {
            interaction.current = "pointer";
          }}
          onKeyDown={() => {
            interaction.current = "keyboard";
          }}
          className="sync-trigger"
          aria-label={`Sync status: ${status.phase}`}
        >
          <span className={`sync-dot ${status.phase}`} aria-hidden="true" />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay
          ref={overlay}
          className="overlay"
          onPointerDown={() => {
            interaction.current = "pointer";
          }}
        />
        <Dialog.Content
          ref={content}
          className="settings sync-panel"
          data-sync-motion={motion ? "pointer" : undefined}
          onOpenAutoFocus={enter}
          onPointerDownCapture={() => {
            interaction.current = "pointer";
          }}
          onKeyDownCapture={() => {
            interaction.current = "keyboard";
            if (timer.current !== null) {
              clearTimeout(timer.current);
              finishClose();
            }
          }}
        >
          <div className="settings-heading">
            <Dialog.Title>Sync status</Dialog.Title>
            <Dialog.Close asChild>
              <button className="icon-button" aria-label="Close sync status">
                <X size={20} aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>
          <section className="sync-details" role="status" aria-label="Sync details">
          <h3 className={`sync-phase ${status.phase}`}>{phaseLabel}</h3>
          <Dialog.Description>{status.detail}</Dialog.Description>
          {workflow.lastUpdated != null && (
            <p>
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
