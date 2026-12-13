/**
 * Foundational Discord App & Activity Bridge Layer
 * ------------------------------------------------
 * Provides standardized schema, slash command metadata, rich Discord Embed
 * builders, Embedded App (Discord Activity) context detection, and typed
 * postMessage bridge contracts so a future Discord Bot / Activity can connect
 * directly to the 3G3 & CORPS Workbench without refactoring core data models.
 */

import { CorpsCharacter, calcCharacter } from '../engine/characterMath';
import type { SharedCharacterSnapshot } from './storage';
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
    .map((k) => `**${k}** ${ch.attrs[k]}`)
    .join(' · ');

  const activeBleeds = (ch.bleedingWounds || []).filter((w) => w.status !== 'stitched').length;
  const topSkills = derived.skillsComputed
    .slice()
    .sort((a, b) => b.level - a.level)
    .slice(0, 6)
    .map((s) => `${s.name} (${s.level})`)
    .join(', ');

  return {
    title: `${ch.name || 'Unnamed Operative'}${ch.occupation ? ` — ${ch.occupation}` : ''}`,
    description: attrsLine,
    color: activeBleeds > 0 ? 0xdc2626 : 0x0284c7,
    fields: [
      {
        name: 'Vitals & Trauma',
        value: `NL ${ch.hitLocs?.wholeBody?.nl || 0} / LT ${ch.hitLocs?.wholeBody?.lt || 0} · Imp -${ch.hitLocs?.wholeBody?.imp || 0} · Bleeds: ${activeBleeds}`,
        inline: false,
      },
      {
        name: 'Build & Load',
        value: `Size ${ch.sizeLevel || 0} · ${ch.heightCm}cm / ${ch.weightKg}kg · Load ${derived.carriedMassKg.toFixed(1)}kg (Enc ${derived.encumbrancePenalty})`,
        inline: false,
      },
      {
        name: 'Top Skills',
        value: topSkills || 'None recorded',
        inline: false,
      },
    ],
    footer: { text: `3G3 & CORPS Workbench · Schema v${DISCORD_BRIDGE_SCHEMA_VERSION}` },
    timestamp: new Date().toISOString(),
  };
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
