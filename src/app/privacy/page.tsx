import type { Metadata } from "next";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

export const metadata: Metadata = {
  title: "კონფიდენციალურობის პოლიტიკა",
  description:
    "piu.ge-ს პერსონალურ მონაცემთა დაცვისა და კონფიდენციალურობის პოლიტიკა. შეიტყვეთ, როგორ ვიცავთ თქვენს მონაცემებს.",
  alternates: {
    canonical: "https://piu.ge/privacy",
  },
};

export default function PrivacyPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[linear-gradient(180deg,#e5efe9_0%,#eef4f0_260px,#eef4f0_100%)] text-[var(--ink)]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-4 sm:px-6 md:py-5">
        {/* Compact Header */}
        <div className="mb-4 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 border-b border-[var(--mist)]/80 pb-3.5">
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink)]">
            კონფიდენციალურობის პოლიტიკა
          </h1>
          <p className="text-xs text-[var(--ink-soft)]">
            ბოლო განახლება: 2026 წლის ნოემბერი • საქართველოს კანონი „პერსონალურ მონაცემთა დაცვის შესახებ“
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Section 1 */}
          <section className="md:col-span-2 rounded-2xl border border-[var(--mist)]/85 bg-white p-5 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5 max-w-3xl">
              <h2 className="font-display text-base sm:text-lg font-bold text-[var(--ink)]">
                1. მთავარი პრინციპი და გარანტია
              </h2>
              <p className="text-xs sm:text-sm leading-relaxed text-[var(--ink-soft)]">
                პლატფორმა <strong>piu.ge</strong> აგროვებს მხოლოდ იმ მინიმალურ ინფორმაციას, რაც აუცილებელია დაკარგული, ნაპოვნი და გასაჩუქებელი ცხოველების სწრაფი მოძიებისთვის.
              </p>
            </div>
            <div className="shrink-0 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-medium text-emerald-900 max-w-sm">
              <strong>გარანტია:</strong> თქვენი პირადი ელფოსტა საიტზე არასდროს ჩანს საჯაროდ და არ გადაეცემა მესამე პირებს.
            </div>
          </section>

          {/* Section 2 */}
          <section className="rounded-2xl border border-[var(--mist)]/85 bg-white p-5 shadow-2xs space-y-2.5">
            <h2 className="font-display text-base sm:text-lg font-bold text-[var(--ink)] border-b border-[var(--mist)]/60 pb-2">
              2. რა მონაცემებს ვაგროვებთ
            </h2>
            <ul className="space-y-2 text-xs sm:text-sm leading-relaxed text-[var(--ink-soft)]">
              <li>
                <strong className="text-[var(--ink)]">ავტორიზაცია:</strong> ელფოსტის მისამართი (Google ან ერთჯერადი კოდი) საკუთარი განცხადებების სამართავად და სპამის პრევენციისთვის.
              </li>
              <li>
                <strong className="text-[var(--ink)]">განცხადების კონტაქტი:</strong> სახელი, ტელეფონის ნომერი და რუკის ლოკაცია, რომელსაც თავად უთითებთ, რათა მპოვნელმა შეძლოს დაკავშირება.
              </li>
            </ul>
          </section>

          {/* Section 3 */}
          <section className="rounded-2xl border border-[var(--mist)]/85 bg-white p-5 shadow-2xs space-y-2.5">
            <h2 className="font-display text-base sm:text-lg font-bold text-[var(--ink)] border-b border-[var(--mist)]/60 pb-2">
              3. მართვისა და წაშლის უფლება
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed text-[var(--ink-soft)]">
              პირადი კაბინეტიდან (<strong>/profile</strong>) ნებისმიერ დროს შეგიძლიათ:
            </p>
            <ul className="list-disc pl-4 space-y-1 text-xs sm:text-sm text-[var(--ink-soft)]">
              <li>შეცვალოთ განცხადების სტატუსი და მოხსნათ აქტიური რუკიდან;</li>
              <li>ჩაასწოროთ საკონტაქტო ნომერი ან აღწერა;</li>
              <li>სამუდამოდ წაშალოთ განცხადება ჩვენი ბაზიდან.</li>
            </ul>
          </section>

          {/* Section 4 */}
          <section className="rounded-2xl border border-[var(--mist)]/85 bg-white p-5 shadow-2xs space-y-2">
            <h2 className="font-display text-base sm:text-lg font-bold text-[var(--ink)] border-b border-[var(--mist)]/60 pb-2">
              4. ტექნიკური სესია (Cookies)
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed text-[var(--ink-soft)]">
              piu.ge იყენებს მხოლოდ აუცილებელ ტექნიკურ ჩანაწერებს მომხმარებლის ავტორიზაციის სესიის შესანარჩუნებლად. სარეკლამო თვალთვალის ქსელები (Cross-site tracking) არ გამოიყენება.
            </p>
          </section>

          {/* Section 5 */}
          <section className="rounded-2xl border border-[var(--mist)]/85 bg-white p-5 shadow-2xs space-y-2">
            <h2 className="font-display text-base sm:text-lg font-bold text-[var(--ink)] border-b border-[var(--mist)]/60 pb-2">
              5. კავშირი ადმინისტრაციასთან
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed text-[var(--ink-soft)]">
              პერსონალურ მონაცემებთან დაკავშირებული ნებისმიერი კითხვის ან ანგარიშის სრული დეაქტივაციის სურვილის შემთხვევაში მოგვწერეთ:{" "}
              <a
                href="mailto:support@piu.ge"
                className="font-semibold text-[var(--moss)] hover:underline"
              >
                support@piu.ge
              </a>
              .
            </p>
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
