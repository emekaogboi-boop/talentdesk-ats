import type { Metadata } from "next";
import { LoginForm } from "@/components/login-form";
import { isDemoModeActive } from "@/lib/config";
import { getReviewerAccess } from "@/lib/reviewer-access";
import { connection } from "next/server";
import { Suspense } from "react";

export const metadata: Metadata = { title: "Staff login · TalentDesk" };

async function Login() {
  // Demo mode comes from the environment at request time, never from a value frozen at build time.
  await connection();
  return <LoginForm demoAvailable={isDemoModeActive()} reviewerAccess={getReviewerAccess()} />;
}

export default function LoginPage() {
  return (
    <main className="hero-bg flex min-h-screen w-full items-center justify-center px-4 py-10 sm:px-6">
      <Suspense fallback={<LoginForm demoAvailable={false} />}>
        <Login />
      </Suspense>
    </main>
  );
}
