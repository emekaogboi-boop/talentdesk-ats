import type { Metadata } from "next";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import { Hero } from "@/components/hero";
import { PortalApp } from "@/components/portal/portal-app";
import { SiteHeader } from "@/components/site-header";
import { Spinner } from "@/components/ui";
import { CANDIDATE_COOKIE, readCandidateToken } from "@/lib/candidate-session";
import { isDemoModeActive } from "@/lib/config";
import { getStore } from "@/lib/store";

export const metadata: Metadata = { title: "Candidate Portal · TalentDesk" };

async function Portal() {
  // Sessions expire and the demo login only exists on the in-memory store, so wait for a real request.
  await connection();
  const store = getStore();
  const token = (await cookies()).get(CANDIDATE_COOKIE)?.value;
  const email = token ? readCandidateToken(token) : null;
  const initial = email
    ? {
        profile: await store.getCandidateProfile(email),
        applications: await store.listCandidateApplications(email),
      }
    : null;
  return <PortalApp demoAvailable={isDemoModeActive()} initial={initial} />;
}

export default function PortalPage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <SiteHeader />
      <main className="flex-1">
        <Hero>
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-champagne">Your applications</p>
          <h1 className="mt-3 max-w-3xl font-display text-4xl font-medium tracking-tight text-white sm:text-5xl">Candidate Portal</h1>
          <p className="mt-3 max-w-xl text-sm text-white/75">
            Follow your applications, see what happens next, and manage how we contact you.
          </p>
        </Hero>
        <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
          <Suspense fallback={<Spinner label="Loading portal" />}>
            <Portal />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
