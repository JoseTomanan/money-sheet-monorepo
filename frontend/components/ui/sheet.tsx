"use client";

import type { ComponentProps, Ref } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import "./sheet.css";
import { useDesktopLayout } from "../../lib/use-desktop-layout";

export const Sheet = Dialog.Root;
export const SheetClose = Dialog.Close;
export const SheetTitle = Dialog.Title;
export const SheetDescription = Dialog.Description;

// A bottom sheet on mobile and a centered dialog on desktop.
export function SheetContent({
  animateOpen,
  overlayRef,
  className = "",
  ...props
}: ComponentProps<typeof Dialog.Content> & {
  animateOpen?: boolean;
  overlayRef?: Ref<HTMLDivElement>;
}) {
  const desktop = useDesktopLayout();
  return (
    <Dialog.Portal>
      <Dialog.Overlay
        ref={overlayRef}
        data-slot="sheet-overlay"
        data-sheet-opening={animateOpen || undefined}
        className="overlay overlay--sheet"
      />
      <Dialog.Content
        {...props}
        data-slot="sheet-content"
        data-sheet-opening={animateOpen || undefined}
        className={`${desktop ? "modal-dialog" : "sheet-surface"} ${className}`}
      />
    </Dialog.Portal>
  );
}
