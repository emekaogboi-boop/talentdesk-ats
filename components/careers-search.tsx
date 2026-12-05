"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { EmploymentType, Job, WorkMode } from "@/lib/types";

export interface JobFilters {
  query: string;
  place: string;
  departments: string[];
  workModes: WorkMode[];
  employmentTypes: EmploymentType[];
}

export const EMPTY_FILTERS: JobFilters = {
  query: "",
  place: "",
  departments: [],
  workModes: [],
  employmentTypes: [],
};

export function hasActiveFilters(filters: JobFilters): boolean {
  return Boolean(
    filters.query ||
      filters.place ||
      filters.departments.length ||
      filters.workModes.length ||
      filters.employmentTypes.length,
  );
}

export function filterJobs(jobs: readonly Job[], filters: JobFilters): Job[] {
  const query = filters.query.trim().toLowerCase();
  const place = filters.place.trim().toLowerCase();
  return jobs.filter(
    (job) =>
      (!query || `${job.title} ${job.department} ${job.summary}`.toLowerCase().includes(query)) &&
      (!place || job.location.toLowerCase().includes(place)) &&
      (!filters.departments.length || filters.departments.includes(job.department)) &&
      (!filters.workModes.length || filters.workModes.includes(job.work_mode)) &&
      (!filters.employmentTypes.length || filters.employmentTypes.includes(job.employment_type)),
  );
}

interface CareersSearch {
  filters: JobFilters;
  update: (patch: Partial<JobFilters>) => void;
  clear: () => void;
}

const CareersSearchContext = createContext<CareersSearch | null>(null);

/** Shares the role search between the landing hero and the careers board. */
export function CareersSearchProvider({ children }: { children: ReactNode }) {
  const [filters, setFilters] = useState<JobFilters>(EMPTY_FILTERS);
  const update = useCallback((patch: Partial<JobFilters>) => setFilters((current) => ({ ...current, ...patch })), []);
  const clear = useCallback(() => setFilters(EMPTY_FILTERS), []);
  const value = useMemo(() => ({ filters, update, clear }), [filters, update, clear]);
  return <CareersSearchContext.Provider value={value}>{children}</CareersSearchContext.Provider>;
}

export function useCareersSearch(): CareersSearch {
  const context = useContext(CareersSearchContext);
  if (!context) throw new Error("useCareersSearch must be used inside CareersSearchProvider");
  return context;
}
