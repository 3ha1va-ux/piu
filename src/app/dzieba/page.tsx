import type { Metadata } from "next";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import SearchConsole from "@/components/SearchConsole";
import { SearchPageHeading } from "@/components/LocalizedHeading";

export const metadata: Metadata = {
  title: "ძებნა",
  description:
    "მოძებნე განცხადება სახელით, ტელეფონით, მისამართით, აღწერით ან თარიღით.",
  alternates: {
    canonical: "https://piu.ge/dzieba",
  },
};

export default function SearchPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[linear-gradient(180deg,#e5efe9_0%,#eef4f0_260px,#eef4f0_100%)]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-4 sm:px-6 md:py-5">
        <SearchPageHeading />

        <SearchConsole variant="page" />
      </main>

      <SiteFooter />
    </div>
  );
}
