import type { ListingTone, PetSex, TriState } from "@/data/listings-types";

export const FORM_STEPS = [
  { id: 1, title: "ტიპი", hint: "რა შემთხვევაა და რა ცხოველია" },
  { id: 2, title: "აღწერა", hint: "ფოტო, ნიშნები და დეტალები" },
  { id: 3, title: "ადგილი", hint: "სად დაიკარგა / მონიშნე რუკაზე" },
  { id: 4, title: "კონტაქტი", hint: "როგორ დაგიკავშირდნენ" },
] as const;

export const TRI_STATE_OPTIONS: TriState[] = ["კი", "არა", "უცნობი"];

export type ListingFormState = {
  tone: ListingTone | null;
  animal: "ძაღლი" | "კატა" | null;
  name: string;
  description: string;
  sex: PetSex | "";
  color: string;
  breed: string;
  age: string;
  hasCollar: TriState | "";
  hasChip: TriState | "";
  reward: string;
  eventDate: string;
  place: string;
  lat: number | null;
  lng: number | null;
  contactName: string;
  contactPhone: string;
  contactSocial: string;
  photos: File[];
  /** Cover photo index; first uploaded photo is main until user changes it. */
  mainPhotoIndex: number;
  video: File | null;
};

export function emptyListingForm(): ListingFormState {
  return {
    tone: null,
    animal: null,
    name: "",
    description: "",
    sex: "",
    color: "",
    breed: "",
    age: "",
    hasCollar: "",
    hasChip: "",
    reward: "",
    eventDate: new Date().toISOString().slice(0, 10),
    place: "",
    lat: null,
    lng: null,
    contactName: "",
    contactPhone: "",
    contactSocial: "",
    photos: [],
    mainPhotoIndex: 0,
    video: null,
  };
}

export function placeFieldLabel(tone: ListingTone | null): string {
  if (tone === "lost") return "ბოლოს სად ნახეს *";
  if (tone === "found") return "სად იპოვე *";
  return "ქალაქი / უბანი *";
}

export function marksFieldLabel(tone: ListingTone | null): string {
  if (tone === "lost") return "განსაკუთრებული ნიშნები";
  if (tone === "found") return "როგორ გამოიყურება";
  return "აღწერა";
}

export function validateStep(
  step: number,
  form: ListingFormState,
): string | null {
  if (step === 1) {
    if (!form.tone) return "აირჩიე სტატუსი: დაკარგული, ჩუქდება ან ნაპოვნი";
    if (!form.animal) return "აირჩიე სახეობა: ძაღლი ან კატა";
    return null;
  }

  if (step === 2) {
    if (form.photos.length === 0) return "ატვირთე მინიმუმ ერთი ფოტო";
    if (form.tone === "gift" && !form.name.trim()) {
      return "მიუთითე ცხოველის სახელი";
    }
    if (form.video && form.video.size > 40_000_000) {
      return "ვიდეო მაქსიმუმ 40MB უნდა იყოს";
    }
    return null;
  }

  if (step === 3) {
    if (!form.place.trim()) {
      return form.tone === "lost"
        ? "მიუთითე, ბოლოს სად ნახეს"
        : "მიუთითე ქალაქი ან უბანი";
    }
    if (form.lat == null || form.lng == null) {
      return "რუკაზე დააჭირე იმ ადგილს, სადაც მოხდა შემთხვევა";
    }
    if (form.tone === "lost" && !form.eventDate) {
      return "მიუთითე დაკარგვის თარიღი";
    }
    return null;
  }

  if (step === 4) {
    const digits = form.contactPhone.replace(/\D/g, "");
    if (digits.length < 9) return "მიუთითე სწორი ტელეფონის ნომერი";
    return null;
  }

  return null;
}

const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|gif|heic|heif|avif|bmp)$/i;

export function isLikelyImageFile(file: File): boolean {
  if (file.type && file.type.startsWith("image/")) return true;
  if (IMAGE_EXT_REGEX.test(file.name || "")) return true;
  return false;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Image decode failed"));
    };
    img.src = url;
  });
}

/** Resize/compress image in the browser before upload (with mobile WebView fallback) */
export async function preparePhoto(file: File): Promise<File> {
  if (!isLikelyImageFile(file)) return file;
  // Already small AND has a valid image/* MIME type — keep as-is
  if (file.size < 300_000 && file.type.startsWith("image/")) return file;

  const maxSide = 1280;
  const outputName = /\.\w+$/.test(file.name)
    ? file.name.replace(/\.\w+$/, ".jpg")
    : `${file.name || "photo"}.jpg`;

  try {
    let source: ImageBitmap | HTMLImageElement;
    let srcW = 0;
    let srcH = 0;
    let closeBitmap: (() => void) | null = null;

    try {
      const bitmap = await createImageBitmap(file);
      source = bitmap;
      srcW = bitmap.width;
      srcH = bitmap.height;
      closeBitmap = () => bitmap.close();
    } catch {
      const img = await loadImageElement(file);
      source = img;
      srcW = img.naturalWidth || img.width;
      srcH = img.naturalHeight || img.height;
    }

    if (!srcW || !srcH) {
      closeBitmap?.();
      return file;
    }

    const scale = Math.min(1, maxSide / Math.max(srcW, srcH));
    const width = Math.max(1, Math.round(srcW * scale));
    const height = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      closeBitmap?.();
      return file;
    }
    ctx.drawImage(source, 0, 0, width, height);
    closeBitmap?.();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.82),
    );
    if (!blob) return file;

    return new File([blob], outputName, {
      type: "image/jpeg",
    });
  } catch {
    // HEIC/HEIF or other browser-undecodable format — preserve valid MIME for server sharp
    if (!file.type) {
      const lower = (file.name || "").toLowerCase();
      const guessedType = lower.endsWith(".png")
        ? "image/png"
        : lower.endsWith(".webp")
        ? "image/webp"
        : lower.endsWith(".heic") || lower.endsWith(".heif")
        ? "image/heic"
        : "image/jpeg";
      return new File([file], file.name || "photo.jpg", { type: guessedType });
    }
    return file;
  }
}
