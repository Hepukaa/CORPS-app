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
  resolveStunCheckRoll,
  type CorpsBotState,
  type DiscordPartyContextEntry,
  type PendingStunChoice,
} from './discordCorpsActions.ts';
import {
  CORPS_CONDITION_PRESETS,
  CORPS_STANCE_META,
  accumulateCorpsSeverity,
  advanceCorpsSegmentOrRound,
  computeActiveDefenseBonus,
  computeAimBonus,
  computeCombatantDefenses,
  computeCorpsInitiative,
  computeCorpsStunDifficulty,
  computeGatheringKiCap,
  computeLimbImpairment,
  computeMultiActionDiffPenalty,
  computeOffHandPenalty,
  createDefaultCombatant,
  endCorpsCombatTurn,
  evaluateCorpsCheck,
  filterCombatSessionForViewer,
  formatCombatClock,
  getActiveSegmentActors,
  getAvailableLimbsForAction,
  getCorpsCalledShotMod,
  getLongarmSideArcMod,
  isOffHandLimb,
  normalizeLocImpEntry,
  recordCombatantAction,
  resolveBlockParryOutcome,
  rollCorpsHitLocation,
  shouldPromptHurtLimb,
  sortCorpsCombatants,
  startCorpsCombatRound,
  syncLegacyDefenseSummary,
  type CorpsActionLimbCategory,
  type CorpsActiveDefenseEntry,
  type CorpsCombatArc,
  type CorpsCombatCondition,
  type CorpsCombatDefenseMode,
  type CorpsCombatLogEntry,
  type CorpsCombatSession,
  type CorpsCombatSkillOption,
  type CorpsCombatStance,
  type CorpsCombatWeaponDefense,
  type CorpsCombatantState,
  type CorpsLimbChoice,
  type CorpsLocImpEntry,
  type CorpsLocImpKey,
} from '../src/engine/corpsCombatEngine.ts';
import {
  parseWeaponAttackModes,
  type WeaponAttackModusId,
} from '../src/engine/characterMath.ts';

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
const COMBAT_PINS_FILE = path.join(os.tmpdir(), 'corps-workbench-discord-combat-pins.json');
const DRAFT_TTL_MS = 10 * 60 * 1000;
const MAX_DRAFTS = 400;

interface PendingStartPrompt {
  id: string;
  channelId: string;
  ownerDiscordId: string;
  linkKey?: string;
  char: SyncedDiscordCharacter | null;
  parties: DiscordPartyContextEntry[];
  fightMode?: 'real' | 'competitive';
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
  skillOverride?: string | null;
  attackModus?: WeaponAttackModusId | null;
  limbChoice?: CorpsLimbChoice | null;
  fightMode?: 'real' | 'competitive';
  createdAt: number;
  resolved: boolean;
}

interface PendingLimbPrompt {
  id: string;
  channelId: string;
  ownerDiscordId: string;
  linkKey?: string;
  attackerChar: SyncedDiscordCharacter | null;
  category: CorpsActionLimbCategory;
  sequenceOpts: ExecuteSequenceResumePayload;
  createdAt: number;
  resolved: boolean;
}

interface PendingDefensePickPrompt {
  id: string;
  channelId: string;
  attackerDiscordId: string;
  defenderOwnerUid: string;
  defenderCombatantId: string;
  defenderName: string;
  linkKey?: string;
  attackerChar: SyncedDiscordCharacter | null;
  sequenceOpts: ExecuteSequenceResumePayload;
  createdAt: number;
  resolved: boolean;
}

interface PendingRiskRollPrompt {
  id: string;
  channelId: string;
  ownerDiscordId: string;
  linkKey?: string;
  attackerChar: SyncedDiscordCharacter | null;
  autoTier: 'graze' | 'half';
  effSkill: number;
  effDiff: number;
  label: string;
  targetName: string;
  sequenceOpts: ExecuteSequenceResumePayload;
  createdAt: number;
  resolved: boolean;
}

interface PendingStunApplyPrompt {
  id: string;
  channelId: string;
  ownerDiscordId: string;
  linkKey?: string;
  targetCombatantId: string;
  targetName: string;
  stunPenalty: number;
  koDurationLabel: string | null;
  rollSummary: string;
  createdAt: number;
  resolved: boolean;
}

interface ExecuteSequenceResumePayload {
  actions: string;
  combination?: boolean;
  targetQuery?: string | null;
  hitLocation?: string | null;
  extraDiff?: number | null;
  extraType?: 'non_lethal' | 'lethal' | null;
  hitModOverride?: number | null;
  miscDiff?: number | null;
  endTurn?: boolean;
  forcedTargetId?: string | null;
  actorNameOverride?: string | null;
  executingPendingCombo?: boolean;
  fightMode?: 'real' | 'competitive';
  skillOverride?: string | null;
  attackModus?: WeaponAttackModusId | null;
  limbChoice?: CorpsLimbChoice | null;
  selectedDefenseId?: string | null;
  riskDecision?: 'accept' | 'risk' | null;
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

interface PinnedBoardEntry {
  messageId: string;
  viewerDiscordId: string;
  pinned: boolean;
  updatedAt: number;
}

interface PendingEndCombatPrompt {
  id: string;
  channelId: string;
  ownerDiscordId: string;
  linkKey?: string;
  createdAt: number;
  resolved: boolean;
}

interface PendingStunWilPrompt {
  id: string;
  channelId: string;
  targetCombatantId: string;
  targetName: string;
  targetOwnerUid: string;
  targetLinkKey?: string;
  sameSegment: boolean;
  choice: PendingStunChoice;
  createdAt: number;
  resolved: boolean;
}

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
  var __corpsDiscordEndPrompts: Map<string, PendingEndCombatPrompt> | undefined;
  // eslint-disable-next-line no-var
  var __corpsDiscordStunPrompts: Map<string, PendingStunWilPrompt> | undefined;
  // eslint-disable-next-line no-var
  var __corpsDiscordAttackDrafts: Map<string, PendingAttackDraft> | undefined;
  // eslint-disable-next-line no-var
  var __corpsDiscordLimbPrompts: Map<string, PendingLimbPrompt> | undefined;
  // eslint-disable-next-line no-var
  var __corpsDiscordDefensePickPrompts: Map<string, PendingDefensePickPrompt> | undefined;
  // eslint-disable-next-line no-var
  var __corpsDiscordRiskRollPrompts: Map<string, PendingRiskRollPrompt> | undefined;
  // eslint-disable-next-line no-var
  var __corpsDiscordStunApplyPrompts: Map<string, PendingStunApplyPrompt> | undefined;
  // eslint-disable-next-line no-var
  var __corpsDiscordUndoStacks: Map<string, CombatHistoryEntry[]> | undefined;
  // eslint-disable-next-line no-var
  var __corpsDiscordRedoStacks: Map<string, CombatHistoryEntry[]> | undefined;
  // eslint-disable-next-line no-var
  var __corpsDiscordPinnedBoards: Map<string, PinnedBoardEntry> | undefined;
  // eslint-disable-next-line no-var
  var __corpsDiscordPinnedHydrated: boolean | undefined;
  // eslint-disable-next-line no-var
  var __corpsDiscordBoardSyncChains: Map<string, Promise<void>> | undefined;
}

const combatSessions: Map<string, CorpsCombatSession> =
  globalThis.__corpsDiscordCombatSessions ?? (globalThis.__corpsDiscordCombatSessions = new Map());
const channelLinkKeys: Map<string, Set<string>> =
  globalThis.__corpsDiscordChannelLinkKeys ?? (globalThis.__corpsDiscordChannelLinkKeys = new Map());
const startPrompts: Map<string, PendingStartPrompt> =
  globalThis.__corpsDiscordStartPrompts ?? (globalThis.__corpsDiscordStartPrompts = new Map());
const endPrompts: Map<string, PendingEndCombatPrompt> =
  globalThis.__corpsDiscordEndPrompts ?? (globalThis.__corpsDiscordEndPrompts = new Map());
const stunPrompts: Map<string, PendingStunWilPrompt> =
  globalThis.__corpsDiscordStunPrompts ?? (globalThis.__corpsDiscordStunPrompts = new Map());
const attackDrafts: Map<string, PendingAttackDraft> =
  globalThis.__corpsDiscordAttackDrafts ?? (globalThis.__corpsDiscordAttackDrafts = new Map());
const limbPrompts: Map<string, PendingLimbPrompt> =
  globalThis.__corpsDiscordLimbPrompts ?? (globalThis.__corpsDiscordLimbPrompts = new Map());
const defensePickPrompts: Map<string, PendingDefensePickPrompt> =
  globalThis.__corpsDiscordDefensePickPrompts ??
  (globalThis.__corpsDiscordDefensePickPrompts = new Map());
const riskRollPrompts: Map<string, PendingRiskRollPrompt> =
  globalThis.__corpsDiscordRiskRollPrompts ?? (globalThis.__corpsDiscordRiskRollPrompts = new Map());
const stunApplyPrompts: Map<string, PendingStunApplyPrompt> =
  globalThis.__corpsDiscordStunApplyPrompts ??
  (globalThis.__corpsDiscordStunApplyPrompts = new Map());
const undoStacks: Map<string, CombatHistoryEntry[]> =
  globalThis.__corpsDiscordUndoStacks ?? (globalThis.__corpsDiscordUndoStacks = new Map());
const redoStacks: Map<string, CombatHistoryEntry[]> =
  globalThis.__corpsDiscordRedoStacks ?? (globalThis.__corpsDiscordRedoStacks = new Map());
const pinnedBoards: Map<string, PinnedBoardEntry> =
  globalThis.__corpsDiscordPinnedBoards ?? (globalThis.__corpsDiscordPinnedBoards = new Map());
const boardSyncChains: Map<string, Promise<void>> =
  globalThis.__corpsDiscordBoardSyncChains ?? (globalThis.__corpsDiscordBoardSyncChains = new Map());

function hydratePinnedBoardsOnce(): void {
  if (globalThis.__corpsDiscordPinnedHydrated) return;
  globalThis.__corpsDiscordPinnedHydrated = true;
  try {
    if (!fs.existsSync(COMBAT_PINS_FILE)) return;
    const raw = fs.readFileSync(COMBAT_PINS_FILE, 'utf8');
    if (!raw || raw.length > 2 * 1024 * 1024) return;
    const parsed = JSON.parse(raw) as Record<string, PinnedBoardEntry>;
    for (const [k, v] of Object.entries(parsed)) {
      if (v && typeof v.messageId === 'string' && /^\d{15,25}$/.test(v.messageId)) {
        pinnedBoards.set(k, v);
      }
    }
  } catch {
    // ignore corrupt cache
  }
}

function persistPinnedBoards(): void {
  try {
    const obj: Record<string, PinnedBoardEntry> = {};
    let count = 0;
    for (const [k, v] of pinnedBoards.entries()) {
      obj[k] = v;
      count++;
      if (count >= 400) break;
    }
    fs.writeFileSync(COMBAT_PINS_FILE, JSON.stringify(obj), 'utf8');
  } catch {
    // ignore disk errors
  }
}

function isDiscordSnowflake(id: string | undefined | null): boolean {
  return Boolean(id && /^\d{15,25}$/.test(id.trim()));
}

async function discordBotRestCall(
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  urlPath: string,
  body?: Record<string, unknown>,
  explicitBotToken?: string
): Promise<{ ok: boolean; status: number; json?: Record<string, unknown>; error?: string }> {
  const token = (explicitBotToken ?? process.env.DISCORD_BOT_TOKEN ?? '').trim();
  if (!token) return { ok: false, status: 0, error: 'Missing bot token' };
  try {
    const resp = await fetch(`https://discord.com/api/v10${urlPath}`, {
      method,
      headers: {
        Authorization: `Bot ${token}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!resp.ok) {
      const txt = await resp.text().catch(() => '');
      return { ok: false, status: resp.status, error: txt.slice(0, 180) };
    }
    if (resp.status === 204) return { ok: true, status: 204 };
    const json = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: true, status: resp.status, json };
  } catch (err) {
    return { ok: false, status: 0, error: err instanceof Error ? err.message : 'Network error' };
  }
}

function buildLiveBoardEmbedForPin(
  session: CorpsCombatSession,
  ended = false
): Record<string, unknown> {
  if (ended) {
    const duration = formatCombatClock(session.elapsedSeconds);
    const linkTag = session.linkedPartyName ? ` · 🛡️ ${session.linkedPartyName}` : '';
    return {
      title: `🏁 Combat Ended${linkTag}`,
      description: `Concluded after **${session.round} second${session.round === 1 ? '' : 's'}** (⏱️ **${duration}** elapsed).\n_Run \`/combat start\` for a new fight, or \`/combat undo\` to reopen this one._`,
      color: 0x10b981,
      footer: { text: 'Live Initiative Board closed' },
    };
  }
  // When GM Private Mode hides the entire combat from players, never leak secret NPCs into the public pinned message!
  if (session.gmPrivateMode && session.hideEntireCombatFromPlayers) {
    return {
      title: '🔒 GM Private Encounter Active',
      description:
        'Combat details and initiative order are hidden until the GM reveals them (`/combat private mode:off`).',
      color: 0x64748b,
      footer: { text: `Elapsed: ${formatCombatClock(session.elapsedSeconds)}` },
    };
  }
  // Render public view (pass empty viewerDiscordId so hidden individual NPCs never leak!)
  const board = formatCombatBoardEmbed(session, '');
  const embed = (board.embeds?.[0] ?? {}) as Record<string, unknown>;
  const title = typeof embed.title === 'string' ? `📌 ${embed.title}` : '📌 Combat Board';
  return { ...embed, title };
}

function enqueueChannelBoardTask(channelId: string, task: () => Promise<void>): Promise<void> {
  const prev = boardSyncChains.get(channelId) ?? Promise.resolve();
  const next = prev.catch(() => {}).then(task).catch(() => {});
  boardSyncChains.set(channelId, next);
  return next;
}

export async function postAndPinCombatBoard(opts: {
  channelId: string;
  session: CorpsCombatSession;
  viewerDiscordId: string;
  botToken?: string;
}): Promise<{ ok: boolean; messageId?: string; pinned: boolean; error?: string; pinError?: string }> {
  const { channelId, session, viewerDiscordId, botToken } = opts;
  if (!isDiscordSnowflake(channelId)) {
    return { ok: false, pinned: false, error: 'Non-Discord channel ID.' };
  }
  hydratePinnedBoardsOnce();

  let result: { ok: boolean; messageId?: string; pinned: boolean; error?: string; pinError?: string } = {
    ok: false,
    pinned: false,
  };

  await enqueueChannelBoardTask(channelId, async () => {
    const prevPin = pinnedBoards.get(channelId);
    if (prevPin?.messageId && isDiscordSnowflake(prevPin.messageId)) {
      await discordBotRestCall('DELETE', `/channels/${channelId}/pins/${prevPin.messageId}`, undefined, botToken);
    }

    const embed = buildLiveBoardEmbedForPin(session, !session.active);
    const boardComps =
      session.active && session.phase === 'in_progress' && !(session.gmPrivateMode && session.hideEntireCombatFromPlayers)
        ? buildBoardActionRowComponents()
        : [];
    const posted = await discordBotRestCall(
      'POST',
      `/channels/${channelId}/messages`,
      { embeds: [embed], components: boardComps },
      botToken
    );
    if (!posted.ok || typeof posted.json?.id !== 'string') {
      result = { ok: false, pinned: false, error: posted.error || `HTTP ${posted.status}` };
      return;
    }

    const newMsgId = posted.json.id;
    const pinResp = await discordBotRestCall(
      'PUT',
      `/channels/${channelId}/pins/${newMsgId}`,
      undefined,
      botToken
    );
    const pinError = pinResp.ok
      ? undefined
      : pinResp.status === 403
        ? 'Missing "Manage Messages" permission to pin messages.'
        : pinResp.error || `Pin failed (${pinResp.status})`;

    pinnedBoards.set(channelId, {
      messageId: newMsgId,
      viewerDiscordId,
      pinned: pinResp.ok,
      updatedAt: Date.now(),
    });
    persistPinnedBoards();

    result = { ok: true, messageId: newMsgId, pinned: pinResp.ok, pinError };
  });

  return result;
}

function schedulePinnedBoardSync(
  channelId: string,
  session: CorpsCombatSession,
  opts?: { ended?: boolean; botToken?: string }
): void {
  if (!isDiscordSnowflake(channelId)) return;
  hydratePinnedBoardsOnce();
  const entry = pinnedBoards.get(channelId);
  if (!entry || !isDiscordSnowflake(entry.messageId)) return;

  const msgId = entry.messageId;
  const ended = Boolean(opts?.ended);
  const botToken = opts?.botToken;

  void enqueueChannelBoardTask(channelId, async () => {
    const current = pinnedBoards.get(channelId);
    if (!current || current.messageId !== msgId) return;

    const embed = buildLiveBoardEmbedForPin(session, ended);
    const boardComps =
      !ended && session.active && session.phase === 'in_progress' && !(session.gmPrivateMode && session.hideEntireCombatFromPlayers)
        ? buildBoardActionRowComponents()
        : [];
    const patched = await discordBotRestCall(
      'PATCH',
      `/channels/${channelId}/messages/${msgId}`,
      { embeds: [embed], components: boardComps },
      botToken
    );
    if (patched.status === 404) {
      pinnedBoards.delete(channelId);
      persistPinnedBoards();
      return;
    }
    if (ended) {
      if (current.pinned) {
        await discordBotRestCall('DELETE', `/channels/${channelId}/pins/${msgId}`, undefined, botToken);
      }
      pinnedBoards.delete(channelId);
      persistPinnedBoards();
    } else {
      pinnedBoards.set(channelId, { ...current, updatedAt: Date.now() });
      persistPinnedBoards();
    }
  });
}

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
  for (const [k, v] of endPrompts.entries()) {
    if (now - v.createdAt > DRAFT_TTL_MS || v.resolved) endPrompts.delete(k);
  }
  for (const [k, v] of stunPrompts.entries()) {
    if (now - v.createdAt > DRAFT_TTL_MS || v.resolved) stunPrompts.delete(k);
  }
  for (const [k, v] of attackDrafts.entries()) {
    if (now - v.createdAt > DRAFT_TTL_MS || v.resolved) attackDrafts.delete(k);
  }
  for (const [k, v] of limbPrompts.entries()) {
    if (now - v.createdAt > DRAFT_TTL_MS || v.resolved) limbPrompts.delete(k);
  }
  for (const [k, v] of defensePickPrompts.entries()) {
    if (now - v.createdAt > DRAFT_TTL_MS || v.resolved) defensePickPrompts.delete(k);
  }
  for (const [k, v] of riskRollPrompts.entries()) {
    if (now - v.createdAt > DRAFT_TTL_MS || v.resolved) riskRollPrompts.delete(k);
  }
  for (const [k, v] of stunApplyPrompts.entries()) {
    if (now - v.createdAt > DRAFT_TTL_MS || v.resolved) stunApplyPrompts.delete(k);
  }
  const trimMap = <T,>(m: Map<string, T>) => {
    while (m.size > MAX_DRAFTS) {
      const first = m.keys().next().value;
      if (!first) break;
      m.delete(first);
    }
  };
  trimMap(startPrompts);
  trimMap(endPrompts);
  trimMap(stunPrompts);
  trimMap(attackDrafts);
  trimMap(limbPrompts);
  trimMap(defensePickPrompts);
  trimMap(riskRollPrompts);
  trimMap(stunApplyPrompts);
}

function buildBoardActionRowComponents(): Array<Record<string, unknown>> {
  return [
    {
      type: 1,
      components: [
        {
          type: 2,
          style: 2,
          custom_id: 'corps_cbt_end_turn',
          label: '⏭️ End Combat Turn (+1s)',
        },
      ],
    },
  ];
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
  schedulePinnedBoardSync(channelId, stamped);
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
  schedulePinnedBoardSync(channelId, sessionSnapshot, { ended: true });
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
    schedulePinnedBoardSync(channelId, restored);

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
    schedulePinnedBoardSync(channelId, curSession, { ended: true });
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
    schedulePinnedBoardSync(channelId, restored);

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
    schedulePinnedBoardSync(channelId, curSession, { ended: true });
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
  weaponAv?: number;
  isShield?: boolean;
  meleeHands?: string;
  meleeSkillMod?: number;
  damageType?: string;
  sourceCategory?: string;
  notes?: string;
  ammo?: { enabled?: boolean; loaded?: number; capacity?: number };
}

interface ParsedCorpsStateSnippet {
  attrs?: Record<string, number>;
  handedness?: 'right' | 'left' | '';
  advDisads?: Array<{
    name?: string;
    ap?: number;
    sp?: number;
    mods?: Array<{ target?: string; value?: number }>;
  }>;
  hitLocs?: Record<
    string,
    { nl?: number; lt?: number; imp?: number; brokenBone?: boolean; turnShock?: number }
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
  martialPunchSkill: number;
  martialKickSkill: number;
  martialBiteSkill: number;
  martialSlamSkill: number;
  martialBaseCompetitive: boolean;
  martialPunchCompetitive: boolean;
  martialKickCompetitive: boolean;
  martialBiteCompetitive: boolean;
  martialSlamCompetitive: boolean;
  unarmedSkill: number;
  unarmedCompetitive: boolean;
  equipItems: ParsedEquipItem[];
  handedness: 'right' | 'left' | '';
  ambidexterityOffset: number;
  painTolerance: number;
  locImp: Partial<Record<CorpsLocImpKey, CorpsLocImpEntry>>;
  availableSkills: CorpsCombatSkillOption[];
} {
  const st = parseCorpsState(char);
  const attrMap = new Map<string, number>();
  let dodgeSkill = 0;
  let blockSkill = 0;
  let martialBaseSkill = 0;
  let martialBaseCompetitive = false;
  let martialPunchSpec = 0;
  let martialPunchCompetitive = false;
  let martialKickSpec = 0;
  let martialKickCompetitive = false;
  let martialBiteSpec = 0;
  let martialBiteCompetitive = false;
  let martialSlamSpec = 0;
  let martialSlamCompetitive = false;
  let unarmedSkill = 0;
  let unarmedCompetitive = false;

  const isCompetitiveLabel = (text: string) =>
    /\b(competitive|competition|sport|tournament|sparring|olympic|point\s*spar|kata|target\s*shoot)\b/i.test(text);

  for (const r of char.rollables || []) {
    if (r.kind === 'attr') {
      attrMap.set(r.shortName.toUpperCase(), r.level);
      attrMap.set(r.name.toUpperCase(), r.level);
    } else {
      const lower = r.name.toLowerCase();
      const isComp = isCompetitiveLabel(`${r.name} ${(r.aliases || []).join(' ')}`);
      if (lower.includes('dodge') || lower.includes('evasion')) {
        dodgeSkill = Math.max(dodgeSkill, r.level);
      }
      if (lower.includes('block') || lower.includes('parry') || lower.includes('martial') || lower.includes('melee')) {
        blockSkill = Math.max(blockSkill, r.level);
      }
      // Strictly distinguish Martial Arts (& its secondary/tertiary skills) from Unarmed Combat / Brawling!
      const isUnarmedFamily = /\bunarmed\b|\bbrawl/.test(lower);
      const isMartialFamily = !isUnarmedFamily && /\bmartial\b/.test(lower);
      if (isMartialFamily) {
        if (r.kind === 'skill') {
          if (r.level >= martialBaseSkill) {
            martialBaseSkill = r.level;
            if (isComp) martialBaseCompetitive = true;
          }
        } else {
          // Secondary / tertiary specialization under Martial Arts
          const subPart = (r.shortName || r.name.split('↳').slice(1).join(' ')).toLowerCase();
          if (/\bpunch|\bfist|\bjab|\bhook|\buppercut|\belbow|\bhead\s*butt|\bpalm|\bstrike|\bchop/.test(subPart)) {
            if (r.level >= martialPunchSpec) {
              martialPunchSpec = r.level;
              martialPunchCompetitive = isComp || martialBaseCompetitive;
            }
          } else if (/\bkick|\bknee|\bfoot|\broundhouse|\bheel/.test(subPart)) {
            if (r.level >= martialKickSpec) {
              martialKickSpec = r.level;
              martialKickCompetitive = isComp || martialBaseCompetitive;
            }
          } else if (/\bbite|\bfang|\bjaw|\bchomp|\bteeth/.test(subPart)) {
            if (r.level >= martialBiteSpec) {
              martialBiteSpec = r.level;
              martialBiteCompetitive = isComp || martialBaseCompetitive;
            }
          } else if (/\bslam|\btackle|\bbody|\bcharge|\bshove|\bram/.test(subPart)) {
            if (r.level >= martialSlamSpec) {
              martialSlamSpec = r.level;
              martialSlamCompetitive = isComp || martialBaseCompetitive;
            }
          }
        }
      }
      if (isUnarmedFamily || lower.includes('punch') || lower.includes('kick') || lower.includes('bite') || lower.includes('slam') || isMartialFamily) {
        if (r.level >= unarmedSkill) {
          unarmedSkill = r.level;
          if (isComp && !isMartialFamily) unarmedCompetitive = true;
        }
      }
    }
  }
  const martialPunchSkill = martialPunchSpec > 0 ? martialPunchSpec : martialBaseSkill;
  const martialKickSkill = martialKickSpec > 0 ? martialKickSpec : martialBaseSkill;
  const martialBiteSkill = martialBiteSpec > 0 ? martialBiteSpec : martialBaseSkill;
  const martialSlamSkill = martialSlamSpec > 0 ? martialSlamSpec : martialBaseSkill;
  const martialArtsSkill = Math.max(
    martialBaseSkill,
    martialPunchSpec,
    martialKickSpec,
    martialBiteSpec,
    martialSlamSpec
  );
  const getAttr = (k: string, def = 5) => {
    if (st?.attrs && typeof st.attrs[k] === 'number') return st.attrs[k];
    return attrMap.get(k) ?? def;
  };
  let worstImp = 0;
  let totalNl = 0;
  let totalLt = 0;
  const brokenParts: string[] = [];
  const locImp: Partial<Record<CorpsLocImpKey, CorpsLocImpEntry>> = {};
  const validLocKeys = new Set<CorpsLocImpKey>([
    'head',
    'torso',
    'abdomen',
    'rArm',
    'lArm',
    'rLeg',
    'lLeg',
    'wholeBody',
  ]);
  if (st?.hitLocs) {
    for (const [loc, v] of Object.entries(st.hitLocs)) {
      if (!v) continue;
      totalNl += Number(v.nl) || 0;
      totalLt += Number(v.lt) || 0;
      const impVal = Math.max(0, Number(v.imp) || 0);
      worstImp = Math.max(worstImp, impVal);
      if (v.brokenBone) brokenParts.push(loc);
      if (validLocKeys.has(loc as CorpsLocImpKey) && impVal > 0) {
        locImp[loc as CorpsLocImpKey] = { highest: impVal, count: 1, total: impVal };
      }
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

  const wil = getAttr('WIL', 5);
  const handedness: 'right' | 'left' | '' =
    st?.handedness === 'right' || st?.handedness === 'left' ? st.handedness : '';
  let ambidexterityOffset = 0;
  let hasPainTol = false;
  for (const ad of st?.advDisads || []) {
    const nm = String(ad?.name || '');
    if (/pain\s*tol/i.test(nm)) hasPainTol = true;
    let foundExplicitMod = false;
    for (const m of ad?.mods || []) {
      if (String(m?.target || '') === 'AGL_offhand' && Number(m?.value) > 0) {
        ambidexterityOffset += Math.round(Number(m.value));
        foundExplicitMod = true;
      }
    }
    if (!foundExplicitMod && /ambidext/i.test(nm)) {
      ambidexterityOffset += 2;
    }
  }
  ambidexterityOffset = Math.max(0, Math.min(2, ambidexterityOffset));
  const painTolerance = hasPainTol ? Math.max(0, Math.round(wil / 4)) : 0;

  const availableSkills: CorpsCombatSkillOption[] = (char.rollables || [])
    .filter((r) => r.kind === 'skill' || r.kind === 'subskill')
    .map((r) => {
      const tier: CorpsCombatSkillOption['tier'] =
        r.kind === 'skill' ? 'primary' : r.name.split('↳').length >= 3 ? 'tertiary' : 'secondary';
      return {
        name: r.name,
        level: r.level,
        tier,
        isUntrainedAptitude: /\(apt(?:itude)?\)|\buntrained\b/i.test(r.name),
      };
    })
    .slice(0, 60);

  return {
    str: getAttr('STR', 5),
    agl: getAttr('AGL', 5),
    awr: getAttr('AWR', 5),
    wil,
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
    martialPunchSkill,
    martialKickSkill,
    martialBiteSkill,
    martialSlamSkill,
    martialBaseCompetitive,
    martialPunchCompetitive: martialPunchSpec > 0 ? martialPunchCompetitive : martialBaseCompetitive,
    martialKickCompetitive: martialKickSpec > 0 ? martialKickCompetitive : martialBaseCompetitive,
    martialBiteCompetitive: martialBiteSpec > 0 ? martialBiteCompetitive : martialBaseCompetitive,
    martialSlamCompetitive: martialSlamSpec > 0 ? martialSlamCompetitive : martialBaseCompetitive,
    unarmedSkill,
    unarmedCompetitive,
    equipItems,
    handedness,
    ambidexterityOffset,
    painTolerance,
    locImp,
    availableSkills,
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
    ...(session.active && session.phase === 'in_progress'
      ? { components: buildBoardActionRowComponents() }
      : {}),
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
    if (c.defenseMode !== 'none') {
      const dAmt = typeof c.dodgeAllocated === 'number' && c.dodgeAllocated > 0 ? `(${c.dodgeAllocated})` : '';
      tags.push(`🛡️ ${c.defenseMode.replace('_', ' ')}${dAmt}`);
    }
    const unusedDefs = (c.activeDefenses || []).filter((d) => !d.used);
    if (unusedDefs.length > 0) {
      tags.push(
        `⚔️ Def×${unusedDefs.length} (${unusedDefs
          .slice(0, 2)
          .map((d) => `${d.label}${d.comboPenalty ? '[-1]' : ''}`)
          .join(', ')})`
      );
    } else if (c.weaponDefense !== 'none') {
      tags.push(
        c.weaponDefense === 'called_block' && c.calledBlockLocation
          ? `⚔️ C.Blk(${c.calledBlockLocation})`
          : `⚔️ ${c.weaponDefense.replace('_', ' ')}`
      );
    }
    if ((c.turnShockValue ?? 0) > 0) {
      tags.push(`⚡ Shock ${c.turnShockValue}`);
    }
    if (c.pendingCombo) {
      tags.push(`⚡ Combo@Seg${c.pendingCombo.targetSeg}`);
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
          text: '/combat single | combo | defense | stun | shock | end_turn | next | skip | board | undo',
        },
      },
    ],
    ...(visibleSession.active && visibleSession.phase === 'in_progress'
      ? { components: buildBoardActionRowComponents() }
      : {}),
  };
}

function findMyCombatant(
  session: CorpsCombatSession,
  discordUserId: string,
  char?: SyncedDiscordCharacter | null,
  explicitName?: string | null,
  strictOwner = false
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
  if (strictOwner) return undefined;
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
    fightMode?: 'real' | 'competitive';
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
    fightMode: opts?.fightMode ?? 'real',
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
  else if (/\bside[_\s]?left\b/i.test(lower)) arc = 'side_left_longarm';
  else if (/\bside[_\s]?right\b/i.test(lower)) arc = 'side_right_longarm';
  else if (/\bside\b|\bflank\b/i.test(lower)) arc = 'side';

  let explicitLimb: CorpsLimbChoice | null = null;
  if (/\b(?:rarm|right\s*arm)\b/i.test(lower)) explicitLimb = 'rArm';
  else if (/\b(?:larm|left\s*arm)\b/i.test(lower)) explicitLimb = 'lArm';
  else if (/\b(?:2h|both\s*arms?)\b/i.test(lower)) explicitLimb = 'both_arms';
  else if (/\b(?:rleg|right\s*leg)\b/i.test(lower)) explicitLimb = 'rLeg';
  else if (/\b(?:lleg|left\s*leg)\b/i.test(lower)) explicitLimb = 'lLeg';

  const skillQuery = trimmed
    .replace(/\bwpn\s*[+-]?\d+\b/gi, '')
    .replace(/\b(?:ready|unready|readying|draw|held|front|side[_\s]?left|side[_\s]?right|side|flank|rear|rarm|larm|rleg|lleg|right\s*arm|left\s*arm|right\s*leg|left\s*leg|both\s*arms?|2h)\b/gi, '')
    .replace(/^["']|["']$/g, '')
    .trim();

  const vitals = extractCharVitals(char);
  const matched = findMatchingSkill(char, skillQuery);
  const openingSkillName = matched?.name || skillQuery || 'Unarmed / Default';
  const openingSkillLevel = matched?.level ?? Math.max(1, Math.round(vitals.agl / 2));

  // CORPS pp. 42, 47-48: Impairment only reduces Initiative of skills attached to the hurt limb/attribute!
  const skLower = openingSkillName.toLowerCase();
  const initLimbCat: CorpsActionLimbCategory = /\bkick|\bfoot|\bleg|\bknee/.test(skLower)
    ? 'kick_leg'
    : /\brifle|\bshotgun|\bcarbine|\blongarm|\bspear|\bpole|\bstaff|\b2h|\bbow/.test(skLower)
      ? 'weapon_2h'
      : /\bawareness|\bpercept|\bspot|\bmental|\bpsi|\bspell|\bwil\b|\bawr\b/.test(skLower)
        ? 'head_awr'
        : /\brun|\bsprint|\bdodge|\bathlet/.test(skLower)
          ? 'run_exert'
          : 'punch_melee_1h';
  const defaultDomLimb: CorpsLimbChoice | null =
    explicitLimb ??
    (initLimbCat === 'punch_melee_1h'
      ? vitals.handedness === 'left'
        ? 'lArm'
        : 'rArm'
      : null);
  const limbImpRes = computeLimbImpairment(vitals.locImp, initLimbCat, defaultDomLimb, vitals.worstImp);
  const longarmArc = getLongarmSideArcMod(arc, vitals.handedness, vitals.ambidexterityOffset);

  const initVal = computeCorpsInitiative({
    openingSkillLevel,
    weaponInitMod,
    impairmentPenalty: limbImpRes.total,
    readying,
    heldBonus,
    arc,
    handedness: vitals.handedness,
    ambidexterityOffset: vitals.ambidexterityOffset,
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
            martialArtsSkill: vitals.martialArtsSkill,
            handedness: vitals.handedness,
            ambidexterityOffset: vitals.ambidexterityOffset,
            painTolerance: vitals.painTolerance,
            locImp: vitals.locImp,
            availableSkills: vitals.availableSkills,
            openingSkillName,
            openingSkillLevel,
            skillDeclared: true,
            weaponInitMod,
            readying,
            heldBonus,
            arc,
            impairmentPenalty: limbImpRes.total,
            nl: vitals.totalNl,
            lt: vitals.totalLt,
            imp: vitals.worstImp,
            segmentStartImp: limbImpRes.total,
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
      martialArtsSkill: vitals.martialArtsSkill,
      handedness: vitals.handedness,
      ambidexterityOffset: vitals.ambidexterityOffset,
      painTolerance: vitals.painTolerance,
      locImp: vitals.locImp,
      availableSkills: vitals.availableSkills,
      openingSkillName,
      openingSkillLevel,
      skillDeclared: true,
      weaponInitMod,
      readying,
      heldBonus,
      arc,
      impairmentPenalty: limbImpRes.total,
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
        `Chose ${openingSkillName} (Lv ${openingSkillLevel}) → Initiative ${initVal}${limbImpRes.total > 0 ? ` (${limbImpRes.breakdown})` : ''}`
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
      `**${openingSkillName}** (Lv ${openingSkillLevel})${weaponInitMod ? ` · Wpn ${weaponInitMod > 0 ? `+${weaponInitMod}` : weaponInitMod}` : ''}${readying ? ' · Unready (−2)' : ''}${heldBonus ? ' · Held (+2)' : ''}${longarmArc.note ? ` · ${longarmArc.note}` : ''}${limbImpRes.total > 0 ? ` · Limb Imp −${limbImpRes.total} (${limbImpRes.breakdown})` : vitals.worstImp > 0 ? ' · Hurt limb not used (Imp 0)' : ''} → **Init ${initVal}** (Def **${baseDef}**)`,
    ],
    isFastest ? 0xd97706 : 0x0284c7
  );
}

// ── START COMBAT (WITH PARTY VS SOLO LINKING) ───────────────────────────────

async function createCombatSessionFromChoice(opts: {
  channelId: string;
  discordUserId: string;
  linkKey?: string;
  char: SyncedDiscordCharacter | null;
  scope: 'party' | 'solo' | 'private' | 'channel';
  party?: DiscordPartyContextEntry;
  fightMode?: 'real' | 'competitive';
  botToken?: string;
}): Promise<DiscordCombatReply> {
  const { channelId, discordUserId, linkKey, char, scope, party, botToken } = opts;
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
        martialArtsSkill: vitals.martialArtsSkill,
        handedness: vitals.handedness,
        ambidexterityOffset: vitals.ambidexterityOffset,
        painTolerance: vitals.painTolerance,
        locImp: vitals.locImp,
        availableSkills: vitals.availableSkills,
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
    fightMode: opts.fightMode ?? 'real',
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
    ? '🔒 **GM Private Combat started!** Add NPCs with `/combat add` or reveal with `/combat private mode:off`.'
    : scope === 'party' && party
      ? `🛡️ **Combat started & linked to party "${party.partyName}"!** Players run \`/corps init\`, then \`/combat go\`.`
      : isSolo
        ? `⚔️ **Solo Combat started${char ? ` for ${char.name}` : ''} (synced to sheet)!** Lock your skill with \`/corps init\`, then \`/combat go\`.`
        : '⚔️ **Combat started!** Choose your opening skill with `/corps init`, then run `/combat go`.';

  // Auto-post & pin the live Initiative Board message in the channel (skip for private starts)
  if (!isPrivate && isDiscordSnowflake(channelId)) {
    const pinRes = await postAndPinCombatBoard({
      channelId,
      session: fresh,
      viewerDiscordId: discordUserId,
      botToken,
    });
    if (pinRes.ok) {
      return {
        ephemeral: true,
        content: pinRes.pinned
          ? `${headline}\n📌 **Live Initiative Board pinned in this channel!** It updates automatically as turns happen. Run \`/combat board\` anytime to re-send & re-pin it.`
          : `${headline}\n📋 **Live Initiative Board posted** *(auto-updating enabled, but I couldn't pin it: ${pinRes.pinError || 'missing Manage Messages permission'})*.`,
      };
    }
  }

  return formatCombatBoardEmbed(fresh, discordUserId, headline);
}

export async function executeDiscordCombatStart(opts: {
  channelId: string;
  discordUserId: string;
  linkKey?: string;
  char: SyncedDiscordCharacter | null;
  scope?: string | null;
  partyCode?: string | null;
  isPrivate?: boolean;
  fightMode?: 'real' | 'competitive';
  botToken?: string;
}): Promise<DiscordCombatReply> {
  const { channelId, discordUserId, linkKey, char, isPrivate, fightMode, botToken } = opts;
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
      fightMode,
      botToken,
    });
  }

  if (rawScope === 'solo') {
    return createCombatSessionFromChoice({
      channelId,
      discordUserId,
      linkKey,
      char,
      scope: 'solo',
      fightMode,
      botToken,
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
        fightMode,
        botToken,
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
      fightMode,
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
    botToken,
  });
}

// ── END TURN, END COMBAT CONFIRMATION & BOARD RE-PIN ────────────────────────

export function executeDiscordCombatEndTurn(opts: {
  channelId: string;
  discordUserId: string;
  linkKey?: string;
  char?: SyncedDiscordCharacter | null;
  actorNameOverride?: string | null;
  forSecond?: boolean;
}): DiscordCombatReply {
  const { channelId, discordUserId, linkKey, char, actorNameOverride, forSecond } = opts;
  const session = getChannelCombatSession(channelId);
  if (!session || !session.active) {
    return {
      ephemeral: true,
      content: 'No active combat in this channel. Start one with `/combat start`!',
    };
  }
  if (session.phase === 'awaiting_skills' || session.phase === 'setup') {
    return {
      ephemeral: true,
      content: 'Combat hasn\'t started Second 1 yet! Run `/combat go` once everyone has locked their skill.',
    };
  }

  // Strict owner lookup so a player never accidentally ends someone else's turn!
  const isGm = Boolean(session.gmUid && session.gmUid === discordUserId);
  const actor = findMyCombatant(
    session,
    discordUserId,
    char,
    actorNameOverride,
    !isGm && !actorNameOverride
  );
  if (!actor) {
    return {
      ephemeral: true,
      content: 'Your character is not in this combat yet (so you cannot end another player\'s turn). Join with `/corps init` or pass `character:<name>` if you are the GM!',
    };
  }

  const activeActors = getActiveSegmentActors(session);
  const curSeg = session.currentSegment;
  const actorIsActiveNow = actor.nextActionSegment === curSeg;
  const otherActorsOnSeg = activeActors.filter((c) => c.id !== actor.id);

  // If the actor isn't on the current segment and there IS someone else acting right now, block ending someone else's turn!
  if (!actorIsActiveNow && activeActors.length > 0 && !forSecond) {
    return {
      ephemeral: true,
      content: `⏳ It is **Segment ${curSeg}** (**${activeActors.map((a) => a.name).join(', ')}** acts now). Use \`/combat next\` if you meant to force-advance, or wait for your segment (**${actor.nextActionSegment ?? 'Done'}**).`,
    };
  }

  let nextSession: CorpsCombatSession = {
    ...session,
    combatants: sortCorpsCombatants(
      session.combatants.map((c) => {
        if (c.id !== actor.id) return c;
        const nextSeg = forSecond
          ? null
          : c.nextActionSegment === curSeg
            ? curSeg - 2 < 0
              ? null
              : curSeg - 2
            : c.nextActionSegment;
        return {
          ...c,
          nextActionSegment: nextSeg,
          turnShock: false,
          pendingCombo: null,
        };
      })
    ),
    log: [
      makeLogEntry(
        session,
        actor.name,
        forSecond ? `Ended turn for the rest of Second ${session.round}.` : 'Ended turn.'
      ),
      ...(session.log || []),
    ].slice(0, 60),
  };

  let wrappedNewSecond = false;
  let advancedFromSeg: number | null = null;
  // ONLY advance the global segment if NO OTHER combatant is still waiting to act on curSeg!
  const remainingOnCurSeg = getActiveSegmentActors(nextSession).filter((c) => c.id !== actor.id);
  if (otherActorsOnSeg.length === 0 && remainingOnCurSeg.length === 0) {
    advancedFromSeg = curSeg;
    const adv = advanceCorpsSegmentOrRound(nextSession, { jumpToNextActiveSegment: true });
    nextSession = adv.session;
    wrappedNewSecond = adv.wrappedNewSecond;
  }

  saveChannelCombatSession(channelId, nextSession, linkKey, {
    label: `${actor.name}: Ended Turn`,
  });

  const nowActors = getActiveSegmentActors(nextSession);
  const lines: string[] = [];
  if (wrappedNewSecond) {
    lines.push(
      `⏭️ Everyone on **Seg ${advancedFromSeg ?? curSeg}** finished!\n⏱️ **Second ${nextSession.round}** (+1s → Clock **${formatCombatClock(nextSession.elapsedSeconds)}**) · Top Seg **${nextSession.currentSegment}**`
    );
  } else if (advancedFromSeg !== null) {
    lines.push(
      `⏭️ Everyone on **Seg ${advancedFromSeg}** finished → Advancing to **Seg ${nextSession.currentSegment}**.`
    );
  } else if (remainingOnCurSeg.length > 0) {
    lines.push(
      `Still waiting on **${remainingOnCurSeg.map((a) => a.name).join(', ')}** (Seg **${curSeg}**).`
    );
  }
  if (nowActors.length > 0 && (advancedFromSeg !== null || wrappedNewSecond)) {
    lines.push(
      `🎯 **ACTS NOW (Seg ${nextSession.currentSegment}):** ${nowActors.map((a) => `**${a.name}**`).join(', ')}`
    );
  } else if (nowActors.length === 0) {
    lines.push('All combatants are done for this second — run `/combat next` or GM `/combat skip`.');
  }

  return formatCompactActionReply(
    nextSession,
    discordUserId,
    forSecond ? `⏭️ ${actor.name} — Done for Second ${session.round}` : `⏭️ ${actor.name} — Ended Turn`,
    lines,
    wrappedNewSecond ? 0xd97706 : 0x0284c7
  );
}

/**
 * GM-only command: skip a specified number of Segments downward, or skip the entire
 * turn (Second) of every character at once. Separate from a player ending their own turn.
 */
export function executeDiscordCombatSkip(opts: {
  channelId: string;
  discordUserId: string;
  linkKey?: string;
  segments?: number | null;
  entireTurn?: boolean;
}): DiscordCombatReply {
  const { channelId, discordUserId, linkKey, segments, entireTurn } = opts;
  const session = getChannelCombatSession(channelId);
  if (!session || !session.active) {
    return {
      ephemeral: true,
      content: 'No active combat in this channel. Start one with `/combat start`!',
    };
  }
  if (session.phase === 'awaiting_skills' || session.phase === 'setup') {
    return {
      ephemeral: true,
      content: 'Combat hasn\'t started Second 1 yet! Run `/combat go` once everyone has locked their skill.',
    };
  }
  if (session.gmUid && session.gmUid !== discordUserId) {
    return {
      ephemeral: true,
      content: `Only the GM who started combat (<@${session.gmUid}>) can use \`/combat skip\`. Use \`/combat end_turn\` to end only your own character's turn.`,
    };
  }

  const wantsEntireTurn = Boolean(entireTurn);
  const rawSegs = typeof segments === 'number' && Number.isFinite(segments) ? Math.round(segments) : null;
  if (!wantsEntireTurn && (rawSegs === null || rawSegs < 1)) {
    return {
      ephemeral: true,
      content: 'Specify `segments:<1-20>` to skip segments, or `entire_turn:true` to skip the entire turn for every character.',
    };
  }

  if (wantsEntireTurn) {
    const prevRound = session.round;
    const forcedEnd: CorpsCombatSession = {
      ...session,
      currentSegment: 0,
      log: [
        makeLogEntry(session, 'GM', `Skipped entire turn (Second ${prevRound} → Second ${prevRound + 1}).`),
        ...(session.log || []),
      ].slice(0, 60),
    };
    const { session: next, activeActors } = advanceCorpsSegmentOrRound(forcedEnd, {
      jumpToNextActiveSegment: false,
    });
    saveChannelCombatSession(channelId, next, linkKey, {
      label: `GM: Skipped Entire Turn (Sec ${prevRound} → Sec ${next.round})`,
    });
    const lines = [
      `⏩ **GM skipped entire Second ${prevRound}** for all combatants.`,
      `⏱️ **Second ${next.round} begins** (+1s → Clock **${formatCombatClock(next.elapsedSeconds)}**) · Top Seg **${next.currentSegment}**`,
      activeActors.length > 0
        ? `🎯 **ACTS NOW (Seg ${next.currentSegment}):** ${activeActors.map((a) => `**${a.name}**`).join(', ')}`
        : '_No conscious combatants left to act._',
    ];
    return formatCompactActionReply(
      next,
      discordUserId,
      `⏩ GM Skipped Entire Turn → Second ${next.round}`,
      lines,
      0xd97706
    );
  }

  const skipCount = Math.max(1, Math.min(20, rawSegs!));
  const prevSeg = session.currentSegment;
  const targetSeg = prevSeg - skipCount;

  if (targetSeg < 0) {
    const prevRound = session.round;
    const forcedEnd: CorpsCombatSession = {
      ...session,
      currentSegment: 0,
      log: [
        makeLogEntry(session, 'GM', `Skipped ${skipCount} segment(s) past Seg 0 → Second ${prevRound + 1}.`),
        ...(session.log || []),
      ].slice(0, 60),
    };
    const { session: next, activeActors } = advanceCorpsSegmentOrRound(forcedEnd, {
      jumpToNextActiveSegment: false,
    });
    saveChannelCombatSession(channelId, next, linkKey, {
      label: `GM: Skipped ${skipCount} seg → Sec ${next.round}`,
    });
    const lines = [
      `⏩ **GM skipped ${skipCount} segment${skipCount === 1 ? '' : 's'}** (past Seg 0).`,
      `⏱️ **Second ${next.round} begins** (+1s → Clock **${formatCombatClock(next.elapsedSeconds)}**) · Top Seg **${next.currentSegment}**`,
      activeActors.length > 0
        ? `🎯 **ACTS NOW (Seg ${next.currentSegment}):** ${activeActors.map((a) => `**${a.name}**`).join(', ')}`
        : '_No conscious combatants left to act._',
    ];
    return formatCompactActionReply(
      next,
      discordUserId,
      `⏩ GM Skipped ${skipCount} Seg → Second ${next.round}`,
      lines,
      0xd97706
    );
  }

  const skippedNames: string[] = [];
  const nextCombatants = sortCorpsCombatants(
    session.combatants.map((c) => {
      const flushedStatus = c.deferredStatus || c.status;
      const flushedImp = typeof c.deferredImp === 'number' ? c.deferredImp : c.imp;
      const stillConscious = flushedStatus !== 'dead' && flushedStatus !== 'unconscious' && flushedStatus !== 'fled';
      let nextSeg = stillConscious ? c.nextActionSegment : null;
      let nextPendingCombo = c.pendingCombo ?? null;
      if (nextSeg !== null && nextSeg > targetSeg) {
        skippedNames.push(`${c.name} (Seg ${nextSeg})`);
        nextPendingCombo = null;
        // Advance past skipped window in normal 2-segment steps so they aren't stranded above targetSeg
        while (nextSeg !== null && nextSeg > targetSeg) {
          nextSeg = nextSeg - 2 < 0 ? null : nextSeg - 2;
        }
      }
      return {
        ...c,
        status: flushedStatus,
        imp: flushedImp,
        impairmentPenalty: Math.max(c.impairmentPenalty, flushedImp),
        nextActionSegment: nextSeg,
        turnShock: false,
        pendingCombo: nextPendingCombo,
        segmentStartImp: flushedImp,
        segmentStartStatus: flushedStatus,
        deferredStatus: null,
        deferredImp: null,
      };
    })
  );

  const nextSession: CorpsCombatSession = {
    ...session,
    currentSegment: targetSeg,
    combatants: nextCombatants,
    log: [
      makeLogEntry(
        session,
        'GM',
        `Skipped ${skipCount} segment(s) (Seg ${prevSeg} → Seg ${targetSeg})${skippedNames.length > 0 ? ` · Passed: ${skippedNames.join(', ')}` : ''}.`
      ),
      ...(session.log || []),
    ].slice(0, 60),
  };

  saveChannelCombatSession(channelId, nextSession, linkKey, {
    label: `GM: Skipped ${skipCount} seg (${prevSeg} → ${targetSeg})`,
  });

  const nowActors = getActiveSegmentActors(nextSession);
  const lines = [
    `⏩ **GM skipped ${skipCount} segment${skipCount === 1 ? '' : 's'}:** **Seg ${prevSeg} → Seg ${targetSeg}**.`,
    ...(skippedNames.length > 0 ? [`Passed: ${skippedNames.join(', ')}`] : []),
    nowActors.length > 0
      ? `🎯 **ACTS NOW (Seg ${targetSeg}):** ${nowActors.map((a) => `**${a.name}**`).join(', ')}`
      : `_No combatants act on Seg ${targetSeg} — use \`/combat next\` or \`/combat skip\`._`,
  ];
  return formatCompactActionReply(
    nextSession,
    discordUserId,
    `⏩ GM Skipped ${skipCount} Seg → Seg ${targetSeg}`,
    lines,
    0xd97706
  );
}

export function executeDiscordCombatEndPrompt(opts: {
  channelId: string;
  discordUserId: string;
  linkKey?: string;
}): DiscordCombatReply {
  const { channelId, discordUserId, linkKey } = opts;
  const session = getChannelCombatSession(channelId);
  if (!session || !session.active) {
    return {
      ephemeral: true,
      content: 'There is no active combat in this channel to end.',
    };
  }
  pruneInteractiveDrafts();
  const promptId = crypto.randomBytes(5).toString('hex');
  endPrompts.set(promptId, {
    id: promptId,
    channelId,
    ownerDiscordId: discordUserId,
    linkKey,
    createdAt: Date.now(),
    resolved: false,
  });

  return {
    ephemeral: true,
    embeds: [
      {
        title: '⚠️ End Entire Combat Encounter?',
        description:
          `This will close the **entire combat** (**Sec ${session.round} · ${session.combatants.length} combatant${session.combatants.length === 1 ? '' : 's'}**).\n\n` +
          `If you just meant to finish **your turn**, click **Cancel** and use **\`/combat end_turn\`** instead.\n` +
          `*(Even if ended, you can still restore it with \`/combat undo\`.)*`,
        color: 0xdc2626,
      },
    ],
    components: [
      {
        type: 1,
        components: [
          {
            type: 2,
            style: 4, // Danger Red
            custom_id: `corps_cbt_end:confirm:${promptId}`,
            label: '🛑 End Entire Combat',
          },
          {
            type: 2,
            style: 2, // Secondary Grey
            custom_id: `corps_cbt_end:cancel:${promptId}`,
            label: 'Cancel',
          },
        ],
      },
    ],
  };
}

export async function executeDiscordCombatRepinBoard(opts: {
  channelId: string;
  discordUserId: string;
  botToken?: string;
}): Promise<DiscordCombatReply> {
  const { channelId, discordUserId, botToken } = opts;
  const session = getChannelCombatSession(channelId);
  if (!session || !session.active) {
    return {
      ephemeral: true,
      content: 'No active combat in this channel. Start one with `/combat start`!',
    };
  }
  if (!isDiscordSnowflake(channelId)) {
    return formatCombatBoardEmbed(session, discordUserId);
  }
  const res = await postAndPinCombatBoard({
    channelId,
    session,
    viewerDiscordId: discordUserId,
    botToken,
  });
  if (!res.ok) {
    return formatCombatBoardEmbed(
      session,
      discordUserId,
      `⚠️ Couldn't post pinned board (${res.error || 'Discord API error'}) — showing current board here:`
    );
  }
  return {
    ephemeral: true,
    content: res.pinned
      ? '📌 **Fresh Initiative Board posted & pinned** (previous pin removed). It will update live as combat progresses!'
      : `📋 **Fresh Initiative Board posted** *(couldn't pin it: ${res.pinError || 'missing Manage Messages permission'})*. It will still auto-edit live as combat progresses!`,
  };
}

// ── ATTACK & MULTI-ACTION / COMBO PARSING & RESOLUTION ──────────────────────

interface ParsedCombatStep {
  kind:
    | 'attack'
    | 'move'
    | 'ki'
    | 'dodge'
    | 'martial_dodge'
    | 'retreat'
    | 'block'
    | 'called_block'
    | 'parry'
    | 'called_parry'
    | 'hold'
    | 'aim'
    | 'stance'
    | 'end_turn'
    | 'generic';
  raw: string;
  label: string;
  count: number;
  detail?: string;
  /** Per-slot target override (e.g. "Punch @Goblin head") */
  targetQuery?: string | null;
  /** Per-slot called shot location override */
  hitLocation?: string | null;
  /** Per-slot weapon attack modus override (swing/thrust/blunt) */
  attackModus?: WeaponAttackModusId | null;
  /** Per-slot limb override */
  limb?: CorpsLimbChoice | null;
  /** Optional weapon/maneuver init modifier (negative slows step) */
  initMod?: number;
}

export function computeAglApt(aglAttr: number): number {
  return Math.max(0, Math.round((Number(aglAttr) || 6) / 4));
}

/**
 * CORPS v1.0 pp. 43 & 57–58 timing calculator:
 * - Standard single action: delay of 2 segments (`curSeg - 2`).
 * - Single Move action: occurs at AGL Aptitude (`round(AGL / 4)`), or `curSeg - 2` if already at/below it.
 * - Combo (combination maneuver): slowest constituent action's next segment + 1 (including weapon/maneuver Init mods).
 *   Never returns a segment >= curSeg, and returns null if < 0.
 */
export function computeActionNextSegment(
  curSeg: number,
  steps: Array<{ kind: ParsedCombatStep['kind']; initMod?: number }>,
  isCombo: boolean,
  aglAttr: number
): { nextSeg: number | null; slowestSeg: number; slowestIsMove: boolean; aglApt: number } {
  const aglApt = computeAglApt(aglAttr);
  if (curSeg <= 0) {
    return { nextSeg: null, slowestSeg: -2, slowestIsMove: false, aglApt };
  }
  const timedSteps = steps.filter(
    (s) => s.kind !== 'stance' && s.kind !== 'end_turn'
  );
  if (timedSteps.length === 0) {
    return { nextSeg: curSeg, slowestSeg: curSeg, slowestIsMove: false, aglApt };
  }

  if (!isCombo) {
    const st = timedSteps[timedSteps.length - 1];
    if (st.kind === 'move') {
      const target = curSeg > aglApt ? aglApt : curSeg - 2;
      return {
        nextSeg: target < 0 ? null : target,
        slowestSeg: target,
        slowestIsMove: true,
        aglApt,
      };
    }
    if (st.kind === 'hold' || st.kind === 'ki') {
      const target = curSeg - 1;
      return { nextSeg: target < 0 ? null : target, slowestSeg: target, slowestIsMove: false, aglApt };
    }
    if (st.kind === 'aim') {
      return { nextSeg: null, slowestSeg: -1, slowestIsMove: false, aglApt };
    }
    const target = curSeg - 2;
    return { nextSeg: target < 0 ? null : target, slowestSeg: target, slowestIsMove: false, aglApt };
  }

  // CORPS Combination Maneuver (p. 58): slowest constituent action's next segment + 1
  let slowestSeg = Number.POSITIVE_INFINITY;
  let slowestIsMove = false;
  for (const st of timedSteps) {
    let candidate: number;
    let isMove = false;
    const wpnSlow = Math.min(0, Math.round(Number(st.initMod) || 0));
    if (st.kind === 'move') {
      candidate = aglApt;
      isMove = true;
    } else if (st.kind === 'hold' || st.kind === 'ki') {
      candidate = curSeg - 1;
    } else {
      candidate = curSeg - 2 + wpnSlow;
    }
    if (candidate < slowestSeg) {
      slowestSeg = candidate;
      slowestIsMove = isMove;
    }
  }
  if (!Number.isFinite(slowestSeg)) {
    slowestSeg = curSeg - 2;
  }
  const rawComboNext = slowestSeg + 1;
  if (rawComboNext < 0) {
    return { nextSeg: null, slowestSeg, slowestIsMove, aglApt };
  }
  const clamped = Math.min(Math.max(0, curSeg - 1), rawComboNext);
  return { nextSeg: clamped, slowestSeg, slowestIsMove, aglApt };
}

const INLINE_LOC_TOKEN_MAP: Record<string, string> = {
  head: 'head',
  face: 'face',
  eye: 'eye',
  eyes: 'eye',
  throat: 'throat',
  neck: 'throat',
  torso: 'torso',
  chest: 'torso',
  spine: 'spine',
  abdomen: 'abdomen',
  gut: 'abdomen',
  groin: 'groin',
  rarm: 'rArm',
  'r.arm': 'rArm',
  larm: 'lArm',
  'l.arm': 'lArm',
  rleg: 'rLeg',
  'r.leg': 'rLeg',
  lleg: 'lLeg',
  'l.leg': 'lLeg',
  arm: 'rArm',
  leg: 'rLeg',
};

function extractInlineStepDecorators(rawPart: string): {
  clean: string;
  targetQuery: string | null;
  hitLocation: string | null;
  attackModus: WeaponAttackModusId | null;
  limb: CorpsLimbChoice | null;
} {
  let working = rawPart.trim();
  let targetQuery: string | null = null;
  let hitLocation: string | null = null;
  let attackModus: WeaponAttackModusId | null = null;
  let limb: CorpsLimbChoice | null = null;

  // Extract inline @Target or @"Multi Word Target"
  const atQuoted = /@"([^"]+)"/.exec(working);
  if (atQuoted) {
    targetQuery = atQuoted[1].trim();
    working = working.replace(atQuoted[0], ' ').replace(/\s+/g, ' ').trim();
  } else {
    const atSimple = /@([A-Za-z0-9_.-]+)/.exec(working);
    if (atSimple) {
      targetQuery = atSimple[1].trim();
      working = working.replace(atSimple[0], ' ').replace(/\s+/g, ' ').trim();
    }
  }

  // Extract parenthetical limb tag: (R), (L), (2H), (rArm), (lArm), (rLeg), (lLeg)
  const limbParen = /\((r|l|2h|rarm|larm|rleg|lleg|right|left|both)\)/i.exec(working);
  if (limbParen) {
    const tok = limbParen[1].toLowerCase();
    if (tok === 'r' || tok === 'right' || tok === 'rarm') limb = 'rArm';
    else if (tok === 'l' || tok === 'left' || tok === 'larm') limb = 'lArm';
    else if (tok === '2h' || tok === 'both') limb = 'both_arms';
    else if (tok === 'rleg') limb = 'rLeg';
    else if (tok === 'lleg') limb = 'lLeg';
    working = working.replace(limbParen[0], ' ').replace(/\s+/g, ' ').trim();
  }

  // Extract leading modus: Swing / Thrust / Blunt
  const modusLead = /^(swing|cut|slash|thrust|stab|puncture|pierce|blunt|pommel|bash)\s+(.+)$/i.exec(working);
  if (modusLead) {
    const mTok = modusLead[1].toLowerCase();
    attackModus =
      mTok === 'thrust' || mTok === 'stab' || mTok === 'puncture' || mTok === 'pierce'
        ? 'thrust'
        : mTok === 'blunt' || mTok === 'pommel' || mTok === 'bash'
          ? 'blunt'
          : 'swing';
    working = modusLead[2].trim();
  }

  // Extract trailing hit location token if there is at least 1 word before it
  const words = working.split(/\s+/);
  if (words.length >= 2) {
    const lastTok = words[words.length - 1].toLowerCase().replace(/[()]/g, '');
    if (INLINE_LOC_TOKEN_MAP[lastTok] && !/^called$/i.test(words[0])) {
      hitLocation = INLINE_LOC_TOKEN_MAP[lastTok];
      working = words.slice(0, -1).join(' ').trim();
    }
  }

  return { clean: working, targetQuery, hitLocation, attackModus, limb };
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
    // Gracefully strip leading "combo <action>" if typed even on /combat combo
    let working = part;
    if (/^(?:combo|combination)\s+/.test(lower)) {
      combination = true;
      working = part.replace(/^(?:combo|combination)\s+/i, '').trim();
    }

    const deco = extractInlineStepDecorators(working);
    working = deco.clean;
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
      const rawLoc = (cbMatch[1] || deco.hitLocation || 'torso').trim();
      const normLoc = INLINE_LOC_TOKEN_MAP[rawLoc.toLowerCase()] || rawLoc;
      steps.push({
        kind: 'called_block',
        raw: working,
        label: `Called Block (${normLoc})`,
        count: 1,
        detail: normLoc,
        limb: deco.limb,
      });
      continue;
    }

    // Called Parry <Location>
    const cpMatch = /^called\s*parry(?:\s+(.+))?$/i.exec(working);
    if (cpMatch) {
      const rawLoc = (cpMatch[1] || deco.hitLocation || 'torso').trim();
      const normLoc = INLINE_LOC_TOKEN_MAP[rawLoc.toLowerCase()] || rawLoc;
      steps.push({
        kind: 'called_parry',
        raw: working,
        label: `Called Parry (${normLoc})`,
        count: 1,
        detail: normLoc,
        limb: deco.limb,
      });
      continue;
    }

    // Block x2 / Parry x2 support for Combination Blocks
    const defMultMatch = /^(block|parry)\s*[x×*]\s*(\d+)$/i.exec(working);
    if (defMultMatch) {
      const defKind = defMultMatch[1].toLowerCase() === 'parry' ? 'parry' : 'block';
      const repeat = Math.max(1, Math.min(2, parseInt(defMultMatch[2], 10)));
      for (let i = 0; i < repeat; i++) {
        steps.push({
          kind: defKind,
          raw: defMultMatch[1],
          label: defKind === 'parry' ? 'Parry' : 'Block',
          count: 1,
          limb: deco.limb,
        });
      }
      continue;
    }

    if (/^martial\s*dodge(?:\s+(\d+))?$/i.test(wLower)) {
      const m = /^martial\s*dodge(?:\s+(\d+))?$/i.exec(wLower);
      steps.push({
        kind: 'martial_dodge',
        raw: working,
        label: m?.[1] ? `Martial Dodge (${m[1]})` : 'Martial Dodge',
        count: 1,
        detail: m?.[1] || undefined,
      });
      continue;
    }
    if (/^dodge(?:\s+(\d+))?$/i.test(wLower)) {
      const m = /^dodge(?:\s+(\d+))?$/i.exec(wLower);
      steps.push({
        kind: 'dodge',
        raw: working,
        label: m?.[1] ? `Dodge (${m[1]})` : 'Dodge',
        count: 1,
        detail: m?.[1] || undefined,
      });
      continue;
    }
    if (/^retreat$/i.test(wLower)) {
      steps.push({ kind: 'retreat', raw: working, label: 'Retreat', count: 1 });
      continue;
    }
    if (/^block(?:\s+(.+))?$/i.test(wLower)) {
      const m = /^block(?:\s+(.+))?$/i.exec(working);
      steps.push({
        kind: 'block',
        raw: working,
        label: m?.[1] ? `Block (${m[1].trim()})` : 'Block',
        count: 1,
        detail: m?.[1]?.trim() || undefined,
        limb: deco.limb,
      });
      continue;
    }
    if (/^parry(?:\s+(.+))?$/i.test(wLower)) {
      const m = /^parry(?:\s+(.+))?$/i.exec(working);
      steps.push({
        kind: 'parry',
        raw: working,
        label: m?.[1] ? `Parry (${m[1].trim()})` : 'Parry',
        count: 1,
        detail: m?.[1]?.trim() || undefined,
        limb: deco.limb,
      });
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
    if (/^(?:move|advance|lunge|step|walk|sprint|dash|close|approach)(?:\s+.*)?$/i.test(wLower) || /^run\s+\S+/i.test(wLower)) {
      steps.push({ kind: 'move', raw: working, label: working.replace(/^./, (ch) => ch.toUpperCase()), count: 1 });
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
        steps.push({
          kind: 'attack',
          raw: baseAct,
          label: baseAct,
          count: 1,
          targetQuery: deco.targetQuery,
          hitLocation: deco.hitLocation,
          attackModus: deco.attackModus,
          limb: deco.limb,
        });
      }
      continue;
    }

    // Default: treat as an attack (Punch, Kick, Knife, Beretta, Shoot, Strike, etc.)
    steps.push({
      kind: 'attack',
      raw: working,
      label: working,
      count: 1,
      targetQuery: deco.targetQuery,
      hitLocation: deco.hitLocation,
      attackModus: deco.attackModus,
      limb: deco.limb,
    });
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
  /** CORPS v1.0 p. 54 Attack Difficulty modifier (e.g. Kick +1, Punch +0) */
  attackDiffMod?: number;
  /** Optional damage/mode note (e.g. "MA +6" or "Sport −2 Real Fight") */
  modeNote?: string;
  usesKi: boolean;
  isUnarmed: boolean;
  limbCategory: CorpsActionLimbCategory;
  weaponInitMod: number;
  weaponSkillMod: number;
  isThrusting: boolean;
  apVsSoftArmor: boolean;
  twoHandedCapable: boolean;
  isUntrainedAptitude: boolean;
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

function findSkillFromCharOrCombatant(
  attackerChar: SyncedDiscordCharacter | null,
  attacker: CorpsCombatantState,
  query: string | null | undefined
): { name: string; level: number; isUntrainedAptitude: boolean } | null {
  const q = String(query || '').trim();
  if (!q) return null;
  if (/^\d+$/.test(q)) {
    return {
      name: `Custom (${q})`,
      level: Math.max(0, Math.min(30, parseInt(q, 10))),
      isUntrainedAptitude: false,
    };
  }
  if (attackerChar) {
    const m = findMatchingSkill(attackerChar, q);
    if (m) {
      return {
        name: m.name,
        level: m.level,
        isUntrainedAptitude: /\(apt(?:itude)?\)|\buntrained\b/i.test(m.name),
      };
    }
  }
  const lower = q.toLowerCase();
  const avail = attacker.availableSkills || [];
  const exact = avail.find((s) => s.name.toLowerCase() === lower);
  if (exact) {
    return {
      name: exact.name,
      level: exact.level,
      isUntrainedAptitude: Boolean(exact.isUntrainedAptitude),
    };
  }
  const partial = avail.find((s) => s.name.toLowerCase().includes(lower));
  if (partial) {
    return {
      name: partial.name,
      level: partial.level,
      isUntrainedAptitude: Boolean(partial.isUntrainedAptitude),
    };
  }
  return null;
}

function deriveAttackProfile(
  actionText: string,
  attacker: CorpsCombatantState,
  attackerChar: SyncedDiscordCharacter | null,
  kiBonus: number,
  fightMode: 'real' | 'competitive' = 'real',
  extraOpts?: {
    skillOverride?: string | null;
    attackModus?: WeaponAttackModusId | null;
  }
): DerivedAttackProfile {
  const lower = actionText.trim().toLowerCase();
  const vitals = attackerChar ? extractCharVitals(attackerChar) : null;
  const baseStr = vitals?.str ?? attacker.strAttr ?? 5;
  const effStr = baseStr + kiBonus;
  const explicitSkill = findSkillFromCharOrCombatant(
    attackerChar,
    attacker,
    extraOpts?.skillOverride
  );
  const requestedModus = extraOpts?.attackModus || null;

  const isKick = /\bkick|\bknee\b/.test(lower);
  const isBite = /\bbite\b|\bchomp\b|\bfang|\bjaw\b/.test(lower);
  const isSlam = /\bslam\b|\btackle\b|\bbody\s*check|\bcharge\b/.test(lower);
  const isPunch =
    /\bpunch\b|\bfist\b|\bjab\b|\bhook\b|\buppercut\b|\belbow\b|\bunarmed\b|\bbrawl\b|\bstrike\b|\bslap\b/.test(
      lower
    );

  // Helper to resolve weapon item using parseWeaponAttackModes (Swing/Thrust/Blunt + weaponSkillMod + 2H)
  const buildWeaponProfile = (
    matchedItem: ParsedEquipItem,
    labelText: string
  ): DerivedAttackProfile => {
    const meleeBaseDamage = Math.max(1, Math.round(effStr / 4));
    const modes = parseWeaponAttackModes(
      {
        ...matchedItem,
        name: String(matchedItem.name || labelText || 'Weapon'),
        av: Number(matchedItem.av ?? matchedItem.weaponAv ?? 0),
      },
      meleeBaseDamage,
      0
    );
    const chosenMode =
      (requestedModus ? modes.find((m) => m.id === requestedModus) : undefined) || modes[0];
    const isKnife = /\bknife\b|\bdagger\b|\bstiletto\b|\bshiv\b/.test(
      String(matchedItem.name || '').toLowerCase()
    );
    const isRanged =
      /\b(pistol|revolver|rifle|carbine|shotgun|smg|gun|bow|crossbow|glock|beretta|ak|m16|ar-15|sniper|firearm|laser|blaster)\b/i.test(
        `${matchedItem.name || ''} ${matchedItem.sourceCategory || ''}`
      ) || Boolean(matchedItem.ammo?.enabled);
    const isMelee = !isRanged;
    const autoSkill =
      explicitSkill ||
      (attackerChar ? findMatchingSkill(attackerChar, String(matchedItem.name || '')) : null);
    const skillName = autoSkill?.name || attacker.openingSkillName || 'Weapon';
    const rawSkillLevel = autoSkill?.level ?? attacker.openingSkillLevel;
    const isUntrainedAptitude =
      (autoSkill && 'isUntrainedAptitude' in autoSkill && Boolean(autoSkill.isUntrainedAptitude)) ||
      Boolean(attacker.isUntrainedAptitude);
    const weaponSkillMod = chosenMode?.skillMod ?? (Number(matchedItem.meleeSkillMod) || 0);
    const effSkillLevel = Math.max(0, rawSkillLevel + weaponSkillMod);

    const dmgType: 'LT' | 'NL' | 'Comb' =
      chosenMode?.dmgClass === 'N' ? 'NL' : chosenMode?.dmgClass === 'C' ? 'Comb' : 'LT';
    const special: 'normal' | 'ap' | 'hp' = /\bAP\b/i.test(String(matchedItem.dvSummary || ''))
      ? 'ap'
      : /\bHP\b/i.test(String(matchedItem.dvSummary || ''))
        ? 'hp'
        : 'normal';
    const notes: string[] = [];
    if (chosenMode && chosenMode.id !== 'default') notes.push(chosenMode.label);
    if (chosenMode?.isThrusting) notes.push('Thrust −1 Imp');
    if (weaponSkillMod !== 0) notes.push(`Wpn Sk ${weaponSkillMod > 0 ? `+${weaponSkillMod}` : weaponSkillMod}`);

    const limbCategory: CorpsActionLimbCategory = isRanged
      ? chosenMode?.twoHandedCapable
        ? 'ranged_2h'
        : 'ranged_1h'
      : chosenMode?.twoHandedCapable
        ? 'weapon_2h'
        : 'punch_melee_1h';

    return {
      label: labelText,
      skillName,
      skillLevel: effSkillLevel,
      dv: chosenMode?.dv ?? parseDvSummaryFormula(String(matchedItem.dvSummary || ''), effStr).dv,
      dmgType,
      special,
      defaultHitMod: isKnife ? -1 : 0,
      modeNote: notes.length > 0 ? notes.join(' · ') : undefined,
      usesKi: isMelee && kiBonus > 0,
      isUnarmed: false,
      limbCategory,
      weaponInitMod: chosenMode?.initMod ?? (Number(matchedItem.initMod) || 0),
      weaponSkillMod,
      isThrusting: Boolean(chosenMode?.isThrusting),
      apVsSoftArmor: Boolean(chosenMode?.apVsSoftArmor),
      twoHandedCapable: Boolean(chosenMode?.twoHandedCapable),
      isUntrainedAptitude,
    };
  };

  // 1) Try matching drawn or carried equipment on character sheet (unless explicitly Punch/Kick/Bite/Slam)
  if (!isPunch && !isKick && !isBite && !isSlam && vitals && vitals.equipItems.length > 0) {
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
      return buildWeaponProfile(matchedItem, String(matchedItem.name));
    }
  }

  // Helper: compute Martial Arts damage bonus (ONLY Martial Arts + its secondary/tertiary specializations;
  // Unarmed Combat/Brawling adds 0!) and apply -2 penalty when a Competitive/Sport skill is used in a Real Fight (p. 7).
  const resolveUnarmedStrike = (opts: {
    label: string;
    maLabel: string;
    rawMaSkill: number;
    maCompetitive: boolean;
    divisor: number;
    strBonus: number;
    dmgType: 'NL' | 'Comb';
    defaultHitMod: number;
    attackDiffMod: number;
    limbCategory: CorpsActionLimbCategory;
    initMod?: number;
  }): DerivedAttackProfile => {
    const rawUnarmedHit = vitals ? vitals.unarmedSkill : 0;
    const isUsingOpeningComp = /\b(competitive|competition|sport|tournament|sparring|olympic|point\s*spar|kata)\b/i.test(
      explicitSkill?.name || attacker.openingSkillName || ''
    );
    const usingExplicitMa = explicitSkill ? /\bmartial\b/i.test(explicitSkill.name) : false;
    const effRawMa = explicitSkill
      ? usingExplicitMa
        ? explicitSkill.level
        : 0
      : opts.rawMaSkill;
    const skillCompetitive =
      effRawMa > 0
        ? explicitSkill
          ? isUsingOpeningComp
          : opts.maCompetitive
        : Boolean(vitals?.unarmedCompetitive) || isUsingOpeningComp;

    const baseHitSkill = explicitSkill
      ? explicitSkill.level
      : Math.max(opts.rawMaSkill, rawUnarmedHit, attacker.openingSkillLevel);
    const compPenalty = skillCompetitive && fightMode === 'real' ? 2 : 0;
    const effHitSkill = Math.max(0, baseHitSkill - compPenalty);

    const effMaDmgBonus =
      effRawMa > 0
        ? Math.max(0, effRawMa - (skillCompetitive && fightMode === 'real' ? 2 : 0))
        : 0;

    const totalStr = effStr + effMaDmgBonus + opts.strBonus;
    const dv = Math.max(1, Math.round(totalStr / opts.divisor));

    const noteParts: string[] = [];
    if (effMaDmgBonus > 0) {
      noteParts.push(
        skillCompetitive && fightMode === 'real'
          ? `Sport MA ${effRawMa}−2=${effMaDmgBonus}`
          : `MA +${effMaDmgBonus}`
      );
    } else if (compPenalty > 0) {
      noteParts.push('Sport −2');
    }
    if (skillCompetitive) {
      noteParts.push(fightMode === 'competitive' ? 'Comp Fight' : 'Real Fight');
    }

    return {
      label: opts.label,
      skillName: explicitSkill?.name || (effRawMa > 0 ? opts.maLabel : attacker.openingSkillName || 'Unarmed'),
      skillLevel: effHitSkill,
      dv,
      dmgType: opts.dmgType,
      special: 'normal',
      defaultHitMod: opts.defaultHitMod,
      attackDiffMod: opts.attackDiffMod,
      modeNote: noteParts.length > 0 ? noteParts.join(' · ') : undefined,
      usesKi: kiBonus > 0,
      isUnarmed: true,
      limbCategory: opts.limbCategory,
      weaponInitMod: opts.initMod ?? 0,
      weaponSkillMod: 0,
      isThrusting: false,
      apVsSoftArmor: false,
      twoHandedCapable: false,
      isUntrainedAptitude: Boolean(explicitSkill?.isUntrainedAptitude ?? attacker.isUntrainedAptitude),
    };
  };

  // 2) Slam ((STR + 2) / 2 Comb — does NOT add Martial Arts to damage)
  if (isSlam) {
    return resolveUnarmedStrike({
      label: actionText.trim() || 'Slam',
      maLabel: 'Unarmed (Slam)',
      rawMaSkill: 0,
      maCompetitive: false,
      divisor: 2,
      strBonus: 2,
      dmgType: 'Comb',
      defaultHitMod: 0,
      attackDiffMod: 0,
      limbCategory: 'general',
    });
  }

  // 3) Bite (STR / 5 Comb — does NOT add Martial Arts to damage)
  if (isBite) {
    return resolveUnarmedStrike({
      label: actionText.trim() || 'Bite',
      maLabel: 'Unarmed (Bite)',
      rawMaSkill: 0,
      maCompetitive: false,
      divisor: 5,
      strBonus: 0,
      dmgType: 'Comb',
      defaultHitMod: 0,
      attackDiffMod: 0,
      limbCategory: 'head_awr',
    });
  }

  // 4) Kick ((STR + MA) / 3 NL, +1 Attack Diff, +1 Hit Loc mod, -1 Init)
  if (isKick) {
    return resolveUnarmedStrike({
      label: actionText.trim() || 'Kick',
      maLabel: 'Martial Arts (Kick)',
      rawMaSkill: vitals?.martialKickSkill ?? 0,
      maCompetitive: vitals?.martialKickCompetitive ?? false,
      divisor: 3,
      strBonus: 0,
      dmgType: 'NL',
      defaultHitMod: 1,
      attackDiffMod: 1,
      limbCategory: 'kick_leg',
      initMod: -1,
    });
  }

  // 5) Punch ((STR + MA) / 4 NL, +0 Attack Diff, -1 Hit Loc mod)
  if (isPunch) {
    return resolveUnarmedStrike({
      label: actionText.trim() || 'Punch',
      maLabel: 'Martial Arts (Punch)',
      rawMaSkill: vitals?.martialPunchSkill ?? 0,
      maCompetitive: vitals?.martialPunchCompetitive ?? false,
      divisor: 4,
      strBonus: 0,
      dmgType: 'NL',
      defaultHitMod: -1,
      attackDiffMod: 0,
      limbCategory: 'punch_melee_1h',
    });
  }

  // 6) Fallback custom weapon/attack (inline DV like "Shoot 10 LT" or first drawn weapon)
  const inlineDv = /\b(\d+)\s*(LT|NL|COMB)\b/i.exec(actionText);
  if (inlineDv) {
    const parsedDv = parseDvSummaryFormula(actionText, effStr);
    const isThrust = requestedModus === 'thrust' || /\bthrust|\bstab|\bpunctur/i.test(lower);
    return {
      label: actionText.trim(),
      skillName: explicitSkill?.name || attacker.openingSkillName || 'Attack',
      skillLevel: explicitSkill?.level ?? attacker.openingSkillLevel,
      dv: parsedDv.dv,
      dmgType: parsedDv.dmgType,
      special: parsedDv.special,
      defaultHitMod: /\bknife\b|\bdagger\b/.test(lower) ? -1 : 0,
      modeNote: isThrust ? 'Thrust −1 Imp' : undefined,
      usesKi: kiBonus > 0,
      isUnarmed: false,
      limbCategory: /\brifle|\bshotgun|\bspear|\b2h|\bpole|\bstaff/.test(lower) ? 'weapon_2h' : 'punch_melee_1h',
      weaponInitMod: attacker.weaponInitMod || 0,
      weaponSkillMod: 0,
      isThrusting: isThrust,
      apVsSoftArmor: isThrust,
      twoHandedCapable: /\brifle|\bshotgun|\bspear|\b2h|\bpole|\bstaff/.test(lower),
      isUntrainedAptitude: Boolean(explicitSkill?.isUntrainedAptitude ?? attacker.isUntrainedAptitude),
    };
  }

  const firstDrawn = vitals?.equipItems.find(
    (it) => (it.readiness === 'drawn' || (!it.readiness && it.equipped)) && it.dvSummary
  );
  if (firstDrawn) {
    return buildWeaponProfile(firstDrawn, `${actionText.trim()} (${firstDrawn.name})`);
  }

  return {
    label: actionText.trim() || 'Attack',
    skillName: explicitSkill?.name || attacker.openingSkillName || 'Attack',
    skillLevel: explicitSkill?.level ?? attacker.openingSkillLevel,
    dv: Math.max(1, Math.round(effStr / 4)),
    dmgType: 'NL',
    special: 'normal',
    defaultHitMod: /\bknife\b|\bdagger\b/.test(lower) ? -1 : 0,
    usesKi: kiBonus > 0,
    isUnarmed: !/\bknife|\bsword|\bgun|\bshoot|\bclub|\baxe|\bbat/.test(lower),
    limbCategory: 'punch_melee_1h',
    weaponInitMod: attacker.weaponInitMod || 0,
    weaponSkillMod: 0,
    isThrusting: requestedModus === 'thrust',
    apVsSoftArmor: requestedModus === 'thrust',
    twoHandedCapable: false,
    isUntrainedAptitude: Boolean(explicitSkill?.isUntrainedAptitude ?? attacker.isUntrainedAptitude),
  };
}

function findOtherFasterActor(
  session: CorpsCombatSession,
  actorId: string,
  fromSeg: number,
  toSeg: number
): CorpsCombatantState | null {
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

function mapLocKeyToLocImpKey(locKey: string): CorpsLocImpKey {
  const lk = String(locKey || 'torso').toLowerCase().replace(/[\s_.-]+/g, '');
  if (lk === 'head' || lk === 'face' || lk === 'eye' || lk === 'eyes' || lk === 'throat' || lk === 'neck') return 'head';
  if (lk === 'rarm' || lk === 'rightarm') return 'rArm';
  if (lk === 'larm' || lk === 'leftarm') return 'lArm';
  if (lk === 'rleg' || lk === 'rightleg') return 'rLeg';
  if (lk === 'lleg' || lk === 'leftleg') return 'lLeg';
  if (lk === 'abdomen' || lk === 'groin' || lk === 'gut') return 'abdomen';
  if (lk === 'wholebody') return 'wholeBody';
  return 'torso';
}

function mergeCombatantLocImp(
  existing: Partial<Record<CorpsLocImpKey, CorpsLocImpEntry>> | undefined,
  locKey: string,
  addedImp: number
): Partial<Record<CorpsLocImpKey, CorpsLocImpEntry>> {
  const out: Partial<Record<CorpsLocImpKey, CorpsLocImpEntry>> = { ...(existing || {}) };
  if (addedImp <= 0) return out;
  const bucketKey = mapLocKeyToLocImpKey(locKey);
  const prev = normalizeLocImpEntry(out[bucketKey]);
  const acc = accumulateCorpsSeverity(prev.highest, prev.count, addedImp, 10);
  out[bucketKey] = { highest: acc.highest, count: acc.count, total: acc.total };
  return out;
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
  extraDamage?: { amount: number; type: 'non_lethal' | 'lethal' },
  isGraze?: boolean,
  isHalfHit?: boolean,
  isThrusting?: boolean
): {
  nextNl: number;
  nextLt: number;
  hitImp: number;
  newWorstImp: number;
  nextLocImp: Partial<Record<CorpsLocImpKey, CorpsLocImpEntry>>;
  shockHighest: number;
  shockCount: number;
  shockTotal: number;
  shockDelta: number;
  stunned: boolean;
  ko: boolean;
  summaryLine: string;
} {
  const rawSoak = Math.max(0, target.armorSoak ?? 0);
  const rawBt = Math.max(0, target.armorBt ?? 0);
  const effSoak = special === 'ap' ? Math.floor(rawSoak / 2) : special === 'hp' ? Math.ceil(rawSoak * 1.5) : rawSoak;
  const effBt = special === 'ap' ? Math.floor(rawBt / 2) : special === 'hp' ? Math.ceil(rawBt * 1.5) : rawBt;

  const rawAfterSoak = Math.max(0, dv - effSoak);
  // CORPS v1.0 p. 40: Graze = 1 pt if armor penetrated; Half Hit = ceil(penDV / 2) AFTER armor soak
  const afterSoak = isGraze
    ? rawAfterSoak > 0
      ? 1
      : 0
    : isHalfHit
      ? rawAfterSoak > 0
        ? Math.ceil(rawAfterSoak / 2)
        : 0
      : rawAfterSoak;
  const extraReq = isGraze ? 0 : Math.max(0, extraDamage?.amount ?? 0);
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

  const painCap = Math.max(0, target.painTolerance ?? 0);
  const painIgnored = Math.min(nl, painCap);
  nl = Math.max(0, nl - painIgnored);

  const lk = locKey.toLowerCase();
  const isHeadOrFace = lk === 'head' || lk === 'face' || lk === 'eye' || lk === 'eyes' || lk === 'throat' || lk === 'neck';
  const isLimb = lk === 'rarm' || lk === 'larm' || lk === 'rleg' || lk === 'lleg';
  const locImpMod = isHeadOrFace ? -1 : isLimb ? 1 : 0;
  const maxImpCap = isHeadOrFace ? 10 : 5;
  const atkImpMod = (special === 'ap' ? -2 : special === 'hp' ? 1 : 0) + (isThrusting ? -1 : 0);
  const ltImp = lt > 0 ? Math.max(1, Math.min(maxImpCap, lt + locImpMod + atkImpMod)) : 0;
  const nlLastingImp = nl > 0 ? Math.min(maxImpCap, Math.ceil(nl / 10)) : 0;
  const nlTurnShock = nl > 0 ? Math.max(0, Math.min(maxImpCap, nl + locImpMod)) : 0;
  const hitImp = Math.min(maxImpCap, ltImp + nlLastingImp);
  const nextNl = target.nl + nl;
  const nextLt = target.lt + lt;
  const nextLocImp = mergeCombatantLocImp(target.locImp, locKey, hitImp);
  const newWorstImp = Math.min(
    10,
    Math.max(
      target.imp,
      ...Object.values(nextLocImp).map((e) => normalizeLocImpEntry(e).total)
    )
  );

  // Accumulate turn shock via highest + (count - 1)
  const shockAcc =
    nlTurnShock > 0
      ? accumulateCorpsSeverity(
          target.turnShockHighest ?? target.turnShockValue ?? 0,
          target.turnShockHitCount ?? ((target.turnShockValue ?? 0) > 0 ? 1 : 0),
          nlTurnShock,
          10
        )
      : {
          highest: target.turnShockHighest ?? target.turnShockValue ?? 0,
          count: target.turnShockHitCount ?? ((target.turnShockValue ?? 0) > 0 ? 1 : 0),
          total: target.turnShockValue ?? 0,
          delta: 0,
        };

  // Stun / Shock / KO WIL check (CORPS v1.0 p. 50 canonical formula)
  let stunned = false;
  let ko = false;
  let stunNote = '';
  const maxDmg = Math.max(lt, nl);
  if (maxDmg > 0) {
    const baseStun = computeCorpsStunDifficulty(maxDmg, lk);
    const koAtkMod = lt >= nl && lt > 0 ? (special === 'ap' ? -1 : special === 'hp' ? 1 : 0) : 0;
    const stunDiff =
      koAtkMod !== 0
        ? Math.min(baseStun.cap || 10, 2 * Math.max(0, maxDmg + baseStun.locMod + koAtkMod))
        : baseStun.difficulty;
    const wil = Math.max(1, target.wilAttr ?? 5);
    if (stunDiff <= 0 || stunDiff <= wil) {
      stunNote = stunDiff > 0 ? ` · ✅ **No stun** (WIL ${wil} ≥ Diff ${stunDiff})` : '';
    } else {
      const stunRes = resolveStunCheckRoll({
        effWil: wil,
        baseWil: wil,
        stunWilMod: 0,
        stunWilModSource: null,
        stunDiff,
      });
      if (stunRes.koDurationLabel) {
        ko = true;
        stunNote = ` · 💫 **KO (${stunRes.koDurationLabel})**`;
      } else if (stunRes.stunPenalty > 0) {
        stunned = true;
        stunNote = ` · ⚡ **Stunned (−${stunRes.stunPenalty})**`;
      } else {
        stunNote = ` · ✅ **No stun** (passed Diff ${stunDiff})`;
      }
    }
  }

  const shockNote =
    nlTurnShock > 0
      ? ` · ⚡ Shock +${shockAcc.delta} → Total ${shockAcc.total}`
      : '';
  const painTxt = painIgnored > 0 ? ` · 🛡️ Pain Tol −${painIgnored} NL` : '';
  const extraTxt = extraApplied > 0 ? ` (+${extraApplied} ${extraDamage?.type === 'lethal' ? 'LT' : 'NL'} extra)` : '';
  const summaryLine =
    afterSoak === 0
      ? `**${locLabel}** — Stopped by armor (Soak ${effSoak}).`
      : `**${locLabel}** → **${lt} LT / ${nl} NL**${extraTxt}${painTxt} (Imp **-${newWorstImp}**)${shockNote}${stunNote}`;

  return {
    nextNl,
    nextLt,
    hitImp,
    newWorstImp,
    nextLocImp,
    shockHighest: shockAcc.highest,
    shockCount: shockAcc.count,
    shockTotal: shockAcc.total,
    shockDelta: shockAcc.delta,
    stunned,
    ko,
    summaryLine,
  };
}

const POPUP_HIT_LOC_OPTIONS = [
  { label: '🎲 Roll Randomly (1d10)', value: 'random', description: 'Standard CORPS hit location roll (uses weapon/custom mod)' },
  { label: 'Torso (+1 Diff)', value: 'torso', description: 'Called Shot: Chest / Torso' },
  { label: 'Abdomen (+1 Diff)', value: 'abdomen', description: 'Called Shot: Abdomen / Gut' },
  { label: 'Head (+2 Diff)', value: 'head', description: 'Called Shot: Head (−1 Imp / +1 EF)' },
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
      const unusedCnt = (c.activeDefenses || []).filter((d) => !d.used).length;
      return {
        label: c.name.slice(0, 100),
        value: c.id,
        description: `Def ${defs.modifiedDef}${unusedCnt > 0 ? ` (${unusedCnt} blk/parry)` : c.weaponDefense !== 'none' ? ` (${c.weaponDefense.replace('_', ' ')})` : ''} · Imp ${c.imp}`,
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
  const extraLines: string[] = [];
  if (draft.skillOverride) extraLines.push(`**Skill:** ${draft.skillOverride}`);
  if (draft.attackModus) extraLines.push(`**Modus:** ${draft.attackModus.toUpperCase()}`);
  if (draft.limbChoice) extraLines.push(`**Limb:** ${draft.limbChoice}`);

  return {
    ephemeral: true,
    updateMessage,
    embeds: [
      {
        title: `⚔️ Attack Setup — ${attacker?.name || 'Attacker'}`,
        description: [
          `**Sequence:** \`${draft.rawActions}\`${draft.combination ? ' *(CORPS Combo: +1 Diff/action, simultaneous)*' : ''}${draft.endTurn ? ' · *Ends turn*' : ''}`,
          `**Target:** **${draft.targetName}**`,
          `**Hit Location:** ${locDisplay}`,
          `**Extra Damage:** ${extDisplay}${miscDisplay}`,
          ...(extraLines.length > 0 ? [extraLines.join(' · ')] : []),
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
function buildActiveDefenseEntryForActor(opts: {
  actor: CorpsCombatantState;
  char: SyncedDiscordCharacter | null;
  kind: 'block' | 'called_block' | 'parry' | 'called_parry';
  weaponQuery?: string | null;
  calledLocation?: string | null;
  limb?: CorpsLimbChoice | null;
  comboPenalty?: boolean;
  carryOver?: boolean;
}): CorpsActiveDefenseEntry {
  const { actor, char, kind, weaponQuery, calledLocation, comboPenalty, carryOver } = opts;
  const vitals = char ? extractCharVitals(char) : null;
  const q = String(weaponQuery || '').trim().toLowerCase();
  const drawnEquip = (vitals?.equipItems || []).filter(
    (it) => it.readiness === 'drawn' || (!it.readiness && it.equipped)
  );
  const matchedEquip = q
    ? (vitals?.equipItems || []).find((it) => String(it.name || '').toLowerCase().includes(q))
    : drawnEquip.find((it) => it.isShield) || drawnEquip.find((it) => it.dvSummary);

  const isParry = kind === 'parry' || kind === 'called_parry';
  const isShield = Boolean(
    matchedEquip &&
      (matchedEquip.isShield || /\bshield\b|\bbuckler\b/i.test(String(matchedEquip.name || '')))
  );
  const hasWeapon = Boolean(matchedEquip && (matchedEquip.dvSummary || isShield));
  const isWeaponOrShield = isShield || (hasWeapon && (isParry || Boolean(q)));
  const entryKind: CorpsActiveDefenseEntry['kind'] =
    kind === 'called_block'
      ? 'called_block'
      : kind === 'called_parry'
        ? 'called_parry'
        : isParry
          ? 'parry'
          : 'block';

  const rawLimb = opts.limb ?? (actor.handedness === 'left' ? 'lArm' : 'rArm');
  const defaultLimb: 'rArm' | 'lArm' | 'both_arms' =
    rawLimb === 'lArm' || rawLimb === 'both_arms' ? rawLimb : 'rArm';
  const offHandRes = computeOffHandPenalty(
    'block',
    isOffHandLimb(defaultLimb, actor.handedness),
    actor.ambidexterityOffset ?? 0
  );

  let weaponDv = 0;
  let weaponDmgClass: 'L' | 'C' | 'N' = 'L';
  let weaponInitMod = Number(matchedEquip?.initMod ?? actor.weaponInitMod ?? 0);
  let weaponAv = Math.max(0, Math.round(Number(matchedEquip?.weaponAv ?? matchedEquip?.av ?? 0)));
  if (matchedEquip && matchedEquip.dvSummary) {
    const modes = parseWeaponAttackModes(
      {
        ...matchedEquip,
        name: String(matchedEquip.name || 'Weapon'),
        av: Number(matchedEquip.av ?? matchedEquip.weaponAv ?? 0),
      },
      Math.max(1, Math.round((actor.strAttr || 5) / 4)),
      0
    );
    const m0 = modes[0];
    if (m0) {
      weaponDv = m0.dv;
      weaponDmgClass = m0.dmgClass;
      weaponInitMod = m0.initMod;
      weaponAv = Math.max(weaponAv, m0.weaponAv);
    }
  } else if (isShield && weaponAv === 0) {
    weaponAv = Math.max(2, Math.round(Number(matchedEquip?.soak || 4)));
  }

  const skillLevel = Math.max(
    1,
    actor.blockSkill || actor.openingSkillLevel || Math.round((actor.aglAttr || 5) / 2)
  );
  const baseLabel =
    entryKind === 'called_block'
      ? `Called Block (${calledLocation || 'torso'})`
      : entryKind === 'called_parry'
        ? `Called Parry (${calledLocation || 'torso'})`
        : entryKind === 'parry'
          ? `Parry${matchedEquip?.name ? ` (${matchedEquip.name})` : ''}`
          : isShield
            ? `Shield Block (${matchedEquip?.name || 'Shield'})`
            : isWeaponOrShield
              ? `Weapon Block (${matchedEquip?.name || 'Weapon'})`
              : 'Unarmed Block';

  return {
    id: `def_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    kind: entryKind,
    label: baseLabel,
    skillName: actor.openingSkillName || 'Block',
    skillLevel,
    weaponName: matchedEquip?.name,
    weaponInitMod,
    weaponDv,
    weaponDmgClass,
    weaponAv,
    shieldAv: isShield ? weaponAv : undefined,
    isWeaponOrShield,
    limb: defaultLimb,
    calledLocation: calledLocation || undefined,
    offHandPenalty: offHandRes.diffPenalty,
    comboPenalty: Boolean(comboPenalty),
    carriedOver: Boolean(carryOver),
    used: false,
  };
}

/**
 * Resolve a single or multi-action / combo sequence (with full CORPS v1.0 rules & live sheet sync).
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
  executingPendingCombo?: boolean;
  fightMode?: 'real' | 'competitive';
  skillOverride?: string | null;
  attackModus?: WeaponAttackModusId | null;
  limbChoice?: CorpsLimbChoice | null;
  selectedDefenseId?: string | null;
  riskDecision?: 'accept' | 'risk' | null;
}): Promise<DiscordCombatReply> {
  const { channelId, discordUserId, linkKey } = opts;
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

  let attacker = findMyCombatant(session, discordUserId, opts.char, opts.actorNameOverride);
  if (!attacker) {
    return {
      content: 'You are not in this combat yet. Join first with `/corps init`!',
    };
  }

  // Ensure attacker's full PC sheet is available even when resuming queued combos!
  let char = opts.char;
  if (!char && attacker.role === 'pc' && attacker.ownerUid && attacker.charId) {
    const loadedAttacker = await loadPcSheetForCombatant(attacker, botToken);
    if (loadedAttacker) char = loadedAttacker.char;
  }

  const parsed = parseCombatActionSequence(
    opts.actions,
    Boolean(opts.combination),
    Boolean(opts.endTurn)
  );
  if (parsed.steps.length === 0 && !parsed.endTurn) {
    return {
      content: 'Provide at least one action (e.g. `Punch`, `Punch @Goblin head, Kick @Orc leg`, or `Block, Parry`).',
    };
  }
  if (parsed.steps.length === 0 && parsed.endTurn) {
    return executeDiscordCombatEndTurn({
      channelId,
      discordUserId,
      linkKey,
      char,
      actorNameOverride: opts.actorNameOverride,
    });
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
      parsed.steps[0].kind === 'called_block' ||
      parsed.steps[0].kind === 'called_parry') &&
    Boolean(attacker.freeCarryOverBlock);
  const turnBlock = checkCombatantTurnEligibility(session, attacker, {
    allowHeldInterrupt: true,
    allowFreeCarryOverBlock: isPureFreeBlock,
  });
  if (turnBlock) return turnBlock;

  const hasAttack = parsed.steps.some((s) => s.kind === 'attack');
  const allAttacksHaveInlineTarget =
    hasAttack && parsed.steps.filter((s) => s.kind === 'attack').every((s) => Boolean(s.targetQuery));
  const isGm = Boolean(session.gmUid && session.gmUid === discordUserId);
  const filtered = filterCombatSessionForViewer(session, discordUserId, isGm);

  const resolveTargetByQuery = (query: string | null | undefined): CorpsCombatantState | null => {
    const tq = String(query || '').trim().toLowerCase();
    if (!tq || tq === 'custom') return null;
    return (
      filtered.visibleCombatants.find((c) => c.id !== attacker!.id && c.name.toLowerCase() === tq) ??
      filtered.visibleCombatants.find((c) => c.id !== attacker!.id && c.name.toLowerCase().includes(tq)) ??
      session.combatants.find((c) => c.id !== attacker!.id && c.name.toLowerCase() === tq) ??
      session.combatants.find((c) => c.id !== attacker!.id && c.name.toLowerCase().includes(tq)) ??
      null
    );
  };

  // Resolve default target if provided, or open interactive Attack Popup when attack has no target!
  let defaultTargetCombatant: CorpsCombatantState | null = null;
  let customTargetMode = false;

  if (hasAttack && !allAttacksHaveInlineTarget) {
    if (opts.forcedTargetId === '__custom__') {
      customTargetMode = true;
    } else if (opts.forcedTargetId) {
      defaultTargetCombatant = session.combatants.find((c) => c.id === opts.forcedTargetId) ?? null;
    } else if (opts.targetQuery && opts.targetQuery.trim()) {
      const tq = opts.targetQuery.trim().toLowerCase();
      defaultTargetCombatant = resolveTargetByQuery(opts.targetQuery);
      if (!defaultTargetCombatant && tq === 'custom') {
        customTargetMode = true;
      } else if (!defaultTargetCombatant) {
        return {
          ephemeral: true,
          content: `Could not find target **"${opts.targetQuery}"** in combat. Omit \`target\` to pick from the interactive menu!`,
        };
      }
    } else if (!opts.skipPopup) {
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
        skillOverride: opts.skillOverride ?? null,
        attackModus: opts.attackModus ?? null,
        limbChoice: opts.limbChoice ?? null,
        fightMode: opts.fightMode,
        createdAt: Date.now(),
        resolved: false,
      };
      attackDrafts.set(draftId, draft);
      return buildAttackPopupReply(session, draft, false);
    } else {
      customTargetMode = true;
    }
  }

  // Interactive Hurt-Limb Prompt (CORPS pp. 42, 47-48): ask which limb to use when a multi-limb action encounters a hurt limb!
  const effectiveFightModeGlobal: 'real' | 'competitive' =
    opts.fightMode ?? attacker.fightMode ?? session.fightMode ?? 'real';
  if (
    !opts.limbChoice &&
    !opts.executingPendingCombo &&
    parsed.steps.length === 1 &&
    !parsed.steps[0].limb &&
    (parsed.steps[0].kind === 'attack' ||
      parsed.steps[0].kind === 'block' ||
      parsed.steps[0].kind === 'called_block' ||
      parsed.steps[0].kind === 'parry' ||
      parsed.steps[0].kind === 'called_parry')
  ) {
    const singleStep = parsed.steps[0];
    let limbCat: CorpsActionLimbCategory = 'punch_melee_1h';
    let offHandKind: 'weapon' | 'unarmed' | 'block' = 'unarmed';
    if (singleStep.kind === 'attack') {
      const previewProf = deriveAttackProfile(
        singleStep.label,
        attacker,
        char,
        attacker.gatheringKiSegments,
        effectiveFightModeGlobal,
        {
          skillOverride: opts.skillOverride,
          attackModus: singleStep.attackModus ?? opts.attackModus,
        }
      );
      limbCat = previewProf.limbCategory;
      offHandKind = previewProf.isUnarmed ? 'unarmed' : 'weapon';
    } else {
      limbCat =
        singleStep.kind === 'block' || singleStep.kind === 'called_block'
          ? 'block_unarmed'
          : 'block_weapon_1h';
      offHandKind = 'block';
    }

    if (shouldPromptHurtLimb(attacker.locImp, limbCat)) {
      pruneInteractiveDrafts();
      const promptId = crypto.randomBytes(5).toString('hex');
      const availLimbs = getAvailableLimbsForAction(limbCat);
      const resumePayload: ExecuteSequenceResumePayload = {
        actions: opts.actions,
        combination: parsed.combination,
        targetQuery: opts.targetQuery,
        hitLocation: opts.hitLocation,
        extraDiff: opts.extraDiff,
        extraType: opts.extraType,
        hitModOverride: opts.hitModOverride,
        miscDiff: opts.miscDiff,
        endTurn: parsed.endTurn,
        forcedTargetId: opts.forcedTargetId,
        actorNameOverride: opts.actorNameOverride,
        executingPendingCombo: opts.executingPendingCombo,
        fightMode: opts.fightMode,
        skillOverride: opts.skillOverride,
        attackModus: opts.attackModus,
        selectedDefenseId: opts.selectedDefenseId,
        riskDecision: opts.riskDecision,
      };
      limbPrompts.set(promptId, {
        id: promptId,
        channelId,
        ownerDiscordId: discordUserId,
        linkKey,
        attackerChar: char,
        category: limbCat,
        sequenceOpts: resumePayload,
        createdAt: Date.now(),
        resolved: false,
      });

      const buttons = availLimbs.slice(0, 5).map((opt) => {
        const impInfo = computeLimbImpairment(attacker!.locImp, limbCat, opt.limb, attacker!.imp);
        const ohInfo = computeOffHandPenalty(
          offHandKind,
          isOffHandLimb(opt.limb, attacker!.handedness),
          attacker!.ambidexterityOffset ?? 0
        );
        const penBits = [
          impInfo.total > 0 ? `Imp -${impInfo.total}` : 'Imp 0',
          ohInfo.diffPenalty > 0 ? `Off +${ohInfo.diffPenalty}D` : '',
        ].filter(Boolean);
        return {
          type: 2,
          style: impInfo.total > 0 ? 4 : 1,
          custom_id: `corps_limb_pick:${promptId}:${opt.limb}`,
          label: `${opt.label} (${penBits.join(', ')})`.slice(0, 80),
        };
      });

      return {
        ephemeral: true,
        embeds: [
          {
            title: `🩹 Choose Limb — ${attacker.name} (${singleStep.label})`,
            description:
              'One or more limbs usable for this action are impaired. Pick which limb to use (impairment & off-hand penalties apply only to the chosen limb):',
            color: 0xd97706,
          },
        ],
        components: [{ type: 1, components: buttons }],
      };
    }
  }

  // Interactive Defender Block / Parry Picker: when attacking a target who has unused Active Defenses!
  if (
    hasAttack &&
    !opts.selectedDefenseId &&
    !opts.executingPendingCombo &&
    parsed.steps.length === 1 &&
    parsed.steps[0].kind === 'attack'
  ) {
    const singleStep = parsed.steps[0];
    const singleTarget = singleStep.targetQuery
      ? resolveTargetByQuery(singleStep.targetQuery)
      : defaultTargetCombatant;
    const unusedDefs = (singleTarget?.activeDefenses || []).filter((d) => !d.used);
    if (singleTarget && unusedDefs.length > 0) {
      pruneInteractiveDrafts();
      const promptId = crypto.randomBytes(5).toString('hex');
      const resumePayload: ExecuteSequenceResumePayload = {
        actions: opts.actions,
        combination: parsed.combination,
        targetQuery: opts.targetQuery,
        hitLocation: opts.hitLocation,
        extraDiff: opts.extraDiff,
        extraType: opts.extraType,
        hitModOverride: opts.hitModOverride,
        miscDiff: opts.miscDiff,
        endTurn: parsed.endTurn,
        forcedTargetId: opts.forcedTargetId ?? singleTarget.id,
        actorNameOverride: opts.actorNameOverride,
        executingPendingCombo: opts.executingPendingCombo,
        fightMode: opts.fightMode,
        skillOverride: opts.skillOverride,
        attackModus: opts.attackModus,
        limbChoice: opts.limbChoice,
        riskDecision: opts.riskDecision,
      };
      defensePickPrompts.set(promptId, {
        id: promptId,
        channelId,
        attackerDiscordId: discordUserId,
        defenderOwnerUid: singleTarget.ownerUid || '',
        defenderCombatantId: singleTarget.id,
        defenderName: singleTarget.name,
        linkKey,
        attackerChar: char,
        sequenceOpts: resumePayload,
        createdAt: Date.now(),
        resolved: false,
      });

      const defButtons: Array<Record<string, unknown>> = unusedDefs.slice(0, 4).map((def) => {
        const bonusInfo = computeActiveDefenseBonus(def);
        return {
          type: 2,
          style: def.kind === 'parry' || def.kind === 'called_parry' ? 3 : 1,
          custom_id: `corps_def_pick:${promptId}:${def.id}`,
          label: `${def.label || def.kind} (+${bonusInfo.bonus}${def.comboPenalty ? ', Combo -1' : ''})`.slice(0, 80),
        };
      });
      defButtons.push({
        type: 2,
        style: 2,
        custom_id: `corps_def_pick:${promptId}:__none__`,
        label: 'No Block/Parry (Base Def)',
      });

      const mention = singleTarget.ownerUid ? `<@${singleTarget.ownerUid}> ` : '';
      return {
        ephemeral: false,
        content: `${mention}🛡️ **${attacker.name}** attacks **${singleTarget.name}** with **${singleStep.label}** — choose which Block/Parry to spend:`,
        components: [{ type: 1, components: defButtons }],
      };
    }
  }

  // Enrich attack steps with weapon/maneuver initMod so Combo slowest-segment timing is rules-accurate!
  const stepsWithInitMod = parsed.steps.map((st) => {
    if (st.kind !== 'attack') return st;
    const prof = deriveAttackProfile(
      st.label,
      attacker!,
      char,
      attacker!.gatheringKiSegments,
      effectiveFightModeGlobal,
      {
        skillOverride: opts.skillOverride,
        attackModus: st.attackModus ?? opts.attackModus,
      }
    );
    return { ...st, initMod: prof.weaponInitMod };
  });

  // For CORPS Combination Maneuvers (p. 58), the combined actions execute simultaneously ON the combo segment
  // (slowest constituent action's next segment + 1), NOT immediately on the declaration segment.
  const sequenceStartSeg = session.currentSegment;
  const actionsBeforeSequence = attacker.actionsTakenThisTurn;
  const isDeferredComboDecl = Boolean(parsed.combination && !opts.executingPendingCombo);
  const declComboTiming = isDeferredComboDecl
    ? computeActionNextSegment(sequenceStartSeg, stepsWithInitMod, true, attacker.aglAttr)
    : null;
  const resultLines: string[] = [];
  const logSummaryParts: string[] = [];
  const sequenceSheetMutations: CombatSheetMutationUndo[] = [];
  let pendingStunPrompt: PendingStunWilPrompt | null = null;
  let interruptedBy: { name: string; seg: number; remainingLabel: string } | null = null;
  let actionsInCombo = 0;

  // Helper to apply damage to a PC sheet or NPC combatant (reused for normal hits, unarmed block limb damage, shield overflow, and "Ow!")
  const applyDamageToRecipient = async (params: {
    recipient: CorpsCombatantState;
    dv: number;
    dmgType: 'LT' | 'NL' | 'Comb';
    locKey: string;
    locLabel: string;
    special: 'normal' | 'ap' | 'hp';
    extraDamage?: { amount: number; type: 'non_lethal' | 'lethal' };
    isGraze?: boolean;
    isHalfHit?: boolean;
    isThrusting?: boolean;
    activeSeg: number;
    locRollNote?: string;
    sourceLabel: string;
  }): Promise<string> => {
    const {
      recipient,
      dv,
      dmgType,
      locKey,
      locLabel,
      special,
      extraDamage,
      isGraze,
      isHalfHit,
      isThrusting,
      activeSeg,
      locRollNote = '',
      sourceLabel,
    } = params;
    const sameSegment = recipient.nextActionSegment === activeSeg;
    const pcLoaded =
      recipient.role === 'pc' && recipient.ownerUid && recipient.charId
        ? await loadPcSheetForCombatant(recipient, botToken)
        : null;

    if (pcLoaded && pcLoaded.char.corpsStateJson) {
      try {
        const pcState = JSON.parse(pcLoaded.char.corpsStateJson) as CorpsBotState;
        const specFlag = special !== 'normal' ? ` ${special}` : '';
        const dmgArgs = `${dv} ${dmgType} ${locKey}${specFlag}`;
        const dmgRes = executeDiscordCorpsDamage(
          pcState,
          dmgArgs,
          pcLoaded.char.embed,
          pcLoaded.char.discordText,
          { extraDamage, deferStunIfChoice: true, isGraze, isHalfHit, isThrusting }
        );
        if (dmgRes.ok && dmgRes.mutated && dmgRes.nextState) {
          const targetLinkKey = pcLoaded.linkKey || recipient.discordLinkKey || '';
          const nextStateStr = JSON.stringify(dmgRes.nextState);
          sequenceSheetMutations.push({
            discordUserId: recipient.ownerUid!,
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
            discordUserId: recipient.ownerUid!,
            linkKey: targetLinkKey,
            charId: pcLoaded.char.id,
            charName: pcLoaded.char.name,
            summary: `${sourceLabel} → ${pcLoaded.char.name}: ${dv} ${dmgType} (${locLabel})`,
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
          const newWorstImp = meta ? meta.totalImp : recipient.imp;
          const newStatus: CorpsCombatantState['status'] = meta?.instantAutokill
            ? 'dead'
            : meta?.koDurationLabel
              ? 'unconscious'
              : (meta?.stunPenalty ?? 0) > 0
                ? 'stunned'
                : recipient.status;

          const updatedNl = (recipient.nl || 0) + (meta?.nlEffective ?? 0);
          const updatedLt = (recipient.lt || 0) + (meta?.lethalTaken ?? 0);
          const shockAcc =
            (meta?.nlTurnShock ?? 0) > 0
              ? accumulateCorpsSeverity(
                  recipient.turnShockHighest ?? recipient.turnShockValue ?? 0,
                  recipient.turnShockHitCount ?? ((recipient.turnShockValue ?? 0) > 0 ? 1 : 0),
                  meta!.nlTurnShock!,
                  10
                )
              : null;

          if (meta?.pendingStunChoice) {
            pruneInteractiveDrafts();
            const sId = crypto.randomBytes(5).toString('hex');
            pendingStunPrompt = {
              id: sId,
              channelId,
              targetCombatantId: recipient.id,
              targetName: recipient.name,
              targetOwnerUid: recipient.ownerUid || '',
              targetLinkKey,
              sameSegment,
              choice: meta.pendingStunChoice,
              createdAt: Date.now(),
              resolved: false,
            };
            stunPrompts.set(sId, pendingStunPrompt);
          }

          session = {
            ...session,
            combatants: session.combatants.map((c) =>
              c.id === recipient.id
                ? {
                    ...c,
                    nl: updatedNl,
                    lt: updatedLt,
                    locImp: mergeCombatantLocImp(c.locImp, locKey, meta?.hitLastingImp ?? 0),
                    turnShock: c.turnShock || Boolean((meta?.nlTurnShock ?? 0) > 0),
                    ...(shockAcc
                      ? {
                          turnShockHighest: shockAcc.highest,
                          turnShockHitCount: shockAcc.count,
                          turnShockValue: shockAcc.total,
                        }
                      : {}),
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
            const painTxt =
              meta.painIgnored > 0 ? ` · 🛡️ Pain Tol −${meta.painIgnored} NL` : '';
            const shockTxt =
              (meta.nlTurnShock ?? 0) > 0 && shockAcc
                ? ` · ⚡ Shock +${shockAcc.delta} → Total ${shockAcc.total}`
                : '';
            const stunBadge = meta.pendingStunChoice
              ? `⏳ **Choose WIL for Stun (Diff ${meta.pendingStunChoice.stunDiff}) below!**`
              : meta.koDurationLabel
                ? `💫 **KO (${meta.koDurationLabel})**`
                : meta.stunPenalty > 0
                  ? `⚡ **Stunned (−${meta.stunPenalty})**`
                  : meta.stunLine && /no stun taken|auto-pass|pass \(conscious\)/i.test(meta.stunLine)
                    ? '✅ **No stun**'
                    : '';
            const statusBits = [
              meta.instantAutokill ? '☠️ **AUTOKILL**' : '',
              stunBadge,
              meta.bleedStarted ? '🩸 **Bleed**' : '',
              meta.brokenBone ? '🦴 **Broken**' : '',
              sameSegment && (newWorstImp > recipient.imp || newStatus !== recipient.status)
                ? '*(Simul. Seg: takes effect after seg)*'
                : '',
            ].filter(Boolean);

            return meta.penetratingDv === 0
              ? `**${locLabel}**${locRollNote} — Stopped by armor (Soak ${meta.effSoak}) · Sheet synced`
              : `**${locLabel}**${locRollNote} → **${meta.lethalTaken} LT / ${meta.nlEffective} NL**${exTxt}${painTxt}${shockTxt} (Imp **-${meta.totalImp}**, HLT **${meta.currentHlt}/${meta.baseHlt}**)${statusBits.length > 0 ? ` · ${statusBits.join(' ')}` : ''} · *Sheet synced*`;
          }
        }
      } catch {
        // fall through to NPC resolver
      }
    }

    const npcDmg = resolveNpcCombatDamage(
      recipient,
      dv,
      dmgType,
      locKey,
      locLabel,
      special,
      extraDamage,
      isGraze,
      isHalfHit,
      isThrusting
    );
    const newStatus: CorpsCombatantState['status'] = npcDmg.ko
      ? 'unconscious'
      : npcDmg.stunned
        ? 'stunned'
        : recipient.status;
    session = {
      ...session,
      combatants: session.combatants.map((c) =>
        c.id === recipient.id
          ? {
              ...c,
              nl: npcDmg.nextNl,
              lt: npcDmg.nextLt,
              locImp: npcDmg.nextLocImp,
              turnShock: c.turnShock || npcDmg.shockTotal > 0,
              turnShockHighest: npcDmg.shockHighest,
              turnShockHitCount: npcDmg.shockCount,
              turnShockValue: npcDmg.shockTotal,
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
    return `${npcDmg.summaryLine}${sameSegment && (npcDmg.newWorstImp > recipient.imp || newStatus !== recipient.status) ? ' *(Simul. Seg)*' : ''}`;
  };

  if (isDeferredComboDecl && declComboTiming) {
    const targetComboSeg = declComboTiming.nextSeg;
    const slowLabel = declComboTiming.slowestIsMove
      ? `Move (AGL Apt ${declComboTiming.aglApt})`
      : `Seg ${declComboTiming.slowestSeg}`;
    if (targetComboSeg === null) {
      return {
        ephemeral: true,
        content: `Not enough segments left in **Second ${session.round}** to execute that combo from **Seg ${sequenceStartSeg}**.`,
      };
    }

    const otherActorsOnCurrentSeg = getActiveSegmentActors(session).filter((c) => c.id !== attacker!.id);
    const interveningActor = findOtherFasterActor(session, attacker.id, sequenceStartSeg, targetComboSeg);

    if (otherActorsOnCurrentSeg.length > 0 || interveningActor) {
      const comboStepLabels = parsed.steps.map((s) => s.label).join(' + ');
      session = {
        ...session,
        combatants: sortCorpsCombatants(
          session.combatants.map((c) =>
            c.id === attacker!.id
              ? {
                  ...c,
                  nextActionSegment: targetComboSeg,
                  pendingCombo: {
                    targetSeg: targetComboSeg,
                    queuedAtSeg: sequenceStartSeg,
                    actions: opts.actions,
                    targetQuery: opts.targetQuery ?? null,
                    hitLocation: opts.hitLocation ?? null,
                    extraDiff: opts.extraDiff ?? null,
                    extraType: opts.extraType ?? null,
                    hitModOverride: opts.hitModOverride ?? null,
                    miscDiff: opts.miscDiff ?? null,
                    endTurn: Boolean(parsed.endTurn),
                    forcedTargetId: opts.forcedTargetId ?? null,
                    ownerDiscordId: discordUserId,
                    linkKey,
                    slowestLabel: slowLabel,
                    fightMode: effectiveFightModeGlobal,
                  },
                }
              : c
          )
        ),
        log: [
          makeLogEntry(session, attacker.name, `Queued Combo (${comboStepLabels}) for Seg ${targetComboSeg} (Slowest: ${slowLabel} + 1).`),
          ...(session.log || []),
        ].slice(0, 60),
      };

      const waitNames =
        otherActorsOnCurrentSeg.length > 0
          ? otherActorsOnCurrentSeg.map((c) => `**${c.name}** (Seg ${sequenceStartSeg})`).join(', ')
          : `**${interveningActor!.name}** (Seg ${interveningActor!.nextActionSegment})`;

      const qLines = [
        `⚡ **Combo Queued for Seg ${targetComboSeg}:** ${comboStepLabels}`,
        `*(Slowest: ${slowLabel} + 1 → executes simultaneously when combat reaches **Seg ${targetComboSeg}**, counting as **${Math.max(2, parsed.steps.filter((s) => s.kind !== 'stance' && s.kind !== 'end_turn').length)} actions** at **+1 Diff** each)*`,
        `⏳ Waiting on ${waitNames} first.`,
      ];

      if (otherActorsOnCurrentSeg.length === 0) {
        const prevSeg = session.currentSegment;
        session = autoAdvanceEmptySegmentWithinRound(session);
        if (session.currentSegment !== prevSeg) {
          qLines.push(`⏭️ Everyone on **Seg ${prevSeg}** finished → Advancing to **Seg ${session.currentSegment}**.`);
        }
      }

      saveChannelCombatSession(channelId, session, linkKey, {
        label: `${attacker.name}: Queued Combo @ Seg ${targetComboSeg}`,
      });
      return formatCompactActionReply(
        session,
        discordUserId,
        `⚡ ${attacker.name} — Combo Queued @ Seg ${targetComboSeg}`,
        qLines,
        0xd97706
      );
    }

    // Nobody else is on sequenceStartSeg or strictly between sequenceStartSeg and targetComboSeg:
    // step straight down to targetComboSeg and execute the combo simultaneously RIGHT ON targetComboSeg!
    const flushedCombatants = session.combatants.map((c) => {
      const nextStatus = c.deferredStatus || c.status;
      const nextImp = typeof c.deferredImp === 'number' ? c.deferredImp : c.imp;
      const stillConscious = nextStatus !== 'dead' && nextStatus !== 'unconscious' && nextStatus !== 'fled';
      const baseSeg = c.id === attacker!.id ? targetComboSeg : c.nextActionSegment;
      return {
        ...c,
        status: nextStatus,
        imp: nextImp,
        impairmentPenalty: Math.max(c.impairmentPenalty, nextImp),
        nextActionSegment: stillConscious ? baseSeg : null,
        pendingCombo: c.id === attacker!.id ? null : c.pendingCombo,
        segmentStartImp: nextImp,
        segmentStartStatus: nextStatus,
        deferredStatus: null,
        deferredImp: null,
      };
    });
    session = {
      ...session,
      currentSegment: targetComboSeg,
      combatants: sortCorpsCombatants(flushedCombatants),
    };
    resultLines.push(
      `⚡ **Combo executes simultaneously on Seg ${targetComboSeg}** *(from Seg ${sequenceStartSeg} · Slowest: ${slowLabel} + 1 · +1 Diff each)*`
    );
  }

  const execSeg = session.currentSegment;
  const postComboNextSeg: number | null = parsed.combination
    ? execSeg - 2 < 0
      ? null
      : execSeg - 2
    : null;

  for (let i = 0; i < parsed.steps.length; i++) {
    const step = parsed.steps[i];
    const currentAttacker = session.combatants.find((c) => c.id === attacker!.id);
    if (!currentAttacker) break;

    const currentSeg = session.currentSegment;

    // Multi-action segment check for 2nd+ step (NEVER pauses for Combos, which execute simultaneously on execSeg!)
    if (i > 0 && !parsed.combination) {
      const nextElig = currentAttacker.nextActionSegment;
      if (nextElig === null || nextElig < 0) {
        resultLines.push(`⏹️ Out of segments in Second ${session.round} before **${step.label}**.`);
        break;
      }
      const faster = findOtherFasterActor(session, attacker.id, currentSeg, nextElig);
      if (faster) {
        interruptedBy = {
          name: faster.name,
          seg: faster.nextActionSegment ?? currentSeg,
          remainingLabel: step.label,
        };
        const adv = advanceCorpsSegmentOrRound(session, { jumpToNextActiveSegment: true });
        session = adv.session;
        resultLines.push(
          `⏸️ Paused before **${step.label}** — **${faster.name}** acts first on **Segment ${faster.nextActionSegment}**!`
        );
        break;
      }
      if (nextElig < currentSeg) {
        session = {
          ...session,
          currentSegment: nextElig,
        };
      }
    }

    const activeSeg = parsed.combination ? execSeg : session.currentSegment;

    // ── GATHER KI (supports xN!) ──
    if (step.kind === 'ki') {
      let gathered = 0;
      const cap = computeGatheringKiCap(currentAttacker);
      for (let k = 0; k < step.count; k++) {
        const me = session.combatants.find((c) => c.id === attacker!.id);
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
      const afterMe = session.combatants.find((c) => c.id === attacker!.id);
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

    // ── MOVE STEP (CORPS Movement Init = AGL Apt) ──
    if (step.kind === 'move') {
      const moveTiming = computeActionNextSegment(
        activeSeg,
        [step],
        false,
        currentAttacker.aglAttr
      );
      const nextSeg = parsed.combination ? postComboNextSeg : moveTiming.nextSeg;
      session = {
        ...session,
        combatants: sortCorpsCombatants(
          session.combatants.map((c) =>
            c.id === attacker!.id
              ? {
                  ...c,
                  actionsTakenThisTurn: c.actionsTakenThisTurn + 1,
                  nextActionSegment: nextSeg,
                  pendingCombo: null,
                  turnShock: false,
                  holdingAction: false,
                  lastActionKind: 'act' as const,
                  combinationActive: parsed.combination,
                }
              : c
          )
        ),
        log: [
          makeLogEntry(session, currentAttacker.name, `${step.label} (AGL Apt ${moveTiming.aglApt})`),
          ...(session.log || []),
        ].slice(0, 60),
      };
      resultLines.push(
        `🏃 **${step.label}**${parsed.combination ? ' [Combo +1D]' : ''} *(Move Init = AGL Apt **${moveTiming.aglApt}**)*`
      );
      logSummaryParts.push(step.label);
      actionsInCombo++;
      continue;
    }

    // ── DEFENSIVE & UTILITY STEPS (Variable Dodge & Active Defenses Stack!) ──
    if (step.kind === 'dodge' || step.kind === 'martial_dodge' || step.kind === 'retreat') {
      const mode: CorpsCombatDefenseMode = step.kind;
      const nextSeg = parsed.combination
        ? postComboNextSeg
        : activeSeg - 2 < 0
          ? null
          : activeSeg - 2;
      const parsedDodgeAmt = step.detail ? parseInt(step.detail, 10) : NaN;
      const maxDodge =
        mode === 'martial_dodge'
          ? Math.max(computeAglApt(currentAttacker.aglAttr), Math.round((currentAttacker.dodgeSkill || 0) / 2))
          : computeAglApt(currentAttacker.aglAttr);
      const dodgeAllocated =
        mode === 'retreat'
          ? currentAttacker.dodgeAllocated ?? 0
          : Number.isFinite(parsedDodgeAmt)
            ? Math.max(0, Math.min(maxDodge, parsedDodgeAmt))
            : maxDodge;
      session = {
        ...session,
        combatants: sortCorpsCombatants(
          session.combatants.map((c) =>
            c.id === attacker!.id
              ? {
                  ...c,
                  defenseMode: mode,
                  dodgeAllocated,
                  retreatActive: mode === 'retreat' ? true : c.retreatActive,
                  dodgeCarriedOver: false,
                  holdingAction: true,
                  lastActionKind: 'dodge' as const,
                  actionsTakenThisTurn: c.actionsTakenThisTurn + 1,
                  nextActionSegment: nextSeg,
                  pendingCombo: null,
                }
              : c
          )
        ),
        log: [
          makeLogEntry(session, currentAttacker.name, `Set ${step.label}`),
          ...(session.log || []),
        ].slice(0, 60),
      };
      const afterMe = session.combatants.find((c) => c.id === attacker!.id)!;
      const defs = computeCombatantDefenses(afterMe);
      resultLines.push(`🛡️ **${step.label}** → Mod Def **${defs.modifiedDef}** (Atk −${defs.attackPenaltyFromDefense})`);
      logSummaryParts.push(step.label);
      actionsInCombo++;
      continue;
    }

    if (
      step.kind === 'block' ||
      step.kind === 'parry' ||
      step.kind === 'called_block' ||
      step.kind === 'called_parry'
    ) {
      const usedFree = Boolean(currentAttacker.freeCarryOverBlock && !parsed.combination);
      const calledLoc =
        step.kind === 'called_block' || step.kind === 'called_parry'
          ? step.detail || 'torso'
          : '';
      const defEntry = buildActiveDefenseEntryForActor({
        actor: currentAttacker,
        char,
        kind: step.kind,
        weaponQuery:
          step.kind === 'block' || step.kind === 'parry' ? step.detail || undefined : undefined,
        calledLocation: calledLoc || undefined,
        limb: step.limb ?? opts.limbChoice ?? undefined,
        comboPenalty: parsed.combination,
        carryOver: usedFree,
      });
      const nextSeg = usedFree
        ? currentAttacker.nextActionSegment
        : parsed.combination
          ? postComboNextSeg
          : activeSeg - 2 < 0
            ? null
            : activeSeg - 2;

      session = {
        ...session,
        combatants: sortCorpsCombatants(
          session.combatants.map((c) => {
            if (c.id !== attacker!.id) return c;
            const nextDefs = [...(c.activeDefenses || []), defEntry];
            return syncLegacyDefenseSummary({
              ...c,
              activeDefenses: nextDefs,
              freeCarryOverBlock: false,
              holdingAction: true,
              lastActionKind: 'block' as const,
              actionsTakenThisTurn: usedFree ? c.actionsTakenThisTurn : c.actionsTakenThisTurn + 1,
              nextActionSegment: nextSeg,
              pendingCombo: null,
            });
          })
        ),
        log: [
          makeLogEntry(
            session,
            currentAttacker.name,
            usedFree
              ? `Free carry-over ${defEntry.label}`
              : `Added ${defEntry.label}${defEntry.comboPenalty ? ' (Combo −1 Def)' : ''}`
          ),
          ...(session.log || []),
        ].slice(0, 60),
      };
      const afterMe = session.combatants.find((c) => c.id === attacker!.id)!;
      const defLbl = defEntry.label || defEntry.kind;
      const bonusInfo = computeActiveDefenseBonus(defEntry, calledLoc || undefined);
      const defs = computeCombatantDefenses(afterMe, calledLoc || undefined, {
        selectedDefenseId: defEntry.id,
      });
      resultLines.push(
        usedFree
          ? `🛡️ **Free Carry-Over ${defLbl}** (+${bonusInfo.bonus}) → Mod Def **${defs.modifiedDef}**`
          : `⚔️ **${defLbl}**${defEntry.comboPenalty ? ' [Combo −1D]' : ''}${defEntry.offHandPenalty ? ` [Off-hand −${defEntry.offHandPenalty}]` : ''} (+${bonusInfo.bonus}) → Mod Def **${defs.modifiedDef}**`
      );
      logSummaryParts.push(defLbl);
      if (!usedFree) actionsInCombo++;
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
      const afterMe = session.combatants.find((c) => c.id === attacker!.id);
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
          c.id === attacker!.id ? { ...c, stance: st } : c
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

    // ── ATTACK STEP (Isolated target/location/modus/limb + Block/Parry/Ow! + Risk Roll!) ──
    const kiUsed = currentAttacker.gatheringKiSegments;
    const profile = deriveAttackProfile(
      step.label,
      currentAttacker,
      char,
      kiUsed,
      effectiveFightModeGlobal,
      {
        skillOverride: opts.skillOverride,
        attackModus: step.attackModus ?? opts.attackModus,
      }
    );
    const atkDefBreak = computeCombatantDefenses(currentAttacker);

    // Limb-specific impairment & off-hand penalty
    const chosenLimb: CorpsLimbChoice | null =
      step.limb ??
      opts.limbChoice ??
      (profile.limbCategory === 'weapon_2h' || profile.limbCategory === 'ranged_2h'
        ? 'both_arms'
        : profile.limbCategory === 'kick_leg'
          ? 'rLeg'
          : currentAttacker.handedness === 'left'
            ? 'lArm'
            : 'rArm');
    const limbImpRes = computeLimbImpairment(
      currentAttacker.locImp,
      profile.limbCategory,
      chosenLimb,
      typeof currentAttacker.segmentStartImp === 'number'
        ? currentAttacker.segmentStartImp
        : currentAttacker.imp
    );
    const offHandRes = computeOffHandPenalty(
      profile.isUnarmed ? 'unarmed' : 'weapon',
      isOffHandLimb(chosenLimb, currentAttacker.handedness),
      currentAttacker.ambidexterityOffset ?? 0
    );

    // Resolve this step's specific target (supports isolated 2-slot targets like "Punch @Goblin head, Kick @Orc leg"!)
    const stepTarget = step.targetQuery
      ? resolveTargetByQuery(step.targetQuery)
      : customTargetMode
        ? null
        : session.combatants.find((c) => c.id === defaultTargetCombatant?.id) ?? defaultTargetCombatant;

    const requestedLoc = (step.hitLocation || opts.hitLocation || 'random').trim();
    const isCalledShot = Boolean(requestedLoc && requestedLoc.toLowerCase() !== 'random');
    const calledShotDiff = isCalledShot ? getCorpsCalledShotMod(requestedLoc) : 0;
    const hitMod =
      opts.hitModOverride !== null && opts.hitModOverride !== undefined
        ? opts.hitModOverride
        : profile.defaultHitMod;

    // Pick which active defense applies (from Defender Picker, or first unused if executing an automatic combo)
    let chosenDefense: CorpsActiveDefenseEntry | null = null;
    if (stepTarget) {
      const unusedDefs = (stepTarget.activeDefenses || []).filter((d) => !d.used);
      if (opts.selectedDefenseId === '__none__') {
        chosenDefense = null;
      } else if (opts.selectedDefenseId) {
        chosenDefense = unusedDefs.find((d) => d.id === opts.selectedDefenseId) ?? null;
      } else if (unusedDefs.length > 0) {
        chosenDefense = unusedDefs[0];
      }
    }

    // CORPS p. 58 Called Block / Called Parry: if defender uses a Called Block/Parry, roll Hit Location BEFORE to-hit!
    let preRolledLoc: ReturnType<typeof rollCorpsHitLocation> | null = null;
    let resolvedLocKey = requestedLoc;
    let resolvedLocLabel = isCalledShot ? requestedLoc : '';
    const defenderUsesCalledBlock =
      chosenDefense?.kind === 'called_block' ||
      chosenDefense?.kind === 'called_parry' ||
      (!chosenDefense && stepTarget?.weaponDefense === 'called_block');

    if (defenderUsesCalledBlock && !isCalledShot) {
      preRolledLoc = rollCorpsHitLocation(hitMod);
      resolvedLocKey = preRolledLoc.locKey;
      resolvedLocLabel = preRolledLoc.label;
    }

    const defBreak = stepTarget
      ? computeCombatantDefenses(
          stepTarget,
          isCalledShot || preRolledLoc ? resolvedLocKey : undefined,
          {
            selectedDefenseId: chosenDefense
              ? chosenDefense.id
              : opts.selectedDefenseId === '__none__'
                ? null
                : undefined,
          }
        )
      : {
          effectiveBaseDef: 2,
          modifiedDef: 2,
          attackPenaltyFromDefense: 0,
          kiDamageStrBonus: 0,
          kiDefPenalty: 0,
          selectedDefense: null,
          summary: 'Base 2',
        };

    // Multi-action vs CORPS Combination (p. 58: both combined actions take pre-combo multiPenalty + 1 Diff!)
    const multiPenalty = parsed.combination
      ? computeMultiActionDiffPenalty(actionsBeforeSequence) + 1
      : computeMultiActionDiffPenalty(currentAttacker.actionsTakenThisTurn);
    const extraDiff = Math.max(0, Math.min(10, Math.round(Number(opts.extraDiff) || 0)));
    const extraType: 'non_lethal' | 'lethal' = opts.extraType === 'lethal' ? 'lethal' : 'non_lethal';
    const miscDiff = Math.round(Number(opts.miscDiff) || 0) + offHandRes.diffPenalty;
    const aimBonus = computeAimBonus(currentAttacker.aimSeconds);
    const attackDiffMod = profile.attackDiffMod ?? 0;
    const extraModsTotal = attackDiffMod + calledShotDiff + extraDiff + miscDiff;
    const baseDiffTotal = defBreak.modifiedDef + extraModsTotal;

    const check = evaluateCorpsCheck({
      label: profile.label,
      baseSkill: profile.skillLevel,
      difficulty: baseDiffTotal,
      woundPenalty: limbImpRes.total,
      multiActionPenalty: multiPenalty,
      defenseAttackPenalty: atkDefBreak.attackPenaltyFromDefense,
      aimBonus,
      isAttack: true,
      isUntrainedAptitude: profile.isUntrainedAptitude,
      riskRollForSolidHit: opts.riskDecision === 'risk',
    });

    // Marginal Auto-Hit Risk Roll Prompt (CORPS p. 40): ONLY for trained/Familiarity attacks with margin 0 or 1!
    if (
      check.canRiskSolidHit &&
      !opts.riskDecision &&
      !opts.executingPendingCombo &&
      parsed.steps.length === 1
    ) {
      pruneInteractiveDrafts();
      const promptId = crypto.randomBytes(5).toString('hex');
      const autoTier: 'graze' | 'half' = check.damageTier === 'half' ? 'half' : 'graze';
      const resumePayload: ExecuteSequenceResumePayload = {
        actions: opts.actions,
        combination: parsed.combination,
        targetQuery: opts.targetQuery,
        hitLocation: opts.hitLocation,
        extraDiff: opts.extraDiff,
        extraType: opts.extraType,
        hitModOverride: opts.hitModOverride,
        miscDiff: opts.miscDiff,
        endTurn: parsed.endTurn,
        forcedTargetId: opts.forcedTargetId ?? (stepTarget ? stepTarget.id : '__custom__'),
        actorNameOverride: opts.actorNameOverride,
        executingPendingCombo: opts.executingPendingCombo,
        fightMode: opts.fightMode,
        skillOverride: opts.skillOverride,
        attackModus: opts.attackModus,
        limbChoice: chosenLimb,
        selectedDefenseId: opts.selectedDefenseId ?? (chosenDefense ? chosenDefense.id : '__none__'),
      };
      riskRollPrompts.set(promptId, {
        id: promptId,
        channelId,
        ownerDiscordId: discordUserId,
        linkKey,
        attackerChar: char,
        autoTier,
        effSkill: check.effectiveSkill,
        effDiff: check.effectiveDifficulty,
        label: profile.label,
        targetName: stepTarget ? stepTarget.name : 'Custom Target',
        sequenceOpts: resumePayload,
        createdAt: Date.now(),
        resolved: false,
      });

      const autoLabel =
        autoTier === 'graze'
          ? 'Auto-Graze (1 dmg if armor penetrated)'
          : 'Auto-Half Hit (ceil(penDV / 2))';
      return {
        ephemeral: true,
        embeds: [
          {
            title: `🎲 Marginal Auto-Hit — ${currentAttacker.name} (${profile.label})`,
            description:
              `Effective Skill **${check.effectiveSkill}** vs Diff **${check.effectiveDifficulty}** (margin **${check.effectiveSkill - check.effectiveDifficulty}**) gives an **${autoLabel}**.\n\n` +
              `Per CORPS p. 40, you may **Accept** the guaranteed ${autoTier === 'graze' ? 'Graze' : 'Half Hit'}, or **Risk a 1d10 Roll (≤9)** for a **Solid Full Hit** *(1–7 Solid · 8 Half · 9 Graze · 10 Miss)*:`,
            color: 0xd97706,
          },
        ],
        components: [
          {
            type: 1,
            components: [
              {
                type: 2,
                style: 1,
                custom_id: `corps_risk_roll:${promptId}:accept`,
                label: `✅ Accept ${autoTier === 'graze' ? 'Auto-Graze' : 'Auto-Half'}`,
              },
              {
                type: 2,
                style: 3,
                custom_id: `corps_risk_roll:${promptId}:risk`,
                label: '🎲 Risk 1d10 for Solid Hit (≤9)',
              },
            ],
          },
        ],
      };
    }

    const rollTxt =
      check.outcome === 'auto_success'
        ? `Auto-Hit (Skill ${check.effectiveSkill} ≥ Diff ${check.effectiveDifficulty})`
        : check.outcome === 'impossible'
          ? `Impossible (Skill ${check.effectiveSkill} vs Diff ${check.effectiveDifficulty})`
          : `1d10 **${check.roll}** vs ≤ **${check.targetRoll}**${check.riskRollUsed ? ' [Risk Roll]' : ''} (Skill ${check.effectiveSkill} vs Diff ${check.effectiveDifficulty})`;

    const kiTag = profile.usesKi && kiUsed > 0 ? ` 🔥Ki+${kiUsed}` : '';
    const modeParts = [
      profile.modeNote || '',
      offHandRes.note ? offHandRes.note : '',
      limbImpRes.total > 0 ? `Limb Imp −${limbImpRes.total}` : '',
    ].filter(Boolean);
    const modeTag = modeParts.length > 0 ? ` [${modeParts.join(' · ')}]` : '';
    const comboTag = parsed.combination ? ' [Combo +1D]' : multiPenalty > 0 ? ` [+${multiPenalty}D]` : '';
    const tgtName = stepTarget ? stepTarget.name : 'Custom Target';

    // Determine Hit Location up-front if needed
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

    // Consume chosen active defense if defender spent one against this attack!
    if (stepTarget && chosenDefense) {
      const spentId = chosenDefense.id;
      session = {
        ...session,
        combatants: session.combatants.map((c) => {
          if (c.id !== stepTarget.id) return c;
          const nextDefs = (c.activeDefenses || []).map((d) =>
            d.id === spentId ? { ...d, used: true } : d
          );
          return syncLegacyDefenseSummary({ ...c, activeDefenses: nextDefs });
        }),
      };
    }

    // Resolve via canonical resolveBlockParryOutcome when defender used an Active Defense!
    const dmgClassChar: 'L' | 'C' | 'N' =
      profile.dmgType === 'LT' ? 'L' : profile.dmgType === 'Comb' ? 'C' : 'N';
    const blockParryRes =
      stepTarget && chosenDefense
        ? resolveBlockParryOutcome({
            attackEffSkill: check.effectiveSkill,
            attackRoll: check.roll,
            baseDefense: defBreak.effectiveBaseDef + extraModsTotal,
            modifiedDefense: check.effectiveDifficulty,
            incomingDv: profile.dv,
            incomingDmgClass: dmgClassChar,
            isIncomingUnarmed: profile.isUnarmed,
            defense: chosenDefense,
            targetLocArmor: stepTarget.armorSoak ?? 0,
            blockingLimbArmor: stepTarget.armorSoak ?? 0,
            defenderPainTolerance: stepTarget.painTolerance ?? 0,
            attackerLimbArmor: currentAttacker.armorSoak ?? 0,
          })
        : null;

    if (blockParryRes && stepTarget && chosenDefense) {
      // Handle all 5 canonical Block / Shield / Parry / "Ow!" outcomes!
      const defNameTag = chosenDefense.label;
      if (blockParryRes.outcome === 'miss_base') {
        let owLine = '';
        if (blockParryRes.owTriggered && blockParryRes.owDamageToAttacker > 0) {
          const atkLimbKey = chosenLimb && chosenLimb !== 'both_arms' && chosenLimb !== 'none' ? chosenLimb : 'rArm';
          const owWpnDmgType: 'LT' | 'NL' | 'Comb' =
            chosenDefense.weaponDmgClass === 'N' ? 'NL' : chosenDefense.weaponDmgClass === 'C' ? 'Comb' : 'LT';
          const owApplied = await applyDamageToRecipient({
            recipient: currentAttacker,
            dv: chosenDefense.weaponDv || blockParryRes.owDamageToAttacker,
            dmgType: owWpnDmgType,
            locKey: atkLimbKey,
            locLabel: `${atkLimbKey} ("Ow!" vs ${defNameTag})`,
            special: 'normal',
            activeSeg,
            sourceLabel: `${stepTarget.name}'s ${defNameTag} ("Ow!")`,
          });
          owLine = `\n└ 💥 **"Ow!" (p. 57):** ${blockParryRes.summary}\n└ ${owApplied}`;
        }
        resultLines.push(
          `❌ **${profile.label}**${modeTag}${comboTag} vs **${tgtName}**: ${rollTxt} → **Miss**${owLine}`
        );
        logSummaryParts.push(`${profile.label} missed ${tgtName}`);
      } else if (blockParryRes.outcome === 'parried_clean') {
        let owLine = '';
        if (blockParryRes.owTriggered && blockParryRes.owDamageToAttacker > 0) {
          const atkLimbKey = chosenLimb && chosenLimb !== 'both_arms' && chosenLimb !== 'none' ? chosenLimb : 'rArm';
          const owWpnDmgType: 'LT' | 'NL' | 'Comb' =
            chosenDefense.weaponDmgClass === 'N' ? 'NL' : chosenDefense.weaponDmgClass === 'C' ? 'Comb' : 'LT';
          const owApplied = await applyDamageToRecipient({
            recipient: currentAttacker,
            dv: chosenDefense.weaponDv || blockParryRes.owDamageToAttacker,
            dmgType: owWpnDmgType,
            locKey: atkLimbKey,
            locLabel: `${atkLimbKey} ("Ow!" vs ${defNameTag})`,
            special: 'normal',
            isGraze: blockParryRes.owTier === 'graze',
            isHalfHit: blockParryRes.owTier === 'half',
            activeSeg,
            sourceLabel: `${stepTarget.name}'s ${defNameTag} ("Ow!")`,
          });
          owLine = `\n└ 💥 **"Ow!" (p. 57):** ${owApplied}`;
        }
        resultLines.push(
          `⚔️ **${profile.label}**${modeTag}${comboTag} vs **${tgtName}**: ${rollTxt} → **Parried Cleanly (${defNameTag}, 0 dmg)!**${owLine}`
        );
        logSummaryParts.push(`${profile.label} parried by ${tgtName}`);
      } else if (blockParryRes.outcome === 'unarmed_block_limb_hit') {
        // Unarmed Block intercepts attack: blocking limb takes incoming DV minus limb armor scaled by CORPS Graze over Base Defense!
        const blkLimbKey =
          chosenDefense.limb && chosenDefense.limb !== 'both_arms'
            ? chosenDefense.limb
            : 'rArm';
        const blkDmgLine = await applyDamageToRecipient({
          recipient: stepTarget,
          dv: profile.dv,
          dmgType: profile.dmgType,
          locKey: blkLimbKey,
          locLabel: `${blkLimbKey} (Blocking Limb)`,
          special: profile.special,
          isGraze: blockParryRes.damageTier === 'graze',
          isHalfHit: blockParryRes.damageTier === 'half',
          isThrusting: profile.isThrusting,
          activeSeg,
          sourceLabel: `${currentAttacker.name}'s ${profile.label} (Blocked)`,
        });
        resultLines.push(
          `🛡️ **${profile.label}**${modeTag}${comboTag} vs **${tgtName}**: ${rollTxt} → **Blocked (${defNameTag} — ${blockParryRes.damageTier.toUpperCase()} to Blocking Limb)**\n└ ${blkDmgLine}`
        );
        logSummaryParts.push(`${profile.label} unarmed-blocked by ${tgtName} (limb ${blockParryRes.damageTier})`);
      } else if (blockParryRes.outcome === 'shield_or_weapon_blocked') {
        let extraOverflow = '';
        if (blockParryRes.defenderDamageTarget === 'blocking_limb' && blockParryRes.defenderDamage > 0) {
          const shLimbKey =
            chosenDefense.limb && chosenDefense.limb !== 'both_arms'
              ? chosenDefense.limb
              : 'lArm';
          const overflowLine = await applyDamageToRecipient({
            recipient: stepTarget,
            dv: blockParryRes.defenderDamage + (stepTarget.armorSoak ?? 0),
            dmgType: profile.dmgType,
            locKey: shLimbKey,
            locLabel: `${shLimbKey} (Shield Arm Overflow)`,
            special: profile.special,
            activeSeg,
            sourceLabel: `${currentAttacker.name}'s ${profile.label} (Shield Penetrated)`,
          });
          extraOverflow = `\n└ 🛡️➡️💥 **Shield Penetrated:** ${overflowLine}`;
        }
        let owLine = '';
        if (blockParryRes.owTriggered && blockParryRes.owDamageToAttacker > 0) {
          const atkLimbKey = chosenLimb && chosenLimb !== 'both_arms' && chosenLimb !== 'none' ? chosenLimb : 'rArm';
          const owWpnDmgType: 'LT' | 'NL' | 'Comb' =
            chosenDefense.weaponDmgClass === 'N' ? 'NL' : chosenDefense.weaponDmgClass === 'C' ? 'Comb' : 'LT';
          const owApplied = await applyDamageToRecipient({
            recipient: currentAttacker,
            dv: chosenDefense.weaponDv || blockParryRes.owDamageToAttacker,
            dmgType: owWpnDmgType,
            locKey: atkLimbKey,
            locLabel: `${atkLimbKey} ("Ow!" vs ${defNameTag})`,
            special: 'normal',
            isGraze: blockParryRes.owTier === 'graze',
            isHalfHit: blockParryRes.owTier === 'half',
            activeSeg,
            sourceLabel: `${stepTarget.name}'s ${defNameTag} ("Ow!")`,
          });
          owLine = `\n└ 💥 **"Ow!" (p. 57):** ${owApplied}`;
        }
        resultLines.push(
          `🛡️ **${profile.label}**${modeTag}${comboTag} vs **${tgtName}**: ${rollTxt} → **${blockParryRes.summary}**${extraOverflow}${owLine}`
        );
        logSummaryParts.push(`${profile.label} blocked by ${tgtName}'s ${defNameTag}`);
      } else {
        // hit_bypassed! Standard Graze/Half/Full hit on target hit location!
        const isGraze = blockParryRes.damageTier === 'graze';
        const isHalfHit = blockParryRes.damageTier === 'half';
        const hitTierTag = isGraze ? 'GRAZE' : isHalfHit ? 'HALF HIT' : 'HIT';
        const extraDamage = !isGraze && extraDiff > 0 ? { amount: extraDiff, type: extraType } : undefined;
        const dmgLine = await applyDamageToRecipient({
          recipient: stepTarget,
          dv: profile.dv,
          dmgType: profile.dmgType,
          locKey: resolvedLocKey,
          locLabel: resolvedLocLabel,
          special: profile.special,
          extraDamage,
          isGraze,
          isHalfHit,
          isThrusting: profile.isThrusting,
          activeSeg,
          locRollNote,
          sourceLabel: `${currentAttacker.name} hit`,
        });
        resultLines.push(
          `💥 **${profile.label}**${kiTag}${modeTag}${comboTag} vs **${tgtName}** *(bypassed ${defNameTag})*: ${rollTxt} → **${hitTierTag}** (DV ${profile.dv} ${profile.dmgType})\n└ ${dmgLine}`
        );
        logSummaryParts.push(`${profile.label} bypassed ${defNameTag} on ${tgtName}`);
      }
    } else if (check.outcome === 'failure' || check.outcome === 'impossible') {
      resultLines.push(
        `❌ **${profile.label}**${modeTag}${comboTag} vs **${tgtName}**: ${rollTxt} → **Miss**`
      );
      logSummaryParts.push(`${profile.label} missed ${tgtName}`);
    } else {
      // Unblocked Hit! Keep full DV for armor penetration; Half Hit halves penetrating DV AFTER armor soak!
      const isGraze = check.damageTier === 'graze';
      const isHalfHit = check.damageTier === 'half';
      const hitTierTag = isGraze ? 'GRAZE' : isHalfHit ? 'HALF HIT' : 'HIT';
      const extraDamage = !isGraze && extraDiff > 0 ? { amount: extraDiff, type: extraType } : undefined;

      let dmgLine = isGraze
        ? `Graze (DV ${profile.dv} vs armor → 1 ${profile.dmgType} if penetrated) → **${resolvedLocLabel}**${locRollNote}`
        : isHalfHit
          ? `Half Hit (DV ${profile.dv} vs armor → ⌈pen/2⌉ ${profile.dmgType}) → **${resolvedLocLabel}**${locRollNote}`
          : `DV **${profile.dv} ${profile.dmgType}** → **${resolvedLocLabel}**${locRollNote}`;

      if (stepTarget) {
        dmgLine = await applyDamageToRecipient({
          recipient: stepTarget,
          dv: profile.dv,
          dmgType: profile.dmgType,
          locKey: resolvedLocKey,
          locLabel: resolvedLocLabel,
          special: profile.special,
          extraDamage,
          isGraze,
          isHalfHit,
          isThrusting: profile.isThrusting,
          activeSeg,
          locRollNote,
          sourceLabel: `${currentAttacker.name} hit`,
        });
      }

      resultLines.push(
        `💥 **${profile.label}**${kiTag}${modeTag}${comboTag} vs **${tgtName}**: ${rollTxt} → **${hitTierTag}** (DV ${profile.dv} ${profile.dmgType})\n└ ${dmgLine}`
      );
      logSummaryParts.push(`${profile.label} hit ${tgtName} (${profile.dv} ${profile.dmgType})`);
    }

    // Advance attacker's action counter, clear Ki if used, and schedule nextActionSegment
    actionsInCombo++;
    const nextSeg = parsed.combination
      ? postComboNextSeg
      : activeSeg - 2 < 0
        ? null
        : activeSeg - 2;
    session = {
      ...session,
      combatants: sortCorpsCombatants(
        session.combatants.map((c) =>
          c.id === attacker!.id
            ? {
                ...c,
                actionsTakenThisTurn: c.actionsTakenThisTurn + 1,
                nextActionSegment: nextSeg,
                pendingCombo: null,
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

  if (parsed.combination && !interruptedBy) {
    const afterAttacker = session.combatants.find((c) => c.id === attacker!.id);
    const totalActs = afterAttacker?.actionsTakenThisTurn ?? actionsBeforeSequence + actionsInCombo;
    const nextDiffPen = computeMultiActionDiffPenalty(totalActs);
    const nextTxt = postComboNextSeg === null ? 'Done for second' : `Seg **${postComboNextSeg}**`;
    resultLines.push(
      `⏱️ **Combo Complete (Seg ${execSeg}):** Counted as **${actionsInCombo} action${actionsInCombo === 1 ? '' : 's'}** (Total **${totalActs}** → **+${nextDiffPen} Diff** on next action) · Next eligible: ${nextTxt}`
    );
  }

  if (logSummaryParts.length > 0) {
    session = {
      ...session,
      log: [
        makeLogEntry(session, attacker.name, logSummaryParts.join(' → ')),
        ...(session.log || []),
      ].slice(0, 60),
    };
  }

  if (parsed.endTurn && !interruptedBy) {
    const curSegNow = session.currentSegment;
    const othersStillOnSeg = getActiveSegmentActors(session).filter((c) => c.id !== attacker!.id);
    if (othersStillOnSeg.length === 0) {
      const adv = advanceCorpsSegmentOrRound(session, { jumpToNextActiveSegment: true });
      session = adv.session;
      if (adv.wrappedNewSecond) {
        resultLines.push(
          `⏭️ Everyone on **Seg ${curSegNow}** finished!\n⏱️ **Second ${session.round} begins** (+1s → ${formatCombatClock(session.elapsedSeconds)}) · Top Seg **${session.currentSegment}**`
        );
      } else {
        resultLines.push(
          `⏭️ Everyone on **Seg ${curSegNow}** finished → Advancing to **Seg ${session.currentSegment}**.`
        );
      }
    } else {
      resultLines.push(
        `⏭️ **${attacker.name}** finished their turn · Still waiting on **${othersStillOnSeg.map((a) => a.name).join(', ')}** (Seg **${curSegNow}**).`
      );
    }
  } else if (!interruptedBy) {
    const prevSeg = session.currentSegment;
    session = autoAdvanceEmptySegmentWithinRound(session);
    if (session.currentSegment !== prevSeg) {
      resultLines.push(
        `⏭️ Everyone on **Seg ${prevSeg}** finished → Advancing to **Seg ${session.currentSegment}**.`
      );
    }
  }

  const titlePrefix =
    parsed.combination || parsed.steps.length > 1
      ? `⚔️ ${attacker.name} — ${parsed.combination ? 'Combo' : 'Sequence'}`
      : `⚔️ ${attacker.name} — ${parsed.steps[0]?.label || 'Turn Ended'}`;

  saveChannelCombatSession(channelId, session, linkKey, {
    label: `${attacker.name}: ${opts.actions.trim() || 'Turn Ended'}`,
    sheetMutations: sequenceSheetMutations,
  });

  const baseReply = formatCompactActionReply(
    session,
    discordUserId,
    titlePrefix,
    resultLines.length > 0 ? resultLines : [`⏭️ **${attacker.name}** ended their turn.`],
    hasAttack ? 0xdc2626 : 0x0284c7
  );

  const resolvedStunPrompt = pendingStunPrompt as PendingStunWilPrompt | null;
  if (resolvedStunPrompt) {
    const mention = resolvedStunPrompt.targetOwnerUid
      ? `<@${resolvedStunPrompt.targetOwnerUid}> `
      : '';
    const sp = resolvedStunPrompt;
    return {
      ...baseReply,
      content: `${mention}💫 **${sp.targetName}** must roll **Stun / Shock (Diff ${sp.choice.stunDiff})** — choose which WIL to use:`,
      components: [
        {
          type: 1,
          components: sp.choice.wilOptions.slice(0, 5).map((opt, idx) => ({
            type: 2,
            style: opt.delta > 0 ? 3 : opt.delta < 0 ? 4 : 1,
            custom_id: `corps_stun_wil:${sp.id}:${idx}`,
            label: opt.label.slice(0, 80),
          })),
        },
      ],
    };
  }

  return baseReply;
}

/**
 * Automatically fire any queued CORPS Combination Maneuvers whose targetSeg >= currentSegment
 * (never misses/strands a queued combo!) and reloads the full PC sheet before executing.
 */
export async function resolveDuePendingCombos(opts: {
  channelId: string;
  botToken?: string;
  linkKey?: string;
}): Promise<string[]> {
  const summaries: string[] = [];
  const botToken = (opts.botToken ?? process.env.DISCORD_BOT_TOKEN ?? '').trim();
  for (let guard = 0; guard < 8; guard++) {
    const session = getChannelCombatSession(opts.channelId);
    if (!session || !session.active || session.phase !== 'in_progress') break;
    const due = session.combatants.find(
      (c) =>
        c.status !== 'dead' &&
        c.status !== 'unconscious' &&
        c.status !== 'fled' &&
        c.pendingCombo &&
        c.pendingCombo.targetSeg >= session.currentSegment
    );
    if (!due || !due.pendingCombo) break;
    const pc = due.pendingCombo;
    // Clear pendingCombo and ensure nextActionSegment matches currentSegment before executing
    saveChannelCombatSession(
      opts.channelId,
      {
        ...session,
        combatants: session.combatants.map((c) =>
          c.id === due.id
            ? { ...c, pendingCombo: null, nextActionSegment: session.currentSegment }
            : c
        ),
      },
      pc.linkKey || opts.linkKey,
      { skipHistory: true }
    );
    const loadedPc =
      due.role === 'pc' && due.ownerUid && due.charId
        ? await loadPcSheetForCombatant(due, botToken)
        : null;
    const comboReply = await executeDiscordCombatSequence({
      channelId: opts.channelId,
      discordUserId: pc.ownerDiscordId,
      linkKey: loadedPc?.linkKey || pc.linkKey || opts.linkKey,
      botToken,
      char: loadedPc?.char ?? null,
      actions: pc.actions,
      combination: true,
      targetQuery: pc.targetQuery ?? null,
      hitLocation: pc.hitLocation ?? null,
      extraDiff: pc.extraDiff ?? null,
      extraType: pc.extraType ?? null,
      hitModOverride: pc.hitModOverride ?? null,
      miscDiff: pc.miscDiff ?? null,
      endTurn: Boolean(pc.endTurn),
      skipPopup: true,
      forcedTargetId: pc.forcedTargetId ?? null,
      actorNameOverride: due.name,
      executingPendingCombo: true,
      fightMode: pc.fightMode,
    });
    const desc =
      comboReply.embeds && comboReply.embeds[0] && typeof comboReply.embeds[0].description === 'string'
        ? comboReply.embeds[0].description.split('\n\n')[0]
        : comboReply.content || `Combo resolved for **${due.name}**!`;
    summaries.push(`⚡ **Queued Combo Fired on Seg ${session.currentSegment} (${due.name}):**\n${desc}`);
  }
  return summaries;
}

// ── NEW COMMANDS: /combat stun, /combat shock, /combat defense, END COMBAT TURN (+1s) ──

export function executeDiscordCombatStun(opts: {
  channelId: string;
  discordUserId: string;
  linkKey?: string;
  char: SyncedDiscordCharacter | null;
  damageAfterPain: number;
  location?: string | null;
  wilOverride?: number | null;
  actorNameOverride?: string | null;
}): DiscordCombatReply {
  const { channelId, discordUserId, linkKey, char, damageAfterPain, location, wilOverride, actorNameOverride } = opts;
  const session = getChannelCombatSession(channelId);
  const target = session?.active
    ? findMyCombatant(session, discordUserId, char, actorNameOverride)
    : undefined;
  const vitals = char ? extractCharVitals(char) : null;
  const baseWil = Math.max(1, Math.round(wilOverride ?? target?.wilAttr ?? vitals?.wil ?? 5));
  const locKey = (location || 'torso').trim();
  const stunCalc = computeCorpsStunDifficulty(damageAfterPain, locKey);

  if (stunCalc.difficulty <= 0) {
    return {
      embeds: [
        {
          title: `💫 ${target?.name || char?.name || 'Combatant'} — Stun Check`,
          description: `**${stunCalc.note}** — No Stun check required!`,
          color: 0x10b981,
        },
      ],
    };
  }

  const res = resolveStunCheckRoll({
    effWil: baseWil,
    baseWil,
    stunWilMod: 0,
    stunWilModSource: wilOverride ? 'Manual WIL' : null,
    stunDiff: stunCalc.difficulty,
  });

  if ((!res.stunPenalty && !res.koDurationLabel) || !session || !session.active || !target) {
    return {
      embeds: [
        {
          title: `💫 ${target?.name || char?.name || 'Combatant'} — Stun Check (${locKey})`,
          description: `${stunCalc.note}\n${res.line}`,
          color: res.koDurationLabel ? 0x991b1b : res.stunPenalty > 0 ? 0xd97706 : 0x10b981,
        },
      ],
    };
  }

  pruneInteractiveDrafts();
  const promptId = crypto.randomBytes(5).toString('hex');
  stunApplyPrompts.set(promptId, {
    id: promptId,
    channelId,
    ownerDiscordId: discordUserId,
    linkKey,
    targetCombatantId: target.id,
    targetName: target.name,
    stunPenalty: res.stunPenalty,
    koDurationLabel: res.koDurationLabel,
    rollSummary: res.line,
    createdAt: Date.now(),
    resolved: false,
  });

  const buttons: Array<Record<string, unknown>> = res.koDurationLabel
    ? [
        {
          type: 2,
          style: 4,
          custom_id: `corps_stun_apply:${promptId}:ko`,
          label: `💫 Apply KO (${res.koDurationLabel})`,
        },
        {
          type: 2,
          style: 2,
          custom_id: `corps_stun_apply:${promptId}:dismiss`,
          label: 'Dismiss',
        },
      ]
    : [
        {
          type: 2,
          style: 1,
          custom_id: `corps_stun_apply:${promptId}:next`,
          label: `⚡ Apply (+${res.stunPenalty}D, Ends Next Round)`,
        },
        {
          type: 2,
          style: 3,
          custom_id: `corps_stun_apply:${promptId}:this`,
          label: `⚡ Apply (+${res.stunPenalty}D, Ends This Round)`,
        },
        {
          type: 2,
          style: 2,
          custom_id: `corps_stun_apply:${promptId}:dismiss`,
          label: 'Dismiss',
        },
      ];

  return {
    embeds: [
      {
        title: `💫 ${target.name} — Stun Check (${locKey})`,
        description: `${stunCalc.note}\n${res.line}\n\nChoose whether to add this Stun/KO to **Second ${session.round}**:`,
        color: res.koDurationLabel ? 0x991b1b : 0xd97706,
      },
    ],
    components: [{ type: 1, components: buttons }],
  };
}

export function executeDiscordCombatShock(opts: {
  channelId: string;
  discordUserId: string;
  linkKey?: string;
  char: SyncedDiscordCharacter | null;
  amount: number;
  location?: string | null;
  actorNameOverride?: string | null;
}): DiscordCombatReply {
  const { channelId, discordUserId, linkKey, char, amount, location, actorNameOverride } = opts;
  const session = getChannelCombatSession(channelId);
  if (!session || !session.active) {
    return {
      ephemeral: true,
      content: 'No active combat in this channel. Start one with `/combat start`!',
    };
  }
  const target = findMyCombatant(session, discordUserId, char, actorNameOverride);
  if (!target) {
    return {
      ephemeral: true,
      content: 'Could not find your combatant in this encounter. Join with `/corps init` or pass `character:`.',
    };
  }
  const addVal = Math.max(1, Math.min(10, Math.round(Number(amount) || 1)));
  const acc = accumulateCorpsSeverity(
    target.turnShockHighest ?? target.turnShockValue ?? 0,
    target.turnShockHitCount ?? ((target.turnShockValue ?? 0) > 0 ? 1 : 0),
    addVal,
    10
  );
  const locKey = (location || '').trim();
  const nextLocImp = locKey ? mergeCombatantLocImp(target.locImp, locKey, addVal) : target.locImp;

  const nextSession: CorpsCombatSession = {
    ...session,
    combatants: session.combatants.map((c) =>
      c.id === target.id
        ? {
            ...c,
            turnShock: true,
            turnShockHighest: acc.highest,
            turnShockHitCount: acc.count,
            turnShockValue: acc.total,
            locImp: nextLocImp,
          }
        : c
    ),
    log: [
      makeLogEntry(
        session,
        target.name,
        `Manual Shock +${acc.delta} → Total ${acc.total}${locKey ? ` (${locKey})` : ''}.`
      ),
      ...(session.log || []),
    ].slice(0, 60),
  };
  saveChannelCombatSession(channelId, nextSession, linkKey, {
    label: `${target.name}: Shock +${acc.delta} → ${acc.total}`,
  });

  return formatCompactActionReply(
    nextSession,
    discordUserId,
    `⚡ ${target.name} — Turn Shock Applied`,
    [
      `⚡ **Shock +${acc.delta} → Total ${acc.total}** *(input ${addVal}${locKey ? ` · ${locKey}` : ''} · highest ${acc.highest}, hits ×${acc.count} · clears next second)*`,
    ],
    0xd97706
  );
}

export async function executeDiscordCombatDefenseSlash(opts: {
  channelId: string;
  discordUserId: string;
  linkKey?: string;
  botToken?: string;
  char: SyncedDiscordCharacter | null;
  mode: string;
  detail?: string | null;
  count?: number | null;
  amount?: number | null;
  limb?: CorpsLimbChoice | null;
  weapon?: string | null;
  calledLocation?: string | null;
  combo?: boolean;
  endTurn?: boolean;
  actorNameOverride?: string | null;
}): Promise<DiscordCombatReply> {
  const { channelId, discordUserId, linkKey, botToken, char, mode, amount, limb, weapon, calledLocation, combo, endTurn, actorNameOverride } = opts;
  const m = mode.toLowerCase();
  const session = getChannelCombatSession(channelId);
  if (!session || !session.active) {
    return {
      ephemeral: true,
      content: 'No active combat in this channel. Start one with `/combat start`!',
    };
  }
  const actor = findMyCombatant(session, discordUserId, char, actorNameOverride);
  if (!actor) {
    return {
      ephemeral: true,
      content: 'You are not in this combat yet. Join first with `/corps init`!',
    };
  }

  // Variable Dodge / Martial Dodge / Retreat
  if (m === 'dodge' || m === 'martial_dodge' || m === 'retreat') {
    const turnBlock = checkCombatantTurnEligibility(session, actor, { allowHeldInterrupt: true });
    if (turnBlock) return turnBlock;
    const defMode: CorpsCombatDefenseMode =
      m === 'martial_dodge' ? 'martial_dodge' : m === 'retreat' ? 'retreat' : 'dodge';
    const maxDodge =
      defMode === 'martial_dodge'
        ? Math.max(computeAglApt(actor.aglAttr), Math.round((actor.dodgeSkill || 0) / 2))
        : computeAglApt(actor.aglAttr);
    const chosenAmt =
      defMode === 'retreat'
        ? actor.dodgeAllocated ?? 0
        : typeof amount === 'number' && Number.isFinite(amount)
          ? Math.max(0, Math.min(maxDodge, Math.round(amount)))
          : maxDodge;
    const nextSeg = session.currentSegment - 2 < 0 ? null : session.currentSegment - 2;
    let nextSession: CorpsCombatSession = {
      ...session,
      combatants: sortCorpsCombatants(
        session.combatants.map((c) =>
          c.id === actor.id
            ? {
                ...c,
                defenseMode: defMode,
                dodgeAllocated: chosenAmt,
                retreatActive: defMode === 'retreat' ? true : c.retreatActive,
                dodgeCarriedOver: false,
                lastActionKind: 'dodge' as const,
                holdingAction: true,
                actionsTakenThisTurn: c.actionsTakenThisTurn + 1,
                nextActionSegment: nextSeg,
              }
            : c
        )
      ),
      log: [
        makeLogEntry(
          session,
          actor.name,
          `${defMode.replace('_', ' ')}${defMode !== 'retreat' ? ` (+${chosenAmt})` : ''}`
        ),
        ...(session.log || []),
      ].slice(0, 60),
    };
    if (endTurn) {
      nextSession = autoAdvanceEmptySegmentWithinRound(nextSession);
    }
    saveChannelCombatSession(channelId, nextSession, linkKey, {
      label: `${actor.name}: ${defMode}`,
    });
    const after = nextSession.combatants.find((c) => c.id === actor.id)!;
    const defs = computeCombatantDefenses(after);
    return formatCompactActionReply(
      nextSession,
      discordUserId,
      `🛡️ ${actor.name} — ${defMode.replace('_', ' ').toUpperCase()}${defMode !== 'retreat' ? ` (+${chosenAmt}/${maxDodge})` : ''}`,
      [
        `Active Defense: **${defs.summary}** · Mod Def **${defs.modifiedDef}** · Attack Penalty **−${defs.attackPenaltyFromDefense}** *(carries into next second until AGL Apt segment)*`,
      ]
    );
  }

  // Block / Called Block / Parry / Called Parry with Active Defenses stack!
  if (m === 'block' || m === 'called_block' || m === 'parry' || m === 'called_parry') {
    const turnBlock = checkCombatantTurnEligibility(session, actor, {
      allowHeldInterrupt: true,
      allowFreeCarryOverBlock: true,
    });
    if (turnBlock) return turnBlock;
    const usedFree = Boolean(actor.freeCarryOverBlock && !combo);
    const defEntry = buildActiveDefenseEntryForActor({
      actor,
      char,
      kind: m as 'block' | 'called_block' | 'parry' | 'called_parry',
      weaponQuery: weapon || (m === 'block' || m === 'parry' ? opts.detail : undefined),
      calledLocation: calledLocation || (m === 'called_block' || m === 'called_parry' ? opts.detail || 'torso' : undefined),
      limb: limb || undefined,
      comboPenalty: Boolean(combo),
      carryOver: usedFree,
    });
    const nextSeg = usedFree
      ? actor.nextActionSegment
      : session.currentSegment - 2 < 0
        ? null
        : session.currentSegment - 2;
    let nextSession: CorpsCombatSession = {
      ...session,
      combatants: sortCorpsCombatants(
        session.combatants.map((c) => {
          if (c.id !== actor.id) return c;
          return syncLegacyDefenseSummary({
            ...c,
            activeDefenses: [...(c.activeDefenses || []), defEntry],
            freeCarryOverBlock: false,
            holdingAction: true,
            lastActionKind: 'block' as const,
            actionsTakenThisTurn: usedFree ? c.actionsTakenThisTurn : c.actionsTakenThisTurn + 1,
            nextActionSegment: nextSeg,
          });
        })
      ),
      log: [
        makeLogEntry(
          session,
          actor.name,
          `${usedFree ? 'Free carry-over ' : ''}${defEntry.label}${defEntry.comboPenalty ? ' (Combo −1)' : ''}`
        ),
        ...(session.log || []),
      ].slice(0, 60),
    };
    if (endTurn) {
      nextSession = autoAdvanceEmptySegmentWithinRound(nextSession);
    }
    saveChannelCombatSession(channelId, nextSession, linkKey, {
      label: `${actor.name}: ${defEntry.label}`,
    });
    const after = nextSession.combatants.find((c) => c.id === actor.id)!;
    const bonusInfo = computeActiveDefenseBonus(defEntry, defEntry.calledLocation);
    const defs = computeCombatantDefenses(after, defEntry.calledLocation, {
      selectedDefenseId: defEntry.id,
    });
    const defLabel = defEntry.label || defEntry.kind;
    return formatCompactActionReply(
      nextSession,
      discordUserId,
      `⚔️ ${actor.name} — ${defLabel}`,
      [
        `Bonus **+${bonusInfo.bonus}** (${bonusInfo.note}) → Mod Def **${defs.modifiedDef}** · Active Stack: **${(after.activeDefenses || []).filter((d) => !d.used).length}**`,
      ]
    );
  }

  // Fallback to existing command handling for ki, hold, aim, stance, cond
  const detail = (opts.detail || '').trim();
  if (m === 'ki') {
    if (detail.toLowerCase() === 'reset' || detail.toLowerCase() === 'off' || detail === '0') {
      return executeDiscordCombatCommand({
        channelId,
        discordUserId,
        linkKey,
        botToken,
        char,
        args: 'ki reset',
        actorNameOverride,
      });
    }
    return executeDiscordCombatSequence({
      channelId,
      discordUserId,
      linkKey,
      botToken,
      char,
      actions: `Gather Ki x${Math.max(1, Math.min(12, opts.count ?? 1))}`,
      endTurn,
      skipPopup: true,
      actorNameOverride,
    });
  }
  return executeDiscordCombatCommand({
    channelId,
    discordUserId,
    linkKey,
    botToken,
    char,
    args: `${m} ${detail}`.trim(),
    actorNameOverride,
  });
}

export async function executeDiscordCombatEndTurnFull(opts: {
  channelId: string;
  discordUserId: string;
  linkKey?: string;
  botToken?: string;
}): Promise<DiscordCombatReply> {
  const { channelId, discordUserId, linkKey, botToken } = opts;
  const session = getChannelCombatSession(channelId);
  if (!session || !session.active) {
    return {
      ephemeral: true,
      content: 'No active combat in this channel.',
    };
  }
  if (session.phase === 'awaiting_skills' || session.phase === 'setup') {
    return {
      ephemeral: true,
      content: 'Combat hasn\'t started Second 1 yet! Run `/combat go` first.',
    };
  }
  const prevRound = session.round;
  const res = endCorpsCombatTurn(session);
  const nextSession: CorpsCombatSession = {
    ...res.session,
    log: [
      makeLogEntry(
        res.session,
        'Combat',
        `Ended Combat Turn (Second ${prevRound} → Second ${res.session.round}, +1s).`
      ),
      ...(res.session.log || []),
    ].slice(0, 60),
  };
  saveChannelCombatSession(channelId, nextSession, linkKey, {
    label: `End Combat Turn → Sec ${nextSession.round}`,
  });

  const fired = await resolveDuePendingCombos({ channelId, botToken, linkKey });
  const latest = getChannelCombatSession(channelId) ?? nextSession;
  const headline = [
    `⏭️ **Second ${prevRound} ended → Second ${latest.round} begins!** (+1s · Clock **${formatCombatClock(latest.elapsedSeconds)}**)`,
    ...(fired.length > 0 ? ['', ...fired] : []),
  ].join('\n');
  return formatCombatBoardEmbed(latest, discordUserId, headline);
}

// ── COMPONENT & MODAL HANDLERS (PARTY SCOPE + ATTACK POPUP + NEW PROMPTS) ───

export async function handleCombatComponentInteraction(opts: {
  channelId: string;
  discordUserId: string;
  customId: string;
  values?: string[];
  botToken?: string;
}): Promise<DiscordCombatReply | null> {
  const { channelId, discordUserId, customId, values, botToken } = opts;

  // 0) End Combat Turn (+1s) Button on Board / Turn Embeds
  if (customId === 'corps_cbt_end_turn') {
    const reply = await executeDiscordCombatEndTurnFull({
      channelId,
      discordUserId,
      botToken,
    });
    return { ...reply, ephemeral: Boolean(reply.ephemeral), updateMessage: false };
  }

  // 0b) Hurt-Limb Chooser Buttons: corps_limb_pick:<promptId>:<limb>
  if (customId.startsWith('corps_limb_pick:')) {
    const parts = customId.split(':');
    const promptId = parts[1] || '';
    const chosenLimb = (parts[2] || 'rArm') as CorpsLimbChoice;
    const prompt = limbPrompts.get(promptId);
    if (!prompt || prompt.resolved) {
      return {
        ephemeral: true,
        updateMessage: true,
        content: 'That limb selection expired.',
        embeds: [],
        components: [],
      };
    }
    if (prompt.ownerDiscordId !== discordUserId) {
      return {
        ephemeral: true,
        content: 'Only the character performing this action can pick the limb.',
      };
    }
    prompt.resolved = true;
    limbPrompts.delete(promptId);

    const res = await executeDiscordCombatSequence({
      channelId: prompt.channelId || channelId,
      discordUserId,
      linkKey: prompt.linkKey,
      botToken,
      char: prompt.attackerChar,
      ...prompt.sequenceOpts,
      limbChoice: chosenLimb,
      skipPopup: true,
    });
    if (res.ephemeral) return res;
    const fired = await resolveDuePendingCombos({
      channelId: prompt.channelId || channelId,
      botToken,
      linkKey: prompt.linkKey,
    });
    return {
      ...res,
      content:
        fired.length > 0
          ? `${res.content ? `${res.content}\n\n` : ''}${fired.join('\n\n')}`.slice(0, 1950)
          : res.content,
      ephemeral: false,
      updateMessage: false,
    };
  }

  // 0c) Defender Block / Parry Picker Buttons: corps_def_pick:<promptId>:<defenseId|__none__>
  if (customId.startsWith('corps_def_pick:')) {
    const parts = customId.split(':');
    const promptId = parts[1] || '';
    const defId = parts.slice(2).join(':') || '__none__';
    const prompt = defensePickPrompts.get(promptId);
    if (!prompt || prompt.resolved) {
      return {
        ephemeral: true,
        updateMessage: true,
        content: 'That Block/Parry prompt was already resolved or expired.',
        components: [],
      };
    }
    const session = getChannelCombatSession(prompt.channelId || channelId);
    const isGm = Boolean(session?.gmUid && session.gmUid === discordUserId);
    const allowed =
      isGm ||
      !prompt.defenderOwnerUid ||
      prompt.defenderOwnerUid === discordUserId ||
      prompt.attackerDiscordId === discordUserId;
    if (!allowed) {
      return {
        ephemeral: true,
        content: `Only **${prompt.defenderName}**'s player or the GM can choose their defense.`,
      };
    }
    prompt.resolved = true;
    defensePickPrompts.delete(promptId);

    const res = await executeDiscordCombatSequence({
      channelId: prompt.channelId || channelId,
      discordUserId: prompt.attackerDiscordId,
      linkKey: prompt.linkKey,
      botToken,
      char: prompt.attackerChar,
      ...prompt.sequenceOpts,
      selectedDefenseId: defId,
      skipPopup: true,
    });
    if (res.ephemeral) return res;
    const fired = await resolveDuePendingCombos({
      channelId: prompt.channelId || channelId,
      botToken,
      linkKey: prompt.linkKey,
    });
    return {
      ...res,
      content:
        fired.length > 0
          ? `${res.content ? `${res.content}\n\n` : ''}${fired.join('\n\n')}`.slice(0, 1950)
          : res.content,
      ephemeral: false,
      updateMessage: false,
    };
  }

  // 0d) Marginal Auto-Hit Risk Roll Buttons: corps_risk_roll:<promptId>:<accept|risk>
  if (customId.startsWith('corps_risk_roll:')) {
    const parts = customId.split(':');
    const promptId = parts[1] || '';
    const choice = parts[2] === 'risk' ? 'risk' : 'accept';
    const prompt = riskRollPrompts.get(promptId);
    if (!prompt || prompt.resolved) {
      return {
        ephemeral: true,
        updateMessage: true,
        content: 'That Risk Roll prompt expired.',
        embeds: [],
        components: [],
      };
    }
    if (prompt.ownerDiscordId !== discordUserId) {
      return {
        ephemeral: true,
        content: 'Only the attacker can choose whether to accept or risk a 1d10 roll.',
      };
    }
    prompt.resolved = true;
    riskRollPrompts.delete(promptId);

    const res = await executeDiscordCombatSequence({
      channelId: prompt.channelId || channelId,
      discordUserId,
      linkKey: prompt.linkKey,
      botToken,
      char: prompt.attackerChar,
      ...prompt.sequenceOpts,
      riskDecision: choice,
      skipPopup: true,
    });
    const fired = await resolveDuePendingCombos({
      channelId: prompt.channelId || channelId,
      botToken,
      linkKey: prompt.linkKey,
    });
    return {
      ...res,
      content:
        fired.length > 0
          ? `${res.content ? `${res.content}\n\n` : ''}${fired.join('\n\n')}`.slice(0, 1950)
          : res.content,
      ephemeral: false,
      updateMessage: false,
    };
  }

  // 0e) Manual Stun Duration Apply Buttons: corps_stun_apply:<promptId>:<next|this|ko|dismiss>
  if (customId.startsWith('corps_stun_apply:')) {
    const parts = customId.split(':');
    const promptId = parts[1] || '';
    const decision = parts[2] || 'dismiss';
    const prompt = stunApplyPrompts.get(promptId);
    if (!prompt || prompt.resolved) {
      return {
        ephemeral: true,
        updateMessage: true,
        content: 'That Stun prompt was already handled or expired.',
        components: [],
      };
    }
    prompt.resolved = true;
    stunApplyPrompts.delete(promptId);

    if (decision === 'dismiss') {
      return {
        ephemeral: false,
        updateMessage: true,
        embeds: [
          {
            title: `💫 ${prompt.targetName} — Stun Roll (Not Added)`,
            description: `${prompt.rollSummary}\n*(Dismissed — combat state unchanged.)*`,
            color: 0x64748b,
          },
        ],
        components: [],
      };
    }

    const session = getChannelCombatSession(prompt.channelId || channelId);
    if (!session || !session.active) {
      return {
        ephemeral: true,
        updateMessage: true,
        content: 'Combat is no longer active in this channel.',
        components: [],
      };
    }

    const isKo = decision === 'ko' || Boolean(prompt.koDurationLabel);
    const endsNext = decision === 'next';
    const durationSec = endsNext ? 2 : 1;
    const condLabel = isKo
      ? `Knocked Out (${prompt.koDurationLabel})`
      : `Stunned (+${prompt.stunPenalty}D, ${endsNext ? 'ends next round' : 'ends this round'})`;

    const nextSession: CorpsCombatSession = {
      ...session,
      combatants: session.combatants.map((c) => {
        if (c.id !== prompt.targetCombatantId) return c;
        const nextConds: CorpsCombatCondition[] = [
          ...(c.conditions || []).filter((cd) => cd.kind !== 'stunned' && cd.kind !== 'unconscious'),
          {
            id: `stun_${Date.now().toString(36)}`,
            kind: isKo ? 'unconscious' : 'stunned',
            label: condLabel,
            penalty: isKo ? 0 : prompt.stunPenalty,
            remainingSec: isKo ? null : durationSec,
            note: isKo ? `KO ${prompt.koDurationLabel}` : `+${prompt.stunPenalty} Diff to all actions`,
          },
        ];
        return {
          ...c,
          status: isKo ? 'unconscious' : 'stunned',
          nextActionSegment: isKo ? null : c.nextActionSegment,
          conditions: nextConds,
        };
      }),
      log: [
        makeLogEntry(session, prompt.targetName, `Applied ${condLabel}.`),
        ...(session.log || []),
      ].slice(0, 60),
    };
    saveChannelCombatSession(prompt.channelId || channelId, nextSession, prompt.linkKey, {
      label: `${prompt.targetName}: ${condLabel}`,
    });

    return {
      ephemeral: false,
      updateMessage: true,
      embeds: [
        {
          title: `💫 ${prompt.targetName} — ${isKo ? 'KO Applied' : 'Stun Applied'}`,
          description: `${prompt.rollSummary}\n✅ Applied **${condLabel}** to **Second ${nextSession.round}**.`,
          color: isKo ? 0x991b1b : 0xd97706,
        },
      ],
      components: [],
    };
  }

  // 1c) Stun / Shock WIL Choice Buttons: corps_stun_wil:<promptId>:<optionIdx>
  if (customId.startsWith('corps_stun_wil:')) {
    const parts = customId.split(':');
    const promptId = parts[1] || '';
    const idx = parseInt(parts[2] || '0', 10);
    const prompt = stunPrompts.get(promptId);
    if (!prompt || prompt.resolved) {
      return {
        ephemeral: true,
        updateMessage: true,
        content: 'That Stun check was already resolved or expired.',
        components: [],
      };
    }
    const session = getChannelCombatSession(prompt.channelId || channelId);
    const isGm = Boolean(session?.gmUid && session.gmUid === discordUserId);
    if (prompt.targetOwnerUid && prompt.targetOwnerUid !== discordUserId && !isGm) {
      return {
        ephemeral: true,
        content: `Only **${prompt.targetName}**'s player (or the GM) can choose which WIL to roll.`,
      };
    }
    const chosen = prompt.choice.wilOptions[idx] ?? prompt.choice.wilOptions[0];
    prompt.resolved = true;
    stunPrompts.delete(promptId);

    const stunRes = resolveStunCheckRoll({
      effWil: chosen.wilValue,
      baseWil: prompt.choice.baseWil,
      stunWilMod: chosen.delta,
      stunWilModSource: chosen.source,
      stunDiff: prompt.choice.stunDiff,
    });

    if (session && session.active) {
      const newStatus: CorpsCombatantState['status'] | null = stunRes.koDurationLabel
        ? 'unconscious'
        : stunRes.stunPenalty > 0
          ? 'stunned'
          : null;
      if (newStatus) {
        const nextSession: CorpsCombatSession = {
          ...session,
          combatants: session.combatants.map((c) =>
            c.id === prompt.targetCombatantId
              ? {
                  ...c,
                  ...(prompt.sameSegment
                    ? {
                        deferredStatus: newStatus,
                        deferredImp: Math.min(10, (c.deferredImp ?? c.imp) + stunRes.stunPenalty),
                      }
                    : {
                        status: newStatus,
                        imp: Math.min(10, c.imp + stunRes.stunPenalty),
                        impairmentPenalty: Math.max(c.impairmentPenalty, Math.min(10, c.imp + stunRes.stunPenalty)),
                        nextActionSegment: newStatus === 'unconscious' ? null : c.nextActionSegment,
                      }),
                }
              : c
          ),
          log: [
            makeLogEntry(session, prompt.targetName, stunRes.line.replace(/[*`]/g, '')),
            ...(session.log || []),
          ].slice(0, 60),
        };
        saveChannelCombatSession(prompt.channelId || channelId, nextSession, prompt.targetLinkKey, {
          label: `${prompt.targetName}: Stun Roll`,
        });
      }
    }

    return {
      ephemeral: false,
      updateMessage: false,
      embeds: [
        {
          title: `💫 ${prompt.targetName} — Stun / Shock Check`,
          description: stunRes.line,
          color: stunRes.koDurationLabel ? 0x991b1b : stunRes.stunPenalty > 0 ? 0xd97706 : 0x10b981,
        },
      ],
    };
  }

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

    const reply = await createCombatSessionFromChoice({
      channelId: prompt.channelId || channelId,
      discordUserId,
      linkKey: prompt.linkKey,
      char: prompt.char,
      scope:
        scopeKind === 'party' ? 'party' : scopeKind === 'private' ? 'private' : 'solo',
      party,
      fightMode: prompt.fightMode,
      botToken,
    });
    return {
      ...reply,
      ephemeral: scopeKind === 'private' || Boolean(reply.ephemeral),
      updateMessage: false,
    };
  }

  // 1b) End Combat Confirmation Buttons: corps_cbt_end:<confirm|cancel>:<promptId>
  if (customId.startsWith('corps_cbt_end:')) {
    const parts = customId.split(':');
    const action = parts[1] || '';
    const promptId = parts[2] || '';
    const prompt = endPrompts.get(promptId);
    if (!prompt || prompt.resolved) {
      return {
        ephemeral: true,
        updateMessage: true,
        content: 'That end-combat confirmation expired.',
        embeds: [],
        components: [],
      };
    }
    if (prompt.ownerDiscordId !== discordUserId) {
      return {
        ephemeral: true,
        content: 'Only the person who ran `/combat end_combat` can confirm or cancel this.',
      };
    }
    prompt.resolved = true;
    endPrompts.delete(promptId);

    if (action === 'cancel') {
      return {
        ephemeral: true,
        updateMessage: true,
        content: 'Cancelled — combat continues! *(Tip: use `/combat end_turn` to end only your turn.)*',
        embeds: [],
        components: [],
      };
    }

    const session = getChannelCombatSession(prompt.channelId || channelId);
    if (!session || !session.active) {
      return {
        ephemeral: true,
        updateMessage: true,
        content: 'Combat was already ended.',
        embeds: [],
        components: [],
      };
    }
    const duration = formatCombatClock(session.elapsedSeconds);
    const rounds = session.round;
    clearChannelCombatSession(prompt.channelId || channelId, session, prompt.linkKey);
    return {
      ephemeral: false,
      updateMessage: false,
      embeds: [
        {
          title: '🏁 Combat Ended',
          description: `Concluded after **${rounds} second${rounds === 1 ? '' : 's'}** (⏱️ **${duration}** elapsed).\n_Accidental? Run \`/combat undo\` to reopen combat._`,
          color: 0x10b981,
        },
      ],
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
      return {
        modal: {
          custom_id: `corps_atk_modal:${draft.id}`,
          title: 'Custom Hit Mod & Difficulty',
          components: [
            {
              type: 1,
              components: [
                {
                  type: 4,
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
                  label: 'Custom / Misc Difficulty Mod (e.g. -1, +2)',
                  style: 1,
                  required: false,
                  max_length: 6,
                  value: String(draft.miscDiff || 0),
                  placeholder: '0 (reach, movement, range, etc.)',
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
        skillOverride: draft.skillOverride,
        attackModus: draft.attackModus,
        limbChoice: draft.limbChoice,
        fightMode: draft.fightMode,
        skipPopup: true,
      });
      if (result.ephemeral) {
        return result;
      }
      const fired = await resolveDuePendingCombos({
        channelId: draft.channelId || channelId,
        botToken,
        linkKey: draft.linkKey,
      });
      const nextContent =
        fired.length > 0
          ? `${result.content ? `${result.content}\n\n` : ''}${fired.join('\n\n')}`.slice(0, 1950)
          : result.content;
      return {
        ...result,
        content: nextContent,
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
    const isComp = /\b(competitive|sport|sparring|tournament)\b/i.test(rest);
    const codeMatch = /\bparty\s+([A-Z0-9-]{4,32})\b/i.exec(rest);
    return executeDiscordCombatStart({
      channelId,
      discordUserId,
      linkKey,
      char,
      scope: isPrivate ? 'private' : isSolo ? 'solo' : isParty ? 'party' : undefined,
      partyCode: codeMatch?.[1],
      isPrivate,
      fightMode: isComp ? 'competitive' : undefined,
      botToken,
    });
  }

  if (sub === 'undo' || sub === 'back' || sub === 'revert') {
    return executeDiscordCombatUndo({ channelId, discordUserId, linkKey });
  }

  if (sub === 'redo') {
    return executeDiscordCombatRedo({ channelId, discordUserId, linkKey });
  }

  if (sub === 'board' || sub === 'repin' || sub === 'pin') {
    return executeDiscordCombatRepinBoard({ channelId, discordUserId, botToken });
  }

  if (sub === 'end_turn' || sub === 'endturn' || sub === 'pass') {
    const forSecond = /\b(sec|second|all|round)\b/i.test(rest);
    return executeDiscordCombatEndTurn({
      channelId,
      discordUserId,
      linkKey,
      char,
      actorNameOverride,
      forSecond,
    });
  }

  if (sub === 'end_round' || sub === 'end_second' || sub === 'next_second') {
    return executeDiscordCombatEndTurnFull({
      channelId,
      discordUserId,
      linkKey,
      botToken,
    });
  }

  if (sub === 'stun') {
    const tokens = rest.split(/\s+/).filter(Boolean);
    const dmg = parseInt(tokens[0] || '0', 10);
    const loc = tokens[1] || 'torso';
    const wilOv = tokens[2] ? parseInt(tokens[2], 10) : null;
    return executeDiscordCombatStun({
      channelId,
      discordUserId,
      linkKey,
      char,
      damageAfterPain: Number.isFinite(dmg) ? dmg : 0,
      location: loc,
      wilOverride: wilOv && Number.isFinite(wilOv) ? wilOv : null,
      actorNameOverride,
    });
  }

  if (sub === 'shock') {
    const tokens = rest.split(/\s+/).filter(Boolean);
    const amt = parseInt(tokens[0] || '1', 10);
    const loc = tokens[1] || null;
    return executeDiscordCombatShock({
      channelId,
      discordUserId,
      linkKey,
      char,
      amount: Number.isFinite(amt) ? amt : 1,
      location: loc,
      actorNameOverride,
    });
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

  if (sub === 'skip') {
    const lowerRest = rest.toLowerCase();
    const entireTurn = /^(?:turn|all|second|round)\b/.test(lowerRest);
    const numMatch = /(\d+)/.exec(lowerRest);
    return executeDiscordCombatSkip({
      channelId,
      discordUserId,
      linkKey,
      segments: !entireTurn && numMatch ? parseInt(numMatch[1], 10) : null,
      entireTurn,
    });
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

  if (sub === 'mode' || sub === 'fightmode' || sub === 'stakes') {
    const rawM = rest.toLowerCase();
    const nextMode: 'real' | 'competitive' =
      /^(comp|sport|spar|tournament)/.test(rawM)
        ? 'competitive'
        : /^(real|lethal|street)/.test(rawM)
          ? 'real'
          : session.fightMode === 'competitive'
            ? 'real'
            : 'competitive';
    const nextSession: CorpsCombatSession = {
      ...session,
      fightMode: nextMode,
      log: [
        makeLogEntry(
          session,
          'Combat',
          nextMode === 'competitive'
            ? 'Fight mode → Competitive / Sport (full sport martial arts/unarmed skill).'
            : 'Fight mode → Real Fight (−2 to Competitive/Sport combat skills & MA damage).'
        ),
        ...(session.log || []),
      ].slice(0, 60),
    };
    saveChannelCombatSession(channelId, nextSession, linkKey, {
      label: `Fight Mode → ${nextMode === 'competitive' ? 'Competitive' : 'Real'}`,
    });
    return {
      content:
        nextMode === 'competitive'
          ? '🥋 **Competitive / Sport Fight ON** — Sport/Competitive combat skills use their **full** level and full Martial Arts damage bonus.'
          : '⚔️ **Real Fight Mode ON** — Competitive/Sport combat skills take **−2** to skill and Martial Arts damage bonus (CORPS v1.0 p. 7).',
    };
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

  if (sub === 'end_combat' || sub === 'end' || sub === 'stop' || sub === 'clear') {
    if (rest.toLowerCase() === 'confirm' || rest.toLowerCase() === 'now') {
      const duration = formatCombatClock(session.elapsedSeconds);
      const rounds = session.round;
      clearChannelCombatSession(channelId, session, linkKey);
      return {
        embeds: [
          {
            title: '🏁 Combat Ended',
            description: `Concluded after **${rounds} second${rounds === 1 ? '' : 's'}** (⏱️ **${duration}** elapsed).\n_Accidental? Run \`/combat undo\` to reopen combat._`,
            color: 0x10b981,
          },
        ],
      };
    }
    return executeDiscordCombatEndPrompt({ channelId, discordUserId, linkKey });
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
