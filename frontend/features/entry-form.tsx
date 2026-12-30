"use client";
import { Plus } from "lucide-react";
import { Icon } from "../components/ui/icon";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { AmountSymbolStrip, useAmountKeyboard } from "./amount-symbol-strip";
import splitStyles from "./split-entry.module.css";
import "./forms.css";
import { HelpButton } from "./shortcuts";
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
import { entryAmount } from "../lib/amountField";
import { guardEscape } from "../lib/keyboard";
import { TagPicker } from "./tag-picker";
import { createEntryWorkflow } from "../lib/entryWorkflow";
import type {
  Entry,
  CategoryMap,
} from "../lib/types";
import { createAddEntrySwipe } from "../lib/addEntrySwipe";
import { captureSheetExit } from "../lib/sheet-exit";
import {
  startDrag,
  moveDrag,
  endDrag,
  type DragState,
  type Snap,
} from "../lib/dragGesture";
import type { TagPickerHandle } from "./tag-picker";

export function EntryForm({
  close,
  payload,
  preview = false,
}: {
  close: () => void;
  payload?: unknown;
  preview?: boolean;
}) {
  const editOrigin =
    payload && typeof payload === "object" && "entry" in payload
      ? (payload as { entry: Entry; pointer: boolean })
      : undefined;
  const entry = editOrigin?.entry;
  const desktop = useDesktopLayout();
  const desktopDialog = desktop && !preview;
  const [editMotion, setEditMotion] = useState(editOrigin?.pointer ?? false);
  const addOrigin =
    !entry && payload && typeof payload === "object"
      ? (payload as {
          source?: "pointer" | "pull";
          initialPull?: number;
          velocity?: number;
          touch?: boolean;
          keyboard?: boolean;
        })
      : undefined;
  const keyboard = !!addOrigin?.keyboard;
  const dateInput = useRef<HTMLInputElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const swipe = useRef<ReturnType<typeof createAddEntrySwipe> | null>(null);
  const editDrag = useRef<{ id: number; state: DragState; height: number } | null>(null);
  const [snap, setSnap] = useState<Snap>("default");
  const interaction = useRef<"pointer" | "keyboard">(
    addOrigin?.source ? "pointer" : "keyboard",
  );
  const closing = useRef<Promise<unknown> | null>(null);
  const openingFrames = useRef<number[]>([]);
  const previousDesktopDialog = useRef(desktopDialog);
  function stopOpening() {
    openingFrames.current.forEach(cancelAnimationFrame);
    openingFrames.current = [];
  }
  function finishClose() {
    closing.current = null;
    close();
  }
  function requestClose() {
    if (
      entry ||
      interaction.current !== "pointer" ||
      !sheet.current ||
      !backdrop.current
    ) {
      finishClose();
      return;
    }
    if (closing.current !== null) return;
    stopOpening();
    swipe.current?.stop();
    sheet.current.style.pointerEvents = "none";
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = reduced ? 80 : desktopDialog ? 180 : 250;
    const fade = `opacity ${duration}ms var(--ease-out)`;
    const transform = `transform ${duration}ms var(--ease-out)`;
    sheet.current.style.transition = reduced ? fade : desktopDialog ? `${fade}, ${transform}` : transform;
    backdrop.current.style.transition = fade;
    if (reduced || desktopDialog) sheet.current.style.opacity = "0";
    if (!reduced) sheet.current.style.transform = desktopDialog ? "scale(.97)" : "translateY(100%)";
    backdrop.current.style.opacity = "0";
    // Keep Radix modal and shell focus ownership until both surfaces finish.
    const transitions = [sheet.current, backdrop.current].flatMap((surface) => surface.getAnimations());
    const finished = Promise.allSettled(transitions.map((transition) => transition.finished));
    closing.current = finished;
    void finished.then(() => {
      if (closing.current === finished) finishClose();
    });
  }
  useEffect(
    () => () => {
      stopOpening();
      closing.current = null;
    },
    [],
  );
  function startOpeningMotion() {
    if (entry || !addOrigin?.source || !sheet.current || !backdrop.current)
      return;
    const node = sheet.current,
      overlay = backdrop.current;
    const height = node.offsetHeight || 1;
    const pull =
      !desktopDialog && addOrigin.source === "pull"
        ? Math.min(height, addOrigin.initialPull ?? 0)
        : 0;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    node.style.transition = "none";
    overlay.style.transition = "none";
    if (reduced || desktopDialog) node.style.opacity = "0";
    if (!reduced) {
      node.style.transform = desktopDialog
        ? "scale(.97)"
        : `translateY(${window.innerHeight - pull - node.getBoundingClientRect().top}px)`;
    }
    overlay.style.opacity = String(pull / height);
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        const duration = reduced
          ? 80
          : desktopDialog ? 200 : addOrigin.source === "pull"
            ? Math.max(120, Math.min(250, (height - pull) / Math.max(0.4, addOrigin.velocity ?? 0)))
            : 250;
        const fade = `opacity ${duration}ms var(--ease-out)`;
        const transform = `transform ${duration}ms var(--ease-out)`;
        node.style.transition = reduced ? fade : desktopDialog ? `${fade}, ${transform}` : transform;
        overlay.style.transition = fade;
        node.style.transform = "";
        node.style.opacity = "1";
        overlay.style.opacity = "1";
      });
      openingFrames.current.push(second);
    });
    openingFrames.current.push(first);
  }
  if (!swipe.current)
    swipe.current = createAddEntrySwipe(
      () => ({ sheet: sheet.current, backdrop: backdrop.current }),
      (reduced) => {
        if (reduced) requestClose();
        else close();
      },
    );
  useEffect(() => () => swipe.current?.dispose(), []);
  useLayoutEffect(() => {
    if (previousDesktopDialog.current === desktopDialog) return;
    previousDesktopDialog.current = desktopDialog;
    if (closing.current !== null) return;
    stopOpening();
    editDrag.current = null;
    swipe.current?.reset();
    if (sheet.current) sheet.current.style.opacity = "";
  }, [desktopDialog]);
  function editStart(event: React.PointerEvent<HTMLDivElement>) {
    if (
      !event.isPrimary ||
      event.button !== 0 ||
      editDrag.current ||
      !sheet.current
    )
      return;
    const height = sheet.current.offsetHeight || 1;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setEditMotion(false);
    sheet.current.style.transition = "none";
    editDrag.current = {
      id: event.pointerId,
      state: startDrag(event.clientY, snap, event.timeStamp),
      height,
    };
  }
  function editMove(event: React.PointerEvent<HTMLDivElement>) {
    const drag = editDrag.current;
    if (!drag || drag.id !== event.pointerId || !sheet.current) return;
    drag.state = moveDrag(drag.state, event.clientY, event.timeStamp);
    const offset = drag.state.offsetY;
    sheet.current.style.transform = `translateY(${snap === "expanded" && offset < 0 ? offset * 0.2 : offset}px)`;
    if (backdrop.current)
      backdrop.current.style.opacity = String(
        Math.max(0, 1 - Math.max(0, offset) / drag.height),
      );
  }
  function editEnd(
    event: React.PointerEvent<HTMLDivElement>,
    cancelled = false,
  ) {
    const drag = editDrag.current;
    if (!drag || drag.id !== event.pointerId || !sheet.current) return;
    editDrag.current = null;
    const result = cancelled
      ? { action: "snap" as const, to: snap }
      : endDrag(drag.state);
    if (result.action === "dismiss") {
      close();
      return;
    }
    setSnap(result.to);
    sheet.current.style.transition = matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches
      ? "none"
      : "transform 200ms cubic-bezier(0.32, 0.72, 0, 1)";
    sheet.current.style.transform = "";
    if (backdrop.current) backdrop.current.style.opacity = "";
  }
  const store = useFinancial();
  const categories = useRef<CategoryMap>({});
  categories.current = store?.categories ?? {};
  const entries = useRef<Entry[]>([]);
  entries.current = store?.entries ?? [];
  const [form] = useState(() => {
    const workflow = createEntryWorkflow(() => categories.current, undefined, () => entries.current);
    workflow.reset(entry);
    return workflow;
  });
  const [, render] = useState(0);
  const [showProblem, setShowProblem] = useState(false);
  function update(change: () => void) {
    change();
    setShowProblem(false);
    render((value) => value + 1);
  }
  const { date, direction, description } = form;
  const [legKeys, setLegKeys] = useState([0]);
  const nextLegKey = useRef(1);
  const rail = useRef<HTMLDivElement>(null);
  const legAmounts = useRef<(HTMLInputElement | null)[]>([]);
  const [activeAmount, setActiveAmount] = useState<number | null>(null);
  const { keyboard: amountKeyboard, prepareForAmount } = useAmountKeyboard(!preview, activeAmount !== null);
  const keyboardOpen = amountKeyboard !== null;
  function canToggleRemainder(index: number) {
    if (entry) return !!entry.remainder;
    const lastSplit = index > 0 && index === form.split.legs.length - 1;
    return lastSplit && (!desktop || !!form.split.legs[index].remainder);
  }
  const amountBeforeRemainder = useRef("");
  const savedLinks = useRef(form.split.legs[0].remainder?.linkedIds);
  function toggleRemainder(index: number) {
    const leg = form.split.legs[index];
    if (leg.remainder) savedLinks.current = leg.remainder.linkedIds;
    else amountBeforeRemainder.current = leg.amount;
    update(() => form.updateLeg(index, {
      amount: leg.remainder ? String(form.previewAmount(index) ?? entry?.amount ?? amountBeforeRemainder.current)
        : entry?.remainder ? String(entry.remainder.total) : "",
      remainder: leg.remainder ? undefined : { linkedIds: savedLinks.current },
      error: undefined,
    }));
  }
  const keyboardBottom = amountKeyboard?.bottom;
  const keyboardHeight = amountKeyboard?.height;
  useEffect(() => {
    if (!keyboardOpen || activeAmount === null) return;
    const frame = requestAnimationFrame(() => legAmounts.current[activeAmount]?.scrollIntoView({ block: "nearest", inline: "nearest" }));
    return () => cancelAnimationFrame(frame);
  }, [keyboardOpen, keyboardBottom, keyboardHeight, activeAmount]);
  function insertAmountSymbol(symbol: string) {
    if (activeAmount === null) return;
    const input = legAmounts.current[activeAmount];
    if (!input) return;
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? start;
    const replacesAll = start === 0 && end === input.value.length;
    const inserted = symbol === "SUM" ? (replacesAll ? "=SUM(" : "SUM(") : symbol;
    const amount = input.value.slice(0, start) + inserted + input.value.slice(end);
    flushSync(() => update(() => form.updateLeg(activeAmount, { amount, error: undefined })));
    input.focus({ preventScroll: true });
    input.setSelectionRange(start + inserted.length, start + inserted.length);
  }
  const legTags = useRef<(TagPickerHandle | null)[]>([]);
  const legExits = useRef(new Set<HTMLElement>());
  useEffect(() => {
    const exits = legExits.current;
    return () => {
      for (const exit of exits) exit.remove();
      exits.clear();
    };
  }, []);
  function focusLeg(index: number, animate = false) {
    requestAnimationFrame(() => {
      const input = legAmounts.current[index];
      input?.focus();
      const card = input?.closest<HTMLElement>(".leg-panel");
      if (!animate || !card) return;
      const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      card.animate(
        reduced
          ? [{ opacity: 0 }, { opacity: 1 }]
          : [{ opacity: 0, transform: "translateX(12px)" }, { opacity: 1, transform: "translateX(0)" }],
        { duration: reduced ? 80 : 160, easing: getComputedStyle(card).getPropertyValue("--ease-out").trim() },
      );
    });
  }
  function animateRemovedLeg(button: HTMLButtonElement) {
    const card = button.closest<HTMLElement>(".leg-panel");
    if (!card || !rail.current || !sheet.current) return;
    const rect = card.getBoundingClientRect();
    const bounds = rail.current.getBoundingClientRect();
    const sheetBounds = sheet.current.getBoundingClientRect();
    const left = Math.max(0, bounds.left, sheetBounds.left);
    const top = Math.max(0, bounds.top, sheetBounds.top);
    const right = Math.min(innerWidth, bounds.right, sheetBounds.right);
    const bottom = Math.min(innerHeight, bounds.bottom, sheetBounds.bottom);
    const layer = document.createElement("div");
    layer.className = "entry-form-sheet";
    layer.inert = true;
    layer.setAttribute("aria-hidden", "true");
    layer.style.cssText = `position:fixed;left:${left}px;top:${top}px;width:${Math.max(0, right - left)}px;height:${Math.max(0, bottom - top)}px;overflow:hidden;pointer-events:none;z-index:201;`;
    const ghost = card.cloneNode(true) as HTMLElement;
    ghost.querySelectorAll("[id]").forEach((node) => node.removeAttribute("id"));
    ghost.style.cssText = `position:absolute;left:${rect.left - left}px;top:${rect.top - top}px;width:${rect.width}px;height:${rect.height}px;margin:0;`;
    layer.append(ghost);
    document.body.append(layer);
    legExits.current.add(layer);
    const style = getComputedStyle(card);
    const opacity = Number(style.opacity);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const animation = ghost.animate(
      reduced
        ? [{ opacity }, { opacity: 0 }]
        : [{ opacity, transform: "translateX(0)" }, { opacity: 0, transform: "translateX(-8px)" }],
      { duration: reduced ? 80 : 100, easing: style.getPropertyValue("--ease-out").trim() },
    );
    void animation.finished.catch(() => {}).finally(() => {
      layer.remove();
      legExits.current.delete(layer);
    });
  }
  const multipleLegs = form.split.legs.length > 1;
  const problem = form.problem;
  const inlineProblemIndex =
    problem?.field === "amount" && form.split.legs[problem.legIndex].error
      ? problem.legIndex
      : -1;
  const problemId = inlineProblemIndex < 0
    ? "entry-save-reason"
    : `entry-amount-error-${legKeys[inlineProblemIndex]}`;
  const [error, setError] = useState("");
  const deleteTrigger = useRef<HTMLButtonElement>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const saveAccepted = useRef(false);
  function save() {
    if (!store || saveAccepted.current || closing.current) return;
    setError("");
    if (problem) {
      if (problem.field === "date") dateInput.current?.focus();
      else if (problem.field === "tag") legTags.current[problem.legIndex]?.focusChoice();
      else legAmounts.current[problem.legIndex]?.focus();
      // Focusing another field can synchronously blur an amount and update the draft.
      setShowProblem(true);
      return;
    }
    const mutation = form.buildMutation(entry?.id);
    const submission =
      mutation.type === "edit"
        ? store.submitUpdateEntry(mutation.id, mutation.patch)
        : store.submitAddEntry(mutation.payload);
    if (submission.accepted) {
      saveAccepted.current = true;
      requestClose();
    }
    else setError(submission.error ?? "Could not save this entry.");
  }
  const fields = (
    <>
      <div
        className={desktopDialog ? undefined : "entry-drag-area"}
        onPointerDown={(event) => {
          if (desktopDialog || (event.target as Element).closest("button")) return;
          if (entry) {
            editStart(event);
          } else {
            stopOpening();
            swipe.current?.start(event as unknown as PointerEvent);
          }
        }}
        onPointerMove={entry ? editMove : (event) =>
          swipe.current?.move(event as unknown as PointerEvent)
        }
        onPointerUp={entry ? (event) => editEnd(event) : (event) =>
          swipe.current?.release(event as unknown as PointerEvent)
        }
        onPointerCancel={entry ? (event) => editEnd(event, true) : (event) =>
          swipe.current?.cancel(event as unknown as PointerEvent)
        }
        onLostPointerCapture={entry ? (event) => editEnd(event, true) : (event) =>
          swipe.current?.cancel(event as unknown as PointerEvent)
        }
      >
        {!desktopDialog && (
          <div
            className="entry-drag-handle"
            aria-label={entry ? "Drag to resize or dismiss" : "Drag to dismiss"}
          >
            <span />
          </div>
        )}
        <div className="form-sheet-header">
          <button type="button" onClick={(event) => {
            interaction.current = event.detail > 0 ? "pointer" : "keyboard";
            requestClose();
          }}>
            Cancel
          </button>
          {preview ? (
            <h2>{form.title}</h2>
          ) : (
            <SheetTitle aria-label={entry ? "Edit entry" : "Add entry"}>
              {form.title}
            </SheetTitle>
          )}
          <button
            type="button"
            onClick={(event) => {
              interaction.current = event.detail > 0 ? "pointer" : "keyboard";
              save();
            }}
            disabled={!!problem}
            aria-describedby={problem ? problemId : undefined}
          >
            Save
          </button>
        </div>
      </div>
      {!preview && (
        <SheetDescription className="form-sheet-description">
          Record a transaction.
        </SheetDescription>
      )}
      <div className="form-sheet-body">
        <div className="form-sheet-help">
          <HelpButton context="Entry" />
        </div>
        {error && (
          <p className="form-admission-error" role="alert">
            {error}
          </p>
        )}
        {problem && inlineProblemIndex < 0 && (
          <p
            key={String(showProblem)}
            id="entry-save-reason"
            className="form-save-reason"
            role={showProblem ? "alert" : undefined}
          >
            {problem.reason}
          </p>
        )}
        <div className="entry-sheet-grid">
          <div className="entry-sheet-primary">
            <fieldset className="direction-segments">
              <legend>Direction</legend>
              {(
                [
                  ["O", "Outgoing"],
                  ["I", "Incoming"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={direction === value}
                  onClick={() => {
                    if (direction !== value) {
                      setLegKeys([nextLegKey.current++]);
                      rail.current?.scrollTo({ left: 0, behavior: "instant" });
                    }
                    update(() => form.setDirection(value));
                  }}
                >
                  {label}
                </button>
              ))}
            </fieldset>
            <div
              className={`leg-rail ${splitStyles.rail} ${multipleLegs ? splitStyles.multiple : ""}`}
              ref={rail}
              aria-label="Entry legs"
              onFocus={(event) => {
                if (multipleLegs && event.target instanceof HTMLElement) {
                  event.target
                    .closest(".leg-panel")
                    ?.scrollIntoView({ block: "nearest", inline: "start" });
                }
              }}
            >
              {form.split.legs.map((leg, index) => {
                const amountPreview = form.previewAmount(index);
                return (
                <section
                  className={`leg-panel ${splitStyles.panel}`}
                  key={legKeys[index]}
                  aria-label={`Leg ${index + 1}`}
                >
                  {multipleLegs && (
                    <div className={splitStyles.legHeading}>
                      Leg {index + 1} of {form.split.legs.length}
                    </div>
                  )}
                  <div className="amount-value">
                    <span aria-hidden="true">
                      {store?.config.currency ?? "\u20b1"}
                    </span>
                    <input
                      ref={(element) => {
                        legAmounts.current[index] = element;
                      }}
                      inputMode="decimal"
                      autoFocus={keyboard && index === 0}
                      aria-label={
                        leg.remainder ? "Transaction total" : index === 0 ? "Amount" : `Split amount ${index + 1}`
                      }
                      value={leg.amount}
                      placeholder="0.00"
                      aria-describedby={
                        leg.error
                          ? `entry-amount-error-${legKeys[index]}`
                          : undefined
                      }
                      onChange={(event) =>
                        update(() =>
                          form.updateLeg(index, {
                            amount: entryAmount.sanitize(event.target.value),
                            error: undefined,
                          }),
                        )
                      }
                      onPointerDown={(event) => {
                        if (event.pointerType === "touch" && activeAmount === index) prepareForAmount();
                      }}
                      onFocus={() => {
                        setActiveAmount(index);
                        prepareForAmount();
                      }}
                      onBlur={(event) => {
                        setActiveAmount(null);
                        const { amount, error } = entryAmount.resolve(
                          event.currentTarget.value,
                        );
                        update(() =>
                          form.updateLeg(index, {
                            ...(amount !== null && { amount }),
                            error: error ?? undefined,
                          }),
                        );
                      }}
                    />
                    {leg.error && (
                      <p
                        key={String(showProblem && index === inlineProblemIndex)}
                        id={`entry-amount-error-${legKeys[index]}`}
                        className={splitStyles.legError}
                        role={showProblem && index === inlineProblemIndex ? "alert" : undefined}
                      >
                        {leg.error}
                      </p>
                    )}
                  </div>
                  {amountPreview !== undefined && (
                    <output className="entry-amount-preview">= {amountPreview.toLocaleString()}</output>
                  )}
                  {canToggleRemainder(index) && (
                    <button type="button" className="entry-remainder-toggle" aria-pressed={!!leg.remainder}
                      onPointerDown={(event) => {
                        if (activeAmount === index) event.preventDefault();
                      }}
                      onClick={() => toggleRemainder(index)}
                    >
                      Remainder
                    </button>
                  )}
                  {entry && leg.remainder && form.originalSplitLegs.length > 0 && (
                    <fieldset className="entry-remainder-links">
                      <legend>Linked split legs</legend>
                      {form.originalSplitLegs.map((item) => (
                        <label key={item.id}>
                          <input type="checkbox" checked={leg.remainder?.linkedIds?.includes(item.id) ?? false}
                            onChange={(event) => {
                              const selected = leg.remainder?.linkedIds ?? [];
                              const linkedIds = event.target.checked ? [...selected, item.id] : selected.filter((id) => id !== item.id);
                              update(() => form.updateLeg(index, { remainder: { linkedIds } }));
                            }}
                          />
                          {item.tag} · {item.amount.toLocaleString()}
                        </label>
                      ))}
                    </fieldset>
                  )}
                  <TagPicker
                    ref={(picker) => {
                      legTags.current[index] = picker;
                    }}
                    label={index === 0 ? "Tag" : `Split tag ${index + 1}`}
                    direction={direction}
                    categories={categories.current}
                    tag={leg.tag}
                    onChange={(tag) =>
                      update(() => form.updateLeg(index, { tag }))
                    }
                  />
                  {multipleLegs && (
                    <button
                      className={splitStyles.remove}
                      aria-label={`Remove split ${index + 1}`}
                      type="button"
                      onClick={(event) => {
                        if (event.detail > 0)
                          animateRemovedLeg(event.currentTarget);
                        setLegKeys(
                          legKeys.filter((_, legIndex) => legIndex !== index),
                        );
                        update(() => form.removeLeg(index));
                        focusLeg(Math.min(index, form.split.legs.length - 1));
                      }}
                    >
                      Remove
                    </button>
                  )}
                </section>
                );
              })}
            </div>
            {!entry && (
              <div className={splitStyles.actions}>
                {multipleLegs && (
                  <span className={splitStyles.count}>
                    {form.split.legs.length} legs
                  </span>
                )}
                <button
                  className={splitStyles.add}
                  aria-label="Add split"
                  type="button"
                  onPointerDown={(event) => {
                    if (keyboardOpen && activeAmount !== null) event.preventDefault();
                  }}
                  onClick={(event) => {
                    const next = form.split.legs.length - (form.split.legs.at(-1)?.remainder ? 1 : 0);
                    const keys = [...legKeys];
                    keys.splice(next, 0, nextLegKey.current++);
                    const insertLeg = () => {
                      setLegKeys(keys);
                      update(() => form.addLeg());
                    };
                    if (keyboardOpen && activeAmount !== null) {
                      flushSync(insertLeg);
                      legAmounts.current[next]?.focus();
                    } else insertLeg();
                    focusLeg(next, event.detail > 0);
                  }}
                >
                  <Icon glyph={Plus} size="inline" />
                  <span>{multipleLegs ? "Add leg" : "Split entry"}</span>
                </button>
              </div>
            )}
          </div>
          <div className="entry-details">
            <label>
              <span>Description</span>
              <input
                placeholder={
                  direction === "I"
                    ? "e.g. weekly allowance"
                    : "e.g. lunch at canteen"
                }
                value={description}
                onChange={(event) =>
                  update(() => {
                    form.description = event.target.value;
                  })
                }
              />
            </label>
            <label
              onClick={(event) => {
                const input = dateInput.current;
                if (
                  !input ||
                  event.detail === 0 ||
                  (event.target === input &&
                    typeof input.showPicker !== "function")
                )
                  return;
                event.preventDefault();
                input.focus();
                if (typeof input.showPicker === "function") input.showPicker();
                else input.click();
              }}
            >
              <span>Date</span>
              <input
                ref={dateInput}
                type="date"
                value={date}
                onChange={(event) =>
                  update(() => {
                    form.date = event.target.value;
                  })
                }
              />
            </label>
          </div>
        </div>
        {entry && (
          <div className="form-delete-wrap">
            <button
              ref={deleteTrigger}
              className="form-delete"
              aria-haspopup="dialog"
              aria-expanded={confirmDelete}
              onClick={() => {
                setDeleteError("");
                setConfirmDelete(true);
              }}
              type="button"
              onFocus={(event) => {
                if (desktopDialog) return;
                setSnap("expanded");
                const target = event.currentTarget;
                requestAnimationFrame(() =>
                  target.scrollIntoView({ block: "nearest" }),
                );
              }}
            >
              Delete entry
            </button>
          </div>
        )}
      </div>
    </>
  );
  if (preview) return fields;

  const formDialog = (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open && !confirmDelete) requestClose();
      }}
    >
      <SheetPortal>
        <SheetOverlay
          ref={backdrop}
          className="overlay overlay--sheet"
          data-confirming-delete={confirmDelete || undefined}
          data-edit-entry-motion={editMotion ? "" : undefined}
        />
        <SheetPanel
          ref={sheet}
          data-entry-motion={addOrigin?.source}
          data-edit-entry-motion={editMotion ? "" : undefined}
          onPointerDownCapture={() => { interaction.current = 'pointer'; }}
          onKeyDownCapture={(event) => {
            interaction.current = "keyboard";
            if (closing.current) {
              event.preventDefault();
              event.stopPropagation();
              finishClose();
            }
          }}
          className={`${desktopDialog ? "modal-dialog" : "sheet-surface"} entry-sheet entry-form-sheet ${entry && !desktopDialog ? `entry-edit ${snap}` : ""}`}
          style={amountKeyboard ? { bottom: amountKeyboard.bottom, maxHeight: amountKeyboard.height } : undefined}
          data-amount-keyboard={keyboardOpen || undefined}
          data-confirming-delete={confirmDelete || undefined}
          onCloseAutoFocus={(event) => event.preventDefault()}
          onPointerDownOutside={() => { interaction.current = "pointer"; }}
          onEscapeKeyDown={(event) => {
            guardEscape(event);
            interaction.current = "keyboard";
            // Focus can reach the confirmation before Radix activates its Escape listener.
            if (confirmDelete && !event.defaultPrevented) {
              event.preventDefault();
              setConfirmDelete(false);
            }
          }}
          onOpenAutoFocus={(event) => { startOpeningMotion(); if (addOrigin?.touch || addOrigin?.source === "pull") { event.preventDefault(); sheet.current?.focus(); } }}
          onKeyDown={(event) => {
            if (
              !confirmDelete &&
              (event.ctrlKey || event.metaKey) &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing &&
              event.key === "Enter"
            ) {
              event.preventDefault();
              save();
            }
          }}
        >
          {fields}
          {keyboardOpen && activeAmount !== null && (
            <AmountSymbolStrip
              key={legKeys[activeAmount]}
              insert={insertAmountSymbol}
              total={!!form.split.legs[activeAmount].remainder}
            />
          )}
        </SheetPanel>
      </SheetPortal>
    </Sheet>
  );
  if (!entry) return formDialog;

  return (
    <>
      {formDialog}
      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent
          className={`overlay-content--nested entry-delete-confirmation ${desktopDialog ? "modal-dialog" : `settings entry-sheet ${snap}`}`}
          overlayClassName="overlay--nested"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            deleteTrigger.current?.focus();
          }}
          onEscapeKeyDown={guardEscape}
          onKeyDown={(event) => {
            if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
              event.preventDefault();
            }
          }}
        >
          <div className="delete-confirm-header">
            <AlertDialogTitle>Delete entry</AlertDialogTitle>
          </div>
          <div className="delete-confirm-body">
            <AlertDialogDescription>Delete this entry?</AlertDialogDescription>
            {deleteError && <p role="alert">{deleteError}</p>}
          </div>
          <div className="delete-confirm-actions">
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                // Dismiss only after the workflow accepts local admission.
                event.preventDefault();
                const result = store?.submitDeleteEntry(entry.id);
                if (result?.accepted) close();
                else setDeleteError(result?.error ?? "Could not delete this entry.");
              }}
            >
              Delete
            </AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
