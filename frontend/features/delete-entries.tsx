"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSheetMotion } from "../components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "../components/ui/alert-dialog";
import { useFinancial } from "../lib/financial";
import { eligibleBulkEntryIds, type BulkDeleteProposal } from "../lib/bulk-selection";
import { entryCountLabel } from "../lib/entrySelection";
import { guardEscape } from "../lib/keyboard";

export function DeleteEntries({
  close,
  payload,
}: {
  close: () => void;
  payload: unknown;
}) {
  const store = useFinancial();
  const { ids, lifetime, onAccepted, pointer } = payload as BulkDeleteProposal;
  const { open, dismiss, content } = useSheetMotion(pointer);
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
  return (
    <AlertDialog open={open} onOpenChange={(next) => { if (!next) dismiss(); }}>
      <AlertDialogContent
        {...content}
        placement="responsive"
        className="bulk-confirm"
        handle
        onEscapeKeyDown={(event) => {
          content.onEscapeKeyDown();
          guardEscape(event);
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (open) return;
          close();
          if (accepted.current) onAccepted();
        }}
      >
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
                dismiss();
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
