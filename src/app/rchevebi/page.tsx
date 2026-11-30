import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

export const metadata: Metadata = {
  title: "რჩევები და გზამკვლევი",
  description:
    "რა უნდა გააკეთოთ თუ ცხოველი დაგეკარგათ ან იპოვეთ? ნაბიჯ-ნაბიჯ გზამკვლევი, თავშესაფრების კონტაქტები და ცხელი ხაზები.",
  alternates: {
    canonical: "https://piu.ge/rchevebi",
  },
};

export default function TipsPage() {
  const emergencyContacts = [
    {
      title: "თბილისის ცხოველთა მონიტორინგის სააგენტო",
      phone: "032 2 421 424",
      desc: "მერიის ოფიციალური სამსახური დაკარგული ან დაშავებული ცხოველებისთვის.",
      badge: "ოფიციალური",
    },
    {
      title: "საგანგებო სიტუაციების სამსახური (112)",
      phone: "112",
      desc: "გადაუდებელი შემთხვევებისთვის, როდესაც ცხოველი საფრთხეშია.",
      badge: "24/7",
    },
    {
      title: "ვეტერინარული კლინიკები (ჩიპის სკანირება)",
      phone: "უახლოესი კლინიკა",
      desc: "ჩიპის არსებობის შემოწმება საქართველოში ყველა ვეტ-კლინიკაში უფასოა.",
      badge: "უფასო",
    },
  ];

  const lostSteps = [
    {
      n: "1",
      title: "განათავსეთ განცხადება piu.ge-ზე დაუყოვნებლივ",
      text: "მონიშნეთ ზუსტი წერტილი რუკაზე, ატვირთეთ მკაფიო ფოტო და მიუთითეთ ტელეფონის ნომერი — ეს წამებში გახდება ხილვადი თქვენს უბანში.",
    },
    {
      n: "2",
      title: "ამობეჭდეთ A4 სამძებრო პოსტერი საიტიდან",
      text: "თქვენს განცხადებაზე დააჭირეთ ღილაკს „პოსტერი“. მზა A4 ფლაერი QR კოდით გააკარით დაკარგვის ადგილის 500 მეტრის რადიუსში: მაღაზიებთან, გაჩერებებთან, სადარბაზოებში.",
    },
    {
      n: "3",
      title: "გააფრთხილეთ უბნის მაცხოვრებლები",
      text: "დაელაპარაკეთ კონსიერჟებს, ეზოს დამლაგებლებს, კურიერებსა და სხვა ძაღლების პატრონებს — ისინი ყველაზე ხშირად ამჩნევენ უცხო ცხოველს.",
    },
    {
      n: "4",
      title: "გადაამოწმეთ მუნიციპალური თავშესაფარი",
      text: "დარეკეთ ნომერზე 032 2 421 424 და იკითხეთ, ხომ არ შემოუყვანიათ მსგავსი ცხოველი ბოლო საათებში თქვენი უბნიდან.",
    },
    {
      n: "5",
      title: "ღამის მშვიდი ძებნა (03:00 – 05:00 საათებში)",
      text: "შეშინებული ძაღლის ან კატის ძებნა ყველაზე შედეგიანია ღრმა ღამით სიჩუმეში: ცხოველს შორიდან ესმის ნაცნობი ხმა, თქვენ კი გაიგონებთ მის ხმას სამალავიდან.",
    },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[linear-gradient(180deg,#e5efe9_0%,#eef4f0_260px,#eef4f0_100%)] text-[var(--ink)]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-4 sm:px-6 md:py-5">
        {/* Compact Header */}
        <div className="mb-5 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1.5 border-b border-[var(--mist)]/80 pb-3.5">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink)]">
              რჩევები: რა ვქნათ დაკარგვის ან პოვნისას?
            </h1>
            <p className="mt-0.5 text-xs sm:text-sm text-[var(--ink-soft)]">
              პრაქტიკული მოქმედების გეგმა, რომელიც ცხოველის პოვნის შანსს მნიშვნელოვნად ზრდის
            </p>
          </div>
          <Link
            href="/gancxadeba"
            className="inline-flex h-9 self-start sm:self-auto shrink-0 items-center gap-1.5 rounded-xl bg-[var(--moss)] hover:bg-[var(--leaf)] px-4 text-xs font-semibold text-white transition shadow-2xs"
          >
            <span>+ განცხადების დამატება</span>
          </Link>
        </div>

        {/* 2-Column Structured Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_1fr] gap-4 items-start">
          {/* Left Column: If Pet is Lost */}
          <section className="rounded-2xl border border-[var(--mist)]/85 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--mist)]/60 pb-3">
              <h2 className="font-display text-lg sm:text-xl font-bold text-[var(--ink)]">
                პირველი 24 საათის ოქროს წესები
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-[11px] font-semibold text-rose-800 shrink-0">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                <span>თუ დაგეკარგათ</span>
              </span>
            </div>

            <div className="space-y-3.5">
              {lostSteps.map((s) => (
                <div key={s.n} className="flex gap-3 items-start">
                  <div className="w-7 h-7 rounded-lg bg-[var(--moss)] text-white flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                    {s.n}
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-semibold text-sm text-[var(--ink)]">
                      {s.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-[var(--ink-soft)] mt-0.5 leading-relaxed">
                      {s.text}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Right Column: If Found + Emergency Hotlines */}
          <div className="space-y-4">
            <section className="rounded-2xl border border-[var(--mist)]/85 bg-white p-5 sm:p-6 shadow-2xs space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--mist)]/60 pb-3">
                <h2 className="font-display text-base sm:text-lg font-bold text-[var(--ink)]">
                  თუ ქუჩაში იპოვეთ ცხოველი
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 shrink-0">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  <span>თუ იპოვეთ</span>
                </span>
              </div>

              <ul className="space-y-2.5 text-xs sm:text-sm leading-relaxed text-[var(--ink-soft)]">
                <li className="flex gap-2">
                  <span className="text-[var(--moss)] font-bold">•</span>
                  <span>
                    <strong className="text-[var(--ink)]">შეამოწმეთ piu.ge-ს რუკა იმავე უბანში:</strong> დიდი ალბათობით პატრონს უკვე განთავსებული აქვს „დაკარგული“ განცხადება.
                  </span>
                </li>
                <li className="flex gap-2">
                  <span className="text-[var(--moss)] font-bold">•</span>
                  <span>
                    <strong className="text-[var(--ink)]">შეამოწმეთ ყელსაბამი და ჩიპი:</strong> ნებისმიერ ვეტერინარულ კლინიკაში ჩიპის სკანირება უფასოა და წამებში აჩვენებს პატრონის კონტაქტს.
                  </span>
                </li>
                <li className="flex gap-2">
                  <span className="text-[var(--moss)] font-bold">•</span>
                  <span>
                    <strong className="text-[var(--ink)]">დაამატეთ „ნაპოვნი“ განცხადება:</strong> გადაუღეთ ფოტო და მონიშნეთ ადგილი რუკაზე.
                  </span>
                </li>
              </ul>
            </section>

            {/* Emergency Hotlines */}
            <section className="rounded-2xl border border-[var(--mist)]/85 bg-white p-5 sm:p-6 shadow-2xs space-y-3">
              <h2 className="font-display text-base sm:text-lg font-bold text-[var(--ink)] border-b border-[var(--mist)]/60 pb-2.5">
                ცხელი ხაზები და კონტაქტები
              </h2>

              <div className="space-y-2.5">
                {emergencyContacts.map((c) => {
                  const isDialable = /\d/.test(c.phone);
                  return (
                    <div
                      key={c.title}
                      className="p-3 rounded-xl bg-[var(--paper)]/70 border border-[var(--mist)]/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="font-semibold text-xs sm:text-sm text-[var(--ink)]">
                            {c.title}
                          </h3>
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                            {c.badge}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--ink-soft)] mt-0.5">
                          {c.desc}
                        </p>
                      </div>

                      {isDialable ? (
                        <a
                          href={`tel:${c.phone.replace(/\s+/g, "")}`}
                          className="px-3 py-1.5 rounded-lg bg-[var(--moss)] hover:bg-[var(--leaf)] text-white text-xs font-semibold shrink-0 transition text-center tabular-nums"
                        >
                          {c.phone}
                        </a>
                      ) : (
                        <span className="px-3 py-1.5 rounded-lg bg-white border border-[var(--mist)] text-[var(--ink)] text-xs font-semibold shrink-0 text-center">
                          {c.phone}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
