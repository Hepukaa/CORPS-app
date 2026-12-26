import crypto from 'node:crypto';
import {
  deleteChannelDefaultCharacter,
  discordChannelDefaultStore,
  discordCharStore,
  resolveCharacterAttachment,
  setChannelDefaultCharacter,
  type ResolvedImageAttachment,
  type SyncedDiscordCharacter,
  type SyncedDiscordRollable,
} from './oauthHelpers.ts';
import {
  createDiscordLinkToken,
  fetchDiscordCharactersFromFirestore,
  getFirebaseAppletConfig,
  getPublicAppUrl,
  persistChannelDefaultToFirestoreAdmin,
  persistCorpsMutationToFirestoreAdmin,
} from './discordFirestoreHelpers.ts';
import {
  executeDiscordCorpsBroken,
  executeDiscordCorpsDamage,
  executeDiscordCorpsExertion,
  executeDiscordCorpsForge,
  executeDiscordCorpsHeal,
  executeDiscordCorpsInventory,
  queuePendingChannelDefault,
  recordCorpsOverlayMutation,
  type CorpsBotState,
  type DiscordCorpsActionResult,
  type SyncedDiscordBuild,
} from './discordCorpsActions.ts';
import {
  buildDiscordStatsReply,
  executeDiscordCombatCommand,
  executeDiscordCombatDefenseSlash,
  executeDiscordCombatEndPrompt,
  executeDiscordCombatEndTurn,
  executeDiscordCombatRedo,
  executeDiscordCombatRepinBoard,
  executeDiscordCombatSequence,
  executeDiscordCombatShock,
  executeDiscordCombatSkip,
  executeDiscordCombatStart,
  executeDiscordCombatStun,
  executeDiscordCombatUndo,
  executeDiscordInitCommand,
  getChannelCombatSession,
  handleCombatComponentInteraction,
  handleCombatModalSubmit,
  resolveDuePendingCombos,
} from './discordCombatEngine.ts';
import type { CorpsLimbChoice } from '../src/engine/corpsCombatEngine.ts';
import type { WeaponAttackModusId } from '../src/engine/characterMath.ts';

const PENDING_TTL_MS = 2 * 60 * 1000;
const MAX_PENDING_PROMPTS = 2000;

type PendingPrompt =
  | {
      kind: 'select_char';
      options: SyncedDiscordCharacter[];
      linkKey: string;
      ownerId?: string;
      createdAt: number;
    }
  | {
      kind: 'sheet_char';
      options: SyncedDiscordCharacter[];
      createdAt: number;
    }
  | {
      kind: 'roll_char';
      options: SyncedDiscordCharacter[];
      difficulty: number;
      statQuery: string;
      createdAt: number;
    }
  | {
      kind: 'roll_stat';
      character: SyncedDiscordCharacter;
      options: SyncedDiscordRollable[];
      difficulty: number;
      createdAt: number;
    }
  | {
      kind: 'damage_char';
      options: SyncedDiscordCharacter[];
      args: string;
      linkKey: string;
      createdAt: number;
    }
  | {
      kind: 'inv_char';
      options: SyncedDiscordCharacter[];
      args: string;
      linkKey: string;
      createdAt: number;
    }
  | {
      kind: 'forge_char';
      options: SyncedDiscordCharacter[];
      args: string;
      linkKey: string;
      builds: SyncedDiscordBuild[];
      createdAt: number;
    }
  | {
      kind: 'corps_char';
      corpsKind: 'heal' | 'exertion' | 'broken';
      options: SyncedDiscordCharacter[];
      args: string;
      linkKey: string;
      brokenMode?: 'on' | 'off' | 'toggle';
      createdAt: number;
    };

declare global {
  // eslint-disable-next-line no-var
  var __corpsDiscordPendingPrompts: Map<string, PendingPrompt> | undefined;
}

const pendingPrompts: Map<string, PendingPrompt> =
  globalThis.__corpsDiscordPendingPrompts ?? (globalThis.__corpsDiscordPendingPrompts = new Map());

function prunePendingPrompts(): void {
  const now = Date.now();
  for (const [k, v] of pendingPrompts.entries()) {
    if (now - v.createdAt > PENDING_TTL_MS) {
      pendingPrompts.delete(k);
    }
  }
  while (pendingPrompts.size > MAX_PENDING_PROMPTS) {
    const first = pendingPrompts.keys().next().value;
    if (!first) break;
    pendingPrompts.delete(first);
  }
}

function setPendingPrompt(key: string, prompt: PendingPrompt): void {
  prunePendingPrompts();
  pendingPrompts.set(key, prompt);
}

function getPendingPrompt(key: string): PendingPrompt | null {
  const entry = pendingPrompts.get(key);
  if (!entry) return null;
  if (Date.now() - entry.createdAt > PENDING_TTL_MS) {
    pendingPrompts.delete(key);
    return null;
  }
  return entry;
}

export interface DiscordBotReply {
  content?: string;
  embeds?: Array<Record<string, unknown>>;
  attachments?: Array<Record<string, unknown>>;
  components?: Array<Record<string, unknown>>;
  fileAttachment?: ResolvedImageAttachment | null;
  ephemeral?: boolean;
}

function buildSelectMenuComponents(
  discordUserId: string,
  placeholder: string,
  options: Array<{ label: string; description?: string; value: string }>,
): Array<Record<string, unknown>> {
  if (options.length === 0) return [];
  return [
    {
      type: 1, // ACTION_ROW
      components: [
        {
          type: 3, // STRING_SELECT
          custom_id: `corps_pick:${discordUserId}`,
          placeholder: placeholder.slice(0, 140),
          min_values: 1,
          max_values: 1,
          options: options.slice(0, 25).map((opt) => ({
            label: opt.label.slice(0, 100),
            value: opt.value.slice(0, 100),
            ...(opt.description ? { description: opt.description.slice(0, 100) } : {}),
          })),
        },
      ],
    },
  ];
}

export function cleanDiscordSlice(raw: string, maxLen: number): string {
  const s = (raw || '').trim();
  if (s.length <= maxLen) return s;
  let cut = s.slice(0, Math.max(0, maxLen - 20));
  const lastNewline = cut.lastIndexOf('\n');
  if (lastNewline > maxLen * 0.55) {
    cut = cut.slice(0, lastNewline);
  }
  const fenceCount = (cut.match(/```/g) || []).length;
  if (fenceCount % 2 === 1) {
    cut = `${cut}\n\`\`\``;
  }
  return `${cut}\n…`;
}

export function buildDiscordCharacterMessageData(
  char: SyncedDiscordCharacter,
  attachment: { filename: string } | null,
  footerContext = '/randomchar',
): {
  content?: string;
  embeds: Array<Record<string, unknown>>;
  attachments?: Array<Record<string, unknown>>;
} {
  const fullText = (char.discordText || '').trim();
  const sysTag = char.system || 'CORPS';
  const providedEmbed =
    char.embed && typeof char.embed === 'object' ? { ...char.embed } : null;

  let embed: Record<string, unknown>;
  let content = '';

  if (providedEmbed && typeof providedEmbed.title === 'string') {
    embed = {
      title: String(providedEmbed.title).slice(0, 250),
      description:
        typeof providedEmbed.description === 'string'
          ? providedEmbed.description.slice(0, 4000)
          : undefined,
      color:
        typeof providedEmbed.color === 'number'
          ? providedEmbed.color
          : sysTag === 'CORPS'
            ? 0x0284c7
            : 0xf59e0b,
      fields: Array.isArray(providedEmbed.fields) ? providedEmbed.fields.slice(0, 15) : undefined,
      footer:
        providedEmbed.footer && typeof providedEmbed.footer === 'object'
          ? providedEmbed.footer
          : { text: `3G3 & CORPS Workbench · ${sysTag} · ${footerContext}` },
      timestamp: typeof providedEmbed.timestamp === 'string' ? providedEmbed.timestamp : undefined,
    };
    if (char.photoCaption) {
      embed.description = [
        embed.description || '',
        `*Portrait: ${char.photoCaption.slice(0, 160)}*`,
      ]
        .filter(Boolean)
        .join('\n\n')
        .slice(0, 4096);
    }
    // Keep content empty when a rich Discord embed is provided so /corps sheet & /randomchar never double-post.
    content = '';
  } else {
    const useContent = fullText.length <= 1980;
    content = useContent ? fullText : '';
    embed = {
      title: char.name || 'Unnamed Character',
      color: sysTag === 'CORPS' ? 0x0284c7 : 0xf59e0b,
      footer: { text: `3G3 & CORPS Workbench · ${sysTag} · ${footerContext}` },
    };
    if (!useContent) {
      embed.description = cleanDiscordSlice(fullText, 4090);
    } else if (char.photoCaption) {
      embed.description = char.photoCaption.slice(0, 200);
    } else if (char.concept) {
      embed.description = char.concept.slice(0, 200);
    }
  }

  const attachments: Array<Record<string, unknown>> = [];
  if (attachment) {
    embed.image = { url: `attachment://${attachment.filename}` };
    attachments.push({ id: 0, filename: attachment.filename });
  } else if (char.photoUrl && /^https:\/\//i.test(char.photoUrl)) {
    embed.image = { url: char.photoUrl };
  }

  return {
    content: content || undefined,
    embeds: [embed],
    attachments: attachments.length > 0 ? attachments : undefined,
  };
}

interface ParsedToken {
  value: string;
  quoted: boolean;
}

function tokenizeArgs(input: string): { tokens: ParsedToken[]; error?: string } {
  // Normalize smart/curly double quotes from mobile keyboards while keeping exact letter casing.
  const normalized = input.replace(/[\u201C\u201D\u201E\u201F]/g, '"');
  const tokens: ParsedToken[] = [];
  let i = 0;
  const len = normalized.length;

  while (i < len) {
    while (i < len && /\s/.test(normalized[i])) i++;
    if (i >= len) break;

    if (normalized[i] === '"') {
      i++; // skip opening quote
      let val = '';
      let closed = false;
      while (i < len) {
        if (normalized[i] === '\\' && i + 1 < len && normalized[i + 1] === '"') {
          val += '"';
          i += 2;
          continue;
        }
        if (normalized[i] === '"') {
          closed = true;
          i++;
          break;
        }
        val += normalized[i];
        i++;
      }
      if (!closed) {
        return {
          tokens: [],
          error: 'Unclosed quotation mark. Wrap character or skill names in `"double quotes"`, e.g. `/corps sheet character:Mandy`.',
        };
      }
      tokens.push({ value: val, quoted: true });
    } else {
      let val = '';
      while (i < len && !/\s/.test(normalized[i]) && normalized[i] !== '"') {
        val += normalized[i];
        i++;
      }
      if (val) {
        tokens.push({ value: val, quoted: false });
      }
    }
  }
  return { tokens };
}

type ParsedCommand =
  | { kind: 'help' }
  | { kind: 'link' }
  | { kind: 'error'; message: string }
  | { kind: 'search'; charQuery: string }
  | { kind: 'select'; charQuery: string | null }
  | { kind: 'sheet'; charQuery: string | null }
  | { kind: 'roll'; charQuery: string | null; x: number; statQuery: string | null; customLevel: number | null }
  | { kind: 'damage'; charQuery: string | null; args: string }
  | { kind: 'inventory'; charQuery: string | null; args: string }
  | { kind: 'forge'; charQuery: string | null; args: string }
  | { kind: 'heal'; charQuery: string | null; args: string }
  | { kind: 'exertion'; charQuery: string | null; args: string }
  | { kind: 'broken'; charQuery: string | null; args: string; mode: 'on' | 'off' | 'toggle' }
  | { kind: 'stats'; charQuery: string | null }
  | { kind: 'combat'; charQuery: string | null; args: string }
  | { kind: 'init'; charQuery: string | null; args: string };

function parseRollTail(
  tail: ParsedToken[],
  charQuery: string | null,
): ParsedCommand {
  if (tail.length === 0) {
    return {
      kind: 'error',
      message:
        'Missing roll number. Use `/corps roll x:<Difficulty>` (e.g. `/corps roll x:3`), `/corps roll x:<Difficulty> level:<Lv> [name:<Label>]`, or `/corps roll x:<Difficulty> stat:<Skill>` (e.g. `/corps roll x:5 stat:Punch`).',
    };
  }
  const rawX = tail[0].value.trim();
  if (!/^-?\d+$/.test(rawX)) {
    return {
      kind: 'error',
      message: `Expected a number for \`x\` after \`roll\`, got \`${rawX.slice(0, 40)}\`. Example: \`/corps roll x:5\` or \`/corps roll x:5 stat:Punch\`.`,
    };
  }
  const x = Number(rawX);
  if (!Number.isFinite(x) || x < -100 || x > 1000) {
    return {
      kind: 'error',
      message: 'Roll number `X` must be between -100 and 1000.',
    };
  }
  if (tail.length === 1) {
    return { kind: 'roll', charQuery, x, statQuery: null, customLevel: null };
  }

  // Optional custom skill/stat level: `roll X level:L [label]`, `roll X level L [label]`, or `roll X L [label]`
  const cleanCustomLabel = (tokens: ParsedToken[]): string | null => {
    const raw = (tokens[0]?.quoted && tokens.length === 1
      ? tokens[0].value
      : tokens.map((t) => t.value).join(' ')
    ).trim();
    const cleaned = raw.replace(/^(?:name|label)[:=]\s*/i, '').trim();
    return cleaned || null;
  };
  const second = tail[1].value.trim();
  const levelPrefixMatch = /^(?:level|lv|val)[:=](-?\d+)$/i.exec(second);
  if (levelPrefixMatch) {
    const customLevel = Number(levelPrefixMatch[1]);
    if (!Number.isFinite(customLevel) || customLevel < -100 || customLevel > 1000) {
      return { kind: 'error', message: 'Custom `level` must be between -100 and 1000.' };
    }
    return { kind: 'roll', charQuery, x, statQuery: cleanCustomLabel(tail.slice(2)), customLevel };
  }
  if (/^(?:level|lv)$/i.test(second) && tail[2] && /^-?\d+$/.test(tail[2].value.trim())) {
    const customLevel = Number(tail[2].value.trim());
    if (!Number.isFinite(customLevel) || customLevel < -100 || customLevel > 1000) {
      return { kind: 'error', message: 'Custom `level` must be between -100 and 1000.' };
    }
    return { kind: 'roll', charQuery, x, statQuery: cleanCustomLabel(tail.slice(3)), customLevel };
  }
  if (/^-?\d+$/.test(second)) {
    const customLevel = Number(second);
    if (!Number.isFinite(customLevel) || customLevel < -100 || customLevel > 1000) {
      return { kind: 'error', message: 'Custom `level` must be between -100 and 1000.' };
    }
    return { kind: 'roll', charQuery, x, statQuery: cleanCustomLabel(tail.slice(2)), customLevel };
  }

  const statQuery = tail[1].quoted
    ? tail[1].value.trim()
    : tail
        .slice(1)
        .map((t) => t.value)
        .join(' ')
        .trim();
  if (!statQuery) {
    return { kind: 'roll', charQuery, x, statQuery: null, customLevel: null };
  }
  return { kind: 'roll', charQuery, x, statQuery, customLevel: null };
}

export function parseCorpsCommand(rawContent: string): ParsedCommand | null {
  const trimmed = (rawContent || '').trim();
  const prefixMatch = /^\/corps(?:\s+([\s\S]*))?$/i.exec(trimmed);
  if (!prefixMatch) return null;

  const rest = (prefixMatch[1] || '').trim();
  if (!rest) return { kind: 'help' };

  const { tokens, error } = tokenizeArgs(rest);
  if (error) return { kind: 'error', message: error };
  if (tokens.length === 0) return { kind: 'help' };

  let charQuery: string | null = null;
  let actionTokens = tokens;

  if (tokens[0].quoted) {
    charQuery = tokens[0].value; // Preserve exact case!
    actionTokens = tokens.slice(1);
    if (actionTokens.length === 0) {
      return { kind: 'search', charQuery };
    }
  }

  const verb = actionTokens[0].value.toLowerCase();
  const tail = actionTokens.slice(1);

  if (verb === 'help' || verb === '?') {
    return { kind: 'help' };
  }
  if (verb === 'link' || verb === 'connect') {
    return { kind: 'link' };
  }
  if (verb === 'select' || verb === 'sel') {
    if (charQuery === null && tail[0]?.quoted) {
      charQuery = tail[0].value;
    }
    return { kind: 'select', charQuery };
  }
  if (verb === 'sheet' || verb === 'sh') {
    if (charQuery === null && tail[0]?.quoted) {
      charQuery = tail[0].value;
    }
    return { kind: 'sheet', charQuery };
  }
  if (verb === 'roll' || verb === 'r') {
    return parseRollTail(tail, charQuery);
  }
  if (verb === 'damage' || verb === 'dam') {
    const args = tail.map((t) => t.value).join(' ').trim();
    return { kind: 'damage', charQuery, args };
  }
  if (verb === 'inventory' || verb === 'inv') {
    const args = tail.map((t) => t.value).join(' ').trim();
    return { kind: 'inventory', charQuery, args };
  }
  if (verb === 'forge') {
    const args = tail.map((t) => t.value).join(' ').trim();
    return { kind: 'forge', charQuery, args };
  }
  if (verb === 'heal' || verb === 'rest') {
    const args = tail.map((t) => t.value).join(' ').trim();
    return { kind: 'heal', charQuery, args };
  }
  if (verb === 'exertion' || verb === 'exert' || verb === 'ex') {
    const args = tail.map((t) => t.value).join(' ').trim();
    return { kind: 'exertion', charQuery, args };
  }
  if (verb === 'break' || verb === 'broken' || verb === 'brk') {
    const args = tail.map((t) => t.value).join(' ').trim();
    return { kind: 'broken', charQuery, args, mode: 'on' };
  }
  if (verb === 'unbreak' || verb === 'mend' || verb === 'splint') {
    const args = tail.map((t) => t.value).join(' ').trim();
    return { kind: 'broken', charQuery, args, mode: 'off' };
  }
  if (verb === 'stats' || verb === 'stat' || verb === 'vitals') {
    if (charQuery === null && tail[0]?.quoted) {
      charQuery = tail[0].value;
    }
    return { kind: 'stats', charQuery };
  }
  if (verb === 'combat' || verb === 'cb' || verb === 'fight') {
    const args = tail.map((t) => (t.quoted ? `"${t.value}"` : t.value)).join(' ').trim();
    return { kind: 'combat', charQuery, args };
  }
  if (verb === 'init' || verb === 'initiative') {
    const args = tail.map((t) => (t.quoted ? `"${t.value}"` : t.value)).join(' ').trim();
    return { kind: 'init', charQuery, args };
  }

  return {
    kind: 'error',
    message: `Unknown option \`${actionTokens[0].value.slice(0, 40)}\`. Type \`/corps\` in Discord to browse all commands: \`help\`, \`link\`, \`search\`, \`select\`, \`sheet\`, \`stats\`, \`combat\`, \`init\`, \`roll\`, \`damage\`, \`heal\`, \`exertion\`, \`broken\`, \`inventory\`, \`forge\`, or \`cmd\`.`,
  };
}

function buildHelpReply(): DiscordBotReply {
  return {
    embeds: [
      {
        title: '3G3 & CORPS Discord Slash Commands',
        description: 'Type **`/corps`** or **`/combat`** in Discord to see and pick every command with built-in option prompts. Character name matching is **case-sensitive**.',
        color: 0x0284c7,
        fields: [
          {
            name: 'Link Your Account (One-Time Setup)',
            value: '`/corps link` — Sends you a private 1-click link to connect Discord to your Google workbench account.\n`/randomchar` — Post a random synced character (+ portrait).',
          },
          {
            name: 'Search, Select, Sheet & Stats',
            value:
              '`/corps search name:Mandy` — Case-sensitive character search.\n`/corps select [character:Mandy]` — Set channel default character.\n`/corps sheet [character:Mandy]` — Post character sheet + portrait.\n`/corps stats [character:Mandy]` — Live combat stats, defenses, vitals & weapons.',
          },
          {
            name: 'Combat & Initiative (CORPS 2e)',
            value:
              '`/combat start` — Start combat & pin live Initiative Board.\n`/corps init skill:Handgun [weapon_mod] [unready] [held] [arc]` — Pick opening skill & Initiative.\n`/combat go` · `/combat single` · `/combat combo` · `/combat defense` · `/combat end_turn` · `/combat next` · `/combat board` · `/combat undo` · `/combat redo` · `/combat end_combat`',
          },
          {
            name: 'Roll Dice (CORPS 2e)',
            value:
              '`/corps roll x:3` — Roll Difficulty `3` (vs base Lv `0`).\n`/corps roll x:5 level:4 [name:Punch]` — Roll custom level vs Difficulty `5`.\n`/corps roll x:5 stat:Punch [character:Mandy]` — Roll Attribute/Skill vs Difficulty `5`.',
          },
          {
            name: 'Damage (CORPS Only)',
            value:
              '`/corps damage dv:10 type:LT location:torso [special:AP|HP] [character]`\nPick body parts & called shots (`head`, `face`, `eye`, `throat`, `spine`, `groin`, etc.) right from the slash menu.',
          },
          {
            name: 'Inventory & Forge Catalog (CORPS Only)',
            value:
              '`/corps inventory action:<list|find|equip|carry|stow> [item] [count] [character]`\n`/corps forge action:<list|find|equip|carry|stow> [item] [count] [character]` — Search or add saved Forge builds & Core/Expansion gear.',
          },
          {
            name: 'Heal, Exertion, Broken Bones & Shorthand (CORPS Only)',
            value:
              '`/corps heal [preset:shock|1hr|1day|30days|all] [amount] [type] [location]`\n`/corps exertion [action:status|add|recover|set|reset] [amount]`\n`/corps broken [location] [mode:on|off|toggle]`\n`/corps cmd text:<shorthand>` — Run quick shorthand syntax.',
          },
        ],
        footer: { text: '3G3 & CORPS Workbench · Slash Commands: /corps · /combat · /randomchar' },
      },
    ],
  };
}

function formatNumberedCharacterList(
  header: string,
  matches: SyncedDiscordCharacter[],
  includeReplyHint: boolean,
  discordUserId?: string,
): DiscordBotReply {
  const sliced = matches.slice(0, 25);
  const lines = sliced.map((c, idx) => {
    const sys = c.system || 'CORPS';
    const concept = c.concept ? ` — *${c.concept.slice(0, 50)}*` : '';
    return `**${idx + 1}.** ${c.name} \`[${sys}]\`${concept}`;
  });
  const footer =
    matches.length > 25 ? `\n*(Showing first 25 of ${matches.length} matches)*` : '';
  const hint = includeReplyHint
    ? '\n\nChoose an option from the dropdown menu below.'
    : '';
  const components =
    includeReplyHint && discordUserId
      ? buildSelectMenuComponents(
          discordUserId,
          'Choose a character…',
          sliced.map((c, idx) => ({
            label: `${idx + 1}. ${c.name}`,
            description: `${c.system || 'CORPS'}${c.concept ? ` — ${c.concept}` : ''}`,
            value: String(idx + 1),
          })),
        )
      : undefined;
  return {
    content: `${header}\n${lines.join('\n')}${footer}${hint}`,
    components,
  };
}

function formatNumberedStatList(
  char: SyncedDiscordCharacter,
  matches: SyncedDiscordRollable[],
  difficulty: number,
  discordUserId?: string,
): DiscordBotReply {
  const sliced = matches.slice(0, 25);
  const lines = sliced.map((r, idx) => {
    const tag = r.kind === 'attr' ? 'Attr' : r.kind === 'aspect' ? 'Aspect' : 'Skill';
    const deb = r.diffPenalty ? ` (+${r.diffPenalty} Diff)` : '';
    return `**${idx + 1}.** ${r.name} \`[${tag} · Lv ${r.level}]\`${deb}`;
  });
  const components = discordUserId
    ? buildSelectMenuComponents(
        discordUserId,
        'Choose an Attribute or Skill to roll…',
        sliced.map((r, idx) => ({
          label: `${idx + 1}. ${r.name}`,
          description: `Lv ${r.level}${r.diffPenalty ? ` (+${r.diffPenalty} Diff)` : ''}`,
          value: String(idx + 1),
        })),
      )
    : undefined;
  return {
    content:
      `Multiple Attributes/Skills on **${char.name}** matched for Difficulty **${difficulty}**:\n` +
      `${lines.join('\n')}\n\n` +
      `Choose an option from the dropdown menu below.`,
    components,
  };
}

function findCharactersCaseSensitive(
  chars: SyncedDiscordCharacter[],
  query: string,
): SyncedDiscordCharacter[] {
  if (!query) return chars.slice();
  return chars.filter((c) => c.name.includes(query));
}

function findRollablesForQuery(
  char: SyncedDiscordCharacter,
  query: string,
): SyncedDiscordRollable[] {
  const list = Array.isArray(char.rollables) ? char.rollables : [];
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const exact: SyncedDiscordRollable[] = [];
  const partial: SyncedDiscordRollable[] = [];
  const seen = new Set<string>();

  for (const r of list) {
    if (seen.has(r.key)) continue;
    const names = [r.shortName, r.name, ...(Array.isArray(r.aliases) ? r.aliases : [])]
      .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
      .map((s) => s.trim().toLowerCase());

    if (names.some((n) => n === q)) {
      seen.add(r.key);
      exact.push(r);
    } else if (names.some((n) => n.includes(q))) {
      seen.add(r.key);
      partial.push(r);
    }
  }

  if (exact.length > 0) return exact;
  return partial;
}

function rollDie(sides = 10): number {
  return crypto.randomInt(1, sides + 1);
}

function evaluateCorpsRollTarget(skill: number, difficulty: number): {
  label: string;
  target: number | null;
  diffDelta: number;
  oddsPct: number;
  isLongShot: boolean;
  longShotSecondTarget: number | null;
} {
  const s = Math.round(Number(skill) || 0);
  const d = Math.max(0, Math.round(Number(difficulty) || 0));
  const delta = d - s;
  if (delta <= 0) {
    return {
      label: 'Auto Success (No Roll)',
      target: 10,
      diffDelta: delta,
      oddsPct: 100,
      isLongShot: false,
      longShotSecondTarget: null,
    };
  }
  if (delta <= 5) {
    const target = 11 - 2 * delta;
    return {
      label: `${target} or less on 1d10`,
      target,
      diffDelta: delta,
      oddsPct: target * 10,
      isLongShot: false,
      longShotSecondTarget: null,
    };
  }
  const secondDelta = delta - 5;
  if (secondDelta <= 5) {
    const secondTarget = 11 - 2 * secondDelta;
    return {
      label: `Long Shot (1, then ≤ ${secondTarget})`,
      target: 1,
      diffDelta: delta,
      oddsPct: secondTarget,
      isLongShot: true,
      longShotSecondTarget: secondTarget,
    };
  }
  return {
    label: 'Impossible (Diff − Lv > 10)',
    target: null,
    diffDelta: delta,
    oddsPct: 0,
    isLongShot: false,
    longShotSecondTarget: null,
  };
}

function executeDifficultyRollReply(difficulty: number): DiscordBotReply {
  const effectiveDiff = Math.max(0, difficulty);
  const calc = evaluateCorpsRollTarget(0, effectiveDiff);

  let outcomeLabel = 'FAILURE';
  let color = 0xef4444;
  let rollSummary = '';
  let diceValue = '—';

  if (calc.oddsPct >= 100) {
    outcomeLabel = 'AUTO SUCCESS';
    color = 0x10b981;
    diceValue = 'No roll needed';
    rollSummary = `Difficulty **${effectiveDiff}** vs base Lv **0** → **AUTOMATIC SUCCESS**!`;
  } else if (calc.oddsPct <= 0 || calc.target === null) {
    outcomeLabel = 'IMPOSSIBLE';
    color = 0xef4444;
    diceValue = '0% chance';
    rollSummary = `Difficulty **${effectiveDiff}** vs base Lv **0** (Δ +${calc.diffDelta}) → **IMPOSSIBLE** (Difficulty exceeds Level by more than 10).`;
  } else if (calc.isLongShot && calc.longShotSecondTarget !== null) {
    const r1 = rollDie(10);
    if (r1 !== 1) {
      outcomeLabel = 'FAILURE';
      color = 0xef4444;
      diceValue = `${r1} (needed 1)`;
      rollSummary = `Long Shot (**1**, then **≤ ${calc.longShotSecondTarget}**, ${calc.oddsPct}%) → Die 1 rolled **${r1}** → **FAILURE**.`;
    } else {
      const r2 = rollDie(10);
      const ok = r2 <= calc.longShotSecondTarget;
      outcomeLabel = ok ? 'LONG SHOT SUCCESS' : 'CONFIRMATION FAIL';
      color = ok ? 0x10b981 : 0xef4444;
      diceValue = `[1, ${r2}]`;
      const margin = Math.abs(calc.longShotSecondTarget - r2);
      rollSummary = `Long Shot (**1**, then **≤ ${calc.longShotSecondTarget}**, ${calc.oddsPct}%) → Rolled **[1, ${r2}]** → **${
        ok ? `LONG SHOT SUCCESS (by ${margin})` : `FAILURE (missed by ${margin})`
      }**!`;
    }
  } else {
    const r1 = rollDie(10);
    const ok = r1 <= calc.target;
    const margin = Math.abs(calc.target - r1);
    outcomeLabel = ok ? 'SUCCESS' : 'FAILURE';
    color = ok ? 0x10b981 : 0xef4444;
    diceValue = `**${r1}**`;
    rollSummary = `Target **≤ ${calc.target}** (${calc.oddsPct}%) on \`1d10\` → Rolled **${r1}** → **${
      ok ? `SUCCESS (by ${margin})` : `FAILURE (missed by ${margin})`
    }**!`;
  }

  return {
    embeds: [
      {
        title: `CORPS Difficulty ${effectiveDiff} Roll`,
        description: rollSummary,
        color,
        fields: [
          { name: 'Base Level', value: 'Lv **0**', inline: true },
          { name: 'Difficulty', value: `**${effectiveDiff}**`, inline: true },
          { name: 'Target', value: calc.label, inline: true },
          { name: 'Roll', value: diceValue, inline: true },
          { name: 'Outcome', value: `**${outcomeLabel}**`, inline: true },
        ],
        footer: { text: '3G3 & CORPS Workbench · /corps roll' },
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

function executeCustomValueRollReply(
  level: number,
  difficulty: number,
  label: string | null,
): DiscordBotReply {
  const effectiveDiff = Math.max(0, difficulty);
  const calc = evaluateCorpsRollTarget(level, effectiveDiff);
  const hasCustomName = Boolean(label && label.trim());
  const titleLabel = hasCustomName ? label!.trim().slice(0, 64) : 'Custom Value';

  let outcomeLabel = 'FAILURE';
  let color = 0xef4444;
  let rollSummary = '';
  let diceValue = '—';

  if (calc.oddsPct >= 100) {
    outcomeLabel = 'AUTO SUCCESS';
    color = 0x10b981;
    diceValue = 'No roll needed';
    rollSummary = `**${titleLabel}** (Lv **${level}**) meets or exceeds Difficulty **${effectiveDiff}** → **AUTOMATIC SUCCESS**!`;
  } else if (calc.oddsPct <= 0 || calc.target === null) {
    outcomeLabel = 'IMPOSSIBLE';
    color = 0xef4444;
    diceValue = '0% chance';
    rollSummary = `**${titleLabel}** (Lv **${level}**) vs Difficulty **${effectiveDiff}** (Δ +${calc.diffDelta}) → **IMPOSSIBLE** (Difficulty exceeds Level by more than 10).`;
  } else if (calc.isLongShot && calc.longShotSecondTarget !== null) {
    const r1 = rollDie(10);
    if (r1 !== 1) {
      outcomeLabel = 'FAILURE';
      color = 0xef4444;
      diceValue = `${r1} (needed 1)`;
      rollSummary = `Long Shot (**1**, then **≤ ${calc.longShotSecondTarget}**, ${calc.oddsPct}%) → Die 1 rolled **${r1}** → **FAILURE**.`;
    } else {
      const r2 = rollDie(10);
      const ok = r2 <= calc.longShotSecondTarget;
      outcomeLabel = ok ? 'LONG SHOT SUCCESS' : 'CONFIRMATION FAIL';
      color = ok ? 0x10b981 : 0xef4444;
      diceValue = `[1, ${r2}]`;
      const margin = Math.abs(calc.longShotSecondTarget - r2);
      rollSummary = `Long Shot (**1**, then **≤ ${calc.longShotSecondTarget}**, ${calc.oddsPct}%) → Rolled **[1, ${r2}]** → **${
        ok ? `LONG SHOT SUCCESS (by ${margin})` : `FAILURE (missed by ${margin})`
      }**!`;
    }
  } else {
    const r1 = rollDie(10);
    const ok = r1 <= calc.target;
    const margin = Math.abs(calc.target - r1);
    outcomeLabel = ok ? 'SUCCESS' : 'FAILURE';
    color = ok ? 0x10b981 : 0xef4444;
    diceValue = `**${r1}**`;
    rollSummary = `Target **≤ ${calc.target}** (${calc.oddsPct}%) on \`1d10\` → Rolled **${r1}** → **${
      ok ? `SUCCESS (by ${margin})` : `FAILURE (missed by ${margin})`
    }**!`;
  }

  return {
    embeds: [
      {
        title: `${titleLabel} Roll (Lv ${level})`,
        description: rollSummary,
        color,
        fields: [
          { name: hasCustomName ? titleLabel : 'Skill / Value', value: `Lv **${level}**`, inline: true },
          { name: 'Difficulty', value: `**${effectiveDiff}**`, inline: true },
          { name: 'Target', value: calc.label, inline: true },
          { name: 'Roll', value: diceValue, inline: true },
          { name: 'Outcome', value: `**${outcomeLabel}**`, inline: true },
        ],
        footer: { text: '3G3 & CORPS Workbench · /corps roll' },
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

function executeStatRollReply(
  char: SyncedDiscordCharacter,
  stat: SyncedDiscordRollable,
  difficulty: number,
): DiscordBotReply {
  const diffPen = stat.diffPenalty ? Math.max(0, Math.round(stat.diffPenalty)) : 0;
  const effectiveDiff = Math.max(0, difficulty + diffPen);
  const calc = evaluateCorpsRollTarget(stat.level, effectiveDiff);
  const diffDisplay = diffPen > 0 ? `${effectiveDiff} (${difficulty} + ${diffPen} Debility)` : `${effectiveDiff}`;
  const sysTag = char.system || 'CORPS';

  let outcomeLabel = 'FAILURE';
  let color = 0xef4444;
  let rollSummary = '';
  let diceValue = '—';

  if (calc.oddsPct >= 100) {
    outcomeLabel = 'AUTO SUCCESS';
    color = 0x10b981;
    diceValue = 'No roll needed';
    rollSummary = `**${stat.name}** (Lv **${stat.level}**) meets or exceeds Difficulty **${diffDisplay}** → **AUTOMATIC SUCCESS**!`;
  } else if (calc.oddsPct <= 0 || calc.target === null) {
    outcomeLabel = 'IMPOSSIBLE';
    color = 0xef4444;
    diceValue = '0% chance';
    rollSummary = `**${stat.name}** (Lv **${stat.level}**) vs Difficulty **${diffDisplay}** (Δ +${calc.diffDelta}) → **IMPOSSIBLE** (Difficulty exceeds Level by more than 10).`;
  } else if (calc.isLongShot && calc.longShotSecondTarget !== null) {
    const r1 = rollDie(10);
    if (r1 !== 1) {
      outcomeLabel = 'FAILURE';
      color = 0xef4444;
      diceValue = `${r1} (needed 1)`;
      rollSummary = `Long Shot (**1**, then **≤ ${calc.longShotSecondTarget}**, ${calc.oddsPct}%) → Die 1 rolled **${r1}** → **FAILURE**.`;
    } else {
      const r2 = rollDie(10);
      const ok = r2 <= calc.longShotSecondTarget;
      outcomeLabel = ok ? 'LONG SHOT SUCCESS' : 'CONFIRMATION FAIL';
      color = ok ? 0x10b981 : 0xef4444;
      diceValue = `[1, ${r2}]`;
      const margin = Math.abs(calc.longShotSecondTarget - r2);
      rollSummary = `Long Shot (**1**, then **≤ ${calc.longShotSecondTarget}**, ${calc.oddsPct}%) → Rolled **[1, ${r2}]** → **${
        ok ? `LONG SHOT SUCCESS (by ${margin})` : `FAILURE (missed by ${margin})`
      }**!`;
    }
  } else {
    const r1 = rollDie(10);
    const ok = r1 <= calc.target;
    const margin = Math.abs(calc.target - r1);
    outcomeLabel = ok ? 'SUCCESS' : 'FAILURE';
    color = ok ? 0x10b981 : 0xef4444;
    diceValue = `**${r1}**`;
    rollSummary = `Target **≤ ${calc.target}** (${calc.oddsPct}%) on \`1d10\` → Rolled **${r1}** → **${
      ok ? `SUCCESS (by ${margin})` : `FAILURE (missed by ${margin})`
    }**!`;
  }

  return {
    embeds: [
      {
        title: `${char.name} — ${stat.name} Roll`,
        description: rollSummary,
        color,
        fields: [
          { name: stat.kind === 'attr' ? 'Attribute Level' : 'Skill Level', value: `Lv **${stat.level}**`, inline: true },
          { name: 'Difficulty', value: `**${diffDisplay}**`, inline: true },
          { name: 'Target', value: calc.label, inline: true },
          { name: 'Roll', value: diceValue, inline: true },
          { name: 'Outcome', value: `**${outcomeLabel}**`, inline: true },
        ],
        footer: { text: `3G3 & CORPS Workbench · ${sysTag} · /corps roll` },
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

async function buildSheetReply(char: SyncedDiscordCharacter): Promise<DiscordBotReply> {
  const attachment = await resolveCharacterAttachment(char);
  const data = buildDiscordCharacterMessageData(char, attachment, '/corps sheet');
  return {
    content: data.content,
    embeds: data.embeds,
    attachments: data.attachments,
    fileAttachment: attachment,
  };
}

function executeCharacterStatRoll(
  promptKey: string,
  discordUserId: string,
  char: SyncedDiscordCharacter,
  difficulty: number,
  statQuery: string,
): DiscordBotReply {
  if (!Array.isArray(char.rollables) || char.rollables.length === 0) {
    return {
      content: `**${char.name}** does not have synced Attributes/Skills yet. Open the workbench → **Account Profile → Discord Bot** and click **Sync My Characters Now** to update your roster.`,
    };
  }
  const matches = findRollablesForQuery(char, statQuery);
  if (matches.length === 0) {
    const attrsSample = char.rollables
      .filter((r) => r.kind === 'attr')
      .map((r) => r.shortName)
      .join(', ');
    return {
      content: `No Attribute or Skill matching **"${statQuery}"** was found on **${char.name}**.${
        attrsSample ? ` Attributes: \`${attrsSample}\`.` : ''
      }`,
    };
  }
  if (matches.length === 1) {
    return executeStatRollReply(char, matches[0], difficulty);
  }
  setPendingPrompt(promptKey, {
    kind: 'roll_stat',
    character: char,
    options: matches.slice(0, 25),
    difficulty,
    createdAt: Date.now(),
  });
  return formatNumberedStatList(char, matches, difficulty, discordUserId);
}

function noSyncedCharsReply(isLinked = false): DiscordBotReply {
  if (isLinked) {
    return {
      content:
        'Your Discord account is linked, but you have no characters synced yet. Open **3G3 & CORPS Workbench → Account Profile → Discord Bot** and click **Sync My Characters Now**.',
    };
  }
  return {
    content:
      'Your Discord account is not linked yet. Run **`/corps link`** to get a private 1-click link and connect it to your Google workbench account.',
  };
}

export async function loadCharactersForDiscordUser(
  discordUserId: string,
  bypassCache = true,
): Promise<{
  linked: boolean;
  linkKey: string;
  ownerId: string;
  characters: SyncedDiscordCharacter[];
  builds: SyncedDiscordBuild[];
}> {
  const botToken = (process.env.DISCORD_BOT_TOKEN || '').trim();
  if (botToken && /^\d{15,25}$/.test(discordUserId)) {
    const roster = await fetchDiscordCharactersFromFirestore(discordUserId, botToken, bypassCache);
    if (roster.linked) {
      if (discordCharStore.has(discordUserId)) {
        discordCharStore.delete(discordUserId);
      }
      return {
        linked: true,
        linkKey: roster.linkKey || '',
        ownerId: roster.ownerId || '',
        characters: roster.characters,
        builds: roster.builds || [],
      };
    }
    if (getFirebaseAppletConfig()) {
      if (discordCharStore.has(discordUserId)) {
        discordCharStore.delete(discordUserId);
      }
      return { linked: false, linkKey: '', ownerId: '', characters: [], builds: [] };
    }
  }
  const fallback = discordCharStore.get(discordUserId) || [];
  return { linked: fallback.length > 0, linkKey: '', ownerId: '', characters: fallback, builds: [] };
}

function formatCorpsActionReply(res: DiscordCorpsActionResult, cmdTag: string): DiscordBotReply {
  const desc = [res.summary, res.details.length > 0 ? res.details.join('\n') : '']
    .filter(Boolean)
    .join('\n\n')
    .slice(0, 3950);
  return {
    embeds: [
      {
        title: res.title.slice(0, 250),
        description: desc,
        color: res.color,
        footer: { text: `3G3 & CORPS Workbench · CORPS Only · ${cmdTag}` },
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

function executeCorpsOnlyCommand(params: {
  kind: 'damage' | 'inventory' | 'forge' | 'heal' | 'exertion' | 'broken';
  discordUserId: string;
  linkKey: string;
  char: SyncedDiscordCharacter;
  args: string;
  builds: SyncedDiscordBuild[];
  brokenMode?: 'on' | 'off' | 'toggle';
}): DiscordBotReply {
  const { kind, discordUserId, linkKey, char, args, builds, brokenMode } = params;
  const sys = char.system || 'CORPS';
  if (sys !== 'CORPS') {
    return {
      embeds: [
        {
          title: `CORPS-Only Command`,
          description: `\`${kind}\` is only enabled for **CORPS** characters.\n**${char.name}** is a **${sys}** character.`,
          color: 0xef4444,
          footer: { text: '3G3 & CORPS Workbench · CORPS Only' },
        },
      ],
    };
  }

  if (!char.corpsStateJson) {
    return {
      content: `**${char.name}** needs a fresh sync to enable live \`${kind}\` commands. Open **3G3 & CORPS Workbench → Account Profile → Discord Bot** and click **Sync My Characters Now** once.`,
    };
  }

  let parsedState: CorpsBotState | null = null;
  try {
    parsedState = JSON.parse(char.corpsStateJson) as CorpsBotState;
  } catch {
    parsedState = null;
  }
  if (!parsedState) {
    return {
      content: `Could not read synced CORPS state for **${char.name}**. Please re-sync from **Account Profile → Discord Bot**.`,
    };
  }

  const res =
    kind === 'damage'
      ? executeDiscordCorpsDamage(parsedState, args, char.embed, char.discordText)
      : kind === 'inventory'
      ? executeDiscordCorpsInventory(parsedState, args, char.embed, char.discordText)
      : kind === 'heal'
      ? executeDiscordCorpsHeal(parsedState, args, char.embed, char.discordText)
      : kind === 'exertion'
      ? executeDiscordCorpsExertion(parsedState, args, char.embed, char.discordText)
      : kind === 'broken'
      ? executeDiscordCorpsBroken(parsedState, args, char.embed, char.discordText, brokenMode ?? 'on')
      : executeDiscordCorpsForge(parsedState, builds, args, char.embed, char.discordText);

  if (res.mutated && res.nextState) {
    const corpsStateJson = JSON.stringify(res.nextState);
    recordCorpsOverlayMutation({
      discordUserId,
      linkKey,
      charId: char.id,
      charName: char.name,
      summary: res.summary,
      nextState: res.nextState,
      nextEmbed: res.nextEmbed,
      nextDiscordText: res.nextDiscordText,
    });
    if (linkKey) {
      void persistCorpsMutationToFirestoreAdmin({
        linkKey,
        charId: char.id,
        corpsStateJson,
        embed: res.nextEmbed,
        discordText: res.nextDiscordText,
      });
    }
    // Also update in-memory fallback store if active (e.g. local/offline testing)
    const fallbackList = discordCharStore.get(discordUserId);
    if (fallbackList) {
      const idx = fallbackList.findIndex((c) => c.id === char.id);
      if (idx >= 0) {
        fallbackList[idx] = {
          ...fallbackList[idx],
          corpsStateJson,
          embed: res.nextEmbed || fallbackList[idx].embed,
          discordText: res.nextDiscordText || fallbackList[idx].discordText,
          updatedAt: Date.now(),
        };
      }
    }
  }

  return formatCorpsActionReply(res, `/corps ${kind}`);
}

function findChannelDefaultInRoster(
  channelId: string,
  discordUserId: string,
  chars: SyncedDiscordCharacter[],
): SyncedDiscordCharacter | null {
  const key = `${channelId}:${discordUserId}`;
  const charId = discordChannelDefaultStore.get(key);
  if (!charId) return null;
  const found = chars.find((c) => c.id === charId) || null;
  if (!found && chars.length > 0) {
    deleteChannelDefaultCharacter(channelId, discordUserId);
  }
  return found;
}

function noCharMatchReply(query: string): DiscordBotReply {
  return {
    content: `No characters found matching **"${query}"** (character matching is case-sensitive).`,
  };
}

function noDefaultCharReply(actionHint: string): DiscordBotReply {
  return {
    content: `You don't have a default character selected in this channel yet. Run \`/corps select\` first, or pass the \`character\` option directly (e.g. \`${actionHint}\`).`,
  };
}

export async function handleDiscordBotMessage(params: {
  channelId: string;
  discordUserId: string;
  content: string;
}): Promise<DiscordBotReply | null> {
  const { channelId, discordUserId, content } = params;
  const promptKey = `${channelId}:${discordUserId}`;
  const trimmed = (content || '').trim();
  if (!trimmed) return null;

  // 1. Check if the message is a fresh /corps command first
  const parsed = parseCorpsCommand(trimmed);
  if (parsed) {
    // Starting a new command clears any stale pending selection prompt for this user in this channel
    pendingPrompts.delete(promptKey);

    if (parsed.kind === 'help') return buildHelpReply();
    if (parsed.kind === 'link') {
      return {
        content:
          'For privacy, run the slash command **`/corps link`** instead — Discord will send your personal 1-click link only to you.',
      };
    }
    if (parsed.kind === 'error') return { content: parsed.message };

    // Difficulty-only or custom value/skill roll requires no synced character at all!
    if (parsed.kind === 'roll') {
      if (parsed.customLevel !== null) {
        return executeCustomValueRollReply(parsed.customLevel, parsed.x, parsed.statQuery);
      }
      if (parsed.statQuery === null && parsed.charQuery === null) {
        return executeDifficultyRollReply(parsed.x);
      }
    }

    const roster = await loadCharactersForDiscordUser(discordUserId);
    const userChars = roster.characters;

    // `forge` / `forge list` / `forge find <item>` works even without any synced or selected character!
    if (parsed.kind === 'forge') {
      const firstWord = parsed.args.trim().split(/\s+/)[0]?.toLowerCase() || '';
      if (
        firstWord === '' ||
        firstWord === 'list' ||
        firstWord === 'all' ||
        firstWord === 'show' ||
        firstWord === 'find' ||
        firstWord === 'search' ||
        firstWord === 'lookup'
      ) {
        const res = executeDiscordCorpsForge(null, roster.builds, parsed.args);
        return formatCorpsActionReply(res, '/corps forge');
      }
    }

    if (userChars.length === 0) {
      return noSyncedCharsReply(roster.linked);
    }

    // Search-only: /corps "Mandy"
    if (parsed.kind === 'search') {
      const matches = findCharactersCaseSensitive(userChars, parsed.charQuery);
      if (matches.length === 0) return noCharMatchReply(parsed.charQuery);
      const header = parsed.charQuery
        ? `Characters matching **"${parsed.charQuery}"** (${matches.length}):`
        : `Your synced characters (${matches.length}):`;
      return formatNumberedCharacterList(header, matches, false);
    }

    // Select default character: /corps ["Mandy"] select
    if (parsed.kind === 'select') {
      if (parsed.charQuery === null) {
        const current = findChannelDefaultInRoster(channelId, discordUserId, userChars);
        const header = current
          ? `Current default character in this channel: **${current.name}** \`[${current.system || 'CORPS'}]\`.\nChoose a character to switch to:`
          : 'No default character is selected in this channel yet. Choose one from your synced characters:';
        setPendingPrompt(promptKey, {
          kind: 'select_char',
          options: userChars.slice(0, 25),
          linkKey: roster.linkKey,
          ownerId: roster.ownerId,
          createdAt: Date.now(),
        });
        return formatNumberedCharacterList(header, userChars, true, discordUserId);
      }
      const matches = findCharactersCaseSensitive(userChars, parsed.charQuery);
      if (matches.length === 0) return noCharMatchReply(parsed.charQuery);
      if (matches.length === 1) {
        const chosen = matches[0];
        const saved = setChannelDefaultCharacter(channelId, discordUserId, chosen.id);
        if (roster.linkKey) {
          queuePendingChannelDefault(roster.linkKey, saved);
          void persistChannelDefaultToFirestoreAdmin({
            linkKey: roster.linkKey,
            ownerId: roster.ownerId,
            discordUserId,
            channelId: saved.channelId,
            charId: saved.charId,
            selectedAtMs: saved.selectedAtMs,
          });
        }
        return {
          content: `Selected **${chosen.name}** \`[${chosen.system || 'CORPS'}]\` as your default character in this channel.`,
        };
      }
      setPendingPrompt(promptKey, {
        kind: 'select_char',
        options: matches.slice(0, 25),
        linkKey: roster.linkKey,
        ownerId: roster.ownerId,
        createdAt: Date.now(),
      });
      return formatNumberedCharacterList(
        `Multiple characters matched **"${parsed.charQuery}"** for \`select\`:`,
        matches,
        true,
        discordUserId,
      );
    }

    // Show character sheet: /corps ["Mandy"] sheet
    if (parsed.kind === 'sheet') {
      if (parsed.charQuery === null) {
        const def = findChannelDefaultInRoster(channelId, discordUserId, userChars);
        if (!def) return noDefaultCharReply('/corps sheet character:Mandy');
        return buildSheetReply(def);
      }
      const matches = findCharactersCaseSensitive(userChars, parsed.charQuery);
      if (matches.length === 0) return noCharMatchReply(parsed.charQuery);
      if (matches.length === 1) {
        return buildSheetReply(matches[0]);
      }
      setPendingPrompt(promptKey, {
        kind: 'sheet_char',
        options: matches.slice(0, 25),
        createdAt: Date.now(),
      });
      return formatNumberedCharacterList(
        `Multiple characters matched **"${parsed.charQuery}"** for \`sheet\`:`,
        matches,
        true,
        discordUserId,
      );
    }

    // Roll command with stat or character: /corps ["Mandy"] roll X ["Y"]
    if (parsed.kind === 'roll') {
      if (parsed.statQuery === null) {
        // User passed a character name + `roll X` with no stat -> CORPS Difficulty X vs base Lv 0
        return executeDifficultyRollReply(parsed.x);
      }

      if (parsed.charQuery === null) {
        const def = findChannelDefaultInRoster(channelId, discordUserId, userChars);
        if (!def) return noDefaultCharReply(`/corps roll x:${parsed.x} stat:${parsed.statQuery} character:Mandy`);
        return executeCharacterStatRoll(promptKey, discordUserId, def, parsed.x, parsed.statQuery);
      }

      const matches = findCharactersCaseSensitive(userChars, parsed.charQuery);
      if (matches.length === 0) return noCharMatchReply(parsed.charQuery);
      if (matches.length === 1) {
        return executeCharacterStatRoll(promptKey, discordUserId, matches[0], parsed.x, parsed.statQuery);
      }
      setPendingPrompt(promptKey, {
        kind: 'roll_char',
        options: matches.slice(0, 25),
        difficulty: parsed.x,
        statQuery: parsed.statQuery,
        createdAt: Date.now(),
      });
      return formatNumberedCharacterList(
        `Multiple characters matched **"${parsed.charQuery}"** for \`roll ${parsed.x} "${parsed.statQuery}"\`:`,
        matches,
        true,
        discordUserId,
      );
    }

    // Character Stats inspection: /corps ["Mandy"] stats
    if (parsed.kind === 'stats') {
      const channelCombat = getChannelCombatSession(channelId);
      if (parsed.charQuery === null) {
        const def = findChannelDefaultInRoster(channelId, discordUserId, userChars);
        if (!def) return noDefaultCharReply('/corps stats character:Mandy');
        return buildDiscordStatsReply(def, channelCombat);
      }
      const matches = findCharactersCaseSensitive(userChars, parsed.charQuery);
      if (matches.length === 0) return noCharMatchReply(parsed.charQuery);
      return buildDiscordStatsReply(matches[0], channelCombat);
    }

    // Combat & Initiative commands: /corps combat ... / /corps init ...
    if (parsed.kind === 'combat' || parsed.kind === 'init') {
      let resolvedChar: SyncedDiscordCharacter | null = null;
      if (parsed.charQuery) {
        const matches = findCharactersCaseSensitive(userChars, parsed.charQuery);
        if (matches.length === 0) return noCharMatchReply(parsed.charQuery);
        resolvedChar = matches[0];
      } else {
        resolvedChar = findChannelDefaultInRoster(channelId, discordUserId, userChars);
      }
      if (parsed.kind === 'init') {
        return executeDiscordInitCommand({
          channelId,
          discordUserId,
          linkKey: roster.linkKey,
          char: resolvedChar,
          args: parsed.args,
        });
      }
      return executeDiscordCombatCommand({
        channelId,
        discordUserId,
        linkKey: roster.linkKey,
        botToken: (process.env.DISCORD_BOT_TOKEN || '').trim(),
        char: resolvedChar,
        args: parsed.args,
      });
    }

    // CORPS-Only commands: damage, inventory, forge, heal, exertion, broken
    if (
      parsed.kind === 'damage' ||
      parsed.kind === 'inventory' ||
      parsed.kind === 'forge' ||
      parsed.kind === 'heal' ||
      parsed.kind === 'exertion' ||
      parsed.kind === 'broken'
    ) {
      const actionHint =
        parsed.kind === 'damage'
          ? '/corps damage dv:10 type:LT location:torso character:Mandy'
          : parsed.kind === 'inventory'
          ? '/corps inventory action:list character:Mandy'
          : parsed.kind === 'heal'
          ? '/corps heal preset:1day character:Mandy'
          : parsed.kind === 'exertion'
          ? '/corps exertion action:add amount:2 character:Mandy'
          : parsed.kind === 'broken'
          ? '/corps broken location:rarm mode:on character:Mandy'
          : '/corps forge action:equip item:Beretta 92F character:Mandy';

      const brokenMode = parsed.kind === 'broken' ? parsed.mode : undefined;

      if (parsed.charQuery === null) {
        const def = findChannelDefaultInRoster(channelId, discordUserId, userChars);
        if (!def) return noDefaultCharReply(actionHint);
        return executeCorpsOnlyCommand({
          kind: parsed.kind,
          discordUserId,
          linkKey: roster.linkKey,
          char: def,
          args: parsed.args,
          builds: roster.builds,
          brokenMode,
        });
      }

      const matches = findCharactersCaseSensitive(userChars, parsed.charQuery);
      if (matches.length === 0) return noCharMatchReply(parsed.charQuery);
      if (matches.length === 1) {
        return executeCorpsOnlyCommand({
          kind: parsed.kind,
          discordUserId,
          linkKey: roster.linkKey,
          char: matches[0],
          args: parsed.args,
          builds: roster.builds,
          brokenMode,
        });
      }
      if (parsed.kind === 'damage') {
        setPendingPrompt(promptKey, {
          kind: 'damage_char',
          options: matches.slice(0, 25),
          args: parsed.args,
          linkKey: roster.linkKey,
          createdAt: Date.now(),
        });
      } else if (parsed.kind === 'inventory') {
        setPendingPrompt(promptKey, {
          kind: 'inv_char',
          options: matches.slice(0, 25),
          args: parsed.args,
          linkKey: roster.linkKey,
          createdAt: Date.now(),
        });
      } else if (parsed.kind === 'forge') {
        setPendingPrompt(promptKey, {
          kind: 'forge_char',
          options: matches.slice(0, 25),
          args: parsed.args,
          linkKey: roster.linkKey,
          builds: roster.builds,
          createdAt: Date.now(),
        });
      } else {
        setPendingPrompt(promptKey, {
          kind: 'corps_char',
          corpsKind: parsed.kind,
          options: matches.slice(0, 25),
          args: parsed.args,
          linkKey: roster.linkKey,
          brokenMode,
          createdAt: Date.now(),
        });
      }
      return formatNumberedCharacterList(
        `Multiple characters matched **"${parsed.charQuery}"** for \`${parsed.kind}\`:`,
        matches,
        true,
        discordUserId,
      );
    }
  }

  // 2. Otherwise check if this user has an active numbered-list prompt in this channel
  const pending = getPendingPrompt(promptKey);
  if (!pending) return null;

  const lower = trimmed.toLowerCase();
  if (lower === 'cancel') {
    pendingPrompts.delete(promptKey);
    return { content: 'Selection cancelled.' };
  }

  if (!/^\d+$/.test(trimmed)) {
    // Ignore normal chat messages so the bot doesn't interrupt conversation
    return null;
  }

  const pickNum = Number(trimmed);
  if (!Number.isInteger(pickNum) || pickNum < 1 || pickNum > pending.options.length) {
    return {
      content: `Invalid number. Reply with a number from **1** to **${pending.options.length}** (or type \`cancel\`).`,
    };
  }

  pendingPrompts.delete(promptKey);
  const idx = pickNum - 1;

  if (pending.kind === 'select_char') {
    const chosen = pending.options[idx];
    const saved = setChannelDefaultCharacter(channelId, discordUserId, chosen.id);
    if (pending.linkKey) {
      queuePendingChannelDefault(pending.linkKey, saved);
      void persistChannelDefaultToFirestoreAdmin({
        linkKey: pending.linkKey,
        ownerId: pending.ownerId,
        discordUserId,
        channelId: saved.channelId,
        charId: saved.charId,
        selectedAtMs: saved.selectedAtMs,
      });
    }
    return {
      content: `Selected **${chosen.name}** \`[${chosen.system || 'CORPS'}]\` as your default character in this channel.`,
    };
  }

  if (pending.kind === 'sheet_char') {
    const chosen = pending.options[idx];
    return buildSheetReply(chosen);
  }

  if (pending.kind === 'roll_char') {
    const chosen = pending.options[idx];
    return executeCharacterStatRoll(promptKey, discordUserId, chosen, pending.difficulty, pending.statQuery);
  }

  if (pending.kind === 'roll_stat') {
    const chosenStat = pending.options[idx];
    return executeStatRollReply(pending.character, chosenStat, pending.difficulty);
  }

  if (pending.kind === 'damage_char') {
    const chosen = pending.options[idx];
    return executeCorpsOnlyCommand({
      kind: 'damage',
      discordUserId,
      linkKey: pending.linkKey,
      char: chosen,
      args: pending.args,
      builds: [],
    });
  }

  if (pending.kind === 'inv_char') {
    const chosen = pending.options[idx];
    return executeCorpsOnlyCommand({
      kind: 'inventory',
      discordUserId,
      linkKey: pending.linkKey,
      char: chosen,
      args: pending.args,
      builds: [],
    });
  }

  if (pending.kind === 'forge_char') {
    const chosen = pending.options[idx];
    return executeCorpsOnlyCommand({
      kind: 'forge',
      discordUserId,
      linkKey: pending.linkKey,
      char: chosen,
      args: pending.args,
      builds: pending.builds,
    });
  }

  if (pending.kind === 'corps_char') {
    const chosen = pending.options[idx];
    return executeCorpsOnlyCommand({
      kind: pending.corpsKind,
      discordUserId,
      linkKey: pending.linkKey,
      char: chosen,
      args: pending.args,
      builds: [],
      brokenMode: pending.brokenMode,
    });
  }

  return null;
}

// ── User-Installable & Guild-Installable Discord Slash Commands (/corps, /combat, /randomchar) ──

const HIT_LOC_CHOICES = [
  { name: 'Head (1)', value: 'head' },
  { name: 'Face', value: 'face' },
  { name: 'Eye', value: 'eye' },
  { name: 'Throat', value: 'throat' },
  { name: 'R.Arm (2)', value: 'rarm' },
  { name: 'Torso (3-4)', value: 'torso' },
  { name: 'Spine', value: 'spine' },
  { name: 'L.Arm (5)', value: 'larm' },
  { name: 'Abdomen (6)', value: 'abdomen' },
  { name: 'Groin', value: 'groin' },
  { name: 'Up R.Leg (7)', value: '7' },
  { name: 'Up L.Leg (8)', value: '8' },
  { name: 'Lo R.Leg (9)', value: '9' },
  { name: 'Lo L.Leg (10)', value: '10' },
  { name: 'All (0)', value: 'all' },
];

const BODY_PART_CHOICES = [
  { name: 'Head', value: 'head' },
  { name: 'Torso', value: 'torso' },
  { name: 'Abdomen', value: 'abdomen' },
  { name: 'R.Arm', value: 'rarm' },
  { name: 'L.Arm', value: 'larm' },
  { name: 'R.Leg', value: 'rleg' },
  { name: 'L.Leg', value: 'lleg' },
];

function buildCorpsSlashCommandBody(includeUserInstall: boolean): Record<string, unknown> {
  const base: Record<string, unknown> = {
    name: 'corps',
    description: 'CORPS sheets, rolls, damage, heal, gear, forge & combat',
    type: 1,
    options: [
      { type: 1, name: 'help', description: 'Show /corps commands' },
      { type: 1, name: 'link', description: 'Link Discord to your workbench' },
      {
        type: 1,
        name: 'search',
        description: 'Search your characters',
        options: [{ type: 3, name: 'name', description: 'Name match', required: true }],
      },
      {
        type: 1,
        name: 'select',
        description: 'Set default character',
        options: [{ type: 3, name: 'character', description: 'Character name', required: false }],
      },
      {
        type: 1,
        name: 'sheet',
        description: 'Show character sheet',
        options: [{ type: 3, name: 'character', description: 'Character name', required: false }],
      },
      {
        type: 1,
        name: 'stats',
        description: 'Show stats, defenses & gear',
        options: [{ type: 3, name: 'character', description: 'Character name', required: false }],
      },
      {
        type: 1,
        name: 'roll',
        description: 'Roll Difficulty, Stat, or custom',
        options: [
          { type: 4, name: 'x', description: 'Task Difficulty', required: true },
          { type: 4, name: 'level', description: 'Custom value/skill level', required: false },
          { type: 3, name: 'name', description: 'Name for custom roll (e.g. Punch)', required: false },
          { type: 3, name: 'stat', description: 'Character Attr or Skill', required: false },
          { type: 3, name: 'character', description: 'Character name', required: false },
        ],
      },
      {
        type: 1,
        name: 'damage',
        description: 'Apply CORPS damage',
        options: [
          { type: 4, name: 'dv', description: 'Damage Value', required: true },
          {
            type: 3,
            name: 'type',
            description: 'Damage type',
            required: true,
            choices: [
              { name: 'LT', value: 'LT' },
              { name: 'NL', value: 'NL' },
              { name: 'Comb', value: 'Comb' },
            ],
          },
          { type: 3, name: 'location', description: 'Hit location', required: true, choices: HIT_LOC_CHOICES },
          {
            type: 3,
            name: 'special',
            description: 'Ammo type',
            required: false,
            choices: [
              { name: 'Normal', value: 'Normal' },
              { name: 'AP', value: 'AP' },
              { name: 'HP', value: 'HP' },
            ],
          },
          { type: 3, name: 'character', description: 'Character name', required: false },
        ],
      },
      {
        type: 1,
        name: 'heal',
        description: 'Rest, clear shock, or heal',
        options: [
          {
            type: 3,
            name: 'preset',
            description: 'Rest period',
            required: false,
            choices: [
              { name: 'Status', value: 'status' },
              { name: 'Shock', value: 'shock' },
              { name: '1 Hour', value: '1hr' },
              { name: '1 Day', value: '1day' },
              { name: '30 Days', value: '30days' },
              { name: 'Full', value: 'all' },
            ],
          },
          { type: 4, name: 'amount', description: 'Direct heal amt', required: false },
          {
            type: 3,
            name: 'type',
            description: 'LT or NL',
            required: false,
            choices: [
              { name: 'LT', value: 'lt' },
              { name: 'NL', value: 'nl' },
            ],
          },
          {
            type: 3,
            name: 'location',
            description: 'Body part',
            required: false,
            choices: [...BODY_PART_CHOICES, { name: 'All', value: 'all' }],
          },
          { type: 3, name: 'character', description: 'Character name', required: false },
        ],
      },
      {
        type: 1,
        name: 'exertion',
        description: 'Manage Exertion',
        options: [
          {
            type: 3,
            name: 'action',
            description: 'Action',
            required: false,
            choices: [
              { name: 'Status', value: 'status' },
              { name: 'Add', value: 'add' },
              { name: 'Recover', value: 'recover' },
              { name: 'Set', value: 'set' },
              { name: 'Reset', value: 'reset' },
            ],
          },
          { type: 4, name: 'amount', description: 'Points', required: false },
          { type: 3, name: 'character', description: 'Character name', required: false },
        ],
      },
      {
        type: 1,
        name: 'broken',
        description: 'Manage broken bones',
        options: [
          { type: 3, name: 'location', description: 'Body part', required: false, choices: BODY_PART_CHOICES },
          {
            type: 3,
            name: 'mode',
            description: 'Set or clear',
            required: false,
            choices: [
              { name: 'On', value: 'on' },
              { name: 'Off', value: 'off' },
              { name: 'Toggle', value: 'toggle' },
            ],
          },
          { type: 3, name: 'character', description: 'Character name', required: false },
        ],
      },
      {
        type: 1,
        name: 'inventory',
        description: 'Manage inventory items',
        options: [
          {
            type: 3,
            name: 'action',
            description: 'Action',
            required: true,
            choices: [
              { name: 'list', value: 'list' },
              { name: 'find', value: 'find' },
              { name: 'equip', value: 'equip' },
              { name: 'carry', value: 'carry' },
              { name: 'stow', value: 'stow' },
            ],
          },
          { type: 3, name: 'item', description: 'Item name', required: false },
          { type: 4, name: 'count', description: 'Count', required: false },
          { type: 3, name: 'character', description: 'Character name', required: false },
        ],
      },
      {
        type: 1,
        name: 'forge',
        description: 'Search/add Forge & gear',
        options: [
          {
            type: 3,
            name: 'action',
            description: 'Action',
            required: true,
            choices: [
              { name: 'list', value: 'list' },
              { name: 'find', value: 'find' },
              { name: 'equip', value: 'equip' },
              { name: 'carry', value: 'carry' },
              { name: 'stow', value: 'stow' },
            ],
          },
          { type: 3, name: 'item', description: 'Item name', required: false },
          { type: 4, name: 'count', description: 'Count', required: false },
          { type: 3, name: 'character', description: 'Character name', required: false },
        ],
      },
      {
        type: 1,
        name: 'init',
        description: 'Set skill & roll Initiative',
        options: [
          { type: 3, name: 'skill', description: 'Skill or level', required: false },
          { type: 4, name: 'weapon_mod', description: 'Weapon Init mod', required: false },
          { type: 5, name: 'unready', description: 'Unready (-2)', required: false },
          { type: 5, name: 'held', description: 'Held (+2)', required: false },
          {
            type: 3,
            name: 'arc',
            description: 'Facing arc',
            required: false,
            choices: [
              { name: 'Front', value: 'front' },
              { name: 'Side', value: 'side' },
              { name: 'Rear', value: 'rear' },
            ],
          },
          { type: 3, name: 'character', description: 'Character name', required: false },
        ],
      },
      {
        type: 1,
        name: 'combat',
        description: 'Combat shortcut (full: /combat)',
        options: [
          {
            type: 3,
            name: 'action',
            description: 'Quick action',
            required: true,
            choices: [
              { name: 'start', value: 'start' },
              { name: 'go', value: 'go' },
              { name: 'board', value: 'board' },
              { name: 'status', value: 'status' },
              { name: 'end_turn', value: 'end_turn' },
              { name: 'next', value: 'next' },
              { name: 'skip', value: 'skip' },
              { name: 'undo', value: 'undo' },
              { name: 'redo', value: 'redo' },
              { name: 'log', value: 'log' },
              { name: 'end_combat', value: 'end_combat' },
            ],
          },
          { type: 3, name: 'detail', description: 'Args', required: false },
          { type: 3, name: 'character', description: 'Character name', required: false },
        ],
      },
      {
        type: 1,
        name: 'cmd',
        description: 'Run shorthand command',
        options: [{ type: 3, name: 'text', description: 'Command args', required: true }],
      },
    ],
  };

  if (includeUserInstall) {
    // integration_types: 0 = Guild Install, 1 = User Install (anyone with app installed!)
    // contexts: 0 = Guild, 1 = Bot DM, 2 = Private Channel / Group DM
    base.integration_types = [0, 1];
    base.contexts = [0, 1, 2];
  }
  return base;
}

const COMBAT_LOC_CHOICES = [
  { name: 'Head', value: 'head' },
  { name: 'Face', value: 'face' },
  { name: 'Eye', value: 'eye' },
  { name: 'Throat', value: 'throat' },
  { name: 'R.Arm', value: 'rArm' },
  { name: 'Torso', value: 'torso' },
  { name: 'Spine', value: 'spine' },
  { name: 'L.Arm', value: 'lArm' },
  { name: 'Abdomen', value: 'abdomen' },
  { name: 'Groin', value: 'groin' },
  { name: 'R.Leg', value: 'rLeg' },
  { name: 'L.Leg', value: 'lLeg' },
];

function buildCombatSlashCommandBody(includeUserInstall: boolean): Record<string, unknown> {
  const base: Record<string, unknown> = {
    name: 'combat',
    description: 'CORPS 2e combat: start, single/combo attacks, defenses, turns, undo/redo & sync',
    type: 1,
    options: [
      {
        type: 1,
        name: 'start',
        description: 'Start combat (prompts to link Campaign Party or Solo Sheet)',
        options: [
          {
            type: 3,
            name: 'scope',
            description: 'Party, Solo, or Private (omit for button picker)',
            required: false,
            choices: [
              { name: 'Campaign Party', value: 'party' },
              { name: 'Solo Sheet', value: 'solo' },
              { name: 'GM Private', value: 'private' },
            ],
          },
          { type: 3, name: 'party_code', description: 'Optional Party code', required: false },
          {
            type: 3,
            name: 'fight_mode',
            description: 'Real (-2 sport skills) or Competitive',
            required: false,
            choices: [
              { name: 'Real Fight', value: 'real' },
              { name: 'Competitive / Sport', value: 'competitive' },
            ],
          },
          { type: 3, name: 'character', description: 'Character name', required: false },
        ],
      },
      {
        type: 1,
        name: 'go',
        description: 'Lock declared skills and begin Second 1',
      },
      {
        type: 1,
        name: 'single',
        description: 'Run one attack or action (omit target for setup popup)',
        options: [
          { type: 3, name: 'action', description: 'Action (Punch, Kick, Bite, Slam, Knife, Sword)', required: true },
          { type: 3, name: 'target', description: 'Target name (omit for popup menu)', required: false },
          {
            type: 3,
            name: 'skill',
            description: 'Secondary/Tertiary/Primary skill override (autocomplete)',
            required: false,
            autocomplete: true,
          },
          {
            type: 3,
            name: 'mode',
            description: 'Weapon attack modus (Swing, Thrust, Blunt)',
            required: false,
            choices: [
              { name: 'Swing / Cut', value: 'swing' },
              { name: 'Thrust / Puncture', value: 'thrust' },
              { name: 'Blunt', value: 'blunt' },
            ],
          },
          {
            type: 3,
            name: 'limb',
            description: 'Limb used (overrides hurt-limb prompt)',
            required: false,
            choices: [
              { name: 'Right Arm', value: 'rArm' },
              { name: 'Left Arm', value: 'lArm' },
              { name: 'Both Arms (2H)', value: 'both_arms' },
              { name: 'Right Leg', value: 'rLeg' },
              { name: 'Left Leg', value: 'lLeg' },
            ],
          },
          { type: 3, name: 'location', description: 'Called shot (omit for 1d10)', required: false, choices: COMBAT_LOC_CHOICES },
          { type: 4, name: 'misc_diff', description: 'Custom Difficulty modifier (reach, movement, cover)', required: false },
          { type: 4, name: 'extra_diff', description: 'Extra Diff for +dmg (+1..+5)', required: false },
          {
            type: 3,
            name: 'extra_type',
            description: 'Extra dmg type (default NL)',
            required: false,
            choices: [
              { name: 'NL', value: 'non_lethal' },
              { name: 'LT', value: 'lethal' },
            ],
          },
          {
            type: 3,
            name: 'fight_mode',
            description: 'Real (-2 sport skills) or Competitive',
            required: false,
            choices: [
              { name: 'Real Fight', value: 'real' },
              { name: 'Competitive / Sport', value: 'competitive' },
            ],
          },
          { type: 4, name: 'hit_mod', description: '1d10 hit mod (default -1 punch/knife, +1 kick)', required: false },
          { type: 5, name: 'end_turn', description: 'End turn after acting', required: false },
          { type: 3, name: 'character', description: 'Character name', required: false },
        ],
      },
      {
        type: 1,
        name: 'combo',
        description: 'Simultaneous Combination (+1 Diff each; supports @Target, loc, Swing/Thrust, Block/Parry)',
        options: [
          {
            type: 3,
            name: 'actions',
            description: 'e.g. "Punch @Goblin head, Kick @Orc leg" or "Block, Called Parry head"',
            required: true,
          },
          { type: 3, name: 'target', description: 'Default target name (override per-slot with @Target)', required: false },
          {
            type: 3,
            name: 'skill',
            description: 'Secondary/Tertiary/Primary skill override (autocomplete)',
            required: false,
            autocomplete: true,
          },
          {
            type: 3,
            name: 'mode',
            description: 'Default weapon attack modus (Swing, Thrust, Blunt)',
            required: false,
            choices: [
              { name: 'Swing / Cut', value: 'swing' },
              { name: 'Thrust / Puncture', value: 'thrust' },
              { name: 'Blunt', value: 'blunt' },
            ],
          },
          {
            type: 3,
            name: 'limb',
            description: 'Default limb used (or use (R)/(L)/(2H) per slot)',
            required: false,
            choices: [
              { name: 'Right Arm', value: 'rArm' },
              { name: 'Left Arm', value: 'lArm' },
              { name: 'Both Arms (2H)', value: 'both_arms' },
              { name: 'Right Leg', value: 'rLeg' },
              { name: 'Left Leg', value: 'lLeg' },
            ],
          },
          { type: 3, name: 'location', description: 'Default called shot (omit for 1d10)', required: false, choices: COMBAT_LOC_CHOICES },
          { type: 4, name: 'misc_diff', description: 'Custom Difficulty modifier (reach, movement, cover)', required: false },
          { type: 4, name: 'extra_diff', description: 'Extra Diff for +dmg (+1..+5)', required: false },
          {
            type: 3,
            name: 'extra_type',
            description: 'Extra dmg type (default NL)',
            required: false,
            choices: [
              { name: 'NL', value: 'non_lethal' },
              { name: 'LT', value: 'lethal' },
            ],
          },
          {
            type: 3,
            name: 'fight_mode',
            description: 'Real (-2 sport skills) or Competitive',
            required: false,
            choices: [
              { name: 'Real Fight', value: 'real' },
              { name: 'Competitive / Sport', value: 'competitive' },
            ],
          },
          { type: 4, name: 'hit_mod', description: '1d10 hit location mod', required: false },
          { type: 5, name: 'end_turn', description: 'Auto-advance turn when done', required: false },
          { type: 3, name: 'character', description: 'Character name', required: false },
        ],
      },
      {
        type: 1,
        name: 'defense',
        description: 'Variable Dodge, Block/Parry/Called Parry stack, Gather Ki, Hold, Aim, Stance, Cond',
        options: [
          {
            type: 3,
            name: 'mode',
            description: 'Maneuver or status mode',
            required: true,
            choices: [
              { name: 'Dodge', value: 'dodge' },
              { name: 'Martial Dodge', value: 'martial_dodge' },
              { name: 'Retreat', value: 'retreat' },
              { name: 'Block', value: 'block' },
              { name: 'Called Block', value: 'called_block' },
              { name: 'Parry', value: 'parry' },
              { name: 'Called Parry', value: 'called_parry' },
              { name: 'Gather Ki', value: 'ki' },
              { name: 'Hold Action', value: 'hold' },
              { name: 'Aim / Brace', value: 'aim' },
              { name: 'Stance', value: 'stance' },
              { name: 'Condition', value: 'cond' },
            ],
          },
          { type: 4, name: 'amount', description: 'Variable Dodge points to allocate (0..AGL Apt)', required: false },
          {
            type: 3,
            name: 'limb',
            description: 'Blocking/Parrying limb (Right, Left, or 2H)',
            required: false,
            choices: [
              { name: 'Right Arm', value: 'rArm' },
              { name: 'Left Arm', value: 'lArm' },
              { name: 'Both Arms (2H)', value: 'both_arms' },
            ],
          },
          { type: 3, name: 'weapon', description: 'Blocking/Parrying weapon or shield name', required: false },
          { type: 3, name: 'called_location', description: 'Called Block/Parry location', required: false, choices: COMBAT_LOC_CHOICES },
          { type: 5, name: 'combo', description: 'Part of a Combination (-1 Mod Def)', required: false },
          { type: 3, name: 'detail', description: 'Stance, cond, weapon/part, or off', required: false },
          { type: 4, name: 'count', description: 'Segments to Gather Ki (e.g. 3)', required: false },
          { type: 5, name: 'end_turn', description: 'End turn after acting', required: false },
          { type: 3, name: 'character', description: 'Character name', required: false },
        ],
      },
      {
        type: 1,
        name: 'stun',
        description: 'Roll CORPS Stun check and optionally add Stun/KO (ends next or this round)',
        options: [
          { type: 4, name: 'damage', description: 'Damage taken after Pain Tolerance (points)', required: true },
          { type: 3, name: 'location', description: 'Hit location (default Torso)', required: false, choices: COMBAT_LOC_CHOICES },
          { type: 4, name: 'wil_override', description: 'Optional WIL override', required: false },
          { type: 3, name: 'character', description: 'Character name (optional)', required: false },
        ],
      },
      {
        type: 1,
        name: 'shock',
        description: 'Manually add accumulating Turn Shock to your combatant this round',
        options: [
          { type: 4, name: 'amount', description: 'Shock severity to add (1-10)', required: true },
          { type: 3, name: 'location', description: 'Optional affected hit location', required: false, choices: COMBAT_LOC_CHOICES },
          { type: 3, name: 'character', description: 'Character name (optional)', required: false },
        ],
      },
      {
        type: 1,
        name: 'end_turn',
        description: 'End your turn now and pass to the next actor/segment',
        options: [
          { type: 5, name: 'for_second', description: 'Skip the rest of this second', required: false },
          { type: 3, name: 'character', description: 'Character name (optional)', required: false },
        ],
      },
      { type: 1, name: 'next', description: 'Advance to next segment or next second (+1s)' },
      {
        type: 1,
        name: 'skip',
        description: 'GM only: skip N segments or the entire turn for everyone',
        options: [
          { type: 4, name: 'segments', description: 'Segments to skip (1-20)', required: false },
          { type: 5, name: 'entire_turn', description: 'Skip entire second for every character', required: false },
        ],
      },
      { type: 1, name: 'board', description: 'Post fresh Initiative Board, unpin old one, and pin new one' },
      { type: 1, name: 'undo', description: 'Undo last combat step or attack (reverts synced sheet damage too)' },
      { type: 1, name: 'redo', description: 'Redo the last undone combat step' },
      { type: 1, name: 'status', description: 'Show compact Initiative Order and defenses' },
      { type: 1, name: 'log', description: 'Show recent Combat Log entries' },
      {
        type: 1,
        name: 'add',
        description: 'Add an NPC, enemy, or ally to combat',
        options: [
          { type: 3, name: 'name', description: 'NPC name', required: true },
          { type: 4, name: 'skill', description: 'Combat skill / Init (default 5)', required: false },
          {
            type: 3,
            name: 'role',
            description: 'Role (default Enemy)',
            required: false,
            choices: [
              { name: 'Enemy', value: 'enemy' },
              { name: 'Ally', value: 'ally' },
              { name: 'NPC', value: 'npc' },
            ],
          },
          { type: 4, name: 'armor_soak', description: 'Armor Soak', required: false },
          { type: 4, name: 'armor_bt', description: 'Armor BT', required: false },
          { type: 4, name: 'size_mod', description: 'Size Def Mod (-2 large, +1 small)', required: false },
          { type: 5, name: 'hidden', description: 'Hide from players', required: false },
        ],
      },
      {
        type: 1,
        name: 'private',
        description: 'Toggle GM Private Combat Mode',
        options: [
          {
            type: 3,
            name: 'mode',
            description: 'On or Off',
            required: false,
            choices: [
              { name: 'On', value: 'on' },
              { name: 'Off', value: 'off' },
            ],
          },
        ],
      },
      { type: 1, name: 'end_combat', description: 'End the ENTIRE combat encounter (asks for confirmation)' },
    ],
  };

  if (includeUserInstall) {
    base.integration_types = [0, 1];
    base.contexts = [0, 1, 2];
  }
  return base;
}

export function getDiscordSlashCommandDefinitions(includeUserInstall: boolean): Array<Record<string, unknown>> {
  const randomChar: Record<string, unknown> = {
    name: 'randomchar',
    description: 'Post a random 3G3 & CORPS character (with stats & portrait) from your account',
    type: 1,
  };
  if (includeUserInstall) {
    randomChar.integration_types = [0, 1];
    randomChar.contexts = [0, 1, 2];
  }
  return [
    buildCorpsSlashCommandBody(includeUserInstall),
    buildCombatSlashCommandBody(includeUserInstall),
    randomChar,
  ];
}

export interface DiscordInteractionOption {
  name?: string;
  type?: number;
  value?: string | number | boolean;
  focused?: boolean;
  options?: DiscordInteractionOption[];
}

export interface DiscordInteractionPayload {
  id?: string;
  token?: string;
  type?: number;
  channel_id?: string;
  channel?: { id?: string };
  data?: {
    name?: string;
    custom_id?: string;
    values?: string[];
    options?: DiscordInteractionOption[];
    components?: Array<{
      type?: number;
      components?: Array<{
        type?: number;
        custom_id?: string;
        value?: string;
      }>;
    }>;
  };
  member?: { user?: { id?: string; username?: string; global_name?: string | null } };
  user?: { id?: string; username?: string; global_name?: string | null };
}

export interface DiscordInteractionHttpResult {
  payload: Record<string, unknown>;
  fileAttachment: ResolvedImageAttachment | null;
}

function escapeQuotedArg(raw: string): string {
  return raw.replace(/"/g, '\\"');
}

function getStringOpt(opts: DiscordInteractionOption[] | undefined, name: string): string | null {
  const found = opts?.find((o) => o.name === name);
  return typeof found?.value === 'string' && found.value.length > 0 ? found.value : null;
}

function getIntOpt(opts: DiscordInteractionOption[] | undefined, name: string): number | null {
  const found = opts?.find((o) => o.name === name);
  return typeof found?.value === 'number' && Number.isFinite(found.value) ? Math.round(found.value) : null;
}

function getBoolOpt(opts: DiscordInteractionOption[] | undefined, name: string): boolean {
  const found = opts?.find((o) => o.name === name);
  return found?.value === true;
}

function buildInteractionDataFromReply(
  reply: DiscordBotReply,
  opts?: { clearComponents?: boolean; ephemeral?: boolean },
): Record<string, unknown> {
  const clearComponents = Boolean(opts?.clearComponents);
  const isEphemeral = Boolean(opts?.ephemeral || reply.ephemeral);
  const data: Record<string, unknown> = {};
  if (isEphemeral) data.flags = 64;
  if (reply.content !== undefined) data.content = reply.content.slice(0, 2000);
  else if (clearComponents) data.content = '';
  if (reply.embeds && reply.embeds.length > 0) data.embeds = reply.embeds;
  else if (clearComponents) data.embeds = [];
  if (reply.attachments && reply.attachments.length > 0) data.attachments = reply.attachments;
  if (reply.components && reply.components.length > 0) {
    data.components = reply.components;
  } else if (clearComponents) {
    data.components = [];
  }
  return data;
}

export async function handleDiscordInteraction(
  interaction: DiscordInteractionPayload,
): Promise<DiscordInteractionHttpResult> {
  // Type 1: PING
  if (interaction?.type === 1) {
    return { payload: { type: 1 }, fileAttachment: null };
  }

  const userObj = interaction.member?.user || interaction.user;
  const discordUserId = userObj?.id || '';
  const discordUsername = userObj?.global_name || userObj?.username || 'DiscordUser';
  const channelId = interaction.channel_id || interaction.channel?.id || `dm_${discordUserId || 'anon'}`;

  // Type 4: APPLICATION_COMMAND_AUTOCOMPLETE (e.g., /combat single & /combat combo skill picker)
  if (interaction?.type === 4) {
    const cmdName = (interaction.data?.name || '').toLowerCase();
    const sub = interaction.data?.options?.[0];
    const cSub = (sub?.name || '').toLowerCase();
    const cOpts = sub?.options || [];
    const focusedOpt = cOpts.find((o) => o.focused);
    if (cmdName === 'combat' && (cSub === 'single' || cSub === 'combo') && focusedOpt?.name === 'skill') {
      const query = String(focusedOpt.value ?? '').trim().toLowerCase();
      const chName = getStringOpt(cOpts, 'character');
      const roster = discordUserId
        ? await loadCharactersForDiscordUser(discordUserId)
        : { linked: false, characters: [], builds: [], linkKey: undefined };
      const resolvedChar = chName
        ? findCharactersCaseSensitive(roster.characters, chName)[0] ?? null
        : findChannelDefaultInRoster(channelId, discordUserId, roster.characters);

      const candidates: Array<{ name: string; value: string }> = [];
      const seen = new Set<string>();
      const pushCandidate = (label: string, value: string) => {
        const key = value.toLowerCase();
        if (!value || seen.has(key)) return;
        seen.add(key);
        candidates.push({
          name: label.slice(0, 100),
          value: value.slice(0, 100),
        });
      };

      // 1. Skills from active combatant snapshot (includes Primary/Secondary/Tertiary)
      const session = getChannelCombatSession(channelId);
      const activeCombatant = session?.combatants.find(
        (c) =>
          (resolvedChar?.id && c.charId === resolvedChar.id) ||
          (discordUserId && c.ownerUid === discordUserId),
      );
      for (const sk of activeCombatant?.availableSkills || []) {
        const tierTag =
          sk.tier === 'tertiary' ? ' [3°]' : sk.tier === 'secondary' ? ' [2°]' : ' [1°]';
        const val = sk.name;
        pushCandidate(`${val}${tierTag} (${sk.level})`, val);
      }

      // 2. Rollables from synced character sheet
      for (const r of resolvedChar?.rollables || []) {
        if (r.kind === 'skill' || r.kind === 'subskill') {
          const val = r.name;
          pushCandidate(`${r.name} (${r.level})`, val);
        }
      }

      const filtered = query
        ? candidates.filter(
            (c) => c.name.toLowerCase().includes(query) || c.value.toLowerCase().includes(query),
          )
        : candidates;

      return {
        payload: {
          type: 8, // APPLICATION_COMMAND_AUTOCOMPLETE_RESULT
          data: { choices: filtered.slice(0, 25) },
        },
        fileAttachment: null,
      };
    }
    return {
      payload: { type: 8, data: { choices: [] } },
      fileAttachment: null,
    };
  }

  // Type 3: MESSAGE_COMPONENT (String Select Menus & Buttons)
  if (interaction?.type === 3) {
    const customId = typeof interaction.data?.custom_id === 'string' ? interaction.data.custom_id : '';
    if (customId.startsWith('corps_pick:')) {
      const ownerId = customId.slice('corps_pick:'.length);
      if (!discordUserId || ownerId !== discordUserId) {
        return {
          payload: {
            type: 4,
            data: {
              flags: 64,
              content: 'Only the user who ran this command can pick from this list.',
            },
          },
          fileAttachment: null,
        };
      }
      const pickedVal = Array.isArray(interaction.data?.values) ? String(interaction.data?.values[0] || '') : '';
      const reply = await handleDiscordBotMessage({
        channelId,
        discordUserId,
        content: pickedVal,
      });
      if (!reply) {
        return {
          payload: {
            type: 7, // UPDATE_MESSAGE
            data: {
              content: 'That selection prompt expired. Run `/corps` again.',
              components: [],
            },
          },
          fileAttachment: null,
        };
      }
      return {
        payload: {
          type: 7, // UPDATE_MESSAGE
          data: buildInteractionDataFromReply(reply, { clearComponents: true }),
        },
        fileAttachment: reply.fileAttachment ?? null,
      };
    }

    if (
      customId === 'corps_cbt_end_turn' ||
      customId.startsWith('corps_cbt_scope:') ||
      customId.startsWith('corps_cbt_end:') ||
      customId.startsWith('corps_stun_wil:') ||
      customId.startsWith('corps_stun_apply:') ||
      customId.startsWith('corps_limb_pick:') ||
      customId.startsWith('corps_def_pick:') ||
      customId.startsWith('corps_risk_roll:') ||
      customId.startsWith('corps_atk_')
    ) {
      const reply = await handleCombatComponentInteraction({
        channelId,
        discordUserId,
        customId,
        values: Array.isArray(interaction.data?.values) ? interaction.data?.values.map(String) : undefined,
        botToken: (process.env.DISCORD_BOT_TOKEN || '').trim(),
      });
      if (!reply) {
        return {
          payload: {
            type: 4,
            data: { flags: 64, content: 'That combat interaction expired.' },
          },
          fileAttachment: null,
        };
      }
      if (reply.modal) {
        return {
          payload: {
            type: 9, // MODAL
            data: reply.modal,
          },
          fileAttachment: null,
        };
      }
      if (reply.updateMessage) {
        return {
          payload: {
            type: 7, // UPDATE_MESSAGE
            data: buildInteractionDataFromReply(reply, {
              clearComponents: !reply.components || reply.components.length === 0,
              ephemeral: Boolean(reply.ephemeral),
            }),
          },
          fileAttachment: null,
        };
      }
      return {
        payload: {
          type: 4, // CHANNEL_MESSAGE_WITH_SOURCE
          data: buildInteractionDataFromReply(reply, {
            ephemeral: Boolean(reply.ephemeral),
          }),
        },
        fileAttachment: null,
      };
    }

    return {
      payload: {
        type: 4,
        data: { flags: 64, content: 'Unknown interaction component.' },
      },
      fileAttachment: null,
    };
  }

  // Type 5: MODAL_SUBMIT (Custom Hit Mod / Extra Diff / Misc Diff)
  if (interaction?.type === 5) {
    const customId = typeof interaction.data?.custom_id === 'string' ? interaction.data.custom_id : '';
    const fields: Record<string, string> = {};
    for (const row of interaction.data?.components || []) {
      for (const comp of row.components || []) {
        if (typeof comp.custom_id === 'string') {
          fields[comp.custom_id] = typeof comp.value === 'string' ? comp.value : '';
        }
      }
    }
    const reply = handleCombatModalSubmit({
      channelId,
      discordUserId,
      customId,
      fields,
    });
    if (!reply) {
      return {
        payload: {
          type: 4,
          data: { flags: 64, content: 'That modal expired or is unrecognized.' },
        },
        fileAttachment: null,
      };
    }
    return {
      payload: {
        type: reply.updateMessage ? 7 : 4,
        data: buildInteractionDataFromReply(reply, {
          ephemeral: Boolean(reply.ephemeral),
        }),
      },
      fileAttachment: null,
    };
  }

  // Type 2: APPLICATION_COMMAND
  if (interaction?.type === 2) {
    const cmdName = (interaction.data?.name || '').toLowerCase();

    if (cmdName === 'randomchar') {
      const roster = discordUserId
        ? await loadCharactersForDiscordUser(discordUserId)
        : { linked: false, characters: [] };
      const chars = roster.characters;
      if (chars.length === 0) {
        return {
          payload: {
            type: 4,
            data: {
              flags: 64,
              content: noSyncedCharsReply(roster.linked).content,
            },
          },
          fileAttachment: null,
        };
      }
      const picked = chars[crypto.randomInt(chars.length)];
      const attachment = await resolveCharacterAttachment(picked);
      const data = buildDiscordCharacterMessageData(picked, attachment, '/randomchar');
      return {
        payload: { type: 4, data },
        fileAttachment: attachment,
      };
    }

    if (cmdName === 'combat') {
      const sub = interaction.data?.options?.[0];
      const cSub = (sub?.name || 'status').toLowerCase();
      const cOpts = sub?.options;
      return handleCombatSlashCommand({
        channelId,
        discordUserId,
        cSub,
        cOpts,
      });
    }

    if (cmdName === 'corps') {
      const sub = interaction.data?.options?.[0];
      const subName = (sub?.name || '').toLowerCase();
      const subOpts = sub?.options;

      if (subName === 'help') {
        return {
          payload: {
            type: 4,
            data: buildInteractionDataFromReply(buildHelpReply()),
          },
          fileAttachment: null,
        };
      }

      if (subName === 'link') {
        const botToken = (process.env.DISCORD_BOT_TOKEN || '').trim();
        if (!botToken || !discordUserId) {
          return {
            payload: {
              type: 4,
              data: {
                flags: 64,
                content: 'Bot linking is not configured on the server yet (missing `DISCORD_BOT_TOKEN`).',
              },
            },
            fileAttachment: null,
          };
        }
        const token = createDiscordLinkToken(discordUserId, discordUsername, botToken);
        const linkUrl = `${getPublicAppUrl()}/?discordLink=${encodeURIComponent(token)}`;
        return {
          payload: {
            type: 4,
            data: {
              flags: 64, // Ephemeral — only visible to the user who ran /corps link
              embeds: [
                {
                  title: 'Link Your Discord Account to 3G3 & CORPS Workbench',
                  description:
                    `1. **[Click here to open the Workbench & link automatically](${linkUrl})**\n` +
                    `2. Sign in with your **Google** account (if not already signed in).\n` +
                    `3. Your characters will sync immediately for \`/corps\`, \`/combat\`, and \`/randomchar\`!\n\n` +
                    `Or copy this link code and paste it in **Account Profile → Discord Bot**:\n` +
                    `\`\`\`\n${token}\n\`\`\``,
                  color: 0x6366f1,
                  footer: { text: 'This private link expires in 15 minutes. Do not share it.' },
                },
              ],
            },
          },
          fileAttachment: null,
        };
      }

      let syntheticCmd = '/corps';

      if (subName === 'search') {
        const name = getStringOpt(subOpts, 'name') ?? '';
        syntheticCmd = `/corps "${escapeQuotedArg(name)}"`;
      } else if (subName === 'select') {
        const ch = getStringOpt(subOpts, 'character');
        syntheticCmd = ch ? `/corps "${escapeQuotedArg(ch)}" select` : '/corps select';
      } else if (subName === 'sheet') {
        const ch = getStringOpt(subOpts, 'character');
        syntheticCmd = ch ? `/corps "${escapeQuotedArg(ch)}" sheet` : '/corps sheet';
      } else if (subName === 'roll') {
        const x = getIntOpt(subOpts, 'x') ?? 5;
        const level = getIntOpt(subOpts, 'level');
        const customName = getStringOpt(subOpts, 'name');
        const stat = getStringOpt(subOpts, 'stat');
        const ch = getStringOpt(subOpts, 'character');
        if (level !== null && level !== undefined) {
          const label = (customName || stat || '').trim();
          syntheticCmd = label
            ? `/corps roll ${x} level:${level} "${escapeQuotedArg(label)}"`
            : `/corps roll ${x} level:${level}`;
        } else if (stat) {
          syntheticCmd = ch
            ? `/corps "${escapeQuotedArg(ch)}" roll ${x} "${escapeQuotedArg(stat)}"`
            : `/corps roll ${x} "${escapeQuotedArg(stat)}"`;
        } else {
          syntheticCmd = `/corps roll ${x}`;
        }
      } else if (subName === 'damage') {
        const dv = getIntOpt(subOpts, 'dv') ?? 0;
        const type = getStringOpt(subOpts, 'type') ?? 'LT';
        const loc = getStringOpt(subOpts, 'location') ?? 'torso';
        const special = getStringOpt(subOpts, 'special');
        const ch = getStringOpt(subOpts, 'character');
        const specPart = special && special.toLowerCase() !== 'normal' ? ` ${special}` : '';
        syntheticCmd = ch
          ? `/corps "${escapeQuotedArg(ch)}" damage ${dv} ${type} ${loc}${specPart}`
          : `/corps damage ${dv} ${type} ${loc}${specPart}`;
      } else if (subName === 'inventory') {
        const rawAction = getStringOpt(subOpts, 'action') ?? 'find';
        const item = (getStringOpt(subOpts, 'item') ?? '').trim();
        const action = rawAction === 'list' && item ? 'find' : rawAction;
        const count = getIntOpt(subOpts, 'count');
        const ch = getStringOpt(subOpts, 'character');
        const countPart = count && count > 1 && action !== 'find' && action !== 'list' ? ` ${count}` : '';
        const itemPart = item ? ` ${item}` : '';
        syntheticCmd = ch
          ? `/corps "${escapeQuotedArg(ch)}" inventory ${action}${countPart}${itemPart}`
          : `/corps inventory ${action}${countPart}${itemPart}`;
      } else if (subName === 'forge') {
        const rawAction = getStringOpt(subOpts, 'action') ?? 'find';
        const item = (getStringOpt(subOpts, 'item') ?? '').trim();
        const action = rawAction === 'list' && item ? 'find' : rawAction;
        const count = getIntOpt(subOpts, 'count');
        const ch = getStringOpt(subOpts, 'character');
        const countPart = count && count > 1 && action !== 'find' && action !== 'list' ? ` ${count}` : '';
        const itemPart = item ? ` ${item}` : '';
        syntheticCmd = ch
          ? `/corps "${escapeQuotedArg(ch)}" forge ${action}${countPart}${itemPart}`
          : `/corps forge ${action}${countPart}${itemPart}`;
      } else if (subName === 'heal') {
        const preset = (getStringOpt(subOpts, 'preset') ?? '').trim();
        const legacyAction = (getStringOpt(subOpts, 'action') ?? '').trim();
        const amount = getIntOpt(subOpts, 'amount');
        const healType = (getStringOpt(subOpts, 'type') ?? '').trim();
        const loc = (getStringOpt(subOpts, 'location') ?? '').trim();
        const ch = getStringOpt(subOpts, 'character');
        let tail = '';
        if (typeof amount === 'number' && amount > 0) {
          tail = [String(amount), healType, loc].filter(Boolean).join(' ');
        } else if (preset && preset.toLowerCase() !== 'status') {
          tail = preset;
        } else if (legacyAction) {
          tail = legacyAction;
        }
        syntheticCmd = ch
          ? `/corps "${escapeQuotedArg(ch)}" heal${tail ? ` ${tail}` : ''}`
          : `/corps heal${tail ? ` ${tail}` : ''}`;
      } else if (subName === 'exertion') {
        const action = (getStringOpt(subOpts, 'action') ?? '').trim();
        const amount = getIntOpt(subOpts, 'amount');
        const legacyVal = (getStringOpt(subOpts, 'value') ?? '').trim();
        const ch = getStringOpt(subOpts, 'character');
        let tail = '';
        if (action === 'reset') {
          tail = 'reset';
        } else if (action === 'set' && typeof amount === 'number') {
          tail = `set ${amount}`;
        } else if (action === 'add' && typeof amount === 'number') {
          tail = `add ${Math.abs(amount)}`;
        } else if (action === 'recover' && typeof amount === 'number') {
          tail = `recover ${Math.abs(amount)}`;
        } else if (!action && typeof amount === 'number') {
          tail = String(amount);
        } else if (action && action !== 'status') {
          tail = action;
        } else if (legacyVal) {
          tail = legacyVal;
        }
        syntheticCmd = ch
          ? `/corps "${escapeQuotedArg(ch)}" exertion${tail ? ` ${tail}` : ''}`
          : `/corps exertion${tail ? ` ${tail}` : ''}`;
      } else if (subName === 'broken') {
        const loc = (getStringOpt(subOpts, 'location') ?? '').trim();
        const mode = (getStringOpt(subOpts, 'mode') ?? '').trim();
        const ch = getStringOpt(subOpts, 'character');
        const tail = [loc, mode].filter(Boolean).join(' ');
        syntheticCmd = ch
          ? `/corps "${escapeQuotedArg(ch)}" broken${tail ? ` ${tail}` : ''}`
          : `/corps broken${tail ? ` ${tail}` : ''}`;
      } else if (subName === 'stats') {
        const ch = getStringOpt(subOpts, 'character');
        syntheticCmd = ch ? `/corps "${escapeQuotedArg(ch)}" stats` : '/corps stats';
      } else if (subName === 'init') {
        const skill = (getStringOpt(subOpts, 'skill') ?? '').trim();
        const wpnMod = getIntOpt(subOpts, 'weapon_mod');
        const unready = getBoolOpt(subOpts, 'unready');
        const held = getBoolOpt(subOpts, 'held');
        const arc = (getStringOpt(subOpts, 'arc') ?? '').trim();
        const ch = getStringOpt(subOpts, 'character');
        const parts: string[] = [];
        if (skill) parts.push(`"${escapeQuotedArg(skill)}"`);
        if (typeof wpnMod === 'number' && wpnMod !== 0) parts.push(`wpn ${wpnMod}`);
        if (unready) parts.push('unready');
        if (held) parts.push('held');
        if (arc && arc !== 'front') parts.push(arc);
        const tail = parts.join(' ');
        syntheticCmd = ch
          ? `/corps "${escapeQuotedArg(ch)}" init${tail ? ` ${tail}` : ''}`
          : `/corps init${tail ? ` ${tail}` : ''}`;
      } else if (subName === 'combat') {
        const nested = sub?.type === 2 ? sub.options?.[0] : undefined;
        const cSub = (nested?.name || getStringOpt(subOpts, 'action') || 'status').toLowerCase();
        const cOpts = nested?.options ?? subOpts;
        return handleCombatSlashCommand({
          channelId,
          discordUserId,
          cSub,
          cOpts,
        });
      } else if (subName === 'cmd') {
        const text = (getStringOpt(subOpts, 'text') || '').trim();
        const cleaned = text.replace(/^[!/](?:corps|co)(?:\s+|$)/i, '');
        syntheticCmd = cleaned ? `/corps ${cleaned}` : '/corps help';
      }

      const reply = await handleDiscordBotMessage({
        channelId,
        discordUserId,
        content: syntheticCmd,
      });

      if (!reply) {
        return {
          payload: {
            type: 4,
            data: { flags: 64, content: 'Could not parse command. Try `/corps help`, `/corps link`, `/corps roll`, or `/corps sheet`.' },
          },
          fileAttachment: null,
        };
      }

      return {
        payload: {
          type: 4,
          data: buildInteractionDataFromReply(reply, {
            ephemeral: Boolean(reply.ephemeral),
          }),
        },
        fileAttachment: reply.fileAttachment ?? null,
      };
    }
  }

  return {
    payload: {
      type: 4,
      data: { flags: 64, content: 'Unknown command. Try `/corps`, `/combat`, or `/randomchar`.' },
    },
    fileAttachment: null,
  };
}

async function handleCombatSlashCommand(opts: {
  channelId: string;
  discordUserId: string;
  cSub: string;
  cOpts?: DiscordInteractionOption[];
}): Promise<DiscordInteractionHttpResult> {
  const { channelId, discordUserId, cSub, cOpts } = opts;
  const botToken = (process.env.DISCORD_BOT_TOKEN || '').trim();
  const roster = discordUserId
    ? await loadCharactersForDiscordUser(discordUserId)
    : { linked: false, characters: [], builds: [], linkKey: undefined };
  const userChars = roster.characters;
  const chName = getStringOpt(cOpts, 'character');

  let resolvedChar: SyncedDiscordCharacter | null = null;
  let actorNameOverride: string | null = null;
  if (chName) {
    const matches = findCharactersCaseSensitive(userChars, chName);
    if (matches.length > 0) {
      resolvedChar = matches[0];
    } else {
      // Allow GM to target an NPC or combatant by name inside the active session
      actorNameOverride = chName;
    }
  } else {
    resolvedChar = findChannelDefaultInRoster(channelId, discordUserId, userChars);
  }

  let combatReply: DiscordBotReply;
  if (cSub === 'start') {
    const rawFightMode = (getStringOpt(cOpts, 'fight_mode') || '').toLowerCase();
    const fightMode =
      rawFightMode === 'competitive' || rawFightMode === 'real' ? rawFightMode : undefined;
    combatReply = await executeDiscordCombatStart({
      channelId,
      discordUserId,
      linkKey: roster.linkKey,
      char: resolvedChar,
      scope: getStringOpt(cOpts, 'scope'),
      partyCode: getStringOpt(cOpts, 'party_code'),
      fightMode,
      botToken,
    });
  } else if (cSub === 'end_turn' || cSub === 'endturn' || cSub === 'pass') {
    combatReply = executeDiscordCombatEndTurn({
      channelId,
      discordUserId,
      linkKey: roster.linkKey,
      char: resolvedChar,
      actorNameOverride,
      forSecond: Boolean(getBoolOpt(cOpts, 'for_second')),
    });
  } else if (cSub === 'board' || cSub === 'repin' || cSub === 'pin') {
    combatReply = await executeDiscordCombatRepinBoard({
      channelId,
      discordUserId,
      botToken,
    });
  } else if (cSub === 'end_combat' || cSub === 'end') {
    combatReply = executeDiscordCombatEndPrompt({
      channelId,
      discordUserId,
      linkKey: roster.linkKey,
    });
  } else if (cSub === 'undo' || cSub === 'back' || cSub === 'revert') {
    combatReply = await executeDiscordCombatUndo({
      channelId,
      discordUserId,
      linkKey: roster.linkKey,
    });
  } else if (cSub === 'redo') {
    combatReply = await executeDiscordCombatRedo({
      channelId,
      discordUserId,
      linkKey: roster.linkKey,
    });
  } else if (cSub === 'skip') {
    const rawDetail = (getStringOpt(cOpts, 'detail') || '').trim().toLowerCase();
    const entireTurnOpt = getBoolOpt(cOpts, 'entire_turn');
    const segsOpt = getIntOpt(cOpts, 'segments');
    const detailEntire = /^(?:turn|all|second|round)\b/.test(rawDetail);
    const detailNum = /(\d+)/.exec(rawDetail);
    combatReply = executeDiscordCombatSkip({
      channelId,
      discordUserId,
      linkKey: roster.linkKey,
      segments: segsOpt ?? (!detailEntire && detailNum ? parseInt(detailNum[1], 10) : null),
      entireTurn: Boolean(entireTurnOpt) || detailEntire,
    });
  } else if (cSub === 'single' || cSub === 'combo') {
    const actionsText =
      (cSub === 'single' ? getStringOpt(cOpts, 'action') : getStringOpt(cOpts, 'actions')) ??
      'Punch';
    const extraTypeRaw = getStringOpt(cOpts, 'extra_type');
    const rawFightMode = (getStringOpt(cOpts, 'fight_mode') || '').toLowerCase();
    const fightMode =
      rawFightMode === 'competitive' || rawFightMode === 'real' ? rawFightMode : undefined;
    const rawMode = (getStringOpt(cOpts, 'mode') || '').toLowerCase();
    const attackModus: WeaponAttackModusId | null =
      rawMode === 'swing' || rawMode === 'thrust' || rawMode === 'blunt'
        ? (rawMode as WeaponAttackModusId)
        : null;
    const rawLimb = getStringOpt(cOpts, 'limb');
    const limbChoice: CorpsLimbChoice | null =
      rawLimb === 'rArm' ||
      rawLimb === 'lArm' ||
      rawLimb === 'both_arms' ||
      rawLimb === 'rLeg' ||
      rawLimb === 'lLeg'
        ? (rawLimb as CorpsLimbChoice)
        : null;
    combatReply = await executeDiscordCombatSequence({
      channelId,
      discordUserId,
      linkKey: roster.linkKey,
      botToken,
      char: resolvedChar,
      actions: actionsText,
      combination: cSub === 'combo',
      targetQuery: getStringOpt(cOpts, 'target'),
      hitLocation: getStringOpt(cOpts, 'location'),
      miscDiff: getIntOpt(cOpts, 'misc_diff'),
      extraDiff: getIntOpt(cOpts, 'extra_diff'),
      extraType: extraTypeRaw === 'lethal' ? 'lethal' : extraTypeRaw === 'non_lethal' ? 'non_lethal' : undefined,
      hitModOverride: getIntOpt(cOpts, 'hit_mod'),
      endTurn: getBoolOpt(cOpts, 'end_turn'),
      fightMode,
      skillOverride: getStringOpt(cOpts, 'skill'),
      attackModus,
      limbChoice,
      actorNameOverride,
    });
  } else if (cSub === 'defense') {
    const mode = (getStringOpt(cOpts, 'mode') || 'dodge').toLowerCase();
    const rawLimb = getStringOpt(cOpts, 'limb');
    const limb: CorpsLimbChoice | null =
      rawLimb === 'rArm' || rawLimb === 'lArm' || rawLimb === 'both_arms'
        ? (rawLimb as CorpsLimbChoice)
        : null;
    combatReply = await executeDiscordCombatDefenseSlash({
      channelId,
      discordUserId,
      linkKey: roster.linkKey,
      botToken,
      char: resolvedChar,
      mode,
      detail: getStringOpt(cOpts, 'detail'),
      count: getIntOpt(cOpts, 'count'),
      amount: getIntOpt(cOpts, 'amount'),
      limb,
      weapon: getStringOpt(cOpts, 'weapon'),
      calledLocation: getStringOpt(cOpts, 'called_location'),
      combo: getBoolOpt(cOpts, 'combo'),
      endTurn: getBoolOpt(cOpts, 'end_turn'),
      actorNameOverride,
    });
  } else if (cSub === 'stun') {
    combatReply = executeDiscordCombatStun({
      channelId,
      discordUserId,
      linkKey: roster.linkKey,
      char: resolvedChar,
      damageAfterPain: getIntOpt(cOpts, 'damage') ?? 0,
      location: getStringOpt(cOpts, 'location'),
      wilOverride: getIntOpt(cOpts, 'wil_override'),
      actorNameOverride,
    });
  } else if (cSub === 'shock') {
    combatReply = executeDiscordCombatShock({
      channelId,
      discordUserId,
      linkKey: roster.linkKey,
      char: resolvedChar,
      amount: getIntOpt(cOpts, 'amount') ?? 1,
      location: getStringOpt(cOpts, 'location'),
      actorNameOverride,
    });
  } else if (cSub === 'add') {
    const npcName = (getStringOpt(cOpts, 'name') || 'NPC').trim();
    const skill = getIntOpt(cOpts, 'skill') ?? 5;
    const role = getStringOpt(cOpts, 'role') || 'enemy';
    const soak = getIntOpt(cOpts, 'armor_soak');
    const bt = getIntOpt(cOpts, 'armor_bt');
    const sizeMod = getIntOpt(cOpts, 'size_mod');
    const hidden = getBoolOpt(cOpts, 'hidden');
    const flags = [
      role,
      typeof soak === 'number' && soak > 0 ? `soak ${soak}` : '',
      typeof bt === 'number' && bt > 0 ? `bt ${bt}` : '',
      typeof sizeMod === 'number' && sizeMod !== 0 ? `size ${sizeMod}` : '',
      hidden ? 'hidden' : '',
    ]
      .filter(Boolean)
      .join(' ');
    combatReply = await executeDiscordCombatCommand({
      channelId,
      discordUserId,
      linkKey: roster.linkKey,
      botToken,
      char: resolvedChar,
      args: `add "${escapeQuotedArg(npcName)}" ${skill} ${flags}`.trim(),
      actorNameOverride,
    });
  } else if (cSub === 'private') {
    const mode = (getStringOpt(cOpts, 'mode') || '').trim();
    combatReply = await executeDiscordCombatCommand({
      channelId,
      discordUserId,
      linkKey: roster.linkKey,
      botToken,
      char: resolvedChar,
      args: mode ? `private ${mode}` : 'private',
      actorNameOverride,
    });
  } else {
    const detail = (getStringOpt(cOpts, 'detail') ?? '').trim();
    combatReply = await executeDiscordCombatCommand({
      channelId,
      discordUserId,
      linkKey: roster.linkKey,
      botToken,
      char: resolvedChar,
      args: [cSub, detail].filter(Boolean).join(' '),
      actorNameOverride,
    });
  }

  // Auto-resolve any queued combos whose target segment was just reached!
  if (
    !combatReply.ephemeral &&
    (cSub === 'end_turn' ||
      cSub === 'endturn' ||
      cSub === 'pass' ||
      cSub === 'next' ||
      cSub === 'skip' ||
      cSub === 'single' ||
      cSub === 'combo' ||
      cSub === 'defense')
  ) {
    const fired = await resolveDuePendingCombos({
      channelId,
      botToken,
      linkKey: roster.linkKey,
    });
    if (fired.length > 0) {
      const existingContent = combatReply.content ? `${combatReply.content}\n\n` : '';
      combatReply = {
        ...combatReply,
        content: `${existingContent}${fired.join('\n\n')}`.slice(0, 1950),
      };
    }
  }

  return {
    payload: {
      type: 4,
      data: buildInteractionDataFromReply(combatReply, {
        ephemeral: Boolean(combatReply.ephemeral),
      }),
    },
    fileAttachment: null,
  };
}
