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
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type { SyncedDiscordPayloadItem, SyncedDiscordRollable } from './discordFoundation';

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

function tsToMs(value: unknown): number {
  if (value && typeof value === 'object' && 'toMillis' in value && typeof (value as Timestamp).toMillis === 'function') {
    return (value as Timestamp).toMillis();
  }
  return Date.now();
}

function sanitizeCharDocId(rawId: string, idx: number): string {
  const cleaned = String(rawId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 64);
  return cleaned || `char_${idx + 1}`;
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

export async function loadUserDiscordConfig(uid: string): Promise<UserDiscordConfigRecord | null> {
  if (!uid) return null;
  const cfgPath = `users/${uid}/discord_config/${DISCORD_CONFIG_DOC_ID}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'discord_config', DISCORD_CONFIG_DOC_ID));
    if (!snap.exists()) return null;
    const d = snap.data();
    const linkKey = typeof d.linkKey === 'string' ? d.linkKey : '';
    const discordId = typeof d.discordId === 'string' ? d.discordId : '';
    const discordUsername = typeof d.discordUsername === 'string' ? d.discordUsername : 'DiscordUser';
    if (!linkKey || !discordId) return null;
    return {
      linkKey,
      discordId,
      discordUsername,
      syncedCount: typeof d.syncedCount === 'number' ? d.syncedCount : 0,
      updatedAtMs: tsToMs(d.updatedAt),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, cfgPath);
  }
}

export async function saveDiscordLinkAndSyncCharacters(params: {
  uid: string;
  linkKey: string;
  discordId: string;
  discordUsername: string;
  characters: SyncedDiscordPayloadItem[];
}): Promise<{ syncedCount: number }> {
  const { uid, linkKey, discordId, characters } = params;
  const cleanUsername = (params.discordUsername || 'DiscordUser').trim().slice(0, 64) || 'DiscordUser';
  const linkPath = `discord_links/${linkKey}`;

  try {
    // 1. Create or update master gate document /discord_links/{linkKey}
    const linkRef = doc(db, 'discord_links', linkKey);
    const existingLink = await getDoc(linkRef);
    if (existingLink.exists()) {
      const existingData = existingLink.data();
      if (existingData.ownerId && existingData.ownerId !== uid) {
        throw new Error(
          'This Discord account is currently linked to another Google account. Unlink it from that account first.'
        );
      }
      await setDoc(linkRef, {
        id: linkKey,
        ownerId: uid,
        discordUsername: cleanUsername,
        active: true,
        createdAt: existingData.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(linkRef, {
        id: linkKey,
        ownerId: uid,
        discordUsername: cleanUsername,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // 2. Inspect existing synced character docs so updates preserve createdAt and removed chars get pruned
    const charsColRef = collection(db, 'discord_links', linkKey, 'characters');
    const existingSnap = await getDocs(
      query(charsColRef, where('linkKey', '==', linkKey), limit(250))
    );
    const existingCreatedAt = new Map<string, unknown>();
    for (const d of existingSnap.docs) {
      existingCreatedAt.set(d.id, d.data().createdAt);
    }

    // 3. Upsert current character roster in batches
    const keptIds = new Set<string>();
    const toWrite: Array<{ docId: string; payload: Record<string, unknown> }> = [];
    for (let i = 0; i < Math.min(characters.length, MAX_SYNC_CHARS); i++) {
      const item = characters[i];
      if (!item) continue;
      let docId = sanitizeCharDocId(item.id, i);
      if (keptIds.has(docId)) {
        docId = sanitizeCharDocId(`${docId}_${i}`, i);
      }
      keptIds.add(docId);

      const cleanName = (item.name || 'Unnamed Character').trim().slice(0, 100) || 'Unnamed Character';
      const system: 'CORPS' | 'SpaceTime' = item.system === 'CORPS' ? 'CORPS' : 'SpaceTime';
      const discordText = String(item.discordText || '').slice(0, 1950);
      const embed = sanitizeEmbedForFirestore(item.embed, cleanName);
      const rollables = sanitizeRollablesForFirestore(item.rollables);
      const photoUrl =
        typeof item.photoUrl === 'string' && /^https:\/\//i.test(item.photoUrl) && item.photoUrl.length <= 2048
          ? item.photoUrl
          : '';
      const photoCaption = String(item.photoCaption || '').trim().slice(0, 160);

      let photoDataUrl =
        typeof item.photoDataUrl === 'string' &&
        item.photoDataUrl.startsWith('data:image/') &&
        item.photoDataUrl.length <= MAX_PHOTO_DATA_URL_LEN
          ? item.photoDataUrl
          : '';

      // Stay well below Firestore's 1 MiB document size limit
      const baseOverhead =
        discordText.length +
        JSON.stringify(embed).length +
        JSON.stringify(rollables).length +
        photoUrl.length +
        photoCaption.length;
      if (photoDataUrl && baseOverhead + photoDataUrl.length > 860_000) {
        photoDataUrl = '';
      }

      const prevCreated = existingCreatedAt.get(docId);
      toWrite.push({
        docId,
        payload: {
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
          createdAt: prevCreated || serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
      });
    }

    // Write in chunks of 10 (each doc can have an embedded portrait up to ~750 KB; Firestore batch payload limit is 10 MB)
    const WRITE_CHUNK = 8;
    for (let i = 0; i < toWrite.length; i += WRITE_CHUNK) {
      const batch = writeBatch(db);
      for (const entry of toWrite.slice(i, i + WRITE_CHUNK)) {
        batch.set(doc(db, 'discord_links', linkKey, 'characters', entry.docId), entry.payload);
      }
      await batch.commit();
    }

    // Delete any stale character docs that are no longer in the user's roster
    const staleIds = existingSnap.docs.map((d) => d.id).filter((id) => !keptIds.has(id));
    for (let i = 0; i < staleIds.length; i += 100) {
      const batch = writeBatch(db);
      for (const id of staleIds.slice(i, i + 100)) {
        batch.delete(doc(db, 'discord_links', linkKey, 'characters', id));
      }
      await batch.commit();
    }

    // 4. Upsert private owner-only config /users/{uid}/discord_config/main
    const cfgRef = doc(db, 'users', uid, 'discord_config', DISCORD_CONFIG_DOC_ID);
    const existingCfg = await getDoc(cfgRef);
    await setDoc(cfgRef, {
      id: DISCORD_CONFIG_DOC_ID,
      ownerId: uid,
      linkKey,
      discordId,
      discordUsername: cleanUsername,
      syncedCount: toWrite.length,
      createdAt: existingCfg.exists() ? existingCfg.data().createdAt || serverTimestamp() : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return { syncedCount: toWrite.length };
  } catch (err) {
    if (err instanceof Error && err.message.includes('currently linked to another Google account')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, linkPath);
  }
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
      await deleteDoc(doc(db, 'discord_links', linkKey)).catch(() => {});
    }
    if (uid) {
      await deleteDoc(doc(db, 'users', uid, 'discord_config', DISCORD_CONFIG_DOC_ID)).catch(() => {});
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, linkPath);
  }
}
