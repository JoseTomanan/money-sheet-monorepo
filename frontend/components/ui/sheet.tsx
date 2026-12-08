"use client";

import type { ComponentProps, Ref } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import "./sheet.css";

export const Sheet = Dialog.Root;
export const SheetClose = Dialog.Close;
export const SheetTitle = Dialog.Title;
export const SheetDescription = Dialog.Description;

// The bottom variant of shadcn/ui Sheet, styled with Money Sheet's overlay tokens.
export function SheetContent({
  animateOpen,
  overlayRef,
  className = "",
  ...props
}: ComponentProps<typeof Dialog.Content> & {
  animateOpen?: boolean;
  overlayRef?: Ref<HTMLDivElement>;
}) {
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
        className={`sheet-surface ${className}`}
      />
    </Dialog.Portal>
  );
}
