import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { OperationType, auth, db, handleFirestoreError, withFirestoreTimeout } from './firebase';
import type { CustomSkillTree, SkillCatalogEntry } from '../data/corpsSkills';
import {
  sanitizeRuleFolder,
  type CulturalLimitPack,
  type CulturalSkillLimitRule,
  type DutyPackage,
  type DutyPackageEntry,
} from '../data/campaignRules';
import {
  createDefaultCombatant,
  type CorpsCombatArc,
  type CorpsCombatCondition,
  type CorpsCombatDefenseMode,
  type CorpsCombatLogEntry,
  type CorpsCombatScope,
  type CorpsCombatStance,
  type CorpsCombatStatus,
  type CorpsCombatWeaponDefense,
  type CorpsCombatantState,
} from '../engine/corpsCombatEngine';
import {
  CLOUD_MEDIA_PREFIX,
  IDB_MEDIA_PREFIX,
  dehydrateLocalCharacterPayload,
  deleteLocalMediaByPrefix,
  getLocalMediaBlobs,
  hydrateLocalCharacterPayload,
  putLocalMediaBlobs,
} from './localMediaStore';

export type BuildCategory =
  | 'conventional'
  | 'energy'
  | 'melee'
  | 'special'
  | 'vehicle'
  | 'reverse'
  | 'systems'
  | 'power';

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
  initSummary?: string; // Optional dual-mode Initiative string (e.g. "-2/-1")
  rof?: string;         // Rate of fire string/number
  clip?: string;        // Clip/magazine code (e.g. 15c, 6i, 30c)
  extraClipMassKg?: number; // Extra clip/magazine mass in kg (never full weapon mass)
  roundMassG?: number;  // Single cartridge/round mass in grams
  weaponAv?: number;    // Item/weapon CORPS AV (for Breaking Things)
  meleeLength?: number; // CORPS Melee Length (1–6)
  meleeHands?: string;  // '1H' | '2H'
  meleeSkillMod?: number; // CORPS Melee skill modifier
  damageType?: string;  // e.g. 'Lethal (c/p)', 'Comb (b)', 'Non-Lethal'
  isShield?: boolean;   // Medieval / ballistic shield from Armor & Personal Forge
  shieldBlockBonus?: number; // Shield +Block/Parry bonus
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

export type TerrainType =
  | 'clear'
  | 'floor'
  | 'light_cover'
  | 'heavy_cover'
  | 'wall'
  | 'water'
  | 'difficult'
  | 'smoke';

export interface HexToken {
  id: string;
  buildId: string;
  name: string;
  category: BuildCategory | 'marker' | 'character' | 'npc' | 'item';
  q: number;
  r: number;
  z?: number;           // Elevation layer (integer, default 0)
  facing: number;       // 0..5 (60° hex steps)
  color: string;
  imageData?: string;
  customIcon?: string;  // Optional explicit icon badge override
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
  z?: number;           // Elevation layer (integer, default 0)
  type: TerrainType;
}

export interface HexTileOverlay {
  id: string;
  z: number;
  q: number;            // Top-left anchor hex column
  r: number;            // Top-left anchor hex row
  spanCols: number;     // Width in hex columns (1..24)
  spanRows: number;     // Height in hex rows (1..24)
  imageData: string;    // Cropped data URL or HTTPS image URL
  label: string;
  opacity: number;      // 0.1..1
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
  tileOverlays?: HexTileOverlay[];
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
const MAX_TOKENS = 120;
const MAX_TERRAIN = 2400;
const MAX_TILE_OVERLAYS = 24;

export function makeSafeId(prefix = 'b'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  const raw = `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
  return raw.slice(0, 64);
}

const UTF8_ENCODER = new TextEncoder();

function utf8ByteLength(str: string): number {
  return UTF8_ENCODER.encode(str).byteLength;
}

/** Trim and clamp a string so its UTF-8 byte size never exceeds Firestore rule limits. */
function clampStr(v: unknown, maxBytes: number): string {
  const s = String(v ?? '').trim();
  if (utf8ByteLength(s) <= maxBytes) return s;
  let bytes = 0;
  let out = '';
  for (const ch of s) {
    const chBytes = utf8ByteLength(ch);
    if (bytes + chBytes > maxBytes) break;
    out += ch;
    bytes += chBytes;
  }
  return out.trimEnd();
}

const VALID_CATEGORIES = new Set<BuildCategory>([
  'conventional',
  'energy',
  'melee',
  'special',
  'vehicle',
  'reverse',
  'systems',
  'power',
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
  if (typeof s.initSummary === 'string' && s.initSummary.trim()) out.initSummary = clampStr(s.initSummary, 24);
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

/** Read an uploaded image preserving animated GIFs when within byte limit, otherwise compressing static images */
export async function readImagePreservingGif(
  file: File,
  maxBytes = 190000,
  maxDim = 420,
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPG, WebP, or GIF).');
  }
  if (file.type === 'image/gif') {
    const rawDataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Could not read GIF file.'));
      reader.readAsDataURL(file);
    });
    if (rawDataUrl.length <= maxBytes) {
      return rawDataUrl;
    }
    throw new Error(
      `Animated GIF is too large (${Math.round(rawDataUrl.length / 1024)} KB). Keep GIFs under ${Math.round(maxBytes / 1024)} KB or paste an HTTPS GIF URL instead.`,
    );
  }
  return compressCharImage(file, maxBytes, maxDim);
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
          tileOverlays: Array.isArray(data.tileOverlays) ? (data.tileOverlays as HexTileOverlay[]) : [],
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

function sanitizeHexTokensForCloud(tokens: HexToken[]): HexToken[] {
  return tokens.slice(0, MAX_TOKENS).map((t) => {
    const cleanImg =
      typeof t.imageData === 'string' && t.imageData.length <= 36000 ? t.imageData : '';
    const out: HexToken = {
      id: clampStr(t.id, 48),
      buildId: clampStr(t.buildId, 64),
      name: clampStr(t.name, 80),
      category: t.category,
      q: Math.round(t.q),
      r: Math.round(t.r),
      z: Math.max(-5, Math.min(10, Math.round(Number(t.z) || 0))),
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
    };
    if (cleanImg) out.imageData = cleanImg;
    if (typeof t.customIcon === 'string' && t.customIcon.trim()) {
      out.customIcon = clampStr(t.customIcon, 32);
    }
    return out;
  });
}

function sanitizeHexOverlaysForCloud(overlays?: HexTileOverlay[]): HexTileOverlay[] {
  if (!Array.isArray(overlays)) return [];
  let budget = 420000;
  const out: HexTileOverlay[] = [];
  for (const ov of overlays.slice(0, MAX_TILE_OVERLAYS)) {
    const img = typeof ov.imageData === 'string' ? ov.imageData : '';
    if (!img || img.length > 140000 || img.length > budget) continue;
    budget -= img.length;
    out.push({
      id: clampStr(ov.id, 48) || makeSafeId('ov'),
      z: Math.max(-5, Math.min(10, Math.round(Number(ov.z) || 0))),
      q: Math.round(Number(ov.q) || 0),
      r: Math.round(Number(ov.r) || 0),
      spanCols: Math.max(1, Math.min(40, Math.round(Number(ov.spanCols) || 1))),
      spanRows: Math.max(1, Math.min(40, Math.round(Number(ov.spanRows) || 1))),
      imageData: img,
      label: clampStr(ov.label || 'Tile Overlay', 64),
      opacity: Math.max(0.1, Math.min(1, Number(ov.opacity ?? 1) || 1)),
    });
  }
  return out;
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
  const cleanCols = Math.max(6, Math.min(80, Math.round(map.gridCols || 24)));
  const cleanRows = Math.max(6, Math.min(60, Math.round(map.gridRows || 18)));
  const cleanTokens = sanitizeHexTokensForCloud(map.tokens);
  const cleanTerrain = map.terrain
    .filter((c) => c.type !== 'clear')
    .slice(0, MAX_TERRAIN)
    .map((c) => ({
      q: Math.round(c.q),
      r: Math.round(c.r),
      z: Math.max(-5, Math.min(10, Math.round(Number(c.z) || 0))),
      type: c.type,
    }));
  const cleanOverlays = sanitizeHexOverlaysForCloud(map.tileOverlays);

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
        tileOverlays: cleanOverlays,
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
        tileOverlays: cleanOverlays,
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
      tileOverlays: cleanOverlays,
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
          ownerName: String(data.ownerName || 'Player'),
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
  const cleanOwnerName = clampStr(ownerName || 'Player', 64) || 'Player';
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
    ownerName: clampStr(patch.ownerName ?? share.ownerName, 64) || 'Player',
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
        ownerName: String(data.ownerName || 'Player'),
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

export type PresencePrivacyMode = 'public' | 'viewing_only' | 'hidden';

export interface SavedCharacterRecord {
  id: string;
  ownerId: string;
  name: string;
  occupation: string;
  age: number;
  folder?: string;
  presencePrivacy?: PresencePrivacyMode;
  payloadJson: string;
  storage: 'local' | 'cloud';
  createdAtMs: number;
  updatedAtMs: number;
}

const LOCAL_CHARS_KEY = '3g3_corps_saved_chars_v1';

export function sanitizePresencePrivacy(raw: unknown): PresencePrivacyMode {
  return raw === 'viewing_only' || raw === 'hidden' ? raw : 'public';
}

export function sanitizeCharFolder(raw: unknown): string {
  return clampStr(raw, MAX_FOLDER) || 'General';
}

export function loadLocalCharacters(): SavedCharacterRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_CHARS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((x) => x && typeof x === 'object' && typeof x.id === 'string' && typeof x.payloadJson === 'string')
      .map((x) => ({
        ...x,
        folder: sanitizeCharFolder(x.folder),
        presencePrivacy: sanitizePresencePrivacy(x.presencePrivacy),
        storage: 'local' as const,
      }));
  } catch {
    return [];
  }
}

export function upsertLocalCharacter(rec: SavedCharacterRecord): SavedCharacterRecord[] {
  const cleanRec: SavedCharacterRecord = {
    ...rec,
    folder: sanitizeCharFolder(rec.folder),
    presencePrivacy: sanitizePresencePrivacy(rec.presencePrivacy),
    storage: 'local',
  };
  const all = loadLocalCharacters();
  const idx = all.findIndex((c) => c.id === cleanRec.id);
  const next =
    idx >= 0
      ? all.map((c, i) => (i === idx ? cleanRec : c))
      : [cleanRec, ...all];
  localStorage.setItem(LOCAL_CHARS_KEY, JSON.stringify(next));
  return next;
}

/**
 * Quota-safe async local character save: offloads large/extra inline photos into IndexedDB
 * so characters can store unlimited pictures locally without hitting localStorage's ~5 MB cap.
 */
export async function upsertLocalCharacterAsync(
  rec: SavedCharacterRecord
): Promise<SavedCharacterRecord[]> {
  const compactPayload = await dehydrateLocalCharacterPayload(rec.id, rec.payloadJson);
  const cleanRec: SavedCharacterRecord = {
    ...rec,
    payloadJson: compactPayload,
    folder: sanitizeCharFolder(rec.folder),
    presencePrivacy: sanitizePresencePrivacy(rec.presencePrivacy),
    storage: 'local',
  };
  const all = loadLocalCharacters();
  const idx = all.findIndex((c) => c.id === cleanRec.id);
  let next =
    idx >= 0
      ? all.map((c, i) => (i === idx ? cleanRec : c))
      : [cleanRec, ...all];
  try {
    localStorage.setItem(LOCAL_CHARS_KEY, JSON.stringify(next));
  } catch {
    // If localStorage is tight from older inline saves, dehydrate all stored local characters and retry
    next = await Promise.all(
      next.map(async (c) => ({
        ...c,
        payloadJson: await dehydrateLocalCharacterPayload(c.id, c.payloadJson, 64_000),
      }))
    );
    localStorage.setItem(LOCAL_CHARS_KEY, JSON.stringify(next));
  }
  return next;
}

export function deleteLocalCharacter(id: string): SavedCharacterRecord[] {
  const next = loadLocalCharacters().filter((c) => c.id !== id);
  localStorage.setItem(LOCAL_CHARS_KEY, JSON.stringify(next));
  void deleteLocalMediaByPrefix(id);
  return next;
}

interface OffloadedMediaItem {
  mediaId: string;
  imageData: string;
  mediaType: 'image' | 'video';
}

export type CloudMediaScope =
  | { kind: 'user'; uid: string; charId: string }
  | { kind: 'char_share'; shareCode: string; uid: string; charId: string }
  | { kind: 'party_member'; partyCode: string; uid: string; charId: string };

// Always offload inline data: photos/videos (> 2 KB) into the /media subcollection so
// frequent stat/HP/gear updates only write ~15–20 KB instead of re-writing hundreds of KB of images.
const MAX_CLOUD_INLINE_BYTES = 0;
const MIN_OFFLOAD_DATA_URL_BYTES = 2_048;
const MAX_SINGLE_MEDIA_DOC_BYTES = 770_000;
const CLOUD_MEDIA_IDB_PREFIX = 'cloudcache:';

// In-memory session caches to eliminate redundant Firestore reads/writes when nothing changed
const hydratedMediaCache = new Map<string, string>();
const syncedMediaManifestCache = new Map<string, Map<string, string>>();
const lastCloudMainSigCache = new Map<string, { sig: string; hadOffloaded: boolean }>();
const lastShareItemSigCache = new Map<string, { sig: string; hadOffloaded: boolean }>();
const lastPartyMemberSigCache = new Map<string, { sig: string; hadOffloaded: boolean }>();

function getCloudMediaScopeKey(scope: CloudMediaScope): string {
  if (scope.kind === 'user') return `u:${scope.uid}:${scope.charId}`;
  if (scope.kind === 'char_share') return `cs:${scope.shareCode}:${scope.charId}`;
  return `pm:${scope.partyCode}:${scope.charId}`;
}

function fastHashString(str: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const len = str.length;
  for (let i = 0; i < len; i++) {
    const ch = str.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${len.toString(36)}_${(h1 >>> 0).toString(36)}_${(h2 >>> 0).toString(36)}`;
}

function computeMediaBlobSig(mediaType: string, imageData: string): string {
  return `${mediaType}:${fastHashString(imageData)}`;
}

function computeDocSnapshotSig(parts: Array<string | number>): string {
  return fastHashString(parts.join('\u0000'));
}

function manifestsEqual(a: Map<string, string>, b: Map<string, string>): boolean {
  if (a.size !== b.size) return false;
  for (const [k, v] of a.entries()) {
    if (b.get(k) !== v) return false;
  }
  return true;
}

function rememberHydratedMedia(scope: CloudMediaScope, mediaId: string, imageData: string): void {
  const scopeKey = getCloudMediaScopeKey(scope);
  hydratedMediaCache.set(`${scopeKey}:${mediaId}`, imageData);
}

function clearMediaCachesForScope(scope: CloudMediaScope): void {
  const scopeKey = getCloudMediaScopeKey(scope);
  syncedMediaManifestCache.delete(scopeKey);
  const prefix = `${scopeKey}:`;
  for (const key of Array.from(hydratedMediaCache.keys())) {
    if (key.startsWith(prefix)) hydratedMediaCache.delete(key);
  }
}

function splitCharacterPayloadForCloud(
  payloadJson: string,
  maxInlineBytes = MAX_CLOUD_INLINE_BYTES
): { mainPayloadJson: string; offloadedMedia: OffloadedMediaItem[]; preservedMediaIds: string[] } {
  const raw = String(payloadJson || '{}');
  if (!raw.includes('data:') && !raw.includes(CLOUD_MEDIA_PREFIX)) {
    return { mainPayloadJson: raw, offloadedMedia: [], preservedMediaIds: [] };
  }
  try {
    const parsed = JSON.parse(raw) as {
      photos?: Array<{ id?: string; imageData?: string; caption?: string; mediaType?: 'image' | 'video' }>;
      activePhotoIdx?: number;
      [k: string]: unknown;
    };
    if (!Array.isArray(parsed.photos) || parsed.photos.length === 0) {
      return { mainPayloadJson: raw, offloadedMedia: [], preservedMediaIds: [] };
    }

    const activeIdx = Math.max(
      0,
      Math.min(Math.round(Number(parsed.activePhotoIdx) || 0), parsed.photos.length - 1)
    );
    const nextPhotos = parsed.photos.map((ph) => ({ ...ph }));
    const offloadedMedia: OffloadedMediaItem[] = [];
    const preservedMediaIds: string[] = [];
    const usedIds = new Set<string>();

    // Preserve any existing cloudmedia:// pointers so a save before hydration can never wipe Firestore media docs
    for (const ph of nextPhotos) {
      if (ph && typeof ph.imageData === 'string' && ph.imageData.startsWith(CLOUD_MEDIA_PREFIX)) {
        const existingId = ph.imageData.slice(CLOUD_MEDIA_PREFIX.length);
        if (existingId && ID_REGEX.test(existingId)) {
          usedIds.add(existingId);
          if (!preservedMediaIds.includes(existingId)) preservedMediaIds.push(existingId);
        }
      }
    }

    // Offload non-active inline data: photos first, and keep offloading until <= maxInlineBytes
    // (when maxInlineBytes === 0, offload every inline data: item > 2 KB to /media).
    const order: number[] = [];
    for (let i = 0; i < nextPhotos.length; i++) {
      if (i !== activeIdx) order.push(i);
    }
    order.push(activeIdx);

    let approxSize = utf8ByteLength(raw);
    for (const idx of order) {
      if (maxInlineBytes > 0 && approxSize <= maxInlineBytes) break;
      const ph = nextPhotos[idx];
      if (!ph || typeof ph.imageData !== 'string' || !ph.imageData.startsWith('data:')) continue;
      const imgBytes = utf8ByteLength(ph.imageData);
      if (maxInlineBytes === 0 && imgBytes <= MIN_OFFLOAD_DATA_URL_BYTES) continue;
      if (imgBytes > MAX_SINGLE_MEDIA_DOC_BYTES) {
        throw new Error(
          `Media item "${ph.caption || `#${idx + 1}`}" exceeds the 750 KB single-file cloud limit. Use a direct https:// URL or a smaller clip.`
        );
      }
      const rawId = typeof ph.id === 'string' && ID_REGEX.test(ph.id) ? ph.id.slice(0, 56) : `ph_${idx}`;
      let mediaId = rawId;
      let suffix = 1;
      while (usedIds.has(mediaId)) {
        mediaId = `${rawId.slice(0, 52)}_${suffix++}`;
      }
      usedIds.add(mediaId);
      const mediaType: 'image' | 'video' =
        ph.mediaType === 'video' || ph.imageData.startsWith('data:video/') ? 'video' : 'image';
      offloadedMedia.push({ mediaId, imageData: ph.imageData, mediaType });
      const pointer = `${CLOUD_MEDIA_PREFIX}${mediaId}`;
      approxSize -= Math.max(0, imgBytes - utf8ByteLength(pointer));
      ph.imageData = pointer;
    }

    if (offloadedMedia.length === 0) {
      return { mainPayloadJson: raw, offloadedMedia: [], preservedMediaIds };
    }
    const mainPayloadJson = JSON.stringify({ ...parsed, photos: nextPhotos });
    return { mainPayloadJson, offloadedMedia, preservedMediaIds };
  } catch (err) {
    if (err instanceof Error && err.message.includes('single-file cloud limit')) throw err;
    return { mainPayloadJson: raw, offloadedMedia: [], preservedMediaIds: [] };
  }
}

function getMediaCollectionRef(scope: CloudMediaScope) {
  if (scope.kind === 'user') {
    return collection(db, 'users', scope.uid, 'characters', scope.charId, 'media');
  }
  if (scope.kind === 'char_share') {
    return collection(db, 'char_shares', scope.shareCode, 'items', scope.charId, 'media');
  }
  return collection(db, 'parties', scope.partyCode, 'members', scope.charId, 'media');
}

function getMediaDocRef(scope: CloudMediaScope, mediaId: string) {
  if (scope.kind === 'user') {
    return doc(db, 'users', scope.uid, 'characters', scope.charId, 'media', mediaId);
  }
  if (scope.kind === 'char_share') {
    return doc(db, 'char_shares', scope.shareCode, 'items', scope.charId, 'media', mediaId);
  }
  return doc(db, 'parties', scope.partyCode, 'members', scope.charId, 'media', mediaId);
}

function buildMediaListQuery(scope: CloudMediaScope) {
  const col = getMediaCollectionRef(scope);
  if (scope.kind === 'user') {
    return query(col, where('ownerId', '==', scope.uid), where('charId', '==', scope.charId), limit(250));
  }
  if (scope.kind === 'char_share') {
    return query(col, where('shareId', '==', scope.shareCode), where('charId', '==', scope.charId), limit(250));
  }
  return query(col, where('partyId', '==', scope.partyCode), where('charId', '==', scope.charId), limit(250));
}

async function syncCharacterMediaSubcollection(
  scope: CloudMediaScope,
  offloadedMedia: OffloadedMediaItem[],
  hadPriorOffloadedMedia: boolean,
  preservedMediaIds: string[] = []
): Promise<void> {
  if (offloadedMedia.length === 0 && preservedMediaIds.length === 0 && !hadPriorOffloadedMedia) return;

  const scopeKey = getCloudMediaScopeKey(scope);
  const nextManifest = new Map<string, string>();
  for (const m of offloadedMedia) {
    nextManifest.set(m.mediaId, computeMediaBlobSig(m.mediaType, m.imageData));
  }
  const cachedManifest = syncedMediaManifestCache.get(scopeKey);
  if (preservedMediaIds.length === 0 && cachedManifest && manifestsEqual(cachedManifest, nextManifest)) {
    return; // 0 Firestore reads & 0 writes — media subcollection already matches!
  }

  const existingMap = new Map<string, { imageData: string; mediaType: string }>();
  let listedSuccessfully = false;
  let listedCount = 0;
  try {
    const snap = await withFirestoreTimeout(
      getDocs(buildMediaListQuery(scope)),
      12_000,
      'listing character media'
    );
    listedSuccessfully = true;
    listedCount = snap.size;
    for (const d of snap.docs) {
      const dd = d.data();
      const imageData = String(dd.imageData || '');
      const mediaType = String(dd.mediaType || 'image');
      existingMap.set(d.id, { imageData, mediaType });
      if (imageData) rememberHydratedMedia(scope, d.id, imageData);
    }
  } catch {
    // Subcollection may not exist yet, have no docs, or require an index while listing
  }
  const listedExhaustive = listedSuccessfully && listedCount < 250;

  const wantedIds = new Set([...offloadedMedia.map((m) => m.mediaId), ...preservedMediaIds]);

  // Delete obsolete offloaded media docs that were removed from the character
  for (const existingId of existingMap.keys()) {
    if (!wantedIds.has(existingId)) {
      await withFirestoreTimeout(
        deleteDoc(getMediaDocRef(scope, existingId)),
        15_000,
        'removing obsolete character media'
      ).catch(() => {});
      hydratedMediaCache.delete(`${scopeKey}:${existingId}`);
    }
  }

  // Upsert only new or changed media docs (skipping identical blobs saves Firestore write units!)
  const idbToPersist: Array<{ key: string; dataUrl: string }> = [];
  for (const m of offloadedMedia) {
    const prev = existingMap.get(m.mediaId);
    if (prev && prev.imageData === m.imageData && prev.mediaType === m.mediaType) {
      rememberHydratedMedia(scope, m.mediaId, m.imageData);
      continue;
    }
    const ref = getMediaDocRef(scope, m.mediaId);
    let docExists = Boolean(prev);
    if (!docExists && !listedExhaustive) {
      try {
        const mediaSnap = await withFirestoreTimeout(
          getDoc(ref),
          15_000,
          'checking existing character media'
        );
        docExists = mediaSnap.exists();
      } catch {
        // Proceed with create attempt if existence check fails
      }
    }
    if (docExists) {
      await withFirestoreTimeout(
        updateDoc(ref, {
          imageData: m.imageData,
          mediaType: m.mediaType,
          updatedAt: serverTimestamp(),
        }),
        20_000,
        'updating character media'
      );
    } else if (scope.kind === 'user') {
      await withFirestoreTimeout(
        setDoc(ref, {
          id: m.mediaId,
          ownerId: scope.uid,
          charId: scope.charId,
          imageData: m.imageData,
          mediaType: m.mediaType,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
        20_000,
        'uploading character media'
      );
    } else if (scope.kind === 'char_share') {
      await withFirestoreTimeout(
        setDoc(ref, {
          id: m.mediaId,
          shareId: scope.shareCode,
          ownerId: scope.uid,
          charId: scope.charId,
          imageData: m.imageData,
          mediaType: m.mediaType,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
        20_000,
        'uploading shared character media'
      );
    } else {
      await withFirestoreTimeout(
        setDoc(ref, {
          id: m.mediaId,
          partyId: scope.partyCode,
          ownerId: scope.uid,
          charId: scope.charId,
          imageData: m.imageData,
          mediaType: m.mediaType,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
        20_000,
        'uploading party character media'
      );
    }
    rememberHydratedMedia(scope, m.mediaId, m.imageData);
    idbToPersist.push({ key: `${CLOUD_MEDIA_IDB_PREFIX}${scopeKey}:${m.mediaId}`, dataUrl: m.imageData });
  }

  if (preservedMediaIds.length === 0) {
    syncedMediaManifestCache.set(scopeKey, nextManifest);
  }
  if (idbToPersist.length > 0) {
    void putLocalMediaBlobs(idbToPersist).catch(() => {});
  }
}

async function deleteCharacterMediaSubcollection(scope: CloudMediaScope): Promise<void> {
  clearMediaCachesForScope(scope);
  try {
    const snap = await getDocs(buildMediaListQuery(scope));
    for (const d of snap.docs) {
      await deleteDoc(getMediaDocRef(scope, d.id)).catch(() => {});
    }
  } catch {
    // Ignore if no media subcollection exists
  }
}

/**
 * Resolves a single offloaded `cloudmedia://` portrait for ANY scope (`user`, `party_member`, or `char_share`)
 * with memory + IndexedDB caching so Roster, Party, Share, and Hex Map cards show real portraits
 * without fetching entire subcollections or re-reading on refresh.
 */
export async function resolveCloudMediaThumbnail(
  scope: CloudMediaScope,
  mediaId: string
): Promise<string> {
  if (!mediaId || !ID_REGEX.test(mediaId)) return '';
  if (scope.kind === 'user' && (!scope.uid || !scope.charId)) return '';
  if (scope.kind === 'party_member' && (!SHARE_CODE_REGEX.test(scope.partyCode) || !scope.charId)) return '';
  if (scope.kind === 'char_share' && (!SHARE_CODE_REGEX.test(scope.shareCode) || !scope.charId)) return '';

  const scopeKey = getCloudMediaScopeKey(scope);
  const memKey = `${scopeKey}:${mediaId}`;
  const memHit = hydratedMediaCache.get(memKey);
  if (memHit) return memHit;

  const idbKey = `${CLOUD_MEDIA_IDB_PREFIX}${memKey}`;
  const idbHits = await getLocalMediaBlobs([idbKey]);
  if (idbHits[idbKey]) {
    hydratedMediaCache.set(memKey, idbHits[idbKey]);
    return idbHits[idbKey];
  }

  try {
    const snap = await withFirestoreTimeout(
      getDoc(getMediaDocRef(scope, mediaId)),
      12_000,
      'loading character portrait'
    );
    if (!snap.exists()) return '';
    const imageData = String(snap.data()?.imageData || '');
    if (!imageData) return '';
    hydratedMediaCache.set(memKey, imageData);
    void putLocalMediaBlobs([{ key: idbKey, dataUrl: imageData }]).catch(() => {});
    return imageData;
  } catch {
    return '';
  }
}

/**
 * Resolves a single offloaded `cloudmedia://` portrait for a user's saved character.
 */
export async function resolveCloudCharacterThumbnail(
  uid: string,
  charId: string,
  mediaId: string
): Promise<string> {
  if (!uid || !charId || !mediaId) return '';
  return resolveCloudMediaThumbnail({ kind: 'user', uid, charId }, mediaId);
}

/**
 * Hydrates any `cloudmedia://` or `idbmedia://` pointers inside a character's `payloadJson`.
 * Checks in-memory and IndexedDB caches first so unchanged media causes zero Firestore reads!
 */
export async function hydrateCharacterPayloadMedia(
  payloadJson: string,
  cloudScope?: CloudMediaScope
): Promise<string> {
  let out = String(payloadJson || '{}');
  if (out.includes(IDB_MEDIA_PREFIX)) {
    out = await hydrateLocalCharacterPayload(out);
  }
  if (!cloudScope || !out.includes(CLOUD_MEDIA_PREFIX)) {
    return out;
  }
  try {
    const parsed = JSON.parse(out) as {
      photos?: Array<{ id?: string; imageData?: string; caption?: string; mediaType?: 'image' | 'video' }>;
      [k: string]: unknown;
    };
    if (!Array.isArray(parsed.photos) || parsed.photos.length === 0) return out;

    const scopeKey = getCloudMediaScopeKey(cloudScope);
    const wantedIds = Array.from(
      new Set(
        parsed.photos
          .map((ph) =>
            typeof ph?.imageData === 'string' && ph.imageData.startsWith(CLOUD_MEDIA_PREFIX)
              ? ph.imageData.slice(CLOUD_MEDIA_PREFIX.length)
              : ''
          )
          .filter(Boolean)
      )
    );
    if (wantedIds.length === 0) return out;

    const mediaMap = new Map<string, string>();
    const missingAfterMem: string[] = [];
    for (const id of wantedIds) {
      const memHit = hydratedMediaCache.get(`${scopeKey}:${id}`);
      if (memHit) {
        mediaMap.set(id, memHit);
      } else {
        missingAfterMem.push(id);
      }
    }

    const missingAfterIdb: string[] = [];
    if (missingAfterMem.length > 0) {
      const idbKeys = missingAfterMem.map((id) => `${CLOUD_MEDIA_IDB_PREFIX}${scopeKey}:${id}`);
      const idbBlobs = await getLocalMediaBlobs(idbKeys);
      for (const id of missingAfterMem) {
        const hit = idbBlobs[`${CLOUD_MEDIA_IDB_PREFIX}${scopeKey}:${id}`];
        if (hit) {
          mediaMap.set(id, hit);
          hydratedMediaCache.set(`${scopeKey}:${id}`, hit);
        } else {
          missingAfterIdb.push(id);
        }
      }
    }

    if (missingAfterIdb.length > 0) {
      // Fetch each media doc directly by ID (getDoc) rather than running a multi-field
      // where() collection query, so mobile & cross-device loads never fail due to missing
      // composite indexes and only read the exact photos referenced by this character.
      const idbToPersist: Array<{ key: string; dataUrl: string }> = [];
      const results = await Promise.allSettled(
        missingAfterIdb.map(async (mediaId) => {
          if (!ID_REGEX.test(mediaId)) return null;
          const docSnap = await withFirestoreTimeout(
            getDoc(getMediaDocRef(cloudScope, mediaId)),
            20_000,
            `loading cloud media (${mediaId})`
          );
          if (!docSnap.exists()) return null;
          const dd = docSnap.data();
          const imageData = typeof dd?.imageData === 'string' ? dd.imageData : '';
          return imageData.length > 0 ? { mediaId, imageData } : null;
        })
      );
      for (const res of results) {
        if (res.status === 'fulfilled' && res.value) {
          const { mediaId, imageData } = res.value;
          mediaMap.set(mediaId, imageData);
          rememberHydratedMedia(cloudScope, mediaId, imageData);
          idbToPersist.push({ key: `${CLOUD_MEDIA_IDB_PREFIX}${scopeKey}:${mediaId}`, dataUrl: imageData });
        } else if (res.status === 'rejected') {
          console.warn('Cloud media fetch failed:', res.reason);
        }
      }
      if (idbToPersist.length > 0) {
        void putLocalMediaBlobs(idbToPersist).catch(() => {});
      }
    }

    let changed = false;
    const hydratedPhotos = parsed.photos.map((ph) => {
      if (typeof ph?.imageData === 'string' && ph.imageData.startsWith(CLOUD_MEDIA_PREFIX)) {
        const mediaId = ph.imageData.slice(CLOUD_MEDIA_PREFIX.length);
        const resolved = mediaMap.get(mediaId);
        if (resolved) {
          changed = true;
          return { ...ph, imageData: resolved };
        }
      }
      return ph;
    });
    return changed ? JSON.stringify({ ...parsed, photos: hydratedPhotos }) : out;
  } catch {
    return out;
  }
}

function parseCloudCharacterDoc(
  uid: string,
  docId: string,
  data: Record<string, unknown>,
  updateSigCache = true
): SavedCharacterRecord {
  let folder = sanitizeCharFolder(data.folder);
  let presencePrivacy = sanitizePresencePrivacy(data.presencePrivacy);
  const payloadJson = String(data.payloadJson || '{}');
  if (!data.folder || !data.presencePrivacy) {
    try {
      const parsed = JSON.parse(payloadJson) as {
        folder?: unknown;
        presencePrivacy?: unknown;
      };
      if (!data.folder && parsed.folder) folder = sanitizeCharFolder(parsed.folder);
      if (!data.presencePrivacy && parsed.presencePrivacy) {
        presencePrivacy = sanitizePresencePrivacy(parsed.presencePrivacy);
      }
    } catch {
      // keep defaults
    }
  }
  const safeId = String(data.id || docId);
  const cleanName = String(data.name || 'Unnamed Operative');
  const cleanOcc = String(data.occupation || '');
  const cleanAge = Number(data.age || 20);
  if (updateSigCache) {
    lastCloudMainSigCache.set(`users/${uid}/characters/${safeId}`, {
      sig: computeDocSnapshotSig([cleanName, cleanOcc, cleanAge, folder, presencePrivacy, payloadJson]),
      hadOffloaded: payloadJson.includes(CLOUD_MEDIA_PREFIX),
    });
  }
  return {
    id: safeId,
    ownerId: String(data.ownerId || uid),
    name: cleanName,
    occupation: cleanOcc,
    age: cleanAge,
    folder,
    presencePrivacy,
    payloadJson,
    storage: 'cloud' as const,
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: tsToMs(data.updatedAt),
  };
}

export function computeCloudRecordSig(
  rec: Pick<SavedCharacterRecord, 'name' | 'occupation' | 'age' | 'folder' | 'presencePrivacy' | 'payloadJson'>
): string {
  const { mainPayloadJson } = splitCharacterPayloadForCloud(String(rec.payloadJson || '{}'));
  return computeDocSnapshotSig([
    clampStr(rec.name, MAX_NAME) || 'Unnamed Operative',
    clampStr(rec.occupation, 80),
    Math.max(0, Math.min(1000000000, Math.round(Number.isFinite(rec.age) ? rec.age : 20))),
    sanitizeCharFolder(rec.folder),
    sanitizePresencePrivacy(rec.presencePrivacy),
    mainPayloadJson,
  ]);
}

export async function listCloudCharacters(uid: string): Promise<SavedCharacterRecord[]> {
  const path = `users/${uid}/characters`;
  try {
    const q = query(
      collection(db, 'users', uid, 'characters'),
      where('ownerId', '==', uid),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => parseCloudCharacterDoc(uid, d.id, d.data() as Record<string, unknown>, true))
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeCloudCharacters(
  uid: string,
  onData: (records: SavedCharacterRecord[], meta: { fromCache: boolean; hasPendingWrites: boolean }) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `users/${uid}/characters`;
  const q = query(
    collection(db, 'users', uid, 'characters'),
    where('ownerId', '==', uid),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const fromCache = Boolean(snap.metadata?.fromCache);
      const hasPendingWrites = Boolean(snap.metadata?.hasPendingWrites);
      const list = snap.docs
        .map((d) =>
          parseCloudCharacterDoc(
            uid,
            d.id,
            d.data() as Record<string, unknown>,
            !fromCache
          )
        )
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(list, { fromCache, hasPendingWrites });
    },
    (error) => {
      console.error(`Firestore snapshot error on ${path}:`, error);
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  );
}

export async function getCloudCharacterRecord(
  uid: string,
  charId: string
): Promise<SavedCharacterRecord | null> {
  if (!uid || !charId || !ID_REGEX.test(charId)) return null;
  const ref = doc(db, 'users', uid, 'characters', charId);
  try {
    const snap = await withFirestoreTimeout(
      getDocFromServer(ref),
      10_000,
      'checking latest cloud character version'
    );
    if (!snap.exists()) return null;
    return parseCloudCharacterDoc(uid, snap.id, snap.data() as Record<string, unknown>, true);
  } catch {
    try {
      const fallback = await withFirestoreTimeout(
        getDoc(ref),
        10_000,
        'checking cached cloud character version'
      );
      if (!fallback.exists()) return null;
      return parseCloudCharacterDoc(uid, fallback.id, fallback.data() as Record<string, unknown>, false);
    } catch {
      return null;
    }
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
  const cleanAge = Math.max(0, Math.min(1000000000, Math.round(Number.isFinite(rec.age) ? rec.age : 20)));
  const cleanFolder = sanitizeCharFolder(rec.folder);
  const cleanPrivacy = sanitizePresencePrivacy(rec.presencePrivacy);

  // Hydrate any local IndexedDB or prior cloud pointers before splitting cleanly for Firestore
  const userScope: CloudMediaScope = { kind: 'user', uid, charId: safeId };
  const fullPayload = await hydrateCharacterPayloadMedia(String(rec.payloadJson || '{}'), userScope);
  const { mainPayloadJson, offloadedMedia, preservedMediaIds } = splitCharacterPayloadForCloud(fullPayload);
  if (utf8ByteLength(mainPayloadJson) > 790000) {
    throw new Error(
      'Character sheet text/equipment images exceed the 790 KB cloud limit. Try removing or replacing large item thumbnails with https:// URLs.'
    );
  }

  const mainSig = computeDocSnapshotSig([
    cleanName,
    cleanOcc,
    cleanAge,
    cleanFolder,
    cleanPrivacy,
    mainPayloadJson,
  ]);
  const cachedMain = lastCloudMainSigCache.get(path);
  let exists = Boolean(_isExistingCloudDoc || cachedMain);
  let hadPriorOffloaded = Boolean(cachedMain?.hadOffloaded);

  try {
    // Fast path: if the main doc is byte-for-byte unchanged in this session, skip the write!
    if (cachedMain && cachedMain.sig === mainSig && _isExistingCloudDoc !== false) {
      await syncCharacterMediaSubcollection(userScope, offloadedMedia, hadPriorOffloaded, preservedMediaIds);
      return {
        ...rec,
        id: safeId,
        ownerId: uid,
        name: cleanName,
        occupation: cleanOcc,
        age: cleanAge,
        folder: cleanFolder,
        presencePrivacy: cleanPrivacy,
        payloadJson: fullPayload,
        storage: 'cloud',
      };
    }

    const ref = doc(db, 'users', uid, 'characters', safeId);
    const updateBody = {
      name: cleanName,
      occupation: cleanOcc,
      age: cleanAge,
      folder: cleanFolder,
      presencePrivacy: cleanPrivacy,
      payloadJson: mainPayloadJson,
      updatedAt: serverTimestamp(),
    };
    const createBody = {
      id: safeId,
      ownerId: uid,
      ...updateBody,
      createdAt: serverTimestamp(),
    };

    if (cachedMain && _isExistingCloudDoc !== false) {
      // Skip pre-write getDoc read when we already loaded/saved this doc in this session
      try {
        await withFirestoreTimeout(updateDoc(ref, updateBody), 20_000, 'updating cloud dossier');
        exists = true;
      } catch (updateErr) {
        const msg = updateErr instanceof Error ? updateErr.message.toLowerCase() : String(updateErr).toLowerCase();
        if (msg.includes('not-found') || msg.includes('no document to update')) {
          exists = false;
          hadPriorOffloaded = false;
          await withFirestoreTimeout(setDoc(ref, createBody), 20_000, 'creating cloud dossier');
        } else {
          throw updateErr;
        }
      }
    } else {
      const snap = await withFirestoreTimeout(
        getDoc(ref),
        15_000,
        'checking existing cloud dossier'
      );
      exists = snap.exists();
      if (exists) {
        hadPriorOffloaded = String(snap.data()?.payloadJson || '').includes(CLOUD_MEDIA_PREFIX);
        await withFirestoreTimeout(updateDoc(ref, updateBody), 20_000, 'updating cloud dossier');
      } else {
        await withFirestoreTimeout(setDoc(ref, createBody), 20_000, 'creating cloud dossier');
      }
    }

    await syncCharacterMediaSubcollection(userScope, offloadedMedia, hadPriorOffloaded, preservedMediaIds);
    lastCloudMainSigCache.set(path, {
      sig: mainSig,
      hadOffloaded: offloadedMedia.length > 0 || preservedMediaIds.length > 0,
    });
    const now = Date.now();
    return {
      ...rec,
      id: safeId,
      ownerId: uid,
      name: cleanName,
      occupation: cleanOcc,
      age: cleanAge,
      folder: cleanFolder,
      presencePrivacy: cleanPrivacy,
      payloadJson: fullPayload,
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
  lastCloudMainSigCache.delete(path);
  try {
    await deleteCharacterMediaSubcollection({ kind: 'user', uid, charId });
    await deleteDoc(doc(db, 'users', uid, 'characters', charId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ── ACCOUNT-SYNCED SHARE & PARTY BOOKMARKS (LOCAL + FIRESTORE) ───────────────

export type SubscriptionKind = 'armory' | 'character_share' | 'party';

export interface SavedSubscription {
  id: string;
  ownerId: string;
  kind: SubscriptionKind;
  code: string;
  title: string;
  ownerName: string;
  createdAtMs: number;
  updatedAtMs: number;
}

const LOCAL_SUBS_KEY = '3g3_corps_subscriptions_v1';

export function makeSubscriptionId(kind: SubscriptionKind, code: string): string {
  const cleanCode = code.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  const prefix = kind === 'armory' ? 'arm' : kind === 'character_share' ? 'chr' : 'pty';
  return `${prefix}_${cleanCode}`.slice(0, 64);
}

export function loadLocalSubscriptions(): SavedSubscription[] {
  try {
    const raw = localStorage.getItem(LOCAL_SUBS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.filter(
      (x) =>
        x &&
        typeof x === 'object' &&
        typeof x.id === 'string' &&
        typeof x.code === 'string' &&
        (x.kind === 'armory' || x.kind === 'character_share' || x.kind === 'party')
    );
  } catch {
    return [];
  }
}

function saveLocalSubscriptionsList(list: SavedSubscription[]): void {
  try {
    localStorage.setItem(LOCAL_SUBS_KEY, JSON.stringify(list.slice(0, 60)));
  } catch {
    // ignore quota errors on small bookmarks
  }
}

export function upsertLocalSubscription(sub: SavedSubscription): SavedSubscription[] {
  const all = loadLocalSubscriptions();
  const idx = all.findIndex((s) => s.id === sub.id || (s.kind === sub.kind && s.code === sub.code));
  const next =
    idx >= 0 ? all.map((s, i) => (i === idx ? sub : s)) : [sub, ...all];
  saveLocalSubscriptionsList(next);
  return next;
}

export function deleteLocalSubscription(subId: string): SavedSubscription[] {
  const next = loadLocalSubscriptions().filter((s) => s.id !== subId);
  saveLocalSubscriptionsList(next);
  return next;
}

export function subscribeUserSubscriptions(
  uid: string,
  onList: (subs: SavedSubscription[]) => void
): () => void {
  const q = query(
    collection(db, 'users', uid, 'subscriptions'),
    where('ownerId', '==', uid),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          const kind: SubscriptionKind =
            data.kind === 'character_share' || data.kind === 'party' ? data.kind : 'armory';
          return {
            id: String(data.id || d.id),
            ownerId: String(data.ownerId || uid),
            kind,
            code: String(data.code || ''),
            title: String(data.title || data.code || 'Saved Share'),
            ownerName: String(data.ownerName || ''),
            createdAtMs: tsToMs(data.createdAt),
            updatedAtMs: tsToMs(data.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onList(list);
    },
    (err) => {
      console.warn('Subscriptions snapshot error:', err);
    }
  );
}

export async function saveUserSubscription(
  uid: string | null,
  opts: { kind: SubscriptionKind; code: string; title: string; ownerName?: string }
): Promise<SavedSubscription> {
  const cleanCode = opts.code.trim();
  if (!SHARE_CODE_REGEX.test(cleanCode)) {
    throw new Error('Invalid code format. Codes use 6–32 letters, numbers, dashes, or underscores.');
  }
  const id = makeSubscriptionId(opts.kind, cleanCode);
  const cleanTitle = clampStr(opts.title || cleanCode, MAX_NAME) || cleanCode;
  const cleanOwnerName = clampStr(opts.ownerName || '', 64);
  const now = Date.now();
  const sub: SavedSubscription = {
    id,
    ownerId: uid || 'local',
    kind: opts.kind,
    code: cleanCode,
    title: cleanTitle,
    ownerName: cleanOwnerName,
    createdAtMs: now,
    updatedAtMs: now,
  };
  upsertLocalSubscription(sub);

  if (uid && auth.currentUser && auth.currentUser.uid === uid && auth.currentUser.emailVerified !== false) {
    const path = `users/${uid}/subscriptions/${id}`;
    try {
      const ref = doc(db, 'users', uid, 'subscriptions', id);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          title: cleanTitle,
          ownerName: cleanOwnerName,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          id,
          ownerId: uid,
          kind: opts.kind,
          code: cleanCode,
          title: cleanTitle,
          ownerName: cleanOwnerName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
  return sub;
}

export async function removeUserSubscription(uid: string | null, subId: string): Promise<void> {
  deleteLocalSubscription(subId);
  if (uid && auth.currentUser && auth.currentUser.uid === uid && ID_REGEX.test(subId)) {
    const path = `users/${uid}/subscriptions/${subId}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'subscriptions', subId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }
}

// ── LIVE PRESENCE HELPERS ────────────────────────────────────────────────────

export type PresenceActivityState = 'online' | 'idle' | 'viewing' | 'editing';

export type InteractionPolicy = 'allow' | 'ask' | 'deny';

export function sanitizeInteractionPolicy(raw: unknown, fallback: InteractionPolicy = 'allow'): InteractionPolicy {
  return raw === 'allow' || raw === 'ask' || raw === 'deny' ? raw : fallback;
}

export interface LivePresenceEntry {
  id: string;
  uid: string;
  displayName: string;
  charId: string;
  state: PresenceActivityState;
  updatedAtMs: number;
}

export const PRESENCE_STALE_MS = 65_000;

export function filterFreshPresence(entries: LivePresenceEntry[], nowMs = Date.now()): LivePresenceEntry[] {
  return entries.filter((e) => nowMs - e.updatedAtMs <= PRESENCE_STALE_MS);
}

// ── LIVE CHARACTER & CHARACTER-FOLDER SHARES (/char_shares/{shareCode}) ──────

export type CharShareScope = 'single' | 'folder' | 'all';

export interface CharShareCollection {
  id: string;
  ownerId: string;
  ownerName: string;
  title: string;
  description: string;
  scope: CharShareScope;
  folder: string;
  targetCharId: string;
  active: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface SharedCharacterSnapshot {
  id: string;
  parentId: string;
  ownerId: string;
  ownerName: string;
  name: string;
  occupation: string;
  age: number;
  folder: string;
  presencePrivacy: PresencePrivacyMode;
  payloadJson: string;
  allowCarry?: boolean;
  carryPolicy?: InteractionPolicy;
  medicalPolicy?: InteractionPolicy;
  blockedCarrierUids?: string[];
  blockedActionUids?: string[];
  createdAtMs: number;
  updatedAtMs: number;
}

export function resolveMemberCarryPolicy(snap: Pick<SharedCharacterSnapshot, 'carryPolicy' | 'allowCarry'>): InteractionPolicy {
  if (snap.carryPolicy === 'allow' || snap.carryPolicy === 'ask' || snap.carryPolicy === 'deny') {
    return snap.carryPolicy;
  }
  return snap.allowCarry === false ? 'deny' : 'allow';
}

export function resolveMemberMedicalPolicy(snap: Pick<SharedCharacterSnapshot, 'medicalPolicy'>): InteractionPolicy {
  if (snap.medicalPolicy === 'allow' || snap.medicalPolicy === 'ask' || snap.medicalPolicy === 'deny') {
    return snap.medicalPolicy;
  }
  return 'allow';
}

export function resolveMemberBlockedUids(snap: Pick<SharedCharacterSnapshot, 'blockedActionUids' | 'blockedCarrierUids'>): string[] {
  const combined = new Set<string>([
    ...(snap.blockedCarrierUids || []),
    ...(snap.blockedActionUids || []),
  ]);
  return Array.from(combined).slice(0, 30);
}

export function normalizeCharShareCode(raw: string): string {
  const s = (raw || '').trim();
  try {
    if (s.includes('://') || s.includes('charShare=')) {
      const url = new URL(s.includes('://') ? s : `https://x.local/?${s.replace(/^\?/, '')}`);
      const param = url.searchParams.get('charShare');
      if (param) return param.trim();
    }
  } catch {
    // ignore
  }
  return s;
}

export function buildCharShareUrl(shareCode: string): string {
  if (typeof window === 'undefined') return `?charShare=${encodeURIComponent(shareCode)}`;
  const url = new URL(window.location.origin + window.location.pathname);
  url.searchParams.set('charShare', shareCode);
  return url.toString();
}

export function charMatchesCharShare(
  rec: Pick<SavedCharacterRecord, 'id' | 'folder' | 'storage'>,
  share: Pick<CharShareCollection, 'scope' | 'folder' | 'targetCharId'>
): boolean {
  if (rec.storage !== 'cloud') return false;
  if (share.scope === 'all') return true;
  if (share.scope === 'single') return rec.id === share.targetCharId;
  return sanitizeCharFolder(rec.folder) === sanitizeCharFolder(share.folder);
}

function parseSharedCharDoc(
  d: { id: string; data: () => Record<string, unknown> },
  parentField: 'shareId' | 'partyId'
): SharedCharacterSnapshot {
  const data = d.data();
  const allowCarry = data.allowCarry !== false;
  const carryPolicy: InteractionPolicy =
    data.carryPolicy === 'allow' || data.carryPolicy === 'ask' || data.carryPolicy === 'deny'
      ? data.carryPolicy
      : allowCarry
        ? 'allow'
        : 'deny';
  const medicalPolicy: InteractionPolicy =
    data.medicalPolicy === 'allow' || data.medicalPolicy === 'ask' || data.medicalPolicy === 'deny'
      ? data.medicalPolicy
      : 'allow';
  const blockedCarrierUids = Array.isArray(data.blockedCarrierUids)
    ? data.blockedCarrierUids.filter((u): u is string => typeof u === 'string').slice(0, 30)
    : [];
  const blockedActionUids = Array.isArray(data.blockedActionUids)
    ? data.blockedActionUids.filter((u): u is string => typeof u === 'string').slice(0, 30)
    : blockedCarrierUids;
  return {
    id: String(data.id || d.id),
    parentId: String(data[parentField] || ''),
    ownerId: String(data.ownerId || ''),
    ownerName: String(data.ownerName || 'Player'),
    name: String(data.name || 'Unnamed Operative'),
    occupation: String(data.occupation || ''),
    age: Number(data.age || 20),
    folder: sanitizeCharFolder(data.folder),
    presencePrivacy: sanitizePresencePrivacy(data.presencePrivacy),
    payloadJson: String(data.payloadJson || '{}'),
    allowCarry,
    carryPolicy,
    medicalPolicy,
    blockedCarrierUids,
    blockedActionUids,
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: tsToMs(data.updatedAt),
  };
}

function parsePresenceDoc(d: { id: string; data: () => Record<string, unknown> }): LivePresenceEntry {
  const data = d.data();
  const state: PresenceActivityState =
    data.state === 'editing'
      ? 'editing'
      : data.state === 'idle'
        ? 'idle'
        : data.state === 'online'
          ? 'online'
          : 'viewing';
  return {
    id: String(data.id || d.id),
    uid: String(data.uid || d.id),
    displayName: String(data.displayName || 'Player'),
    charId: String(data.charId || ''),
    state,
    updatedAtMs: tsToMs(data.updatedAt),
  };
}

async function upsertSingleCharShareItem(
  uid: string,
  ownerName: string,
  shareCode: string,
  rec: SavedCharacterRecord,
  mode: 'auto' | 'create' | 'update' = 'auto'
): Promise<void> {
  const safeCharId = ID_REGEX.test(rec.id) ? rec.id.slice(0, 64) : makeSafeId('chr');
  const itemPath = `char_shares/${shareCode}/items/${safeCharId}`;
  const ref = doc(db, 'char_shares', shareCode, 'items', safeCharId);
  const cleanOwnerName = clampStr(ownerName || 'Player', 64) || 'Player';
  const cleanName = clampStr(rec.name, MAX_NAME) || 'Unnamed Operative';
  const cleanOcc = clampStr(rec.occupation, 80);
  const cleanAge = Math.max(0, Math.min(1000000000, Math.round(Number.isFinite(rec.age) ? rec.age : 20)));
  const cleanFolder = sanitizeCharFolder(rec.folder);
  const cleanPrivacy = sanitizePresencePrivacy(rec.presencePrivacy);

  // Hydrate any local or cloud media pointers before splitting for this share item
  const hydratedPayload = await hydrateCharacterPayloadMedia(
    String(rec.payloadJson || '{}'),
    rec.storage === 'cloud' ? { kind: 'user', uid, charId: safeCharId } : undefined
  );
  const { mainPayloadJson, offloadedMedia, preservedMediaIds } = splitCharacterPayloadForCloud(hydratedPayload);
  if (utf8ByteLength(mainPayloadJson) > 790000) {
    throw new Error(`Character "${cleanName}" exceeds 790 KB limit for live sharing even after offloading photos.`);
  }

  const shareScope: CloudMediaScope = { kind: 'char_share', shareCode, uid, charId: safeCharId };
  const itemSig = computeDocSnapshotSig([
    cleanOwnerName,
    cleanName,
    cleanOcc,
    cleanAge,
    cleanFolder,
    cleanPrivacy,
    mainPayloadJson,
  ]);
  const cachedShare = lastShareItemSigCache.get(itemPath);
  if (mode === 'auto' && cachedShare && cachedShare.sig === itemSig) {
    await syncCharacterMediaSubcollection(shareScope, offloadedMedia, cachedShare.hadOffloaded, preservedMediaIds);
    return;
  }

  let exists = mode === 'update' || Boolean(cachedShare && mode === 'auto');
  let hadPriorOffloadedMedia = Boolean(cachedShare?.hadOffloaded);
  if (mode === 'update' || (mode === 'auto' && !cachedShare)) {
    const snap = await withFirestoreTimeout(getDoc(ref), 15_000, 'checking shared character');
    exists = snap.exists();
    if (exists) {
      hadPriorOffloadedMedia = String(snap.data()?.payloadJson || '').includes(CLOUD_MEDIA_PREFIX);
    }
  }

  try {
    const updateBody = {
      ownerName: cleanOwnerName,
      name: cleanName,
      occupation: cleanOcc,
      age: cleanAge,
      folder: cleanFolder,
      presencePrivacy: cleanPrivacy,
      payloadJson: mainPayloadJson,
      updatedAt: serverTimestamp(),
    };
    if (exists) {
      try {
        await withFirestoreTimeout(updateDoc(ref, updateBody), 20_000, 'updating shared character');
      } catch (updateErr) {
        const msg = updateErr instanceof Error ? updateErr.message.toLowerCase() : String(updateErr).toLowerCase();
        if (msg.includes('not-found') || msg.includes('no document to update')) {
          exists = false;
          hadPriorOffloadedMedia = false;
          await withFirestoreTimeout(
            setDoc(ref, { id: safeCharId, shareId: shareCode, ownerId: uid, ...updateBody, createdAt: serverTimestamp() }),
            20_000,
            'creating shared character'
          );
        } else {
          throw updateErr;
        }
      }
    } else {
      await withFirestoreTimeout(
        setDoc(ref, { id: safeCharId, shareId: shareCode, ownerId: uid, ...updateBody, createdAt: serverTimestamp() }),
        20_000,
        'creating shared character'
      );
    }
    await syncCharacterMediaSubcollection(shareScope, offloadedMedia, hadPriorOffloadedMedia, preservedMediaIds);
    lastShareItemSigCache.set(itemPath, {
      sig: itemSig,
      hadOffloaded: offloadedMedia.length > 0 || preservedMediaIds.length > 0,
    });
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, itemPath);
  }
}

export async function listMyCharShares(uid: string): Promise<CharShareCollection[]> {
  const path = 'char_shares';
  try {
    const q = query(collection(db, 'char_shares'), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const scope: CharShareScope =
          data.scope === 'single' || data.scope === 'all' ? data.scope : 'folder';
        return {
          id: String(data.id || d.id),
          ownerId: String(data.ownerId || uid),
          ownerName: String(data.ownerName || 'Player'),
          title: String(data.title || 'Shared Characters'),
          description: String(data.description || ''),
          scope,
          folder: String(data.folder || ''),
          targetCharId: String(data.targetCharId || ''),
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

export async function createCharShare(
  uid: string,
  ownerName: string,
  opts: {
    title: string;
    description: string;
    scope: CharShareScope;
    folder: string;
    targetCharId: string;
  },
  cloudChars: SavedCharacterRecord[]
): Promise<CharShareCollection> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('Sign in with Google first to create a live character share.');
  }
  const shareCode = makeShareCode(opts.scope === 'single' ? 'CHAR' : opts.scope === 'folder' ? opts.folder : 'ROSTER');
  const cleanOwnerName = clampStr(ownerName || 'Player', 64) || 'Player';
  const cleanTitle =
    clampStr(opts.title, MAX_NAME) ||
    (opts.scope === 'all'
      ? 'All Cloud Operatives'
      : opts.scope === 'folder'
        ? `${opts.folder || 'General'} Roster`
        : 'Shared Character Sheet');
  const cleanDesc = clampStr(opts.description, 300);
  const cleanFolder = opts.scope === 'folder' ? sanitizeCharFolder(opts.folder) : '';
  const cleanTargetId = opts.scope === 'single' ? clampStr(opts.targetCharId, 64) : '';

  const path = `char_shares/${shareCode}`;
  try {
    await setDoc(doc(db, 'char_shares', shareCode), {
      id: shareCode,
      ownerId: uid,
      ownerName: cleanOwnerName,
      title: cleanTitle,
      description: cleanDesc,
      scope: opts.scope,
      folder: cleanFolder,
      targetCharId: cleanTargetId,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const now = Date.now();
  const created: CharShareCollection = {
    id: shareCode,
    ownerId: uid,
    ownerName: cleanOwnerName,
    title: cleanTitle,
    description: cleanDesc,
    scope: opts.scope,
    folder: cleanFolder,
    targetCharId: cleanTargetId,
    active: true,
    createdAtMs: now,
    updatedAtMs: now,
  };

  const matching = cloudChars.filter((c) => charMatchesCharShare(c, created));
  for (const c of matching) {
    await upsertSingleCharShareItem(uid, cleanOwnerName, shareCode, c, 'create');
  }

  return created;
}

export async function updateCharShare(
  uid: string,
  share: CharShareCollection,
  patch: Partial<Pick<CharShareCollection, 'title' | 'description' | 'active' | 'ownerName'>>
): Promise<CharShareCollection> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('Sign in with Google first.');
  }
  const path = `char_shares/${share.id}`;
  const next: CharShareCollection = {
    ...share,
    ownerName: clampStr(patch.ownerName ?? share.ownerName, 64) || 'Player',
    title: clampStr(patch.title ?? share.title, MAX_NAME) || 'Shared Characters',
    description: clampStr(patch.description ?? share.description, 300),
    active: patch.active ?? share.active,
    updatedAtMs: Date.now(),
  };
  try {
    await updateDoc(doc(db, 'char_shares', share.id), {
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

export async function deleteCharShare(uid: string, shareCode: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  try {
    const itemsQ = query(collection(db, 'char_shares', shareCode, 'items'), where('shareId', '==', shareCode), limit(100));
    const itemsSnap = await getDocs(itemsQ);
    for (const d of itemsSnap.docs) {
      lastShareItemSigCache.delete(`char_shares/${shareCode}/items/${d.id}`);
      await deleteCharacterMediaSubcollection({ kind: 'char_share', shareCode, uid, charId: d.id });
      await deleteDoc(doc(db, 'char_shares', shareCode, 'items', d.id));
    }
    const presQ = query(collection(db, 'char_shares', shareCode, 'presence'), where('shareId', '==', shareCode), limit(100));
    const presSnap = await getDocs(presQ);
    for (const d of presSnap.docs) {
      await deleteDoc(doc(db, 'char_shares', shareCode, 'presence', d.id));
    }
    await deleteDoc(doc(db, 'char_shares', shareCode));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `char_shares/${shareCode}`);
  }
}

export async function resyncCharShareItems(
  uid: string,
  ownerName: string,
  share: CharShareCollection,
  cloudChars: SavedCharacterRecord[]
): Promise<number> {
  const matching = cloudChars.filter((c) => charMatchesCharShare(c, share));
  const wantedIds = new Set(matching.map((c) => c.id));

  const q = query(collection(db, 'char_shares', share.id, 'items'), where('shareId', '==', share.id), limit(100));
  const snap = await getDocs(q);
  const existingIds = new Set<string>();
  for (const d of snap.docs) {
    if (!wantedIds.has(d.id)) {
      await deleteCharacterMediaSubcollection({ kind: 'char_share', shareCode: share.id, uid, charId: d.id });
      await deleteDoc(doc(db, 'char_shares', share.id, 'items', d.id));
    } else {
      existingIds.add(d.id);
    }
  }
  for (const c of matching) {
    await upsertSingleCharShareItem(
      uid,
      ownerName || share.ownerName,
      share.id,
      c,
      existingIds.has(c.id) ? 'update' : 'create'
    );
  }
  return matching.length;
}

export function subscribeToCharShare(
  rawCode: string,
  onMeta: (share: CharShareCollection | null) => void,
  onItems: (items: SharedCharacterSnapshot[]) => void,
  onPresence: (presence: LivePresenceEntry[]) => void,
  onError: (msg: string) => void
): () => void {
  const shareCode = normalizeCharShareCode(rawCode);
  if (!SHARE_CODE_REGEX.test(shareCode)) {
    onError('Invalid character share code format.');
    return () => {};
  }

  let unsubItems: (() => void) | null = null;
  let unsubPresence: (() => void) | null = null;

  const unsubMeta = onSnapshot(
    doc(db, 'char_shares', shareCode),
    (snap) => {
      if (!snap.exists()) {
        onMeta(null);
        onItems([]);
        onPresence([]);
        onError('This shared character roster was not found or has been deleted.');
        if (unsubItems) {
          unsubItems();
          unsubItems = null;
        }
        if (unsubPresence) {
          unsubPresence();
          unsubPresence = null;
        }
        return;
      }
      const data = snap.data();
      const scope: CharShareScope =
        data.scope === 'single' || data.scope === 'all' ? data.scope : 'folder';
      onMeta({
        id: String(data.id || snap.id),
        ownerId: String(data.ownerId || ''),
        ownerName: String(data.ownerName || 'Player'),
        title: String(data.title || 'Shared Characters'),
        description: String(data.description || ''),
        scope,
        folder: String(data.folder || ''),
        targetCharId: String(data.targetCharId || ''),
        active: data.active !== false,
        createdAtMs: tsToMs(data.createdAt),
        updatedAtMs: tsToMs(data.updatedAt),
      });

      if (!unsubItems) {
        const itemsQ = query(
          collection(db, 'char_shares', shareCode, 'items'),
          where('shareId', '==', shareCode),
          limit(60)
        );
        unsubItems = onSnapshot(
          itemsQ,
          (itemsSnap) => {
            const list = itemsSnap.docs
              .map((d) => parseSharedCharDoc(d, 'shareId'))
              .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
            onItems(list);
          },
          (err) => {
            console.warn('Char share items snapshot error:', err);
            onItems([]);
            onError('Live character access is paused or unavailable.');
          }
        );
      }

      if (!unsubPresence) {
        const presQ = query(
          collection(db, 'char_shares', shareCode, 'presence'),
          where('shareId', '==', shareCode),
          limit(40)
        );
        unsubPresence = onSnapshot(
          presQ,
          (presSnap) => {
            onPresence(presSnap.docs.map((d) => parsePresenceDoc(d)));
          },
          () => {
            onPresence([]);
          }
        );
      }
    },
    (err) => {
      console.warn('Char share snapshot error:', err);
      onMeta(null);
      onItems([]);
      onPresence([]);
      onError('Could not open this character share code. It may be paused, deleted, or mistyped.');
    }
  );

  return () => {
    unsubMeta();
    if (unsubItems) unsubItems();
    if (unsubPresence) unsubPresence();
  };
}

export async function upsertCharSharePresence(
  shareCode: string,
  uid: string,
  displayName: string,
  charId: string,
  state: PresenceActivityState
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || auth.currentUser.emailVerified === false) return;
  if (!SHARE_CODE_REGEX.test(shareCode)) return;
  const ref = doc(db, 'char_shares', shareCode, 'presence', uid);
  try {
    await setDoc(ref, {
      id: uid,
      shareId: shareCode,
      uid,
      displayName: clampStr(displayName || 'Player', 64) || 'Player',
      charId: clampStr(charId, 64),
      state,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // non-fatal heartbeat error (e.g., share paused/deleted)
  }
}

export async function clearCharSharePresence(shareCode: string, uid: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  if (!SHARE_CODE_REGEX.test(shareCode)) return;
  try {
    await deleteDoc(doc(db, 'char_shares', shareCode, 'presence', uid));
  } catch {
    // non-fatal cleanup
  }
}

// ── REAL-TIME PARTY SYSTEM (/parties/{partyCode}) ────────────────────────────

export interface PartyCollection {
  id: string;
  ownerId: string;
  ownerName: string;
  name: string;
  campaignName?: string;
  description: string;
  partyCreditsCr: number;
  active: boolean;
  campaignActive?: boolean;
  campaignStartedAtMs?: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface PartyStashItem {
  id: string;
  partyId: string;
  addedByUid: string;
  addedByName: string;
  name: string;
  qty: number;
  unitCostCr: number;
  unitMassKg: number;
  category: string;
  notes: string;
  itemJson: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export function normalizePartyCode(raw: string): string {
  const s = (raw || '').trim();
  try {
    if (s.includes('://') || s.includes('party=')) {
      const url = new URL(s.includes('://') ? s : `https://x.local/?${s.replace(/^\?/, '')}`);
      const param = url.searchParams.get('party');
      if (param) return param.trim();
    }
  } catch {
    // ignore
  }
  return s;
}

export function buildPartyUrl(partyCode: string): string {
  if (typeof window === 'undefined') return `?party=${encodeURIComponent(partyCode)}`;
  const url = new URL(window.location.origin + window.location.pathname);
  url.searchParams.set('party', partyCode);
  return url.toString();
}

export async function listMyParties(uid: string): Promise<PartyCollection[]> {
  const path = 'parties';
  try {
    const q = query(collection(db, 'parties'), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          ownerId: String(data.ownerId || uid),
          ownerName: String(data.ownerName || 'Player'),
          name: String(data.name || 'Unnamed Party'),
          campaignName: String(data.campaignName || ''),
          description: String(data.description || ''),
          partyCreditsCr: Number(data.partyCreditsCr || 0),
          active: data.active !== false,
          campaignActive: data.campaignActive === true,
          campaignStartedAtMs: Number(data.campaignStartedAtMs || 0),
          createdAtMs: tsToMs(data.createdAt),
          updatedAtMs: tsToMs(data.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface PartyParticipant {
  id: string;
  partyId: string;
  uid: string;
  displayName: string;
  avatarData: string;
  role: 'owner' | 'member';
  joinedAtMs: number;
  updatedAtMs: number;
}

export async function upsertPartyParticipant(
  rawPartyCode: string,
  opts: { uid: string; displayName: string; avatarData?: string }
): Promise<void> {
  const partyCode = normalizePartyCode(rawPartyCode);
  if (!auth.currentUser || auth.currentUser.uid !== opts.uid || !SHARE_CODE_REGEX.test(partyCode)) {
    return;
  }
  const cleanName = clampStr(opts.displayName || 'Player', 64) || 'Player';
  const cleanAvatar = typeof opts.avatarData === 'string' ? opts.avatarData.slice(0, 220000) : '';
  const ref = doc(db, 'parties', partyCode, 'participants', opts.uid);
  const path = `parties/${partyCode}/participants/${opts.uid}`;
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        displayName: cleanName,
        avatarData: cleanAvatar,
        updatedAt: serverTimestamp(),
      });
    } else {
      const partySnap = await getDoc(doc(db, 'parties', partyCode));
      if (!partySnap.exists()) return;
      const ownerId = String(partySnap.data()?.ownerId || '');
      const role: 'owner' | 'member' = ownerId === opts.uid ? 'owner' : 'member';
      await setDoc(ref, {
        id: opts.uid,
        partyId: partyCode,
        uid: opts.uid,
        displayName: cleanName,
        avatarData: cleanAvatar,
        role,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function leavePartyParticipant(
  rawPartyCode: string,
  targetUid: string
): Promise<void> {
  const partyCode = normalizePartyCode(rawPartyCode);
  if (!auth.currentUser || !SHARE_CODE_REGEX.test(partyCode) || !ID_REGEX.test(targetUid)) return;
  const path = `parties/${partyCode}/participants/${targetUid}`;
  try {
    await deleteDoc(doc(db, 'parties', partyCode, 'participants', targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToPartyParticipants(
  rawPartyCode: string,
  onParticipants: (participants: PartyParticipant[]) => void
): () => void {
  const partyCode = normalizePartyCode(rawPartyCode);
  if (!SHARE_CODE_REGEX.test(partyCode)) {
    onParticipants([]);
    return () => {};
  }
  return onSnapshot(
    query(collection(db, 'parties', partyCode, 'participants'), where('partyId', '==', partyCode), limit(60)),
    (snap) => {
      const list: PartyParticipant[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          partyId: String(data.partyId || partyCode),
          uid: String(data.uid || d.id),
          displayName: String(data.displayName || 'Player'),
          avatarData: typeof data.avatarData === 'string' ? data.avatarData : '',
          role: data.role === 'owner' ? 'owner' : 'member',
          joinedAtMs: tsToMs(data.joinedAt),
          updatedAtMs: tsToMs(data.updatedAt),
        };
      });
      list.sort((a, b) => {
        if (a.role !== b.role) return a.role === 'owner' ? -1 : 1;
        return a.displayName.localeCompare(b.displayName);
      });
      onParticipants(list);
    },
    (err) => {
      console.warn('Party participants snapshot error:', err);
      onParticipants([]);
    }
  );
}

export async function createParty(
  uid: string,
  ownerName: string,
  opts: { name: string; campaignName?: string; description: string; initialCreditsCr?: number; ownerAvatarData?: string }
): Promise<PartyCollection> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('Sign in with Google first to create a Party.');
  }
  const partyCode = makeShareCode('PARTY');
  const cleanOwnerName = clampStr(ownerName || 'Player', 64) || 'Player';
  const cleanName = clampStr(opts.name, 100) || 'Campaign Party';
  const cleanCampaignName = clampStr(opts.campaignName || '', 100);
  const cleanDesc = clampStr(opts.description, 300);
  const cleanCredits = Math.max(
    -1_000_000_000,
    Math.min(1_000_000_000_000, Math.round(Number(opts.initialCreditsCr) || 0))
  );

  const path = `parties/${partyCode}`;
  try {
    await setDoc(doc(db, 'parties', partyCode), {
      id: partyCode,
      ownerId: uid,
      ownerName: cleanOwnerName,
      name: cleanName,
      campaignName: cleanCampaignName,
      description: cleanDesc,
      partyCreditsCr: cleanCredits,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    // Track host immediately as a party participant (no character required)
    await upsertPartyParticipant(partyCode, {
      uid,
      displayName: cleanOwnerName,
      avatarData: opts.ownerAvatarData || '',
    }).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const now = Date.now();
  return {
    id: partyCode,
    ownerId: uid,
    ownerName: cleanOwnerName,
    name: cleanName,
    campaignName: cleanCampaignName,
    description: cleanDesc,
    partyCreditsCr: cleanCredits,
    active: true,
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export async function updatePartyCredits(partyCode: string, nextCreditsCr: number): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Sign in with Google first to update Party Credits.');
  }
  const cleanCredits = Math.max(
    -1_000_000_000,
    Math.min(1_000_000_000_000, Math.round(Number(nextCreditsCr) || 0))
  );
  const path = `parties/${partyCode}`;
  try {
    await updateDoc(doc(db, 'parties', partyCode), {
      partyCreditsCr: cleanCredits,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setPartyCampaignActive(partyCode: string, active: boolean): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Sign in with Google first to start or end a Campaign Session.');
  }
  const path = `parties/${partyCode}`;
  try {
    await updateDoc(doc(db, 'parties', partyCode), {
      campaignActive: Boolean(active),
      ...(active ? { campaignStartedAtMs: Date.now() } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updatePartyMeta(
  uid: string,
  party: PartyCollection,
  patch: Partial<Pick<PartyCollection, 'name' | 'campaignName' | 'description' | 'active' | 'partyCreditsCr'>>
): Promise<PartyCollection> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('Sign in with Google first.');
  }
  if (party.ownerId !== uid) {
    throw new Error('Only the Party creator / GM can update Party or Campaign settings.');
  }
  const next: PartyCollection = {
    ...party,
    name: clampStr(patch.name ?? party.name, 100) || 'Campaign Party',
    campaignName: clampStr(patch.campaignName !== undefined ? patch.campaignName : (party.campaignName || ''), 100),
    description: clampStr(patch.description ?? party.description, 300),
    active: patch.active ?? party.active,
    partyCreditsCr: Math.max(
      -1_000_000_000,
      Math.min(1_000_000_000_000, Math.round(Number(patch.partyCreditsCr ?? party.partyCreditsCr) || 0))
    ),
    updatedAtMs: Date.now(),
  };
  const path = `parties/${party.id}`;
  try {
    await updateDoc(doc(db, 'parties', party.id), {
      ownerName: next.ownerName,
      name: next.name,
      campaignName: next.campaignName ?? '',
      description: next.description,
      partyCreditsCr: next.partyCreditsCr,
      active: next.active,
      updatedAt: serverTimestamp(),
    });
    return next;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteParty(uid: string, partyCode: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('Sign in with Google first to delete a Party.');
  }
  const wipeSubcollection = async (
    subName: string,
    extraWhere?: ReturnType<typeof where>,
    maxDocs = 200
  ): Promise<void> => {
    try {
      const constraints = extraWhere
        ? [where('partyId', '==', partyCode), extraWhere, limit(maxDocs)]
        : [where('partyId', '==', partyCode), limit(maxDocs)];
      const snap = await getDocs(query(collection(db, 'parties', partyCode, subName), ...constraints));
      for (const d of snap.docs) {
        await deleteDoc(doc(db, 'parties', partyCode, subName, d.id)).catch(() => {});
      }
    } catch {
      // Non-fatal: continue tearing down remaining subcollections and parent doc
    }
  };

  try {
    // 1. Delete nested media under members, then members themselves
    try {
      const membersSnap = await getDocs(
        query(collection(db, 'parties', partyCode, 'members'), where('partyId', '==', partyCode), limit(60))
      );
      for (const d of membersSnap.docs) {
        await deleteCharacterMediaSubcollection({ kind: 'party_member', partyCode, uid, charId: d.id }).catch(() => {});
        await deleteDoc(doc(db, 'parties', partyCode, 'members', d.id)).catch(() => {});
      }
    } catch {
      // ignore and continue
    }

    // 2. Delete nested live_map cursors, then live_maps
    try {
      const liveMapsSnap = await getDocs(
        query(collection(db, 'parties', partyCode, 'live_maps'), where('partyId', '==', partyCode), limit(40))
      );
      for (const d of liveMapsSnap.docs) {
        try {
          const cursorsSnap = await getDocs(
            query(
              collection(db, 'parties', partyCode, 'live_maps', d.id, 'cursors'),
              where('partyId', '==', partyCode),
              where('mapId', '==', d.id),
              limit(60)
            )
          );
          for (const c of cursorsSnap.docs) {
            await deleteDoc(doc(db, 'parties', partyCode, 'live_maps', d.id, 'cursors', c.id)).catch(() => {});
          }
        } catch {
          // ignore
        }
        await deleteDoc(doc(db, 'parties', partyCode, 'live_maps', d.id)).catch(() => {});
      }
    } catch {
      // ignore and continue
    }

    // 3. Wipe every remaining party subcollection BEFORE removing the parent party doc
    await wipeSubcollection('participants', undefined, 80);
    await wipeSubcollection('stash', undefined, 200);
    await wipeSubcollection('presence', undefined, 80);
    await wipeSubcollection('carries', undefined, 150);
    await wipeSubcollection('split_purchases', undefined, 150);
    await wipeSubcollection('vehicles', undefined, 100);
    await wipeSubcollection('chat', undefined, 300);
    await wipeSubcollection('notes', where('visibility', '==', 'party'), 150);
    await wipeSubcollection('notes', where('authorUid', '==', uid), 150);
    await wipeSubcollection('action_requests', undefined, 150);
    await wipeSubcollection('skill_trees', undefined, 60);
    await wipeSubcollection('cultural_limits', undefined, 60);
    await wipeSubcollection('duty_packages', undefined, 60);
    await wipeSubcollection('activity_logs', undefined, 300);
    await wipeSubcollection('handouts', where('visibility', '==', 'party'), 150);
    await wipeSubcollection('handouts', where('authorUid', '==', uid), 150);
    await wipeSubcollection('shared_items', undefined, 200);

    // 4. Delete known combat_state singleton docs explicitly
    await deleteDoc(doc(db, 'parties', partyCode, 'combat_state', 'current')).catch(() => {});
    await deleteDoc(doc(db, 'parties', partyCode, 'combat_state', 'gm_private')).catch(() => {});

    // 5. Delete parent party doc LAST (subcollection rules read getParty(partyCode).ownerId)
    await deleteDoc(doc(db, 'parties', partyCode));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `parties/${partyCode}`);
  }
}

export async function linkCharacterToParty(
  uid: string,
  ownerName: string,
  partyCode: string,
  rec: SavedCharacterRecord
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('Sign in with Google first to link a character to a Party.');
  }
  const safeCharId = ID_REGEX.test(rec.id) ? rec.id.slice(0, 64) : makeSafeId('chr');
  const hydratedPayload = await hydrateCharacterPayloadMedia(
    String(rec.payloadJson || '{}'),
    rec.storage === 'cloud' ? { kind: 'user', uid, charId: safeCharId } : undefined
  );
  const { mainPayloadJson, offloadedMedia, preservedMediaIds } = splitCharacterPayloadForCloud(hydratedPayload);
  if (utf8ByteLength(mainPayloadJson) > 790000) {
    throw new Error('Character dossier exceeds 790 KB cloud limit even after offloading photos.');
  }
  const ref = doc(db, 'parties', partyCode, 'members', safeCharId);
  const path = `parties/${partyCode}/members/${safeCharId}`;
  const cleanOwnerName = clampStr(ownerName || 'Player', 64) || 'Player';
  const cleanName = clampStr(rec.name, MAX_NAME) || 'Unnamed Operative';
  const cleanOcc = clampStr(rec.occupation, 80);
  const cleanAge = Math.max(0, Math.min(1000000000, Math.round(Number.isFinite(rec.age) ? rec.age : 20)));
  const cleanFolder = sanitizeCharFolder(rec.folder);
  const cleanPrivacy = sanitizePresencePrivacy(rec.presencePrivacy);

  const partyScope: CloudMediaScope = { kind: 'party_member', partyCode, uid, charId: safeCharId };
  const memberSig = computeDocSnapshotSig([
    cleanOwnerName,
    cleanName,
    cleanOcc,
    cleanAge,
    cleanFolder,
    cleanPrivacy,
    mainPayloadJson,
  ]);
  const cachedMember = lastPartyMemberSigCache.get(path);
  if (cachedMember && cachedMember.sig === memberSig) {
    await syncCharacterMediaSubcollection(partyScope, offloadedMedia, cachedMember.hadOffloaded, preservedMediaIds);
    return;
  }

  try {
    const updateBody = {
      ownerName: cleanOwnerName,
      name: cleanName,
      occupation: cleanOcc,
      age: cleanAge,
      folder: cleanFolder,
      presencePrivacy: cleanPrivacy,
      payloadJson: mainPayloadJson,
      updatedAt: serverTimestamp(),
    };
    let hadPriorOffloadedMedia = Boolean(cachedMember?.hadOffloaded);
    if (cachedMember) {
      try {
        await withFirestoreTimeout(updateDoc(ref, updateBody), 20_000, 'updating party character');
      } catch (updateErr) {
        const msg = updateErr instanceof Error ? updateErr.message.toLowerCase() : String(updateErr).toLowerCase();
        if (msg.includes('not-found') || msg.includes('no document to update')) {
          hadPriorOffloadedMedia = false;
          await withFirestoreTimeout(
            setDoc(ref, { id: safeCharId, partyId: partyCode, ownerId: uid, ...updateBody, createdAt: serverTimestamp() }),
            20_000,
            'linking party character'
          );
        } else {
          throw updateErr;
        }
      }
    } else {
      const snap = await withFirestoreTimeout(getDoc(ref), 15_000, 'checking party character');
      hadPriorOffloadedMedia = snap.exists() && String(snap.data()?.payloadJson || '').includes(CLOUD_MEDIA_PREFIX);
      if (snap.exists()) {
        await withFirestoreTimeout(updateDoc(ref, updateBody), 20_000, 'updating party character');
      } else {
        await withFirestoreTimeout(
          setDoc(ref, { id: safeCharId, partyId: partyCode, ownerId: uid, ...updateBody, createdAt: serverTimestamp() }),
          20_000,
          'linking party character'
        );
      }
    }
    await syncCharacterMediaSubcollection(partyScope, offloadedMedia, hadPriorOffloadedMedia, preservedMediaIds);
    lastPartyMemberSigCache.set(path, {
      sig: memberSig,
      hadOffloaded: offloadedMedia.length > 0 || preservedMediaIds.length > 0,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function unlinkCharacterFromParty(partyCode: string, charId: string): Promise<void> {
  const path = `parties/${partyCode}/members/${charId}`;
  lastPartyMemberSigCache.delete(path);
  try {
    await deleteCharacterMediaSubcollection({
      kind: 'party_member',
      partyCode,
      uid: auth.currentUser?.uid || '',
      charId,
    });
    await deleteDoc(doc(db, 'parties', partyCode, 'members', charId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addPartyStashItem(
  uid: string,
  displayName: string,
  partyCode: string,
  opts: {
    name: string;
    qty: number;
    unitCostCr: number;
    unitMassKg: number;
    category: string;
    notes: string;
    itemJson: string;
  }
): Promise<string> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('Sign in with Google first to add items to the Party Stash.');
  }
  const itemId = makeSafeId('st');
  const path = `parties/${partyCode}/stash/${itemId}`;
  const cleanItemJson = String(opts.itemJson || '{}');
  if (cleanItemJson.length > 158000) {
    throw new Error('Item payload exceeds 158 KB stash limit. Try removing its thumbnail image first.');
  }
  try {
    await setDoc(doc(db, 'parties', partyCode, 'stash', itemId), {
      id: itemId,
      partyId: partyCode,
      addedByUid: uid,
      addedByName: clampStr(displayName || 'Player', 64) || 'Player',
      name: clampStr(opts.name, MAX_NAME) || 'Unnamed Item',
      qty: Math.max(1, Math.min(100000, Math.round(Number(opts.qty) || 1))),
      unitCostCr: Math.max(0, Math.min(10_000_000_000, Number(opts.unitCostCr) || 0)),
      unitMassKg: Math.max(0, Math.min(10_000_000, Number(opts.unitMassKg) || 0)),
      category: clampStr(opts.category || 'gear', 32) || 'gear',
      notes: clampStr(opts.notes || '', MAX_NOTES),
      itemJson: cleanItemJson,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return itemId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePartyStashItem(
  partyCode: string,
  itemId: string,
  patch: {
    name?: string;
    qty?: number;
    unitCostCr?: number;
    unitMassKg?: number;
    category?: string;
    notes?: string;
    itemJson?: string;
  }
): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Sign in with Google first to update Party Stash items.');
  }
  const path = `parties/${partyCode}/stash/${itemId}`;
  const updateData: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.name !== undefined) {
    updateData.name = clampStr(patch.name, MAX_NAME) || 'Unnamed Item';
  }
  if (patch.qty !== undefined) {
    updateData.qty = Math.max(1, Math.min(100000, Math.round(Number(patch.qty) || 1)));
  }
  if (patch.unitCostCr !== undefined) {
    updateData.unitCostCr = Math.max(0, Math.min(10_000_000_000, Number(patch.unitCostCr) || 0));
  }
  if (patch.unitMassKg !== undefined) {
    updateData.unitMassKg = Math.max(0, Math.min(10_000_000, Number(patch.unitMassKg) || 0));
  }
  if (patch.category !== undefined) {
    updateData.category = clampStr(patch.category || 'gear', 32) || 'gear';
  }
  if (patch.notes !== undefined) {
    updateData.notes = clampStr(patch.notes || '', MAX_NOTES);
  }
  if (patch.itemJson !== undefined) {
    const cleanItemJson = String(patch.itemJson || '{}');
    if (cleanItemJson.length > 158000) {
      throw new Error('Item payload exceeds 158 KB stash limit.');
    }
    updateData.itemJson = cleanItemJson;
  }
  try {
    await updateDoc(doc(db, 'parties', partyCode, 'stash', itemId), updateData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function claimPartyStashItem(
  partyCode: string,
  item: PartyStashItem,
  claimQty = 1
): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Sign in with Google first to claim items from the Party Stash.');
  }
  const path = `parties/${partyCode}/stash/${item.id}`;
  const remaining = Math.round(item.qty) - Math.max(1, Math.round(claimQty));
  try {
    const ref = doc(db, 'parties', partyCode, 'stash', item.id);
    if (remaining <= 0) {
      await deleteDoc(ref);
    } else {
      await updateDoc(ref, {
        qty: remaining,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, remaining <= 0 ? OperationType.DELETE : OperationType.UPDATE, path);
  }
}

export async function deletePartyStashItem(partyCode: string, itemId: string): Promise<void> {
  const path = `parties/${partyCode}/stash/${itemId}`;
  try {
    await deleteDoc(doc(db, 'parties', partyCode, 'stash', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToParty(
  rawCode: string,
  onMeta: (party: PartyCollection | null) => void,
  onMembers: (members: SharedCharacterSnapshot[]) => void,
  onStash: (stash: PartyStashItem[]) => void,
  onPresence: (presence: LivePresenceEntry[]) => void,
  onError: (msg: string) => void
): () => void {
  const partyCode = normalizePartyCode(rawCode);
  if (!SHARE_CODE_REGEX.test(partyCode)) {
    onError('Invalid Party code format.');
    return () => {};
  }

  let unsubMembers: (() => void) | null = null;
  let unsubStash: (() => void) | null = null;
  let unsubPresence: (() => void) | null = null;

  const cleanupSubs = () => {
    if (unsubMembers) {
      unsubMembers();
      unsubMembers = null;
    }
    if (unsubStash) {
      unsubStash();
      unsubStash = null;
    }
    if (unsubPresence) {
      unsubPresence();
      unsubPresence = null;
    }
  };

  const unsubMeta = onSnapshot(
    doc(db, 'parties', partyCode),
    (snap) => {
      if (!snap.exists()) {
        onMeta(null);
        onMembers([]);
        onStash([]);
        onPresence([]);
        onError('This Party was not found or has been deleted.');
        cleanupSubs();
        return;
      }
      const data = snap.data();
      onMeta({
        id: String(data.id || snap.id),
        ownerId: String(data.ownerId || ''),
        ownerName: String(data.ownerName || 'Player'),
        name: String(data.name || 'Campaign Party'),
        campaignName: String(data.campaignName || ''),
        description: String(data.description || ''),
        partyCreditsCr: Number(data.partyCreditsCr || 0),
        active: data.active !== false,
        campaignActive: data.campaignActive === true,
        campaignStartedAtMs: Number(data.campaignStartedAtMs || 0),
        createdAtMs: tsToMs(data.createdAt),
        updatedAtMs: tsToMs(data.updatedAt),
      });

      if (!unsubMembers) {
        unsubMembers = onSnapshot(
          query(collection(db, 'parties', partyCode, 'members'), where('partyId', '==', partyCode), limit(40)),
          (mSnap) => {
            onMembers(
              mSnap.docs
                .map((d) => parseSharedCharDoc(d, 'partyId'))
                .sort((a, b) => a.name.localeCompare(b.name))
            );
          },
          (err) => {
            console.warn('Party members snapshot error:', err);
            onMembers([]);
          }
        );
      }

      if (!unsubStash) {
        unsubStash = onSnapshot(
          query(collection(db, 'parties', partyCode, 'stash'), where('partyId', '==', partyCode), limit(100)),
          (sSnap) => {
            onStash(
              sSnap.docs
                .map((d) => {
                  const sd = d.data();
                  return {
                    id: String(sd.id || d.id),
                    partyId: String(sd.partyId || partyCode),
                    addedByUid: String(sd.addedByUid || ''),
                    addedByName: String(sd.addedByName || 'Player'),
                    name: String(sd.name || 'Item'),
                    qty: Number(sd.qty || 1),
                    unitCostCr: Number(sd.unitCostCr || 0),
                    unitMassKg: Number(sd.unitMassKg || 0),
                    category: String(sd.category || 'gear'),
                    notes: String(sd.notes || ''),
                    itemJson: String(sd.itemJson || '{}'),
                    createdAtMs: tsToMs(sd.createdAt),
                    updatedAtMs: tsToMs(sd.updatedAt),
                  };
                })
                .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
            );
          },
          (err) => {
            console.warn('Party stash snapshot error:', err);
            onStash([]);
          }
        );
      }

      if (!unsubPresence) {
        unsubPresence = onSnapshot(
          query(collection(db, 'parties', partyCode, 'presence'), where('partyId', '==', partyCode), limit(40)),
          (pSnap) => {
            onPresence(pSnap.docs.map((d) => parsePresenceDoc(d)));
          },
          () => {
            onPresence([]);
          }
        );
      }
    },
    (err) => {
      console.warn('Party snapshot error:', err);
      onMeta(null);
      onMembers([]);
      onStash([]);
      onPresence([]);
      onError('Could not open this Party code. It may be paused, deleted, or mistyped.');
    }
  );

  return () => {
    unsubMeta();
    cleanupSubs();
  };
}

export async function upsertPartyPresence(
  partyCode: string,
  uid: string,
  displayName: string,
  charId: string,
  state: PresenceActivityState
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || auth.currentUser.emailVerified === false) return;
  if (!SHARE_CODE_REGEX.test(partyCode)) return;
  try {
    await setDoc(doc(db, 'parties', partyCode, 'presence', uid), {
      id: uid,
      partyId: partyCode,
      uid,
      displayName: clampStr(displayName || 'Player', 64) || 'Player',
      charId: clampStr(charId, 64),
      state,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // non-fatal heartbeat error
  }
}

export async function clearPartyPresence(partyCode: string, uid: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  if (!SHARE_CODE_REGEX.test(partyCode)) return;
  try {
    await deleteDoc(doc(db, 'parties', partyCode, 'presence', uid));
  } catch {
    // non-fatal cleanup
  }
}

/**
 * Automatically mirror an updated Cloud character snapshot to all matching active character shares
 * owned by the user AND every joined/owned Party that currently contains this character.
 */
export async function syncCharacterToMySharesAndParties(
  uid: string,
  ownerName: string,
  rec: SavedCharacterRecord,
  myCharShares: CharShareCollection[],
  partyCodes: string[]
): Promise<{ sharesUpdated: number; partiesUpdated: number }> {
  if (rec.storage !== 'cloud') return { sharesUpdated: 0, partiesUpdated: 0 };
  let sharesUpdated = 0;
  let partiesUpdated = 0;

  for (const share of myCharShares) {
    if (share.ownerId !== uid) continue;
    const itemRef = doc(db, 'char_shares', share.id, 'items', rec.id);
    if (charMatchesCharShare(rec, share)) {
      try {
        await upsertSingleCharShareItem(uid, ownerName || share.ownerName, share.id, rec, 'auto');
        sharesUpdated += 1;
      } catch (err) {
        console.warn('Live char share sync warning:', err);
      }
    } else {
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

  const uniqueParties = Array.from(new Set(partyCodes.filter((c) => SHARE_CODE_REGEX.test(c))));
  for (const pCode of uniqueParties) {
    try {
      const memRef = doc(db, 'parties', pCode, 'members', rec.id);
      const snap = await getDoc(memRef);
      if (snap.exists() && snap.data()?.ownerId === uid) {
        await linkCharacterToParty(uid, ownerName, pCode, rec);
        partiesUpdated += 1;
      }
    } catch {
      // non-fatal party sync warning
    }
  }

  return { sharesUpdated, partiesUpdated };
}

export async function findPartiesContainingCharacter(
  partyCodes: string[],
  charId: string
): Promise<string[]> {
  if (!ID_REGEX.test(charId)) return [];
  const uniqueCodes = Array.from(
    new Set(partyCodes.map((c) => normalizePartyCode(c)).filter((c) => SHARE_CODE_REGEX.test(c)))
  );
  if (uniqueCodes.length === 0) return [];
  const checks = await Promise.all(
    uniqueCodes.map(async (code) => {
      try {
        const snap = await getDoc(doc(db, 'parties', code, 'members', charId));
        return snap.exists() ? code : null;
      } catch {
        return null;
      }
    })
  );
  return checks.filter((c): c is string => Boolean(c));
}

export async function removeCharacterFromMySharesAndParties(
  uid: string,
  charId: string,
  myCharShares: CharShareCollection[],
  partyCodes: string[]
): Promise<{ deletedShareIds: string[]; unlinkedParties: string[] }> {
  const deletedShareIds: string[] = [];
  const unlinkedParties: string[] = [];
  if (!ID_REGEX.test(charId)) return { deletedShareIds, unlinkedParties };

  for (const share of myCharShares) {
    if (share.ownerId !== uid) continue;
    try {
      // Single-character shares must stop sharing completely when that character is deleted
      if (share.scope === 'single' && share.targetCharId === charId) {
        await deleteCharShare(uid, share.id);
        deletedShareIds.push(share.id);
        continue;
      }
      const ref = doc(db, 'char_shares', share.id, 'items', charId);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        lastShareItemSigCache.delete(`char_shares/${share.id}/items/${charId}`);
        await deleteCharacterMediaSubcollection({
          kind: 'char_share',
          shareCode: share.id,
          uid,
          charId,
        }).catch(() => {});
        await deleteDoc(ref);
      }
      await deleteDoc(doc(db, 'char_shares', share.id, 'presence', `${uid}_${charId}`)).catch(() => {});
    } catch {
      // ignore
    }
  }

  const uniqueParties = Array.from(new Set(partyCodes.filter((c) => SHARE_CODE_REGEX.test(c))));
  for (const pCode of uniqueParties) {
    try {
      const ref = doc(db, 'parties', pCode, 'members', charId);
      const snap = await getDoc(ref);
      if (snap.exists() && snap.data()?.ownerId === uid) {
        lastPartyMemberSigCache.delete(`parties/${pCode}/members/${charId}`);
        await deleteCharacterMediaSubcollection({
          kind: 'party_member',
          partyCode: pCode,
          uid,
          charId,
        }).catch(() => {});
        await deleteDoc(ref);
        unlinkedParties.push(pCode);
      }
      await deleteDoc(doc(db, 'parties', pCode, 'presence', `${uid}_${charId}`)).catch(() => {});
      // Also clean up any party carry records referencing the deleted character
      try {
        const carriesQ = query(
          collection(db, 'parties', pCode, 'carries'),
          where('partyId', '==', pCode),
          limit(60)
        );
        const carriesSnap = await getDocs(carriesQ);
        for (const cDoc of carriesSnap.docs) {
          const cd = cDoc.data();
          if (
            (cd.carrierCharId === charId && cd.carrierUid === uid) ||
            (cd.targetCharId === charId && cd.targetUid === uid)
          ) {
            await deleteDoc(doc(db, 'parties', pCode, 'carries', cDoc.id)).catch(() => {});
          }
        }
      } catch {
        // non-fatal carry cleanup
      }
    } catch {
      // ignore
    }
  }

  return { deletedShareIds, unlinkedParties };
}

/**
 * Subscribe in real time to a single shared character (from a Character Share or Party)
 * plus its parent collection's live presence entries, used for live read-only Character Workspace Tabs.
 */
export function subscribeToSingleSharedCharacter(
  sourceType: 'char_share' | 'party',
  rawCode: string,
  charId: string,
  onUpdate: (snap: SharedCharacterSnapshot | null) => void,
  onPresence: (entries: LivePresenceEntry[]) => void,
  onError?: (msg: string) => void
): () => void {
  const code = sourceType === 'party' ? normalizePartyCode(rawCode) : normalizeCharShareCode(rawCode);
  if (!SHARE_CODE_REGEX.test(code) || !ID_REGEX.test(charId)) {
    onError?.('Invalid shared character reference.');
    return () => {};
  }

  const rootCol = sourceType === 'party' ? 'parties' : 'char_shares';
  const itemCol = sourceType === 'party' ? 'members' : 'items';
  const parentField = sourceType === 'party' ? 'partyId' : 'shareId';

  const unsubItem = onSnapshot(
    doc(db, rootCol, code, itemCol, charId),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(parseSharedCharDoc(snap, parentField));
    },
    (err) => {
      console.warn('Single shared character snapshot error:', err);
      onError?.('Live character connection paused or access revoked.');
    }
  );

  const unsubPresence = onSnapshot(
    query(collection(db, rootCol, code, 'presence'), where(parentField, '==', code), limit(40)),
    (pSnap) => {
      onPresence(pSnap.docs.map((d) => parsePresenceDoc(d)));
    },
    () => {
      onPresence([]);
    }
  );

  return () => {
    unsubItem();
    unsubPresence();
  };
}

// ── PARTY CARRY & BORROW SYSTEM (/parties/{partyCode}/carries/{carryId}) ─────

export interface PartyCarryRecord {
  id: string;
  partyId: string;
  carrierUid: string;
  carrierName: string;
  carrierCharId: string;
  carrierCharName: string;
  targetUid: string;
  targetCharId: string;
  targetCharName: string;
  carryBody: boolean;
  bodyMassKg: number;
  itemIds: string[];
  itemsJson: string;
  totalCarriedMassKg: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export function makePartyCarryId(carrierCharId: string, targetCharId: string): string {
  const a = carrierCharId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 56);
  const b = targetCharId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 56);
  return `${a}__${b}`;
}

export async function updatePartyMemberCarryPolicy(
  partyCode: string,
  charId: string,
  opts: {
    allowCarry?: boolean;
    carryPolicy?: InteractionPolicy;
    medicalPolicy?: InteractionPolicy;
    blockedCarrierUids?: string[];
    blockedActionUids?: string[];
  }
): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Sign in with Google first to update interaction permissions.');
  }
  const cleanBlocked = Array.from(
    new Set(
      [...(opts.blockedActionUids || []), ...(opts.blockedCarrierUids || [])].filter(
        (u) => typeof u === 'string' && ID_REGEX.test(u)
      )
    )
  ).slice(0, 30);
  const carryPolicy: InteractionPolicy =
    opts.carryPolicy ?? (opts.allowCarry === false ? 'deny' : 'allow');
  const medicalPolicy: InteractionPolicy = opts.medicalPolicy ?? 'allow';
  const path = `parties/${partyCode}/members/${charId}`;
  try {
    await updateDoc(doc(db, 'parties', partyCode, 'members', charId), {
      allowCarry: carryPolicy === 'allow',
      carryPolicy,
      medicalPolicy,
      blockedCarrierUids: cleanBlocked,
      blockedActionUids: cleanBlocked,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function upsertPartyCarry(
  partyCode: string,
  opts: {
    carrierUid: string;
    carrierName: string;
    carrierCharId: string;
    carrierCharName: string;
    targetUid: string;
    targetCharId: string;
    targetCharName: string;
    carryBody: boolean;
    bodyMassKg: number;
    itemIds: string[];
    itemsJson: string;
    totalCarriedMassKg: number;
  }
): Promise<void> {
  if (
    !auth.currentUser ||
    (auth.currentUser.uid !== opts.carrierUid && auth.currentUser.uid !== opts.targetUid)
  ) {
    throw new Error('Sign in with Google first to carry teammates or approve a carry.');
  }
  const carryId = makePartyCarryId(opts.carrierCharId, opts.targetCharId);
  const ref = doc(db, 'parties', partyCode, 'carries', carryId);
  const path = `parties/${partyCode}/carries/${carryId}`;
  const cleanItemIds = Array.from(new Set(opts.itemIds.filter((s) => typeof s === 'string' && s.length > 0))).slice(0, 60);
  const cleanItemsJson = String(opts.itemsJson || '[]');
  if (cleanItemsJson.length > 295000) {
    throw new Error('Carried items snapshot exceeds 295 KB limit.');
  }

  // If carrying neither body nor any item, remove the carry record cleanly
  if (!opts.carryBody && cleanItemIds.length === 0) {
    try {
      await deleteDoc(ref);
    } catch {
      // ignore if already deleted
    }
    return;
  }

  const bodyKg = opts.carryBody ? Math.max(0, Math.min(100000, Number(opts.bodyMassKg) || 0)) : 0;
  const totalKg = Math.max(0, Math.min(1000000, Math.round((Number(opts.totalCarriedMassKg) || 0) * 100) / 100));
  const cleanCarrierName = clampStr(opts.carrierName || 'Player', 64) || 'Player';
  const cleanCarrierCharName = clampStr(opts.carrierCharName || 'Operative', MAX_NAME) || 'Operative';
  const cleanTargetCharName = clampStr(opts.targetCharName || 'Teammate', MAX_NAME) || 'Teammate';

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        carrierName: cleanCarrierName,
        carrierCharName: cleanCarrierCharName,
        targetCharName: cleanTargetCharName,
        carryBody: Boolean(opts.carryBody),
        bodyMassKg: bodyKg,
        itemIds: cleanItemIds,
        itemsJson: cleanItemsJson,
        totalCarriedMassKg: totalKg,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: carryId,
        partyId: partyCode,
        carrierUid: opts.carrierUid,
        carrierName: cleanCarrierName,
        carrierCharId: opts.carrierCharId,
        carrierCharName: cleanCarrierCharName,
        targetUid: opts.targetUid,
        targetCharId: opts.targetCharId,
        targetCharName: cleanTargetCharName,
        carryBody: Boolean(opts.carryBody),
        bodyMassKg: bodyKg,
        itemIds: cleanItemIds,
        itemsJson: cleanItemsJson,
        totalCarriedMassKg: totalKg,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePartyCarry(partyCode: string, carryId: string): Promise<void> {
  if (!auth.currentUser) return;
  const path = `parties/${partyCode}/carries/${carryId}`;
  try {
    await deleteDoc(doc(db, 'parties', partyCode, 'carries', carryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToPartyCarries(
  rawCode: string,
  onCarries: (carries: PartyCarryRecord[]) => void
): () => void {
  const partyCode = normalizePartyCode(rawCode);
  if (!SHARE_CODE_REGEX.test(partyCode)) {
    onCarries([]);
    return () => {};
  }
  const q = query(
    collection(db, 'parties', partyCode, 'carries'),
    where('partyId', '==', partyCode),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: PartyCarryRecord[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            partyId: String(data.partyId || partyCode),
            carrierUid: String(data.carrierUid || ''),
            carrierName: String(data.carrierName || 'Player'),
            carrierCharId: String(data.carrierCharId || ''),
            carrierCharName: String(data.carrierCharName || 'Operative'),
            targetUid: String(data.targetUid || ''),
            targetCharId: String(data.targetCharId || ''),
            targetCharName: String(data.targetCharName || 'Teammate'),
            carryBody: Boolean(data.carryBody),
            bodyMassKg: Number(data.bodyMassKg || 0),
            itemIds: Array.isArray(data.itemIds)
              ? data.itemIds.filter((s): s is string => typeof s === 'string')
              : [],
            itemsJson: String(data.itemsJson || '[]'),
            totalCarriedMassKg: Number(data.totalCarriedMassKg || 0),
            createdAtMs: tsToMs(data.createdAt),
            updatedAtMs: tsToMs(data.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onCarries(list);
    },
    (err) => {
      console.warn('Party carries snapshot error:', err);
      onCarries([]);
    }
  );
}

/** Delete all carry records involving this user/character in a party (called when leaving or unlinking) */
export async function cleanupPartyCarriesForUser(
  partyCode: string,
  uid: string,
  onlyCharId?: string
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  if (!SHARE_CODE_REGEX.test(partyCode)) return;
  try {
    const snap = await getDocs(
      query(collection(db, 'parties', partyCode, 'carries'), where('partyId', '==', partyCode), limit(80))
    );
    for (const d of snap.docs) {
      const data = d.data();
      const matchesUser = data.carrierUid === uid || data.targetUid === uid;
      const matchesChar =
        !onlyCharId || data.carrierCharId === onlyCharId || data.targetCharId === onlyCharId;
      if (matchesUser && matchesChar) {
        await deleteDoc(doc(db, 'parties', partyCode, 'carries', d.id)).catch(() => {});
      }
    }
  } catch {
    // non-fatal cleanup
  }
}

// ── PARTY SPLIT-COST PURCHASES (/parties/{partyCode}/split_purchases/{id}) ───

export type SplitFundingSource = 'bank' | 'goods' | 'loan' | 'income' | 'party_credits' | 'st_wallet';

export interface SplitContribution {
  uid: string;
  charId: string;
  charName: string;
  source: SplitFundingSource;
  amountCr: number;
  applied: boolean;
}

export type SplitDeliveryTarget = 'stash' | 'member' | 'vehicle';

export interface PartySplitPurchase {
  id: string;
  partyId: string;
  createdByUid: string;
  createdByName: string;
  itemName: string;
  totalCostCr: number;
  unitMassKg: number;
  category: string;
  notes: string;
  itemJson: string;
  deliveryTarget: SplitDeliveryTarget;
  recipientCharId: string;
  recipientCharName: string;
  contributionsJson: string;
  status: 'open' | 'purchased' | 'settled';
  createdAtMs: number;
  updatedAtMs: number;
}

export async function createPartySplitPurchase(
  uid: string,
  displayName: string,
  partyCode: string,
  opts: {
    itemName: string;
    totalCostCr: number;
    unitMassKg: number;
    category: string;
    notes: string;
    itemJson: string;
    deliveryTarget: SplitDeliveryTarget;
    recipientCharId: string;
    recipientCharName: string;
    contributions: SplitContribution[];
    status?: 'open' | 'purchased' | 'settled';
  }
): Promise<string> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('Sign in with Google first to create a split purchase.');
  }
  const purchaseId = makeSafeId('sp');
  const path = `parties/${partyCode}/split_purchases/${purchaseId}`;
  const cleanItemJson = String(opts.itemJson || '{}');
  if (cleanItemJson.length > 158000) {
    throw new Error('Item payload exceeds 158 KB limit.');
  }
  const contributionsJson = JSON.stringify(opts.contributions || []);
  const safeTarget: SplitDeliveryTarget =
    opts.deliveryTarget === 'member'
      ? 'member'
      : opts.deliveryTarget === 'vehicle'
        ? 'vehicle'
        : 'stash';
  const safeStatus: 'open' | 'purchased' | 'settled' =
    opts.status === 'settled'
      ? 'settled'
      : opts.status === 'purchased'
        ? 'purchased'
        : 'open';
  try {
    await setDoc(doc(db, 'parties', partyCode, 'split_purchases', purchaseId), {
      id: purchaseId,
      partyId: partyCode,
      createdByUid: uid,
      createdByName: clampStr(displayName || 'Player', 64) || 'Player',
      itemName: clampStr(opts.itemName, MAX_NAME) || 'Shared Purchase',
      totalCostCr: Math.max(0, Math.min(100_000_000_000, Math.round(Number(opts.totalCostCr) || 0))),
      unitMassKg: Math.max(0, Math.min(10_000_000, Number(opts.unitMassKg) || 0)),
      category: clampStr(opts.category || 'gear', 32) || 'gear',
      notes: clampStr(opts.notes || '', MAX_NOTES),
      itemJson: cleanItemJson,
      deliveryTarget: safeTarget,
      recipientCharId: clampStr(opts.recipientCharId || '', 64),
      recipientCharName: clampStr(opts.recipientCharName || '', MAX_NAME),
      contributionsJson,
      status: safeStatus,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return purchaseId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePartySplitPurchase(
  partyCode: string,
  purchaseId: string,
  patch: {
    totalCostCr?: number;
    contributions?: SplitContribution[];
    status?: 'open' | 'purchased' | 'settled';
    deliveryTarget?: SplitDeliveryTarget;
    recipientCharId?: string;
    recipientCharName?: string;
  }
): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Sign in with Google first.');
  }
  const path = `parties/${partyCode}/split_purchases/${purchaseId}`;
  const updateData: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.totalCostCr !== undefined) {
    updateData.totalCostCr = Math.max(0, Math.min(100_000_000_000, Math.round(Number(patch.totalCostCr) || 0)));
  }
  if (patch.contributions !== undefined) {
    updateData.contributionsJson = JSON.stringify(patch.contributions);
  }
  if (patch.status !== undefined) {
    updateData.status = patch.status;
  }
  if (patch.deliveryTarget !== undefined) {
    updateData.deliveryTarget = patch.deliveryTarget;
  }
  if (patch.recipientCharId !== undefined) {
    updateData.recipientCharId = clampStr(patch.recipientCharId, 64);
  }
  if (patch.recipientCharName !== undefined) {
    updateData.recipientCharName = clampStr(patch.recipientCharName, MAX_NAME);
  }
  try {
    await updateDoc(doc(db, 'parties', partyCode, 'split_purchases', purchaseId), updateData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePartySplitPurchase(partyCode: string, purchaseId: string): Promise<void> {
  if (!auth.currentUser) return;
  const path = `parties/${partyCode}/split_purchases/${purchaseId}`;
  try {
    await deleteDoc(doc(db, 'parties', partyCode, 'split_purchases', purchaseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToPartySplitPurchases(
  rawCode: string,
  onPurchases: (list: PartySplitPurchase[]) => void
): () => void {
  const partyCode = normalizePartyCode(rawCode);
  if (!SHARE_CODE_REGEX.test(partyCode)) {
    onPurchases([]);
    return () => {};
  }
  const q = query(
    collection(db, 'parties', partyCode, 'split_purchases'),
    where('partyId', '==', partyCode),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: PartySplitPurchase[] = snap.docs
        .map((d) => {
          const data = d.data();
          const st: 'open' | 'purchased' | 'settled' =
            data.status === 'settled'
              ? 'settled'
              : data.status === 'purchased'
                ? 'purchased'
                : 'open';
          const dt: SplitDeliveryTarget =
            data.deliveryTarget === 'member'
              ? 'member'
              : data.deliveryTarget === 'vehicle'
                ? 'vehicle'
                : 'stash';
          return {
            id: String(data.id || d.id),
            partyId: String(data.partyId || partyCode),
            createdByUid: String(data.createdByUid || ''),
            createdByName: String(data.createdByName || 'Player'),
            itemName: String(data.itemName || 'Item'),
            totalCostCr: Number(data.totalCostCr || 0),
            unitMassKg: Number(data.unitMassKg || 0),
            category: String(data.category || 'gear'),
            notes: String(data.notes || ''),
            itemJson: String(data.itemJson || '{}'),
            deliveryTarget: dt,
            recipientCharId: String(data.recipientCharId || ''),
            recipientCharName: String(data.recipientCharName || ''),
            contributionsJson: String(data.contributionsJson || '[]'),
            status: st,
            createdAtMs: tsToMs(data.createdAt),
            updatedAtMs: tsToMs(data.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onPurchases(list);
    },
    (err) => {
      console.warn('Party split purchases snapshot error:', err);
      onPurchases([]);
    }
  );
}

// ── PARTY GROUP VEHICLES (/parties/{partyCode}/vehicles/{vehicleId}) ─────────

export type PartyVehicleKind = 'vehicle' | 'mount' | 'drone';

export interface PartyVehicleCargoEntry {
  id: string;
  name: string;
  qty: number;
  massKg: number;
  notes?: string;
}

export interface PartyVehicleComponentDamage {
  body: number;
  controls: number;
  engine: number;
  window: number;
  fuel: number;
  cargo: number;
  accessory: number;
}

export interface PartyVehicleExtraData {
  componentDamage?: PartyVehicleComponentDamage;
  assignedDriver?: string;
  cargoManifest?: PartyVehicleCargoEntry[];
  sourceLabel?: string;
  splitPurchaseId?: string;
}

export interface PartyVehicleRecord {
  id: string;
  partyId: string;
  addedByUid: string;
  addedByName: string;
  name: string;
  kind: PartyVehicleKind;
  tl: number;
  costCr: number;
  massKg: number;
  speedSummary: string;
  armorSummary: string;
  passengers: string;
  cargoCapacityKg: number;
  fuelCurrent: number;
  fuelMax: number;
  fuelUnit: string;
  mountedWeapons: string;
  notes: string;
  sourceBuildId: string;
  vehicleJson: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export function defaultPartyVehicleComponentDamage(): PartyVehicleComponentDamage {
  return {
    body: 0,
    controls: 0,
    engine: 0,
    window: 0,
    fuel: 0,
    cargo: 0,
    accessory: 0,
  };
}

export function parsePartyVehicleExtraData(vehicleJson: string): PartyVehicleExtraData {
  try {
    const raw = JSON.parse(vehicleJson || '{}') as PartyVehicleExtraData;
    return {
      componentDamage: {
        ...defaultPartyVehicleComponentDamage(),
        ...(raw?.componentDamage || {}),
      },
      assignedDriver: typeof raw?.assignedDriver === 'string' ? raw.assignedDriver : '',
      cargoManifest: Array.isArray(raw?.cargoManifest) ? raw.cargoManifest : [],
      sourceLabel: typeof raw?.sourceLabel === 'string' ? raw.sourceLabel : '',
      splitPurchaseId: typeof raw?.splitPurchaseId === 'string' ? raw.splitPurchaseId : '',
    };
  } catch {
    return {
      componentDamage: defaultPartyVehicleComponentDamage(),
      assignedDriver: '',
      cargoManifest: [],
      sourceLabel: '',
      splitPurchaseId: '',
    };
  }
}

export async function addPartyVehicle(
  uid: string,
  displayName: string,
  partyCode: string,
  opts: {
    name: string;
    kind?: PartyVehicleKind;
    tl?: number;
    costCr?: number;
    massKg?: number;
    speedSummary?: string;
    armorSummary?: string;
    passengers?: string;
    cargoCapacityKg?: number;
    fuelCurrent?: number;
    fuelMax?: number;
    fuelUnit?: string;
    mountedWeapons?: string;
    notes?: string;
    sourceBuildId?: string;
    vehicleJson?: string;
  }
): Promise<string> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('Sign in with Google first to add a group vehicle.');
  }
  const vehicleId = makeSafeId('veh');
  const path = `parties/${partyCode}/vehicles/${vehicleId}`;
  const cleanVehicleJson = String(
    opts.vehicleJson ||
      JSON.stringify({
        componentDamage: defaultPartyVehicleComponentDamage(),
        assignedDriver: '',
        cargoManifest: [],
      })
  );
  if (cleanVehicleJson.length > 158000) {
    throw new Error('Vehicle payload exceeds 158 KB limit.');
  }
  const safeKind: PartyVehicleKind =
    opts.kind === 'mount' ? 'mount' : opts.kind === 'drone' ? 'drone' : 'vehicle';
  const safeFuelMax = Math.max(0, Math.min(10_000_000, Number(opts.fuelMax) || 0));
  const safeFuelCurrent = Math.max(
    0,
    Math.min(10_000_000, Number(opts.fuelCurrent ?? safeFuelMax) || 0)
  );
  try {
    await setDoc(doc(db, 'parties', partyCode, 'vehicles', vehicleId), {
      id: vehicleId,
      partyId: partyCode,
      addedByUid: uid,
      addedByName: clampStr(displayName || 'Player', 64) || 'Player',
      name: clampStr(opts.name, MAX_NAME) || 'Group Vehicle',
      kind: safeKind,
      tl: Math.max(0, Math.min(30, Math.round(Number(opts.tl) || 10))),
      costCr: Math.max(0, Math.min(100_000_000_000, Math.round(Number(opts.costCr) || 0))),
      massKg: Math.max(0, Math.min(100_000_000, Number(opts.massKg) || 0)),
      speedSummary: clampStr(opts.speedSummary || '', 120),
      armorSummary: clampStr(opts.armorSummary || '', 160),
      passengers: clampStr(opts.passengers || '', 120),
      cargoCapacityKg: Math.max(0, Math.min(100_000_000, Number(opts.cargoCapacityKg) || 0)),
      fuelCurrent: safeFuelCurrent,
      fuelMax: safeFuelMax,
      fuelUnit: clampStr(opts.fuelUnit || (safeKind === 'mount' ? 'rations' : safeKind === 'drone' ? 'hrs' : 'L'), 24),
      mountedWeapons: clampStr(opts.mountedWeapons || '', 300),
      notes: clampStr(opts.notes || '', 1000),
      sourceBuildId: clampStr(opts.sourceBuildId || '', 64),
      vehicleJson: cleanVehicleJson,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return vehicleId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePartyVehicle(
  partyCode: string,
  vehicleId: string,
  patch: Partial<{
    name: string;
    kind: PartyVehicleKind;
    tl: number;
    costCr: number;
    massKg: number;
    speedSummary: string;
    armorSummary: string;
    passengers: string;
    cargoCapacityKg: number;
    fuelCurrent: number;
    fuelMax: number;
    fuelUnit: string;
    mountedWeapons: string;
    notes: string;
    sourceBuildId: string;
    vehicleJson: string;
  }>
): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Sign in with Google first to update a group vehicle.');
  }
  const path = `parties/${partyCode}/vehicles/${vehicleId}`;
  const updateData: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.name !== undefined) updateData.name = clampStr(patch.name, MAX_NAME) || 'Group Vehicle';
  if (patch.kind !== undefined) {
    updateData.kind =
      patch.kind === 'mount' ? 'mount' : patch.kind === 'drone' ? 'drone' : 'vehicle';
  }
  if (patch.tl !== undefined) updateData.tl = Math.max(0, Math.min(30, Math.round(Number(patch.tl) || 10)));
  if (patch.costCr !== undefined) {
    updateData.costCr = Math.max(0, Math.min(100_000_000_000, Math.round(Number(patch.costCr) || 0)));
  }
  if (patch.massKg !== undefined) {
    updateData.massKg = Math.max(0, Math.min(100_000_000, Number(patch.massKg) || 0));
  }
  if (patch.speedSummary !== undefined) updateData.speedSummary = clampStr(patch.speedSummary, 120);
  if (patch.armorSummary !== undefined) updateData.armorSummary = clampStr(patch.armorSummary, 160);
  if (patch.passengers !== undefined) updateData.passengers = clampStr(patch.passengers, 120);
  if (patch.cargoCapacityKg !== undefined) {
    updateData.cargoCapacityKg = Math.max(0, Math.min(100_000_000, Number(patch.cargoCapacityKg) || 0));
  }
  if (patch.fuelCurrent !== undefined) {
    updateData.fuelCurrent = Math.max(0, Math.min(10_000_000, Number(patch.fuelCurrent) || 0));
  }
  if (patch.fuelMax !== undefined) {
    updateData.fuelMax = Math.max(0, Math.min(10_000_000, Number(patch.fuelMax) || 0));
  }
  if (patch.fuelUnit !== undefined) updateData.fuelUnit = clampStr(patch.fuelUnit, 24);
  if (patch.mountedWeapons !== undefined) updateData.mountedWeapons = clampStr(patch.mountedWeapons, 300);
  if (patch.notes !== undefined) updateData.notes = clampStr(patch.notes, 1000);
  if (patch.sourceBuildId !== undefined) updateData.sourceBuildId = clampStr(patch.sourceBuildId, 64);
  if (patch.vehicleJson !== undefined) {
    const clean = String(patch.vehicleJson || '{}');
    if (clean.length > 158000) {
      throw new Error('Vehicle payload exceeds 158 KB limit.');
    }
    updateData.vehicleJson = clean;
  }
  try {
    await updateDoc(doc(db, 'parties', partyCode, 'vehicles', vehicleId), updateData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePartyVehicle(partyCode: string, vehicleId: string): Promise<void> {
  if (!auth.currentUser) return;
  const path = `parties/${partyCode}/vehicles/${vehicleId}`;
  try {
    await deleteDoc(doc(db, 'parties', partyCode, 'vehicles', vehicleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToPartyVehicles(
  rawCode: string,
  onVehicles: (list: PartyVehicleRecord[]) => void
): () => void {
  const partyCode = normalizePartyCode(rawCode);
  if (!SHARE_CODE_REGEX.test(partyCode)) {
    onVehicles([]);
    return () => {};
  }
  const q = query(
    collection(db, 'parties', partyCode, 'vehicles'),
    where('partyId', '==', partyCode),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: PartyVehicleRecord[] = snap.docs
        .map((d) => {
          const data = d.data();
          const kind: PartyVehicleKind =
            data.kind === 'mount' ? 'mount' : data.kind === 'drone' ? 'drone' : 'vehicle';
          return {
            id: String(data.id || d.id),
            partyId: String(data.partyId || partyCode),
            addedByUid: String(data.addedByUid || ''),
            addedByName: String(data.addedByName || 'Player'),
            name: String(data.name || 'Group Vehicle'),
            kind,
            tl: Number(data.tl ?? 10),
            costCr: Number(data.costCr || 0),
            massKg: Number(data.massKg || 0),
            speedSummary: String(data.speedSummary || ''),
            armorSummary: String(data.armorSummary || ''),
            passengers: String(data.passengers || ''),
            cargoCapacityKg: Number(data.cargoCapacityKg || 0),
            fuelCurrent: Number(data.fuelCurrent || 0),
            fuelMax: Number(data.fuelMax || 0),
            fuelUnit: String(data.fuelUnit || 'L'),
            mountedWeapons: String(data.mountedWeapons || ''),
            notes: String(data.notes || ''),
            sourceBuildId: String(data.sourceBuildId || ''),
            vehicleJson: String(data.vehicleJson || '{}'),
            createdAtMs: tsToMs(data.createdAt),
            updatedAtMs: tsToMs(data.updatedAt),
          };
        })
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onVehicles(list);
    },
    (err) => {
      console.warn('Party vehicles snapshot error:', err);
      onVehicles([]);
    }
  );
}

// ── E2E ENCRYPTED DIRECT MESSAGING (/e2e_keys/{uid} & /dm_threads/{threadId}) ─

export interface UserPublicKeyRecord {
  id: string;
  displayName: string;
  publicKeyJwk: string;
  fingerprint: string;
  updatedAtMs: number;
}

export interface DmThreadRecord {
  id: string;
  participants: string[];
  p0Uid: string;
  p1Uid: string;
  p0Name: string;
  p1Name: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface DmMessageRecord {
  id: string;
  threadId: string;
  participants: string[];
  senderId: string;
  senderName: string;
  recipientId: string;
  ciphertext: string;
  iv: string;
  senderPubKeyJwk: string;
  recipientPubKeyJwk: string;
  createdAtMs: number;
  deleted?: boolean;
  deletedAtMs?: number;
}

export function makeDmThreadId(uidA: string, uidB: string): string {
  const sorted = [uidA, uidB].sort();
  return `${sorted[0]}__${sorted[1]}`.slice(0, 128);
}

export async function publishUserPublicKey(
  uid: string,
  displayName: string,
  publicKeyJwk: string,
  fingerprint: string
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || auth.currentUser.emailVerified === false) return;
  const ref = doc(db, 'e2e_keys', uid);
  const cleanName = clampStr(displayName || 'Player', 64) || 'Player';
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        displayName: cleanName,
        publicKeyJwk: clampStr(publicKeyJwk, 1024),
        fingerprint: clampStr(fingerprint, 64),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: uid,
        displayName: cleanName,
        publicKeyJwk: clampStr(publicKeyJwk, 1024),
        fingerprint: clampStr(fingerprint, 64),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    console.warn('Could not publish E2E public key:', err);
  }
}

export async function getUserPublicKey(uid: string): Promise<UserPublicKeyRecord | null> {
  if (!auth.currentUser || !ID_REGEX.test(uid)) return null;
  try {
    const snap = await getDoc(doc(db, 'e2e_keys', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      id: String(d.id || snap.id),
      displayName: String(d.displayName || 'Player'),
      publicKeyJwk: String(d.publicKeyJwk || ''),
      fingerprint: String(d.fingerprint || ''),
      updatedAtMs: tsToMs(d.updatedAt),
    };
  } catch {
    return null;
  }
}

export function subscribeMyDmThreads(
  uid: string,
  onThreads: (threads: DmThreadRecord[]) => void
): () => void {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    onThreads([]);
    return () => {};
  }
  const q = query(
    collection(db, 'dm_threads'),
    where('participants', 'array-contains', uid),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: DmThreadRecord[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            participants: Array.isArray(data.participants)
              ? data.participants.filter((p): p is string => typeof p === 'string')
              : [],
            p0Uid: String(data.p0Uid || ''),
            p1Uid: String(data.p1Uid || ''),
            p0Name: String(data.p0Name || 'Player'),
            p1Name: String(data.p1Name || 'Player'),
            createdAtMs: tsToMs(data.createdAt),
            updatedAtMs: tsToMs(data.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onThreads(list);
    },
    (err) => {
      console.warn('DM threads snapshot error:', err);
      onThreads([]);
    }
  );
}

export function subscribeDmMessages(
  threadId: string,
  myUid: string,
  onMessages: (msgs: DmMessageRecord[]) => void
): () => void {
  if (!auth.currentUser || auth.currentUser.uid !== myUid || !ID_REGEX.test(threadId)) {
    onMessages([]);
    return () => {};
  }
  const q = query(
    collection(db, 'dm_threads', threadId, 'messages'),
    where('participants', 'array-contains', myUid),
    limit(80)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: DmMessageRecord[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            threadId: String(data.threadId || threadId),
            participants: Array.isArray(data.participants)
              ? data.participants.filter((p): p is string => typeof p === 'string')
              : [],
            senderId: String(data.senderId || ''),
            senderName: String(data.senderName || 'Player'),
            recipientId: String(data.recipientId || ''),
            ciphertext: String(data.ciphertext || ''),
            iv: String(data.iv || ''),
            senderPubKeyJwk: String(data.senderPubKeyJwk || ''),
            recipientPubKeyJwk: String(data.recipientPubKeyJwk || ''),
            createdAtMs: tsToMs(data.createdAt),
            deleted: data.deleted === true,
            deletedAtMs: tsToMs(data.deletedAt),
          };
        })
        .sort((a, b) => a.createdAtMs - b.createdAtMs);
      onMessages(list);
    },
    (err) => {
      console.warn('DM messages snapshot error:', err);
      onMessages([]);
    }
  );
}

export async function sendEncryptedDmMessage(opts: {
  senderUid: string;
  senderName: string;
  recipientUid: string;
  recipientName: string;
  ciphertext: string;
  iv: string;
  senderPubKeyJwk: string;
  recipientPubKeyJwk: string;
}): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== opts.senderUid) {
    throw new Error('Sign in with Google first to send encrypted messages.');
  }
  const sorted = [opts.senderUid, opts.recipientUid].sort();
  const threadId = makeDmThreadId(opts.senderUid, opts.recipientUid);
  const p0Name = clampStr(
    sorted[0] === opts.senderUid ? opts.senderName : opts.recipientName,
    64
  ) || 'Player';
  const p1Name = clampStr(
    sorted[1] === opts.senderUid ? opts.senderName : opts.recipientName,
    64
  ) || 'Player';

  const threadRef = doc(db, 'dm_threads', threadId);
  const threadSnap = await getDoc(threadRef);
  if (threadSnap.exists()) {
    await updateDoc(threadRef, {
      p0Name,
      p1Name,
      updatedAt: serverTimestamp(),
    });
  } else {
    await setDoc(threadRef, {
      id: threadId,
      participants: sorted,
      p0Uid: sorted[0],
      p1Uid: sorted[1],
      p0Name,
      p1Name,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const msgId = makeSafeId('dm');
  await setDoc(doc(db, 'dm_threads', threadId, 'messages', msgId), {
    id: msgId,
    threadId,
    participants: sorted,
    senderId: opts.senderUid,
    senderName: clampStr(opts.senderName || 'Player', 64) || 'Player',
    recipientId: opts.recipientUid,
    ciphertext: opts.ciphertext,
    iv: opts.iv,
    senderPubKeyJwk: opts.senderPubKeyJwk,
    recipientPubKeyJwk: opts.recipientPubKeyJwk,
    createdAt: serverTimestamp(),
  });
}

export async function deleteDmMessage(threadId: string, msgId: string): Promise<void> {
  if (!auth.currentUser || !ID_REGEX.test(threadId) || !ID_REGEX.test(msgId)) return;
  const path = `dm_threads/${threadId}/messages/${msgId}`;
  try {
    await updateDoc(doc(db, 'dm_threads', threadId, 'messages', msgId), {
      ciphertext: '',
      iv: '',
      deleted: true,
      deletedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ── REAL-TIME PARTY GROUP CHAT (/parties/{partyCode}/chat/{msgId}) ───────────

export type PartyChatKind = 'text' | 'roll' | 'system';

export interface PartyChatMessage {
  id: string;
  partyId: string;
  senderId: string;
  senderName: string;
  text: string;
  imageData: string;
  kind: PartyChatKind;
  createdAtMs: number;
  deleted?: boolean;
  deletedAtMs?: number;
}

export async function sendPartyChatMessage(
  partyCode: string,
  opts: {
    senderUid: string;
    senderName: string;
    text: string;
    imageData?: string;
    kind?: PartyChatKind;
  }
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== opts.senderUid) {
    throw new Error('Sign in with Google first to send party chat messages.');
  }
  const cleanParty = normalizePartyCode(partyCode);
  if (!SHARE_CODE_REGEX.test(cleanParty)) {
    throw new Error('Invalid party code.');
  }
  const cleanText = clampStr(opts.text, 2000);
  const cleanImage = String(opts.imageData || '').trim();
  if (cleanImage.length > 118000) {
    throw new Error('Image attachment exceeds 118 KB limit. Try a smaller image.');
  }
  if (!cleanText && !cleanImage) return;
  const msgId = makeSafeId('pc');
  const path = `parties/${cleanParty}/chat/${msgId}`;
  try {
    await setDoc(doc(db, 'parties', cleanParty, 'chat', msgId), {
      id: msgId,
      partyId: cleanParty,
      senderId: opts.senderUid,
      senderName: clampStr(opts.senderName || 'Player', 64) || 'Player',
      text: cleanText,
      imageData: cleanImage,
      kind: opts.kind === 'roll' || opts.kind === 'system' ? opts.kind : 'text',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deletePartyChatMessage(partyCode: string, msgId: string): Promise<void> {
  if (!auth.currentUser) return;
  const cleanParty = normalizePartyCode(partyCode);
  if (!SHARE_CODE_REGEX.test(cleanParty) || !ID_REGEX.test(msgId)) return;
  const path = `parties/${cleanParty}/chat/${msgId}`;
  try {
    await updateDoc(doc(db, 'parties', cleanParty, 'chat', msgId), {
      text: '',
      imageData: '',
      deleted: true,
      deletedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeToPartyChat(
  rawCode: string,
  onMessages: (msgs: PartyChatMessage[]) => void
): () => void {
  const partyCode = normalizePartyCode(rawCode);
  if (!SHARE_CODE_REGEX.test(partyCode)) {
    onMessages([]);
    return () => {};
  }
  const q = query(
    collection(db, 'parties', partyCode, 'chat'),
    where('partyId', '==', partyCode),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: PartyChatMessage[] = snap.docs
        .map((d) => {
          const data = d.data();
          const kind: PartyChatKind =
            data.kind === 'roll' || data.kind === 'system' ? data.kind : 'text';
          return {
            id: String(data.id || d.id),
            partyId: String(data.partyId || partyCode),
            senderId: String(data.senderId || ''),
            senderName: String(data.senderName || 'Player'),
            text: String(data.text || ''),
            imageData: String(data.imageData || ''),
            kind,
            createdAtMs: tsToMs(data.createdAt),
            deleted: data.deleted === true,
            deletedAtMs: tsToMs(data.deletedAt),
          };
        })
        .sort((a, b) => a.createdAtMs - b.createdAtMs);
      onMessages(list);
    },
    (err) => {
      console.warn('Party chat snapshot error:', err);
      onMessages([]);
    }
  );
}

// ── PARTY CHARACTER NOTES (/parties/{partyCode}/notes/{noteId}) ──────────────

export type PartyNoteVisibility = 'party' | 'private';

export interface PartyCharacterNote {
  id: string;
  partyId: string;
  targetCharId: string;
  authorUid: string;
  authorName: string;
  visibility: PartyNoteVisibility;
  text: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export async function upsertPartyCharacterNote(
  partyCode: string,
  opts: {
    id?: string;
    targetCharId: string;
    authorUid: string;
    authorName: string;
    visibility: PartyNoteVisibility;
    text: string;
  }
): Promise<string> {
  if (!auth.currentUser || auth.currentUser.uid !== opts.authorUid) {
    throw new Error('Sign in with Google first to save party character notes.');
  }
  const cleanParty = normalizePartyCode(partyCode);
  const cleanText = clampStr(opts.text, 2000);
  if (!cleanText) throw new Error('Note text cannot be empty.');
  const noteId = opts.id && ID_REGEX.test(opts.id) ? opts.id.slice(0, 64) : makeSafeId('nt');
  const ref = doc(db, 'parties', cleanParty, 'notes', noteId);
  const path = `parties/${cleanParty}/notes/${noteId}`;
  const cleanAuthor = clampStr(opts.authorName || 'Player', 64) || 'Player';
  const cleanVis: PartyNoteVisibility = opts.visibility === 'private' ? 'private' : 'party';

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        authorName: cleanAuthor,
        visibility: cleanVis,
        text: cleanText,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: noteId,
        partyId: cleanParty,
        targetCharId: clampStr(opts.targetCharId, 64),
        authorUid: opts.authorUid,
        authorName: cleanAuthor,
        visibility: cleanVis,
        text: cleanText,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return noteId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePartyCharacterNote(partyCode: string, noteId: string): Promise<void> {
  if (!auth.currentUser) return;
  const path = `parties/${partyCode}/notes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'parties', partyCode, 'notes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToPartyNotes(
  rawCode: string,
  myUid: string | null,
  onNotes: (notes: PartyCharacterNote[]) => void
): () => void {
  const partyCode = normalizePartyCode(rawCode);
  if (!SHARE_CODE_REGEX.test(partyCode) || !myUid) {
    onNotes([]);
    return () => {};
  }

  let sharedDocs: PartyCharacterNote[] = [];
  let myDocs: PartyCharacterNote[] = [];

  const parseNote = (d: { id: string; data: () => Record<string, unknown> }): PartyCharacterNote => {
    const data = d.data();
    return {
      id: String(data.id || d.id),
      partyId: String(data.partyId || partyCode),
      targetCharId: String(data.targetCharId || ''),
      authorUid: String(data.authorUid || ''),
      authorName: String(data.authorName || 'Player'),
      visibility: data.visibility === 'private' ? 'private' : 'party',
      text: String(data.text || ''),
      createdAtMs: tsToMs(data.createdAt),
      updatedAtMs: tsToMs(data.updatedAt),
    };
  };

  const emit = () => {
    const map = new Map<string, PartyCharacterNote>();
    for (const n of sharedDocs) map.set(n.id, n);
    for (const n of myDocs) map.set(n.id, n);
    onNotes(Array.from(map.values()).sort((a, b) => b.updatedAtMs - a.updatedAtMs));
  };

  const unsubShared = onSnapshot(
    query(
      collection(db, 'parties', partyCode, 'notes'),
      where('partyId', '==', partyCode),
      where('visibility', '==', 'party'),
      limit(100)
    ),
    (snap) => {
      sharedDocs = snap.docs.map((d) => parseNote(d));
      emit();
    },
    () => {
      sharedDocs = [];
      emit();
    }
  );

  const unsubMine = onSnapshot(
    query(
      collection(db, 'parties', partyCode, 'notes'),
      where('partyId', '==', partyCode),
      where('authorUid', '==', myUid),
      limit(100)
    ),
    (snap) => {
      myDocs = snap.docs.map((d) => parseNote(d));
      emit();
    },
    () => {
      myDocs = [];
      emit();
    }
  );

  return () => {
    unsubShared();
    unsubMine();
  };
}

// ── CROSS-PLAYER ACTION REQUESTS (/parties/{partyCode}/action_requests/{id}) ─

export type PartyActionType = 'carry' | 'bandage' | 'stitch' | 'first_aid' | 'damage' | 'downtime_rest';
export type PartyActionStatus = 'pending' | 'approved' | 'declined' | 'applied' | 'undone';

export interface PartyActionRequest {
  id: string;
  partyId: string;
  actionType: PartyActionType;
  requesterUid: string;
  requesterName: string;
  requesterCharId: string;
  requesterCharName: string;
  targetUid: string;
  targetCharId: string;
  targetCharName: string;
  skillName: string;
  skillLevel: number;
  customMessage: string;
  payloadJson: string;
  status: PartyActionStatus;
  createdAtMs: number;
  updatedAtMs: number;
}

export async function createPartyActionRequest(
  partyCode: string,
  opts: {
    actionType: PartyActionType;
    requesterUid: string;
    requesterName: string;
    requesterCharId: string;
    requesterCharName: string;
    targetUid: string;
    targetCharId: string;
    targetCharName: string;
    skillName: string;
    skillLevel: number;
    customMessage: string;
    payloadJson: string;
    status: 'pending' | 'applied';
  }
): Promise<string> {
  if (!auth.currentUser || auth.currentUser.uid !== opts.requesterUid) {
    throw new Error('Sign in with Google first to send party action requests.');
  }
  const cleanParty = normalizePartyCode(partyCode);
  const reqId = makeSafeId('act');
  const path = `parties/${cleanParty}/action_requests/${reqId}`;
  const cleanPayload = String(opts.payloadJson || '{}');
  if (cleanPayload.length > 295000) {
    throw new Error('Action payload exceeds 295 KB limit.');
  }
  try {
    await setDoc(doc(db, 'parties', cleanParty, 'action_requests', reqId), {
      id: reqId,
      partyId: cleanParty,
      actionType: opts.actionType,
      requesterUid: opts.requesterUid,
      requesterName: clampStr(opts.requesterName || 'Player', 64) || 'Player',
      requesterCharId: clampStr(opts.requesterCharId || '', 64),
      requesterCharName: clampStr(opts.requesterCharName || 'Operative', MAX_NAME),
      targetUid: opts.targetUid,
      targetCharId: clampStr(opts.targetCharId, 64),
      targetCharName: clampStr(opts.targetCharName || 'Teammate', MAX_NAME) || 'Teammate',
      skillName: clampStr(opts.skillName || '', 64),
      skillLevel: Math.max(0, Math.min(50, Math.round(Number(opts.skillLevel) || 0))),
      customMessage: clampStr(opts.customMessage || '', 500),
      payloadJson: cleanPayload,
      status: opts.status === 'applied' ? 'applied' : 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return reqId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePartyActionRequest(
  partyCode: string,
  reqId: string,
  patch: { status: PartyActionStatus; payloadJson?: string }
): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Sign in with Google first.');
  }
  const path = `parties/${partyCode}/action_requests/${reqId}`;
  const data: Record<string, unknown> = {
    status: patch.status,
    updatedAt: serverTimestamp(),
  };
  if (patch.payloadJson !== undefined) {
    data.payloadJson = patch.payloadJson;
  }
  try {
    await updateDoc(doc(db, 'parties', partyCode, 'action_requests', reqId), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePartyActionRequest(partyCode: string, reqId: string): Promise<void> {
  if (!auth.currentUser) return;
  const path = `parties/${partyCode}/action_requests/${reqId}`;
  try {
    await deleteDoc(doc(db, 'parties', partyCode, 'action_requests', reqId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToPartyActionRequests(
  rawCode: string,
  myUid: string | null,
  onRequests: (reqs: PartyActionRequest[]) => void
): () => void {
  const partyCode = normalizePartyCode(rawCode);
  if (!SHARE_CODE_REGEX.test(partyCode) || !myUid) {
    onRequests([]);
    return () => {};
  }

  let incomingReqs: PartyActionRequest[] = [];
  let outgoingReqs: PartyActionRequest[] = [];

  const parseReq = (d: { id: string; data: () => Record<string, unknown> }): PartyActionRequest => {
    const data = d.data();
    const actionType: PartyActionType =
      data.actionType === 'carry' ||
      data.actionType === 'bandage' ||
      data.actionType === 'stitch' ||
      data.actionType === 'first_aid' ||
      data.actionType === 'damage' ||
      data.actionType === 'downtime_rest'
        ? data.actionType
        : 'first_aid';
    const status: PartyActionStatus =
      data.status === 'approved' ||
      data.status === 'declined' ||
      data.status === 'applied' ||
      data.status === 'undone'
        ? data.status
        : 'pending';
    return {
      id: String(data.id || d.id),
      partyId: String(data.partyId || partyCode),
      actionType,
      requesterUid: String(data.requesterUid || ''),
      requesterName: String(data.requesterName || 'Player'),
      requesterCharId: String(data.requesterCharId || ''),
      requesterCharName: String(data.requesterCharName || ''),
      targetUid: String(data.targetUid || ''),
      targetCharId: String(data.targetCharId || ''),
      targetCharName: String(data.targetCharName || ''),
      skillName: String(data.skillName || ''),
      skillLevel: Number(data.skillLevel || 0),
      customMessage: String(data.customMessage || ''),
      payloadJson: String(data.payloadJson || '{}'),
      status,
      createdAtMs: tsToMs(data.createdAt),
      updatedAtMs: tsToMs(data.updatedAt),
    };
  };

  const emit = () => {
    const map = new Map<string, PartyActionRequest>();
    for (const r of incomingReqs) map.set(r.id, r);
    for (const r of outgoingReqs) map.set(r.id, r);
    onRequests(Array.from(map.values()).sort((a, b) => b.updatedAtMs - a.updatedAtMs));
  };

  const unsubIn = onSnapshot(
    query(
      collection(db, 'parties', partyCode, 'action_requests'),
      where('partyId', '==', partyCode),
      where('targetUid', '==', myUid),
      limit(60)
    ),
    (snap) => {
      incomingReqs = snap.docs.map((d) => parseReq(d));
      emit();
    },
    () => {
      incomingReqs = [];
      emit();
    }
  );

  const unsubOut = onSnapshot(
    query(
      collection(db, 'parties', partyCode, 'action_requests'),
      where('partyId', '==', partyCode),
      where('requesterUid', '==', myUid),
      limit(60)
    ),
    (snap) => {
      outgoingReqs = snap.docs.map((d) => parseReq(d));
      emit();
    },
    () => {
      outgoingReqs = [];
      emit();
    }
  );

  return () => {
    unsubIn();
    unsubOut();
  };
}

// ── LIVE PARTY HEX MAPS & BOUNDED LIVE CURSORS ───────────────────────────────

export interface PartyLiveMap {
  id: string;
  partyId: string;
  name: string;
  hexScaleM: number;
  gridCols: number;
  gridRows: number;
  tokens: HexToken[];
  terrain: HexTerrainCell[];
  tileOverlays?: HexTileOverlay[];
  updatedByUid: string;
  updatedByName: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface PartyMapCursor {
  id: string;
  partyId: string;
  mapId: string;
  uid: string;
  displayName: string;
  color: string;
  x: number;
  y: number;
  q: number;
  r: number;
  active: boolean;
  updatedAtMs: number;
}

export async function upsertPartyLiveMap(
  partyCode: string,
  uid: string,
  displayName: string,
  map: {
    id?: string;
    name: string;
    hexScaleM: number;
    gridCols: number;
    gridRows: number;
    tokens: HexToken[];
    terrain: HexTerrainCell[];
    tileOverlays?: HexTileOverlay[];
  }
): Promise<string> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('Sign in with Google first to sync a live Party Hex Map.');
  }
  const cleanParty = normalizePartyCode(partyCode);
  const safeId = map.id && ID_REGEX.test(map.id) ? map.id.slice(0, 64) : makeSafeId('pmap');
  const ref = doc(db, 'parties', cleanParty, 'live_maps', safeId);
  const path = `parties/${cleanParty}/live_maps/${safeId}`;

  const cleanName = clampStr(map.name, MAX_NAME) || 'Party Tactical Map';
  const cleanScale = Math.max(0.5, Math.min(10000, Number(map.hexScaleM) || 2));
  const cleanCols = Math.max(6, Math.min(80, Math.round(map.gridCols || 24)));
  const cleanRows = Math.max(6, Math.min(60, Math.round(map.gridRows || 18)));
  const cleanTokens = sanitizeHexTokensForCloud(map.tokens);
  const cleanTerrain = map.terrain
    .filter((c) => c.type !== 'clear')
    .slice(0, MAX_TERRAIN)
    .map((c) => ({
      q: Math.round(c.q),
      r: Math.round(c.r),
      z: Math.max(-5, Math.min(10, Math.round(Number(c.z) || 0))),
      type: c.type,
    }));
  const cleanOverlays = sanitizeHexOverlaysForCloud(map.tileOverlays);
  const cleanUpdater = clampStr(displayName || 'Player', 64) || 'Player';

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        name: cleanName,
        hexScaleM: cleanScale,
        gridCols: cleanCols,
        gridRows: cleanRows,
        tokens: cleanTokens,
        terrain: cleanTerrain,
        tileOverlays: cleanOverlays,
        updatedByUid: uid,
        updatedByName: cleanUpdater,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: safeId,
        partyId: cleanParty,
        name: cleanName,
        hexScaleM: cleanScale,
        gridCols: cleanCols,
        gridRows: cleanRows,
        tokens: cleanTokens,
        terrain: cleanTerrain,
        tileOverlays: cleanOverlays,
        updatedByUid: uid,
        updatedByName: cleanUpdater,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return safeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePartyLiveMap(partyCode: string, mapId: string): Promise<void> {
  if (!auth.currentUser) return;
  try {
    const cSnap = await getDocs(
      query(
        collection(db, 'parties', partyCode, 'live_maps', mapId, 'cursors'),
        where('partyId', '==', partyCode),
        where('mapId', '==', mapId),
        limit(40)
      )
    );
    for (const c of cSnap.docs) {
      await deleteDoc(doc(db, 'parties', partyCode, 'live_maps', mapId, 'cursors', c.id)).catch(() => {});
    }
    await deleteDoc(doc(db, 'parties', partyCode, 'live_maps', mapId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `parties/${partyCode}/live_maps/${mapId}`);
  }
}

export function subscribeToPartyLiveMaps(
  rawCode: string,
  onMaps: (maps: PartyLiveMap[]) => void
): () => void {
  const partyCode = normalizePartyCode(rawCode);
  if (!SHARE_CODE_REGEX.test(partyCode)) {
    onMaps([]);
    return () => {};
  }
  const q = query(
    collection(db, 'parties', partyCode, 'live_maps'),
    where('partyId', '==', partyCode),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: PartyLiveMap[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            partyId: String(data.partyId || partyCode),
            name: String(data.name || 'Party Map'),
            hexScaleM: Number(data.hexScaleM || 2),
            gridCols: Number(data.gridCols || 24),
            gridRows: Number(data.gridRows || 18),
            tokens: Array.isArray(data.tokens) ? (data.tokens as HexToken[]) : [],
            terrain: Array.isArray(data.terrain) ? (data.terrain as HexTerrainCell[]) : [],
            tileOverlays: Array.isArray(data.tileOverlays) ? (data.tileOverlays as HexTileOverlay[]) : [],
            updatedByUid: String(data.updatedByUid || ''),
            updatedByName: String(data.updatedByName || 'Player'),
            createdAtMs: tsToMs(data.createdAt),
            updatedAtMs: tsToMs(data.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onMaps(list);
    },
    (err) => {
      console.warn('Party live maps snapshot error:', err);
      onMaps([]);
    }
  );
}

export async function upsertPartyMapCursor(
  partyCode: string,
  mapId: string,
  cursor: {
    uid: string;
    displayName: string;
    color: string;
    x: number;
    y: number;
    q: number;
    r: number;
    active: boolean;
  }
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== cursor.uid || auth.currentUser.emailVerified === false) return;
  if (!SHARE_CODE_REGEX.test(partyCode) || !ID_REGEX.test(mapId)) return;
  const ref = doc(db, 'parties', partyCode, 'live_maps', mapId, 'cursors', cursor.uid);
  try {
    await setDoc(ref, {
      id: cursor.uid,
      partyId: partyCode,
      mapId,
      uid: cursor.uid,
      displayName: clampStr(cursor.displayName || 'Player', 64) || 'Player',
      color: clampStr(cursor.color || '#0284c7', 24) || '#0284c7',
      x: Math.max(-10000, Math.min(50000, Math.round(cursor.x * 10) / 10)),
      y: Math.max(-10000, Math.min(50000, Math.round(cursor.y * 10) / 10)),
      q: Math.max(-10, Math.min(120, Math.round(cursor.q))),
      r: Math.max(-10, Math.min(120, Math.round(cursor.r))),
      active: Boolean(cursor.active),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // non-fatal live cursor sync error
  }
}

export async function clearPartyMapCursor(partyCode: string, mapId: string, uid: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  if (!SHARE_CODE_REGEX.test(partyCode) || !ID_REGEX.test(mapId)) return;
  try {
    await deleteDoc(doc(db, 'parties', partyCode, 'live_maps', mapId, 'cursors', uid));
  } catch {
    // ignore
  }
}

export function subscribeToPartyMapCursors(
  rawCode: string,
  mapId: string,
  onCursors: (cursors: PartyMapCursor[]) => void
): () => void {
  const partyCode = normalizePartyCode(rawCode);
  if (!SHARE_CODE_REGEX.test(partyCode) || !ID_REGEX.test(mapId)) {
    onCursors([]);
    return () => {};
  }
  const q = query(
    collection(db, 'parties', partyCode, 'live_maps', mapId, 'cursors'),
    where('partyId', '==', partyCode),
    where('mapId', '==', mapId),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: PartyMapCursor[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          partyId: String(data.partyId || partyCode),
          mapId: String(data.mapId || mapId),
          uid: String(data.uid || d.id),
          displayName: String(data.displayName || 'Player'),
          color: String(data.color || '#0284c7'),
          x: Number(data.x || 0),
          y: Number(data.y || 0),
          q: Number(data.q || 0),
          r: Number(data.r || 0),
          active: Boolean(data.active),
          updatedAtMs: tsToMs(data.updatedAt),
        };
      });
      onCursors(list);
    },
    () => {
      onCursors([]);
    }
  );
}

// ── SIMPLIFIED NPC & ENEMY ENCOUNTER ROSTERS (/users/{uid}/encounters/{id}) ──

export interface NpcSkillLine {
  name: string;
  level: number;
}

export interface NpcEncounterEntry {
  id: string;
  name: string;
  role: 'enemy' | 'npc' | 'ally';
  archetype: string;
  attrs: {
    STR: number;
    AGL: number;
    AWR: number;
    WIL: number;
    HLT: number;
    PWR: number;
  };
  skills: NpcSkillLine[];
  armorSummary: string;
  weaponSummary: string;
  nlDamage: number;
  ltDamage: number;
  impairment: number;
  bleedingNote: string;
  status: 'active' | 'stunned' | 'unconscious' | 'dead' | 'fled';
  moveM: number;
  size: number;
  color: string;
  notes: string;
}

export interface NpcEncounterGroup {
  id: string;
  ownerId: string;
  name: string;
  notes: string;
  entries: NpcEncounterEntry[];
  storage: 'local' | 'cloud';
  createdAtMs: number;
  updatedAtMs: number;
}

const LOCAL_NPCS_KEY = '3g3_corps_npc_encounters_v1';

export function loadLocalNpcEncounters(): NpcEncounterGroup[] {
  try {
    const raw = localStorage.getItem(LOCAL_NPCS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((x) => x && typeof x === 'object' && typeof x.id === 'string')
      .map((x) => ({
        ...x,
        entries: Array.isArray(x.entries) ? x.entries : [],
        storage: 'local' as const,
      }));
  } catch {
    return [];
  }
}

export function upsertLocalNpcEncounter(group: NpcEncounterGroup): NpcEncounterGroup[] {
  const clean: NpcEncounterGroup = { ...group, storage: 'local' };
  const all = loadLocalNpcEncounters();
  const idx = all.findIndex((g) => g.id === clean.id);
  const next = idx >= 0 ? all.map((g, i) => (i === idx ? clean : g)) : [clean, ...all];
  try {
    localStorage.setItem(LOCAL_NPCS_KEY, JSON.stringify(next));
  } catch {
    // ignore quota warning
  }
  return next;
}

export function deleteLocalNpcEncounter(id: string): NpcEncounterGroup[] {
  const next = loadLocalNpcEncounters().filter((g) => g.id !== id);
  try {
    localStorage.setItem(LOCAL_NPCS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export async function listCloudNpcEncounters(uid: string): Promise<NpcEncounterGroup[]> {
  const path = `users/${uid}/encounters`;
  try {
    const q = query(
      collection(db, 'users', uid, 'encounters'),
      where('ownerId', '==', uid),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        let entries: NpcEncounterEntry[] = [];
        try {
          const parsed = JSON.parse(String(data.entriesJson || '[]'));
          if (Array.isArray(parsed)) entries = parsed as NpcEncounterEntry[];
        } catch {
          entries = [];
        }
        return {
          id: String(data.id || d.id),
          ownerId: String(data.ownerId || uid),
          name: String(data.name || 'Encounter'),
          notes: String(data.notes || ''),
          entries,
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

export async function saveCloudNpcEncounter(
  uid: string,
  group: NpcEncounterGroup
): Promise<NpcEncounterGroup> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('Sign in with Google first to save encounters to Cloud.');
  }
  const safeId = ID_REGEX.test(group.id) ? group.id.slice(0, 64) : makeSafeId('enc');
  const path = `users/${uid}/encounters/${safeId}`;
  const cleanName = clampStr(group.name, MAX_NAME) || 'Encounter';
  const cleanNotes = clampStr(group.notes, MAX_NOTES);
  const entriesJson = JSON.stringify((group.entries || []).slice(0, 80));
  if (entriesJson.length > 295000) {
    throw new Error('Encounter roster exceeds 295 KB cloud limit.');
  }

  let exists = false;
  try {
    const ref = doc(db, 'users', uid, 'encounters', safeId);
    const snap = await getDoc(ref);
    exists = snap.exists();
    if (exists) {
      await updateDoc(ref, {
        name: cleanName,
        notes: cleanNotes,
        entriesJson,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: safeId,
        ownerId: uid,
        name: cleanName,
        notes: cleanNotes,
        entriesJson,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const now = Date.now();
    return {
      ...group,
      id: safeId,
      ownerId: uid,
      name: cleanName,
      notes: cleanNotes,
      storage: 'cloud',
      createdAtMs: exists ? group.createdAtMs || now : now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteCloudNpcEncounter(uid: string, encId: string): Promise<void> {
  const path = `users/${uid}/encounters/${encId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'encounters', encId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ── CAMPAIGN ACTIVITY & DICE LOG (/parties/{partyCode}/activity_logs/{logId}) ─

export type PartyActivityLogKind =
  | 'dice'
  | 'equip'
  | 'stash'
  | 'purchase'
  | 'carry'
  | 'medical'
  | 'system';

export interface PartyActivityLog {
  id: string;
  partyId: string;
  actorUid: string;
  actorName: string;
  charName: string;
  kind: PartyActivityLogKind;
  summary: string;
  detail: string;
  createdAtMs: number;
}

export async function addPartyActivityLog(
  partyCode: string,
  opts: {
    actorUid: string;
    actorName: string;
    charName?: string;
    kind: PartyActivityLogKind;
    summary: string;
    detail?: string;
  }
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== opts.actorUid) return;
  const code = normalizePartyCode(partyCode);
  if (!SHARE_CODE_REGEX.test(code)) return;
  const logId = makeSafeId('log');
  try {
    await setDoc(doc(db, 'parties', code, 'activity_logs', logId), {
      id: logId,
      partyId: code,
      actorUid: opts.actorUid,
      actorName: clampStr(opts.actorName || 'Player', 64) || 'Player',
      charName: clampStr(opts.charName || '', MAX_NAME),
      kind: opts.kind,
      summary: clampStr(opts.summary || 'Action', 300) || 'Action',
      detail: clampStr(opts.detail || '', 1000),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    // Non-fatal: rules will reject if campaignActive !== true
    console.warn('Activity log skipped or rejected:', err);
  }
}

export async function updatePartyActivityLog(
  partyCode: string,
  logId: string,
  patch: { summary: string; detail: string }
): Promise<void> {
  if (!auth.currentUser) throw new Error('Sign in with Google to edit activity logs.');
  const code = normalizePartyCode(partyCode);
  if (!SHARE_CODE_REGEX.test(code) || !ID_REGEX.test(logId)) return;
  const path = `parties/${code}/activity_logs/${logId}`;
  try {
    await updateDoc(doc(db, 'parties', code, 'activity_logs', logId), {
      summary: clampStr(patch.summary || 'Action', 300) || 'Action',
      detail: clampStr(patch.detail || '', 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePartyActivityLog(partyCode: string, logId: string): Promise<void> {
  if (!auth.currentUser) throw new Error('Sign in with Google to delete activity logs.');
  const code = normalizePartyCode(partyCode);
  if (!SHARE_CODE_REGEX.test(code) || !ID_REGEX.test(logId)) return;
  const path = `parties/${code}/activity_logs/${logId}`;
  try {
    await deleteDoc(doc(db, 'parties', code, 'activity_logs', logId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToPartyActivityLogs(
  rawCode: string,
  onLogs: (logs: PartyActivityLog[]) => void
): () => void {
  const partyCode = normalizePartyCode(rawCode);
  if (!SHARE_CODE_REGEX.test(partyCode)) {
    onLogs([]);
    return () => {};
  }
  const q = query(
    collection(db, 'parties', partyCode, 'activity_logs'),
    where('partyId', '==', partyCode),
    limit(150)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: PartyActivityLog[] = snap.docs
        .map((d) => {
          const data = d.data();
          const rawKind = String(data.kind || 'system');
          const kind: PartyActivityLogKind =
            rawKind === 'dice' ||
            rawKind === 'equip' ||
            rawKind === 'stash' ||
            rawKind === 'purchase' ||
            rawKind === 'carry' ||
            rawKind === 'medical'
              ? rawKind
              : 'system';
          return {
            id: String(data.id || d.id),
            partyId: String(data.partyId || partyCode),
            actorUid: String(data.actorUid || ''),
            actorName: String(data.actorName || 'Player'),
            charName: String(data.charName || ''),
            kind,
            summary: String(data.summary || ''),
            detail: String(data.detail || ''),
            createdAtMs: tsToMs(data.createdAt),
          };
        })
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onLogs(list);
    },
    (err) => {
      console.warn('Party activity log snapshot error:', err);
      onLogs([]);
    }
  );
}

// ── CUSTOM SKILL TREES (Local, Cloud Account, and Live Party) ────────────────

const LOCAL_SKILL_TREES_KEY = 'corps_custom_skill_trees_v1';

export function loadLocalSkillTrees(): CustomSkillTree[] {
  try {
    const raw = localStorage.getItem(LOCAL_SKILL_TREES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((t) => t && typeof t.id === 'string' && typeof t.name === 'string')
      .map((t) => ({
        id: String(t.id),
        name: String(t.name),
        description: String(t.description || ''),
        skills: Array.isArray(t.skills) ? (t.skills as SkillCatalogEntry[]) : [],
        storage: 'local' as const,
        updatedAtMs: Number(t.updatedAtMs || Date.now()),
      }));
  } catch {
    return [];
  }
}

export function upsertLocalSkillTree(tree: CustomSkillTree): CustomSkillTree[] {
  const safeId = ID_REGEX.test(tree.id) ? tree.id.slice(0, 64) : makeSafeId('tree');
  const clean: CustomSkillTree = {
    id: safeId,
    name: clampStr(tree.name, 80) || 'Custom Skill Tree',
    description: clampStr(tree.description || '', 300),
    skills: Array.isArray(tree.skills) ? tree.skills : [],
    storage: 'local',
    updatedAtMs: Date.now(),
  };
  const all = loadLocalSkillTrees();
  const idx = all.findIndex((t) => t.id === safeId);
  const next = idx >= 0 ? all.map((t, i) => (i === idx ? clean : t)) : [clean, ...all];
  try {
    localStorage.setItem(LOCAL_SKILL_TREES_KEY, JSON.stringify(next));
  } catch {
    // ignore quota error
  }
  return next;
}

export function deleteLocalSkillTree(id: string): CustomSkillTree[] {
  const next = loadLocalSkillTrees().filter((t) => t.id !== id);
  try {
    localStorage.setItem(LOCAL_SKILL_TREES_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export async function listCloudSkillTrees(uid: string): Promise<CustomSkillTree[]> {
  const path = `users/${uid}/skill_trees`;
  try {
    const q = query(collection(db, 'users', uid, 'skill_trees'), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        let skills: SkillCatalogEntry[] = [];
        try {
          const parsed = JSON.parse(String(data.skillsJson || '[]'));
          if (Array.isArray(parsed)) skills = parsed as SkillCatalogEntry[];
        } catch {
          skills = [];
        }
        return {
          id: String(data.id || d.id),
          name: String(data.name || 'Custom Skill Tree'),
          description: String(data.description || ''),
          skills,
          storage: 'cloud' as const,
          ownerId: String(data.ownerId || uid),
          updatedAtMs: tsToMs(data.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudSkillTree(
  uid: string,
  tree: CustomSkillTree
): Promise<CustomSkillTree> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('Sign in with Google first to save custom skill trees to Cloud.');
  }
  const safeId = ID_REGEX.test(tree.id) ? tree.id.slice(0, 64) : makeSafeId('tree');
  const cleanName = clampStr(tree.name, 80) || 'Custom Skill Tree';
  const cleanDesc = clampStr(tree.description || '', 300);
  const skillsJson = JSON.stringify(tree.skills || []);
  if (skillsJson.length > 158000) {
    throw new Error('Custom skill tree exceeds 158 KB cloud limit.');
  }
  const path = `users/${uid}/skill_trees/${safeId}`;
  let exists = false;
  try {
    const ref = doc(db, 'users', uid, 'skill_trees', safeId);
    const snap = await getDoc(ref);
    exists = snap.exists();
    if (exists) {
      await updateDoc(ref, {
        name: cleanName,
        description: cleanDesc,
        skillsJson,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: safeId,
        ownerId: uid,
        name: cleanName,
        description: cleanDesc,
        skillsJson,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      ...tree,
      id: safeId,
      name: cleanName,
      description: cleanDesc,
      storage: 'cloud',
      ownerId: uid,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteCloudSkillTree(uid: string, treeId: string): Promise<void> {
  const path = `users/${uid}/skill_trees/${treeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'skill_trees', treeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertPartySkillTree(
  partyCode: string,
  uid: string,
  ownerName: string,
  tree: CustomSkillTree
): Promise<CustomSkillTree> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('Sign in with Google first to share custom skill trees to a Party.');
  }
  const code = normalizePartyCode(partyCode);
  const safeId = ID_REGEX.test(tree.id) ? tree.id.slice(0, 64) : makeSafeId('ptree');
  const cleanName = clampStr(tree.name, 80) || 'Party Skill Tree';
  const cleanDesc = clampStr(tree.description || '', 300);
  const cleanOwner = clampStr(ownerName || 'Player', 64) || 'Player';
  const skillsJson = JSON.stringify(tree.skills || []);
  if (skillsJson.length > 158000) {
    throw new Error('Custom skill tree exceeds 158 KB party limit.');
  }
  const path = `parties/${code}/skill_trees/${safeId}`;
  let exists = false;
  try {
    const ref = doc(db, 'parties', code, 'skill_trees', safeId);
    const snap = await getDoc(ref);
    exists = snap.exists();
    if (exists) {
      await updateDoc(ref, {
        ownerName: cleanOwner,
        name: cleanName,
        description: cleanDesc,
        skillsJson,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: safeId,
        partyId: code,
        ownerId: uid,
        ownerName: cleanOwner,
        name: cleanName,
        description: cleanDesc,
        skillsJson,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      ...tree,
      id: safeId,
      name: cleanName,
      description: cleanDesc,
      storage: 'party',
      ownerId: uid,
      ownerName: cleanOwner,
      partyId: code,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deletePartySkillTree(partyCode: string, treeId: string): Promise<void> {
  const code = normalizePartyCode(partyCode);
  const path = `parties/${code}/skill_trees/${treeId}`;
  try {
    await deleteDoc(doc(db, 'parties', code, 'skill_trees', treeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToPartySkillTrees(
  rawCode: string,
  onTrees: (trees: CustomSkillTree[]) => void
): () => void {
  const partyCode = normalizePartyCode(rawCode);
  if (!SHARE_CODE_REGEX.test(partyCode)) {
    onTrees([]);
    return () => {};
  }
  const q = query(
    collection(db, 'parties', partyCode, 'skill_trees'),
    where('partyId', '==', partyCode),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: CustomSkillTree[] = snap.docs
        .map((d) => {
          const data = d.data();
          let skills: SkillCatalogEntry[] = [];
          try {
            const parsed = JSON.parse(String(data.skillsJson || '[]'));
            if (Array.isArray(parsed)) skills = parsed as SkillCatalogEntry[];
          } catch {
            skills = [];
          }
          return {
            id: String(data.id || d.id),
            name: String(data.name || 'Party Skill Tree'),
            description: String(data.description || ''),
            skills,
            storage: 'party' as const,
            ownerId: String(data.ownerId || ''),
            ownerName: String(data.ownerName || 'Player'),
            partyId: String(data.partyId || partyCode),
            updatedAtMs: tsToMs(data.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onTrees(list);
    },
    (err) => {
      console.warn('Party skill trees snapshot error:', err);
      onTrees([]);
    }
  );
}

// ── PARTY SHARED FOLDERS (POWERS & ITEMS) ───────────────────────────────────

export interface PartySharedItem {
  id: string;
  partyId: string;
  ownerId: string;
  ownerName: string;
  folder: string;
  kind: 'power' | 'item';
  sourceBuildId: string;
  name: string;
  category: BuildCategory;
  subTab: string;
  tl: number;
  summary: SavedBuild['summary'];
  notes: string;
  payloadJson: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export function makePartySharedItemId(uid: string, sourceBuildId: string): string {
  const cleanUid = uid.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 14) || 'usr';
  const cleanBuild = sourceBuildId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 42) || makeSafeId('itm');
  return `psi_${cleanUid}_${cleanBuild}`.slice(0, 64);
}

export function partySharedItemToBuild(item: PartySharedItem): SavedBuild {
  let payload: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(item.payloadJson || '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      payload = parsed as Record<string, unknown>;
    }
  } catch {
    payload = {};
  }
  return {
    id: item.sourceBuildId || item.id,
    ownerId: item.ownerId,
    name: item.name,
    category: item.category,
    subTab: item.subTab,
    folder: item.folder,
    notes: item.notes,
    tl: item.tl,
    summary: item.summary,
    payload,
    imageData: '',
    storage: 'cloud',
    createdAtMs: item.createdAtMs,
    updatedAtMs: item.updatedAtMs,
  };
}

export async function upsertPartySharedFolder(params: {
  partyCode: string;
  uid: string;
  ownerName: string;
  folderName: string;
  builds: SavedBuild[];
}): Promise<number> {
  if (!auth.currentUser || auth.currentUser.uid !== params.uid) {
    throw new Error('Sign in with Google first to share a folder into a Party.');
  }
  const code = normalizePartyCode(params.partyCode);
  const cleanFolder = sanitizeCharFolder(params.folderName || 'General');
  const cleanOwner = clampStr(params.ownerName || 'Player', 64) || 'Player';
  const subset = params.builds.slice(0, 40);
  if (subset.length === 0) return 0;

  let written = 0;
  for (const b of subset) {
    const docId = makePartySharedItemId(params.uid, b.id);
    const path = `parties/${code}/shared_items/${docId}`;
    const payloadStr = JSON.stringify(b.payload || {});
    if (payloadStr.length > 140000) {
      throw new Error(`"${b.name}" exceeds 140 KB party item size limit.`);
    }
    const kind: 'power' | 'item' = b.category === 'power' ? 'power' : 'item';
    const ref = doc(db, 'parties', code, 'shared_items', docId);
    let exists = false;
    try {
      const snap = await getDoc(ref);
      exists = snap.exists();
      if (exists) {
        await updateDoc(ref, {
          ownerName: cleanOwner,
          folder: cleanFolder,
          kind,
          name: clampStr(b.name || 'Unnamed Build', 100) || 'Unnamed Build',
          category: b.category,
          subTab: clampStr(b.subTab || '', 40),
          tl: Number.isFinite(Number(b.tl)) ? Number(b.tl) : 1,
          summaryJson: JSON.stringify(b.summary || {}),
          notes: clampStr(b.notes || '', 500),
          payloadJson: payloadStr,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          id: docId,
          partyId: code,
          ownerId: params.uid,
          ownerName: cleanOwner,
          folder: cleanFolder,
          kind,
          sourceBuildId: clampStr(b.id, 64),
          name: clampStr(b.name || 'Unnamed Build', 100) || 'Unnamed Build',
          category: b.category,
          subTab: clampStr(b.subTab || '', 40),
          tl: Number.isFinite(Number(b.tl)) ? Number(b.tl) : 1,
          summaryJson: JSON.stringify(b.summary || {}),
          notes: clampStr(b.notes || '', 500),
          payloadJson: payloadStr,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      written += 1;
    } catch (error) {
      handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, path);
    }
  }
  return written;
}

export async function deletePartySharedItem(partyCode: string, itemId: string): Promise<void> {
  const code = normalizePartyCode(partyCode);
  const path = `parties/${code}/shared_items/${itemId}`;
  try {
    await deleteDoc(doc(db, 'parties', code, 'shared_items', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deletePartySharedFolder(
  partyCode: string,
  itemsToRemove: PartySharedItem[]
): Promise<void> {
  const code = normalizePartyCode(partyCode);
  for (const it of itemsToRemove) {
    await deletePartySharedItem(code, it.id);
  }
}

export function subscribeToPartySharedItems(
  rawCode: string,
  onItems: (items: PartySharedItem[]) => void
): () => void {
  const partyCode = normalizePartyCode(rawCode);
  if (!SHARE_CODE_REGEX.test(partyCode)) {
    onItems([]);
    return () => {};
  }
  const q = query(
    collection(db, 'parties', partyCode, 'shared_items'),
    where('partyId', '==', partyCode),
    limit(150)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: PartySharedItem[] = snap.docs
        .map((d) => {
          const data = d.data();
          let summary: SavedBuild['summary'] = {
            primaryStat: '',
            secondaryStat: '',
            massKg: 0,
            costCr: 0,
            rangeM: 0,
            blastM: 0,
            lengthM: 0,
            widthM: 0,
            speedMs: 0,
            sizeMod: 0,
            avSummary: '',
            dvSummary: '',
            speedSummary: '',
          };
          try {
            const parsedSum = JSON.parse(String(data.summaryJson || '{}'));
            if (parsedSum && typeof parsedSum === 'object') {
              summary = { ...summary, ...parsedSum };
            }
          } catch {
            // keep default summary
          }
          return {
            id: String(data.id || d.id),
            partyId: String(data.partyId || partyCode),
            ownerId: String(data.ownerId || ''),
            ownerName: String(data.ownerName || 'Player'),
            folder: sanitizeCharFolder(data.folder),
            kind: data.kind === 'power' ? ('power' as const) : ('item' as const),
            sourceBuildId: String(data.sourceBuildId || d.id),
            name: String(data.name || 'Unnamed Build'),
            category: (String(data.category || 'systems') as BuildCategory),
            subTab: String(data.subTab || ''),
            tl: Number(data.tl || 1),
            summary,
            notes: String(data.notes || ''),
            payloadJson: String(data.payloadJson || '{}'),
            createdAtMs: tsToMs(data.createdAt),
            updatedAtMs: tsToMs(data.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onItems(list);
    },
    (err) => {
      console.warn('Party shared folders snapshot error:', err);
      onItems([]);
    }
  );
}

// ── USER PROFILES, FRIENDS, BLOCKING & DIRECT PARTY INVITES ──────────────────

export interface UserProfileRecord {
  id: string;
  displayName: string;
  about: string;
  avatarData: string;
  discordId: string;
  discordUsername: string;
  updatedAtMs: number;
}

export interface BlockedUserRecord {
  id: string;
  ownerId: string;
  blockedUid: string;
  blockedName: string;
  createdAtMs: number;
}

export interface FriendRequestRecord {
  id: string;
  participants: [string, string];
  fromUid: string;
  fromName: string;
  toUid: string;
  toName: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAtMs: number;
  updatedAtMs: number;
}

export interface PartyInviteRecord {
  id: string;
  participants: [string, string];
  partyCode: string;
  partyName: string;
  fromUid: string;
  fromName: string;
  toUid: string;
  toName: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAtMs: number;
  updatedAtMs: number;
}

export function makeFriendRequestId(uidA: string, uidB: string): string {
  const sorted = [uidA, uidB].map((u) => u.replace(/[^a-zA-Z0-9_-]/g, '')).sort();
  return `fr_${sorted[0].slice(0, 56)}_${sorted[1].slice(0, 56)}`;
}

const userProfileMemCache = new Map<string, { profile: UserProfileRecord | null; fetchedAt: number }>();

export async function getUserProfile(uid: string): Promise<UserProfileRecord | null> {
  if (!auth.currentUser || !ID_REGEX.test(uid)) return null;
  try {
    const snap = await getDoc(doc(db, 'user_profiles', uid));
    if (!snap.exists()) {
      userProfileMemCache.set(uid, { profile: null, fetchedAt: Date.now() });
      return null;
    }
    const d = snap.data();
    const rec: UserProfileRecord = {
      id: String(d.id || snap.id),
      displayName: String(d.displayName || 'Player'),
      about: String(d.about || ''),
      avatarData: String(d.avatarData || ''),
      discordId: String(d.discordId || ''),
      discordUsername: String(d.discordUsername || ''),
      updatedAtMs: tsToMs(d.updatedAt),
    };
    userProfileMemCache.set(uid, { profile: rec, fetchedAt: Date.now() });
    return rec;
  } catch {
    return null;
  }
}

export async function getCachedUserProfile(uid: string, maxAgeMs = 120_000): Promise<UserProfileRecord | null> {
  if (!uid || !ID_REGEX.test(uid)) return null;
  const hit = userProfileMemCache.get(uid);
  if (hit && Date.now() - hit.fetchedAt < maxAgeMs) {
    return hit.profile;
  }
  return getUserProfile(uid);
}

export function peekCachedUserProfile(uid: string): UserProfileRecord | null | undefined {
  return userProfileMemCache.get(uid)?.profile;
}

export async function saveUserProfile(
  uid: string,
  profile: {
    displayName: string;
    about: string;
    avatarData: string;
    discordId?: string;
    discordUsername?: string;
  }
): Promise<UserProfileRecord> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('Sign in with Google first to update your profile.');
  }
  const cleanName = clampStr(profile.displayName || 'Player', 64) || 'Player';
  const cleanAbout = clampStr(profile.about || '', 500);
  const cleanAvatar = String(profile.avatarData || '').trim();
  if (cleanAvatar.length > 218000) {
    throw new Error('Avatar image/GIF exceeds 215 KB limit. Use a smaller file or HTTPS URL.');
  }
  const cleanDiscordId = clampStr(profile.discordId || '', 32);
  const cleanDiscordUsername = clampStr(profile.discordUsername || '', 64);
  const ref = doc(db, 'user_profiles', uid);
  const path = `user_profiles/${uid}`;
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        displayName: cleanName,
        about: cleanAbout,
        avatarData: cleanAvatar,
        discordId: cleanDiscordId,
        discordUsername: cleanDiscordUsername,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: uid,
        displayName: cleanName,
        about: cleanAbout,
        avatarData: cleanAvatar,
        discordId: cleanDiscordId,
        discordUsername: cleanDiscordUsername,
        updatedAt: serverTimestamp(),
      });
    }
    return {
      id: uid,
      displayName: cleanName,
      about: cleanAbout,
      avatarData: cleanAvatar,
      discordId: cleanDiscordId,
      discordUsername: cleanDiscordUsername,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToMyProfile(
  uid: string,
  onProfile: (p: UserProfileRecord | null) => void
): () => void {
  if (!ID_REGEX.test(uid)) {
    onProfile(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'user_profiles', uid),
    (snap) => {
      if (!snap.exists()) {
        onProfile(null);
        return;
      }
      const d = snap.data();
      onProfile({
        id: String(d.id || snap.id),
        displayName: String(d.displayName || 'Player'),
        about: String(d.about || ''),
        avatarData: String(d.avatarData || ''),
        discordId: String(d.discordId || ''),
        discordUsername: String(d.discordUsername || ''),
        updatedAtMs: tsToMs(d.updatedAt),
      });
    },
    () => onProfile(null)
  );
}

export async function blockUser(
  ownerUid: string,
  blockedUid: string,
  blockedName: string
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== ownerUid) {
    throw new Error('Sign in with Google to block users.');
  }
  const cleanTarget = blockedUid.trim();
  if (!ID_REGEX.test(cleanTarget) || cleanTarget === ownerUid) {
    throw new Error('Invalid user ID to block.');
  }
  const path = `users/${ownerUid}/blocked/${cleanTarget}`;
  try {
    await setDoc(doc(db, 'users', ownerUid, 'blocked', cleanTarget), {
      id: cleanTarget,
      ownerId: ownerUid,
      blockedUid: cleanTarget,
      blockedName: clampStr(blockedName || 'Blocked User', 64),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function unblockUser(ownerUid: string, blockedUid: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== ownerUid) return;
  const path = `users/${ownerUid}/blocked/${blockedUid}`;
  try {
    await deleteDoc(doc(db, 'users', ownerUid, 'blocked', blockedUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToBlockedUsers(
  ownerUid: string,
  onBlocked: (list: BlockedUserRecord[]) => void
): () => void {
  if (!ID_REGEX.test(ownerUid)) {
    onBlocked([]);
    return () => {};
  }
  const q = query(
    collection(db, 'users', ownerUid, 'blocked'),
    where('ownerId', '==', ownerUid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: BlockedUserRecord[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            ownerId: String(data.ownerId || ownerUid),
            blockedUid: String(data.blockedUid || d.id),
            blockedName: String(data.blockedName || 'User'),
            createdAtMs: tsToMs(data.createdAt),
          };
        })
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onBlocked(list);
    },
    () => onBlocked([])
  );
}

export async function sendFriendRequest(
  fromUid: string,
  fromName: string,
  toUid: string,
  toName?: string
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== fromUid) {
    throw new Error('Sign in with Google to send friend requests.');
  }
  const cleanTo = toUid.trim();
  if (!ID_REGEX.test(cleanTo) || cleanTo === fromUid) {
    throw new Error('Enter a valid User ID different from your own.');
  }
  const reqId = makeFriendRequestId(fromUid, cleanTo);
  const ref = doc(db, 'friend_requests', reqId);
  const path = `friend_requests/${reqId}`;
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      const st = existing.data()?.status;
      if (st === 'accepted') throw new Error('You are already friends with this user.');
      if (st === 'pending') throw new Error('A friend request is already pending between you.');
      // Re-sending after decline: delete old declined doc first
      await deleteDoc(ref);
    }
    const resolvedName = toName?.trim() || (await getUserProfile(cleanTo))?.displayName || 'Player';
    const sorted = [fromUid, cleanTo].sort() as [string, string];
    await setDoc(ref, {
      id: reqId,
      participants: sorted,
      fromUid,
      fromName: clampStr(fromName || 'Player', 64) || 'Player',
      toUid: cleanTo,
      toName: clampStr(resolvedName, 64),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('already') || error.message.includes('valid'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function respondFriendRequest(
  reqId: string,
  status: 'accepted' | 'declined',
  myDisplayName: string
): Promise<void> {
  if (!auth.currentUser) throw new Error('Sign in with Google first.');
  const path = `friend_requests/${reqId}`;
  try {
    await updateDoc(doc(db, 'friend_requests', reqId), {
      status,
      toName: clampStr(myDisplayName || 'Player', 64),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFriendLink(reqId: string): Promise<void> {
  if (!auth.currentUser) return;
  const path = `friend_requests/${reqId}`;
  try {
    await deleteDoc(doc(db, 'friend_requests', reqId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToFriendRequests(
  uid: string,
  onRecords: (records: FriendRequestRecord[]) => void
): () => void {
  if (!ID_REGEX.test(uid)) {
    onRecords([]);
    return () => {};
  }
  const q = query(
    collection(db, 'friend_requests'),
    where('participants', 'array-contains', uid),
    limit(120)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: FriendRequestRecord[] = snap.docs
        .map((d) => {
          const data = d.data();
          const p = Array.isArray(data.participants) ? data.participants : [String(data.fromUid || ''), String(data.toUid || '')];
          return {
            id: String(data.id || d.id),
            participants: [String(p[0] || ''), String(p[1] || '')] as [string, string],
            fromUid: String(data.fromUid || ''),
            fromName: String(data.fromName || 'Player'),
            toUid: String(data.toUid || ''),
            toName: String(data.toName || 'Player'),
            status: (data.status === 'accepted' || data.status === 'declined' ? data.status : 'pending') as 'pending' | 'accepted' | 'declined',
            createdAtMs: tsToMs(data.createdAt),
            updatedAtMs: tsToMs(data.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onRecords(list);
    },
    () => onRecords([])
  );
}

export async function sendPartyInvite(opts: {
  partyCode: string;
  partyName: string;
  fromUid: string;
  fromName: string;
  toUid: string;
  toName?: string;
}): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== opts.fromUid) {
    throw new Error('Sign in with Google to send party invites.');
  }
  const cleanCode = normalizePartyCode(opts.partyCode);
  const cleanTo = opts.toUid.trim();
  if (!SHARE_CODE_REGEX.test(cleanCode) || !ID_REGEX.test(cleanTo) || cleanTo === opts.fromUid) {
    throw new Error('Invalid party code or target user ID.');
  }
  const inviteId = makeSafeId('pinv');
  const path = `party_invites/${inviteId}`;
  try {
    await setDoc(doc(db, 'party_invites', inviteId), {
      id: inviteId,
      participants: [opts.fromUid, cleanTo].sort(),
      partyCode: cleanCode,
      partyName: clampStr(opts.partyName || cleanCode, MAX_NAME) || cleanCode,
      fromUid: opts.fromUid,
      fromName: clampStr(opts.fromName || 'Player', 64) || 'Player',
      toUid: cleanTo,
      toName: clampStr(opts.toName || 'Player', 64),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function respondPartyInvite(
  inviteId: string,
  status: 'accepted' | 'declined',
  myDisplayName: string
): Promise<void> {
  if (!auth.currentUser) throw new Error('Sign in with Google first.');
  const path = `party_invites/${inviteId}`;
  try {
    await updateDoc(doc(db, 'party_invites', inviteId), {
      status,
      toName: clampStr(myDisplayName || 'Player', 64),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePartyInvite(inviteId: string): Promise<void> {
  if (!auth.currentUser) return;
  try {
    await deleteDoc(doc(db, 'party_invites', inviteId));
  } catch {
    // ignore
  }
}

export function subscribeToPartyInvites(
  uid: string,
  onInvites: (invites: PartyInviteRecord[]) => void
): () => void {
  if (!ID_REGEX.test(uid)) {
    onInvites([]);
    return () => {};
  }
  const q = query(
    collection(db, 'party_invites'),
    where('participants', 'array-contains', uid),
    limit(80)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: PartyInviteRecord[] = snap.docs
        .map((d) => {
          const data = d.data();
          const p = Array.isArray(data.participants) ? data.participants : [String(data.fromUid || ''), String(data.toUid || '')];
          return {
            id: String(data.id || d.id),
            participants: [String(p[0] || ''), String(p[1] || '')] as [string, string],
            partyCode: String(data.partyCode || ''),
            partyName: String(data.partyName || ''),
            fromUid: String(data.fromUid || ''),
            fromName: String(data.fromName || 'Player'),
            toUid: String(data.toUid || ''),
            toName: String(data.toName || 'Player'),
            status: (data.status === 'accepted' || data.status === 'declined' ? data.status : 'pending') as 'pending' | 'accepted' | 'declined',
            createdAtMs: tsToMs(data.createdAt),
            updatedAtMs: tsToMs(data.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onInvites(list);
    },
    () => onInvites([])
  );
}

// ── SPACETIME / TIMELORDS CHARACTER PERSISTENCE (LOCAL + INDEXEDDB MEDIA) ────

export interface SavedSpaceTimeRecord {
  id: string;
  name: string;
  background: string;
  age: string;
  folder: string;
  payloadJson: string;
  createdAtMs: number;
  updatedAtMs: number;
}

const LOCAL_ST_CHARS_KEY = '3g3_spacetime_saved_chars_v1';

export function loadLocalSpaceTimeChars(): SavedSpaceTimeRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_ST_CHARS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((x) => x && typeof x === 'object' && typeof x.id === 'string' && typeof x.payloadJson === 'string')
      .map((x) => ({
        id: String(x.id),
        name: String(x.name || 'Unnamed Operative'),
        background: String(x.background || ''),
        age: String(x.age || ''),
        folder: sanitizeCharFolder(x.folder),
        payloadJson: String(x.payloadJson),
        createdAtMs: Number(x.createdAtMs) || Date.now(),
        updatedAtMs: Number(x.updatedAtMs) || Date.now(),
      }))
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch {
    return [];
  }
}

export const LOCAL_ST_CHARS_CHANGED_EVENT = 'corps-local-spacetime-changed';

function emitLocalSpaceTimeChanged(action: 'upsert' | 'delete', id: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent(LOCAL_ST_CHARS_CHANGED_EVENT, { detail: { action, id } })
    );
  } catch {
    // non-fatal
  }
}

export async function upsertLocalSpaceTimeCharAsync(
  rec: SavedSpaceTimeRecord
): Promise<SavedSpaceTimeRecord[]> {
  const compactPayload = await dehydrateLocalCharacterPayload(`st_${rec.id}`, rec.payloadJson);
  const cleanRec: SavedSpaceTimeRecord = {
    ...rec,
    folder: sanitizeCharFolder(rec.folder),
    payloadJson: compactPayload,
  };
  const all = loadLocalSpaceTimeChars();
  const idx = all.findIndex((c) => c.id === cleanRec.id);
  let next = idx >= 0 ? all.map((c, i) => (i === idx ? cleanRec : c)) : [cleanRec, ...all];
  try {
    localStorage.setItem(LOCAL_ST_CHARS_KEY, JSON.stringify(next));
  } catch {
    next = await Promise.all(
      next.map(async (c) => ({
        ...c,
        payloadJson: await dehydrateLocalCharacterPayload(`st_${c.id}`, c.payloadJson, 64_000),
      }))
    );
    localStorage.setItem(LOCAL_ST_CHARS_KEY, JSON.stringify(next));
  }
  emitLocalSpaceTimeChanged('upsert', cleanRec.id);
  return next;
}

export function deleteLocalSpaceTimeChar(id: string): SavedSpaceTimeRecord[] {
  const next = loadLocalSpaceTimeChars().filter((c) => c.id !== id);
  localStorage.setItem(LOCAL_ST_CHARS_KEY, JSON.stringify(next));
  void deleteLocalMediaByPrefix(`st_${id}`);
  emitLocalSpaceTimeChanged('delete', id);
  return next;
}

export async function hydrateSpaceTimePayload(
  payloadJson: string,
  cloudScope?: CloudMediaScope
): Promise<string> {
  return hydrateCharacterPayloadMedia(payloadJson, cloudScope);
}

/** Detect which RPG system a SavedCharacterRecord payloadJson belongs to */
export function getPayloadSystem(payloadJson: string): 'corps' | 'spacetime' | 'eaba' {
  try {
    const parsed = JSON.parse(payloadJson || '{}') as { system?: unknown };
    if (parsed.system === 'spacetime') return 'spacetime';
    if (parsed.system === 'eaba') return 'eaba';
  } catch {
    // default to corps
  }
  return 'corps';
}

export function toSpaceTimeRecordFromCloud(rec: SavedCharacterRecord): SavedSpaceTimeRecord & { storage: 'cloud' } {
  let background = rec.occupation || '';
  let age = String(rec.age || '');
  try {
    const parsed = JSON.parse(rec.payloadJson || '{}') as { background?: unknown; age?: unknown };
    if (typeof parsed.background === 'string') background = parsed.background;
    if (parsed.age !== undefined && parsed.age !== null) age = String(parsed.age);
  } catch {
    // keep fallbacks
  }
  return {
    id: rec.id,
    name: rec.name || 'Unnamed Operative',
    background,
    age,
    folder: rec.folder || 'SpaceTime',
    payloadJson: rec.payloadJson,
    createdAtMs: rec.createdAtMs,
    updatedAtMs: rec.updatedAtMs,
    storage: 'cloud',
  };
}

export async function saveCloudSpaceTimeChar(
  uid: string,
  rec: SavedSpaceTimeRecord,
  isExistingCloudDoc = false
): Promise<SavedSpaceTimeRecord & { storage: 'cloud' }> {
  const numericAge = Math.max(1, Math.min(999, parseInt(rec.age, 10) || 24));
  const cloudRec: SavedCharacterRecord = {
    id: rec.id,
    ownerId: uid,
    name: rec.name || 'Unnamed Operative',
    occupation: rec.background || 'SpaceTime / TimeLords',
    age: numericAge,
    folder: sanitizeCharFolder(rec.folder || 'SpaceTime'),
    presencePrivacy: 'hidden',
    payloadJson: rec.payloadJson,
    storage: 'cloud',
    createdAtMs: rec.createdAtMs || Date.now(),
    updatedAtMs: Date.now(),
  };
  const saved = await saveCloudCharacter(uid, cloudRec, isExistingCloudDoc);
  return toSpaceTimeRecordFromCloud(saved);
}

export async function deleteCloudSpaceTimeChar(uid: string, id: string): Promise<void> {
  await deleteCloudCharacter(uid, id);
}

// ── EABA CONVERTED CHARACTER STORAGE (LOCAL + CLOUD) ─────────────────────────

export interface SavedEabaRecord {
  id: string;
  name: string;
  sourceSystem: 'spacetime' | 'timelords' | 'corps';
  sourceCharacterName: string;
  payloadJson: string;
  storage?: 'local' | 'cloud';
  createdAtMs: number;
  updatedAtMs: number;
}

const LOCAL_EABA_CHARS_KEY = '3g3_eaba_saved_chars_v1';

export function loadLocalEabaChars(): SavedEabaRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_EABA_CHARS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((x) => x && typeof x === 'object' && typeof x.id === 'string' && typeof x.payloadJson === 'string')
      .map((x) => ({
        id: String(x.id),
        name: String(x.name || 'Converted EABA Character'),
        sourceSystem:
          x.sourceSystem === 'corps' || x.sourceSystem === 'timelords' ? x.sourceSystem : 'spacetime',
        sourceCharacterName: String(x.sourceCharacterName || ''),
        payloadJson: String(x.payloadJson),
        storage: 'local' as const,
        createdAtMs: Number(x.createdAtMs) || Date.now(),
        updatedAtMs: Number(x.updatedAtMs) || Date.now(),
      }))
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch {
    return [];
  }
}

export function upsertLocalEabaChar(rec: SavedEabaRecord): SavedEabaRecord[] {
  const all = loadLocalEabaChars();
  const clean: SavedEabaRecord = { ...rec, storage: 'local', updatedAtMs: Date.now() };
  const idx = all.findIndex((c) => c.id === clean.id);
  const next = idx >= 0 ? all.map((c, i) => (i === idx ? clean : c)) : [clean, ...all];
  localStorage.setItem(LOCAL_EABA_CHARS_KEY, JSON.stringify(next));
  return next;
}

export function deleteLocalEabaChar(id: string): SavedEabaRecord[] {
  const next = loadLocalEabaChars().filter((c) => c.id !== id);
  localStorage.setItem(LOCAL_EABA_CHARS_KEY, JSON.stringify(next));
  return next;
}

export function toEabaRecordFromCloud(rec: SavedCharacterRecord): SavedEabaRecord {
  let sourceSystem: 'spacetime' | 'timelords' | 'corps' = 'spacetime';
  let sourceCharacterName = '';
  try {
    const parsed = JSON.parse(rec.payloadJson || '{}') as {
      sourceSystem?: unknown;
      sourceCharacterName?: unknown;
    };
    if (parsed.sourceSystem === 'corps' || parsed.sourceSystem === 'timelords') {
      sourceSystem = parsed.sourceSystem;
    }
    if (typeof parsed.sourceCharacterName === 'string') {
      sourceCharacterName = parsed.sourceCharacterName;
    }
  } catch {
    // keep defaults
  }
  return {
    id: rec.id,
    name: rec.name || 'Converted EABA Character',
    sourceSystem,
    sourceCharacterName,
    payloadJson: rec.payloadJson,
    storage: 'cloud',
    createdAtMs: rec.createdAtMs,
    updatedAtMs: rec.updatedAtMs,
  };
}

export async function saveCloudEabaChar(
  uid: string,
  rec: SavedEabaRecord,
  isExistingCloudDoc = false
): Promise<SavedEabaRecord> {
  const cloudRec: SavedCharacterRecord = {
    id: rec.id,
    ownerId: uid,
    name: rec.name || 'Converted EABA Character',
    occupation: `EABA (from ${rec.sourceSystem.toUpperCase()})`,
    age: 24,
    folder: 'EABA',
    presencePrivacy: 'hidden',
    payloadJson: rec.payloadJson,
    storage: 'cloud',
    createdAtMs: rec.createdAtMs || Date.now(),
    updatedAtMs: Date.now(),
  };
  const saved = await saveCloudCharacter(uid, cloudRec, isExistingCloudDoc);
  return toEabaRecordFromCloud(saved);
}

// ── CULTURAL SKILL LIMIT PACKS (LOCAL + CLOUD + PARTY) ──────────────────────

const LOCAL_CULTURAL_LIMITS_KEY = 'corps_cultural_limits_v1';

export interface StoredCulturalLimitPack extends CulturalLimitPack {
  storage: 'local' | 'cloud' | 'party';
  updatedAtMs: number;
}

function normalizeCulturalPack(raw: Partial<StoredCulturalLimitPack>, fallbackStorage: 'local' | 'cloud' | 'party'): StoredCulturalLimitPack {
  return {
    id: String(raw.id || makeSafeId('clim')),
    name: String(raw.name || 'Cultural Limit Pack').trim().slice(0, 80) || 'Cultural Limit Pack',
    folder: sanitizeRuleFolder(raw.folder),
    description: String(raw.description || '').slice(0, 300),
    rules: Array.isArray(raw.rules) ? (raw.rules as CulturalSkillLimitRule[]) : [],
    storage: raw.storage || fallbackStorage,
    ownerId: raw.ownerId ? String(raw.ownerId) : undefined,
    ownerName: raw.ownerName ? String(raw.ownerName) : undefined,
    partyId: raw.partyId ? String(raw.partyId) : undefined,
    updatedAtMs: Number(raw.updatedAtMs) || Date.now(),
  };
}

export function loadLocalCulturalLimits(): StoredCulturalLimitPack[] {
  try {
    const raw = localStorage.getItem(LOCAL_CULTURAL_LIMITS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((p) => normalizeCulturalPack(p, 'local'))
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch {
    return [];
  }
}

export function saveLocalCulturalLimits(packs: StoredCulturalLimitPack[]): void {
  try {
    localStorage.setItem(LOCAL_CULTURAL_LIMITS_KEY, JSON.stringify(packs));
  } catch {
    // ignore quota errors
  }
}

function sanitizeDocId(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 80);
  return cleaned || makeSafeId('doc');
}

export function upsertLocalCulturalLimit(pack: CulturalLimitPack): StoredCulturalLimitPack[] {
  const existing = loadLocalCulturalLimits();
  const safeId = sanitizeDocId(pack.id || makeSafeId('clim'));
  const nextItem: StoredCulturalLimitPack = normalizeCulturalPack(
    { ...pack, id: safeId, storage: 'local', updatedAtMs: Date.now() },
    'local'
  );
  const next = [nextItem, ...existing.filter((p) => p.id !== safeId)];
  saveLocalCulturalLimits(next);
  return next;
}

export function deleteLocalCulturalLimit(packId: string): StoredCulturalLimitPack[] {
  const next = loadLocalCulturalLimits().filter((p) => p.id !== packId);
  saveLocalCulturalLimits(next);
  return next;
}

export async function listCloudCulturalLimits(uid: string): Promise<StoredCulturalLimitPack[]> {
  const path = `users/${uid}/cultural_limits`;
  try {
    const q = query(
      collection(db, 'users', uid, 'cultural_limits'),
      where('ownerId', '==', uid),
      limit(60)
    );
    const snap = await withFirestoreTimeout(getDocs(q), 12_000, 'List cultural limits');
    return snap.docs
      .map((d) => {
        const data = d.data();
        let rules: CulturalSkillLimitRule[] = [];
        try {
          const parsed = JSON.parse(String(data.rulesJson || '[]'));
          if (Array.isArray(parsed)) rules = parsed as CulturalSkillLimitRule[];
        } catch {
          rules = [];
        }
        return normalizeCulturalPack(
          {
            id: String(data.id || d.id),
            name: String(data.name || 'Cultural Limit Pack'),
            folder: sanitizeRuleFolder(data.folder),
            description: String(data.description || ''),
            rules,
            ownerId: String(data.ownerId || uid),
            storage: 'cloud',
            updatedAtMs: tsToMs(data.updatedAt),
          },
          'cloud'
        );
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudCulturalLimit(
  uid: string,
  pack: CulturalLimitPack,
  isExistingDoc = false
): Promise<StoredCulturalLimitPack> {
  const safeId = sanitizeDocId(pack.id || makeSafeId('clim'));
  const path = `users/${uid}/cultural_limits/${safeId}`;
  const cleanName = (pack.name || 'Cultural Limit Pack').trim().slice(0, 80) || 'Cultural Limit Pack';
  const cleanFolder = sanitizeRuleFolder(pack.folder);
  const cleanDesc = (pack.description || '').slice(0, 300);
  const rulesJson = JSON.stringify(pack.rules || []);
  if (rulesJson.length > 160000) {
    throw new Error('Cultural limit pack is too large for cloud storage (max 160 KB).');
  }
  const ref = doc(db, 'users', uid, 'cultural_limits', safeId);
  let exists = isExistingDoc;
  if (!exists) {
    try {
      const snap = await getDoc(ref);
      exists = snap.exists();
    } catch {
      exists = false;
    }
  }
  try {
    if (exists) {
      await updateDoc(ref, {
        name: cleanName,
        folder: cleanFolder,
        description: cleanDesc,
        rulesJson,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: safeId,
        ownerId: uid,
        name: cleanName,
        folder: cleanFolder,
        description: cleanDesc,
        rulesJson,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return normalizeCulturalPack(
      {
        ...pack,
        id: safeId,
        name: cleanName,
        folder: cleanFolder,
        description: cleanDesc,
        ownerId: uid,
        storage: 'cloud',
        updatedAtMs: Date.now(),
      },
      'cloud'
    );
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteCloudCulturalLimit(uid: string, packId: string): Promise<void> {
  const path = `users/${uid}/cultural_limits/${packId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'cultural_limits', packId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertPartyCulturalLimit(
  partyCode: string,
  uid: string,
  ownerName: string,
  pack: CulturalLimitPack
): Promise<StoredCulturalLimitPack> {
  const code = normalizePartyCode(partyCode);
  const safeId = sanitizeDocId(pack.id || makeSafeId('clim'));
  const path = `parties/${code}/cultural_limits/${safeId}`;
  const cleanOwner = (ownerName || 'GM').trim().slice(0, 64) || 'GM';
  const cleanName = (pack.name || 'Cultural Limit Pack').trim().slice(0, 80) || 'Cultural Limit Pack';
  const cleanFolder = sanitizeRuleFolder(pack.folder);
  const cleanDesc = (pack.description || '').slice(0, 300);
  const rulesJson = JSON.stringify(pack.rules || []);
  if (rulesJson.length > 160000) {
    throw new Error('Cultural limit pack is too large to apply to a party (max 160 KB).');
  }
  const ref = doc(db, 'parties', code, 'cultural_limits', safeId);
  let exists = false;
  try {
    const snap = await getDoc(ref);
    exists = snap.exists();
  } catch {
    exists = false;
  }
  try {
    if (exists) {
      await updateDoc(ref, {
        ownerName: cleanOwner,
        name: cleanName,
        folder: cleanFolder,
        description: cleanDesc,
        rulesJson,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: safeId,
        partyId: code,
        ownerId: uid,
        ownerName: cleanOwner,
        name: cleanName,
        folder: cleanFolder,
        description: cleanDesc,
        rulesJson,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return normalizeCulturalPack(
      {
        ...pack,
        id: safeId,
        name: cleanName,
        folder: cleanFolder,
        description: cleanDesc,
        ownerId: uid,
        ownerName: cleanOwner,
        partyId: code,
        storage: 'party',
        updatedAtMs: Date.now(),
      },
      'party'
    );
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deletePartyCulturalLimit(partyCode: string, packId: string): Promise<void> {
  const code = normalizePartyCode(partyCode);
  const path = `parties/${code}/cultural_limits/${packId}`;
  try {
    await deleteDoc(doc(db, 'parties', code, 'cultural_limits', packId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToPartyCulturalLimits(
  rawCode: string,
  onPacks: (packs: StoredCulturalLimitPack[]) => void
): () => void {
  const partyCode = normalizePartyCode(rawCode);
  if (!SHARE_CODE_REGEX.test(partyCode)) {
    onPacks([]);
    return () => {};
  }
  const q = query(
    collection(db, 'parties', partyCode, 'cultural_limits'),
    where('partyId', '==', partyCode),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          let rules: CulturalSkillLimitRule[] = [];
          try {
            const parsed = JSON.parse(String(data.rulesJson || '[]'));
            if (Array.isArray(parsed)) rules = parsed as CulturalSkillLimitRule[];
          } catch {
            rules = [];
          }
          return normalizeCulturalPack(
            {
              id: String(data.id || d.id),
              name: String(data.name || 'Party Cultural Limits'),
              folder: sanitizeRuleFolder(data.folder),
              description: String(data.description || ''),
              rules,
              ownerId: String(data.ownerId || ''),
              ownerName: String(data.ownerName || 'GM'),
              partyId: String(data.partyId || partyCode),
              storage: 'party',
              updatedAtMs: tsToMs(data.updatedAt),
            },
            'party'
          );
        })
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onPacks(list);
    },
    (err) => {
      console.warn('Party cultural limits snapshot error:', err);
      onPacks([]);
    }
  );
}

// ── DUTY PACKAGES (LOCAL + CLOUD + PARTY) ───────────────────────────────────

const LOCAL_DUTY_PACKAGES_KEY = 'corps_duty_packages_v1';

export interface StoredDutyPackage extends DutyPackage {
  storage: 'local' | 'cloud' | 'party';
  updatedAtMs: number;
}

function normalizeDutyPackage(raw: Partial<StoredDutyPackage>, fallbackStorage: 'local' | 'cloud' | 'party'): StoredDutyPackage {
  return {
    id: String(raw.id || makeSafeId('duty')),
    name: String(raw.name || 'Duty Package').trim().slice(0, 80) || 'Duty Package',
    organization: String(raw.organization || '').slice(0, 80),
    folder: sanitizeRuleFolder(raw.folder),
    description: String(raw.description || '').slice(0, 300),
    apCost: Math.max(-50, Math.min(50, Math.round(Number(raw.apCost) || 0))),
    spCost: Math.max(-50, Math.min(50, Math.round(Number(raw.spCost) || 0))),
    entries: Array.isArray(raw.entries) ? (raw.entries as DutyPackageEntry[]) : [],
    extraNotes: String(raw.extraNotes || '').slice(0, 500),
    storage: raw.storage || fallbackStorage,
    ownerId: raw.ownerId ? String(raw.ownerId) : undefined,
    ownerName: raw.ownerName ? String(raw.ownerName) : undefined,
    partyId: raw.partyId ? String(raw.partyId) : undefined,
    updatedAtMs: Number(raw.updatedAtMs) || Date.now(),
  };
}

export function loadLocalDutyPackages(): StoredDutyPackage[] {
  try {
    const raw = localStorage.getItem(LOCAL_DUTY_PACKAGES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((p) => normalizeDutyPackage(p, 'local'))
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch {
    return [];
  }
}

export function saveLocalDutyPackages(pkgs: StoredDutyPackage[]): void {
  try {
    localStorage.setItem(LOCAL_DUTY_PACKAGES_KEY, JSON.stringify(pkgs));
  } catch {
    // ignore quota errors
  }
}

export function upsertLocalDutyPackage(pkg: DutyPackage): StoredDutyPackage[] {
  const existing = loadLocalDutyPackages();
  const safeId = sanitizeDocId(pkg.id || makeSafeId('duty'));
  const nextItem: StoredDutyPackage = normalizeDutyPackage(
    { ...pkg, id: safeId, storage: 'local', updatedAtMs: Date.now() },
    'local'
  );
  const next = [nextItem, ...existing.filter((p) => p.id !== safeId)];
  saveLocalDutyPackages(next);
  return next;
}

export function deleteLocalDutyPackage(pkgId: string): StoredDutyPackage[] {
  const next = loadLocalDutyPackages().filter((p) => p.id !== pkgId);
  saveLocalDutyPackages(next);
  return next;
}

export async function listCloudDutyPackages(uid: string): Promise<StoredDutyPackage[]> {
  const path = `users/${uid}/duty_packages`;
  try {
    const q = query(
      collection(db, 'users', uid, 'duty_packages'),
      where('ownerId', '==', uid),
      limit(60)
    );
    const snap = await withFirestoreTimeout(getDocs(q), 12_000, 'List duty packages');
    return snap.docs
      .map((d) => {
        const data = d.data();
        let entries: DutyPackageEntry[] = [];
        try {
          const parsed = JSON.parse(String(data.entriesJson || '[]'));
          if (Array.isArray(parsed)) entries = parsed as DutyPackageEntry[];
        } catch {
          entries = [];
        }
        return normalizeDutyPackage(
          {
            id: String(data.id || d.id),
            name: String(data.name || 'Duty Package'),
            organization: String(data.organization || ''),
            folder: sanitizeRuleFolder(data.folder),
            description: String(data.description || ''),
            apCost: Number(data.apCost) || 0,
            spCost: Number(data.spCost) || 0,
            entries,
            extraNotes: String(data.extraNotes || ''),
            ownerId: String(data.ownerId || uid),
            storage: 'cloud',
            updatedAtMs: tsToMs(data.updatedAt),
          },
          'cloud'
        );
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudDutyPackage(
  uid: string,
  pkg: DutyPackage,
  isExistingDoc = false
): Promise<StoredDutyPackage> {
  const safeId = sanitizeDocId(pkg.id || makeSafeId('duty'));
  const path = `users/${uid}/duty_packages/${safeId}`;
  const cleanName = (pkg.name || 'Duty Package').trim().slice(0, 80) || 'Duty Package';
  const cleanOrg = (pkg.organization || '').slice(0, 80);
  const cleanFolder = sanitizeRuleFolder(pkg.folder);
  const cleanDesc = (pkg.description || '').slice(0, 300);
  const apCost = Math.max(-50, Math.min(50, Math.round(Number(pkg.apCost) || 0)));
  const spCost = Math.max(-50, Math.min(50, Math.round(Number(pkg.spCost) || 0)));
  const extraNotes = (pkg.extraNotes || '').slice(0, 500);
  const entriesJson = JSON.stringify(pkg.entries || []);
  if (entriesJson.length > 120000) {
    throw new Error('Duty package is too large for cloud storage (max 120 KB).');
  }
  const ref = doc(db, 'users', uid, 'duty_packages', safeId);
  let exists = isExistingDoc;
  if (!exists) {
    try {
      const snap = await getDoc(ref);
      exists = snap.exists();
    } catch {
      exists = false;
    }
  }
  try {
    if (exists) {
      await updateDoc(ref, {
        name: cleanName,
        organization: cleanOrg,
        folder: cleanFolder,
        description: cleanDesc,
        apCost,
        spCost,
        entriesJson,
        extraNotes,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: safeId,
        ownerId: uid,
        name: cleanName,
        organization: cleanOrg,
        folder: cleanFolder,
        description: cleanDesc,
        apCost,
        spCost,
        entriesJson,
        extraNotes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return normalizeDutyPackage(
      {
        ...pkg,
        id: safeId,
        name: cleanName,
        organization: cleanOrg,
        folder: cleanFolder,
        description: cleanDesc,
        apCost,
        spCost,
        extraNotes,
        ownerId: uid,
        storage: 'cloud',
        updatedAtMs: Date.now(),
      },
      'cloud'
    );
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteCloudDutyPackage(uid: string, pkgId: string): Promise<void> {
  const path = `users/${uid}/duty_packages/${pkgId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'duty_packages', pkgId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertPartyDutyPackage(
  partyCode: string,
  uid: string,
  ownerName: string,
  pkg: DutyPackage
): Promise<StoredDutyPackage> {
  const code = normalizePartyCode(partyCode);
  const safeId = sanitizeDocId(pkg.id || makeSafeId('duty'));
  const path = `parties/${code}/duty_packages/${safeId}`;
  const cleanOwner = (ownerName || 'GM').trim().slice(0, 64) || 'GM';
  const cleanName = (pkg.name || 'Duty Package').trim().slice(0, 80) || 'Duty Package';
  const cleanOrg = (pkg.organization || '').slice(0, 80);
  const cleanFolder = sanitizeRuleFolder(pkg.folder);
  const cleanDesc = (pkg.description || '').slice(0, 300);
  const apCost = Math.max(-50, Math.min(50, Math.round(Number(pkg.apCost) || 0)));
  const spCost = Math.max(-50, Math.min(50, Math.round(Number(pkg.spCost) || 0)));
  const extraNotes = (pkg.extraNotes || '').slice(0, 500);
  const entriesJson = JSON.stringify(pkg.entries || []);
  if (entriesJson.length > 120000) {
    throw new Error('Duty package is too large to publish to a party (max 120 KB).');
  }
  const ref = doc(db, 'parties', code, 'duty_packages', safeId);
  let exists = false;
  try {
    const snap = await getDoc(ref);
    exists = snap.exists();
  } catch {
    exists = false;
  }
  try {
    if (exists) {
      await updateDoc(ref, {
        ownerName: cleanOwner,
        name: cleanName,
        organization: cleanOrg,
        folder: cleanFolder,
        description: cleanDesc,
        apCost,
        spCost,
        entriesJson,
        extraNotes,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: safeId,
        partyId: code,
        ownerId: uid,
        ownerName: cleanOwner,
        name: cleanName,
        organization: cleanOrg,
        folder: cleanFolder,
        description: cleanDesc,
        apCost,
        spCost,
        entriesJson,
        extraNotes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return normalizeDutyPackage(
      {
        ...pkg,
        id: safeId,
        name: cleanName,
        organization: cleanOrg,
        folder: cleanFolder,
        description: cleanDesc,
        apCost,
        spCost,
        extraNotes,
        ownerId: uid,
        ownerName: cleanOwner,
        partyId: code,
        storage: 'party',
        updatedAtMs: Date.now(),
      },
      'party'
    );
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deletePartyDutyPackage(partyCode: string, pkgId: string): Promise<void> {
  const code = normalizePartyCode(partyCode);
  const path = `parties/${code}/duty_packages/${pkgId}`;
  try {
    await deleteDoc(doc(db, 'parties', code, 'duty_packages', pkgId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToPartyDutyPackages(
  rawCode: string,
  onPackages: (pkgs: StoredDutyPackage[]) => void
): () => void {
  const partyCode = normalizePartyCode(rawCode);
  if (!SHARE_CODE_REGEX.test(partyCode)) {
    onPackages([]);
    return () => {};
  }
  const q = query(
    collection(db, 'parties', partyCode, 'duty_packages'),
    where('partyId', '==', partyCode),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          let entries: DutyPackageEntry[] = [];
          try {
            const parsed = JSON.parse(String(data.entriesJson || '[]'));
            if (Array.isArray(parsed)) entries = parsed as DutyPackageEntry[];
          } catch {
            entries = [];
          }
          return normalizeDutyPackage(
            {
              id: String(data.id || d.id),
              name: String(data.name || 'Party Duty Package'),
              organization: String(data.organization || ''),
              folder: sanitizeRuleFolder(data.folder),
              description: String(data.description || ''),
              apCost: Number(data.apCost) || 0,
              spCost: Number(data.spCost) || 0,
              entries,
              extraNotes: String(data.extraNotes || ''),
              ownerId: String(data.ownerId || ''),
              ownerName: String(data.ownerName || 'GM'),
              partyId: String(data.partyId || partyCode),
              storage: 'party',
              updatedAtMs: tsToMs(data.updatedAt),
            },
            'party'
          );
        })
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onPackages(list);
    },
    (err) => {
      console.warn('Party duty packages snapshot error:', err);
      onPackages([]);
    }
  );
}

// ── LIVE PARTY COMBAT & INITIATIVE TRACKER (/parties/{partyCode}/combat_state/current & gm_private) ─

export type PartyCombatant = CorpsCombatantState;

export interface PartyCombatTrackerState {
  id: 'current' | 'gm_private';
  partyId: string;
  active: boolean;
  phase: 'setup' | 'awaiting_skills' | 'in_progress' | 'paused';
  scope: CorpsCombatScope;
  includedCharIds: string[];
  gmPrivateMode: boolean;
  hideEntireCombatFromPlayers: boolean;
  gmUid: string;
  round: number;
  currentSegment: number;
  maxSegment: number;
  turnIndex: number;
  elapsedSeconds: number;
  syncClock: boolean;
  announceInChat: boolean;
  combatants: PartyCombatant[];
  log: CorpsCombatLogEntry[];
  fightMode?: 'real' | 'competitive';
  updatedByUid: string;
  updatedByName: string;
  updatedAtMs: number;
}

function sanitizeCombatantForFirestore(c: Partial<PartyCombatant>): Record<string, unknown> {
  const norm = createDefaultCombatant({
    ...c,
    id: clampStr(c.id || makeSafeId('cbt'), 64) || makeSafeId('cbt'),
    name: clampStr(c.name || 'Combatant', 80) || 'Combatant',
  });
  const role = norm.role === 'pc' || norm.role === 'enemy' || norm.role === 'ally' ? norm.role : 'npc';
  const validStatuses: CorpsCombatStatus[] = ['active', 'stunned', 'unconscious', 'down', 'dead', 'fled'];
  const status: CorpsCombatStatus = validStatuses.includes(norm.status) ? norm.status : 'active';
  const validStances: CorpsCombatStance[] = ['standing', 'kneeling', 'prone', 'running'];
  const stance: CorpsCombatStance = validStances.includes(norm.stance) ? norm.stance : 'standing';
  const validArcs: CorpsCombatArc[] = ['front', 'side', 'side_right_longarm', 'side_left_longarm', 'rear'];
  const arc: CorpsCombatArc = validArcs.includes(norm.arc) ? norm.arc : 'front';
  const validDefs: CorpsCombatDefenseMode[] = ['none', 'dodge', 'martial_dodge', 'retreat'];
  const defenseMode: CorpsCombatDefenseMode = validDefs.includes(norm.defenseMode) ? norm.defenseMode : 'none';
  const validWDefs: CorpsCombatWeaponDefense[] = ['none', 'block', 'parry', 'called_block'];
  const weaponDefense: CorpsCombatWeaponDefense = validWDefs.includes(norm.weaponDefense) ? norm.weaponDefense : 'none';

  const cleanConditions = (Array.isArray(norm.conditions) ? norm.conditions : []).slice(0, 16).map((cond) => ({
    id: clampStr(cond.id || makeSafeId('cond'), 48),
    kind: clampStr(cond.kind || 'stunned', 32),
    label: clampStr(cond.label || 'Condition', 48),
    penalty: Math.max(-20, Math.min(20, Math.round(Number(cond.penalty) || 0))),
    remainingSec:
      typeof cond.remainingSec === 'number' && Number.isFinite(cond.remainingSec)
        ? Math.max(0, Math.min(86400, Math.round(cond.remainingSec)))
        : null,
    note: clampStr(cond.note || '', 120),
  }));

  const cleanSkills = (Array.isArray(norm.availableSkills) ? norm.availableSkills : []).slice(0, 64).map((sk) => ({
    name: clampStr(sk.name || 'Skill', 64),
    level: Math.max(-10, Math.min(50, Math.round(Number(sk.level) || 0))),
    attr: clampStr(sk.attr || '', 12),
    tier: sk.tier || 'primary',
    parentSkill: clampStr(sk.parentSkill || '', 64),
    weaponName: clampStr(sk.weaponName || '', 64),
    weaponInitMod: Math.max(-20, Math.min(20, Math.round(Number(sk.weaponInitMod) || 0))),
    weaponSkillMod: Math.max(-10, Math.min(10, Math.round(Number(sk.weaponSkillMod) || 0))),
    weaponAv: Math.max(0, Math.min(50, Math.round(Number(sk.weaponAv) || 0))),
    twoHandedCapable: Boolean(sk.twoHandedCapable),
    isUntrainedAptitude: Boolean(sk.isUntrainedAptitude),
    dvSummary: clampStr(sk.dvSummary || '', 40),
  }));

  const cleanActiveDefenses = (Array.isArray(norm.activeDefenses) ? norm.activeDefenses : []).slice(0, 12).map((d) => ({
    id: clampStr(d.id || makeSafeId('def'), 48),
    kind: d.kind === 'parry' || d.kind === 'called_block' ? d.kind : 'block',
    skillName: clampStr(d.skillName || 'Block', 64),
    skillLevel: Math.max(0, Math.min(50, Math.round(Number(d.skillLevel) || 0))),
    weaponName: clampStr(d.weaponName || '', 64),
    weaponInitMod: Math.max(-20, Math.min(20, Math.round(Number(d.weaponInitMod) || 0))),
    weaponDv: Math.max(0, Math.min(100, Math.round(Number(d.weaponDv) || 0))),
    weaponDmgClass: d.weaponDmgClass === 'C' || d.weaponDmgClass === 'N' ? d.weaponDmgClass : 'L',
    weaponAv: Math.max(0, Math.min(50, Math.round(Number(d.weaponAv) || 0))),
    shieldAv: Math.max(0, Math.min(50, Math.round(Number(d.shieldAv) || 0))),
    shieldBlockBonus: Math.max(0, Math.min(20, Math.round(Number(d.shieldBlockBonus) || 0))),
    isWeaponOrShield: Boolean(d.isWeaponOrShield),
    calledLocation: clampStr(d.calledLocation || '', 32),
    limb: d.limb === 'rArm' || d.limb === 'lArm' || d.limb === 'both_arms' ? d.limb : 'rArm',
    comboPenalty: Boolean(d.comboPenalty),
    carriedOver: Boolean(d.carriedOver),
  }));

  const cleanLocImp: Record<string, { highest: number; count: number; total: number }> = {};
  if (norm.locImp && typeof norm.locImp === 'object') {
    for (const [k, v] of Object.entries(norm.locImp)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        const n = Math.max(0, Math.min(20, Math.round(v)));
        cleanLocImp[k] = { highest: n, count: n > 0 ? 1 : 0, total: n };
      } else if (v && typeof v === 'object') {
        const h = Math.max(0, Math.min(20, Math.round(Number(v.highest) || 0)));
        const cnt = h > 0 ? Math.max(1, Math.min(20, Math.round(Number(v.count) || 1))) : 0;
        const tot = Math.max(0, Math.min(30, Math.round(Number(v.total) || (h > 0 ? h + Math.max(0, cnt - 1) : 0))));
        cleanLocImp[k] = { highest: h, count: cnt, total: tot };
      }
    }
  }

  return {
    id: norm.id,
    name: norm.name,
    role,
    ownerUid: clampStr(norm.ownerUid || '', 128),
    charId: clampStr(norm.charId || '', 64),
    hiddenFromPlayers: Boolean(norm.hiddenFromPlayers),
    openingSkillName: clampStr(norm.openingSkillName || 'Awareness / Ready', 64),
    openingSkillLevel: Math.max(-10, Math.min(50, Math.round(Number(norm.openingSkillLevel) || 0))),
    weaponInitMod: Math.max(-20, Math.min(20, Math.round(Number(norm.weaponInitMod) || 0))),
    weaponSkillMod: Math.max(-10, Math.min(10, Math.round(Number(norm.weaponSkillMod) || 0))),
    skillDeclared: Boolean(norm.skillDeclared),
    impairmentPenalty: Math.max(0, Math.min(30, Math.round(Number(norm.impairmentPenalty) || 0))),
    readying: Boolean(norm.readying),
    heldBonus: Boolean(norm.heldBonus),
    arc,
    miscInitMod: Math.max(-20, Math.min(20, Math.round(Number(norm.miscInitMod) || 0))),
    initiative: Math.max(0, Math.min(200, Math.round(Number(norm.initiative) || 0))),
    initMod: Math.max(-50, Math.min(100, Math.round(Number(norm.initMod) || 0))),
    nextActionSegment:
      norm.nextActionSegment === null
        ? null
        : Math.max(0, Math.min(200, Math.round(Number(norm.nextActionSegment) || 0))),
    actionsTakenThisTurn: Math.max(0, Math.min(20, Math.round(Number(norm.actionsTakenThisTurn) || 0))),
    holdingAction: Boolean(norm.holdingAction),
    baseDefense: Math.max(0, Math.min(50, Math.round(Number(norm.baseDefense) || 0))),
    aglAttr: Math.max(1, Math.min(100, Math.round(Number(norm.aglAttr) || 6))),
    dodgeSkill: Math.max(0, Math.min(50, Math.round(Number(norm.dodgeSkill) || 0))),
    blockSkill: Math.max(0, Math.min(50, Math.round(Number(norm.blockSkill) || 0))),
    defenseMode,
    weaponDefense,
    calledBlockLocation: clampStr(norm.calledBlockLocation || '', 32),
    activeDefenses: cleanActiveDefenses,
    dodgeAllocated: norm.dodgeAllocated !== undefined ? Math.max(0, Math.min(50, Math.round(Number(norm.dodgeAllocated) || 0))) : 0,
    retreatActive: Boolean(norm.retreatActive),
    dodgeCarriedOver: Boolean(norm.dodgeCarriedOver),
    dodgeExpirySegment:
      typeof norm.dodgeExpirySegment === 'number' && Number.isFinite(norm.dodgeExpirySegment)
        ? Math.max(0, Math.min(200, Math.round(norm.dodgeExpirySegment)))
        : null,
    martialArtsSkill: Math.max(0, Math.min(50, Math.round(Number(norm.martialArtsSkill) || 0))),
    carryoverDefense: Math.max(0, Math.min(50, Math.round(Number(norm.carryoverDefense) || 0))),
    stance,
    gatheringKiSegments: Math.max(0, Math.min(30, Math.round(Number(norm.gatheringKiSegments) || 0))),
    gatheringKiMax: Math.max(0, Math.min(30, Math.round(Number(norm.gatheringKiMax) || 6))),
    aimSeconds: Math.max(0, Math.min(3600, Math.round(Number(norm.aimSeconds) || 0))),
    braced: Boolean(norm.braced),
    combinationActive: Boolean(norm.combinationActive),
    feintActive: Boolean(norm.feintActive),
    status,
    nl: Math.max(0, Math.min(999, Math.round(Number(norm.nl) || 0))),
    lt: Math.max(0, Math.min(999, Math.round(Number(norm.lt) || 0))),
    imp: Math.max(0, Math.min(20, Math.round(Number(norm.imp) || 0))),
    turnShock: Boolean(norm.turnShock),
    turnShockHighest: Math.max(0, Math.min(30, Math.round(Number(norm.turnShockHighest) || 0))),
    turnShockHitCount: Math.max(0, Math.min(30, Math.round(Number(norm.turnShockHitCount) || 0))),
    turnShockValue: Math.max(0, Math.min(50, Math.round(Number(norm.turnShockValue) || 0))),
    bleeding: Boolean(norm.bleeding),
    handedness: norm.handedness === 'right' || norm.handedness === 'left' ? norm.handedness : '',
    ambidexterityOffset: Math.max(0, Math.min(2, Math.round(Number(norm.ambidexterityOffset) || 0))),
    painTolerance: Math.max(0, Math.min(20, Math.round(Number(norm.painTolerance) || 0))),
    wilAttr: Math.max(1, Math.min(50, Math.round(Number(norm.wilAttr ?? 5) || 5))),
    strAttr: Math.max(1, Math.min(50, Math.round(Number(norm.strAttr ?? 5) || 5))),
    armorSoak: Math.max(0, Math.min(50, Math.round(Number(norm.armorSoak) || 0))),
    armorBt: Math.max(0, Math.min(50, Math.round(Number(norm.armorBt) || 0))),
    locImp: cleanLocImp,
    conditions: cleanConditions,
    notes: clampStr(norm.notes || '', 240),
    availableSkills: cleanSkills,
  };
}

function hydrateCombatStateDoc(
  docId: 'current' | 'gm_private',
  partyCode: string,
  d: Record<string, unknown>
): PartyCombatTrackerState {
  const rawList = Array.isArray(d.combatants) ? d.combatants : [];
  const combatants: PartyCombatant[] = rawList.map((raw) => {
    const c = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    return createDefaultCombatant({
      id: String(c.id || makeSafeId('cbt')),
      name: String(c.name || 'Combatant'),
      role: (c.role === 'pc' || c.role === 'enemy' || c.role === 'ally' ? c.role : 'npc') as PartyCombatant['role'],
      ownerUid: String(c.ownerUid || ''),
      charId: String(c.charId || ''),
      hiddenFromPlayers: Boolean(c.hiddenFromPlayers),
      openingSkillName: String(c.openingSkillName || 'Awareness / Ready'),
      openingSkillLevel: Number(c.openingSkillLevel ?? c.initMod ?? 5) || 0,
      weaponInitMod: Number(c.weaponInitMod) || 0,
      weaponSkillMod: Number(c.weaponSkillMod) || 0,
      skillDeclared: c.skillDeclared !== undefined ? Boolean(c.skillDeclared) : true,
      impairmentPenalty: Number(c.impairmentPenalty ?? c.imp) || 0,
      readying: Boolean(c.readying),
      heldBonus: Boolean(c.heldBonus),
      arc: (c.arc as CorpsCombatArc) || 'front',
      miscInitMod: Number(c.miscInitMod) || 0,
      initiative: Number(c.initiative) || 0,
      initMod: Number(c.initMod ?? c.openingSkillLevel ?? 5) || 0,
      nextActionSegment:
        c.nextActionSegment === null
          ? null
          : c.nextActionSegment !== undefined
            ? Number(c.nextActionSegment) || 0
            : Number(c.initiative) || 0,
      actionsTakenThisTurn: Number(c.actionsTakenThisTurn) || 0,
      holdingAction: Boolean(c.holdingAction),
      baseDefense: Number(c.baseDefense ?? 3) || 3,
      aglAttr: Number(c.aglAttr ?? 6) || 6,
      dodgeSkill: Number(c.dodgeSkill) || 0,
      blockSkill: Number(c.blockSkill) || 0,
      defenseMode: (c.defenseMode as CorpsCombatDefenseMode) || 'none',
      weaponDefense: (c.weaponDefense as CorpsCombatWeaponDefense) || 'none',
      calledBlockLocation: String(c.calledBlockLocation || ''),
      activeDefenses: Array.isArray(c.activeDefenses)
        ? (c.activeDefenses as PartyCombatant['activeDefenses'])
        : [],
      dodgeAllocated: c.dodgeAllocated !== undefined ? Number(c.dodgeAllocated) || 0 : undefined,
      retreatActive: Boolean(c.retreatActive),
      dodgeCarriedOver: Boolean(c.dodgeCarriedOver),
      dodgeExpirySegment: typeof c.dodgeExpirySegment === 'number' ? c.dodgeExpirySegment : null,
      martialArtsSkill: c.martialArtsSkill !== undefined ? Number(c.martialArtsSkill) || 0 : undefined,
      carryoverDefense: Number(c.carryoverDefense) || 0,
      stance: (c.stance as CorpsCombatStance) || 'standing',
      gatheringKiSegments: Number(c.gatheringKiSegments) || 0,
      gatheringKiMax: Number(c.gatheringKiMax ?? 6) || 6,
      aimSeconds: Number(c.aimSeconds) || 0,
      braced: Boolean(c.braced),
      combinationActive: Boolean(c.combinationActive),
      feintActive: Boolean(c.feintActive),
      status: (c.status as CorpsCombatStatus) || 'active',
      nl: Number(c.nl) || 0,
      lt: Number(c.lt) || 0,
      imp: Number(c.imp) || 0,
      turnShock: Boolean(c.turnShock),
      turnShockHighest: Number(c.turnShockHighest) || 0,
      turnShockHitCount: Number(c.turnShockHitCount) || 0,
      turnShockValue: Number(c.turnShockValue) || 0,
      bleeding: Boolean(c.bleeding),
      handedness: c.handedness === 'right' || c.handedness === 'left' ? c.handedness : '',
      ambidexterityOffset: Number(c.ambidexterityOffset) || 0,
      painTolerance: Number(c.painTolerance) || 0,
      wilAttr: c.wilAttr !== undefined ? Number(c.wilAttr) || 5 : undefined,
      strAttr: c.strAttr !== undefined ? Number(c.strAttr) || 5 : undefined,
      armorSoak: c.armorSoak !== undefined ? Number(c.armorSoak) || 0 : undefined,
      armorBt: c.armorBt !== undefined ? Number(c.armorBt) || 0 : undefined,
      locImp:
        c.locImp && typeof c.locImp === 'object'
          ? (c.locImp as PartyCombatant['locImp'])
          : undefined,
      conditions: Array.isArray(c.conditions) ? (c.conditions as CorpsCombatCondition[]) : [],
      notes: String(c.notes || ''),
      availableSkills: Array.isArray(c.availableSkills) ? (c.availableSkills as PartyCombatant['availableSkills']) : undefined,
    });
  });

  const rawLog = Array.isArray(d.log) ? d.log : [];
  const log: CorpsCombatLogEntry[] = rawLog
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
    .slice(0, 60)
    .map((entry) => ({
      id: String(entry.id || makeSafeId('clog')),
      round: Number(entry.round) || 1,
      segment: Number(entry.segment) || 0,
      timestampMs: Number(entry.timestampMs) || Date.now(),
      actorName: String(entry.actorName || 'System'),
      text: String(entry.text || ''),
      gmOnly: Boolean(entry.gmOnly),
    }));

  const maxSeg = Number.isFinite(Number(d.maxSegment))
    ? Math.max(0, Number(d.maxSegment))
    : combatants.reduce((mx, c) => Math.max(mx, c.initiative), 0);
  const curSeg = Number.isFinite(Number(d.currentSegment))
    ? Math.max(0, Number(d.currentSegment))
    : maxSeg;

  return {
    id: docId,
    partyId: String(d.partyId || partyCode),
    active: Boolean(d.active),
    phase:
      d.phase === 'setup' || d.phase === 'awaiting_skills' || d.phase === 'in_progress' || d.phase === 'paused'
        ? d.phase
        : d.active
          ? 'in_progress'
          : 'setup',
    scope:
      d.scope === 'all_party' || d.scope === 'selected_party' || d.scope === 'solo'
        ? d.scope
        : 'all_party',
    includedCharIds: Array.isArray(d.includedCharIds)
      ? d.includedCharIds.filter((s): s is string => typeof s === 'string').slice(0, 40)
      : [],
    gmPrivateMode: Boolean(d.gmPrivateMode),
    hideEntireCombatFromPlayers: Boolean(d.hideEntireCombatFromPlayers),
    gmUid: String(d.gmUid || ''),
    round: Math.max(1, Number(d.round) || 1),
    currentSegment: curSeg,
    maxSegment: maxSeg,
    turnIndex: Math.max(0, Number(d.turnIndex) || 0),
    elapsedSeconds: Math.max(0, Number(d.elapsedSeconds) || 0),
    syncClock: d.syncClock !== undefined ? Boolean(d.syncClock) : true,
    announceInChat: Boolean(d.announceInChat),
    fightMode: d.fightMode === 'competitive' ? 'competitive' : 'real',
    combatants,
    log,
    updatedByUid: String(d.updatedByUid || ''),
    updatedByName: String(d.updatedByName || 'GM'),
    updatedAtMs: tsToMs(d.updatedAt),
  };
}

function buildCombatFirestorePayload(
  docId: 'current' | 'gm_private',
  partyCode: string,
  state: Omit<PartyCombatTrackerState, 'id' | 'partyId' | 'updatedAtMs'>,
  combatants: PartyCombatant[],
  log: CorpsCombatLogEntry[]
): Record<string, unknown> {
  const cleanCombatants = (combatants || []).slice(0, 60).map(sanitizeCombatantForFirestore);
  const cleanLog = (log || []).slice(0, 60).map((entry) => ({
    id: clampStr(entry.id || makeSafeId('clog'), 48),
    round: Math.max(1, Math.min(9999, Math.round(Number(entry.round) || 1))),
    segment: Math.max(0, Math.min(200, Math.round(Number(entry.segment) || 0))),
    timestampMs: Math.max(0, Math.round(Number(entry.timestampMs) || Date.now())),
    actorName: clampStr(entry.actorName || 'System', 80),
    text: clampStr(entry.text || '', 240),
    gmOnly: Boolean(entry.gmOnly),
  }));
  const cleanIncluded = (state.includedCharIds || [])
    .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    .slice(0, 40)
    .map((s) => clampStr(s, 64));

  return {
    id: docId,
    partyId: partyCode,
    active: Boolean(state.active),
    phase:
      state.phase === 'setup' || state.phase === 'awaiting_skills' || state.phase === 'in_progress' || state.phase === 'paused'
        ? state.phase
        : 'setup',
    scope:
      state.scope === 'all_party' || state.scope === 'selected_party' || state.scope === 'solo'
        ? state.scope
        : 'all_party',
    includedCharIds: cleanIncluded,
    gmPrivateMode: Boolean(state.gmPrivateMode),
    hideEntireCombatFromPlayers: Boolean(state.hideEntireCombatFromPlayers),
    gmUid: clampStr(state.gmUid || '', 128),
    round: Math.max(1, Math.min(9999, Math.round(Number(state.round) || 1))),
    currentSegment: Math.max(0, Math.min(200, Math.round(Number(state.currentSegment) || 0))),
    maxSegment: Math.max(0, Math.min(200, Math.round(Number(state.maxSegment) || 0))),
    turnIndex: Math.max(0, Math.min(60, Math.round(Number(state.turnIndex) || 0))),
    elapsedSeconds: Math.max(0, Math.min(100_000_000, Math.round(Number(state.elapsedSeconds) || 0))),
    syncClock: Boolean(state.syncClock),
    announceInChat: Boolean(state.announceInChat),
    ...(state.fightMode === 'real' || state.fightMode === 'competitive'
      ? { fightMode: state.fightMode }
      : {}),
    combatants: cleanCombatants,
    log: cleanLog,
    updatedByUid: state.updatedByUid,
    updatedByName: clampStr(state.updatedByName || 'GM', 64) || 'GM',
    updatedAt: serverTimestamp(),
  };
}

export async function savePartyCombatState(
  rawPartyCode: string,
  state: Omit<PartyCombatTrackerState, 'id' | 'partyId' | 'updatedAtMs'>,
  options?: { isGmOwner?: boolean }
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== state.updatedByUid) {
    throw new Error('Sign in with Google to sync combat state.');
  }
  const partyCode = normalizePartyCode(rawPartyCode);
  if (!SHARE_CODE_REGEX.test(partyCode)) return;

  const isGmOwner = Boolean(options?.isGmOwner);
  const hasHiddenContent =
    Boolean(state.hideEntireCombatFromPlayers) ||
    Boolean(state.gmPrivateMode) ||
    (state.combatants || []).some((c) => c.hiddenFromPlayers);

  // If the party GM is saving with hidden NPCs or GM-private encounter mode,
  // isolate the FULL state in /combat_state/gm_private (GM-only in Firestore rules)
  // and publish ONLY the sanitized player-safe projection to /combat_state/current!
  const publicCombatants = state.hideEntireCombatFromPlayers
    ? []
    : (state.combatants || []).filter((c) => !c.hiddenFromPlayers);
  const publicLog = state.hideEntireCombatFromPlayers
    ? []
    : (state.log || []).filter((entry) => !entry.gmOnly);

  const publicPath = `parties/${partyCode}/combat_state/current`;
  try {
    if (isGmOwner && hasHiddenContent) {
      await setDoc(
        doc(db, 'parties', partyCode, 'combat_state', 'gm_private'),
        buildCombatFirestorePayload('gm_private', partyCode, state, state.combatants || [], state.log || [])
      );
    }
    await setDoc(
      doc(db, 'parties', partyCode, 'combat_state', 'current'),
      buildCombatFirestorePayload('current', partyCode, state, publicCombatants, publicLog)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, publicPath);
  }
}

export function subscribeToPartyCombatState(
  rawPartyCode: string,
  onState: (state: PartyCombatTrackerState | null) => void,
  options?: { isGmOwner?: boolean }
): () => void {
  const partyCode = normalizePartyCode(rawPartyCode);
  if (!SHARE_CODE_REGEX.test(partyCode)) {
    onState(null);
    return () => {};
  }

  let publicState: PartyCombatTrackerState | null = null;
  let gmState: PartyCombatTrackerState | null = null;

  const emitMerged = () => {
    if (options?.isGmOwner && gmState && (gmState.gmPrivateMode || gmState.hideEntireCombatFromPlayers || gmState.combatants.some((c) => c.hiddenFromPlayers))) {
      // If a player updated their own skill/action in publicState more recently than gmState,
      // merge player-controlled PC fields into gmState while preserving GM hidden NPCs!
      if (publicState && publicState.updatedAtMs > gmState.updatedAtMs) {
        const publicById = new Map(publicState.combatants.map((c) => [c.id, c]));
        const mergedCombatants = gmState.combatants.map((c) => {
          if (c.hiddenFromPlayers) return c;
          const updated = publicById.get(c.id);
          return updated ? { ...c, ...updated, hiddenFromPlayers: false } : c;
        });
        for (const pc of publicState.combatants) {
          if (!gmState.combatants.some((x) => x.id === pc.id)) {
            mergedCombatants.push(pc);
          }
        }
        onState({
          ...gmState,
          ...publicState,
          gmPrivateMode: gmState.gmPrivateMode,
          hideEntireCombatFromPlayers: gmState.hideEntireCombatFromPlayers,
          combatants: mergedCombatants,
          log: gmState.log,
        });
        return;
      }
      onState(gmState);
      return;
    }
    onState(publicState);
  };

  const unsubPublic = onSnapshot(
    doc(db, 'parties', partyCode, 'combat_state', 'current'),
    (snap) => {
      publicState = snap.exists()
        ? hydrateCombatStateDoc('current', partyCode, snap.data() as Record<string, unknown>)
        : null;
      emitMerged();
    },
    (err) => {
      console.warn('Party combat_state snapshot error:', err);
      publicState = null;
      emitMerged();
    }
  );

  let unsubGm: (() => void) | null = null;
  if (options?.isGmOwner) {
    unsubGm = onSnapshot(
      doc(db, 'parties', partyCode, 'combat_state', 'gm_private'),
      (snap) => {
        gmState = snap.exists()
          ? hydrateCombatStateDoc('gm_private', partyCode, snap.data() as Record<string, unknown>)
          : null;
        emitMerged();
      },
      () => {
        gmState = null;
        emitMerged();
      }
    );
  }

  return () => {
    unsubPublic();
    unsubGm?.();
  };
}

// ── PARTY HANDOUTS & SHARED NOTES BOARD (/parties/{partyCode}/handouts/{id}) ─

export type PartyHandoutCategory = 'clue' | 'map' | 'rules' | 'faction' | 'briefing';

export interface PartyHandoutRecord {
  id: string;
  partyId: string;
  authorUid: string;
  authorName: string;
  title: string;
  category: PartyHandoutCategory;
  body: string;
  imageData: string;
  pinned: boolean;
  visibility: 'party' | 'gm_only';
  createdAtMs: number;
  updatedAtMs: number;
}

export async function savePartyHandout(
  rawPartyCode: string,
  opts: {
    id?: string;
    authorUid: string;
    authorName: string;
    title: string;
    category: PartyHandoutCategory;
    body: string;
    imageData?: string;
    pinned: boolean;
    visibility: 'party' | 'gm_only';
    isUpdate?: boolean;
  }
): Promise<string> {
  if (!auth.currentUser || (!opts.isUpdate && auth.currentUser.uid !== opts.authorUid)) {
    throw new Error('Sign in with Google to save party handouts.');
  }
  const partyCode = normalizePartyCode(rawPartyCode);
  if (!SHARE_CODE_REGEX.test(partyCode)) throw new Error('Invalid party code.');
  const handoutId = opts.id && ID_REGEX.test(opts.id) ? opts.id : makeSafeId('hnd');
  const path = `parties/${partyCode}/handouts/${handoutId}`;
  const cleanCategory: PartyHandoutCategory =
    opts.category === 'clue' ||
    opts.category === 'map' ||
    opts.category === 'rules' ||
    opts.category === 'faction'
      ? opts.category
      : 'briefing';
  const cleanTitle = clampStr(opts.title || 'Untitled Handout', 120) || 'Untitled Handout';
  const cleanBody = clampStr(opts.body || '', 4000);
  const cleanImage = clampStr(opts.imageData || '', 120000);
  const cleanVis: 'party' | 'gm_only' = opts.visibility === 'gm_only' ? 'gm_only' : 'party';

  try {
    if (opts.isUpdate) {
      await updateDoc(doc(db, 'parties', partyCode, 'handouts', handoutId), {
        authorName: clampStr(opts.authorName || 'Player', 64) || 'Player',
        title: cleanTitle,
        category: cleanCategory,
        body: cleanBody,
        imageData: cleanImage,
        pinned: Boolean(opts.pinned),
        visibility: cleanVis,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'parties', partyCode, 'handouts', handoutId), {
        id: handoutId,
        partyId: partyCode,
        authorUid: opts.authorUid,
        authorName: clampStr(opts.authorName || 'Player', 64) || 'Player',
        title: cleanTitle,
        category: cleanCategory,
        body: cleanBody,
        imageData: cleanImage,
        pinned: Boolean(opts.pinned),
        visibility: cleanVis,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return handoutId;
  } catch (error) {
    handleFirestoreError(error, opts.isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
    throw error;
  }
}

export async function deletePartyHandout(rawPartyCode: string, handoutId: string): Promise<void> {
  if (!auth.currentUser) throw new Error('Sign in with Google to delete handouts.');
  const partyCode = normalizePartyCode(rawPartyCode);
  if (!SHARE_CODE_REGEX.test(partyCode) || !ID_REGEX.test(handoutId)) return;
  const path = `parties/${partyCode}/handouts/${handoutId}`;
  try {
    await deleteDoc(doc(db, 'parties', partyCode, 'handouts', handoutId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToPartyHandouts(
  rawPartyCode: string,
  myUid: string | null,
  onHandouts: (list: PartyHandoutRecord[]) => void
): () => void {
  const partyCode = normalizePartyCode(rawPartyCode);
  if (!SHARE_CODE_REGEX.test(partyCode)) {
    onHandouts([]);
    return () => {};
  }
  let publicList: PartyHandoutRecord[] = [];
  let myPrivateList: PartyHandoutRecord[] = [];

  const parseDoc = (d: { id: string; data: () => Record<string, unknown> }): PartyHandoutRecord => {
    const data = d.data();
    const rawCat = String(data.category || 'briefing');
    const category: PartyHandoutCategory =
      rawCat === 'clue' || rawCat === 'map' || rawCat === 'rules' || rawCat === 'faction'
        ? rawCat
        : 'briefing';
    return {
      id: String(data.id || d.id),
      partyId: String(data.partyId || partyCode),
      authorUid: String(data.authorUid || ''),
      authorName: String(data.authorName || 'GM'),
      title: String(data.title || 'Handout'),
      category,
      body: String(data.body || ''),
      imageData: String(data.imageData || ''),
      pinned: Boolean(data.pinned),
      visibility: data.visibility === 'gm_only' ? 'gm_only' : 'party',
      createdAtMs: tsToMs(data.createdAt),
      updatedAtMs: tsToMs(data.updatedAt),
    };
  };

  const emit = () => {
    const map = new Map<string, PartyHandoutRecord>();
    for (const h of publicList) map.set(h.id, h);
    for (const h of myPrivateList) map.set(h.id, h);
    const merged = Array.from(map.values()).sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAtMs - a.updatedAtMs;
    });
    onHandouts(merged);
  };

  const unsubPub = onSnapshot(
    query(
      collection(db, 'parties', partyCode, 'handouts'),
      where('partyId', '==', partyCode),
      where('visibility', '==', 'party'),
      limit(100)
    ),
    (snap) => {
      publicList = snap.docs.map(parseDoc);
      emit();
    },
    (err) => {
      console.warn('Party handouts (public) snapshot error:', err);
      publicList = [];
      emit();
    }
  );

  const unsubMine = myUid
    ? onSnapshot(
        query(
          collection(db, 'parties', partyCode, 'handouts'),
          where('partyId', '==', partyCode),
          where('authorUid', '==', myUid),
          limit(100)
        ),
        (snap) => {
          myPrivateList = snap.docs.map(parseDoc);
          emit();
        },
        (err) => {
          console.warn('Party handouts (mine) snapshot error:', err);
          myPrivateList = [];
          emit();
        }
      )
    : () => {};

  return () => {
    unsubPub();
    unsubMine();
  };
}

// ── CROSS-DEVICE NOTIFICATION READ WATERMARKS (/users/{uid}/notification_state/read_markers) ─

export interface UserReadMarkers {
  id: 'read_markers';
  ownerId: string;
  lastSeenDmMs: number;
  lastSeenPartyChatByParty: Record<string, number>;
  updatedAtMs: number;
}

export async function saveUserReadMarkers(
  uid: string,
  markers: { lastSeenDmMs: number; lastSeenPartyChatByParty: Record<string, number> }
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  const path = `users/${uid}/notification_state/read_markers`;
  const boundedParties: Record<string, number> = {};
  for (const [k, v] of Object.entries(markers.lastSeenPartyChatByParty || {}).slice(0, 50)) {
    const cleanKey = normalizePartyCode(k);
    if (SHARE_CODE_REGEX.test(cleanKey) && Number.isFinite(v) && v >= 0) {
      boundedParties[cleanKey] = Math.round(v);
    }
  }
  try {
    await setDoc(doc(db, 'users', uid, 'notification_state', 'read_markers'), {
      id: 'read_markers',
      ownerId: uid,
      lastSeenDmMs: Math.max(0, Math.round(Number(markers.lastSeenDmMs) || 0)),
      lastSeenPartyChatByParty: boundedParties,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Could not sync read markers:', err);
  }
}

export function subscribeToUserReadMarkers(
  uid: string | null,
  onMarkers: (markers: UserReadMarkers | null) => void
): () => void {
  if (!uid) {
    onMarkers(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'users', uid, 'notification_state', 'read_markers'),
    (snap) => {
      if (!snap.exists()) {
        onMarkers(null);
        return;
      }
      const d = snap.data();
      const rawMap =
        d.lastSeenPartyChatByParty && typeof d.lastSeenPartyChatByParty === 'object'
          ? (d.lastSeenPartyChatByParty as Record<string, unknown>)
          : {};
      const cleanMap: Record<string, number> = {};
      for (const [k, v] of Object.entries(rawMap)) {
        const n = Number(v);
        if (Number.isFinite(n) && n >= 0) cleanMap[k] = n;
      }
      onMarkers({
        id: 'read_markers',
        ownerId: String(d.ownerId || uid),
        lastSeenDmMs: Math.max(0, Number(d.lastSeenDmMs) || 0),
        lastSeenPartyChatByParty: cleanMap,
        updatedAtMs: tsToMs(d.updatedAt),
      });
    },
    (err) => {
      console.warn('Read markers snapshot error:', err);
      onMarkers(null);
    }
  );
}


