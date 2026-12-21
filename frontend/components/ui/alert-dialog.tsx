"use client";

import type { ComponentProps } from "react";
import * as AlertDialogPrimitive from "@radix-ui/react-alert-dialog";

export const AlertDialog = AlertDialogPrimitive.Root;
export const AlertDialogTrigger = AlertDialogPrimitive.Trigger;
export const AlertDialogTitle = AlertDialogPrimitive.Title;
export const AlertDialogDescription = AlertDialogPrimitive.Description;

// The shadcn/ui Alert Dialog anatomy with Money Sheet's overlay styles.
export function AlertDialogContent({
  overlayClassName = "",
  overlayRef,
  ...props
}: ComponentProps<typeof AlertDialogPrimitive.Content> & {
  overlayClassName?: string;
  overlayRef?: ComponentProps<typeof AlertDialogPrimitive.Overlay>["ref"];
}) {
  return (
    <AlertDialogPrimitive.Portal>
      <AlertDialogPrimitive.Overlay
        ref={overlayRef}
        data-slot="alert-dialog-overlay"
        className={`overlay ${overlayClassName}`}
      />
      <AlertDialogPrimitive.Content {...props} data-slot="alert-dialog-content" />
    </AlertDialogPrimitive.Portal>
  );
}

export function AlertDialogCancel(props: ComponentProps<typeof AlertDialogPrimitive.Cancel>) {
  return <AlertDialogPrimitive.Cancel {...props} data-slot="alert-dialog-cancel" />;
}

export function AlertDialogAction(props: ComponentProps<typeof AlertDialogPrimitive.Action>) {
  return <AlertDialogPrimitive.Action {...props} data-slot="alert-dialog-action" />;
}
