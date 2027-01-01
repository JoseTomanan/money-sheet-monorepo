"use client";

import { useMemo, useState } from "react";
import { CircleAlert, X } from "lucide-react";
import { userMessage } from "../../lib/adapter-real";
import type { FinancialEnvironment } from "../../lib/financialWorkflow";
import { Icon } from "./icon";
import { useNoticeFocus } from "./use-notice-focus";
import "./toast.css";

type Toast = FinancialEnvironment["toast"];
type Notice = {
  message: string;
  action: Parameters<Toast["show"]>[1];
  heading?: string;
};

function formatMessage(message: unknown) {
  if (typeof message === "string") return message;
  if (message instanceof Error) return message.message;
  return userMessage(message);
}

export function useToast() {
  const [notice, setNotice] = useState<Notice | null>(null);
  const toast = useMemo<Toast>(() => ({
    show(message, action, _variant, presentation) {
      setNotice({ message: formatMessage(message), action, heading: presentation?.heading });
    },
    dismiss: () => setNotice(null),
  }), []);
  return { toast, notice };
}

export function ToastNotice({ notice, dismiss }: { notice: Notice | null; dismiss: () => void }) {
  const focus = useNoticeFocus();
  if (!notice) return null;
  return (
    <div className="toast" role="alert" {...focus}>
      <span className="toast-icon"><Icon glyph={CircleAlert} size="prominent" /></span>
      <div className="toast-body">
        {notice.heading && <strong>{notice.heading}</strong>}
        <p>{notice.message}</p>
        {notice.action && (
          <button className="toast-action" type="button" onClick={notice.action.run}>
            {notice.action.label}
          </button>
        )}
      </div>
      <button className="toast-dismiss" type="button" onClick={dismiss} aria-label="Dismiss error">
        <Icon glyph={X} />
      </button>
    </div>
  );
}
