import { CareersBoard } from "@/components/careers-board";
import {
  BenefitsSection,
  CultureSection,
  FaqSection,
  ProcessSection,
  SiteFooter,
  TestimonialsSection,
} from "@/components/careers-sections";
import { Hero } from "@/components/hero";
import { SiteHeader } from "@/components/site-header";

export default function CareersPage() {
  return (
    <div className="flex min-h-screen w-full flex-col bg-slate-50">
      <SiteHeader />
      <Hero>
        <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-indigo-200">
          <span className="size-1.5 rounded-full bg-emerald-400" aria-hidden />
          We&apos;re hiring
        </span>
        <h1 className="mt-5 max-w-3xl text-4xl font-semibold tracking-tight text-white sm:text-5xl">
          Build the future of{" "}
          <span className="bg-gradient-to-r from-indigo-300 to-violet-300 bg-clip-text text-transparent">hiring</span>{" "}
          with us
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-slate-300 sm:text-lg">
          TalentDesk is a small, remote-friendly team. Browse our open roles and apply in a couple of minutes.
        </p>
        <a
          href="#roles"
          className="mt-8 inline-flex items-center rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-950 shadow-sm transition-colors hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          See open roles
        </a>
      </Hero>
      <main className="w-full flex-1">
        <div id="roles" className="scroll-mt-16">
          <CareersBoard />
        </div>
        <CultureSection />
        <TestimonialsSection />
        <BenefitsSection />
        <ProcessSection />
        <FaqSection />
      </main>
      <SiteFooter />
    </div>
  );
}
