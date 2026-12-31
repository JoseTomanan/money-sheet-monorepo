"use client";

import type { ComponentProps } from "react";
import { guardEscape } from "../../lib/keyboard";
import {
  Sheet,
  SheetClose,
  SheetDescription,
  SheetContent,
  SheetTitle,
} from "./sheet";

export const AlertDialog = Sheet;
export const AlertDialogTitle = SheetTitle;
export const AlertDialogDescription = SheetDescription;

// Focus can enter a nested alert before Radix installs its Escape listener.
// Give that first Escape to the alert even when the parent receives it.
export function guardNestedEscape(event: KeyboardEvent, cancel?: () => void) {
  guardEscape(event);
  if (cancel && !event.defaultPrevented) {
    event.preventDefault();
    cancel();
  }
}

// Confirmation sheets require an explicit choice or Escape and focus Cancel first.
export function AlertDialogContent({
  placement = "custom",
  onOpenAutoFocus,
  onEscapeKeyDown = guardEscape,
  ...props
}: ComponentProps<typeof SheetContent>) {
  return (
    <SheetContent
      {...props}
      placement={placement}
      role="alertdialog"
      onEscapeKeyDown={onEscapeKeyDown}
      onPointerDownOutside={(event) => event.preventDefault()}
      onOpenAutoFocus={(event) => {
        onOpenAutoFocus?.(event);
        if (event.defaultPrevented) return;
        event.preventDefault();
        const panel = event.currentTarget as HTMLElement;
        const cancel = panel.querySelector<HTMLButtonElement>('[data-slot="alert-dialog-cancel"]');
        cancel?.focus({ preventScroll: true });
      }}
    />
  );
}

export function AlertDialogCancel(props: ComponentProps<typeof SheetClose>) {
  return <SheetClose {...props} data-slot="alert-dialog-cancel" />;
}

export function AlertDialogAction(props: ComponentProps<typeof SheetClose>) {
  return <SheetClose {...props} data-slot="alert-dialog-action" />;
}
