import { Briefcase, Lock, Search, UserRound } from "lucide-react";
import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight text-slate-950">
          <span className="flex size-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
            <Briefcase className="size-4" aria-hidden />
          </span>
          TalentDesk
        </Link>
        <nav className="flex items-center gap-1 sm:gap-2">
          <Link
            href="/portal"
            aria-label="Candidate Portal"
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-indigo-50 px-2 py-1.5 text-sm font-medium text-indigo-700 ring-1 ring-inset ring-indigo-600/20 transition-colors hover:bg-indigo-100 sm:px-3"
          >
            <UserRound className="size-3.5" aria-hidden />
            <span className="sr-only sm:not-sr-only">Candidate Portal</span>
          </Link>
          <Link
            href="/status"
            aria-label="Check status"
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 sm:px-3"
          >
            <Search className="size-3.5" aria-hidden />
            <span className="sr-only sm:not-sr-only">Check status</span>
          </Link>
          <Link
            href="/login"
            aria-label="Staff Login"
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm font-medium text-slate-800 shadow-sm transition-colors hover:bg-slate-50 sm:px-3"
          >
            <Lock className="size-3.5" aria-hidden />
            <span className="sr-only sm:not-sr-only">Staff Login</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}
