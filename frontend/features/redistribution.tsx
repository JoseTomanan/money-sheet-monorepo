"use client";
import { useEffect, useRef, useState } from "react";
import "./forms.css";
import { usePathname } from "next/navigation";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "../components/ui/sheet";
import { useShell } from "../lib/shell-contract";
import { useFinancial } from "../lib/financial";
import { createRedistributionWorkflow } from "../../legacy/frontend/src/lib/redistributionWorkflow";
import { redistributionAmount } from "../../legacy/frontend/src/lib/amountField";
import { TagPicker, type TagPickerHandle } from "./tag-picker";

function RedistributionSheet({
  close,
  payload,
}: {
  close: () => void;
  payload: unknown;
}) {
  const store = useFinancial();
  const [animateOpen, setAnimateOpen] = useState(payload === "pointer");
  const content = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const pointerDismissal = useRef(false);
  const closing = useRef<Promise<unknown> | null>(null);
  const [source, setSource] = useState("");
  const [target, setTarget] = useState("");
  const [amount, setAmount] = useState("");
  const [amountError, setAmountError] = useState("");
  const [error, setError] = useState("");
  const [showProblem, setShowProblem] = useState(false);
  const amountInput = useRef<HTMLInputElement>(null);
  const sourcePicker = useRef<TagPickerHandle>(null);
  const targetPicker = useRef<TagPickerHandle>(null);
  const form = createRedistributionWorkflow({ source, target, amount });
  const categories = store?.categories ?? {};
  const problem = form.problem;
  const inlineProblem = problem?.field === "amount" && problem.reason === amountError;
  const announceAmountProblem = inlineProblem && showProblem;
  const problemId = inlineProblem ? "redistribution-amount-error" : "redistribution-reason";
  useEffect(() => () => {
    closing.current = null;
  }, []);

  function finishClose() {
    closing.current = null;
    close();
  }

  function dismiss(pointer: boolean) {
    if (!pointer || !content.current || !overlay.current) {
      finishClose();
      return;
    }
    if (closing.current) return;

    // Keep Radix modal and shell focus ownership until both surfaces finish.
    content.current.style.pointerEvents = "none";
    const surfaces = [content.current, overlay.current];
    for (const surface of surfaces) surface.dataset.sheetClosing = "";
    const transitions = surfaces.flatMap((surface) => surface.getAnimations());
    const finished = Promise.allSettled(transitions.map((transition) => transition.finished));
    closing.current = finished;
    void finished.then(() => {
      if (closing.current === finished) finishClose();
    });
  }

  function submit(pointer: boolean) {
    if (!store || closing.current) return;
    setError("");
    if (problem) {
      if (problem.field === "amount") amountInput.current?.focus();
      else if (problem.field === "source") sourcePicker.current?.focusChoice();
      else targetPicker.current?.focusChoice();
      setShowProblem(true);
      return;
    }
    const result = store.submitAddEntry(form.buildPayloads());
    if (result.accepted) dismiss(pointer);
    else setError(result.error ?? "Could not save on this device. Try again.");
  }
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) dismiss(pointerDismissal.current);
      }}
    >
      <SheetContent
        ref={content}
        overlayRef={overlay}
        animateOpen={animateOpen}
        className="redistribution-sheet"
        // The shell restores focus to the Entries action or Command Menu.
        onCloseAutoFocus={(event) => event.preventDefault()}
        onPointerDownOutside={() => { pointerDismissal.current = true; }}
        onEscapeKeyDown={() => { pointerDismissal.current = false; }}
        onKeyDownCapture={(event) => {
          if (closing.current) {
            event.preventDefault();
            event.stopPropagation();
            finishClose();
          } else {
            setAnimateOpen(false);
          }
        }}
        onKeyDown={(event) => {
          if (
            (event.ctrlKey || event.metaKey) &&
            !event.shiftKey &&
            !event.nativeEvent.isComposing &&
            event.key === "Enter"
          ) {
            event.preventDefault();
            submit(false);
          }
        }}
      >
        {error && (
          <p className="form-admission-error" role="alert">
            {error}
          </p>
        )}
        <div className="form-sheet-handle" aria-hidden="true">
          <span />
        </div>
        <div className="form-sheet-header">
          <SheetClose
            type="button"
            onClick={(event) => { pointerDismissal.current = event.detail > 0; }}
          >
            Cancel
          </SheetClose>
          <SheetTitle>Redistribute Funds</SheetTitle>
          <button
            type="button"
            disabled={!!problem}
            aria-describedby={problem ? problemId : undefined}
            onClick={(event) => submit(event.detail > 0)}
          >
            Redistribute
          </button>
        </div>
        <SheetDescription className="form-sheet-description">
          Move funds between Categories.
        </SheetDescription>
        <div className="redistribution-layout">
          <div className="amount-field">
            <label htmlFor="redistribution-amount">Amount to move</label>
            <span className="amount-value">
              <span aria-hidden="true">
                {store?.config.currency ?? "\u20b1"}
              </span>
              <input
                ref={amountInput}
                id="redistribution-amount"
                inputMode="decimal"
                placeholder="0.00"
                value={amount}
                aria-describedby={amountError ? "redistribution-amount-error" : undefined}
                onChange={(event) => {
                  setAmount(redistributionAmount.sanitize(event.target.value));
                  setAmountError("");
                  setShowProblem(false);
                }}
                onBlur={(event) => {
                  const resolved = redistributionAmount.resolve(event.currentTarget.value);
                  if (resolved.amount !== null) setAmount(resolved.amount);
                  setAmountError(resolved.error ?? "");
                }}
              />
            </span>
            <p
              key={String(announceAmountProblem)}
              id="redistribution-amount-error"
              className="amount-feedback"
              aria-live={announceAmountProblem ? undefined : "polite"}
              role={announceAmountProblem ? "alert" : undefined}
            >
              {amountError}
            </p>
          </div>
          <div className="redistribution-categories">
            {(
              [
                ["From (source)", source, setSource, sourcePicker],
                ["To (target)", target, setTarget, targetPicker],
              ] as const
            ).map(([label, selected, select, picker]) => (
              <section
                className="redistribution-category"
                aria-label={label}
                role="group"
                key={label}
              >
                <div className="form-picker-label">{label}</div>
                <TagPicker
                  ref={picker}
                  direction="I"
                  categories={categories}
                  tag={selected}
                  onChange={(tag) => {
                    select(tag);
                    setShowProblem(false);
                  }}
                  compact={false}
                />
              </section>
            ))}
          </div>
          {problem && !inlineProblem && (
            <p
              key={String(showProblem)}
              id="redistribution-reason"
              className="form-sheet-description"
              role={showProblem ? "alert" : undefined}
            >
              {problem.reason}
            </p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function RedistributionFeature() {
  const { registerOverlay, registerCommands, openOverlay } = useShell();
  const store = useFinancial();
  const pathname = usePathname();
  const onEntries = pathname.startsWith("/entries");
  const ready = !!store && !store.loading && store.hasSnapshot !== false;
  useEffect(
    () => registerOverlay("redistribute", RedistributionSheet),
    [registerOverlay],
  );
  useEffect(
    () =>
      registerCommands("redistribution", [
        {
          id: "redistribute",
          group: "Actions",
          label: "Fund Redistribution",
          keywords: ["redistribute", "move", "transfer", "budget"],
          available: onEntries && ready,
          unavailableReason: !onEntries
            ? "Go to Entries to redistribute funds."
            : "Wait for Entries to load.",
          run: (activation) => openOverlay("redistribute", activation),
        },
      ]),
    [registerCommands, openOverlay, onEntries, ready],
  );
  return null;
}
