import type { Metadata } from "next";
import { JournalBrowser } from "@/components/journal-browser";
import { SiteFooter } from "@/components/careers-sections";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = {
  title: "From the Desk · TalentDesk Journal",
  description: "Dispatches from the TalentDesk team on engineering, hiring, pay, design and how we work.",
};

export default function JournalPage() {


  return (
    <div className="flex min-h-screen w-full flex-col bg-canvas">
      <SiteHeader />
      <main className="w-full flex-1">
        <div className="mx-auto w-full max-w-6xl px-4 pb-6 pt-14 sm:px-6 sm:pt-20">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-brass-text">
            TalentDesk Journal
          </p>
          <h1 className="mt-3 font-display text-5xl font-medium leading-[1.05] tracking-tight text-ink sm:text-6xl">
            From the Desk
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-muted sm:text-lg">
            What happens in a code review? Who sets the salary range? Read the stories behind the decisions we make at work.
          </p>
          <div className="brass-rule mt-10" aria-hidden />
        </div>
        <div className="mx-auto w-full max-w-6xl px-4 pb-20 pt-6 sm:px-6">
          <JournalBrowser />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
