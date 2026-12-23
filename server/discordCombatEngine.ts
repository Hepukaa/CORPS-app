import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { SyncedDiscordCharacter } from './oauthHelpers.ts';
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
  filterCombatSessionForViewer,
  formatCombatClock,
  getActiveSegmentActors,
  recordCombatantAction,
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
  ephemeral?: boolean;
}

const COMBAT_STORE_FILE = path.join(os.tmpdir(), 'corps-workbench-discord-combat.json');

declare global {
  // eslint-disable-next-line no-var
  var __corpsDiscordCombatSessions: Map<string, CorpsCombatSession> | undefined;
  // eslint-disable-next-line no-var
  var __corpsDiscordCombatHydrated: boolean | undefined;
}

const combatSessions: Map<string, CorpsCombatSession> =
  globalThis.__corpsDiscordCombatSessions ?? (globalThis.__corpsDiscordCombatSessions = new Map());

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

function saveChannelCombatSession(channelId: string, session: CorpsCombatSession): void {
  hydrateCombatStoreOnce();
  combatSessions.set(channelId, { ...session, updatedAtMs: Date.now() });
  persistCombatStore();
}

function clearChannelCombatSession(channelId: string): void {
  hydrateCombatStoreOnce();
  combatSessions.delete(channelId);
  persistCombatStore();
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

interface ParsedCorpsStateSnippet {
  attrs?: Record<string, number>;
  hitLocs?: Record<
    string,
    { nl?: number; lt?: number; imp?: number; brokenBone?: boolean }
  >;
  exertion?: number;
  bleedingWounds?: Array<{ location?: string; status?: string; hltLost?: number }>;
  equipment?: Array<{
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
    ammo?: { enabled?: boolean; loaded?: number; capacity?: number };
  }>;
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
} {
  const st = parseCorpsState(char);
  const attrMap = new Map<string, number>();
  for (const r of char.rollables || []) {
    if (r.kind === 'attr') {
      attrMap.set(r.shortName.toUpperCase(), r.level);
      attrMap.set(r.name.toUpperCase(), r.level);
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
  for (const it of st?.equipment || []) {
    if (!it || it.dropped) continue;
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
    exertion: Number(st?.exertion) || 0,
    activeBleeds,
    brokenParts,
    drawnWeapons,
  };
}

/**
 * Rich Discord embed showing a character's combat & core stats (`!corps stats` / `/corps stats`).
 */
export function buildDiscordStatsReply(
  char: SyncedDiscordCharacter,
  channelCombat?: CorpsCombatSession | null
): DiscordCombatReply {
  const sys = char.system || 'CORPS';
  const vitals = extractCharVitals(char);
  const apt = (n: number) => Math.round(n / 4);
  const baseDef = Math.max(1, apt(vitals.agl));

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
      value: `Base Def **${baseDef}** · Dodge **+${baseDef}** · Retreat Base **${vitals.agl}** · Run **${Math.max(1, vitals.agl)} m/s**`,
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
      name: `⚔️ Active Combat State (Sec ${channelCombat?.round} · Seg ${channelCombat?.currentSegment})`,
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
        title: `📊 ${char.name} [${sys}] — Combat & Character Stats`,
        description: char.concept ? char.concept.slice(0, 220) : undefined,
        color: sys === 'CORPS' ? 0x0284c7 : 0xf59e0b,
        fields,
        footer: {
          text: 'Use !corps init "<Skill>" to enter combat · !corps roll <Diff> "<Skill>" to roll',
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
            'The GM has enabled **Private Combat Mode** for this encounter. Combatant details, NPCs, and initiative order are hidden until the GM reveals them.',
          color: 0x64748b,
          footer: { text: `Elapsed Clock: ${formatCombatClock(session.elapsedSeconds)}` },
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
  const firstActor = sorted[0];

  const lines: string[] = [];
  if (visibleSession.phase === 'awaiting_skills' || visibleSession.phase === 'setup') {
    lines.push(
      '📣 **Hey, combat is starting — choose the skill you\'re going to use!**',
      'Use `!corps init "<Skill>" [wpn N] [unready] [held]` (or `/corps init`).',
      'When ready, run `!corps combat go` to start **Second 1** and flag who acts first!'
    );
    if (firstActor) {
      lines.push(
        `\n⚡ **Current Fastest:** **${firstActor.name}** (Init **${firstActor.initiative}** · ${firstActor.openingSkillName || 'Skill'} Lv ${firstActor.openingSkillLevel})`
      );
    }
  } else {
    if (activeActors.length > 0) {
      lines.push(
        `🎯 **ACTS NOW (Seg ${visibleSession.currentSegment}):** ${activeActors
          .map((a) => `**${a.name}** (${a.openingSkillName || 'Action'})`)
          .join(', ')}`
      );
    } else if (visibleSession.currentSegment > 0) {
      lines.push(
        `⏳ **Segment ${visibleSession.currentSegment}:** No actors on this segment — run \`!corps combat next\` to step down.`
      );
    } else {
      lines.push(
        `⏱️ **End of Second ${visibleSession.round}** — run \`!corps combat next\` to start Second ${visibleSession.round + 1} (+1s clock).`
      );
    }
  }

  const rosterLines = sorted.map((c, idx) => {
    const isNow =
      visibleSession.phase === 'in_progress' && activeActors.some((a) => a.id === c.id);
    const defs = computeCombatantDefenses(c);
    const flags: string[] = [];
    if (idx === 0 && visibleSession.phase === 'awaiting_skills') flags.push('🥇 FIRST');
    if (isNow) flags.push('▶ ACTS NOW');
    if (c.hiddenFromPlayers && isGm) flags.push('👁️‍🗨️ HIDDEN');
    if (c.freeCarryOverBlock) flags.push('🛡️ FREE BLOCK');
    if (c.holdingAction) flags.push('✋ HELD');
    if (c.gatheringKiSegments > 0) flags.push(`🔥 Ki+${c.gatheringKiSegments}/${computeGatheringKiCap(c)}`);
    if (c.aimSeconds > 0) flags.push(`🎯 Aim ${c.aimSeconds}s (−${computeAimBonus(c.aimSeconds)})`);
    if (c.defenseMode !== 'none') flags.push(`🛡️ ${c.defenseMode.toUpperCase()}`);
    if (c.weaponDefense !== 'none') flags.push(`⚔️ ${c.weaponDefense.toUpperCase()}`);
    if (c.actionsTakenThisTurn > 0) {
      const mPen = computeMultiActionDiffPenalty(c.actionsTakenThisTurn);
      flags.push(`Act×${c.actionsTakenThisTurn}${mPen > 0 ? ` (+${mPen}D)` : ''}`);
    }
    if (c.stance !== 'standing') flags.push(CORPS_STANCE_META[c.stance].label);
    const condTxt = (c.conditions || []).map((x) => x.label).join(', ');
    if (condTxt) flags.push(`⚠️ ${condTxt}`);
    const woundTxt =
      c.nl > 0 || c.lt > 0 || c.imp > 0
        ? ` | Wnd NL:${c.nl} LT:${c.lt} Imp:${c.imp}`
        : '';
    const flagStr = flags.length > 0 ? ` · ${flags.join(' · ')}` : '';
    const nextSegTxt = c.nextActionSegment === null ? 'Done' : String(c.nextActionSegment);
    return `${isNow ? '**▶ ' : ''}${idx + 1}. ${c.name}${isNow ? '**' : ''} — Init **${c.initiative}** (Next Seg **${nextSegTxt}**) · Def **${defs.modifiedDef}**${woundTxt}${flagStr}`;
  });

  const fields: Array<{ name: string; value: string; inline?: boolean }> = [
    {
      name: `Initiative Order (${sorted.length} combatant${sorted.length === 1 ? '' : 's'})`,
      value:
        rosterLines.length > 0
          ? rosterLines.join('\n').slice(0, 1020)
          : '_No combatants yet. Players run `!corps init "<Skill>"` or GM runs `!corps combat add "Guard" 6`._',
      inline: false,
    },
  ];

  const recentLog = (visibleSession.log || []).slice(0, 4);
  if (recentLog.length > 0) {
    fields.push({
      name: 'Recent Combat Log',
      value: recentLog
        .map((l) => `• [S${l.round}.${l.segment}] **${l.actorName}**: ${l.text}`)
        .join('\n')
        .slice(0, 1000),
      inline: false,
    });
  }

  return {
    content: headline,
    embeds: [
      {
        title: `⚔️ CORPS Combat · Second ${visibleSession.round} · Segment ${visibleSession.currentSegment}/${visibleSession.maxSegment} · ⏱️ ${formatCombatClock(visibleSession.elapsedSeconds)}${visibleSession.gmPrivateMode && isGm ? ' [GM PRIVATE]' : ''}`,
        description: lines.join('\n'),
        color: visibleSession.phase === 'awaiting_skills' ? 0xd97706 : 0xdc2626,
        fields,
        footer: {
          text: 'Commands: !corps init "<Skill>" · !corps combat go | next | act | ki | dodge | block | parry | hold | aim | cond | end',
        },
      },
    ],
  };
}

function findMyCombatant(
  session: CorpsCombatSession,
  discordUserId: string,
  char?: SyncedDiscordCharacter | null
): CorpsCombatantState | undefined {
  if (char) {
    const byChar = session.combatants.find(
      (c) => c.charId === char.id || c.name.toLowerCase() === char.name.toLowerCase()
    );
    if (byChar) return byChar;
  }
  const byOwner = session.combatants.find((c) => c.ownerUid === discordUserId);
  if (byOwner) return byOwner;
  const activeActors = getActiveSegmentActors(session);
  return activeActors[0] ?? session.combatants[0];
}

function makeFreshChannelSession(
  channelId: string,
  gmUid: string,
  opts?: { isPrivate?: boolean; isSolo?: boolean; combatants?: CorpsCombatantState[]; logText?: string }
): CorpsCombatSession {
  const isPrivate = Boolean(opts?.isPrivate);
  const isSolo = Boolean(opts?.isSolo);
  const combatants = opts?.combatants || [];
  const maxSeg = combatants.reduce((mx, c) => Math.max(mx, c.initiative), 0);
  return {
    id: `discord_${channelId}`,
    partyId: channelId,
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
    log: [
      makeLogEntry(
        { round: 1, currentSegment: maxSeg },
        'GM',
        opts?.logText || 'Combat started — choose the skill you are going to use!',
        isPrivate
      ),
    ],
    updatedByUid: gmUid,
    updatedByName: 'Discord',
    updatedAtMs: Date.now(),
  };
}

export function executeDiscordInitCommand(opts: {
  channelId: string;
  discordUserId: string;
  char: SyncedDiscordCharacter | null;
  args: string;
}): DiscordCombatReply {
  const { channelId, discordUserId, char, args } = opts;
  let session = getChannelCombatSession(channelId);
  const trimmed = args.trim();

  if (!trimmed) {
    if (!session || !session.active) {
      return {
        content:
          'No active combat in this channel. Start one with `!corps combat start` (or `/corps combat action:start`), then pick your skill with `!corps init "<Skill>"`!',
      };
    }
    return formatCombatBoardEmbed(session, discordUserId);
  }

  if (!char) {
    return {
      content:
        'Select a character first (`!corps "Name" select`) or pass a character name (`!corps "Name" init "Handgun"`) so I can calculate your CORPS Initiative!',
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

  let updatedCombatants: CorpsCombatantState[];
  if (existingIdx >= 0) {
    updatedCombatants = session.combatants.map((c, idx) =>
      idx === existingIdx
        ? {
            ...c,
            ownerUid: discordUserId,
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
      charId: char.id,
      aglAttr: vitals.agl,
      baseDefense: Math.max(1, Math.round(vitals.agl / 4)),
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
    ].slice(0, 40),
  };
  saveChannelCombatSession(channelId, nextSession);

  const fastest = sorted[0];
  const headline =
    fastest && fastest.name === char.name
      ? `⚡ **${char.name}** locked **${openingSkillName} (Lv ${openingSkillLevel})** → Init **${initVal}** — **currently ACTS FIRST!**`
      : `✅ **${char.name}** locked **${openingSkillName} (Lv ${openingSkillLevel})** → Init **${initVal}** (Fastest so far: **${fastest?.name}** at **${fastest?.initiative}**).`;

  return formatCombatBoardEmbed(nextSession, discordUserId, headline);
}

export function executeDiscordCombatCommand(opts: {
  channelId: string;
  discordUserId: string;
  char: SyncedDiscordCharacter | null;
  args: string;
}): DiscordCombatReply {
  const { channelId, discordUserId, char, args } = opts;
  const trimmed = args.trim();
  const parts = trimmed ? trimmed.split(/\s+/) : [];
  const sub = (parts[0] || 'status').toLowerCase();
  const rest = parts.slice(1).join(' ').trim();

  if (sub === 'start' || sub === 'begin' || sub === 'new') {
    const isPrivate = /\bprivate\b/i.test(rest);
    const isSolo = /\bsolo\b/i.test(rest);
    const combatants: CorpsCombatantState[] = [];
    if (isSolo && char) {
      const vitals = extractCharVitals(char);
      combatants.push(
        createDefaultCombatant({
          id: `pc_${char.id}`,
          name: char.name,
          role: 'pc',
          ownerUid: discordUserId,
          charId: char.id,
          aglAttr: vitals.agl,
          baseDefense: Math.max(1, Math.round(vitals.agl / 4)),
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
      combatants,
      logText: isPrivate
        ? 'GM started a Private Combat encounter.'
        : 'Combat started — choose the skill you are going to use!',
    });
    saveChannelCombatSession(channelId, fresh);
    return formatCombatBoardEmbed(
      fresh,
      discordUserId,
      isPrivate
        ? '🔒 **GM Private Combat started!** Add NPCs with `!corps combat add "Name" 6 hidden` or reveal later with `!corps combat private off`.'
        : '⚔️ **Hey, combat is starting — choose the skill you\'re going to use!** Run `!corps init "<Skill>"` (or `/corps init`).'
    );
  }

  const session = getChannelCombatSession(channelId);
  if (!session || !session.active) {
    return {
      content:
        'No active combat in this channel. Start one with `!corps combat start` (or `!corps combat start private` for GM Private Mode)!',
    };
  }

  const isGm = Boolean(session.gmUid && session.gmUid === discordUserId);

  if (sub === 'status' || sub === 'show' || sub === 'order') {
    return formatCombatBoardEmbed(session, discordUserId);
  }

  if (sub === 'skill' || sub === 'join') {
    return executeDiscordInitCommand({
      channelId,
      discordUserId,
      char,
      args: rest || 'Default',
    });
  }

  if (sub === 'go' || sub === 'lock' || sub === 'fight') {
    if (session.combatants.length === 0) {
      return {
        content:
          'No combatants have joined yet! Have players run `!corps init "<Skill>"` or add an NPC with `!corps combat add "Thug" 5`.',
      };
    }
    const { session: started, firstActors } = startCorpsCombatRound(session);
    saveChannelCombatSession(channelId, started);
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
    saveChannelCombatSession(channelId, next);
    const msg = wrappedNewSecond
      ? `⏱️ **Second ${next.round} starts** (+1s → Clock ${formatCombatClock(next.elapsedSeconds)}) · Seg **${next.currentSegment}** · **ACTS FIRST:** ${activeActors.map((a) => `**${a.name}**`).join(', ') || 'None'}`
      : activeActors.length > 0
        ? `▶ **Segment ${next.currentSegment}** — **ACTS NOW:** ${activeActors.map((a) => `**${a.name}**`).join(', ')}`
        : `⏭️ Advanced to **Segment ${next.currentSegment}**.`;
    return formatCombatBoardEmbed(next, discordUserId, msg);
  }

  if (sub === 'add') {
    const m = /^(?:"([^"]+)"|(\S+))(?:\s+(\d+))?(.*)$/.exec(rest);
    if (!m) {
      return {
        content:
          'Usage: `!corps combat add "Street Thug" 6 [enemy|ally|npc] [hidden]`',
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
    const npc = createDefaultCombatant({
      id: `npc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      name,
      role,
      ownerUid: discordUserId,
      openingSkillName: 'Combat Skill',
      openingSkillLevel: skillLv,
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
          'GM',
          hiddenFromPlayers
            ? `Added hidden ${role}: ${name} (Init ${npc.initiative})`
            : `Added ${role} ${name} (Skill ${skillLv} → Init ${npc.initiative})`,
          hiddenFromPlayers
        ),
        ...(session.log || []),
      ].slice(0, 40),
    };
    saveChannelCombatSession(channelId, nextSession);
    if (hiddenFromPlayers) {
      return {
        content: `👁️‍🗨️ Added **hidden** ${role} **${name}** (Init **${npc.initiative}**) to GM Private combat state.`,
        ephemeral: true,
      };
    }
    return formatCombatBoardEmbed(
      nextSession,
      discordUserId,
      `➕ Added **${name}** (${role}, Init **${npc.initiative}**).`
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
          'GM',
          hideAll
            ? 'Enabled Private Combat Mode (hidden from players).'
            : 'Revealed combat tracker to players.',
          hideAll
        ),
        ...(session.log || []),
      ].slice(0, 40),
    };
    saveChannelCombatSession(channelId, nextSession);
    return {
      content: hideAll
        ? '🔒 **GM Private Mode ON** — Players cannot see combat details or NPCs.'
        : '🔓 **GM Private Mode OFF** — Visible combatants are now shown to all players (individually hidden NPCs remain hidden).',
      ephemeral: hideAll,
    };
  }

  if (sub === 'end' || sub === 'stop' || sub === 'clear') {
    const duration = formatCombatClock(session.elapsedSeconds);
    const rounds = session.round;
    clearChannelCombatSession(channelId);
    return {
      embeds: [
        {
          title: '🏁 CORPS Combat Ended',
          description: `Combat concluded after **${rounds} second${rounds === 1 ? '' : 's'}** (⏱️ **${duration}** elapsed on the clock).`,
          color: 0x10b981,
        },
      ],
    };
  }

  const target = findMyCombatant(session, discordUserId, char);
  if (!target) {
    return {
      content: 'You are not in this combat yet. Join first with `!corps init "<Skill>"`!',
    };
  }

  if (sub === 'act' || sub === 'action' || sub === 'attack') {
    const nextSession = recordCombatantAction(session, target.id, rest || 'Action', {
      releaseKi: target.gatheringKiSegments > 0,
    });
    saveChannelCombatSession(channelId, nextSession);
    const updated = nextSession.combatants.find((c) => c.id === target.id);
    const mPen = computeMultiActionDiffPenalty(updated?.actionsTakenThisTurn || 0);
    return formatCombatBoardEmbed(
      nextSession,
      discordUserId,
      `⚡ **${target.name}** acted (${rest || 'Action'}) — Next eligible seg **${updated?.nextActionSegment ?? 'Done'}**${mPen > 0 ? ` · Next action Diff **+${mPen}**` : ''}.`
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
        log: [makeLogEntry(session, target.name, 'Released Gathering Ki.'), ...(session.log || [])].slice(0, 40),
      };
      saveChannelCombatSession(channelId, nextSession);
      return formatCombatBoardEmbed(nextSession, discordUserId, `🔥 **${target.name}** released Gathering Ki.`);
    }
    const nextSession = recordCombatantAction(session, target.id, 'Gathers Ki (+1 STR / -1 Base Def)', {
      gatherKi: true,
    });
    saveChannelCombatSession(channelId, nextSession);
    const updated = nextSession.combatants.find((c) => c.id === target.id);
    const ki = updated?.gatheringKiSegments || 1;
    const cap = updated ? computeGatheringKiCap(updated) : computeGatheringKiCap(target);
    return formatCombatBoardEmbed(
      nextSession,
      discordUserId,
      `🔥 **${target.name}** gathers Ki (**${ki}/${cap}** seg: **+${ki} STR**, **−${ki} Base Def**; counts as held if last action).`
    );
  }

  if (sub === 'dodge' || sub === 'retreat') {
    let mode: CorpsCombatDefenseMode = sub === 'retreat' ? 'retreat' : 'dodge';
    const r = rest.toLowerCase();
    if (r === 'off' || r === 'none') mode = 'none';
    else if (r.includes('martial')) mode = 'martial_dodge';
    else if (r.includes('retreat')) mode = 'retreat';
    else if (r === 'dodge') mode = 'dodge';
    const nextSession: CorpsCombatSession = {
      ...session,
      combatants: session.combatants.map((c) =>
        c.id === target.id
          ? {
              ...c,
              defenseMode: mode,
              ...(mode !== 'none' ? { lastActionKind: 'dodge' as const, holdingAction: true } : {}),
            }
          : c
      ),
      log: [makeLogEntry(session, target.name, `Set Dodge → ${mode}`), ...(session.log || [])].slice(0, 40),
    };
    saveChannelCombatSession(channelId, nextSession);
    return formatCombatBoardEmbed(
      nextSession,
      discordUserId,
      `🛡️ **${target.name}** set Dodge mode → **${mode.toUpperCase()}**.`
    );
  }

  if (sub === 'block' || sub === 'parry') {
    let mode: CorpsCombatWeaponDefense = sub === 'parry' ? 'parry' : 'block';
    const r = rest.toLowerCase();
    if (r === 'off' || r === 'none') mode = 'none';
    else if (r.includes('called')) mode = 'called_block';
    else if (r.includes('parry')) mode = 'parry';
    else if (r === 'block') mode = 'block';
    if (mode === 'none') {
      const nextSession: CorpsCombatSession = {
        ...session,
        combatants: session.combatants.map((c) =>
          c.id === target.id ? { ...c, weaponDefense: 'none' } : c
        ),
        log: [makeLogEntry(session, target.name, 'Cleared Block/Parry.'), ...(session.log || [])].slice(0, 40),
      };
      saveChannelCombatSession(channelId, nextSession);
      return formatCombatBoardEmbed(nextSession, discordUserId, `⚔️ **${target.name}** cleared Block/Parry.`);
    }
    const usedFree = Boolean(target.freeCarryOverBlock);
    const nextSession = recordCombatantAction(
      session,
      target.id,
      usedFree
        ? `Used FREE carry-over ${mode.toUpperCase()} (0 penalty, no multi-action penalty)`
        : `Set Block/Parry → ${mode.toUpperCase()} (carries over +2 Init & Free Block if last action)`,
      { block: true, blockMode: mode }
    );
    saveChannelCombatSession(channelId, nextSession);
    return formatCombatBoardEmbed(
      nextSession,
      discordUserId,
      usedFree
        ? `🛡️ **${target.name}** used their **FREE carry-over ${mode.toUpperCase()}** (0 penalty, no multi-action penalty)!`
        : `⚔️ **${target.name}** set Block/Parry → **${mode.toUpperCase()}** (carries over +2 Init & Free Block next round if last action).`
    );
  }

  if (sub === 'hold') {
    const nextHold = !target.holdingAction;
    const nextSession = nextHold
      ? recordCombatantAction(session, target.id, 'Holds action (+2 Init next second if unused)', { hold: true })
      : {
          ...session,
          combatants: session.combatants.map((c) =>
            c.id === target.id ? { ...c, holdingAction: false } : c
          ),
          log: [makeLogEntry(session, target.name, 'Released Held action.'), ...(session.log || [])].slice(0, 40),
        };
    saveChannelCombatSession(channelId, nextSession);
    return formatCombatBoardEmbed(
      nextSession,
      discordUserId,
      nextHold
        ? `✋ **${target.name}** is now **HOLDING** (+2 Init next second if unspent).`
        : `▶ **${target.name}** released their Held action.`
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
        log: [makeLogEntry(session, target.name, 'Cleared Aim/Brace.'), ...(session.log || [])].slice(0, 40),
      };
      saveChannelCombatSession(channelId, nextSession);
      return formatCombatBoardEmbed(nextSession, discordUserId, `🎯 **${target.name}** cleared Aim.`);
    }
    const nextSession = recordCombatantAction(session, target.id, 'Aims / Braces (+1s)', { aim: true });
    saveChannelCombatSession(channelId, nextSession);
    const updated = nextSession.combatants.find((c) => c.id === target.id);
    return formatCombatBoardEmbed(
      nextSession,
      discordUserId,
      `🎯 **${target.name}** Aim duration: **${updated?.aimSeconds || 1}s**.`
    );
  }

  if (sub === 'stance') {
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
      log: [makeLogEntry(session, target.name, `Stance → ${CORPS_STANCE_META[stance].label}`), ...(session.log || [])].slice(0, 40),
    };
    saveChannelCombatSession(channelId, nextSession);
    return formatCombatBoardEmbed(
      nextSession,
      discordUserId,
      `🧍 **${target.name}** stance → **${CORPS_STANCE_META[stance].label}**.`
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
        log: [makeLogEntry(session, target.name, 'Cleared all combat conditions.'), ...(session.log || [])].slice(0, 40),
      };
      saveChannelCombatSession(channelId, nextSession);
      return formatCombatBoardEmbed(
        nextSession,
        discordUserId,
        `✅ Cleared all combat conditions on **${target.name}**.`
      );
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
      ].slice(0, 40),
    };
    saveChannelCombatSession(channelId, nextSession);
    return formatCombatBoardEmbed(
      nextSession,
      discordUserId,
      has
        ? `✅ **${target.name}** recovered from **${preset.label}**.`
        : `⚠️ **${target.name}** is now **${preset.label}**! (${preset.note})`
    );
  }

  return {
    content:
      'Unknown combat action. Use `!corps combat start [private] | go | status | next | act | ki | dodge | block | parry | hold | aim | stance | cond <name> | add "NPC" 6 [hidden] | private [on|off] | end`, or `!corps init "<Skill>"`.',
  };
}
