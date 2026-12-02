"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { apiFetch, ClientApiError } from "@/lib/client";

// Sends the user back to the login page whenever the session has expired.
export function useAdminFetch() {
  const router = useRouter();
  return useCallback(
    async <T,>(url: string, init?: RequestInit): Promise<T> => {
      try {
        return await apiFetch<T>(url, init);
      } catch (error) {
        if (error instanceof ClientApiError && error.status === 401) router.replace("/login");
        throw error;
      }
    },
    [router],
  );
}
