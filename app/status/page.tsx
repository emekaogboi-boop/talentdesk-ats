import type { Metadata } from "next";
import { Hero } from "@/components/hero";
import { SiteHeader } from "@/components/site-header";
import { StatusLookup } from "@/components/status-lookup";

export const metadata: Metadata = {
  title: "Check your application status · TalentDesk",
};

export default function StatusPage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <SiteHeader />
      <main className="flex-1">
        <Hero>
          <h1 className="max-w-3xl text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            Check your application status
          </h1>
          <p className="mt-3 max-w-xl text-sm text-slate-300">
            Enter the email you applied with to see where each of your applications stands.
          </p>
        </Hero>
        <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6">
          <StatusLookup />
        </div>
      </main>
    </div>
  );
}
