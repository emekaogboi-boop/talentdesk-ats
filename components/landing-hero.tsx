"use client";

import { MapPin, Search, UserSearch } from "lucide-react";
import type { FormEvent } from "react";
import { useCareersSearch } from "./careers-search";
import { Hero } from "./hero";

const EMPLOYERS = ["Northwind & Co.", "Halden Health", "Meridian Labs", "Kestrel Freight", "Alder Foundry"];

export function LandingHero() {
  const { filters, update } = useCareersSearch();

  function submit(event: FormEvent) {
    event.preventDefault();
    document.getElementById("roles")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <Hero>
      <p className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-champagne">
        Careers at TalentDesk
      </p>
      <h1 className="mt-5 max-w-3xl font-display text-5xl font-medium leading-[1.05] tracking-tight text-white sm:text-6xl">
        Work <span className="brass-foil">worth showing up</span> for.
      </h1>
      <p className="mt-5 max-w-xl text-base leading-7 text-white/75 sm:text-lg">
        A small, remote-friendly team with high standards and clear expectations. Find a role and apply in a few
        minutes.
      </p>

      <form
        onSubmit={submit}
        role="search"
        aria-label="Search open roles"
        className="mt-9 flex max-w-3xl flex-col gap-1 rounded-3xl bg-white p-1.5 shadow-[0_18px_40px_-18px_rgb(0_0_0/0.6)] sm:flex-row sm:items-center sm:rounded-full"
      >
        <label className="flex min-w-0 flex-1 items-center gap-3 rounded-full px-4 py-2 focus-within:bg-[#f2ede1]">
          <UserSearch className="size-4 shrink-0 text-[#8a8f9c]" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block font-mono text-[10px] font-medium uppercase tracking-widest text-[#475467]">Role</span>
            <input
              type="search"
              value={filters.query}
              onChange={(e) => update({ query: e.target.value })}
              placeholder="Title, team or skill"
              className="block w-full bg-transparent text-sm text-[#101828] outline-none placeholder:text-[#8a8f9c]"
            />
          </span>
        </label>
        <span className="hidden h-8 w-px bg-[#e2dac8] sm:block" aria-hidden />
        <label className="flex min-w-0 flex-1 items-center gap-3 rounded-full px-4 py-2 focus-within:bg-[#f2ede1]">
          <MapPin className="size-4 shrink-0 text-[#8a8f9c]" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block font-mono text-[10px] font-medium uppercase tracking-widest text-[#475467]">
              Location
            </span>
            <input
              type="search"
              value={filters.place}
              onChange={(e) => update({ place: e.target.value })}
              placeholder="City or remote"
              className="block w-full bg-transparent text-sm text-[#101828] outline-none placeholder:text-[#8a8f9c]"
            />
          </span>
        </label>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-2 rounded-full bg-burgundy px-7 py-3 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.22)] transition-colors hover:bg-oxblood focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass"
        >
          <Search className="size-4" aria-hidden />
          Search
        </button>
      </form>

      <div className="mt-12">
        <p className="font-mono text-[10px] font-medium uppercase tracking-[0.22em] text-champagne/70">
          Trusted by hiring teams at
        </p>
        <ul className="mt-3 flex flex-wrap items-center gap-x-8 gap-y-2 font-display text-lg italic text-champagne/80">
          {EMPLOYERS.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
      </div>
    </Hero>
  );
}
