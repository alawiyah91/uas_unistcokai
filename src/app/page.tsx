import { AiEnginesSection } from "@/components/landing/ai-engines-section";
import { DataDemoSection } from "@/components/landing/data-demo-section";
import { FoundationSection } from "@/components/landing/foundation-section";
import { HeroSection } from "@/components/landing/hero-section";
import { ModulesSection } from "@/components/landing/modules-section";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";

/** Halaman publik UniStock AI — ringkasan produk, data demo, dan fondasi proyek. */
export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main className="flex-1">
        <HeroSection />
        <DataDemoSection />
        <ModulesSection />
        <AiEnginesSection />
        <FoundationSection />
      </main>
      <SiteFooter />
    </>
  );
}
