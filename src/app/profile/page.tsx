"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import PosterModal from "@/components/PosterModal";
import { useUserAuth } from "@/lib/userAuthContext";
import { useI18n, type Locale } from "@/lib/i18n";
import { supabase, dbRowToPetListing, type DbListingRow } from "@/lib/supabase";
import type { PetListing, ListingTone } from "@/data/listings-types";

type FeedbackBanner = {
  kind: "success" | "error";
  text: string;
};

type EditListingFormState = {
  id: string;
  tone: ListingTone;
  name: string;
  reward: string;
  contactPhone: string;
  contactName: string;
  contactSocial: string;
  description: string;
};

function getUserInitials(name?: string, email?: string): string {
  const source = (name || "").trim();
  if (source) {
    const parts = source.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      const first = [...parts[0]!][0] || "";
      const second = [...parts[1]!][0] || "";
      return `${first}${second}`.toUpperCase();
    }
    return ([...source][0] || "U").toUpperCase();
  }
  const emailChar = [...(email || "").trim()][0];
  return (emailChar || "U").toUpperCase();
}

function formatShortDate(raw?: string): string | null {
  if (!raw) return null;
  const iso = raw.slice(0, 10);
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}.${m}.${y}`;
}

function formatRewardLabel(raw?: string): string | null {
  const trimmed = (raw || "").trim();
  if (!trimmed) return null;
  if (/^\d+([.,]\d+)?$/.test(trimmed)) {
    return `${trimmed} ₾`;
  }
  return trimmed;
}

function getCoverPhoto(item: PetListing): string {
  const photos = item.photoUrls ?? [];
  const mainIdx = Math.min(
    Math.max(0, item.mainPhotoIndex ?? 0),
    Math.max(0, photos.length - 1),
  );
  return (
    photos[mainIdx] ||
    photos[0] ||
    item.photoIconUrl ||
    (item.animal === "ძაღლი" ? "/demo/dog-1.jpg" : "/demo/cat-1.jpg")
  );
}

const TONE_STYLES: Record<
  ListingTone,
  { pillClass: string; dotClass: string }
> = {
  lost: {
    pillClass: "bg-rose-50 text-rose-800 border-rose-200/90",
    dotClass: "bg-rose-500",
  },
  found: {
    pillClass: "bg-emerald-50 text-emerald-800 border-emerald-200/90",
    dotClass: "bg-emerald-500",
  },
  gift: {
    pillClass: "bg-sky-50 text-sky-800 border-sky-200/90",
    dotClass: "bg-sky-500",
  },
};

type ProfileCopy = {
  sessionExpired: string;
  statusUpdateFailed: string;
  networkError: string;
  deleteSuccess: string;
  deleteFailed: string;
  refreshSuccess: string;
  refreshFailed: string;
  errInvalidPhone: string;
  errPetNameRequired: string;
  editSuccess: string;
  editFailed: string;
  copyFailed: string;
  nameUpdateSuccess: string;
  nameUpdateFailed: string;
  gateDescription: string;
  featureStatusTitle: string;
  featureStatusSub: string;
  featureEditTitle: string;
  featureEditSub: string;
  featurePosterTitle: string;
  featurePosterSub: string;
  verified: string;
  yourNamePlaceholder: string;
  newNameAria: string;
  emailHidden: string;
  newListingBtn: string;
  statsAria: string;
  statActiveOnMap: string;
  myListingsTitle: string;
  myListingsSub: string;
  listingsFilterAria: string;
  emptyAllTitle: string;
  emptyActiveTitle: string;
  emptyResolvedTitle: string;
  emptyAllSub: string;
  emptyFilteredSub: string;
  viewAllListings: string;
  badgeAdoptedCover: string;
  badgeWithOwnerCover: string;
  pillFound: string;
  pillAdopted: string;
  pillExpired: string;
  pillActiveDays: string;
  lifespanTitle: string;
  noteMarkedFound: string;
  btnMarkFound: string;
  noteMarkedAdopted: string;
  btnMarkAdopted: string;
  noteReturnedOwner: string;
  btnReturnedOwner: string;
  btnRefresh45: string;
  noteReactivated: string;
  btnReactivate: string;
  posterTooltip: string;
  linkCopied: string;
  deleteListingTitle: string;
  editModalSub: string;
  fieldPetNameRequired: string;
  fieldPetName: string;
  fieldReward: string;
  fieldRewardPlaceholder: string;
  fieldPhone: string;
  fieldContactName: string;
  fieldSocialPlaceholder: string;
  fieldDescription: string;
  fieldDescriptionPlaceholder: string;
  saveChanges: string;
  deleteConfirmBody: string;
  deleting: string;
};

const COPY: Record<Locale, ProfileCopy> = {
  ka: {
    sessionExpired: "სესია ვადაგასულია — გთხოვთ ხელახლა გაიაროთ ავტორიზაცია.",
    statusUpdateFailed: "სტატუსის შეცვლა ვერ მოხერხდა.",
    networkError: "სერვერთან კავშირის შეცდომა. სცადეთ თავიდან.",
    deleteSuccess: "განცხადება წარმატებით წაიშალა.",
    deleteFailed: "განცხადების წაშლა ვერ მოხერხდა.",
    refreshSuccess: "განცხადების ვადა განახლდა კიდევ 45 დღით.",
    refreshFailed: "ვადის განახლება ვერ მოხერხდა.",
    errInvalidPhone: "მიუთითეთ სწორი ტელეფონის ნომერი (მინიმუმ 9 ციფრი).",
    errPetNameRequired: "მიუთითეთ ცხოველის სახელი.",
    editSuccess: "განცხადების მონაცემები წარმატებით განახლდა.",
    editFailed: "ცვლილებების შენახვა ვერ მოხერხდა.",
    copyFailed: "ბმულის კოპირება ვერ მოხერხდა.",
    nameUpdateSuccess: "პროფილის სახელი წარმატებით განახლდა.",
    nameUpdateFailed: "სახელის განახლება ვერ მოხერხდა.",
    gateDescription:
      "გაიარეთ სწრაფი ავტორიზაცია თქვენი განცხადებების სამართავად, მონაცემების განსაახლებლად და სამძებრო პოსტერის დასაბეჭდად.",
    featureStatusTitle: "სტატუსის მართვა",
    featureStatusSub: "მონიშნეთ ნაპოვნად ან გაახანგრძლივეთ ვადა",
    featureEditTitle: "სწრაფი ჩასწორება",
    featureEditSub: "განაახლეთ ნომერი, აღწერა ან ჯილდო",
    featurePosterTitle: "A4 პოსტერი",
    featurePosterSub: "დაბეჭდეთ მზა ფლაერი QR კოდით",
    verified: "ვერიფიცირებული",
    yourNamePlaceholder: "თქვენი სახელი",
    newNameAria: "ახალი სახელი",
    emailHidden: "ელფოსტა საჯაროდ დაფარულია",
    newListingBtn: "ახალი განცხადება",
    statsAria: "სტატისტიკა",
    statActiveOnMap: "აქტიური რუკაზე",
    myListingsTitle: "ჩემი განცხადებები",
    myListingsSub:
      "მართეთ სტატუსი, ჩაასწორეთ საკონტაქტო მონაცემები ან ამობეჭდეთ A4 პოსტერი",
    listingsFilterAria: "განცხადებების ფილტრი",
    emptyAllTitle: "თქვენ ჯერ არ გაქვთ დამატებული განცხადება",
    emptyActiveTitle: "აქტიური განცხადებები არ მოიძებნა",
    emptyResolvedTitle: "დასრულებული განცხადებები ჯერ არ არის",
    emptyAllSub:
      "დაკარგული, ნაპოვნი ან გასაჩუქებელი ცხოველის რუკაზე დასამატებლად შეავსეთ მარტივი ფორმა.",
    emptyFilteredSub:
      "სტატუსის შეცვლის შემდეგ განცხადებები შესაბამის ჩანართში გამოჩნდება.",
    viewAllListings: "ყველა განცხადების ნახვა",
    badgeAdoptedCover: "გაჩუქებულია",
    badgeWithOwnerCover: "პატრონთანაა",
    pillFound: "ნაპოვნია",
    pillAdopted: "გაჩუქდა",
    pillExpired: "ვადაგასულია (45+ დღე)",
    pillActiveDays: "აქტიურია · {days} დღე",
    lifespanTitle: "რუკაზე აქტიურია კიდევ {days} დღის განმავლობაში",
    noteMarkedFound: "გილოცავთ! ცხოველი მონიშნულია როგორც ნაპოვნი.",
    btnMarkFound: "მონიშვნა ნაპოვნად",
    noteMarkedAdopted: "გილოცავთ! ცხოველმა იპოვა ახალი სახლი.",
    btnMarkAdopted: "მონიშვნა გაჩუქებულად",
    noteReturnedOwner: "გილოცავთ! ცხოველი დაუბრუნდა პატრონს.",
    btnReturnedOwner: "დაუბრუნდა პატრონს",
    btnRefresh45: "ვადის განახლება (+45 დღე)",
    noteReactivated: "განცხადება დაბრუნდა აქტიურ სტატუსში რუკაზე.",
    btnReactivate: "ხელახლა აქტივაცია",
    posterTooltip: "A4 სამძებრო პოსტერის ნახვა და ბეჭდვა",
    linkCopied: "ბმული დაკოპირდა",
    deleteListingTitle: "განცხადების წაშლა",
    editModalSub: "განაახლეთ აღწერა ან საკონტაქტო მონაცემები",
    fieldPetNameRequired: "ცხოველის სახელი *",
    fieldPetName: "ცხოველის სახელი",
    fieldReward: "ჯილდო (სურვილისამებრ)",
    fieldRewardPlaceholder: "მაგ. 200 ₾",
    fieldPhone: "საკონტაქტო ტელეფონი *",
    fieldContactName: "საკონტაქტო პირი",
    fieldSocialPlaceholder: "ბმული ან საკონტაქტო სახელი",
    fieldDescription: "აღწერა და განსაკუთრებული ნიშნები",
    fieldDescriptionPlaceholder: "დამატებითი დეტალები ცხოველის შესახებ...",
    saveChanges: "ცვლილებების შენახვა",
    deleteConfirmBody:
      "დარწმუნებული ხართ, რომ გსურთ განცხადების წაშლა? ეს მოქმედება შეუქცევადია და განცხადება გაქრება რუკიდან.",
    deleting: "იშლება...",
  },
  en: {
    sessionExpired: "Your session has expired — please sign in again.",
    statusUpdateFailed: "Failed to update status.",
    networkError: "Server connection error. Please try again.",
    deleteSuccess: "Listing deleted successfully.",
    deleteFailed: "Failed to delete listing.",
    refreshSuccess: "Listing renewed for another 45 days.",
    refreshFailed: "Failed to renew listing.",
    errInvalidPhone: "Please enter a valid phone number (at least 9 digits).",
    errPetNameRequired: "Please enter the pet's name.",
    editSuccess: "Listing details updated successfully.",
    editFailed: "Failed to save changes.",
    copyFailed: "Failed to copy link.",
    nameUpdateSuccess: "Profile name updated successfully.",
    nameUpdateFailed: "Failed to update name.",
    gateDescription:
      "Sign in quickly to manage your listings, update details, and print an A4 search poster.",
    featureStatusTitle: "Status control",
    featureStatusSub: "Mark as found or extend expiration",
    featureEditTitle: "Quick edit",
    featureEditSub: "Update phone, description, or reward",
    featurePosterTitle: "A4 Poster",
    featurePosterSub: "Print a ready-made flyer with QR code",
    verified: "Verified",
    yourNamePlaceholder: "Your name",
    newNameAria: "New name",
    emailHidden: "Email is hidden publicly",
    newListingBtn: "New listing",
    statsAria: "Statistics",
    statActiveOnMap: "Active on map",
    myListingsTitle: "My listings",
    myListingsSub:
      "Manage status, edit contact details, or print an A4 poster",
    listingsFilterAria: "Filter listings",
    emptyAllTitle: "You haven't posted any listings yet",
    emptyActiveTitle: "No active listings found",
    emptyResolvedTitle: "No resolved listings yet",
    emptyAllSub:
      "Fill out a quick form to add a lost, found, or adoptable pet to the map.",
    emptyFilteredSub:
      "After updating a listing's status, it will appear in the matching tab.",
    viewAllListings: "View all listings",
    badgeAdoptedCover: "Adopted",
    badgeWithOwnerCover: "Reunited",
    pillFound: "Found",
    pillAdopted: "Adopted",
    pillExpired: "Expired (45+ days)",
    pillActiveDays: "Active · {days}d left",
    lifespanTitle: "Active on the map for {days} more days",
    noteMarkedFound: "Congratulations! The pet has been marked as found.",
    btnMarkFound: "Mark as found",
    noteMarkedAdopted: "Congratulations! The pet found a new home.",
    btnMarkAdopted: "Mark as adopted",
    noteReturnedOwner: "Congratulations! The pet was reunited with its owner.",
    btnReturnedOwner: "Returned to owner",
    btnRefresh45: "Renew (+45 days)",
    noteReactivated: "Listing is active on the map again.",
    btnReactivate: "Reactivate",
    posterTooltip: "Preview and print A4 search poster",
    linkCopied: "Link copied",
    deleteListingTitle: "Delete listing",
    editModalSub: "Update description or contact details",
    fieldPetNameRequired: "Pet name *",
    fieldPetName: "Pet name",
    fieldReward: "Reward (optional)",
    fieldRewardPlaceholder: "e.g. 200 ₾",
    fieldPhone: "Contact phone *",
    fieldContactName: "Contact person",
    fieldSocialPlaceholder: "Link or username",
    fieldDescription: "Description & distinguishing marks",
    fieldDescriptionPlaceholder: "Additional details about the pet...",
    saveChanges: "Save changes",
    deleteConfirmBody:
      "Are you sure you want to delete this listing? This action cannot be undone and it will be removed from the map.",
    deleting: "Deleting...",
  },
  ru: {
    sessionExpired: "Сессия истекла — пожалуйста, войдите снова.",
    statusUpdateFailed: "Не удалось обновить статус.",
    networkError: "Ошибка соединения с сервером. Попробуйте снова.",
    deleteSuccess: "Объявление успешно удалено.",
    deleteFailed: "Не удалось удалить объявление.",
    refreshSuccess: "Срок объявления продлён ещё на 45 дней.",
    refreshFailed: "Не удалось продлить срок.",
    errInvalidPhone: "Укажите корректный номер телефона (минимум 9 цифр).",
    errPetNameRequired: "Укажите кличку животного.",
    editSuccess: "Данные объявления успешно обновлены.",
    editFailed: "Не удалось сохранить изменения.",
    copyFailed: "Не удалось скопировать ссылку.",
    nameUpdateSuccess: "Имя профиля успешно обновлено.",
    nameUpdateFailed: "Не удалось обновить имя.",
    gateDescription:
      "Войдите в аккаунт, чтобы управлять объявлениями, обновлять контакты и печатать постеры для поиска.",
    featureStatusTitle: "Управление статусом",
    featureStatusSub: "Отмечайте найденным или продлевайте срок",
    featureEditTitle: "Быстрое редактирование",
    featureEditSub: "Обновляйте телефон, описание или награду",
    featurePosterTitle: "Постер A4",
    featurePosterSub: "Печатайте готовое объявление с QR-кодом",
    verified: "Подтверждён",
    yourNamePlaceholder: "Ваше имя",
    newNameAria: "Новое имя",
    emailHidden: "Почта скрыта от других",
    newListingBtn: "Новое объявление",
    statsAria: "Статистика",
    statActiveOnMap: "Активно на карте",
    myListingsTitle: "Мои объявления",
    myListingsSub:
      "Управляйте статусом, обновляйте контакты или распечатайте постер A4",
    listingsFilterAria: "Фильтр объявлений",
    emptyAllTitle: "У вас пока нет объявлений",
    emptyActiveTitle: "Активные объявления не найдены",
    emptyResolvedTitle: "Завершённых объявлений пока нет",
    emptyAllSub:
      "Заполните короткую форму, чтобы добавить потерянное, найденное или отдаваемое животное на карту.",
    emptyFilteredSub:
      "После смены статуса объявления появятся в соответствующей вкладке.",
    viewAllListings: "Показать все объявления",
    badgeAdoptedCover: "В добрых руках",
    badgeWithOwnerCover: "Дома",
    pillFound: "Найден",
    pillAdopted: "Отдан",
    pillExpired: "Срок истёк (45+ дн.)",
    pillActiveDays: "Активно · {days} дн.",
    lifespanTitle: "Активно на карте ещё {days} дн.",
    noteMarkedFound: "Поздравляем! Животное отмечено как найденное.",
    btnMarkFound: "Отметить найденным",
    noteMarkedAdopted: "Поздравляем! Животное нашло новый дом.",
    btnMarkAdopted: "Отметить отданным",
    noteReturnedOwner: "Поздравляем! Животное вернулось к хозяину.",
    btnReturnedOwner: "Вернулся к хозяину",
    btnRefresh45: "Продлить (+45 дн.)",
    noteReactivated: "Объявление снова активно на карте.",
    btnReactivate: "Активировать снова",
    posterTooltip: "Просмотр и печать постера A4",
    linkCopied: "Ссылка скопирована",
    deleteListingTitle: "Удалить объявление",
    editModalSub: "Обновите описание или контактные данные",
    fieldPetNameRequired: "Кличка животного *",
    fieldPetName: "Кличка животного",
    fieldReward: "Вознаграждение (необязательно)",
    fieldRewardPlaceholder: "напр. 200 ₾",
    fieldPhone: "Контактный телефон *",
    fieldContactName: "Контактное лицо",
    fieldSocialPlaceholder: "Ссылка или имя пользователя",
    fieldDescription: "Описание и особые приметы",
    fieldDescriptionPlaceholder: "Дополнительные детали о животном...",
    saveChanges: "Сохранить изменения",
    deleteConfirmBody:
      "Вы уверены, что хотите удалить это объявление? Действие необратимо, и объявление исчезнет с карты.",
    deleting: "Удаление...",
  },
};

export default function MyListingsPage() {
  const { locale, t, toneLabel, animalLabel, sexLabel } = useI18n();
  const copy = COPY[locale];

  const {
    user,
    isLoading: authLoading,
    openAuthModal,
    updateProfileName,
    logout,
  } = useUserAuth();

  const [listings, setListings] = useState<PetListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "active" | "resolved">("all");
  const [nowMs] = useState(() => Date.now());
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);

  // Modals & Action states
  const [selectedPosterListing, setSelectedPosterListing] =
    useState<PetListing | null>(null);
  const [editingListing, setEditingListing] =
    useState<EditListingFormState | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  // Profile name editing state
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameInput, setNameInput] = useState("");
  const [isSavingName, setIsSavingName] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);

  const showFeedback = (kind: FeedbackBanner["kind"], text: string) => {
    setFeedback({ kind, text });
  };

  // Auto-dismiss feedback banner
  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => {
      setFeedback(null);
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  // Escape handler for Edit & Delete modals
  useEffect(() => {
    if (!editingListing && !deleteConfirmId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isProcessing) {
        setEditingListing(null);
        setEditError(null);
        setDeleteConfirmId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editingListing, deleteConfirmId, isProcessing]);

  // Load user's listings
  useEffect(() => {
    let ignore = false;
    if (authLoading) return;

    if (!user) {
      const timer = setTimeout(() => {
        if (ignore) return;
        setListings([]);
        setLoading(false);
      }, 0);
      return () => {
        ignore = true;
        clearTimeout(timer);
      };
    }

    async function loadUserListings() {
      setLoading(true);
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (session?.access_token) {
          const res = await fetch("/api/listings/user", {
            headers: {
              Authorization: `Bearer ${session.access_token}`,
            },
          });

          if (ignore) return;

          if (res.ok) {
            const json = await res.json();
            setListings(json.listings || []);
            setLoading(false);
            return;
          }
        }

        // Direct Supabase fallback
        const { data, error } = await supabase
          .from("listings")
          .select("*")
          .eq("user_id", user!.id)
          .order("created_at", { ascending: false });

        if (ignore) return;

        if (!error && Array.isArray(data)) {
          setListings((data as DbListingRow[]).map(dbRowToPetListing));
        } else {
          setListings([]);
        }
      } catch (err) {
        console.warn("Failed to load user listings:", err);
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    loadUserListings();

    return () => {
      ignore = true;
    };
  }, [user, authLoading]);

  // Update listing status (active <-> resolved / adopted)
  const handleStatusUpdate = async (
    id: string,
    newStatus: "active" | "resolved" | "adopted",
    successNote: string,
  ) => {
    try {
      setIsProcessing(true);
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        showFeedback("error", copy.sessionExpired);
        openAuthModal();
        return;
      }

      const res = await fetch("/api/listings/user", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ id, status: newStatus }),
      });

      if (res.ok) {
        showFeedback("success", successNote);
        setListings((prev) =>
          prev.map((l) => (l.id === id ? { ...l, status: newStatus } : l)),
        );
      } else {
        const json = await res.json().catch(() => null);
        showFeedback("error", json?.error || copy.statusUpdateFailed);
      }
    } catch {
      showFeedback("error", copy.networkError);
    } finally {
      setIsProcessing(false);
    }
  };

  // Delete listing securely
  const handleDelete = async (id: string) => {
    try {
      setIsProcessing(true);
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        showFeedback("error", copy.sessionExpired);
        setDeleteConfirmId(null);
        openAuthModal();
        return;
      }

      const res = await fetch("/api/listings/user", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ id }),
      });

      if (res.ok) {
        showFeedback("success", copy.deleteSuccess);
        setDeleteConfirmId(null);
        setListings((prev) => prev.filter((l) => l.id !== id));
      } else {
        const json = await res.json().catch(() => null);
        showFeedback("error", json?.error || copy.deleteFailed);
      }
    } catch {
      showFeedback("error", copy.networkError);
    } finally {
      setIsProcessing(false);
    }
  };

  // Refresh 45-day listing lifespan
  const handleRefreshDate = async (id: string) => {
    try {
      setIsProcessing(true);
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        showFeedback("error", copy.sessionExpired);
        openAuthModal();
        return;
      }

      const res = await fetch("/api/listings/user", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ id, refreshDate: true }),
      });

      if (res.ok) {
        showFeedback("success", copy.refreshSuccess);
        setListings((prev) =>
          prev.map((l) =>
            l.id === id
              ? { ...l, createdAt: new Date().toISOString(), status: "active" }
              : l,
          ),
        );
      } else {
        showFeedback("error", copy.refreshFailed);
      }
    } catch {
      showFeedback("error", copy.networkError);
    } finally {
      setIsProcessing(false);
    }
  };

  // Open Quick-Edit modal for a listing
  const openEditModal = (item: PetListing) => {
    setEditError(null);
    setEditingListing({
      id: item.id,
      tone: item.tone,
      name: item.name === "უცნობი" ? "" : item.name || "",
      reward: item.reward || "",
      contactPhone: item.contactPhone || "",
      contactName: item.contactName || "",
      contactSocial: item.contactSocial || "",
      description: item.description || "",
    });
  };

  // Save edited listing details
  const handleSaveListingEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingListing || isProcessing) return;

    const cleanPhone = editingListing.contactPhone.trim();
    if (cleanPhone.replace(/\D/g, "").length < 9) {
      setEditError(copy.errInvalidPhone);
      return;
    }
    if (editingListing.tone === "gift" && !editingListing.name.trim()) {
      setEditError(copy.errPetNameRequired);
      return;
    }

    try {
      setIsProcessing(true);
      setEditError(null);

      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        setEditError(copy.sessionExpired);
        return;
      }

      const finalName = editingListing.name.trim() || "უცნობი";
      const finalReward =
        editingListing.tone === "lost" ? editingListing.reward.trim() : "";
      const finalContactName = editingListing.contactName.trim();
      const finalContactSocial = editingListing.contactSocial.trim();
      const finalDescription = editingListing.description.trim();

      const res = await fetch("/api/listings/user", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          id: editingListing.id,
          name: finalName,
          reward: finalReward,
          contactPhone: cleanPhone,
          contactName: finalContactName,
          contactSocial: finalContactSocial,
          description: finalDescription,
        }),
      });

      if (res.ok) {
        setListings((prev) =>
          prev.map((item) =>
            item.id === editingListing.id
              ? {
                  ...item,
                  name: finalName,
                  reward: finalReward || undefined,
                  contactPhone: cleanPhone,
                  contactName: finalContactName || undefined,
                  contactSocial: finalContactSocial || undefined,
                  description: finalDescription || undefined,
                }
              : item,
          ),
        );
        setEditingListing(null);
        showFeedback("success", copy.editSuccess);
      } else {
        const json = await res.json().catch(() => null);
        setEditError(json?.error || copy.editFailed);
      }
    } catch {
      setEditError(copy.networkError);
    } finally {
      setIsProcessing(false);
    }
  };

  // Copy public listing link
  const handleCopyListingUrl = async (id: string) => {
    try {
      const origin =
        typeof window !== "undefined" && window.location.hostname !== "localhost"
          ? window.location.origin
          : "https://piu.ge";
      await navigator.clipboard.writeText(
        `${origin}/gancxadeba/${encodeURIComponent(id)}`,
      );
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 2200);
    } catch {
      showFeedback("error", copy.copyFailed);
    }
  };

  const getListingAge = (createdAt?: string) => {
    if (!createdAt) return { days: 0, isExpired: false, daysLeft: 45 };
    const ms = Math.max(0, nowMs - new Date(createdAt).getTime());
    const days = Math.floor(ms / (1000 * 60 * 60 * 24));
    return { days, isExpired: days >= 45, daysLeft: Math.max(0, 45 - days) };
  };

  const handleStartEditName = () => {
    setNameInput(user?.name || "");
    setNameError(null);
    setIsEditingName(true);
  };

  const handleCancelEditName = () => {
    setIsEditingName(false);
    setNameError(null);
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingName) return;

    setIsSavingName(true);
    setNameError(null);

    const res = await updateProfileName(nameInput);
    setIsSavingName(false);

    if (res.ok) {
      setIsEditingName(false);
      showFeedback("success", copy.nameUpdateSuccess);
    } else {
      setNameError(res.error || copy.nameUpdateFailed);
    }
  };

  const filteredListings = listings.filter((item) => {
    const st = item.status || "active";
    if (filter === "active") return st === "active";
    if (filter === "resolved") return st === "resolved" || st === "adopted";
    return true;
  });

  const activeCount = listings.filter(
    (l) => (l.status || "active") === "active",
  ).length;
  const resolvedCount = listings.filter(
    (l) => l.status === "resolved" || l.status === "adopted",
  ).length;
  const totalViews = listings.reduce((sum, l) => sum + (l.views ?? 0), 0);

  const showAvatarImage = Boolean(
    user?.avatarUrl && failedAvatarUrl !== user.avatarUrl,
  );
  const resolvedAvatarSrc = user?.avatarUrl
    ? user.avatarUrl.includes("googleusercontent.com")
      ? user.avatarUrl.replace(/=s\d+-c$/, "=s256-c")
      : user.avatarUrl
    : undefined;

  return (
    <div className="flex min-h-screen flex-col bg-[linear-gradient(180deg,#e5efe9_0%,#eef4f0_280px,#eef4f0_100%)] text-[var(--ink)]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-4 sm:px-6 md:py-5">
        {authLoading ? (
          /* Skeleton during initial session check */
          <div className="space-y-4 animate-pulse">
            <div className="overflow-hidden rounded-2xl border border-[var(--mist)]/80 bg-white">
              <div className="h-20 sm:h-22 bg-[var(--mist)]/60" />
              <div className="relative z-10 px-5 pb-4.5">
                <div className="-mt-8 sm:-mt-9 h-16 w-16 sm:h-18 sm:w-18 rounded-2xl bg-[var(--mist)] ring-4 ring-white" />
                <div className="mt-3 h-5 w-44 rounded-lg bg-[var(--mist)]/70" />
                <div className="mt-2 h-4 w-60 rounded-lg bg-[var(--mist)]/50" />
              </div>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-22 rounded-2xl border border-[var(--mist)]/70 bg-white p-4"
                />
              ))}
            </div>
            <div className="h-44 rounded-2xl border border-[var(--mist)]/70 bg-white" />
          </div>
        ) : !user ? (
          /* Unauthenticated Gate */
          <div className="my-8 sm:my-14 mx-auto max-w-xl overflow-hidden rounded-3xl border border-[var(--mist)] bg-white shadow-[0_12px_40px_rgba(20,32,28,0.06)]">
            <div className="h-2 bg-gradient-to-r from-[var(--moss)] via-[var(--leaf)] to-[var(--lake)]" />
            <div className="p-7 sm:p-10 text-center">
              <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--paper)] text-[var(--moss)] border border-[var(--mist)]/70">
                <svg
                  className="h-7 w-7"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.75}
                    d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                  />
                </svg>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink)]">
                {t.profile.title}
              </h1>
              <p className="mt-2.5 text-sm text-[var(--ink-soft)] leading-relaxed max-w-md mx-auto">
                {copy.gateDescription}
              </p>

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left">
                <div className="rounded-xl bg-[var(--paper)]/70 border border-[var(--mist)]/60 p-3">
                  <p className="text-xs font-semibold text-[var(--ink)]">
                    {copy.featureStatusTitle}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--ink-soft)]">
                    {copy.featureStatusSub}
                  </p>
                </div>
                <div className="rounded-xl bg-[var(--paper)]/70 border border-[var(--mist)]/60 p-3">
                  <p className="text-xs font-semibold text-[var(--ink)]">
                    {copy.featureEditTitle}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--ink-soft)]">
                    {copy.featureEditSub}
                  </p>
                </div>
                <div className="rounded-xl bg-[var(--paper)]/70 border border-[var(--mist)]/60 p-3">
                  <p className="text-xs font-semibold text-[var(--ink)]">
                    {copy.featurePosterTitle}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--ink-soft)]">
                    {copy.featurePosterSub}
                  </p>
                </div>
              </div>

              <div className="mt-7">
                <button
                  type="button"
                  onClick={openAuthModal}
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[var(--moss)] px-7 text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--leaf)] active:scale-[0.99] touch-manipulation cursor-pointer"
                >
                  <span>{t.nav.loginOrRegister}</span>
                  <svg
                    className="h-4 w-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M14 5l7 7m0 0l-7 7m7-7H3"
                    />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Authenticated Dashboard */
          <div className="space-y-4">
            {/* Feedback Banner */}
            {feedback && (
              <div
                role="status"
                className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 text-xs sm:text-sm font-medium shadow-2xs animate-in fade-in duration-150 ${
                  feedback.kind === "success"
                    ? "border-emerald-200 bg-emerald-50/95 text-emerald-900"
                    : "border-rose-200 bg-rose-50/95 text-rose-900"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {feedback.kind === "success" ? (
                    <svg
                      className="h-4 w-4 shrink-0 text-emerald-600"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2.2}
                        d="M5 13l4 4L19 7"
                      />
                    </svg>
                  ) : (
                    <svg
                      className="h-4 w-4 shrink-0 text-rose-600"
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
                  )}
                  <span className="truncate">{feedback.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setFeedback(null)}
                  className="shrink-0 rounded-lg p-1 opacity-70 hover:opacity-100 transition"
                  aria-label={t.common.close}
                >
                  <svg
                    className="h-4 w-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              </div>
            )}

            {/* 1. Executive Profile Identity Card */}
            <section className="overflow-hidden rounded-2xl border border-[var(--mist)]/90 bg-white shadow-[0_6px_24px_rgba(20,32,28,0.045)]">
              {/* Architectural Header Strip */}
              <div className="relative z-0 h-20 sm:h-22 bg-gradient-to-r from-[#153529] via-[var(--moss)] to-[#285e49]">
                <div
                  aria-hidden="true"
                  className="absolute inset-0 opacity-20"
                  style={{
                    backgroundImage:
                      "radial-gradient(rgba(255,255,255,0.65) 1px, transparent 1px)",
                    backgroundSize: "16px 16px",
                  }}
                />
                <div className="relative flex h-full items-start justify-between px-5 pt-3 sm:px-6">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-white/90 backdrop-blur-xs border border-white/10">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                    <span>{t.profile.title}</span>
                  </span>

                  <button
                    type="button"
                    onClick={logout}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 px-3 py-1 text-xs font-medium text-white/95 backdrop-blur-xs transition active:scale-95 touch-manipulation cursor-pointer"
                  >
                    <svg
                      className="h-3.5 w-3.5 opacity-90"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                      />
                    </svg>
                    <span>{t.nav.logout}</span>
                  </button>
                </div>
              </div>

              {/* Profile Identity Body */}
              <div className="relative z-10 px-5 pb-4.5 sm:px-6">
                <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3.5">
                  {/* Avatar + Name/Email */}
                  <div className="flex flex-col sm:flex-row sm:items-end gap-3.5 min-w-0 flex-1">
                    <div className="relative z-10 -mt-8 sm:-mt-9 h-16 w-16 sm:h-18 sm:w-18 shrink-0 rounded-2xl bg-[var(--moss)] text-white ring-4 ring-white shadow-md overflow-hidden flex items-center justify-center">
                      {showAvatarImage && resolvedAvatarSrc ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={resolvedAvatarSrc}
                          alt={user.name || t.nav.profile}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedAvatarUrl(user.avatarUrl || null)
                          }
                          className="h-full w-full object-cover object-center"
                        />
                      ) : (
                        <span className="font-display text-2xl font-bold tracking-tight select-none">
                          {getUserInitials(user.name, user.email)}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 pt-0.5 sm:pb-0.5">
                      {!isEditingName ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink)] truncate max-w-full">
                            {user.name || t.common.user}
                          </h1>

                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                            <svg
                              className="h-3 w-3 text-emerald-600"
                              fill="currentColor"
                              viewBox="0 0 20 20"
                            >
                              <path
                                fillRule="evenodd"
                                d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                                clipRule="evenodd"
                              />
                            </svg>
                            <span>{copy.verified}</span>
                          </span>

                          <button
                            type="button"
                            onClick={handleStartEditName}
                            aria-label={t.profile.editName}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--mist)] bg-[var(--paper)]/55 hover:bg-[var(--paper)] px-2.5 py-1 text-xs font-medium text-[var(--ink-soft)] hover:text-[var(--ink)] transition active:scale-95 touch-manipulation cursor-pointer"
                          >
                            <svg
                              className="h-3.5 w-3.5"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={1.8}
                                d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"
                              />
                            </svg>
                            <span>{t.profile.editName}</span>
                          </button>
                        </div>
                      ) : (
                        <form
                          onSubmit={handleSaveName}
                          className="space-y-1.5 max-w-md"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={nameInput}
                              onChange={(e) => {
                                setNameInput(e.target.value);
                                if (nameError) setNameError(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Escape") {
                                  handleCancelEditName();
                                }
                              }}
                              maxLength={40}
                              autoFocus
                              disabled={isSavingName}
                              placeholder={copy.yourNamePlaceholder}
                              aria-label={copy.newNameAria}
                              className="flex-1 min-w-[170px] h-9.5 px-3 rounded-xl border border-[var(--moss)] bg-white text-base sm:text-sm font-medium text-[var(--ink)] outline-none focus:ring-2 focus:ring-[var(--moss)]/20 transition"
                            />
                            <div className="flex items-center gap-1.5">
                              <button
                                type="submit"
                                disabled={isSavingName}
                                className="h-9.5 px-3.5 rounded-xl bg-[var(--moss)] hover:bg-[var(--leaf)] text-white text-xs font-semibold transition disabled:opacity-50 active:scale-95 touch-manipulation cursor-pointer"
                              >
                                {isSavingName ? t.common.saving : t.common.save}
                              </button>
                              <button
                                type="button"
                                onClick={handleCancelEditName}
                                disabled={isSavingName}
                                className="h-9.5 px-3 rounded-xl border border-[var(--mist)] hover:bg-[var(--paper)] text-[var(--ink-soft)] text-xs font-semibold transition disabled:opacity-50 active:scale-95 touch-manipulation cursor-pointer"
                              >
                                {t.common.cancel}
                              </button>
                            </div>
                          </div>
                          {nameError && (
                            <p className="text-xs text-rose-600 font-medium">
                              {nameError}
                            </p>
                          )}
                        </form>
                      )}

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--ink-soft)]">
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          <svg
                            className="h-3.5 w-3.5 shrink-0 text-[var(--ink-soft)]/80"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={1.8}
                              d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                            />
                          </svg>
                          <span className="truncate">{user.email}</span>
                        </span>

                        <span className="hidden sm:inline text-[var(--mist)]">
                          •
                        </span>

                        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--ink-soft)]/85">
                          <svg
                            className="h-3 w-3 shrink-0 text-[var(--moss)]"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                            />
                          </svg>
                          <span>{copy.emailHidden}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Primary CTA */}
                  <Link
                    href="/gancxadeba"
                    className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--moss)] hover:bg-[var(--leaf)] px-4.5 text-xs sm:text-sm font-semibold text-white shadow-xs transition active:scale-[0.99] touch-manipulation"
                  >
                    <svg
                      className="h-4 w-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2.2}
                        d="M12 4v16m8-8H4"
                      />
                    </svg>
                    <span>{copy.newListingBtn}</span>
                  </Link>
                </div>
              </div>
            </section>

            {/* 2. KPI Metrics Strip */}
            <section
              aria-label={copy.statsAria}
              className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
            >
              <div className="rounded-2xl border border-[var(--mist)]/85 bg-white p-4 sm:p-4.5 shadow-2xs flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] sm:text-xs font-medium text-[var(--ink-soft)]">
                    {t.profile.statTotal}
                  </p>
                  <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[var(--ink)]">
                    {loading ? "—" : listings.length}
                  </p>
                </div>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--paper)] text-[var(--moss)]">
                  <svg
                    className="h-5 w-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.75}
                      d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
                    />
                  </svg>
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--mist)]/85 bg-white p-4 sm:p-4.5 shadow-2xs flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] sm:text-xs font-medium text-[var(--ink-soft)]">
                    {copy.statActiveOnMap}
                  </p>
                  <p className="mt-1 font-display text-2xl font-bold tabular-nums text-emerald-700">
                    {loading ? "—" : activeCount}
                  </p>
                </div>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <svg
                    className="h-5 w-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.75}
                      d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
                    />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.75}
                      d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"
                    />
                  </svg>
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--mist)]/85 bg-white p-4 sm:p-4.5 shadow-2xs flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] sm:text-xs font-medium text-[var(--ink-soft)]">
                    {t.profile.statResolved}
                  </p>
                  <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[var(--lake)]">
                    {loading ? "—" : resolvedCount}
                  </p>
                </div>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-[var(--lake)]">
                  <svg
                    className="h-5 w-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.75}
                      d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--mist)]/85 bg-white p-4 sm:p-4.5 shadow-2xs flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] sm:text-xs font-medium text-[var(--ink-soft)]">
                    {t.profile.statViews}
                  </p>
                  <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[var(--ink)]">
                    {loading ? "—" : totalViews}
                  </p>
                </div>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--paper)] text-[var(--ink-soft)]">
                  <svg
                    className="h-5 w-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.75}
                      d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                    />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.75}
                      d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                    />
                  </svg>
                </div>
              </div>
            </section>

            {/* 3. Listings Portfolio Section */}
            <section className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-[var(--ink)]">
                    {copy.myListingsTitle}
                  </h2>
                  <p className="text-xs text-[var(--ink-soft)] mt-0.5">
                    {copy.myListingsSub}
                  </p>
                </div>

                {/* Segmented Filter Control */}
                <div
                  role="tablist"
                  aria-label={copy.listingsFilterAria}
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--mist)]/90 bg-white/80 p-1 text-xs font-medium shadow-2xs self-start sm:self-auto"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={filter === "all"}
                    onClick={() => setFilter("all")}
                    className={`rounded-lg px-3 py-1.5 transition whitespace-nowrap cursor-pointer ${
                      filter === "all"
                        ? "bg-[var(--moss)] text-white font-semibold shadow-2xs"
                        : "text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--paper)]/60"
                    }`}
                  >
                    {t.profile.tabAll}{" "}
                    <span className="ml-0.5 tabular-nums opacity-85">
                      ({listings.length})
                    </span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={filter === "active"}
                    onClick={() => setFilter("active")}
                    className={`rounded-lg px-3 py-1.5 transition whitespace-nowrap cursor-pointer ${
                      filter === "active"
                        ? "bg-[var(--moss)] text-white font-semibold shadow-2xs"
                        : "text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--paper)]/60"
                    }`}
                  >
                    {t.profile.tabActive}{" "}
                    <span className="ml-0.5 tabular-nums opacity-85">
                      ({activeCount})
                    </span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={filter === "resolved"}
                    onClick={() => setFilter("resolved")}
                    className={`rounded-lg px-3 py-1.5 transition whitespace-nowrap cursor-pointer ${
                      filter === "resolved"
                        ? "bg-[var(--moss)] text-white font-semibold shadow-2xs"
                        : "text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--paper)]/60"
                    }`}
                  >
                    {t.profile.tabResolved}{" "}
                    <span className="ml-0.5 tabular-nums opacity-85">
                      ({resolvedCount})
                    </span>
                  </button>
                </div>
              </div>

              {loading ? (
                <div className="space-y-4">
                  {[1, 2].map((n) => (
                    <div
                      key={n}
                      className="h-44 rounded-2xl border border-[var(--mist)]/75 bg-white animate-pulse"
                    />
                  ))}
                </div>
              ) : filteredListings.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--mist)] bg-white px-6 py-14 text-center">
                  <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--paper)] text-[var(--moss)]">
                    <svg
                      className="h-6 w-6"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={1.75}
                        d="M9 13h6m-3-3v6m5 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                      />
                    </svg>
                  </div>
                  <h3 className="font-display text-base sm:text-lg font-bold text-[var(--ink)]">
                    {filter === "all"
                      ? copy.emptyAllTitle
                      : filter === "active"
                      ? copy.emptyActiveTitle
                      : copy.emptyResolvedTitle}
                  </h3>
                  <p className="mt-1.5 text-xs sm:text-sm text-[var(--ink-soft)] max-w-md mx-auto leading-relaxed">
                    {filter === "all"
                      ? copy.emptyAllSub
                      : copy.emptyFilteredSub}
                  </p>
                  {filter === "all" ? (
                    <Link
                      href="/gancxadeba"
                      className="mt-5 inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--moss)] hover:bg-[var(--leaf)] px-5 text-xs font-semibold text-white transition shadow-2xs"
                    >
                      <svg
                        className="h-4 w-4"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2.2}
                          d="M12 4v16m8-8H4"
                        />
                      </svg>
                      <span>{t.nav.addListing}</span>
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setFilter("all")}
                      className="mt-4 inline-flex h-9 items-center rounded-xl border border-[var(--mist)] bg-[var(--paper)]/60 hover:bg-[var(--paper)] px-4 text-xs font-semibold text-[var(--ink)] transition cursor-pointer"
                    >
                      {copy.viewAllListings}
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredListings.map((item) => {
                    const toneMeta = TONE_STYLES[item.tone] || TONE_STYLES.lost;
                    const coverPhoto = getCoverPhoto(item);
                    const isResolved =
                      item.status === "resolved" || item.status === "adopted";
                    const { isExpired, daysLeft } = getListingAge(
                      item.createdAt,
                    );
                    const publishedDate = formatShortDate(
                      item.createdAt || item.eventDate,
                    );
                    const rewardText = formatRewardLabel(item.reward);
                    const lifespanPct = Math.min(
                      100,
                      Math.max(4, Math.round((daysLeft / 45) * 100)),
                    );

                    return (
                      <article
                        key={item.id}
                        className={`group overflow-hidden rounded-2xl border bg-white transition-all duration-200 shadow-[0_2px_16px_rgba(20,32,28,0.035)] hover:shadow-[0_8px_28px_rgba(20,32,28,0.07)] ${
                          isResolved
                            ? "border-emerald-200/90"
                            : isExpired
                            ? "border-amber-300/90"
                            : "border-[var(--mist)]/85 hover:border-[var(--moss)]/30"
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row">
                          {/* High-Resolution Cover Photo */}
                          <Link
                            href={`/gancxadeba/${item.id}`}
                            className="relative block w-full sm:w-44 md:w-52 aspect-[16/10] sm:aspect-auto sm:min-h-[152px] shrink-0 overflow-hidden bg-[var(--paper)]"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={coverPhoto}
                              alt={
                                item.name && item.name !== "უცნობი"
                                  ? item.name
                                  : animalLabel(item.animal)
                              }
                              loading="lazy"
                              className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${
                                isResolved ? " saturate-[0.88]" : ""
                              }`}
                            />
                            {isResolved && (
                              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 via-black/25 to-transparent px-3 pb-2.5 pt-6">
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-white">
                                  <svg
                                    className="h-3.5 w-3.5 text-emerald-300"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke="currentColor"
                                  >
                                    <path
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      strokeWidth={2.4}
                                      d="M5 13l4 4L19 7"
                                    />
                                  </svg>
                                  <span>
                                    {item.status === "adopted"
                                      ? copy.badgeAdoptedCover
                                      : copy.badgeWithOwnerCover}
                                  </span>
                                </span>
                              </div>
                            )}
                          </Link>

                          {/* Details + Action Bar */}
                          <div className="flex flex-1 min-w-0 flex-col justify-between">
                            <div className="p-4 sm:p-5">
                              {/* Top Badges Row */}
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${toneMeta.pillClass}`}
                                  >
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full ${toneMeta.dotClass}`}
                                    />
                                    <span>{toneLabel(item.tone)}</span>
                                  </span>

                                  <span className="text-xs font-medium text-[var(--ink-soft)]">
                                    {animalLabel(item.animal)}
                                    {item.breed ? ` · ${item.breed}` : ""}
                                    {item.sex && item.sex !== "უცნობი"
                                      ? ` · ${sexLabel(item.sex)}`
                                      : ""}
                                  </span>
                                </div>

                                {/* Status / Lifespan Pill */}
                                {item.status === "resolved" ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                                    <svg
                                      className="h-3 w-3 text-emerald-600"
                                      fill="none"
                                      viewBox="0 0 24 24"
                                      stroke="currentColor"
                                    >
                                      <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth={2.3}
                                        d="M5 13l4 4L19 7"
                                      />
                                    </svg>
                                    <span>{copy.pillFound}</span>
                                  </span>
                                ) : item.status === "adopted" ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800">
                                    <svg
                                      className="h-3 w-3 text-sky-600"
                                      fill="none"
                                      viewBox="0 0 24 24"
                                      stroke="currentColor"
                                    >
                                      <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth={2.2}
                                        d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
                                      />
                                    </svg>
                                    <span>{copy.pillAdopted}</span>
                                  </span>
                                ) : isExpired ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-300 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                                    <svg
                                      className="h-3 w-3 text-amber-600"
                                      fill="none"
                                      viewBox="0 0 24 24"
                                      stroke="currentColor"
                                    >
                                      <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth={2}
                                        d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                                      />
                                    </svg>
                                    <span>{copy.pillExpired}</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50/80 border border-emerald-200/90 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 tabular-nums">
                                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                    <span>
                                      {copy.pillActiveDays.replace(
                                        "{days}",
                                        String(daysLeft),
                                      )}
                                    </span>
                                  </span>
                                )}
                              </div>

                              {/* Title & Location */}
                              <div className="mt-2">
                                <Link
                                  href={`/gancxadeba/${item.id}`}
                                  className="inline-block font-display text-lg sm:text-xl font-bold text-[var(--ink)] hover:text-[var(--moss)] transition"
                                >
                                  {item.name && item.name !== "უცნობი"
                                    ? item.name
                                    : t.common.unknown}
                                </Link>
                                <p className="mt-0.5 flex items-center gap-1.5 text-xs sm:text-sm text-[var(--ink-soft)]">
                                  <svg
                                    className="h-3.5 w-3.5 shrink-0 text-[var(--moss)]"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke="currentColor"
                                  >
                                    <path
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      strokeWidth={1.9}
                                      d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
                                    />
                                    <path
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      strokeWidth={1.9}
                                      d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"
                                    />
                                  </svg>
                                  <span className="truncate">{item.place}</span>
                                </p>
                              </div>

                              {/* Metadata Strip */}
                              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--ink-soft)]">
                                {publishedDate && (
                                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                                    <svg
                                      className="h-3.5 w-3.5 text-[var(--ink-soft)]/75"
                                      fill="none"
                                      viewBox="0 0 24 24"
                                      stroke="currentColor"
                                    >
                                      <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth={1.8}
                                        d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                                      />
                                    </svg>
                                    <span>{publishedDate}</span>
                                  </span>
                                )}

                                <span className="inline-flex items-center gap-1.5 tabular-nums">
                                  <svg
                                    className="h-3.5 w-3.5 text-[var(--ink-soft)]/75"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke="currentColor"
                                  >
                                    <path
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      strokeWidth={1.8}
                                      d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                                    />
                                    <path
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      strokeWidth={1.8}
                                      d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                                    />
                                  </svg>
                                  <span>
                                    {item.views ?? 0} {t.detail.views}
                                  </span>
                                </span>

                                {item.contactPhone && (
                                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                                    <svg
                                      className="h-3.5 w-3.5 text-[var(--ink-soft)]/75"
                                      fill="none"
                                      viewBox="0 0 24 24"
                                      stroke="currentColor"
                                    >
                                      <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth={1.8}
                                        d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"
                                      />
                                    </svg>
                                    <span>{item.contactPhone}</span>
                                  </span>
                                )}

                                {rewardText && (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 border border-amber-200/80 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                                    <svg
                                      className="h-3 w-3 text-amber-600"
                                      fill="none"
                                      viewBox="0 0 24 24"
                                      stroke="currentColor"
                                    >
                                      <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth={2}
                                        d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                                      />
                                    </svg>
                                    <span>
                                      {t.detail.reward}: {rewardText}
                                    </span>
                                  </span>
                                )}
                              </div>

                              {/* Lifespan Progress Bar for Active Listings */}
                              {!isResolved && !isExpired && (
                                <div
                                  className="mt-3.5 h-1 w-full overflow-hidden rounded-full bg-[var(--paper)]"
                                  title={copy.lifespanTitle.replace(
                                    "{days}",
                                    String(daysLeft),
                                  )}
                                >
                                  <div
                                    className={`h-full rounded-full transition-all ${
                                      daysLeft <= 7
                                        ? "bg-amber-500"
                                        : "bg-[var(--moss)]/65"
                                    }`}
                                    style={{ width: `${lifespanPct}%` }}
                                  />
                                </div>
                              )}
                            </div>

                            {/* Action Toolbar */}
                            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--mist)]/60 bg-[var(--paper)]/45 px-4 py-2.5 sm:px-5">
                              {/* Primary Status Action */}
                              <div className="flex flex-wrap items-center gap-1.5">
                                {!isResolved ? (
                                  <>
                                    {item.tone === "lost" ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleStatusUpdate(
                                            item.id,
                                            "resolved",
                                            copy.noteMarkedFound,
                                          )
                                        }
                                        disabled={isProcessing}
                                        className="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 text-xs font-semibold text-white shadow-2xs transition disabled:opacity-50 active:scale-95 touch-manipulation cursor-pointer"
                                      >
                                        <svg
                                          className="h-3.5 w-3.5"
                                          fill="none"
                                          viewBox="0 0 24 24"
                                          stroke="currentColor"
                                        >
                                          <path
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            strokeWidth={2.2}
                                            d="M5 13l4 4L19 7"
                                          />
                                        </svg>
                                        <span>{copy.btnMarkFound}</span>
                                      </button>
                                    ) : item.tone === "gift" ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleStatusUpdate(
                                            item.id,
                                            "adopted",
                                            copy.noteMarkedAdopted,
                                          )
                                        }
                                        disabled={isProcessing}
                                        className="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-[var(--lake)] hover:bg-[var(--lake-deep)] px-3 text-xs font-semibold text-white shadow-2xs transition disabled:opacity-50 active:scale-95 touch-manipulation cursor-pointer"
                                      >
                                        <svg
                                          className="h-3.5 w-3.5"
                                          fill="none"
                                          viewBox="0 0 24 24"
                                          stroke="currentColor"
                                        >
                                          <path
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            strokeWidth={2.2}
                                            d="M5 13l4 4L19 7"
                                          />
                                        </svg>
                                        <span>{copy.btnMarkAdopted}</span>
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleStatusUpdate(
                                            item.id,
                                            "resolved",
                                            copy.noteReturnedOwner,
                                          )
                                        }
                                        disabled={isProcessing}
                                        className="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 text-xs font-semibold text-white shadow-2xs transition disabled:opacity-50 active:scale-95 touch-manipulation cursor-pointer"
                                      >
                                        <svg
                                          className="h-3.5 w-3.5"
                                          fill="none"
                                          viewBox="0 0 24 24"
                                          stroke="currentColor"
                                        >
                                          <path
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            strokeWidth={2.2}
                                            d="M5 13l4 4L19 7"
                                          />
                                        </svg>
                                        <span>{copy.btnReturnedOwner}</span>
                                      </button>
                                    )}

                                    {isExpired && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleRefreshDate(item.id)
                                        }
                                        disabled={isProcessing}
                                        className="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-[var(--moss)] hover:bg-[var(--leaf)] px-3 text-xs font-semibold text-white shadow-2xs transition disabled:opacity-50 active:scale-95 touch-manipulation cursor-pointer"
                                      >
                                        <svg
                                          className="h-3.5 w-3.5"
                                          fill="none"
                                          viewBox="0 0 24 24"
                                          stroke="currentColor"
                                        >
                                          <path
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            strokeWidth={2}
                                            d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                                          />
                                        </svg>
                                        <span>{copy.btnRefresh45}</span>
                                      </button>
                                    )}
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleStatusUpdate(
                                        item.id,
                                        "active",
                                        copy.noteReactivated,
                                      )
                                    }
                                    disabled={isProcessing}
                                    className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-[var(--mist)] bg-white hover:bg-[var(--paper)] px-3 text-xs font-semibold text-[var(--ink)] transition disabled:opacity-50 active:scale-95 touch-manipulation cursor-pointer"
                                  >
                                    <svg
                                      className="h-3.5 w-3.5 text-[var(--moss)]"
                                      fill="none"
                                      viewBox="0 0 24 24"
                                      stroke="currentColor"
                                    >
                                      <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth={2}
                                        d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6"
                                      />
                                    </svg>
                                    <span>{copy.btnReactivate}</span>
                                  </button>
                                )}
                              </div>

                              {/* Secondary Utility Actions */}
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditModal(item)}
                                  disabled={isProcessing}
                                  className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-[var(--mist)] bg-white hover:bg-[var(--paper)] px-2.5 text-xs font-medium text-[var(--ink)] transition disabled:opacity-50 cursor-pointer"
                                  title={t.profile.editModalTitle}
                                >
                                  <svg
                                    className="h-3.5 w-3.5 text-[var(--ink-soft)]"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke="currentColor"
                                  >
                                    <path
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      strokeWidth={1.8}
                                      d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                                    />
                                  </svg>
                                  <span>{t.profile.editBtn}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setSelectedPosterListing(item)}
                                  className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-[var(--mist)] bg-white hover:bg-[var(--paper)] px-2.5 text-xs font-medium text-[var(--ink)] transition cursor-pointer"
                                  title={copy.posterTooltip}
                                >
                                  <svg
                                    className="h-3.5 w-3.5 text-[var(--ink-soft)]"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke="currentColor"
                                  >
                                    <path
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      strokeWidth={1.8}
                                      d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"
                                    />
                                  </svg>
                                  <span>{t.profile.posterBtn}</span>
                                </button>

                                <Link
                                  href={`/?focus=${encodeURIComponent(item.id)}`}
                                  className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-lg border border-[var(--mist)] bg-white hover:bg-[var(--paper)] text-[var(--ink-soft)] hover:text-[var(--moss)] transition"
                                  title={t.map.showOnMap}
                                  aria-label={t.map.showOnMap}
                                >
                                  <svg
                                    className="h-4 w-4"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke="currentColor"
                                  >
                                    <path
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      strokeWidth={1.8}
                                      d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7"
                                    />
                                  </svg>
                                </Link>

                                <button
                                  type="button"
                                  onClick={() => handleCopyListingUrl(item.id)}
                                  className={`inline-flex h-8.5 w-8.5 items-center justify-center rounded-lg border transition cursor-pointer ${
                                    copiedId === item.id
                                      ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                                      : "border-[var(--mist)] bg-white hover:bg-[var(--paper)] text-[var(--ink-soft)] hover:text-[var(--moss)]"
                                  }`}
                                  title={
                                    copiedId === item.id
                                      ? copy.linkCopied
                                      : t.detail.copyLink
                                  }
                                  aria-label={t.detail.copyLink}
                                >
                                  {copiedId === item.id ? (
                                    <svg
                                      className="h-4 w-4"
                                      fill="none"
                                      viewBox="0 0 24 24"
                                      stroke="currentColor"
                                    >
                                      <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth={2.2}
                                        d="M5 13l4 4L19 7"
                                      />
                                    </svg>
                                  ) : (
                                    <svg
                                      className="h-4 w-4"
                                      fill="none"
                                      viewBox="0 0 24 24"
                                      stroke="currentColor"
                                    >
                                      <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth={1.8}
                                        d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"
                                      />
                                    </svg>
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setDeleteConfirmId(item.id)}
                                  disabled={isProcessing}
                                  className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-lg border border-transparent hover:border-rose-200 hover:bg-rose-50 text-[var(--ink-soft)] hover:text-rose-600 transition disabled:opacity-50 cursor-pointer"
                                  title={copy.deleteListingTitle}
                                  aria-label={copy.deleteListingTitle}
                                >
                                  <svg
                                    className="h-4 w-4"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke="currentColor"
                                  >
                                    <path
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      strokeWidth={1.8}
                                      d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                                    />
                                  </svg>
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {/* Poster Modal */}
      {selectedPosterListing && (
        <PosterModal
          listing={selectedPosterListing}
          onClose={() => setSelectedPosterListing(null)}
        />
      )}

      {/* Quick-Edit Listing Modal */}
      {editingListing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-listing-title"
          onClick={() => {
            if (!isProcessing) setEditingListing(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 overflow-y-auto animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative my-auto w-full max-w-lg rounded-3xl border border-[var(--mist)] bg-white p-6 sm:p-7 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[var(--mist)]/70 pb-4">
              <div>
                <h3
                  id="edit-listing-title"
                  className="font-display text-lg sm:text-xl font-bold text-[var(--ink)]"
                >
                  {t.profile.editModalTitle}
                </h3>
                <p className="mt-0.5 text-xs text-[var(--ink-soft)]">
                  {copy.editModalSub}
                </p>
              </div>
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => setEditingListing(null)}
                className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--paper)] hover:text-[var(--ink)] transition cursor-pointer"
                aria-label={t.common.close}
              >
                <svg
                  className="h-5 w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>

            <form onSubmit={handleSaveListingEdit} className="mt-5 space-y-4">
              {editError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                  {editError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className={editingListing.tone === "lost" ? "" : "sm:col-span-2"}>
                  <label
                    htmlFor="edit-pet-name"
                    className="block text-xs font-semibold text-[var(--ink)] mb-1.5"
                  >
                    {editingListing.tone === "gift"
                      ? copy.fieldPetNameRequired
                      : copy.fieldPetName}
                  </label>
                  <input
                    id="edit-pet-name"
                    type="text"
                    maxLength={80}
                    value={editingListing.name}
                    onChange={(e) =>
                      setEditingListing((prev) =>
                        prev ? { ...prev, name: e.target.value } : prev,
                      )
                    }
                    placeholder={t.common.unknown}
                    className="h-10.5 w-full rounded-xl border border-[var(--mist)] bg-white px-3.5 text-base sm:text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)] focus:ring-2 focus:ring-[var(--moss)]/20 transition"
                  />
                </div>

                {editingListing.tone === "lost" && (
                  <div>
                    <label
                      htmlFor="edit-reward"
                      className="block text-xs font-semibold text-[var(--ink)] mb-1.5"
                    >
                      {copy.fieldReward}
                    </label>
                    <input
                      id="edit-reward"
                      type="text"
                      maxLength={80}
                      value={editingListing.reward}
                      onChange={(e) =>
                        setEditingListing((prev) =>
                          prev ? { ...prev, reward: e.target.value } : prev,
                        )
                      }
                      placeholder={copy.fieldRewardPlaceholder}
                      className="h-10.5 w-full rounded-xl border border-[var(--mist)] bg-white px-3.5 text-base sm:text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)] focus:ring-2 focus:ring-[var(--moss)]/20 transition"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="edit-phone"
                    className="block text-xs font-semibold text-[var(--ink)] mb-1.5"
                  >
                    {copy.fieldPhone}
                  </label>
                  <input
                    id="edit-phone"
                    type="tel"
                    inputMode="tel"
                    required
                    maxLength={40}
                    value={editingListing.contactPhone}
                    onChange={(e) =>
                      setEditingListing((prev) =>
                        prev ? { ...prev, contactPhone: e.target.value } : prev,
                      )
                    }
                    placeholder="5XX XX XX XX"
                    className="h-10.5 w-full rounded-xl border border-[var(--mist)] bg-white px-3.5 text-base sm:text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)] focus:ring-2 focus:ring-[var(--moss)]/20 transition"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-contact-name"
                    className="block text-xs font-semibold text-[var(--ink)] mb-1.5"
                  >
                    {copy.fieldContactName}
                  </label>
                  <input
                    id="edit-contact-name"
                    type="text"
                    maxLength={60}
                    value={editingListing.contactName}
                    onChange={(e) =>
                      setEditingListing((prev) =>
                        prev ? { ...prev, contactName: e.target.value } : prev,
                      )
                    }
                    placeholder={copy.yourNamePlaceholder}
                    className="h-10.5 w-full rounded-xl border border-[var(--mist)] bg-white px-3.5 text-base sm:text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)] focus:ring-2 focus:ring-[var(--moss)]/20 transition"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="edit-social"
                  className="block text-xs font-semibold text-[var(--ink)] mb-1.5"
                >
                  Facebook / Viber / Telegram
                </label>
                <input
                  id="edit-social"
                  type="text"
                  maxLength={120}
                  value={editingListing.contactSocial}
                  onChange={(e) =>
                    setEditingListing((prev) =>
                      prev ? { ...prev, contactSocial: e.target.value } : prev,
                    )
                  }
                  placeholder={copy.fieldSocialPlaceholder}
                  className="h-10.5 w-full rounded-xl border border-[var(--mist)] bg-white px-3.5 text-base sm:text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)] focus:ring-2 focus:ring-[var(--moss)]/20 transition"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-description"
                  className="block text-xs font-semibold text-[var(--ink)] mb-1.5"
                >
                  {copy.fieldDescription}
                </label>
                <textarea
                  id="edit-description"
                  rows={3}
                  maxLength={2000}
                  value={editingListing.description}
                  onChange={(e) =>
                    setEditingListing((prev) =>
                      prev ? { ...prev, description: e.target.value } : prev,
                    )
                  }
                  placeholder={copy.fieldDescriptionPlaceholder}
                  className="w-full resize-y rounded-xl border border-[var(--mist)] bg-white p-3.5 text-base sm:text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)] focus:ring-2 focus:ring-[var(--moss)]/20 transition"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[var(--mist)]/60">
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => setEditingListing(null)}
                  className="h-10 rounded-xl border border-[var(--mist)] bg-white hover:bg-[var(--paper)] px-4 text-xs font-semibold text-[var(--ink-soft)] transition cursor-pointer"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={isProcessing}
                  className="h-10 rounded-xl bg-[var(--moss)] hover:bg-[var(--leaf)] px-5 text-xs font-semibold text-white shadow-2xs transition disabled:opacity-50 cursor-pointer"
                >
                  {isProcessing ? t.common.saving : copy.saveChanges}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-listing-title"
          onClick={() => {
            if (!isProcessing) setDeleteConfirmId(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-[var(--mist)] bg-white p-6 text-center shadow-2xl"
          >
            <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 border border-rose-100">
              <svg
                className="h-6 w-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.8}
                  d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                />
              </svg>
            </div>
            <h3
              id="delete-listing-title"
              className="font-display text-lg font-bold text-[var(--ink)]"
            >
              {copy.deleteListingTitle}
            </h3>
            <p className="mt-2 text-xs sm:text-sm text-[var(--ink-soft)] leading-relaxed">
              {copy.deleteConfirmBody}
            </p>
            <div className="mt-6 flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteConfirmId(null)}
                disabled={isProcessing}
                className="h-10 flex-1 rounded-xl border border-[var(--mist)] bg-white hover:bg-[var(--paper)] px-4 text-xs font-semibold text-[var(--ink)] transition cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => handleDelete(deleteConfirmId)}
                disabled={isProcessing}
                className="h-10 flex-1 rounded-xl bg-rose-600 hover:bg-rose-700 px-4 text-xs font-semibold text-white shadow-2xs transition disabled:opacity-50 cursor-pointer"
              >
                {isProcessing ? copy.deleting : t.profile.deleteBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      <SiteFooter />
    </div>
  );
}
