"use client";

import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { useI18n, type Locale } from "@/lib/i18n";

interface DataItem {
  lead: string;
  body: string;
}

interface PrivacyCopy {
  heading: string;
  subtitle: string;
  section1Title: string;
  section1BeforeBrand: string;
  section1AfterBrand: string;
  guaranteeLabel: string;
  guaranteeBody: string;
  section2Title: string;
  section2Items: DataItem[];
  section3Title: string;
  section3BeforePath: string;
  section3AfterPath: string;
  section3Bullets: string[];
  section4Title: string;
  section4Body: string;
  section5Title: string;
  section5BeforeEmail: string;
  section5AfterEmail: string;
}

const COPY: Record<Locale, PrivacyCopy> = {
  ka: {
    heading: "კონფიდენციალურობის პოლიტიკა",
    subtitle:
      "ბოლო განახლება: 2026 წლის ნოემბერი • საქართველოს კანონი „პერსონალურ მონაცემთა დაცვის შესახებ“",
    section1Title: "1. მთავარი პრინციპი და გარანტია",
    section1BeforeBrand: "პლატფორმა",
    section1AfterBrand:
      "აგროვებს მხოლოდ იმ მინიმალურ ინფორმაციას, რაც აუცილებელია დაკარგული, ნაპოვნი და გასაჩუქებელი ცხოველების სწრაფი მოძიებისთვის.",
    guaranteeLabel: "გარანტია:",
    guaranteeBody:
      "თქვენი პირადი ელფოსტა საიტზე არასდროს ჩანს საჯაროდ და არ გადაეცემა მესამე პირებს.",
    section2Title: "2. რა მონაცემებს ვაგროვებთ",
    section2Items: [
      {
        lead: "ავტორიზაცია:",
        body: "ელფოსტის მისამართი (Google ან ელფოსტაზე გაგზავნილი ერთჯერადი ბმული) საკუთარი განცხადებების სამართავად და სპამის პრევენციისთვის.",
      },
      {
        lead: "განცხადების კონტაქტი:",
        body: "სახელი, ტელეფონის ნომერი და რუკის ლოკაცია, რომელსაც თავად უთითებთ, რათა მპოვნელმა შეძლოს დაკავშირება.",
      },
    ],
    section3Title: "3. მართვისა და წაშლის უფლება",
    section3BeforePath: "პირადი კაბინეტიდან (",
    section3AfterPath: ") ნებისმიერ დროს შეგიძლიათ:",
    section3Bullets: [
      "შეცვალოთ განცხადების სტატუსი და მოხსნათ აქტიური რუკიდან;",
      "ჩაასწოროთ საკონტაქტო ნომერი ან აღწერა;",
      "სამუდამოდ წაშალოთ განცხადება ჩვენი ბაზიდან.",
    ],
    section4Title: "4. ტექნიკური სესია (Cookies)",
    section4Body:
      "piu.ge იყენებს მხოლოდ აუცილებელ ტექნიკურ ჩანაწერებს მომხმარებლის ავტორიზაციის სესიის შესანარჩუნებლად. სარეკლამო თვალთვალის ქსელები (Cross-site tracking) არ გამოიყენება.",
    section5Title: "5. კავშირი ადმინისტრაციასთან",
    section5BeforeEmail:
      "პერსონალურ მონაცემებთან დაკავშირებული ნებისმიერი კითხვის ან ანგარიშის სრული დეაქტივაციის სურვილის შემთხვევაში მოგვწერეთ:",
    section5AfterEmail: ".",
  },
  en: {
    heading: "Privacy Policy",
    subtitle:
      "Last updated: November 2026 • Law of Georgia on Personal Data Protection",
    section1Title: "1. Core Principle & Guarantee",
    section1BeforeBrand: "The",
    section1AfterBrand:
      "platform collects only the minimal information necessary to quickly locate lost, found, and adoptable animals.",
    guaranteeLabel: "Guarantee:",
    guaranteeBody:
      "Your personal email address is never displayed publicly on the site and is never shared with third parties.",
    section2Title: "2. What Data We Collect",
    section2Items: [
      {
        lead: "Authentication:",
        body: "Your email address (via Google or a one-time sign-in link) to manage your listings and prevent spam.",
      },
      {
        lead: "Listing contact details:",
        body: "The name, phone number, and map location you choose to provide so that a finder or owner can reach you.",
      },
    ],
    section3Title: "3. Right to Manage & Delete",
    section3BeforePath: "From your profile (",
    section3AfterPath: "), you can at any time:",
    section3Bullets: [
      "Change a listing's status and remove it from the active map;",
      "Edit your contact phone number or description;",
      "Permanently delete a listing from our database.",
    ],
    section4Title: "4. Technical Session (Cookies)",
    section4Body:
      "piu.ge uses only essential technical cookies and local storage to keep you signed in and remember your preferences. Cross-site advertising tracking networks are not used.",
    section5Title: "5. Contact Administration",
    section5BeforeEmail:
      "If you have any questions about your personal data or wish to permanently deactivate your account, please contact us at:",
    section5AfterEmail: ".",
  },
  ru: {
    heading: "Политика конфиденциальности",
    subtitle:
      "Последнее обновление: ноябрь 2026 • Закон Грузии «О защите персональных данных»",
    section1Title: "1. Основной принцип и гарантия",
    section1BeforeBrand: "Платформа",
    section1AfterBrand:
      "собирает только минимальный объем информации, необходимый для быстрого поиска пропавших, найденных и пристраиваемых животных.",
    guaranteeLabel: "Гарантия:",
    guaranteeBody:
      "Ваш личный адрес электронной почты никогда не публикуется на сайте и не передается третьим лицам.",
    section2Title: "2. Какие данные мы собираем",
    section2Items: [
      {
        lead: "Авторизация:",
        body: "Адрес электронной почты (через Google или одноразовую ссылку для входа) для управления вашими объявлениями и защиты от спама.",
      },
      {
        lead: "Контакты объявления:",
        body: "Имя, номер телефона и точка на карте, которые вы указываете самостоятельно, чтобы с вами можно было связаться.",
      },
    ],
    section3Title: "3. Право на управление и удаление",
    section3BeforePath: "В личном кабинете (",
    section3AfterPath: ") вы можете в любой момент:",
    section3Bullets: [
      "Изменить статус объявления и убрать его с активной карты;",
      "Отредактировать контактный номер или описание;",
      "Навсегда удалить объявление из нашей базы данных.",
    ],
    section4Title: "4. Техническая сессия (Cookies)",
    section4Body:
      "piu.ge использует только необходимые технические cookie и локальное хранилище для поддержания сессии авторизации и сохранения настроек. Рекламные сети межсайтового отслеживания (Cross-site tracking) не используются.",
    section5Title: "5. Связь с администрацией",
    section5BeforeEmail:
      "По любым вопросам, связанным с персональными данными, или для полной деактивации аккаунта напишите нам:",
    section5AfterEmail: ".",
  },
};

export default function PrivacyContent() {
  const { locale } = useI18n();
  const c = COPY[locale] ?? COPY.ka;

  return (
    <div className="flex min-h-screen flex-col bg-[linear-gradient(180deg,#e5efe9_0%,#eef4f0_260px,#eef4f0_100%)] text-[var(--ink)]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-4 sm:px-6 md:py-5">
        {/* Compact Header */}
        <div className="mb-4 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 border-b border-[var(--mist)]/80 pb-3.5">
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink)]">
            {c.heading}
          </h1>
          <p className="text-xs text-[var(--ink-soft)]">{c.subtitle}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Section 1 */}
          <section className="md:col-span-2 rounded-2xl border border-[var(--mist)]/85 bg-white p-5 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5 max-w-3xl">
              <h2 className="font-display text-base sm:text-lg font-bold text-[var(--ink)]">
                {c.section1Title}
              </h2>
              <p className="text-xs sm:text-sm leading-relaxed text-[var(--ink-soft)]">
                {c.section1BeforeBrand} <strong>piu.ge</strong>{" "}
                {c.section1AfterBrand}
              </p>
            </div>
            <div className="shrink-0 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-medium text-emerald-900 max-w-sm">
              <strong>{c.guaranteeLabel}</strong> {c.guaranteeBody}
            </div>
          </section>

          {/* Section 2 */}
          <section className="rounded-2xl border border-[var(--mist)]/85 bg-white p-5 shadow-2xs space-y-2.5">
            <h2 className="font-display text-base sm:text-lg font-bold text-[var(--ink)] border-b border-[var(--mist)]/60 pb-2">
              {c.section2Title}
            </h2>
            <ul className="space-y-2 text-xs sm:text-sm leading-relaxed text-[var(--ink-soft)]">
              {c.section2Items.map((item) => (
                <li key={item.lead}>
                  <strong className="text-[var(--ink)]">{item.lead}</strong>{" "}
                  {item.body}
                </li>
              ))}
            </ul>
          </section>

          {/* Section 3 */}
          <section className="rounded-2xl border border-[var(--mist)]/85 bg-white p-5 shadow-2xs space-y-2.5">
            <h2 className="font-display text-base sm:text-lg font-bold text-[var(--ink)] border-b border-[var(--mist)]/60 pb-2">
              {c.section3Title}
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed text-[var(--ink-soft)]">
              {c.section3BeforePath}
              <strong>/profile</strong>
              {c.section3AfterPath}
            </p>
            <ul className="list-disc pl-4 space-y-1 text-xs sm:text-sm text-[var(--ink-soft)]">
              {c.section3Bullets.map((bullet) => (
                <li key={bullet}>{bullet}</li>
              ))}
            </ul>
          </section>

          {/* Section 4 */}
          <section className="rounded-2xl border border-[var(--mist)]/85 bg-white p-5 shadow-2xs space-y-2">
            <h2 className="font-display text-base sm:text-lg font-bold text-[var(--ink)] border-b border-[var(--mist)]/60 pb-2">
              {c.section4Title}
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed text-[var(--ink-soft)]">
              {c.section4Body}
            </p>
          </section>

          {/* Section 5 */}
          <section className="rounded-2xl border border-[var(--mist)]/85 bg-white p-5 shadow-2xs space-y-2">
            <h2 className="font-display text-base sm:text-lg font-bold text-[var(--ink)] border-b border-[var(--mist)]/60 pb-2">
              {c.section5Title}
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed text-[var(--ink-soft)]">
              {c.section5BeforeEmail}{" "}
              <a
                href="mailto:support@piu.ge"
                className="font-semibold text-[var(--moss)] hover:underline"
              >
                support@piu.ge
              </a>
              {c.section5AfterEmail}
            </p>
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
