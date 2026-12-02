import MapExperience from "@/components/MapExperience";
import HomeMarketingSection from "@/components/HomeMarketingSection";
import SiteFooter from "@/components/SiteFooter";

export default function Home() {
  return (
    <div className="flex min-h-full flex-col">
      <main className="flex-1">
        <MapExperience />

        {/* Desktop-only marketing — mobile stays map-app chrome */}
        <HomeMarketingSection />
      </main>

      <div className="hidden md:block">
        <SiteFooter />
      </div>
    </div>
  );
}
