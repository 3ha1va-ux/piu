import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

export const metadata: Metadata = {
  title: "წესები და უსაფრთხოება",
  description:
    "piu.ge-ს გამოყენების წესები, განცხადების განთავსების პირობები და თაღლითებისგან თავდაცვის უსაფრთხოების გზამკვლევი.",
  alternates: {
    canonical: "https://piu.ge/wesebi",
  },
};

export default function RulesPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[linear-gradient(180deg,#e5efe9_0%,#eef4f0_260px,#eef4f0_100%)] text-[var(--ink)]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-4 sm:px-6 md:py-5">
        {/* Compact Header */}
        <div className="mb-4 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 border-b border-[var(--mist)]/80 pb-3.5">
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink)]">
            საიტის წესები და უსაფრთხოება
          </h1>
          <p className="text-xs sm:text-sm text-[var(--ink-soft)]">
            გთხოვთ გაეცნოთ პირობებს თქვენი და შინაური ცხოველების უსაფრთხოებისთვის
          </p>
        </div>

        <div className="space-y-4">
          {/* Anti-Scam Warning Banner */}
          <div className="rounded-2xl bg-amber-50/95 border border-amber-300 p-4 sm:p-5 text-amber-950">
            <div className="flex items-center gap-2 font-bold text-sm sm:text-base text-amber-900">
              <svg className="h-5 w-5 text-amber-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <span>მნიშვნელოვანი გაფრთხილება: თავდაცვა თაღლითებისგან</span>
            </div>
            <div className="mt-2.5 grid gap-3 md:grid-cols-3 text-xs sm:text-sm leading-relaxed text-amber-950/90">
              <div className="rounded-xl bg-white/70 border border-amber-200/80 p-3">
                <strong className="block text-amber-950">არ გადარიცხოთ თანხა წინასწარ</strong>
                არასდროს ჩარიცხოთ ჯილდო წინასწარ არც საბანკო ბარათზე და არც სწრაფი გადახდის აპარატით.
              </div>
              <div className="rounded-xl bg-white/70 border border-amber-200/80 p-3">
                <strong className="block text-amber-950">ჯილდო მხოლოდ პირისპირ</strong>
                ჯილდო გადაეცით მხოლოდ მას შემდეგ, რაც ცხოველს პირადად ნახავთ და ჩაიბარებთ.
              </div>
              <div className="rounded-xl bg-white/70 border border-amber-200/80 p-3">
                <strong className="block text-amber-950">მოითხოვეთ ფოტო/ვიდეო დასტური</strong>
                შეხვედრამდე სთხოვეთ მპოვნელს ახალი ფოტოს ან მოკლე ვიდეოს გამოგზავნა კონკრეტული ნიშნით.
              </div>
            </div>
          </div>

          {/* 3-Column Rules Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Section 1 */}
            <section className="rounded-2xl border border-[var(--mist)]/85 bg-white p-5 shadow-2xs space-y-3">
              <h2 className="font-display text-base sm:text-lg font-bold text-[var(--ink)] border-b border-[var(--mist)]/60 pb-2.5">
                1. განთავსების წესები
              </h2>
              <ul className="space-y-2 text-xs sm:text-sm leading-relaxed text-[var(--ink-soft)]">
                <li>
                  <strong className="text-[var(--ink)]">არაკომერციული პლატფორმა:</strong> იკრძალება ცხოველებით ვაჭრობა და გასაყიდი განცხადებები. დაშვებულია მხოლოდ დაკარგული, ნაპოვნი და უსასყიდლოდ გასაჩუქებელი ცხოველები.
                </li>
                <li>
                  <strong className="text-[var(--ink)]">ზუსტი ლოკაცია და რეალური ფოტო:</strong> მიუთითეთ რეალური ფოტო და ზუსტი ადგილი რუკაზე.
                </li>
                <li>
                  <strong className="text-[var(--ink)]">დუბლიკატების გარეშე:</strong> ერთი და იმავე ცხოველის განცხადების ხელოვნურად გამრავლება იკრძალება.
                </li>
              </ul>
            </section>

            {/* Section 2 */}
            <section className="rounded-2xl border border-[var(--mist)]/85 bg-white p-5 shadow-2xs space-y-3">
              <h2 className="font-display text-base sm:text-lg font-bold text-[var(--ink)] border-b border-[var(--mist)]/60 pb-2.5">
                2. უსაფრთხო შეხვედრა
              </h2>
              <ul className="space-y-2 text-xs sm:text-sm leading-relaxed text-[var(--ink-soft)]">
                <li>
                  <strong className="text-[var(--ink)]">საჯარო ადგილი:</strong> შეხვედრა დაგეგმეთ განათებულ, ხალხმრავალ ადგილას (მაგ. ვეტერინარულ კლინიკასთან ან მეტროსთან).
                </li>
                <li>
                  <strong className="text-[var(--ink)]">ჩიპის უფასო შემოწმება:</strong> უახლოეს ვეტ-კლინიკაში შესაძლებელია ჩიპის უფასო სკანირება პატრონის იდენტიფიცირებისთვის.
                </li>
                <li>
                  <strong className="text-[var(--ink)]">თანმხლები პირი:</strong> უცნობ პირთან შეხვედრისას სასურველია თან გახლდეთ ოჯახის წევრი ან მეგობარი.
                </li>
              </ul>
            </section>

            {/* Section 3 */}
            <section className="rounded-2xl border border-[var(--mist)]/85 bg-white p-5 shadow-2xs space-y-3 flex flex-col justify-between">
              <div className="space-y-3">
                <h2 className="font-display text-base sm:text-lg font-bold text-[var(--ink)] border-b border-[var(--mist)]/60 pb-2.5">
                  3. სტატუსის განახლება
                </h2>
                <p className="text-xs sm:text-sm leading-relaxed text-[var(--ink-soft)]">
                  როგორც კი ცხოველი დაუბრუნდება სახლს ან იპოვის ახალ ოჯახს, შედით{" "}
                  <Link href="/profile" className="text-[var(--moss)] underline font-semibold">
                    პირად კაბინეტში
                  </Link>{" "}
                  და დააჭირეთ ღილაკს <strong>„მონიშვნა ნაპოვნად“</strong> ან <strong>„მონიშვნა გაჩუქებულად“</strong>.
                </p>
                <p className="text-xs leading-relaxed text-[var(--ink-soft)]">
                  ეს განტვირთავს აქტიურ რუკას და თქვენს შემთხვევას გადაიტანს ბედნიერი ისტორიების არქივში.
                </p>
              </div>

              <Link
                href="/profile"
                className="inline-flex h-9.5 items-center justify-center rounded-xl bg-[var(--paper)] hover:bg-[var(--mist)]/50 border border-[var(--mist)] px-4 text-xs font-semibold text-[var(--ink)] transition"
              >
                პირად კაბინეტში გადასვლა →
              </Link>
            </section>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
