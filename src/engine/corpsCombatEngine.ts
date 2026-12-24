/**
 * CORPS v1.0 & CORPS Rules Expansion — Complete Combat & Initiative Engine
 * -------------------------------------------------------------------------
 * Pure, deterministic TypeScript module usable across:
 *   - Character Sheet "Combat" Tab (Solo & Linked Party synced)
 *   - Party Combat Tracker Panel (Solo / Selected Members / Entire Party + GM Private Mode)
 *   - 1-Click CORPS Skill / Attribute / Weapon Checks
 *   - Discord Bot Combat & Initiative Commands (server/discordCommandEngine.ts)
 *
 * Rules grounded in CORPS v1.0 (pp. 13–15, 42–69, 71–73) & Rules Expansion (pp. 9–14).
 */

export type CorpsCombatStance = 'standing' | 'kneeling' | 'prone' | 'running';
export type CorpsCombatArc = 'front' | 'side' | 'side_right_longarm' | 'rear';
export type CorpsCombatDefenseMode = 'none' | 'dodge' | 'martial_dodge' | 'retreat';
export type CorpsCombatWeaponDefense = 'none' | 'block' | 'parry' | 'called_block';
export type CorpsCombatStatus = 'active' | 'stunned' | 'unconscious' | 'down' | 'dead' | 'fled';

export type CorpsConditionKind =
  | 'stunned'
  | 'unconscious'
  | 'knocked_down'
  | 'grabbed'
  | 'bleeding'
  | 'on_fire'
  | 'poisoned'
  | 'suffocating'
  | 'shaken'
  | 'blinded';

export interface CorpsCombatCondition {
  id: string;
  kind: CorpsConditionKind;
  label: string;
  /** Optional difficulty/skill penalty (e.g. Stunned -2, Shaken -2, Blinded -4) */
  penalty?: number;
  /** Optional remaining duration in seconds/turns (undefined = until cleared) */
  remainingSec?: number | null;
  note?: string;
}

export interface CorpsCombatSkillOption {
  name: string;
  level: number;
  attr?: string;
  tier?: 'weapon' | 'primary' | 'secondary' | 'tertiary' | 'default';
  parentSkill?: string;
  weaponName?: string;
  weaponInitMod?: number;
  dvSummary?: string;
  isCompetitiveSkill?: boolean;
}

export interface CorpsCombatantState {
  id: string;
  name: string;
  role: 'pc' | 'enemy' | 'ally' | 'npc';
  ownerUid?: string;
  charId?: string;
  /** True if GM hid this NPC/combatant from non-GM players (and public Discord outputs) */
  hiddenFromPlayers?: boolean;

  // ── Initiative & Segment Sequencing (CORPS pp. 42–43) ──
  /** Chosen first skill/action name for this second */
  openingSkillName: string;
  /** Effective level of chosen opening skill (or AGL Apt / AWR) */
  openingSkillLevel: number;
  /** Weapon/item Initiative modifier (+ or -) */
  weaponInitMod: number;
  /** Whether the combatant has declared their skill for the current second/round */
  skillDeclared: boolean;
  /** Current impairment penalty subtracted from Initiative */
  impairmentPenalty: number;
  /** Readying/drawing an item/weapon (-2 Init, p. 42) */
  readying: boolean;
  /** Held action from previous second OR surprise (+2 Init, p. 43) */
  heldBonus: boolean;
  /** Firing/attacking arc modifier (front 0, side -1, right-side longarm -2, rear -3, p. 42) */
  arc: CorpsCombatArc;
  /** Optional GM/player misc Initiative modifier */
  miscInitMod: number;
  /** Computed starting Initiative segment for this second (clamped >= 0) */
  initiative: number;
  /** Legacy initMod alias for backwards compatibility */
  initMod: number;
  /** Next segment this combatant is eligible to act on (null if done for the second) */
  nextActionSegment: number | null;
  /** Actions already taken in the current 1-second turn (0 = 1st +0, 1 = 2nd +2, 2 = 3rd +4, 3 = 4th +6) */
  actionsTakenThisTurn: number;
  /** True if holding an action to pre-empt or carry +2 Init into next second */
  holdingAction: boolean;
  /** Last action taken in the current round (hold/block/gather_ki/aim/dodge carry over as held into next round) */
  lastActionKind?: 'act' | 'hold' | 'block' | 'gather_ki' | 'aim' | 'dodge' | null;
  /** True when the combatant ended the prior round with a Block/Parry, granting 1 free penalty-free Block next turn */
  freeCarryOverBlock?: boolean;

  // ── CORPS Maneuvers & Defenses (CORPS pp. 53–66) ──
  /** Base AGL Aptitude (Base Defense) */
  baseDefense: number;
  /** Size modifier applied AFTER Base Defense floors at 0 (negative for large targets, positive for small) */
  sizeDefMod?: number;
  /** Full AGL score (used for Retreat Base Defense) */
  aglAttr: number;
  /** Character Dodge / Martial Dodge skill level */
  dodgeSkill: number;
  /** Character Block / Parry skill level */
  blockSkill: number;
  /** Active evasive maneuver */
  defenseMode: CorpsCombatDefenseMode;
  /** Active weapon/unarmed parry or block */
  weaponDefense: CorpsCombatWeaponDefense;
  /** Body part protected when weaponDefense === 'called_block' (CORPS p. 58) */
  calledBlockLocation?: string;
  /** Carryover defense value from end of last second (p. 54, applies until 1st action) */
  carryoverDefense: number;
  /** Current Stance */
  stance: CorpsCombatStance;
  /** Gathering Ki (p. 60): segments spent preparing (+1 STR dmg/seg, -1 Base Def/seg) */
  gatheringKiSegments: number;
  /** Base skill level used for Gathering Ki (theoretical max = skill + 2, no arbitrary cap) */
  gatheringKiMax: number;
  /** Consecutive seconds spent Aiming / Setting & Bracing (bonus = floor(sqrt(sec)) or round, p. 65) */
  aimSeconds: number;
  /** Braced/supported weapon flag */
  braced: boolean;
  /** Combination maneuver active (p. 59) */
  combinationActive: boolean;
  /** Feint active (p. 59) */
  feintActive: boolean;

  // ── Trauma, Vitals & Conditions (focused on combat visibility) ──
  status: CorpsCombatStatus;
  nl: number;
  lt: number;
  imp: number;
  turnShock: boolean;
  bleeding: boolean;
  conditions: CorpsCombatCondition[];
  notes: string;
  /** Optional NPC / quick armor & attribute cache for Discord auto-resolution */
  armorSoak?: number;
  armorBt?: number;
  wilAttr?: number;
  strAttr?: number;
  /** Linked Discord linkKey (for pushing live damage updates to another player's online sheet) */
  discordLinkKey?: string;
  /** Simultaneous Initiative snapshot at start of current segment (CORPS p. 42) */
  segmentStartImp?: number;
  segmentStartStatus?: CorpsCombatStatus;
  /** Deferred status/impairment taken on the current segment, applied once segment finishes */
  deferredStatus?: CorpsCombatStatus | null;
  deferredImp?: number | null;
  /** Quick cached skill list for choosing opening skill in combat UI / Discord */
  availableSkills?: CorpsCombatSkillOption[];
  /** Queued CORPS Combination Maneuver waiting to execute on targetSeg */
  pendingCombo?: CorpsPendingCombo | null;
  /** Competitive/Sport fight override (CORPS v1.0 p. 7: -2 to competitive skills in real combat) */
  fightMode?: 'real' | 'competitive';
}

export interface CorpsPendingCombo {
  targetSeg: number;
  queuedAtSeg: number;
  actions: string;
  targetQuery?: string | null;
  hitLocation?: string | null;
  extraDiff?: number | null;
  extraType?: 'non_lethal' | 'lethal' | null;
  hitModOverride?: number | null;
  miscDiff?: number | null;
  endTurn?: boolean;
  forcedTargetId?: string | null;
  ownerDiscordId: string;
  linkKey?: string;
  slowestLabel: string;
  fightMode?: 'real' | 'competitive';
}

export interface CorpsCombatLogEntry {
  id: string;
  round: number;
  segment: number;
  timestampMs: number;
  actorName: string;
  text: string;
  gmOnly?: boolean;
}

export type CorpsCombatScope = 'all_party' | 'selected_party' | 'solo';

export interface CorpsCombatSession {
  id: string;
  partyId: string;
  active: boolean;
  /** 'awaiting_skills' = "Combat is starting, choose the skill you're going to use!" */
  phase: 'setup' | 'awaiting_skills' | 'in_progress' | 'paused';
  scope: CorpsCombatScope;
  /** Selected party charIds when scope === 'selected_party' or 'solo' */
  includedCharIds: string[];
  /** When true, only the GM/host can see hidden NPCs and GM-private encounter notes/logs */
  gmPrivateMode: boolean;
  /** When true, the ENTIRE combat encounter is private to the GM (non-GM players see a "GM Private Encounter" veil) */
  hideEntireCombatFromPlayers: boolean;
  gmUid: string;
  /** Current 1-second combat turn (Round 1 = Second 1) */
  round: number;
  /** Current CORPS Initiative Segment counting DOWN from maxSegment -> 0 */
  currentSegment: number;
  /** Highest starting segment in this second */
  maxSegment: number;
  /** Index of highlighted combatant in sorted order */
  turnIndex: number;
  /** Total elapsed combat seconds (synced with Party / Sheet clock: 1 round = 1 second) */
  elapsedSeconds: number;
  /** Whether advancing combat rounds automatically syncs elapsed time to clock */
  syncClock: boolean;
  announceInChat: boolean;
  combatants: CorpsCombatantState[];
  log: CorpsCombatLogEntry[];
  /** Optional Campaign Party link when started from Discord */
  linkedPartyCode?: string;
  linkedPartyName?: string;
  /** Optional Solo Character ID when started from Discord as Solo combat */
  soloCharId?: string;
  /** Combat stakes mode (CORPS v1.0 p. 7): 'real' applies -2 to Competitive/Sport skills; 'competitive' uses full skill */
  fightMode?: 'real' | 'competitive';
  updatedByUid: string;
  updatedByName: string;
  updatedAtMs: number;
}

export const CORPS_ARC_MODS: Record<CorpsCombatArc, { label: string; initMod: number; short: string }> = {
  front: { label: 'Front Arc (+0)', initMod: 0, short: 'Front' },
  side: { label: 'Side Arc (−1 Init)', initMod: -1, short: 'Side −1' },
  side_right_longarm: { label: 'Right-Side Longarm (−2 Init)', initMod: -2, short: 'R.Longarm −2' },
  rear: { label: 'Rear Arc (−3 Init)', initMod: -3, short: 'Rear −3' },
};

export const CORPS_STANCE_META: Record<
  CorpsCombatStance,
  { label: string; toHitTargetMod: number; moveNote: string }
> = {
  standing: { label: 'Standing', toHitTargetMod: 0, moveNote: 'Normal move' },
  kneeling: { label: 'Kneeling', toHitTargetMod: 1, moveNote: '+1 Diff to hit at range; half move' },
  prone: { label: 'Prone', toHitTargetMod: 2, moveNote: '+2 Diff to hit at range; crawl 1 m/s; −2 melee def' },
  running: { label: 'Running', toHitTargetMod: 1, moveNote: 'Moving >½ speed; +2 Diff on own attacks' },
};

export const CORPS_CONDITION_PRESETS: Array<{
  kind: CorpsConditionKind;
  label: string;
  defaultPenalty: number;
  defaultSec: number | null;
  note: string;
}> = [
  { kind: 'stunned', label: 'Stunned', defaultPenalty: 2, defaultSec: 2, note: 'WIL check to act; −2 to actions/defense' },
  { kind: 'unconscious', label: 'Unconscious', defaultPenalty: 10, defaultSec: 60, note: 'Out cold; helpless (0 Def), WIL roll per min' },
  { kind: 'knocked_down', label: 'Knocked Down', defaultPenalty: 2, defaultSec: null, note: 'Prone; spend action/move to stand up' },
  { kind: 'grabbed', label: 'Grabbed / Held', defaultPenalty: 2, defaultSec: null, note: 'Restrained; must break hold or suffer +2/+4 Diff' },
  { kind: 'bleeding', label: 'Bleeding Out', defaultPenalty: 0, defaultSec: null, note: 'Active lethal bleed — track CORPS bleed interval' },
  { kind: 'on_fire', label: 'On Fire', defaultPenalty: 2, defaultSec: 5, note: 'Taking fire damage each second; WIL to avoid panic' },
  { kind: 'poisoned', label: 'Poisoned / Drugged', defaultPenalty: 2, defaultSec: null, note: 'Ongoing toxin/drug penalty' },
  { kind: 'suffocating', label: 'Suffocating', defaultPenalty: 2, defaultSec: null, note: 'Losing breath / climbing exertion each second' },
  { kind: 'shaken', label: 'Shaken / Fear', defaultPenalty: 2, defaultSec: 5, note: 'Failed Fear/WIL check (Expansion p. 28)' },
  { kind: 'blinded', label: 'Blinded / Flashed', defaultPenalty: 4, defaultSec: 3, note: '+4 Diff to sight-based attacks & defenses' },
];

/**
 * Compute CORPS v1.0 Initiative (pp. 42–43):
 *   Opening Skill Level
 * + Weapon Init Mod
 * − Injury Impairment Penalty
 * − 2 if Readying
 * + 2 if Held Action / Surprise
 * + Arc Modifier (0 / -1 / -2 / -3)
 * + Misc Mod
 * Clamped to minimum 0 (every conscious character gets at least 1 action on segment 0).
 */
export function computeCorpsInitiative(c: Pick<
  CorpsCombatantState,
  | 'openingSkillLevel'
  | 'weaponInitMod'
  | 'impairmentPenalty'
  | 'readying'
  | 'heldBonus'
  | 'arc'
  | 'miscInitMod'
>): number {
  const skill = Math.round(Number(c.openingSkillLevel) || 0);
  const wMod = Math.round(Number(c.weaponInitMod) || 0);
  const imp = Math.max(0, Math.round(Number(c.impairmentPenalty) || 0));
  const readyMod = c.readying ? -2 : 0;
  const heldMod = c.heldBonus ? 2 : 0;
  const arcMod = CORPS_ARC_MODS[c.arc]?.initMod ?? 0;
  const misc = Math.round(Number(c.miscInitMod) || 0);
  return Math.max(0, skill + wMod - imp + readyMod + heldMod + arcMod + misc);
}

/**
 * Compute theoretical maximum Gathering Ki segments for a combatant:
 * Skill + 2 (no arbitrary abstract cap — CORPS p. 60).
 */
export function computeGatheringKiCap(
  c: Pick<CorpsCombatantState, 'openingSkillLevel' | 'gatheringKiMax'>
): number {
  const baseSkill = Math.max(
    0,
    Math.round(Number(c.openingSkillLevel) || 0),
    Math.round(Number(c.gatheringKiMax) || 0)
  );
  return baseSkill + 2;
}

/**
 * Compute CORPS consecutive-action Difficulty penalty (p. 43):
 *   1st action (0 taken) => +0 Diff
 *   2nd action (1 taken) => +2 Diff
 *   3rd action (2 taken) => +4 Diff
 *   4th action (3 taken) => +6 Diff (continues +2 per additional action, CORPS p. 43 & 54)
 */
export function computeMultiActionDiffPenalty(actionsTakenThisTurn: number): number {
  const n = Math.max(0, Math.floor(Number(actionsTakenThisTurn) || 0));
  return n * 2;
}

/**
 * Compute CORPS Aiming / Setting & Bracing bonus (p. 65):
 *   sqrt(seconds), rounded down (min 1 if >= 1s), capped by weapon RM if provided.
 */
export function computeAimBonus(aimSeconds: number, weaponRm?: number): number {
  const sec = Math.max(0, Math.floor(Number(aimSeconds) || 0));
  if (sec <= 0) return 0;
  const raw = Math.floor(Math.sqrt(sec));
  const val = Math.max(1, raw);
  if (weaponRm !== undefined && Number.isFinite(weaponRm) && weaponRm > 0) {
    return Math.min(val, Math.floor(weaponRm));
  }
  return val;
}

export interface CorpsDefenseBreakdown {
  effectiveBaseDef: number;
  modifiedDef: number;
  attackPenaltyFromDefense: number;
  kiDamageStrBonus: number;
  kiDefPenalty: number;
  summary: string;
}

/**
 * CORPS v1.0 Called Shot Difficulty modifier by body location (pp. 58, 61–62):
 *  - Big hit location (Torso / Abdomen): +1
 *  - Small hit location (Head / Arms / Legs): +2
 *  - Very small hit location (Face / Throat / Spine / Groin / Hand / Foot): +3
 *  - Tiny hit location (Eye): +4
 */
export function getCorpsCalledShotMod(locationKey: string | undefined): number {
  const k = String(locationKey || '').trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (!k || k === 'random' || k === 'wholebody' || k === 'body' || k === 'all') return 0;
  if (k === 'torso' || k === 'chest' || k === 'abdomen' || k === 'abd' || k === 'gut') return 1;
  if (
    k === 'head' ||
    k === 'rarm' ||
    k === 'larm' ||
    k === 'rightarm' ||
    k === 'leftarm' ||
    k === 'rleg' ||
    k === 'lleg' ||
    k === 'rightleg' ||
    k === 'leftleg'
  ) {
    return 2;
  }
  if (k === 'eye' || k === 'eyes') return 4;
  if (k === 'face' || k === 'throat' || k === 'neck' || k === 'spine' || k === 'groin' || k === 'hand' || k === 'foot') {
    return 3;
  }
  return 2;
}

/**
 * Normalize a location key to its primary CORPS hit location bucket for Called Block matching.
 */
export function normalizeHitLocBucket(locationKey: string | undefined): string {
  const k = String(locationKey || '').trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (k === 'head' || k === 'face' || k === 'eye' || k === 'eyes' || k === 'throat' || k === 'neck') return 'head';
  if (k === 'torso' || k === 'chest' || k === 'spine' || k === 'back') return 'torso';
  if (k === 'abdomen' || k === 'abd' || k === 'gut' || k === 'groin') return 'abdomen';
  if (k === 'rarm' || k === 'rightarm' || k === 'rhand') return 'rArm';
  if (k === 'larm' || k === 'leftarm' || k === 'lhand') return 'lArm';
  if (k === 'rleg' || k === 'rightleg' || k === 'rfoot') return 'rLeg';
  if (k === 'lleg' || k === 'leftleg' || k === 'lfoot') return 'lLeg';
  return k || 'torso';
}

/**
 * Roll a CORPS 1d10 Hit Location with optional modifier (p. 48: Punch/Knife -1, Kick +1, or custom).
 */
export function rollCorpsHitLocation(
  modifier = 0,
  forcedRoll?: number
): {
  rawRoll: number;
  modifier: number;
  finalRoll: number;
  locKey: 'head' | 'rArm' | 'torso' | 'lArm' | 'abdomen' | 'rLeg' | 'lLeg';
  label: string;
} {
  const rawRoll =
    typeof forcedRoll === 'number' && forcedRoll >= 1 && forcedRoll <= 10
      ? Math.round(forcedRoll)
      : Math.floor(Math.random() * 10) + 1;
  const mod = Math.round(Number(modifier) || 0);
  const finalRoll = Math.max(1, Math.min(10, rawRoll + mod));
  if (finalRoll === 1) return { rawRoll, modifier: mod, finalRoll, locKey: 'head', label: 'Head (1)' };
  if (finalRoll === 2) return { rawRoll, modifier: mod, finalRoll, locKey: 'rArm', label: 'Right Arm (2)' };
  if (finalRoll === 3 || finalRoll === 4) return { rawRoll, modifier: mod, finalRoll, locKey: 'torso', label: `Torso (${finalRoll})` };
  if (finalRoll === 5) return { rawRoll, modifier: mod, finalRoll, locKey: 'lArm', label: 'Left Arm (5)' };
  if (finalRoll === 6) return { rawRoll, modifier: mod, finalRoll, locKey: 'abdomen', label: 'Abdomen (6)' };
  if (finalRoll === 7 || finalRoll === 9) return { rawRoll, modifier: mod, finalRoll, locKey: 'rLeg', label: `Right Leg (${finalRoll})` };
  return { rawRoll, modifier: mod, finalRoll, locKey: 'lLeg', label: `Left Leg (${finalRoll})` };
}

/**
 * Compute CORPS active defense values & self-imposed attack penalties (pp. 53–60):
 *  - Base Def = AGL Apt (or full AGL when Retreating), floored at 0, then adjusted by target Size Modifier
 *  - Gathering Ki subtracts -1 per prepared segment from Base Def until strike lands (floored at 0 before Size)
 *  - Dodge adds up to AGL Apt to Base Def (same penalty to attacks)
 *  - Martial Dodge adds up to Dodge Skill to Base Def (same penalty to attacks)
 *  - Retreat uses full AGL as Base Def (AGL Apt penalty to attacks)
 *  - Block adds +Block Skill; Parry adds +(Block Skill + min(-1, weaponInitMod), min 0) (CORPS p. 57)
 *  - Called Block (p. 58): +CalledShotMod to the protected location, -CalledShotMod everywhere else
 *  - Carryover Defense applies if higher until the combatant takes their first action
 */
export function computeCombatantDefenses(
  c: CorpsCombatantState,
  incomingHitLocation?: string
): CorpsDefenseBreakdown {
  const sizeMod = Math.round(Number(c.sizeDefMod) || 0);
  if (c.status === 'unconscious' || c.status === 'dead') {
    const helplessDef = Math.min(0, sizeMod);
    return {
      effectiveBaseDef: helplessDef,
      modifiedDef: helplessDef,
      attackPenaltyFromDefense: 0,
      kiDamageStrBonus: 0,
      kiDefPenalty: 0,
      summary: c.status === 'dead' ? `Dead (${helplessDef} Def)` : `Unconscious / Helpless (${helplessDef} Def)`,
    };
  }

  const baseAglApt = Math.max(0, Math.round(Number(c.baseDefense) || 0));
  const fullAgl = Math.max(baseAglApt, Math.round(Number(c.aglAttr) || baseAglApt * 2));
  const dodgeSkill = Math.max(0, Math.round(Number(c.dodgeSkill) || 0));
  const blockSkill = Math.max(0, Math.round(Number(c.blockSkill) || 0));
  const kiSegs = Math.max(0, Math.round(Number(c.gatheringKiSegments) || 0));
  const pronePenalty = c.stance === 'prone' ? 2 : 0;

  let baseDef = c.defenseMode === 'retreat' ? fullAgl : baseAglApt;
  let attackPenaltyFromDefense = 0;

  if (c.defenseMode === 'dodge') {
    baseDef += baseAglApt;
    attackPenaltyFromDefense += baseAglApt;
  } else if (c.defenseMode === 'martial_dodge') {
    const bonus = Math.max(baseAglApt, dodgeSkill);
    baseDef += bonus;
    attackPenaltyFromDefense += bonus;
  } else if (c.defenseMode === 'retreat') {
    attackPenaltyFromDefense += baseAglApt;
  }

  const kiDefPenalty = kiSegs;
  // Base Defense floors at 0 before Size Modifier (large targets can drop below 0 via negative sizeDefMod)
  const flooredBase = Math.max(0, baseDef - kiDefPenalty - pronePenalty);
  const effectiveBaseDef = flooredBase + sizeMod;

  let weaponDefBonus = 0;
  let calledBlockNote = '';
  if (c.weaponDefense === 'block') {
    weaponDefBonus = blockSkill;
  } else if (c.weaponDefense === 'called_block') {
    const protectedLoc = c.calledBlockLocation || 'torso';
    const calledMod = Math.max(1, getCorpsCalledShotMod(protectedLoc));
    if (incomingHitLocation) {
      const protectedBucket = normalizeHitLocBucket(protectedLoc);
      const hitBucket = normalizeHitLocBucket(incomingHitLocation);
      if (protectedBucket === hitBucket) {
        weaponDefBonus = blockSkill + calledMod;
        calledBlockNote = `Called Block (${protectedLoc} +${calledMod})`;
      } else {
        weaponDefBonus = Math.max(0, blockSkill - calledMod);
        calledBlockNote = `Called Block miss (${protectedLoc} −${calledMod})`;
      }
    } else {
      weaponDefBonus = blockSkill;
      calledBlockNote = `Called Block [${protectedLoc} +${calledMod}/−${calledMod}]`;
    }
  } else if (c.weaponDefense === 'parry') {
    // CORPS v1.0 p. 57: Parry penalty is weapon's Initiative modifier with a minimum of -1
    weaponDefBonus = Math.max(0, blockSkill + Math.min(-1, c.weaponInitMod));
  }

  let modifiedDef = effectiveBaseDef + weaponDefBonus;
  // Carryover defense applies until first action this second (p. 54)
  if (c.actionsTakenThisTurn === 0 && c.carryoverDefense > modifiedDef) {
    modifiedDef = c.carryoverDefense;
  }

  const parts: string[] = [`Base ${effectiveBaseDef}${sizeMod !== 0 ? ` (Size ${sizeMod > 0 ? `+${sizeMod}` : sizeMod})` : ''}`];
  if (calledBlockNote) parts.push(`${calledBlockNote} +${weaponDefBonus}`);
  else if (weaponDefBonus > 0) parts.push(`${c.weaponDefense.replace('_', ' ')} +${weaponDefBonus}`);
  if (c.actionsTakenThisTurn === 0 && c.carryoverDefense > 0) parts.push(`Carryover ${c.carryoverDefense}`);
  if (kiSegs > 0) parts.push(`Ki +${kiSegs} STR / −${kiSegs} Def`);
  if (attackPenaltyFromDefense > 0) parts.push(`Atk −${attackPenaltyFromDefense}`);

  return {
    effectiveBaseDef,
    modifiedDef,
    attackPenaltyFromDefense,
    kiDamageStrBonus: kiSegs,
    kiDefPenalty,
    summary: parts.join(' · '),
  };
}

/**
 * Determine if a combatant is eligible to act at the given segment.
 */
export function canActAtSegment(c: CorpsCombatantState, segment: number): boolean {
  if (c.status === 'dead' || c.status === 'unconscious' || c.status === 'fled') return false;
  if (c.nextActionSegment === null) return false;
  return c.nextActionSegment >= segment;
}

/**
 * Sort combatants by CORPS Initiative priority:
 *  1) Active/conscious ahead of down/dead/fled
 *  2) Higher nextActionSegment (or starting initiative) first
 *  3) Tie-breaker: higher openingSkillLevel, then higher AGL
 */
export function sortCorpsCombatants(list: CorpsCombatantState[]): CorpsCombatantState[] {
  return [...list].sort((a, b) => {
    const aOut = a.status === 'dead' || a.status === 'fled' ? 1 : 0;
    const bOut = b.status === 'dead' || b.status === 'fled' ? 1 : 0;
    if (aOut !== bOut) return aOut - bOut;
    const aSeg = a.nextActionSegment ?? -1;
    const bSeg = b.nextActionSegment ?? -1;
    if (bSeg !== aSeg) return bSeg - aSeg;
    if (b.initiative !== a.initiative) return b.initiative - a.initiative;
    if (b.openingSkillLevel !== a.openingSkillLevel) return b.openingSkillLevel - a.openingSkillLevel;
    return b.aglAttr - a.aglAttr;
  });
}

/**
 * Identify who acts FIRST right now in the active segment (or highest available segment).
 */
export function getActiveSegmentActors(session: CorpsCombatSession): CorpsCombatantState[] {
  const seg = session.currentSegment;
  return sortCorpsCombatants(session.combatants).filter(
    (c) =>
      c.status !== 'dead' &&
      c.status !== 'unconscious' &&
      c.status !== 'fled' &&
      c.nextActionSegment !== null &&
      c.nextActionSegment === seg
  );
}

/**
 * Create a clean default combatant entry.
 */
export function createDefaultCombatant(partial: Partial<CorpsCombatantState> & { id: string; name: string }): CorpsCombatantState {
  const openingSkillLevel = Math.round(Number(partial.openingSkillLevel ?? partial.initMod ?? 5) || 0);
  const weaponInitMod = Math.round(Number(partial.weaponInitMod) || 0);
  const impairmentPenalty = Math.max(0, Math.round(Number(partial.impairmentPenalty ?? partial.imp) || 0));
  const arc: CorpsCombatArc = partial.arc || 'front';
  const readying = Boolean(partial.readying);
  const heldBonus = Boolean(partial.heldBonus);
  const miscInitMod = Math.round(Number(partial.miscInitMod) || 0);
  const init =
    partial.initiative !== undefined
      ? Math.max(0, Math.round(Number(partial.initiative) || 0))
      : computeCorpsInitiative({
          openingSkillLevel,
          weaponInitMod,
          impairmentPenalty,
          readying,
          heldBonus,
          arc,
          miscInitMod,
        });

  return {
    id: partial.id,
    name: partial.name,
    role: partial.role || 'npc',
    ownerUid: partial.ownerUid || '',
    charId: partial.charId || '',
    hiddenFromPlayers: Boolean(partial.hiddenFromPlayers),
    openingSkillName: partial.openingSkillName || 'Awareness / Ready',
    openingSkillLevel,
    weaponInitMod,
    skillDeclared: Boolean(partial.skillDeclared),
    impairmentPenalty,
    readying,
    heldBonus,
    arc,
    miscInitMod,
    initiative: init,
    initMod: openingSkillLevel,
    nextActionSegment: partial.nextActionSegment !== undefined ? partial.nextActionSegment : init,
    actionsTakenThisTurn: Math.max(0, Math.round(Number(partial.actionsTakenThisTurn) || 0)),
    holdingAction: Boolean(partial.holdingAction),
    lastActionKind: partial.lastActionKind ?? null,
    freeCarryOverBlock: Boolean(partial.freeCarryOverBlock),
    baseDefense: Math.max(0, Math.round(Number(partial.baseDefense) || 0)),
    sizeDefMod: Math.round(Number(partial.sizeDefMod) || 0),
    aglAttr: Math.max(1, Math.round(Number(partial.aglAttr) || 6)),
    dodgeSkill: Math.max(0, Math.round(Number(partial.dodgeSkill) || 0)),
    blockSkill: Math.max(0, Math.round(Number(partial.blockSkill) || 0)),
    defenseMode: partial.defenseMode || 'none',
    weaponDefense: partial.weaponDefense || 'none',
    calledBlockLocation: partial.calledBlockLocation || '',
    carryoverDefense: Math.max(0, Math.round(Number(partial.carryoverDefense) || 0)),
    stance: partial.stance || 'standing',
    gatheringKiSegments: Math.max(0, Math.round(Number(partial.gatheringKiSegments) || 0)),
    gatheringKiMax: Math.max(0, Math.round(Number(partial.gatheringKiMax ?? openingSkillLevel) || 0)),
    aimSeconds: Math.max(0, Math.round(Number(partial.aimSeconds) || 0)),
    braced: Boolean(partial.braced),
    combinationActive: Boolean(partial.combinationActive),
    feintActive: Boolean(partial.feintActive),
    status: partial.status || 'active',
    nl: Math.max(0, Math.round(Number(partial.nl) || 0)),
    lt: Math.max(0, Math.round(Number(partial.lt) || 0)),
    imp: Math.max(0, Math.round(Number(partial.imp) || 0)),
    turnShock: Boolean(partial.turnShock),
    bleeding: Boolean(partial.bleeding),
    conditions: Array.isArray(partial.conditions) ? partial.conditions : [],
    notes: partial.notes || '',
    armorSoak: partial.armorSoak !== undefined ? Math.max(0, Math.round(Number(partial.armorSoak) || 0)) : undefined,
    armorBt: partial.armorBt !== undefined ? Math.max(0, Math.round(Number(partial.armorBt) || 0)) : undefined,
    wilAttr: partial.wilAttr !== undefined ? Math.max(1, Math.round(Number(partial.wilAttr) || 5)) : undefined,
    strAttr: partial.strAttr !== undefined ? Math.max(1, Math.round(Number(partial.strAttr) || 5)) : undefined,
    discordLinkKey: partial.discordLinkKey || undefined,
    segmentStartImp: Math.max(0, Math.round(Number(partial.segmentStartImp ?? partial.imp) || 0)),
    segmentStartStatus: partial.segmentStartStatus || partial.status || 'active',
    deferredStatus: partial.deferredStatus ?? null,
    deferredImp: partial.deferredImp ?? null,
    availableSkills: Array.isArray(partial.availableSkills) ? partial.availableSkills : undefined,
    pendingCombo: partial.pendingCombo ?? null,
  };
}

/**
 * Start a CORPS 1-second round after combatants have chosen their opening skills:
 * Recalculates every combatant's Initiative, sets currentSegment = highest Initiative,
 * sorts combatants, and returns who acts first.
 */
export function startCorpsCombatRound(
  session: CorpsCombatSession,
  roundNumber?: number
): { session: CorpsCombatSession; firstActors: CorpsCombatantState[]; highestSegment: number } {
  const nextRound = roundNumber ?? session.round;
  const computed = session.combatants.map((c) => {
    const flushedStatus = c.deferredStatus || c.status;
    const flushedImp = typeof c.deferredImp === 'number' ? c.deferredImp : c.imp;
    const updatedBase = {
      ...c,
      status: flushedStatus,
      imp: flushedImp,
      impairmentPenalty: Math.max(c.impairmentPenalty, flushedImp),
      segmentStartImp: flushedImp,
      segmentStartStatus: flushedStatus,
      deferredStatus: null,
      deferredImp: null,
    };
    const init = computeCorpsInitiative(updatedBase);
    const conscious = flushedStatus !== 'dead' && flushedStatus !== 'unconscious' && flushedStatus !== 'fled';
    return {
      ...updatedBase,
      initiative: init,
      initMod: c.openingSkillLevel,
      nextActionSegment: conscious ? init : null,
      actionsTakenThisTurn: 0,
      holdingAction: false,
      combinationActive: false,
      feintActive: false,
      pendingCombo: null,
    };
  });
  const sorted = sortCorpsCombatants(computed);
  const highestSegment = sorted.reduce(
    (mx, c) => (c.nextActionSegment !== null ? Math.max(mx, c.nextActionSegment) : mx),
    0
  );
  const firstActors = sorted.filter((c) => c.nextActionSegment === highestSegment);
  const nextSession: CorpsCombatSession = {
    ...session,
    active: true,
    phase: 'in_progress',
    round: nextRound,
    maxSegment: highestSegment,
    currentSegment: highestSegment,
    turnIndex: 0,
    combatants: sorted,
  };
  return { session: nextSession, firstActors, highestSegment };
}

/**
 * Record an action by a combatant on the current segment:
 *  - Increments actionsTakenThisTurn (0 -> 1 -> 2 -> 3)
 *  - Schedules nextActionSegment at currentSegment - 2 (CORPS p. 43: at least 2 segments apart),
 *    or null if < 0 (finished for this second)
 *  - Releases Gathering Ki if releaseKi = true
 *  - Clears Turn Shock after taking/passing first action
 */
export function recordCombatantAction(
  session: CorpsCombatSession,
  combatantId: string,
  actionSummary: string,
  options?: {
    hold?: boolean;
    gatherKi?: boolean;
    block?: boolean;
    blockMode?: CorpsCombatWeaponDefense;
    aim?: boolean;
    releaseKi?: boolean;
    doneForSecond?: boolean;
    gmOnly?: boolean;
  }
): CorpsCombatSession {
  const seg = session.currentSegment;
  const nextCombatants = session.combatants.map((c) => {
    if (c.id !== combatantId) return c;
    if (options?.hold) {
      return {
        ...c,
        holdingAction: true,
        lastActionKind: 'hold' as const,
        nextActionSegment: seg > 0 ? seg - 1 : null,
      };
    }
    if (options?.gatherKi) {
      const cap = computeGatheringKiCap(c);
      return {
        ...c,
        gatheringKiSegments: Math.min(cap, c.gatheringKiSegments + 1),
        holdingAction: true,
        lastActionKind: 'gather_ki' as const,
        nextActionSegment: seg > 0 ? seg - 1 : null,
      };
    }
    if (options?.block) {
      const mode: CorpsCombatWeaponDefense = options.blockMode && options.blockMode !== 'none' ? options.blockMode : 'block';
      // If a carried-over free block is available from ending last round on a Block, use it at 0 penalty & 0 multi-action cost!
      const usedFreeCarryOver = Boolean(c.freeCarryOverBlock);
      const nextActions = usedFreeCarryOver ? c.actionsTakenThisTurn : c.actionsTakenThisTurn + 1;
      const nextSeg = usedFreeCarryOver
        ? c.nextActionSegment
        : seg - 2 < 0
          ? null
          : seg - 2;
      return {
        ...c,
        weaponDefense: mode,
        actionsTakenThisTurn: nextActions,
        nextActionSegment: nextSeg,
        freeCarryOverBlock: false,
        holdingAction: true,
        lastActionKind: 'block' as const,
        turnShock: false,
      };
    }
    if (options?.aim) {
      return {
        ...c,
        aimSeconds: c.aimSeconds + 1,
        holdingAction: true,
        lastActionKind: 'aim' as const,
        nextActionSegment: null,
      };
    }
    // Ending/passing a turn does NOT count as an action (no multi-action difficulty penalty).
    const nextActions = options?.doneForSecond
      ? c.actionsTakenThisTurn
      : c.actionsTakenThisTurn + 1;
    const nextSeg = options?.doneForSecond || seg - 2 < 0 ? null : seg - 2;
    return {
      ...c,
      actionsTakenThisTurn: nextActions,
      nextActionSegment: nextSeg,
      turnShock: false,
      holdingAction: false,
      lastActionKind: options?.doneForSecond ? c.lastActionKind : ('act' as const),
      freeCarryOverBlock: false,
      gatheringKiSegments: options?.releaseKi ? 0 : c.gatheringKiSegments,
      carryoverDefense: 0,
      ...(options?.doneForSecond ? { pendingCombo: null } : {}),
    };
  });

  const actor = session.combatants.find((c) => c.id === combatantId);
  const logEntry: CorpsCombatLogEntry = {
    id: `clog_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    round: session.round,
    segment: seg,
    timestampMs: Date.now(),
    actorName: actor?.name || 'Combatant',
    text: actionSummary,
    gmOnly: options?.gmOnly ?? Boolean(actor?.hiddenFromPlayers),
  };

  return {
    ...session,
    combatants: sortCorpsCombatants(nextCombatants),
    log: [logEntry, ...(session.log || [])].slice(0, 60),
  };
}

/**
 * Advance Initiative by 1 segment downward (or wrap to next 1-second round when segment 0 completes).
 * When a full 1-second round completes:
 *  - elapsedSeconds increments by +1 (synced to Party / Character clock!)
 *  - Timed conditions tick down by 1 second (auto-cleared at 0)
 *  - Turn shock clears
 *  - Held actions convert into heldBonus (+2 Init) for the next second
 *  - Unused Block/Parry carries over into carryoverDefense for the next second (p. 54)
 *  - Readying resets to false
 */
export function advanceCorpsSegmentOrRound(
  session: CorpsCombatSession,
  options?: { jumpToNextActiveSegment?: boolean; promptSkillsOnNewRound?: boolean }
): {
  session: CorpsCombatSession;
  wrappedNewSecond: boolean;
  expiredConditions: Array<{ combatantName: string; conditionLabel: string }>;
  activeActors: CorpsCombatantState[];
} {
  const expiredConditions: Array<{ combatantName: string; conditionLabel: string }> = [];

  if (session.currentSegment > 0) {
    let targetSeg = session.currentSegment - 1;
    if (options?.jumpToNextActiveSegment) {
      const nextOccupied = session.combatants.reduce((best, c) => {
        if (
          c.status !== 'dead' &&
          c.status !== 'unconscious' &&
          c.status !== 'fled' &&
          c.nextActionSegment !== null &&
          c.nextActionSegment < session.currentSegment
        ) {
          return Math.max(best, c.nextActionSegment);
        }
        return best;
      }, -1);
      if (nextOccupied >= 0) {
        targetSeg = nextOccupied;
      } else {
        targetSeg = -1; // nobody left to act this second -> wrap round immediately
      }
    }

    if (targetSeg >= 0) {
      // Flush any simultaneous-segment deferred trauma/status now that the old segment has finished!
      const flushedCombatants = session.combatants.map((c) => {
        const nextStatus = c.deferredStatus || c.status;
        const nextImp = typeof c.deferredImp === 'number' ? c.deferredImp : c.imp;
        const stillConscious = nextStatus !== 'dead' && nextStatus !== 'unconscious' && nextStatus !== 'fled';
        return {
          ...c,
          status: nextStatus,
          imp: nextImp,
          impairmentPenalty: Math.max(c.impairmentPenalty, nextImp),
          nextActionSegment: stillConscious ? c.nextActionSegment : null,
          segmentStartImp: nextImp,
          segmentStartStatus: nextStatus,
          deferredStatus: null,
          deferredImp: null,
        };
      });
      const nextSession: CorpsCombatSession = {
        ...session,
        active: true,
        phase: 'in_progress',
        currentSegment: targetSeg,
        combatants: sortCorpsCombatants(flushedCombatants),
      };
      return {
        session: nextSession,
        wrappedNewSecond: false,
        expiredConditions,
        activeActors: getActiveSegmentActors(nextSession),
      };
    }
  }

  // Wrap to next 1-second round (+1 second on combat & party clock!)
  const nextRound = session.round + 1;
  const nextElapsed = (session.elapsedSeconds || 0) + 1;

  const updatedCombatants = session.combatants.map((c) => {
    const defInfo = computeCombatantDefenses(c);
    const carryover =
      c.weaponDefense !== 'none' && c.status === 'active' ? defInfo.modifiedDef : 0;

    // Tick timed conditions down by 1 second
    const nextConditions: CorpsCombatCondition[] = [];
    for (const cond of c.conditions || []) {
      if (typeof cond.remainingSec === 'number' && Number.isFinite(cond.remainingSec)) {
        const rem = cond.remainingSec - 1;
        if (rem <= 0) {
          expiredConditions.push({ combatantName: c.name, conditionLabel: cond.label });
          continue;
        }
        nextConditions.push({ ...cond, remainingSec: rem });
      } else {
        nextConditions.push(cond);
      }
    }

    const flushedStatus = c.deferredStatus || c.status;
    const flushedImp = typeof c.deferredImp === 'number' ? c.deferredImp : c.imp;
    const stillUnconscious = nextConditions.some((x) => x.kind === 'unconscious');
    const stillStunned = nextConditions.some((x) => x.kind === 'stunned');
    let nextStatus = flushedStatus;
    if (flushedStatus === 'stunned' && !stillStunned) nextStatus = 'active';
    if (flushedStatus === 'unconscious' && !stillUnconscious && (c.conditions || []).some((x) => x.kind === 'unconscious')) {
      nextStatus = 'active';
    }

    // CORPS v1.0 p. 54: "You can have an offensive held action, or defensive carryover, not both."
    // Defensive carryover (Block/Parry/Dodge) does NOT grant the +2 Initiative held-action bonus.
    const endedWithBlock =
      nextStatus === 'active' && (c.lastActionKind === 'block' || c.weaponDefense !== 'none');
    const endedWithHoldableAction =
      nextStatus === 'active' &&
      !endedWithBlock &&
      (c.holdingAction ||
        c.lastActionKind === 'hold' ||
        c.lastActionKind === 'gather_ki' ||
        c.lastActionKind === 'aim' ||
        c.gatheringKiSegments > 0);

    const updated: CorpsCombatantState = {
      ...c,
      heldBonus: endedWithHoldableAction,
      freeCarryOverBlock: endedWithBlock,
      holdingAction: false,
      lastActionKind: null,
      readying: false,
      turnShock: false,
      actionsTakenThisTurn: 0,
      carryoverDefense: carryover,
      defenseMode: 'none',
      weaponDefense: 'none',
      calledBlockLocation: '',
      combinationActive: false,
      feintActive: false,
      pendingCombo: null,
      conditions: nextConditions,
      status: nextStatus,
      imp: flushedImp,
      impairmentPenalty: Math.max(c.impairmentPenalty, flushedImp),
      segmentStartImp: flushedImp,
      segmentStartStatus: nextStatus,
      deferredStatus: null,
      deferredImp: null,
      skillDeclared: !options?.promptSkillsOnNewRound,
    };

    const nextInit = computeCorpsInitiative(updated);
    const conscious =
      updated.status !== 'dead' && updated.status !== 'unconscious' && updated.status !== 'fled';
    return {
      ...updated,
      initiative: nextInit,
      initMod: updated.openingSkillLevel,
      nextActionSegment: conscious ? nextInit : null,
    };
  });

  const sorted = sortCorpsCombatants(updatedCombatants);
  const highestSegment = sorted.reduce(
    (mx, c) => (c.nextActionSegment !== null ? Math.max(mx, c.nextActionSegment) : mx),
    0
  );

  const nextSession: CorpsCombatSession = {
    ...session,
    active: true,
    phase: options?.promptSkillsOnNewRound ? 'awaiting_skills' : 'in_progress',
    round: nextRound,
    maxSegment: highestSegment,
    currentSegment: highestSegment,
    turnIndex: 0,
    elapsedSeconds: nextElapsed,
    combatants: sorted,
    log: [
      {
        id: `clog_${Date.now().toString(36)}_r${nextRound}`,
        round: nextRound,
        segment: highestSegment,
        timestampMs: Date.now(),
        actorName: 'Clock',
        text: `Second ${nextRound} begins (Elapsed: ${formatCombatClock(nextElapsed)} · Top Seg ${highestSegment})`,
      },
      ...(session.log || []),
    ].slice(0, 60),
  };

  return {
    session: nextSession,
    wrappedNewSecond: true,
    expiredConditions,
    activeActors: getActiveSegmentActors(nextSession),
  };
}

/**
 * Filter a combat session for a non-GM player view (or public Discord output)
 * when GM Private Mode or hidden NPCs are enabled.
 */
export function filterCombatSessionForViewer(
  session: CorpsCombatSession,
  viewerUid: string | null | undefined,
  isGm: boolean
): {
  hiddenEntirely: boolean;
  hiddenNpcCount: number;
  visibleCombatants: CorpsCombatantState[];
  visibleLog: CorpsCombatLogEntry[];
} {
  if (isGm || (viewerUid && session.gmUid && viewerUid === session.gmUid)) {
    return {
      hiddenEntirely: false,
      hiddenNpcCount: 0,
      visibleCombatants: session.combatants,
      visibleLog: session.log || [],
    };
  }
  if (session.hideEntireCombatFromPlayers) {
    return {
      hiddenEntirely: true,
      hiddenNpcCount: session.combatants.length,
      visibleCombatants: [],
      visibleLog: [],
    };
  }
  const visibleCombatants = session.combatants.filter((c) => !c.hiddenFromPlayers);
  const hiddenNpcCount = session.combatants.length - visibleCombatants.length;
  const visibleLog = (session.log || []).filter((l) => !l.gmOnly);
  return {
    hiddenEntirely: false,
    hiddenNpcCount,
    visibleCombatants,
    visibleLog,
  };
}

export function formatCombatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(Number(totalSeconds) || 0));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const remS = s % 60;
  if (m < 60) return remS > 0 ? `${m}m ${remS}s` : `${m}m`;
  const h = Math.floor(m / 60);
  const remM = m % 60;
  return `${h}h ${remM}m ${remS}s`;
}

// ── 1-CLICK CORPS 1d10 TASK & WEAPON CHECK RESOLVER (CORPS pp. 13–15, 45–66) ─

export interface CorpsCheckInput {
  label: string;
  baseSkill: number;
  difficulty: number;
  /** Positive numbers are penalties (impairment, encumbrance, multi-action, etc.) subtracted from Skill or added to Diff */
  woundPenalty?: number;
  encumbrancePenalty?: number; // negative or 0 from derived.encumbrancePenalty
  sleepPenalty?: number;
  exertionPenalty?: number;
  naturalDebility?: boolean; // +4 Diff
  multiActionPenalty?: number; // +0/+2/+4/+6 Diff
  defenseAttackPenalty?: number; // penalty from Dodge/Retreat
  aimBonus?: number; // subtracts from Diff
  miscSkillMod?: number; // +/- to skill
  miscDiffMod?: number; // +/- to difficulty
  /** Combat graze / hit quality check */
  isAttack?: boolean;
  /** Force a specific 1d10 roll (for deterministic testing) */
  forcedRoll?: number;
}

export interface CorpsCheckResult {
  label: string;
  effectiveSkill: number;
  effectiveDifficulty: number;
  diffGap: number;
  /** Target needed on 1d10 (<= target succeeds). null = Auto-Success or Impossible */
  targetRoll: number | null;
  roll: number | null;
  outcome: 'auto_success' | 'success' | 'graze' | 'failure' | 'impossible';
  damageTier?: 'full' | 'half' | 'graze' | 'miss';
  onATen?: boolean;
  longShot?: boolean;
  breakdown: string[];
  summaryText: string;
}

/**
 * Evaluate a CORPS v1.0 1d10 check (pp. 13–15, 45–46):
 *  - If Effective Skill >= Effective Difficulty => Automatic Success!
 *  - Otherwise gap = Diff - Skill:
 *      gap = 1 -> roll <= 9
 *      gap = 2 -> roll <= 7
 *      gap = 3 -> roll <= 5
 *      gap = 4 -> roll <= 3
 *      gap = 5 -> roll <= 1
 *      gap >= 6 -> Impossible (unless Long Shot: 10 + 10)
 *  - Formula: target = 11 - 2 * gap
 *  - Attack Graze (CORPS v1.0 p. 40):
 *      - Made exactly (gap === 0 or roll === target) => Graze (1 dmg if armor penetrated)
 *      - Made by 1 (gap === -1 or roll === target - 1) => Half damage (rounded up)
 *      - Made by 2+ (gap <= -2 or roll <= target - 2) => Full damage
 *      - Any roll > target => Miss (not a graze)
 */
export function evaluateCorpsCheck(input: CorpsCheckInput): CorpsCheckResult {
  const breakdown: string[] = [];
  let effSkill = Math.round(Number(input.baseSkill) || 0);
  let effDiff = Math.round(Number(input.difficulty) || 0);

  breakdown.push(`Base Skill ${effSkill}`);
  breakdown.push(`Base Diff ${effDiff}`);

  const woundPen = Math.max(0, Math.round(Number(input.woundPenalty) || 0));
  if (woundPen > 0) {
    effSkill -= woundPen;
    breakdown.push(`Wound/Imp −${woundPen} Skill`);
  }

  const encPen = Math.abs(Math.min(0, Math.round(Number(input.encumbrancePenalty) || 0)));
  if (encPen > 0) {
    effSkill -= encPen;
    breakdown.push(`Encumbrance −${encPen} Skill`);
  }

  const sleepPen = Math.max(0, Math.round(Number(input.sleepPenalty) || 0));
  if (sleepPen > 0) {
    effSkill -= sleepPen;
    breakdown.push(`Sleep −${sleepPen} Skill`);
  }

  const exertPen = Math.max(0, Math.round(Number(input.exertionPenalty) || 0));
  if (exertPen > 0) {
    effSkill -= exertPen;
    breakdown.push(`Exertion −${exertPen} Skill`);
  }

  const defAtkPen = Math.max(0, Math.round(Number(input.defenseAttackPenalty) || 0));
  if (defAtkPen > 0) {
    effSkill -= defAtkPen;
    breakdown.push(`Dodge/Def −${defAtkPen} Skill`);
  }

  const miscSk = Math.round(Number(input.miscSkillMod) || 0);
  if (miscSk !== 0) {
    effSkill += miscSk;
    breakdown.push(`Misc Skill ${miscSk > 0 ? `+${miscSk}` : miscSk}`);
  }

  if (input.naturalDebility) {
    effDiff += 4;
    breakdown.push('Natural Debility +4 Diff');
  }

  const multiPen = Math.max(0, Math.round(Number(input.multiActionPenalty) || 0));
  if (multiPen > 0) {
    effDiff += multiPen;
    breakdown.push(`Multi-Action +${multiPen} Diff`);
  }

  const aimB = Math.max(0, Math.round(Number(input.aimBonus) || 0));
  if (aimB > 0) {
    effDiff -= aimB;
    breakdown.push(`Aim/Brace −${aimB} Diff`);
  }

  const miscDiff = Math.round(Number(input.miscDiffMod) || 0);
  if (miscDiff !== 0) {
    effDiff += miscDiff;
    breakdown.push(`Misc Diff ${miscDiff > 0 ? `+${miscDiff}` : miscDiff}`);
  }

  const gap = effDiff - effSkill;
  if (gap <= 0) {
    // CORPS v1.0 p. 40: auto-success by 0 => Graze, by 1 => Half DV, by 2+ => Full DV
    const autoTier: CorpsCheckResult['damageTier'] = input.isAttack
      ? gap === 0
        ? 'graze'
        : gap === -1
          ? 'half'
          : 'full'
      : undefined;
    const autoOutcome: CorpsCheckResult['outcome'] =
      input.isAttack && gap === 0 ? 'graze' : 'auto_success';
    const autoTag =
      input.isAttack
        ? autoTier === 'graze'
          ? ' · Graze (1 dmg if armor penetrated)'
          : autoTier === 'half'
            ? ' · Half Hit (½ DV, round up)'
            : ' · Full Hit'
        : '';
    return {
      label: input.label,
      effectiveSkill: effSkill,
      effectiveDifficulty: effDiff,
      diffGap: gap,
      targetRoll: null,
      roll: null,
      outcome: autoOutcome,
      damageTier: autoTier,
      breakdown,
      summaryText: `${input.label}: AUTO SUCCESS${autoTag} (Eff Skill ${effSkill} ≥ Diff ${effDiff})`,
    };
  }

  const target = 11 - 2 * gap;
  if (target < 1) {
    return {
      label: input.label,
      effectiveSkill: effSkill,
      effectiveDifficulty: effDiff,
      diffGap: gap,
      targetRoll: 0,
      roll: null,
      outcome: 'impossible',
      damageTier: input.isAttack ? 'miss' : undefined,
      longShot: true,
      breakdown,
      summaryText: `${input.label}: IMPOSSIBLE (Eff Skill ${effSkill} vs Diff ${effDiff}, Gap +${gap} — Long Shot only)`,
    };
  }

  const roll =
    typeof input.forcedRoll === 'number' && input.forcedRoll >= 1 && input.forcedRoll <= 10
      ? Math.round(input.forcedRoll)
      : Math.floor(Math.random() * 10) + 1;

  if (roll <= target) {
    // CORPS v1.0 p. 40: roll === target => Graze (1 dmg if penetrated); roll === target - 1 => Half DV; else Full
    const margin = target - roll;
    const hitTier: CorpsCheckResult['damageTier'] = input.isAttack
      ? margin === 0
        ? 'graze'
        : margin === 1
          ? 'half'
          : 'full'
      : undefined;
    const outcome: CorpsCheckResult['outcome'] =
      input.isAttack && margin === 0 ? 'graze' : 'success';
    return {
      label: input.label,
      effectiveSkill: effSkill,
      effectiveDifficulty: effDiff,
      diffGap: gap,
      targetRoll: target,
      roll,
      outcome,
      damageTier: hitTier,
      breakdown,
      summaryText: `${input.label}: ${hitTier === 'graze' ? 'GRAZE' : 'SUCCESS'} — Rolled ${roll} vs ≤${target} (Eff Skill ${effSkill} vs Diff ${effDiff})${
        input.isAttack
          ? hitTier === 'graze'
            ? ' · Exact hit (1 dmg if armor penetrated)'
            : hitTier === 'half'
              ? ' · Made by 1 (½ DV, round up)'
              : ' · Full Hit'
          : ''
      }`,
    };
  }

  const onATen = roll === 10;
  return {
    label: input.label,
    effectiveSkill: effSkill,
    effectiveDifficulty: effDiff,
    diffGap: gap,
    targetRoll: target,
    roll,
    outcome: 'failure',
    damageTier: input.isAttack ? 'miss' : undefined,
    onATen,
    breakdown,
    summaryText: `${input.label}: FAIL — Rolled ${roll} vs ≤${target}${onATen ? ' (ON A 10 — Complication/Botch!)' : ''} (Eff Skill ${effSkill} vs Diff ${effDiff})`,
  };
}
