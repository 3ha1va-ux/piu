/**
 * Zero-cost client-side draft persistence for CreateListingForm.
 * Stores binary File objects (photos + optional video) in IndexedDB so they
 * survive OAuth redirects (Google Sign-In) and new-tab Email Magic Links.
 */

const DB_NAME = "piu_listing_draft_v1";
const STORE_NAME = "media";
const MEDIA_KEY = "current";
const DRAFT_MAX_AGE_MS = 2 * 60 * 60 * 1000; // 2 hours

export interface StoredDraftMedia {
  photos: File[];
  mainPhotoIndex: number;
  video: File | null;
  savedAt: number;
}

function openDraftDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveListingDraftMedia(
  photos: File[],
  mainPhotoIndex: number,
  video: File | null,
): Promise<void> {
  const db = await openDraftDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      if (photos.length === 0 && !video) {
        store.delete(MEDIA_KEY);
      } else {
        const payload: StoredDraftMedia = {
          photos,
          mainPhotoIndex,
          video,
          savedAt: Date.now(),
        };
        store.put(payload, MEDIA_KEY);
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        resolve();
      };
    } catch {
      try {
        db.close();
      } catch {
        // ignore
      }
      resolve();
    }
  });
}

export async function loadListingDraftMedia(): Promise<{
  photos: File[];
  mainPhotoIndex: number;
  video: File | null;
} | null> {
  const db = await openDraftDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(MEDIA_KEY);
      req.onsuccess = () => {
        db.close();
        const data = req.result as Partial<StoredDraftMedia> | undefined;
        if (!data || typeof data !== "object") {
          resolve(null);
          return;
        }
        if (data.savedAt && Date.now() - data.savedAt > DRAFT_MAX_AGE_MS) {
          void clearListingDraftMedia();
          resolve(null);
          return;
        }
        const photos = Array.isArray(data.photos)
          ? data.photos.filter((f): f is File => f instanceof File && f.size > 0)
          : [];
        const video =
          data.video instanceof File && data.video.size > 0 ? data.video : null;
        const mainPhotoIndex =
          typeof data.mainPhotoIndex === "number" &&
          data.mainPhotoIndex >= 0 &&
          data.mainPhotoIndex < photos.length
            ? data.mainPhotoIndex
            : 0;
        resolve({ photos, mainPhotoIndex, video });
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      try {
        db.close();
      } catch {
        // ignore
      }
      resolve(null);
    }
  });
}

export async function clearListingDraftMedia(): Promise<void> {
  const db = await openDraftDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(MEDIA_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      try {
        db.close();
      } catch {
        // ignore
      }
      resolve();
    }
  });
}
