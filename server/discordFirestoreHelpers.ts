import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FieldValue } from 'firebase-admin/firestore';
import {
  hydrateChannelDefaultFromFirestore,
  type SyncedDiscordCharacter,
  type SyncedDiscordRollable,
} from './oauthHelpers.ts';
import {
  getCorpsOverlayForCharacter,
  type SyncedDiscordBuild,
} from './discordCorpsActions.ts';
import { getAdminFirestore } from './firebaseAdminHelpers.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DEFAULT_PUBLIC_APP_URL = 'https://corpscalculator.ai.studio';
const LINK_TOKEN_TTL_MS = 15 * 60 * 1000;
const LINKED_CACHE_TTL_MS = 0;
const UNLINKED_CACHE_TTL_MS = 0;
const MAX_CACHE_ENTRIES = 500;
const DISCORD_SNOWFLAKE_RE = /^\d{15,25}$/;
const LINK_KEY_RE = /^dl_[a-f0-9]{32}$/;

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey: string;
}

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
}

export interface DiscordFirestoreRoster {
  linked: boolean;
  linkKey?: string;
  ownerId?: string;
  discordUsername?: string;
  characters: SyncedDiscordCharacter[];
  builds: SyncedDiscordBuild[];
}

interface CacheEntry {
  data: DiscordFirestoreRoster;
  expiresAt: number;
}

declare global {
  // eslint-disable-next-line no-var
  var __corpsDiscordFsCache: Map<string, CacheEntry> | undefined;
}

const discordFsCache: Map<string, CacheEntry> =
  globalThis.__corpsDiscordFsCache ?? (globalThis.__corpsDiscordFsCache = new Map());

let cachedFirebaseCfg: FirebaseAppletConfig | null | undefined;

export function getPublicAppUrl(): string {
  const configured = (process.env.PUBLIC_APP_URL || '').trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured;
  }
  return DEFAULT_PUBLIC_APP_URL;
}

export function getFirebaseAppletConfig(): FirebaseAppletConfig | null {
  if (cachedFirebaseCfg !== undefined) return cachedFirebaseCfg;
  try {
    const cfgPath = path.resolve(__dirname, '..', 'firebase-applet-config.json');
    const raw = fs.readFileSync(cfgPath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<FirebaseAppletConfig>;
    if (parsed.projectId && parsed.firestoreDatabaseId && parsed.apiKey) {
      cachedFirebaseCfg = {
        projectId: String(parsed.projectId),
        firestoreDatabaseId: String(parsed.firestoreDatabaseId),
        apiKey: String(parsed.apiKey),
      };
      return cachedFirebaseCfg;
    }
  } catch {
    // Firebase config unavailable
  }
  cachedFirebaseCfg = null;
  return null;
}

export function computeDiscordLinkKey(discordUserId: string, botToken: string): string {
  const cleanId = String(discordUserId || '').trim();
  const cleanToken = String(botToken || '').trim();
  if (!DISCORD_SNOWFLAKE_RE.test(cleanId) || !cleanToken) {
    throw new Error('Invalid Discord user ID or missing bot token.');
  }
  const digest = crypto
    .createHmac('sha256', cleanToken)
    .update(`corps-discord-link-v1:${cleanId}`)
    .digest('hex')
    .slice(0, 32);
  return `dl_${digest}`;
}

export function isValidLinkKey(value: string): boolean {
  return LINK_KEY_RE.test(String(value || '').trim());
}

export function createDiscordLinkToken(
  discordUserId: string,
  discordUsername: string,
  botToken: string,
): string {
  const cleanId = String(discordUserId || '').trim();
  const cleanToken = String(botToken || '').trim();
  if (!DISCORD_SNOWFLAKE_RE.test(cleanId) || !cleanToken) {
    throw new Error('Cannot generate Discord link token without a valid Discord user ID and bot token.');
  }
  const cleanName =
    String(discordUsername || '')
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
      .slice(0, 48) || 'DiscordUser';
  const payload = {
    u: cleanId,
    n: cleanName,
    e: Date.now() + LINK_TOKEN_TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', cleanToken)
    .update(`corps-link-token-v1:${body}`)
    .digest('base64url')
    .slice(0, 32);
  return `${body}.${sig}`;
}

function extractRawToken(input: string): string {
  const trimmed = String(input || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const param = parsed.searchParams.get('discordLink');
      if (param) return param.trim();
    } catch {
      // fall through
    }
  }
  return trimmed.replace(/^`+|`+$/g, '').trim();
}

export function verifyDiscordLinkToken(
  rawInput: string,
  botToken: string,
): { discordUserId: string; discordUsername: string } | null {
  const cleanToken = String(botToken || '').trim();
  const token = extractRawToken(rawInput);
  if (!cleanToken || !token || token.length > 512) return null;

  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx !== token.lastIndexOf('.')) return null;

  const body = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!body || !sig || sig.length !== 32) return null;

  const expectedSig = crypto
    .createHmac('sha256', cleanToken)
    .update(`corps-link-token-v1:${body}`)
    .digest('base64url')
    .slice(0, 32);

  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as {
      u?: unknown;
      n?: unknown;
      e?: unknown;
    };
    const u = typeof decoded.u === 'string' ? decoded.u.trim() : '';
    const n = typeof decoded.n === 'string' ? decoded.n.trim().slice(0, 64) : '';
    const e = typeof decoded.e === 'number' ? decoded.e : 0;
    const now = Date.now();
    if (!DISCORD_SNOWFLAKE_RE.test(u)) return null;
    if (!Number.isFinite(e) || now > e || e - now > LINK_TOKEN_TTL_MS + 60_000) return null;
    return {
      discordUserId: u,
      discordUsername: n || 'DiscordUser',
    };
  } catch {
    return null;
  }
}

export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseUser | null> {
  const clean = String(idToken || '').trim();
  if (!clean || clean.length < 40 || clean.length > 8192) return null;
  const cfg = getFirebaseAppletConfig();
  if (!cfg?.apiKey) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(cfg.apiKey)}`,
      {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: clean }),
      },
    );
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
        displayName?: string;
        disabled?: boolean;
      }>;
    };
    const user = Array.isArray(json.users) ? json.users[0] : null;
    if (!user || !user.localId || user.disabled) return null;
    return {
      uid: String(user.localId),
      email: typeof user.email === 'string' ? user.email : '',
      emailVerified: user.emailVerified === true,
      displayName: typeof user.displayName === 'string' ? user.displayName : '',
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function fromFirestoreValue(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object') return undefined;
  const val = raw as Record<string, unknown>;
  if ('stringValue' in val) return typeof val.stringValue === 'string' ? val.stringValue : '';
  if ('booleanValue' in val) return val.booleanValue === true;
  if ('integerValue' in val) return Number(val.integerValue) || 0;
  if ('doubleValue' in val) return Number(val.doubleValue) || 0;
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) {
    const ts = Date.parse(String(val.timestampValue || ''));
    return Number.isFinite(ts) ? ts : Date.now();
  }
  if ('arrayValue' in val && val.arrayValue && typeof val.arrayValue === 'object') {
    const values = (val.arrayValue as { values?: unknown[] }).values;
    return Array.isArray(values) ? values.map((entry) => fromFirestoreValue(entry)) : [];
  }
  if ('mapValue' in val && val.mapValue && typeof val.mapValue === 'object') {
    const fields = (val.mapValue as { fields?: Record<string, unknown> }).fields;
    const out: Record<string, unknown> = {};
    if (fields && typeof fields === 'object') {
      for (const [k, v] of Object.entries(fields)) {
        out[k] = fromFirestoreValue(v);
      }
    }
    return out;
  }
  return undefined;
}

function decodeFirestoreFields(fields: Record<string, unknown> | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!fields || typeof fields !== 'object') return out;
  for (const [k, v] of Object.entries(fields)) {
    out[k] = fromFirestoreValue(v);
  }
  return out;
}

function parseRollable(raw: unknown): SyncedDiscordRollable | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  const key = typeof rec.key === 'string' ? rec.key.trim() : '';
  const name = typeof rec.name === 'string' ? rec.name.trim() : '';
  const shortName = typeof rec.shortName === 'string' && rec.shortName.trim() ? rec.shortName.trim() : name;
  const level = Number(rec.level);
  if (!key || !name || !Number.isFinite(level)) return null;
  const kind =
    rec.kind === 'attr' || rec.kind === 'aspect' || rec.kind === 'skill' || rec.kind === 'subskill'
      ? rec.kind
      : 'skill';
  const aliases = Array.isArray(rec.aliases)
    ? rec.aliases.filter((a): a is string => typeof a === 'string' && a.trim().length > 0)
    : [shortName];
  const aptitude = typeof rec.aptitude === 'number' && Number.isFinite(rec.aptitude) ? rec.aptitude : undefined;
  const attrKey = typeof rec.attrKey === 'string' && rec.attrKey.trim() ? rec.attrKey.trim() : undefined;
  const diffPenalty =
    typeof rec.diffPenalty === 'number' && Number.isFinite(rec.diffPenalty) && rec.diffPenalty > 0
      ? Math.round(rec.diffPenalty)
      : undefined;
  return {
    key,
    name,
    shortName,
    aliases,
    kind,
    level: Math.round(level),
    ...(aptitude !== undefined ? { aptitude } : {}),
    ...(attrKey ? { attrKey } : {}),
    ...(diffPenalty !== undefined ? { diffPenalty } : {}),
  };
}

function parseSyncedCharacterDoc(docId: string, fields: Record<string, unknown>): SyncedDiscordCharacter | null {
  const data = decodeFirestoreFields(fields);
  const id = typeof data.id === 'string' && data.id.trim() ? data.id.trim() : docId;
  const name = typeof data.name === 'string' && data.name.trim() ? data.name.trim() : 'Unnamed Character';
  if (!id) return null;

  const system: 'CORPS' | 'SpaceTime' = data.system === 'SpaceTime' ? 'SpaceTime' : 'CORPS';
  const discordText = typeof data.discordText === 'string' ? data.discordText : '';
  const rawEmbed = data.embed && typeof data.embed === 'object' && !Array.isArray(data.embed)
    ? (data.embed as Record<string, unknown>)
    : undefined;
  const embed = rawEmbed && Object.keys(rawEmbed).length > 0 ? rawEmbed : undefined;

  const rawRollables = Array.isArray(data.rollables) ? data.rollables : [];
  const rollables: SyncedDiscordRollable[] = [];
  for (const r of rawRollables) {
    const parsed = parseRollable(r);
    if (parsed) rollables.push(parsed);
  }

  const photoDataUrl =
    typeof data.photoDataUrl === 'string' && data.photoDataUrl.startsWith('data:image/')
      ? data.photoDataUrl
      : undefined;
  const photoUrl =
    typeof data.photoUrl === 'string' && /^https:\/\//i.test(data.photoUrl)
      ? data.photoUrl
      : undefined;
  const photoCaption =
    typeof data.photoCaption === 'string' && data.photoCaption.trim()
      ? data.photoCaption.trim()
      : undefined;

  const corpsStateJson =
    system === 'CORPS' && typeof data.corpsStateJson === 'string' && data.corpsStateJson.trim()
      ? data.corpsStateJson
      : undefined;
  const ownerId =
    typeof data.ownerId === 'string' && data.ownerId.trim() ? data.ownerId.trim() : undefined;

  const updatedAt = typeof data.updatedAt === 'number' && Number.isFinite(data.updatedAt)
    ? data.updatedAt
    : Date.now();

  const concept =
    embed && typeof embed.description === 'string'
      ? embed.description.split('\n')[0].slice(0, 120)
      : '';

  return {
    id,
    name,
    system,
    concept,
    discordText,
    embed,
    rollables,
    photoDataUrl,
    photoUrl,
    photoCaption,
    corpsStateJson,
    ownerId,
    updatedAt,
  };
}

function parseSyncedBuildDoc(docId: string, fields: Record<string, unknown>): SyncedDiscordBuild | null {
  const data = decodeFirestoreFields(fields);
  const id = typeof data.id === 'string' && data.id.trim() ? data.id.trim() : docId;
  const name = typeof data.name === 'string' && data.name.trim() ? data.name.trim() : '';
  const category = typeof data.category === 'string' && data.category.trim() ? data.category.trim() : 'equipment';
  if (!id || !name || category === 'power') return null;

  return {
    id,
    name,
    category,
    subTab: typeof data.subTab === 'string' ? data.subTab : '',
    tl: typeof data.tl === 'number' && Number.isFinite(data.tl) ? data.tl : 10,
    dv: typeof data.dv === 'string' ? data.dv : '—',
    init: typeof data.init === 'string' ? data.init : '0',
    rm: typeof data.rm === 'string' ? data.rm : '—',
    av: typeof data.av === 'string' ? data.av : '—',
    massKg: typeof data.massKg === 'number' && Number.isFinite(data.massKg) ? data.massKg : 0,
    size: typeof data.size === 'number' && Number.isFinite(data.size) ? data.size : 0,
    costCr: typeof data.costCr === 'number' && Number.isFinite(data.costCr) ? data.costCr : 0,
    notes: typeof data.notes === 'string' ? data.notes : '',
    equipJson: typeof data.equipJson === 'string' ? data.equipJson : '',
    updatedAt: typeof data.updatedAt === 'number' && Number.isFinite(data.updatedAt) ? data.updatedAt : Date.now(),
  };
}

function setCachedRoster(discordUserId: string, data: DiscordFirestoreRoster, ttlMs: number): void {
  if (ttlMs <= 0) {
    discordFsCache.delete(discordUserId);
    return;
  }
  if (discordFsCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = discordFsCache.keys().next().value;
    if (oldest) discordFsCache.delete(oldest);
  }
  discordFsCache.set(discordUserId, {
    data,
    expiresAt: Date.now() + ttlMs,
  });
}

export function invalidateDiscordFirestoreCache(discordUserId: string): void {
  const cleanId = String(discordUserId || '').trim();
  if (cleanId) {
    discordFsCache.delete(cleanId);
  }
}

export async function fetchDiscordCharactersFromFirestore(
  discordUserId: string,
  botToken: string,
  bypassCache = true,
): Promise<DiscordFirestoreRoster> {
  const cleanId = String(discordUserId || '').trim();
  if (!DISCORD_SNOWFLAKE_RE.test(cleanId) || !botToken.trim()) {
    return { linked: false, characters: [], builds: [] };
  }

  if (!bypassCache && LINKED_CACHE_TTL_MS > 0) {
    const cached = discordFsCache.get(cleanId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }
  }

  const fsCfg = getFirebaseAppletConfig();
  if (!fsCfg) {
    return { linked: false, characters: [], builds: [] };
  }

  const linkKey = computeDiscordLinkKey(cleanId, botToken);
  const docsBase = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    fsCfg.projectId,
  )}/databases/${encodeURIComponent(fsCfg.firestoreDatabaseId)}/documents`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5500);
  try {
    // 1. Check master link doc (live read, no stale cache)
    const linkResp = await fetch(`${docsBase}/discord_links/${encodeURIComponent(linkKey)}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
    });
    if (!linkResp.ok) {
      const result: DiscordFirestoreRoster = { linked: false, characters: [], builds: [] };
      setCachedRoster(cleanId, result, UNLINKED_CACHE_TTL_MS);
      return result;
    }
    const linkDoc = (await linkResp.json()) as { fields?: Record<string, unknown> };
    const linkData = decodeFirestoreFields(linkDoc.fields);
    if (linkData.active !== true) {
      const result: DiscordFirestoreRoster = { linked: false, characters: [], builds: [] };
      setCachedRoster(cleanId, result, UNLINKED_CACHE_TTL_MS);
      return result;
    }

    const discordUsername =
      typeof linkData.discordUsername === 'string' ? linkData.discordUsername : undefined;
    const ownerId =
      typeof linkData.ownerId === 'string' ? linkData.ownerId : undefined;

    // 2. Query synced characters AND synced CORPS Forge builds in parallel
    const runSubQuery = (collectionId: string) =>
      fetch(`${docsBase}/discord_links/${encodeURIComponent(linkKey)}:runQuery`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache',
        },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'linkKey' },
                op: 'EQUAL',
                value: { stringValue: linkKey },
              },
            },
            limit: 250,
          },
        }),
      });

    const [queryResp, buildsResp, defaultsResp] = await Promise.all([
      runSubQuery('characters'),
      runSubQuery('builds').catch(() => null),
      runSubQuery('channel_defaults').catch(() => null),
    ]);

    const characters: SyncedDiscordCharacter[] = [];
    if (queryResp.ok) {
      const rows = (await queryResp.json()) as Array<{
        document?: { name?: string; fields?: Record<string, unknown> };
      }>;
      if (Array.isArray(rows)) {
        for (const row of rows) {
          if (!row.document?.fields) continue;
          const docId = row.document.name ? row.document.name.split('/').pop() || '' : '';
          const parsed = parseSyncedCharacterDoc(docId, row.document.fields);
          if (!parsed) continue;
          if (parsed.system === 'CORPS') {
            const overlay = getCorpsOverlayForCharacter(cleanId, parsed.id, parsed.updatedAt);
            if (overlay) {
              parsed.corpsStateJson = overlay.corpsStateJson;
              if (overlay.embed) parsed.embed = overlay.embed;
              if (overlay.discordText) parsed.discordText = overlay.discordText;
              parsed.updatedAt = overlay.mutatedAtMs;
            }
          }
          characters.push(parsed);
        }
      }
    }

    const builds: SyncedDiscordBuild[] = [];
    if (buildsResp && buildsResp.ok) {
      const rows = (await buildsResp.json()) as Array<{
        document?: { name?: string; fields?: Record<string, unknown> };
      }>;
      if (Array.isArray(rows)) {
        for (const row of rows) {
          if (!row.document?.fields) continue;
          const docId = row.document.name ? row.document.name.split('/').pop() || '' : '';
          const parsed = parseSyncedBuildDoc(docId, row.document.fields);
          if (parsed) builds.push(parsed);
        }
      }
    }

    if (defaultsResp && defaultsResp.ok) {
      const rows = (await defaultsResp.json()) as Array<{
        document?: { name?: string; fields?: Record<string, unknown> };
      }>;
      if (Array.isArray(rows)) {
        for (const row of rows) {
          if (!row.document?.fields) continue;
          const docId = row.document.name ? row.document.name.split('/').pop() || '' : '';
          const data = decodeFirestoreFields(row.document.fields);
          const channelId = typeof data.channelId === 'string' && data.channelId.trim() ? data.channelId.trim() : docId;
          const defDiscordId = typeof data.discordUserId === 'string' ? data.discordUserId.trim() : '';
          const charId = typeof data.charId === 'string' ? data.charId.trim() : '';
          const selectedAtMs =
            typeof data.selectedAtMs === 'number' && Number.isFinite(data.selectedAtMs) ? data.selectedAtMs : 0;
          if (channelId && defDiscordId === cleanId && charId) {
            hydrateChannelDefaultFromFirestore(channelId, defDiscordId, charId, selectedAtMs);
          }
        }
      }
    }

    characters.sort((a, b) => a.name.localeCompare(b.name));
    builds.sort((a, b) => a.name.localeCompare(b.name));
    const result: DiscordFirestoreRoster = {
      linked: true,
      linkKey,
      ownerId,
      discordUsername,
      characters,
      builds,
    };
    setCachedRoster(cleanId, result, LINKED_CACHE_TTL_MS);
    return result;
  } catch {
    return { linked: false, characters: [], builds: [] };
  } finally {
    clearTimeout(timer);
  }
}

function sanitizeFsDocId(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 64);
}

export async function persistChannelDefaultToFirestoreAdmin(params: {
  linkKey: string;
  ownerId?: string;
  discordUserId: string;
  channelId: string;
  charId: string;
  selectedAtMs: number;
}): Promise<boolean> {
  const linkKey = String(params.linkKey || '').trim();
  const channelId = sanitizeFsDocId(params.channelId);
  const charId = sanitizeFsDocId(params.charId);
  const discordUserId = String(params.discordUserId || '').trim();
  if (!isValidLinkKey(linkKey) || !channelId || !charId || !DISCORD_SNOWFLAKE_RE.test(discordUserId)) {
    return false;
  }
  try {
    const db = getAdminFirestore();
    let ownerId = String(params.ownerId || '').trim();
    if (!ownerId) {
      const linkSnap = await db.collection('discord_links').doc(linkKey).get();
      if (!linkSnap.exists) return false;
      ownerId = String(linkSnap.data()?.ownerId || '').trim();
    }
    if (!ownerId) return false;

    const ref = db
      .collection('discord_links')
      .doc(linkKey)
      .collection('channel_defaults')
      .doc(channelId);
    const snap = await ref.get();
    if (snap.exists) {
      const existingTs = Number(snap.data()?.selectedAtMs) || 0;
      if (existingTs > params.selectedAtMs) return true;
      await ref.update({
        discordUserId,
        charId,
        selectedAtMs: params.selectedAtMs,
        updatedAt: FieldValue.serverTimestamp(),
      });
    } else {
      await ref.set({
        id: channelId,
        linkKey,
        ownerId,
        discordUserId,
        channelId,
        charId,
        selectedAtMs: params.selectedAtMs,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
    return true;
  } catch {
    // Non-fatal fallback when runtime lacks Firestore Admin IAM permissions
    return false;
  }
}

export async function persistCorpsMutationToFirestoreAdmin(params: {
  linkKey: string;
  charId: string;
  corpsStateJson: string;
  embed?: Record<string, unknown>;
  discordText?: string;
}): Promise<boolean> {
  const linkKey = String(params.linkKey || '').trim();
  const charId = sanitizeFsDocId(params.charId);
  if (!isValidLinkKey(linkKey) || !charId || !params.corpsStateJson) return false;
  try {
    const db = getAdminFirestore();
    const ref = db
      .collection('discord_links')
      .doc(linkKey)
      .collection('characters')
      .doc(charId);
    const snap = await ref.get();
    if (!snap.exists) return false;
    const patch: Record<string, unknown> = {
      corpsStateJson: params.corpsStateJson,
      updatedAt: FieldValue.serverTimestamp(),
    };
    if (params.embed) patch.embed = params.embed;
    if (typeof params.discordText === 'string' && params.discordText) patch.discordText = params.discordText;
    await ref.update(patch);
    return true;
  } catch {
    // Non-fatal fallback when runtime lacks Firestore Admin IAM permissions
    return false;
  }
}
