"use client";

import { AlertCircle, ChevronDown, Inbox, Loader2, X, type LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";

export const inputClass =
  "block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 disabled:bg-slate-50 disabled:text-slate-500";

type Variant = "primary" | "secondary" | "danger" | "ghost";

const variants: Record<Variant, string> = {
  primary:
    "bg-indigo-600 text-white border border-indigo-700 shadow-sm shadow-indigo-900/20 hover:bg-indigo-700",
  secondary: "bg-white text-slate-800 border border-slate-300 shadow-sm hover:bg-slate-50 hover:border-slate-400",
  danger: "bg-white text-red-700 border border-red-200 hover:bg-red-50",
  ghost: "text-slate-600 hover:bg-slate-100 border border-transparent",
};

export function buttonClass(variant: Variant = "primary", size: "sm" | "md" = "md") {
  return `inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-60 ${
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

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
      <Loader2 className="size-5 animate-spin text-indigo-700" aria-hidden />
      {label}…
    </div>
  );
}

export function ErrorAlert({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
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
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
      <div className="relative flex size-20 items-center justify-center" aria-hidden>
        <span className="absolute inset-0 rounded-full border border-slate-200" />
        <span className="absolute inset-2.5 rounded-full border border-indigo-100 bg-indigo-50/60" />
        <span className="relative flex size-11 items-center justify-center rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
          <Icon className="size-5 text-indigo-600" />
        </span>
        <span className="absolute -right-1 top-3 size-2 rounded-full bg-indigo-300" />
        <span className="absolute -left-2 bottom-4 size-1.5 rounded-full bg-slate-300" />
      </div>
      <h3 className="mt-5 text-base font-semibold tracking-tight text-slate-950">{title}</h3>
      {hint && <p className="mt-1 max-w-sm text-sm text-slate-500">{hint}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Chip({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700">
      <Icon className="size-3.5 text-slate-500" aria-hidden />
      {children}
    </span>
  );
}

export function DepartmentPill({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-600/20">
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
      <label htmlFor={htmlFor} className="mb-1 block text-sm font-medium text-slate-700">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} className="mt-1 text-xs text-red-600">
          {error}
        </p>
      ) : (
        hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>
      )}
    </div>
  );
}

const STATUS_STYLES: Record<string, string> = {
  open: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  draft: "bg-amber-50 text-amber-700 ring-amber-600/20",
  closed: "bg-slate-100 text-slate-600 ring-slate-500/20",
  new: "bg-sky-50 text-sky-700 ring-sky-600/20",
  screening: "bg-cyan-50 text-cyan-700 ring-cyan-600/20",
  recruiter_review: "bg-amber-50 text-amber-700 ring-amber-600/20",
  manager_review: "bg-orange-50 text-orange-700 ring-orange-600/20",
  shortlisted: "bg-teal-50 text-teal-700 ring-teal-600/20",
  interview_scheduled: "bg-indigo-50 text-indigo-700 ring-indigo-600/20",
  interview_completed: "bg-blue-50 text-blue-700 ring-blue-600/20",
  offer_pending: "bg-fuchsia-50 text-fuchsia-700 ring-fuchsia-600/20",
  offer_sent: "bg-violet-50 text-violet-700 ring-violet-600/20",
  interview: "bg-indigo-50 text-indigo-700 ring-indigo-600/20",
  offer: "bg-violet-50 text-violet-700 ring-violet-600/20",
  hired: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  rejected: "bg-red-50 text-red-700 ring-red-600/20",
  withdrawn: "bg-slate-100 text-slate-600 ring-slate-500/20",
  received: "bg-sky-50 text-sky-700 ring-sky-600/20",
  in_review: "bg-amber-50 text-amber-700 ring-amber-600/20",
  not_selected: "bg-slate-100 text-slate-700 ring-slate-500/20",
};

const STATUS_DOTS: Record<string, string> = {
  open: "bg-emerald-500",
  draft: "bg-amber-500",
  closed: "bg-slate-400",
  new: "bg-sky-500",
  screening: "bg-cyan-500",
  recruiter_review: "bg-amber-500",
  manager_review: "bg-orange-500",
  shortlisted: "bg-teal-500",
  interview_scheduled: "bg-indigo-500",
  interview_completed: "bg-blue-500",
  offer_pending: "bg-fuchsia-500",
  offer_sent: "bg-violet-500",
  interview: "bg-indigo-500",
  offer: "bg-violet-500",
  hired: "bg-emerald-500",
  rejected: "bg-red-500",
  withdrawn: "bg-slate-400",
  received: "bg-sky-500",
  in_review: "bg-amber-500",
  not_selected: "bg-slate-500",
};

export function Badge({ value, label }: { value: string; label: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
        STATUS_STYLES[value] ?? STATUS_STYLES.closed
      }`}
    >
      <span className={`size-1.5 rounded-full ${STATUS_DOTS[value] ?? STATUS_DOTS.closed}`} aria-hidden />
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
  return (
    <div className="relative inline-flex items-center">
      <span
        className={`pointer-events-none absolute left-2.5 size-1.5 rounded-full ${STATUS_DOTS[value] ?? STATUS_DOTS.closed}`}
        aria-hidden
      />
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        aria-label={ariaLabel}
        className={`cursor-pointer appearance-none rounded-full py-1 pl-6 pr-7 text-xs font-medium ring-1 ring-inset transition-shadow hover:shadow-sm focus:outline-none focus-visible:ring-2 disabled:cursor-wait disabled:opacity-60 ${
          STATUS_STYLES[value] ?? STATUS_STYLES.closed
        }`}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} className="bg-white text-slate-900">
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
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} aria-hidden />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`relative flex max-h-[92vh] w-full flex-col rounded-t-2xl border border-slate-200 bg-white shadow-xl focus:outline-none sm:rounded-2xl ${
          extraWide ? "sm:max-w-6xl" : wide ? "sm:max-w-2xl" : "sm:max-w-md"
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 id={titleId} className="text-base font-semibold text-slate-900">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100"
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
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} aria-hidden />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="relative flex h-full w-full max-w-xl flex-col border-l border-slate-200 bg-white shadow-2xl focus:outline-none"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <h2 id={titleId} className="truncate text-base font-semibold text-slate-900">
              {title}
            </h2>
            {subtitle && <p className="truncate text-xs text-slate-500">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}
