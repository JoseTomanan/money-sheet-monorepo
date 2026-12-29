"use client";

import type { ComponentProps } from "react";
import {
  Sheet,
  SheetClose,
  SheetDescription,
  SheetOverlay,
  SheetPanel,
  SheetPortal,
  SheetTitle,
} from "./sheet";

export const AlertDialog = Sheet;
export const AlertDialogTitle = SheetTitle;
export const AlertDialogDescription = SheetDescription;

// Confirmation sheets require an explicit choice or Escape and focus Cancel first.
export function AlertDialogContent({
  overlayClassName = "",
  overlayRef,
  onOpenAutoFocus,
  ...props
}: ComponentProps<typeof SheetPanel> & {
  overlayClassName?: string;
  overlayRef?: ComponentProps<typeof SheetOverlay>["ref"];
}) {
  return (
    <SheetPortal>
      <SheetOverlay
        ref={overlayRef}
        data-slot="alert-dialog-overlay"
        className={`overlay ${overlayClassName}`}
      />
      <SheetPanel
        {...props}
        role="alertdialog"
        data-slot="alert-dialog-content"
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
    </SheetPortal>
  );
}

export function AlertDialogCancel(props: ComponentProps<typeof SheetClose>) {
  return <SheetClose {...props} data-slot="alert-dialog-cancel" />;
}

export function AlertDialogAction(props: ComponentProps<typeof SheetClose>) {
  return <SheetClose {...props} data-slot="alert-dialog-action" />;
}
