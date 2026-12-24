import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { discordCharStore, type SyncedDiscordCharacter } from './oauthHelpers.ts';
import {
  fetchDiscordCharactersFromFirestore,
  persistCorpsMutationToFirestoreAdmin,
} from './discordFirestoreHelpers.ts';
import {
  executeDiscordCorpsDamage,
  getDiscordPartyContextForLinkKey,
  queuePendingCombatSync,
  recordCorpsOverlayMutation,
  type CorpsBotState,
  type DiscordPartyContextEntry,
} from './discordCorpsActions.ts';
import {
  CORPS_CONDITION_PRESETS,
  CORPS_STANCE_META,
  advanceCorpsSegmentOrRound,
  computeAimBonus,
  computeCombatantDefenses,
  computeCorpsInitiative,
  computeGatheringKiCap,
  computeMultiActionDiffPenalty,
  createDefaultCombatant,
  evaluateCorpsCheck,
  filterCombatSessionForViewer,
  formatCombatClock,
  getActiveSegmentActors,
  getCorpsCalledShotMod,
  recordCombatantAction,
  rollCorpsHitLocation,
  sortCorpsCombatants,
  startCorpsCombatRound,
  type CorpsCombatArc,
  type CorpsCombatCondition,
  type CorpsCombatDefenseMode,
  type CorpsCombatLogEntry,
  type CorpsCombatSession,
  type CorpsCombatStance,
  type CorpsCombatWeaponDefense,
  type CorpsCombatantState,
} from '../src/engine/corpsCombatEngine.ts';

export interface DiscordCombatReply {
  content?: string;
  embeds?: Array<Record<string, unknown>>;
  components?: Array<Record<string, unknown>>;
  ephemeral?: boolean;
  /** When set, handleDiscordInteraction returns a Discord Modal (type 9) */
  modal?: Record<string, unknown>;
  /** When true on a component click, updates the existing ephemeral message (type 7) instead of posting new */
  updateMessage?: boolean;
}

const COMBAT_STORE_FILE = path.join(os.tmpdir(), 'corps-workbench-discord-combat.json');
const DRAFT_TTL_MS = 10 * 60 * 1000;
const MAX_DRAFTS = 400;

interface PendingStartPrompt {
  id: string;
  channelId: string;
  ownerDiscordId: string;
  linkKey?: string;
  char: SyncedDiscordCharacter | null;
  parties: DiscordPartyContextEntry[];
  createdAt: number;
  resolved: boolean;
}

interface PendingAttackDraft {
  id: string;
  channelId: string;
  ownerDiscordId: string;
  linkKey?: string;
  attackerChar: SyncedDiscordCharacter | null;
  attackerCombatantId: string;
  rawActions: string;
  combination: boolean;
  endTurn: boolean;
  targetId: string; // combatant id or '__custom__'
  targetName: string;
  hitLocation: string; // 'random' or location key
  extraDiff: number;
  extraType: 'non_lethal' | 'lethal';
  hitModOverride: number | null;
  miscDiff: number;
  createdAt: number;
  resolved: boolean;
}

interface CombatSheetMutationUndo {
  discordUserId: string;
  linkKey: string;
  charId: string;
  charName: string;
  prevStateJson: string;
  nextStateJson: string;
  prevEmbed?: Record<string, unknown>;
  nextEmbed?: Record<string, unknown>;
  prevDiscordText?: string;
  nextDiscordText?: string;
}

interface CombatHistoryEntry {
  prevSession: CorpsCombatSession | null;
  label: string;
  sheetMutations: CombatSheetMutationUndo[];
  createdAt: number;
}

const MAX_UNDO_HISTORY = 25;

declare global {
  // eslint-disable-next-line no-var
  var __corpsDiscordCombatSessions: Map<string, CorpsCombatSession> | undefined;
  // eslint-disable-next-line no-var
  var __corpsDiscordCombatHydrated: boolean | undefined;
  // eslint-disable-next-line no-var
  var __corpsDiscordChannelLinkKeys: Map<string, Set<string>> | undefined;
  // eslint-disable-next-line no-var
  var __corpsDiscordStartPrompts: Map<string, PendingStartPrompt> | undefined;
  // eslint-disable-next-line no-var
  var __corpsDiscordAttackDrafts: Map<string, PendingAttackDraft> | undefined;
  // eslint-disable-next-line no-var
  var __corpsDiscordUndoStacks: Map<string, CombatHistoryEntry[]> | undefined;
  // eslint-disable-next-line no-var
  var __corpsDiscordRedoStacks: Map<string, CombatHistoryEntry[]> | undefined;
}

const combatSessions: Map<string, CorpsCombatSession> =
  globalThis.__corpsDiscordCombatSessions ?? (globalThis.__corpsDiscordCombatSessions = new Map());
const channelLinkKeys: Map<string, Set<string>> =
  globalThis.__corpsDiscordChannelLinkKeys ?? (globalThis.__corpsDiscordChannelLinkKeys = new Map());
const startPrompts: Map<string, PendingStartPrompt> =
  globalThis.__corpsDiscordStartPrompts ?? (globalThis.__corpsDiscordStartPrompts = new Map());
const attackDrafts: Map<string, PendingAttackDraft> =
  globalThis.__corpsDiscordAttackDrafts ?? (globalThis.__corpsDiscordAttackDrafts = new Map());
const undoStacks: Map<string, CombatHistoryEntry[]> =
  globalThis.__corpsDiscordUndoStacks ?? (globalThis.__corpsDiscordUndoStacks = new Map());
const redoStacks: Map<string, CombatHistoryEntry[]> =
  globalThis.__corpsDiscordRedoStacks ?? (globalThis.__corpsDiscordRedoStacks = new Map());

function cloneSession(s: CorpsCombatSession | null): CorpsCombatSession | null {
  if (!s) return null;
  return JSON.parse(JSON.stringify(s)) as CorpsCombatSession;
}

function pushCombatUndoSnapshot(
  channelId: string,
  prevSession: CorpsCombatSession | null,
  label: string,
  sheetMutations: CombatSheetMutationUndo[] = []
): void {
  const stack = undoStacks.get(channelId) || [];
  stack.push({
    prevSession: cloneSession(prevSession),
    label: label.slice(0, 120),
    sheetMutations,
    createdAt: Date.now(),
  });
  if (stack.length > MAX_UNDO_HISTORY) {
    stack.splice(0, stack.length - MAX_UNDO_HISTORY);
  }
  undoStacks.set(channelId, stack);
  redoStacks.delete(channelId);
}

function clearCombatHistory(channelId: string): void {
  undoStacks.delete(channelId);
  redoStacks.delete(channelId);
}

function pruneInteractiveDrafts(): void {
  const now = Date.now();
  for (const [k, v] of startPrompts.entries()) {
    if (now - v.createdAt > DRAFT_TTL_MS || v.resolved) startPrompts.delete(k);
  }
  for (const [k, v] of attackDrafts.entries()) {
    if (now - v.createdAt > DRAFT_TTL_MS || v.resolved) attackDrafts.delete(k);
  }
  while (startPrompts.size > MAX_DRAFTS) {
    const first = startPrompts.keys().next().value;
    if (!first) break;
    startPrompts.delete(first);
  }
  while (attackDrafts.size > MAX_DRAFTS) {
    const first = attackDrafts.keys().next().value;
    if (!first) break;
    attackDrafts.delete(first);
  }
}

function registerChannelLinkKey(channelId: string, linkKey?: string): void {
  const clean = String(linkKey || '').trim();
  if (!channelId || !clean) return;
  let set = channelLinkKeys.get(channelId);
  if (!set) {
    set = new Set<string>();
    channelLinkKeys.set(channelId, set);
  }
  set.add(clean);
}

function hydrateCombatStoreOnce(): void {
  if (globalThis.__corpsDiscordCombatHydrated) return;
  globalThis.__corpsDiscordCombatHydrated = true;
  try {
    if (!fs.existsSync(COMBAT_STORE_FILE)) return;
    const raw = fs.readFileSync(COMBAT_STORE_FILE, 'utf8');
    if (!raw || raw.length > 8 * 1024 * 1024) return;
    const parsed = JSON.parse(raw) as Record<string, CorpsCombatSession>;
    for (const [k, v] of Object.entries(parsed)) {
      if (v && typeof v === 'object' && Array.isArray(v.combatants)) {
        combatSessions.set(k, v);
        for (const c of v.combatants) {
          if (c.discordLinkKey) registerChannelLinkKey(k, c.discordLinkKey);
        }
      }
    }
  } catch {
    // ignore corrupt temp cache
  }
}

function persistCombatStore(): void {
  try {
    const obj: Record<string, CorpsCombatSession> = {};
    let count = 0;
    for (const [k, v] of combatSessions.entries()) {
      obj[k] = v;
      count++;
      if (count >= 200) break;
    }
    fs.writeFileSync(COMBAT_STORE_FILE, JSON.stringify(obj), 'utf8');
  } catch {
    // ignore disk errors
  }
}

export function getChannelCombatSession(channelId: string): CorpsCombatSession | null {
  hydrateCombatStoreOnce();
  return combatSessions.get(channelId) ?? null;
}

export function broadcastCombatSync(
  channelId: string,
  session: CorpsCombatSession,
  opts?: { extraLinkKey?: string; ended?: boolean }
): void {
  if (opts?.extraLinkKey) registerChannelLinkKey(channelId, opts.extraLinkKey);
  const keys = new Set<string>(channelLinkKeys.get(channelId) || []);
  for (const c of session.combatants || []) {
    if (c.discordLinkKey) keys.add(c.discordLinkKey);
  }
  if (keys.size === 0) return;

  const sessionPayload: CorpsCombatSession = opts?.ended
    ? { ...session, active: false, updatedAtMs: Date.now() }
    : { ...session, updatedAtMs: Date.now() };
  const sessionJson = JSON.stringify(sessionPayload);
  for (const lk of keys) {
    queuePendingCombatSync(lk, {
      channelId,
      linkedPartyCode: session.linkedPartyCode,
      linkedPartyName: session.linkedPartyName,
      soloCharId: session.soloCharId,
      ended: Boolean(opts?.ended),
      sessionJson,
    });
  }
}

function saveChannelCombatSession(
  channelId: string,
  session: CorpsCombatSession,
  extraLinkKey?: string,
  historyOpts?: { label?: string; sheetMutations?: CombatSheetMutationUndo[]; skipHistory?: boolean }
): void {
  hydrateCombatStoreOnce();
  if (!historyOpts?.skipHistory) {
    const prev = combatSessions.get(channelId) ?? null;
    if (prev) {
      const latestLog = session.log?.[0];
      const fallbackLabel = latestLog ? `${latestLog.actorName}: ${latestLog.text}` : 'Combat step';
      pushCombatUndoSnapshot(
        channelId,
        prev,
        historyOpts?.label || fallbackLabel,
        historyOpts?.sheetMutations || []
      );
    }
  }
  const stamped: CorpsCombatSession = { ...session, updatedAtMs: Date.now() };
  combatSessions.set(channelId, stamped);
  persistCombatStore();
  broadcastCombatSync(channelId, stamped, { extraLinkKey });
}

function clearChannelCombatSession(
  channelId: string,
  sessionSnapshot: CorpsCombatSession,
  extraLinkKey?: string
): void {
  hydrateCombatStoreOnce();
  pushCombatUndoSnapshot(channelId, sessionSnapshot, 'End Combat', []);
  combatSessions.delete(channelId);
  persistCombatStore();
  broadcastCombatSync(channelId, sessionSnapshot, { extraLinkKey, ended: true });
}

function applySheetRollbacks(
  mutations: CombatSheetMutationUndo[],
  direction: 'undo' | 'redo'
): string[] {
  if (!mutations || mutations.length === 0) return [];
  const ordered = direction === 'undo' ? [...mutations].reverse() : mutations;
  const affectedNames: string[] = [];
  for (const m of ordered) {
    const targetJson = direction === 'undo' ? m.prevStateJson : m.nextStateJson;
    const targetEmbed = direction === 'undo' ? m.prevEmbed : m.nextEmbed;
    const targetText = direction === 'undo' ? m.prevDiscordText : m.nextDiscordText;
    try {
      const parsed = JSON.parse(targetJson) as CorpsBotState;
      recordCorpsOverlayMutation({
        discordUserId: m.discordUserId,
        linkKey: m.linkKey,
        charId: m.charId,
        charName: m.charName,
        summary: direction === 'undo' ? `Undid combat damage on ${m.charName}` : `Redid combat damage on ${m.charName}`,
        nextState: parsed,
        nextEmbed: targetEmbed,
        nextDiscordText: targetText,
      });
      if (m.linkKey) {
        void persistCorpsMutationToFirestoreAdmin({
          linkKey: m.linkKey,
          charId: m.charId,
          corpsStateJson: targetJson,
          embed: targetEmbed,
          discordText: targetText,
        });
      }
      if (!affectedNames.includes(m.charName)) affectedNames.push(m.charName);
    } catch {
      // ignore invalid snapshot
    }
  }
  return affectedNames;
}

export function executeDiscordCombatUndo(opts: {
  channelId: string;
  discordUserId: string;
  linkKey?: string;
}): DiscordCombatReply {
  const { channelId, discordUserId, linkKey } = opts;
  hydrateCombatStoreOnce();
  const stack = undoStacks.get(channelId);
  if (!stack || stack.length === 0) {
    return {
      ephemeral: true,
      content: 'Nothing to undo in this channel yet.',
    };
  }
  const entry = stack.pop()!;
  undoStacks.set(channelId, stack);

  const curSession = combatSessions.get(channelId) ?? null;
  const rStack = redoStacks.get(channelId) || [];
  rStack.push({
    prevSession: cloneSession(curSession),
    label: entry.label,
    sheetMutations: entry.sheetMutations,
    createdAt: Date.now(),
  });
  if (rStack.length > MAX_UNDO_HISTORY) {
    rStack.splice(0, rStack.length - MAX_UNDO_HISTORY);
  }
  redoStacks.set(channelId, rStack);

  const revertedChars = applySheetRollbacks(entry.sheetMutations, 'undo');

  if (entry.prevSession) {
    const restored: CorpsCombatSession = {
      ...entry.prevSession,
      active: true,
      updatedAtMs: Date.now(),
    };
    combatSessions.set(channelId, restored);
    persistCombatStore();
    broadcastCombatSync(channelId, restored, { extraLinkKey: linkKey });

    const lines = [
      `Reverted: **${entry.label}**`,
      ...(revertedChars.length > 0
        ? [`📄 Reverted online sheet damage for: **${revertedChars.join(', ')}**`]
        : []),
      `*(Undo left: ${stack.length} · Redo available: ${rStack.length} via \`/combat redo\`)*`,
    ];
    return formatCompactActionReply(restored, discordUserId, '↩️ Combat Undone', lines, 0xd97706);
  }

  combatSessions.delete(channelId);
  persistCombatStore();
  if (curSession) {
    broadcastCombatSync(channelId, curSession, { extraLinkKey: linkKey, ended: true });
  }
  return {
    embeds: [
      {
        title: '↩️ Combat Undone',
        description: `Reverted: **${entry.label}** (no active combat prior to this step).`,
        color: 0xd97706,
      },
    ],
  };
}

export function executeDiscordCombatRedo(opts: {
  channelId: string;
  discordUserId: string;
  linkKey?: string;
}): DiscordCombatReply {
  const { channelId, discordUserId, linkKey } = opts;
  hydrateCombatStoreOnce();
  const rStack = redoStacks.get(channelId);
  if (!rStack || rStack.length === 0) {
    return {
      ephemeral: true,
      content: 'Nothing to redo in this channel.',
    };
  }
  const entry = rStack.pop()!;
  redoStacks.set(channelId, rStack);

  const curSession = combatSessions.get(channelId) ?? null;
  const uStack = undoStacks.get(channelId) || [];
  uStack.push({
    prevSession: cloneSession(curSession),
    label: entry.label,
    sheetMutations: entry.sheetMutations,
    createdAt: Date.now(),
  });
  if (uStack.length > MAX_UNDO_HISTORY) {
    uStack.splice(0, uStack.length - MAX_UNDO_HISTORY);
  }
  undoStacks.set(channelId, uStack);

  const reappliedChars = applySheetRollbacks(entry.sheetMutations, 'redo');

  if (entry.prevSession) {
    const restored: CorpsCombatSession = {
      ...entry.prevSession,
      updatedAtMs: Date.now(),
    };
    combatSessions.set(channelId, restored);
    persistCombatStore();
    broadcastCombatSync(channelId, restored, { extraLinkKey: linkKey });

    const lines = [
      `Re-applied: **${entry.label}**`,
      ...(reappliedChars.length > 0
        ? [`📄 Re-applied online sheet damage for: **${reappliedChars.join(', ')}**`]
        : []),
      `*(Undo available: ${uStack.length} · Redo left: ${rStack.length})*`,
    ];
    return formatCompactActionReply(restored, discordUserId, '↪️ Combat Redone', lines, 0x10b981);
  }

  combatSessions.delete(channelId);
  persistCombatStore();
  if (curSession) {
    broadcastCombatSync(channelId, curSession, { extraLinkKey: linkKey, ended: true });
  }
  return {
    embeds: [
      {
        title: '↪️ Combat Redone',
        description: `Re-applied: **${entry.label}** (combat ended).`,
        color: 0x10b981,
      },
    ],
  };
}

function makeLogEntry(
  session: Pick<CorpsCombatSession, 'round' | 'currentSegment'>,
  actorName: string,
  text: string,
  gmOnly = false
): CorpsCombatLogEntry {
  return {
    id: `clog_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    round: session.round || 1,
    segment: session.currentSegment || 0,
    timestampMs: Date.now(),
    actorName,
    text,
    gmOnly,
  };
}

interface ParsedEquipItem {
  name?: string;
  readiness?: string;
  equipped?: boolean;
  dropped?: boolean;
  dvSummary?: string;
  initMod?: number;
  initSummary?: string;
  soak?: number;
  bt?: number;
  av?: number;
  damageType?: string;
  sourceCategory?: string;
  notes?: string;
  ammo?: { enabled?: boolean; loaded?: number; capacity?: number };
}

interface ParsedCorpsStateSnippet {
  attrs?: Record<string, number>;
  hitLocs?: Record<
    string,
    { nl?: number; lt?: number; imp?: number; brokenBone?: boolean }
  >;
  exertion?: number;
  exertionUsed?: number;
  bleedingWounds?: Array<{ location?: string; status?: string; hltLost?: number }>;
  equipment?: ParsedEquipItem[];
  recoveryClock?: { elapsedHours?: number };
}

function parseCorpsState(char: SyncedDiscordCharacter): ParsedCorpsStateSnippet | null {
  if (!char.corpsStateJson) return null;
  try {
    return JSON.parse(char.corpsStateJson) as ParsedCorpsStateSnippet;
  } catch {
    return null;
  }
}

function extractCharVitals(char: SyncedDiscordCharacter): {
  agl: number;
  awr: number;
  str: number;
  hlt: number;
  wil: number;
  pwr: number;
  worstImp: number;
  totalNl: number;
  totalLt: number;
  exertion: number;
  activeBleeds: number;
  brokenParts: string[];
  drawnWeapons: string[];
  dodgeSkill: number;
  blockSkill: number;
  martialArtsSkill: number;
  unarmedSkill: number;
  equipItems: ParsedEquipItem[];
} {
  const st = parseCorpsState(char);
  const attrMap = new Map<string, number>();
  let dodgeSkill = 0;
  let blockSkill = 0;
  let martialArtsSkill = 0;
  let unarmedSkill = 0;

  for (const r of char.rollables || []) {
    if (r.kind === 'attr') {
      attrMap.set(r.shortName.toUpperCase(), r.level);
      attrMap.set(r.name.toUpperCase(), r.level);
    } else {
      const lower = r.name.toLowerCase();
      if (lower.includes('dodge') || lower.includes('evasion')) {
        dodgeSkill = Math.max(dodgeSkill, r.level);
      }
      if (lower.includes('block') || lower.includes('parry') || lower.includes('martial') || lower.includes('melee')) {
        blockSkill = Math.max(blockSkill, r.level);
      }
      if (lower.includes('martial')) {
        martialArtsSkill = Math.max(martialArtsSkill, r.level);
      }
      if (lower.includes('unarmed') || lower.includes('brawl') || lower.includes('punch') || lower.includes('kick') || lower.includes('martial')) {
        unarmedSkill = Math.max(unarmedSkill, r.level);
      }
    }
  }
  const getAttr = (k: string, def = 5) => {
    if (st?.attrs && typeof st.attrs[k] === 'number') return st.attrs[k];
    return attrMap.get(k) ?? def;
  };
  let worstImp = 0;
  let totalNl = 0;
  let totalLt = 0;
  const brokenParts: string[] = [];
  if (st?.hitLocs) {
    for (const [loc, v] of Object.entries(st.hitLocs)) {
      if (!v) continue;
      totalNl += Number(v.nl) || 0;
      totalLt += Number(v.lt) || 0;
      worstImp = Math.max(worstImp, Number(v.imp) || 0);
      if (v.brokenBone) brokenParts.push(loc);
    }
  }
  const activeBleeds = (st?.bleedingWounds || []).filter((b) => b.status === 'bleeding').length;
  const drawnWeapons: string[] = [];
  const equipItems = (st?.equipment || []).filter((it) => it && !it.dropped);
  for (const it of equipItems) {
    const isDrawn = it.readiness === 'drawn' || (!it.readiness && it.equipped);
    if (isDrawn && it.dvSummary) {
      const ammoTxt =
        it.ammo?.enabled && typeof it.ammo.capacity === 'number'
          ? ` [${it.ammo.loaded ?? 0}/${it.ammo.capacity}]`
          : '';
      const initTxt = it.initSummary
        ? ` Init ${it.initSummary}`
        : it.initMod
          ? ` Init ${it.initMod > 0 ? `+${it.initMod}` : it.initMod}`
          : '';
      drawnWeapons.push(`${it.name || 'Weapon'} (DV ${it.dvSummary}${initTxt}${ammoTxt})`);
    }
  }

  return {
    str: getAttr('STR', 5),
    agl: getAttr('AGL', 5),
    awr: getAttr('AWR', 5),
    wil: getAttr('WIL', 5),
    hlt: getAttr('HLT', 5),
    pwr: getAttr('PWR', 0),
    worstImp,
    totalNl,
    totalLt,
    exertion: Number(st?.exertionUsed ?? st?.exertion) || 0,
    activeBleeds,
    brokenParts,
    drawnWeapons,
    dodgeSkill,
    blockSkill,
    martialArtsSkill,
    unarmedSkill,
    equipItems,
  };
}

/**
 * Rich Discord embed showing a character's combat & core stats (`/corps stats`).
 */
export function buildDiscordStatsReply(
  char: SyncedDiscordCharacter,
  channelCombat?: CorpsCombatSession | null
): DiscordCombatReply {
  const sys = char.system || 'CORPS';
  const vitals = extractCharVitals(char);
  const apt = (n: number) => Math.max(0, Math.round(n / 4));
  const baseDef = apt(vitals.agl);

  const skills = (char.rollables || [])
    .filter((r) => r.kind === 'skill' || r.kind === 'subskill')
    .sort((a, b) => b.level - a.level)
    .slice(0, 12);

  const combatEntry = channelCombat?.active
    ? channelCombat.combatants.find(
        (c) => c.charId === char.id || c.name.toLowerCase() === char.name.toLowerCase()
      )
    : undefined;

  const fields: Array<{ name: string; value: string; inline?: boolean }> = [];

  if (sys === 'CORPS') {
    fields.push({
      name: 'Attributes (Lv / Apt)',
      value: [
        `STR **${vitals.str}** (${apt(vitals.str)})`,
        `AGL **${vitals.agl}** (${apt(vitals.agl)})`,
        `AWR **${vitals.awr}** (${apt(vitals.awr)})`,
        `WIL **${vitals.wil}** (${apt(vitals.wil)})`,
        `HLT **${vitals.hlt}** (${apt(vitals.hlt)})`,
        ...(vitals.pwr > 0 ? [`PWR **${vitals.pwr}** (${apt(vitals.pwr)})`] : []),
      ].join(' · '),
      inline: false,
    });

    fields.push({
      name: 'Combat Defenses & Move',
      value: `Base Def **${baseDef}** · Dodge **+${baseDef}** · Retreat **${vitals.agl}** · Run **${Math.max(1, vitals.agl)} m/s**`,
      inline: true,
    });

    const traumaParts = [
      `NL **${vitals.totalNl}** · LT **${vitals.totalLt}** · Worst Imp **${vitals.worstImp}**`,
      `Exertion **${vitals.exertion}**`,
    ];
    if (vitals.activeBleeds > 0) traumaParts.push(`🩸 **${vitals.activeBleeds} active bleed(s)**`);
    if (vitals.brokenParts.length > 0) {
      traumaParts.push(`🦴 Broken: ${vitals.brokenParts.join(', ')}`);
    }
    fields.push({
      name: 'Vitals & Trauma',
      value: traumaParts.join('\n'),
      inline: true,
    });

    if (vitals.drawnWeapons.length > 0) {
      fields.push({
        name: 'Drawn Weapons',
        value: vitals.drawnWeapons.slice(0, 5).join('\n'),
        inline: false,
      });
    }
  } else {
    const attrs = (char.rollables || []).filter((r) => r.kind === 'attr');
    if (attrs.length > 0) {
      fields.push({
        name: `${sys} Attributes`,
        value: attrs.map((a) => `${a.shortName} **${a.level}**`).join(' · '),
        inline: false,
      });
    }
  }

  if (skills.length > 0) {
    fields.push({
      name: 'Top Skills',
      value: skills.map((s) => `${s.name} **${s.level}**`).join(' · '),
      inline: false,
    });
  }

  if (combatEntry) {
    const defs = computeCombatantDefenses(combatEntry);
    const conds = (combatEntry.conditions || []).map((c) => c.label).join(', ');
    fields.push({
      name: `⚔️ Active Combat (Sec ${channelCombat?.round} · Seg ${channelCombat?.currentSegment})`,
      value: [
        `Init **${combatEntry.initiative}** (Next Seg **${combatEntry.nextActionSegment ?? 'Done'}**) · Skill: **${combatEntry.openingSkillName || 'Unset'} (${combatEntry.openingSkillLevel})**`,
        `Def: **${defs.summary}** (Mod Def **${defs.modifiedDef}**)`,
        `Actions: **${combatEntry.actionsTakenThisTurn}** · Ki: **${combatEntry.gatheringKiSegments}** · Aim: **${combatEntry.aimSeconds}s** · Stance: **${CORPS_STANCE_META[combatEntry.stance].label}**`,
        ...(conds ? [`Conditions: **${conds}**`] : []),
      ].join('\n'),
      inline: false,
    });
  }

  return {
    embeds: [
      {
        title: `📊 ${char.name} [${sys}] — Stats`,
        description: char.concept ? char.concept.slice(0, 220) : undefined,
        color: sys === 'CORPS' ? 0x0284c7 : 0xf59e0b,
        fields,
        footer: {
          text: '/corps init · /combat single · /combat combo · /combat undo',
        },
      },
    ],
  };
}

function findMatchingSkill(
  char: SyncedDiscordCharacter,
  query: string
): { name: string; level: number } | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  if (/^\d+$/.test(q)) {
    return { name: `Custom (${q})`, level: Math.max(0, Math.min(30, parseInt(q, 10))) };
  }
  const list = char.rollables || [];
  const exact = list.find(
    (r) =>
      r.name.toLowerCase() === q ||
      r.shortName.toLowerCase() === q ||
      r.aliases.some((a) => a.toLowerCase() === q)
  );
  if (exact) return { name: exact.name, level: exact.level };
  const partial = list.find(
    (r) =>
      r.name.toLowerCase().includes(q) ||
      r.shortName.toLowerCase().includes(q) ||
      r.aliases.some((a) => a.toLowerCase().includes(q))
  );
  if (partial) return { name: partial.name, level: partial.level };
  return null;
}

// ── COMPACT EMBED & STATUS BAR FORMATTERS ───────────────────────────────────

function buildCompactTurnStatusBar(
  session: CorpsCombatSession,
  viewerDiscordId: string
): string {
  const isGm = Boolean(session.gmUid && session.gmUid === viewerDiscordId);
  const filtered = filterCombatSessionForViewer(session, viewerDiscordId, isGm);
  if (filtered.hiddenEntirely) {
    return `🔒 GM Private · ⏱️ ${formatCombatClock(session.elapsedSeconds)}`;
  }
  const vis: CorpsCombatSession = {
    ...session,
    combatants: filtered.visibleCombatants,
  };
  const partyTag = session.linkedPartyName
    ? ` · 🛡️ ${session.linkedPartyName}`
    : session.scope === 'solo'
      ? ' · ⚔️ Solo'
      : '';
  if (vis.phase === 'awaiting_skills' || vis.phase === 'setup') {
    const sorted = sortCorpsCombatants(vis.combatants);
    const fastest = sorted[0];
    return `Sec ${vis.round} · Setup (${sorted.length} joined)${fastest ? ` · ⚡ Fastest: ${fastest.name} (${fastest.initiative})` : ''}${partyTag} · Run /combat go`;
  }
  const active = getActiveSegmentActors(vis);
  if (active.length > 0) {
    return `Sec ${vis.round} · Seg ${vis.currentSegment} · ⏱️ ${formatCombatClock(vis.elapsedSeconds)}${partyTag} · ▶ Acts now: ${active.map((a) => a.name).join(', ')}`;
  }
  const nextOccupied = vis.combatants.reduce((best, c) => {
    if (
      c.status !== 'dead' &&
      c.status !== 'unconscious' &&
      c.status !== 'fled' &&
      c.nextActionSegment !== null &&
      c.nextActionSegment < vis.currentSegment
    ) {
      return Math.max(best, c.nextActionSegment);
    }
    return best;
  }, -1);
  if (nextOccupied >= 0) {
    const nextActors = vis.combatants.filter((c) => c.nextActionSegment === nextOccupied);
    return `Sec ${vis.round} · Seg ${vis.currentSegment} · ⏱️ ${formatCombatClock(vis.elapsedSeconds)}${partyTag} · Next: ${nextActors.map((a) => a.name).join(', ')} (Seg ${nextOccupied})`;
  }
  return `Sec ${vis.round} · End of second · ⏱️ ${formatCombatClock(vis.elapsedSeconds)}${partyTag} · Run /combat next`;
}

/**
 * Compact 1-message action reply (NO giant initiative wall, NO Recent Combat Log spam).
 */
function formatCompactActionReply(
  session: CorpsCombatSession,
  viewerDiscordId: string,
  title: string,
  bodyLines: string[],
  color = 0x0284c7
): DiscordCombatReply {
  const statusBar = buildCompactTurnStatusBar(session, viewerDiscordId);
  return {
    embeds: [
      {
        title: title.slice(0, 250),
        description: bodyLines.filter(Boolean).join('\n').slice(0, 3900),
        color,
        footer: { text: statusBar.slice(0, 200) },
      },
    ],
  };
}

/**
 * Compact Initiative Board — ONLY used on `start`, `go`, and `status` (never spams Recent Combat Log).
 */
function formatCombatBoardEmbed(
  session: CorpsCombatSession,
  viewerDiscordId: string,
  headline?: string
): DiscordCombatReply {
  const isGm = Boolean(session.gmUid && session.gmUid === viewerDiscordId);
  const filtered = filterCombatSessionForViewer(session, viewerDiscordId, isGm);

  if (filtered.hiddenEntirely) {
    return {
      embeds: [
        {
          title: '🔒 GM Private Encounter Active',
          description:
            'Combat details and initiative order are hidden until the GM reveals them (`/corps combat private mode:off`).',
          color: 0x64748b,
          footer: { text: `Elapsed: ${formatCombatClock(session.elapsedSeconds)}` },
        },
      ],
    };
  }

  const visibleSession: CorpsCombatSession = {
    ...session,
    combatants: filtered.visibleCombatants,
    log: filtered.visibleLog,
  };
  const sorted = sortCorpsCombatants(visibleSession.combatants);
  const activeActors =
    visibleSession.phase === 'in_progress'
      ? getActiveSegmentActors(visibleSession)
      : [];

  const headerLines: string[] = [];
  if (headline) headerLines.push(headline);
  if (visibleSession.phase === 'awaiting_skills' || visibleSession.phase === 'setup') {
    headerLines.push(
      'Use `/corps init skill:<Skill>` to lock your opening skill, then `/combat go` to start Second 1.'
    );
  } else if (activeActors.length > 0) {
    headerLines.push(
      `🎯 **ACTS NOW (Seg ${visibleSession.currentSegment}):** ${activeActors
        .map((a) => `**${a.name}** (${a.openingSkillName || 'Action'})`)
        .join(', ')}`
    );
  } else {
    headerLines.push(
      `⏱️ Run \`/combat next\` to step to the next active segment or Second ${visibleSession.round + 1}.`
    );
  }

  const rosterLines = sorted.map((c, idx) => {
    const isNow =
      visibleSession.phase === 'in_progress' && activeActors.some((a) => a.id === c.id);
    const defs = computeCombatantDefenses(c);
    const tags: string[] = [];
    if (idx === 0 && visibleSession.phase === 'awaiting_skills') tags.push('🥇');
    if (isNow) tags.push('▶ NOW');
    if (c.hiddenFromPlayers && isGm) tags.push('👁️ HIDDEN');
    if (c.status !== 'active') tags.push(`⚠️ ${c.status.toUpperCase()}`);
    if (c.freeCarryOverBlock) tags.push('🛡️ Free Blk');
    if (c.holdingAction) tags.push('✋ Hold');
    if (c.gatheringKiSegments > 0) tags.push(`🔥 Ki+${c.gatheringKiSegments}`);
    if (c.aimSeconds > 0) tags.push(`🎯 Aim ${c.aimSeconds}s`);
    if (c.defenseMode !== 'none') tags.push(`🛡️ ${c.defenseMode.replace('_', ' ')}`);
    if (c.weaponDefense !== 'none') {
      tags.push(
        c.weaponDefense === 'called_block' && c.calledBlockLocation
          ? `⚔️ C.Blk(${c.calledBlockLocation})`
          : `⚔️ ${c.weaponDefense.replace('_', ' ')}`
      );
    }
    if (c.actionsTakenThisTurn > 0) {
      const mPen = computeMultiActionDiffPenalty(c.actionsTakenThisTurn);
      tags.push(`Act×${c.actionsTakenThisTurn}${mPen > 0 ? `(+${mPen}D)` : ''}`);
    }
    if (c.stance !== 'standing') tags.push(CORPS_STANCE_META[c.stance].label);
    const wnd =
      c.nl > 0 || c.lt > 0 || c.imp > 0 ? ` · NL:${c.nl} LT:${c.lt} Imp:${c.imp}` : '';
    const nextSegTxt = c.nextActionSegment === null ? 'Done' : String(c.nextActionSegment);
    return `${isNow ? '**▶ ' : ''}${idx + 1}. ${c.name}${isNow ? '**' : ''} — Init **${c.initiative}** (Seg **${nextSegTxt}**) · Def **${defs.modifiedDef}**${wnd}${tags.length > 0 ? ` · ${tags.join(' · ')}` : ''}`;
  });

  const linkTag = session.linkedPartyName
    ? ` · 🛡️ ${session.linkedPartyName}`
    : session.scope === 'solo'
      ? ' · ⚔️ Solo'
      : '';

  return {
    embeds: [
      {
        title: `⚔️ Combat · Sec ${visibleSession.round} · Seg ${visibleSession.currentSegment}/${visibleSession.maxSegment} · ⏱️ ${formatCombatClock(visibleSession.elapsedSeconds)}${linkTag}${visibleSession.gmPrivateMode && isGm ? ' [PRIVATE]' : ''}`,
        description: [
          ...headerLines,
          '',
          rosterLines.length > 0
            ? rosterLines.join('\n').slice(0, 2600)
            : '_No combatants yet — players run `/corps init` or GM runs `/combat add`._',
        ].join('\n'),
        color: visibleSession.phase === 'awaiting_skills' ? 0xd97706 : 0xdc2626,
        footer: {
          text: '/combat single | combo | defense | next | undo | redo | log | end',
        },
      },
    ],
  };
}

function findMyCombatant(
  session: CorpsCombatSession,
  discordUserId: string,
  char?: SyncedDiscordCharacter | null,
  explicitName?: string | null
): CorpsCombatantState | undefined {
  if (explicitName && explicitName.trim()) {
    const q = explicitName.trim().toLowerCase();
    const byExact = session.combatants.find((c) => c.name.toLowerCase() === q);
    if (byExact) return byExact;
    const byPartial = session.combatants.find((c) => c.name.toLowerCase().includes(q));
    if (byPartial) return byPartial;
  }
  if (char) {
    const byChar = session.combatants.find(
      (c) => c.charId === char.id || c.name.toLowerCase() === char.name.toLowerCase()
    );
    if (byChar) return byChar;
  }
  const activeActors = getActiveSegmentActors(session);
  const activeByOwner = activeActors.find((c) => c.ownerUid === discordUserId);
  if (activeByOwner) return activeByOwner;
  const byOwner = session.combatants.find((c) => c.ownerUid === discordUserId);
  if (byOwner) return byOwner;
  return activeActors[0] ?? session.combatants[0];
}

/**
 * Enforce CORPS segment turn order so characters cannot act outside their eligible segment.
 * Returns an ephemeral blocking reply if it is not the combatant's turn, or null if allowed.
 */
function checkCombatantTurnEligibility(
  session: CorpsCombatSession,
  actor: CorpsCombatantState,
  opts?: { allowHeldInterrupt?: boolean; allowFreeCarryOverBlock?: boolean }
): DiscordCombatReply | null {
  if (session.phase === 'awaiting_skills' || session.phase === 'setup') {
    return {
      ephemeral: true,
      content:
        '⏳ Combat hasn\'t started Second 1 yet — run `/combat go` once everyone has locked their skill with `/corps init`.',
    };
  }
  if (opts?.allowFreeCarryOverBlock && actor.freeCarryOverBlock) {
    return null;
  }
  const curSeg = session.currentSegment;
  const activeActors = getActiveSegmentActors(session);
  if (actor.nextActionSegment === null) {
    const hint =
      activeActors.length > 0
        ? ` Currently **Seg ${curSeg}** (**${activeActors.map((a) => a.name).join(', ')}**).`
        : ' Run `/combat next` to advance to the next second.';
    return {
      ephemeral: true,
      content: `⏳ **Not ${actor.name}'s turn!** **${actor.name}** has no segments left in **Second ${session.round}**.${hint}`,
    };
  }
  if (actor.nextActionSegment === curSeg) {
    return null;
  }
  if (opts?.allowHeldInterrupt && actor.holdingAction && curSeg < actor.nextActionSegment) {
    return null;
  }
  if (activeActors.length > 0) {
    return {
      ephemeral: true,
      content: `⏳ **Not ${actor.name}'s turn!** It is **Segment ${curSeg}** (**${activeActors.map((a) => a.name).join(', ')}** acts now). **${actor.name}** acts next on **Segment ${actor.nextActionSegment}**.`,
    };
  }
  const nextOccupied = session.combatants.reduce((best, c) => {
    if (
      c.status !== 'dead' &&
      c.status !== 'unconscious' &&
      c.status !== 'fled' &&
      c.nextActionSegment !== null &&
      c.nextActionSegment < curSeg
    ) {
      return Math.max(best, c.nextActionSegment);
    }
    return best;
  }, -1);
  if (nextOccupied >= 0) {
    const nextNames = session.combatants
      .filter((c) => c.nextActionSegment === nextOccupied)
      .map((c) => c.name)
      .join(', ');
    return {
      ephemeral: true,
      content: `⏳ **Not ${actor.name}'s turn!** **Segment ${curSeg}** has no actors left — run \`/combat next\` to advance to **Segment ${nextOccupied}** (${nextNames}). **${actor.name}** acts next on **Segment ${actor.nextActionSegment}**.`,
    };
  }
  return {
    ephemeral: true,
    content: `⏳ **Not ${actor.name}'s turn!** **Segment ${curSeg}** has finished — run \`/combat next\` to begin **Second ${session.round + 1}**.`,
  };
}

/**
 * When nobody else remains on the current segment, automatically step down to the next
 * occupied segment within the SAME second (flushing simultaneous-segment deferred trauma).
 * Does NOT auto-wrap into a new second so players/GM control Second boundaries with /combat next.
 */
function autoAdvanceEmptySegmentWithinRound(session: CorpsCombatSession): CorpsCombatSession {
  if (session.phase !== 'in_progress') return session;
  if (getActiveSegmentActors(session).length > 0) return session;
  const hasLaterSegInSameSecond = session.combatants.some(
    (c) =>
      c.status !== 'dead' &&
      c.status !== 'unconscious' &&
      c.status !== 'fled' &&
      c.nextActionSegment !== null &&
      c.nextActionSegment < session.currentSegment
  );
  if (!hasLaterSegInSameSecond) return session;
  const adv = advanceCorpsSegmentOrRound(session, { jumpToNextActiveSegment: true });
  return adv.wrappedNewSecond ? session : adv.session;
}

function makeFreshChannelSession(
  channelId: string,
  gmUid: string,
  opts?: {
    isPrivate?: boolean;
    isSolo?: boolean;
    linkedPartyCode?: string;
    linkedPartyName?: string;
    soloCharId?: string;
    combatants?: CorpsCombatantState[];
    logText?: string;
  }
): CorpsCombatSession {
  const isPrivate = Boolean(opts?.isPrivate);
  const isSolo = Boolean(opts?.isSolo);
  const combatants = opts?.combatants || [];
  const maxSeg = combatants.reduce((mx, c) => Math.max(mx, c.initiative), 0);
  return {
    id: opts?.linkedPartyCode ? `party_${opts.linkedPartyCode}` : `discord_${channelId}`,
    partyId: opts?.linkedPartyCode || channelId,
    active: true,
    phase: 'awaiting_skills',
    scope: isSolo ? 'solo' : 'all_party',
    includedCharIds: isSolo ? combatants.map((c) => c.charId || c.id) : [],
    gmPrivateMode: isPrivate,
    hideEntireCombatFromPlayers: isPrivate,
    gmUid,
    round: 1,
    currentSegment: maxSeg,
    maxSegment: maxSeg,
    turnIndex: 0,
    elapsedSeconds: 0,
    syncClock: true,
    announceInChat: true,
    combatants,
    linkedPartyCode: opts?.linkedPartyCode,
    linkedPartyName: opts?.linkedPartyName,
    soloCharId: opts?.soloCharId,
    log: [
      makeLogEntry(
        { round: 1, currentSegment: maxSeg },
        'Combat',
        opts?.logText || 'Combat started — choose opening skills.',
        isPrivate
      ),
    ],
    updatedByUid: gmUid,
    updatedByName: 'Discord',
    updatedAtMs: Date.now(),
  };
}

// ── INIT COMMAND ────────────────────────────────────────────────────────────

export function executeDiscordInitCommand(opts: {
  channelId: string;
  discordUserId: string;
  linkKey?: string;
  char: SyncedDiscordCharacter | null;
  args: string;
}): DiscordCombatReply {
  const { channelId, discordUserId, linkKey, char, args } = opts;
  let session = getChannelCombatSession(channelId);
  const trimmed = args.trim();

  if (!trimmed) {
    if (!session || !session.active) {
      return {
        content:
          'No active combat in this channel. Start one with `/corps combat start`, then pick your skill with `/corps init`!',
      };
    }
    return formatCombatBoardEmbed(session, discordUserId);
  }

  if (!char) {
    return {
      content:
        'Select a character first (`/corps select`) or pass `character:` on `/corps init` so I can calculate your CORPS Initiative.',
    };
  }

  if (!session || !session.active) {
    session = makeFreshChannelSession(channelId, discordUserId, {
      logText: 'Combat started — players choosing opening skills.',
    });
  }

  const lower = trimmed.toLowerCase();
  const wpnMatch = /\bwpn\s*([+-]?\d+)\b/i.exec(trimmed);
  const weaponInitMod = wpnMatch ? parseInt(wpnMatch[1], 10) : 0;
  const readying = /\b(?:unready|readying|draw)\b/i.test(lower);
  const heldBonus = /\bheld\b/i.test(lower);
  let arc: CorpsCombatArc = 'front';
  if (/\brear\b/i.test(lower)) arc = 'rear';
  else if (/\bside\b|\bflank\b/i.test(lower)) arc = 'side';

  const skillQuery = trimmed
    .replace(/\bwpn\s*[+-]?\d+\b/gi, '')
    .replace(/\b(?:ready|unready|readying|draw|held|front|side|flank|rear)\b/gi, '')
    .replace(/^["']|["']$/g, '')
    .trim();

  const vitals = extractCharVitals(char);
  const matched = findMatchingSkill(char, skillQuery);
  const openingSkillName = matched?.name || skillQuery || 'Unarmed / Default';
  const openingSkillLevel = matched?.level ?? Math.max(1, Math.round(vitals.agl / 2));

  const initVal = computeCorpsInitiative({
    openingSkillLevel,
    weaponInitMod,
    impairmentPenalty: vitals.worstImp,
    readying,
    heldBonus,
    arc,
    miscInitMod: 0,
  });

  const existingIdx = session.combatants.findIndex(
    (c) => c.charId === char.id || c.name.toLowerCase() === char.name.toLowerCase()
  );

  const baseDef = Math.max(0, Math.round(vitals.agl / 4));
  let updatedCombatants: CorpsCombatantState[];
  if (existingIdx >= 0) {
    updatedCombatants = session.combatants.map((c, idx) =>
      idx === existingIdx
        ? {
            ...c,
            ownerUid: discordUserId,
            discordLinkKey: linkKey || c.discordLinkKey,
            aglAttr: vitals.agl,
            strAttr: vitals.str,
            wilAttr: vitals.wil,
            baseDefense: baseDef,
            dodgeSkill: vitals.dodgeSkill,
            blockSkill: Math.max(vitals.blockSkill, openingSkillLevel),
            openingSkillName,
            openingSkillLevel,
            skillDeclared: true,
            weaponInitMod,
            readying,
            heldBonus,
            arc,
            impairmentPenalty: vitals.worstImp,
            nl: vitals.totalNl,
            lt: vitals.totalLt,
            imp: vitals.worstImp,
            segmentStartImp: vitals.worstImp,
            initiative: initVal,
            nextActionSegment: initVal,
          }
        : c
    );
  } else {
    const entry = createDefaultCombatant({
      id: `pc_${char.id}`,
      name: char.name,
      role: 'pc',
      ownerUid: discordUserId,
      discordLinkKey: linkKey,
      charId: char.id,
      aglAttr: vitals.agl,
      strAttr: vitals.str,
      wilAttr: vitals.wil,
      baseDefense: baseDef,
      dodgeSkill: vitals.dodgeSkill,
      blockSkill: Math.max(vitals.blockSkill, openingSkillLevel),
      openingSkillName,
      openingSkillLevel,
      skillDeclared: true,
      weaponInitMod,
      readying,
      heldBonus,
      arc,
      impairmentPenalty: vitals.worstImp,
      nl: vitals.totalNl,
      lt: vitals.totalLt,
      imp: vitals.worstImp,
      bleeding: vitals.activeBleeds > 0,
    });
    updatedCombatants = [...session.combatants, entry];
  }

  const sorted = sortCorpsCombatants(updatedCombatants);
  const maxSeg = sorted.reduce((mx, c) => Math.max(mx, c.initiative), 0);
  const nextSession: CorpsCombatSession = {
    ...session,
    combatants: sorted,
    maxSegment: Math.max(session.maxSegment, maxSeg),
    currentSegment: session.phase === 'in_progress' ? session.currentSegment : maxSeg,
    log: [
      makeLogEntry(
        session,
        char.name,
        `Chose ${openingSkillName} (Lv ${openingSkillLevel}) → Initiative ${initVal}`
      ),
      ...(session.log || []),
    ].slice(0, 60),
  };
  saveChannelCombatSession(channelId, nextSession, linkKey);

  const fastest = sorted[0];
  const isFastest = fastest && fastest.name === char.name;
  return formatCompactActionReply(
    nextSession,
    discordUserId,
    isFastest
      ? `⚡ ${char.name} — Init ${initVal} (Fastest!)`
      : `✅ ${char.name} — Init ${initVal}`,
    [
      `**${openingSkillName}** (Lv ${openingSkillLevel})${weaponInitMod ? ` · Wpn ${weaponInitMod > 0 ? `+${weaponInitMod}` : weaponInitMod}` : ''}${readying ? ' · Unready (−2)' : ''}${heldBonus ? ' · Held (+2)' : ''}${vitals.worstImp > 0 ? ` · Imp −${vitals.worstImp}` : ''} → **Init ${initVal}** (Def **${baseDef}**)`,
    ],
    isFastest ? 0xd97706 : 0x0284c7
  );
}

// ── START COMBAT (WITH PARTY VS SOLO LINKING) ───────────────────────────────

function createCombatSessionFromChoice(opts: {
  channelId: string;
  discordUserId: string;
  linkKey?: string;
  char: SyncedDiscordCharacter | null;
  scope: 'party' | 'solo' | 'private' | 'channel';
  party?: DiscordPartyContextEntry;
}): DiscordCombatReply {
  const { channelId, discordUserId, linkKey, char, scope, party } = opts;
  const isPrivate = scope === 'private';
  const isSolo = scope === 'solo';
  const combatants: CorpsCombatantState[] = [];
  if (isSolo && char) {
    const vitals = extractCharVitals(char);
    combatants.push(
      createDefaultCombatant({
        id: `pc_${char.id}`,
        name: char.name,
        role: 'pc',
        ownerUid: discordUserId,
        discordLinkKey: linkKey,
        charId: char.id,
        aglAttr: vitals.agl,
        strAttr: vitals.str,
        wilAttr: vitals.wil,
        baseDefense: Math.max(0, Math.round(vitals.agl / 4)),
        dodgeSkill: vitals.dodgeSkill,
        blockSkill: vitals.blockSkill,
        impairmentPenalty: vitals.worstImp,
        nl: vitals.totalNl,
        lt: vitals.totalLt,
        imp: vitals.worstImp,
      })
    );
  }
  const fresh = makeFreshChannelSession(channelId, discordUserId, {
    isPrivate,
    isSolo,
    linkedPartyCode: scope === 'party' ? party?.partyCode : undefined,
    linkedPartyName: scope === 'party' ? party?.partyName : undefined,
    soloCharId: isSolo && char ? char.id : undefined,
    combatants,
    logText: isPrivate
      ? 'Private combat encounter started.'
      : scope === 'party' && party
        ? `Combat started (linked to party ${party.partyName}).`
        : isSolo
          ? 'Solo combat started.'
          : 'Combat started — choose opening skills.',
  });
  clearCombatHistory(channelId);
  saveChannelCombatSession(channelId, fresh, linkKey, { skipHistory: true });

  const headline = isPrivate
    ? '🔒 **GM Private Combat started!** Add NPCs with `/corps combat add` or reveal with `/corps combat private mode:off`.'
    : scope === 'party' && party
      ? `🛡️ **Combat started & linked to party "${party.partyName}"!** Players run \`/corps init\`, then \`/corps combat go\`.`
      : isSolo
        ? `⚔️ **Solo Combat started${char ? ` for ${char.name}` : ''} (synced to sheet)!** Lock your skill with \`/corps init\`, then \`/corps combat go\`.`
        : '⚔️ **Combat started!** Choose your opening skill with `/corps init`, then run `/corps combat go`.';

  return formatCombatBoardEmbed(fresh, discordUserId, headline);
}

export function executeDiscordCombatStart(opts: {
  channelId: string;
  discordUserId: string;
  linkKey?: string;
  char: SyncedDiscordCharacter | null;
  scope?: string | null;
  partyCode?: string | null;
  isPrivate?: boolean;
}): DiscordCombatReply {
  const { channelId, discordUserId, linkKey, char, isPrivate } = opts;
  const rawScope = (opts.scope || '').trim().toLowerCase();
  const explicitPartyCode = (opts.partyCode || '').trim().toUpperCase();
  const parties = linkKey ? getDiscordPartyContextForLinkKey(linkKey) : [];

  if (isPrivate || rawScope === 'private') {
    return createCombatSessionFromChoice({
      channelId,
      discordUserId,
      linkKey,
      char,
      scope: 'private',
    });
  }

  if (rawScope === 'solo') {
    return createCombatSessionFromChoice({
      channelId,
      discordUserId,
      linkKey,
      char,
      scope: 'solo',
    });
  }

  if (explicitPartyCode || rawScope === 'party') {
    const matched = explicitPartyCode
      ? parties.find((p) => p.partyCode.toUpperCase() === explicitPartyCode) || {
          partyCode: explicitPartyCode,
          partyName: explicitPartyCode,
          charIds: [],
        }
      : (char ? parties.find((p) => p.charIds.includes(char.id)) : undefined) || parties[0];
    if (matched) {
      return createCombatSessionFromChoice({
        channelId,
        discordUserId,
        linkKey,
        char,
        scope: 'party',
        party: matched,
      });
    }
  }

  // If no explicit scope was given and user belongs to 1+ Campaign Parties, ask with Discord buttons!
  if (!rawScope && parties.length > 0) {
    pruneInteractiveDrafts();
    const promptId = crypto.randomBytes(5).toString('hex');
    const orderedParties = char
      ? [
          ...parties.filter((p) => p.charIds.includes(char.id)),
          ...parties.filter((p) => !p.charIds.includes(char.id)),
        ].slice(0, 3)
      : parties.slice(0, 3);

    startPrompts.set(promptId, {
      id: promptId,
      channelId,
      ownerDiscordId: discordUserId,
      linkKey,
      char,
      parties: orderedParties,
      createdAt: Date.now(),
      resolved: false,
    });

    const buttons: Array<Record<string, unknown>> = orderedParties.map((p) => ({
      type: 2,
      style: 1, // Primary Blurple
      custom_id: `corps_cbt_scope:${promptId}:party:${p.partyCode}`,
      label: `🛡️ Party: ${p.partyName}`.slice(0, 80),
    }));
    buttons.push({
      type: 2,
      style: 3, // Success Green
      custom_id: `corps_cbt_scope:${promptId}:solo`,
      label: '⚔️ Solo (Sheet)',
    });
    buttons.push({
      type: 2,
      style: 2, // Secondary Grey
      custom_id: `corps_cbt_scope:${promptId}:private`,
      label: '🔒 GM Private',
    });

    return {
      ephemeral: true,
      content: 'Choose where to link this combat encounter so the online app stays synced:',
      components: [{ type: 1, components: buttons.slice(0, 5) }],
    };
  }

  return createCombatSessionFromChoice({
    channelId,
    discordUserId,
    linkKey,
    char,
    scope: char ? 'solo' : 'channel',
  });
}

// ── ATTACK & MULTI-ACTION / COMBO PARSING & RESOLUTION ──────────────────────

interface ParsedCombatStep {
  kind:
    | 'attack'
    | 'ki'
    | 'dodge'
    | 'martial_dodge'
    | 'retreat'
    | 'block'
    | 'called_block'
    | 'parry'
    | 'hold'
    | 'aim'
    | 'stance'
    | 'end_turn'
    | 'generic';
  raw: string;
  label: string;
  count: number;
  detail?: string;
}

function parseCombatActionSequence(
  rawActions: string,
  explicitCombo = false,
  explicitEndTurn = false
): { combination: boolean; endTurn: boolean; steps: ParsedCombatStep[] } {
  const parts = rawActions
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  let combination = explicitCombo;
  let endTurn = explicitEndTurn;
  const steps: ParsedCombatStep[] = [];

  for (const part of parts) {
    const lower = part.toLowerCase();
    if (/^(?:combo|combination)$/.test(lower)) {
      combination = true;
      continue;
    }
    if (/^(?:end(?:\s+turn)?|pass|done|finish(?:\s+turn)?)$/.test(lower)) {
      endTurn = true;
      continue;
    }
    // Check leading "combo <action>"
    let working = part;
    if (/^(?:combo|combination)\s+/.test(lower)) {
      combination = true;
      working = part.replace(/^(?:combo|combination)\s+/i, '').trim();
    }
    const wLower = working.toLowerCase();

    // Gather Ki xN / Ki 3 / Gather Ki
    const kiMatch = /^(?:gather\s*ki|ki)(?:\s*[x×*]?\s*(\d+))?$/i.exec(working);
    if (kiMatch) {
      const count = kiMatch[1] ? Math.max(1, Math.min(12, parseInt(kiMatch[1], 10))) : 1;
      steps.push({ kind: 'ki', raw: working, label: `Gather Ki${count > 1 ? ` ×${count}` : ''}`, count });
      continue;
    }

    // Called Block <Location>
    const cbMatch = /^called\s*block(?:\s+(.+))?$/i.exec(working);
    if (cbMatch) {
      const loc = (cbMatch[1] || 'torso').trim();
      steps.push({ kind: 'called_block', raw: working, label: `Called Block (${loc})`, count: 1, detail: loc });
      continue;
    }

    if (/^martial\s*dodge$/i.test(wLower)) {
      steps.push({ kind: 'martial_dodge', raw: working, label: 'Martial Dodge', count: 1 });
      continue;
    }
    if (/^dodge$/i.test(wLower)) {
      steps.push({ kind: 'dodge', raw: working, label: 'Dodge', count: 1 });
      continue;
    }
    if (/^retreat$/i.test(wLower)) {
      steps.push({ kind: 'retreat', raw: working, label: 'Retreat', count: 1 });
      continue;
    }
    if (/^block$/i.test(wLower)) {
      steps.push({ kind: 'block', raw: working, label: 'Block', count: 1 });
      continue;
    }
    if (/^parry$/i.test(wLower)) {
      steps.push({ kind: 'parry', raw: working, label: 'Parry', count: 1 });
      continue;
    }
    if (/^hold(?:\s+action)?$/i.test(wLower)) {
      steps.push({ kind: 'hold', raw: working, label: 'Hold Action', count: 1 });
      continue;
    }
    if (/^(?:aim|brace)(?:\s*[x×*]?\s*(\d+))?$/i.test(wLower)) {
      steps.push({ kind: 'aim', raw: working, label: 'Aim / Brace', count: 1 });
      continue;
    }
    if (/^(?:stand|standing|kneel|kneeling|prone|drop\s+prone|run|running)$/i.test(wLower)) {
      const st: CorpsCombatStance = wLower.startsWith('prone') || wLower.includes('prone')
        ? 'prone'
        : wLower.startsWith('kneel')
          ? 'kneeling'
          : wLower.startsWith('run')
            ? 'running'
            : 'standing';
      steps.push({ kind: 'stance', raw: working, label: `Stance → ${CORPS_STANCE_META[st].label}`, count: 1, detail: st });
      continue;
    }

    // Check multiplier like "Punch x2"
    const multMatch = /^(.+?)\s*[x×*]\s*(\d+)$/i.exec(working);
    if (multMatch) {
      const baseAct = multMatch[1].trim();
      const repeat = Math.max(1, Math.min(4, parseInt(multMatch[2], 10)));
      for (let i = 0; i < repeat; i++) {
        steps.push({ kind: 'attack', raw: baseAct, label: baseAct, count: 1 });
      }
      continue;
    }

    // Default: treat as an attack (Punch, Kick, Knife, Beretta, Shoot, Strike, etc.)
    steps.push({ kind: 'attack', raw: working, label: working, count: 1 });
  }

  return { combination, endTurn, steps };
}

interface DerivedAttackProfile {
  label: string;
  skillName: string;
  skillLevel: number;
  dv: number;
  dmgType: 'LT' | 'NL' | 'Comb';
  special: 'normal' | 'ap' | 'hp';
  defaultHitMod: number;
  usesKi: boolean;
}

function parseDvSummaryFormula(
  dvSummary: string,
  effectiveStr: number
): { dv: number; dmgType: 'LT' | 'NL' | 'Comb'; special: 'normal' | 'ap' | 'hp' } {
  const s = String(dvSummary || '').trim();
  const upper = s.toUpperCase();
  const special: 'normal' | 'ap' | 'hp' = /\bAP\b/.test(upper)
    ? 'ap'
    : /\bHP\b/.test(upper)
      ? 'hp'
      : 'normal';
  const dmgType: 'LT' | 'NL' | 'Comb' = /\bCOMB\b|\bCOMBINATION\b/.test(upper)
    ? 'Comb'
    : /\bNL\b|\bNON[-\s]?LETHAL\b/.test(upper)
      ? 'NL'
      : 'LT';

  const formulaMatch = /STR\s*\/\s*(\d+)(?:\s*([+-])\s*(\d+))?/i.exec(s);
  if (formulaMatch) {
    const div = Math.max(1, parseInt(formulaMatch[1], 10));
    const sign = formulaMatch[2] === '-' ? -1 : 1;
    const mod = formulaMatch[3] ? parseInt(formulaMatch[3], 10) * sign : 0;
    return { dv: Math.max(1, Math.round(effectiveStr / div) + mod), dmgType, special };
  }
  const numMatch = /(\d+)/.exec(s);
  const dv = numMatch ? Math.max(1, parseInt(numMatch[1], 10)) : Math.max(1, Math.round(effectiveStr / 4));
  return { dv, dmgType, special };
}

function deriveAttackProfile(
  actionText: string,
  attacker: CorpsCombatantState,
  attackerChar: SyncedDiscordCharacter | null,
  kiBonus: number
): DerivedAttackProfile {
  const lower = actionText.trim().toLowerCase();
  const vitals = attackerChar ? extractCharVitals(attackerChar) : null;
  const baseStr = vitals?.str ?? attacker.strAttr ?? 5;
  const effStr = baseStr + kiBonus;
  const martialLv = vitals?.martialArtsSkill ?? 0;

  const isKick = /\bkick\b/.test(lower);
  const isPunch = /\bpunch\b|\bfist\b|\bjab\b|\bhook\b|\buppercut\b|\bunarmed\b|\bbrawl\b|\bstrike\b|\bslap\b/.test(lower);

  // 1) Try matching drawn or carried equipment on character sheet (unless explicitly Punch/Kick)
  if (!isPunch && !isKick && vitals && vitals.equipItems.length > 0) {
    const withDv = vitals.equipItems.filter((it) => it.dvSummary && it.name);
    const drawnFirst = [
      ...withDv.filter((it) => it.readiness === 'drawn' || (!it.readiness && it.equipped)),
      ...withDv.filter((it) => !(it.readiness === 'drawn' || (!it.readiness && it.equipped))),
    ];
    const matchedItem = drawnFirst.find((it) => {
      const n = String(it.name || '').toLowerCase();
      return n === lower || n.includes(lower) || lower.includes(n);
    });
    if (matchedItem) {
      const parsedDv = parseDvSummaryFormula(String(matchedItem.dvSummary || ''), effStr);
      const isKnife = /\bknife\b|\bdagger\b|\bstiletto\b|\bshiv\b/.test(String(matchedItem.name || '').toLowerCase());
      const isMelee =
        isKnife ||
        /STR\s*\//i.test(String(matchedItem.dvSummary || '')) ||
        /\bmelee\b|\bsword\b|\bclub\b|\bbat\b|\baxe\b|\bspear\b|\bstaff\b/.test(
          `${matchedItem.name || ''} ${matchedItem.sourceCategory || ''}`.toLowerCase()
        );
      const skillMatch = attackerChar ? findMatchingSkill(attackerChar, String(matchedItem.name || '')) : null;
      return {
        label: String(matchedItem.name),
        skillName: skillMatch?.name || attacker.openingSkillName || 'Weapon',
        skillLevel: skillMatch?.level ?? attacker.openingSkillLevel,
        dv: parsedDv.dv,
        dmgType: parsedDv.dmgType,
        special: parsedDv.special,
        defaultHitMod: isKnife ? -1 : 0,
        usesKi: isMelee && kiBonus > 0,
      };
    }
  }

  // 2) Kick (CORPS p. 45 & 48: STR/3 NL, +1 Hit Loc mod)
  if (isKick) {
    const kickStr = effStr + (martialLv > 0 ? Math.floor(martialLv / 2) : 0);
    const skillLv = vitals
      ? Math.max(vitals.unarmedSkill, attacker.openingSkillLevel)
      : attacker.openingSkillLevel;
    return {
      label: 'Kick',
      skillName: martialLv > 0 ? 'Martial Arts (Kick)' : attacker.openingSkillName || 'Unarmed',
      skillLevel: skillLv,
      dv: Math.max(1, Math.round(kickStr / 3)),
      dmgType: 'NL',
      special: 'normal',
      defaultHitMod: 1,
      usesKi: kiBonus > 0,
    };
  }

  // 3) Punch / Unarmed (CORPS p. 45 & 48: STR/4 NL, -1 Hit Loc mod)
  if (isPunch) {
    const punchStr = effStr + (martialLv > 0 ? Math.floor(martialLv / 2) : 0);
    const skillLv = vitals
      ? Math.max(vitals.unarmedSkill, attacker.openingSkillLevel)
      : attacker.openingSkillLevel;
    return {
      label: actionText.trim() || 'Punch',
      skillName: martialLv > 0 ? 'Martial Arts (Punch)' : attacker.openingSkillName || 'Unarmed',
      skillLevel: skillLv,
      dv: Math.max(1, Math.round(punchStr / 4)),
      dmgType: 'NL',
      special: 'normal',
      defaultHitMod: -1,
      usesKi: kiBonus > 0,
    };
  }

  // 4) Fallback custom weapon/attack (check if character has a single drawn weapon, or inline DV like "Shoot 10 LT")
  const inlineDv = /\b(\d+)\s*(LT|NL|COMB)\b/i.exec(actionText);
  if (inlineDv) {
    const parsedDv = parseDvSummaryFormula(actionText, effStr);
    return {
      label: actionText.trim(),
      skillName: attacker.openingSkillName || 'Attack',
      skillLevel: attacker.openingSkillLevel,
      dv: parsedDv.dv,
      dmgType: parsedDv.dmgType,
      special: parsedDv.special,
      defaultHitMod: /\bknife\b|\bdagger\b/.test(lower) ? -1 : 0,
      usesKi: kiBonus > 0,
    };
  }

  const firstDrawn = vitals?.equipItems.find(
    (it) => (it.readiness === 'drawn' || (!it.readiness && it.equipped)) && it.dvSummary
  );
  if (firstDrawn) {
    const parsedDv = parseDvSummaryFormula(String(firstDrawn.dvSummary || ''), effStr);
    const isKnife = /\bknife\b|\bdagger\b/.test(String(firstDrawn.name || '').toLowerCase());
    return {
      label: `${actionText.trim()} (${firstDrawn.name})`,
      skillName: attacker.openingSkillName || 'Weapon',
      skillLevel: attacker.openingSkillLevel,
      dv: parsedDv.dv,
      dmgType: parsedDv.dmgType,
      special: parsedDv.special,
      defaultHitMod: isKnife ? -1 : 0,
      usesKi: kiBonus > 0,
    };
  }

  return {
    label: actionText.trim() || 'Attack',
    skillName: attacker.openingSkillName || 'Attack',
    skillLevel: attacker.openingSkillLevel,
    dv: Math.max(1, Math.round(effStr / 4)),
    dmgType: 'NL',
    special: 'normal',
    defaultHitMod: /\bknife\b|\bdagger\b/.test(lower) ? -1 : 0,
    usesKi: kiBonus > 0,
  };
}

function findOtherFasterActor(
  session: CorpsCombatSession,
  actorId: string,
  fromSeg: number,
  toSeg: number
): CorpsCombatantState | null {
  // Finds any OTHER active combatant scheduled on a segment strictly above `toSeg` and <= `fromSeg`
  let best: CorpsCombatantState | null = null;
  for (const c of session.combatants) {
    if (c.id === actorId) continue;
    if (c.status === 'dead' || c.status === 'unconscious' || c.status === 'fled') continue;
    if (c.nextActionSegment === null) continue;
    if (c.nextActionSegment <= fromSeg && c.nextActionSegment > toSeg) {
      if (!best || c.nextActionSegment > (best.nextActionSegment ?? -1)) {
        best = c;
      }
    }
  }
  return best;
}

async function loadPcSheetForCombatant(
  combatant: CorpsCombatantState,
  botToken: string
): Promise<{ char: SyncedDiscordCharacter; linkKey: string } | null> {
  if (!combatant.ownerUid || !combatant.charId) return null;
  try {
    if (botToken) {
      const roster = await fetchDiscordCharactersFromFirestore(combatant.ownerUid, botToken, true);
      if (roster.linked && roster.characters.length > 0) {
        const found = roster.characters.find((c) => c.id === combatant.charId);
        if (found) {
          return { char: found, linkKey: roster.linkKey || combatant.discordLinkKey || '' };
        }
      }
    }
  } catch {
    // fall through to memory store
  }
  const mem = discordCharStore.get(combatant.ownerUid);
  if (Array.isArray(mem)) {
    const found = mem.find((c) => c.id === combatant.charId);
    if (found) {
      return { char: found, linkKey: combatant.discordLinkKey || '' };
    }
  }
  return null;
}

/**
 * Apply CORPS damage to an NPC/non-sheet combatant when attacked in Discord.
 */
function resolveNpcCombatDamage(
  target: CorpsCombatantState,
  dv: number,
  dmgType: 'LT' | 'NL' | 'Comb',
  locKey: string,
  locLabel: string,
  special: 'normal' | 'ap' | 'hp',
  extraDamage?: { amount: number; type: 'non_lethal' | 'lethal' }
): {
  nextNl: number;
  nextLt: number;
  hitImp: number;
  newWorstImp: number;
  stunned: boolean;
  ko: boolean;
  summaryLine: string;
} {
  const rawSoak = Math.max(0, target.armorSoak ?? 0);
  const rawBt = Math.max(0, target.armorBt ?? 0);
  const effSoak = special === 'ap' ? Math.floor(rawSoak / 2) : special === 'hp' ? Math.ceil(rawSoak * 1.5) : rawSoak;
  const effBt = special === 'ap' ? Math.floor(rawBt / 2) : special === 'hp' ? Math.ceil(rawBt * 1.5) : rawBt;

  const afterSoak = Math.max(0, dv - effSoak);
  const extraReq = Math.max(0, extraDamage?.amount ?? 0);
  // CORPS p. 62: extra damage cannot exceed penetrating DV!
  const extraApplied = Math.min(extraReq, afterSoak);

  let lt = 0;
  let nl = 0;
  if (dmgType === 'LT') {
    const btConv = Math.min(effBt, afterSoak);
    lt = Math.max(0, afterSoak - btConv);
    nl = btConv;
  } else if (dmgType === 'NL') {
    nl = afterSoak;
  } else {
    lt = Math.floor(afterSoak / 2);
    nl = Math.ceil(afterSoak / 2);
  }

  if (extraApplied > 0) {
    if (extraDamage?.type === 'lethal') {
      const remBt = dmgType === 'LT' ? Math.max(0, effBt - nl) : effBt;
      const exBt = Math.min(remBt, extraApplied);
      lt += Math.max(0, extraApplied - exBt);
      nl += exBt;
    } else {
      nl += extraApplied;
    }
  }

  const locImpMod = locKey === 'head' ? 1 : locKey === 'rArm' || locKey === 'lArm' || locKey === 'rLeg' || locKey === 'lLeg' ? -1 : 0;
  const ltImp = lt > 0 ? Math.max(1, Math.min(10, lt + locImpMod)) : 0;
  const nlImp = nl > 0 ? Math.ceil(nl / 10) : 0;
  const hitImp = ltImp + nlImp;
  const nextNl = target.nl + nl;
  const nextLt = target.lt + lt;
  const newWorstImp = Math.min(10, Math.max(target.imp, target.imp + hitImp));

  // Stun / KO WIL check
  let stunned = false;
  let ko = false;
  let stunNote = '';
  const maxDmg = Math.max(lt, nl);
  if (maxDmg > 0) {
    const isLimb = locKey === 'rArm' || locKey === 'lArm' || locKey === 'rLeg' || locKey === 'lLeg';
    const koLocMod = locKey === 'head' ? 1 : isLimb ? -1 : 0;
    const koCap = locKey === 'head' ? 12 : isLimb ? 8 : 10;
    const stunDiff = Math.min(koCap, 2 * Math.max(0, maxDmg + koLocMod));
    const wil = Math.max(1, target.wilAttr ?? 5);
    if (stunDiff > wil) {
      const gap = stunDiff - wil;
      const targetRoll = 11 - 2 * gap;
      const r1 = crypto.randomInt(1, 11);
      if (targetRoll < 1 || r1 > targetRoll) {
        const r2 = crypto.randomInt(1, 11);
        if (targetRoll < 1 || r2 > targetRoll) {
          ko = true;
          stunNote = ` · 💫 **KO!** (WIL ${wil} vs Diff ${stunDiff}, rolled ${r1}/${r2})`;
        } else {
          stunned = true;
          stunNote = ` · ⚡ **Stunned** (WIL ${wil} vs Diff ${stunDiff}, rolled ${r1}/${r2})`;
        }
      }
    }
  }

  const extraTxt = extraApplied > 0 ? ` (+${extraApplied} ${extraDamage?.type === 'lethal' ? 'LT' : 'NL'} extra)` : '';
  const summaryLine =
    afterSoak === 0
      ? `**${locLabel}** — Stopped by armor (Soak ${effSoak}).`
      : `**${locLabel}** → **${lt} LT / ${nl} NL**${extraTxt} (Imp **-${newWorstImp}**)${stunNote}`;

  return { nextNl, nextLt, hitImp, newWorstImp, stunned, ko, summaryLine };
}

const POPUP_HIT_LOC_OPTIONS = [
  { label: '🎲 Roll Randomly (1d10)', value: 'random', description: 'Standard CORPS hit location roll (uses weapon/custom mod)' },
  { label: 'Torso (+1 Diff)', value: 'torso', description: 'Called Shot: Chest / Torso' },
  { label: 'Abdomen (+1 Diff)', value: 'abdomen', description: 'Called Shot: Abdomen / Gut' },
  { label: 'Head (+2 Diff)', value: 'head', description: 'Called Shot: Head (+1 Imp / +1 EF)' },
  { label: 'Right Arm (+2 Diff)', value: 'rArm', description: 'Called Shot: Right Arm' },
  { label: 'Left Arm (+2 Diff)', value: 'lArm', description: 'Called Shot: Left Arm' },
  { label: 'Right Leg (+2 Diff)', value: 'rLeg', description: 'Called Shot: Right Leg' },
  { label: 'Left Leg (+2 Diff)', value: 'lLeg', description: 'Called Shot: Left Leg' },
  { label: 'Face (+3 Diff)', value: 'face', description: 'Called Shot: Face (ignores open-face helmets)' },
  { label: 'Throat / Neck (+3 Diff)', value: 'throat', description: 'Called Shot: Throat / Neck' },
  { label: 'Spine (+3 Diff)', value: 'spine', description: 'Called Shot: Spine' },
  { label: 'Groin (+3 Diff)', value: 'groin', description: 'Called Shot: Groin (+1 KO/Stun)' },
  { label: 'Eye (+4 Diff)', value: 'eye', description: 'Called Shot: Eye (tiny target)' },
];

const POPUP_EXTRA_DIFF_OPTIONS = [
  { label: 'No Extra Diff (+0)', value: '0:non_lethal', description: 'Standard damage' },
  { label: '+1 Diff → +1 NL Damage', value: '1:non_lethal', description: 'Increased Damage (p. 62, capped at penetrating DV)' },
  { label: '+2 Diff → +2 NL Damage', value: '2:non_lethal', description: 'Increased Damage (capped at penetrating DV)' },
  { label: '+3 Diff → +3 NL Damage', value: '3:non_lethal', description: 'Increased Damage (capped at penetrating DV)' },
  { label: '+4 Diff → +4 NL Damage', value: '4:non_lethal', description: 'Increased Damage (capped at penetrating DV)' },
  { label: '+5 Diff → +5 NL Damage', value: '5:non_lethal', description: 'Increased Damage (capped at penetrating DV)' },
  { label: '+1 Diff → +1 LT Damage', value: '1:lethal', description: 'Increased Lethal Damage (capped at penetrating DV)' },
  { label: '+2 Diff → +2 LT Damage', value: '2:lethal', description: 'Increased Lethal Damage (capped at penetrating DV)' },
  { label: '+3 Diff → +3 LT Damage', value: '3:lethal', description: 'Increased Lethal Damage (capped at penetrating DV)' },
  { label: '+4 Diff → +4 LT Damage', value: '4:lethal', description: 'Increased Lethal Damage (capped at penetrating DV)' },
  { label: '+5 Diff → +5 LT Damage', value: '5:lethal', description: 'Increased Lethal Damage (capped at penetrating DV)' },
];

function buildAttackPopupReply(
  session: CorpsCombatSession,
  draft: PendingAttackDraft,
  updateMessage = false
): DiscordCombatReply {
  const isGm = Boolean(session.gmUid && session.gmUid === draft.ownerDiscordId);
  const filtered = filterCombatSessionForViewer(session, draft.ownerDiscordId, isGm);
  const attacker = session.combatants.find((c) => c.id === draft.attackerCombatantId);

  const targetChoices = filtered.visibleCombatants
    .filter((c) => c.id !== draft.attackerCombatantId && c.status !== 'dead' && c.status !== 'fled')
    .slice(0, 24)
    .map((c) => {
      const defs = computeCombatantDefenses(c);
      return {
        label: c.name.slice(0, 100),
        value: c.id,
        description: `Def ${defs.modifiedDef}${c.weaponDefense !== 'none' ? ` (${c.weaponDefense.replace('_', ' ')})` : ''} · Imp ${c.imp}`,
        default: draft.targetId === c.id,
      };
    });
  targetChoices.push({
    label: 'Custom Target (Base Def 2)',
    value: '__custom__',
    description: 'Attack an untracked target (Def 2, 0 armor)',
    default: draft.targetId === '__custom__',
  });

  const locOptions = POPUP_HIT_LOC_OPTIONS.map((o) => ({
    ...o,
    default: draft.hitLocation.toLowerCase() === o.value.toLowerCase(),
  }));

  const currentExtVal = `${Math.max(0, Math.min(5, draft.extraDiff))}:${draft.extraType}`;
  const extOptions = POPUP_EXTRA_DIFF_OPTIONS.map((o) => ({
    ...o,
    default: o.value === currentExtVal,
  }));

  const locDisplay =
    draft.hitLocation === 'random'
      ? `🎲 Random 1d10${draft.hitModOverride !== null ? ` (mod ${draft.hitModOverride >= 0 ? `+${draft.hitModOverride}` : draft.hitModOverride})` : ' (auto weapon mod)'}`
      : `🎯 Called Shot: **${draft.hitLocation}** (+${getCorpsCalledShotMod(draft.hitLocation)} Diff)`;

  const extDisplay =
    draft.extraDiff > 0
      ? `**+${draft.extraDiff} Diff** → +${draft.extraDiff} ${draft.extraType === 'lethal' ? 'LT' : 'NL'} (capped at pen. DV)`
      : 'None (+0)';

  const miscDisplay = draft.miscDiff !== 0 ? ` · Misc Diff **${draft.miscDiff > 0 ? `+${draft.miscDiff}` : draft.miscDiff}**` : '';

  return {
    ephemeral: true,
    updateMessage,
    embeds: [
      {
        title: `⚔️ Attack Setup — ${attacker?.name || 'Attacker'}`,
        description: [
          `**Sequence:** \`${draft.rawActions}\`${draft.combination ? ' *(CORPS Combo: +1 Diff/action, −1 seg)*' : ''}${draft.endTurn ? ' · *Ends turn*' : ''}`,
          `**Target:** **${draft.targetName}**`,
          `**Hit Location:** ${locDisplay}`,
          `**Extra Damage:** ${extDisplay}${miscDisplay}`,
        ].join('\n'),
        color: 0xd97706,
        footer: { text: 'Adjust dropdowns or Custom Mod/Diff, then click Resolve Attack(s).' },
      },
    ],
    components: [
      {
        type: 1,
        components: [
          {
            type: 3,
            custom_id: `corps_atk_tgt:${draft.id}`,
            placeholder: 'Select Target…',
            options: targetChoices,
          },
        ],
      },
      {
        type: 1,
        components: [
          {
            type: 3,
            custom_id: `corps_atk_loc:${draft.id}`,
            placeholder: 'Select Hit Location…',
            options: locOptions,
          },
        ],
      },
      {
        type: 1,
        components: [
          {
            type: 3,
            custom_id: `corps_atk_ext:${draft.id}`,
            placeholder: 'Extra Difficulty for Increased Damage…',
            options: extOptions,
          },
        ],
      },
      {
        type: 1,
        components: [
          {
            type: 2,
            style: 3,
            custom_id: `corps_atk_go:${draft.id}`,
            label: '⚔️ Resolve Attack(s)',
          },
          {
            type: 2,
            style: 2,
            custom_id: `corps_atk_mod:${draft.id}`,
            label: '🎛️ Custom Hit Mod / Diff',
          },
          {
            type: 2,
            style: 4,
            custom_id: `corps_atk_cancel:${draft.id}`,
            label: '✖ Cancel',
          },
        ],
      },
    ],
  };
}

/**
 * Resolve a single or multi-action / combo sequence (with full CORPS 2e rules & live sheet sync).
 */
export async function executeDiscordCombatSequence(opts: {
  channelId: string;
  discordUserId: string;
  linkKey?: string;
  botToken?: string;
  char: SyncedDiscordCharacter | null;
  actions: string;
  combination?: boolean;
  targetQuery?: string | null;
  hitLocation?: string | null;
  extraDiff?: number | null;
  extraType?: 'non_lethal' | 'lethal' | null;
  hitModOverride?: number | null;
  miscDiff?: number | null;
  endTurn?: boolean;
  skipPopup?: boolean;
  forcedTargetId?: string | null;
  actorNameOverride?: string | null;
}): Promise<DiscordCombatReply> {
  const { channelId, discordUserId, linkKey, char } = opts;
  const botToken = (opts.botToken ?? process.env.DISCORD_BOT_TOKEN ?? '').trim();
  const initialSession = getChannelCombatSession(channelId);
  if (!initialSession || !initialSession.active) {
    return {
      content: 'No active combat in this channel. Start one with `/combat start`!',
    };
  }
  if (initialSession.phase === 'awaiting_skills' || initialSession.phase === 'setup') {
    return {
      content: 'Combat hasn\'t started Second 1 yet! Run `/combat go` once skills are locked.',
    };
  }
  let session: CorpsCombatSession = initialSession;

  const attacker = findMyCombatant(session, discordUserId, char, opts.actorNameOverride);
  if (!attacker) {
    return {
      content: 'You are not in this combat yet. Join first with `/corps init`!',
    };
  }

  const parsed = parseCombatActionSequence(
    opts.actions,
    Boolean(opts.combination),
    Boolean(opts.endTurn)
  );
  if (parsed.steps.length === 0 && !parsed.endTurn) {
    return {
      content: 'Provide at least one action (e.g. `Punch`, `Combo, Punch, Punch, End turn`, or `Gather Ki x3, End turn`).',
    };
  }

  // Simultaneous Initiative check (CORPS p. 42): check segmentStartStatus
  const effectiveStatus = attacker.segmentStartStatus || attacker.status;
  if (effectiveStatus === 'unconscious' || effectiveStatus === 'dead' || effectiveStatus === 'fled') {
    return {
      content: `**${attacker.name}** is currently **${effectiveStatus}** and cannot act.`,
    };
  }

  // Enforce segment turn order (allow held-action interrupts & free carry-over blocks)
  const isPureFreeBlock =
    parsed.steps.length === 1 &&
    (parsed.steps[0].kind === 'block' ||
      parsed.steps[0].kind === 'parry' ||
      parsed.steps[0].kind === 'called_block') &&
    Boolean(attacker.freeCarryOverBlock);
  const turnBlock = checkCombatantTurnEligibility(session, attacker, {
    allowHeldInterrupt: true,
    allowFreeCarryOverBlock: isPureFreeBlock,
  });
  if (turnBlock) return turnBlock;

  const hasAttack = parsed.steps.some((s) => s.kind === 'attack');
  const isGm = Boolean(session.gmUid && session.gmUid === discordUserId);
  const filtered = filterCombatSessionForViewer(session, discordUserId, isGm);

  // Resolve target if provided, or open interactive Attack Popup when attack has no target!
  let targetCombatant: CorpsCombatantState | null = null;
  let customTargetMode = false;

  if (hasAttack) {
    if (opts.forcedTargetId === '__custom__') {
      customTargetMode = true;
    } else if (opts.forcedTargetId) {
      targetCombatant = session.combatants.find((c) => c.id === opts.forcedTargetId) ?? null;
    } else if (opts.targetQuery && opts.targetQuery.trim()) {
      const tq = opts.targetQuery.trim().toLowerCase();
      targetCombatant =
        filtered.visibleCombatants.find((c) => c.id !== attacker.id && c.name.toLowerCase() === tq) ??
        filtered.visibleCombatants.find((c) => c.id !== attacker.id && c.name.toLowerCase().includes(tq)) ??
        null;
      if (!targetCombatant && tq === 'custom') {
        customTargetMode = true;
      } else if (!targetCombatant) {
        return {
          ephemeral: true,
          content: `Could not find target **"${opts.targetQuery}"** in combat. Omit \`target\` to pick from the interactive menu!`,
        };
      }
    } else if (!opts.skipPopup) {
      // Open ephemeral interactive Attack Setup popup!
      pruneInteractiveDrafts();
      const firstOpponent = filtered.visibleCombatants.find(
        (c) => c.id !== attacker.id && c.status !== 'dead' && c.status !== 'fled'
      );
      const draftId = crypto.randomBytes(5).toString('hex');
      const draft: PendingAttackDraft = {
        id: draftId,
        channelId,
        ownerDiscordId: discordUserId,
        linkKey,
        attackerChar: char,
        attackerCombatantId: attacker.id,
        rawActions: opts.actions.trim(),
        combination: parsed.combination,
        endTurn: parsed.endTurn,
        targetId: firstOpponent ? firstOpponent.id : '__custom__',
        targetName: firstOpponent ? firstOpponent.name : 'Custom Target (Base Def 2)',
        hitLocation: (opts.hitLocation || 'random').trim() || 'random',
        extraDiff: Math.max(0, Math.min(10, Math.round(Number(opts.extraDiff) || 0))),
        extraType: opts.extraType === 'lethal' ? 'lethal' : 'non_lethal',
        hitModOverride: typeof opts.hitModOverride === 'number' ? opts.hitModOverride : null,
        miscDiff: Math.round(Number(opts.miscDiff) || 0),
        createdAt: Date.now(),
        resolved: false,
      };
      attackDrafts.set(draftId, draft);
      return buildAttackPopupReply(session, draft, false);
    } else {
      customTargetMode = true;
    }
  }

  // Execute steps sequentially!
  const resultLines: string[] = [];
  const logSummaryParts: string[] = [];
  const sequenceSheetMutations: CombatSheetMutationUndo[] = [];
  let interruptedBy: { name: string; seg: number; remainingLabel: string } | null = null;
  let actionsInCombo = 0;

  for (let i = 0; i < parsed.steps.length; i++) {
    const step = parsed.steps[i];
    const currentAttacker = session.combatants.find((c) => c.id === attacker.id);
    if (!currentAttacker) break;

    const currentSeg = session.currentSegment;

    // Multi-action / Combo segment check for 2nd+ step
    if (i > 0) {
      const nextElig = currentAttacker.nextActionSegment;
      if (nextElig === null || nextElig < 0) {
        resultLines.push(`⏹️ Out of segments in Second ${session.round} before **${step.label}**.`);
        break;
      }
      // Check if another combatant acts faster on an intervening segment!
      const faster = findOtherFasterActor(session, attacker.id, currentSeg, nextElig);
      if (faster) {
        interruptedBy = {
          name: faster.name,
          seg: faster.nextActionSegment ?? currentSeg,
          remainingLabel: step.label,
        };
        // Advance segment to the interrupting combatant
        const adv = advanceCorpsSegmentOrRound(session, { jumpToNextActiveSegment: true });
        session = adv.session;
        resultLines.push(
          `⏸️ Paused before **${step.label}** — **${faster.name}** acts first on **Segment ${faster.nextActionSegment}**!`
        );
        break;
      }
      // Step session down to the combatant's next eligible segment
      if (nextElig < currentSeg) {
        session = {
          ...session,
          currentSegment: nextElig,
        };
      }
    }

    const activeSeg = session.currentSegment;

    // ── GATHER KI (supports xN!) ──
    if (step.kind === 'ki') {
      let gathered = 0;
      const cap = computeGatheringKiCap(currentAttacker);
      for (let k = 0; k < step.count; k++) {
        const me = session.combatants.find((c) => c.id === attacker.id);
        if (!me) break;
        if (me.gatheringKiSegments >= cap) {
          resultLines.push(`🔥 **Gather Ki** reached cap (**${cap}/${cap}**).`);
          break;
        }
        if (k > 0) {
          const nextSeg = me.nextActionSegment;
          if (nextSeg === null || nextSeg < 0) break;
          const faster = findOtherFasterActor(session, attacker.id, session.currentSegment, nextSeg);
          if (faster) {
            interruptedBy = {
              name: faster.name,
              seg: faster.nextActionSegment ?? session.currentSegment,
              remainingLabel: `Gather Ki (${step.count - k} left)`,
            };
            const adv = advanceCorpsSegmentOrRound(session, { jumpToNextActiveSegment: true });
            session = adv.session;
            resultLines.push(
              `⏸️ Gather Ki paused after **${gathered}/${step.count}** — **${faster.name}** acts on **Seg ${faster.nextActionSegment}**!`
            );
            break;
          }
          if (nextSeg < session.currentSegment) {
            session = { ...session, currentSegment: nextSeg };
          }
        }
        session = recordCombatantAction(session, attacker.id, 'Gathers Ki (+1 STR / −1 Def)', {
          gatherKi: true,
        });
        gathered++;
      }
      const afterMe = session.combatants.find((c) => c.id === attacker.id);
      const kiTotal = afterMe?.gatheringKiSegments ?? 0;
      if (gathered > 0) {
        resultLines.push(
          `🔥 **Gather Ki ×${gathered}** → Total **+${kiTotal} STR / −${kiTotal} Base Def** (cap ${cap})`
        );
        logSummaryParts.push(`Ki ×${gathered} (${kiTotal})`);
      }
      if (interruptedBy) break;
      continue;
    }

    // ── DEFENSIVE & UTILITY STEPS ──
    if (step.kind === 'dodge' || step.kind === 'martial_dodge' || step.kind === 'retreat') {
      const mode: CorpsCombatDefenseMode = step.kind;
      const segStep = parsed.combination ? 1 : 2;
      const nextSeg = activeSeg - segStep < 0 ? null : activeSeg - segStep;
      session = {
        ...session,
        combatants: sortCorpsCombatants(
          session.combatants.map((c) =>
            c.id === attacker.id
              ? {
                  ...c,
                  defenseMode: mode,
                  holdingAction: true,
                  lastActionKind: 'dodge' as const,
                  actionsTakenThisTurn: c.actionsTakenThisTurn + 1,
                  nextActionSegment: nextSeg,
                }
              : c
          )
        ),
        log: [
          makeLogEntry(session, currentAttacker.name, `Set ${step.label}`),
          ...(session.log || []),
        ].slice(0, 60),
      };
      const afterMe = session.combatants.find((c) => c.id === attacker.id)!;
      const defs = computeCombatantDefenses(afterMe);
      resultLines.push(`🛡️ **${step.label}** → Mod Def **${defs.modifiedDef}** (Atk −${defs.attackPenaltyFromDefense})`);
      logSummaryParts.push(step.label);
      continue;
    }

    if (step.kind === 'block' || step.kind === 'parry' || step.kind === 'called_block') {
      const mode: CorpsCombatWeaponDefense = step.kind;
      const calledLoc = step.kind === 'called_block' ? step.detail || 'torso' : '';
      const usedFree = Boolean(currentAttacker.freeCarryOverBlock);
      const segStep = parsed.combination ? 1 : 2;
      const nextSeg = usedFree
        ? currentAttacker.nextActionSegment
        : activeSeg - segStep < 0
          ? null
          : activeSeg - segStep;
      session = {
        ...session,
        combatants: sortCorpsCombatants(
          session.combatants.map((c) =>
            c.id === attacker.id
              ? {
                  ...c,
                  weaponDefense: mode,
                  calledBlockLocation: calledLoc,
                  freeCarryOverBlock: false,
                  holdingAction: true,
                  lastActionKind: 'block' as const,
                  actionsTakenThisTurn: usedFree ? c.actionsTakenThisTurn : c.actionsTakenThisTurn + 1,
                  nextActionSegment: nextSeg,
                }
              : c
          )
        ),
        log: [
          makeLogEntry(
            session,
            currentAttacker.name,
            usedFree ? `Free carry-over ${step.label}` : `Set ${step.label}`
          ),
          ...(session.log || []),
        ].slice(0, 60),
      };
      const afterMe = session.combatants.find((c) => c.id === attacker.id)!;
      const defs = computeCombatantDefenses(afterMe);
      resultLines.push(
        usedFree
          ? `🛡️ **Free Carry-Over ${step.label}** → ${defs.summary} (Mod Def **${defs.modifiedDef}**)`
          : `⚔️ **${step.label}** → ${defs.summary} (Mod Def **${defs.modifiedDef}**)`
      );
      logSummaryParts.push(step.label);
      continue;
    }

    if (step.kind === 'hold') {
      session = recordCombatantAction(session, attacker.id, 'Holds action (+2 Init next sec)', {
        hold: true,
      });
      resultLines.push('✋ **Hold Action** (+2 Init next second if unused)');
      logSummaryParts.push('Hold');
      continue;
    }

    if (step.kind === 'aim') {
      session = recordCombatantAction(session, attacker.id, 'Aims / Braces (+1s)', { aim: true });
      const afterMe = session.combatants.find((c) => c.id === attacker.id);
      const secs = afterMe?.aimSeconds ?? 1;
      resultLines.push(`🎯 **Aim / Brace** → **${secs}s** (−${computeAimBonus(secs)} Diff)`);
      logSummaryParts.push(`Aim ${secs}s`);
      continue;
    }

    if (step.kind === 'stance') {
      const st = (step.detail || 'standing') as CorpsCombatStance;
      session = {
        ...session,
        combatants: session.combatants.map((c) =>
          c.id === attacker.id ? { ...c, stance: st } : c
        ),
        log: [
          makeLogEntry(session, currentAttacker.name, `Stance → ${CORPS_STANCE_META[st].label}`),
          ...(session.log || []),
        ].slice(0, 60),
      };
      resultLines.push(`🧍 **${step.label}**`);
      logSummaryParts.push(step.label);
      continue;
    }

    // ── ATTACK STEP ──
    const kiUsed = currentAttacker.gatheringKiSegments;
    const profile = deriveAttackProfile(step.label, currentAttacker, char, kiUsed);
    const atkDefBreak = computeCombatantDefenses(currentAttacker);
    const effectiveAttackerImp =
      typeof currentAttacker.segmentStartImp === 'number'
        ? currentAttacker.segmentStartImp
        : currentAttacker.imp;

    // Fetch fresh target state from session
    const liveTarget = customTargetMode
      ? null
      : session.combatants.find((c) => c.id === targetCombatant?.id) ?? targetCombatant;

    const requestedLoc = (opts.hitLocation || 'random').trim();
    const isCalledShot = Boolean(requestedLoc && requestedLoc.toLowerCase() !== 'random');
    const calledShotDiff = isCalledShot ? getCorpsCalledShotMod(requestedLoc) : 0;
    const hitMod = opts.hitModOverride !== null && opts.hitModOverride !== undefined
      ? opts.hitModOverride
      : profile.defaultHitMod;

    // CORPS p. 58 Called Block: if defender has Called Block active, roll Hit Location BEFORE to-hit!
    let preRolledLoc: ReturnType<typeof rollCorpsHitLocation> | null = null;
    let resolvedLocKey = requestedLoc;
    let resolvedLocLabel = isCalledShot ? requestedLoc : '';
    const defenderUsesCalledBlock = liveTarget?.weaponDefense === 'called_block';

    if (defenderUsesCalledBlock && !isCalledShot) {
      preRolledLoc = rollCorpsHitLocation(hitMod);
      resolvedLocKey = preRolledLoc.locKey;
      resolvedLocLabel = preRolledLoc.label;
    }

    const defBreak = liveTarget
      ? computeCombatantDefenses(
          liveTarget,
          isCalledShot || preRolledLoc ? resolvedLocKey : undefined
        )
      : {
          effectiveBaseDef: 2,
          modifiedDef: 2,
          attackPenaltyFromDefense: 0,
          kiDamageStrBonus: 0,
          kiDefPenalty: 0,
          summary: 'Base 2',
        };

    // Multi-action vs CORPS Combination (p. 58: +1 Diff per combined action)
    const multiPenalty = parsed.combination
      ? 1
      : computeMultiActionDiffPenalty(currentAttacker.actionsTakenThisTurn);
    const extraDiff = Math.max(0, Math.min(10, Math.round(Number(opts.extraDiff) || 0)));
    const extraType: 'non_lethal' | 'lethal' = opts.extraType === 'lethal' ? 'lethal' : 'non_lethal';
    const miscDiff = Math.round(Number(opts.miscDiff) || 0);
    const aimBonus = computeAimBonus(currentAttacker.aimSeconds);

    const baseDiffTotal = defBreak.modifiedDef + calledShotDiff + extraDiff + miscDiff;
    const check = evaluateCorpsCheck({
      label: profile.label,
      baseSkill: profile.skillLevel,
      difficulty: baseDiffTotal,
      woundPenalty: effectiveAttackerImp,
      multiActionPenalty: multiPenalty,
      defenseAttackPenalty: atkDefBreak.attackPenaltyFromDefense,
      aimBonus,
      isAttack: true,
    });

    // Check if the miss was specifically due to Block / Parry!
    let blockedOrParried = false;
    if (
      (check.outcome === 'failure' || check.outcome === 'impossible') &&
      defBreak.modifiedDef > defBreak.effectiveBaseDef &&
      liveTarget
    ) {
      const vsBaseDiff = defBreak.effectiveBaseDef + calledShotDiff + extraDiff + miscDiff;
      const vsBase = evaluateCorpsCheck({
        label: `${profile.label} vs Base`,
        baseSkill: profile.skillLevel,
        difficulty: vsBaseDiff,
        woundPenalty: effectiveAttackerImp,
        multiActionPenalty: multiPenalty,
        defenseAttackPenalty: atkDefBreak.attackPenaltyFromDefense,
        aimBonus,
        isAttack: true,
        forcedRoll: check.roll ?? undefined,
      });
      if (vsBase.outcome === 'auto_success' || vsBase.outcome === 'success' || vsBase.outcome === 'graze') {
        blockedOrParried = true;
      }
    }

    const rollTxt =
      check.outcome === 'auto_success'
        ? `Auto-Hit (Skill ${check.effectiveSkill} ≥ Diff ${check.effectiveDifficulty})`
        : check.outcome === 'impossible'
          ? `Impossible (Skill ${check.effectiveSkill} vs Diff ${check.effectiveDifficulty})`
          : `1d10 **${check.roll}** vs ≤ **${check.targetRoll}** (Skill ${check.effectiveSkill} vs Diff ${check.effectiveDifficulty})`;

    const kiTag = profile.usesKi && kiUsed > 0 ? ` 🔥Ki+${kiUsed}` : '';
    const comboTag = parsed.combination ? ' [Combo +1D]' : multiPenalty > 0 ? ` [+${multiPenalty}D]` : '';
    const tgtName = liveTarget ? liveTarget.name : 'Custom Target';

    if (check.outcome === 'failure' || check.outcome === 'impossible') {
      if (blockedOrParried) {
        const cbNote = preRolledLoc ? ` (${preRolledLoc.label})` : '';
        resultLines.push(
          `🛡️ **${profile.label}**${comboTag} vs **${tgtName}**${cbNote}: ${rollTxt} → **Blocked / Parried!**`
        );
        logSummaryParts.push(`${profile.label} blocked by ${tgtName}`);
      } else {
        resultLines.push(
          `❌ **${profile.label}**${comboTag} vs **${tgtName}**: ${rollTxt} → **Miss**`
        );
        logSummaryParts.push(`${profile.label} missed ${tgtName}`);
      }
    } else {
      // Hit! Determine Hit Location if not already called or pre-rolled
      let locRollNote = '';
      if (!isCalledShot) {
        const rolledLoc = preRolledLoc ?? rollCorpsHitLocation(hitMod);
        resolvedLocKey = rolledLoc.locKey;
        resolvedLocLabel = rolledLoc.label;
        locRollNote =
          rolledLoc.modifier !== 0
            ? ` (1d10: ${rolledLoc.rawRoll}${rolledLoc.modifier > 0 ? `+${rolledLoc.modifier}` : rolledLoc.modifier}=${rolledLoc.finalRoll})`
            : ` (1d10: ${rolledLoc.rawRoll})`;
      } else {
        resolvedLocLabel = `${requestedLoc} (Called)`;
      }

      // Compute effective DV by hit quality (CORPS p. 46)
      let effDv = profile.dv;
      let hitTierTag = 'HIT';
      let allowExtra = true;
      if (check.damageTier === 'half') {
        effDv = Math.max(1, Math.floor(profile.dv / 2));
        hitTierTag = 'HALF HIT';
      } else if (check.damageTier === 'graze') {
        effDv = Math.max(1, Math.floor(profile.dv / 4));
        hitTierTag = 'GRAZE';
        allowExtra = false;
      }

      const extraDamage =
        allowExtra && extraDiff > 0 ? { amount: extraDiff, type: extraType } : undefined;

      // Apply damage to live PC sheet or NPC state!
      let dmgLine = `DV **${effDv} ${profile.dmgType}** → **${resolvedLocLabel}**${locRollNote}`;

      if (liveTarget) {
        const sameSegment = liveTarget.nextActionSegment === activeSeg;
        const pcLoaded =
          liveTarget.role === 'pc' && liveTarget.ownerUid && liveTarget.charId
            ? await loadPcSheetForCombatant(liveTarget, botToken)
            : null;

        if (pcLoaded && pcLoaded.char.corpsStateJson) {
          try {
            const pcState = JSON.parse(pcLoaded.char.corpsStateJson) as CorpsBotState;
            const specFlag = profile.special !== 'normal' ? ` ${profile.special}` : '';
            const dmgArgs = `${effDv} ${profile.dmgType} ${resolvedLocKey}${specFlag}`;
            const dmgRes = executeDiscordCorpsDamage(
              pcState,
              dmgArgs,
              pcLoaded.char.embed,
              pcLoaded.char.discordText,
              { extraDamage }
            );
            if (dmgRes.ok && dmgRes.mutated && dmgRes.nextState) {
              const targetLinkKey = pcLoaded.linkKey || liveTarget.discordLinkKey || '';
              const nextStateStr = JSON.stringify(dmgRes.nextState);
              sequenceSheetMutations.push({
                discordUserId: liveTarget.ownerUid!,
                linkKey: targetLinkKey,
                charId: pcLoaded.char.id,
                charName: pcLoaded.char.name,
                prevStateJson: pcLoaded.char.corpsStateJson,
                nextStateJson: nextStateStr,
                prevEmbed: pcLoaded.char.embed,
                nextEmbed: dmgRes.nextEmbed,
                prevDiscordText: pcLoaded.char.discordText,
                nextDiscordText: dmgRes.nextDiscordText,
              });
              recordCorpsOverlayMutation({
                discordUserId: liveTarget.ownerUid!,
                linkKey: targetLinkKey,
                charId: pcLoaded.char.id,
                charName: pcLoaded.char.name,
                summary: `${attacker.name} hit ${pcLoaded.char.name}: ${effDv} ${profile.dmgType} (${resolvedLocLabel})`,
                nextState: dmgRes.nextState,
                nextEmbed: dmgRes.nextEmbed,
                nextDiscordText: dmgRes.nextDiscordText,
              });
              if (targetLinkKey) {
                void persistCorpsMutationToFirestoreAdmin({
                  linkKey: targetLinkKey,
                  charId: pcLoaded.char.id,
                  corpsStateJson: nextStateStr,
                  embed: dmgRes.nextEmbed,
                  discordText: dmgRes.nextDiscordText,
                });
              }

              const meta = dmgRes.damageMeta;
              const newWorstImp = meta ? meta.totalImp : liveTarget.imp;
              const newStatus: CorpsCombatantState['status'] = meta?.instantAutokill
                ? 'dead'
                : meta?.koDurationLabel
                  ? 'unconscious'
                  : (meta?.stunPenalty ?? 0) > 0
                    ? 'stunned'
                    : liveTarget.status;

              const updatedNl = (liveTarget.nl || 0) + (meta?.nlEffective ?? 0);
              const updatedLt = (liveTarget.lt || 0) + (meta?.lethalTaken ?? 0);

              session = {
                ...session,
                combatants: session.combatants.map((c) =>
                  c.id === liveTarget.id
                    ? {
                        ...c,
                        nl: updatedNl,
                        lt: updatedLt,
                        bleeding: c.bleeding || Boolean(meta?.bleedStarted),
                        ...(sameSegment
                          ? {
                              deferredImp: newWorstImp,
                              deferredStatus: newStatus !== c.status ? newStatus : c.deferredStatus,
                            }
                          : {
                              imp: newWorstImp,
                              impairmentPenalty: Math.max(c.impairmentPenalty, newWorstImp),
                              status: newStatus,
                              nextActionSegment:
                                newStatus === 'dead' || newStatus === 'unconscious'
                                  ? null
                                  : c.nextActionSegment,
                            }),
                      }
                    : c
                ),
              };

              if (meta) {
                const exTxt =
                  meta.extraDamageApplied > 0
                    ? ` (+${meta.extraDamageApplied} ${meta.extraDamageType === 'lethal' ? 'LT' : 'NL'} extra)`
                    : '';
                const statusBits = [
                  meta.instantAutokill ? '☠️ **AUTOKILL**' : '',
                  meta.koDurationLabel ? `💫 **KO (${meta.koDurationLabel})**` : '',
                  !meta.koDurationLabel && meta.stunPenalty > 0 ? `⚡ **Stunned (−${meta.stunPenalty})**` : '',
                  meta.bleedStarted ? '🩸 **Bleed**' : '',
                  meta.brokenBone ? '🦴 **Broken**' : '',
                  sameSegment && (newWorstImp > liveTarget.imp || newStatus !== liveTarget.status)
                    ? '*(Simul. Seg: takes effect after seg)*'
                    : '',
                ].filter(Boolean);

                dmgLine =
                  meta.penetratingDv === 0
                    ? `**${resolvedLocLabel}**${locRollNote} — Stopped by armor (Soak ${meta.effSoak}) · Sheet synced`
                    : `**${resolvedLocLabel}**${locRollNote} → **${meta.lethalTaken} LT / ${meta.nlEffective} NL**${exTxt} (Imp **-${meta.totalImp}**, HLT **${meta.currentHlt}/${meta.baseHlt}**)${statusBits.length > 0 ? ` · ${statusBits.join(' ')}` : ''} · *Sheet synced*`;
              }
            }
          } catch {
            // fallback to summary line
          }
        } else {
          // NPC / untracked target damage resolution
          const npcDmg = resolveNpcCombatDamage(
            liveTarget,
            effDv,
            profile.dmgType,
            resolvedLocKey,
            resolvedLocLabel,
            profile.special,
            extraDamage
          );
          const newStatus: CorpsCombatantState['status'] = npcDmg.ko
            ? 'unconscious'
            : npcDmg.stunned
              ? 'stunned'
              : liveTarget.status;
          session = {
            ...session,
            combatants: session.combatants.map((c) =>
              c.id === liveTarget.id
                ? {
                    ...c,
                    nl: npcDmg.nextNl,
                    lt: npcDmg.nextLt,
                    ...(sameSegment
                      ? {
                          deferredImp: npcDmg.newWorstImp,
                          deferredStatus: newStatus !== c.status ? newStatus : c.deferredStatus,
                        }
                      : {
                          imp: npcDmg.newWorstImp,
                          impairmentPenalty: Math.max(c.impairmentPenalty, npcDmg.newWorstImp),
                          status: newStatus,
                          nextActionSegment: newStatus === 'unconscious' ? null : c.nextActionSegment,
                        }),
                  }
                : c
            ),
          };
          dmgLine = `${npcDmg.summaryLine}${sameSegment && (npcDmg.newWorstImp > liveTarget.imp || newStatus !== liveTarget.status) ? ' *(Simul. Seg)*' : ''}`;
        }
      }

      resultLines.push(
        `💥 **${profile.label}**${kiTag}${comboTag} vs **${tgtName}**: ${rollTxt} → **${hitTierTag}** (DV ${effDv} ${profile.dmgType})\n└ ${dmgLine}`
      );
      logSummaryParts.push(`${profile.label} hit ${tgtName} (${effDv} ${profile.dmgType})`);
    }

    // Advance attacker's action counter, clear Ki if used, and schedule nextActionSegment (-1 if Combo, -2 standard)
    actionsInCombo++;
    const segStep = parsed.combination ? 1 : 2;
    const nextSeg = activeSeg - segStep < 0 ? null : activeSeg - segStep;
    session = {
      ...session,
      combatants: sortCorpsCombatants(
        session.combatants.map((c) =>
          c.id === attacker.id
            ? {
                ...c,
                actionsTakenThisTurn: c.actionsTakenThisTurn + 1,
                nextActionSegment: nextSeg,
                turnShock: false,
                holdingAction: false,
                lastActionKind: 'act' as const,
                freeCarryOverBlock: false,
                gatheringKiSegments: profile.usesKi ? 0 : c.gatheringKiSegments,
                aimSeconds: 0,
                carryoverDefense: 0,
                combinationActive: parsed.combination,
              }
            : c
        )
      ),
    };
  }

  // Record a clean single log entry for the sequence
  if (logSummaryParts.length > 0) {
    session = {
      ...session,
      log: [
        makeLogEntry(session, attacker.name, logSummaryParts.join(' → ')),
        ...(session.log || []),
      ].slice(0, 60),
    };
  }

  // Auto-advance if End Turn was requested and sequence wasn't already interrupted by a faster actor
  if (parsed.endTurn && !interruptedBy) {
    const adv = advanceCorpsSegmentOrRound(session, { jumpToNextActiveSegment: true });
    session = adv.session;
    if (adv.wrappedNewSecond) {
      resultLines.push(
        `⏱️ **Second ${session.round} begins** (+1s → ${formatCombatClock(session.elapsedSeconds)}) · Top Seg **${session.currentSegment}**`
      );
    }
  } else if (!interruptedBy) {
    session = autoAdvanceEmptySegmentWithinRound(session);
  }

  const titlePrefix =
    parsed.combination || parsed.steps.length > 1
      ? `⚔️ ${attacker.name} — ${parsed.combination ? 'Combo' : 'Sequence'}`
      : `⚔️ ${attacker.name} — ${parsed.steps[0]?.label || 'Turn Ended'}`;

  saveChannelCombatSession(channelId, session, linkKey, {
    label: `${attacker.name}: ${opts.actions.trim() || 'Turn Ended'}`,
    sheetMutations: sequenceSheetMutations,
  });

  return formatCompactActionReply(
    session,
    discordUserId,
    titlePrefix,
    resultLines.length > 0 ? resultLines : [`⏭️ **${attacker.name}** ended their turn.`],
    hasAttack ? 0xdc2626 : 0x0284c7
  );
}

// ── COMPONENT & MODAL HANDLERS (PARTY SCOPE + ATTACK POPUP) ─────────────────

export async function handleCombatComponentInteraction(opts: {
  channelId: string;
  discordUserId: string;
  customId: string;
  values?: string[];
  botToken?: string;
}): Promise<DiscordCombatReply | null> {
  const { channelId, discordUserId, customId, values, botToken } = opts;

  // 1) Start Combat Scope Picker: corps_cbt_scope:<promptId>:<solo|private|party[:partyCode]>
  if (customId.startsWith('corps_cbt_scope:')) {
    const parts = customId.split(':');
    const promptId = parts[1] || '';
    const scopeKind = parts[2] || '';
    const partyCode = parts[3] || '';
    const prompt = startPrompts.get(promptId);
    if (!prompt || prompt.resolved) {
      return {
        ephemeral: true,
        updateMessage: true,
        content: 'That combat start prompt already expired or was used. Run `/corps combat start` again.',
        components: [],
      };
    }
    if (prompt.ownerDiscordId !== discordUserId) {
      return {
        ephemeral: true,
        content: 'Only the user who started this combat can choose its link.',
      };
    }
    prompt.resolved = true;
    startPrompts.delete(promptId);

    const party =
      scopeKind === 'party'
        ? prompt.parties.find((p) => p.partyCode === partyCode) || {
            partyCode,
            partyName: partyCode,
            charIds: [],
          }
        : undefined;

    const reply = createCombatSessionFromChoice({
      channelId: prompt.channelId || channelId,
      discordUserId,
      linkKey: prompt.linkKey,
      char: prompt.char,
      scope:
        scopeKind === 'party' ? 'party' : scopeKind === 'private' ? 'private' : 'solo',
      party,
    });
    // Return public channel message (updateMessage: false, ephemeral: false unless private)
    return {
      ...reply,
      ephemeral: scopeKind === 'private',
      updateMessage: false,
    };
  }

  // 2) Attack Setup Popup interactions: corps_atk_<op>:<draftId>
  if (customId.startsWith('corps_atk_')) {
    const colonIdx = customId.indexOf(':');
    const op = colonIdx > 0 ? customId.slice('corps_atk_'.length, colonIdx) : '';
    const draftId = colonIdx > 0 ? customId.slice(colonIdx + 1) : '';
    const draft = attackDrafts.get(draftId);

    if (!draft || draft.resolved) {
      return {
        ephemeral: true,
        updateMessage: true,
        content: 'This attack setup has already been resolved or expired.',
        embeds: [],
        components: [],
      };
    }
    if (draft.ownerDiscordId !== discordUserId) {
      return {
        ephemeral: true,
        content: 'Only the attacker who opened this setup can modify or resolve it.',
      };
    }

    const session = getChannelCombatSession(draft.channelId || channelId);
    if (!session || !session.active) {
      draft.resolved = true;
      attackDrafts.delete(draftId);
      return {
        ephemeral: true,
        updateMessage: true,
        content: 'Combat is no longer active in this channel.',
        embeds: [],
        components: [],
      };
    }

    if (op === 'cancel') {
      draft.resolved = true;
      attackDrafts.delete(draftId);
      return {
        ephemeral: true,
        updateMessage: true,
        content: 'Attack cancelled.',
        embeds: [],
        components: [],
      };
    }

    if (op === 'tgt') {
      const picked = values?.[0] || '__custom__';
      draft.targetId = picked;
      if (picked === '__custom__') {
        draft.targetName = 'Custom Target (Base Def 2)';
      } else {
        const found = session.combatants.find((c) => c.id === picked);
        draft.targetName = found ? found.name : 'Custom Target';
      }
      return buildAttackPopupReply(session, draft, true);
    }

    if (op === 'loc') {
      draft.hitLocation = values?.[0] || 'random';
      return buildAttackPopupReply(session, draft, true);
    }

    if (op === 'ext') {
      const raw = values?.[0] || '0:non_lethal';
      const [numStr, typeStr] = raw.split(':');
      draft.extraDiff = Math.max(0, Math.min(10, parseInt(numStr || '0', 10) || 0));
      draft.extraType = typeStr === 'lethal' ? 'lethal' : 'non_lethal';
      return buildAttackPopupReply(session, draft, true);
    }

    if (op === 'mod') {
      // Open Discord Modal (type 9) for custom hit-loc roll modifier, custom extra diff, and misc diff
      return {
        modal: {
          custom_id: `corps_atk_modal:${draft.id}`,
          title: 'Custom Hit Mod & Difficulty',
          components: [
            {
              type: 1,
              components: [
                {
                  type: 4, // TEXT_INPUT
                  custom_id: 'hit_mod',
                  label: 'Hit Location 1d10 Mod (e.g. -1, 0, +1)',
                  style: 1,
                  required: false,
                  max_length: 6,
                  value: draft.hitModOverride !== null ? String(draft.hitModOverride) : '',
                  placeholder: 'Leave blank for weapon default (-1 punch/knife, +1 kick)',
                },
              ],
            },
            {
              type: 1,
              components: [
                {
                  type: 4,
                  custom_id: 'extra_diff',
                  label: 'Extra Diff for Increased Damage (e.g. 2 NL, 3 LT)',
                  style: 1,
                  required: false,
                  max_length: 16,
                  value:
                    draft.extraDiff > 0
                      ? `${draft.extraDiff} ${draft.extraType === 'lethal' ? 'LT' : 'NL'}`
                      : '0',
                  placeholder: '0, 2 NL, 3 LT',
                },
              ],
            },
            {
              type: 1,
              components: [
                {
                  type: 4,
                  custom_id: 'misc_diff',
                  label: 'Misc Difficulty Mod (e.g. -1, +2)',
                  style: 1,
                  required: false,
                  max_length: 6,
                  value: String(draft.miscDiff || 0),
                  placeholder: '0',
                },
              ],
            },
          ],
        },
      };
    }

    if (op === 'go') {
      draft.resolved = true;
      attackDrafts.delete(draftId);
      const result = await executeDiscordCombatSequence({
        channelId: draft.channelId || channelId,
        discordUserId,
        linkKey: draft.linkKey,
        botToken,
        char: draft.attackerChar,
        actions: draft.rawActions,
        combination: draft.combination,
        forcedTargetId: draft.targetId,
        hitLocation: draft.hitLocation,
        extraDiff: draft.extraDiff,
        extraType: draft.extraType,
        hitModOverride: draft.hitModOverride,
        miscDiff: draft.miscDiff,
        endTurn: draft.endTurn,
        skipPopup: true,
      });
      return {
        ...result,
        ephemeral: false,
        updateMessage: false,
      };
    }
  }

  return null;
}

export function handleCombatModalSubmit(opts: {
  channelId: string;
  discordUserId: string;
  customId: string;
  fields: Record<string, string>;
}): DiscordCombatReply | null {
  const { channelId, discordUserId, customId, fields } = opts;
  if (!customId.startsWith('corps_atk_modal:')) return null;
  const draftId = customId.slice('corps_atk_modal:'.length);
  const draft = attackDrafts.get(draftId);
  if (!draft || draft.resolved) {
    return {
      ephemeral: true,
      content: 'That attack setup expired or was already resolved.',
    };
  }
  if (draft.ownerDiscordId !== discordUserId) {
    return {
      ephemeral: true,
      content: 'Only the attacker who opened this setup can edit it.',
    };
  }

  const rawHitMod = (fields.hit_mod || '').trim();
  if (!rawHitMod) {
    draft.hitModOverride = null;
  } else {
    const parsed = parseInt(rawHitMod, 10);
    if (Number.isFinite(parsed)) {
      draft.hitModOverride = Math.max(-9, Math.min(9, parsed));
    }
  }

  const rawExt = (fields.extra_diff || '').trim();
  if (rawExt) {
    const m = /^(\d+)\s*(LT|NL|LETHAL|NON[- ]?LETHAL)?$/i.exec(rawExt);
    if (m) {
      draft.extraDiff = Math.max(0, Math.min(10, parseInt(m[1], 10)));
      if (m[2]) {
        draft.extraType = /^lt|lethal/i.test(m[2]) ? 'lethal' : 'non_lethal';
      }
    }
  }

  const rawMisc = (fields.misc_diff || '').trim();
  if (rawMisc) {
    const parsed = parseInt(rawMisc, 10);
    if (Number.isFinite(parsed)) {
      draft.miscDiff = Math.max(-10, Math.min(10, parsed));
    }
  }

  const session = getChannelCombatSession(draft.channelId || channelId);
  if (!session || !session.active) {
    return { ephemeral: true, content: 'Combat is no longer active in this channel.' };
  }
  return buildAttackPopupReply(session, draft, true);
}

// ── CORE COMBAT SUBCOMMANDS (GO, NEXT, STATUS, LOG, ADD, PRIVATE, END, DEFENSE) ──

export async function executeDiscordCombatCommand(opts: {
  channelId: string;
  discordUserId: string;
  linkKey?: string;
  botToken?: string;
  char: SyncedDiscordCharacter | null;
  args: string;
  actorNameOverride?: string | null;
}): Promise<DiscordCombatReply> {
  const { channelId, discordUserId, linkKey, botToken, char, args, actorNameOverride } = opts;
  const trimmed = args.trim();
  const parts = trimmed ? trimmed.split(/\s+/) : [];
  const sub = (parts[0] || 'status').toLowerCase();
  const rest = parts.slice(1).join(' ').trim();

  if (sub === 'start' || sub === 'begin' || sub === 'new') {
    const isPrivate = /\bprivate\b/i.test(rest);
    const isSolo = /\bsolo\b/i.test(rest);
    const isParty = /\bparty\b/i.test(rest);
    const codeMatch = /\bparty\s+([A-Z0-9-]{4,32})\b/i.exec(rest);
    return executeDiscordCombatStart({
      channelId,
      discordUserId,
      linkKey,
      char,
      scope: isPrivate ? 'private' : isSolo ? 'solo' : isParty ? 'party' : undefined,
      partyCode: codeMatch?.[1],
      isPrivate,
    });
  }

  if (sub === 'undo' || sub === 'back' || sub === 'revert') {
    return executeDiscordCombatUndo({ channelId, discordUserId, linkKey });
  }

  if (sub === 'redo') {
    return executeDiscordCombatRedo({ channelId, discordUserId, linkKey });
  }

  const session = getChannelCombatSession(channelId);
  if (!session || !session.active) {
    return {
      content:
        'No active combat in this channel. Start one with `/combat start` (or run `/combat undo` if combat was just ended)!',
    };
  }

  const isGm = Boolean(session.gmUid && session.gmUid === discordUserId);

  if (sub === 'status' || sub === 'show' || sub === 'order') {
    return formatCombatBoardEmbed(session, discordUserId);
  }

  if (sub === 'log' || sub === 'history') {
    const filtered = filterCombatSessionForViewer(session, discordUserId, isGm);
    if (filtered.hiddenEntirely) {
      return { ephemeral: true, content: '🔒 GM Private Encounter is active — combat log is hidden.' };
    }
    const entries = (filtered.visibleLog || []).slice(0, 12);
    return {
      embeds: [
        {
          title: `📜 Combat Log (Last ${entries.length} entries)`,
          description:
            entries.length > 0
              ? entries
                  .map((l) => `• \`S${l.round}.${l.segment}\` **${l.actorName}**: ${l.text}`)
                  .join('\n')
                  .slice(0, 3900)
              : '_No combat log entries yet._',
          color: 0x475569,
          footer: { text: buildCompactTurnStatusBar(session, discordUserId) },
        },
      ],
    };
  }

  if (sub === 'skill' || sub === 'join') {
    return executeDiscordInitCommand({
      channelId,
      discordUserId,
      linkKey,
      char,
      args: rest || 'Default',
    });
  }

  if (sub === 'go' || sub === 'lock' || sub === 'fight') {
    if (session.combatants.length === 0) {
      return {
        content:
          'No combatants have joined yet! Players run `/corps init` or GM runs `/corps combat add`.',
      };
    }
    const { session: started, firstActors } = startCorpsCombatRound(session);
    saveChannelCombatSession(channelId, started, linkKey);
    const firstMsg =
      firstActors.length > 0
        ? `🚨 **Second ${started.round} begins at Segment ${started.currentSegment}!** **ACTS FIRST:** ${firstActors.map((a) => `**${a.name}**`).join(', ')}`
        : `🚨 **Second ${started.round} begins!**`;
    return formatCombatBoardEmbed(started, discordUserId, firstMsg);
  }

  if (sub === 'next' || sub === 'advance' || sub === 'step') {
    const { session: next, wrappedNewSecond, activeActors } = advanceCorpsSegmentOrRound(session, {
      jumpToNextActiveSegment: true,
    });
    saveChannelCombatSession(channelId, next, linkKey);
    const lines: string[] = [];
    if (wrappedNewSecond) {
      lines.push(
        `⏱️ **Second ${next.round}** (+1s → Clock **${formatCombatClock(next.elapsedSeconds)}**) · Top Segment **${next.currentSegment}**`
      );
    }
    if (activeActors.length > 0) {
      lines.push(
        `🎯 **ACTS NOW (Seg ${next.currentSegment}):** ${activeActors.map((a) => `**${a.name}**`).join(', ')}`
      );
    } else {
      lines.push(`⏭️ Advanced to **Segment ${next.currentSegment}**.`);
    }
    return formatCompactActionReply(
      next,
      discordUserId,
      wrappedNewSecond ? `⏱️ Second ${next.round} · Seg ${next.currentSegment}` : `▶ Segment ${next.currentSegment}`,
      lines,
      wrappedNewSecond ? 0xd97706 : 0x0284c7
    );
  }

  if (sub === 'add') {
    const m = /^(?:"([^"]+)"|(\S+))(?:\s+(\d+))?(.*)$/.exec(rest);
    if (!m) {
      return {
        content: 'Usage: `/corps combat add name:"Street Thug" skill:6`',
      };
    }
    const name = (m[1] || m[2] || 'NPC').trim();
    const skillLv = m[3] ? Math.max(0, Math.min(30, parseInt(m[3], 10))) : 5;
    const flags = (m[4] || '').toLowerCase();
    const role: CorpsCombatantState['role'] = /\bally\b/.test(flags)
      ? 'ally'
      : /\bnpc\b/.test(flags)
        ? 'npc'
        : 'enemy';
    const hiddenFromPlayers = /\bhidden\b|\bprivate\b/.test(flags);
    const soakM = /\bsoak\s*(\d+)\b/.exec(flags);
    const btM = /\bbt\s*(\d+)\b/.exec(flags);
    const sizeM = /\bsize\s*([+-]?\d+)\b/.exec(flags);
    const npc = createDefaultCombatant({
      id: `npc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      name,
      role,
      ownerUid: discordUserId,
      openingSkillName: 'Combat Skill',
      openingSkillLevel: skillLv,
      blockSkill: skillLv,
      baseDefense: 2,
      armorSoak: soakM ? Math.min(50, parseInt(soakM[1], 10)) : 0,
      armorBt: btM ? Math.min(50, parseInt(btM[1], 10)) : 0,
      sizeDefMod: sizeM ? Math.max(-10, Math.min(10, parseInt(sizeM[1], 10))) : 0,
      skillDeclared: true,
      hiddenFromPlayers,
    });
    const nextCombatants = sortCorpsCombatants([...session.combatants, npc]);
    const maxSeg = nextCombatants.reduce((mx, c) => Math.max(mx, c.initiative), 0);
    const nextSession: CorpsCombatSession = {
      ...session,
      gmPrivateMode: session.gmPrivateMode || hiddenFromPlayers,
      combatants: nextCombatants,
      maxSegment: Math.max(session.maxSegment, maxSeg),
      log: [
        makeLogEntry(
          session,
          'Combat',
          hiddenFromPlayers
            ? `Added hidden ${role}: ${name} (Init ${npc.initiative})`
            : `Added ${role} ${name} (Skill ${skillLv} → Init ${npc.initiative})`,
          hiddenFromPlayers
        ),
        ...(session.log || []),
      ].slice(0, 60),
    };
    saveChannelCombatSession(channelId, nextSession, linkKey);
    if (hiddenFromPlayers) {
      return {
        content: `👁️ Added **hidden** ${role} **${name}** (Init **${npc.initiative}**).`,
        ephemeral: true,
      };
    }
    return formatCompactActionReply(
      nextSession,
      discordUserId,
      `➕ Added ${name}`,
      [
        `Role: **${role}** · Init **${npc.initiative}** · Def **${computeCombatantDefenses(npc).modifiedDef}**${npc.armorSoak ? ` · Armor ${npc.armorSoak}/${npc.armorBt ?? 0}` : ''}`,
      ],
      0x10b981
    );
  }

  if (sub === 'private' || sub === 'gmprivate') {
    if (!isGm) {
      return { content: 'Only the GM who started this combat can toggle GM Private Mode.' };
    }
    const mode = rest.toLowerCase();
    let hideAll = !session.hideEntireCombatFromPlayers;
    if (mode === 'off' || mode === 'public' || mode === 'reveal') hideAll = false;
    else if (mode === 'on' || mode === 'hideall') hideAll = true;
    const nextSession: CorpsCombatSession = {
      ...session,
      gmPrivateMode: hideAll || session.combatants.some((c) => c.hiddenFromPlayers),
      hideEntireCombatFromPlayers: hideAll,
      log: [
        makeLogEntry(
          session,
          'Combat',
          hideAll
            ? 'Enabled Private Combat Mode (hidden from players).'
            : 'Revealed combat tracker to players.',
          hideAll
        ),
        ...(session.log || []),
      ].slice(0, 60),
    };
    saveChannelCombatSession(channelId, nextSession, linkKey);
    return {
      content: hideAll
        ? '🔒 **GM Private Mode ON** — Players cannot see combat details or NPCs.'
        : '🔓 **GM Private Mode OFF** — Visible combatants are now shown to all players.',
      ephemeral: hideAll,
    };
  }

  if (sub === 'end' || sub === 'stop' || sub === 'clear') {
    const duration = formatCombatClock(session.elapsedSeconds);
    const rounds = session.round;
    clearChannelCombatSession(channelId, session, linkKey);
    return {
      embeds: [
        {
          title: '🏁 Combat Ended',
          description: `Concluded after **${rounds} second${rounds === 1 ? '' : 's'}** (⏱️ **${duration}** elapsed).`,
          color: 0x10b981,
        },
      ],
    };
  }

  if (sub === 'single' || sub === 'combo' || sub === 'attack') {
    return executeDiscordCombatSequence({
      channelId,
      discordUserId,
      linkKey,
      botToken,
      char,
      actions: rest || 'Punch',
      combination: sub === 'combo',
    });
  }

  const target = findMyCombatant(session, discordUserId, char, actorNameOverride);
  if (!target) {
    return {
      content: 'You are not in this combat yet. Join first with `/corps init`!',
    };
  }

  if (sub === 'act' || sub === 'action') {
    const turnBlock = checkCombatantTurnEligibility(session, target, { allowHeldInterrupt: true });
    if (turnBlock) return turnBlock;
    let nextSession = recordCombatantAction(session, target.id, rest || 'Action', {
      releaseKi: target.gatheringKiSegments > 0,
    });
    nextSession = autoAdvanceEmptySegmentWithinRound(nextSession);
    saveChannelCombatSession(channelId, nextSession, linkKey, {
      label: `${target.name}: ${rest || 'Action'}`,
    });
    const updated = nextSession.combatants.find((c) => c.id === target.id);
    const mPen = computeMultiActionDiffPenalty(updated?.actionsTakenThisTurn || 0);
    return formatCompactActionReply(
      nextSession,
      discordUserId,
      `⚡ ${target.name} — ${rest || 'Action'}`,
      [
        `Next eligible segment: **${updated?.nextActionSegment ?? 'Done'}**${mPen > 0 ? ` · Next action Diff **+${mPen}**` : ''}`,
      ]
    );
  }

  if (sub === 'ki' || sub === 'gather' || sub === 'gatherki') {
    const reset = rest.toLowerCase() === 'reset' || rest.toLowerCase() === '0';
    if (reset) {
      const nextSession: CorpsCombatSession = {
        ...session,
        combatants: session.combatants.map((c) =>
          c.id === target.id ? { ...c, gatheringKiSegments: 0 } : c
        ),
        log: [makeLogEntry(session, target.name, 'Released Gathering Ki.'), ...(session.log || [])].slice(0, 60),
      };
      saveChannelCombatSession(channelId, nextSession, linkKey, {
        label: `${target.name}: Released Ki`,
      });
      return formatCompactActionReply(nextSession, discordUserId, `🔥 ${target.name} — Released Ki`, [
        'Gathering Ki reset to **0**.',
      ]);
    }
    const countMatch = /\b(\d+)\b/.exec(rest);
    const count = countMatch ? Math.max(1, Math.min(12, parseInt(countMatch[1], 10))) : 1;
    const endTurn = /\bend\b/i.test(rest);
    return executeDiscordCombatSequence({
      channelId,
      discordUserId,
      linkKey,
      botToken,
      char,
      actions: `Gather Ki x${count}`,
      endTurn,
      skipPopup: true,
      actorNameOverride,
    });
  }

  if (sub === 'dodge' || sub === 'retreat') {
    let mode: CorpsCombatDefenseMode = sub === 'retreat' ? 'retreat' : 'dodge';
    const r = rest.toLowerCase();
    if (r === 'off' || r === 'none') mode = 'none';
    else if (r.includes('martial')) mode = 'martial_dodge';
    else if (r.includes('retreat')) mode = 'retreat';

    if (mode !== 'none') {
      const turnBlock = checkCombatantTurnEligibility(session, target, { allowHeldInterrupt: true });
      if (turnBlock) return turnBlock;
    }

    const nextSeg =
      mode !== 'none'
        ? session.currentSegment - 2 < 0
          ? null
          : session.currentSegment - 2
        : target.nextActionSegment;

    let nextSession: CorpsCombatSession = {
      ...session,
      combatants: sortCorpsCombatants(
        session.combatants.map((c) =>
          c.id === target.id
            ? {
                ...c,
                defenseMode: mode,
                ...(mode !== 'none'
                  ? {
                      lastActionKind: 'dodge' as const,
                      holdingAction: true,
                      actionsTakenThisTurn: c.actionsTakenThisTurn + 1,
                      nextActionSegment: nextSeg,
                    }
                  : {}),
              }
            : c
        )
      ),
      log: [makeLogEntry(session, target.name, `Dodge → ${mode}`), ...(session.log || [])].slice(0, 60),
    };
    if (mode !== 'none') {
      nextSession = autoAdvanceEmptySegmentWithinRound(nextSession);
    }
    saveChannelCombatSession(channelId, nextSession, linkKey, {
      label: `${target.name}: ${mode.toUpperCase()}`,
    });
    const after = nextSession.combatants.find((c) => c.id === target.id)!;
    const defs = computeCombatantDefenses(after);
    return formatCompactActionReply(nextSession, discordUserId, `🛡️ ${target.name} — ${mode.toUpperCase()}`, [
      `Active Defense: **${defs.summary}** (Mod Def **${defs.modifiedDef}**)`,
    ]);
  }

  if (sub === 'block' || sub === 'parry' || sub === 'called_block') {
    let mode: CorpsCombatWeaponDefense =
      sub === 'parry' ? 'parry' : sub === 'called_block' ? 'called_block' : 'block';
    const r = rest.toLowerCase();
    let calledLoc = '';
    if (r === 'off' || r === 'none') mode = 'none';
    else if (r.includes('called')) {
      mode = 'called_block';
      calledLoc = rest.replace(/called\s*(?:block)?/i, '').trim() || 'torso';
    } else if (sub === 'called_block') {
      calledLoc = rest.trim() || 'torso';
    } else if (r.includes('parry')) mode = 'parry';

    if (mode === 'none') {
      const nextSession: CorpsCombatSession = {
        ...session,
        combatants: session.combatants.map((c) =>
          c.id === target.id ? { ...c, weaponDefense: 'none', calledBlockLocation: '' } : c
        ),
        log: [makeLogEntry(session, target.name, 'Cleared Block/Parry.'), ...(session.log || [])].slice(0, 60),
      };
      saveChannelCombatSession(channelId, nextSession, linkKey, {
        label: `${target.name}: Cleared Block/Parry`,
      });
      return formatCompactActionReply(nextSession, discordUserId, `⚔️ ${target.name} — Cleared Block/Parry`, [
        'Weapon defense cleared.',
      ]);
    }

    const turnBlock = checkCombatantTurnEligibility(session, target, {
      allowHeldInterrupt: true,
      allowFreeCarryOverBlock: true,
    });
    if (turnBlock) return turnBlock;

    const usedFree = Boolean(target.freeCarryOverBlock);
    let nextSession = recordCombatantAction(
      session,
      target.id,
      usedFree
        ? `Used FREE carry-over ${mode.toUpperCase()}${calledLoc ? ` (${calledLoc})` : ''}`
        : `Set ${mode.toUpperCase()}${calledLoc ? ` (${calledLoc})` : ''}`,
      { block: true, blockMode: mode }
    );
    if (calledLoc) {
      nextSession = {
        ...nextSession,
        combatants: nextSession.combatants.map((c) =>
          c.id === target.id ? { ...c, calledBlockLocation: calledLoc } : c
        ),
      };
    }
    nextSession = autoAdvanceEmptySegmentWithinRound(nextSession);
    saveChannelCombatSession(channelId, nextSession, linkKey, {
      label: `${target.name}: ${mode.toUpperCase()}`,
    });
    const after = nextSession.combatants.find((c) => c.id === target.id)!;
    const defs = computeCombatantDefenses(after);
    return formatCompactActionReply(
      nextSession,
      discordUserId,
      `⚔️ ${target.name} — ${mode.replace('_', ' ').toUpperCase()}${calledLoc ? ` (${calledLoc})` : ''}`,
      [
        usedFree
          ? `Used **FREE carry-over** block (0 penalty) · ${defs.summary}`
          : `${defs.summary} · Carries over +2 Init & Free Block next round if last action.`,
      ]
    );
  }

  if (sub === 'hold') {
    const nextHold = !target.holdingAction;
    if (nextHold) {
      const turnBlock = checkCombatantTurnEligibility(session, target, { allowHeldInterrupt: true });
      if (turnBlock) return turnBlock;
    }
    let nextSession = nextHold
      ? recordCombatantAction(session, target.id, 'Holds action (+2 Init next second if unused)', { hold: true })
      : {
          ...session,
          combatants: session.combatants.map((c) =>
            c.id === target.id ? { ...c, holdingAction: false } : c
          ),
          log: [makeLogEntry(session, target.name, 'Released Held action.'), ...(session.log || [])].slice(0, 60),
        };
    if (nextHold) {
      nextSession = autoAdvanceEmptySegmentWithinRound(nextSession);
    }
    saveChannelCombatSession(channelId, nextSession, linkKey, {
      label: `${target.name}: ${nextHold ? 'Hold' : 'Released Hold'}`,
    });
    return formatCompactActionReply(
      nextSession,
      discordUserId,
      nextHold ? `✋ ${target.name} — Holding` : `▶ ${target.name} — Released Hold`,
      [nextHold ? '+2 Init next second if action goes unspent.' : 'Held action released.']
    );
  }

  if (sub === 'aim' || sub === 'brace') {
    const reset = rest.toLowerCase() === 'off' || rest.toLowerCase() === '0';
    if (reset) {
      const nextSession: CorpsCombatSession = {
        ...session,
        combatants: session.combatants.map((c) =>
          c.id === target.id ? { ...c, aimSeconds: 0, braced: false } : c
        ),
        log: [makeLogEntry(session, target.name, 'Cleared Aim/Brace.'), ...(session.log || [])].slice(0, 60),
      };
      saveChannelCombatSession(channelId, nextSession, linkKey, {
        label: `${target.name}: Cleared Aim`,
      });
      return formatCompactActionReply(nextSession, discordUserId, `🎯 ${target.name} — Aim Cleared`, [
        'Aim/Brace reset to 0s.',
      ]);
    }
    const turnBlock = checkCombatantTurnEligibility(session, target, { allowHeldInterrupt: true });
    if (turnBlock) return turnBlock;
    let nextSession = recordCombatantAction(session, target.id, 'Aims / Braces (+1s)', { aim: true });
    nextSession = autoAdvanceEmptySegmentWithinRound(nextSession);
    saveChannelCombatSession(channelId, nextSession, linkKey, {
      label: `${target.name}: Aim`,
    });
    const updated = nextSession.combatants.find((c) => c.id === target.id);
    const secs = updated?.aimSeconds || 1;
    return formatCompactActionReply(nextSession, discordUserId, `🎯 ${target.name} — Aiming (${secs}s)`, [
      `Aim bonus: **−${computeAimBonus(secs)} Diff** on next ranged attack.`,
    ]);
  }

  if (sub === 'stance') {
    const turnBlock = checkCombatantTurnEligibility(session, target, { allowHeldInterrupt: true });
    if (turnBlock) return turnBlock;
    const r = rest.toLowerCase();
    const stance: CorpsCombatStance =
      r.startsWith('prone')
        ? 'prone'
        : r.startsWith('kneel')
          ? 'kneeling'
          : r.startsWith('run')
            ? 'running'
            : 'standing';
    const nextSession: CorpsCombatSession = {
      ...session,
      combatants: session.combatants.map((c) =>
        c.id === target.id ? { ...c, stance } : c
      ),
      log: [makeLogEntry(session, target.name, `Stance → ${CORPS_STANCE_META[stance].label}`), ...(session.log || [])].slice(0, 60),
    };
    saveChannelCombatSession(channelId, nextSession, linkKey, {
      label: `${target.name}: Stance ${CORPS_STANCE_META[stance].label}`,
    });
    return formatCompactActionReply(
      nextSession,
      discordUserId,
      `🧍 ${target.name} — ${CORPS_STANCE_META[stance].label}`,
      [CORPS_STANCE_META[stance].moveNote]
    );
  }

  if (sub === 'cond' || sub === 'condition' || sub === 'status_effect') {
    const q = rest.toLowerCase().replace(/\s+/g, '_');
    if (q === 'clear' || q === 'none') {
      const nextSession: CorpsCombatSession = {
        ...session,
        combatants: session.combatants.map((c) =>
          c.id === target.id ? { ...c, conditions: [], status: 'active' } : c
        ),
        log: [makeLogEntry(session, target.name, 'Cleared all combat conditions.'), ...(session.log || [])].slice(0, 60),
      };
      saveChannelCombatSession(channelId, nextSession, linkKey);
      return formatCompactActionReply(nextSession, discordUserId, `✅ ${target.name} — Conditions Cleared`, [
        'All combat conditions removed.',
      ], 0x10b981);
    }
    const preset = CORPS_CONDITION_PRESETS.find(
      (p) => p.kind === q || p.label.toLowerCase().includes(rest.toLowerCase())
    );
    if (!preset) {
      return {
        content: `Unknown condition \`${rest || '(empty)'}\`. Try: ${CORPS_CONDITION_PRESETS.map((p) => `\`${p.kind}\``).join(', ')}, or \`clear\`.`,
      };
    }
    const existing = target.conditions || [];
    const has = existing.some((c) => c.kind === preset.kind);
    const nextConds: CorpsCombatCondition[] = has
      ? existing.filter((c) => c.kind !== preset.kind)
      : [
          ...existing,
          {
            id: `cond_${preset.kind}_${Date.now()}`,
            kind: preset.kind,
            label: preset.label,
            penalty: preset.defaultPenalty,
            remainingSec: preset.defaultSec,
            note: preset.note,
          },
        ];
    const nextStatus: CorpsCombatantState['status'] = nextConds.some(
      (c) => c.kind === 'unconscious'
    )
      ? 'unconscious'
      : nextConds.some((c) => c.kind === 'stunned')
        ? 'stunned'
        : 'active';

    const nextSession: CorpsCombatSession = {
      ...session,
      combatants: session.combatants.map((c) =>
        c.id === target.id ? { ...c, conditions: nextConds, status: nextStatus } : c
      ),
      log: [
        makeLogEntry(
          session,
          target.name,
          has ? `Recovered from ${preset.label}.` : `Condition applied: ${preset.label}!`
        ),
        ...(session.log || []),
      ].slice(0, 60),
    };
    saveChannelCombatSession(channelId, nextSession, linkKey);
    return formatCompactActionReply(
      nextSession,
      discordUserId,
      has ? `✅ ${target.name} — Recovered (${preset.label})` : `⚠️ ${target.name} — ${preset.label}`,
      [has ? `Removed **${preset.label}**.` : preset.note],
      has ? 0x10b981 : 0xd97706
    );
  }

  return {
    content:
      'Unknown combat action. Use `/corps combat` subcommands (`start`, `go`, `single`, `combo`, `defense`, `next`, `status`, `log`, `add`, `private`, `end`), or `/corps init`.',
  };
}
