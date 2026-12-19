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
  maxLt?: number;
  turnShock?: number;
  ltHealProgress?: number;
  manualArmor?: number;
  modSoak?: number;
  modBt?: number;
}

interface BleedingWoundState {
  id: string;
  location: CorpsHitLocKey;
  ratePerMin: number;
  minutesElapsed: number;
  bandaged: boolean;
  tourniquet?: boolean;
  status: 'bleeding' | 'bandaged' | 'stabilized' | 'clotted';
  note: string;
}

interface InjuryEntryState {
  id: string;
  location: CorpsHitLocKey;
  label: string;
  severity: string;
  lt?: number;
  nl?: number;
  imp?: number;
  createdAt?: string;
}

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
  var __corpsDiscordOverlayHydrated: boolean | undefined;
}

const overlayStore: Map<string, CorpsOverlayEntry> =
  globalThis.__corpsDiscordOverlayStore ?? (globalThis.__corpsDiscordOverlayStore = new Map());

const pendingUpdatesStore: Map<string, PendingCorpsUpdate[]> =
  globalThis.__corpsDiscordPendingUpdates ?? (globalThis.__corpsDiscordPendingUpdates = new Map());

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
    fs.writeFileSync(OVERLAY_FILE, JSON.stringify({ overlays, pending }), 'utf8');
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

function corpsRollTarget(statLevel: number, difficulty: number): { target: number | null; label: string } {
  const diff = statLevel - difficulty;
  if (diff >= 3) return { target: 0, label: 'Auto-Success' };
  if (diff === 2) return { target: 5, label: '5 or less on 1d10' };
  if (diff === 1) return { target: 7, label: '7 or less on 1d10' };
  if (diff === 0) return { target: 8, label: '8 or less on 1d10' };
  if (diff === -1) return { target: 9, label: '9 or less on 1d10' };
  if (diff === -2) return { target: 10, label: '10 on 1d10' };
  return { target: null, label: 'Impossible (Auto-Fail)' };
}

function parseToughnessAndPain(state: CorpsBotState): {
  toughness: number;
  painTolerance: number;
} {
  let toughness = 0;
  let painTolerance = 0;
  for (const trait of state.advDisads || []) {
    const n = String(trait?.name || '').toLowerCase();
    const ap = Number(trait?.ap) || 0;
    if (/frail/.test(n)) {
      const m = n.match(/([+-]?\d+)/);
      toughness -= m ? Math.abs(parseInt(m[1], 10)) : Math.max(1, Math.abs(ap));
    } else if (/tough/.test(n)) {
      const m = n.match(/([+-]?\d+)/);
      toughness += m ? Math.abs(parseInt(m[1], 10)) : Math.max(1, Math.abs(ap));
    }
    if (/pain\s*tol|high\s*pain|iron\s*will/.test(n)) {
      const m = n.match(/([+-]?\d+)/);
      painTolerance += m ? Math.abs(parseInt(m[1], 10)) : Math.max(1, Math.abs(ap));
    } else if (/low\s*pain|pain\s*sens/.test(n)) {
      const m = n.match(/([+-]?\d+)/);
      painTolerance -= m ? Math.abs(parseInt(m[1], 10)) : Math.max(1, Math.abs(ap));
    }
  }
  return { toughness, painTolerance };
}

function getHitLocCap(loc: CorpsHitLocKey, toughness: number): number {
  const base = loc === 'lArm' || loc === 'rArm' || loc === 'lLeg' || loc === 'rLeg' ? 6 : 8;
  return Math.max(2, base + toughness);
}

function resolveReadiness(it: CharEquipmentState): CorpsEquipReadiness {
  if (it.readiness === 'drawn' || it.readiness === 'carried' || it.readiness === 'stowed') {
    return it.readiness;
  }
  if (!it.equipped || it.slot === 'stowed') return 'stowed';
  if (it.slot === 'carried') return 'carried';
  return 'drawn';
}

function inferEquipActiveSlot(it: CharEquipmentState): CorpsEquipSlot {
  if (it.slot && it.slot !== 'stowed' && it.slot !== 'carried') {
    return it.slot;
  }
  const soakVal = it.soak !== undefined ? it.soak : it.av || 0;
  const btVal = it.bt ?? 0;
  const hasArmor = soakVal > 0 || btVal > 0 || Boolean(it.locArmor && Object.keys(it.locArmor).length > 0);
  if (hasArmor) {
    const n = String(it.name || '').toLowerCase();
    if (it.locArmor && Object.keys(it.locArmor).length > 2) return 'full_suit';
    if (/suit|battlesuit|sealed|exo|power\s*armor|hazmat/.test(n)) return 'full_suit';
    if (/helm|hood|visor|head|cap|hat/.test(n)) return 'head';
    if (/gauntlet|glove|hand/.test(n)) return 'hands';
    if (/sleeve|bracer|vambrace|arm|pauldron/.test(n)) return 'arms';
    if (/boot|shoe|foot|feet/.test(n)) return 'feet';
    if (/greave|pant|trouser|leg|shin|thigh/.test(n)) return 'legs';
    return 'torso';
  }
  const isWeapon = Boolean(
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

function slotCoversLoc(slot: CorpsEquipSlot, loc: CorpsHitLocKey): boolean {
  if (slot === 'full_suit') return true;
  if (slot === 'head') return loc === 'head';
  if (slot === 'torso') return loc === 'torso' || loc === 'abdomen';
  if (slot === 'arms' || slot === 'hands') return loc === 'lArm' || loc === 'rArm';
  if (slot === 'legs' || slot === 'feet') return loc === 'lLeg' || loc === 'rLeg';
  return false;
}

function computeActiveArmorForLoc(state: CorpsBotState, loc: CorpsHitLocKey): { soak: number; bt: number } {
  const hl = state.hitLocs?.[loc];
  let soak = (hl?.modSoak ?? 0) + (hl?.manualArmor ?? 0);
  let bt = hl?.modBt ?? 0;

  for (const eq of state.equipment || []) {
    const r = resolveReadiness(eq);
    if (r !== 'drawn' || eq.slot === 'stowed' || eq.slot === 'carried') continue;
    if (eq.locArmor && eq.locArmor[loc]) {
      soak += eq.locArmor[loc]!.soak || 0;
      bt += eq.locArmor[loc]!.bt || 0;
      continue;
    }
    if (eq.locArmor && Object.keys(eq.locArmor).length > 0) continue;
    if (slotCoversLoc(eq.slot, loc)) {
      const sVal = eq.soak !== undefined ? eq.soak : eq.av || 0;
      const bVal = eq.bt ?? 0;
      if (sVal > 0 || bVal > 0) {
        soak += sVal;
        bt += bVal;
      }
    }
  }

  return { soak: Math.max(0, Math.round(soak)), bt: Math.max(0, Math.round(bt)) };
}

function computeCarriedMassAndEnc(state: CorpsBotState): {
  carriedMassKg: number;
  encPenalty: number;
  totalImp: number;
  currentHlt: number;
  baseHlt: number;
} {
  let carriedMassKg = 0;
  for (const eq of state.equipment || []) {
    if (resolveReadiness(eq) === 'stowed') continue;
    let m = Number(eq.massKg) || 0;
    if (eq.ammo?.enabled) {
      m += (eq.ammo.extraMags || 0) * (eq.ammo.magMassKg || 0);
      if (eq.ammo.looseRounds && eq.ammo.roundMassG) {
        m += (eq.ammo.looseRounds * eq.ammo.roundMassG) / 1000;
      }
    }
    carriedMassKg += Math.max(0, m);
  }
  const str = Number(state.attrs?.STR) || 5;
  const freeCarryKg = Math.max(5, str * 3);
  let encPenalty = 0;
  if (carriedMassKg > freeCarryKg) {
    encPenalty = -Math.ceil((carriedMassKg - freeCarryKg) / Math.max(5, str * 2));
  }

  let totalImp = 0;
  for (const k of HIT_LOC_KEYS) {
    const hl = state.hitLocs?.[k];
    if (hl) totalImp += Math.max(0, Number(hl.imp) || 0);
  }
  const baseHlt = Number(state.attrs?.HLT) || 5;
  const currentHlt = Math.max(0, baseHlt - totalImp);
  return {
    carriedMassKg: Math.round(carriedMassKg * 100) / 100,
    encPenalty,
    totalImp,
    currentHlt,
    baseHlt,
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
    if (arm.soak > 0 || arm.bt > 0 || lt > 0 || nl > 0 || imp > 0) {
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
        `${shortLbl}: ${arm.soak}/${arm.bt}${lt || nl ? ` (${lt}L/${nl}NL)` : ''}${imp ? ` -${imp}` : ''}`,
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
type CalledShot = 'none' | 'eye' | 'throat' | 'groin' | 'spine';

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
  if (s === '1' || s === 'head' || s === 'skull' || s === 'face' || s === 'brain') {
    return { loc: 'head', calledShot: 'none', label: 'Head (1)' };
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
        'Usage: `damage <DV> <type> <location> [AP|HP]`\nExamples: `!corps dam 10 L 3 ap` · `!corps dam 8 nl head` · `!corps dam 12 comb rleg hp`',
    };
  }
  const dv = Number(tokens[0]);
  if (!Number.isFinite(dv) || dv <= 0 || dv > 10000) {
    return { ok: false, error: `Invalid DV \`${tokens[0]}\`. Provide a positive number (e.g. \`10\`).` };
  }

  // Handle "non lethal" (two tokens) cleanly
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
      error: `Unknown damage type \`${typeStr}\`. Use \`L\`/\`Lethal\`, \`NL\`/\`Non-Lethal\`, or \`Comb\`/\`Combination\`.`,
    };
  }

  const remaining = tokens.slice(nextIdx);
  if (remaining.length === 0) {
    return {
      ok: false,
      error: 'Missing hit location. Use `1`–`10`, `0`/`all`, `head`, `torso`, `abdomen`, `rarm`, `larm`, `rleg`, `lleg`, `eye`, `throat`, `groin`, or `spine`.',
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
      error: `Unknown hit location \`${locToken}\`. Use \`1\`–\`10\`, \`0\`/\`all\`, \`head\`, \`torso\`, \`abdomen\`, \`rarm\`, \`larm\`, \`rleg\`, \`lleg\`, \`eye\`, \`throat\`, \`groin\`, or \`spine\`.`,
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

export function executeDiscordCorpsDamage(
  stateInput: CorpsBotState,
  rawArgs: string,
  prevEmbed?: Record<string, unknown>,
  prevDiscordText?: string,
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
  const { toughness, painTolerance } = parseToughnessAndPain(state);

  const rawArmor = computeActiveArmorForLoc(state, parsed.loc);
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
  if (parsed.type === 'lethal') {
    const afterSoak = Math.max(0, parsed.dv - effSoak);
    const bluntConverted = Math.min(effBt, afterSoak);
    rawLethal = Math.max(0, afterSoak - bluntConverted);
    rawNonLethal = bluntConverted;
  } else if (parsed.type === 'non_lethal') {
    const totalAv = effSoak + effBt;
    rawNonLethal = Math.max(0, parsed.dv - totalAv);
  } else {
    // Combination: half Lethal (round up) + half Non-Lethal (round down)
    const ltPart = Math.ceil(parsed.dv / 2);
    const nlPart = Math.floor(parsed.dv / 2);
    const afterSoak = Math.max(0, ltPart - effSoak);
    const bluntConverted = Math.min(effBt, afterSoak);
    rawLethal = Math.max(0, afterSoak - bluntConverted);
    const remainingAvForNl = Math.max(0, effSoak - ltPart) + Math.max(0, effBt - bluntConverted);
    rawNonLethal = bluntConverted + Math.max(0, nlPart - remainingAvForNl);
  }

  // Hollow Point bonus (+1 to penetrating lethal damage when armor was penetrated or unarmored)
  let hpBonusNote = '';
  if (parsed.special === 'hp' && rawLethal > 0) {
    rawLethal += 1;
    hpBonusNote = ' (+1 HP penetration bonus)';
  }

  const perHitCap = getHitLocCap(parsed.loc, toughness);
  const appliedLt = Math.min(perHitCap, Math.round(rawLethal));
  const appliedNl = Math.min(perHitCap, Math.round(rawNonLethal));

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
  const isLimb =
    parsed.loc === 'rArm' || parsed.loc === 'lArm' || parsed.loc === 'rLeg' || parsed.loc === 'lLeg';

  // CORPS 2E Hit Location Stacking (pp. 47–48):
  // - Lethal: highest single Lethal hit + 1 per additional Lethal hit on same location
  // - Non-Lethal: highest single NL hit + 1 per additional NL hit (or sum capped at location cap)
  let nextLt = prevLoc.lt || 0;
  let nextMaxLt = prevLoc.maxLt || prevLoc.lt || 0;
  if (appliedLt > 0) {
    if (prevLoc.lt <= 0) {
      nextLt = appliedLt;
      nextMaxLt = appliedLt;
    } else if (appliedLt > nextMaxLt) {
      const priorBonus = Math.max(0, prevLoc.lt - nextMaxLt);
      nextMaxLt = appliedLt;
      nextLt = Math.min(perHitCap + 4, appliedLt + priorBonus + 1);
    } else {
      nextLt = Math.min(perHitCap + 4, prevLoc.lt + 1);
    }
  }

  let nextNl = prevLoc.nl || 0;
  let nextTurnShock = prevLoc.turnShock || 0;
  if (appliedNl > 0) {
    nextNl = Math.min(perHitCap + 4, prevLoc.nl <= 0 ? appliedNl : Math.max(prevLoc.nl, appliedNl) + 1);
    nextTurnShock = Math.max(nextTurnShock, Math.ceil(appliedNl / (isLimb ? 2 : 1)));
  }

  // Impairment from Lethal + Non-Lethal trauma (limbs halve impairment rounded down; head/torso/abd full)
  const ltImp = nextLt > 0 ? Math.max(1, Math.floor(nextLt / (isLimb ? 2 : 1))) : 0;
  const nlImp = nextNl > 0 ? Math.floor(nextNl / (isLimb ? 3 : 2)) : 0;
  let nextImp = Math.max(prevLoc.imp || 0, ltImp + nlImp);
  if (parsed.calledShot === 'groin' && (appliedLt > 0 || appliedNl > 0)) {
    nextImp += 2;
  } else if (parsed.calledShot === 'eye' && (appliedLt > 0 || appliedNl > 0)) {
    nextImp += 2;
  } else if (parsed.calledShot === 'throat' && (appliedLt > 0 || appliedNl > 0)) {
    nextImp += 2;
  } else if (parsed.calledShot === 'spine' && appliedLt > 0) {
    nextImp += 3;
  }

  hitLocs[parsed.loc] = {
    ...prevLoc,
    lt: nextLt,
    nl: nextNl,
    maxLt: nextMaxLt,
    turnShock: nextTurnShock,
    imp: nextImp,
  };
  state.hitLocs = hitLocs;
  state.cumulativeLethalTaken = (Number(state.cumulativeLethalTaken) || 0) + appliedLt;

  const details: string[] = [];
  const specLabel =
    parsed.special === 'ap'
      ? 'AP (AV halved ↓)'
      : parsed.special === 'hp'
      ? 'HP (AV ×1.5 ↑)'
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
  details.push(
    `**Applied Trauma:** **${appliedLt}L** / **${appliedNl}NL**${hpBonusNote} → Loc now **${nextLt}L / ${nextNl}NL** (Imp **-${nextImp}**)`,
  );

  // Bleeding wound & broken bone tracking
  const bleeds = Array.isArray(state.bleedingWounds) ? [...state.bleedingWounds] : [];
  const injuries = Array.isArray(state.injuries) ? [...state.injuries] : [];

  if (appliedLt >= 2) {
    const rate = Math.max(1, Math.floor(appliedLt / 2));
    bleeds.push({
      id: makeId('bleed'),
      location: parsed.loc,
      ratePerMin: rate,
      minutesElapsed: 0,
      bandaged: false,
      status: 'bleeding',
      note: `Discord hit: DV ${parsed.dv} ${typeLabel} (${parsed.locLabel})`,
    });
    details.push(`🩸 **Bleeding Wound Added:** ${rate} pt/min on ${HIT_LOC_LABELS[parsed.loc]}`);
  }

  if (appliedLt >= 4 || (isLimb && nextLt >= 4)) {
    const label = isLimb ? `Broken Bone / Crippled (${parsed.locLabel})` : `Severe Trauma (${parsed.locLabel})`;
    injuries.push({
      id: makeId('inj'),
      location: parsed.loc,
      label,
      severity: appliedLt >= 6 ? 'Critical' : 'Severe',
      lt: appliedLt,
      nl: appliedNl,
      imp: nextImp,
      createdAt: new Date().toISOString(),
    });
    details.push(`🦴 **Injury Logged:** ${label}`);
  }

  state.bleedingWounds = bleeds;
  state.injuries = injuries;

  const vitals = computeCarriedMassAndEnc(state);
  const wil = Number(state.attrs?.WIL) || 5;
  const effectiveCheckStat = wil + toughness + painTolerance;

  // KO / Stun check if significant trauma
  if (appliedLt > 0 || appliedNl > 0) {
    const koDiff = Math.max(1, appliedLt + Math.ceil(appliedNl / 2) + (parsed.loc === 'head' ? 2 : 0));
    const koRes = corpsRollTarget(effectiveCheckStat, koDiff);
    details.push(
      `💫 **Stun / KO Check:** WIL+Traits (${effectiveCheckStat}) vs Diff ${koDiff} → **${koRes.label}**`,
    );
  }

  // Eventually Fatal / Autokill check (CORPS 2E p. 48)
  if (appliedLt >= 5 || nextLt >= 6 || (parsed.loc === 'head' && appliedLt >= 4)) {
    const efRoll = crypto.randomInt(1, 11);
    const efThreshold = Math.min(10, Math.max(1, nextLt - vitals.baseHlt + 4));
    const fatalTriggered = efRoll <= efThreshold;
    const autoKill = nextLt >= vitals.baseHlt + 4 || (parsed.loc === 'head' && appliedLt >= 8);
    if (autoKill) {
      details.push(`☠️ **AUTOKILL THRESHOLD REACHED** (Loc ${nextLt}L vs HLT ${vitals.baseHlt})`);
    } else {
      details.push(
        `⚠️ **Eventually Fatal Check (1d10):** Rolled **${efRoll}** vs ≤${efThreshold} → **${fatalTriggered ? 'EVENTUALLY FATAL (Needs Urgent Medical Aid!)' : 'Stabilized / Not Immediately Fatal'}**`,
      );
    }
  }

  details.push(
    `**Current Vitals:** Eff HLT **${vitals.currentHlt}**/${vitals.baseHlt} · Total Imp **-${vitals.totalImp}** · Active Bleeds **${bleeds.filter((b) => b.status === 'bleeding').length}**`,
  );

  const rebuilt = rebuildUpdatedCorpsEmbedAndText(state, prevEmbed, prevDiscordText);
  return {
    ok: true,
    mutated: true,
    title: `💥 ${charName} — Damage Resolved (${parsed.locLabel})`,
    summary: `Applied **${appliedLt}L / ${appliedNl}NL** to **${parsed.locLabel}** (Eff HLT ${vitals.currentHlt}/${vitals.baseHlt}).`,
    details,
    color: appliedLt > 0 ? 0xdc2626 : appliedNl > 0 ? 0xf59e0b : 0x10b981,
    nextState: state,
    nextEmbed: rebuilt.embed,
    nextDiscordText: rebuilt.discordText,
  };
}

// ── COUNT + QUERY PARSER FOR INVENTORY & FORGE ───────────────────────────────

function parseActionCountItem(rawArgs: string): {
  ok: true;
  action: 'find' | 'equip' | 'carry' | 'stow';
  count: number;
  query: string;
} | { ok: false; error: string } {
  const tokens = rawArgs.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    return {
      ok: false,
      error: 'Specify an action: `find`, `equip`, `carry`, or `stow` followed by an item name.',
    };
  }
  const rawAction = tokens[0].toLowerCase();
  const actionMap: Record<string, 'find' | 'equip' | 'carry' | 'stow'> = {
    find: 'find',
    search: 'find',
    list: 'find',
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
    return {
      ok: false,
      error: `Unknown action \`${tokens[0]}\`. Use \`find\`, \`equip\`, \`carry\`, or \`stow\`.`,
    };
  }

  const rest = tokens.slice(1);
  if (rest.length === 0) {
    if (action === 'find') {
      return { ok: true, action, count: 1, query: '' };
    }
    return { ok: false, error: `Specify an item name to \`${action}\` (e.g. \`${action} 2 knife\`).` };
  }

  let count = 1;
  if (action !== 'find' && rest.length >= 2) {
    if (/^\d+$/.test(rest[0])) {
      count = Math.max(1, Math.min(20, parseInt(rest[0], 10)));
      rest.shift();
    } else if (/^\d+$/.test(rest[rest.length - 1])) {
      count = Math.max(1, Math.min(20, parseInt(rest[rest.length - 1], 10)));
      rest.pop();
    }
  }

  const query = rest.join(' ').trim();
  if (!query && action !== 'find') {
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
      summary: `${parsed.error}\nExamples: \`!corps inv find knife\` · \`!corps inv equip 2 knife\` · \`!corps inv stow Kevlar\``,
      details: [],
      color: 0xef4444,
    };
  }

  const state: CorpsBotState = JSON.parse(JSON.stringify(stateInput || {}));
  const charName = String(state.name || 'Unnamed Operative');
  const equipment: CharEquipmentState[] = Array.isArray(state.equipment) ? state.equipment : [];

  if (parsed.action === 'find') {
    const scored = equipment
      .map((item, idx) => ({
        item,
        idx,
        score: parsed.query
          ? Math.max(
              scoreNameMatch(item.name, parsed.query),
              scoreNameMatch(item.summaryText || '', parsed.query) * 0.5,
              scoreNameMatch(item.notes || '', parsed.query) * 0.3,
            )
          : 100 - idx * 0.1,
      }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score);

    if (scored.length === 0) {
      return {
        ok: true,
        mutated: false,
        title: `🎒 ${charName} — Inventory Search`,
        summary: parsed.query
          ? `No inventory items matching **"${parsed.query}"**.`
          : 'This character currently has no items in inventory.',
        details: [],
        color: 0x64748b,
      };
    }

    const vitals = computeCarriedMassAndEnc(state);
    const lines = scored.slice(0, 10).map(({ item }) => {
      const r = resolveReadiness(item);
      const badge = r === 'drawn' ? 'Equipped' : r === 'carried' ? 'Carried' : 'Stowed';
      const stats: string[] = [];
      if (item.dvSummary) stats.push(item.dvSummary);
      if ((item.soak || 0) > 0 || (item.bt || 0) > 0) {
        stats.push(`AV ${item.soak || 0}/${item.bt || 0}${item.hardened ? 'H' : ''}`);
      } else if (item.av > 0) {
        stats.push(`AV ${item.av}`);
      }
      if (item.rm !== undefined) stats.push(`RM ${item.rm}`);
      if (item.massKg > 0) stats.push(`${item.massKg}kg`);
      if (item.ammo?.enabled) stats.push(`Ammo ${item.ammo.loaded}/${item.ammo.capacity}`);
      return `• **${item.name}** [${badge}/${item.slot}]${stats.length ? ` — ${stats.join(' · ')}` : ''}`;
    });

    return {
      ok: true,
      mutated: false,
      title: `🎒 ${charName} — Inventory${parsed.query ? ` ("${parsed.query}")` : ''} (${scored.length} match${scored.length === 1 ? '' : 'es'})`,
      summary: `Carried Mass: **${vitals.carriedMassKg.toFixed(1)}kg** (Enc **${vitals.encPenalty}**)`,
      details: lines,
      color: 0x0284c7,
    };
  }

  // equip / carry / stow
  const applyAction: 'equip' | 'carry' | 'stow' = parsed.action;
  const targetReadiness: CorpsEquipReadiness =
    applyAction === 'equip' ? 'drawn' : applyAction === 'carry' ? 'carried' : 'stowed';

  const candidates = equipment
    .map((item, idx) => ({
      item,
      idx,
      score: scoreNameMatch(item.name, parsed.query),
      alreadyTarget: resolveReadiness(item) === targetReadiness,
    }))
    .filter((x) => x.score > 0)
    .sort((a, b) => {
      // Prefer items not yet in target readiness, then highest name match
      if (a.alreadyTarget !== b.alreadyTarget) return a.alreadyTarget ? 1 : -1;
      return b.score - a.score;
    });

  if (candidates.length === 0) {
    return {
      ok: false,
      mutated: false,
      title: `🎒 ${charName} — Item Not Found`,
      summary: `Could not find **"${parsed.query}"** in ${charName}'s inventory. Try \`!corps forge ${applyAction} ${parsed.query}\` to add it from the Forge/Core catalog.`,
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
    updatedNames.push(`${next.name} → **${applyAction.toUpperCase()}** (${next.slot})`);
    return next;
  });

  const vitals = computeCarriedMassAndEnc(state);
  const torsoArm = computeActiveArmorForLoc(state, 'torso');
  const headArm = computeActiveArmorForLoc(state, 'head');
  const rebuilt = rebuildUpdatedCorpsEmbedAndText(state, prevEmbed, prevDiscordText);

  return {
    ok: true,
    mutated: true,
    title: `🎒 ${charName} — Inventory Updated`,
    summary: `Updated **${picked.length}** item${picked.length === 1 ? '' : 's'} to **${parsed.action.toUpperCase()}**.`,
    details: [
      ...updatedNames.map((l) => `• ${l}`),
      `**Load:** ${vitals.carriedMassKg.toFixed(1)}kg (Enc **${vitals.encPenalty}**) · **Active Armor:** Head ${headArm.soak}/${headArm.bt}, Torso ${torsoArm.soak}/${torsoArm.bt}`,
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
      summary: `${parsed.error}\nExamples: \`!corps forge find Beretta\` · \`!corps forge equip 2 Beretta 92F\` · \`!corps forge stow Kevlar\``,
      details: [],
      color: 0xef4444,
    };
  }

  const catalog = buildUnifiedForgeCatalog(syncedBuilds);
  const scored = catalog
    .map((entry) => {
      const nameScore = scoreNameMatch(entry.name, parsed.query);
      const notesScore = parsed.query ? scoreNameMatch(entry.notes, parsed.query) * 0.25 : 0;
      const savedBonus = entry.kind === 'saved' && nameScore > 0 ? 40 : 0;
      return { entry, score: Math.max(nameScore, notesScore) + savedBonus };
    })
    .filter((x) => (parsed.query ? x.score > 0 : true))
    .sort((a, b) => b.score - a.score);

  if (parsed.action === 'find') {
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

    const lines = scored.slice(0, 6).map(({ entry }) => {
      const statLine = [
        `TL ${entry.tl}`,
        entry.dv !== '—' ? `DV ${entry.dv}` : null,
        entry.init !== '0' ? `Init ${entry.init}` : null,
        entry.rm !== '—' ? `RM ${entry.rm}` : null,
        entry.av !== '—' ? `AV ${entry.av}` : null,
        `${entry.massKg}kg`,
        `Sz ${entry.size}`,
        `${entry.costCr.toLocaleString()} Cr`,
      ]
        .filter(Boolean)
        .join(' · ');
      const shortNotes = entry.notes ? `\n  _${entry.notes.slice(0, 140)}${entry.notes.length > 140 ? '…' : ''}_` : '';
      return `• **${entry.name}** [${entry.sourceLabel}]\n  ${statLine}${shortNotes}`;
    });

    return {
      ok: true,
      mutated: false,
      title: `⚒️ CORPS Forge Search${parsed.query ? ` — "${parsed.query}"` : ''} (${scored.length} match${scored.length === 1 ? '' : 'es'})`,
      summary: `Showing top ${Math.min(6, scored.length)} from **${syncedBuilds.length}** saved Forge builds & **${CORPS_CORE_ITEMS.length}** Core/Expansion items.`,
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
      summary: `Select a CORPS character first (e.g. \`!corps select <name>\` or \`!corps "<name>" forge ${parsed.action} ${parsed.query}\`).`,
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
  const torsoArm = computeActiveArmorForLoc(state, 'torso');
  const headArm = computeActiveArmorForLoc(state, 'head');
  const rebuilt = rebuildUpdatedCorpsEmbedAndText(state, prevEmbed, prevDiscordText);

  const statBits = [
    `TL ${best.tl}`,
    best.dv !== '—' ? `DV ${best.dv}` : null,
    best.init !== '0' ? `Init ${best.init}` : null,
    best.rm !== '—' ? `RM ${best.rm}` : null,
    best.av !== '—' ? `AV ${best.av}` : null,
    `${best.massKg}kg`,
    `Sz ${best.size}`,
    `${best.costCr.toLocaleString()} Cr`,
  ]
    .filter(Boolean)
    .join(' · ');

  return {
    ok: true,
    mutated: true,
    title: `⚒️ ${charName} — Added from CORPS Forge`,
    summary: `Added **${parsed.count}× ${best.name}** (${best.sourceLabel}) as **${parsed.action.toUpperCase()}** (${spawned[0].slot}).`,
    details: [
      `**Stats:** ${statBits}`,
      `**Load:** ${vitals.carriedMassKg.toFixed(1)}kg (Enc **${vitals.encPenalty}**) · **Active Armor:** Head ${headArm.soak}/${headArm.bt}, Torso ${torsoArm.soak}/${torsoArm.bt}`,
    ],
    color: 0x10b981,
    nextState: state,
    nextEmbed: rebuilt.embed,
    nextDiscordText: rebuilt.discordText,
  };
}
