import type { ReactNode } from "react";

export function Hero({ children }: { children: ReactNode }) {
  return (
    <div className="hero-bg relative overflow-hidden border-b border-slate-900">
      <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 sm:py-20">{children}</div>
    </div>
  );
}
