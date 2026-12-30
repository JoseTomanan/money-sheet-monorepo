"use client";

import { prefetchOnIntent } from "../lib/prefetch";
import Link from "next/link";
import { useState, type ComponentProps } from "react";

export function IntentLink(props: ComponentProps<typeof Link>) {
  const [ready, setReady] = useState(false);
  return (
    <Link
      {...props}
      prefetch={ready ? null : false}
      {...prefetchOnIntent(() => setReady(true))}
    />
  );
}
