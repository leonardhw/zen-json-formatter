import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "./icons";

export interface ToastMessage {
  kind: "success" | "error";
  message: string;
  detail?: string;
}

const TOAST_MS = 2500;

export function useToast() {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const show = useCallback((next: ToastMessage) => {
    setToast(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(null), TOAST_MS);
  }, []);
  return { toast, show };
}

/** Copies text and reports it in a toast. */
export function useCopy(show: (toast: ToastMessage) => void) {
  return useCallback(async (text: string, message: string, detail?: string) => {
    try {
      await navigator.clipboard.writeText(text);
      show({ kind: "success", message, detail });
    } catch {
      show({ kind: "error", message: "Copy failed", detail: "The browser blocked clipboard access." });
    }
  }, [show]);
}

export function Toast({ toast }: { toast: ToastMessage | null }) {
  return (
    <div className="toast-region" role="status" aria-live="polite">
      {toast ? (
        <div className="toast" data-kind={toast.kind}>
          <Icon name={toast.kind === "success" ? "check" : "alert"} />
          <span className="toast__message">{toast.message}</span>
          {toast.detail ? <code className="toast__detail">{toast.detail}</code> : null}
        </div>
      ) : null}
    </div>
  );
}
