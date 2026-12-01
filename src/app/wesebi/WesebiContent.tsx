"use client";

import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { useI18n, type Locale } from "@/lib/i18n";

interface WarningCard {
  title: string;
  body: string;
}

interface RuleItem {
  lead: string;
  body: string;
}

interface WesebiCopy {
  heading: string;
  subtitle: string;
  warningTitle: string;
  warningCards: WarningCard[];
  section1Title: string;
  section1Items: RuleItem[];
  section2Title: string;
  section2Items: RuleItem[];
  section3Title: string;
  section3BeforeLink: string;
  section3LinkLabel: string;
  section3Middle: string;
  section3ActionFound: string;
  section3Or: string;
  section3ActionAdopted: string;
  section3After: string;
  section3Note: string;
  profileButton: string;
}

const COPY: Record<Locale, WesebiCopy> = {
  ka: {
    heading: "საიტის წესები და უსაფრთხოება",
    subtitle:
      "გთხოვთ გაეცნოთ პირობებს თქვენი და შინაური ცხოველების უსაფრთხოებისთვის",
    warningTitle: "მნიშვნელოვანი გაფრთხილება: თავდაცვა თაღლითებისგან",
    warningCards: [
      {
        title: "არ გადარიცხოთ თანხა წინასწარ",
        body: "არასდროს ჩარიცხოთ ჯილდო წინასწარ არც საბანკო ბარათზე და არც სწრაფი გადახდის აპარატით.",
      },
      {
        title: "ჯილდო მხოლოდ პირისპირ",
        body: "ჯილდო გადაეცით მხოლოდ მას შემდეგ, რაც ცხოველს პირადად ნახავთ და ჩაიბარებთ.",
      },
      {
        title: "მოითხოვეთ ფოტო/ვიდეო დასტური",
        body: "შეხვედრამდე სთხოვეთ მპოვნელს ახალი ფოტოს ან მოკლე ვიდეოს გამოგზავნა კონკრეტული ნიშნით.",
      },
    ],
    section1Title: "1. განთავსების წესები",
    section1Items: [
      {
        lead: "არაკომერციული პლატფორმა:",
        body: "იკრძალება ცხოველებით ვაჭრობა და გასაყიდი განცხადებები. დაშვებულია მხოლოდ დაკარგული, ნაპოვნი და უსასყიდლოდ გასაჩუქებელი ცხოველები.",
      },
      {
        lead: "ზუსტი ლოკაცია და რეალური ფოტო:",
        body: "მიუთითეთ რეალური ფოტო და ზუსტი ადგილი რუკაზე.",
      },
      {
        lead: "დუბლიკატების გარეშე:",
        body: "ერთი და იმავე ცხოველის განცხადების ხელოვნურად გამრავლება იკრძალება.",
      },
    ],
    section2Title: "2. უსაფრთხო შეხვედრა",
    section2Items: [
      {
        lead: "საჯარო ადგილი:",
        body: "შეხვედრა დაგეგმეთ განათებულ, ხალხმრავალ ადგილას (მაგ. ვეტერინარულ კლინიკასთან ან მეტროსთან).",
      },
      {
        lead: "ჩიპის უფასო შემოწმება:",
        body: "უახლოეს ვეტ-კლინიკაში შესაძლებელია ჩიპის უფასო სკანირება პატრონის იდენტიფიცირებისთვის.",
      },
      {
        lead: "თანმხლები პირი:",
        body: "უცნობ პირთან შეხვედრისას სასურველია თან გახლდეთ ოჯახის წევრი ან მეგობარი.",
      },
    ],
    section3Title: "3. სტატუსის განახლება",
    section3BeforeLink:
      "როგორც კი ცხოველი დაუბრუნდება სახლს ან იპოვის ახალ ოჯახს, შედით",
    section3LinkLabel: "პირად კაბინეტში",
    section3Middle: "და დააჭირეთ ღილაკს",
    section3ActionFound: "„მონიშვნა ნაპოვნად“",
    section3Or: "ან",
    section3ActionAdopted: "„მონიშვნა გაჩუქებულად“",
    section3After: ".",
    section3Note:
      "ეს განტვირთავს აქტიურ რუკას და თქვენს შემთხვევას გადაიტანს ბედნიერი ისტორიების არქივში.",
    profileButton: "პირად კაბინეტში გადასვლა →",
  },
  en: {
    heading: "Site Rules & Safety",
    subtitle: "Please review these guidelines to keep yourself and pets safe",
    warningTitle: "Important Warning: Protect Yourself from Scammers",
    warningCards: [
      {
        title: "Never send money in advance",
        body: "Never transfer a reward upfront — neither to a bank card nor via a payment terminal.",
      },
      {
        title: "Reward in person only",
        body: "Hand over any reward only after you have seen and safely received your pet in person.",
      },
      {
        title: "Ask for photo/video proof",
        body: "Before meeting, ask the finder to send a fresh photo or short video showing a specific identifying detail.",
      },
    ],
    section1Title: "1. Posting Rules",
    section1Items: [
      {
        lead: "Non-commercial platform:",
        body: "Selling animals or posting commercial ads is strictly prohibited. Only lost, found, and free adoption listings are allowed.",
      },
      {
        lead: "Accurate location & real photo:",
        body: "Upload a real photo of the animal and pin the accurate location on the map.",
      },
      {
        lead: "No duplicate listings:",
        body: "Artificially reposting or duplicating listings for the same animal is not allowed.",
      },
    ],
    section2Title: "2. Safe Meetup",
    section2Items: [
      {
        lead: "Public location:",
        body: "Arrange to meet in a well-lit, busy public place (such as near a veterinary clinic or metro station).",
      },
      {
        lead: "Free microchip check:",
        body: "You can scan for a microchip free of charge at the nearest vet clinic to verify ownership.",
      },
      {
        lead: "Bring someone with you:",
        body: "When meeting a stranger, it is best to bring a family member or friend along.",
      },
    ],
    section3Title: "3. Updating Status",
    section3BeforeLink:
      "As soon as the pet returns home or finds a new family, go to",
    section3LinkLabel: "your profile",
    section3Middle: "and click",
    section3ActionFound: '"Mark as Found"',
    section3Or: "or",
    section3ActionAdopted: '"Mark as Adopted"',
    section3After: ".",
    section3Note:
      "This keeps the active map uncluttered and moves your case into the happy stories archive.",
    profileButton: "Go to Profile →",
  },
  ru: {
    heading: "Правила сайта и безопасность",
    subtitle:
      "Пожалуйста, ознакомьтесь с правилами ради вашей безопасности и безопасности питомцев",
    warningTitle: "Важное предупреждение: защита от мошенников",
    warningCards: [
      {
        title: "Не переводите деньги заранее",
        body: "Никогда не отправляйте вознаграждение заранее — ни на банковскую карту, ни через платежный терминал.",
      },
      {
        title: "Вознаграждение только при встрече",
        body: "Передавайте вознаграждение только после того, как лично увидите и заберете своего питомца.",
      },
      {
        title: "Запросите фото- или видеоподтверждение",
        body: "Перед встречей попросите нашедшего прислать свежее фото или короткое видео с конкретной приметой.",
      },
    ],
    section1Title: "1. Правила размещения",
    section1Items: [
      {
        lead: "Некоммерческая платформа:",
        body: "Продажа животных и коммерческие объявления запрещены. Разрешены только объявления о пропавших, найденных и отдаваемых в добрые руки животных.",
      },
      {
        lead: "Точная локация и реальное фото:",
        body: "Загружайте реальное фото животного и указывайте точное место на карте.",
      },
      {
        lead: "Без дубликатов:",
        body: "Запрещено искусственно дублировать объявления об одном и том же животном.",
      },
    ],
    section2Title: "2. Безопасная встреча",
    section2Items: [
      {
        lead: "Общественное место:",
        body: "Назначайте встречу в хорошо освещенном людном месте (например, у ветклиники или станции метро).",
      },
      {
        lead: "Бесплатная проверка чипа:",
        body: "В ближайшей ветклинике можно бесплатно просканировать микрочип для подтверждения владельца.",
      },
      {
        lead: "Возьмите сопровождающего:",
        body: "На встречу с незнакомым человеком лучше приходить с членом семьи или другом.",
      },
    ],
    section3Title: "3. Обновление статуса",
    section3BeforeLink:
      "Как только питомец вернется домой или найдет новую семью, зайдите в",
    section3LinkLabel: "личный кабинет",
    section3Middle: "и нажмите",
    section3ActionFound: "«Отметить как найденного»",
    section3Or: "или",
    section3ActionAdopted: "«Отметить как пристроенного»",
    section3After: ".",
    section3Note:
      "Это освободит активную карту и перенесет вашу историю в архив счастливых случаев.",
    profileButton: "Перейти в личный кабинет →",
  },
};

export default function WesebiContent() {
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
          <p className="text-xs sm:text-sm text-[var(--ink-soft)]">
            {c.subtitle}
          </p>
        </div>

        <div className="space-y-4">
          {/* Anti-Scam Warning Banner */}
          <div className="rounded-2xl bg-amber-50/95 border border-amber-300 p-4 sm:p-5 text-amber-950">
            <div className="flex items-center gap-2 font-bold text-sm sm:text-base text-amber-900">
              <svg
                className="h-5 w-5 text-amber-600 shrink-0"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                />
              </svg>
              <span>{c.warningTitle}</span>
            </div>
            <div className="mt-2.5 grid gap-3 md:grid-cols-3 text-xs sm:text-sm leading-relaxed text-amber-950/90">
              {c.warningCards.map((card) => (
                <div
                  key={card.title}
                  className="rounded-xl bg-white/70 border border-amber-200/80 p-3"
                >
                  <strong className="block text-amber-950">{card.title}</strong>
                  {card.body}
                </div>
              ))}
            </div>
          </div>

          {/* 3-Column Rules Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Section 1 */}
            <section className="rounded-2xl border border-[var(--mist)]/85 bg-white p-5 shadow-2xs space-y-3">
              <h2 className="font-display text-base sm:text-lg font-bold text-[var(--ink)] border-b border-[var(--mist)]/60 pb-2.5">
                {c.section1Title}
              </h2>
              <ul className="space-y-2 text-xs sm:text-sm leading-relaxed text-[var(--ink-soft)]">
                {c.section1Items.map((item) => (
                  <li key={item.lead}>
                    <strong className="text-[var(--ink)]">{item.lead}</strong>{" "}
                    {item.body}
                  </li>
                ))}
              </ul>
            </section>

            {/* Section 2 */}
            <section className="rounded-2xl border border-[var(--mist)]/85 bg-white p-5 shadow-2xs space-y-3">
              <h2 className="font-display text-base sm:text-lg font-bold text-[var(--ink)] border-b border-[var(--mist)]/60 pb-2.5">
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
            <section className="rounded-2xl border border-[var(--mist)]/85 bg-white p-5 shadow-2xs space-y-3 flex flex-col justify-between">
              <div className="space-y-3">
                <h2 className="font-display text-base sm:text-lg font-bold text-[var(--ink)] border-b border-[var(--mist)]/60 pb-2.5">
                  {c.section3Title}
                </h2>
                <p className="text-xs sm:text-sm leading-relaxed text-[var(--ink-soft)]">
                  {c.section3BeforeLink}{" "}
                  <Link
                    href="/profile"
                    className="text-[var(--moss)] underline font-semibold"
                  >
                    {c.section3LinkLabel}
                  </Link>{" "}
                  {c.section3Middle}{" "}
                  <strong>{c.section3ActionFound}</strong> {c.section3Or}{" "}
                  <strong>{c.section3ActionAdopted}</strong>
                  {c.section3After}
                </p>
                <p className="text-xs leading-relaxed text-[var(--ink-soft)]">
                  {c.section3Note}
                </p>
              </div>

              <Link
                href="/profile"
                className="inline-flex h-9.5 items-center justify-center rounded-xl bg-[var(--paper)] hover:bg-[var(--mist)]/50 border border-[var(--mist)] px-4 text-xs font-semibold text-[var(--ink)] transition"
              >
                {c.profileButton}
              </Link>
            </section>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
