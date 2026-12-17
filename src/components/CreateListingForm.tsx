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
import { useI18n, type Locale } from "@/lib/i18n";
import {
  emptyListingForm,
  isLikelyImageFile,
  preparePhoto,
  TRI_STATE_OPTIONS,
  type ListingFormState,
} from "@/lib/listingForm";
import {
  clearListingDraftMedia,
  loadListingDraftMedia,
  saveListingDraftMedia,
} from "@/lib/listingDraftStorage";
import { trackFailureEvent, trackMetaPixelEvent } from "@/lib/trackAction";
import { markListingsDirty } from "@/lib/listingsFreshness";

type PlaceSuggestion = {
  label: string;
  place: string;
  lat: number;
  lng: number;
  source: "local" | "osm";
};

function MapLoadingFallback() {
  const { t } = useI18n();
  return (
    <div className="flex h-full items-center justify-center bg-[#d8e6df] text-sm text-moss">
      {t.map.loadingMap}
    </div>
  );
}

const LocationPickerMap = dynamic(() => import("@/components/LocationPickerMap"), {
  ssr: false,
  loading: () => <MapLoadingFallback />,
});

const TONE_OPTIONS: ListingTone[] = ["lost", "gift", "found"];
const ANIMAL_OPTIONS = ["ძაღლი", "კატა"] as const;
const SEX_OPTIONS = ["მამალი", "მდედრი", "უცნობი"] as const;
const LISTING_DRAFT_KEY = "piu_listing_draft_v1";

type StepMeta = { id: number; title: string; hint: string };

const COPY: Record<
  Locale,
  {
    steps: readonly [StepMeta, StepMeta, StepMeta, StepMeta];
    errOutsideGeorgia: string;
    errImageFilesOnly: string;
    errMaxPhotos: string;
    errPhotoProcess: string;
    errVideoMax: string;
    errRequiredFields: string;
    errAuthRequired: string;
    errSessionExpired: string;
    errVideoUpload: string;
    errVideoTooLargeFallback: string;
    errPayloadTooLarge: string;
    errSaveFailed: string;
    errNetwork: string;
    valPickTone: string;
    valPickAnimal: string;
    valUploadPhoto: string;
    valEnterName: string;
    valPlaceLost: string;
    valPlaceOther: string;
    valPickOnMap: string;
    valEnterLostDate: string;
    valInvalidPhone: string;
    doneTitle: string;
    doneSubtitle: string;
    addAnother: string;
    statusHeading: string;
    statusHint: string;
    toneLostSub: string;
    toneFoundSub: string;
    toneGiftSub: string;
    animalHeading: string;
    animalHint: string;
    dogSub: string;
    catSub: string;
    restoredNotice: string;
    photosLabel: string;
    photoMainHint: string;
    uploadRangeTitle: string;
    uploadRangeHint: string;
    chooseBtn: string;
    mainPhotoAria: string;
    setMainAria: string;
    removePhotoAria: string;
    addPhotoShort: string;
    processingPhoto: string;
    videoLabel: string;
    optionalTag: string;
    addVideoTitle: string;
    videoSpec: string;
    addVideoBtn: string;
    removeBtn: string;
    nameRequired: string;
    nameOptional: string;
    namePlaceholderEmpty: string;
    namePlaceholderExample: string;
    breedPlaceholder: string;
    agePlaceholder: string;
    colorPlaceholder: string;
    marksLost: string;
    marksFound: string;
    marksGift: string;
    descriptionPlaceholder: string;
    placeLostLabel: string;
    placeFoundLabel: string;
    placeGiftLabel: string;
    placeLostPlaceholder: string;
    placeOtherPlaceholder: string;
    dateLostLabel: string;
    dateFoundLabel: string;
    dateGiftLabel: string;
    pickExactPoint: string;
    addressFilling: string;
    clickMapAutoFill: string;
    addressSearching: string;
    pinnedOnMap: string;
    insertIntoField: string;
    noPinYet: string;
    contactPerson: string;
    contactPersonPlaceholder: string;
    socialPlaceholder: string;
    rewardIfAny: string;
    rewardPlaceholder: string;
    accountPrefix: string;
    accountHidden: string;
    switchAccount: string;
    quickAuthNeeded: string;
    publishFullBtn: string;
    summaryEyebrow: string;
    summaryHeading: string;
    notSelected: string;
    summaryName: string;
    summaryPhotos: string;
    summaryLocation: string;
    pinnedShort: string;
    tipHeading: string;
    tipStep1: string;
    tipStep2: string;
    tipStep3: string;
    tipStep4: string;
  }
> = {
  ka: {
    steps: [
      { id: 1, title: "ტიპი", hint: "რა შემთხვევაა და რა ცხოველია" },
      { id: 2, title: "აღწერა", hint: "ფოტო, ნიშნები და დეტალები" },
      { id: 3, title: "ადგილი", hint: "სად დაიკარგა / მონიშნე რუკაზე" },
      { id: 4, title: "კონტაქტი", hint: "როგორ დაგიკავშირდნენ" },
    ],
    errOutsideGeorgia: "მონიშნე ადგილი საქართველოს ფარგლებში",
    errImageFilesOnly: "გთხოვთ აირჩიოთ სურათის ფაილები (JPG, PNG, WebP)",
    errMaxPhotos: "მაქსიმუმ 3 ფოტოს ატვირთვაა შესაძლებელი",
    errPhotoProcess: "ფოტოს დამუშავება ვერ მოხერხდა. სცადეთ სხვა ფოტო.",
    errVideoMax: "ვიდეო მაქსიმუმ 20MB უნდა იყოს",
    errRequiredFields: "შეავსე ყველა სავალდებულო ველი",
    errAuthRequired:
      "განცხადების გამოსაქვეყნებლად და სპამისგან დასაცავად საჭიროა ავტორიზაცია.",
    errSessionExpired:
      "სესია ვადაგასულია — გთხოვთ თავიდან გაიაროთ ავტორიზაცია.",
    errVideoUpload:
      "ვიდეოს ატვირთვა ვერ მოხერხდა — სცადეთ თავიდან ან მოხსენით ვიდეო.",
    errVideoTooLargeFallback:
      "დიდი ვიდეოს ატვირთვა დროებით მიუწვდომელია — სცადეთ 3.5MB-მდე ვიდეო.",
    errPayloadTooLarge:
      "ფაილების ჯამური ზომა ძალიან დიდია — სცადეთ ნაკლები ან უფრო პატარა ფოტოები.",
    errSaveFailed: "განცხადების შენახვა ვერ მოხერხდა",
    errNetwork: "ქსელის შეცდომა — სცადე თავიდან",
    valPickTone: "აირჩიე სტატუსი: დაკარგული, ჩუქდება ან ნაპოვნი",
    valPickAnimal: "აირჩიე სახეობა: ძაღლი ან კატა",
    valUploadPhoto: "ატვირთე მინიმუმ ერთი ფოტო",
    valEnterName: "მიუთითე ცხოველის სახელი",
    valPlaceLost: "მიუთითე, ბოლოს სად ნახეს",
    valPlaceOther: "მიუთითე ქალაქი ან უბანი",
    valPickOnMap: "რუკაზე დააჭირე იმ ადგილს, სადაც მოხდა შემთხვევა",
    valEnterLostDate: "მიუთითე დაკარგვის თარიღი",
    valInvalidPhone: "მიუთითე სწორი ტელეფონის ნომერი",
    doneTitle: "განცხადება რუკაზეა",
    doneSubtitle:
      "სხვები უკვე შეძლებენ მის ნახვას იმ ადგილას, რომელიც მონიშნე.",
    addAnother: "კიდევ ერთის დამატება",
    statusHeading: "განცხადების სტატუსი *",
    statusHint: "— აირჩიეთ ერთ-ერთი",
    toneLostSub: "ვეძებ ჩემს ცხოველს",
    toneFoundSub: "ვიპოვე / შევიფარე",
    toneGiftSub: "ვეძებ ახალ პატრონს",
    animalHeading: "ცხოველის სახეობა *",
    animalHint: "— ვის ეხება განცხადება?",
    dogSub: "ძაღლის განცხადება",
    catSub: "კატის განცხადება",
    restoredNotice:
      "თქვენი შევსებული მონაცემები შენახულია. გთხოვთ თავიდან აირჩიოთ ფოტო და გააგრძელოთ.",
    photosLabel: "ფოტოები *",
    photoMainHint: "დააჭირეთ ფოტოს მთავარად ასარჩევად",
    uploadRangeTitle: "ატვირთეთ 1–3 ფოტო",
    uploadRangeHint: "დააჭირეთ ან ჩააგდეთ ფაილი (JPG, PNG, WebP)",
    chooseBtn: "არჩევა",
    mainPhotoAria: "მთავარი ფოტო",
    setMainAria: "მთავარად მონიშვნა",
    removePhotoAria: "ფოტოს წაშლა",
    addPhotoShort: "ფოტო",
    processingPhoto: "ფოტო მუშავდება...",
    videoLabel: "ვიდეო",
    optionalTag: "(არასავალდებულო)",
    addVideoTitle: "ვიდეოს დამატება",
    videoSpec: "მაქს. 20MB • MP4, MOV",
    addVideoBtn: "+ ვიდეო",
    removeBtn: "წაშლა",
    nameRequired: "სახელი *",
    nameOptional: "სახელი (თუ აქვს)",
    namePlaceholderEmpty: "ან დატოვეთ ცარიელი",
    namePlaceholderExample: "მაგ. ლუკა",
    breedPlaceholder: "მაგ. მეტისი",
    agePlaceholder: "მაგ. 2 წელი",
    colorPlaceholder: "მაგ. შავ-თეთრი",
    marksLost: "განსაკუთრებული ნიშნები",
    marksFound: "როგორ გამოიყურება",
    marksGift: "აღწერა",
    descriptionPlaceholder: "ნაწიბური, ყურის ფორმა, ქცევა, სხვა ნიშნები…",
    placeLostLabel: "ბოლოს სად ნახეს *",
    placeFoundLabel: "სად იპოვე *",
    placeGiftLabel: "ქალაქი / უბანი *",
    placeLostPlaceholder: "მაგ. ავლაბარი · მეტროსთან",
    placeOtherPlaceholder: "ჩაწერეთ უბანი ან ქალაქი",
    dateLostLabel: "დაკარგვის თარიღი *",
    dateFoundLabel: "როდის იპოვე",
    dateGiftLabel: "როდიდან ჩუქდება",
    pickExactPoint: "მონიშნეთ ზუსტი წერტილი რუკაზე *",
    addressFilling: "მისამართი ივსება…",
    clickMapAutoFill: "დააჭირეთ რუკას — მისამართი ავტომატურად შეივსება",
    addressSearching: "მისამართი იძებნება…",
    pinnedOnMap: "მონიშნულია რუკაზე",
    insertIntoField: "ველში ჩასმა",
    noPinYet:
      "ჯერ წერტილი არ არის მონიშნული — დააჭირეთ რუკას ან გამოიყენეთ „ჩემი მდებარეობა“.",
    contactPerson: "საკონტაქტო პირი",
    contactPersonPlaceholder: "როგორ მოგმართონ",
    socialPlaceholder: "ლინკი ან საკონტაქტო სახელი",
    rewardIfAny: "(თუ არის)",
    rewardPlaceholder: "მაგ. 200 ₾",
    accountPrefix: "ანგარიში:",
    accountHidden: "(საჯაროდ დაფარულია)",
    switchAccount: "შეცვლა",
    quickAuthNeeded: "გამოქვეყნებამდე საჭიროა სწრაფი ავტორიზაცია",
    publishFullBtn: "განცხადების გამოქვეყნება",
    summaryEyebrow: "შეჯამება",
    summaryHeading: "განცხადების მონაცემები",
    notSelected: "არჩეული არ არის",
    summaryName: "სახელი",
    summaryPhotos: "ფოტოები",
    summaryLocation: "ლოკაცია",
    pinnedShort: "მონიშნულია",
    tipHeading: "სასარგებლო რჩევა",
    tipStep1:
      "აირჩიეთ ზუსტი სტატუსი, რათა რუკაზე შესაბამისი ფერის ნიშნული გამოჩნდეს.",
    tipStep2:
      "მკაფიო ფოტო და გამორჩეული ნიშნები პოვნის შანსს მნიშვნელოვნად ზრდის.",
    tipStep3:
      "მონიშნეთ ზუსტი ქუჩა ან სკვერი, სადაც ცხოველი ბოლოს შენიშნეთ.",
    tipStep4:
      "გამოქვეყნებისთანავე შეძლებთ A4 სამძებრო პოსტერის ამობეჭდვას QR კოდით.",
  },
  en: {
    steps: [
      { id: 1, title: "Type", hint: "What happened and which pet" },
      { id: 2, title: "Details", hint: "Photos, marks, and info" },
      { id: 3, title: "Location", hint: "Where it happened / pin on map" },
      { id: 4, title: "Contact", hint: "How people can reach you" },
    ],
    errOutsideGeorgia: "Please pick a location within Georgia",
    errImageFilesOnly: "Please select image files (JPG, PNG, WebP)",
    errMaxPhotos: "You can upload up to 3 photos",
    errPhotoProcess: "Could not process the photo. Please try another one.",
    errVideoMax: "Video must be 20MB or smaller",
    errRequiredFields: "Please fill in all required fields",
    errAuthRequired: "Please sign in to publish a listing and prevent spam.",
    errSessionExpired: "Your session expired — please sign in again.",
    errVideoUpload: "Video upload failed — try again or remove the video.",
    errVideoTooLargeFallback:
      "Large video upload is temporarily unavailable — try a video under 3.5MB.",
    errPayloadTooLarge:
      "Total file size is too large — try fewer or smaller photos.",
    errSaveFailed: "Could not save the listing",
    errNetwork: "Network error — please try again",
    valPickTone: "Select a status: Lost, Adoption, or Found",
    valPickAnimal: "Select a pet type: Dog or Cat",
    valUploadPhoto: "Upload at least one photo",
    valEnterName: "Enter the pet's name",
    valPlaceLost: "Enter where the pet was last seen",
    valPlaceOther: "Enter city or neighborhood",
    valPickOnMap: "Click on the map to mark the location",
    valEnterLostDate: "Select the date when the pet went missing",
    valInvalidPhone: "Enter a valid phone number",
    doneTitle: "Your listing is live on the map",
    doneSubtitle:
      "Others can now see it at the exact location you pinned.",
    addAnother: "Add another listing",
    statusHeading: "Listing status *",
    statusHint: "— choose one",
    toneLostSub: "Looking for my pet",
    toneFoundSub: "Found / sheltered a pet",
    toneGiftSub: "Looking for a new home",
    animalHeading: "Pet type *",
    animalHint: "— who is this listing for?",
    dogSub: "Dog listing",
    catSub: "Cat listing",
    restoredNotice:
      "Your draft has been restored. Please re-select your photos and continue.",
    photosLabel: "Photos *",
    photoMainHint: "Click a photo to set it as main",
    uploadRangeTitle: "Upload 1–3 photos",
    uploadRangeHint: "Click or drop files here (JPG, PNG, WebP)",
    chooseBtn: "Browse",
    mainPhotoAria: "Main photo",
    setMainAria: "Set as main photo",
    removePhotoAria: "Remove photo",
    addPhotoShort: "Photo",
    processingPhoto: "Processing photo...",
    videoLabel: "Video",
    optionalTag: "(optional)",
    addVideoTitle: "Add video",
    videoSpec: "Max 20MB • MP4, MOV",
    addVideoBtn: "+ Video",
    removeBtn: "Remove",
    nameRequired: "Name *",
    nameOptional: "Name (if known)",
    namePlaceholderEmpty: "Or leave blank",
    namePlaceholderExample: "e.g. Luka",
    breedPlaceholder: "e.g. Mixed breed",
    agePlaceholder: "e.g. 2 years",
    colorPlaceholder: "e.g. Black & white",
    marksLost: "Distinctive marks",
    marksFound: "Appearance & condition",
    marksGift: "Description",
    descriptionPlaceholder: "Scars, ear shape, behavior, other details…",
    placeLostLabel: "Last seen at *",
    placeFoundLabel: "Found at *",
    placeGiftLabel: "City / Neighborhood *",
    placeLostPlaceholder: "e.g. Avlabari · near metro",
    placeOtherPlaceholder: "Type a city or district",
    dateLostLabel: "Date lost *",
    dateFoundLabel: "Date found",
    dateGiftLabel: "Available since",
    pickExactPoint: "Pin exact location on the map *",
    addressFilling: "Filling address…",
    clickMapAutoFill: "Click on the map — address fills automatically",
    addressSearching: "Looking up address…",
    pinnedOnMap: "Pinned on map",
    insertIntoField: "Use address",
    noPinYet:
      "No pin placed yet — click on the map or use \"My location\".",
    contactPerson: "Contact name",
    contactPersonPlaceholder: "Your name",
    socialPlaceholder: "Link or handle",
    rewardIfAny: "(optional)",
    rewardPlaceholder: "e.g. 200 ₾",
    accountPrefix: "Account:",
    accountHidden: "(kept private)",
    switchAccount: "Switch",
    quickAuthNeeded: "Quick sign-in is required before publishing",
    publishFullBtn: "Publish listing",
    summaryEyebrow: "Summary",
    summaryHeading: "Listing overview",
    notSelected: "Not selected",
    summaryName: "Name",
    summaryPhotos: "Photos",
    summaryLocation: "Location",
    pinnedShort: "Pinned",
    tipHeading: "Helpful tip",
    tipStep1:
      "Pick the exact status so the right color marker appears on the map.",
    tipStep2:
      "Clear photos and distinctive marks significantly improve search chances.",
    tipStep3:
      "Pin the exact street or park where the pet was last seen.",
    tipStep4:
      "Right after publishing, you can print an A4 search poster with a QR code.",
  },
  ru: {
    steps: [
      { id: 1, title: "Тип", hint: "Что произошло и какой питомец" },
      { id: 2, title: "Детали", hint: "Фото, приметы и описание" },
      { id: 3, title: "Место", hint: "Где это случилось / точка на карте" },
      { id: 4, title: "Контакт", hint: "Как с вами связаться" },
    ],
    errOutsideGeorgia: "Отметьте точку на территории Грузии",
    errImageFilesOnly: "Пожалуйста, выберите изображения (JPG, PNG, WebP)",
    errMaxPhotos: "Можно загрузить максимум 3 фото",
    errPhotoProcess: "Не удалось обработать фото. Попробуйте другое.",
    errVideoMax: "Размер видео не должен превышать 20 МБ",
    errRequiredFields: "Заполните все обязательные поля",
    errAuthRequired:
      "Для публикации объявления и защиты от спама нужна авторизация.",
    errSessionExpired: "Сессия истекла — пожалуйста, войдите снова.",
    errVideoUpload:
      "Не удалось загрузить видео — попробуйте ещё раз или уберите его.",
    errVideoTooLargeFallback:
      "Загрузка больших видео временно недоступна — попробуйте видео до 3.5 МБ.",
    errPayloadTooLarge:
      "Общий размер файлов слишком велик — выберите меньше фото или меньшего размера.",
    errSaveFailed: "Не удалось сохранить объявление",
    errNetwork: "Ошибка сети — попробуйте ещё раз",
    valPickTone: "Выберите статус: Пропал, В добрые руки или Найден",
    valPickAnimal: "Выберите питомца: Собака или Кошка",
    valUploadPhoto: "Загрузите хотя бы одно фото",
    valEnterName: "Укажите кличку питомца",
    valPlaceLost: "Укажите, где питомца видели в последний раз",
    valPlaceOther: "Укажите город или район",
    valPickOnMap: "Нажмите на карту, чтобы отметить место",
    valEnterLostDate: "Укажите дату пропажи",
    valInvalidPhone: "Укажите корректный номер телефона",
    doneTitle: "Объявление уже на карте",
    doneSubtitle:
      "Другие пользователи уже видят его в отмеченной вами точке.",
    addAnother: "Добавить ещё одно",
    statusHeading: "Статус объявления *",
    statusHint: "— выберите один",
    toneLostSub: "Ищу своего питомца",
    toneFoundSub: "Нашёл / приютил",
    toneGiftSub: "Ищу нового хозяина",
    animalHeading: "Вид питомца *",
    animalHint: "— о ком объявление?",
    dogSub: "Объявление о собаке",
    catSub: "Объявление о кошке",
    restoredNotice:
      "Черновик восстановлен. Пожалуйста, заново выберите фото и продолжите.",
    photosLabel: "Фотографии *",
    photoMainHint: "Нажмите на фото, чтобы сделать его главным",
    uploadRangeTitle: "Загрузите 1–3 фото",
    uploadRangeHint: "Нажмите или перетащите файлы (JPG, PNG, WebP)",
    chooseBtn: "Выбрать",
    mainPhotoAria: "Главное фото",
    setMainAria: "Сделать главным",
    removePhotoAria: "Удалить фото",
    addPhotoShort: "Фото",
    processingPhoto: "Обработка фото...",
    videoLabel: "Видео",
    optionalTag: "(необязательно)",
    addVideoTitle: "Добавить видео",
    videoSpec: "Макс. 20 МБ • MP4, MOV",
    addVideoBtn: "+ Видео",
    removeBtn: "Удалить",
    nameRequired: "Кличка *",
    nameOptional: "Кличка (если известна)",
    namePlaceholderEmpty: "Или оставьте пустым",
    namePlaceholderExample: "напр. Лука",
    breedPlaceholder: "напр. Метис",
    agePlaceholder: "напр. 2 года",
    colorPlaceholder: "напр. Чёрно-белый",
    marksLost: "Особые приметы",
    marksFound: "Как выглядит",
    marksGift: "Описание",
    descriptionPlaceholder: "Шрамы, форма ушей, поведение, другие приметы…",
    placeLostLabel: "Где видели в последний раз *",
    placeFoundLabel: "Где нашли *",
    placeGiftLabel: "Город / Район *",
    placeLostPlaceholder: "напр. Авлабари · у метро",
    placeOtherPlaceholder: "Введите город или район",
    dateLostLabel: "Дата пропажи *",
    dateFoundLabel: "Когда нашли",
    dateGiftLabel: "С какого числа отдаётся",
    pickExactPoint: "Отметьте точную точку на карте *",
    addressFilling: "Определение адреса…",
    clickMapAutoFill: "Нажмите на карту — адрес заполнится автоматически",
    addressSearching: "Поиск адреса…",
    pinnedOnMap: "Отмечено на карте",
    insertIntoField: "Вставить в поле",
    noPinYet:
      "Точка ещё не отмечена — нажмите на карту или используйте «Моё местоположение».",
    contactPerson: "Контактное лицо",
    contactPersonPlaceholder: "Как к вам обращаться",
    socialPlaceholder: "Ссылка или никнейм",
    rewardIfAny: "(если есть)",
    rewardPlaceholder: "напр. 200 ₾",
    accountPrefix: "Аккаунт:",
    accountHidden: "(скрыт от других)",
    switchAccount: "Сменить",
    quickAuthNeeded: "Перед публикацией нужна быстрая авторизация",
    publishFullBtn: "Опубликовать объявление",
    summaryEyebrow: "Итог",
    summaryHeading: "Данные объявления",
    notSelected: "Не выбрано",
    summaryName: "Кличка",
    summaryPhotos: "Фото",
    summaryLocation: "Локация",
    pinnedShort: "Отмечено",
    tipHeading: "Полезный совет",
    tipStep1:
      "Выберите точный статус, чтобы на карте появился маркер нужного цвета.",
    tipStep2:
      "Чёткое фото и особые приметы значительно повышают шансы найти питомца.",
    tipStep3:
      "Отметьте точную улицу или сквер, где питомца видели в последний раз.",
    tipStep4:
      "Сразу после публикации можно распечатать постер A4 с QR-кодом.",
  },
};

type SerializableListingFields = Omit<
  ListingFormState,
  "photos" | "mainPhotoIndex" | "video"
>;

const DRAFT_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

type ListingDraftPayload = {
  step: number;
  savedAt?: number;
  form: Partial<SerializableListingFields>;
};

function serializeDraft(step: number, form: ListingFormState): ListingDraftPayload {
  return {
    step,
    savedAt: Date.now(),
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
    localStorage.removeItem(LISTING_DRAFT_KEY);
  } catch {
    // ignore storage errors
  }
  void clearListingDraftMedia();
}

function validateStepLocalized(
  step: number,
  form: ListingFormState,
  copy: (typeof COPY)[Locale],
): string | null {
  if (step === 1) {
    if (!form.tone) return copy.valPickTone;
    if (!form.animal) return copy.valPickAnimal;
    return null;
  }

  if (step === 2) {
    if (form.photos.length === 0) return copy.valUploadPhoto;
    if (form.tone === "gift" && !form.name.trim()) return copy.valEnterName;
    if (form.video && form.video.size > 20_000_000) return copy.errVideoMax;
    return null;
  }

  if (step === 3) {
    if (!form.place.trim()) {
      return form.tone === "lost" ? copy.valPlaceLost : copy.valPlaceOther;
    }
    if (form.lat == null || form.lng == null) return copy.valPickOnMap;
    if (form.tone === "lost" && !form.eventDate) return copy.valEnterLostDate;
    return null;
  }

  if (step === 4) {
    const digits = form.contactPhone.replace(/\D/g, "");
    if (digits.length < 9) return copy.valInvalidPhone;
    return null;
  }

  return null;
}

export default function CreateListingForm() {
  const router = useRouter();
  const { locale, t, toneLabel, animalLabel, sexLabel, triStateLabel } = useI18n();
  const copy = COPY[locale];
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

  const prevTrackedSlugRef = useRef<string | null>(null);

  // Reflect current form step in the URL (?etapi=1-tipi .. 4-kontaqti / 5-gamoqveynda)
  // without polluting browser history (replaceState), and notify TelemetryCollector
  // so analytics shows exactly which step visitors reach or drop off at.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const stepSlugs: Record<number, string> = {
      1: "1-tipi",
      2: "2-agwera",
      3: "3-adgili",
      4: "4-kontaqti",
    };
    const slug = doneId ? "5-gamoqveynda" : (stepSlugs[step] ?? "1-tipi");
    const nextPath = `/gancxadeba?etapi=${slug}`;
    try {
      if (`${window.location.pathname}${window.location.search}` !== nextPath) {
        window.history.replaceState(null, "", nextPath);
      }
    } catch {
      // ignore history errors
    }

    const prevSlug = prevTrackedSlugRef.current;
    prevTrackedSlugRef.current = slug;
    if (prevSlug !== null && prevSlug !== slug) {
      window.dispatchEvent(
        new CustomEvent("piu:step-change", {
          detail: { page: nextPath, isStepProgress: true },
        }),
      );
    }
  }, [step, doneId]);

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
    let cancelled = false;

    void (async () => {
      try {
        const raw =
          sessionStorage.getItem(LISTING_DRAFT_KEY) ||
          localStorage.getItem(LISTING_DRAFT_KEY);

        let parsed: Partial<ListingDraftPayload> | null = null;
        if (raw) {
          const candidate = JSON.parse(raw) as Partial<ListingDraftPayload>;
          const expired =
            typeof candidate.savedAt === "number" &&
            Date.now() - candidate.savedAt > DRAFT_TTL_MS;
          if (expired) {
            clearListingDraft();
          } else {
            parsed = candidate;
          }
        }

        const media = await loadListingDraftMedia();
        if (cancelled) return;

        if ((parsed && parsed.form && typeof parsed.form === "object") || media) {
          const restoredPhotos = media?.photos ?? [];
          const restoredMainIdx = media?.mainPhotoIndex ?? 0;
          const restoredVideo = media?.video ?? null;

          const restoredForm: ListingFormState = {
            ...emptyListingForm(),
            ...(parsed?.form ?? {}),
            photos: restoredPhotos,
            mainPhotoIndex: restoredMainIdx,
            video: restoredVideo,
          };

          const savedStep =
            typeof parsed?.step === "number" && Number.isFinite(parsed.step)
              ? Math.max(1, Math.min(4, Math.trunc(parsed.step)))
              : restoredPhotos.length > 0
              ? 2
              : 1;

          // If photos survived via IndexedDB, jump straight back to savedStep (e.g. Step 4)!
          const targetStep =
            restoredPhotos.length > 0 ? savedStep : Math.min(2, savedStep);

          if (restoredForm.place.trim()) {
            lastProgrammaticPlaceRef.current = restoredForm.place;
            if (restoredForm.lat != null && restoredForm.lng != null) {
              setMapResolvedPlace(restoredForm.place);
            }
          }

          setForm(restoredForm);
          setStep(targetStep);
          if (savedStep > 2 && restoredPhotos.length === 0) {
            setRestoredNotice(true);
          }
        }
      } catch {
        // ignore corrupted or unavailable storage
      } finally {
        if (!cancelled) {
          draftReadyRef.current = true;
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!draftReadyRef.current || doneId) return;
    const hasInput =
      step > 1 ||
      form.tone !== null ||
      form.animal !== null ||
      form.photos.length > 0 ||
      form.video !== null ||
      form.name.trim() !== "" ||
      form.description.trim() !== "" ||
      form.place.trim() !== "" ||
      form.lat != null ||
      form.lng != null ||
      form.contactPhone.trim() !== "" ||
      form.contactSocial.trim() !== "";

    try {
      if (hasInput) {
        const serialized = JSON.stringify(serializeDraft(step, form));
        sessionStorage.setItem(LISTING_DRAFT_KEY, serialized);
        localStorage.setItem(LISTING_DRAFT_KEY, serialized);
      } else {
        clearListingDraft();
      }
    } catch {
      // ignore storage errors
    }
  }, [step, form, doneId]);

  useEffect(() => {
    if (!draftReadyRef.current || doneId) return;
    void saveListingDraftMedia(form.photos, form.mainPhotoIndex, form.video);
  }, [form.photos, form.mainPhotoIndex, form.video, doneId]);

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
      setError(copy.errOutsideGeorgia);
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
    const imageFiles = files.filter(isLikelyImageFile);
    if (imageFiles.length === 0) {
      setError(copy.errImageFilesOnly);
      trackFailureEvent({
        context: "photo_process",
        message: `არასწორი ფოტოს ტიპი: ${files.map((f) => f.type || f.name).join(", ").slice(0, 120)}`,
        page: "/gancxadeba",
      });
      return;
    }
    const remainingSlots = Math.max(0, 3 - form.photos.length);
    if (remainingSlots <= 0) {
      setError(copy.errMaxPhotos);
      return;
    }
    const toProcess = imageFiles.slice(0, remainingSlots);
    setIsProcessingPhotos(true);
    setError(null);
    try {
      const prepared = await Promise.all(toProcess.map((f) => preparePhoto(f)));
      const nextPhotos = [...form.photos, ...prepared].slice(0, 3);
      const hadNone = form.photos.length === 0;
      patch({
        photos: nextPhotos,
        mainPhotoIndex: hadNone
          ? 0
          : Math.min(form.mainPhotoIndex, Math.max(0, nextPhotos.length - 1)),
      });
    } catch (err) {
      console.error("Photo processing error:", err);
      setError(copy.errPhotoProcess);
      trackFailureEvent({
        context: "photo_process",
        message: err instanceof Error ? err.message : copy.errPhotoProcess,
        page: "/gancxadeba",
      });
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
    if (file && file.size > 20_000_000) {
      setError(copy.errVideoMax);
      trackFailureEvent({
        context: "video_upload",
        message: `ვიდეო > 20MB (${(file.size / (1024 * 1024)).toFixed(1)}MB)`,
        page: "/gancxadeba",
      });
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

    const message = validateStepLocalized(step, formToValidate, copy);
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

    // Validate all steps 1 -> 4 in order (in case user jumped via clickable stepper tabs)
    for (const s of [1, 2, 3, 4]) {
      const msg = validateStepLocalized(s, form, copy);
      if (msg) {
        setStep(s);
        setError(msg);
        scrollToFormTop();
        return;
      }
    }
    if (!form.tone || !form.animal || form.lat == null || form.lng == null) {
      setError(copy.errRequiredFields);
      return;
    }

    if (!user) {
      try {
        const serialized = JSON.stringify(serializeDraft(step, form));
        sessionStorage.setItem(LISTING_DRAFT_KEY, serialized);
        localStorage.setItem(LISTING_DRAFT_KEY, serialized);
      } catch {
        // ignore storage errors
      }
      await saveListingDraftMedia(form.photos, form.mainPhotoIndex, form.video);
      setError(copy.errAuthRequired);
      openAuthModal();
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      let {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        const refreshed = await supabase.auth.refreshSession().catch(() => null);
        if (refreshed?.data?.session?.access_token) {
          session = refreshed.data.session;
        }
      }
      const accessToken = session?.access_token;
      if (!accessToken) {
        setError(copy.errSessionExpired);
        trackFailureEvent({
          context: "listing_submit",
          message: "სესიის ტოკენი ვერ მოიძებნა გამოქვეყნებისას",
          status: 401,
          page: "/gancxadeba",
        });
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
      let photosTotalBytes = 0;
      for (const photo of form.photos) {
        photosTotalBytes += photo.size;
        body.append("photos", photo);
      }
      body.set("mainPhotoIndex", String(form.mainPhotoIndex));

      const isLocalDevHost =
        typeof window !== "undefined" &&
        (window.location.hostname === "localhost" ||
          window.location.hostname === "127.0.0.1");

      if (!isLocalDevHost && photosTotalBytes > 4_200_000) {
        setError(copy.errPayloadTooLarge);
        trackFailureEvent({
          context: "photo_process",
          message: `ფოტოების ჯამური ზომა > 4.2MB (${(photosTotalBytes / (1024 * 1024)).toFixed(1)}MB)`,
          status: 413,
          page: "/gancxadeba",
        });
        return;
      }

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
            signedUrl: string;
            publicUrl: string;
            contentType?: string;
          };
          const putRes = await fetch(uploadMeta.signedUrl, {
            method: "PUT",
            headers: {
              "Content-Type":
                uploadMeta.contentType || form.video.type || "video/mp4",
            },
            body: form.video,
          });
          if (!putRes.ok) {
            setError(copy.errVideoUpload);
            trackFailureEvent({
              context: "video_upload",
              message: `R2 PUT ვიდეოს ატვირთვა ჩავარდა (${putRes.status})`,
              status: putRes.status,
              page: "/gancxadeba",
            });
            return;
          }
          body.set("videoUrl", uploadMeta.publicUrl);
        } else if (
          uploadUrlRes.status === 400 ||
          uploadUrlRes.status === 401 ||
          uploadUrlRes.status === 403 ||
          uploadUrlRes.status === 429
        ) {
          const errJson = (await uploadUrlRes.json().catch(() => null)) as {
            error?: string;
          } | null;
          const msg = errJson?.error || copy.errVideoUpload;
          setError(msg);
          trackFailureEvent({
            context: "video_upload",
            message: msg,
            status: uploadUrlRes.status,
            page: "/gancxadeba",
          });
          return;
        } else {
          const fallbackLimit = isLocalDevHost ? 20_000_000 : 3_500_000;
          if (form.video.size <= fallbackLimit) {
            body.set("video", form.video);
          } else {
            setError(copy.errVideoTooLargeFallback);
            trackFailureEvent({
              context: "video_upload",
              message: `ვიდეო > fallback ლიმიტი (${(form.video.size / (1024 * 1024)).toFixed(1)}MB, upload-url ${uploadUrlRes.status})`,
              status: uploadUrlRes.status,
              page: "/gancxadeba",
            });
            return;
          }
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
          setError(copy.errPayloadTooLarge);
          trackFailureEvent({
            context: "listing_submit",
            message: `413 Payload Too Large (ფოტოები: ${(photosTotalBytes / 1024).toFixed(0)}KB)`,
            status: 413,
            page: "/gancxadeba",
          });
          return;
        }
      }

      if (!res.ok || !data.listing) {
        const errMsg = data.error ?? copy.errSaveFailed;
        setError(errMsg);
        // Server already logs 4xx/5xx for /api/listings, except edge/proxy responses (413/502/504)
        if (res.status === 413 || res.status >= 502 || !data.error) {
          trackFailureEvent({
            context: "listing_submit",
            message: `${errMsg} (HTTP ${res.status})`,
            status: res.status,
            page: "/gancxadeba",
          });
        }
        return;
      }

      clearListingDraft();
      setRestoredNotice(false);
      markListingsDirty();
      trackMetaPixelEvent("Lead", {
        content_category: form.tone || "listing",
      });
      setDoneId(data.listing.id);
    } catch (err) {
      setError(copy.errNetwork);
      trackFailureEvent({
        context: "listing_submit",
        message: err instanceof Error ? `ქსელის შეცდომა: ${err.message}` : copy.errNetwork,
        page: "/gancxadeba",
      });
    } finally {
      setSubmitting(false);
    }
  }

  if (doneId) {
    return (
      <div className="animate-rise mx-auto max-w-xl rounded-2xl border border-moss/10 bg-white/90 p-8 text-center shadow-[0_16px_48px_rgba(20,32,28,0.1)]">
        <p className="text-sm font-semibold uppercase tracking-wide text-lake">
          {t.common.done}
        </p>
        <h2 className="mt-3 font-[family-name:var(--font-display)] text-3xl font-semibold text-ink">
          {copy.doneTitle}
        </h2>
        <p className="mt-3 text-ink-soft">
          {copy.doneSubtitle}
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={() =>
              router.push(`/?focus=${encodeURIComponent(doneId)}`)
            }
            className="inline-flex h-12 items-center justify-center rounded-md bg-moss px-6 font-semibold text-white transition hover:bg-leaf"
          >
            {t.detail.openOnMap}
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
            {copy.addAnother}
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
          {/* Compact Stepper Progress Bar — all 4 tabs freely clickable */}
          <div className="mb-3 grid grid-cols-4 gap-1.5 sm:gap-2">
            {copy.steps.map((item) => {
              const active = item.id === step;
              const isStepValid =
                validateStepLocalized(item.id, form, copy) === null;
              const done = !active && isStepValid;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === step) return;
                    setError(null);
                    setStep(item.id);
                    scrollToFormTop();
                  }}
                  aria-current={active ? "step" : undefined}
                  className={`min-w-0 flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-1 sm:gap-2 px-1.5 sm:px-2.5 py-2 rounded-xl border text-[11px] sm:text-sm transition cursor-pointer active:scale-[0.98] touch-manipulation ${
                    active
                      ? "bg-[var(--moss)] text-white border-[var(--moss)] shadow-2xs font-semibold"
                      : done
                      ? "bg-emerald-50 text-emerald-800 border-emerald-200 font-medium hover:bg-emerald-100/80"
                      : "bg-white/90 text-[var(--ink-soft)] border-[var(--mist)] font-medium hover:border-[var(--moss)]/40 hover:bg-white hover:text-[var(--ink)]"
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] sm:text-[11px] font-bold ${
                      active
                        ? "bg-white text-[var(--moss)]"
                        : done
                        ? "bg-emerald-600 text-white"
                        : "bg-[var(--mist)] text-[var(--ink-soft)]"
                    }`}
                  >
                    {done ? "✓" : item.id}
                  </span>
                  <span className="max-w-full truncate leading-tight">{item.title}</span>
                </button>
              );
            })}
          </div>

          <div className="min-w-0 overflow-x-clip rounded-2xl border border-[var(--mist)]/90 bg-white p-3.5 sm:p-5 shadow-[0_6px_28px_rgba(20,32,28,0.05)]">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--mist)]/70 pb-3 mb-4">
              <h2 className="text-base sm:text-lg font-bold text-[var(--ink)] font-[family-name:var(--font-display)] truncate">
                {copy.steps[step - 1]?.title}: {copy.steps[step - 1]?.hint}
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
                      <span>{copy.statusHeading}</span>
                      <span className="hidden sm:inline font-normal text-xs text-[var(--ink-soft)]">
                        {copy.statusHint}
                      </span>
                    </h3>
                    {form.tone && (
                      <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-100/90 px-2 py-0.5 rounded-full flex items-center gap-1">
                        <span>✓</span>
                        <span>{toneLabel(form.tone)}</span>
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
                            title: toneLabel("lost"),
                            subtitle: copy.toneLostSub,
                            dot: "bg-red-500",
                          }
                        : isFound
                        ? {
                            title: toneLabel("found"),
                            subtitle: copy.toneFoundSub,
                            dot: "bg-emerald-500",
                          }
                        : {
                            title: toneLabel("gift"),
                            subtitle: copy.toneGiftSub,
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
                      <span>{copy.animalHeading}</span>
                      <span className="hidden sm:inline font-normal text-xs text-[var(--ink-soft)]">
                        {copy.animalHint}
                      </span>
                    </h3>
                    {form.animal && (
                      <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-100/90 px-2 py-0.5 rounded-full flex items-center gap-1">
                        <span>✓</span>
                        <span>{animalLabel(form.animal)}</span>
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
                          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                            <div
                              className={`flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl transition ${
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
                            <div className="min-w-0">
                              <span className="font-bold text-sm text-[var(--ink)] block truncate">
                                {animalLabel(animal)}
                              </span>
                              <span className="text-[11px] text-[var(--ink-soft)] font-normal block truncate">
                                {isDog ? copy.dogSub : copy.catSub}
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
                    <span>{copy.restoredNotice}</span>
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
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1.35fr_1fr]">
                  {/* Photo Upload */}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
                      <label className="text-xs font-bold text-[var(--ink)] flex items-center gap-1.5">
                        <span>{copy.photosLabel}</span>
                        <span className="font-normal text-[var(--ink-soft)]">
                          ({form.photos.length}/3)
                        </span>
                      </label>
                      {form.photos.length > 0 && (
                        <span className="text-[11px] text-[var(--moss)] font-medium">
                          {copy.photoMainHint}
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
                        className={`group w-full min-w-0 flex items-center gap-2.5 sm:gap-3.5 p-3 sm:p-4 rounded-xl border-2 border-dashed transition cursor-pointer select-none active:scale-[0.99] touch-manipulation ${
                          isDraggingPhotos
                            ? "border-[var(--moss)] bg-emerald-50/70 ring-2 ring-[var(--moss)]/15"
                            : "border-[var(--mist)] hover:border-[var(--moss)]/60 bg-[var(--paper)]/35 hover:bg-emerald-50/25"
                        }`}
                      >
                        <div className="w-9 h-9 sm:w-10 sm:h-10 shrink-0 rounded-xl bg-white shadow-2xs border border-[var(--mist)] flex items-center justify-center text-[var(--moss)] group-hover:scale-105 transition">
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
                          <p className="text-xs sm:text-sm font-bold text-[var(--ink)] truncate">
                            {copy.uploadRangeTitle}
                          </p>
                          <p className="text-[11px] text-[var(--ink-soft)] leading-snug line-clamp-2">
                            {copy.uploadRangeHint}
                          </p>
                        </div>
                        <span className="shrink-0 px-2.5 sm:px-3 py-1.5 rounded-lg bg-white border border-[var(--mist)] text-xs font-semibold text-[var(--ink)] shadow-2xs group-hover:border-[var(--moss)]/40">
                          {copy.chooseBtn}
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
                                aria-label={isMain ? copy.mainPhotoAria : copy.setMainAria}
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
                                  {t.create.mainPhoto}
                                </span>
                              )}

                              <button
                                type="button"
                                onClick={() => removePhoto(i)}
                                className="absolute -top-1.5 -right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-stone-900 hover:bg-red-600 text-white shadow-sm transition active:scale-90 touch-manipulation cursor-pointer"
                                aria-label={copy.removePhotoAria}
                                title={copy.removePhotoAria}
                              >
                                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                              </button>
                            </li>
                          );
                        })}

                        {form.photos.length < 3 && (
                          <li>
                            <button
                              type="button"
                              onClick={() => photoInputRef.current?.click()}
                              className="flex flex-col items-center justify-center aspect-square w-18 h-18 sm:w-20 sm:h-20 rounded-xl border-2 border-dashed border-[var(--mist)] hover:border-[var(--moss)] bg-[var(--paper)]/50 hover:bg-emerald-50/40 text-[var(--ink-soft)] hover:text-[var(--moss)] transition cursor-pointer active:scale-95 touch-manipulation"
                            >
                              <span className="text-lg font-bold leading-none">+</span>
                              <span className="text-[10px] font-semibold mt-0.5">
                                {copy.addPhotoShort}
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
                        <span>{copy.processingPhoto}</span>
                      </div>
                    )}
                  </div>

                  {/* Video Upload */}
                  <div className="min-w-0">
                    <label className="text-xs font-bold text-[var(--ink)] block mb-1.5">
                      {copy.videoLabel}{" "}
                      <span className="font-normal text-[var(--ink-soft)]">
                        {copy.optionalTag}
                      </span>
                    </label>

                    {!form.video ? (
                      <div
                        onClick={() => videoInputRef.current?.click()}
                        className="group w-full min-w-0 flex items-center justify-between gap-2 p-3 sm:p-4 rounded-xl border-2 border-dashed border-[var(--mist)] hover:border-[var(--moss)]/60 bg-[var(--paper)]/30 hover:bg-emerald-50/20 transition cursor-pointer active:scale-[0.99] touch-manipulation select-none"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <div className="w-9 h-9 sm:w-10 sm:h-10 shrink-0 rounded-xl bg-white shadow-2xs border border-[var(--mist)] flex items-center justify-center text-[var(--moss)]">
                            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                            </svg>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs sm:text-sm font-bold text-[var(--ink)] truncate">
                              {copy.addVideoTitle}
                            </p>
                            <p className="text-[11px] text-[var(--ink-soft)] truncate">
                              {copy.videoSpec}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 px-2.5 py-1.5 rounded-lg bg-white border border-[var(--mist)] text-xs font-semibold text-[var(--ink)] shadow-2xs">
                          {copy.addVideoBtn}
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
                          {copy.removeBtn}
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Row 1: Name, Breed, Age */}
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="text-xs font-semibold text-[var(--ink)] block" htmlFor="name">
                      {form.tone === "gift" ? copy.nameRequired : copy.nameOptional}
                    </label>
                    <input
                      id="name"
                      value={form.name}
                      onChange={(e) => patch({ name: e.target.value })}
                      placeholder={
                        form.tone === "found" || form.tone === "lost"
                          ? copy.namePlaceholderEmpty
                          : copy.namePlaceholderExample
                      }
                      className="mt-1 w-full h-10 rounded-xl border border-[var(--mist)] bg-white px-3 text-base sm:text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)] focus:ring-2 focus:ring-[var(--moss)]/20 transition"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[var(--ink)] block" htmlFor="breed">
                      {t.create.breedLabel}
                    </label>
                    <input
                      id="breed"
                      value={form.breed}
                      onChange={(e) => patch({ breed: e.target.value })}
                      placeholder={copy.breedPlaceholder}
                      className="mt-1 w-full h-10 rounded-xl border border-[var(--mist)] bg-white px-3 text-base sm:text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)] focus:ring-2 focus:ring-[var(--moss)]/20 transition"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[var(--ink)] block" htmlFor="age">
                      {t.create.ageLabel}
                    </label>
                    <input
                      id="age"
                      value={form.age}
                      onChange={(e) => patch({ age: e.target.value })}
                      placeholder={copy.agePlaceholder}
                      className="mt-1 w-full h-10 rounded-xl border border-[var(--mist)] bg-white px-3 text-base sm:text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)] focus:ring-2 focus:ring-[var(--moss)]/20 transition"
                    />
                  </div>
                </div>

                {/* Row 2: Sex, Color, Collar, Chip */}
                <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
                  <div>
                    <label className="text-xs font-semibold text-[var(--ink)] block" htmlFor="sex">
                      {t.create.sexLabel}
                    </label>
                    <select
                      id="sex"
                      value={form.sex}
                      onChange={(e) =>
                        patch({ sex: e.target.value as ListingFormState["sex"] })
                      }
                      className="mt-1 w-full h-10 rounded-xl border border-[var(--mist)] bg-white px-2.5 text-base sm:text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)] focus:ring-2 focus:ring-[var(--moss)]/20 transition"
                    >
                      <option value="">{t.common.unknown}</option>
                      {SEX_OPTIONS.map((s) => (
                        <option key={s} value={s}>
                          {sexLabel(s)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[var(--ink)] block" htmlFor="color">
                      {t.detail.color}
                    </label>
                    <input
                      id="color"
                      value={form.color}
                      onChange={(e) => patch({ color: e.target.value })}
                      placeholder={copy.colorPlaceholder}
                      className="mt-1 w-full h-10 rounded-xl border border-[var(--mist)] bg-white px-3 text-base sm:text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)] focus:ring-2 focus:ring-[var(--moss)]/20 transition"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[var(--ink)] block" htmlFor="hasCollar">
                      {t.create.collarLabel}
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
                      <option value="">{t.common.unknown}</option>
                      {TRI_STATE_OPTIONS.map((s) => (
                        <option key={s} value={s}>
                          {triStateLabel(s)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[var(--ink)] block" htmlFor="hasChip">
                      {t.create.chipLabel}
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
                      <option value="">{t.common.unknown}</option>
                      {TRI_STATE_OPTIONS.map((s) => (
                        <option key={s} value={s}>
                          {triStateLabel(s)}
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
                    {form.tone === "lost"
                      ? copy.marksLost
                      : form.tone === "found"
                      ? copy.marksFound
                      : copy.marksGift}
                  </label>
                  <textarea
                    id="description"
                    value={form.description}
                    onChange={(e) => patch({ description: e.target.value })}
                    rows={2}
                    placeholder={copy.descriptionPlaceholder}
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
                      {form.tone === "lost"
                        ? copy.placeLostLabel
                        : form.tone === "found"
                        ? copy.placeFoundLabel
                        : copy.placeGiftLabel}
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
                            ? copy.placeLostPlaceholder
                            : copy.placeOtherPlaceholder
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

                  <div className="min-w-0">
                    <label
                      className="text-xs font-semibold text-[var(--ink)] block"
                      htmlFor="eventDate"
                    >
                      {form.tone === "lost"
                        ? copy.dateLostLabel
                        : form.tone === "found"
                        ? copy.dateFoundLabel
                        : copy.dateGiftLabel}
                    </label>
                    <input
                      id="eventDate"
                      type="date"
                      value={form.eventDate}
                      onChange={(e) => patch({ eventDate: e.target.value })}
                      className="mt-1 w-full min-w-0 max-w-full h-10 rounded-xl border border-[var(--mist)] bg-white px-3 text-base sm:text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)] focus:ring-2 focus:ring-[var(--moss)]/20 transition"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-xs font-semibold text-ink">
                      {copy.pickExactPoint}
                    </p>
                    <p className="text-[11px] text-ink-soft hidden sm:block">
                      {reverseSearching
                        ? copy.addressFilling
                        : copy.clickMapAutoFill}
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
                            <span className="font-medium">{copy.addressSearching}</span>
                          </>
                        ) : (
                          <>
                            <span className="shrink-0 font-bold text-emerald-700">✓</span>
                            <span className="truncate font-semibold">
                              {mapResolvedPlace || form.place.trim() || copy.pinnedOnMap}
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
                            {copy.insertIntoField}
                          </button>
                        ) : null}
                        <span className="text-[11px] tabular-nums text-emerald-800/75">
                          {form.lat.toFixed(5)}, {form.lng.toFixed(5)}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-1.5 text-[11px] text-ink-soft">
                      {copy.noPinYet}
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
                      {t.create.phoneLabel}
                    </label>
                    <input
                      id="contactPhone"
                      type="tel"
                      inputMode="tel"
                      value={form.contactPhone}
                      onChange={(e) => patch({ contactPhone: e.target.value })}
                      placeholder={t.create.phonePlaceholder}
                      className="mt-1 w-full h-10 rounded-xl border border-[var(--mist)] bg-white px-3 text-base sm:text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)] focus:ring-2 focus:ring-[var(--moss)]/20 transition"
                    />
                  </div>
                  <div>
                    <label
                      className="text-xs font-semibold text-[var(--ink)] block"
                      htmlFor="contactName"
                    >
                      {copy.contactPerson}
                    </label>
                    <input
                      id="contactName"
                      value={form.contactName}
                      onChange={(e) => patch({ contactName: e.target.value })}
                      placeholder={copy.contactPersonPlaceholder}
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
                      placeholder={copy.socialPlaceholder}
                      className="mt-1 w-full h-10 rounded-xl border border-[var(--mist)] bg-white px-3 text-base sm:text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)] focus:ring-2 focus:ring-[var(--moss)]/20 transition"
                    />
                  </div>

                  {form.tone === "lost" ? (
                    <div>
                      <label
                        className="text-xs font-semibold text-[var(--ink)] block"
                        htmlFor="reward"
                      >
                        {t.detail.reward}{" "}
                        <span className="font-normal text-[var(--ink-soft)]">
                          {copy.rewardIfAny}
                        </span>
                      </label>
                      <input
                        id="reward"
                        value={form.reward}
                        onChange={(e) => patch({ reward: e.target.value })}
                        placeholder={copy.rewardPlaceholder}
                        className="mt-1 w-full h-10 rounded-xl border border-[var(--mist)] bg-white px-3 text-base sm:text-sm text-[var(--ink)] outline-none focus:border-[var(--moss)] focus:ring-2 focus:ring-[var(--moss)]/20 transition"
                      />
                    </div>
                  ) : null}
                </div>

                {user ? (
                  <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-900">
                    <div className="flex items-center gap-2 min-w-0">
                      <svg className="w-4 h-4 text-emerald-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                      <span className="truncate">
                        {copy.accountPrefix} <strong>{user.email}</strong> {copy.accountHidden}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={logout}
                      className="shrink-0 text-xs text-emerald-800 hover:text-emerald-950 underline font-medium transition cursor-pointer"
                    >
                      {copy.switchAccount}
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900">
                    <div className="flex items-center gap-2 min-w-0">
                      <svg className="w-4 h-4 text-amber-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                      </svg>
                      <span>{copy.quickAuthNeeded}</span>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const serialized = JSON.stringify(serializeDraft(step, form));
                          sessionStorage.setItem(LISTING_DRAFT_KEY, serialized);
                          localStorage.setItem(LISTING_DRAFT_KEY, serialized);
                        } catch {
                          // ignore
                        }
                        await saveListingDraftMedia(
                          form.photos,
                          form.mainPhotoIndex,
                          form.video,
                        );
                        openAuthModal();
                      }}
                      className="shrink-0 rounded-lg bg-[var(--moss)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--leaf)] transition cursor-pointer"
                    >
                      {t.nav.login}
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
                  <span>{t.common.back}</span>
                </button>
              ) : (
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 h-10 rounded-xl border border-transparent px-2.5 text-xs sm:text-sm font-medium text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--paper)] transition"
                >
                  <span>←</span>
                  <span>{t.common.backToMap}</span>
                </Link>
              )}

              {step < 4 ? (
                <button
                  type="button"
                  disabled={resolvingStep}
                  onClick={() => void goNext()}
                  className="inline-flex items-center gap-2 h-10.5 rounded-xl bg-[var(--moss)] px-6 text-xs sm:text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--leaf)] disabled:opacity-70 active:scale-[0.98] touch-manipulation cursor-pointer"
                >
                  <span>{resolvingStep ? copy.addressFilling : t.common.next}</span>
                  {!resolvingStep ? <span>→</span> : null}
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 h-10.5 rounded-xl bg-[var(--moss)] px-6 text-xs sm:text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--leaf)] disabled:opacity-60 active:scale-[0.98] touch-manipulation cursor-pointer"
                >
                  {submitting ? t.create.publishing : copy.publishFullBtn}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right Sticky Summary Sidebar (Desktop) */}
        <aside className="hidden lg:block sticky top-4 rounded-2xl border border-[var(--mist)]/90 bg-white p-4.5 shadow-[0_4px_20px_rgba(20,32,28,0.04)] space-y-4">
          <div className="border-b border-[var(--mist)]/70 pb-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--moss)]">
              {copy.summaryEyebrow}
            </p>
            <h3 className="mt-0.5 font-[family-name:var(--font-display)] text-base font-bold text-[var(--ink)]">
              {copy.summaryHeading}
            </h3>
          </div>

          <dl className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[var(--ink-soft)]">{t.map.statusLabel}</dt>
              <dd className="font-semibold text-[var(--ink)]">
                {form.tone ? toneLabel(form.tone) : copy.notSelected}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[var(--ink-soft)]">{t.map.animalLabel}</dt>
              <dd className="font-semibold text-[var(--ink)]">
                {form.animal ? animalLabel(form.animal) : copy.notSelected}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[var(--ink-soft)]">{copy.summaryName}</dt>
              <dd className="font-semibold text-[var(--ink)] truncate max-w-[150px]">
                {form.name.trim() || "—"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[var(--ink-soft)]">{copy.summaryPhotos}</dt>
              <dd className="font-semibold text-[var(--ink)] tabular-nums">
                {form.photos.length} / 3
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[var(--ink-soft)]">{copy.summaryLocation}</dt>
              <dd className="font-semibold text-[var(--ink)] truncate max-w-[155px]">
                {form.place.trim() || (form.lat != null ? copy.pinnedShort : "—")}
              </dd>
            </div>
          </dl>

          <div className="rounded-xl bg-[var(--paper)]/75 border border-[var(--mist)]/70 p-3 text-[11px] leading-relaxed text-[var(--ink-soft)] space-y-1.5">
            <p className="font-semibold text-[var(--ink)]">{copy.tipHeading}</p>
            <p>
              {step === 1
                ? copy.tipStep1
                : step === 2
                ? copy.tipStep2
                : step === 3
                ? copy.tipStep3
                : copy.tipStep4}
            </p>
          </div>
        </aside>
      </div>
    </form>
  );
}
