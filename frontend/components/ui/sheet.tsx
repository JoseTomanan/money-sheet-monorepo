"use client";

import type { ComponentProps, Ref } from "react";
import { Drawer } from "vaul";
import "./sheet.css";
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

// Each feature controls motion by input modality, including interrupted exits.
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

// A bottom sheet on mobile and a centered dialog on desktop.
export function SheetContent({
  animateOpen,
  overlayRef,
  className = "",
  ...props
}: ComponentProps<typeof SheetPanel> & {
  animateOpen?: boolean;
  overlayRef?: Ref<HTMLDivElement>;
}) {
  const desktop = useDesktopLayout();
  return (
    <SheetPortal>
      <SheetOverlay
        ref={overlayRef}
        data-slot="sheet-overlay"
        data-sheet-opening={animateOpen || undefined}
        className="overlay overlay--sheet"
      />
      <SheetPanel
        {...props}
        data-slot="sheet-content"
        data-sheet-opening={animateOpen || undefined}
        className={`${desktop ? "modal-dialog" : "sheet-surface"} ${className}`}
      />
    </SheetPortal>
  );
}
