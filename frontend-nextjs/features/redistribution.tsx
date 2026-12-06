"use client";
import { useEffect, useState } from "react";
import "./forms.css";
import { usePathname } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { useShell } from "../lib/shell-contract";
import { useFinancial } from "../lib/financial";
import { createRedistributionWorkflow } from "../../frontend/src/lib/redistributionWorkflow";
import { redistributionAmount } from "../../frontend/src/lib/amountField";
import { CATEGORY_ORDER, resolveCategoryStyle } from "../../frontend/src/lib/theme";

function RedistributionSheet({ close }: { close: () => void }) {
  const store = useFinancial();
  const [source, setSource] = useState("");
  const [target, setTarget] = useState("");
  const [amount, setAmount] = useState("");
  const [amountError, setAmountError] = useState("");
  const [error, setError] = useState("");
  const form = createRedistributionWorkflow({ source, target, amount });
  const categories = store?.categories ?? {};
  const ordered = [
    ...CATEGORY_ORDER.filter((key) => key in categories),
    ...Object.keys(categories).filter(
      (key) => !CATEGORY_ORDER.includes(key as (typeof CATEGORY_ORDER)[number]),
    ),
  ];
  const amountValidity = redistributionAmount.validate(amount);
  const reason = !source ? 'Choose a source Category.' : !target ? 'Choose a target Category.' : source === target ? 'Choose different Categories.' : 'error' in amountValidity ? amountValidity.error : '';
  function submit() {
    if (!store || form.submitDisabled) return;
    const result = store.submitAddEntry(form.buildPayloads());
    if (result.accepted) close();
    else setError(result.error ?? "Could not save on this device. Try again.");
  }
  function moveCategoryFocus(event: React.KeyboardEvent<HTMLDivElement>) {
    if (
      !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)
    )
      return;
    const buttons = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>("button"),
    );
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0 || !buttons.length) return;
    event.preventDefault();
    const delta = event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1;
    buttons[(index + delta + buttons.length) % buttons.length].focus();
  }
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content
          className="settings redistribution-sheet"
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
          <div className="form-sheet-handle" aria-hidden="true"><span /></div>
          <div className="form-sheet-header">
            <button type="button" onClick={close}>Cancel</button>
            <Dialog.Title>Redistribute Funds</Dialog.Title>
            <button type="button" disabled={form.submitDisabled} aria-describedby={reason ? "redistribution-reason" : undefined} onClick={submit}>Redistribute</button>
          </div>
          <Dialog.Description className="form-sheet-description">Move funds between Categories.</Dialog.Description>
          <div className="form-sheet-body">
          <label className="amount-field">
            <span>Amount to move</span><span className="amount-value"><span aria-hidden="true">{store?.config.currency ?? "\u20b1"}</span>
            <input
              autoFocus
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
          </label>
          <p className="amount-feedback" aria-live="polite">{amountError}</p>
          <div className="redistribution-categories">
          {(
            [
              ["From (source)", source, setSource],
              ["To (target)", target, setTarget],
            ] as const
          ).map(([label, selected, select]) => (
            <fieldset className="tag-picker" key={label}>
              <legend>{label}</legend>
              <div className="tag-choices" onKeyDown={moveCategoryFocus}>
                {ordered.map((category) => (
                  <button
                    type="button"
                    key={category}
                    style={{ '--tag-color': resolveCategoryStyle(category).color, '--tag-soft': resolveCategoryStyle(category).soft, '--tag-dark-color': resolveCategoryStyle(category).darkColor, '--tag-dark-soft': resolveCategoryStyle(category).darkSoft } as React.CSSProperties}
                    aria-pressed={selected === category}
                    onClick={() => select(category)}
                  >
                    {category}
                  </button>
                ))}
              </div>
            </fieldset>
          ))}
          </div>
          {reason && <p id="redistribution-reason" className="muted">{reason}</p>}
          {error && <p role="alert">{error}</p>}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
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
