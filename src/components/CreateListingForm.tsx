"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ListingTone } from "@/data/listings-types";
import { findNearestLocalPlace } from "@/data/georgiaPlaces";
import { useUserAuth } from "@/lib/userAuthContext";
import { supabase } from "@/lib/supabase";
import { TONE_LABELS } from "@/lib/markerStyles";
import {
  emptyListingForm,
  FORM_STEPS,
  marksFieldLabel,
  placeFieldLabel,
  preparePhoto,
  TRI_STATE_OPTIONS,
  validateStep,
  type ListingFormState,
} from "@/lib/listingForm";

type PlaceSuggestion = {
  label: string;
  place: string;
  lat: number;
  lng: number;
  source: "local" | "osm";
};

const LocationPickerMap = dynamic(() => import("@/components/LocationPickerMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center bg-[#d8e6df] text-sm text-moss">
      რუკა იტვირთება…
    </div>
  ),
});

const TONE_OPTIONS: ListingTone[] = ["lost", "gift", "found"];
const ANIMAL_OPTIONS = ["ძაღლი", "კატა"] as const;
const SEX_OPTIONS = ["მამალი", "მდედრი", "უცნობი"] as const;
const LISTING_DRAFT_KEY = "piu_listing_draft_v1";

type SerializableListingFields = Omit<
  ListingFormState,
  "photos" | "mainPhotoIndex" | "video"
>;

type ListingDraftPayload = {
  step: number;
  form: Partial<SerializableListingFields>;
};

function serializeDraft(step: number, form: ListingFormState): ListingDraftPayload {
  return {
    step,
    form: {
      tone: form.tone,
      animal: form.animal,
      name: form.name,
      description: form.description,
      sex: form.sex,
      color: form.color,
      breed: form.breed,
      age: form.age,
      hasCollar: form.hasCollar,
      hasChip: form.hasChip,
      reward: form.reward,
      eventDate: form.eventDate,
      place: form.place,
      lat: form.lat,
      lng: form.lng,
      contactName: form.contactName,
      contactPhone: form.contactPhone,
      contactSocial: form.contactSocial,
    },
  };
}

function clearListingDraft(): void {
  try {
    sessionStorage.removeItem(LISTING_DRAFT_KEY);
  } catch {
    // ignore storage errors
  }
}

function eventDateLabel(tone: ListingTone | null): string {
  if (tone === "lost") return "დაკარგვის თარიღი *";
  if (tone === "found") return "როდის იპოვე";
  return "როდიდან ჩუქდება";
}

export default function CreateListingForm() {
  const router = useRouter();
  const { user, openAuthModal, logout } = useUserAuth();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<ListingFormState>(() => emptyListingForm());
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [doneId, setDoneId] = useState<string | null>(null);
  const [restoredNotice, setRestoredNotice] = useState(false);
  const draftReadyRef = useRef(false);

  const previews = useMemo(
    () => form.photos.map((file) => URL.createObjectURL(file)),
    [form.photos],
  );
  const [placeSuggestions, setPlaceSuggestions] = useState<PlaceSuggestion[]>(
    [],
  );
  const [placeSearching, setPlaceSearching] = useState(false);
  const [reverseSearching, setReverseSearching] = useState(false);
  const [resolvingStep, setResolvingStep] = useState(false);
  const [mapResolvedPlace, setMapResolvedPlace] = useState<string | null>(null);
  const [placeManuallyEdited, setPlaceManuallyEdited] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const placeDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastProgrammaticPlaceRef = useRef<string | null>(null);
  const placeManuallyEditedRef = useRef(false);
  const reverseAbortRef = useRef<AbortController | null>(null);
  const reversePromiseRef = useRef<Promise<string | null> | null>(null);
  const placeQuery = form.place.trim();
  const visiblePlaceSuggestions =
    placeQuery.length >= 2 ? placeSuggestions : [];
  const animalSectionRef = useRef<HTMLDivElement>(null);
  const formTopRef = useRef<HTMLFormElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const [isProcessingPhotos, setIsProcessingPhotos] = useState(false);
  const [isDraggingPhotos, setIsDraggingPhotos] = useState(false);

  function handleToneSelect(tone: ListingTone) {
    if (form.tone === tone) {
      // Toggle off / deselect
      patch({ tone: null });
      return;
    }
    patch({ tone });
    setError(null);
  }

  function handleAnimalSelect(animal: (typeof ANIMAL_OPTIONS)[number]) {
    if (form.animal === animal) {
      // Toggle off / deselect
      patch({ animal: null });
      return;
    }
    patch({ animal });
    setError(null);
  }

  useEffect(() => {
    return () => {
      for (const url of previews) URL.revokeObjectURL(url);
    };
  }, [previews]);

  useEffect(() => {
    return () => {
      reverseAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = sessionStorage.getItem(LISTING_DRAFT_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<ListingDraftPayload>;
          if (parsed && parsed.form && typeof parsed.form === "object") {
            const restoredForm: ListingFormState = {
              ...emptyListingForm(),
              ...parsed.form,
              photos: [],
              mainPhotoIndex: 0,
              video: null,
            };
            const savedStep =
              typeof parsed.step === "number" && Number.isFinite(parsed.step)
                ? Math.max(1, Math.min(4, Math.trunc(parsed.step)))
                : 1;
            const clampedStep = Math.min(2, savedStep);

            if (restoredForm.place.trim()) {
              lastProgrammaticPlaceRef.current = restoredForm.place;
              if (restoredForm.lat != null && restoredForm.lng != null) {
                setMapResolvedPlace(restoredForm.place);
              }
            }

            setForm(restoredForm);
            setStep(clampedStep);
            if (savedStep > 2) {
              setRestoredNotice(true);
            }
          }
        }
      } catch {
        // ignore corrupted or unavailable sessionStorage
      } finally {
        draftReadyRef.current = true;
      }
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!draftReadyRef.current || doneId) return;
    const hasInput =
      step > 1 ||
      form.tone !== null ||
      form.animal !== null ||
      form.name.trim() !== "" ||
      form.description.trim() !== "" ||
      form.place.trim() !== "" ||
      form.lat != null ||
      form.lng != null ||
      form.contactPhone.trim() !== "";

    try {
      if (hasInput) {
        sessionStorage.setItem(
          LISTING_DRAFT_KEY,
          JSON.stringify(serializeDraft(step, form)),
        );
      } else {
        clearListingDraft();
      }
    } catch {
      // ignore storage errors
    }
  }, [step, form, doneId]);

  useEffect(() => {
    if (step !== 3) return;
    if (form.place === lastProgrammaticPlaceRef.current) return;
    const q = form.place.trim();
    if (q.length < 2) return;
    if (placeDebounceRef.current) clearTimeout(placeDebounceRef.current);
    const ac = new AbortController();
    placeDebounceRef.current = setTimeout(async () => {
      setPlaceSearching(true);
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`, {
          signal: ac.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as { results: PlaceSuggestion[] };
        setPlaceSuggestions(data.results ?? []);
        setShowSuggestions(true);
      } catch {
        /* ignore abort / network */
      } finally {
        setPlaceSearching(false);
      }
    }, 320);
    return () => {
      ac.abort();
      if (placeDebounceRef.current) clearTimeout(placeDebounceRef.current);
    };
  }, [form.place, step]);

  function patch(partial: Partial<ListingFormState>) {
    setForm((prev) => ({ ...prev, ...partial }));
    setError(null);
  }

  function applyResolvedMapPlace() {
    if (!mapResolvedPlace) return;
    placeManuallyEditedRef.current = false;
    setPlaceManuallyEdited(false);
    lastProgrammaticPlaceRef.current = mapResolvedPlace;
    setShowSuggestions(false);
    setPlaceSuggestions([]);
    patch({ place: mapResolvedPlace });
  }

  function applyPlaceSuggestion(hit: PlaceSuggestion) {
    reverseAbortRef.current?.abort();
    setReverseSearching(false);
    placeManuallyEditedRef.current = false;
    setPlaceManuallyEdited(false);
    lastProgrammaticPlaceRef.current = hit.place;
    setMapResolvedPlace(hit.place);
    setShowSuggestions(false);
    setPlaceSuggestions([]);
    patch({
      place: hit.place,
      lat: hit.lat,
      lng: hit.lng,
    });
  }

  function handleMapPick(lat: number, lng: number) {
    if (lat < 40.6 || lat > 43.9 || lng < 39.2 || lng > 47.2) {
      setError("მონიშნე ადგილი საქართველოს ფარგლებში");
      return;
    }

    reverseAbortRef.current?.abort();
    const ac = new AbortController();
    reverseAbortRef.current = ac;

    patch({ lat, lng });
    setMapResolvedPlace(null);
    setReverseSearching(true);

    const requestPromise = (async (): Promise<string | null> => {
      let resolvedPlace: string | null = null;
      try {
        const res = await fetch(
          `/api/geocode?lat=${lat.toFixed(5)}&lng=${lng.toFixed(5)}`,
          { signal: ac.signal },
        );
        if (res.ok) {
          const data = (await res.json()) as { hit?: { place?: string } };
          resolvedPlace = data.hit?.place?.trim() || null;
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return null;
        }
      }

      if (ac.signal.aborted) return null;

      if (!resolvedPlace) {
        resolvedPlace = findNearestLocalPlace(lat, lng).place;
      }

      setMapResolvedPlace(resolvedPlace);
      if (!placeManuallyEditedRef.current) {
        setShowSuggestions(false);
      }
      setForm((prev) => {
        const shouldAutoFill =
          !placeManuallyEditedRef.current || !prev.place.trim();
        if (!shouldAutoFill) return prev;
        lastProgrammaticPlaceRef.current = resolvedPlace;
        return { ...prev, place: resolvedPlace };
      });
      setError(null);
      return resolvedPlace;
    })().finally(() => {
      if (!ac.signal.aborted) {
        setReverseSearching(false);
      }
      if (reversePromiseRef.current === requestPromise) {
        reversePromiseRef.current = null;
      }
    });

    reversePromiseRef.current = requestPromise;
  }

  function onFormKeyDown(e: KeyboardEvent<HTMLFormElement>) {
    if (e.key !== "Enter") return;
    const target = e.target as HTMLElement;
    if (target.tagName === "TEXTAREA") return;
    if (step < 4) {
      e.preventDefault();
      void goNext();
    }
  }

  async function processSelectedFiles(files: File[]) {
    if (files.length === 0) return;
    const imageFiles = files.filter(
      (f) => f.type.startsWith("image/") || /\.(jpe?g|png|webp|heic|avif)$/i.test(f.name)
    );
    if (imageFiles.length === 0) {
      setError("გთხოვთ აირჩიოთ სურათის ფაილები (JPG, PNG, WebP)");
      return;
    }
    const remainingSlots = Math.max(0, 4 - form.photos.length);
    if (remainingSlots <= 0) {
      setError("მაქსიმუმ 4 ფოტოს ატვირთვაა შესაძლებელი");
      return;
    }
    const toProcess = imageFiles.slice(0, remainingSlots);
    setIsProcessingPhotos(true);
    setError(null);
    try {
      const prepared = await Promise.all(toProcess.map((f) => preparePhoto(f)));
      const nextPhotos = [...form.photos, ...prepared].slice(0, 4);
      const hadNone = form.photos.length === 0;
      patch({
        photos: nextPhotos,
        mainPhotoIndex: hadNone
          ? 0
          : Math.min(form.mainPhotoIndex, Math.max(0, nextPhotos.length - 1)),
      });
    } catch (err) {
      console.error("Photo processing error:", err);
      setError("ფოტოს დამუშავება ვერ მოხერხდა. სცადეთ სხვა ფოტო.");
    } finally {
      setIsProcessingPhotos(false);
    }
  }

  async function onPhotosChange(e: ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])];
    await processSelectedFiles(files);
    e.target.value = "";
  }

  function removePhoto(index: number) {
    const nextPhotos = form.photos.filter((_, idx) => idx !== index);
    let mainPhotoIndex = form.mainPhotoIndex;
    if (nextPhotos.length === 0) {
      mainPhotoIndex = 0;
    } else if (index === form.mainPhotoIndex) {
      mainPhotoIndex = 0;
    } else if (index < form.mainPhotoIndex) {
      mainPhotoIndex = form.mainPhotoIndex - 1;
    }
    patch({ photos: nextPhotos, mainPhotoIndex });
  }

  function onVideoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    if (file && file.size > 40_000_000) {
      setError("ვიდეო მაქსიმუმ 40MB უნდა იყოს");
      e.target.value = "";
      return;
    }
    patch({ video: file });
    e.target.value = "";
  }

  function scrollToFormTop() {
    if (formTopRef.current) {
      formTopRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      window.scrollTo({ top: 120, behavior: "smooth" });
    }
  }

  async function goNext() {
    if (resolvingStep) return;
    let formToValidate = form;

    if (
      step === 3 &&
      form.lat != null &&
      form.lng != null &&
      !form.place.trim()
    ) {
      let resolved: string | null = mapResolvedPlace;
      if (!resolved && reversePromiseRef.current) {
        setResolvingStep(true);
        try {
          resolved = await Promise.race([
            reversePromiseRef.current,
            new Promise<null>((resolve) =>
              window.setTimeout(() => resolve(null), 1500),
            ),
          ]);
        } finally {
          setResolvingStep(false);
        }
      }
      if (!resolved) {
        resolved = findNearestLocalPlace(form.lat, form.lng).place;
      }
      lastProgrammaticPlaceRef.current = resolved;
      placeManuallyEditedRef.current = false;
      setPlaceManuallyEdited(false);
      setMapResolvedPlace(resolved);
      formToValidate = { ...form, place: resolved };
      setForm((prev) => (prev.place.trim() ? prev : { ...prev, place: resolved }));
    }

    const message = validateStep(step, formToValidate);
    if (message) {
      setError(message);
      if (step !== 3) scrollToFormTop();
      return;
    }
    setError(null);
    setStep((s) => Math.min(4, s + 1));
    scrollToFormTop();
  }

  function goBack() {
    setError(null);
    setStep((s) => Math.max(1, s - 1));
    scrollToFormTop();
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (step < 4) {
      await goNext();
      return;
    }
    const message = validateStep(4, form);
    if (message) {
      setError(message);
      return;
    }
    if (!form.tone || !form.animal || form.lat == null || form.lng == null) {
      setError("შეავსე ყველა სავალდებულო ველი");
      return;
    }

    if (!user) {
      setError("განცხადების გამოსაქვეყნებლად და სპამისგან დასაცავად საჭიროა ავტორიზაცია.");
      openAuthModal();
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const accessToken = session?.access_token;
      if (!accessToken) {
        setError("სესია ვადაგასულია — გთხოვთ თავიდან გაიაროთ ავტორიზაცია.");
        return;
      }

      const body = new FormData();
      body.set("userEmail", user.email);
      body.set("tone", form.tone);
      body.set("animal", form.animal);
      body.set("name", form.name.trim() || "უცნობი");
      body.set("place", form.place.trim());
      body.set("lat", String(form.lat));
      body.set("lng", String(form.lng));
      body.set("description", form.description.trim());
      body.set("color", form.color.trim());
      body.set("breed", form.breed.trim());
      body.set("age", form.age.trim());
      body.set("reward", form.reward.trim());
      body.set("eventDate", form.eventDate);
      body.set("contactPhone", form.contactPhone.trim());
      body.set("contactName", form.contactName.trim());
      body.set("contactSocial", form.contactSocial.trim());
      if (form.sex) body.set("sex", form.sex);
      if (form.hasCollar) body.set("hasCollar", form.hasCollar);
      if (form.hasChip) body.set("hasChip", form.hasChip);
      for (const photo of form.photos) body.append("photos", photo);
      body.set("mainPhotoIndex", String(form.mainPhotoIndex));

      if (form.video) {
        const uploadUrlRes = await fetch("/api/listings/upload-url", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            fileName: form.video.name,
            mimeType: form.video.type || "video/mp4",
            sizeBytes: form.video.size,
          }),
        });

        if (uploadUrlRes.ok) {
          const uploadMeta = (await uploadUrlRes.json()) as {
            path: string;
            token: string;
            publicUrl: string;
          };
          const { error: uploadErr } = await supabase.storage
            .from("pet-media")
            .uploadToSignedUrl(uploadMeta.path, uploadMeta.token, form.video);
          if (uploadErr) {
            setError("ვიდეოს ატვირთვა ვერ მოხერხდა — სცადეთ თავიდან ან მოხსენით ვიდეო.");
            return;
          }
          body.set("videoUrl", uploadMeta.publicUrl);
        } else if (form.video.size <= 3_500_000) {
          body.set("video", form.video);
        } else {
          setError("დიდი ვიდეოს ატვირთვა დროებით მიუწვდომელია — სცადეთ 3.5MB-მდე ვიდეო.");
          return;
        }
      }

      const res = await fetch("/api/listings", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        body,
      });

      const rawText = await res.text();
      let data: {
        listing?: { id: string };
        error?: string;
      } = {};
      try {
        data = JSON.parse(rawText) as {
          listing?: { id: string };
          error?: string;
        };
      } catch {
        if (res.status === 413) {
          setError("ფაილების ჯამური ზომა ძალიან დიდია — სცადეთ ნაკლები ან უფრო პატარა ფოტოები.");
          return;
        }
      }

      if (!res.ok || !data.listing) {
        setError(data.error ?? "განცხადების შენახვა ვერ მოხერხდა");
        return;
      }

      clearListingDraft();
      setRestoredNotice(false);
      setDoneId(data.listing.id);
    } catch {
      setError("ქსელის შეცდომა — სცადე თავიდან");
    } finally {
      setSubmitting(false);
    }
  }

  if (doneId) {
    return (
      <div className="animate-rise mx-auto max-w-xl rounded-2xl border border-moss/10 bg-white/90 p-8 text-center shadow-[0_16px_48px_rgba(20,32,28,0.1)]">
        <p className="text-sm font-semibold uppercase tracking-wide text-lake">
          მზადაა
        </p>
        <h2 className="mt-3 font-[family-name:var(--font-display)] text-3xl font-semibold text-ink">
          განცხადება რუკაზეა
        </h2>
        <p className="mt-3 text-ink-soft">
          სხვები უკვე შეძლებენ მის ნახვას იმ ადგილას, რომელიც მონიშნე.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={() =>
              router.push(`/?focus=${encodeURIComponent(doneId)}`)
            }
            className="inline-flex h-12 items-center justify-center rounded-md bg-moss px-6 font-semibold text-white transition hover:bg-leaf"
          >
            რუკაზე ნახვა
          </button>
          <button
            type="button"
            onClick={() => {
              clearListingDraft();
              lastProgrammaticPlaceRef.current = null;
              setMapResolvedPlace(null);
              setRestoredNotice(false);
              setDoneId(null);
              setForm(emptyListingForm());
              setStep(1);
            }}
            className="inline-flex h-12 items-center justify-center rounded-md border border-moss/20 bg-white px-6 font-semibold text-ink transition hover:bg-paper"
          >
            კიდევ ერთის დამატება
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      ref={formTopRef}
      onSubmit={onSubmit}
      onKeyDown={onFormKeyDown}
      className="w-full scroll-mt-4"
    >
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-5 items-start">
        {/* Left Primary Column: Stepper + Form Card */}
        <div className="min-w-0">
          {/* Compact Stepper Progress Bar */}
          <div className="mb-3 grid grid-cols-4 gap-2">
            {FORM_STEPS.map((item) => {
              const active = item.id === step;
              const done = item.id < step;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={!done}
                  onClick={() => {
                    if (done) {
                      setError(null);
                      setStep(item.id);
                    }
                  }}
                  className={`flex items-center justify-center sm:justify-start gap-2 px-2.5 py-2 rounded-xl border text-xs sm:text-sm transition ${
                    active
                      ? "bg-[var(--moss)] text-white border-[var(--moss)] shadow-2xs font-semibold"
                      : done
                      ? "bg-emerald-50 text-emerald-800 border-emerald-200 font-medium hover:bg-emerald-100/70 cursor-pointer"
                      : "bg-white/85 text-[var(--ink-soft)] border-[var(--mist)] font-normal cursor-default"
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                      active
                        ? "bg-white text-[var(--moss)]"
                        : done
                        ? "bg-emerald-600 text-white"
                        : "bg-[var(--mist)] text-[var(--ink-soft)]"
                    }`}
                  >
                    {done ? "✓" : item.id}
                  </span>
                  <span className="hidden sm:inline truncate">{item.title}</span>
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl border border-[var(--mist)]/90 bg-white p-4 sm:p-5 shadow-[0_6px_28px_rgba(20,32,28,0.05)]">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--mist)]/70 pb-3 mb-4">
              <h2 className="text-base sm:text-lg font-bold text-[var(--ink)] font-[family-name:var(--font-display)] truncate">
                {FORM_STEPS[step - 1]?.title}: {FORM_STEPS[step - 1]?.hint}
              </h2>
              <span className="shrink-0 rounded-full bg-[var(--paper)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--moss)] tabular-nums">
                {step} / 4
              </span>
            </div>

            {step === 1 ? (
              <div className="space-y-4">
                {/* 1. Status Selection */}
                <div role="group" aria-labelledby="status-heading">
                  <div className="flex items-center justify-between">
                    <h3
                      id="status-heading"
                      className="text-xs sm:text-sm font-bold text-[var(--ink)] flex items-center gap-2"
                    >
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--moss)]/15 text-[var(--moss)] text-[11px] font-bold">
                        1
                      </span>
                      <span>განცხადების სტატუსი *</span>
                      <span className="hidden sm:inline font-normal text-xs text-[var(--ink-soft)]">
                        — აირჩიეთ ერთ-ერთი
                      </span>
                    </h3>
                    {form.tone && (
                      <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-100/90 px-2 py-0.5 rounded-full flex items-center gap-1">
                        <span>✓</span>
                        <span>{TONE_LABELS[form.tone]}</span>
                      </span>
                    )}
                  </div>

                  <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3">
                    {TONE_OPTIONS.map((tone) => {
                      const selected = form.tone === tone;
                      const isLost = tone === "lost";
                      const isFound = tone === "found";

                      const meta = isLost
                        ? {
                            title: "დაკარგული",
                            subtitle: "ვეძებ ჩემს ცხოველს",
                            dot: "bg-red-500",
                          }
                        : isFound
                        ? {
                            title: "ნაპოვნი",
                            subtitle: "ვიპოვე / შევიფარე",
                            dot: "bg-emerald-500",
                          }
                        : {
                            title: "ჩუქდება",
                            subtitle: "ვეძებ ახალ პატრონს",
                            dot: "bg-amber-500",
                          };

                      return (
                        <button
                          key={tone}
                          type="button"
                          onClick={() => handleToneSelect(tone)}
                          className={`group relative flex flex-col justify-between rounded-xl border-2 p-3.5 text-left transition-all active:scale-[0.98] touch-manipulation cursor-pointer select-none ${
                            selected
                              ? "border-[var(--moss)] bg-emerald-50/70 shadow-2xs ring-2 ring-[var(--moss)]/15"
                              : "border-[var(--mist)] bg-white hover:border-[var(--moss)]/40 hover:bg-[var(--paper)]/45"
                          }`}
                        >
                          <div className="flex items-center justify-between w-full">
                            <div className="flex items-center gap-2">
                              <span
                                className={`h-2.5 w-2.5 rounded-full shrink-0 ${meta.dot}`}
                              />
                              <span className="font-bold text-sm text-[var(--ink)]">
                                {meta.title}
                              </span>
                            </div>
                            <div
                              className={`h-4.5 w-4.5 rounded-full flex items-center justify-center text-[10px] font-bold transition ${
                                selected
                                  ? "bg-[var(--moss)] text-white"
                                  : "border border-[var(--mist)] bg-[var(--paper)] text-transparent group-hover:border-[var(--moss)]/30"
                              }`}
                            >
                              ✓
                            </div>
                          </div>
                          <p className="mt-1.5 text-xs text-[var(--ink-soft)] font-normal">
                            {meta.subtitle}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Animal Selection */}
                <div
                  ref={animalSectionRef}
                  role="group"
                  aria-labelledby="animal-heading"
                  className={`rounded-xl p-3.5 border transition-all duration-200 ${
                    form.tone && !form.animal
                      ? "border-amber-400 bg-amber-50/60 ring-2 ring-amber-100"
                      : form.animal
                      ? "border-emerald-200/80 bg-emerald-50/20"
                      : "border-[var(--mist)]/70 bg-[var(--paper)]/30"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <h3
                      id="animal-heading"
                      className="text-xs sm:text-sm font-bold text-[var(--ink)] flex items-center gap-2"
                    >
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold transition ${
                          form.animal
                            ? "bg-[var(--moss)] text-white"
                            : form.tone
                            ? "bg-amber-400 text-amber-950"
                            : "bg-[var(--moss)]/15 text-[var(--moss)]"
                        }`}
                      >
                        2
                      </span>
                      <span>ცხოველის სახეობა *</span>
                      <span className="hidden sm:inline font-normal text-xs text-[var(--ink-soft)]">
                        — ვის ეხება განცხადება?
                      </span>
                    </h3>
                    {form.animal && (
                      <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-100/90 px-2 py-0.5 rounded-full flex items-center gap-1">
                        <span>✓</span>
                        <span>{form.animal}</span>
                      </span>
                    )}
                  </div>

                  <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:gap-3">
                    {ANIMAL_OPTIONS.map((animal) => {
                      const selected = form.animal === animal;
                      const isDog = animal === "ძაღლი";
                      return (
                        <button
                          key={animal}
                          type="button"
                          onClick={() => handleAnimalSelect(animal)}
                          className={`group relative flex items-center justify-between rounded-xl border-2 p-3 sm:p-3.5 text-left transition-all active:scale-[0.98] touch-manipulation cursor-pointer select-none ${
                            selected
                              ? "border-[var(--moss)] bg-emerald-50/80 shadow-2xs ring-2 ring-[var(--moss)]/15"
                              : "border-[var(--mist)] bg-white hover:border-[var(--moss)]/40 hover:bg-[var(--paper)]/50"
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div
                              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition ${
                                selected
                                  ? "bg-[var(--moss)] text-white"
                                  : isDog
                                  ? "bg-amber-50 text-[var(--dog)] border border-amber-200/70"
                                  : "bg-sky-50 text-[var(--cat)] border border-sky-200/70"
                              }`}
                            >
                              {isDog ? (
                                <svg
                                  className="h-5 w-5"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth={1.8}
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                >
                                  <path d="M10 5.172C10 3.782 8.423 2.679 6.5 3c-2.823.47-4.113 6.006-4 7 .08.703 1.725 1.722 3.656 1 1.261-.472 1.96-1.45 2.344-2.5" />
                                  <path d="M14.267 5.172c0-1.39 1.577-2.493 3.5-2.172 2.823.47 4.113 6.006 4 7-.08.703-1.725 1.722-3.656 1-1.261-.472-1.855-1.45-2.239-2.5" />
                                  <path d="M8 14v.5" />
                                  <path d="M16 14v.5" />
                                  <path d="M11.25 16.25h1.5L12 17l-.75-.75Z" />
                                  <path d="M4.42 11.247A13.152 13.152 0 0 0 4 14.556C4 18.728 7.582 21 12 21s8-2.272 8-6.444c0-1.061-.162-2.2-.493-3.309m-9.243-6.082A8.801 8.801 0 0 1 12 5c.78 0 1.5.108 2.161.306" />
                                </svg>
                              ) : (
                                <svg
                                  className="h-5 w-5"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth={1.8}
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                >
                                  <path d="M12 5c.67 0 1.35.09 2 .26 1.78-2 5.03-2.84 6.42-2.26 1.4.58-.42 7-.42 7 .57 1.07 1 2.24 1 3.44C21 17.9 16.97 21 12 21s-9-3-9-7.56c0-1.25.5-2.4 1-3.44 0 0-1.89-6.42-.5-7 1.39-.58 4.72.23 6.5 2.23A9.04 9.04 0 0 1 12 5Z" />
                                  <path d="M8 14v.5" />
                                  <path d="M16 14v.5" />
                                  <path d="M11.25 16.25h1.5L12 17l-.75-.75Z" />
                                </svg>
                              )}
                            </div>
                            <div>
                              <span className="font-bold text-sm text-[var(--ink)] block">
                                {animal}
                              </span>
                              <span className="text-[11px] text-[var(--ink-soft)] font-normal">
                                {isDog ? "ძაღლის განცხადება" : "კატის განცხადება"}
                              </span>
                            </div>
                          </div>
                          <div
                            className={`h-4.5 w-4.5 rounded-full flex items-center justify-center text-[10px] font-bold transition ${
                              selected
                                ? "bg-[var(--moss)] text-white"
                                : "border border-[var(--mist)] bg-[var(--paper)] text-transparent group-hover:border-[var(--moss)]/30"
                            }`}
                          >
                            ✓
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : null}

            {step === 2 ? (
              <div className="space-y-4">
                {restoredNotice && form.photos.length === 0 ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 text-xs text-emerald-900 flex items-center gap-2">
                    <span className="shrink-0 font-bold text-emerald-700">✓</span>
                    <span>
                      თქვენი შევსებული მონაცემები შენახულია. გთხოვთ თავიდან აირჩიოთ ფოტო და გააგრძელოთ.
                    </span>
                  </div>
                ) : null}

                {/* Hidden File Inputs */}
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={onPhotosChange}
                  className="sr-only"
                  tabIndex={-1}
                  aria-hidden="true"
                />
                <input
                  ref={videoInputRef}
                  type="file"
                  accept="video/*"
                  onChange={onVideoChange}
                  className="sr-only"
                  tabIndex={-1}
                  aria-hidden="true"
                />

                {/* Media Row: Photos + Optional Video */}
                <div className="grid gap-3 sm:grid-cols-[1.35fr_1fr]">
                  {/* Photo Upload */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-bold text-[var(--ink)] flex items-center gap-1.5">
                        <span>ფოტოები *</span>
                        <span className="font-normal text-[var(--ink-soft)]">
                          ({form.photos.length}/4)
                        </span>
                      </label>
                      {form.photos.length > 0 && (
                        <span className="text-[11px] text-[var(--moss)] font-medium">
                          დააჭირეთ ფოტოს მთავარად ასარჩევად
                        </span>
                      )}
                    </div>

                    {form.photos.length === 0 ? (
                      <div
                        onDragOver={(e) => {
                          e.preventDefault();
                          setIsDraggingPhotos(true);
                        }}
                        onDragLeave={() => setIsDraggingPhotos(false)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setIsDraggingPhotos(false);
                          const droppedFiles = Array.from(e.dataTransfer.files);
                          processSelectedFiles(droppedFiles);
                        }}
                        onClick={() => photoInputRef.current?.click()}
                        className={`group flex items-center gap-3.5 p-3.5 sm:p-4 rounded-xl border-2 border-dashed transition cursor-pointer select-none active:scale-[0.99] touch-manipulation ${
                          isDraggingPhotos
                            ? "border-[var(--moss)] bg-emerald-50/70 ring-2 ring-[var(--moss)]/15"
                            : "border-[var(--mist)] hover:border-[var(--moss)]/60 bg-[var(--paper)]/35 hover:bg-emerald-50/25"
                        }`}
                      >
                        <div className="w-10 h-10 shrink-0 rounded-xl bg-white shadow-2xs border border-[var(--mist)] flex items-center justify-center text-[var(--moss)] group-hover:scale-105 transition">
                          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={1.75}
                              d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                            />
                          </svg>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs sm:text-sm font-bold text-[var(--ink)]">
                            ატვირთეთ 1–4 ფოტო
                          </p>
                          <p className="text-[11px] text-[var(--ink-soft)] truncate">
                            დააჭირეთ ან ჩააგდეთ ფაილი (JPG, PNG, WebP)
                          </p>
                        </div>
                        <span className="shrink-0 px-3 py-1.5 rounded-lg bg-white border border-[var(--mist)] text-xs font-semibold text-[var(--ink)] shadow-2xs group-hover:border-[var(--moss)]/40">
                          არჩევა
                        </span>
                      </div>
                    ) : (
                      <ul className="flex flex-wrap gap-2.5">
                        {previews.map((src, i) => {
                          const isMain = form.mainPhotoIndex === i;
                          return (
                            <li key={src} className="relative">
                              <button
                                type="button"
                                onClick={() => patch({ mainPhotoIndex: i })}
                                className={`group block overflow-hidden rounded-xl border-2 transition shadow-2xs aspect-square w-18 h-18 sm:w-20 sm:h-20 active:scale-[0.98] touch-manipulation cursor-pointer ${
                                  isMain
                                    ? "border-[var(--moss)] ring-2 ring-[var(--moss)]/25"
                                    : "border-[var(--mist)] hover:border-[var(--moss)]/40 opacity-85 hover:opacity-100"
                                }`}
                                aria-pressed={isMain}
                                aria-label={isMain ? "მთავარი ფოტო" : "მთავარად მონიშვნა"}
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={src}
                                  alt=""
                                  className="w-full h-full object-cover"
                                />
                              </button>

                              {isMain && (
                                <span className="pointer-events-none absolute bottom-1 left-1 rounded bg-[var(--moss)] px-1.5 py-0.5 text-[9px] font-bold text-white shadow-2xs">
                                  მთავარი
                                </span>
                              )}

                              <button
                                type="button"
                                onClick={() => removePhoto(i)}
                                className="absolute -top-1.5 -right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-stone-900 hover:bg-red-600 text-white shadow-sm transition active:scale-90 touch-manipulation cursor-pointer"
                                aria-label="ფოტოს წაშლა"
                                title="ფოტოს წაშლა"
                              >
                                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                              </button>
                            </li>
                          );
                        })}

                        {form.photos.length < 4 && (
                          <li>
                            <button
                              type="button"
                              onClick={() => photoInputRef.current?.click()}
                              className="flex flex-col items-center justify-center aspect-square w-18 h-18 sm:w-20 sm:h-20 rounded-xl border-2 border-dashed border-[var(--mist)] hover:border-[var(--moss)] bg-[var(--paper)]/50 hover:bg-emerald-50/40 text-[var(--ink-soft)] hover:text-[var(--moss)] transition cursor-pointer active:scale-95 touch-manipulation"
                            >
                              <span className="text-lg font-bold leading-none">+</span>
                              <span className="text-[10px] font-semibold mt-0.5">
                                ფოტო
                              </span>
                            </button>
                          </li>
                        )}
                      </ul>
                    )}

                    {isProcessingPhotos && (
                      <div className="mt-2 flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
                        <svg className="w-3.5 h-3.5 animate-spin text-[var(--moss)]" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
                        </svg>
                        <span>ფოტო მუშავდება...</span>
                      </div>
                    )}
                  </div>

                  {/* Video Upload */}
                  <div>
                    <label className="text-xs font-bold text-[var(--ink)] block mb-1.5">
                      ვიდეო <span className="font-normal text-[var(--ink-soft)]">(არასავალდებულო)</span>
                    </label>

                    {!form.video ? (
                      <div
                        onClick={() => videoInputRef.current?.click()}
                        className="group flex items-center justify-between gap-2 p-3.5 sm:p-4 rounded-xl border-2 border-dashed border-[var(--mist)] hover:border-[var(--moss)]/60 bg-[var(--paper)]/30 hover:bg-emerald-50/20 transition cursor-pointer active:scale-[0.99] touch-manipulation select-none"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-10 h-10 shrink-0 rounded-xl bg-white shadow-2xs border border-[var(--mist)] flex items-center justify-center text-[var(--moss)]">
                            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                            </svg>
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-bold text-[var(--ink)] truncate">
                              ვიდეოს დამატება
                            </p>
                            <p className="text-[11px] text-[var(--ink-soft)] truncate">
                              მაქს. 40MB • MP4, MOV
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 px-2.5 py-1.5 rounded-lg bg-white border border-[var(--mist)] text-xs font-semibold text-[var(--ink)] shadow-2xs">
                          + ვიდეო
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-50/70 border border-emerald-200">
                        <div className="min-w-0 pr-2">
                          <p className="text-xs font-bold text-[var(--ink)] truncate">
                            {form.video.name}
                          </p>
                          <p className="text-[11px] text-emerald-800 font-medium">
                            ✓ {(form.video.size / (1024 * 1024)).toFixed(1)} MB
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => patch({ video: null })}
                          className="shrink-0 h-8 px-2.5 rounded-lg bg-white border border-red-200 text-xs font-semibold text-red-600 hover:bg-red-50 transition cursor-pointer"
                        >
                          წაშლა
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Row 1: Name, Breed, Age */}
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="text-xs font-semibold text-[var(--ink)] block" htmlFor="name">
                      {form.tone === "gift" ? "სახელი *" : "სახელი (თუ აქვს)"}
                    </label>
                    <input
                      id="name"
                      value={form.name}
                      onChange={(e) => patch({ name: e.target.value })}
                      placeholder={
                        form.tone === "found" || form.tone === "lost"
                          ? "ან დატოვეთ ცარიელი"
                          : "მაგ. ლუკა"
                      }
                      className="mt-1 w-full h-10 rounded-xl border border-[var(--mist)] bg-white px-3 text-base sm:text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)] focus:ring-2 focus:ring-[var(--moss)]/20 transition"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[var(--ink)] block" htmlFor="breed">
                      ჯიში
                    </label>
                    <input
                      id="breed"
                      value={form.breed}
                      onChange={(e) => patch({ breed: e.target.value })}
                      placeholder="მაგ. მეტისი"
                      className="mt-1 w-full h-10 rounded-xl border border-[var(--mist)] bg-white px-3 text-base sm:text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)] focus:ring-2 focus:ring-[var(--moss)]/20 transition"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[var(--ink)] block" htmlFor="age">
                      ასაკი
                    </label>
                    <input
                      id="age"
                      value={form.age}
                      onChange={(e) => patch({ age: e.target.value })}
                      placeholder="მაგ. 2 წელი"
                      className="mt-1 w-full h-10 rounded-xl border border-[var(--mist)] bg-white px-3 text-base sm:text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)] focus:ring-2 focus:ring-[var(--moss)]/20 transition"
                    />
                  </div>
                </div>

                {/* Row 2: Sex, Color, Collar, Chip */}
                <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
                  <div>
                    <label className="text-xs font-semibold text-[var(--ink)] block" htmlFor="sex">
                      სქესი
                    </label>
                    <select
                      id="sex"
                      value={form.sex}
                      onChange={(e) =>
                        patch({ sex: e.target.value as ListingFormState["sex"] })
                      }
                      className="mt-1 w-full h-10 rounded-xl border border-[var(--mist)] bg-white px-2.5 text-base sm:text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)] focus:ring-2 focus:ring-[var(--moss)]/20 transition"
                    >
                      <option value="">უცნობი</option>
                      {SEX_OPTIONS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[var(--ink)] block" htmlFor="color">
                      ფერი
                    </label>
                    <input
                      id="color"
                      value={form.color}
                      onChange={(e) => patch({ color: e.target.value })}
                      placeholder="მაგ. შავ-თეთრი"
                      className="mt-1 w-full h-10 rounded-xl border border-[var(--mist)] bg-white px-3 text-base sm:text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)] focus:ring-2 focus:ring-[var(--moss)]/20 transition"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[var(--ink)] block" htmlFor="hasCollar">
                      ყელსაბამი
                    </label>
                    <select
                      id="hasCollar"
                      value={form.hasCollar}
                      onChange={(e) =>
                        patch({
                          hasCollar: e.target.value as ListingFormState["hasCollar"],
                        })
                      }
                      className="mt-1 w-full h-10 rounded-xl border border-[var(--mist)] bg-white px-2.5 text-base sm:text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)] focus:ring-2 focus:ring-[var(--moss)]/20 transition"
                    >
                      <option value="">უცნობი</option>
                      {TRI_STATE_OPTIONS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[var(--ink)] block" htmlFor="hasChip">
                      ჩიპი
                    </label>
                    <select
                      id="hasChip"
                      value={form.hasChip}
                      onChange={(e) =>
                        patch({
                          hasChip: e.target.value as ListingFormState["hasChip"],
                        })
                      }
                      className="mt-1 w-full h-10 rounded-xl border border-[var(--mist)] bg-white px-2.5 text-base sm:text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)] focus:ring-2 focus:ring-[var(--moss)]/20 transition"
                    >
                      <option value="">უცნობი</option>
                      {TRI_STATE_OPTIONS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Row 3: Description */}
                <div>
                  <label
                    className="text-xs font-semibold text-[var(--ink)] block"
                    htmlFor="description"
                  >
                    {marksFieldLabel(form.tone)}
                  </label>
                  <textarea
                    id="description"
                    value={form.description}
                    onChange={(e) => patch({ description: e.target.value })}
                    rows={2}
                    placeholder="ნაწიბური, ყურის ფორმა, ქცევა, სხვა ნიშნები…"
                    className="mt-1 w-full resize-y rounded-xl border border-[var(--mist)] bg-white p-3 text-base sm:text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)] focus:ring-2 focus:ring-[var(--moss)]/20 transition"
                  />
                </div>
              </div>
            ) : null}

            {step === 3 ? (
              <div className="space-y-3.5">
                <div className="grid gap-3 sm:grid-cols-[1fr_190px]">
                  <div className="relative">
                    <label className="text-xs font-semibold text-ink block" htmlFor="place">
                      {placeFieldLabel(form.tone)}
                    </label>
                    <div className="relative mt-1">
                      <input
                        id="place"
                        value={form.place}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          const isManual = nextVal.trim().length > 0;
                          placeManuallyEditedRef.current = isManual;
                          setPlaceManuallyEdited(isManual);
                          lastProgrammaticPlaceRef.current = null;
                          setShowSuggestions(true);
                          patch({ place: nextVal });
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") {
                            setShowSuggestions(false);
                          }
                        }}
                        onFocus={() => {
                          if (visiblePlaceSuggestions.length > 0) setShowSuggestions(true);
                        }}
                        onBlur={() => {
                          window.setTimeout(() => setShowSuggestions(false), 160);
                        }}
                        autoComplete="off"
                        placeholder={
                          form.tone === "lost"
                            ? "მაგ. ავლაბარი · მეტროსთან"
                            : "ჩაწერეთ უბანი ან ქალაქი"
                        }
                        className="w-full h-10 rounded-xl border border-[var(--mist)] bg-white pl-3 pr-9 text-base sm:text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)] focus:ring-2 focus:ring-[var(--moss)]/20 transition"
                      />
                      {placeSearching || reverseSearching ? (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin rounded-full border-2 border-[var(--moss)] border-t-transparent"
                        />
                      ) : null}
                    </div>
                    {showSuggestions && visiblePlaceSuggestions.length > 0 ? (
                      <ul className="absolute z-20 mt-1 max-h-52 w-full overflow-auto rounded-xl border border-[var(--mist)] bg-white py-1 shadow-xl">
                        {visiblePlaceSuggestions.map((hit) => (
                          <li key={`${hit.source}-${hit.lat}-${hit.lng}-${hit.label}`}>
                            <button
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => applyPlaceSuggestion(hit)}
                              className="flex w-full flex-col px-3 py-2 text-left hover:bg-[var(--paper)] transition"
                            >
                              <span className="text-xs sm:text-sm font-semibold text-[var(--ink)]">
                                {hit.label}
                              </span>
                              <span className="text-[11px] text-[var(--ink-soft)]">{hit.place}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>

                  <div>
                    <label
                      className="text-xs font-semibold text-[var(--ink)] block"
                      htmlFor="eventDate"
                    >
                      {eventDateLabel(form.tone)}
                    </label>
                    <input
                      id="eventDate"
                      type="date"
                      value={form.eventDate}
                      onChange={(e) => patch({ eventDate: e.target.value })}
                      className="mt-1 w-full h-10 rounded-xl border border-[var(--mist)] bg-white px-3 text-base sm:text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)] focus:ring-2 focus:ring-[var(--moss)]/20 transition"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-xs font-semibold text-ink">
                      მონიშნეთ ზუსტი წერტილი რუკაზე *
                    </p>
                    <p className="text-[11px] text-ink-soft hidden sm:block">
                      {reverseSearching
                        ? "მისამართი ივსება…"
                        : "დააჭირეთ რუკას — მისამართი ავტომატურად შეივსება"}
                    </p>
                  </div>
                  <div className="mt-1.5 h-60 sm:h-68 overflow-hidden rounded-xl border border-moss/15">
                    <LocationPickerMap
                      lat={form.lat}
                      lng={form.lng}
                      onPick={handleMapPick}
                      onLocateError={(msg) => setError(msg)}
                    />
                  </div>
                  {form.lat != null && form.lng != null ? (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3 py-1.5 text-xs">
                      <div className="min-w-0 flex items-center gap-2 text-emerald-900">
                        {reverseSearching ? (
                          <>
                            <span className="h-3 w-3 shrink-0 animate-spin rounded-full border-2 border-emerald-700 border-t-transparent" />
                            <span className="font-medium">მისამართი იძებნება…</span>
                          </>
                        ) : (
                          <>
                            <span className="shrink-0 font-bold text-emerald-700">✓</span>
                            <span className="truncate font-semibold">
                              {mapResolvedPlace || form.place.trim() || "მონიშნულია რუკაზე"}
                            </span>
                          </>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {placeManuallyEdited &&
                        mapResolvedPlace &&
                        form.place.trim() !== mapResolvedPlace ? (
                          <button
                            type="button"
                            onClick={applyResolvedMapPlace}
                            className="rounded-lg bg-white px-2 py-0.5 text-[11px] font-semibold text-[var(--moss)] border border-emerald-200 hover:bg-emerald-50 transition cursor-pointer"
                          >
                            ველში ჩასმა
                          </button>
                        ) : null}
                        <span className="text-[11px] tabular-nums text-emerald-800/75">
                          {form.lat.toFixed(5)}, {form.lng.toFixed(5)}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-1.5 text-[11px] text-ink-soft">
                      ჯერ წერტილი არ არის მონიშნული — დააჭირეთ რუკას ან გამოიყენეთ „ჩემი მდებარეობა“.
                    </p>
                  )}
                </div>
              </div>
            ) : null}

            {step === 4 ? (
              <div className="space-y-3.5">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      className="text-xs font-semibold text-[var(--ink)] block"
                      htmlFor="contactPhone"
                    >
                      ტელეფონი *
                    </label>
                    <input
                      id="contactPhone"
                      type="tel"
                      inputMode="tel"
                      value={form.contactPhone}
                      onChange={(e) => patch({ contactPhone: e.target.value })}
                      placeholder="5XX XX XX XX"
                      className="mt-1 w-full h-10 rounded-xl border border-[var(--mist)] bg-white px-3 text-base sm:text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)] focus:ring-2 focus:ring-[var(--moss)]/20 transition"
                    />
                  </div>
                  <div>
                    <label
                      className="text-xs font-semibold text-[var(--ink)] block"
                      htmlFor="contactName"
                    >
                      საკონტაქტო პირი
                    </label>
                    <input
                      id="contactName"
                      value={form.contactName}
                      onChange={(e) => patch({ contactName: e.target.value })}
                      placeholder="როგორ მოგმართონ"
                      className="mt-1 w-full h-10 rounded-xl border border-[var(--mist)] bg-white px-3 text-base sm:text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)] focus:ring-2 focus:ring-[var(--moss)]/20 transition"
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className={form.tone === "lost" ? "" : "sm:col-span-2"}>
                    <label
                      className="text-xs font-semibold text-[var(--ink)] block"
                      htmlFor="contactSocial"
                    >
                      Facebook / Viber / Telegram
                    </label>
                    <input
                      id="contactSocial"
                      value={form.contactSocial}
                      onChange={(e) => patch({ contactSocial: e.target.value })}
                      placeholder="ლინკი ან საკონტაქტო სახელი"
                      className="mt-1 w-full h-10 rounded-xl border border-[var(--mist)] bg-white px-3 text-base sm:text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)] focus:ring-2 focus:ring-[var(--moss)]/20 transition"
                    />
                  </div>

                  {form.tone === "lost" ? (
                    <div>
                      <label
                        className="text-xs font-semibold text-[var(--ink)] block"
                        htmlFor="reward"
                      >
                        ჯილდო{" "}
                        <span className="font-normal text-[var(--ink-soft)]">
                          (თუ არის)
                        </span>
                      </label>
                      <input
                        id="reward"
                        value={form.reward}
                        onChange={(e) => patch({ reward: e.target.value })}
                        placeholder="მაგ. 200 ₾"
                        className="mt-1 w-full h-10 rounded-xl border border-[var(--mist)] bg-white px-3 text-base sm:text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)] focus:ring-2 focus:ring-[var(--moss)]/20 transition"
                      />
                    </div>
                  ) : null}
                </div>

                {user ? (
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-900">
                    <div className="flex items-center gap-2 min-w-0">
                      <svg className="w-4 h-4 text-emerald-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                      <span className="truncate">
                        ანგარიში: <strong>{user.email}</strong> (საჯაროდ დაფარულია)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={logout}
                      className="shrink-0 text-xs text-emerald-800 hover:text-emerald-950 underline font-medium transition cursor-pointer"
                    >
                      შეცვლა
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900">
                    <div className="flex items-center gap-2">
                      <svg className="w-4 h-4 text-amber-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                      </svg>
                      <span>გამოქვეყნებამდე საჭიროა სწრაფი ავტორიზაცია</span>
                    </div>
                    <button
                      type="button"
                      onClick={openAuthModal}
                      className="shrink-0 rounded-lg bg-[var(--moss)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--leaf)] transition cursor-pointer"
                    >
                      შესვლა
                    </button>
                  </div>
                )}
              </div>
            ) : null}

            {error ? (
              <div
                role="alert"
                className="mt-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs sm:text-sm flex items-start gap-2 animate-in fade-in"
              >
                <svg className="w-4 h-4 text-red-600 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <span className="font-medium">{error}</span>
              </div>
            ) : null}

            <div className="mt-5 pt-3.5 border-t border-[var(--mist)]/70 flex items-center justify-between gap-3">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={goBack}
                  className="inline-flex items-center gap-1.5 h-10 rounded-xl border border-[var(--mist)] bg-white px-4 text-xs sm:text-sm font-semibold text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--paper)] transition active:scale-[0.98] touch-manipulation cursor-pointer"
                >
                  <span>←</span>
                  <span>უკან</span>
                </button>
              ) : (
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 h-10 rounded-xl border border-transparent px-2.5 text-xs sm:text-sm font-medium text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--paper)] transition"
                >
                  <span>←</span>
                  <span>რუკაზე დაბრუნება</span>
                </Link>
              )}

              {step < 4 ? (
                <button
                  type="button"
                  disabled={resolvingStep}
                  onClick={() => void goNext()}
                  className="inline-flex items-center gap-2 h-10.5 rounded-xl bg-[var(--moss)] px-6 text-xs sm:text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--leaf)] disabled:opacity-70 active:scale-[0.98] touch-manipulation cursor-pointer"
                >
                  <span>{resolvingStep ? "მისამართი ივსება…" : "შემდეგი"}</span>
                  {!resolvingStep ? <span>→</span> : null}
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 h-10.5 rounded-xl bg-[var(--moss)] px-6 text-xs sm:text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--leaf)] disabled:opacity-60 active:scale-[0.98] touch-manipulation cursor-pointer"
                >
                  {submitting ? "ქვეყნდება…" : "განცხადების გამოქვეყნება"}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right Sticky Summary Sidebar (Desktop) */}
        <aside className="hidden lg:block sticky top-4 rounded-2xl border border-[var(--mist)]/90 bg-white p-4.5 shadow-[0_4px_20px_rgba(20,32,28,0.04)] space-y-4">
          <div className="border-b border-[var(--mist)]/70 pb-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--moss)]">
              შეჯამება
            </p>
            <h3 className="mt-0.5 font-[family-name:var(--font-display)] text-base font-bold text-[var(--ink)]">
              განცხადების მონაცემები
            </h3>
          </div>

          <dl className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[var(--ink-soft)]">სტატუსი</dt>
              <dd className="font-semibold text-[var(--ink)]">
                {form.tone ? TONE_LABELS[form.tone] : "არჩეული არ არის"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[var(--ink-soft)]">ცხოველი</dt>
              <dd className="font-semibold text-[var(--ink)]">
                {form.animal ?? "არჩეული არ არის"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[var(--ink-soft)]">სახელი</dt>
              <dd className="font-semibold text-[var(--ink)] truncate max-w-[150px]">
                {form.name.trim() || "—"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[var(--ink-soft)]">ფოტოები</dt>
              <dd className="font-semibold text-[var(--ink)] tabular-nums">
                {form.photos.length} / 4
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[var(--ink-soft)]">ლოკაცია</dt>
              <dd className="font-semibold text-[var(--ink)] truncate max-w-[155px]">
                {form.place.trim() || (form.lat != null ? "მონიშნულია" : "—")}
              </dd>
            </div>
          </dl>

          <div className="rounded-xl bg-[var(--paper)]/75 border border-[var(--mist)]/70 p-3 text-[11px] leading-relaxed text-[var(--ink-soft)] space-y-1.5">
            <p className="font-semibold text-[var(--ink)]">სასარგებლო რჩევა</p>
            <p>
              {step === 1
                ? "აირჩიეთ ზუსტი სტატუსი, რათა რუკაზე შესაბამისი ფერის ნიშნული გამოჩნდეს."
                : step === 2
                ? "მკაფიო ფოტო და გამორჩეული ნიშნები პოვნის შანსს მნიშვნელოვნად ზრდის."
                : step === 3
                ? "მონიშნეთ ზუსტი ქუჩა ან სკვერი, სადაც ცხოველი ბოლოს შენიშნეთ."
                : "გამოქვეყნებისთანავე შეძლებთ A4 სამძებრო პოსტერის ამობეჭდვას QR კოდით."}
            </p>
          </div>
        </aside>
      </div>
    </form>
  );
}
