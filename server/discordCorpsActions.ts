import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  CORPS_CORE_ITEMS,
  getCoreItemSource,
  type CoreEquipSlot,
  type CoreHitLocKey,
  type CorpsCoreItem,
} from '../src/data/corpsCoreItemsData.ts';
import {
  accumulateCorpsSeverity,
  computeCorpsStunDifficulty,
} from '../src/engine/corpsCombatEngine.ts';

export type CorpsHitLocKey = CoreHitLocKey;
export type CorpsEquipSlot = CoreEquipSlot;
export type CorpsEquipReadiness = 'drawn' | 'carried' | 'stowed';

export interface SyncedDiscordBuild {
  id: string;
  name: string;
  category: string;
  subTab: string;
  tl: number;
  dv: string;
  init: string;
  rm: string;
  av: string;
  massKg: number;
  size: number;
  costCr: number;
  notes: string;
  equipJson: string;
  updatedAt: number;
}

interface HitLocDamageState {
  nl: number;
  lt: number;
  imp: number;
  exactImp?: boolean;
  maxLt?: number;
  maxLethalImp?: number;
  turnShock?: number;
  turnShockHighest?: number;
  turnShockHitCount?: number;
  ltHealProgress?: number;
  brokenBone?: boolean;
  manualArmor?: number;
  modSoak?: number;
  modBt?: number;
}

interface BleedingWoundState {
  id: string;
  location: string;
  damage: number;
  evFatalTarget: number;
  rollIntervalMin: number;
  nextTickMin: number;
  elapsedMin: number;
  hltLost: number;
  status: 'bleeding' | 'bandaged' | 'stitched';
  brokenBone: boolean;
  notes?: string;
}

type InjuryEntryState = string | Record<string, unknown>;

interface AmmoState {
  enabled: boolean;
  capacity: number;
  loaded: number;
  extraMags: number;
  magMassKg: number;
  looseRounds: number;
  roundMassG?: number;
  ammoType: string;
  feedType: 'clip' | 'internal' | 'cylinder' | 'belt' | 'single' | 'energy';
}

interface CharEquipmentState {
  id: string;
  sourceBuildId?: string;
  sourceCategory?: string;
  name: string;
  tl: string;
  summaryText: string;
  size: number;
  massKg: number;
  costCr: number;
  chargeTo?: string;
  monthlyCostCr?: number;
  chargeMonthlyTo?: string;
  equipped: boolean;
  readiness?: CorpsEquipReadiness;
  slot: CorpsEquipSlot;
  containerId?: string | null;
  av: number;
  soak?: number;
  bt?: number;
  hardened?: boolean;
  isShield?: boolean;
  coveredLimbs?: CorpsHitLocKey[];
  locArmor?: Partial<Record<CorpsHitLocKey, { soak: number; bt: number }>>;
  weaponAv?: number;
  avPer10mm?: number;
  avPer1mm?: number;
  armorMm?: number;
  volMult?: number;
  dvSummary?: string;
  rm?: number;
  rmM?: number;
  rof?: string;
  clip?: string;
  initMod?: number;
  meleeLength?: number;
  meleeHands?: string;
  meleeSkillMod?: number;
  damageType?: string;
  ammo?: AmmoState;
  imageData?: string;
  notes: string;
}

export interface CorpsBotState {
  id?: string;
  name?: string;
  occupation?: string;
  attrs?: Record<string, number>;
  advDisads?: Array<{ name?: string; ap?: number; sp?: number; notes?: string }>;
  hitLocs?: Partial<Record<CorpsHitLocKey, HitLocDamageState>>;
  bleedingWounds?: BleedingWoundState[];
  injuries?: InjuryEntryState[];
  exertionUsed?: number;
  disableAutoDamageEffects?: boolean;
  cumulativeLethalTaken?: number;
  equipment?: CharEquipmentState[];
  [key: string]: unknown;
}

export interface CorpsOverlayEntry {
  charId: string;
  discordUserId: string;
  linkKey: string;
  mutatedAtMs: number;
  corpsStateJson: string;
  embed?: Record<string, unknown>;
  discordText?: string;
}

export interface PendingCorpsUpdate {
  mutationId: string;
  charId: string;
  charName: string;
  mutatedAtMs: number;
  summary: string;
  corpsStateJson: string;
}

export interface PendingChannelDefault {
  channelId: string;
  discordUserId: string;
  charId: string;
  selectedAtMs: number;
}

export interface DiscordPartyContextEntry {
  partyCode: string;
  partyName: string;
  charIds: string[];
  isOwner?: boolean;
}

export interface PendingCombatSync {
  syncId: string;
  channelId: string;
  linkedPartyCode?: string;
  linkedPartyName?: string;
  soloCharId?: string;
  ended?: boolean;
  mutatedAtMs: number;
  sessionJson: string;
}

export interface WilStunOption {
  label: string;
  wilValue: number;
  delta: number;
  source: string;
}

export interface PendingStunChoice {
  stunDiff: number;
  maxDmg: number;
  locLabel: string;
  baseWil: number;
  minWil: number;
  wilOptions: WilStunOption[];
  isLimb: boolean;
  koLocMod: number;
  nlTurnShock: number;
}

export interface DiscordDamageMeta {
  loc: CorpsHitLocKey;
  locLabel: string;
  rawSoak: number;
  rawBt: number;
  effSoak: number;
  effBt: number;
  penetratingDv: number;
  extraDamageRequested: number;
  extraDamageApplied: number;
  extraDamageType?: 'non_lethal' | 'lethal';
  toughnessMult: number;
  painIgnored: number;
  lethalTaken: number;
  nlEffective: number;
  nlTurnShock?: number;
  nlTurnShockDelta?: number;
  nlTurnShockTotal?: number;
  hitLastingImp: number;
  hitTurnImp: number;
  totalImp: number;
  currentHlt: number;
  baseHlt: number;
  stunPenalty: number;
  koDurationLabel: string | null;
  instantAutokill: boolean;
  bleedStarted: boolean;
  brokenBone: boolean;
  stunLine?: string;
  bleedLine?: string;
  pendingStunChoice?: PendingStunChoice;
}

export interface DiscordCorpsActionResult {
  ok: boolean;
  mutated: boolean;
  title: string;
  summary: string;
  details: string[];
  color: number;
  nextState?: CorpsBotState;
  nextEmbed?: Record<string, unknown>;
  nextDiscordText?: string;
  damageMeta?: DiscordDamageMeta;
}

const OVERLAY_FILE = path.join(os.tmpdir(), 'corps-workbench-discord-corps-overlay.json');
const MAX_OVERLAYS = 1000;
const MAX_PENDING_PER_LINK = 60;

declare global {
  // eslint-disable-next-line no-var
  var __corpsDiscordOverlayStore: Map<string, CorpsOverlayEntry> | undefined;
  // eslint-disable-next-line no-var
  var __corpsDiscordPendingUpdates: Map<string, PendingCorpsUpdate[]> | undefined;
  // eslint-disable-next-line no-var
  var __corpsDiscordPendingChannelDefaults: Map<string, PendingChannelDefault[]> | undefined;
  // eslint-disable-next-line no-var
  var __corpsDiscordPartyContexts: Map<string, DiscordPartyContextEntry[]> | undefined;
  // eslint-disable-next-line no-var
  var __corpsDiscordPendingCombatSyncs: Map<string, PendingCombatSync[]> | undefined;
  // eslint-disable-next-line no-var
  var __corpsDiscordOverlayHydrated: boolean | undefined;
}

const overlayStore: Map<string, CorpsOverlayEntry> =
  globalThis.__corpsDiscordOverlayStore ?? (globalThis.__corpsDiscordOverlayStore = new Map());

const pendingUpdatesStore: Map<string, PendingCorpsUpdate[]> =
  globalThis.__corpsDiscordPendingUpdates ?? (globalThis.__corpsDiscordPendingUpdates = new Map());

const pendingChannelDefaultsStore: Map<string, PendingChannelDefault[]> =
  globalThis.__corpsDiscordPendingChannelDefaults ??
  (globalThis.__corpsDiscordPendingChannelDefaults = new Map());

const partyContextsStore: Map<string, DiscordPartyContextEntry[]> =
  globalThis.__corpsDiscordPartyContexts ?? (globalThis.__corpsDiscordPartyContexts = new Map());

const pendingCombatSyncsStore: Map<string, PendingCombatSync[]> =
  globalThis.__corpsDiscordPendingCombatSyncs ??
  (globalThis.__corpsDiscordPendingCombatSyncs = new Map());

function hydrateOverlayOnce(): void {
  if (globalThis.__corpsDiscordOverlayHydrated) return;
  globalThis.__corpsDiscordOverlayHydrated = true;
  try {
    if (!fs.existsSync(OVERLAY_FILE)) return;
    const raw = fs.readFileSync(OVERLAY_FILE, 'utf8');
    if (!raw || raw.length > 24 * 1024 * 1024) return;
    const parsed = JSON.parse(raw) as {
      overlays?: Record<string, CorpsOverlayEntry>;
      pending?: Record<string, PendingCorpsUpdate[]>;
      channelDefaults?: Record<string, PendingChannelDefault[]>;
      partyContexts?: Record<string, DiscordPartyContextEntry[]>;
      combatSyncs?: Record<string, PendingCombatSync[]>;
    };
    if (parsed.overlays && typeof parsed.overlays === 'object') {
      for (const [k, v] of Object.entries(parsed.overlays).slice(0, MAX_OVERLAYS)) {
        if (v && typeof v.corpsStateJson === 'string' && typeof v.mutatedAtMs === 'number') {
          overlayStore.set(k, v);
        }
      }
    }
    if (parsed.pending && typeof parsed.pending === 'object') {
      for (const [k, arr] of Object.entries(parsed.pending).slice(0, MAX_OVERLAYS)) {
        if (Array.isArray(arr)) {
          pendingUpdatesStore.set(k, arr.slice(-MAX_PENDING_PER_LINK));
        }
      }
    }
    if (parsed.channelDefaults && typeof parsed.channelDefaults === 'object') {
      for (const [k, arr] of Object.entries(parsed.channelDefaults).slice(0, MAX_OVERLAYS)) {
        if (Array.isArray(arr)) {
          pendingChannelDefaultsStore.set(k, arr.slice(-MAX_PENDING_PER_LINK));
        }
      }
    }
    if (parsed.partyContexts && typeof parsed.partyContexts === 'object') {
      for (const [k, arr] of Object.entries(parsed.partyContexts).slice(0, MAX_OVERLAYS)) {
        if (Array.isArray(arr)) {
          partyContextsStore.set(k, arr.slice(0, 30));
        }
      }
    }
    if (parsed.combatSyncs && typeof parsed.combatSyncs === 'object') {
      for (const [k, arr] of Object.entries(parsed.combatSyncs).slice(0, MAX_OVERLAYS)) {
        if (Array.isArray(arr)) {
          pendingCombatSyncsStore.set(k, arr.slice(-20));
        }
      }
    }
  } catch {
    // Ignore corrupted overlay cache
  }
}

function persistOverlay(): void {
  try {
    const overlays: Record<string, CorpsOverlayEntry> = {};
    for (const [k, v] of overlayStore.entries()) overlays[k] = v;
    const pending: Record<string, PendingCorpsUpdate[]> = {};
    for (const [k, arr] of pendingUpdatesStore.entries()) {
      if (arr.length > 0) pending[k] = arr.slice(-MAX_PENDING_PER_LINK);
    }
    const channelDefaults: Record<string, PendingChannelDefault[]> = {};
    for (const [k, arr] of pendingChannelDefaultsStore.entries()) {
      if (arr.length > 0) channelDefaults[k] = arr.slice(-MAX_PENDING_PER_LINK);
    }
    const partyContexts: Record<string, DiscordPartyContextEntry[]> = {};
    for (const [k, arr] of partyContextsStore.entries()) {
      if (arr.length > 0) partyContexts[k] = arr.slice(0, 30);
    }
    const combatSyncs: Record<string, PendingCombatSync[]> = {};
    for (const [k, arr] of pendingCombatSyncsStore.entries()) {
      if (arr.length > 0) combatSyncs[k] = arr.slice(-20);
    }
    fs.writeFileSync(
      OVERLAY_FILE,
      JSON.stringify({ overlays, pending, channelDefaults, partyContexts, combatSyncs }),
      'utf8',
    );
  } catch {
    // Non-fatal
  }
}

export function getCorpsOverlayForCharacter(
  discordUserId: string,
  charId: string,
  firestoreUpdatedAtMs: number,
): CorpsOverlayEntry | null {
  hydrateOverlayOnce();
  const key = `${discordUserId}:${charId}`;
  const entry = overlayStore.get(key);
  if (!entry) return null;
  if (firestoreUpdatedAtMs > entry.mutatedAtMs + 2000) {
    // Firestore has a newer version from the web app — yield to Firestore
    overlayStore.delete(key);
    persistOverlay();
    return null;
  }
  return entry;
}

export function clearCorpsOverlayForUser(discordUserId: string): void {
  hydrateOverlayOnce();
  let removed = false;
  for (const [k, v] of overlayStore.entries()) {
    if (v.discordUserId === discordUserId) {
      overlayStore.delete(k);
      removed = true;
    }
  }
  if (removed) persistOverlay();
}

export function recordCorpsOverlayMutation(params: {
  discordUserId: string;
  linkKey: string;
  charId: string;
  charName: string;
  summary: string;
  nextState: CorpsBotState;
  nextEmbed?: Record<string, unknown>;
  nextDiscordText?: string;
}): PendingCorpsUpdate {
  hydrateOverlayOnce();
  const now = Date.now();
  const corpsStateJson = JSON.stringify(params.nextState);
  const key = `${params.discordUserId}:${params.charId}`;
  if (overlayStore.size >= MAX_OVERLAYS && !overlayStore.has(key)) {
    const first = overlayStore.keys().next().value;
    if (first) overlayStore.delete(first);
  }
  overlayStore.set(key, {
    charId: params.charId,
    discordUserId: params.discordUserId,
    linkKey: params.linkKey,
    mutatedAtMs: now,
    corpsStateJson,
    embed: params.nextEmbed,
    discordText: params.nextDiscordText,
  });

  const update: PendingCorpsUpdate = {
    mutationId: `dm_${now.toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    charId: params.charId,
    charName: params.charName,
    mutatedAtMs: now,
    summary: params.summary.slice(0, 220),
    corpsStateJson,
  };
  if (params.linkKey) {
    const existing = pendingUpdatesStore.get(params.linkKey) || [];
    // Collapse older pending updates for the same character so the app receives the latest state cleanly
    const filtered = existing.filter((u) => u.charId !== params.charId);
    filtered.push(update);
    pendingUpdatesStore.set(params.linkKey, filtered.slice(-MAX_PENDING_PER_LINK));
  }
  persistOverlay();
  if (params.linkKey) emitDiscordUpdateEvent(params.linkKey, 'sheet');
  return update;
}

export function getPendingCorpsUpdatesForLinkKey(linkKey: string): PendingCorpsUpdate[] {
  hydrateOverlayOnce();
  return [...(pendingUpdatesStore.get(linkKey) || [])];
}

export function ackPendingCorpsUpdatesForLinkKey(linkKey: string, mutationIds: string[]): number {
  hydrateOverlayOnce();
  const existing = pendingUpdatesStore.get(linkKey);
  if (!existing || existing.length === 0) return 0;
  const idSet = new Set(mutationIds);
  const next = existing.filter((u) => !idSet.has(u.mutationId));
  const removed = existing.length - next.length;
  if (next.length === 0) pendingUpdatesStore.delete(linkKey);
  else pendingUpdatesStore.set(linkKey, next);
  if (removed > 0) persistOverlay();
  return removed;
}

export function queuePendingChannelDefault(linkKey: string, entry: PendingChannelDefault): void {
  if (!linkKey || !entry?.channelId || !entry?.discordUserId || !entry?.charId) return;
  hydrateOverlayOnce();
  const existing = pendingChannelDefaultsStore.get(linkKey) || [];
  const filtered = existing.filter((item) => item.channelId !== entry.channelId);
  filtered.push(entry);
  pendingChannelDefaultsStore.set(linkKey, filtered.slice(-MAX_PENDING_PER_LINK));
  persistOverlay();
}

export function getPendingChannelDefaultsForLinkKey(linkKey: string): PendingChannelDefault[] {
  hydrateOverlayOnce();
  return [...(pendingChannelDefaultsStore.get(linkKey) || [])];
}

export function ackPendingChannelDefaultsForLinkKey(linkKey: string, channelIds: string[]): number {
  hydrateOverlayOnce();
  const existing = pendingChannelDefaultsStore.get(linkKey);
  if (!existing || existing.length === 0) return 0;
  const idSet = new Set(channelIds);
  const next = existing.filter((item) => !idSet.has(item.channelId));
  const removed = existing.length - next.length;
  if (next.length === 0) pendingChannelDefaultsStore.delete(linkKey);
  else pendingChannelDefaultsStore.set(linkKey, next);
  if (removed > 0) persistOverlay();
  return removed;
}

export function setDiscordPartyContextForLinkKey(
  linkKey: string,
  parties: DiscordPartyContextEntry[],
): void {
  if (!linkKey) return;
  hydrateOverlayOnce();
  const clean = parties
    .filter((p) => p && typeof p.partyCode === 'string' && /^[A-Z0-9-]{4,32}$/.test(p.partyCode))
    .slice(0, 30)
    .map((p) => ({
      partyCode: p.partyCode,
      partyName: String(p.partyName || p.partyCode).slice(0, 80),
      charIds: Array.isArray(p.charIds)
        ? p.charIds.filter((id): id is string => typeof id === 'string' && id.length > 0).slice(0, 40)
        : [],
      isOwner: Boolean(p.isOwner),
    }));
  if (clean.length === 0) partyContextsStore.delete(linkKey);
  else partyContextsStore.set(linkKey, clean);
  persistOverlay();
}

export function getDiscordPartyContextForLinkKey(linkKey: string): DiscordPartyContextEntry[] {
  if (!linkKey) return [];
  hydrateOverlayOnce();
  return [...(partyContextsStore.get(linkKey) || [])];
}

export function queuePendingCombatSync(
  linkKey: string,
  entry: Omit<PendingCombatSync, 'syncId' | 'mutatedAtMs'>,
): PendingCombatSync | null {
  if (!linkKey || !entry.channelId || !entry.sessionJson) return null;
  hydrateOverlayOnce();
  const now = Date.now();
  const sync: PendingCombatSync = {
    syncId: `cs_${now.toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    channelId: entry.channelId,
    linkedPartyCode: entry.linkedPartyCode,
    linkedPartyName: entry.linkedPartyName,
    soloCharId: entry.soloCharId,
    ended: entry.ended,
    mutatedAtMs: now,
    sessionJson: entry.sessionJson,
  };
  const existing = pendingCombatSyncsStore.get(linkKey) || [];
  // Keep latest state per channelId so the web app always receives the freshest combat snapshot
  const filtered = existing.filter((s) => s.channelId !== entry.channelId);
  filtered.push(sync);
  pendingCombatSyncsStore.set(linkKey, filtered.slice(-20));
  persistOverlay();
  emitDiscordUpdateEvent(linkKey, 'combat');
  return sync;
}

// ── Real-time SSE Pub/Sub Emitter for zero-delay sheet & combat sync ──────────
type DiscordUpdateListener = (kind: 'sheet' | 'combat') => void;
const updateSubscribers: Map<string, Set<DiscordUpdateListener>> =
  (globalThis as unknown as { __corpsDiscordUpdateSubs?: Map<string, Set<DiscordUpdateListener>> })
    .__corpsDiscordUpdateSubs ??
  ((globalThis as unknown as { __corpsDiscordUpdateSubs?: Map<string, Set<DiscordUpdateListener>> })
    .__corpsDiscordUpdateSubs = new Map());

export function subscribeDiscordUpdates(linkKey: string, listener: DiscordUpdateListener): () => void {
  if (!linkKey) return () => {};
  let set = updateSubscribers.get(linkKey);
  if (!set) {
    set = new Set();
    updateSubscribers.set(linkKey, set);
  }
  set.add(listener);
  return () => {
    const cur = updateSubscribers.get(linkKey);
    if (!cur) return;
    cur.delete(listener);
    if (cur.size === 0) updateSubscribers.delete(linkKey);
  };
}

function emitDiscordUpdateEvent(linkKey: string, kind: 'sheet' | 'combat'): void {
  const set = updateSubscribers.get(linkKey);
  if (!set || set.size === 0) return;
  for (const fn of set) {
    try {
      fn(kind);
    } catch {
      // ignore closed subscriber
    }
  }
}

export function getPendingCombatSyncsForLinkKey(linkKey: string): PendingCombatSync[] {
  if (!linkKey) return [];
  hydrateOverlayOnce();
  return [...(pendingCombatSyncsStore.get(linkKey) || [])];
}

export function ackPendingCombatSyncsForLinkKey(linkKey: string, syncIds: string[]): number {
  if (!linkKey || syncIds.length === 0) return 0;
  hydrateOverlayOnce();
  const existing = pendingCombatSyncsStore.get(linkKey);
  if (!existing || existing.length === 0) return 0;
  const idSet = new Set(syncIds);
  const next = existing.filter((s) => !idSet.has(s.syncId));
  const removed = existing.length - next.length;
  if (next.length === 0) pendingCombatSyncsStore.delete(linkKey);
  else pendingCombatSyncsStore.set(linkKey, next);
  if (removed > 0) persistOverlay();
  return removed;
}

// ── CORPS 2E RULES HELPERS ────────────────────────────────────────────────────

const HIT_LOC_LABELS: Record<CorpsHitLocKey, string> = {
  head: 'Head (1)',
  torso: 'Torso (3–4)',
  rArm: 'Right Arm (2)',
  lArm: 'Left Arm (5)',
  abdomen: 'Abdomen (6)',
  rLeg: 'Right Leg (7, 9)',
  lLeg: 'Left Leg (8, 10)',
  wholeBody: 'Whole Body',
};

const HIT_LOC_KEYS: CorpsHitLocKey[] = [
  'head',
  'torso',
  'rArm',
  'lArm',
  'abdomen',
  'rLeg',
  'lLeg',
  'wholeBody',
];

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
}

function normStr(s: string): string {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function safeParseNum(raw: unknown, fallback = 0): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : fallback;
  if (raw === null || raw === undefined) return fallback;
  const cleaned = String(raw).replace(/[^0-9.-]/g, '');
  if (!cleaned) return fallback;
  const parsed = parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function safeParseMassKg(raw: unknown): number {
  return Math.max(0, safeParseNum(raw, 0));
}

function safeParseQty(it: CharEquipmentState): number {
  const extra = it as unknown as { qty?: unknown; quantity?: unknown };
  const q = safeParseNum(extra.qty ?? extra.quantity, 1);
  return Math.max(1, Math.round(q));
}

function rollDie(sides = 10): number {
  return crypto.randomInt(1, sides + 1);
}

/**
 * Extract only valid CORPS combat modifiers from advantages/disadvantages (pp. 23-24):
 * - Toughness / Frail damage multiplier (if explicitly present; 1.0 otherwise)
 * - Pain Tolerance: ignores up to WIL Apt points of NON-LETHAL damage ONLY (never added to WIL!)
 * - Explicit Stun/KO-WIL bonus trait only (max +2 total, non-cumulative), NEVER Pain Tolerance or Toughness
 */
function parseCorpsCombatTraits(state: CorpsBotState): {
  toughnessMult: number;
  hasPainTolerance: boolean;
  stunWilMod: number;
  stunWilModSource: string | null;
} {
  let multDelta = 0;
  let hasPainTolerance = false;
  let stunWilMod = 0;
  let stunWilModSource: string | null = null;

  for (const trait of state.advDisads || []) {
    const rawName = String(trait?.name || '').trim();
    const n = rawName.toLowerCase();
    const notes = String(trait?.notes || '').toLowerCase();
    const totalPts =
      Math.abs(safeParseNum(trait?.ap, 0)) + Math.abs(safeParseNum((trait as { sp?: unknown })?.sp, 0));

    if (/pain\s*tol/.test(n)) {
      hasPainTolerance = true;
    }

    if (/\btough(?:ness)?\b/.test(n)) {
      const multMatch = n.match(/[×x]\s*(0?\.\d+)/i);
      if (multMatch) {
        const parsedMult = Number(multMatch[1]);
        if (parsedMult > 0 && parsedMult < 1) {
          const lvl = Math.max(1, Math.min(9, Math.round((1 - parsedMult) / 0.1)));
          multDelta -= lvl * 0.1;
        }
      } else {
        const lvlMatch = n.match(/tough(?:ness)?[-\s]*(\d+)/i);
        // CORPS Basic p. 27: Toughness costs 5 AP or SP per level (−0.1 mult each, max 9 levels = ×0.1)
        const lvl = lvlMatch
          ? Math.max(1, Math.min(9, parseInt(lvlMatch[1], 10)))
          : totalPts > 0
            ? Math.max(1, Math.min(9, Math.round(totalPts / 5)))
            : 1;
        multDelta -= lvl * 0.1;
      }
    } else if (/\bfrail(?:ness)?\b/.test(n)) {
      const multMatch = n.match(/[×x]\s*(1\.\d+|[2-9](?:\.\d+)?)/i);
      if (multMatch) {
        const parsedMult = Number(multMatch[1]);
        if (parsedMult > 1) {
          const lvl = Math.max(1, Math.round((parsedMult - 1) / 0.1));
          multDelta += lvl * 0.1;
        }
      } else {
        const lvlMatch = n.match(/frail(?:ness)?[-\s]*(\d+)/i);
        // CORPS Basic p. 22: Frailness grants 5 AP or SP per level (+0.1 mult each)
        const lvl = lvlMatch
          ? Math.max(1, parseInt(lvlMatch[1], 10))
          : totalPts > 0
            ? Math.max(1, Math.round(totalPts / 5))
            : 1;
        multDelta += lvl * 0.1;
      }
    }

    // Never add Pain Tolerance, Toughness, or Physical Ads to WIL for Stun checks!
    // Only recognize an explicit Stun/KO WIL resistance trait (non-cumulative, max +2 per p. 24).
    if (
      !/pain\s*tol|tough|physical\s*ad/.test(n) &&
      (/\b(?:stun|ko|knockout)\s*(?:wil|will|resist|bonus|check)\b/.test(n) ||
        /\bwil(?:l)?\s*(?:vs\.?|for)\s*(?:stun|ko|knockout)\b/.test(n) ||
        /\+\s*[12]\s*wil\b.*\b(?:stun|ko)\b/.test(notes))
    ) {
      const m = n.match(/([+-]?\d+)/) || notes.match(/\+\s*(\d+)\s*wil/);
      const bonus = m ? Math.min(2, Math.max(0, Math.abs(parseInt(m[1], 10)))) : 1;
      if (bonus > stunWilMod) {
        stunWilMod = bonus;
        stunWilModSource = rawName || 'Stun Resistance';
      }
    }
  }

  const toughnessMult = Math.max(0.1, Math.round((1.0 + multDelta) * 10) / 10);
  return { toughnessMult, hasPainTolerance, stunWilMod, stunWilModSource };
}

/**
 * Extract candidate WIL values for Stun/KO/Shock checks when a character has
 * Physical Advantages, Physical Limitations, or explicit WIL/Stun modifiers.
 * Always includes Normal WIL; if any Physical Adv/Lim or WIL trait is found,
 * returns distinct selectable choices plus the lowest effective WIL so the bot
 * only prompts the user when the lowest level doesn't auto-succeed.
 */
export function extractWilStunCandidates(state: CorpsBotState): {
  baseWil: number;
  minWil: number;
  hasChoice: boolean;
  options: WilStunOption[];
} {
  const baseWil = Math.max(1, Math.round(safeParseNum(state.attrs?.WIL, 5)));
  const options: WilStunOption[] = [
    { label: `Normal WIL (${baseWil})`, wilValue: baseWil, delta: 0, source: 'Base WIL' },
  ];
  const seenValues = new Set<number>([baseWil]);

  const addOption = (rawLabel: string, delta: number) => {
    if (!delta || !Number.isFinite(delta)) return;
    const wilValue = Math.max(1, baseWil + Math.round(delta));
    if (seenValues.has(wilValue)) return;
    seenValues.add(wilValue);
    const sign = delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`;
    const clean = rawLabel.trim().slice(0, 42) || (delta > 0 ? 'Physical Adv' : 'Physical Lim');
    options.push({
      label: `${clean} (${sign} → WIL ${wilValue})`.slice(0, 80),
      wilValue,
      delta: Math.round(delta),
      source: clean,
    });
  };

  for (const trait of state.advDisads || []) {
    const rawName = String(trait?.name || '').trim();
    if (!rawName) continue;
    const n = rawName.toLowerCase();
    const notes = String(trait?.notes || '').toLowerCase();
    const combined = `${n} ${notes}`;
    // Skip Pain Tolerance (applied to NL damage BEFORE stun!) and Toughness/Frailness (damage multiplier)
    if (/pain\s*tol|\btough(?:ness)?\b|\bfrail(?:ness)?\b/.test(n)) continue;

    // 1. Explicit Physical Advantage (CORPS p. 23: default +2 to one aspect of an Attribute)
    if (/physical\s*ad(?:vantage)?|\bphys\.?\s*ad\b/.test(n)) {
      const explicitMod = combined.match(/([+-]\s*\d+)/);
      const bonus = explicitMod ? Math.min(6, Math.max(1, Math.abs(parseInt(explicitMod[1].replace(/\s+/g, ''), 10)))) : 2;
      addOption(rawName, bonus);
      continue;
    }

    // 2. Explicit Physical Limitation (e.g. "Physical Limitation-2" or notes mentioning -N)
    if (/physical\s*lim(?:itation)?|\bphys\.?\s*lim\b/.test(n)) {
      const explicitMod = combined.match(/(?:[-−]\s*(\d+))|(?:lim(?:itation)?\s*[-−]?\s*(\d+))/i);
      const rawNum = explicitMod ? parseInt(explicitMod[1] || explicitMod[2], 10) : 2;
      const pen = Math.min(6, Math.max(1, Number.isFinite(rawNum) ? rawNum : 2));
      addOption(rawName, -pen);
      continue;
    }

    // 3. Explicit Stun / KO / WIL modifier traits
    if (
      /\b(?:stun|ko|knockout|shock)\s*(?:wil|will|resist|bonus|check|penalty)\b/.test(n) ||
      /\bwil(?:l)?\s*(?:vs\.?|for)\s*(?:stun|ko|knockout|shock)\b/.test(n) ||
      /([+-]\s*\d+)\s*wil\b/.test(combined)
    ) {
      const m =
        combined.match(/([+-]\s*\d+)\s*wil\b/) ||
        n.match(/([+-]\s*\d+)/) ||
        notes.match(/([+-]\s*\d+)\s*(?:wil|stun|ko)/);
      if (m) {
        const val = parseInt(m[1].replace(/\s+/g, ''), 10);
        if (Number.isFinite(val) && val !== 0) {
          addOption(rawName, Math.max(-6, Math.min(6, val)));
        }
      }
    }
  }

  const minWil = options.reduce((mn, o) => Math.min(mn, o.wilValue), baseWil);
  return {
    baseWil,
    minWil,
    hasChoice: options.length > 1,
    options: options.slice(0, 5), // Discord allows max 5 buttons per ActionRow
  };
}

function resolveReadiness(it: CharEquipmentState): CorpsEquipReadiness {
  if (it.readiness === 'drawn' || it.readiness === 'carried' || it.readiness === 'stowed') {
    return it.readiness;
  }
  if (!it.equipped || it.slot === 'stowed') return 'stowed';
  if (it.slot === 'carried') return 'carried';
  return 'drawn';
}

function resolveItemSoak(it: CharEquipmentState): number {
  if (it.soak !== undefined && it.soak !== null && Number.isFinite(Number(it.soak))) {
    return Math.max(0, safeParseNum(it.soak, 0));
  }
  const av = Math.max(0, safeParseNum(it.av, 0));
  const bt = Math.max(0, safeParseNum(it.bt, 0));
  if (bt > 0 && av >= bt) return Math.max(0, av - bt);
  return av;
}

function inferEquipActiveSlot(it: CharEquipmentState): CorpsEquipSlot {
  if (it.slot && it.slot !== 'stowed' && it.slot !== 'carried') {
    return it.slot;
  }
  const soakVal = resolveItemSoak(it);
  const btVal = safeParseNum(it.bt, 0);
  const isArmorCat = Boolean(it.sourceCategory && /armor/i.test(it.sourceCategory));
  const hasArmor = isArmorCat || soakVal > 0 || btVal > 0 || Boolean(it.locArmor && Object.keys(it.locArmor).length > 0);
  if (hasArmor) {
    const n = `${String(it.name || '')} ${String(it.notes || '')}`.toLowerCase();
    if (it.locArmor && Object.keys(it.locArmor).length > 2) return 'full_suit';
    if (/\(full\)|full\s*suit|full\s*body|battlesuit|sealed|exo|power\s*armor|hazmat/.test(n)) return 'full_suit';
    if (/helm|hood|visor|headgear|helmet|cap|hat/.test(n)) return 'head';
    if (/gauntlet|glove/.test(n)) return 'hands';
    if (/sleeve|bracer|vambrace|pauldron|arm\s*guard/.test(n)) return 'arms';
    if (/boot|shoe|greave.*foot/.test(n)) return 'feet';
    if (/greave|leg\s*armor|pant|trouser|shin|thigh/.test(n)) return 'legs';
    return 'torso';
  }
  const isWeapon = Boolean(
    (it.sourceCategory && /weapon/i.test(it.sourceCategory)) ||
      it.dvSummary ||
      it.rm !== undefined ||
      it.rof ||
      it.meleeLength !== undefined ||
      it.ammo?.enabled,
  );
  return isWeapon ? 'weapon_hand' : 'carried';
}

function applyReadinessState(
  it: CharEquipmentState,
  action: 'equip' | 'carry' | 'stow',
): CharEquipmentState {
  if (action === 'equip') {
    return {
      ...it,
      equipped: true,
      readiness: 'drawn',
      slot: inferEquipActiveSlot(it),
      containerId: null,
    };
  }
  if (action === 'carry') {
    return {
      ...it,
      equipped: true,
      readiness: 'carried',
      slot: 'carried',
    };
  }
  return {
    ...it,
    equipped: false,
    readiness: 'stowed',
    slot: 'stowed',
  };
}

const EQUIP_SLOT_LABELS: Record<CorpsEquipSlot, string> = {
  head: 'Head',
  torso: 'Torso',
  arms: 'Arms',
  legs: 'Legs',
  hands: 'Hands',
  feet: 'Feet',
  full_suit: 'Full Suit',
  weapon_hand: 'Weapon Hand',
  carried: 'On Person',
  stowed: 'Stowed',
};

function formatEquipStatusBadge(item: CharEquipmentState): string {
  const r = resolveReadiness(item);
  if (r === 'stowed') return 'Stowed';
  if (r === 'carried') return 'Carried';
  const slotLbl = EQUIP_SLOT_LABELS[item.slot];
  if (!slotLbl || item.slot === 'carried' || item.slot === 'stowed') {
    return 'Equipped';
  }
  return `Equipped · ${slotLbl}`;
}

function slotCoversLoc(slot: CorpsEquipSlot, loc: CorpsHitLocKey): boolean {
  if (slot === 'full_suit') return true;
  if (slot === 'head') return loc === 'head';
  if (slot === 'torso') return loc === 'torso' || loc === 'abdomen';
  if (slot === 'arms' || slot === 'hands') return loc === 'lArm' || loc === 'rArm';
  if (slot === 'legs' || slot === 'feet') return loc === 'lLeg' || loc === 'rLeg';
  return false;
}

type CalledShot = 'none' | 'face' | 'eye' | 'throat' | 'groin' | 'spine';

function armorExcludesFace(eq: CharEquipmentState): boolean {
  const text = `${String(eq.name || '')} ${String(eq.summaryText || '')} ${String(eq.notes || '')}`.toLowerCase();
  return /all\s*but\s*face|open\s*face|no\s*face|half\s*helm/.test(text);
}

function armorIsSealed(eq: CharEquipmentState): boolean {
  if (armorExcludesFace(eq)) return false;
  const text = `${String(eq.name || '')} ${String(eq.summaryText || '')} ${String(eq.notes || '')}`.toLowerCase();
  return /\bsealed\b|vacc|space\s*suit|battle\s*dress|power\s*armor|hazmat|full\s*face|visor|enclosed/.test(text);
}

function computeActiveArmorForLoc(
  state: CorpsBotState,
  loc: CorpsHitLocKey,
  calledShot: CalledShot = 'none',
): { soak: number; bt: number } {
  const hl = state.hitLocs?.[loc];
  const wb = state.hitLocs?.wholeBody;
  // Use modSoak when explicitly set, falling back to legacy manualArmor (never sum both!)
  const ownModSoak =
    hl?.modSoak !== undefined && hl?.modSoak !== null
      ? safeParseNum(hl.modSoak, 0)
      : safeParseNum(hl?.manualArmor, 0);
  const ownModBt = safeParseNum(hl?.modBt, 0);
  const wbModSoak =
    loc !== 'wholeBody'
      ? wb?.modSoak !== undefined && wb?.modSoak !== null
        ? safeParseNum(wb.modSoak, 0)
        : safeParseNum(wb?.manualArmor, 0)
      : 0;
  const wbModBt = loc !== 'wholeBody' ? safeParseNum(wb?.modBt, 0) : 0;

  const manualSoak = calledShot === 'eye' ? 0 : ownModSoak + wbModSoak;
  const manualBt = calledShot === 'eye' ? 0 : ownModBt + wbModBt;

  let equipSoak = 0;
  let equipBt = 0;
  const bodyLimbKeys: CorpsHitLocKey[] = ['head', 'torso', 'rArm', 'lArm', 'abdomen', 'rLeg', 'lLeg'];

  for (const eq of state.equipment || []) {
    const r = resolveReadiness(eq);
    if (r !== 'drawn' || eq.slot === 'stowed' || eq.slot === 'carried' || eq.isShield) continue;

    // Eye bypasses unsealed armor; Face bypasses "All but face" armor (CORPS p. 130)
    if (loc === 'head') {
      if (calledShot === 'eye' && !armorIsSealed(eq)) continue;
      if (calledShot === 'face' && armorExcludesFace(eq)) continue;
    }

    if (Array.isArray(eq.coveredLimbs)) {
      if (loc === 'wholeBody') {
        if (!bodyLimbKeys.every((k) => eq.coveredLimbs!.includes(k))) continue;
      } else if (!eq.coveredLimbs.includes(loc)) {
        continue;
      }
    }

    if (eq.locArmor && Object.keys(eq.locArmor).length > 0) {
      const specific =
        eq.locArmor[loc] ??
        (loc !== 'wholeBody' && !Array.isArray(eq.coveredLimbs) ? eq.locArmor.wholeBody : undefined) ??
        (loc === 'wholeBody' && eq.slot === 'full_suit' ? eq.locArmor.torso : undefined);
      if (specific) {
        equipSoak = Math.max(equipSoak, safeParseNum(specific.soak, 0));
        equipBt = Math.max(equipBt, safeParseNum(specific.bt, 0));
      } else if (Array.isArray(eq.coveredLimbs) && loc !== 'wholeBody' && eq.coveredLimbs.includes(loc)) {
        const sVal = resolveItemSoak(eq);
        const bVal = safeParseNum(eq.bt, 0);
        if (sVal > 0 || bVal > 0) {
          equipSoak = Math.max(equipSoak, sVal);
          equipBt = Math.max(equipBt, bVal);
        }
      }
      continue;
    }

    if (!Array.isArray(eq.coveredLimbs) && !slotCoversLoc(eq.slot, loc)) continue;
    const sVal = resolveItemSoak(eq);
    const bVal = safeParseNum(eq.bt, 0);
    if (sVal > 0 || bVal > 0) {
      equipSoak = Math.max(equipSoak, sVal);
      equipBt = Math.max(equipBt, bVal);
    }
  }

  return {
    soak: Math.max(0, Math.round(equipSoak + manualSoak)),
    bt: Math.max(0, Math.round(equipBt + manualBt)),
  };
}

function formatActiveArmorSummary(state: CorpsBotState): string {
  const head = computeActiveArmorForLoc(state, 'head');
  const torso = computeActiveArmorForLoc(state, 'torso');
  const lArm = computeActiveArmorForLoc(state, 'lArm');
  const rArm = computeActiveArmorForLoc(state, 'rArm');
  const lLeg = computeActiveArmorForLoc(state, 'lLeg');
  const rLeg = computeActiveArmorForLoc(state, 'rLeg');
  const armsStr =
    lArm.soak === rArm.soak && lArm.bt === rArm.bt
      ? `${rArm.soak}/${rArm.bt}`
      : `R ${rArm.soak}/${rArm.bt}, L ${lArm.soak}/${lArm.bt}`;
  const legsStr =
    lLeg.soak === rLeg.soak && lLeg.bt === rLeg.bt
      ? `${rLeg.soak}/${rLeg.bt}`
      : `R ${rLeg.soak}/${rLeg.bt}, L ${lLeg.soak}/${lLeg.bt}`;
  return `Head ${head.soak}/${head.bt}, Torso ${torso.soak}/${torso.bt}, Arms ${armsStr}, Legs ${legsStr}`;
}

function computeCarriedMassAndEnc(state: CorpsBotState): {
  carriedMassKg: number;
  encPenalty: number;
  totalImp: number;
  currentHlt: number;
  baseHlt: number;
  bleedHltLost: number;
  exertionHltLost: number;
} {
  let carriedMassKg = 0;
  for (const eq of state.equipment || []) {
    if (resolveReadiness(eq) === 'stowed') continue;
    const qty = safeParseQty(eq);
    const rawMass = eq.massKg ?? (eq as unknown as { mass?: unknown }).mass;
    let unitMass = safeParseMassKg(rawMass);
    if (eq.ammo?.enabled) {
      const extraMags = Math.max(0, safeParseNum(eq.ammo.extraMags, 0));
      const magMassKg = safeParseMassKg(eq.ammo.magMassKg);
      unitMass += extraMags * magMassKg;
      const looseRounds = Math.max(0, safeParseNum(eq.ammo.looseRounds, 0));
      const roundMassG = safeParseMassKg(eq.ammo.roundMassG);
      if (looseRounds > 0 && roundMassG > 0) {
        unitMass += (looseRounds * roundMassG) / 1000;
      }
    }
    const itemTotal = unitMass * qty;
    if (Number.isFinite(itemTotal) && itemTotal > 0) {
      carriedMassKg += itemTotal;
    }
  }
  // CORPS Basic p. 83 Encumbrance Table: Normal Full Load = STR² kg
  const str = Math.max(1, safeParseNum(state.attrs?.STR, 5));
  const fullLoadKg = str * str;
  const encPenalty =
    carriedMassKg <= fullLoadKg * 0.25
      ? 0
      : carriedMassKg <= fullLoadKg * 0.5
        ? -1
        : carriedMassKg <= fullLoadKg
          ? -2
          : carriedMassKg <= fullLoadKg * 2
            ? -4
            : carriedMassKg <= fullLoadKg * 3
              ? -6
              : carriedMassKg <= fullLoadKg * 4
                ? -8
                : carriedMassKg <= fullLoadKg * 5
                  ? -10
                  : -12;

  let totalImp = 0;
  for (const k of HIT_LOC_KEYS) {
    const hl = state.hitLocs?.[k];
    if (!hl) continue;
    const imp = Math.max(0, safeParseNum(hl.imp, 0));
    const nl = Math.max(0, safeParseNum(hl.nl, 0));
    const shock = Math.max(0, Math.min(10, safeParseNum(hl.turnShock, 0)));
    if (shock > 0) {
      const lethalImpPart = Math.max(0, imp - nl);
      totalImp += Math.min(10, Math.max(imp, lethalImpPart + shock));
    } else {
      totalImp += imp;
    }
  }

  // CORPS pp. 47-49: Taking damage to hit locations does NOT subtract from HLT!
  // HLT is only reduced by -1 per Bleeder tick (bleedHltLost) or exertion.
  const baseHlt = Math.max(1, Math.round(safeParseNum(state.attrs?.HLT, 5)));
  const exertionMax = Math.max(1, Math.round((baseHlt * (baseHlt + 1)) / 2));
  const manualExertion = Math.max(0, Math.round(safeParseNum(state.exertionUsed, 0)));
  const exertionRemaining = Math.max(0, exertionMax - manualExertion);
  const exertionCurrentHlt =
    exertionRemaining <= 0
      ? 0
      : Math.min(baseHlt, Math.ceil((-1 + Math.sqrt(1 + 8 * exertionRemaining)) / 2));
  const exertionHltLost = Math.max(0, baseHlt - exertionCurrentHlt);

  const autoDamageDisabled = Boolean(state.disableAutoDamageEffects);
  const rawBleedHltLost = (state.bleedingWounds || []).reduce(
    (sum, w) => sum + Math.max(0, Math.round(safeParseNum((w as { hltLost?: unknown }).hltLost, 0))),
    0,
  );
  const bleedHltLost = autoDamageDisabled ? 0 : Math.min(baseHlt, rawBleedHltLost);
  const currentHlt = Math.max(0, baseHlt - exertionHltLost - bleedHltLost);

  return {
    carriedMassKg: Number.isFinite(carriedMassKg) ? Math.round(carriedMassKg * 100) / 100 : 0,
    encPenalty: Number.isFinite(encPenalty) ? encPenalty : 0,
    totalImp: Number.isFinite(totalImp) ? totalImp : 0,
    currentHlt,
    baseHlt,
    bleedHltLost,
    exertionHltLost,
  };
}

function rebuildUpdatedCorpsEmbedAndText(
  state: CorpsBotState,
  prevEmbed?: Record<string, unknown>,
  prevDiscordText?: string,
): { embed: Record<string, unknown>; discordText: string } {
  const name = String(state.name || 'Unnamed Operative');
  const occ = String(state.occupation || '');
  const attrs = state.attrs || {};
  const vitals = computeCarriedMassAndEnc(state);
  const activeBleeds = (state.bleedingWounds || []).filter((w) => w.status === 'bleeding').length;

  const armorTraumaParts: string[] = [];
  for (const k of ['head', 'torso', 'abdomen', 'rArm', 'lArm', 'rLeg', 'lLeg', 'wholeBody'] as CorpsHitLocKey[]) {
    const arm = computeActiveArmorForLoc(state, k);
    const hl = state.hitLocs?.[k];
    const lt = hl?.lt || 0;
    const nl = hl?.nl || 0;
    const imp = hl?.imp || 0;
    const shock = Math.max(0, Math.min(10, safeParseNum(hl?.turnShock, 0)));
    const isBroken =
      hl?.brokenBone !== undefined
        ? Boolean(hl.brokenBone)
        : k !== 'head' && k !== 'wholeBody' && lt > 5;
    if (arm.soak > 0 || arm.bt > 0 || lt > 0 || nl > 0 || imp > 0 || shock > 0 || isBroken) {
      const shortLbl =
        k === 'head'
          ? 'Head'
          : k === 'torso'
          ? 'Torso'
          : k === 'abdomen'
          ? 'Abd'
          : k === 'rArm'
          ? 'RArm'
          : k === 'lArm'
          ? 'LArm'
          : k === 'rLeg'
          ? 'RLeg'
          : k === 'lLeg'
          ? 'LLeg'
          : 'Body';
      armorTraumaParts.push(
        `${shortLbl}: ${arm.soak}/${arm.bt}${lt || nl ? ` (${lt}LT/${nl}NL)` : ''}${imp ? ` -${imp}` : ''}${shock ? ` S${shock}` : ''}${isBroken ? ' [BRK]' : ''}`,
      );
    }
  }

  const activeWeapons = (state.equipment || [])
    .filter((it) => resolveReadiness(it) !== 'stowed' && (it.dvSummary || it.slot === 'weapon_hand'))
    .slice(0, 6)
    .map((w) => {
      const rTag = resolveReadiness(w) === 'drawn' ? 'Eq' : 'Car';
      const ammoTxt = w.ammo?.enabled ? ` [${w.ammo.loaded}/${w.ammo.capacity}]` : '';
      return `• ${w.name} [${rTag}]${w.dvSummary ? ` (${w.dvSummary})` : ''}${ammoTxt}`;
    })
    .join('\n');

  const prevFields = Array.isArray(prevEmbed?.fields)
    ? (prevEmbed!.fields as Array<{ name?: string; value?: string; inline?: boolean }>)
    : [];

  const nextFields: Array<{ name: string; value: string; inline?: boolean }> = [];
  let replacedVitals = false;
  let replacedTrauma = false;
  let replacedWeapons = false;

  for (const f of prevFields) {
    const fName = String(f?.name || 'Info');
    if (/vitals/i.test(fName)) {
      replacedVitals = true;
      nextFields.push({
        name: fName,
        value: `Eff HLT **${vitals.currentHlt}**/${vitals.baseHlt} · Imp **-${vitals.totalImp}** · Bleeds **${activeBleeds}** · Load **${vitals.carriedMassKg.toFixed(1)}kg** (Enc ${vitals.encPenalty})`,
        inline: false,
      });
    } else if (/soak|trauma/i.test(fName)) {
      replacedTrauma = true;
      if (armorTraumaParts.length > 0) {
        nextFields.push({
          name: 'Soak / BT & Trauma',
          value: armorTraumaParts.join(' · ').slice(0, 1000),
          inline: false,
        });
      }
    } else if (/active weapons/i.test(fName)) {
      replacedWeapons = true;
      if (activeWeapons) {
        nextFields.push({
          name: 'Active Weapons',
          value: activeWeapons.slice(0, 1000),
          inline: true,
        });
      }
    } else {
      nextFields.push({
        name: fName,
        value: String(f?.value || '—'),
        inline: Boolean(f?.inline),
      });
    }
  }

  if (!replacedVitals) {
    nextFields.unshift({
      name: 'Vitals & Load',
      value: `Eff HLT **${vitals.currentHlt}**/${vitals.baseHlt} · Imp **-${vitals.totalImp}** · Bleeds **${activeBleeds}** · Load **${vitals.carriedMassKg.toFixed(1)}kg** (Enc ${vitals.encPenalty})`,
      inline: false,
    });
  }
  if (!replacedTrauma && armorTraumaParts.length > 0) {
    nextFields.splice(1, 0, {
      name: 'Soak / BT & Trauma',
      value: armorTraumaParts.join(' · ').slice(0, 1000),
      inline: false,
    });
  }
  if (!replacedWeapons && activeWeapons) {
    nextFields.push({
      name: 'Active Weapons',
      value: activeWeapons.slice(0, 1000),
      inline: true,
    });
  }

  const attrsLine = (['STR', 'AGL', 'AWR', 'WIL', 'HLT', 'POW'] as const)
    .map((k) => `**${k}** ${attrs[k] ?? 5}`)
    .join(' · ');

  const embed: Record<string, unknown> = {
    ...(prevEmbed || {}),
    title:
      typeof prevEmbed?.title === 'string' && prevEmbed.title.trim()
        ? prevEmbed.title
        : `${name}${occ ? ` — ${occ}` : ''}`,
    description:
      typeof prevEmbed?.description === 'string' && prevEmbed.description.trim()
        ? prevEmbed.description
        : attrsLine,
    color: activeBleeds > 0 ? 0xdc2626 : 0x0284c7,
    fields: nextFields.slice(0, 12),
    footer: { text: '3G3 & CORPS Workbench · CORPS 2E (Live Discord State)' },
    timestamp: new Date().toISOString(),
  };

  const discordText = prevDiscordText || `${name}${occ ? ` — ${occ}` : ''}\n${attrsLine}`;
  return { embed, discordText };
}

// ── DAMAGE COMMAND PARSING & EXECUTION ───────────────────────────────────────

type DamageType = 'non_lethal' | 'lethal' | 'combination';
type DamageSpecial = 'none' | 'ap' | 'hp';

interface CorpsLocModifiers {
  impMod: number;
  efMod: number;
  maxImpPerHit: number;
  stunCap: number;
  autokillMargin: number | null;
}

const CORPS_LOC_MODS: Record<CorpsHitLocKey, CorpsLocModifiers> = {
  head: { impMod: -1, efMod: 1, maxImpPerHit: 10, stunCap: 12, autokillMargin: 3 },
  torso: { impMod: 0, efMod: 0, maxImpPerHit: 5, stunCap: 10, autokillMargin: 5 },
  abdomen: { impMod: 0, efMod: 0, maxImpPerHit: 5, stunCap: 10, autokillMargin: 7 },
  wholeBody: { impMod: 0, efMod: 0, maxImpPerHit: 5, stunCap: 10, autokillMargin: 7 },
  rArm: { impMod: 1, efMod: -1, maxImpPerHit: 5, stunCap: 8, autokillMargin: null },
  lArm: { impMod: 1, efMod: -1, maxImpPerHit: 5, stunCap: 8, autokillMargin: null },
  rLeg: { impMod: 1, efMod: -1, maxImpPerHit: 5, stunCap: 8, autokillMargin: null },
  lLeg: { impMod: 1, efMod: -1, maxImpPerHit: 5, stunCap: 8, autokillMargin: null },
};

function parseDamageType(raw: string): DamageType | null {
  const t = raw.trim().toLowerCase().replace(/[_\s]+/g, '-');
  if (t === 'nl' || t === 'non-lethal' || t === 'nonlethal' || t === 'stun' || t === 'blunt') {
    return 'non_lethal';
  }
  if (t === 'l' || t === 'lt' || t === 'lethal' || t === 'kill') {
    return 'lethal';
  }
  if (t === 'c' || t === 'comb' || t === 'combo' || t === 'combination') {
    return 'combination';
  }
  return null;
}

function parseDamageLocation(raw: string): {
  loc: CorpsHitLocKey;
  calledShot: CalledShot;
  label: string;
} | null {
  const s = raw.trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (!s) return null;
  if (s === '0' || s === 'all' || s === 'whole' || s === 'wholebody' || s === 'body') {
    return { loc: 'wholeBody', calledShot: 'none', label: 'Whole Body' };
  }
  if (s === '1' || s === 'head' || s === 'skull' || s === 'brain') {
    return { loc: 'head', calledShot: 'none', label: 'Head (1)' };
  }
  if (s === 'face') {
    return { loc: 'head', calledShot: 'face', label: 'Head — Face (Called Shot)' };
  }
  if (s === 'eye' || s === 'eyes') {
    return { loc: 'head', calledShot: 'eye', label: 'Head — Eye (Called Shot)' };
  }
  if (s === 'throat' || s === 'neck') {
    return { loc: 'head', calledShot: 'throat', label: 'Head — Throat/Neck (Called Shot)' };
  }
  if (s === '2' || s === 'rarm' || s === 'rightarm' || s === 'rhand' || s === 'righthand') {
    return { loc: 'rArm', calledShot: 'none', label: 'Right Arm (2)' };
  }
  if (s === '3' || s === '4' || s === 'torso' || s === 'chest' || s === 'back' || s === 'ribs') {
    return { loc: 'torso', calledShot: 'none', label: 'Torso (3–4)' };
  }
  if (s === 'spine') {
    return { loc: 'torso', calledShot: 'spine', label: 'Torso — Spine (Called Shot)' };
  }
  if (s === '5' || s === 'larm' || s === 'leftarm' || s === 'lhand' || s === 'lefthand') {
    return { loc: 'lArm', calledShot: 'none', label: 'Left Arm (5)' };
  }
  if (s === '6' || s === 'abdomen' || s === 'abd' || s === 'belly' || s === 'stomach' || s === 'gut' || s === 'vitals') {
    return { loc: 'abdomen', calledShot: 'none', label: 'Abdomen (6)' };
  }
  if (s === 'groin' || s === 'pelvis') {
    return { loc: 'abdomen', calledShot: 'groin', label: 'Abdomen — Groin (Called Shot)' };
  }
  if (s === '7' || s === '9' || s === 'rleg' || s === 'rightleg' || s === 'urleg' || s === 'lrleg' || s === 'rfoot') {
    return { loc: 'rLeg', calledShot: 'none', label: s === '7' ? 'Upper Right Leg (7)' : s === '9' ? 'Lower Right Leg (9)' : 'Right Leg (7, 9)' };
  }
  if (s === '8' || s === '10' || s === 'lleg' || s === 'leftleg' || s === 'ulleg' || s === 'llleg' || s === 'lfoot') {
    return { loc: 'lLeg', calledShot: 'none', label: s === '8' ? 'Upper Left Leg (8)' : s === '10' ? 'Lower Left Leg (10)' : 'Left Leg (8, 10)' };
  }
  return null;
}

function parseDamageSpecial(raw: string | undefined): DamageSpecial | null {
  if (!raw || !raw.trim()) return 'none';
  const s = raw.trim().toLowerCase();
  if (s === 'normal' || s === 'std' || s === 'standard' || s === 'none') return 'none';
  if (s === 'ap' || s === 'armorpiercing' || s === 'armor-piercing') return 'ap';
  if (s === 'hp' || s === 'hollowpoint' || s === 'hollow-point') return 'hp';
  return null;
}

function parseDamageArgs(rawArgs: string): {
  ok: true;
  dv: number;
  type: DamageType;
  loc: CorpsHitLocKey;
  locLabel: string;
  calledShot: CalledShot;
  special: DamageSpecial;
} | { ok: false; error: string } {
  const tokens = rawArgs.trim().split(/\s+/).filter(Boolean);
  if (tokens.length < 3) {
    return {
      ok: false,
      error:
        'Usage: `/corps damage dv:<DV> type:<LT|NL|Comb> location:<loc> [special:AP|HP]`\nExamples: `/corps damage dv:10 type:LT location:torso special:AP` · `/corps damage dv:8 type:NL location:head`',
    };
  }
  const dv = Number(tokens[0]);
  if (!Number.isFinite(dv) || dv <= 0 || dv > 10000) {
    return { ok: false, error: `Invalid DV \`${tokens[0]}\`. Provide a positive number (e.g. \`10\`).` };
  }

  let typeStr = tokens[1];
  let nextIdx = 2;
  if (typeStr.toLowerCase() === 'non' && tokens[2]?.toLowerCase() === 'lethal') {
    typeStr = 'non-lethal';
    nextIdx = 3;
  }
  const dmgType = parseDamageType(typeStr);
  if (!dmgType) {
    return {
      ok: false,
      error: `Unknown damage type \`${typeStr}\`. Use \`LT\`/\`Lethal\`, \`NL\`/\`Non-Lethal\`, or \`Comb\`/\`Combination\`.`,
    };
  }

  const remaining = tokens.slice(nextIdx);
  if (remaining.length === 0) {
    return {
      ok: false,
      error: 'Missing hit location. Use `1`–`10`, `0`/`all`, `head`, `face`, `torso`, `abdomen`, `rarm`, `larm`, `rleg`, `lleg`, `eye`, `throat`, `groin`, or `spine`.',
    };
  }

  let special: DamageSpecial = 'none';
  if (remaining.length >= 2) {
    const maybeSpec = parseDamageSpecial(remaining[remaining.length - 1]);
    if (maybeSpec !== null) {
      special = maybeSpec;
      remaining.pop();
    }
  }

  const locToken = remaining.join(' ');
  const parsedLoc = parseDamageLocation(locToken);
  if (!parsedLoc) {
    return {
      ok: false,
      error: `Unknown hit location \`${locToken}\`. Use \`1\`–\`10\`, \`0\`/\`all\`, \`head\`, \`face\`, \`torso\`, \`abdomen\`, \`rarm\`, \`larm\`, \`rleg\`, \`lleg\`, \`eye\`, \`throat\`, \`groin\`, or \`spine\`.`,
    };
  }

  return {
    ok: true,
    dv,
    type: dmgType,
    loc: parsedLoc.loc,
    locLabel: parsedLoc.label,
    calledShot: parsedLoc.calledShot,
    special,
  };
}

function formatKoDuration(koSec: number): string {
  if (koSec >= 3600) return `${(koSec / 3600).toFixed(1)} hr (${koSec}s)`;
  if (koSec >= 60) return `${(koSec / 60).toFixed(1)} min (${koSec}s)`;
  return `${koSec} sec`;
}

export function resolveStunCheckRoll(params: {
  effWil: number;
  baseWil: number;
  stunWilMod: number;
  stunWilModSource: string | null;
  stunDiff: number;
  r1Override?: number;
  r2Override?: number;
}): {
  line: string;
  stunPenalty: number;
  koDurationLabel: string | null;
} {
  const { effWil, baseWil, stunWilMod, stunWilModSource, stunDiff } = params;
  const wilDisplay =
    stunWilMod !== 0
      ? `Base WIL ${baseWil} ${stunWilMod > 0 ? `+ ${stunWilMod}` : `− ${Math.abs(stunWilMod)}`} (${stunWilModSource || 'Stun Mod'}) = **${effWil}**`
      : `Base WIL **${baseWil}** (Mod 0)`;

  const delta = stunDiff - effWil;
  if (delta <= 0) {
    return {
      line: `💫 **Stun / KO Check (p. 50):** ${wilDisplay} vs Diff **${stunDiff}** → **AUTO-PASS (Conscious)**`,
      stunPenalty: 0,
      koDurationLabel: null,
    };
  }

  const r1 = params.r1Override ?? rollDie(10);
  let failBy = 0;
  let targetLabel = '';
  let rollLabel = `Rolled **${r1}**`;

  if (delta <= 5) {
    const target = 11 - 2 * delta;
    targetLabel = `≤ ${target}`;
    failBy = r1 <= target ? 0 : r1 - target;
  } else if (delta <= 10) {
    const secondTarget = 11 - 2 * (delta - 5);
    targetLabel = `Long Shot (1, then ≤ ${secondTarget})`;
    if (r1 === 1) {
      const r2 = params.r2Override ?? rollDie(10);
      rollLabel = `Rolled **[1, ${r2}]**`;
      failBy = r2 <= secondTarget ? 0 : r2 - secondTarget;
    } else {
      failBy = r1 - 1 + (delta - 5);
    }
  } else {
    targetLabel = 'Impossible (Auto-Fail)';
    failBy = Math.max(effWil + 1, delta + r1 - 1);
  }

  if (failBy <= 0) {
    return {
      line: `💫 **Stun / KO Check (p. 50):** ${wilDisplay} vs Diff **${stunDiff}** (${targetLabel}) → ${rollLabel} → **PASS (Conscious)**`,
      stunPenalty: 0,
      koDurationLabel: null,
    };
  }

  if (failBy <= effWil) {
    return {
      line: `💫 **Stun / KO Check (p. 50):** ${wilDisplay} vs Diff **${stunDiff}** (${targetLabel}) → ${rollLabel} (missed by **${failBy}** ≤ WIL ${effWil}) → **STUNNED (+${failBy} to all actions through end of next turn)**`,
      stunPenalty: failBy,
      koDurationLabel: null,
    };
  }

  const overWil = failBy - effWil;
  const koSec = 10 * Math.pow(2, Math.min(20, overWil - 1));
  const dur = formatKoDuration(koSec);
  return {
    line: `💫 **Stun / KO Check (p. 50):** ${wilDisplay} vs Diff **${stunDiff}** (${targetLabel}) → ${rollLabel} (missed by **${failBy}** > WIL ${effWil}) → **KNOCKED OUT for ${dur}**`,
    stunPenalty: 0,
    koDurationLabel: dur,
  };
}

export interface DamageRollOverrides {
  efRollOverride?: number;
  stunRollOverride?: number;
  stunRoll2Override?: number;
  /** When true, pause stun roll & return damageMeta.pendingStunChoice if character has Physical Adv/Lim modifying WIL and lowest WIL does not auto-succeed */
  deferStunIfChoice?: boolean;
  /** Player-selected WIL override for resolving a deferred stun check */
  stunWilOverride?: { value: number; label: string };
  /** CORPS p. 62 Increased Damage from Extra Difficulty — capped at armor-penetrating DV! */
  extraDamage?: {
    amount: number;
    type: 'non_lethal' | 'lethal';
  };
  /** CORPS v1.0 p. 40 Graze: checks armor against full DV, then deals 1 point of damage if armor is penetrated */
  isGraze?: boolean;
  /** CORPS v1.0 p. 40 Half Hit (margin 1): checks armor against full DV, then halves penetrating damage (ceil) */
  isHalfHit?: boolean;
  /** CORPS v1.0 p. 47 Thrusting / puncturing attack: -1 Impairment modifier on hits */
  isThrusting?: boolean;
}

export function executeDiscordCorpsDamage(
  stateInput: CorpsBotState,
  rawArgs: string,
  prevEmbed?: Record<string, unknown>,
  prevDiscordText?: string,
  overrides?: DamageRollOverrides,
): DiscordCorpsActionResult {
  const parsed = parseDamageArgs(rawArgs);
  if (!parsed.ok) {
    return {
      ok: false,
      mutated: false,
      title: 'CORPS Damage — Invalid Syntax',
      summary: parsed.error,
      details: [],
      color: 0xef4444,
    };
  }

  const state: CorpsBotState = JSON.parse(JSON.stringify(stateInput || {}));
  const charName = String(state.name || 'Unnamed Operative');
  const traits = parseCorpsCombatTraits(state);
  const locCfg = CORPS_LOC_MODS[parsed.loc];
  const isLimb =
    parsed.loc === 'rArm' || parsed.loc === 'lArm' || parsed.loc === 'rLeg' || parsed.loc === 'lLeg';

  const baseWil = Math.max(1, Math.round(safeParseNum(state.attrs?.WIL, 5)));
  // CORPS Basic p. 6: Aptitude = round(Attr / 4); WIL 1 has Aptitude 0
  const wilApt = Math.max(0, Math.round(baseWil / 4));
  const effWil = Math.max(1, baseWil + traits.stunWilMod);

  const rawArmor = computeActiveArmorForLoc(state, parsed.loc, parsed.calledShot);
  let effSoak = rawArmor.soak;
  let effBt = rawArmor.bt;
  if (parsed.special === 'ap') {
    effSoak = Math.floor(rawArmor.soak / 2);
    effBt = Math.floor(rawArmor.bt / 2);
  } else if (parsed.special === 'hp') {
    effSoak = Math.ceil(rawArmor.soak * 1.5);
    effBt = Math.ceil(rawArmor.bt * 1.5);
  }

  let rawLethal = 0;
  let rawNonLethal = 0;
  const rawAfterSoak = Math.max(0, parsed.dv - effSoak);
  // CORPS v1.0 p. 40: Grazing hit does 1 pt if armor penetrated; Half Hit halves penetrating DV (ceil) AFTER armor soak
  const afterSoak = overrides?.isGraze
    ? rawAfterSoak > 0
      ? 1
      : 0
    : overrides?.isHalfHit
      ? rawAfterSoak > 0
        ? Math.ceil(rawAfterSoak / 2)
        : 0
      : rawAfterSoak;
  // CORPS p. 62 Increased Damage: extra damage cannot exceed the DV that penetrated armor!
  const extraReq = overrides?.isGraze ? 0 : Math.max(0, Math.round(Number(overrides?.extraDamage?.amount) || 0));
  const extraApplied = Math.min(extraReq, afterSoak);
  const extraType = overrides?.extraDamage?.type;

  const baseScaled = Math.max(0, Math.round(Number((afterSoak * traits.toughnessMult).toFixed(6))));
  const extraScaled =
    extraApplied > 0
      ? Math.max(0, Math.round(Number((extraApplied * traits.toughnessMult).toFixed(6))))
      : 0;

  if (parsed.type === 'lethal') {
    const bluntConverted = Math.min(effBt, baseScaled);
    rawLethal = Math.max(0, baseScaled - bluntConverted);
    rawNonLethal = bluntConverted;
  } else if (parsed.type === 'non_lethal') {
    // CORPS p. 46: Blunt trauma has no effect vs. non-lethal attacks
    rawNonLethal = baseScaled;
  } else {
    // CORPS pp. 45–46: Blunt trauma has no effect vs. combination; split half each, rounding fractions toward NL
    rawLethal = Math.floor(baseScaled / 2);
    rawNonLethal = Math.ceil(baseScaled / 2);
  }

  if (extraScaled > 0) {
    if (extraType === 'lethal') {
      // Extra lethal damage respects any remaining BT on the hit if base wasn't already BT-converted
      const btRemaining = parsed.type === 'lethal' ? Math.max(0, effBt - rawNonLethal) : effBt;
      const extraBt = Math.min(btRemaining, extraScaled);
      rawLethal += Math.max(0, extraScaled - extraBt);
      rawNonLethal += extraBt;
    } else {
      rawNonLethal += extraScaled;
    }
  }

  const lethalTaken = Math.max(0, Math.round(rawLethal));
  const nlRaw = Math.max(0, Math.round(rawNonLethal));

  // Pain Tolerance (p. 23): removes up to WIL Aptitude DV from Non-Lethal damage after Soak, Toughness, and BT
  const painCap = traits.hasPainTolerance ? wilApt : 0;
  const painIgnored = Math.min(nlRaw, painCap);
  const nlEffective = Math.max(0, nlRaw - painIgnored);

  // Attack-type Impairment & Eventually Fatal modifiers (p. 47)
  const atkImpMod =
    (parsed.special === 'ap' ? -2 : parsed.special === 'hp' ? 1 : 0) +
    (overrides?.isThrusting ? -1 : 0);
  const atkEfMod = parsed.special === 'ap' ? -1 : parsed.special === 'hp' ? 1 : 0;

  // Impairment Formula (CORPS Basic p. 47 & Sample Combat p. 68):
  // - Lethal > 0: clamp(lethalTaken + impMod + atkImpMod, 1, maxImpPerHit)
  // - Lasting NL (`nl` box): ceil(nlEffective / 10), NO location modifier
  // - Turn impairment / shock: apply impMod ONCE per hit, capped at maxImpPerHit (10 Head, 5 elsewhere)
  const rawLethalImpUnclamped = lethalTaken > 0 ? lethalTaken + locCfg.impMod + atkImpMod : 0;
  const hitLethalImp =
    lethalTaken > 0 ? Math.min(locCfg.maxImpPerHit, Math.max(1, rawLethalImpUnclamped)) : 0;
  const nlLastingImp = nlEffective > 0 ? Math.min(locCfg.maxImpPerHit, Math.ceil(nlEffective / 10)) : 0;
  const hitLastingImp = Math.min(locCfg.maxImpPerHit, hitLethalImp + nlLastingImp);
  let nlTurnShock = 0;
  let hitTurnImp = 0;
  if (lethalTaken > 0 && nlEffective > 0) {
    const rawCombinedTurn = Math.max(1, lethalTaken + nlEffective + locCfg.impMod + atkImpMod);
    hitTurnImp = Math.min(locCfg.maxImpPerHit, Math.max(hitLastingImp, rawCombinedTurn));
    nlTurnShock = Math.max(0, hitTurnImp - hitLethalImp);
  } else if (nlEffective > 0) {
    nlTurnShock = Math.max(0, Math.min(locCfg.maxImpPerHit, nlEffective + locCfg.impMod));
    hitTurnImp = Math.min(locCfg.maxImpPerHit, Math.max(hitLastingImp, nlTurnShock));
  } else if (lethalTaken > 0) {
    hitTurnImp = hitLastingImp;
  }

  const hitLocs: Record<CorpsHitLocKey, HitLocDamageState> = {
    head: { nl: 0, lt: 0, imp: 0, ...(state.hitLocs?.head || {}) },
    torso: { nl: 0, lt: 0, imp: 0, ...(state.hitLocs?.torso || {}) },
    rArm: { nl: 0, lt: 0, imp: 0, ...(state.hitLocs?.rArm || {}) },
    lArm: { nl: 0, lt: 0, imp: 0, ...(state.hitLocs?.lArm || {}) },
    abdomen: { nl: 0, lt: 0, imp: 0, ...(state.hitLocs?.abdomen || {}) },
    rLeg: { nl: 0, lt: 0, imp: 0, ...(state.hitLocs?.rLeg || {}) },
    lLeg: { nl: 0, lt: 0, imp: 0, ...(state.hitLocs?.lLeg || {}) },
    wholeBody: { nl: 0, lt: 0, imp: 0, ...(state.hitLocs?.wholeBody || {}) },
  };

  const prevLoc = hitLocs[parsed.loc];
  const prevLt = Math.max(0, safeParseNum(prevLoc.lt, 0));
  const prevNl = Math.max(0, safeParseNum(prevLoc.nl, 0));
  const prevMaxLt = Math.max(0, safeParseNum(prevLoc.maxLt, prevLt));
  const prevImp =
    prevLoc.exactImp && Number.isFinite(Number(prevLoc.imp))
      ? Math.max(0, safeParseNum(prevLoc.imp, 0))
      : Math.min(
          10,
          (prevLt > 0 ? Math.max(1, prevLt + locCfg.impMod) : 0) + prevNl,
        );
  const prevLethalImp = Math.max(0, prevImp - prevNl);
  const prevMaxLethalImp = Math.max(
    0,
    safeParseNum(
      prevLoc.maxLethalImp,
      prevLt > 0 ? Math.min(locCfg.maxImpPerHit, Math.max(1, prevMaxLt + locCfg.impMod)) : 0,
    ),
  );

  let nextLt = prevLt;
  let nextMaxLt = prevMaxLt;
  let nextLethalImp = prevLethalImp;
  let nextMaxLethalImp = prevMaxLethalImp;
  let nextNl = prevNl;

  // Store actual lethal damage in hitLocs.lt and location/ammo-modified impairment in hitLocs.imp
  if (lethalTaken > 0) {
    const hitLtActual = Math.min(10, lethalTaken);
    if (prevLt <= 0) {
      nextLt = hitLtActual;
      nextMaxLt = hitLtActual;
    } else if (hitLtActual > prevMaxLt) {
      const priorExtra = Math.max(0, prevLt - prevMaxLt);
      nextMaxLt = hitLtActual;
      nextLt = Math.min(10, hitLtActual + priorExtra + 1);
    } else {
      nextLt = Math.min(10, prevLt + 1);
    }

    if (prevLethalImp <= 0) {
      nextLethalImp = Math.min(10, hitLethalImp);
      nextMaxLethalImp = hitLethalImp;
    } else if (hitLethalImp > prevMaxLethalImp) {
      const priorExtraImp = Math.max(0, prevLethalImp - prevMaxLethalImp);
      nextMaxLethalImp = hitLethalImp;
      nextLethalImp = Math.min(10, hitLethalImp + priorExtraImp + 1);
    } else {
      nextLethalImp = Math.min(10, prevLethalImp + 1);
    }

    if (nextNl + nextLt > 10) {
      nextNl = Math.max(0, 10 - nextLt);
    }
  }

  if (nlLastingImp > 0) {
    nextNl = Math.min(Math.max(0, 10 - nextLt), nextNl + nlLastingImp);
  }

  const nextImp = Math.min(10, nextLethalImp + nextNl);
  // CORPS p. 50 / Expansion p. 14: Multiple shock/impairment hits accumulate as highest + (count - 1)
  const prevShockHighest = Math.max(
    0,
    safeParseNum(prevLoc.turnShockHighest, safeParseNum(prevLoc.turnShock, 0)),
  );
  const prevShockCount = Math.max(
    prevShockHighest > 0 ? 1 : 0,
    safeParseNum(prevLoc.turnShockHitCount, prevShockHighest > 0 ? 1 : 0),
  );
  const shockAcc =
    nlTurnShock > 0
      ? accumulateCorpsSeverity(prevShockHighest, prevShockCount, nlTurnShock, 10)
      : {
          highest: prevShockHighest,
          count: prevShockCount,
          total: Math.min(10, Math.max(0, safeParseNum(prevLoc.turnShock, 0))),
          delta: 0,
        };
  const nextTurnShock = shockAcc.total;
  const nlTurnShockDelta = shockAcc.delta;
  const freshlyBroken =
    parsed.loc !== 'head' && parsed.loc !== 'wholeBody' && prevLt <= 5 && nextLt > 5;

  if ((parsed.calledShot === 'groin' || parsed.calledShot === 'eye' || parsed.calledShot === 'throat') && (lethalTaken > 0 || nlEffective > 0)) {
    // Called shot notes preserved without distorting base location imp unless critical
  }

  hitLocs[parsed.loc] = {
    ...prevLoc,
    lt: nextLt,
    nl: nextNl,
    maxLt: nextMaxLt,
    maxLethalImp: nextMaxLethalImp,
    turnShock: nextTurnShock,
    turnShockHighest: shockAcc.highest,
    turnShockHitCount: shockAcc.count,
    imp: nextImp,
    exactImp: true,
    ...(freshlyBroken ? { brokenBone: true } : {}),
  };
  state.hitLocs = hitLocs;

  const details: string[] = [];
  const specLabel =
    parsed.special === 'ap'
      ? 'AP (AV halved ↓, −2 Imp, −1 EF)'
      : parsed.special === 'hp'
      ? 'HP (AV ×1.5 ↑, +1 Imp, +1 EF)'
      : 'Standard';
  const typeLabel =
    parsed.type === 'lethal'
      ? 'Lethal'
      : parsed.type === 'non_lethal'
      ? 'Non-Lethal'
      : 'Combination';

  details.push(
    `**Hit:** DV **${parsed.dv}** ${typeLabel} (${specLabel}) → **${parsed.locLabel}**`,
  );
  details.push(
    `**Armor:** Raw ${rawArmor.soak}/${rawArmor.bt} → Effective **${effSoak}/${effBt}** (Soak/BT)`,
  );
  const impDetail =
    nlEffective > 0
      ? `Shock **${nlTurnShock}** (1 turn, turn Imp **-${hitTurnImp}**) → Lasting **-${hitLastingImp}**`
      : `Hit Imp **-${hitLastingImp}**`;
  details.push(
    `**Applied Trauma:** **${lethalTaken}LT** / **${nlEffective}NL**${painIgnored > 0 ? ` (Pain Tol ignored ${painIgnored} of ${nlRaw} NL)` : ''} · ${impDetail} → Loc now **${nextLt}LT / ${nextNl}NL** (Imp **-${nextImp}**)`,
  );

  const existingBleeds: BleedingWoundState[] = Array.isArray(state.bleedingWounds)
    ? [...state.bleedingWounds]
    : [];
  // Reopen bandaged bleeders if hit again in the same location (matches CharacterSheetView)
  const locFirstWord = HIT_LOC_LABELS[parsed.loc].toLowerCase().split(' ')[0];
  const bleeds = existingBleeds.map((w) =>
    w.status === 'bandaged' &&
    (lethalTaken > 0 || nlEffective > 0) &&
    String(w.location || '').toLowerCase().includes(locFirstWord)
      ? { ...w, status: 'bleeding' as const }
      : w,
  );
  const injuries: InjuryEntryState[] = Array.isArray(state.injuries) ? [...state.injuries] : [];

  const autoBroken = parsed.loc !== 'head' && parsed.loc !== 'wholeBody' && nextLt > 5;
  const brokenBone =
    freshlyBroken ||
    (lethalTaken > 0 && rawLethalImpUnclamped > locCfg.maxImpPerHit) ||
    (prevLoc.brokenBone !== undefined ? Boolean(prevLoc.brokenBone) : autoBroken);
  if (freshlyBroken || (lethalTaken > 0 && rawLethalImpUnclamped > locCfg.maxImpPerHit)) {
    const label = isLimb
      ? `Broken Bone / Crippled — ${parsed.locLabel} (DV ${parsed.dv})`
      : `Severe Trauma — ${parsed.locLabel} (DV ${parsed.dv})`;
    injuries.push(label);
    details.push(`🦴 **Injury Logged:** ${label}`);
  }

  // Eventually Fatal, Autokill, & Doubling Bleeder Timer (CORPS p. 49) — ONLY when lethalTaken > 0
  let instantAutokill = false;
  let bleedStarted = false;
  let bleedLine: string | undefined;
  if (lethalTaken > 0) {
    const eventFatalTarget = Math.max(0, lethalTaken + locCfg.efMod + atkEfMod);
    const efRoll = overrides?.efRollOverride ?? rollDie(10);
    if (efRoll <= eventFatalTarget) {
      const margin = eventFatalTarget - efRoll;
      if (locCfg.autokillMargin !== null && margin >= locCfg.autokillMargin) {
        instantAutokill = true;
        injuries.push(`INSTANT AUTOKILL — ${parsed.locLabel} (DV ${parsed.dv}, EF Roll ${efRoll} vs ≤ ${eventFatalTarget})`);
        bleedLine = `☠️ **INSTANT AUTOKILL!** Rolled **${efRoll}** vs Ev. Fatal ≤ **${eventFatalTarget}** (Margin **${margin}** ≥ **${locCfg.autokillMargin}**)`;
        details.push(bleedLine);
      } else {
        bleedStarted = true;
        bleeds.push({
          id: makeId('bld'),
          location: parsed.locLabel,
          damage: lethalTaken,
          evFatalTarget: eventFatalTarget,
          rollIntervalMin: efRoll,
          nextTickMin: efRoll,
          elapsedMin: 0,
          hltLost: 0,
          status: 'bleeding',
          brokenBone,
          notes: `Discord hit: DV ${parsed.dv} ${typeLabel} (${specLabel})`,
        });
        bleedLine = `🩸 **Eventually Fatal Bleed:** Rolled **${efRoll}** vs ≤ **${eventFatalTarget}** → Bleeding started (**−1 HLT** at **${efRoll}m** → **${efRoll * 2}m** → **${efRoll * 4}m**…; 1st Aid Diff **${eventFatalTarget}**)`;
        details.push(bleedLine);
      }
    } else {
      details.push(
        `✅ **Eventually Fatal Check (1d10):** Rolled **${efRoll}** vs ≤ **${eventFatalTarget}** → No arterial bleed triggered`,
      );
    }
  }

  state.bleedingWounds = bleeds;
  state.injuries = injuries;

  // Stun / Shock / Knockout Check (CORPS pp. 50, 23-24)
  // Note: Pain Tolerance already lowered nlEffective BEFORE computing largestDamage & stunDiff!
  let stunPenalty = 0;
  let koDurationLabel: string | null = null;
  let stunLine: string | undefined;
  let pendingStunChoice: PendingStunChoice | undefined;
  const largestDamage = Math.max(lethalTaken, nlEffective);
  if (largestDamage > 0) {
    const stunLocKey = parsed.calledShot === 'groin' ? 'groin' : parsed.loc;
    const baseStun = computeCorpsStunDifficulty(largestDamage, stunLocKey);
    const koLocMod = baseStun.locMod;
    const koStunCap = baseStun.cap || 10;
    const koAtkMod = lethalTaken >= nlEffective && lethalTaken > 0 ? atkEfMod : 0;
    const stunDiff =
      koAtkMod !== 0
        ? Math.min(koStunCap, 2 * Math.max(0, largestDamage + koLocMod + koAtkMod))
        : baseStun.difficulty;
    if (stunDiff > 0) {
      const wilCandidates = extractWilStunCandidates(state);
      if (overrides?.stunWilOverride) {
        const chosenVal = Math.max(1, Math.round(overrides.stunWilOverride.value));
        const stunResult = resolveStunCheckRoll({
          effWil: chosenVal,
          baseWil,
          stunWilMod: chosenVal - baseWil,
          stunWilModSource: overrides.stunWilOverride.label,
          stunDiff,
          r1Override: overrides?.stunRollOverride,
          r2Override: overrides?.stunRoll2Override,
        });
        stunPenalty = stunResult.stunPenalty;
        koDurationLabel = stunResult.koDurationLabel;
        stunLine = stunResult.line;
        details.push(stunResult.line);
      } else if (wilCandidates.hasChoice) {
        if (wilCandidates.minWil >= stunDiff) {
          stunLine = `✅ **No stun taken:** Lowest WIL (**${wilCandidates.minWil}**) ≥ Stun Diff **${stunDiff}** — auto-succeeds!`;
          details.push(stunLine);
        } else if (overrides?.deferStunIfChoice) {
          pendingStunChoice = {
            stunDiff,
            maxDmg: largestDamage,
            locLabel: parsed.locLabel,
            baseWil: wilCandidates.baseWil,
            minWil: wilCandidates.minWil,
            wilOptions: wilCandidates.options,
            isLimb,
            koLocMod,
            nlTurnShock,
          };
          stunLine = `⏳ **Stun Check Pending (Diff ${stunDiff}):** Choose normal WIL or Physical Adv/Lim WIL below.`;
          details.push(stunLine);
        } else {
          const stunResult = resolveStunCheckRoll({
            effWil,
            baseWil,
            stunWilMod: traits.stunWilMod,
            stunWilModSource: traits.stunWilModSource,
            stunDiff,
            r1Override: overrides?.stunRollOverride,
            r2Override: overrides?.stunRoll2Override,
          });
          stunPenalty = stunResult.stunPenalty;
          koDurationLabel = stunResult.koDurationLabel;
          stunLine = stunResult.line;
          details.push(stunResult.line);
        }
      } else {
        const stunResult = resolveStunCheckRoll({
          effWil,
          baseWil,
          stunWilMod: traits.stunWilMod,
          stunWilModSource: traits.stunWilModSource,
          stunDiff,
          r1Override: overrides?.stunRollOverride,
          r2Override: overrides?.stunRoll2Override,
        });
        stunPenalty = stunResult.stunPenalty;
        koDurationLabel = stunResult.koDurationLabel;
        stunLine = stunResult.line;
        details.push(stunResult.line);
      }
    } else if (painIgnored > 0) {
      stunLine = `✅ **No stun taken:** Pain Tolerance reduced NL damage before Stun check.`;
      details.push(stunLine);
    }
  } else if (painIgnored > 0) {
    stunLine = `✅ **No stun taken:** Pain Tolerance absorbed all **${painIgnored}** NL damage!`;
    details.push(stunLine);
  }

  const vitals = computeCarriedMassAndEnc(state);
  const activeBleedCount = bleeds.filter((b) => b.status === 'bleeding').length;
  details.push(
    `**Current Vitals:** Eff HLT **${vitals.currentHlt}**/${vitals.baseHlt} · Total Imp **-${vitals.totalImp}** · Active Bleeds **${activeBleedCount}**`,
  );

  const rebuilt = rebuildUpdatedCorpsEmbedAndText(state, prevEmbed, prevDiscordText);
  return {
    ok: true,
    mutated: true,
    title: instantAutokill
      ? `☠️ ${charName} — INSTANT AUTOKILL (${parsed.locLabel})`
      : `💥 ${charName} — Damage Resolved (${parsed.locLabel})`,
    summary: instantAutokill
      ? `**INSTANT AUTOKILL** on **${parsed.locLabel}** (**${lethalTaken}LT / ${nlEffective}NL**, Eff HLT ${vitals.currentHlt}/${vitals.baseHlt}).`
      : `Applied **${lethalTaken}LT / ${nlEffective}NL** (Imp **-${hitLastingImp}**) to **${parsed.locLabel}** (Eff HLT ${vitals.currentHlt}/${vitals.baseHlt}).`,
    details,
    color: instantAutokill ? 0x991b1b : lethalTaken > 0 ? 0xdc2626 : nlEffective > 0 ? 0xf59e0b : 0x10b981,
    nextState: state,
    nextEmbed: rebuilt.embed,
    nextDiscordText: rebuilt.discordText,
    damageMeta: {
      loc: parsed.loc,
      locLabel: parsed.locLabel,
      rawSoak: rawArmor.soak,
      rawBt: rawArmor.bt,
      effSoak,
      effBt,
      penetratingDv: afterSoak,
      extraDamageRequested: extraReq,
      extraDamageApplied: extraApplied,
      extraDamageType: extraType,
      toughnessMult: traits.toughnessMult,
      painIgnored,
      lethalTaken,
      nlEffective,
      nlTurnShock,
      nlTurnShockDelta,
      nlTurnShockTotal: nextTurnShock,
      hitLastingImp,
      hitTurnImp,
      totalImp: vitals.totalImp,
      currentHlt: vitals.currentHlt,
      baseHlt: vitals.baseHlt,
      stunPenalty,
      koDurationLabel,
      instantAutokill,
      bleedStarted,
      brokenBone,
      stunLine,
      bleedLine,
      pendingStunChoice,
    },
  };
}

// ── COUNT + QUERY PARSER FOR INVENTORY & FORGE ───────────────────────────────

function parseActionCountItem(rawArgs: string): {
  ok: true;
  action: 'list' | 'find' | 'equip' | 'carry' | 'stow';
  count: number;
  query: string;
} | { ok: false; error: string } {
  const tokens = rawArgs.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    return { ok: true, action: 'list', count: 1, query: '' };
  }
  const rawAction = tokens[0].toLowerCase();
  const actionMap: Record<string, 'list' | 'find' | 'equip' | 'carry' | 'stow'> = {
    list: 'list',
    all: 'list',
    show: 'list',
    find: 'find',
    search: 'find',
    lookup: 'find',
    equip: 'equip',
    draw: 'equip',
    wear: 'equip',
    ready: 'equip',
    carry: 'carry',
    pack: 'carry',
    stow: 'stow',
    unequip: 'stow',
    drop: 'stow',
    store: 'stow',
  };
  const action = actionMap[rawAction];
  if (!action) {
    // Allow shorthand search like `/corps inv sword` or `/corps forge Beretta`
    return {
      ok: true,
      action: 'find',
      count: 1,
      query: tokens.join(' ').trim(),
    };
  }

  const rest = tokens.slice(1);
  if (rest.length === 0) {
    if (action === 'list' || action === 'find') {
      return { ok: true, action: 'list', count: 1, query: '' };
    }
    return { ok: false, error: `Specify an item name to \`${action}\` (e.g. \`${action} 2 knife\`).` };
  }

  let count = 1;
  if (action !== 'find' && action !== 'list' && rest.length >= 2) {
    if (/^\d+$/.test(rest[0])) {
      count = Math.max(1, Math.min(20, parseInt(rest[0], 10)));
      rest.shift();
    } else if (/^\d+$/.test(rest[rest.length - 1])) {
      count = Math.max(1, Math.min(20, parseInt(rest[rest.length - 1], 10)));
      rest.pop();
    }
  }

  const query = rest.join(' ').trim();
  if (!query && action !== 'find' && action !== 'list') {
    return { ok: false, error: `Specify an item name to \`${action}\`.` };
  }
  return { ok: true, action, count, query };
}

function scoreNameMatch(name: string, query: string): number {
  const n = normStr(name);
  const q = normStr(query);
  if (!q) return 1;
  if (n === q) return 1000;
  if (n.startsWith(q)) return 800;
  if (n.includes(q)) return 600 - (n.length - q.length) * 0.5;
  const qTokens = q.split(' ').filter(Boolean);
  if (qTokens.length > 0 && qTokens.every((t) => n.includes(t))) {
    return 450 - n.length * 0.2;
  }
  let hits = 0;
  for (const t of qTokens) {
    if (n.includes(t)) hits++;
  }
  if (hits > 0) return hits * 100;
  return 0;
}

function formatEquipmentItemLine(item: CharEquipmentState): string {
  const badge = formatEquipStatusBadge(item);
  const qty = safeParseQty(item);
  const massKg = safeParseMassKg(item.massKg ?? (item as unknown as { mass?: unknown }).mass);
  const soakVal = safeParseNum(item.soak, 0);
  const btVal = safeParseNum(item.bt, 0);
  const avVal = safeParseNum(item.av, 0);

  const stats: string[] = [];
  if (item.dvSummary) stats.push(item.dvSummary);
  if (soakVal > 0 || btVal > 0) {
    stats.push(`AV ${soakVal}/${btVal}${item.hardened ? 'H' : ''}`);
  } else if (avVal > 0) {
    stats.push(`AV ${avVal}`);
  }
  if (item.rm !== undefined) stats.push(`RM ${item.rm}`);
  if (massKg > 0) stats.push(`${massKg}kg${qty > 1 ? ` ×${qty}` : ''}`);
  if (item.ammo?.enabled) stats.push(`Ammo ${item.ammo.loaded}/${item.ammo.capacity}`);
  const qtyPrefix = qty > 1 ? `${qty}× ` : '';
  return `• **${qtyPrefix}${item.name}** [${badge}]${stats.length ? ` — ${stats.join(' · ')}` : ''}`;
}

// ── INVENTORY COMMAND ────────────────────────────────────────────────────────

export function executeDiscordCorpsInventory(
  stateInput: CorpsBotState,
  rawArgs: string,
  prevEmbed?: Record<string, unknown>,
  prevDiscordText?: string,
): DiscordCorpsActionResult {
  const parsed = parseActionCountItem(rawArgs);
  if (!parsed.ok) {
    return {
      ok: false,
      mutated: false,
      title: 'CORPS Inventory — Invalid Syntax',
      summary: `${parsed.error}\nExamples: \`/corps inventory action:list\` · \`/corps inventory action:find item:sword\` · \`/corps inventory action:equip item:knife count:2\``,
      details: [],
      color: 0xef4444,
    };
  }

  const state: CorpsBotState = JSON.parse(JSON.stringify(stateInput || {}));
  const charName = String(state.name || 'Unnamed Operative');
  const equipment: CharEquipmentState[] = Array.isArray(state.equipment) ? state.equipment : [];

  if (parsed.action === 'list' || parsed.action === 'find') {
    const queryLower = parsed.query.trim().toLowerCase();
    const isListMode = !queryLower;

    const scored = isListMode
      ? equipment
          .map((item, idx) => ({ item, idx, score: 100 - idx * 0.01, exactSub: true }))
          .sort((a, b) => String(a.item.name || '').localeCompare(String(b.item.name || '')))
      : equipment
          .map((item, idx) => {
            const nameStr = String(item.name || '');
            const exactSub = nameStr.toLowerCase().includes(queryLower);
            const score = scoreNameMatch(nameStr, parsed.query);
            return { item, idx, exactSub, score };
          })
          .filter((x) => x.exactSub || x.score > 0)
          .sort((a, b) => {
            if (a.exactSub !== b.exactSub) return a.exactSub ? -1 : 1;
            if (b.score !== a.score) return b.score - a.score;
            return String(a.item.name || '').localeCompare(String(b.item.name || ''));
          });
    const matched = scored.some((x) => x.exactSub) && !isListMode
      ? scored.filter((x) => x.exactSub)
      : scored;

    if (matched.length === 0) {
      return {
        ok: true,
        mutated: false,
        title: `🎒 ${charName} — Inventory Search`,
        summary: queryLower
          ? `No inventory items matching **"${parsed.query}"**.`
          : 'This character currently has no items in inventory.',
        details: [],
        color: 0x64748b,
      };
    }

    const vitals = computeCarriedMassAndEnc(state);
    const activeArmor = formatActiveArmorSummary(state);
    const displayLimit = isListMode ? 20 : 12;
    const lines = matched.slice(0, displayLimit).map(({ item }) => formatEquipmentItemLine(item));
    if (matched.length > displayLimit) {
      lines.push(`*…and ${matched.length - displayLimit} more. Use \`/corps inventory action:find item:<name>\` to filter.*`);
    }

    const title = isListMode
      ? `🎒 ${charName} — Full Inventory (${equipment.length} item${equipment.length === 1 ? '' : 's'})`
      : `🎒 ${charName} — Inventory ("${parsed.query}") (${matched.length} match${matched.length === 1 ? '' : 'es'})`;

    return {
      ok: true,
      mutated: false,
      title,
      summary: `Carried Mass: **${vitals.carriedMassKg.toFixed(1)}kg** (Enc **${vitals.encPenalty}**) · **Active Armor:** ${activeArmor}`,
      details: lines,
      color: 0x0284c7,
    };
  }

  // equip / carry / stow
  const applyAction: 'equip' | 'carry' | 'stow' = parsed.action;
  const targetReadiness: CorpsEquipReadiness =
    applyAction === 'equip' ? 'drawn' : applyAction === 'carry' ? 'carried' : 'stowed';
  const queryLower = parsed.query.toLowerCase();

  const exactSub = equipment
    .map((item, idx) => ({
      item,
      idx,
      sub: String(item.name || '').toLowerCase().includes(queryLower),
      score: scoreNameMatch(item.name, parsed.query),
      alreadyTarget: resolveReadiness(item) === targetReadiness,
    }))
    .filter((x) => x.sub);

  const candidates = (exactSub.length > 0
    ? exactSub
    : equipment
        .map((item, idx) => ({
          item,
          idx,
          sub: false,
          score: scoreNameMatch(item.name, parsed.query),
          alreadyTarget: resolveReadiness(item) === targetReadiness,
        }))
        .filter((x) => x.score > 0)
  ).sort((a, b) => {
    if (a.alreadyTarget !== b.alreadyTarget) return a.alreadyTarget ? 1 : -1;
    return b.score - a.score;
  });

  if (candidates.length === 0) {
    return {
      ok: false,
      mutated: false,
      title: `🎒 ${charName} — Item Not Found`,
      summary: `Could not find **"${parsed.query}"** in ${charName}'s inventory. Try \`/corps forge action:${applyAction} item:${parsed.query}\` to add it from the Forge/Core catalog.`,
      details: [],
      color: 0xf59e0b,
    };
  }

  const picked = candidates.slice(0, parsed.count);
  const pickedIndices = new Set(picked.map((p) => p.idx));
  const updatedNames: string[] = [];

  state.equipment = equipment.map((it, idx) => {
    if (!pickedIndices.has(idx)) return it;
    const next = applyReadinessState(it, applyAction);
    updatedNames.push(`**${next.name}** → **${formatEquipStatusBadge(next)}**`);
    return next;
  });

  const vitals = computeCarriedMassAndEnc(state);
  const activeArmor = formatActiveArmorSummary(state);
  const rebuilt = rebuildUpdatedCorpsEmbedAndText(state, prevEmbed, prevDiscordText);

  return {
    ok: true,
    mutated: true,
    title: `🎒 ${charName} — Inventory Updated`,
    summary: `Updated **${picked.length}** item${picked.length === 1 ? '' : 's'} to **${parsed.action.toUpperCase()}**.`,
    details: [
      ...updatedNames.map((l) => `• ${l}`),
      `**Load:** ${vitals.carriedMassKg.toFixed(1)}kg (Enc **${vitals.encPenalty}**) · **Active Armor:** ${activeArmor}`,
    ],
    color: 0x10b981,
    nextState: state,
    nextEmbed: rebuilt.embed,
    nextDiscordText: rebuilt.discordText,
  };
}

// ── FORGE COMMAND ────────────────────────────────────────────────────────────

function coreItemToBotEquipment(
  item: CorpsCoreItem,
  action: 'equip' | 'carry' | 'stow',
): CharEquipmentState {
  const soak = item.soak ?? 0;
  const bt = item.bt ?? 0;
  const isArmor = item.category === 'armor';
  const rm = item.rm;
  const effRangeM = rm !== undefined ? Math.pow(Math.max(0, rm) + 8, 2) : 0;

  const summaryParts: string[] = [];
  if (item.caliber) summaryParts.push(item.caliber);
  if (item.dv) summaryParts.push(`DV ${item.dv}`);
  if (rm !== undefined) summaryParts.push(`RM ${rm}`);
  if (item.initMod !== undefined) summaryParts.push(`Init ${item.initMod >= 0 ? `+${item.initMod}` : item.initMod}`);
  if (item.rof) summaryParts.push(`ROF ${item.rof}`);
  if (item.clip) summaryParts.push(`Clip ${item.clip}`);
  if (isArmor) summaryParts.push(`AV ${soak}/${bt}${item.hardened ? 'H' : ''}`);
  else if (item.weaponAv !== undefined) summaryParts.push(`Item AV ${item.weaponAv}`);

  const base: CharEquipmentState = {
    id: makeId('eq'),
    sourceCategory: `core:${item.category}`,
    name: item.name,
    tl: item.tl,
    summaryText: summaryParts.join(' · ') || item.notes,
    size: item.size,
    massKg: item.massKg,
    costCr: item.costCr || 0,
    chargeTo: 'free',
    monthlyCostCr: item.monthlyCostCr || 0,
    chargeMonthlyTo: 'none',
    equipped: action !== 'stow',
    slot: item.slot,
    av: isArmor ? soak + bt : 0,
    soak: isArmor ? soak : 0,
    bt: isArmor ? bt : 0,
    hardened: item.hardened,
    locArmor: item.locArmor ? { ...item.locArmor } : undefined,
    weaponAv: !isArmor ? (item.weaponAv ?? 0) : 0,
    dvSummary: item.dv ? `DV ${item.dv}` : '',
    rm,
    rmM: effRangeM,
    rof: item.rof || '',
    clip: item.clip || '',
    initMod: item.initMod ?? 0,
    meleeLength: item.meleeLength,
    meleeHands: item.meleeHands,
    meleeSkillMod: item.meleeSkillMod,
    damageType: item.damageType,
    imageData: '',
    notes: item.notes,
  };
  return applyReadinessState(base, action);
}

function syncedBuildToBotEquipment(
  build: SyncedDiscordBuild,
  action: 'equip' | 'carry' | 'stow',
): CharEquipmentState {
  if (build.equipJson) {
    try {
      const parsed = JSON.parse(build.equipJson) as CharEquipmentState;
      if (parsed && typeof parsed === 'object' && parsed.name) {
        return applyReadinessState(
          {
            ...parsed,
            id: makeId('eq'),
            imageData: '',
          },
          action,
        );
      }
    } catch {
      // Fallback below
    }
  }
  const base: CharEquipmentState = {
    id: makeId('eq'),
    sourceBuildId: build.id,
    sourceCategory: build.category,
    name: build.name,
    tl: String(build.tl || 10),
    summaryText: build.notes.slice(0, 180),
    size: build.size || 0,
    massKg: build.massKg || 0,
    costCr: build.costCr || 0,
    chargeTo: 'free',
    equipped: action !== 'stow',
    slot: build.category === 'armor' ? 'torso' : build.category === 'weapon' ? 'weapon_hand' : 'carried',
    av: 0,
    dvSummary: build.dv && build.dv !== '—' ? `DV ${build.dv}` : '',
    notes: build.notes || '',
  };
  return applyReadinessState(base, action);
}

interface UnifiedForgeEntry {
  kind: 'saved' | 'core';
  name: string;
  sourceLabel: string;
  tl: string;
  dv: string;
  init: string;
  rm: string;
  av: string;
  massKg: number;
  size: number;
  costCr: number;
  notes: string;
  savedBuild?: SyncedDiscordBuild;
  coreItem?: CorpsCoreItem;
}

function buildUnifiedForgeCatalog(syncedBuilds: SyncedDiscordBuild[]): UnifiedForgeEntry[] {
  const out: UnifiedForgeEntry[] = [];
  for (const b of syncedBuilds) {
    if (!b || b.category === 'power') continue;
    out.push({
      kind: 'saved',
      name: b.name,
      sourceLabel: `Saved Forge (${b.category})`,
      tl: String(b.tl),
      dv: b.dv || '—',
      init: b.init || '0',
      rm: b.rm || '—',
      av: b.av || '—',
      massKg: b.massKg || 0,
      size: b.size || 0,
      costCr: b.costCr || 0,
      notes: b.notes || '',
      savedBuild: b,
    });
  }
  for (const item of CORPS_CORE_ITEMS) {
    const isArmor = item.category === 'armor';
    const avStr = isArmor
      ? `${item.soak ?? 0}/${item.bt ?? 0}${item.hardened ? 'H' : ''}`
      : item.weaponAv !== undefined
      ? `Item AV ${item.weaponAv}`
      : '—';
    const initStr =
      item.initMod !== undefined
        ? item.initMod > 0
          ? `+${item.initMod}`
          : String(item.initMod)
        : '0';
    const rmStr =
      item.rm !== undefined
        ? `${item.rm} (${Math.pow(Math.max(0, item.rm) + 8, 2)}m)`
        : '—';
    out.push({
      kind: 'core',
      name: item.name,
      sourceLabel: `CORPS ${getCoreItemSource(item)}`,
      tl: item.tl,
      dv: item.dv || '—',
      init: initStr,
      rm: rmStr,
      av: avStr,
      massKg: item.massKg,
      size: item.size,
      costCr: item.costCr,
      notes: item.notes,
      coreItem: item,
    });
  }
  return out;
}

export function executeDiscordCorpsForge(
  stateInput: CorpsBotState | null,
  syncedBuilds: SyncedDiscordBuild[],
  rawArgs: string,
  prevEmbed?: Record<string, unknown>,
  prevDiscordText?: string,
): DiscordCorpsActionResult {
  const parsed = parseActionCountItem(rawArgs);
  if (!parsed.ok) {
    return {
      ok: false,
      mutated: false,
      title: 'CORPS Forge — Invalid Syntax',
      summary: `${parsed.error}\nExamples: \`/corps forge action:find item:Beretta\` · \`/corps forge action:equip item:Beretta 92F count:2\` · \`/corps forge action:stow item:Kevlar\``,
      details: [],
      color: 0xef4444,
    };
  }

  const catalog = buildUnifiedForgeCatalog(syncedBuilds);
  const queryLower = parsed.query.trim().toLowerCase();
  const isListMode = !queryLower;

  const exactMatches = isListMode
    ? catalog.map((entry, idx) => ({ entry, score: 100 - idx * 0.001 }))
    : catalog
        .map((entry) => {
          const nameLower = String(entry.name || '').toLowerCase();
          if (!nameLower.includes(queryLower)) return null;
          const nameScore = scoreNameMatch(entry.name, parsed.query);
          const savedBonus = entry.kind === 'saved' ? 40 : 0;
          return { entry, score: nameScore + savedBonus };
        })
        .filter((x): x is { entry: UnifiedForgeEntry; score: number } => x !== null)
        .sort((a, b) => b.score - a.score);

  const scored =
    parsed.action === 'find' || isListMode || exactMatches.length > 0
      ? exactMatches
      : catalog
          .map((entry) => {
            const nameScore = scoreNameMatch(entry.name, parsed.query);
            const savedBonus = entry.kind === 'saved' && nameScore > 0 ? 40 : 0;
            return { entry, score: nameScore + savedBonus };
          })
          .filter((x) => x.score > 0)
          .sort((a, b) => b.score - a.score);

  if (parsed.action === 'find' || parsed.action === 'list') {
    if (scored.length === 0) {
      return {
        ok: true,
        mutated: false,
        title: `⚒️ CORPS Forge Search — "${parsed.query}"`,
        summary: `No Forge builds or CORPS Core/Expansion items matched **"${parsed.query}"**.`,
        details: [],
        color: 0x64748b,
      };
    }

    const lines = scored.slice(0, 8).map(({ entry }) => {
      const statLine = [
        `TL ${entry.tl}`,
        entry.dv !== '—' ? `DV ${entry.dv}` : null,
        entry.init !== '0' ? `Init ${entry.init}` : null,
        entry.rm !== '—' ? `RM ${entry.rm}` : null,
        entry.av !== '—' ? `AV ${entry.av}` : null,
        `${safeParseMassKg(entry.massKg)}kg`,
        `Sz ${entry.size}`,
        `${entry.costCr.toLocaleString()} Cr`,
      ]
        .filter(Boolean)
        .join(' · ');
      const shortNotes = entry.notes ? `\n  _${entry.notes.slice(0, 140)}${entry.notes.length > 140 ? '…' : ''}_` : '';
      return `• **${entry.name}** [${entry.sourceLabel}]\n  ${statLine}${shortNotes}`;
    });

    const title = isListMode
      ? `⚒️ CORPS Forge Catalog (${catalog.length} items)`
      : `⚒️ CORPS Forge Search — "${parsed.query}" (${scored.length} match${scored.length === 1 ? '' : 'es'})`;

    return {
      ok: true,
      mutated: false,
      title,
      summary: `Showing top ${Math.min(8, scored.length)} from **${syncedBuilds.length}** saved Forge builds & **${CORPS_CORE_ITEMS.length}** Core/Expansion items.`,
      details: lines,
      color: 0x0284c7,
    };
  }

  // equip / carry / stow -> requires a CORPS character
  if (!stateInput) {
    return {
      ok: false,
      mutated: false,
      title: '⚒️ CORPS Forge — Character Required',
      summary: `Select a CORPS character first (\`/corps select\`) or pass the \`character\` option (e.g. \`/corps forge action:${parsed.action} item:${parsed.query} character:Name\`).`,
      details: [],
      color: 0xf59e0b,
    };
  }

  if (scored.length === 0) {
    return {
      ok: false,
      mutated: false,
      title: `⚒️ CORPS Forge — Not Found`,
      summary: `No Forge build or CORPS catalog item matched **"${parsed.query}"**.`,
      details: [],
      color: 0xf59e0b,
    };
  }

  const best = scored[0].entry;
  const state: CorpsBotState = JSON.parse(JSON.stringify(stateInput));
  const charName = String(state.name || 'Unnamed Operative');
  const existing = Array.isArray(state.equipment) ? [...state.equipment] : [];

  const spawned: CharEquipmentState[] = [];
  for (let i = 0; i < parsed.count; i++) {
    const item =
      best.kind === 'saved' && best.savedBuild
        ? syncedBuildToBotEquipment(best.savedBuild, parsed.action)
        : coreItemToBotEquipment(best.coreItem!, parsed.action);
    spawned.push(item);
    existing.push(item);
  }
  state.equipment = existing;

  const vitals = computeCarriedMassAndEnc(state);
  const activeArmor = formatActiveArmorSummary(state);
  const statusBadge = formatEquipStatusBadge(spawned[0]);
  const rebuilt = rebuildUpdatedCorpsEmbedAndText(state, prevEmbed, prevDiscordText);

  const statBits = [
    `TL ${best.tl}`,
    best.dv !== '—' ? `DV ${best.dv}` : null,
    best.init !== '0' ? `Init ${best.init}` : null,
    best.rm !== '—' ? `RM ${best.rm}` : null,
    best.av !== '—' ? `AV ${best.av}` : null,
    `${safeParseMassKg(best.massKg)}kg`,
    `Sz ${best.size}`,
    `${best.costCr.toLocaleString()} Cr`,
  ]
    .filter(Boolean)
    .join(' · ');

  return {
    ok: true,
    mutated: true,
    title: `⚒️ ${charName} — Added from CORPS Forge`,
    summary: `Added **${parsed.count}× ${best.name}** (${best.sourceLabel}) → **${statusBadge}**.`,
    details: [
      `**Stats:** ${statBits}`,
      `**Load:** ${vitals.carriedMassKg.toFixed(1)}kg (Enc **${vitals.encPenalty}**) · **Active Armor:** ${activeArmor}`,
    ],
    color: 0x10b981,
    nextState: state,
    nextEmbed: rebuilt.embed,
    nextDiscordText: rebuilt.discordText,
  };
}

// ── HEAL, EXERTION & BROKEN BONE COMMANDS ────────────────────────────────────

function createEmptyHitLocs(state: CorpsBotState): Record<CorpsHitLocKey, HitLocDamageState> {
  return {
    head: { nl: 0, lt: 0, imp: 0, ...(state.hitLocs?.head || {}) },
    torso: { nl: 0, lt: 0, imp: 0, ...(state.hitLocs?.torso || {}) },
    rArm: { nl: 0, lt: 0, imp: 0, ...(state.hitLocs?.rArm || {}) },
    lArm: { nl: 0, lt: 0, imp: 0, ...(state.hitLocs?.lArm || {}) },
    abdomen: { nl: 0, lt: 0, imp: 0, ...(state.hitLocs?.abdomen || {}) },
    rLeg: { nl: 0, lt: 0, imp: 0, ...(state.hitLocs?.rLeg || {}) },
    lLeg: { nl: 0, lt: 0, imp: 0, ...(state.hitLocs?.lLeg || {}) },
    wholeBody: { nl: 0, lt: 0, imp: 0, ...(state.hitLocs?.wholeBody || {}) },
  };
}

function isHitLocBroken(
  key: CorpsHitLocKey,
  loc: HitLocDamageState | undefined,
  bleedBrokenLocs: string[] = [],
): boolean {
  if (loc?.brokenBone !== undefined) return Boolean(loc.brokenBone);
  const ltVal = Math.max(0, Math.round(safeParseNum(loc?.lt, 0)));
  if (key !== 'head' && key !== 'wholeBody' && ltVal > 5) return true;
  const metaFirstWord = HIT_LOC_LABELS[key].toLowerCase().split(' ')[0];
  return bleedBrokenLocs.some((bl) => bl.includes(metaFirstWord));
}

export function executeDiscordCorpsHeal(
  stateInput: CorpsBotState,
  rawArgs: string,
  prevEmbed?: Record<string, unknown>,
  prevDiscordText?: string,
): DiscordCorpsActionResult {
  const state: CorpsBotState = JSON.parse(JSON.stringify(stateInput || {}));
  const charName = String(state.name || 'Unnamed Operative');
  const trimmed = (rawArgs || '').trim();
  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const hitLocs = createEmptyHitLocs(state);

  const preVitals = computeCarriedMassAndEnc(state);
  const rawCurHlt = Math.round(preVitals.currentHlt);
  const curHlt = Math.max(1, rawCurHlt || preVitals.baseHlt);

  const formatDamageLines = () => {
    const lines: string[] = [];
    for (const k of HIT_LOC_KEYS) {
      const hl = hitLocs[k];
      const lt = Math.max(0, safeParseNum(hl.lt, 0));
      const nl = Math.max(0, safeParseNum(hl.nl, 0));
      const imp = Math.max(0, safeParseNum(hl.imp, 0));
      const shock = Math.max(0, safeParseNum(hl.turnShock, 0));
      const brk = isHitLocBroken(k, hl);
      if (lt > 0 || nl > 0 || imp > 0 || shock > 0 || brk) {
        const prog = Math.max(0, Math.min(3, Math.round(safeParseNum(hl.ltHealProgress, 0))));
        lines.push(
          `• **${HIT_LOC_LABELS[k]}**: ${lt}LT / ${nl}NL (Imp -${imp}${shock ? `, Shock ${shock}` : ''}${brk ? `, Broken${prog > 0 ? ` ${prog}/4` : ''}` : ''})`,
        );
      }
    }
    return lines;
  };

  if (tokens.length === 0) {
    const lines = formatDamageLines();
    return {
      ok: true,
      mutated: false,
      title: `💚 ${charName} — Heal & Rest`,
      summary: `Eff HLT **${preVitals.currentHlt}**/${preVitals.baseHlt} · Exertion Used **${Math.max(0, Math.round(safeParseNum(state.exertionUsed, 0)))}** · Total Imp **-${preVitals.totalImp}**`,
      details: [
        ...(lines.length > 0 ? lines : ['No current hit-location trauma.']),
        '**Usage:** `/corps heal preset:shock | 1hr | 1day | 30days | all` or `/corps heal amount:<N> type:<LT|NL> location:<loc>`',
      ],
      color: 0x10b981,
    };
  }

  const first = tokens[0].toLowerCase();

  // Clear turn shock only
  if (first === 'shock' || first === 'turn' || first === 'endturn' || first === 'end') {
    let cleared = 0;
    for (const k of HIT_LOC_KEYS) {
      const s = Math.max(0, safeParseNum(hitLocs[k].turnShock, 0));
      if (s > 0) {
        hitLocs[k] = { ...hitLocs[k], turnShock: 0 };
        cleared++;
      }
    }
    state.hitLocs = hitLocs;
    const vitals = computeCarriedMassAndEnc(state);
    const rebuilt = rebuildUpdatedCorpsEmbedAndText(state, prevEmbed, prevDiscordText);
    return {
      ok: true,
      mutated: cleared > 0,
      title: `💚 ${charName} — End Turn (Shock Cleared)`,
      summary: cleared > 0 ? `Cleared temporary blunt shock on **${cleared}** location(s).` : 'No active turn shock to clear.',
      details: [`**Vitals:** Eff HLT **${vitals.currentHlt}**/${vitals.baseHlt} · Total Imp **-${vitals.totalImp}**`],
      color: 0x10b981,
      nextState: cleared > 0 ? state : undefined,
      nextEmbed: cleared > 0 ? rebuilt.embed : undefined,
      nextDiscordText: cleared > 0 ? rebuilt.discordText : undefined,
    };
  }

  // Full heal / reset
  if (first === 'all' || first === 'full' || first === 'reset') {
    for (const k of HIT_LOC_KEYS) {
      hitLocs[k] = {
        ...hitLocs[k],
        nl: 0,
        lt: 0,
        imp: 0,
        exactImp: true,
        maxLt: 0,
        maxLethalImp: 0,
        turnShock: 0,
        ltHealProgress: 0,
        brokenBone: false,
      };
    }
    state.hitLocs = hitLocs;
    state.exertionUsed = 0;
    const vitals = computeCarriedMassAndEnc(state);
    const rebuilt = rebuildUpdatedCorpsEmbedAndText(state, prevEmbed, prevDiscordText);
    return {
      ok: true,
      mutated: true,
      title: `💚 ${charName} — Fully Healed`,
      summary: `Cleared all NL/LT damage, impairment, turn shock, broken bone tags, and exertion.`,
      details: [`**Vitals:** Eff HLT **${vitals.currentHlt}**/${vitals.baseHlt} · Total Imp **-${vitals.totalImp}**`],
      color: 0x10b981,
      nextState: state,
      nextEmbed: rebuilt.embed,
      nextDiscordText: rebuilt.discordText,
    };
  }

  // 1 Hour / 1 Day / 30 Days rest (matches CharacterSheetView handleHealRest)
  if (
    first === '1hr' || first === '1h' || first === 'hr' || first === 'hour' ||
    first === '1day' || first === '1d' || first === 'day' ||
    first === '30days' || first === '30day' || first === '30d' || first === 'month'
  ) {
    for (const k of HIT_LOC_KEYS) {
      if (safeParseNum(hitLocs[k].turnShock, 0) > 0) {
        hitLocs[k] = { ...hitLocs[k], turnShock: 0 };
      }
    }

    if (first === '1hr' || first === '1h' || first === 'hr' || first === 'hour') {
      const prevEx = Math.max(0, Math.round(safeParseNum(state.exertionUsed, 0)));
      state.exertionUsed = Math.max(0, prevEx - curHlt);
      state.hitLocs = hitLocs;
      const vitals = computeCarriedMassAndEnc(state);
      const rebuilt = rebuildUpdatedCorpsEmbedAndText(state, prevEmbed, prevDiscordText);
      return {
        ok: true,
        mutated: true,
        title: `💚 ${charName} — Rested 1 Hour`,
        summary: `Cleared turn shock and recovered up to **${curHlt}** Exertion (**${prevEx}** → **${state.exertionUsed}**).`,
        details: [`**Vitals:** Eff HLT **${vitals.currentHlt}**/${vitals.baseHlt} · Total Imp **-${vitals.totalImp}**`],
        color: 0x10b981,
        nextState: state,
        nextEmbed: rebuilt.embed,
        nextDiscordText: rebuilt.discordText,
      };
    }

    if (first === '1day' || first === '1d' || first === 'day') {
      let nlBudget = curHlt;
      let healedNl = 0;
      while (nlBudget > 0) {
        let bestKey: CorpsHitLocKey | null = null;
        let bestNl = 0;
        for (const k of HIT_LOC_KEYS) {
          const nl = Math.max(0, Math.round(safeParseNum(hitLocs[k].nl, 0)));
          if (nl > bestNl) {
            bestNl = nl;
            bestKey = k;
          }
        }
        if (!bestKey || bestNl <= 0) break;
        const cur = hitLocs[bestKey];
        const nextNl = Math.max(0, safeParseNum(cur.nl, 0) - 1);
        const curLt = Math.max(0, safeParseNum(cur.lt, 0));
        hitLocs[bestKey] = {
          ...cur,
          nl: nextNl,
          imp: Math.min(10, nextNl + curLt),
        };
        nlBudget--;
        healedNl++;
      }
      state.exertionUsed = 0;
      state.hitLocs = hitLocs;
      const vitals = computeCarriedMassAndEnc(state);
      const rebuilt = rebuildUpdatedCorpsEmbedAndText(state, prevEmbed, prevDiscordText);
      return {
        ok: true,
        mutated: true,
        title: `💚 ${charName} — Rested 1 Day`,
        summary: `Cleared Exertion & turn shock, healed **${healedNl}** NL (budget **${curHlt}** HLT).`,
        details: [
          `**Vitals:** Eff HLT **${vitals.currentHlt}**/${vitals.baseHlt} · Total Imp **-${vitals.totalImp}**`,
        ],
        color: 0x10b981,
        nextState: state,
        nextEmbed: rebuilt.embed,
        nextDiscordText: rebuilt.discordText,
      };
    }

    // 30 days (CORPS Basic p. 51)
    if (rawCurHlt <= 0) {
      return {
        ok: false,
        mutated: false,
        title: `⚠️ ${charName} — Cannot Heal Naturally`,
        summary: `Current Effective HLT is **${rawCurHlt}** (≤ 0). Per CORPS p. 51, wounds cannot heal naturally until bleeding/exertion are treated.`,
        details: [],
        color: 0xf59e0b,
      };
    }
    const bleedBrokenLocs = (state.bleedingWounds || [])
      .filter((w) => w.brokenBone)
      .map((w) => String(w.location || '').toLowerCase());
    for (const k of HIT_LOC_KEYS) {
      const cur = hitLocs[k];
      const ltVal = Math.max(0, Math.round(safeParseNum(cur.lt, 0)));
      const modImp = ltVal > 0 ? Math.min(10, Math.max(1, ltVal + CORPS_LOC_MODS[k].impMod)) : 0;
      hitLocs[k] = { ...cur, nl: 0, imp: modImp, exactImp: true };
    }
    let ltBudget = curHlt;
    let healedLt = 0;
    let bankedHlt = 0;
    while (ltBudget > 0) {
      let bestKey: CorpsHitLocKey | null = null;
      let bestLt = 0;
      let bestCost = 1;
      for (const k of HIT_LOC_KEYS) {
        const cur = hitLocs[k];
        const lt = Math.max(0, Math.round(safeParseNum(cur.lt, 0)));
        if (lt <= 0) continue;
        const broken = isHitLocBroken(k, cur, bleedBrokenLocs);
        const progress = Math.max(0, Math.min(3, Math.round(safeParseNum(cur.ltHealProgress, 0))));
        const needed = broken ? Math.max(1, 4 - progress) : 1;
        if (needed <= ltBudget && lt > bestLt) {
          bestLt = lt;
          bestKey = k;
          bestCost = needed;
        }
      }
      if (bestKey && bestLt > 0) {
        const cur = hitLocs[bestKey];
        const nextLt = Math.max(0, Math.round(safeParseNum(cur.lt, 0)) - 1);
        const nextMaxLt = nextLt === 0 ? 0 : Math.min(safeParseNum(cur.maxLt, nextLt), nextLt);
        const locMod = CORPS_LOC_MODS[bestKey].impMod;
        const curImp = Math.max(0, Math.min(10, Math.round(safeParseNum(cur.imp, nextLt + 1 + locMod))));
        const nextImp = nextLt === 0 ? 0 : Math.max(1, Math.min(10, Math.min(curImp - 1, nextLt + locMod)));
        const nextMaxLethalImp = nextLt === 0 ? 0 : Math.min(safeParseNum(cur.maxLethalImp, nextImp), nextImp);
        hitLocs[bestKey] = {
          ...cur,
          lt: nextLt,
          imp: nextImp,
          exactImp: true,
          maxLt: nextMaxLt,
          maxLethalImp: nextMaxLethalImp,
          ltHealProgress: 0,
        };
        ltBudget -= bestCost;
        healedLt++;
        continue;
      }
      let bankKey: CorpsHitLocKey | null = null;
      let bankLt = 0;
      for (const k of HIT_LOC_KEYS) {
        const lt = Math.max(0, Math.round(safeParseNum(hitLocs[k].lt, 0)));
        if (lt > bankLt && isHitLocBroken(k, hitLocs[k], bleedBrokenLocs)) {
          bankLt = lt;
          bankKey = k;
        }
      }
      if (!bankKey) break;
      const cur = hitLocs[bankKey];
      const prevProg = Math.max(0, Math.min(3, Math.round(safeParseNum(cur.ltHealProgress, 0))));
      hitLocs[bankKey] = { ...cur, ltHealProgress: Math.min(3, prevProg + ltBudget) };
      bankedHlt += ltBudget;
      ltBudget = 0;
    }
    state.exertionUsed = 0;
    state.hitLocs = hitLocs;
    const vitals = computeCarriedMassAndEnc(state);
    const rebuilt = rebuildUpdatedCorpsEmbedAndText(state, prevEmbed, prevDiscordText);
    return {
      ok: true,
      mutated: true,
      title: `💚 ${charName} — Rested 30 Days`,
      summary: `Cleared Exertion, NL & shock. Healed **${healedLt} LT** (${curHlt} HLT budget; Broken Bones = 4 HLT/LT${bankedHlt > 0 ? `, +${bankedHlt} HLT banked` : ''}).`,
      details: [`**Vitals:** Eff HLT **${vitals.currentHlt}**/${vitals.baseHlt} · Total Imp **-${vitals.totalImp}**`],
      color: 0x10b981,
      nextState: state,
      nextEmbed: rebuilt.embed,
      nextDiscordText: rebuilt.discordText,
    };
  }

  // Direct healing: `<amount> [lt|nl] [loc]` or `[lt|nl] <amount> [loc]`
  let amount = NaN;
  let dmgType: 'lt' | 'nl' | null = null;
  let locTokens: string[] = [];
  for (const tok of tokens) {
    const low = tok.toLowerCase();
    if (Number.isNaN(amount) && /^\d+$/.test(low)) {
      amount = Number(low);
    } else if (dmgType === null && (low === 'lt' || low === 'lethal' || low === 'l')) {
      dmgType = 'lt';
    } else if (dmgType === null && (low === 'nl' || low === 'nonlethal' || low === 'non-lethal' || low === 'blunt')) {
      dmgType = 'nl';
    } else {
      locTokens.push(tok);
    }
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return {
      ok: false,
      mutated: false,
      title: `CORPS Heal — Invalid Syntax`,
      summary: `Try \`/corps heal preset:shock\`, \`1hr\`, \`1day\`, \`30days\`, \`all\`, or \`/corps heal amount:<N> type:<LT|NL> location:<loc>\`.`,
      details: [],
      color: 0xef4444,
    };
  }

  let targetLoc: CorpsHitLocKey | null = null;
  if (locTokens.length > 0) {
    const parsedLoc = parseDamageLocation(locTokens.join(' '));
    if (!parsedLoc) {
      return {
        ok: false,
        mutated: false,
        title: `CORPS Heal — Unknown Location`,
        summary: `Could not recognize body part **"${locTokens.join(' ')}"**. Use e.g. \`head\`, \`torso\`, \`abd\`, \`rarm\`, \`larm\`, \`rleg\`, \`lleg\`, or \`body\`.`,
        details: [],
        color: 0xef4444,
      };
    }
    targetLoc = parsedLoc.loc;
  } else {
    // Pick highest injured location matching type
    let bestScore = 0;
    for (const k of HIT_LOC_KEYS) {
      const hl = hitLocs[k];
      const score =
        dmgType === 'nl'
          ? Math.max(0, safeParseNum(hl.nl, 0))
          : dmgType === 'lt'
          ? Math.max(0, safeParseNum(hl.lt, 0))
          : Math.max(0, safeParseNum(hl.lt, 0)) + Math.max(0, safeParseNum(hl.nl, 0));
      if (score > bestScore) {
        bestScore = score;
        targetLoc = k;
      }
    }
    if (!targetLoc) {
      return {
        ok: true,
        mutated: false,
        title: `💚 ${charName} — Nothing to Heal`,
        summary: `No ${dmgType ? dmgType.toUpperCase() : 'NL/LT'} damage found on any body part.`,
        details: [],
        color: 0x10b981,
      };
    }
  }

  const cur = hitLocs[targetLoc];
  const curLt = Math.max(0, Math.round(safeParseNum(cur.lt, 0)));
  const curNl = Math.max(0, Math.round(safeParseNum(cur.nl, 0)));
  const effType: 'lt' | 'nl' = dmgType ?? (curLt > 0 ? 'lt' : 'nl');
  const locMod = CORPS_LOC_MODS[targetLoc].impMod;

  let nextLt = curLt;
  let nextNl = curNl;
  let nextMaxLt = Math.max(0, safeParseNum(cur.maxLt, curLt));
  let healedActual = 0;
  if (effType === 'lt') {
    healedActual = Math.min(curLt, Math.round(amount));
    nextLt = Math.max(0, curLt - healedActual);
    nextMaxLt = nextLt === 0 ? 0 : Math.min(nextMaxLt, nextLt);
  } else {
    healedActual = Math.min(curNl, Math.round(amount));
    nextNl = Math.max(0, curNl - healedActual);
  }
  const totalRaw = nextLt + nextNl;
  const nextImp = totalRaw > 0 ? Math.min(10, Math.max(1, totalRaw + locMod)) : 0;
  const nextMaxLethalImp = nextLt === 0 ? 0 : Math.min(safeParseNum(cur.maxLethalImp, nextImp), nextImp);

  hitLocs[targetLoc] = {
    ...cur,
    lt: nextLt,
    nl: nextNl,
    imp: nextImp,
    exactImp: true,
    maxLt: nextMaxLt,
    maxLethalImp: nextMaxLethalImp,
    ...(effType === 'lt' && nextLt < curLt ? { ltHealProgress: 0 } : {}),
  };
  state.hitLocs = hitLocs;

  const vitals = computeCarriedMassAndEnc(state);
  const rebuilt = rebuildUpdatedCorpsEmbedAndText(state, prevEmbed, prevDiscordText);
  return {
    ok: true,
    mutated: healedActual > 0,
    title: `💚 ${charName} — Healed ${HIT_LOC_LABELS[targetLoc]}`,
    summary: `Healed **${healedActual}${effType.toUpperCase()}** on **${HIT_LOC_LABELS[targetLoc]}** → now **${nextLt}LT / ${nextNl}NL** (Imp **-${nextImp}**).`,
    details: [`**Vitals:** Eff HLT **${vitals.currentHlt}**/${vitals.baseHlt} · Total Imp **-${vitals.totalImp}**`],
    color: 0x10b981,
    nextState: healedActual > 0 ? state : undefined,
    nextEmbed: healedActual > 0 ? rebuilt.embed : undefined,
    nextDiscordText: healedActual > 0 ? rebuilt.discordText : undefined,
  };
}

export function executeDiscordCorpsExertion(
  stateInput: CorpsBotState,
  rawArgs: string,
  prevEmbed?: Record<string, unknown>,
  prevDiscordText?: string,
): DiscordCorpsActionResult {
  const state: CorpsBotState = JSON.parse(JSON.stringify(stateInput || {}));
  const charName = String(state.name || 'Unnamed Operative');
  const baseHlt = Math.max(1, Math.round(safeParseNum(state.attrs?.HLT, 5)));
  const exertionMax = Math.max(1, Math.round((baseHlt * (baseHlt + 1)) / 2));
  const prevUsed = Math.max(0, Math.min(exertionMax, Math.round(safeParseNum(state.exertionUsed, 0))));
  const trimmed = (rawArgs || '').trim();
  const tokens = trimmed.split(/\s+/).filter(Boolean);

  if (tokens.length === 0 || tokens[0].toLowerCase() === 'status' || tokens[0].toLowerCase() === 'show') {
    const vitals = computeCarriedMassAndEnc(state);
    const rem = Math.max(0, exertionMax - prevUsed);
    return {
      ok: true,
      mutated: false,
      title: `💪 ${charName} — Exertion Status`,
      summary: `Used **${prevUsed}/${exertionMax}** (Remaining **${rem}**) · Exertion HLT Lost **-${vitals.exertionHltLost}** · Eff HLT **${vitals.currentHlt}/${vitals.baseHlt}**.`,
      details: ['**Usage:** `/corps exertion action:add amount:<N>` · `recover` · `set` · `reset` · `status`'],
      color: 0x0284c7,
    };
  }

  let nextUsed = prevUsed;
  const first = tokens[0].toLowerCase();
  let actionLabel = '';

  if (first === 'reset' || first === 'clear' || first === '0') {
    nextUsed = 0;
    actionLabel = `Reset Exertion (**${prevUsed}** → **0**)`;
  } else if (first === 'set' && tokens[1] !== undefined && /^\d+$/.test(tokens[1])) {
    nextUsed = Math.max(0, Math.min(exertionMax, Math.round(Number(tokens[1]))));
    actionLabel = `Set Exertion to **${nextUsed}** (was **${prevUsed}**)`;
  } else if ((first === 'add' || first === 'spend' || first === 'use') && tokens[1] !== undefined && /^\d+$/.test(tokens[1])) {
    const delta = Math.round(Number(tokens[1]));
    nextUsed = Math.max(0, Math.min(exertionMax, prevUsed + delta));
    actionLabel = `Added **+${delta}** Exertion (**${prevUsed}** → **${nextUsed}**)`;
  } else if ((first === 'sub' || first === 'remove' || first === 'recover' || first === 'rest') && tokens[1] !== undefined && /^\d+$/.test(tokens[1])) {
    const delta = Math.round(Number(tokens[1]));
    nextUsed = Math.max(0, Math.min(exertionMax, prevUsed - delta));
    actionLabel = `Recovered **${prevUsed - nextUsed}** Exertion (**${prevUsed}** → **${nextUsed}**)`;
  } else if (/^[+-]?\d+$/.test(first)) {
    const delta = Math.round(Number(first));
    nextUsed = Math.max(0, Math.min(exertionMax, prevUsed + delta));
    actionLabel =
      delta >= 0
        ? `Added **+${delta}** Exertion (**${prevUsed}** → **${nextUsed}**)`
        : `Recovered **${prevUsed - nextUsed}** Exertion (**${prevUsed}** → **${nextUsed}**)`;
  } else {
    return {
      ok: false,
      mutated: false,
      title: `CORPS Exertion — Invalid Syntax`,
      summary: `Use \`/corps exertion action:add amount:<N>\`, \`recover\`, \`set\`, \`reset\`, or \`status\`.`,
      details: [],
      color: 0xef4444,
    };
  }

  state.exertionUsed = nextUsed;
  const vitals = computeCarriedMassAndEnc(state);
  const rem = Math.max(0, exertionMax - nextUsed);
  const rebuilt = rebuildUpdatedCorpsEmbedAndText(state, prevEmbed, prevDiscordText);

  return {
    ok: true,
    mutated: true,
    title: `💪 ${charName} — Exertion Updated`,
    summary: `${actionLabel} · Pool **${nextUsed}/${exertionMax}** (Remaining **${rem}**).`,
    details: [
      `**Exertion HLT Penalty:** **-${vitals.exertionHltLost}** · **Current Eff HLT:** **${vitals.currentHlt}/${vitals.baseHlt}**`,
    ],
    color: vitals.exertionHltLost > 0 ? 0xf59e0b : 0x10b981,
    nextState: state,
    nextEmbed: rebuilt.embed,
    nextDiscordText: rebuilt.discordText,
  };
}

export function executeDiscordCorpsBroken(
  stateInput: CorpsBotState,
  rawArgs: string,
  prevEmbed?: Record<string, unknown>,
  prevDiscordText?: string,
  defaultMode: 'on' | 'off' | 'toggle' = 'on',
): DiscordCorpsActionResult {
  const state: CorpsBotState = JSON.parse(JSON.stringify(stateInput || {}));
  const charName = String(state.name || 'Unnamed Operative');
  const hitLocs = createEmptyHitLocs(state);
  const trimmed = (rawArgs || '').trim();
  const tokens = trimmed.split(/\s+/).filter(Boolean);

  if (tokens.length === 0 || tokens[0].toLowerCase() === 'list' || tokens[0].toLowerCase() === 'status') {
    const brokenList: string[] = [];
    for (const k of HIT_LOC_KEYS) {
      if (k === 'wholeBody') continue;
      if (isHitLocBroken(k, hitLocs[k])) {
        const prog = Math.max(0, Math.min(3, Math.round(safeParseNum(hitLocs[k].ltHealProgress, 0))));
        brokenList.push(`• **${HIT_LOC_LABELS[k]}** (${hitLocs[k].lt}LT${prog > 0 ? `, ${prog}/4 HLT banked` : ''})`);
      }
    }
    return {
      ok: true,
      mutated: false,
      title: `🦴 ${charName} — Broken Bones`,
      summary: brokenList.length > 0 ? `**${brokenList.length}** broken body part(s):` : 'No body parts currently marked as broken.',
      details: [
        ...brokenList,
        '**Usage:** `/corps broken location:<loc> mode:on|off|toggle` (or omit `location` to list)',
      ],
      color: brokenList.length > 0 ? 0xdc2626 : 0x10b981,
    };
  }

  let mode: 'on' | 'off' | 'toggle' = defaultMode;
  const last = tokens[tokens.length - 1].toLowerCase();
  let locTokens = tokens;
  if (tokens.length >= 2) {
    if (last === 'on' || last === 'add' || last === 'true' || last === 'set' || last === 'break') {
      mode = 'on';
      locTokens = tokens.slice(0, -1);
    } else if (last === 'off' || last === 'clear' || last === 'false' || last === 'remove' || last === 'unbreak' || last === 'mend' || last === 'heal') {
      mode = 'off';
      locTokens = tokens.slice(0, -1);
    } else if (last === 'toggle') {
      mode = 'toggle';
      locTokens = tokens.slice(0, -1);
    }
  }

  const parsedLoc = parseDamageLocation(locTokens.join(' '));
  if (!parsedLoc) {
    return {
      ok: false,
      mutated: false,
      title: `CORPS Broken Bone — Unknown Location`,
      summary: `Could not recognize body part **"${locTokens.join(' ')}"**. Use e.g. \`head\`, \`torso\`, \`abd\`, \`rarm\`, \`larm\`, \`rleg\`, or \`lleg\`.`,
      details: [],
      color: 0xef4444,
    };
  }
  if (parsedLoc.loc === 'wholeBody') {
    return {
      ok: false,
      mutated: false,
      title: `CORPS Broken Bone — Pick a Body Part`,
      summary: `Broken bone tags must be applied to an individual body part (\`head\`, \`torso\`, \`abd\`, \`rarm\`, \`larm\`, \`rleg\`, \`lleg\`), not Whole Body.`,
      details: [],
      color: 0xf59e0b,
    };
  }

  const cur = hitLocs[parsedLoc.loc];
  const wasBroken = isHitLocBroken(parsedLoc.loc, cur);
  const nextBroken = mode === 'toggle' ? !wasBroken : mode === 'on';

  hitLocs[parsedLoc.loc] = {
    ...cur,
    brokenBone: nextBroken,
    ...(nextBroken ? {} : { ltHealProgress: 0 }),
  };
  state.hitLocs = hitLocs;

  const rebuilt = rebuildUpdatedCorpsEmbedAndText(state, prevEmbed, prevDiscordText);
  return {
    ok: true,
    mutated: true,
    title: `🦴 ${charName} — ${HIT_LOC_LABELS[parsedLoc.loc]} ${nextBroken ? 'Marked Broken' : 'Broken Tag Cleared'}`,
    summary: nextBroken
      ? `**${HIT_LOC_LABELS[parsedLoc.loc]}** is now tagged as a **Broken Bone** (4 HLT per 1 LT to heal naturally).`
      : `Cleared the **Broken Bone** tag from **${HIT_LOC_LABELS[parsedLoc.loc]}**.`,
    details: [
      `**Location:** ${cur.lt}LT / ${cur.nl}NL (Imp **-${cur.imp}**)`,
    ],
    color: nextBroken ? 0xdc2626 : 0x10b981,
    nextState: state,
    nextEmbed: rebuilt.embed,
    nextDiscordText: rebuilt.discordText,
  };
}

