import type { Metadata } from "next";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import SearchConsole from "@/components/SearchConsole";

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
        <div className="mb-4 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 border-b border-[var(--mist)]/80 pb-3">
          <h1 className="font-[family-name:var(--font-display)] text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink)]">
            განცხადებების ძებნა
          </h1>
          <p className="text-xs sm:text-sm text-[var(--ink-soft)]">
            მოძებნეთ სახელით, ტელეფონით, უბნით ან გაფილტრეთ სტატუსისა და პერიოდის მიხედვით
          </p>
        </div>

        <SearchConsole variant="page" />
      </main>

      <SiteFooter />
    </div>
  );
}
