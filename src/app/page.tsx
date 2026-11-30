import Link from "next/link";
import MapExperience from "@/components/MapExperience";
import SiteFooter from "@/components/SiteFooter";

const steps = [
  {
    n: "01",
    title: "განცხადება",
    text: "ატვირთე ფოტო და მონიშნე ადგილი რუკაზე — დაკარგული, ჩუქდება ან ნაპოვნი.",
  },
  {
    n: "02",
    title: "რუკა",
    text: "ნახე ყველა შემთხვევა საქართველოში და გაფილტრე ტიპით.",
  },
  {
    n: "03",
    title: "შეხვედრა",
    text: "დაუკავშირდი მეორე მხარეს და დააბრუნე შინაური სახლში.",
  },
];

export default function Home() {
  return (
    <div className="flex min-h-full flex-col">
      <main className="flex-1">
        <MapExperience />

        {/* Desktop-only marketing — mobile stays map-app chrome */}
        <section
          id="how"
          className="section-wash hidden py-12 md:block md:py-16"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-lake">
                  პროცესი
                </p>
                <h2 className="mt-1.5 font-[family-name:var(--font-display)] text-2xl font-semibold text-ink md:text-3xl">
                  რუკა არის მთავარი
                </h2>
              </div>
              <p className="max-w-md text-sm text-ink-soft">
                ყველა განცხადება ჩანს რუკაზე — ძებნა იწყება იქიდან, სადაც ცხოველი
                დაიკარგა ან მოიძებნა.
              </p>
            </div>

            <ol className="mt-8 grid gap-6 md:grid-cols-3">
              {steps.map((step) => (
                <li
                  key={step.n}
                  className="rounded-2xl border border-moss/10 bg-white/75 p-5 backdrop-blur-xs"
                >
                  <span className="font-[family-name:var(--font-display)] text-3xl font-semibold text-moss/40">
                    {step.n}
                  </span>
                  <h3 className="mt-2 text-lg font-semibold text-ink">
                    {step.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
                    {step.text}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section
          id="cta"
          className="hidden bg-paper py-10 md:block md:py-12"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6 rounded-2xl border border-moss/10 bg-white p-6 md:px-8 md:py-7 shadow-2xs">
              <div>
                <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold text-ink md:text-3xl">
                  დაამატე განცხადება რუკაზე
                </h2>
                <p className="mt-1.5 max-w-xl text-sm text-ink-soft">
                  ატვირთე ფოტო, მონიშნე ადგილი და დატოვე კონტაქტი — განცხადება
                  მყისიერად გამოჩნდება რუკაზე.
                </p>
              </div>
              <Link
                href="/gancxadeba"
                className="inline-flex h-11 shrink-0 items-center justify-center rounded-xl bg-moss px-6 text-sm font-semibold text-white transition hover:bg-leaf"
              >
                + განცხადების დამატება
              </Link>
            </div>
          </div>
        </section>
      </main>

      <div className="hidden md:block">
        <SiteFooter />
      </div>
    </div>
  );
}
