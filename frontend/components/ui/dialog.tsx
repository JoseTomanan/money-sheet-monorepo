"use client";

import * as Dialog from "@radix-ui/react-dialog";
import type { ComponentProps } from "react";
import { X } from "lucide-react";
import { Icon } from "./icon";
import "./dialog.css";

export { Root, Title, Description, Close } from "@radix-ui/react-dialog";

export function Header({ title, closeLabel, className = "" }: {
  title: string;
  closeLabel: string;
  className?: string;
}) {
  return (
    <div className={`dialog-heading ${className}`}>
      <Dialog.Title>{title}</Dialog.Title>
      <Dialog.Close type="button" className="dialog-close" aria-label={closeLabel}>
        <Icon glyph={X} />
      </Dialog.Close>
    </div>
  );
}

// Keep motion attributes and refs on the actual Radix nodes.
type OverlayProps = ComponentProps<typeof Dialog.Overlay> & {
  [attribute: `data-${string}`]: unknown;
};

export function Content({
  overlay: { className: overlayClassName = "", ...overlay } = {},
  className = "",
  ...props
}: ComponentProps<typeof Dialog.Content> & { overlay?: OverlayProps }) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay {...overlay} className={`overlay ${overlayClassName}`} />
      <Dialog.Content {...props} className={`dialog-surface floating-dialog ${className}`} />
    </Dialog.Portal>
  );
}
