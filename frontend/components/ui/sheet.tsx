"use client";

import { useRef, useState, type ComponentProps, type Ref } from "react";
import { Drawer } from "vaul";
import "./sheet.css";
import { captureSheetExit } from "../../lib/sheet-exit";
import { useDesktopLayout } from "../../lib/use-desktop-layout";

// Entry owns its pull gesture, two edit heights and visual viewport adjustments.
// Keep dragging opt-in so scrolling a form never dismisses a draft.
export function Sheet(props: ComponentProps<typeof Drawer.Root>) {
  return (
    <Drawer.Root
      autoFocus
      handleOnly
      repositionInputs={false}
      noBodyStyles
      {...props}
    />
  );
}

export const SheetClose = Drawer.Close;
export const SheetTitle = Drawer.Title;
export const SheetDescription = Drawer.Description;
export const SheetTrigger = Drawer.Trigger;
export const SheetPortal = Drawer.Portal;

// Opt out of Vaul's injected motion and touch-action rules for these surfaces.
export function SheetOverlay(props: ComponentProps<typeof Drawer.Overlay>) {
  return <Drawer.Overlay {...props} data-vaul-overlay={undefined} data-vaul-animate={undefined} />;
}

export function SheetPanel({ className = "", ...props }: ComponentProps<typeof Drawer.Content>) {
  return (
    <Drawer.Content
      {...props}
      className={`dialog-surface ${className}`}
      data-vaul-drawer={undefined}
      data-vaul-animate={undefined}
    />
  );
}

// Controlled sheets keep focus until both transitions finish. Release any
// inline drag styles so the CSS exit can take over from the current position.
export function startSheetExit(panel: HTMLElement, overlay: HTMLElement) {
  panel.style.transition = "";
  panel.style.transform = "";
  panel.style.opacity = "";
  overlay.style.transition = "";
  overlay.style.opacity = "";
  panel.dataset.sheetClosing = "";
  overlay.dataset.sheetClosing = "";
}

// Radix Presence keeps both surfaces mounted until the exit keyframes finish.
export function useSheetMotion(pointerOpened: boolean) {
  const [open, setOpen] = useState(true);
  const [animate, setAnimate] = useState(pointerOpened);
  const panel = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const pointer = useRef(pointerOpened);

  function dismiss() {
    if (pointer.current) captureSheetExit(panel.current, overlay.current);
    setAnimate(pointer.current);
    setOpen(false);
  }

  return {
    open,
    dismiss,
    content: {
      ref: panel,
      overlayRef: overlay,
      animate,
      onClickCapture(event) { pointer.current = event.detail > 0; },
      onPointerDownOutside() { pointer.current = true; },
      onEscapeKeyDown() { pointer.current = false; },
    } satisfies SheetContentProps,
  };
}

type SheetContentProps = ComponentProps<typeof SheetPanel> & {
  animateOpen?: boolean;
  animate?: boolean;
  overlayRef?: Ref<HTMLDivElement>;
  overlayClassName?: string;
  placement?: "responsive" | "custom";
  handle?: boolean;
};

// Nested confirmations and the connection gate supply their own placement.
export function SheetContent({
  animateOpen,
  animate,
  overlayRef,
  overlayClassName = "",
  placement = "responsive",
  handle = false,
  className = "",
  children,
  ...props
}: SheetContentProps) {
  const desktop = useDesktopLayout();
  const responsive = placement === "responsive";
  const layout = responsive ? (desktop ? "modal-dialog" : "sheet-surface") : "";
  const alert = props.role === "alertdialog";
  const motion = {
    "data-sheet-opening": animateOpen || undefined,
    "data-sheet-motion": animate || undefined,
  };
  return (
    <SheetPortal>
      <SheetOverlay
        ref={overlayRef}
        data-slot={alert ? "alert-dialog-overlay" : "sheet-overlay"}
        {...motion}
        className={`overlay ${responsive ? "overlay--sheet" : ""} ${overlayClassName}`}
      />
      <SheetPanel
        {...props}
        {...motion}
        data-slot={alert ? "alert-dialog-content" : "sheet-content"}
        className={`${layout} ${className}`}
      >
        {responsive && handle && !desktop && <div className="sheet-handle" aria-hidden="true"><span /></div>}
        {children}
      </SheetPanel>
    </SheetPortal>
  );
}
