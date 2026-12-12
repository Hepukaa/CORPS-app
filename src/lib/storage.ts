import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { OperationType, auth, db, handleFirestoreError } from './firebase';

export type BuildCategory =
  | 'conventional'
  | 'energy'
  | 'melee'
  | 'special'
  | 'vehicle'
  | 'reverse'
  | 'systems';

export interface BuildSummary {
  primaryStat: string;
  secondaryStat: string;
  massKg: number;
  costCr: number;
  rangeM: number;       // Effective range in meters
  blastM: number;       // Explosion radius (meters) if applicable
  lengthM: number;      // Vehicle/item length in meters
  widthM: number;       // Vehicle/item width in meters
  speedMs: number;      // Top speed in m/s (for vehicle 1-turn movement)
  sizeMod: number;      // CORPS size integer / modifier
  avSummary: string;
  dvSummary: string;
  speedSummary: string;
  rm?: number;          // CORPS integer Range Mod
  initMod?: number;     // CORPS Initiative modifier
  rof?: string;         // Rate of fire string/number
  clip?: string;        // Clip/magazine code (e.g. 15c, 6i, 30c)
  extraClipMassKg?: number; // Extra clip/magazine mass in kg (never full weapon mass)
  roundMassG?: number;  // Single cartridge/round mass in grams
  weaponAv?: number;    // Item/weapon CORPS AV (for Breaking Things)
  meleeLength?: number; // CORPS Melee Length (1–6)
  meleeHands?: string;  // '1H' | '2H'
  meleeSkillMod?: number; // CORPS Melee skill modifier
  damageType?: string;  // e.g. 'Lethal (c/p)', 'Comb (b)', 'Non-Lethal'
}

export interface SavedBuild {
  id: string;
  ownerId: string;
  name: string;
  category: BuildCategory;
  subTab: string;
  folder: string;
  notes: string;
  tl: number;
  summary: BuildSummary;
  payload: Record<string, unknown>;
  imageData: string;
  storage: 'local' | 'cloud';
  createdAtMs: number;
  updatedAtMs: number;
}

export type TerrainType = 'clear' | 'light_cover' | 'heavy_cover' | 'wall' | 'water' | 'difficult' | 'smoke';

export interface HexToken {
  id: string;
  buildId: string;
  name: string;
  category: BuildCategory | 'marker';
  q: number;
  r: number;
  facing: number;       // 0..5 (60° hex steps)
  color: string;
  imageData?: string;
  rangeM: number;       // CORPS RMod in meters
  blastM: number;       // Explosion full-DV / half-DV outer radius in meters
  lengthM: number;
  widthM: number;
  speedMs: number;
  dvSummary: string;
  avSummary: string;
  notes: string;
}

export interface HexTerrainCell {
  q: number;
  r: number;
  type: TerrainType;
}

export interface SavedHexMap {
  id: string;
  ownerId: string;
  name: string;
  hexScaleM: number;
  gridCols: number;
  gridRows: number;
  tokens: HexToken[];
  terrain: HexTerrainCell[];
  storage: 'local' | 'cloud';
  createdAtMs: number;
  updatedAtMs: number;
}

const LOCAL_BUILDS_KEY = '3g3_corps_saved_builds_v1';
const LOCAL_MAPS_KEY = '3g3_corps_saved_maps_v1';

// Validation constants synchronized verbatim with firebase-blueprint.json & firestore.rules
const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const MAX_NAME = 100;
const MAX_SUBTAB = 32;
const MAX_FOLDER = 48;
const MAX_NOTES = 500;
const MAX_IMAGE_CHARS = 160000;
const MAX_TOKENS = 40;
const MAX_TERRAIN = 250;

export function makeSafeId(prefix = 'b'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  const raw = `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
  return raw.slice(0, 64);
}

function clampStr(v: unknown, max: number): string {
  return String(v ?? '').trim().slice(0, max);
}

const VALID_CATEGORIES = new Set<BuildCategory>([
  'conventional',
  'energy',
  'melee',
  'special',
  'vehicle',
  'reverse',
  'systems',
]);

function sanitizeCategory(cat: unknown): BuildCategory {
  return typeof cat === 'string' && VALID_CATEGORIES.has(cat as BuildCategory)
    ? (cat as BuildCategory)
    : 'conventional';
}

/** Recursively strip undefined/NaN/Infinity so Firestore native maps never fail */
function sanitizeFirestoreMap(obj: unknown, depth = 0): Record<string, unknown> {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj) || depth > 5) return {};
  const out: Record<string, unknown> = {};
  for (const [k, val] of Object.entries(obj as Record<string, unknown>)) {
    if (val === undefined) continue;
    if (typeof val === 'number') {
      out[k] = Number.isFinite(val) ? val : 0;
    } else if (typeof val === 'string' || typeof val === 'boolean' || val === null) {
      out[k] = val;
    } else if (Array.isArray(val)) {
      out[k] = val.slice(0, 50).map((item) => {
        if (typeof item === 'number') return Number.isFinite(item) ? item : 0;
        if (item && typeof item === 'object') return sanitizeFirestoreMap(item, depth + 1);
        return item ?? null;
      });
    } else if (typeof val === 'object') {
      out[k] = sanitizeFirestoreMap(val, depth + 1);
    }
  }
  return out;
}

function sanitizeSummary(s: Partial<BuildSummary>): BuildSummary {
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const out: BuildSummary = {
    primaryStat: clampStr(s.primaryStat, 120),
    secondaryStat: clampStr(s.secondaryStat, 120),
    massKg: num(s.massKg),
    costCr: num(s.costCr),
    rangeM: num(s.rangeM),
    blastM: num(s.blastM),
    lengthM: num(s.lengthM),
    widthM: num(s.widthM),
    speedMs: num(s.speedMs),
    sizeMod: num(s.sizeMod),
    avSummary: clampStr(s.avSummary, 80),
    dvSummary: clampStr(s.dvSummary, 80),
    speedSummary: clampStr(s.speedSummary, 80),
  };
  if (typeof s.rm === 'number' && Number.isFinite(s.rm)) out.rm = Math.round(s.rm);
  if (typeof s.initMod === 'number' && Number.isFinite(s.initMod)) out.initMod = Math.round(s.initMod);
  if (typeof s.rof === 'string' && s.rof.trim()) out.rof = clampStr(s.rof, 32);
  if (typeof s.clip === 'string' && s.clip.trim()) out.clip = clampStr(s.clip, 24);
  if (typeof s.extraClipMassKg === 'number' && Number.isFinite(s.extraClipMassKg) && s.extraClipMassKg > 0) {
    out.extraClipMassKg = Math.round(s.extraClipMassKg * 1000) / 1000;
  }
  if (typeof s.roundMassG === 'number' && Number.isFinite(s.roundMassG) && s.roundMassG > 0) {
    out.roundMassG = Math.round(s.roundMassG * 100) / 100;
  }
  if (typeof s.weaponAv === 'number' && Number.isFinite(s.weaponAv)) out.weaponAv = Math.round(s.weaponAv);
  if (typeof s.meleeLength === 'number' && Number.isFinite(s.meleeLength)) out.meleeLength = Math.round(s.meleeLength);
  if (typeof s.meleeHands === 'string' && s.meleeHands.trim()) out.meleeHands = clampStr(s.meleeHands, 12);
  if (typeof s.meleeSkillMod === 'number' && Number.isFinite(s.meleeSkillMod)) out.meleeSkillMod = Math.round(s.meleeSkillMod);
  if (typeof s.damageType === 'string' && s.damageType.trim()) out.damageType = clampStr(s.damageType, 48);
  return out;
}

/** Resize & compress an uploaded image file into a crisp WebP/JPEG thumbnail <= 140 KB */
export async function compressImageFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPG, WebP, or GIF).');
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode the selected image.'));
    el.src = dataUrl;
  });

  const maxW = 360;
  const maxH = 260;
  const scale = Math.min(1, maxW / Math.max(1, img.width), maxH / Math.max(1, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas image compression unavailable in this browser.');
  ctx.drawImage(img, 0, 0, w, h);

  for (const quality of [0.8, 0.65, 0.5, 0.35]) {
    const webp = canvas.toDataURL('image/webp', quality);
    if (webp.length <= 140000) return webp;
    const jpeg = canvas.toDataURL('image/jpeg', quality);
    if (jpeg.length <= 140000) return jpeg;
  }
  const tiny = canvas.toDataURL('image/jpeg', 0.25);
  if (tiny.length > MAX_IMAGE_CHARS) {
    throw new Error('Image is still too large after compression. Please use a simpler or smaller image.');
  }
  return tiny;
}

/** Compress character portrait or owned item thumbnail within a strict KB ceiling */
export async function compressCharImage(file: File, maxBytes = 85000, maxDim = 420): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file.');
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode image.'));
    el.src = dataUrl;
  });

  const scale = Math.min(1, maxDim / Math.max(1, img.width), maxDim / Math.max(1, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas compression unavailable.');
  ctx.drawImage(img, 0, 0, w, h);

  for (const quality of [0.82, 0.68, 0.52, 0.36, 0.24]) {
    const webp = canvas.toDataURL('image/webp', quality);
    if (webp.length <= maxBytes) return webp;
    const jpeg = canvas.toDataURL('image/jpeg', quality);
    if (jpeg.length <= maxBytes) return jpeg;
  }
  const tiny = canvas.toDataURL('image/jpeg', 0.2);
  if (tiny.length > maxBytes) {
    throw new Error('Image is still too large after compression. Try a smaller crop.');
  }
  return tiny;
}

export function sanitizeImageInput(raw: string): string {
  const s = (raw || '').trim();
  if (!s) return '';
  if (s.length > MAX_IMAGE_CHARS) {
    throw new Error('Image data exceeds 160 KB limit. Please compress or pick a smaller image.');
  }
  if (s.startsWith('data:image/') || s.startsWith('https://') || s.startsWith('http://')) {
    return s;
  }
  throw new Error('Image must be an uploaded image file or an http(s):// image URL.');
}

// ── LOCAL STORAGE ─────────────────────────────────────────────────────────────

export function loadLocalBuilds(): SavedBuild[] {
  try {
    const raw = localStorage.getItem(LOCAL_BUILDS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((x) => x && typeof x === 'object' && typeof x.id === 'string' && typeof x.name === 'string')
      .map((x) => ({ ...x, storage: 'local' as const }));
  } catch {
    return [];
  }
}

export function saveLocalBuilds(builds: SavedBuild[]): void {
  try {
    const localOnly = builds.filter((b) => b.storage === 'local');
    localStorage.setItem(LOCAL_BUILDS_KEY, JSON.stringify(localOnly));
  } catch (e) {
    console.warn('LocalStorage quota warning:', e);
    throw new Error('Browser local storage is full. Try removing unused images or syncing to your Cloud Account.');
  }
}

export function upsertLocalBuild(build: SavedBuild): SavedBuild[] {
  const all = loadLocalBuilds();
  const idx = all.findIndex((b) => b.id === build.id);
  const next = idx >= 0 ? all.map((b, i) => (i === idx ? { ...build, storage: 'local' as const } : b)) : [{ ...build, storage: 'local' as const }, ...all];
  saveLocalBuilds(next);
  return next;
}

export function deleteLocalBuild(id: string): SavedBuild[] {
  const next = loadLocalBuilds().filter((b) => b.id !== id);
  saveLocalBuilds(next);
  return next;
}

export function loadLocalMaps(): SavedHexMap[] {
  try {
    const raw = localStorage.getItem(LOCAL_MAPS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((x) => x && typeof x === 'object' && typeof x.id === 'string')
      .map((x) => ({ ...x, storage: 'local' as const }));
  } catch {
    return [];
  }
}

export function upsertLocalMap(map: SavedHexMap): SavedHexMap[] {
  const all = loadLocalMaps();
  const idx = all.findIndex((m) => m.id === map.id);
  const next = idx >= 0 ? all.map((m, i) => (i === idx ? { ...map, storage: 'local' as const } : m)) : [{ ...map, storage: 'local' as const }, ...all];
  localStorage.setItem(LOCAL_MAPS_KEY, JSON.stringify(next));
  return next;
}

export function deleteLocalMap(id: string): SavedHexMap[] {
  const next = loadLocalMaps().filter((m) => m.id !== id);
  localStorage.setItem(LOCAL_MAPS_KEY, JSON.stringify(next));
  return next;
}

// ── CLOUD FIRESTORE (USERS/{UID}/BUILDS & MAPS) ──────────────────────────────

function tsToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'seconds' in (val as Record<string, unknown>)) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  return Date.now();
}

export async function listCloudBuilds(uid: string): Promise<SavedBuild[]> {
  const path = `users/${uid}/builds`;
  try {
    const q = query(
      collection(db, 'users', uid, 'builds'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          ownerId: String(data.ownerId || uid),
          name: String(data.name || 'Untitled Build'),
          category: (data.category as BuildCategory) || 'conventional',
          subTab: String(data.subTab || ''),
          folder: String(data.folder || 'General'),
          notes: String(data.notes || ''),
          tl: Number(data.tl || 10),
          summary: sanitizeSummary((data.summary as Partial<BuildSummary>) || {}),
          payload: (data.payload as Record<string, unknown>) || {},
          imageData: String(data.imageData || ''),
          storage: 'cloud' as const,
          createdAtMs: tsToMs(data.createdAt),
          updatedAtMs: tsToMs(data.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudBuild(
  uid: string,
  build: SavedBuild,
  _isExistingCloudDoc?: boolean
): Promise<SavedBuild> {
  const safeId = ID_REGEX.test(build.id) ? build.id.slice(0, 64) : makeSafeId('b');
  const path = `users/${uid}/builds/${safeId}`;
  const cleanName = clampStr(build.name, MAX_NAME) || 'Untitled Build';
  const cleanCategory = build.category;
  const cleanSubTab = clampStr(build.subTab, MAX_SUBTAB);
  const cleanFolder = clampStr(build.folder, MAX_FOLDER) || 'General';
  const cleanNotes = clampStr(build.notes, MAX_NOTES);
  const cleanTl = Math.max(1, Math.min(20, Math.round(build.tl || 10)));
  const cleanSummary = sanitizeSummary(build.summary);
  const cleanPayload = sanitizeFirestoreMap(build.payload);
  const cleanImage = sanitizeImageInput(build.imageData);

  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('Please sign in with your Google account to save to the cloud.');
  }
  if (auth.currentUser.emailVerified === false) {
    throw new Error('Your Google account email is not verified. Verify your email before saving to Cloud.');
  }

  let exists = Boolean(_isExistingCloudDoc);
  try {
    const ref = doc(db, 'users', uid, 'builds', safeId);
    const snap = await getDoc(ref);
    exists = snap.exists();
    if (exists) {
      await updateDoc(ref, {
        name: cleanName,
        category: cleanCategory,
        subTab: cleanSubTab,
        folder: cleanFolder,
        notes: cleanNotes,
        tl: cleanTl,
        summary: cleanSummary,
        payload: cleanPayload,
        imageData: cleanImage,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: safeId,
        ownerId: uid,
        name: cleanName,
        category: cleanCategory,
        subTab: cleanSubTab,
        folder: cleanFolder,
        notes: cleanNotes,
        tl: cleanTl,
        summary: cleanSummary,
        payload: cleanPayload,
        imageData: cleanImage,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const now = Date.now();
    return {
      ...build,
      id: safeId,
      ownerId: uid,
      name: cleanName,
      subTab: cleanSubTab,
      folder: cleanFolder,
      notes: cleanNotes,
      tl: cleanTl,
      summary: cleanSummary,
      payload: cleanPayload,
      imageData: cleanImage,
      storage: 'cloud',
      createdAtMs: exists ? build.createdAtMs || now : now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteCloudBuild(uid: string, buildId: string): Promise<void> {
  const path = `users/${uid}/builds/${buildId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'builds', buildId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listCloudMaps(uid: string): Promise<SavedHexMap[]> {
  const path = `users/${uid}/maps`;
  try {
    const q = query(
      collection(db, 'users', uid, 'maps'),
      where('ownerId', '==', uid),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          ownerId: String(data.ownerId || uid),
          name: String(data.name || 'Untitled Tactical Map'),
          hexScaleM: Number(data.hexScaleM || 2),
          gridCols: Number(data.gridCols || 18),
          gridRows: Number(data.gridRows || 12),
          tokens: Array.isArray(data.tokens) ? (data.tokens as HexToken[]) : [],
          terrain: Array.isArray(data.terrain) ? (data.terrain as HexTerrainCell[]) : [],
          storage: 'cloud' as const,
          createdAtMs: tsToMs(data.createdAt),
          updatedAtMs: tsToMs(data.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudMap(
  uid: string,
  map: SavedHexMap,
  isExistingCloudDoc: boolean
): Promise<SavedHexMap> {
  const safeId = ID_REGEX.test(map.id) ? map.id.slice(0, 64) : makeSafeId('m');
  const path = `users/${uid}/maps/${safeId}`;
  const cleanName = clampStr(map.name, MAX_NAME) || 'Untitled Tactical Map';
  const cleanScale = Math.max(0.5, Math.min(10000, Number(map.hexScaleM) || 2));
  const cleanCols = Math.max(6, Math.min(36, Math.round(map.gridCols || 18)));
  const cleanRows = Math.max(6, Math.min(28, Math.round(map.gridRows || 12)));
  // Strip base64 thumbnails from hex tokens before storing in cloud map doc to keep map docs tiny
  const cleanTokens = map.tokens.slice(0, MAX_TOKENS).map((t) => ({
    id: clampStr(t.id, 48),
    buildId: clampStr(t.buildId, 64),
    name: clampStr(t.name, 80),
    category: t.category,
    q: Math.round(t.q),
    r: Math.round(t.r),
    facing: ((Math.round(t.facing) % 6) + 6) % 6,
    color: clampStr(t.color, 24),
    rangeM: Number.isFinite(t.rangeM) ? t.rangeM : 0,
    blastM: Number.isFinite(t.blastM) ? t.blastM : 0,
    lengthM: Number.isFinite(t.lengthM) ? t.lengthM : 0,
    widthM: Number.isFinite(t.widthM) ? t.widthM : 0,
    speedMs: Number.isFinite(t.speedMs) ? t.speedMs : 0,
    dvSummary: clampStr(t.dvSummary, 64),
    avSummary: clampStr(t.avSummary, 64),
    notes: clampStr(t.notes, 200),
  }));
  const cleanTerrain = map.terrain
    .filter((c) => c.type !== 'clear')
    .slice(0, MAX_TERRAIN)
    .map((c) => ({ q: Math.round(c.q), r: Math.round(c.r), type: c.type }));

  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('Please sign in with your Google account to save maps to the cloud.');
  }
  if (auth.currentUser.emailVerified === false) {
    throw new Error('Your Google account email is not verified. Verify your email before saving to Cloud.');
  }

  let exists = Boolean(isExistingCloudDoc);
  try {
    const ref = doc(db, 'users', uid, 'maps', safeId);
    const snap = await getDoc(ref);
    exists = snap.exists();
    if (exists) {
      await updateDoc(ref, {
        name: cleanName,
        hexScaleM: cleanScale,
        gridCols: cleanCols,
        gridRows: cleanRows,
        tokens: cleanTokens,
        terrain: cleanTerrain,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: safeId,
        ownerId: uid,
        name: cleanName,
        hexScaleM: cleanScale,
        gridCols: cleanCols,
        gridRows: cleanRows,
        tokens: cleanTokens,
        terrain: cleanTerrain,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const now = Date.now();
    return {
      ...map,
      id: safeId,
      ownerId: uid,
      name: cleanName,
      hexScaleM: cleanScale,
      gridCols: cleanCols,
      gridRows: cleanRows,
      tokens: cleanTokens,
      terrain: cleanTerrain,
      storage: 'cloud',
      createdAtMs: exists ? map.createdAtMs || now : now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteCloudMap(uid: string, mapId: string): Promise<void> {
  const path = `users/${uid}/maps/${mapId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'maps', mapId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ── REAL-TIME SHARED CAMPAIGN FOLDERS & LIBRARIES (/shares/{shareCode}) ───────

export interface SharedCollection {
  id: string;
  ownerId: string;
  ownerName: string;
  title: string;
  description: string;
  scope: 'folder' | 'all';
  folder: string;
  active: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

const SHARE_CODE_REGEX = /^[a-zA-Z0-9_-]{6,32}$/;
const SHARE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function makeShareCode(prefix = 'ARMORY'): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += SHARE_ALPHABET[Math.floor(Math.random() * SHARE_ALPHABET.length)];
  }
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6) || 'SHARE';
  return `${cleanPrefix}-${code}`;
}

export function normalizeShareCode(raw: string): string {
  const s = (raw || '').trim();
  // Allow pasting either a raw code ("ARMORY-7K4M9X") or a full URL ("https://.../?share=ARMORY-7K4M9X")
  try {
    if (s.includes('://') || s.includes('share=')) {
      const url = new URL(s.includes('://') ? s : `https://x.local/?${s.replace(/^\?/, '')}`);
      const param = url.searchParams.get('share');
      if (param) return param.trim();
    }
  } catch {
    // ignore URL parse error and treat as plain code
  }
  return s;
}

export function buildShareUrl(shareCode: string): string {
  if (typeof window === 'undefined') return `?share=${encodeURIComponent(shareCode)}`;
  const url = new URL(window.location.href);
  url.searchParams.set('share', shareCode);
  return url.toString();
}

function buildMatchesShare(build: SavedBuild, share: Pick<SharedCollection, 'scope' | 'folder'>): boolean {
  if (share.scope === 'all') return true;
  return (build.folder || 'General') === (share.folder || 'General');
}

function parseSharedItemDoc(d: { id: string; data: () => Record<string, unknown> }): SavedBuild {
  const data = d.data();
  return {
    id: String(data.id || d.id),
    ownerId: String(data.ownerId || ''),
    name: String(data.name || 'Untitled Build'),
    category: (data.category as BuildCategory) || 'conventional',
    subTab: String(data.subTab || ''),
    folder: String(data.folder || 'General'),
    notes: String(data.notes || ''),
    tl: Number(data.tl || 10),
    summary: sanitizeSummary((data.summary as Partial<BuildSummary>) || {}),
    payload: (data.payload as Record<string, unknown>) || {},
    imageData: String(data.imageData || ''),
    storage: 'cloud',
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: tsToMs(data.updatedAt),
  };
}

async function upsertSingleSharedItem(
  uid: string,
  shareCode: string,
  build: SavedBuild,
  mode: 'auto' | 'create' | 'update' = 'auto'
): Promise<void> {
  const safeBuildId = ID_REGEX.test(build.id) ? build.id.slice(0, 64) : makeSafeId('b');
  const itemPath = `shares/${shareCode}/items/${safeBuildId}`;
  const ref = doc(db, 'shares', shareCode, 'items', safeBuildId);
  const cleanName = clampStr(build.name, MAX_NAME) || 'Untitled Build';
  const cleanCategory = sanitizeCategory(build.category);
  const cleanSubTab = clampStr(build.subTab, MAX_SUBTAB);
  const cleanFolder = clampStr(build.folder, MAX_FOLDER) || 'General';
  const cleanNotes = clampStr(build.notes, MAX_NOTES);
  const cleanTl = Math.max(1, Math.min(20, Math.round(build.tl || 10)));
  const cleanSummary = sanitizeSummary(build.summary);
  const cleanPayload = sanitizeFirestoreMap(build.payload);
  let cleanImage = '';
  try {
    cleanImage = sanitizeImageInput(build.imageData);
  } catch {
    cleanImage = '';
  }

  let exists = mode === 'update';
  if (mode === 'auto') {
    try {
      const snap = await getDoc(ref);
      exists = snap.exists();
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, itemPath);
    }
  }

  try {
    if (exists) {
      await updateDoc(ref, {
        name: cleanName,
        category: cleanCategory,
        subTab: cleanSubTab,
        folder: cleanFolder,
        notes: cleanNotes,
        tl: cleanTl,
        summary: cleanSummary,
        payload: cleanPayload,
        imageData: cleanImage,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: safeBuildId,
        shareId: shareCode,
        ownerId: uid,
        name: cleanName,
        category: cleanCategory,
        subTab: cleanSubTab,
        folder: cleanFolder,
        notes: cleanNotes,
        tl: cleanTl,
        summary: cleanSummary,
        payload: cleanPayload,
        imageData: cleanImage,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, itemPath);
  }
}

export async function listMyShares(uid: string): Promise<SharedCollection[]> {
  const path = 'shares';
  try {
    const q = query(collection(db, 'shares'), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          ownerId: String(data.ownerId || uid),
          ownerName: String(data.ownerName || 'GM'),
          title: String(data.title || 'Shared Armory'),
          description: String(data.description || ''),
          scope: (data.scope === 'all' ? 'all' : 'folder') as 'folder' | 'all',
          folder: String(data.folder || ''),
          active: data.active !== false,
          createdAtMs: tsToMs(data.createdAt),
          updatedAtMs: tsToMs(data.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createSharedCollection(
  uid: string,
  ownerName: string,
  opts: { title: string; description: string; scope: 'folder' | 'all'; folder: string },
  cloudBuilds: SavedBuild[]
): Promise<SharedCollection> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('Please sign in with your Google account to create a live share link.');
  }
  const shareCode = makeShareCode(opts.scope === 'folder' ? opts.folder : 'LIB');
  const cleanOwnerName = clampStr(ownerName || 'GM', 64) || 'GM';
  const cleanTitle = clampStr(opts.title, MAX_NAME) || (opts.scope === 'all' ? 'Full Campaign Armory' : opts.folder || 'Shared Folder');
  const cleanDesc = clampStr(opts.description, 300);
  const cleanFolder = opts.scope === 'folder' ? clampStr(opts.folder || 'General', MAX_FOLDER) : '';

  const path = `shares/${shareCode}`;
  try {
    await setDoc(doc(db, 'shares', shareCode), {
      id: shareCode,
      ownerId: uid,
      ownerName: cleanOwnerName,
      title: cleanTitle,
      description: cleanDesc,
      scope: opts.scope,
      folder: cleanFolder,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const now = Date.now();
  const created: SharedCollection = {
    id: shareCode,
    ownerId: uid,
    ownerName: cleanOwnerName,
    title: cleanTitle,
    description: cleanDesc,
    scope: opts.scope,
    folder: cleanFolder,
    active: true,
    createdAtMs: now,
    updatedAtMs: now,
  };

  // Mirror all matching cloud builds right away so players see them immediately
  const matching = cloudBuilds.filter((b) => b.storage === 'cloud' && buildMatchesShare(b, created));
  for (const b of matching) {
    await upsertSingleSharedItem(uid, shareCode, b, 'create');
  }

  return created;
}

export async function updateSharedCollection(
  uid: string,
  share: SharedCollection,
  patch: Partial<Pick<SharedCollection, 'title' | 'description' | 'active' | 'ownerName'>>
): Promise<SharedCollection> {
  const path = `shares/${share.id}`;
  const next: SharedCollection = {
    ...share,
    ownerName: clampStr(patch.ownerName ?? share.ownerName, 64) || 'GM',
    title: clampStr(patch.title ?? share.title, MAX_NAME) || 'Shared Armory',
    description: clampStr(patch.description ?? share.description, 300),
    active: patch.active ?? share.active,
    updatedAtMs: Date.now(),
  };
  try {
    await updateDoc(doc(db, 'shares', share.id), {
      ownerName: next.ownerName,
      title: next.title,
      description: next.description,
      active: next.active,
      updatedAt: serverTimestamp(),
    });
    return next;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSharedCollection(uid: string, shareCode: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  const itemsPath = `shares/${shareCode}/items`;
  try {
    const q = query(collection(db, 'shares', shareCode, 'items'), where('shareId', '==', shareCode), limit(100));
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      await deleteDoc(doc(db, 'shares', shareCode, 'items', d.id));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, itemsPath);
  }
  const path = `shares/${shareCode}`;
  try {
    await deleteDoc(doc(db, 'shares', shareCode));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/** Keep all active GM shares synchronized in real time when a Cloud build is created or edited */
export async function syncBuildToMyShares(
  uid: string,
  build: SavedBuild,
  shares: SharedCollection[]
): Promise<void> {
  if (!shares.length || build.storage !== 'cloud') return;
  for (const share of shares) {
    if (share.ownerId !== uid) continue;
    const itemRef = doc(db, 'shares', share.id, 'items', build.id);
    if (buildMatchesShare(build, share)) {
      await upsertSingleSharedItem(uid, share.id, build);
    } else {
      // Build may have been moved out of this shared folder — remove if present
      try {
        const snap = await getDoc(itemRef);
        if (snap.exists()) {
          await deleteDoc(itemRef);
        }
      } catch {
        // non-fatal cleanup
      }
    }
  }
}

/** Remove a deleted Cloud build from all of the GM's live shares in real time */
export async function removeBuildFromMyShares(
  uid: string,
  buildId: string,
  shares: SharedCollection[]
): Promise<void> {
  if (!shares.length || !ID_REGEX.test(buildId)) return;
  for (const share of shares) {
    if (share.ownerId !== uid) continue;
    const itemRef = doc(db, 'shares', share.id, 'items', buildId);
    try {
      const snap = await getDoc(itemRef);
      if (snap.exists()) {
        await deleteDoc(itemRef);
      }
    } catch {
      // non-fatal cleanup
    }
  }
}

/** Full manual/initial resync of a GM's share against their current Cloud builds */
export async function resyncShareItems(
  uid: string,
  share: SharedCollection,
  cloudBuilds: SavedBuild[]
): Promise<number> {
  const matching = cloudBuilds.filter((b) => b.storage === 'cloud' && buildMatchesShare(b, share));
  const wantedIds = new Set(matching.map((b) => b.id));

  const q = query(collection(db, 'shares', share.id, 'items'), where('shareId', '==', share.id), limit(100));
  const snap = await getDocs(q);
  const existingIds = new Set<string>();
  for (const d of snap.docs) {
    if (!wantedIds.has(d.id)) {
      await deleteDoc(doc(db, 'shares', share.id, 'items', d.id));
    } else {
      existingIds.add(d.id);
    }
  }
  for (const b of matching) {
    await upsertSingleSharedItem(uid, share.id, b, existingIds.has(b.id) ? 'update' : 'create');
  }
  return matching.length;
}

/**
 * Subscribe in REAL TIME (Firestore onSnapshot) to a shared campaign folder or library.
 * Works for ANY player with the shareCode/link — no sign-in required!
 */
export function subscribeToSharedCollection(
  rawCode: string,
  onMeta: (share: SharedCollection | null) => void,
  onItems: (items: SavedBuild[]) => void,
  onError: (msg: string) => void
): () => void {
  const shareCode = normalizeShareCode(rawCode);
  if (!SHARE_CODE_REGEX.test(shareCode)) {
    onError('Invalid share code format. Codes use 6–32 letters, numbers, dashes, or underscores.');
    return () => {};
  }

  let unsubItems: (() => void) | null = null;
  const metaRef = doc(db, 'shares', shareCode);

  const unsubMeta = onSnapshot(
    metaRef,
    (snap) => {
      if (!snap.exists()) {
        onMeta(null);
        onItems([]);
        onError('This shared folder/library was not found or has been deleted by the GM.');
        if (unsubItems) {
          unsubItems();
          unsubItems = null;
        }
        return;
      }
      const data = snap.data();
      const meta: SharedCollection = {
        id: String(data.id || snap.id),
        ownerId: String(data.ownerId || ''),
        ownerName: String(data.ownerName || 'GM'),
        title: String(data.title || 'Shared Armory'),
        description: String(data.description || ''),
        scope: (data.scope === 'all' ? 'all' : 'folder') as 'folder' | 'all',
        folder: String(data.folder || ''),
        active: data.active !== false,
        createdAtMs: tsToMs(data.createdAt),
        updatedAtMs: tsToMs(data.updatedAt),
      };
      onMeta(meta);

      // Attach live subcollection listener once metadata is verified readable
      if (!unsubItems) {
        const itemsQuery = query(
          collection(db, 'shares', shareCode, 'items'),
          where('shareId', '==', shareCode),
          limit(100)
        );
        unsubItems = onSnapshot(
          itemsQuery,
          (itemsSnap) => {
            const list = itemsSnap.docs
              .map((d) => parseSharedItemDoc(d))
              .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
            onItems(list);
          },
          (err) => {
            console.warn('Shared items snapshot error:', err);
            onItems([]);
            onError('Live access paused or unavailable. Check with the GM that sharing is active.');
          }
        );
      }
    },
    (err) => {
      console.warn('Shared collection snapshot error:', err);
      onMeta(null);
      onItems([]);
      onError('Could not open this share code. It may be paused, deleted, or mistyped.');
    }
  );

  return () => {
    unsubMeta();
    if (unsubItems) unsubItems();
  };
}

// ── CHARACTER DOSSIER PERSISTENCE (LOCAL + CLOUD FIRESTORE) ──────────────────

export interface SavedCharacterRecord {
  id: string;
  ownerId: string;
  name: string;
  occupation: string;
  age: number;
  payloadJson: string;
  storage: 'local' | 'cloud';
  createdAtMs: number;
  updatedAtMs: number;
}

const LOCAL_CHARS_KEY = '3g3_corps_saved_chars_v1';

export function loadLocalCharacters(): SavedCharacterRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_CHARS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((x) => x && typeof x === 'object' && typeof x.id === 'string' && typeof x.payloadJson === 'string')
      .map((x) => ({ ...x, storage: 'local' as const }));
  } catch {
    return [];
  }
}

export function upsertLocalCharacter(rec: SavedCharacterRecord): SavedCharacterRecord[] {
  const all = loadLocalCharacters();
  const idx = all.findIndex((c) => c.id === rec.id);
  const next =
    idx >= 0
      ? all.map((c, i) => (i === idx ? { ...rec, storage: 'local' as const } : c))
      : [{ ...rec, storage: 'local' as const }, ...all];
  localStorage.setItem(LOCAL_CHARS_KEY, JSON.stringify(next));
  return next;
}

export function deleteLocalCharacter(id: string): SavedCharacterRecord[] {
  const next = loadLocalCharacters().filter((c) => c.id !== id);
  localStorage.setItem(LOCAL_CHARS_KEY, JSON.stringify(next));
  return next;
}

export async function listCloudCharacters(uid: string): Promise<SavedCharacterRecord[]> {
  const path = `users/${uid}/characters`;
  try {
    const q = query(
      collection(db, 'users', uid, 'characters'),
      where('ownerId', '==', uid),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          ownerId: String(data.ownerId || uid),
          name: String(data.name || 'Unnamed Operative'),
          occupation: String(data.occupation || ''),
          age: Number(data.age || 20),
          payloadJson: String(data.payloadJson || '{}'),
          storage: 'cloud' as const,
          createdAtMs: tsToMs(data.createdAt),
          updatedAtMs: tsToMs(data.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudCharacter(
  uid: string,
  rec: SavedCharacterRecord,
  _isExistingCloudDoc?: boolean
): Promise<SavedCharacterRecord> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('Please sign in with your Google account to save characters to the cloud.');
  }
  if (auth.currentUser.emailVerified === false) {
    throw new Error('Your Google account email is not verified. Verify your email before saving to Cloud.');
  }
  const safeId = ID_REGEX.test(rec.id) ? rec.id.slice(0, 64) : makeSafeId('chr');
  const path = `users/${uid}/characters/${safeId}`;
  const cleanName = clampStr(rec.name, MAX_NAME) || 'Unnamed Operative';
  const cleanOcc = clampStr(rec.occupation, 80);
  const cleanAge = Math.max(0, Math.min(10000, Math.round(Number.isFinite(rec.age) ? rec.age : 20)));
  const cleanPayload = String(rec.payloadJson || '{}');
  if (cleanPayload.length > 790000) {
    throw new Error('Character dossier exceeds 790 KB cloud limit. Try removing or compressing a large photo.');
  }

  let exists = Boolean(_isExistingCloudDoc);
  try {
    const ref = doc(db, 'users', uid, 'characters', safeId);
    const snap = await getDoc(ref);
    exists = snap.exists();
    if (exists) {
      await updateDoc(ref, {
        name: cleanName,
        occupation: cleanOcc,
        age: cleanAge,
        payloadJson: cleanPayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: safeId,
        ownerId: uid,
        name: cleanName,
        occupation: cleanOcc,
        age: cleanAge,
        payloadJson: cleanPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const now = Date.now();
    return {
      ...rec,
      id: safeId,
      ownerId: uid,
      name: cleanName,
      occupation: cleanOcc,
      age: cleanAge,
      payloadJson: cleanPayload,
      storage: 'cloud',
      createdAtMs: exists ? rec.createdAtMs || now : now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteCloudCharacter(uid: string, charId: string): Promise<void> {
  const path = `users/${uid}/characters/${charId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'characters', charId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}


