"use client";
import { useEffect, useState } from "react";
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
import { createRedistributionWorkflow } from "../../frontend/src/lib/redistributionWorkflow";
import { redistributionAmount } from "../../frontend/src/lib/amountField";
import { TagPicker } from "./tag-picker";

function RedistributionSheet({ close }: { close: () => void }) {
  const store = useFinancial();
  const [source, setSource] = useState("");
  const [target, setTarget] = useState("");
  const [amount, setAmount] = useState("");
  const [amountError, setAmountError] = useState("");
  const [error, setError] = useState("");
  const form = createRedistributionWorkflow({ source, target, amount });
  const categories = store?.categories ?? {};
  const amountValidity = redistributionAmount.validate(amount);
  const reason = !source
    ? "Choose a source Category."
    : !target
      ? "Choose a target Category."
      : source === target
        ? "Choose different Categories."
        : "error" in amountValidity
          ? amountValidity.error
          : "";
  function submit() {
    if (!store || form.submitDisabled) return;
    const result = store.submitAddEntry(form.buildPayloads());
    if (result.accepted) close();
    else setError(result.error ?? "Could not save on this device. Try again.");
  }
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <SheetContent
        className="redistribution-sheet"
        // The shell restores focus to the Entries action or Command Menu.
        onCloseAutoFocus={(event) => event.preventDefault()}
        onKeyDown={(event) => {
          if (
            (event.ctrlKey || event.metaKey) &&
            !event.shiftKey &&
            !event.nativeEvent.isComposing &&
            event.key === "Enter"
          ) {
            event.preventDefault();
            submit();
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
          <SheetClose type="button">Cancel</SheetClose>
          <SheetTitle>Redistribute Funds</SheetTitle>
          <button
            type="button"
            disabled={form.submitDisabled}
            aria-describedby={reason ? "redistribution-reason" : undefined}
            onClick={submit}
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
                id="redistribution-amount"
                inputMode="decimal"
                placeholder="0.00"
                value={amount}
                onChange={(event) =>
                  setAmount(redistributionAmount.sanitize(event.target.value))
                }
                onBlur={() => {
                  const resolved = redistributionAmount.resolve(amount);
                  if (resolved.amount !== null) setAmount(resolved.amount);
                  setAmountError(resolved.error ?? "");
                }}
              />
            </span>
            <p className="amount-feedback" aria-live="polite">
              {amountError}
            </p>
          </div>
          <div className="redistribution-categories">
            {(
              [
                ["From (source)", source, setSource],
                ["To (target)", target, setTarget],
              ] as const
            ).map(([label, selected, select]) => (
              <section
                className="redistribution-category"
                aria-label={label}
                role="group"
                key={label}
              >
                <div className="form-picker-label">{label}</div>
                <TagPicker
                  direction="I"
                  categories={categories}
                  tag={selected}
                  onChange={select}
                  compact={false}
                />
              </section>
            ))}
          </div>
          {reason && (
            <p id="redistribution-reason" className="form-sheet-description">
              {reason}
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
          run: () => openOverlay("redistribute"),
        },
      ]),
    [registerCommands, openOverlay, onEntries, ready],
  );
  return null;
}
