import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, withFirestoreTimeout } from './firebase';
import type {
  SyncedDiscordBuildItem,
  SyncedDiscordPayloadItem,
  SyncedDiscordRollable,
} from './discordFoundation';

export interface UserDiscordConfigRecord {
  linkKey: string;
  discordId: string;
  discordUsername: string;
  syncedCount: number;
  updatedAtMs: number;
}

const DISCORD_CONFIG_DOC_ID = 'main';
const MAX_SYNC_CHARS = 200;
const MAX_PHOTO_DATA_URL_LEN = 750_000;
export const DISCORD_SYNC_UPDATED_EVENT = 'corps-discord-sync-updated';

const userConfigCache = new Map<string, { fetchedAt: number; record: UserDiscordConfigRecord | null }>();
const CONFIG_CACHE_TTL_MS = 60_000;
const verifiedLinkCache = new Map<string, { verifiedAt: number; username: string }>();
const VERIFIED_LINK_TTL_MS = 10 * 60_000;
const lastDiscordSyncPayloadSigCache = new Map<string, string>();

function emitDiscordSyncUpdated(cfg: UserDiscordConfigRecord | null): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(DISCORD_SYNC_UPDATED_EVENT, { detail: cfg }));
  } catch {
    // non-fatal
  }
}

function tsToMs(value: unknown): number {
  if (value && typeof value === 'object' && 'toMillis' in value && typeof (value as Timestamp).toMillis === 'function') {
    return (value as Timestamp).toMillis();
  }
  return Date.now();
}

const DISCORD_UTF8_ENCODER = new TextEncoder();

function utf8ByteLength(str: string): number {
  return DISCORD_UTF8_ENCODER.encode(str).byteLength;
}

function clampUtf8(str: unknown, maxBytes: number): string {
  const s = String(str ?? '');
  if (utf8ByteLength(s) <= maxBytes) return s;
  let bytes = 0;
  let out = '';
  for (const ch of s) {
    const chBytes = utf8ByteLength(ch);
    if (bytes + chBytes > maxBytes) break;
    out += ch;
    bytes += chBytes;
  }
  return out;
}

export function sanitizeCharDocId(rawId: string, idx = 0): string {
  const cleaned = String(rawId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 64);
  return cleaned || `char_${idx + 1}`;
}

function stripEmbedTimestamp(embed: unknown): unknown {
  if (!embed || typeof embed !== 'object' || Array.isArray(embed)) return embed ?? null;
  const copy: Record<string, unknown> = { ...(embed as Record<string, unknown>) };
  delete copy.timestamp;
  return copy;
}

function canonicalJson(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
}

function isSyncedCharacterDocUnchanged(
  existing: Record<string, unknown> | undefined,
  nextPayload: Record<string, unknown>,
): boolean {
  if (!existing) return false;
  if (existing.name !== nextPayload.name) return false;
  if (existing.system !== nextPayload.system) return false;
  if ((existing.discordText || '') !== (nextPayload.discordText || '')) return false;
  if ((existing.photoUrl || '') !== (nextPayload.photoUrl || '')) return false;
  if ((existing.photoCaption || '') !== (nextPayload.photoCaption || '')) return false;
  if ((existing.photoDataUrl || '') !== (nextPayload.photoDataUrl || '')) return false;
  if ((existing.corpsStateJson || '') !== (nextPayload.corpsStateJson || '')) return false;
  if (
    canonicalJson(stripEmbedTimestamp(existing.embed)) !==
    canonicalJson(stripEmbedTimestamp(nextPayload.embed))
  ) {
    return false;
  }
  if (canonicalJson(existing.rollables || []) !== canonicalJson(nextPayload.rollables || [])) {
    return false;
  }
  return true;
}

function isSyncedBuildDocUnchanged(
  existing: Record<string, unknown> | undefined,
  nextPayload: Record<string, unknown>,
): boolean {
  if (!existing) return false;
  return (
    existing.name === nextPayload.name &&
    existing.category === nextPayload.category &&
    (existing.subTab || '') === (nextPayload.subTab || '') &&
    existing.tl === nextPayload.tl &&
    (existing.dv || '') === (nextPayload.dv || '') &&
    (existing.init || '') === (nextPayload.init || '') &&
    (existing.rm || '') === (nextPayload.rm || '') &&
    (existing.av || '') === (nextPayload.av || '') &&
    existing.massKg === nextPayload.massKg &&
    existing.size === nextPayload.size &&
    existing.costCr === nextPayload.costCr &&
    (existing.notes || '') === (nextPayload.notes || '') &&
    (existing.equipJson || '') === (nextPayload.equipJson || '')
  );
}

function sanitizeEmbedForFirestore(
  embed: SyncedDiscordPayloadItem['embed'] | undefined,
  fallbackName: string,
): Record<string, unknown> {
  if (!embed || typeof embed !== 'object') {
    return {
      title: fallbackName.slice(0, 250),
      color: 0x0284c7,
    };
  }
  const fields = Array.isArray(embed.fields)
    ? embed.fields
        .filter((f) => f && typeof f === 'object')
        .slice(0, 15)
        .map((f) => ({
          name: String(f.name || 'Info').slice(0, 250) || 'Info',
          value: String(f.value || '—').slice(0, 1000) || '—',
          inline: Boolean(f.inline),
        }))
    : [];

  const out: Record<string, unknown> = {
    title: String(embed.title || fallbackName).slice(0, 250) || fallbackName.slice(0, 250),
    color: typeof embed.color === 'number' && Number.isFinite(embed.color) ? Math.round(embed.color) : 0x0284c7,
    fields,
  };
  if (typeof embed.description === 'string' && embed.description.trim()) {
    out.description = embed.description.slice(0, 3800);
  }
  if (embed.footer && typeof embed.footer === 'object' && typeof embed.footer.text === 'string') {
    out.footer = { text: embed.footer.text.slice(0, 200) };
  }
  if (typeof embed.timestamp === 'string' && embed.timestamp.trim()) {
    out.timestamp = embed.timestamp.slice(0, 40);
  }
  return out;
}

function sanitizeRollablesForFirestore(
  rollables: SyncedDiscordRollable[] | undefined,
): Array<Record<string, unknown>> {
  if (!Array.isArray(rollables)) return [];
  const out: Array<Record<string, unknown>> = [];
  for (const r of rollables.slice(0, 240)) {
    if (!r || typeof r !== 'object') continue;
    const key = String(r.key || '').trim().slice(0, 80);
    const name = String(r.name || '').trim().slice(0, 120);
    const shortName = String(r.shortName || name).trim().slice(0, 80);
    const level = Number(r.level);
    if (!key || !name || !Number.isFinite(level)) continue;

    const kind =
      r.kind === 'attr' || r.kind === 'aspect' || r.kind === 'skill' || r.kind === 'subskill'
        ? r.kind
        : 'skill';
    const aliases = Array.isArray(r.aliases)
      ? r.aliases
          .filter((a): a is string => typeof a === 'string' && a.trim().length > 0)
          .slice(0, 8)
          .map((a) => a.trim().slice(0, 80))
      : [shortName];

    const clean: Record<string, unknown> = {
      key,
      name,
      shortName,
      aliases,
      kind,
      level: Math.max(-50, Math.min(200, Math.round(level))),
    };
    if (typeof r.aptitude === 'number' && Number.isFinite(r.aptitude)) {
      clean.aptitude = Math.round(r.aptitude);
    }
    if (typeof r.attrKey === 'string' && r.attrKey.trim()) {
      clean.attrKey = r.attrKey.trim().slice(0, 12);
    }
    if (typeof r.diffPenalty === 'number' && Number.isFinite(r.diffPenalty) && r.diffPenalty > 0) {
      clean.diffPenalty = Math.min(20, Math.round(r.diffPenalty));
    }
    out.push(clean);
  }
  return out;
}

export async function loadUserDiscordConfig(
  uid: string,
  forceRefresh = false,
): Promise<UserDiscordConfigRecord | null> {
  if (!uid) return null;
  if (!forceRefresh) {
    const cached = userConfigCache.get(uid);
    if (cached && Date.now() - cached.fetchedAt < CONFIG_CACHE_TTL_MS) {
      return cached.record;
    }
  }
  const cfgPath = `users/${uid}/discord_config/${DISCORD_CONFIG_DOC_ID}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'discord_config', DISCORD_CONFIG_DOC_ID));
    if (!snap.exists()) {
      userConfigCache.set(uid, { fetchedAt: Date.now(), record: null });
      return null;
    }
    const d = snap.data();
    const linkKey = typeof d.linkKey === 'string' ? d.linkKey : '';
    const discordId = typeof d.discordId === 'string' ? d.discordId : '';
    const discordUsername = typeof d.discordUsername === 'string' ? d.discordUsername : 'DiscordUser';
    if (!linkKey || !discordId) {
      userConfigCache.set(uid, { fetchedAt: Date.now(), record: null });
      return null;
    }
    const record: UserDiscordConfigRecord = {
      linkKey,
      discordId,
      discordUsername,
      syncedCount: typeof d.syncedCount === 'number' ? d.syncedCount : 0,
      updatedAtMs: tsToMs(d.updatedAt),
    };
    userConfigCache.set(uid, { fetchedAt: Date.now(), record });
    return record;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, cfgPath);
  }
}

export async function deleteDiscordSyncedCharacter(
  uid: string,
  rawCharId: string,
): Promise<{ discordId: string; linkKey: string; syncedCount: number } | null> {
  if (!uid || !rawCharId) return null;
  const cfg = await loadUserDiscordConfig(uid);
  if (!cfg) return null;

  const docId = sanitizeCharDocId(rawCharId, 0);
  const charPath = `discord_links/${cfg.linkKey}/characters/${docId}`;
  try {
    await deleteDoc(doc(db, 'discord_links', cfg.linkKey, 'characters', docId));
    const nextCount = Math.max(0, cfg.syncedCount - 1);
    const nextCfg: UserDiscordConfigRecord = {
      ...cfg,
      syncedCount: nextCount,
      updatedAtMs: Date.now(),
    };
    userConfigCache.set(uid, { fetchedAt: Date.now(), record: nextCfg });
    emitDiscordSyncUpdated(nextCfg);
    return { discordId: cfg.discordId, linkKey: cfg.linkKey, syncedCount: nextCount };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, charPath);
  }
}

export async function saveDiscordLinkAndSyncCharacters(params: {
  uid: string;
  linkKey: string;
  discordId: string;
  discordUsername: string;
  characters: SyncedDiscordPayloadItem[];
  builds?: SyncedDiscordBuildItem[];
  force?: boolean;
}): Promise<{ syncedCount: number; writtenCount: number; deletedCount: number }> {
  const { uid, linkKey, discordId, characters, builds, force = false } = params;
  const cleanUsername = clampUtf8((params.discordUsername || 'DiscordUser').trim(), 64) || 'DiscordUser';
  const linkPath = `discord_links/${linkKey}`;

  const verifyCacheKey = `${uid}:${linkKey}`;
  const rosterSig = canonicalJson({
    discordId,
    cleanUsername,
    characters: characters.slice(0, MAX_SYNC_CHARS).map((item) => ({
      id: item.id,
      name: item.name,
      system: item.system,
      discordText: item.discordText || '',
      embed: stripEmbedTimestamp(item.embed),
      rollables: item.rollables || [],
      photoUrl: item.photoUrl || '',
      photoCaption: item.photoCaption || '',
      photoDataUrlLen: item.photoDataUrl ? item.photoDataUrl.length : 0,
      photoDataUrlHead: item.photoDataUrl ? item.photoDataUrl.slice(0, 64) : '',
      photoDataUrlTail: item.photoDataUrl ? item.photoDataUrl.slice(-64) : '',
      corpsStateJson: item.corpsStateJson || '',
    })),
    builds: Array.isArray(builds)
      ? builds.slice(0, 200).filter((b) => b && b.category !== 'power')
      : null,
  });

  if (!force && lastDiscordSyncPayloadSigCache.get(verifyCacheKey) === rosterSig) {
    const cachedCfg = userConfigCache.get(uid)?.record;
    return {
      syncedCount: cachedCfg?.syncedCount ?? Math.min(characters.length, MAX_SYNC_CHARS),
      writtenCount: 0,
      deletedCount: 0,
    };
  }

  try {
    // 1. Create or verify master gate document /discord_links/{linkKey} (cached 10m when !force)
    const linkRef = doc(db, 'discord_links', linkKey);
    const cachedVerified = verifiedLinkCache.get(verifyCacheKey);
    const skipLinkCheck =
      !force &&
      cachedVerified &&
      Date.now() - cachedVerified.verifiedAt < VERIFIED_LINK_TTL_MS &&
      cachedVerified.username === cleanUsername;
    if (!skipLinkCheck) {
      const existingLink = await withFirestoreTimeout(
        getDoc(linkRef),
        15_000,
        'checking Discord link'
      );
      if (existingLink.exists()) {
        const existingData = existingLink.data();
        if (existingData.ownerId && existingData.ownerId !== uid) {
          throw new Error(
            'This Discord account is currently linked to another Google account. Unlink it from that account first.'
          );
        }
        if (
          force ||
          existingData.active !== true ||
          existingData.discordUsername !== cleanUsername ||
          existingData.ownerId !== uid
        ) {
          await withFirestoreTimeout(
            setDoc(linkRef, {
              id: linkKey,
              ownerId: uid,
              discordUsername: cleanUsername,
              active: true,
              createdAt: existingData.createdAt || serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
            20_000,
            'updating Discord link'
          );
        }
      } else {
        await withFirestoreTimeout(
          setDoc(linkRef, {
            id: linkKey,
            ownerId: uid,
            discordUsername: cleanUsername,
            active: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
          20_000,
          'creating Discord link'
        );
      }
      verifiedLinkCache.set(verifyCacheKey, { verifiedAt: Date.now(), username: cleanUsername });
    }

    // 2. Inspect existing synced character docs so we only write changed docs and prune deleted docs
    const charsColRef = collection(db, 'discord_links', linkKey, 'characters');
    const existingSnap = await withFirestoreTimeout(
      getDocs(query(charsColRef, where('linkKey', '==', linkKey), limit(250))),
      15_000,
      'listing Discord-synced characters'
    );
    const existingDataById = new Map<string, Record<string, unknown>>();
    for (const d of existingSnap.docs) {
      existingDataById.set(d.id, d.data());
    }

    // 3. Diff current character roster against Firestore
    const keptIds = new Set<string>();
    const changedWrites: Array<{ docId: string; payload: Record<string, unknown> }> = [];
    for (let i = 0; i < Math.min(characters.length, MAX_SYNC_CHARS); i++) {
      const item = characters[i];
      if (!item) continue;
      let docId = sanitizeCharDocId(item.id, i);
      if (keptIds.has(docId)) {
        docId = sanitizeCharDocId(`${docId}_${i}`, i);
      }
      keptIds.add(docId);

      const cleanName = clampUtf8((item.name || 'Unnamed Character').trim(), 100) || 'Unnamed Character';
      const system: 'CORPS' | 'SpaceTime' = item.system === 'CORPS' ? 'CORPS' : 'SpaceTime';
      const discordText = clampUtf8(item.discordText || '', 1950);
      const embed = sanitizeEmbedForFirestore(item.embed, cleanName);
      const rollables = sanitizeRollablesForFirestore(item.rollables);
      const photoUrl =
        typeof item.photoUrl === 'string' && /^https:\/\//i.test(item.photoUrl) && utf8ByteLength(item.photoUrl) <= 2048
          ? item.photoUrl
          : '';
      const photoCaption = clampUtf8((item.photoCaption || '').trim(), 160);

      let photoDataUrl =
        typeof item.photoDataUrl === 'string' &&
        item.photoDataUrl.startsWith('data:image/') &&
        utf8ByteLength(item.photoDataUrl) <= MAX_PHOTO_DATA_URL_LEN
          ? item.photoDataUrl
          : '';

      const corpsStateJson =
        system === 'CORPS' &&
        typeof item.corpsStateJson === 'string' &&
        utf8ByteLength(item.corpsStateJson) <= 178_000
          ? item.corpsStateJson
          : '';

      // Stay well below Firestore's 1 MiB document size limit
      const baseOverhead =
        utf8ByteLength(discordText) +
        utf8ByteLength(JSON.stringify(embed)) +
        utf8ByteLength(JSON.stringify(rollables)) +
        utf8ByteLength(photoUrl) +
        utf8ByteLength(photoCaption) +
        utf8ByteLength(corpsStateJson);
      if (photoDataUrl && baseOverhead + utf8ByteLength(photoDataUrl) > 860_000) {
        photoDataUrl = '';
      }

      const existingDoc = existingDataById.get(docId);
      const payload: Record<string, unknown> = {
        id: docId,
        linkKey,
        ownerId: uid,
        name: cleanName,
        system,
        discordText,
        embed,
        rollables,
        photoDataUrl,
        photoUrl,
        photoCaption,
        corpsStateJson,
        createdAt: existingDoc?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (force || !isSyncedCharacterDocUnchanged(existingDoc, payload)) {
        changedWrites.push({ docId, payload });
      }
    }

    // Write only added/modified docs in small batches (max 2 docs or ~1.2 MB) so large portraits
    // don't head-of-line block interactive character saves on Firestore's shared write stream
    const WRITE_CHUNK = 2;
    const MAX_BATCH_BYTES = 1_200_000;
    let batchEntries: Array<{ docId: string; payload: Record<string, unknown> }> = [];
    let batchBytes = 0;
    const flushCharBatch = async () => {
      if (batchEntries.length === 0) return;
      const batch = writeBatch(db);
      for (const entry of batchEntries) {
        batch.set(doc(db, 'discord_links', linkKey, 'characters', entry.docId), entry.payload);
      }
      batchEntries = [];
      batchBytes = 0;
      await withFirestoreTimeout(
        batch.commit(),
        25_000,
        'syncing characters to Discord'
      );
    };
    for (const entry of changedWrites) {
      const estBytes =
        utf8ByteLength(String(entry.payload.photoDataUrl || '')) +
        utf8ByteLength(String(entry.payload.corpsStateJson || '')) +
        utf8ByteLength(String(entry.payload.discordText || '')) +
        16_384;
      if (
        batchEntries.length >= WRITE_CHUNK ||
        (batchEntries.length > 0 && batchBytes + estBytes > MAX_BATCH_BYTES)
      ) {
        await flushCharBatch();
      }
      batchEntries.push(entry);
      batchBytes += estBytes;
    }
    await flushCharBatch();

    // Delete any stale character docs that are no longer in the user's roster
    const staleIds = existingSnap.docs.map((d) => d.id).filter((id) => !keptIds.has(id));
    for (let i = 0; i < staleIds.length; i += 100) {
      const batch = writeBatch(db);
      for (const id of staleIds.slice(i, i + 100)) {
        batch.delete(doc(db, 'discord_links', linkKey, 'characters', id));
      }
      await withFirestoreTimeout(
        batch.commit(),
        20_000,
        'pruning Discord-synced characters'
      );
    }

    // 3b. Diff-sync CORPS Forge builds (excluding Powers) into /discord_links/{linkKey}/builds
    let buildsWrittenCount = 0;
    let buildsDeletedCount = 0;
    if (Array.isArray(builds)) {
      const buildsColRef = collection(db, 'discord_links', linkKey, 'builds');
      const existingBuildsSnap = await withFirestoreTimeout(
        getDocs(query(buildsColRef, where('linkKey', '==', linkKey), limit(250))),
        15_000,
        'listing Discord-synced builds'
      );
      const existingBuildsById = new Map<string, Record<string, unknown>>();
      for (const d of existingBuildsSnap.docs) {
        existingBuildsById.set(d.id, d.data());
      }

      const keptBuildIds = new Set<string>();
      const changedBuilds: Array<{ docId: string; payload: Record<string, unknown> }> = [];
      for (let i = 0; i < Math.min(builds.length, 200); i++) {
        const b = builds[i];
        if (!b || b.category === 'power') continue;
        let docId = sanitizeCharDocId(b.id, i);
        if (keptBuildIds.has(docId)) {
          docId = sanitizeCharDocId(`${docId}_${i}`, i);
        }
        keptBuildIds.add(docId);

        const existingBuild = existingBuildsById.get(docId);
        const buildPayload: Record<string, unknown> = {
          id: docId,
          linkKey,
          ownerId: uid,
          name: clampUtf8(String(b.name || 'Unnamed Build').trim(), 120) || 'Unnamed Build',
          category: clampUtf8(String(b.category || 'equipment').trim(), 40) || 'equipment',
          subTab: clampUtf8(String(b.subTab || '').trim(), 40),
          tl: Number.isFinite(Number(b.tl)) ? Math.max(0, Math.min(50, Number(b.tl))) : 10,
          dv: clampUtf8(b.dv || '—', 64),
          init: clampUtf8(b.init || '0', 32),
          rm: clampUtf8(b.rm || '—', 32),
          av: clampUtf8(b.av || '—', 64),
          massKg: Number.isFinite(Number(b.massKg)) ? Math.max(0, Math.min(100_000_000, Number(b.massKg))) : 0,
          size: Number.isFinite(Number(b.size)) ? Math.max(-50, Math.min(100, Number(b.size))) : 0,
          costCr: Number.isFinite(Number(b.costCr)) ? Math.max(0, Math.min(1_000_000_000_000, Number(b.costCr))) : 0,
          notes: clampUtf8(b.notes || '', 1200),
          equipJson: utf8ByteLength(String(b.equipJson || '')) <= 20_000 ? String(b.equipJson || '') : '',
          createdAt: existingBuild?.createdAt || serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        if (force || !isSyncedBuildDocUnchanged(existingBuild, buildPayload)) {
          changedBuilds.push({ docId, payload: buildPayload });
        }
      }

      for (let i = 0; i < changedBuilds.length; i += 25) {
        const batch = writeBatch(db);
        for (const entry of changedBuilds.slice(i, i + 25)) {
          batch.set(doc(db, 'discord_links', linkKey, 'builds', entry.docId), entry.payload);
        }
        await withFirestoreTimeout(
          batch.commit(),
          20_000,
          'syncing builds to Discord'
        );
      }
      buildsWrittenCount = changedBuilds.length;

      const staleBuildIds = existingBuildsSnap.docs
        .map((d) => d.id)
        .filter((id) => !keptBuildIds.has(id));
      for (let i = 0; i < staleBuildIds.length; i += 100) {
        const batch = writeBatch(db);
        for (const id of staleBuildIds.slice(i, i + 100)) {
          batch.delete(doc(db, 'discord_links', linkKey, 'builds', id));
        }
        await withFirestoreTimeout(
          batch.commit(),
          20_000,
          'pruning Discord-synced builds'
        );
      }
      buildsDeletedCount = staleBuildIds.length;
    }

    const totalCount = keptIds.size;

    // 4. Upsert private owner-only config /users/{uid}/discord_config/main when anything changed or on force
    const anyDocMutated =
      changedWrites.length > 0 ||
      staleIds.length > 0 ||
      buildsWrittenCount > 0 ||
      buildsDeletedCount > 0;
    const cachedCfgRec = userConfigCache.get(uid)?.record;
    const cachedCfgMatches =
      !force &&
      !anyDocMutated &&
      Boolean(cachedCfgRec) &&
      cachedCfgRec?.linkKey === linkKey &&
      cachedCfgRec?.discordId === discordId &&
      cachedCfgRec?.discordUsername === cleanUsername &&
      cachedCfgRec?.syncedCount === totalCount;

    let configChanged = false;
    if (!cachedCfgMatches) {
      const cfgRef = doc(db, 'users', uid, 'discord_config', DISCORD_CONFIG_DOC_ID);
      const existingCfg = await withFirestoreTimeout(
        getDoc(cfgRef),
        15_000,
        'checking Discord config'
      );
      const existingCfgData = existingCfg.exists() ? existingCfg.data() : null;
      configChanged =
        force ||
        !existingCfgData ||
        existingCfgData.linkKey !== linkKey ||
        existingCfgData.discordId !== discordId ||
        existingCfgData.discordUsername !== cleanUsername ||
        existingCfgData.syncedCount !== totalCount ||
        anyDocMutated;

      if (configChanged) {
        await withFirestoreTimeout(
          setDoc(cfgRef, {
            id: DISCORD_CONFIG_DOC_ID,
            ownerId: uid,
            linkKey,
            discordId,
            discordUsername: cleanUsername,
            syncedCount: totalCount,
            createdAt: existingCfgData?.createdAt || serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
          20_000,
          'updating Discord config'
        );
      }
    }

    const updatedRecord: UserDiscordConfigRecord = {
      linkKey,
      discordId,
      discordUsername: cleanUsername,
      syncedCount: totalCount,
      updatedAtMs: Date.now(),
    };
    userConfigCache.set(uid, { fetchedAt: Date.now(), record: updatedRecord });
    lastDiscordSyncPayloadSigCache.set(verifyCacheKey, rosterSig);
    if (configChanged) {
      emitDiscordSyncUpdated(updatedRecord);
    }

    return {
      syncedCount: totalCount,
      writtenCount: changedWrites.length + buildsWrittenCount,
      deletedCount: staleIds.length + buildsDeletedCount,
    };
  } catch (err) {
    if (err instanceof Error && err.message.includes('currently linked to another Google account')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, linkPath);
  }
}

export interface DiscordChannelDefaultInput {
  channelId: string;
  discordUserId: string;
  charId: string;
  selectedAtMs: number;
}

export async function saveDiscordChannelDefaults(
  uid: string,
  linkKey: string,
  discordId: string,
  defaults: DiscordChannelDefaultInput[],
): Promise<string[]> {
  if (!uid || !linkKey || !Array.isArray(defaults) || defaults.length === 0) return [];
  const ackedChannelIds: string[] = [];

  for (const item of defaults.slice(0, 60)) {
    if (!item?.channelId || !item?.charId) continue;
    const cleanChannelId = sanitizeCharDocId(item.channelId, 0);
    const cleanCharId = sanitizeCharDocId(item.charId, 0);
    const cleanDiscordUserId = String(item.discordUserId || discordId || '').trim();
    const selectedAtMs =
      typeof item.selectedAtMs === 'number' && Number.isFinite(item.selectedAtMs) && item.selectedAtMs >= 0
        ? Math.round(item.selectedAtMs)
        : Date.now();
    if (!cleanChannelId || !cleanCharId || !/^\d{1,32}$/.test(cleanDiscordUserId)) {
      ackedChannelIds.push(item.channelId);
      continue;
    }

    const defPath = `discord_links/${linkKey}/channel_defaults/${cleanChannelId}`;
    try {
      const defRef = doc(db, 'discord_links', linkKey, 'channel_defaults', cleanChannelId);
      const snap = await withFirestoreTimeout(getDoc(defRef), 10_000, 'checking Discord channel default');
      if (snap.exists()) {
        const existingData = snap.data();
        const existingTs = typeof existingData.selectedAtMs === 'number' ? existingData.selectedAtMs : 0;
        if (existingTs <= selectedAtMs) {
          await withFirestoreTimeout(
            updateDoc(defRef, {
              discordUserId: cleanDiscordUserId,
              charId: cleanCharId,
              selectedAtMs,
              updatedAt: serverTimestamp(),
            }),
            15_000,
            'updating Discord channel default',
          );
        }
      } else {
        await withFirestoreTimeout(
          setDoc(defRef, {
            id: cleanChannelId,
            linkKey,
            ownerId: uid,
            discordUserId: cleanDiscordUserId,
            channelId: cleanChannelId,
            charId: cleanCharId,
            selectedAtMs,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
          15_000,
          'saving Discord channel default',
        );
      }
      ackedChannelIds.push(item.channelId);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, defPath);
    }
  }

  return ackedChannelIds;
}

export async function unlinkDiscordAccount(uid: string, linkKey: string): Promise<void> {
  const linkPath = `discord_links/${linkKey}`;
  try {
    if (linkKey) {
      const charsColRef = collection(db, 'discord_links', linkKey, 'characters');
      const existingSnap = await getDocs(
        query(charsColRef, where('linkKey', '==', linkKey), limit(250))
      );
      for (let i = 0; i < existingSnap.docs.length; i += 100) {
        const batch = writeBatch(db);
        for (const d of existingSnap.docs.slice(i, i + 100)) {
          batch.delete(d.ref);
        }
        await batch.commit();
      }
      const buildsColRef = collection(db, 'discord_links', linkKey, 'builds');
      const existingBuildsSnap = await getDocs(
        query(buildsColRef, where('linkKey', '==', linkKey), limit(250))
      );
      for (let i = 0; i < existingBuildsSnap.docs.length; i += 100) {
        const batch = writeBatch(db);
        for (const d of existingBuildsSnap.docs.slice(i, i + 100)) {
          batch.delete(d.ref);
        }
        await batch.commit();
      }
      const defaultsColRef = collection(db, 'discord_links', linkKey, 'channel_defaults');
      const existingDefaultsSnap = await getDocs(
        query(defaultsColRef, where('linkKey', '==', linkKey), limit(250))
      );
      for (let i = 0; i < existingDefaultsSnap.docs.length; i += 100) {
        const batch = writeBatch(db);
        for (const d of existingDefaultsSnap.docs.slice(i, i + 100)) {
          batch.delete(d.ref);
        }
        await batch.commit();
      }
      await deleteDoc(doc(db, 'discord_links', linkKey)).catch(() => {});
    }
    if (uid) {
      await deleteDoc(doc(db, 'users', uid, 'discord_config', DISCORD_CONFIG_DOC_ID)).catch(() => {});
      userConfigCache.set(uid, { fetchedAt: Date.now(), record: null });
      if (linkKey) {
        verifiedLinkCache.delete(`${uid}:${linkKey}`);
        lastDiscordSyncPayloadSigCache.delete(`${uid}:${linkKey}`);
      }
      emitDiscordSyncUpdated(null);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, linkPath);
  }
}
