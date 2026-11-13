"use client";

import * as React from "react";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { cn } from "@/lib/utils/cn";

/**
 * Lightweight, dependency-free toast system (docs/OPEN_QUESTIONS.md #41a).
 *
 * Until this existed, every success/error in the app rendered in place
 * (`ErrorState`, an inline form banner, a status-driven UI change) — that
 * remains the right pattern for anything tied to a specific form or list.
 * Toasts are for *transient, page-independent* messages — a session that is
 * about to expire, a background action that finished — that have no natural
 * in-page home.
 *
 * Accessibility: the viewport is a live region. Info/success/warning toasts
 * are announced politely; errors use `role="alert"` so assistive tech reads
 * them immediately. Every toast is dismissible; non-persistent ones also
 * auto-dismiss after `durationMs` (default 6s, 0 = stay until dismissed).
 */
export type ToastVariant = "info" | "success" | "warning" | "error";

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastOptions {
  title: string;
  description?: string;
  variant?: ToastVariant;
  /** Auto-dismiss delay in ms. `0` keeps the toast until the user dismisses it. Default 6000. */
  durationMs?: number;
  action?: ToastAction;
  /** Stable id — showing a toast with an id that is already on screen replaces it instead of stacking a duplicate. */
  id?: string;
}

interface ToastItem extends Required<Pick<ToastOptions, "title" | "variant" | "durationMs">> {
  id: string;
  description?: string;
  action?: ToastAction;
}

interface ToastContextValue {
  /** Shows a toast and returns its id (usable with `dismiss`). */
  toast: (options: ToastOptions) => string;
  dismiss: (id: string) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

const DEFAULT_DURATION_MS = 6000;
/** Never stack more than this many at once — the oldest is dropped. */
const MAX_VISIBLE = 4;

const VARIANT_STYLES: Record<ToastVariant, { icon: typeof Info; accent: string }> = {
  info: { icon: Info, accent: "text-ink-muted" },
  success: { icon: CheckCircle2, accent: "text-success" },
  warning: { icon: AlertTriangle, accent: "text-warning" },
  error: { icon: XCircle, accent: "text-error" },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);
  const timers = React.useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const counter = React.useRef(0);

  const dismiss = React.useCallback((id: string) => {
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = React.useCallback(
    (options: ToastOptions) => {
      counter.current += 1;
      const id = options.id ?? `toast_${counter.current}`;
      const item: ToastItem = {
        id,
        title: options.title,
        description: options.description,
        variant: options.variant ?? "info",
        durationMs: options.durationMs ?? DEFAULT_DURATION_MS,
        action: options.action,
      };

      const existingTimer = timers.current.get(id);
      if (existingTimer) {
        clearTimeout(existingTimer);
        timers.current.delete(id);
      }

      setToasts((prev) => {
        const without = prev.filter((t) => t.id !== id);
        return [...without, item].slice(-MAX_VISIBLE);
      });

      if (item.durationMs > 0) {
        timers.current.set(
          id,
          setTimeout(() => dismiss(id), item.durationMs),
        );
      }
      return id;
    },
    [dismiss],
  );

  // Clear any pending auto-dismiss timers on unmount.
  React.useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach((timer) => clearTimeout(timer));
      pending.clear();
    };
  }, []);

  const value = React.useMemo(() => ({ toast, dismiss }), [toast, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-label="Notifications"
        className="pointer-events-none fixed bottom-4 right-4 z-[70] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2"
      >
        {toasts.map((t) => {
          const { icon: Icon, accent } = VARIANT_STYLES[t.variant];
          return (
            <div
              key={t.id}
              role={t.variant === "error" ? "alert" : "status"}
              className="pointer-events-auto flex items-start gap-3 rounded-card border border-border bg-surface p-3 shadow-card"
            >
              <Icon className={cn("mt-0.5 h-5 w-5 shrink-0", accent)} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-ink">{t.title}</p>
                {t.description && <p className="mt-0.5 text-sm text-ink-muted">{t.description}</p>}
                {t.action && (
                  <button
                    type="button"
                    onClick={() => {
                      t.action?.onClick();
                      dismiss(t.id);
                    }}
                    className="mt-2 text-sm font-medium text-brand-red underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-red"
                  >
                    {t.action.label}
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                aria-label="Dismiss notification"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-surface-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-red"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = React.useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within <ToastProvider>");
  return ctx;
}
