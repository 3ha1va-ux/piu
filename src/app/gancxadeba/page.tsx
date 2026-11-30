import type { Metadata } from "next";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import CreateListingForm from "@/components/CreateListingForm";

export const metadata: Metadata = {
  title: "განცხადების დამატება",
  description:
    "ატვირთე დაკარგული, ჩუქდება ან ნაპოვნი კატის/ძაღლის განცხადება რუკაზე.",
  alternates: {
    canonical: "https://piu.ge/gancxadeba",
  },
};

export default function CreateListingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[linear-gradient(180deg,#e5efe9_0%,#eef4f0_260px,#eef4f0_100%)]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-4 sm:px-6 md:py-5">
        <div className="mb-4 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 border-b border-[var(--mist)]/80 pb-3">
          <h1 className="font-[family-name:var(--font-display)] text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink)]">
            განცხადების დამატება
          </h1>
          <p className="text-xs sm:text-sm text-[var(--ink-soft)]">
            მიუთითეთ სტატუსი, ფოტო, ადგილი და კონტაქტი — განცხადება მყისიერად გამოჩნდება რუკაზე
          </p>
        </div>

        <CreateListingForm />
      </main>

      <SiteFooter />
    </div>
  );
}
