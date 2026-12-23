/**
 * Foundational Discord App & Activity Bridge Layer
 * ------------------------------------------------
 * Provides standardized schema, slash command metadata, rich Discord Embed
 * builders, Embedded App (Discord Activity) context detection, and typed
 * postMessage bridge contracts so a future Discord Bot / Activity can connect
 * directly to the 3G3 & CORPS Workbench without refactoring core data models.
 */

import {
  CorpsCharacter,
  calcCharacter,
  makeDefaultCharacter,
  savedBuildToEquipment,
} from '../engine/characterMath';
import {
  STDerived,
  ST_ATTR_KEYS,
  SpaceTimeCharacter,
  calcSpaceTimeCharacter,
  normalizeSpaceTimeCharacter,
  stMeleeWeaponWithStr,
} from '../engine/spacetimeMath';
import { formatCharacterDiscord, formatSpaceTimeDiscord } from '../utils/formatters';
import {
  SavedBuild,
  SavedSpaceTimeRecord,
  SharedCharacterSnapshot,
  hydrateCharacterPayloadMedia,
} from './storage';
import type { DiceRollRecord } from '../components/DiceRollerModal';

export const DISCORD_BRIDGE_SCHEMA_VERSION = '1.0.0' as const;

export interface DiscordSlashCommandOption {
  name: string;
  description: string;
  type: 'string' | 'integer' | 'boolean';
  required?: boolean;
}

export interface DiscordSlashCommandDef {
  name: string;
  description: string;
  options: DiscordSlashCommandOption[];
}

export const DISCORD_SLASH_COMMANDS: DiscordSlashCommandDef[] = [
  {
    name: 'roll',
    description: 'Roll a CORPS 1d10 test or polyhedral dice expression (e.g. 2d6+3).',
    options: [
      { name: 'expression', description: 'Skill/attribute name or dice formula', type: 'string', required: true },
      { name: 'difficulty', description: 'CORPS Difficulty (default 4)', type: 'integer', required: false },
    ],
  },
  {
    name: 'sheet',
    description: 'Post a live summary card for your active CORPS character.',
    options: [
      { name: 'character', description: 'Character name or share code', type: 'string', required: false },
      { name: 'compact', description: 'Use compact embed layout', type: 'boolean', required: false },
    ],
  },
  {
    name: 'party',
    description: 'Show party roster, impairment/trauma status, and combined wealth.',
    options: [
      { name: 'code', description: 'Party join code', type: 'string', required: false },
    ],
  },
  {
    name: 'stash',
    description: 'Inspect or search the shared Party Stash & carried equipment.',
    options: [
      { name: 'query', description: 'Filter item name', type: 'string', required: false },
    ],
  },
  {
    name: 'map',
    description: 'Link or snapshot the active live Party Tactical Hex Map.',
    options: [
      { name: 'code', description: 'Party join code', type: 'string', required: false },
    ],
  },
  {
    name: 'bleed',
    description: 'Report active bleeding wounds and check bandage/stabilization status.',
    options: [
      { name: 'character', description: 'Character name', type: 'string', required: false },
    ],
  },
  {
    name: 'stats',
    description: 'Inspect character attributes, combat defenses, vitals, wounds, top skills & drawn weapons.',
    options: [
      { name: 'character', description: 'Character name', type: 'string', required: false },
    ],
  },
  {
    name: 'init',
    description: 'Choose your opening skill and compute CORPS Initiative segment (flags who acts first).',
    options: [
      { name: 'skill', description: 'Skill name or level', type: 'string', required: false },
      { name: 'weapon_mod', description: 'Weapon Init modifier', type: 'integer', required: false },
      { name: 'held', description: 'Apply +2 Held bonus from prior second', type: 'boolean', required: false },
    ],
  },
  {
    name: 'combat',
    description: 'Manage CORPS combat: start, go, next, act, ki, dodge, block, parry, hold, aim, cond, private, end.',
    options: [
      { name: 'action', description: 'start | go | status | next | act | ki | dodge | block | hold | aim | cond | add | private | end', type: 'string', required: true },
      { name: 'detail', description: 'Optional action detail or NPC spec', type: 'string', required: false },
    ],
  },
];

export interface DiscordEmbedField {
  name: string;
  value: string;
  inline?: boolean;
}

export interface DiscordEmbedPayload {
  title: string;
  description?: string;
  color: number;
  fields?: DiscordEmbedField[];
  footer?: { text: string };
  timestamp?: string;
}

export interface DiscordWebhookMessage {
  schemaVersion: typeof DISCORD_BRIDGE_SCHEMA_VERSION;
  content?: string;
  embeds: DiscordEmbedPayload[];
}

export interface DiscordActivityContext {
  isEmbeddedInDiscord: boolean;
  frameId: string | null;
  instanceId: string | null;
  guildId: string | null;
  channelId: string | null;
  platform: 'desktop' | 'mobile' | 'web' | null;
}

export function detectDiscordEmbeddedContext(): DiscordActivityContext {
  if (typeof window === 'undefined') {
    return {
      isEmbeddedInDiscord: false,
      frameId: null,
      instanceId: null,
      guildId: null,
      channelId: null,
      platform: null,
    };
  }
  const params = new URLSearchParams(window.location.search);
  const frameId = params.get('frame_id');
  const instanceId = params.get('instance_id');
  const guildId = params.get('guild_id');
  const channelId = params.get('channel_id');
  const rawPlatform = params.get('platform');
  const platform =
    rawPlatform === 'desktop' || rawPlatform === 'mobile' || rawPlatform === 'web'
      ? rawPlatform
      : null;

  const isDiscordHost =
    window.location.hostname.endsWith('.discordsays.com') || Boolean(frameId && instanceId);

  return {
    isEmbeddedInDiscord: isDiscordHost,
    frameId,
    instanceId,
    guildId,
    channelId,
    platform,
  };
}

export type DiscordBridgeMessage =
  | {
      type: 'CORPS_BRIDGE_READY';
      schemaVersion: typeof DISCORD_BRIDGE_SCHEMA_VERSION;
      app: '3g3-corps-workbench';
    }
  | {
      type: 'CORPS_BRIDGE_ROLL';
      schemaVersion: typeof DISCORD_BRIDGE_SCHEMA_VERSION;
      roll: DiceRollRecord;
      embed: DiscordEmbedPayload;
    }
  | {
      type: 'CORPS_BRIDGE_CHARACTER_SNAPSHOT';
      schemaVersion: typeof DISCORD_BRIDGE_SCHEMA_VERSION;
      characterName: string;
      embed: DiscordEmbedPayload;
    }
  | {
      type: 'CORPS_BRIDGE_PARTY_SNAPSHOT';
      schemaVersion: typeof DISCORD_BRIDGE_SCHEMA_VERSION;
      partyCode: string;
      embed: DiscordEmbedPayload;
    };

export function buildCharacterDiscordEmbed(
  ch: CorpsCharacter,
  derivedInput?: ReturnType<typeof calcCharacter>
): DiscordEmbedPayload {
  const derived = derivedInput || calcCharacter(ch);
  const attrsLine = (['STR', 'AGL', 'AWR', 'WIL', 'HLT', 'POW'] as const)
    .map((k) => `**${k}** ${derived.effectiveAttrs[k] ?? ch.attrs[k]} (Apt ${derived.attrApt[k]})`)
    .join(' · ');

  const activeBleeds = (ch.bleedingWounds || []).filter((w) => w.status === 'bleeding').length;
  const topSkills = derived.skillsComputed
    .slice()
    .sort((a, b) => b.level + (derived.attrApt[b.attr] || 0) - (a.level + (derived.attrApt[a.attr] || 0)))
    .slice(0, 8)
    .map((s) => `${s.name} ${s.level >= 0 ? `+${s.level}` : s.level} (Tot ${s.level + (derived.attrApt[s.attr] || 0)})`)
    .join('\n');

  const equippedWeapons = (ch.equipment || [])
    .filter((it) => it.readiness !== 'stowed' && (it.dvSummary || it.slot === 'weapon_hand'))
    .slice(0, 5)
    .map((w) => {
      const ammoTxt = w.ammo?.enabled ? ` [${w.ammo.loaded}/${w.ammo.capacity}]` : '';
      return `• ${w.name}${w.dvSummary ? ` (${w.dvSummary})` : ''}${ammoTxt}`;
    })
    .join('\n');

  const armorRows = derived.hitLocRows
    .filter((r) => ['head', 'chest', 'abdomen', 'arms', 'legs', 'wholeBody'].includes(r.key) && (r.soak > 0 || r.bt > 0 || r.lt > 0 || r.nl > 0 || r.imp > 0))
    .slice(0, 6)
    .map((r) => `${r.label}: ${r.soak}/${r.bt}${r.lt || r.nl ? ` (${r.lt}LT/${r.nl}NL)` : ''}${r.imp ? ` -${r.imp}` : ''}`)
    .join(' · ');

  const powersList = (ch.powers || [])
    .slice(0, 4)
    .map((p) => `• ${p.name}${p.summary ? ` — ${p.summary.slice(0, 50)}` : ''}`)
    .join('\n');

  const adsList = (ch.advDisads || [])
    .slice(0, 5)
    .map((a) => `${a.name} (${a.ap >= 0 ? `+${a.ap}` : a.ap})`)
    .join(', ');

  const awrEff = derived.effectiveAttrs.AWR ?? ch.attrs.AWR;
  const fields: DiscordEmbedField[] = [
    {
      name: 'Vitals & Defense',
      value: [
        `Eff HLT **${derived.currentHlt}**/${ch.attrs.HLT} · Exertion **${derived.totalExertionUsed}** (-${derived.exertionPenalty}) · Bleeds **${activeBleeds}**`,
        `Def **${derived.baseDefense}** · Dodge **+${derived.plusDodge}** · Block **+${derived.plusBlock}** · AWR **${awrEff}**`,
      ].join('\n'),
      inline: false,
    },
    {
      name: 'Physical & Wealth',
      value: `Size ${derived.sizeLevel} · ${derived.effectiveHeightCm}cm / ${derived.effectiveWeightKg}kg · Load **${derived.carriedMassKg.toFixed(1)}kg** (Enc ${derived.encumbrancePenalty}) · Bank **${Math.round(derived.inTheBankCr).toLocaleString()} Cr**`,
      inline: false,
    },
  ];

  if (armorRows) {
    fields.push({ name: 'Soak / BT & Trauma', value: armorRows.slice(0, 1000), inline: false });
  }
  if (topSkills) {
    fields.push({ name: 'Top Skills', value: topSkills.slice(0, 1000), inline: true });
  }
  if (equippedWeapons) {
    fields.push({ name: 'Active Weapons', value: equippedWeapons.slice(0, 1000), inline: true });
  }
  if (powersList) {
    fields.push({ name: 'Powers', value: powersList.slice(0, 1000), inline: false });
  }
  if (adsList) {
    fields.push({ name: 'Traits / Ads & Disads', value: adsList.slice(0, 1000), inline: false });
  }

  return {
    title: `${ch.name || 'Unnamed Operative'}${ch.occupation ? ` — ${ch.occupation}` : ''}`,
    description: `${attrsLine}\nAP **${derived.attrApSpent + derived.advApSum}/${derived.totalApBudget}** · SP **${derived.skillCostSum + derived.skillMiscSum + derived.advSpSum}/${derived.totalSpBudget}**`,
    color: activeBleeds > 0 ? 0xdc2626 : 0x0284c7,
    fields: fields.slice(0, 12),
    footer: { text: `3G3 & CORPS Workbench · CORPS 2E` },
    timestamp: new Date().toISOString(),
  };
}

export function buildSpaceTimeDiscordEmbed(
  ch: SpaceTimeCharacter,
  derivedInput?: STDerived
): DiscordEmbedPayload {
  const d = derivedInput || calcSpaceTimeCharacter(ch);
  const systemLabel = ch.skillCostMode === 'timelords_2e' ? 'TimeLords 2E' : 'SpaceTime (1988)';
  const attrsLine = ST_ATTR_KEYS
    .map((k) => `**${k}** ${d.effectiveAttrs[k]} (${d.aptitudes[k]})`)
    .join(' · ');
  const phasesStr = Array.from({ length: 10 }, (_, i) => (d.activePhases.includes(i + 1) ? `${i + 1}` : '·')).join(' ');

  const topSkills = ch.skills
    .slice()
    .sort((a, b) => b.level - a.level)
    .slice(0, 8)
    .map((sk) => {
      const sb = d.skillBreakdown[sk.id];
      return `${sk.name} Lvl ${sk.level} (Apt ${sb?.apt ?? 0}, Diff ${sb?.totalDiff ?? 0})`;
    })
    .join('\n');

  const weapons = [
    ...ch.rangedWeapons
      .filter((w) => w.equipped)
      .slice(0, 4)
      .map((w) => `• ${w.name}: DV ${w.dv}${w.dmgClass}, RC ${w.aimRc}/${w.dmgRc}, ${w.loaded}/${w.shots} ${w.act}`),
    ...ch.hthWeapons
      .filter((w) => w.equipped)
      .slice(0, 3)
      .map((w) => `• ${w.name}: DV ${stMeleeWeaponWithStr(w.dv, d.effectiveAttrs.STR, w.hands, w.useTwoHanded)}${w.dmgClass} w/STR`),
  ].join('\n');

  const armorStr = ch.armors
    .filter((a) => a.equipped)
    .slice(0, 4)
    .map((a) => `${a.name} (${a.locations}: AV ${a.avTotal}/${a.avBlunt})`)
    .join(' · ');

  const fields: DiscordEmbedField[] = [
    {
      name: 'Speed, Trauma & Actions',
      value: [
        `PSpd **${d.physicalSpeedEff}** · MSpd **${d.mentalSpeed}** · BP **${d.bodyPoints}** · BR **${d.bruisePoints}**${ch.staminaLoss > 0 ? ` · Sta Loss **${ch.staminaLoss}**` : ''}`,
        `Init **${d.quickInitValue}** (${d.quickInitLabel}) · Phases \`${phasesStr}\` (${d.offPhaseMod})`,
      ].join('\n'),
      inline: false,
    },
    {
      name: 'HTH, Mobility & Funds',
      value: `Punch **${d.punchDv}${d.punchClass}** · Kick **${d.kickDv}${d.kickClass}** · Lift **${d.maxLiftKg}kg** · Free **${d.freeCarryKg}kg** · Run **${d.runningSpeedMs}m/s** · **${d.remainingCreditsCr.toLocaleString()} Cr**`,
      inline: false,
    },
  ];

  if (topSkills) {
    fields.push({ name: 'Top Skills', value: topSkills.slice(0, 1000), inline: true });
  }
  if (weapons) {
    fields.push({ name: 'Weapons', value: weapons.slice(0, 1000), inline: true });
  }
  if (armorStr) {
    fields.push({ name: 'Equipped Armor', value: armorStr.slice(0, 1000), inline: false });
  }
  if ((ch.psionics || []).length > 0 || (ch.enhancements || []).length > 0) {
    const specials = [
      ...(ch.psionics || []).slice(0, 4).map((p) => `Psi: ${p.name} Lv ${p.level}`),
      ...(ch.enhancements || []).slice(0, 4).map((e) => `Aug: ${e.name}`),
    ].join(' · ');
    if (specials) fields.push({ name: 'Psionics & Augments', value: specials.slice(0, 1000), inline: false });
  }

  return {
    title: `${ch.name || 'Unnamed Operative'}${ch.background ? ` — ${ch.background}` : ''} [${systemLabel}]`,
    description: `${attrsLine}\nAP **${d.apSpentTotal}/${ch.startingAp}** · SP **${d.spSpentTotal}/${ch.startingSp}** · ${d.heightCm}cm / ${d.weightKg}kg`,
    color: 0xf59e0b,
    fields: fields.slice(0, 12),
    footer: { text: `3G3 & CORPS Workbench · ${systemLabel}` },
    timestamp: new Date().toISOString(),
  };
}

export interface SyncedDiscordRollable {
  key: string;
  name: string;
  shortName: string;
  aliases: string[];
  kind: 'attr' | 'aspect' | 'skill' | 'subskill';
  level: number;
  aptitude?: number;
  attrKey?: string;
  diffPenalty?: number;
}

export interface SyncedDiscordPayloadItem {
  id: string;
  name: string;
  system: 'CORPS' | 'SpaceTime' | 'TimeLords';
  concept: string;
  discordText: string;
  embed: DiscordEmbedPayload;
  rollables: SyncedDiscordRollable[];
  photoDataUrl?: string;
  photoUrl?: string;
  photoCaption?: string;
  /** Compact CORPS character JSON (CORPS-only; NEVER populated for SpaceTime/TimeLords) */
  corpsStateJson?: string;
}

export interface SyncedDiscordBuildItem {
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
}

const CORPS_ATTR_FULL_NAMES: Record<'STR' | 'AGL' | 'AWR' | 'WIL' | 'HLT' | 'POW', string> = {
  STR: 'Strength',
  AGL: 'Agility',
  AWR: 'Awareness',
  WIL: 'Willpower',
  HLT: 'Health',
  POW: 'Power',
};

const ST_ATTR_FULL_NAMES: Record<string, string> = {
  STR: 'Strength',
  DEX: 'Dexterity',
  CON: 'Constitution',
  INT: 'Intelligence',
  WIL: 'Willpower',
  BRV: 'Bravery',
  PER: 'Perception',
  APP: 'Appearance',
  STA: 'Stamina',
  PWR: 'Power',
};

function buildCorpsRollables(
  ch: CorpsCharacter,
  derived: ReturnType<typeof calcCharacter>
): SyncedDiscordRollable[] {
  const out: SyncedDiscordRollable[] = [];
  for (const k of ['STR', 'AGL', 'AWR', 'WIL', 'HLT', 'POW'] as const) {
    const fullName = CORPS_ATTR_FULL_NAMES[k];
    const eff = derived.effectiveAttrs[k] ?? ch.attrs[k];
    const apt = derived.attrApt[k];
    out.push({
      key: `attr:${k}`,
      name: `${k} (${fullName})`,
      shortName: k,
      aliases: [k, fullName],
      kind: 'attr',
      level: eff,
      aptitude: apt,
      attrKey: k,
    });
    for (const att of derived.attrAttachments[k] || []) {
      const lbl = (att.label || '').trim();
      if (!lbl) continue;
      out.push({
        key: `att:${att.id}`,
        name: `${k}: ${lbl}`,
        shortName: lbl,
        aliases: [lbl, `${k} ${lbl}`, `${fullName} ${lbl}`],
        kind: 'aspect',
        level: att.effectiveValue,
        aptitude: att.effectiveApt,
        attrKey: k,
      });
    }
  }
  for (const sk of derived.skillsComputed) {
    const pName = (sk.name || '').trim() || 'Unnamed Skill';
    out.push({
      key: `sk:${sk.id}`,
      name: pName,
      shortName: pName,
      aliases: [pName],
      kind: 'skill',
      level: sk.effectiveLevel,
      attrKey: sk.attr,
      diffPenalty: sk.checkDiffPenalty ? 4 : 0,
    });
    for (const sec of sk.secondaryComputed) {
      const sName = (sec.name || '').trim();
      if (!sName) continue;
      out.push({
        key: `sec:${sk.id}:${sec.id}`,
        name: `${pName} ↳ ${sName}`,
        shortName: sName,
        aliases: [sName, `${pName} ${sName}`],
        kind: 'subskill',
        level: sec.totalLevel,
        attrKey: sk.attr,
        diffPenalty: sec.checkDiffPenalty || sk.checkDiffPenalty ? 4 : 0,
      });
      for (const ter of sec.tertiaryComputed) {
        const tName = (ter.name || '').trim();
        if (!tName) continue;
        out.push({
          key: `ter:${sk.id}:${sec.id}:${ter.id}`,
          name: `${pName} ↳ ${sName} ↳ ${tName}`,
          shortName: tName,
          aliases: [tName, `${sName} ${tName}`, `${pName} ${tName}`],
          kind: 'subskill',
          level: ter.totalLevel,
          attrKey: sk.attr,
          diffPenalty: ter.checkDiffPenalty || sec.checkDiffPenalty || sk.checkDiffPenalty ? 4 : 0,
        });
      }
    }
  }
  return out.slice(0, 220);
}

function buildSpaceTimeRollables(
  ch: SpaceTimeCharacter,
  derived: STDerived
): SyncedDiscordRollable[] {
  const out: SyncedDiscordRollable[] = [];
  for (const k of ST_ATTR_KEYS) {
    const fullName = ST_ATTR_FULL_NAMES[k] || k;
    out.push({
      key: `attr:${k}`,
      name: `${k} (${fullName})`,
      shortName: k,
      aliases: [k, fullName],
      kind: 'attr',
      level: derived.effectiveAttrs[k],
      aptitude: derived.aptitudes[k],
      attrKey: k,
    });
  }
  for (const sk of ch.skills || []) {
    const sName = (sk.name || '').trim();
    if (!sName) continue;
    const sb = derived.skillBreakdown[sk.id];
    out.push({
      key: `sk:${sk.id}`,
      name: sName,
      shortName: sName,
      aliases: [sName],
      kind: 'skill',
      level: sk.level,
      aptitude: sb?.apt,
      attrKey: sk.attr,
    });
  }
  return out.slice(0, 220);
}

function pickRenderablePhoto(
  photos: Array<{ imageData?: string; mediaType?: 'image' | 'video'; caption?: string }> | undefined,
  activeIdx = 0
): { photoDataUrl?: string; photoUrl?: string; photoCaption?: string } {
  const list = Array.isArray(photos) ? photos : [];
  if (list.length === 0) return {};
  const clamped = Math.max(0, Math.min(activeIdx || 0, list.length - 1));
  const ordered = [list[clamped], ...list.filter((_, idx) => idx !== clamped)];
  for (const ph of ordered) {
    if (!ph || typeof ph.imageData !== 'string') continue;
    if (ph.mediaType === 'video' || ph.imageData.startsWith('data:video/')) continue;
    const raw = ph.imageData.trim();
    if (raw.startsWith('data:image/')) {
      return { photoDataUrl: raw, photoCaption: ph.caption || '' };
    }
    if (/^https:\/\//i.test(raw)) {
      return { photoUrl: raw, photoCaption: ph.caption || '' };
    }
  }
  return {};
}

function serializeCompactCorpsState(ch: CorpsCharacter): string {
  try {
    const compact: CorpsCharacter = {
      ...ch,
      photos: [],
      equipment: (ch.equipment || []).map((eq) => ({
        ...eq,
        imageData: '',
      })),
    };
    const raw = JSON.stringify(compact);
    if (raw.length <= 175_000) return raw;
    // Fallback: trim long text notes if character payload is unusually huge
    const trimmed: CorpsCharacter = {
      ...compact,
      notes: (compact.notes || '').slice(0, 2000),
      background: (compact.background || '').slice(0, 2000),
      equipment: compact.equipment.map((eq) => ({
        ...eq,
        notes: (eq.notes || '').slice(0, 400),
      })),
    };
    const rawTrimmed = JSON.stringify(trimmed);
    return rawTrimmed.length <= 175_000 ? rawTrimmed : '';
  } catch {
    return '';
  }
}

export function buildSyncedDiscordBuildsPayload(builds: SavedBuild[]): SyncedDiscordBuildItem[] {
  const out: SyncedDiscordBuildItem[] = [];
  const seen = new Set<string>();
  for (const b of builds.slice(0, 200)) {
    if (!b || !b.id || b.category === 'power') continue;
    if (seen.has(b.id)) continue;
    seen.add(b.id);
    try {
      const eq = savedBuildToEquipment(b, true, 'free');
      eq.imageData = '';
      const equipJsonRaw = JSON.stringify(eq);
      if (equipJsonRaw.length > 19_500) continue;
      const soak = eq.soak ?? 0;
      const bt = eq.bt ?? 0;
      const avStr =
        soak > 0 || bt > 0
          ? `${soak}/${bt}${eq.hardened ? 'H' : ''}`
          : eq.weaponAv
          ? `Item AV ${eq.weaponAv}`
          : eq.av > 0
          ? `${eq.av}`
          : '—';
      const dvStr = eq.dvSummary
        ? eq.dvSummary.replace(/^DV\s*/i, '').trim()
        : (b.summary?.dvSummary ? String(b.summary.dvSummary).replace(/^DV\s*/i, '').trim() : '—');
      const initStr =
        typeof eq.initMod === 'number' && eq.initMod !== 0
          ? eq.initMod > 0
            ? `+${eq.initMod}`
            : String(eq.initMod)
          : '0';
      const rmStr =
        eq.rm !== undefined && Number.isFinite(eq.rm)
          ? eq.rmM
            ? `${eq.rm} (${Math.round(eq.rmM)}m)`
            : String(eq.rm)
          : '—';
      const noteText = [eq.summaryText, b.notes || eq.notes]
        .filter((s) => typeof s === 'string' && s.trim().length > 0)
        .join(' · ')
        .slice(0, 1150);

      out.push({
        id: b.id,
        name: String(b.name || eq.name || 'Unnamed Build').trim().slice(0, 120) || 'Unnamed Build',
        category: String(b.category || 'equipment').slice(0, 40),
        subTab: String(b.subTab || '').slice(0, 40),
        tl: Number.isFinite(Number(b.tl)) ? Math.max(0, Math.min(50, Number(b.tl))) : 10,
        dv: dvStr.slice(0, 64),
        init: initStr.slice(0, 32),
        rm: rmStr.slice(0, 32),
        av: avStr.slice(0, 64),
        massKg: Number.isFinite(eq.massKg) ? Math.max(0, Math.min(100_000_000, Math.round(eq.massKg * 1000) / 1000)) : 0,
        size: Number.isFinite(eq.size) ? Math.max(-50, Math.min(100, Math.round(eq.size * 100) / 100)) : 0,
        costCr: Number.isFinite(eq.costCr) ? Math.max(0, Math.min(1_000_000_000_000, Math.round(eq.costCr))) : 0,
        notes: noteText,
        equipJson: equipJsonRaw,
      });
    } catch {
      // skip corrupt build
    }
  }
  return out;
}

export async function buildSyncedDiscordCharactersPayload(params: {
  userUid?: string;
  corpsRecords: Array<{ id: string; name?: string; occupation?: string; payloadJson: string }>;
  activeCorpsChar?: CorpsCharacter;
  activeCorpsRecordId?: string | null;
  spaceTimeRecords: SavedSpaceTimeRecord[];
  activeSpaceTimeChar?: SpaceTimeCharacter;
  activeSpaceTimeRecordId?: string | null;
  includeUnsavedActive?: boolean;
}): Promise<SyncedDiscordPayloadItem[]> {
  const {
    userUid,
    corpsRecords,
    activeCorpsChar,
    activeCorpsRecordId,
    spaceTimeRecords,
    activeSpaceTimeChar,
    activeSpaceTimeRecordId,
    includeUnsavedActive = false,
  } = params;
  const out: SyncedDiscordPayloadItem[] = [];
  const seenIds = new Set<string>();

  for (const rec of corpsRecords.slice(0, 100)) {
    if (seenIds.has(rec.id)) continue;
    try {
      const hydratedJson = await hydrateCharacterPayloadMedia(
        rec.payloadJson,
        userUid ? { kind: 'user', uid: userUid, charId: rec.id } : undefined
      );
      const parsed = JSON.parse(hydratedJson || '{}') as Partial<CorpsCharacter>;
      if (!parsed || !parsed.attrs) continue;
      const ch = { ...makeDefaultCharacter(), ...parsed, id: rec.id } as CorpsCharacter;
      const derived = calcCharacter(ch);
      const media = pickRenderablePhoto(ch.photos, ch.activePhotoIdx);
      seenIds.add(rec.id);
      out.push({
        id: rec.id,
        name: ch.name || rec.name || 'Unnamed Operative',
        system: 'CORPS',
        concept: ch.occupation || rec.occupation || '',
        discordText: formatCharacterDiscord(ch, derived, 'full_pretty'),
        embed: buildCharacterDiscordEmbed(ch, derived),
        rollables: buildCorpsRollables(ch, derived),
        corpsStateJson: serializeCompactCorpsState(ch),
        ...media,
      });
    } catch {
      // skip corrupt record
    }
  }

  if (
    includeUnsavedActive &&
    activeCorpsChar &&
    (!activeCorpsRecordId || !seenIds.has(activeCorpsRecordId))
  ) {
    const id = activeCorpsRecordId || activeCorpsChar.id || 'active_corps';
    const derived = calcCharacter(activeCorpsChar);
    const media = pickRenderablePhoto(activeCorpsChar.photos, activeCorpsChar.activePhotoIdx);
    seenIds.add(id);
    out.push({
      id,
      name: activeCorpsChar.name || 'Active Operative',
      system: 'CORPS',
      concept: activeCorpsChar.occupation || '',
      discordText: formatCharacterDiscord(activeCorpsChar, derived, 'full_pretty'),
      embed: buildCharacterDiscordEmbed(activeCorpsChar, derived),
      rollables: buildCorpsRollables(activeCorpsChar, derived),
      corpsStateJson: serializeCompactCorpsState(activeCorpsChar),
      ...media,
    });
  }

  for (const rec of spaceTimeRecords.slice(0, 100)) {
    if (seenIds.has(rec.id)) continue;
    try {
      const hydratedJson = await hydrateCharacterPayloadMedia(
        rec.payloadJson,
        userUid ? { kind: 'user', uid: userUid, charId: rec.id } : undefined
      );
      const parsed = JSON.parse(hydratedJson || '{}');
      const stChar = normalizeSpaceTimeCharacter({ ...parsed, id: rec.id });
      const derived = calcSpaceTimeCharacter(stChar);
      const media = pickRenderablePhoto(stChar.photos, stChar.activePhotoIdx);
      const sysLabel: 'SpaceTime' | 'TimeLords' =
        stChar.skillCostMode === 'timelords_2e' ? 'TimeLords' : 'SpaceTime';
      seenIds.add(rec.id);
      out.push({
        id: rec.id,
        name: stChar.name || rec.name || 'Unnamed Operative',
        system: sysLabel,
        concept: stChar.background || rec.background || '',
        discordText: formatSpaceTimeDiscord(stChar, 'full_pretty'),
        embed: buildSpaceTimeDiscordEmbed(stChar, derived),
        rollables: buildSpaceTimeRollables(stChar, derived),
        ...media,
      });
    } catch {
      // skip corrupt record
    }
  }

  if (includeUnsavedActive && activeSpaceTimeChar) {
    const id = activeSpaceTimeRecordId || activeSpaceTimeChar.id || 'active_spacetime';
    if (!seenIds.has(id)) {
      const derived = calcSpaceTimeCharacter(activeSpaceTimeChar);
      const media = pickRenderablePhoto(activeSpaceTimeChar.photos, activeSpaceTimeChar.activePhotoIdx);
      const sysLabel: 'SpaceTime' | 'TimeLords' =
        activeSpaceTimeChar.skillCostMode === 'timelords_2e' ? 'TimeLords' : 'SpaceTime';
      seenIds.add(id);
      out.push({
        id,
        name: activeSpaceTimeChar.name || 'SpaceTime Operative',
        system: sysLabel,
        concept: activeSpaceTimeChar.background || '',
        discordText: formatSpaceTimeDiscord(activeSpaceTimeChar, 'full_pretty'),
        embed: buildSpaceTimeDiscordEmbed(activeSpaceTimeChar, derived),
        rollables: buildSpaceTimeRollables(activeSpaceTimeChar, derived),
        ...media,
      });
    }
  }

  return out;
}

export function buildPartyDiscordEmbed(
  partyName: string,
  partyCode: string,
  partyCreditsCr: number,
  members: SharedCharacterSnapshot[]
): DiscordEmbedPayload {
  const fields: DiscordEmbedField[] = members.slice(0, 12).map((m) => {
    let attrs: Partial<CorpsCharacter['attrs']> = {};
    try {
      const parsed = JSON.parse(m.payloadJson || '{}') as Partial<CorpsCharacter>;
      attrs = parsed.attrs || {};
    } catch {
      attrs = {};
    }
    return {
      name: `${m.name} (${m.ownerName || 'Player'})`,
      value: `STR ${attrs.STR ?? 0} · AGL ${attrs.AGL ?? 0} · AWR ${attrs.AWR ?? 0} · HLT ${attrs.HLT ?? 0}`,
      inline: true,
    };
  });

  return {
    title: `Party: ${partyName} (${partyCode})`,
    description: `Members: **${members.length}** · Shared Party Treasury: **${Math.round(partyCreditsCr).toLocaleString()} Cr**`,
    color: 0x059669,
    fields,
    footer: { text: `3G3 & CORPS Workbench · Party Live Sync` },
    timestamp: new Date().toISOString(),
  };
}

export function buildRollDiscordEmbed(
  summary: string,
  roll: DiceRollRecord
): DiscordEmbedPayload {
  const color =
    roll.outcome === 'auto_success' || roll.outcome === 'success'
      ? 0x10b981
      : roll.outcome === 'failure' || roll.outcome === 'impossible'
      ? 0xef4444
      : 0x3b82f6;

  return {
    title: `${roll.characterName} rolled ${roll.label}`,
    description: summary,
    color,
    fields: [
      { name: 'Formula', value: roll.formula, inline: true },
      { name: 'Total', value: String(roll.total), inline: true },
      ...(roll.target !== undefined && roll.target !== null
        ? [{ name: 'Target', value: String(roll.target), inline: true }]
        : []),
    ],
    footer: { text: roll.detail || 'CORPS 1d10 Roller' },
    timestamp: new Date(roll.timestampMs).toISOString(),
  };
}
