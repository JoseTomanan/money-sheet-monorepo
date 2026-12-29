"use client";
import { prefetchOnIntent } from "../lib/prefetch";
import { CircleCheckBig, RefreshCw, RefreshCwOff } from "lucide-react";
import { Icon } from "./ui/icon";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { useFinancial } from "../lib/financial";
import { useShell } from "../lib/shell-contract";
import "./sync-status.css";

const loadSyncDialog = () => import("./sync-dialog");
const SyncDialog = dynamic(loadSyncDialog);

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
  const button = useRef<HTMLButtonElement>(null);
  if (!status) return null;
  const phaseLabel = {
    ready: "Up to date",
    busy: "Syncing",
    waiting: "Waiting to sync",
    inactive: "Sync inactive",
  }[status.phase];
  const glyph = phaseGlyphs[status.phase];
  const trigger = (
    <button
      ref={button}
      aria-haspopup="dialog"
      aria-expanded={open}
      {...prefetchOnIntent(loadSyncDialog)}
      onClick={(event) => {
        setMotion(event.detail > 0);
        setOpen(true);
        setExternalOverlay("sync");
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
  );
  return (
    <>
      {desktop ? desktopSlot && createPortal(trigger, desktopSlot) : trigger}
      {open && (
        <SyncDialog
          trigger={button}
          phaseLabel={phaseLabel}
          motion={motion}
          close={() => {
            setOpen(false);
            setExternalOverlay(null);
          }}
        />
      )}
    </>
  );
}
