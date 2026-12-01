"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type {
  AnimalType,
  ListingTone,
  PetSex,
  TriState,
} from "@/data/listings-types";
import { ka, type Dictionary } from "./ka";
import { en } from "./en";
import { ru } from "./ru";

export type Locale = "ka" | "en" | "ru";
export const LOCALES: Locale[] = ["ka", "en", "ru"];

const STORAGE_KEY = "piu.locale";

const DICTIONARIES: Record<Locale, Dictionary> = {
  ka,
  en,
  ru,
};

export function isLocale(value: unknown): value is Locale {
  return value === "ka" || value === "en" || value === "ru";
}

export function getDictionary(locale: Locale): Dictionary {
  return DICTIONARIES[locale] ?? ka;
}

export function getToneLabel(locale: Locale, tone: ListingTone): string {
  return getDictionary(locale).enums.tone[tone];
}

export function getAnimalLabel(locale: Locale, animal: AnimalType): string {
  return getDictionary(locale).enums.animal[animal];
}

export function getCaption(
  locale: Locale,
  animal: AnimalType,
  tone: ListingTone,
): string {
  const key = `${tone}_${animal}` as keyof Dictionary["enums"]["caption"];
  return getDictionary(locale).enums.caption[key];
}

export function getSexLabel(locale: Locale, sex?: PetSex | string): string {
  if (!sex) return getDictionary(locale).enums.sex.უცნობი;
  const map = getDictionary(locale).enums.sex;
  return (map as Record<string, string>)[sex] ?? sex;
}

export function getTriStateLabel(
  locale: Locale,
  value?: TriState | string,
): string {
  if (!value) return getDictionary(locale).enums.triState.უცნობი;
  const map = getDictionary(locale).enums.triState;
  return (map as Record<string, string>)[value] ?? value;
}

interface I18nContextType {
  locale: Locale;
  setLocale: (next: Locale) => void;
  t: Dictionary;
  toneLabel: (tone: ListingTone) => string;
  animalLabel: (animal: AnimalType) => string;
  caption: (animal: AnimalType, tone: ListingTone) => string;
  sexLabel: (sex?: PetSex | string) => string;
  triStateLabel: (value?: TriState | string) => string;
}

const I18nContext = createContext<I18nContextType | undefined>(undefined);

function readStoredLocale(): Locale {
  if (typeof window === "undefined") return "ka";
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isLocale(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return "ka";
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("ka");

  useEffect(() => {
    const stored = readStoredLocale();
    if (stored !== "ka") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLocaleState(stored);
    }
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = locale;
    }
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const value = useMemo<I18nContextType>(() => {
    const t = getDictionary(locale);
    return {
      locale,
      setLocale,
      t,
      toneLabel: (tone) => t.enums.tone[tone],
      animalLabel: (animal) => t.enums.animal[animal],
      caption: (animal, tone) => getCaption(locale, animal, tone),
      sexLabel: (sex) => getSexLabel(locale, sex),
      triStateLabel: (v) => getTriStateLabel(locale, v),
    };
  }, [locale, setLocale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextType {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    // Safe fallback if ever rendered outside provider
    const t = ka;
    return {
      locale: "ka",
      setLocale: () => {},
      t,
      toneLabel: (tone) => t.enums.tone[tone],
      animalLabel: (animal) => t.enums.animal[animal],
      caption: (animal, tone) => getCaption("ka", animal, tone),
      sexLabel: (sex) => getSexLabel("ka", sex),
      triStateLabel: (v) => getTriStateLabel("ka", v),
    };
  }
  return ctx;
}
