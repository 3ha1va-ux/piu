"use client";

import Link from "next/link";
import { useI18n, type Locale } from "@/lib/i18n";

const COPY: Record<
  Locale,
  {
    eyebrow: string;
    heading: string;
    subtext: string;
    steps: { n: string; title: string; text: string }[];
    ctaTitle: string;
    ctaText: string;
    ctaBtn: string;
  }
> = {
  ka: {
    eyebrow: "პროცესი",
    heading: "რუკა არის მთავარი",
    subtext:
      "ყველა განცხადება ჩანს რუკაზე — ძებნა იწყება იქიდან, სადაც ცხოველი დაიკარგა ან მოიძებნა.",
    steps: [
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
    ],
    ctaTitle: "დაამატე განცხადება რუკაზე",
    ctaText:
      "ატვირთე ფოტო, მონიშნე ადგილი და დატოვე კონტაქტი — განცხადება მყისიერად გამოჩნდება რუკაზე.",
    ctaBtn: "+ განცხადების დამატება",
  },
  en: {
    eyebrow: "How it works",
    heading: "The map comes first",
    subtext:
      "Every listing appears directly on the map — the search begins right where the pet was lost or found.",
    steps: [
      {
        n: "01",
        title: "Post a listing",
        text: "Upload photos and pin the location on the map — lost, found, or for adoption.",
      },
      {
        n: "02",
        title: "Explore the map",
        text: "Browse every active report across Georgia and filter by status or pet type.",
      },
      {
        n: "03",
        title: "Reunite",
        text: "Contact the owner or finder directly and help bring the pet back home.",
      },
    ],
    ctaTitle: "Add your listing to the map",
    ctaText:
      "Upload a photo, drop a pin, and leave your contact — your listing goes live on the map immediately.",
    ctaBtn: "+ Add listing",
  },
  ru: {
    eyebrow: "Как это работает",
    heading: "Карта — это главное",
    subtext:
      "Каждое объявление отображается на карте — поиск начинается там, где питомец пропал или был найден.",
    steps: [
      {
        n: "01",
        title: "Объявление",
        text: "Загрузите фото и отметьте точку на карте — пропал, найден или в добрые руки.",
      },
      {
        n: "02",
        title: "Карта",
        text: "Смотрите все случаи по всей Грузии и фильтруйте по статусу и виду животного.",
      },
      {
        n: "03",
        title: "Встреча",
        text: "Свяжитесь напрямую и помогите вернуть питомца домой.",
      },
    ],
    ctaTitle: "Добавьте объявление на карту",
    ctaText:
      "Загрузите фото, укажите место и контакты — объявление сразу появится на карте.",
    ctaBtn: "+ Добавить объявление",
  },
};

export default function HomeMarketingSection() {
  const { locale } = useI18n();
  const c = COPY[locale] ?? COPY.ka;

  return (
    <>
      <section
        id="how"
        className="section-wash hidden py-12 md:block md:py-16"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-lake">
                {c.eyebrow}
              </p>
              <h2 className="mt-1.5 font-[family-name:var(--font-display)] text-2xl font-semibold text-ink md:text-3xl">
                {c.heading}
              </h2>
            </div>
            <p className="max-w-md text-sm text-ink-soft">{c.subtext}</p>
          </div>

          <ol className="mt-8 grid gap-6 md:grid-cols-3">
            {c.steps.map((step) => (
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

      <section id="cta" className="hidden bg-paper py-10 md:block md:py-12">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6 rounded-2xl border border-moss/10 bg-white p-6 md:px-8 md:py-7 shadow-2xs">
            <div>
              <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold text-ink md:text-3xl">
                {c.ctaTitle}
              </h2>
              <p className="mt-1.5 max-w-xl text-sm text-ink-soft">
                {c.ctaText}
              </p>
            </div>
            <Link
              href="/gancxadeba"
              className="inline-flex h-11 shrink-0 items-center justify-center rounded-xl bg-moss px-6 text-sm font-semibold text-white transition hover:bg-leaf"
            >
              {c.ctaBtn}
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
