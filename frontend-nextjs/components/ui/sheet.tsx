"use client";

import type { ComponentProps } from "react";
import * as Dialog from "@radix-ui/react-dialog";

export const Sheet = Dialog.Root;
export const SheetClose = Dialog.Close;
export const SheetTitle = Dialog.Title;
export const SheetDescription = Dialog.Description;

// The bottom variant of shadcn/ui Sheet, styled with Money Sheet's overlay tokens.
export function SheetContent({
  className = "",
  ...props
}: ComponentProps<typeof Dialog.Content>) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay
        data-slot="sheet-overlay"
        className="overlay overlay--sheet"
      />
      <Dialog.Content
        {...props}
        data-slot="sheet-content"
        className={`sheet-surface ${className}`}
      />
    </Dialog.Portal>
  );
}
