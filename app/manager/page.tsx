import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ManagerWorkspace } from "@/components/manager/workspace";
import { Spinner } from "@/components/ui";
import { SESSION_COOKIE } from "@/lib/auth";
import { getStore } from "@/lib/store";

export const metadata: Metadata = { title: "Hiring manager · TalentDesk" };

async function SessionGate() {
  // verifySession checks token expiry against the clock, so wait for a real request.
  await connection();
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const user = token ? await getStore().verifySession(token) : null;
  if (!user) redirect("/login");
  if (user.role !== "hiring_manager") redirect("/admin");
  return <ManagerWorkspace managerName={user.name} />;
}

export default function ManagerPage() {
  return (
    <Suspense fallback={
        <div className="mx-auto max-w-3xl p-6">
          <Spinner label="Checking session" />
        </div>
      }>
      <SessionGate />
    </Suspense>
  );
}
