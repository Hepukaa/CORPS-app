import crypto from 'node:crypto';
import {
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
} from './discordFirestoreHelpers.ts';

const PENDING_TTL_MS = 2 * 60 * 1000;
const MAX_PENDING_PROMPTS = 2000;

type PendingPrompt =
  | {
      kind: 'select_char';
      options: SyncedDiscordCharacter[];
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
    if (fullText.length > 0 && fullText.length <= 1980) {
      content = fullText;
    }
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
          error: 'Unclosed quotation mark. Wrap character or skill names in `"double quotes"`, e.g. `!corps "Mandy" sheet`.',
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
  | { kind: 'roll'; charQuery: string | null; x: number; statQuery: string | null };

function parseRollTail(
  tail: ParsedToken[],
  charQuery: string | null,
): ParsedCommand {
  if (tail.length === 0) {
    return {
      kind: 'error',
      message:
        'Missing roll number. Use `!corps roll <Target>` (e.g. `!corps roll 5`) or `!corps ["Character"] roll <Difficulty> "<Skill or Attribute>"` (e.g. `!corps "Mandy" roll 5 "Punch"`).',
    };
  }
  const rawX = tail[0].value.trim();
  if (!/^-?\d+$/.test(rawX)) {
    return {
      kind: 'error',
      message: `Expected a number for \`X\` after \`roll\`, got \`${rawX.slice(0, 40)}\`. Example: \`!corps roll 5\` or \`!corps "Mandy" roll 5 "Punch"\`.`,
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
    return { kind: 'roll', charQuery, x, statQuery: null };
  }
  const statQuery = tail[1].quoted
    ? tail[1].value.trim()
    : tail
        .slice(1)
        .map((t) => t.value)
        .join(' ')
        .trim();
  if (!statQuery) {
    return { kind: 'roll', charQuery, x, statQuery: null };
  }
  return { kind: 'roll', charQuery, x, statQuery };
}

export function parseCorpsCommand(rawContent: string): ParsedCommand | null {
  const trimmed = (rawContent || '').trim();
  const prefixMatch = /^!(?:corps|co)(?:\s+([\s\S]*))?$/i.exec(trimmed);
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

  return {
    kind: 'error',
    message: `Unknown option \`${actionTokens[0].value.slice(0, 40)}\`. Use \`link\`, \`select\` (\`sel\`), \`sheet\` (\`sh\`), \`roll\` (\`r\`), or \`!corps "Name"\` to search characters.`,
  };
}

function buildHelpReply(): DiscordBotReply {
  return {
    embeds: [
      {
        title: '3G3 & CORPS Discord Commands',
        description: 'All commands start with `!corps` or `!co`. Character name matching inside `"quotes"` is **case-sensitive**.',
        color: 0x0284c7,
        fields: [
          {
            name: 'Link Your Account (One-Time Setup)',
            value: '`/corps link` — Sends you a private 1-click link to connect Discord to your Google workbench account.',
          },
          {
            name: 'Search Characters',
            value: '`!corps "Mandy"` — Lists all your characters with a full or partial (case-sensitive) match for `Mandy`.',
          },
          {
            name: 'Select Default Character (Per Channel)',
            value:
              '`!corps "Mandy" select` (or `sel`) — Sets the default character for this channel (or lists numbered matches to pick from).',
          },
          {
            name: 'Show Character Sheet',
            value:
              '`!corps sheet` (`sh`) — Posts your default character sheet in this channel.\n`!corps "Mandy" sheet` — Posts the matching character sheet (or lists numbered matches).',
          },
          {
            name: 'Roll Dice (CORPS 2e)',
            value:
              '`!corps roll 5` (`r 5`) — Raw `1d10` roll vs target `5` (roll ≤ 5 succeeds).\n`!corps roll 5 "Punch"` — Rolls your default character\'s Attribute/Skill vs Difficulty `5`.\n`!corps "Mandy" roll 5 "Punch"` — Rolls `Mandy`\'s Attribute/Skill vs Difficulty `5`.',
          },
        ],
        footer: { text: '3G3 & CORPS Workbench · Alias: !co · Slash: /corps' },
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
    ? '\n\nSelect from the menu below or reply with a **number** (`1`–`' + sliced.length + '`), or type `cancel`.'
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
      `Select from the menu below or reply with a **number** (\`1\`–\`${sliced.length}\`), or type \`cancel\`.`,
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

function executeRawTargetRoll(targetX: number): DiscordBotReply {
  const r = rollDie(10);
  const ok = r <= targetX;
  const margin = ok ? targetX - r : r - targetX;
  const statusText = ok
    ? `SUCCESS (by ${margin})`
    : `FAILURE (missed by ${margin})`;
  return {
    embeds: [
      {
        title: `1d10 Roll vs Target ${targetX}`,
        description: `Rolled **${r}** on \`1d10\` (needed **≤ ${targetX}**) → **${statusText}**`,
        color: ok ? 0x10b981 : 0xef4444,
        fields: [
          { name: 'Roll (1d10)', value: `**${r}**`, inline: true },
          { name: 'Target', value: `≤ **${targetX}**`, inline: true },
          { name: 'Result', value: ok ? 'Success' : 'Failure', inline: true },
        ],
        footer: { text: '3G3 & CORPS Workbench · !corps roll' },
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
        footer: { text: `3G3 & CORPS Workbench · ${sysTag} · !corps roll` },
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

async function buildSheetReply(char: SyncedDiscordCharacter): Promise<DiscordBotReply> {
  const attachment = await resolveCharacterAttachment(char);
  const data = buildDiscordCharacterMessageData(char, attachment, '!corps sheet');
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
): Promise<{ linked: boolean; characters: SyncedDiscordCharacter[] }> {
  const botToken = (process.env.DISCORD_BOT_TOKEN || '').trim();
  if (botToken && /^\d{15,25}$/.test(discordUserId)) {
    const roster = await fetchDiscordCharactersFromFirestore(discordUserId, botToken, bypassCache);
    if (roster.linked) {
      if (discordCharStore.has(discordUserId)) {
        discordCharStore.delete(discordUserId);
      }
      return { linked: true, characters: roster.characters };
    }
    if (getFirebaseAppletConfig()) {
      if (discordCharStore.has(discordUserId)) {
        discordCharStore.delete(discordUserId);
      }
      return { linked: false, characters: [] };
    }
  }
  const fallback = discordCharStore.get(discordUserId) || [];
  return { linked: fallback.length > 0, characters: fallback };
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
  if (!found) {
    discordChannelDefaultStore.delete(key);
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
    content: `You don't have a default character selected in this channel yet. Use \`!corps "Character Name" select\` first, or pass a character name directly (e.g. \`${actionHint}\`).`,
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

  // 1. Check if the message is a fresh !corps / !co command first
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

    // Raw 1d10 roll vs target X requires no synced character at all!
    if (parsed.kind === 'roll' && parsed.statQuery === null && parsed.charQuery === null) {
      return executeRawTargetRoll(parsed.x);
    }

    const roster = await loadCharactersForDiscordUser(discordUserId);
    const userChars = roster.characters;
    if (userChars.length === 0) {
      return noSyncedCharsReply(roster.linked);
    }

    // Search-only: !corps "Mandy"
    if (parsed.kind === 'search') {
      const matches = findCharactersCaseSensitive(userChars, parsed.charQuery);
      if (matches.length === 0) return noCharMatchReply(parsed.charQuery);
      const header = parsed.charQuery
        ? `Characters matching **"${parsed.charQuery}"** (${matches.length}):`
        : `Your synced characters (${matches.length}):`;
      return formatNumberedCharacterList(header, matches, false);
    }

    // Select default character: !corps ["Mandy"] select
    if (parsed.kind === 'select') {
      if (parsed.charQuery === null) {
        const current = findChannelDefaultInRoster(channelId, discordUserId, userChars);
        const header = current
          ? `Current default character in this channel: **${current.name}** \`[${current.system || 'CORPS'}]\`.\nChoose a character to switch to:`
          : 'No default character is selected in this channel yet. Choose one from your synced characters:';
        setPendingPrompt(promptKey, {
          kind: 'select_char',
          options: userChars.slice(0, 25),
          createdAt: Date.now(),
        });
        return formatNumberedCharacterList(header, userChars, true, discordUserId);
      }
      const matches = findCharactersCaseSensitive(userChars, parsed.charQuery);
      if (matches.length === 0) return noCharMatchReply(parsed.charQuery);
      if (matches.length === 1) {
        const chosen = matches[0];
        setChannelDefaultCharacter(channelId, discordUserId, chosen.id);
        return {
          content: `Selected **${chosen.name}** \`[${chosen.system || 'CORPS'}]\` as your default character in this channel.`,
        };
      }
      setPendingPrompt(promptKey, {
        kind: 'select_char',
        options: matches.slice(0, 25),
        createdAt: Date.now(),
      });
      return formatNumberedCharacterList(
        `Multiple characters matched **"${parsed.charQuery}"** for \`select\`:`,
        matches,
        true,
        discordUserId,
      );
    }

    // Show character sheet: !corps ["Mandy"] sheet
    if (parsed.kind === 'sheet') {
      if (parsed.charQuery === null) {
        const def = findChannelDefaultInRoster(channelId, discordUserId, userChars);
        if (!def) return noDefaultCharReply('!corps "Mandy" sheet');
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

    // Roll command with stat or character: !corps ["Mandy"] roll X ["Y"]
    if (parsed.kind === 'roll') {
      if (parsed.statQuery === null) {
        // User passed a character name + `roll X` with no `"Y"` (e.g. `!corps "Mandy" roll 5`) -> raw 1d10 vs X
        return executeRawTargetRoll(parsed.x);
      }

      if (parsed.charQuery === null) {
        const def = findChannelDefaultInRoster(channelId, discordUserId, userChars);
        if (!def) return noDefaultCharReply(`!corps "Mandy" roll ${parsed.x} "${parsed.statQuery}"`);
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
  }

  // 2. Otherwise check if this user has an active numbered-list prompt in this channel
  const pending = getPendingPrompt(promptKey);
  if (!pending) return null;

  const lower = trimmed.toLowerCase();
  if (lower === 'cancel' || lower === '!cancel') {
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
    setChannelDefaultCharacter(channelId, discordUserId, chosen.id);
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

  return null;
}

// ── User-Installable & Guild-Installable Discord Slash Commands (/corps, /co, /randomchar) ──

function buildCorpsSlashCommandBody(name: 'corps' | 'co', includeUserInstall: boolean): Record<string, unknown> {
  const base: Record<string, unknown> = {
    name,
    description:
      name === 'corps'
        ? 'Search, select, view sheets, and roll CORPS 2e tests for your characters'
        : 'Short alias for /corps (search, select, sheet, roll)',
    type: 1,
    options: [
      {
        type: 1, // SUB_COMMAND
        name: 'link',
        description: 'Get a private 1-click link to connect Discord to your Google workbench account',
      },
      {
        type: 1, // SUB_COMMAND
        name: 'search',
        description: 'List your characters with a case-sensitive partial or full match',
        options: [
          {
            type: 3, // STRING
            name: 'name',
            description: 'Case-sensitive character name to search (e.g. Mandy)',
            required: true,
          },
        ],
      },
      {
        type: 1,
        name: 'select',
        description: 'Set your default character for this channel',
        options: [
          {
            type: 3,
            name: 'character',
            description: 'Case-sensitive character name (omit to pick from all synced characters)',
            required: false,
          },
        ],
      },
      {
        type: 1,
        name: 'sheet',
        description: 'Show a character sheet (defaults to your selected character in this channel)',
        options: [
          {
            type: 3,
            name: 'character',
            description: 'Case-sensitive character name (optional)',
            required: false,
          },
        ],
      },
      {
        type: 1,
        name: 'roll',
        description: 'Roll 1d10 vs target X, or roll an Attribute/Skill vs Difficulty X',
        options: [
          {
            type: 4, // INTEGER
            name: 'x',
            description: 'Target number (for raw 1d10 <= X) or CORPS Difficulty when rolling a stat',
            required: true,
          },
          {
            type: 3,
            name: 'stat',
            description: 'Attribute or Skill name (e.g. Punch, STR). Omit for raw 1d10 <= X',
            required: false,
          },
          {
            type: 3,
            name: 'character',
            description: 'Case-sensitive character name (omit to use channel default)',
            required: false,
          },
        ],
      },
      {
        type: 1,
        name: 'cmd',
        description: 'Run exact !corps command syntax (e.g. "Mandy" roll 5 "Punch")',
        options: [
          {
            type: 3,
            name: 'text',
            description: 'Everything after !corps (e.g. "Mandy" sheet, or roll 5 "Punch")',
            required: true,
          },
        ],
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

export function getDiscordSlashCommandDefinitions(includeUserInstall: boolean): Array<Record<string, unknown>> {
  const randomChar: Record<string, unknown> = {
    name: 'randomchar',
    description: 'Post a random 3G3 & CORPS character (with stats & portrait) from your linked account',
    type: 1,
  };
  if (includeUserInstall) {
    randomChar.integration_types = [0, 1];
    randomChar.contexts = [0, 1, 2];
  }
  return [
    buildCorpsSlashCommandBody('corps', includeUserInstall),
    buildCorpsSlashCommandBody('co', includeUserInstall),
    randomChar,
  ];
}

export interface DiscordInteractionOption {
  name?: string;
  type?: number;
  value?: string | number | boolean;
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

function buildInteractionDataFromReply(reply: DiscordBotReply, clearComponents = false): Record<string, unknown> {
  const data: Record<string, unknown> = {};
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

  // Type 3: MESSAGE_COMPONENT (String Select Menu disambiguation)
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
          data: buildInteractionDataFromReply(reply, true),
        },
        fileAttachment: reply.fileAttachment ?? null,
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

    if (cmdName === 'corps' || cmdName === 'co') {
      const sub = interaction.data?.options?.[0];
      const subName = (sub?.name || '').toLowerCase();
      const subOpts = sub?.options;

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
                    `3. Your characters will sync immediately for \`/corps\`, \`/co\`, \`/randomchar\`, and \`!corps\`!\n\n` +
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

      let syntheticCmd = '!corps';

      if (subName === 'search') {
        const name = getStringOpt(subOpts, 'name') ?? '';
        syntheticCmd = `!corps "${escapeQuotedArg(name)}"`;
      } else if (subName === 'select') {
        const ch = getStringOpt(subOpts, 'character');
        syntheticCmd = ch ? `!corps "${escapeQuotedArg(ch)}" select` : '!corps select';
      } else if (subName === 'sheet') {
        const ch = getStringOpt(subOpts, 'character');
        syntheticCmd = ch ? `!corps "${escapeQuotedArg(ch)}" sheet` : '!corps sheet';
      } else if (subName === 'roll') {
        const x = getIntOpt(subOpts, 'x') ?? 5;
        const stat = getStringOpt(subOpts, 'stat');
        const ch = getStringOpt(subOpts, 'character');
        if (stat) {
          syntheticCmd = ch
            ? `!corps "${escapeQuotedArg(ch)}" roll ${x} "${escapeQuotedArg(stat)}"`
            : `!corps roll ${x} "${escapeQuotedArg(stat)}"`;
        } else {
          syntheticCmd = `!corps roll ${x}`;
        }
      } else if (subName === 'cmd') {
        const text = (getStringOpt(subOpts, 'text') || '').trim();
        syntheticCmd = /^!(?:corps|co)(?:\s|$)/i.test(text) ? text : `!corps ${text}`;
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
            data: { flags: 64, content: 'Could not parse command. Try `/corps link`, `/corps roll`, or `/corps sheet`.' },
          },
          fileAttachment: null,
        };
      }

      return {
        payload: {
          type: 4,
          data: buildInteractionDataFromReply(reply, false),
        },
        fileAttachment: reply.fileAttachment ?? null,
      };
    }
  }

  return {
    payload: {
      type: 4,
      data: { flags: 64, content: 'Unknown command. Try `/corps`, `/co`, or `/randomchar`.' },
    },
    fileAttachment: null,
  };
}
