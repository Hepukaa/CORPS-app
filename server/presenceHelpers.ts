export type SheetPresenceSourceType = 'party' | 'char_share' | 'direct';
export type SheetPresenceState = 'viewing' | 'editing';

export interface SheetPresenceEntry {
  sessionId: string;
  clientId: string;
  targetCharId: string;
  targetOwnerId: string;
  sourceType: SheetPresenceSourceType;
  uid: string | null;
  displayName: string;
  avatarUrl: string;
  state: SheetPresenceState;
  updatedAtMs: number;
}

export interface DossierAccountViewer {
  uid: string;
  displayName: string;
  avatarUrl: string;
  state: SheetPresenceState;
  sourceType: SheetPresenceSourceType;
  updatedAtMs: number;
}

export interface DossierViewerSummary {
  targetCharId: string;
  accounts: DossierAccountViewer[];
  guestCount: number;
  totalOtherViewers: number;
}

const PRESENCE_TTL_MS = 65_000;
const ACCOUNT_CLIENT_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_SESSIONS = 5000;
const MAX_KNOWN_ACCOUNT_CLIENTS = 10000;

const sessionStore = new Map<string, SheetPresenceEntry>();
const knownAccountClients = new Map<string, { uid: string; updatedAtMs: number }>();

function clampStr(raw: unknown, max: number): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, max);
}

function pruneExpired(nowMs = Date.now()) {
  for (const [k, v] of sessionStore.entries()) {
    if (nowMs - v.updatedAtMs > PRESENCE_TTL_MS) {
      sessionStore.delete(k);
    }
  }
  if (sessionStore.size > MAX_SESSIONS) {
    const oldest = Array.from(sessionStore.entries()).sort(
      (a, b) => a[1].updatedAtMs - b[1].updatedAtMs
    );
    const removeCount = sessionStore.size - MAX_SESSIONS;
    for (let i = 0; i < removeCount; i += 1) {
      sessionStore.delete(oldest[i][0]);
    }
  }
  for (const [cid, meta] of knownAccountClients.entries()) {
    if (nowMs - meta.updatedAtMs > ACCOUNT_CLIENT_TTL_MS) {
      knownAccountClients.delete(cid);
    }
  }
  if (knownAccountClients.size > MAX_KNOWN_ACCOUNT_CLIENTS) {
    const oldest = Array.from(knownAccountClients.entries()).sort(
      (a, b) => a[1].updatedAtMs - b[1].updatedAtMs
    );
    const removeCount = knownAccountClients.size - MAX_KNOWN_ACCOUNT_CLIENTS;
    for (let i = 0; i < removeCount; i += 1) {
      knownAccountClients.delete(oldest[i][0]);
    }
  }
}

export function registerAccountClient(clientIdRaw: unknown, uidRaw: unknown) {
  const clientId = clampStr(clientIdRaw, 80);
  const uid = clampStr(uidRaw, 80);
  if (!clientId || !uid) return;
  const nowMs = Date.now();
  knownAccountClients.set(clientId, { uid, updatedAtMs: nowMs });
  pruneExpired(nowMs);
}

export function upsertSheetPresence(input: {
  sessionId?: unknown;
  clientId?: unknown;
  targetCharId?: unknown;
  targetOwnerId?: unknown;
  sourceType?: unknown;
  uid?: unknown;
  displayName?: unknown;
  avatarUrl?: unknown;
  state?: unknown;
}): SheetPresenceEntry | null {
  const sessionId = clampStr(input.sessionId, 80);
  const clientId = clampStr(input.clientId, 80) || sessionId;
  const targetCharId = clampStr(input.targetCharId, 80);
  if (!sessionId || !targetCharId) return null;

  const uid = clampStr(input.uid, 80) || null;
  const nowMs = Date.now();

  if (uid && clientId) {
    knownAccountClients.set(clientId, { uid, updatedAtMs: nowMs });
  }

  const rawSource = clampStr(input.sourceType, 20);
  const sourceType: SheetPresenceSourceType =
    rawSource === 'party' || rawSource === 'char_share' || rawSource === 'direct'
      ? rawSource
      : 'char_share';

  const rawState = clampStr(input.state, 16);
  const state: SheetPresenceState = rawState === 'editing' ? 'editing' : 'viewing';

  const entry: SheetPresenceEntry = {
    sessionId,
    clientId,
    targetCharId,
    targetOwnerId: clampStr(input.targetOwnerId, 80),
    sourceType,
    uid,
    displayName: clampStr(input.displayName, 64) || (uid ? 'Operative' : 'Guest'),
    avatarUrl: clampStr(input.avatarUrl, 512),
    state,
    updatedAtMs: nowMs,
  };

  sessionStore.set(sessionId, entry);
  pruneExpired(nowMs);
  return entry;
}

export function removeSheetPresence(sessionIdRaw: unknown, targetCharIdRaw?: unknown) {
  const sessionId = clampStr(sessionIdRaw, 80);
  if (!sessionId) return;
  const targetCharId = clampStr(targetCharIdRaw, 80);
  const cur = sessionStore.get(sessionId);
  if (!cur) return;
  if (!targetCharId || cur.targetCharId === targetCharId) {
    sessionStore.delete(sessionId);
  }
}

export function summarizeSheetPresence(
  targetCharIdRaw: unknown,
  viewerUidRaw?: unknown,
  viewerClientIdRaw?: unknown
): DossierViewerSummary {
  const targetCharId = clampStr(targetCharIdRaw, 80);
  const viewerUid = clampStr(viewerUidRaw, 80) || null;
  const viewerClientId = clampStr(viewerClientIdRaw, 80) || null;
  const nowMs = Date.now();
  pruneExpired(nowMs);

  if (!targetCharId) {
    return { targetCharId: '', accounts: [], guestCount: 0, totalOtherViewers: 0 };
  }

  const relevant: SheetPresenceEntry[] = [];
  const activeAccountClientIds = new Set<string>();

  for (const entry of sessionStore.values()) {
    if (entry.uid && entry.clientId) {
      activeAccountClientIds.add(entry.clientId);
    }
    if (entry.targetCharId === targetCharId) {
      relevant.push(entry);
    }
  }

  const accountMap = new Map<string, DossierAccountViewer>();
  const guestClientIds = new Set<string>();

  for (const entry of relevant) {
    if (entry.uid) {
      // Strictly exclude the sheet viewer/owner themselves so only *other* people appear
      if (
        (viewerUid && entry.uid === viewerUid) ||
        (entry.targetOwnerId && entry.uid === entry.targetOwnerId)
      ) {
        continue;
      }
      const prev = accountMap.get(entry.uid);
      if (!prev || entry.updatedAtMs > prev.updatedAtMs) {
        accountMap.set(entry.uid, {
          uid: entry.uid,
          displayName: entry.displayName,
          avatarUrl: entry.avatarUrl,
          state: entry.state,
          sourceType: entry.sourceType,
          updatedAtMs: entry.updatedAtMs,
        });
      }
    } else {
      // Strictly discount anyone who has an account (by known clientId or active account session)
      // and exclude the owner's own clientId if unauthenticated on a separate preview tab.
      if (
        (viewerClientId && entry.clientId === viewerClientId) ||
        activeAccountClientIds.has(entry.clientId) ||
        knownAccountClients.has(entry.clientId)
      ) {
        continue;
      }
      guestClientIds.add(entry.clientId);
    }
  }

  const accounts = Array.from(accountMap.values()).sort(
    (a, b) => b.updatedAtMs - a.updatedAtMs
  );
  const guestCount = guestClientIds.size;

  return {
    targetCharId,
    accounts,
    guestCount,
    totalOtherViewers: accounts.length + guestCount,
  };
}
