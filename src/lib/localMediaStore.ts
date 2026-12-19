/**
 * IndexedDB Media Vault for Local Character Dossiers
 *
 * Keeps `localStorage` compact and immune to 5 MB QuotaExceededError when
 * characters store many photos, GIFs, or video clips locally.
 *
 * Offloaded local blobs use the URL scheme `idbmedia://<key>`.
 * Offloaded cloud blobs use the URL scheme `cloudmedia://<mediaId>`.
 */

export const IDB_MEDIA_PREFIX = 'idbmedia://';
export const CLOUD_MEDIA_PREFIX = 'cloudmedia://';

const DB_NAME = '3g3_corps_media_vault_v1';
const DB_VERSION = 1;
const STORE_NAME = 'blobs';

export function isMediaPointer(url: unknown): url is string {
  return (
    typeof url === 'string' &&
    (url.startsWith(IDB_MEDIA_PREFIX) || url.startsWith(CLOUD_MEDIA_PREFIX))
  );
}

export function isRenderableMediaUrl(url: unknown): url is string {
  return typeof url === 'string' && url.trim().length > 0 && !isMediaPointer(url);
}

const IDB_OPEN_TIMEOUT_MS = 4000;
const IDB_TX_TIMEOUT_MS = 5000;

function safeCloseDb(db: IDBDatabase | null) {
  if (!db) return;
  try {
    db.close();
  } catch {
    // ignore close errors
  }
}

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (db: IDBDatabase | null) => {
      if (settled) {
        safeCloseDb(db);
        return;
      }
      settled = true;
      clearTimeout(timer);
      resolve(db);
    };
    const timer = setTimeout(() => finish(null), IDB_OPEN_TIMEOUT_MS);
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => finish(req.result);
      req.onerror = () => finish(null);
      req.onblocked = () => finish(null);
    } catch {
      finish(null);
    }
  });
}

export async function putLocalMediaBlobs(
  entries: Array<{ key: string; dataUrl: string }>
): Promise<boolean> {
  if (entries.length === 0) return true;
  const db = await openVaultDb();
  if (!db) return false;
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      safeCloseDb(db);
      resolve(ok);
    };
    const timer = setTimeout(() => finish(false), IDB_TX_TIMEOUT_MS);
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const e of entries) {
        store.put(e.dataUrl, e.key);
      }
      tx.oncomplete = () => finish(true);
      tx.onerror = () => finish(false);
      tx.onabort = () => finish(false);
    } catch {
      finish(false);
    }
  });
}

export async function getLocalMediaBlobs(keys: string[]): Promise<Record<string, string>> {
  const uniqueKeys = Array.from(new Set(keys.filter(Boolean)));
  if (uniqueKeys.length === 0) return {};
  const db = await openVaultDb();
  if (!db) return {};
  return new Promise((resolve) => {
    const out: Record<string, string> = {};
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      safeCloseDb(db);
      resolve(out);
    };
    const timer = setTimeout(finish, IDB_TX_TIMEOUT_MS);
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      tx.onerror = finish;
      tx.onabort = finish;
      const store = tx.objectStore(STORE_NAME);
      let remaining = uniqueKeys.length;
      const markDone = () => {
        remaining -= 1;
        if (remaining <= 0) finish();
      };
      for (const key of uniqueKeys) {
        try {
          const req = store.get(key);
          req.onsuccess = () => {
            if (typeof req.result === 'string' && req.result.length > 0) {
              out[key] = req.result;
            }
            markDone();
          };
          req.onerror = markDone;
        } catch {
          markDone();
        }
      }
    } catch {
      finish();
    }
  });
}

export async function deleteLocalMediaByPrefix(charId: string): Promise<void> {
  if (!charId) return;
  const db = await openVaultDb();
  if (!db) return;
  const prefix = `${charId}:`;
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      safeCloseDb(db);
      resolve();
    };
    const timer = setTimeout(finish, IDB_TX_TIMEOUT_MS);
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const cursorReq = store.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (!cursor) return;
        if (typeof cursor.key === 'string' && cursor.key.startsWith(prefix)) {
          cursor.delete();
        }
        cursor.continue();
      };
      cursorReq.onerror = finish;
      tx.oncomplete = finish;
      tx.onerror = finish;
      tx.onabort = finish;
    } catch {
      finish();
    }
  });
}

interface RawPhotoLike {
  id?: string;
  imageData?: string;
  caption?: string;
  mediaType?: 'image' | 'video';
}

/**
 * Offloads large inline `data:` photos into IndexedDB so `localStorage` stays tiny,
 * while keeping the active image portrait inline whenever possible for instant previews.
 */
export async function dehydrateLocalCharacterPayload(
  charId: string,
  payloadJson: string,
  maxInlineBytes = 240_000
): Promise<string> {
  if (!payloadJson || payloadJson.length <= maxInlineBytes) {
    return payloadJson;
  }
  try {
    const parsed = JSON.parse(payloadJson) as {
      photos?: RawPhotoLike[];
      activePhotoIdx?: number;
      [k: string]: unknown;
    };
    if (!Array.isArray(parsed.photos) || parsed.photos.length === 0) {
      return payloadJson;
    }

    const activeIdx = Math.max(
      0,
      Math.min(Math.round(Number(parsed.activePhotoIdx) || 0), parsed.photos.length - 1)
    );
    const toStore: Array<{ key: string; dataUrl: string }> = [];
    const nextPhotos = parsed.photos.map((ph) => ({ ...ph }));

    // Offload non-active inline data: photos first so the active thumbnail stays inline if it fits
    const order: number[] = [];
    for (let i = 0; i < nextPhotos.length; i++) {
      if (i !== activeIdx) order.push(i);
    }
    order.push(activeIdx);

    let currentSize = payloadJson.length;
    for (const idx of order) {
      if (currentSize <= maxInlineBytes) break;
      const ph = nextPhotos[idx];
      if (!ph || typeof ph.imageData !== 'string' || !ph.imageData.startsWith('data:')) continue;
      // Keep active portrait inline if it is reasonably small (< 180 KB) and we already shed enough weight
      const safePhotoId =
        typeof ph.id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(ph.id)
          ? ph.id
          : `ph_${idx}`;
      const key = `${charId}:${safePhotoId}`;
      toStore.push({ key, dataUrl: ph.imageData });
      const pointer = `${IDB_MEDIA_PREFIX}${key}`;
      currentSize -= Math.max(0, ph.imageData.length - pointer.length);
      ph.imageData = pointer;
    }

    if (toStore.length === 0) return payloadJson;
    const ok = await putLocalMediaBlobs(toStore);
    if (!ok) return payloadJson;
    return JSON.stringify({ ...parsed, photos: nextPhotos });
  } catch {
    return payloadJson;
  }
}

/**
 * Restores any `idbmedia://` pointers inside a character JSON payload from IndexedDB.
 */
export async function hydrateLocalCharacterPayload(payloadJson: string): Promise<string> {
  if (!payloadJson || !payloadJson.includes(IDB_MEDIA_PREFIX)) {
    return payloadJson;
  }
  try {
    const parsed = JSON.parse(payloadJson) as {
      photos?: RawPhotoLike[];
      [k: string]: unknown;
    };
    if (!Array.isArray(parsed.photos) || parsed.photos.length === 0) {
      return payloadJson;
    }
    const keys: string[] = [];
    for (const ph of parsed.photos) {
      if (typeof ph?.imageData === 'string' && ph.imageData.startsWith(IDB_MEDIA_PREFIX)) {
        keys.push(ph.imageData.slice(IDB_MEDIA_PREFIX.length));
      }
    }
    if (keys.length === 0) return payloadJson;
    const blobs = await getLocalMediaBlobs(keys);
    let changed = false;
    const hydratedPhotos = parsed.photos.map((ph) => {
      if (typeof ph?.imageData === 'string' && ph.imageData.startsWith(IDB_MEDIA_PREFIX)) {
        const k = ph.imageData.slice(IDB_MEDIA_PREFIX.length);
        if (blobs[k]) {
          changed = true;
          return { ...ph, imageData: blobs[k] };
        }
      }
      return ph;
    });
    return changed ? JSON.stringify({ ...parsed, photos: hydratedPhotos }) : payloadJson;
  } catch {
    return payloadJson;
  }
}
