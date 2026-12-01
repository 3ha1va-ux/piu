import type { Metadata } from "next";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import CreateListingForm from "@/components/CreateListingForm";
import { CreatePageHeading } from "@/components/LocalizedHeading";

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
        <CreatePageHeading />

        <CreateListingForm />
      </main>

      <SiteFooter />
    </div>
  );
}
