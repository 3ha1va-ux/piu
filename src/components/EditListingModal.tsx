"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import type {
  AnimalType,
  ListingTone,
  PetListing,
  PetSex,
  TriState,
} from "@/data/listings-types";
import { findNearestLocalPlace } from "@/data/georgiaPlaces";
import {
  isLikelyImageFile,
  preparePhoto,
  TRI_STATE_OPTIONS,
} from "@/lib/listingForm";
import { supabase } from "@/lib/supabase";
import { useI18n, type Locale } from "@/lib/i18n";
import { markListingsDirty } from "@/lib/listingsFreshness";
import { trackFailureEvent } from "@/lib/trackAction";

const LocationPickerMap = dynamic(
  () => import("@/components/LocationPickerMap"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-[#d8e6df] text-xs font-medium text-[var(--moss)]">
        …
      </div>
    ),
  },
);

const SEX_OPTIONS: PetSex[] = ["მამალი", "მდედრი", "უცნობი"];

type PhotoSlot =
  | { kind: "existing"; url: string }
  | { kind: "new"; file: File; previewUrl: string };

type EditTab = "details" | "photos" | "location";

const COPY: Record<
  Locale,
  {
    title: string;
    subtitle: string;
    tabDetails: string;
    tabPhotos: string;
    tabLocation: string;
    nameLabel: string;
    nameOptional: string;
    namePlaceholder: string;
    phoneLabel: string;
    phonePlaceholder: string;
    rewardLabel: string;
    rewardPlaceholder: string;
    contactNameLabel: string;
    contactNamePlaceholder: string;
    socialLabel: string;
    socialPlaceholder: string;
    descriptionLabel: string;
    descriptionPlaceholder: string;
    photosHeading: string;
    photosHint: string;
    addPhotoBtn: string;
    processingPhoto: string;
    coverBadge: string;
    setCover: string;
    minOnePhoto: string;
    videoAttached: string;
    removeVideo: string;
    videoWillBeDeleted: string;
    undo: string;
    placeLabel: string;
    placePlaceholder: string;
    mapHint: string;
    errPhone: string;
    errName: string;
    errPlace: string;
    errOutsideGeorgia: string;
    errMinPhoto: string;
    errMaxPhotos: string;
    errImageOnly: string;
    errSession: string;
    errSave: string;
    errNetwork: string;
    saveBtn: string;
  }
> = {
  ka: {
    title: "განცხადების რედაქტირება",
    subtitle: "შეცვალეთ დეტალები, ფოტოები ან ლოკაცია რუკაზე",
    tabDetails: "დეტალები & კონტაქტი",
    tabPhotos: "ფოტოები",
    tabLocation: "ლოკაცია",
    nameLabel: "ცხოველის სახელი",
    nameOptional: "(არასავალდებულო)",
    namePlaceholder: "მაგ: ბობი, ფისო...",
    phoneLabel: "ტელეფონი *",
    phonePlaceholder: "5XX XX XX XX",
    rewardLabel: "ჯილდო (₾)",
    rewardPlaceholder: "მაგ: 200",
    contactNameLabel: "საკონტაქტო პირი",
    contactNamePlaceholder: "თქვენი სახელი",
    socialLabel: "Facebook / Instagram",
    socialPlaceholder: "პროფილის ბმული ან მომხმარებელი",
    descriptionLabel: "აღწერა და დამატებითი ნიშნები",
    descriptionPlaceholder: "აღწერეთ გამორჩეული ნიშნები, ხასიათი ან გარემოებები...",
    photosHeading: "ფოტოები (1–3)",
    photosHint: "დააჭირეთ ფოტოს მთავარ ფოტოდ ასარჩევად. წაშლილი ფოტოები ავტომატურად იშლება სერვერიდან.",
    addPhotoBtn: "+ ფოტოს დამატება",
    processingPhoto: "ფოტო მუშავდება...",
    coverBadge: "მთავარი",
    setCover: "მთავარად",
    minOnePhoto: "მინიმუმ 1 ფოტო სავალდებულოა",
    videoAttached: "ვიდეო ატვირთულია",
    removeVideo: "ვიდეოს წაშლა",
    videoWillBeDeleted: "ვიდეო წაიშლება შენახვის შემდეგ",
    undo: "გაუქმება",
    placeLabel: "მისამართი / უბანი *",
    placePlaceholder: "მაგ: თბილისი, ვაკე",
    mapHint: "დააჭირეთ რუკაზე წერტილის გადასატანად",
    errPhone: "მიუთითეთ სწორი ტელეფონის ნომერი (მინიმუმ 9 ციფრი).",
    errName: "მიუთითეთ ცხოველის სახელი.",
    errPlace: "მიუთითეთ ადგილი / ქალაქი.",
    errOutsideGeorgia: "მონიშნეთ ადგილი საქართველოს ფარგლებში.",
    errMinPhoto: "განცხადებას მინიმუმ 1 ფოტო უნდა ჰქონდეს.",
    errMaxPhotos: "მაქსიმუმ 3 ფოტოს ატვირთვაა შესაძლებელი.",
    errImageOnly: "აირჩიეთ სურათის ფაილები (JPG, PNG, WebP).",
    errSession: "სესია ვადაგასულია — გთხოვთ თავიდან გაიაროთ ავტორიზაცია.",
    errSave: "ცვლილებების შენახვა ვერ მოხერხდა.",
    errNetwork: "სერვერთან კავშირის შეცდომა. სცადეთ თავიდან.",
    saveBtn: "ცვლილებების შენახვა",
  },
  en: {
    title: "Edit listing",
    subtitle: "Update pet details, photos, or map location",
    tabDetails: "Details & Contact",
    tabPhotos: "Photos",
    tabLocation: "Location",
    nameLabel: "Pet name",
    nameOptional: "(optional)",
    namePlaceholder: "e.g. Bobby, Luna...",
    phoneLabel: "Phone *",
    phonePlaceholder: "5XX XX XX XX",
    rewardLabel: "Reward (GEL)",
    rewardPlaceholder: "e.g. 200",
    contactNameLabel: "Contact name",
    contactNamePlaceholder: "Your name",
    socialLabel: "Facebook / Instagram",
    socialPlaceholder: "Profile URL or username",
    descriptionLabel: "Description & distinctive marks",
    descriptionPlaceholder: "Describe distinctive marks, temperament, or circumstances...",
    photosHeading: "Photos (1–3)",
    photosHint: "Click a photo to set it as the cover. Removed photos are automatically deleted from storage.",
    addPhotoBtn: "+ Add photo",
    processingPhoto: "Processing photo...",
    coverBadge: "Cover",
    setCover: "Set cover",
    minOnePhoto: "At least 1 photo is required",
    videoAttached: "Video attached",
    removeVideo: "Remove video",
    videoWillBeDeleted: "Video will be removed on save",
    undo: "Undo",
    placeLabel: "Address / area *",
    placePlaceholder: "e.g. Tbilisi, Vake",
    mapHint: "Click anywhere on the map to move the pin",
    errPhone: "Please enter a valid phone number (at least 9 digits).",
    errName: "Please enter the pet's name.",
    errPlace: "Please enter the location / city.",
    errOutsideGeorgia: "Please pick a location within Georgia.",
    errMinPhoto: "Listing must have at least 1 photo.",
    errMaxPhotos: "Maximum 3 photos allowed.",
    errImageOnly: "Please select image files (JPG, PNG, WebP).",
    errSession: "Session expired — please sign in again.",
    errSave: "Failed to save changes.",
    errNetwork: "Server connection error. Please try again.",
    saveBtn: "Save changes",
  },
  ru: {
    title: "Редактирование объявления",
    subtitle: "Измените данные, фотографии или точку на карте",
    tabDetails: "Детали и контакты",
    tabPhotos: "Фото",
    tabLocation: "Локация",
    nameLabel: "Кличка животного",
    nameOptional: "(необязательно)",
    namePlaceholder: "Напр.: Бобби, Мурка...",
    phoneLabel: "Телефон *",
    phonePlaceholder: "5XX XX XX XX",
    rewardLabel: "Вознаграждение (₾)",
    rewardPlaceholder: "Напр.: 200",
    contactNameLabel: "Контактное лицо",
    contactNamePlaceholder: "Ваше имя",
    socialLabel: "Facebook / Instagram",
    socialPlaceholder: "Ссылка на профиль или ник",
    descriptionLabel: "Описание и особые приметы",
    descriptionPlaceholder: "Опишите особые приметы, характер или обстоятельства...",
    photosHeading: "Фотографии (1–3)",
    photosHint: "Нажмите на фото, чтобы сделать его главным. Удалённые фото автоматически удаляются из хранилища.",
    addPhotoBtn: "+ Добавить фото",
    processingPhoto: "Обработка фото...",
    coverBadge: "Главное",
    setCover: "Сделать главным",
    minOnePhoto: "Требуется минимум 1 фото",
    videoAttached: "Видео прикреплено",
    removeVideo: "Удалить видео",
    videoWillBeDeleted: "Видео будет удалено после сохранения",
    undo: "Отмена",
    placeLabel: "Адрес / район *",
    placePlaceholder: "Напр.: Тбилиси, Ваке",
    mapHint: "Нажмите на карту, чтобы переставить метку",
    errPhone: "Укажите корректный номер телефона (минимум 9 цифр).",
    errName: "Укажите кличку животного.",
    errPlace: "Укажите адрес / город.",
    errOutsideGeorgia: "Отметьте точку на территории Грузии.",
    errMinPhoto: "В объявлении должно быть минимум 1 фото.",
    errMaxPhotos: "Можно загрузить максимум 3 фото.",
    errImageOnly: "Выберите файлы изображений (JPG, PNG, WebP).",
    errSession: "Сессия истекла — войдите снова.",
    errSave: "Не удалось сохранить изменения.",
    errNetwork: "Ошибка соединения с сервером. Попробуйте снова.",
    saveBtn: "Сохранить изменения",
  },
};

export default function EditListingModal({
  listing,
  mode = "user",
  onClose,
  onSaved,
}: {
  listing: PetListing;
  mode?: "user" | "admin";
  onClose: () => void;
  onSaved: (updated: PetListing) => void;
}) {
  const { locale, t, sexLabel, triStateLabel, toneLabel, animalLabel } = useI18n();
  const isAdmin = mode === "admin";
  const copy = COPY[locale];
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<EditTab>("details");
  const [tone, setTone] = useState<ListingTone>(listing.tone || "lost");
  const [animal, setAnimal] = useState<AnimalType>(listing.animal || "ძაღლი");
  const [status, setStatus] = useState<string>(listing.status || "active");
  const [name, setName] = useState(
    listing.name === "უცნობი" ? "" : listing.name || "",
  );
  const [reward, setReward] = useState(listing.reward || "");
  const [contactPhone, setContactPhone] = useState(listing.contactPhone || "");
  const [contactName, setContactName] = useState(listing.contactName || "");
  const [contactSocial, setContactSocial] = useState(listing.contactSocial || "");
  const [description, setDescription] = useState(listing.description || "");
  const [breed, setBreed] = useState(listing.breed || "");
  const [color, setColor] = useState(listing.color || "");
  const [age, setAge] = useState(listing.age || "");
  const [sex, setSex] = useState<PetSex>(listing.sex || "უცნობი");
  const [hasCollar, setHasCollar] = useState<TriState>(
    listing.hasCollar || "უცნობი",
  );
  const [hasChip, setHasChip] = useState<TriState>(listing.hasChip || "უცნობი");
  const [eventDate, setEventDate] = useState(
    listing.eventDate ? listing.eventDate.slice(0, 10) : "",
  );

  // Location
  const [place, setPlace] = useState(listing.place || "");
  const [lat, setLat] = useState<number>(listing.lat);
  const [lng, setLng] = useState<number>(listing.lng);

  // Photos & Video
  const [slots, setSlots] = useState<PhotoSlot[]>(() =>
    (listing.photoUrls ?? []).slice(0, 3).map((url) => ({ kind: "existing", url })),
  );
  const [mainIdx, setMainIdx] = useState(() =>
    Math.min(
      Math.max(0, listing.mainPhotoIndex ?? 0),
      Math.max(0, (listing.photoUrls?.length ?? 1) - 1),
    ),
  );
  const [removeVideo, setRemoveVideo] = useState(false);
  const [processingPhotos, setProcessingPhotos] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const slotsRef = useRef<PhotoSlot[]>(slots);

  useEffect(() => {
    slotsRef.current = slots;
  }, [slots]);

  // Clean up any newly created object URLs on unmount
  useEffect(() => {
    return () => {
      for (const s of slotsRef.current) {
        if (s.kind === "new") URL.revokeObjectURL(s.previewUrl);
      }
    };
  }, []);

  // Close on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [saving, onClose]);

  const handleAddPhotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const imageFiles = Array.from(files).filter(isLikelyImageFile);
    if (imageFiles.length === 0) {
      setError(copy.errImageOnly);
      return;
    }
    const remaining = Math.max(0, 3 - slots.length);
    if (remaining <= 0) {
      setError(copy.errMaxPhotos);
      return;
    }

    setProcessingPhotos(true);
    setError(null);
    try {
      const prepared = await Promise.all(
        imageFiles.slice(0, remaining).map((f) => preparePhoto(f)),
      );
      const nextSlots: PhotoSlot[] = [
        ...slots,
        ...prepared.map((file): PhotoSlot => ({
          kind: "new",
          file,
          previewUrl: URL.createObjectURL(file),
        })),
      ].slice(0, 3);
      setSlots(nextSlots);
    } catch {
      setError(copy.errImageOnly);
    } finally {
      setProcessingPhotos(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleRemoveSlot = (idx: number) => {
    if (slots.length <= 1) {
      setError(copy.errMinPhoto);
      return;
    }
    const removed = slots[idx];
    if (removed?.kind === "new") {
      URL.revokeObjectURL(removed.previewUrl);
    }
    const next = slots.filter((_, i) => i !== idx);
    setSlots(next);
    if (idx === mainIdx) {
      setMainIdx(0);
    } else if (idx < mainIdx) {
      setMainIdx(Math.max(0, mainIdx - 1));
    }
    setError(null);
  };

  const handleMapPick = (nextLat: number, nextLng: number) => {
    if (
      nextLat < 40.6 ||
      nextLat > 43.9 ||
      nextLng < 39.2 ||
      nextLng > 47.2
    ) {
      setError(copy.errOutsideGeorgia);
      return;
    }
    setLat(nextLat);
    setLng(nextLng);
    setError(null);
    const nearest = findNearestLocalPlace(nextLat, nextLng);
    if (nearest) {
      setPlace(nearest.place);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const cleanPhone = contactPhone.trim();
    if (cleanPhone.replace(/\D/g, "").length < 9) {
      setTab("details");
      setError(copy.errPhone);
      return;
    }
    if (tone === "gift" && !name.trim()) {
      setTab("details");
      setError(copy.errName);
      return;
    }
    if (!place.trim()) {
      setTab("location");
      setError(copy.errPlace);
      return;
    }
    if (slots.length === 0) {
      setTab("photos");
      setError(copy.errMinPhoto);
      return;
    }

    try {
      setSaving(true);
      setError(null);

      let authHeaders: Record<string, string> = {};
      if (!isAdmin) {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!session?.access_token) {
          setError(copy.errSession);
          return;
        }
        authHeaders = { Authorization: `Bearer ${session.access_token}` };
      }

      const keptUrls: string[] = [];
      const newFiles: File[] = [];
      // Map final index order: existing kept photos first, then newly uploaded photos
      // Compute mapped mainPhotoIndex so the user's chosen cover stays exact!
      const orderedIndices: number[] = [];
      slots.forEach((slot, i) => {
        if (slot.kind === "existing") {
          keptUrls.push(slot.url);
          orderedIndices.push(i);
        }
      });
      slots.forEach((slot, i) => {
        if (slot.kind === "new") {
          newFiles.push(slot.file);
          orderedIndices.push(i);
        }
      });
      const mappedMainIdx = Math.max(0, orderedIndices.indexOf(mainIdx));

      const fd = new FormData();
      fd.set("id", listing.id);
      if (isAdmin) {
        fd.set("tone", tone);
        fd.set("animal", animal);
        fd.set("status", status);
      }
      fd.set("name", name.trim() || "უცნობი");
      fd.set("reward", tone === "lost" ? reward.trim() : "");
      fd.set("contactPhone", cleanPhone);
      fd.set("contactName", contactName.trim());
      fd.set("contactSocial", contactSocial.trim());
      fd.set("description", description.trim());
      fd.set("breed", breed.trim());
      fd.set("color", color.trim());
      fd.set("age", age.trim());
      fd.set("sex", sex);
      fd.set("hasCollar", hasCollar);
      fd.set("hasChip", hasChip);
      fd.set("eventDate", eventDate);
      fd.set("place", place.trim());
      fd.set("lat", String(lat));
      fd.set("lng", String(lng));
      fd.set("keptPhotoUrls", JSON.stringify(keptUrls));
      fd.set("mainPhotoIndex", String(mappedMainIdx));
      if (removeVideo) fd.set("removeVideo", "true");
      for (const f of newFiles) {
        fd.append("newPhotos", f);
      }

      const endpoint = isAdmin ? "/api/admin/listings" : "/api/listings/user";
      const res = await fetch(endpoint, {
        method: "PATCH",
        headers: authHeaders,
        body: fd,
      });

      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        listing?: PetListing;
        error?: string;
      } | null;

      if (res.ok && json?.listing) {
        markListingsDirty();
        onSaved(json.listing);
      } else {
        const msg = json?.error || copy.errSave;
        setError(msg);
        trackFailureEvent({
          context: "listing_edit",
          message: msg,
          status: res.status,
        });
      }
    } catch (err) {
      setError(copy.errNetwork);
      trackFailureEvent({
        context: "listing_edit",
        message: err instanceof Error ? err.message : copy.errNetwork,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-listing-title"
      onClick={() => !saving && onClose()}
      className="fixed inset-0 z-50 flex items-start justify-center p-3 sm:p-5 bg-black/55 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-3xl border border-[var(--mist)] bg-white shadow-2xl overflow-hidden my-auto flex flex-col max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2.5rem)]"
      >
        {/* Fixed Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 border-b border-[var(--mist)]/80 px-5 py-3.5 sm:px-6">
          <div className="min-w-0">
            <h2
              id="edit-listing-title"
              className="font-display text-lg font-bold text-[var(--ink)] truncate"
            >
              {copy.title}
            </h2>
            <p className="text-xs text-[var(--ink-soft)] truncate">
              {copy.subtitle}
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label={t.common.close}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--ink-soft)] hover:bg-[var(--paper)] hover:text-[var(--ink)] transition cursor-pointer"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Tab Bar */}
        <div className="shrink-0 flex items-center gap-1.5 border-b border-[var(--mist)]/70 bg-[var(--paper)]/40 px-5 py-2 sm:px-6">
          {(
            [
              { id: "details", label: copy.tabDetails },
              { id: "photos", label: `${copy.tabPhotos} (${slots.length}/3)` },
              { id: "location", label: copy.tabLocation },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? "bg-[var(--moss)] text-white shadow-2xs"
                    : "text-[var(--ink-soft)] hover:bg-white hover:text-[var(--ink)]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
          <div className="overflow-y-auto flex-1 px-5 py-4 sm:px-6 space-y-4">
            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                {error}
              </div>
            )}

            {/* TAB 1: Details & Contact */}
            {tab === "details" && (
              <div className="space-y-3.5">
                {isAdmin && (
                  <div className="rounded-2xl border border-moss/15 bg-paper/50 p-3.5 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                          სტატუსი (ტიპი)
                        </label>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(["lost", "found", "gift"] as ListingTone[]).map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setTone(opt)}
                              className={`h-9 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                                tone === opt
                                  ? "border-moss bg-moss text-white"
                                  : "border-moss/15 bg-white text-ink hover:bg-paper"
                              }`}
                            >
                              {toneLabel(opt)}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                          ცხოველი
                        </label>
                        <div className="grid grid-cols-2 gap-1.5">
                          {(["ძაღლი", "კატა"] as AnimalType[]).map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setAnimal(opt)}
                              className={`h-9 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                                animal === opt
                                  ? "border-moss bg-moss text-white"
                                  : "border-moss/15 bg-white text-ink hover:bg-paper"
                              }`}
                            >
                              {animalLabel(opt)}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                        ხილვადობა / მდგომარეობა
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        {[
                          { v: "active", label: "ხილული (აქტიური)" },
                          { v: "hidden", label: "დამალული" },
                          { v: "resolved", label: "ნაპოვნია" },
                          { v: "adopted", label: "გაჩუქდა" },
                        ].map((opt) => (
                          <button
                            key={opt.v}
                            type="button"
                            onClick={() => setStatus(opt.v)}
                            className={`h-8 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                              status === opt.v
                                ? "border-moss bg-moss text-white"
                                : "border-moss/15 bg-white text-ink-soft hover:text-ink"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                      {copy.nameLabel}{" "}
                      {tone !== "gift" && (
                        <span className="font-normal text-[var(--ink-soft)]">
                          {copy.nameOptional}
                        </span>
                      )}
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={copy.namePlaceholder}
                      className="h-10 w-full rounded-xl border border-[var(--mist)] bg-white px-3 text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                      {copy.phoneLabel}
                    </label>
                    <input
                      type="tel"
                      required
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      placeholder={copy.phonePlaceholder}
                      className="h-10 w-full rounded-xl border border-[var(--mist)] bg-white px-3 text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                      {t.detail.breed}
                    </label>
                    <input
                      type="text"
                      value={breed}
                      onChange={(e) => setBreed(e.target.value)}
                      className="h-10 w-full rounded-xl border border-[var(--mist)] bg-white px-3 text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                      {t.detail.color}
                    </label>
                    <input
                      type="text"
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      className="h-10 w-full rounded-xl border border-[var(--mist)] bg-white px-3 text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                      {t.detail.age}
                    </label>
                    <input
                      type="text"
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      className="h-10 w-full rounded-xl border border-[var(--mist)] bg-white px-3 text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                      {t.detail.sex}
                    </label>
                    <select
                      value={sex}
                      onChange={(e) => setSex(e.target.value as PetSex)}
                      className="h-10 w-full rounded-xl border border-[var(--mist)] bg-white px-3 text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)]"
                    >
                      {SEX_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {sexLabel(opt)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                      {t.detail.collar}
                    </label>
                    <select
                      value={hasCollar}
                      onChange={(e) => setHasCollar(e.target.value as TriState)}
                      className="h-10 w-full rounded-xl border border-[var(--mist)] bg-white px-3 text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)]"
                    >
                      {TRI_STATE_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {triStateLabel(opt)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                      {t.detail.chip}
                    </label>
                    <select
                      value={hasChip}
                      onChange={(e) => setHasChip(e.target.value as TriState)}
                      className="h-10 w-full rounded-xl border border-[var(--mist)] bg-white px-3 text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)]"
                    >
                      {TRI_STATE_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {triStateLabel(opt)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="min-w-0">
                    <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                      {t.detail.eventDate}
                    </label>
                    <input
                      type="date"
                      value={eventDate}
                      onChange={(e) => setEventDate(e.target.value)}
                      className="h-10 w-full min-w-0 max-w-full rounded-xl border border-[var(--mist)] bg-white px-3 text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)]"
                    />
                  </div>
                  {tone === "lost" && (
                    <div>
                      <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                        {copy.rewardLabel}
                      </label>
                      <input
                        type="text"
                        value={reward}
                        onChange={(e) => setReward(e.target.value)}
                        placeholder={copy.rewardPlaceholder}
                        className="h-10 w-full rounded-xl border border-[var(--mist)] bg-white px-3 text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)]"
                      />
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                      {copy.contactNameLabel}
                    </label>
                    <input
                      type="text"
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder={copy.contactNamePlaceholder}
                      className="h-10 w-full rounded-xl border border-[var(--mist)] bg-white px-3 text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                      {copy.socialLabel}
                    </label>
                    <input
                      type="text"
                      value={contactSocial}
                      onChange={(e) => setContactSocial(e.target.value)}
                      placeholder={copy.socialPlaceholder}
                      className="h-10 w-full rounded-xl border border-[var(--mist)] bg-white px-3 text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                    {copy.descriptionLabel}
                  </label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={copy.descriptionPlaceholder}
                    className="w-full rounded-xl border border-[var(--mist)] bg-white px-3 py-2 text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)] resize-none"
                  />
                </div>
              </div>
            )}

            {/* TAB 2: Photos & Video */}
            {tab === "photos" && (
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold text-[var(--ink)]">
                      {copy.photosHeading}
                    </p>
                    {slots.length < 3 && (
                      <button
                        type="button"
                        disabled={processingPhotos}
                        onClick={() => fileInputRef.current?.click()}
                        className="rounded-xl bg-[var(--moss)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--leaf)] transition cursor-pointer disabled:opacity-50"
                      >
                        {processingPhotos ? copy.processingPhoto : copy.addPhotoBtn}
                      </button>
                    )}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => handleAddPhotos(e.target.files)}
                    />
                  </div>
                  <p className="mt-1 text-xs text-[var(--ink-soft)]">
                    {copy.photosHint}
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  {slots.map((slot, i) => {
                    const src =
                      slot.kind === "existing" ? slot.url : slot.previewUrl;
                    const isCover = i === mainIdx;
                    return (
                      <div
                        key={slot.kind === "existing" ? slot.url : slot.previewUrl}
                        className={`relative aspect-square overflow-hidden rounded-2xl border-2 transition ${
                          isCover
                            ? "border-[var(--moss)] ring-2 ring-[var(--moss)]/25"
                            : "border-[var(--mist)]"
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={src}
                          alt=""
                          onClick={() => setMainIdx(i)}
                          className="h-full w-full object-cover cursor-pointer"
                        />
                        <button
                          type="button"
                          onClick={() => setMainIdx(i)}
                          className={`absolute bottom-2 left-2 rounded-lg px-2 py-0.5 text-[10px] font-bold shadow-xs cursor-pointer ${
                            isCover
                              ? "bg-[var(--moss)] text-white"
                              : "bg-black/60 text-white hover:bg-black/80"
                          }`}
                        >
                          {isCover ? `★ ${copy.coverBadge}` : copy.setCover}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveSlot(i)}
                          disabled={slots.length <= 1}
                          title={slots.length <= 1 ? copy.minOnePhoto : t.common.close}
                          className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white text-xs font-bold hover:bg-red-600 transition disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                        >
                          ✕
                        </button>
                      </div>
                    );
                  })}
                </div>

                {listing.videoUrl && (
                  <div className="overflow-hidden rounded-2xl border border-[var(--mist)] bg-white">
                    <div className="flex items-center justify-between gap-3 border-b border-[var(--mist)]/70 bg-[var(--paper)]/45 px-3.5 py-2.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <svg className="h-4 w-4 shrink-0 text-[var(--moss)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                        </svg>
                        <p className="text-xs font-semibold text-[var(--ink)] truncate">
                          {removeVideo ? copy.videoWillBeDeleted : copy.videoAttached}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setRemoveVideo((v) => !v)}
                        className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                          removeVideo
                            ? "bg-white border border-[var(--mist)] text-[var(--ink)] hover:bg-[var(--paper)]"
                            : "bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100"
                        }`}
                      >
                        {removeVideo ? copy.undo : copy.removeVideo}
                      </button>
                    </div>
                    <div className="relative bg-black">
                      <video
                        controls={!removeVideo}
                        playsInline
                        preload="metadata"
                        src={listing.videoUrl}
                        className={`block max-h-[240px] w-full bg-black object-contain transition ${
                          removeVideo ? "opacity-30 grayscale pointer-events-none" : ""
                        }`}
                      />
                      {removeVideo && (
                        <div className="absolute inset-0 flex items-center justify-center p-4">
                          <span className="rounded-xl bg-black/75 px-3.5 py-2 text-xs font-semibold text-white">
                            {copy.videoWillBeDeleted}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: Location Map */}
            {tab === "location" && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                    {copy.placeLabel}
                  </label>
                  <input
                    type="text"
                    required
                    value={place}
                    onChange={(e) => setPlace(e.target.value)}
                    placeholder={copy.placePlaceholder}
                    className="h-10 w-full rounded-xl border border-[var(--mist)] bg-white px-3 text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)]"
                  />
                </div>
                <p className="text-xs text-[var(--ink-soft)] flex items-center justify-between">
                  <span>{copy.mapHint}</span>
                  <span className="tabular-nums font-medium">
                    {lat.toFixed(5)}, {lng.toFixed(5)}
                  </span>
                </p>
                <div className="h-[280px] sm:h-[320px] w-full overflow-hidden rounded-2xl border border-[var(--mist)]">
                  <LocationPickerMap lat={lat} lng={lng} onPick={handleMapPick} />
                </div>
              </div>
            )}
          </div>

          {/* Fixed Footer */}
          <div className="shrink-0 flex items-center justify-end gap-2.5 border-t border-[var(--mist)]/80 bg-[var(--paper)]/30 px-5 py-3.5 sm:px-6">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="h-10 rounded-xl border border-[var(--mist)] bg-white px-4 text-xs sm:text-sm font-semibold text-[var(--ink-soft)] hover:bg-[var(--paper)] transition cursor-pointer"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={saving || processingPhotos}
              className="h-10 rounded-xl bg-[var(--moss)] hover:bg-[var(--leaf)] px-5 text-xs sm:text-sm font-semibold text-white shadow-sm transition active:scale-[0.99] disabled:opacity-50 cursor-pointer"
            >
              {saving ? t.common.saving : copy.saveBtn}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
