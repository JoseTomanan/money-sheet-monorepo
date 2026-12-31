"use client";

import * as Dialog from "@radix-ui/react-dialog";
import type { ComponentProps } from "react";

export { Root, Title, Description, Close } from "@radix-ui/react-dialog";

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
