import type { Metadata } from "next";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import { Hero } from "@/components/hero";
import { SiteHeader } from "@/components/site-header";
import { StatusLookup } from "@/components/status-lookup";
import { Spinner } from "@/components/ui";
import { CANDIDATE_COOKIE, readCandidateToken } from "@/lib/candidate-session";
import { isDemoModeActive } from "@/lib/config";
import { getStore } from "@/lib/store";

export const metadata: Metadata = {
  title: "Check your application status · TalentDesk",
};

async function Status() {
  // Sessions expire and demo mode comes from the environment, so wait for a real request.
  await connection();
  const token = (await cookies()).get(CANDIDATE_COOKIE)?.value;
  const email = token ? readCandidateToken(token) : null;
  const initial = email ? await getStore().lookupStatus(email) : null;
  return <StatusLookup initial={initial} demoAvailable={isDemoModeActive()} />;
}

export default function StatusPage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <SiteHeader />
      <main className="flex-1">
        <Hero>
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-champagne">Application status</p>
          <h1 className="mt-3 max-w-3xl font-display text-4xl font-medium tracking-tight text-white sm:text-5xl">
            Check your application status
          </h1>
          <p className="mt-3 max-w-xl text-sm text-white/75">
            Verify the email you applied with to see where each of your applications stands.
          </p>
        </Hero>
        <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6">
          <Suspense fallback={<Spinner label="Loading status" />}>
            <Status />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
