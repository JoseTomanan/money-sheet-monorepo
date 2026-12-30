"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Sheet,
  SheetDescription,
  SheetOverlay,
  SheetPanel,
  SheetPortal,
  SheetTitle,
} from "../components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "../components/ui/alert-dialog";
import { useDesktopLayout } from "../lib/use-desktop-layout";
import { useFinancial } from "../lib/financial";
import { eligibleBulkEntryIds, type BulkDeleteProposal } from "../lib/bulk-selection";
import { entryCountLabel } from "../lib/entrySelection";
import { guardEscape } from "../lib/keyboard";
import type { Entry } from "../lib/types";
import { captureSheetExit } from "../lib/sheet-exit";

export function DeleteEntries({
  close,
  payload,
}: {
  close: () => void;
  payload: unknown;
}) {
  const store = useFinancial();
  const desktop = useDesktopLayout();
  const { ids, lifetime, onAccepted, pointer } = payload as BulkDeleteProposal;
  const [open, setOpen] = useState(true);
  const [motion, setMotion] = useState(pointer);
  const pointerDismissal = useRef(false);
  const panel = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  const accepted = useRef(false);
  const invalidated = useRef(false);
  const [invalid, setInvalid] = useState(false);
  const invalidate = useCallback(() => {
    invalidated.current = true;
    setInvalid(true);
  }, []);
  const proposalIsEligible = useCallback(() => {
    const eligibleIds = eligibleBulkEntryIds(store);
    return ids.every((id) => eligibleIds.has(id));
  }, [ids, store]);
  const sameLifetime = store?.connectionLifetime === lifetime;
  useEffect(() => {
    if (!sameLifetime) close();
  }, [sameLifetime, close]);
  useLayoutEffect(() => {
    if (!store || !open || !sameLifetime || invalid) return;
    const revalidate = () => {
      if (!accepted.current && !invalidated.current &&
          store.connectionLifetime === lifetime && !proposalIsEligible()) {
        invalidate();
      }
    };
    // Latch the first invalidation, even when React batches several publications.
    const unsubscribe = store.subscribe(revalidate);
    revalidate();
    return unsubscribe;
  }, [store, open, sameLifetime, invalid, lifetime, proposalIsEligible, invalidate]);
  if (!sameLifetime) return null;
  const entryNoun = ids.length === 1 ? "entry" : "entries";
  const motionClass = motion ? " bulk-confirm-motion" : "";
  function changeOpen(next: boolean) {
    if (!next && pointerDismissal.current) captureSheetExit(panel.current, overlay.current);
    setMotion(pointerDismissal.current);
    setOpen(next);
  }
  return (
    <AlertDialog open={open} onOpenChange={changeOpen}>
      <AlertDialogContent
        ref={panel}
        overlayRef={overlay}
        className={`${desktop ? "modal-dialog" : "sheet-surface"} bulk-confirm${motionClass}`}
        overlayClassName={`overlay--sheet bulk-confirm-overlay${motionClass}`}
        onClickCapture={(event) => { pointerDismissal.current = event.detail > 0; }}
        onEscapeKeyDown={(event) => {
          pointerDismissal.current = false;
          guardEscape(event);
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (open) return;
          close();
          if (accepted.current) onAccepted();
        }}
      >
        {!desktop && <div className="bulk-confirm-handle" aria-hidden="true"><span /></div>}
        <div className="delete-confirm-header">
          <AlertDialogTitle aria-label="Delete entries">
            {`Delete ${entryCountLabel(ids.length)}?`}
          </AlertDialogTitle>
        </div>
        <div className="delete-confirm-body">
          <AlertDialogDescription>
            {`This action cannot be undone. The selected ${entryNoun} will be permanently removed.`}
          </AlertDialogDescription>
          {invalid ? (
            <p role="alert">The selected entries changed. Review your selection and confirm again.</p>
          ) : error && <p role="alert">{error}</p>}
        </div>
        <div className="delete-confirm-actions">
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            aria-label="Delete"
            disabled={invalid}
            onClick={(event) => {
              event.preventDefault();
              if (!open || accepted.current || store?.connectionLifetime !== lifetime) return;
              if (invalidated.current || !proposalIsEligible()) {
                invalidate();
                return;
              }
              // Admission can synchronously publish its own removal of these rows.
              accepted.current = true;
              const result = store.submitDeleteEntries(ids);
              if (result.accepted) {
                changeOpen(false);
              } else {
                accepted.current = false;
                setError(result.error ?? "Could not delete these entries.");
              }
            }}
          >
            {`Delete ${ids.length === 1 ? entryNoun : entryCountLabel(ids.length)}`}
          </AlertDialogAction>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function DeleteEntry({
  close,
  payload,
}: {
  close: () => void;
  payload: unknown;
}) {
  const store = useFinancial();
  const [error, setError] = useState("");
  const entry = payload as Entry;
  const desktop = useDesktopLayout();
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <SheetPortal>
        <SheetOverlay className={desktop ? "overlay overlay--sheet" : "overlay"} />
        <SheetPanel
          className={desktop ? "modal-dialog standalone-entry-delete" : "settings"}
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          <SheetTitle>Delete entry</SheetTitle>
          <SheetDescription>Delete this entry?</SheetDescription>
          {error && <p role="alert">{error}</p>}
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              const result = store?.submitDeleteEntry(entry.id);
              if (result?.accepted) close();
              else setError(result?.error ?? "Could not delete this entry.");
            }}
          >
            Delete
          </button>
        </SheetPanel>
      </SheetPortal>
    </Sheet>
  );
}
