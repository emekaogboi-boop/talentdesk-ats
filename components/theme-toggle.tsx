"use client";

import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { useSyncExternalStore } from "react";
import {
  parseThemePreference,
  THEME_PREFERENCES,
  THEME_STORAGE_KEY,
  type ThemePreference,
} from "@/lib/theme";

const OPTIONS: Record<ThemePreference, { label: string; icon: LucideIcon }> = {
  light: { label: "Light theme", icon: Sun },
  system: { label: "System theme", icon: Monitor },
  dark: { label: "Midnight theme", icon: Moon },
};

const CHANGE_EVENT = "talentdesk-theme-change";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

function readPreference(): ThemePreference {
  try {
    return parseThemePreference(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return "system";
  }
}

function applyPreference(next: ThemePreference) {
  const root = document.documentElement;
  if (next === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", next);
  try {
    if (next === "system") window.localStorage.removeItem(THEME_STORAGE_KEY);
    else window.localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // Storage can be blocked; the choice still applies for this page view.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function ThemeToggle({ className = "" }: { className?: string }) {
  const preference = useSyncExternalStore(subscribe, readPreference, () => "system" as ThemePreference);

  return (
    <div
      role="radiogroup"
      aria-label="Colour theme"
      className={`inline-flex items-center rounded-full border border-line bg-surface p-0.5 ${className}`}
    >
      {THEME_PREFERENCES.map((value) => {
        const { label, icon: Icon } = OPTIONS[value];
        const selected = preference === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={label}
            title={label}
            onClick={() => applyPreference(value)}
            className={`flex size-10 sm:size-8 items-center justify-center rounded-full transition-colors ${
              selected ? "bg-strong text-on-strong" : "text-muted hover:text-ink"
            }`}
          >
            <Icon className="size-3.5" aria-hidden />
          </button>
        );
      })}
    </div>
  );
}
