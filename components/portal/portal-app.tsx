"use client";

import { LogOut, UserRound, ClipboardList } from "lucide-react";
import { useCallback, useState } from "react";
import { apiFetch, ClientApiError, errorMessage } from "@/lib/client";
import type { CandidateApplication, CandidatePortalData, CandidatePortalResponse, CandidateProfile } from "@/lib/types";
import { Button, ErrorAlert, Spinner } from "../ui";
import { ApplicationTracker } from "./application-tracker";
import { PortalLogin } from "./portal-login";
import { ProfileForm } from "./profile-form";

type Tab = "applications" | "profile";

type Session =
  | { state: "loading" }
  | { state: "signed_out" }
  | { state: "signed_in"; data: CandidatePortalData };

const TABS: { id: Tab; label: string; icon: typeof ClipboardList }[] = [
  { id: "applications", label: "My Applications", icon: ClipboardList },
  { id: "profile", label: "My Profile", icon: UserRound },
];

export function PortalApp({
  demoAvailable,
  initial,
}: {
  demoAvailable: boolean;
  initial: CandidatePortalData | null;
}) {
  const [session, setSession] = useState<Session>(
    initial ? { state: "signed_in", data: initial } : { state: "signed_out" },
  );
  const [tab, setTab] = useState<Tab>("applications");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<CandidatePortalResponse>("/api/portal");
      setSession({ state: "signed_in", data: res.data });
      setError(null);
    } catch (e) {
      setSession({ state: "signed_out" });
      if (!(e instanceof ClientApiError && e.status === 401)) setError(errorMessage(e));
    }
  }, []);

  async function signOut() {
    try {
      await apiFetch("/api/portal/session", { method: "DELETE" });
    } catch (e) {
      setError(errorMessage(e));
      return;
    }
    setTab("applications");
    setSession({ state: "signed_out" });
  }

  function patchData(update: (data: CandidatePortalData) => CandidatePortalData) {
    setSession((current) => (current.state === "signed_in" ? { state: "signed_in", data: update(current.data) } : current));
  }

  if (session.state === "loading") return <Spinner label="Loading your portal" />;

  if (session.state === "signed_out") {
    return (
      <div className="space-y-4">
        {error && <ErrorAlert message={error} />}
        <PortalLogin
          demoAvailable={demoAvailable}
          onSignedIn={async () => {
            setSession({ state: "loading" });
            await load();
          }}
        />
      </div>
    );
  }

  const { profile, applications } = session.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">Signed in as</p>
          <p className="text-sm font-semibold text-slate-900">{profile.full_name || profile.email}</p>
          <p className="text-xs text-slate-500">{profile.email}</p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => void signOut()}>
          <LogOut className="size-3.5" aria-hidden />
          Sign out
        </Button>
      </div>

      {error && <ErrorAlert message={error} />}

      <div role="tablist" aria-label="Portal sections" className="flex gap-1 border-b border-slate-200">
        {TABS.map(({ id, label, icon: Icon }) => {
          const selected = tab === id;
          return (
            <button
              key={id}
              role="tab"
              type="button"
              id={`portal-tab-${id}`}
              aria-selected={selected}
              aria-controls={`portal-panel-${id}`}
              onClick={() => setTab(id)}
              className={`-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-indigo-600 ${
                selected
                  ? "border-indigo-600 text-indigo-700"
                  : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800"
              }`}
            >
              <Icon className="size-4" aria-hidden />
              {label}
              {id === "applications" && (
                <span className="rounded-full bg-slate-100 px-1.5 text-xs text-slate-600">{applications.length}</span>
              )}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id={`portal-panel-${tab}`} aria-labelledby={`portal-tab-${tab}`}>
        {tab === "applications" ? (
          <ApplicationTracker
            applications={applications}
            onUpdated={(updated: CandidateApplication) =>
              patchData((data) => ({
                ...data,
                applications: data.applications.map((a) => (a.id === updated.id ? updated : a)),
              }))
            }
          />
        ) : (
          <ProfileForm
            profile={profile}
            onSaved={(saved: CandidateProfile) => patchData((data) => ({ ...data, profile: saved }))}
          />
        )}
      </div>
    </div>
  );
}
