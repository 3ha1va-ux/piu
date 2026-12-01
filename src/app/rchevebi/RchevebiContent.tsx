"use client";

import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { useI18n, type Locale } from "@/lib/i18n";

interface EmergencyContact {
  title: string;
  phone: string;
  desc: string;
  badge: string;
}

interface LostStep {
  n: string;
  title: string;
  text: string;
}

interface FoundTip {
  lead: string;
  body: string;
}

interface RchevebiCopy {
  heading: string;
  subtitle: string;
  addListing: string;
  lostHeading: string;
  lostBadge: string;
  lostSteps: LostStep[];
  foundHeading: string;
  foundBadge: string;
  foundTips: FoundTip[];
  hotlinesHeading: string;
  emergencyContacts: EmergencyContact[];
}

const COPY: Record<Locale, RchevebiCopy> = {
  ka: {
    heading: "რჩევები: რა ვქნათ დაკარგვის ან პოვნისას?",
    subtitle:
      "პრაქტიკული მოქმედების გეგმა, რომელიც ცხოველის პოვნის შანსს მნიშვნელოვნად ზრდის",
    addListing: "+ განცხადების დამატება",
    lostHeading: "პირველი 24 საათის ოქროს წესები",
    lostBadge: "თუ დაგეკარგათ",
    lostSteps: [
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
    ],
    foundHeading: "თუ ქუჩაში იპოვეთ ცხოველი",
    foundBadge: "თუ იპოვეთ",
    foundTips: [
      {
        lead: "შეამოწმეთ piu.ge-ს რუკა იმავე უბანში:",
        body: "დიდი ალბათობით პატრონს უკვე განთავსებული აქვს „დაკარგული“ განცხადება.",
      },
      {
        lead: "შეამოწმეთ ყელსაბამი და ჩიპი:",
        body: "ნებისმიერ ვეტერინარულ კლინიკაში ჩიპის სკანირება უფასოა და წამებში აჩვენებს პატრონის კონტაქტს.",
      },
      {
        lead: "დაამატეთ „ნაპოვნი“ განცხადება:",
        body: "გადაუღეთ ფოტო და მონიშნეთ ადგილი რუკაზე.",
      },
    ],
    hotlinesHeading: "ცხელი ხაზები და კონტაქტები",
    emergencyContacts: [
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
    ],
  },
  en: {
    heading: "Advice: What to Do If a Pet Is Lost or Found?",
    subtitle:
      "A practical action plan that significantly increases the chances of bringing a pet home",
    addListing: "+ Post a Listing",
    lostHeading: "Golden Rules for the First 24 Hours",
    lostBadge: "If lost",
    lostSteps: [
      {
        n: "1",
        title: "Post a listing on piu.ge immediately",
        text: "Pin the exact location on the map, upload a clear photo, and include your phone number — it becomes visible in your neighborhood within seconds.",
      },
      {
        n: "2",
        title: "Print an A4 search poster from the site",
        text: 'Open your listing and click the "Poster" button. Put up the ready-to-print A4 flyer with a QR code within a 500-meter radius of where your pet went missing: near shops, bus stops, and building entrances.',
      },
      {
        n: "3",
        title: "Alert people in the neighborhood",
        text: "Talk to building concierges, street cleaners, couriers, and local dog owners — they are the ones most likely to spot an unfamiliar animal.",
      },
      {
        n: "4",
        title: "Check with the municipal shelter",
        text: "Call 032 2 421 424 and ask whether a similar animal from your neighborhood has been brought in over the past few hours.",
      },
      {
        n: "5",
        title: "Search quietly at night (03:00 – 05:00)",
        text: "Looking for a frightened dog or cat works best in the quiet hours before dawn: your pet can hear a familiar voice from afar, and you are more likely to hear them from a hiding spot.",
      },
    ],
    foundHeading: "If You Found an Animal on the Street",
    foundBadge: "If found",
    foundTips: [
      {
        lead: "Check the piu.ge map in the same area:",
        body: 'There is a high chance the owner has already posted a "Lost" listing nearby.',
      },
      {
        lead: "Check for a collar and microchip:",
        body: "Microchip scanning is free at any veterinary clinic in Georgia and reveals the owner's contact details in seconds.",
      },
      {
        lead: 'Post a "Found" listing:',
        body: "Take a clear photo and mark the exact spot on the map.",
      },
    ],
    hotlinesHeading: "Hotlines & Emergency Contacts",
    emergencyContacts: [
      {
        title: "Tbilisi Animal Monitoring Agency",
        phone: "032 2 421 424",
        desc: "Official municipal service for lost or injured animals.",
        badge: "Official",
      },
      {
        title: "Emergency Response Service (112)",
        phone: "112",
        desc: "For urgent situations when an animal is in immediate danger.",
        badge: "24/7",
      },
      {
        title: "Veterinary Clinics (Microchip Scan)",
        phone: "Nearest clinic",
        desc: "Checking for a microchip is free at all veterinary clinics across Georgia.",
        badge: "Free",
      },
    ],
  },
  ru: {
    heading: "Советы: что делать, если питомец пропал или найден?",
    subtitle:
      "Практический план действий, который значительно повышает шансы вернуть питомца домой",
    addListing: "+ Добавить объявление",
    lostHeading: "Золотые правила первых 24 часов",
    lostBadge: "Если пропал",
    lostSteps: [
      {
        n: "1",
        title: "Сразу разместите объявление на piu.ge",
        text: "Отметьте точную точку на карте, загрузите четкое фото и укажите номер телефона — объявление за секунды станет видимым в вашем районе.",
      },
      {
        n: "2",
        title: "Распечатайте поисковый постер A4 с сайта",
        text: "На странице вашего объявления нажмите кнопку «Постер». Расклейте готовый плакат A4 с QR-кодом в радиусе 500 метров от места пропажи: у магазинов, остановок и подъездов.",
      },
      {
        n: "3",
        title: "Предупредите жителей района",
        text: "Поговорите с консьержами, дворниками, курьерами и другими владельцами собак — именно они чаще всего замечают незнакомых животных.",
      },
      {
        n: "4",
        title: "Проверьте муниципальный приют",
        text: "Позвоните по номеру 032 2 421 424 и уточните, не привозили ли похожее животное из вашего района в последние часы.",
      },
      {
        n: "5",
        title: "Тихий ночной поиск (с 03:00 до 05:00)",
        text: "Искать напуганную собаку или кошку эффективнее всего глубокой ночью в тишине: животное издалека услышит знакомый голос, а вы сможете услышать его из укрытия.",
      },
    ],
    foundHeading: "Если вы нашли животное на улице",
    foundBadge: "Если нашли",
    foundTips: [
      {
        lead: "Проверьте карту piu.ge в этом же районе:",
        body: "С большой вероятностью владелец уже разместил объявление о пропаже.",
      },
      {
        lead: "Проверьте ошейник и микрочип:",
        body: "Сканирование чипа бесплатно в любой ветклинике Грузии и за секунды покажет контакты владельца.",
      },
      {
        lead: "Добавьте объявление «Найден»:",
        body: "Сделайте фото и отметьте место находки на карте.",
      },
    ],
    hotlinesHeading: "Горячие линии и контакты",
    emergencyContacts: [
      {
        title: "Агентство мониторинга животных Тбилиси",
        phone: "032 2 421 424",
        desc: "Официальная муниципальная служба для пропавших или пострадавших животных.",
        badge: "Официально",
      },
      {
        title: "Служба экстренной помощи (112)",
        phone: "112",
        desc: "Для экстренных случаев, когда животное находится в опасности.",
        badge: "24/7",
      },
      {
        title: "Ветеринарные клиники (сканирование чипа)",
        phone: "Ближайшая клиника",
        desc: "Проверка наличия микрочипа бесплатна во всех ветклиниках Грузии.",
        badge: "Бесплатно",
      },
    ],
  },
};

export default function RchevebiContent() {
  const { locale } = useI18n();
  const c = COPY[locale] ?? COPY.ka;

  return (
    <div className="flex min-h-screen flex-col bg-[linear-gradient(180deg,#e5efe9_0%,#eef4f0_260px,#eef4f0_100%)] text-[var(--ink)]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-4 sm:px-6 md:py-5">
        {/* Compact Header */}
        <div className="mb-5 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1.5 border-b border-[var(--mist)]/80 pb-3.5">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink)]">
              {c.heading}
            </h1>
            <p className="mt-0.5 text-xs sm:text-sm text-[var(--ink-soft)]">
              {c.subtitle}
            </p>
          </div>
          <Link
            href="/gancxadeba"
            className="inline-flex h-9 self-start sm:self-auto shrink-0 items-center gap-1.5 rounded-xl bg-[var(--moss)] hover:bg-[var(--leaf)] px-4 text-xs font-semibold text-white transition shadow-2xs"
          >
            <span>{c.addListing}</span>
          </Link>
        </div>

        {/* 2-Column Structured Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_1fr] gap-4 items-start">
          {/* Left Column: If Pet is Lost */}
          <section className="rounded-2xl border border-[var(--mist)]/85 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--mist)]/60 pb-3">
              <h2 className="font-display text-lg sm:text-xl font-bold text-[var(--ink)]">
                {c.lostHeading}
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-[11px] font-semibold text-rose-800 shrink-0">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                <span>{c.lostBadge}</span>
              </span>
            </div>

            <div className="space-y-3.5">
              {c.lostSteps.map((s) => (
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
                  {c.foundHeading}
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 shrink-0">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  <span>{c.foundBadge}</span>
                </span>
              </div>

              <ul className="space-y-2.5 text-xs sm:text-sm leading-relaxed text-[var(--ink-soft)]">
                {c.foundTips.map((tip) => (
                  <li key={tip.lead} className="flex gap-2">
                    <span className="text-[var(--moss)] font-bold">•</span>
                    <span>
                      <strong className="text-[var(--ink)]">{tip.lead}</strong>{" "}
                      {tip.body}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Emergency Hotlines */}
            <section className="rounded-2xl border border-[var(--mist)]/85 bg-white p-5 sm:p-6 shadow-2xs space-y-3">
              <h2 className="font-display text-base sm:text-lg font-bold text-[var(--ink)] border-b border-[var(--mist)]/60 pb-2.5">
                {c.hotlinesHeading}
              </h2>

              <div className="space-y-2.5">
                {c.emergencyContacts.map((contact) => {
                  const isDialable = /\d/.test(contact.phone);
                  return (
                    <div
                      key={contact.title}
                      className="p-3 rounded-xl bg-[var(--paper)]/70 border border-[var(--mist)]/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="font-semibold text-xs sm:text-sm text-[var(--ink)]">
                            {contact.title}
                          </h3>
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                            {contact.badge}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--ink-soft)] mt-0.5">
                          {contact.desc}
                        </p>
                      </div>

                      {isDialable ? (
                        <a
                          href={`tel:${contact.phone.replace(/\s+/g, "")}`}
                          className="px-3 py-1.5 rounded-lg bg-[var(--moss)] hover:bg-[var(--leaf)] text-white text-xs font-semibold shrink-0 transition text-center tabular-nums"
                        >
                          {contact.phone}
                        </a>
                      ) : (
                        <span className="px-3 py-1.5 rounded-lg bg-white border border-[var(--mist)] text-[var(--ink)] text-xs font-semibold shrink-0 text-center">
                          {contact.phone}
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
