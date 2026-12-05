"use client";

import { AlertCircle, ChevronDown, Inbox, Loader2, X, type LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";

export const inputClass =
  "block w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-fog shadow-card focus:border-focus focus:outline-none focus:ring-2 focus:ring-focus/25 disabled:bg-alt disabled:text-muted";

type Variant = "primary" | "secondary" | "danger" | "ghost";

const variants: Record<Variant, string> = {
  primary:
    "bg-cta text-on-cta border border-cta shadow-[inset_0_1px_0_rgb(255_255_255/0.18)] hover:bg-cta-hover hover:border-cta-hover",
  secondary: "bg-surface text-ink border border-line shadow-card hover:bg-alt hover:border-fog",
  danger: "bg-surface text-error border border-error/30 hover:bg-error-bg",
  ghost: "text-muted hover:bg-alt hover:text-ink border border-transparent",
};

export function buttonClass(variant: Variant = "primary", size: "sm" | "md" = "md") {
  return `inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60 ${
    size === "sm" ? "px-2.5 py-1.5 text-xs" : "px-4 py-2 text-sm"
  } ${variants[variant]}`;
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: "sm" | "md";
  loading?: boolean;
}

export function Button({ variant, size, loading, disabled, className = "", children, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || loading}
      className={`${buttonClass(variant, size)} ${className}`}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden />;
}

/** Placeholder rows shown while a list or panel loads. */
export function Spinner({ label = "Loading", rows = 3 }: { label?: string; rows?: number }) {
  return (
    <div role="status" aria-live="polite" className="space-y-3 py-6">
      <p className="font-mono text-[11px] font-medium uppercase tracking-widest text-fog">{label}…</p>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="rounded-xl border border-line bg-surface p-5 shadow-card">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="mt-3 h-5 w-2/3" />
          <Skeleton className="mt-4 h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}

export function ErrorAlert({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-lg border border-error/30 bg-error-bg p-3 text-sm text-error"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p className="flex-1">{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="font-medium underline underline-offset-2">
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  hint,
  action,
  icon: Icon = Inbox,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-line bg-surface px-6 py-16 text-center">
      <div className="relative flex size-16 items-center justify-center" aria-hidden>
        <span className="absolute inset-0 rounded-full border border-line" />
        <span className="absolute inset-2 rotate-45 border border-brass/60" />
        <Icon className="relative size-5 text-brass-text" />
      </div>
      <h3 className="mt-5 font-display text-lg font-medium tracking-tight text-ink">{title}</h3>
      {hint && <p className="mt-1 max-w-sm text-sm text-muted">{hint}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Brass diamond used between metadata items. */
export function Diamond() {
  return (
    <span className="text-[8px] leading-none text-brass" aria-hidden>
      ◆
    </span>
  );
}

export function Chip({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-line bg-alt px-2 py-1 text-xs font-medium text-ink">
      <Icon className="size-3.5 text-muted" aria-hidden />
      {children}
    </span>
  );
}

export function DepartmentPill({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-sm bg-strong px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-widest text-on-strong">
      {children}
    </span>
  );
}

export function Field({
  label,
  error,
  hint,
  children,
  htmlFor,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1 block text-sm font-medium text-ink">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} className="mt-1 text-xs text-error">
          {error}
        </p>
      ) : (
        hint && <p className="mt-1 text-xs text-muted">{hint}</p>
      )}
    </div>
  );
}

type Tone = "success" | "warning" | "error" | "info" | "neutral" | "brass";

const TONE_STYLES: Record<Tone, string> = {
  success: "bg-success-bg text-success ring-success/25",
  warning: "bg-warning-bg text-warning ring-warning/25",
  error: "bg-error-bg text-error ring-error/25",
  info: "bg-info-bg text-info ring-info/25",
  neutral: "bg-alt text-muted ring-line",
  brass: "bg-brass/15 text-brass-text ring-brass/35",
};

const TONE_DOTS: Record<Tone, string> = {
  success: "bg-success",
  warning: "bg-warning",
  error: "bg-error",
  info: "bg-info",
  neutral: "bg-fog",
  brass: "bg-brass",
};

const STATUS_TONES: Record<string, Tone> = {
  open: "success",
  draft: "warning",
  closed: "neutral",
  new: "info",
  screening: "info",
  recruiter_review: "warning",
  manager_review: "warning",
  shortlisted: "info",
  interview_scheduled: "info",
  interview_completed: "info",
  offer_pending: "brass",
  offer_sent: "brass",
  interview: "info",
  offer: "brass",
  hired: "success",
  rejected: "error",
  withdrawn: "neutral",
  received: "info",
  in_review: "warning",
  not_selected: "neutral",
  matched: "success",
  partial: "warning",
  missing: "error",
  unverified: "neutral",
};

function toneFor(value: string): Tone {
  return STATUS_TONES[value] ?? "neutral";
}

export function Badge({ value, label }: { value: string; label: string }) {
  const tone = toneFor(value);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-widest ring-1 ring-inset ${TONE_STYLES[tone]}`}
    >
      <span className={`size-1.5 rounded-full ${TONE_DOTS[tone]}`} aria-hidden />
      {label}
    </span>
  );
}

/** One control that is both the status badge and its picker. */
export function StatusSelect({
  value,
  options,
  disabled,
  onChange,
  ariaLabel,
}: {
  value: string;
  options: { value: string; label: string }[];
  disabled?: boolean;
  onChange: (value: string) => void;
  ariaLabel: string;
}) {
  const tone = toneFor(value);
  return (
    <div className="relative inline-flex items-center">
      <span className={`pointer-events-none absolute left-2.5 size-1.5 rounded-full ${TONE_DOTS[tone]}`} aria-hidden />
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        aria-label={ariaLabel}
        className={`cursor-pointer appearance-none rounded-sm py-1 pl-6 pr-7 font-mono text-[10px] font-medium uppercase tracking-widest ring-1 ring-inset transition-shadow hover:shadow-card focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-wait disabled:opacity-60 ${TONE_STYLES[tone]}`}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} className="bg-surface font-sans text-sm normal-case tracking-normal text-ink">
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 size-3.5 opacity-70" aria-hidden />
    </div>
  );
}

function useDialog(onClose: () => void) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    document.body.style.overflow = "hidden";

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      previouslyFocused?.focus();
    };
  }, []);

  return panelRef;
}

export function Modal({
  title,
  onClose,
  children,
  wide = false,
  extraWide = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  extraWide?: boolean;
}) {
  const titleId = useId();
  const panelRef = useDialog(onClose);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-scrim" onClick={onClose} aria-hidden />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`relative flex max-h-[92vh] w-full flex-col rounded-t-2xl border border-line border-t-brass bg-raised shadow-lift focus:outline-none sm:rounded-xl ${
          extraWide ? "sm:max-w-6xl" : wide ? "sm:max-w-2xl" : "sm:max-w-md"
        }`}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 id={titleId} className="font-display text-lg font-medium text-ink">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-md p-1 text-muted hover:bg-alt hover:text-ink"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

/** Right-hand slide-over panel, used for the candidate drawer. */
export function Drawer({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const titleId = useId();
  const panelRef = useDialog(onClose);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-scrim" onClick={onClose} aria-hidden />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="relative flex h-full w-full max-w-xl flex-col border-l border-line bg-canvas shadow-lift focus:outline-none"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line bg-surface px-5 py-4">
          <div className="min-w-0">
            <h2 id={titleId} className="truncate font-display text-xl font-medium text-ink">
              {title}
            </h2>
            {subtitle && <p className="truncate font-mono text-[11px] uppercase tracking-widest text-muted">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="rounded-md p-1 text-muted hover:bg-alt hover:text-ink"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}
