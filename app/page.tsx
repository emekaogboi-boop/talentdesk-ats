import { CareersBoard } from "@/components/careers-board";
import { CareersSearchProvider } from "@/components/careers-search";
import { JournalPreviewSection } from "@/components/journal";
import {
  BenefitsSection,
  CultureSection,
  FaqSection,
  ProcessSection,
  SiteFooter,
  TestimonialsSection,
} from "@/components/careers-sections";
import { LandingHero } from "@/components/landing-hero";
import { SiteHeader } from "@/components/site-header";

export default function CareersPage() {
  return (
    <div className="flex min-h-screen w-full flex-col bg-canvas">
      <SiteHeader />
      <CareersSearchProvider>
        <LandingHero />
        <main className="w-full flex-1">
          <div id="roles" className="scroll-mt-16">
            <CareersBoard />
          </div>
          <CultureSection />
          <TestimonialsSection />
          <BenefitsSection />
          <ProcessSection />
          <FaqSection />
          <JournalPreviewSection />
        </main>
      </CareersSearchProvider>
      <SiteFooter />
    </div>
  );
}
