import { BookOpen, Briefcase, Lock, Search, UserRound } from "lucide-react";
import Link from "next/link";
import { ThemeToggle } from "./theme-toggle";

const NAV_LINK =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-ink transition-colors hover:bg-alt sm:px-3";

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-display text-xl font-semibold tracking-tight ${className}`}>
      <svg className="size-8 rounded-lg ring-1 ring-current/15" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">
        <rect width="40" height="40" rx="10" fill="#0b1f3f"/>
        <path fill="#faf7f0" d="M6 8h22l-4 6h-5v18h-6V14H6z"/>
        <path fill="#e7bb61" d="M22 26a6 6 0 0 0 5-9l4-5a12 12 0 0 1-9 20z"/>
      </svg>
      TalentDesk
    </span>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas/90 backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
        <Link href="/" aria-label="TalentDesk home" className="text-ink">
          <Wordmark />
        </Link>
        <nav aria-label="Primary" className="flex items-center gap-0.5 sm:gap-1.5">
          <Link href="/#roles" aria-label="Open roles" className={`${NAV_LINK} max-sm:hidden`}>
            <Briefcase className="size-3.5" aria-hidden />
            <span>Open roles</span>
          </Link>
          <Link href="/journal" aria-label="Journal" className={NAV_LINK}>
            <BookOpen className="size-3.5" aria-hidden />
            <span className="sr-only sm:not-sr-only">Journal</span>
          </Link>
          <Link href="/portal" aria-label="Candidate Portal" className={NAV_LINK}>
            <UserRound className="size-3.5" aria-hidden />
            <span className="sr-only sm:not-sr-only">Candidate Portal</span>
          </Link>
          <Link href="/status" aria-label="Check status" className={`${NAV_LINK} max-sm:hidden`}>
            <Search className="size-3.5" aria-hidden />
            <span>Check status</span>
          </Link>
          <Link
            href="/login"
            aria-label="Staff Login"
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-2 py-1.5 text-sm font-medium text-ink shadow-card transition-colors hover:bg-alt sm:px-3"
          >
            <Lock className="size-3.5" aria-hidden />
            <span className="sr-only sm:not-sr-only">Staff Login</span>
          </Link>
          <ThemeToggle className="ml-1" />
        </nav>
      </div>
    </header>
  );
}
