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
export type CorpsCombatArc = 'front' | 'side' | 'side_right_longarm' | 'side_left_longarm' | 'rear';
export type CorpsCombatDefenseMode = 'none' | 'dodge' | 'martial_dodge' | 'retreat';
export type CorpsCombatWeaponDefense = 'none' | 'block' | 'parry' | 'called_block';
export type CorpsCombatStatus = 'active' | 'stunned' | 'unconscious' | 'down' | 'dead' | 'fled';

export type CorpsLocImpKey = 'head' | 'torso' | 'abdomen' | 'rArm' | 'lArm' | 'rLeg' | 'lLeg' | 'wholeBody';
export interface CorpsLocImpBucket {
  highest: number;
  count: number;
  total: number;
}
export type CorpsLocImpEntry = number | CorpsLocImpBucket;

export type CorpsLimbChoice = 'rArm' | 'lArm' | 'both_arms' | 'rLeg' | 'lLeg' | 'head' | 'torso' | 'none';
export type CorpsActionLimbCategory =
  | 'punch_melee_1h'
  | 'weapon_2h'
  | 'ranged_1h'
  | 'ranged_2h'
  | 'kick_leg'
  | 'block_unarmed'
  | 'block_weapon_1h'
  | 'block_weapon_2h'
  | 'head_awr'
  | 'run_exert'
  | 'general';

export interface CorpsActiveDefenseEntry {
  id: string;
  kind: 'block' | 'parry' | 'called_block' | 'called_parry';
  label?: string;
  skillName: string;
  skillLevel: number;
  weaponName?: string;
  weaponInitMod?: number;
  weaponDv?: number;
  weaponDmgClass?: 'L' | 'C' | 'N';
  weaponAv?: number;
  shieldAv?: number;
  shieldBlockBonus?: number;
  isWeaponOrShield?: boolean;
  calledLocation?: string;
  limb?: 'rArm' | 'lArm' | 'both_arms';
  /** Optional off-hand difficulty penalty applied to this Block/Parry */
  offHandPenalty?: number;
  /** CORPS p. 58: Combination maneuver adds +1 Diff (-1 Modified Def) to combined blocks/parries */
  comboPenalty?: boolean;
  /** CORPS p. 54: Unused block/parry carried over from prior second (0 prior-turn consecutive penalty) */
  carriedOver?: boolean;
  /** Marked true once this defense entry has been spent in the current second */
  used?: boolean;
  expiresAtSegment?: number | null;
}

export interface CorpsComboActionSlot {
  slotIndex: 0 | 1;
  kind: 'attack' | 'block' | 'parry' | 'called_block' | 'action';
  actionText: string;
  skillName?: string;
  weaponName?: string;
  weaponMode?: 'swing' | 'thrust' | 'blunt' | 'default';
  targetQuery?: string | null;
  targetId?: string | null;
  hitLocation?: string | null;
  calledLocation?: string | null;
  limb?: CorpsLimbChoice | null;
  miscDiff?: number | null;
  extraDiff?: number | null;
  extraType?: 'non_lethal' | 'lethal' | null;
}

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
  weaponSkillMod?: number;
  weaponAv?: number;
  twoHandedCapable?: boolean;
  dvSummary?: string;
  isCompetitiveSkill?: boolean;
  /** True when defaulting to raw Attribute Aptitude with 0 SP & no Familiarity (CORPS p. 37: never auto-succeeds) */
  isUntrainedAptitude?: boolean;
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
  /** True when the combatant's opening skill is an untrained Attribute Aptitude default (CORPS p. 37) */
  isUntrainedAptitude?: boolean;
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
  /** Optional handedness from sheet ('right' | 'left' | '') */
  handedness?: 'right' | 'left' | '';
  /** Ambidexterity off-hand offset (0..2 from AGL_offhand / Physical Ad: Ambidexterity) */
  ambidexterityOffset?: number;
  /** Weapon-inherent skill modifier applied before Initiative (CORPS p. 127) */
  weaponSkillMod?: number;
  /** Per-location impairment snapshot supporting accumulating { highest, count, total } or legacy numbers */
  locImp?: Partial<Record<CorpsLocImpKey, CorpsLocImpEntry>>;
  /** Stack of active Blocks, Parries, and Called Blocks (defender chooses which to spend) */
  activeDefenses?: CorpsActiveDefenseEntry[];
  /** Allocated Variable Dodge points (0..AGL Apt or 0..Martial Dodge skill, CORPS p. 56) */
  dodgeAllocated?: number;
  /** Retreat active flag (CORPS p. 56) */
  retreatActive?: boolean;
  /** True when Dodge/Retreat carried over from prior second until dodgeExpirySegment */
  dodgeCarriedOver?: boolean;
  /** Segment on which carried-over Dodge/Retreat expires unless re-declared (AGL / MA skill / AGL Apt) */
  dodgeExpirySegment?: number | null;
  /** Martial Arts skill level for Martial Dodge carryover expiry */
  martialArtsSkill?: number;
  /** Accumulating turn shock tracker (CORPS p. 50: highest + (count - 1)) */
  turnShockHighest?: number;
  turnShockHitCount?: number;
  turnShockValue?: number;
  /** Pain Tolerance WIL Aptitude value (0 if character lacks Pain Tolerance) */
  painTolerance?: number;
}

export interface CorpsPendingCombo {
  targetSeg: number;
  queuedAtSeg: number;
  actions: string;
  slots?: CorpsComboActionSlot[];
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
  side_right_longarm: { label: 'Right-Side Longarm (−2 Init / +1 Diff)', initMod: -2, short: 'R.Longarm −2' },
  side_left_longarm: { label: 'Left-Side Longarm (−2 Init / +1 Diff)', initMod: -2, short: 'L.Longarm −2' },
  rear: { label: 'Rear Arc (−3 Init)', initMod: -3, short: 'Rear −3' },
};

/**
 * CORPS pp. 42, 45: Firing a 2H longarm into the dominant-side arc incurs -2 Init & +1 Diff
 * (Right arc for right-handed shooters; Left arc for left-handed shooters).
 * Ambidexterity (+2 AGL_offhand) negates this extra longarm shoulder penalty back to standard Side Arc (-1 Init / +0 Diff).
 */
export function getLongarmSideArcMod(
  arc: CorpsCombatArc,
  handedness: 'right' | 'left' | '' | undefined,
  ambidexterityOffset = 0
): { initMod: number; diffMod: number; note: string } {
  const ambi = Math.max(0, Math.min(2, Math.round(Number(ambidexterityOffset) || 0)));
  if (arc === 'front') return { initMod: 0, diffMod: 0, note: '' };
  if (arc === 'rear') return { initMod: -3, diffMod: 0, note: 'Rear Arc (−3 Init)' };
  if (arc === 'side') return { initMod: -1, diffMod: 0, note: 'Side Arc (−1 Init)' };

  const isDominantSideLongarm =
    (arc === 'side_right_longarm' && handedness !== 'left') ||
    (arc === 'side_left_longarm' && handedness === 'left');

  if (!isDominantSideLongarm) {
    return { initMod: -1, diffMod: 0, note: 'Off-Side Arc (−1 Init)' };
  }
  if (ambi >= 1) {
    return {
      initMod: -1,
      diffMod: 0,
      note: 'Side Arc (−1 Init · Ambidexterity negates dominant-side longarm penalty)',
    };
  }
  return {
    initMod: -2,
    diffMod: 1,
    note: `${arc === 'side_left_longarm' ? 'Left' : 'Right'}-Side Longarm (−2 Init, +1 Diff)`,
  };
}

/**
 * Normalize legacy numeric or structured accumulating location impairment entry.
 */
export function normalizeLocImpEntry(raw: CorpsLocImpEntry | undefined | null): CorpsLocImpBucket {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const n = Math.max(0, Math.round(raw));
    return { highest: n, count: n > 0 ? 1 : 0, total: n };
  }
  if (raw && typeof raw === 'object') {
    const highest = Math.max(0, Math.round(Number(raw.highest) || 0));
    const count = highest > 0 ? Math.max(1, Math.round(Number(raw.count) || 1)) : 0;
    const computedTotal = highest > 0 ? highest + Math.max(0, count - 1) : 0;
    const total = Number.isFinite(Number(raw.total)) ? Math.max(computedTotal, Math.round(Number(raw.total))) : computedTotal;
    return { highest, count, total };
  }
  return { highest: 0, count: 0, total: 0 };
}

/**
 * CORPS pp. 48, 50 & Expansion p. 14 accumulating severity rule:
 * Multiple hits on the same turn/location accumulate as `highest + (count - 1)`.
 */
export function accumulateCorpsSeverity(
  currentHighest: number,
  currentCount: number,
  incoming: number,
  maxCap?: number
): { highest: number; count: number; total: number; delta: number } {
  const clamp = (v: number) => (typeof maxCap === 'number' && Number.isFinite(maxCap) ? Math.min(maxCap, v) : v);
  const inc = Math.max(0, Math.round(Number(incoming) || 0));
  const prevH = Math.max(0, Math.round(Number(currentHighest) || 0));
  const prevC = prevH > 0 ? Math.max(1, Math.round(Number(currentCount) || 1)) : 0;
  const prevTotal = prevH > 0 ? clamp(prevH + Math.max(0, prevC - 1)) : 0;
  if (inc <= 0) {
    return { highest: prevH, count: prevC, total: prevTotal, delta: 0 };
  }
  const nextH = Math.max(prevH, inc);
  const nextC = prevC + 1;
  const nextTotal = clamp(nextH + Math.max(0, nextC - 1));
  return {
    highest: nextH,
    count: nextC,
    total: nextTotal,
    delta: Math.max(0, nextTotal - prevTotal),
  };
}

/**
 * CORPS pp. 24, 60, 65, 92 Off-Hand Penalty & Ambidexterity (5 AP Physical Advantage) offset.
 *  - Melee / Ranged weapon off-hand: +2 Diff (offset by Ambidexterity up to 2)
 *  - Unarmed attack / Block off-hand: +1 Diff (offset by Ambidexterity up to 2)
 *  - Throwing off-hand: -2 STR (offset by Ambidexterity up to 2)
 */
export function computeOffHandPenalty(
  kind: 'weapon' | 'unarmed' | 'throw' | 'block',
  isOffHand: boolean,
  ambidexterityOffset = 0
): { diffPenalty: number; strPenalty: number; offsetApplied: number; note: string } {
  if (!isOffHand) return { diffPenalty: 0, strPenalty: 0, offsetApplied: 0, note: '' };
  const ambi = Math.max(0, Math.min(2, Math.round(Number(ambidexterityOffset) || 0)));
  if (kind === 'throw') {
    const strPenalty = Math.max(0, 2 - ambi);
    const offsetApplied = Math.min(2, ambi);
    return {
      diffPenalty: 0,
      strPenalty,
      offsetApplied,
      note: strPenalty > 0 ? `Off-hand throw (−${strPenalty} STR)` : 'Off-hand throw (negated by Ambidexterity)',
    };
  }
  const baseDiff = kind === 'weapon' ? 2 : 1;
  const diffPenalty = Math.max(0, baseDiff - ambi);
  const offsetApplied = Math.min(baseDiff, ambi);
  return {
    diffPenalty,
    strPenalty: 0,
    offsetApplied,
    note:
      diffPenalty > 0
        ? `Off-hand (+${diffPenalty} Diff${offsetApplied > 0 ? `, −${offsetApplied} Ambi` : ''})`
        : 'Off-hand (negated by Ambidexterity)',
  };
}

export function isOffHandLimb(
  limb: CorpsLimbChoice | undefined | null,
  handedness: 'right' | 'left' | '' | undefined
): boolean {
  if (!handedness || !limb || limb === 'both_arms' || limb === 'none') return false;
  if (handedness === 'right') return limb === 'lArm';
  if (handedness === 'left') return limb === 'rArm';
  return false;
}

export function getAvailableLimbsForAction(
  category: CorpsActionLimbCategory
): Array<{ limb: CorpsLimbChoice; label: string }> {
  if (category === 'weapon_2h' || category === 'ranged_2h' || category === 'block_weapon_2h') {
    return [
      { limb: 'rArm', label: 'Right Arm (1H)' },
      { limb: 'lArm', label: 'Left Arm (1H)' },
      { limb: 'both_arms', label: 'Both Arms (2H)' },
    ];
  }
  if (
    category === 'punch_melee_1h' ||
    category === 'ranged_1h' ||
    category === 'block_unarmed' ||
    category === 'block_weapon_1h'
  ) {
    return [
      { limb: 'rArm', label: 'Right Arm' },
      { limb: 'lArm', label: 'Left Arm' },
    ];
  }
  if (category === 'kick_leg') {
    return [
      { limb: 'rLeg', label: 'Right Leg' },
      { limb: 'lLeg', label: 'Left Leg' },
    ];
  }
  if (category === 'head_awr') {
    return [{ limb: 'head', label: 'Head' }];
  }
  return [{ limb: 'torso', label: 'Body' }];
}

/**
 * CORPS pp. 42, 47–48 Limb-specific Impairment for Initiative & Actions:
 * Only impairment on the limb/attribute actually used (+ half round-down adjacent torso/abdomen + wholeBody) applies.
 * For 2H actions ('both_arms'), uses Math.floor((rArm + lArm) / 2).
 */
export function computeLimbImpairment(
  locImp: Partial<Record<CorpsLocImpKey, CorpsLocImpEntry>> | undefined | null,
  category: CorpsActionLimbCategory,
  chosenLimb?: CorpsLimbChoice | null,
  fallbackImp = 0
): { total: number; breakdown: string } {
  if (!locImp || Object.keys(locImp).length === 0) {
    const fb = Math.max(0, Math.round(Number(fallbackImp) || 0));
    return { total: fb, breakdown: fb > 0 ? `Imp ${fb}` : 'Imp 0' };
  }
  const get = (k: CorpsLocImpKey) => normalizeLocImpEntry(locImp[k]).total;
  const wb = get('wholeBody');
  const torsoSpill = Math.floor(get('torso') / 2);
  const abdSpill = Math.floor(get('abdomen') / 2);
  const rArm = get('rArm');
  const lArm = get('lArm');
  const rLeg = get('rLeg');
  const lLeg = get('lLeg');
  const head = get('head');

  const parts: string[] = [];
  let limbPart = 0;
  let spillPart = 0;

  const effLimb: CorpsLimbChoice =
    chosenLimb && chosenLimb !== 'none'
      ? chosenLimb
      : category === 'kick_leg'
        ? rLeg <= lLeg
          ? 'rLeg'
          : 'lLeg'
        : category === 'weapon_2h' || category === 'ranged_2h' || category === 'block_weapon_2h'
          ? 'both_arms'
          : category === 'punch_melee_1h' ||
              category === 'ranged_1h' ||
              category === 'block_unarmed' ||
              category === 'block_weapon_1h'
            ? rArm <= lArm
              ? 'rArm'
              : 'lArm'
            : category === 'head_awr'
              ? 'head'
              : 'torso';

  if (effLimb === 'rArm') {
    limbPart = rArm;
    spillPart = torsoSpill;
    if (rArm > 0) parts.push(`R.Arm ${rArm}`);
    if (torsoSpill > 0) parts.push(`Torso spill ${torsoSpill}`);
  } else if (effLimb === 'lArm') {
    limbPart = lArm;
    spillPart = torsoSpill;
    if (lArm > 0) parts.push(`L.Arm ${lArm}`);
    if (torsoSpill > 0) parts.push(`Torso spill ${torsoSpill}`);
  } else if (effLimb === 'both_arms') {
    limbPart = Math.floor((rArm + lArm) / 2);
    spillPart = torsoSpill;
    if (limbPart > 0) parts.push(`2H Arms avg(${rArm},${lArm})=${limbPart}`);
    if (torsoSpill > 0) parts.push(`Torso spill ${torsoSpill}`);
  } else if (effLimb === 'rLeg') {
    limbPart = rLeg;
    spillPart = abdSpill;
    if (rLeg > 0) parts.push(`R.Leg ${rLeg}`);
    if (abdSpill > 0) parts.push(`Abd spill ${abdSpill}`);
  } else if (effLimb === 'lLeg') {
    limbPart = lLeg;
    spillPart = abdSpill;
    if (lLeg > 0) parts.push(`L.Leg ${lLeg}`);
    if (abdSpill > 0) parts.push(`Abd spill ${abdSpill}`);
  } else if (effLimb === 'head') {
    limbPart = head;
    spillPart = torsoSpill;
    if (head > 0) parts.push(`Head ${head}`);
    if (torsoSpill > 0) parts.push(`Torso spill ${torsoSpill}`);
  } else if (category === 'run_exert') {
    limbPart = Math.max(rLeg, lLeg);
    spillPart = torsoSpill + abdSpill;
    if (limbPart > 0) parts.push(`Legs ${limbPart}`);
    if (torsoSpill > 0) parts.push(`Torso ${torsoSpill}`);
    if (abdSpill > 0) parts.push(`Abd ${abdSpill}`);
  } else {
    // General action: torso/abdomen/wholeBody only (not uninvolved arms/legs)
    limbPart = Math.max(get('torso'), get('abdomen'));
    if (limbPart > 0) parts.push(`Torso/Abd ${limbPart}`);
  }

  if (wb > 0) parts.push(`Whole Body ${wb}`);
  const total = Math.max(0, limbPart + spillPart + wb);
  return { total, breakdown: parts.length > 0 ? parts.join(' + ') : 'Imp 0' };
}

export function shouldPromptHurtLimb(
  locImp: Partial<Record<CorpsLocImpKey, CorpsLocImpEntry>> | undefined | null,
  category: CorpsActionLimbCategory
): boolean {
  if (!locImp) return false;
  const get = (k: CorpsLocImpKey) => normalizeLocImpEntry(locImp[k]).total;
  if (
    category === 'punch_melee_1h' ||
    category === 'weapon_2h' ||
    category === 'ranged_1h' ||
    category === 'ranged_2h' ||
    category === 'block_unarmed' ||
    category === 'block_weapon_1h' ||
    category === 'block_weapon_2h'
  ) {
    return get('rArm') > 0 || get('lArm') > 0;
  }
  if (category === 'kick_leg') {
    return get('rLeg') > 0 || get('lLeg') > 0;
  }
  return false;
}

/**
 * Exact CORPS v1.0 p. 50 Stun Check Difficulty:
 *  - Computed from damage AFTER Pain Tolerance + eventually fatal location modifier (returns 0 if dmgAfterPain <= 0):
 *    - Head / Groin: min(12, (dmgAfterPain + 1) * 2)
 *    - Torso / Abdomen / Whole Body: min(10, dmgAfterPain * 2)
 *    - Arm / Leg: min(8, max(0, (dmgAfterPain - 1) * 2))
 */
export function computeCorpsStunDifficulty(
  dmgAfterPain: number,
  locKey: string | undefined
): { difficulty: number; locMod: number; cap: number; note: string } {
  const dmg = Math.max(0, Math.round(Number(dmgAfterPain) || 0));
  if (dmg <= 0) {
    return { difficulty: 0, locMod: 0, cap: 0, note: '0 dmg after Pain Tolerance — no Stun check' };
  }
  const k = String(locKey || 'torso').trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (k === 'head' || k === 'face' || k === 'eye' || k === 'eyes' || k === 'throat' || k === 'neck' || k === 'groin') {
    const difficulty = Math.min(12, (dmg + 1) * 2);
    return { difficulty, locMod: 1, cap: 12, note: `Head/Groin: min(12, (${dmg}+1)×2) = ${difficulty}` };
  }
  if (
    k === 'rarm' ||
    k === 'larm' ||
    k === 'rightarm' ||
    k === 'leftarm' ||
    k === 'arm' ||
    k === 'hand' ||
    k === 'rleg' ||
    k === 'lleg' ||
    k === 'rightleg' ||
    k === 'leftleg' ||
    k === 'leg' ||
    k === 'foot'
  ) {
    const difficulty = Math.min(8, Math.max(0, (dmg - 1) * 2));
    return { difficulty, locMod: -1, cap: 8, note: `Limb: min(8, max(0, (${dmg}−1)×2)) = ${difficulty}` };
  }
  const difficulty = Math.min(10, dmg * 2);
  return { difficulty, locMod: 0, cap: 10, note: `Torso/Body: min(10, ${dmg}×2) = ${difficulty}` };
}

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
  | 'weaponSkillMod'
  | 'impairmentPenalty'
  | 'readying'
  | 'heldBonus'
  | 'arc'
  | 'miscInitMod'
  | 'handedness'
  | 'ambidexterityOffset'
>): number {
  const skill = Math.round(Number(c.openingSkillLevel) || 0) + Math.round(Number(c.weaponSkillMod) || 0);
  const wMod = Math.round(Number(c.weaponInitMod) || 0);
  const imp = Math.max(0, Math.round(Number(c.impairmentPenalty) || 0));
  const readyMod = c.readying ? -2 : 0;
  const heldMod = c.heldBonus ? 2 : 0;
  const arcMod = getLongarmSideArcMod(c.arc, c.handedness, c.ambidexterityOffset ?? 0).initMod;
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
 * Compute CORPS Aiming / Setting & Bracing bonus (CORPS Basic p. 65):
 *   ceil(sqrt(seconds)) (1s=+1, 2-4s=+2, 5-9s=+3, 10-16s=+4, 17-25s=+5),
 *   capped by weapon effective RM (RM + 1 if braced, plus scope bonus up to effective RM; min 1 for 1s set).
 */
export function computeAimBonus(
  aimSeconds: number,
  weaponRm?: number,
  opts?: { braced?: boolean; scopePower?: number }
): number {
  const sec = Math.max(0, Math.floor(Number(aimSeconds) || 0));
  if (sec <= 0) return 0;
  const raw = Math.ceil(Math.sqrt(sec));
  const val = Math.max(1, raw);
  if (weaponRm !== undefined && Number.isFinite(weaponRm)) {
    const baseRm = Math.max(0, Math.floor(weaponRm)) + (opts?.braced ? 1 : 0);
    const scopeP = opts?.scopePower && opts.scopePower >= 2 ? Math.floor(opts.scopePower) : 0;
    const effRm = baseRm + (scopeP >= 2 ? Math.min(scopeP, baseRm) : 0);
    // CORPS Basic p. 65: minimum -1 for 1 second set time regardless of weapon RM
    const cap = Math.max(1, effRm);
    return Math.min(val, cap);
  }
  return val;
}

export interface CorpsDefenseBreakdown {
  effectiveBaseDef: number;
  modifiedDef: number;
  attackPenaltyFromDefense: number;
  kiDamageStrBonus: number;
  kiDefPenalty: number;
  dodgeEffectiveBonus: number;
  selectedDefense: CorpsActiveDefenseEntry | null;
  summary: string;
}

export interface CorpsSubLocationMeta {
  key: string;
  label: string;
  parentLoc: 'head' | 'rArm' | 'torso' | 'lArm' | 'abdomen' | 'rLeg' | 'lLeg';
  calledShotMod: number;
  /** CORPS Rules Expansion p. 9 single-blow DV threshold for Blowthrough/Blowoff */
  blowthroughLimit: number;
  /** Expansion p. 9: Head (except Ear, Eye, Jaw/Mouth) & Chest/Torso Blowthrough = Autokill; others = Auto Eventually Fatal */
  autokillOnBlowthrough: boolean;
  /** Expansion p. 14: Groin stun/KO uses Head formula */
  usesHeadKo?: boolean;
  note?: string;
}

/**
 * Complete CORPS Basic (p. 62) + CORPS Rules Expansion (pp. 9, 12–14) Called Shot & Blowthrough Sub-Location Table.
 */
export const CORPS_SUBLOC_META: Record<string, CorpsSubLocationMeta> = {
  head: { key: 'head', label: 'Head', parentLoc: 'head', calledShotMod: 2, blowthroughLimit: 10, autokillOnBlowthrough: true },
  face: { key: 'face', label: 'Face', parentLoc: 'head', calledShotMod: 2, blowthroughLimit: 8, autokillOnBlowthrough: true, note: 'Expansion p. 12: Small (+2), Blowthrough 8' },
  jaw: { key: 'jaw', label: 'Jaw / Mouth', parentLoc: 'head', calledShotMod: 3, blowthroughLimit: 6, autokillOnBlowthrough: false, note: 'Blowthrough = Auto EF (not Autokill)' },
  skull: { key: 'skull', label: 'Skull', parentLoc: 'head', calledShotMod: 3, blowthroughLimit: 10, autokillOnBlowthrough: true },
  throat: { key: 'throat', label: 'Throat / Neck', parentLoc: 'head', calledShotMod: 3, blowthroughLimit: 4, autokillOnBlowthrough: true, note: 'Frontal break = crushed trachea; rear = paralysis' },
  eye: { key: 'eye', label: 'Eye', parentLoc: 'head', calledShotMod: 4, blowthroughLimit: 2, autokillOnBlowthrough: false, note: 'Bypasses unsealed armor; Blowthrough = Auto EF' },
  ear: { key: 'ear', label: 'Ear', parentLoc: 'head', calledShotMod: 4, blowthroughLimit: 2, autokillOnBlowthrough: false, note: 'Blowthrough = Auto EF (not Autokill)' },
  torso: { key: 'torso', label: 'Torso / Mid Chest', parentLoc: 'torso', calledShotMod: 1, blowthroughLimit: 5, autokillOnBlowthrough: true },
  ribs: { key: 'ribs', label: 'Ribs', parentLoc: 'torso', calledShotMod: 2, blowthroughLimit: 4, autokillOnBlowthrough: true },
  collar: { key: 'collar', label: 'Collar', parentLoc: 'torso', calledShotMod: 3, blowthroughLimit: 3, autokillOnBlowthrough: true },
  spine: { key: 'spine', label: 'Spine', parentLoc: 'torso', calledShotMod: 3, blowthroughLimit: 5, autokillOnBlowthrough: true, note: 'Broken bone or 3+ LT triggers paralysis risk' },
  heart: { key: 'heart', label: 'Heart', parentLoc: 'torso', calledShotMod: 4, blowthroughLimit: 5, autokillOnBlowthrough: true },
  abdomen: { key: 'abdomen', label: 'Abdomen / Stomach', parentLoc: 'abdomen', calledShotMod: 1, blowthroughLimit: 5, autokillOnBlowthrough: false },
  groin: { key: 'groin', label: 'Groin', parentLoc: 'abdomen', calledShotMod: 3, blowthroughLimit: 3, autokillOnBlowthrough: false, usesHeadKo: true, note: 'Expansion p. 14: Stun/KO uses Head (+1, cap 12)' },
  rArm: { key: 'rArm', label: 'Right Arm', parentLoc: 'rArm', calledShotMod: 2, blowthroughLimit: 5, autokillOnBlowthrough: false },
  lArm: { key: 'lArm', label: 'Left Arm', parentLoc: 'lArm', calledShotMod: 2, blowthroughLimit: 5, autokillOnBlowthrough: false },
  shoulder: { key: 'shoulder', label: 'Shoulder', parentLoc: 'rArm', calledShotMod: 3, blowthroughLimit: 5, autokillOnBlowthrough: false },
  upperArm: { key: 'upperArm', label: 'Upper Arm', parentLoc: 'rArm', calledShotMod: 2, blowthroughLimit: 4, autokillOnBlowthrough: false },
  elbow: { key: 'elbow', label: 'Elbow', parentLoc: 'rArm', calledShotMod: 3, blowthroughLimit: 3, autokillOnBlowthrough: false },
  lowerArm: { key: 'lowerArm', label: 'Lower Arm', parentLoc: 'rArm', calledShotMod: 2, blowthroughLimit: 4, autokillOnBlowthrough: false },
  hand: { key: 'hand', label: 'Hand', parentLoc: 'rArm', calledShotMod: 3, blowthroughLimit: 3, autokillOnBlowthrough: false },
  fingers: { key: 'fingers', label: 'Fingers', parentLoc: 'rArm', calledShotMod: 4, blowthroughLimit: 2, autokillOnBlowthrough: false },
  rLeg: { key: 'rLeg', label: 'Right Leg', parentLoc: 'rLeg', calledShotMod: 2, blowthroughLimit: 5, autokillOnBlowthrough: false },
  lLeg: { key: 'lLeg', label: 'Left Leg', parentLoc: 'lLeg', calledShotMod: 2, blowthroughLimit: 5, autokillOnBlowthrough: false },
  hip: { key: 'hip', label: 'Hip / Buttock', parentLoc: 'rLeg', calledShotMod: 3, blowthroughLimit: 5, autokillOnBlowthrough: false },
  thigh: { key: 'thigh', label: 'Thigh', parentLoc: 'rLeg', calledShotMod: 2, blowthroughLimit: 4, autokillOnBlowthrough: false },
  knee: { key: 'knee', label: 'Knee', parentLoc: 'rLeg', calledShotMod: 4, blowthroughLimit: 3, autokillOnBlowthrough: false },
  shin: { key: 'shin', label: 'Shin / Calf', parentLoc: 'rLeg', calledShotMod: 2, blowthroughLimit: 5, autokillOnBlowthrough: false },
  foot: { key: 'foot', label: 'Foot', parentLoc: 'rLeg', calledShotMod: 3, blowthroughLimit: 4, autokillOnBlowthrough: false },
  toes: { key: 'toes', label: 'Toes', parentLoc: 'rLeg', calledShotMod: 4, blowthroughLimit: 3, autokillOnBlowthrough: false },
};

/**
 * CORPS v1.0 & Rules Expansion (Basic pp. 58, 61–62; Expansion p. 12) Called Shot Difficulty modifier:
 *  - Big (+1): Torso / Mid Chest / Abdomen / Stomach
 *  - Small (+2): Head / Face / Arms / Upper & Lower Arm / Ribs / Legs / Thigh / Shin
 *  - Very Small (+3): Jaw/Mouth / Skull / Throat/Neck / Shoulder / Elbow / Hand / Collar / Spine / Groin / Hip / Foot
 *  - Tiny (+4): Eye / Ear / Fingers / Knee / Toes / Heart
 */
export function getCorpsCalledShotMod(locationKey: string | undefined): number {
  const k = String(locationKey || '').trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (!k || k === 'random' || k === 'none' || k === 'wholebody' || k === 'body' || k === 'all') return 0;
  if (k === 'torso' || k === 'chest' || k === 'midchest' || k === 'abdomen' || k === 'abd' || k === 'gut' || k === 'stomach') {
    return 1;
  }
  if (
    k === 'head' ||
    k === 'face' ||
    k === 'arm' ||
    k === 'rarm' ||
    k === 'larm' ||
    k === 'rightarm' ||
    k === 'leftarm' ||
    k === 'upperarm' ||
    k === 'lowerarm' ||
    k === 'forearm' ||
    k === 'ribs' ||
    k === 'leg' ||
    k === 'rleg' ||
    k === 'lleg' ||
    k === 'rightleg' ||
    k === 'leftleg' ||
    k === 'upperleg' ||
    k === 'lowerleg' ||
    k === 'thigh' ||
    k === 'shin' ||
    k === 'calf'
  ) {
    return 2;
  }
  if (k === 'eye' || k === 'eyes' || k === 'ear' || k === 'ears' || k === 'finger' || k === 'fingers' || k === 'knee' || k === 'toes' || k === 'toe' || k === 'heart') {
    return 4;
  }
  if (
    k === 'jaw' ||
    k === 'mouth' ||
    k === 'jawmouth' ||
    k === 'skull' ||
    k === 'throat' ||
    k === 'neck' ||
    k === 'throatneck' ||
    k === 'shoulder' ||
    k === 'elbow' ||
    k === 'hand' ||
    k === 'rhand' ||
    k === 'lhand' ||
    k === 'collar' ||
    k === 'spine' ||
    k === 'groin' ||
    k === 'hip' ||
    k === 'buttock' ||
    k === 'foot' ||
    k === 'rfoot' ||
    k === 'lfoot'
  ) {
    return 3;
  }
  return 2;
}

/**
 * Normalize a location key (including Expansion p. 12 sub-locations) to its primary CORPS hit location bucket.
 */
export function normalizeHitLocBucket(locationKey: string | undefined): string {
  const k = String(locationKey || '').trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (
    k === 'head' ||
    k === 'face' ||
    k === 'jaw' ||
    k === 'mouth' ||
    k === 'jawmouth' ||
    k === 'skull' ||
    k === 'eye' ||
    k === 'eyes' ||
    k === 'ear' ||
    k === 'ears' ||
    k === 'throat' ||
    k === 'neck' ||
    k === 'throatneck'
  ) {
    return 'head';
  }
  if (k === 'torso' || k === 'chest' || k === 'midchest' || k === 'ribs' || k === 'collar' || k === 'heart' || k === 'spine' || k === 'back') {
    return 'torso';
  }
  if (k === 'abdomen' || k === 'abd' || k === 'gut' || k === 'stomach' || k === 'groin') return 'abdomen';
  if (k === 'rarm' || k === 'rightarm' || k === 'rhand' || k === 'shoulder' || k === 'upperarm' || k === 'elbow' || k === 'lowerarm' || k === 'hand' || k === 'fingers') return 'rArm';
  if (k === 'larm' || k === 'leftarm' || k === 'lhand') return 'lArm';
  if (k === 'rleg' || k === 'rightleg' || k === 'rfoot' || k === 'hip' || k === 'buttock' || k === 'thigh' || k === 'knee' || k === 'shin' || k === 'calf' || k === 'foot' || k === 'toes') return 'rLeg';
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
export function computeActiveDefenseBonus(
  def: CorpsActiveDefenseEntry,
  incomingHitLocation?: string
): { bonus: number; note: string } {
  const comboPen = def.comboPenalty ? 1 : 0;
  const offHandPen = Math.max(0, Math.round(Number(def.offHandPenalty) || 0));
  const baseSkill = Math.max(0, Math.round(Number(def.skillLevel) || 0));
  if (def.kind === 'parry' || def.kind === 'called_parry') {
    // CORPS v1.0 p. 57: Parry reduction is Math.max(1, -weaponInitMod) (minimum -1 even for +0/+1 Init weapons)
    const parryReduction = Math.max(1, -(Math.round(Number(def.weaponInitMod) || 0)));
    if (def.kind === 'called_parry') {
      const protectedLoc = def.calledLocation || 'torso';
      const calledMod = Math.max(1, getCorpsCalledShotMod(protectedLoc));
      if (incomingHitLocation) {
        const protectedBucket = normalizeHitLocBucket(protectedLoc);
        const hitBucket = normalizeHitLocBucket(incomingHitLocation);
        if (protectedBucket === hitBucket) {
          const bonus = Math.max(0, baseSkill - parryReduction + calledMod - comboPen - offHandPen);
          return {
            bonus,
            note: `Called Parry (${protectedLoc} +${calledMod}, −${parryReduction}${comboPen ? ', Combo −1' : ''}${offHandPen ? `, Off-hand −${offHandPen}` : ''}) +${bonus}`,
          };
        }
        const bonus = Math.max(0, baseSkill - parryReduction - calledMod - comboPen - offHandPen);
        return {
          bonus,
          note: `Called Parry miss (${protectedLoc} −${calledMod}, −${parryReduction}${comboPen ? ', Combo −1' : ''}${offHandPen ? `, Off-hand −${offHandPen}` : ''}) +${bonus}`,
        };
      }
      const bonus = Math.max(0, baseSkill - parryReduction - comboPen - offHandPen);
      return {
        bonus,
        note: `Called Parry [${protectedLoc} +${calledMod}/−${calledMod}, −${parryReduction}${comboPen ? ', Combo −1' : ''}] +${bonus}`,
      };
    }
    const bonus = Math.max(0, baseSkill - parryReduction - comboPen - offHandPen);
    return {
      bonus,
      note: `Parry (${def.weaponName || def.skillName}, −${parryReduction}${comboPen ? ', Combo −1' : ''}${offHandPen ? `, Off-hand −${offHandPen}` : ''}) +${bonus}`,
    };
  }
  if (def.kind === 'called_block') {
    const protectedLoc = def.calledLocation || 'torso';
    const calledMod = Math.max(1, getCorpsCalledShotMod(protectedLoc));
    const shieldBonus = Math.max(0, Math.round(Number(def.shieldBlockBonus) || 0));
    if (incomingHitLocation) {
      const protectedBucket = normalizeHitLocBucket(protectedLoc);
      const hitBucket = normalizeHitLocBucket(incomingHitLocation);
      if (protectedBucket === hitBucket) {
        const bonus = Math.max(0, baseSkill + shieldBonus + calledMod - comboPen - offHandPen);
        return {
          bonus,
          note: `Called Block (${protectedLoc} +${calledMod}${comboPen ? ', Combo −1' : ''}${offHandPen ? `, Off-hand −${offHandPen}` : ''}) +${bonus}`,
        };
      }
      const bonus = Math.max(0, baseSkill + shieldBonus - calledMod - comboPen - offHandPen);
      return {
        bonus,
        note: `Called Block miss (${protectedLoc} −${calledMod}${comboPen ? ', Combo −1' : ''}${offHandPen ? `, Off-hand −${offHandPen}` : ''}) +${bonus}`,
      };
    }
    const bonus = Math.max(0, baseSkill + shieldBonus - comboPen - offHandPen);
    return {
      bonus,
      note: `Called Block [${protectedLoc} +${calledMod}/−${calledMod}${comboPen ? ', Combo −1' : ''}] +${bonus}`,
    };
  }
  // Standard Block (unarmed or shield/weapon block)
  const shieldBonus = Math.max(0, Math.round(Number(def.shieldBlockBonus) || 0));
  const bonus = Math.max(0, baseSkill + shieldBonus - comboPen - offHandPen);
  return {
    bonus,
    note: `Block (${def.weaponName || def.skillName}${shieldBonus > 0 ? ` +${shieldBonus} shield` : ''}${comboPen ? ', Combo −1' : ''}${offHandPen ? `, Off-hand −${offHandPen}` : ''}) +${bonus}`,
  };
}

export function computeCombatantDefenses(
  c: CorpsCombatantState,
  incomingHitLocation?: string,
  options?: { isRanged?: boolean; selectedDefenseId?: string | null }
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
      dodgeEffectiveBonus: 0,
      selectedDefense: null,
      summary: c.status === 'dead' ? `Dead (${helplessDef} Def)` : `Unconscious / Helpless (${helplessDef} Def)`,
    };
  }

  const baseAglApt = Math.max(0, Math.round(Number(c.baseDefense) || 0));
  const fullAgl = Math.max(baseAglApt, Math.round(Number(c.aglAttr) || baseAglApt * 2));
  const dodgeSkill = Math.max(0, Math.round(Number(c.dodgeSkill) || 0));
  const blockSkill = Math.max(0, Math.round(Number(c.blockSkill) || 0));
  const kiSegs = Math.max(0, Math.round(Number(c.gatheringKiSegments) || 0));
  const pronePenalty = c.stance === 'prone' ? 2 : 0;
  const consecPen = c.dodgeCarriedOver ? 0 : computeMultiActionDiffPenalty(c.actionsTakenThisTurn);
  const isRetreating = c.defenseMode === 'retreat' || Boolean(c.retreatActive);

  let baseDef = isRetreating ? fullAgl : baseAglApt;
  let attackPenaltyFromDefense = isRetreating ? baseAglApt : 0;
  let dodgeEffectiveBonus = 0;

  if (c.defenseMode === 'dodge') {
    const rawAlloc =
      c.dodgeAllocated !== undefined && Number.isFinite(Number(c.dodgeAllocated))
        ? Math.max(0, Math.min(baseAglApt, Math.round(Number(c.dodgeAllocated))))
        : baseAglApt;
    const reducedCap = Math.max(0, baseAglApt - consecPen);
    dodgeEffectiveBonus = Math.min(rawAlloc, reducedCap);
    baseDef += dodgeEffectiveBonus;
    attackPenaltyFromDefense += dodgeEffectiveBonus;
  } else if (c.defenseMode === 'martial_dodge') {
    const maxMartial = Math.max(baseAglApt, dodgeSkill);
    const rawAlloc =
      c.dodgeAllocated !== undefined && Number.isFinite(Number(c.dodgeAllocated))
        ? Math.max(0, Math.min(maxMartial, Math.round(Number(c.dodgeAllocated))))
        : maxMartial;
    const reducedCap = Math.max(0, maxMartial - consecPen);
    const meleeDodge = Math.min(rawAlloc, reducedCap);
    // CORPS p. 56: Against ranged attacks, Martial Dodge caps at AGL Aptitude
    dodgeEffectiveBonus = options?.isRanged ? Math.min(meleeDodge, baseAglApt) : meleeDodge;
    baseDef += dodgeEffectiveBonus;
    attackPenaltyFromDefense += meleeDodge;
  }

  const kiDefPenalty = kiSegs;
  // Base Defense floors at 0 before Size Modifier (large targets can drop below 0 via negative sizeDefMod)
  const flooredBase = Math.max(0, baseDef - kiDefPenalty - pronePenalty);
  const effectiveBaseDef = flooredBase + sizeMod;

  const activeList = Array.isArray(c.activeDefenses) ? c.activeDefenses : [];
  let selectedDefense: CorpsActiveDefenseEntry | null = null;
  let weaponDefBonus = 0;
  let defNote = '';

  if (options?.selectedDefenseId !== 'none') {
    if (options?.selectedDefenseId) {
      selectedDefense = activeList.find((d) => d.id === options.selectedDefenseId) || null;
    } else if (activeList.length > 0) {
      // Pick best applicable defense by default when caller didn't explicitly pick one
      let bestBonus = -1;
      for (const d of activeList) {
        const res = computeActiveDefenseBonus(d, incomingHitLocation);
        if (res.bonus > bestBonus) {
          bestBonus = res.bonus;
          selectedDefense = d;
        }
      }
    }

    if (selectedDefense) {
      const res = computeActiveDefenseBonus(selectedDefense, incomingHitLocation);
      weaponDefBonus = res.bonus;
      defNote = res.note;
    } else if (c.weaponDefense !== 'none') {
      // Legacy fallback when activeDefenses[] is empty
      const legacyEntry: CorpsActiveDefenseEntry = {
        id: 'legacy_def',
        kind: c.weaponDefense,
        skillName: c.weaponDefense === 'parry' ? 'Parry' : 'Block',
        skillLevel: blockSkill,
        weaponInitMod: c.weaponInitMod,
        calledLocation: c.calledBlockLocation,
        comboPenalty: Boolean(c.combinationActive),
      };
      selectedDefense = legacyEntry;
      const res = computeActiveDefenseBonus(legacyEntry, incomingHitLocation);
      weaponDefBonus = res.bonus;
      defNote = res.note;
    }
  }

  let modifiedDef = effectiveBaseDef + weaponDefBonus;
  // Legacy carryoverDefense fallback if activeDefenses[] doesn't already include carried-over entry
  if (
    options?.selectedDefenseId !== 'none' &&
    activeList.length === 0 &&
    c.actionsTakenThisTurn === 0 &&
    c.carryoverDefense > modifiedDef
  ) {
    modifiedDef = c.carryoverDefense;
  }

  const parts: string[] = [
    `Base ${effectiveBaseDef}${sizeMod !== 0 ? ` (Size ${sizeMod > 0 ? `+${sizeMod}` : sizeMod})` : ''}`,
  ];
  if (dodgeEffectiveBonus > 0) {
    parts.push(`${c.defenseMode === 'martial_dodge' ? 'Martial Dodge' : 'Dodge'} +${dodgeEffectiveBonus}${c.dodgeCarriedOver ? ' (Carry)' : ''}`);
  }
  if (isRetreating) parts.push(`Retreat (AGL ${fullAgl})`);
  if (defNote) parts.push(defNote);
  else if (activeList.length === 0 && c.actionsTakenThisTurn === 0 && c.carryoverDefense > 0) {
    parts.push(`Carryover ${c.carryoverDefense}`);
  }
  if (kiSegs > 0) parts.push(`Ki +${kiSegs} STR / −${kiSegs} Def`);
  if (attackPenaltyFromDefense > 0) parts.push(`Atk −${attackPenaltyFromDefense}`);

  return {
    effectiveBaseDef,
    modifiedDef,
    attackPenaltyFromDefense,
    kiDamageStrBonus: kiSegs,
    kiDefPenalty,
    dodgeEffectiveBonus,
    selectedDefense,
    summary: parts.join(' · '),
  };
}

export interface CorpsBlockParryResolutionInput {
  /** Incoming attack effective skill vs target defenses */
  attackEffSkill: number;
  /** Roll on 1d10 if rolled (null if auto-success) */
  attackRoll: number | null;
  /** Defender's Base Defense (before Block/Parry bonus) */
  baseDefense: number;
  /** Defender's Modified Defense (with chosen Block/Parry) */
  modifiedDefense: number;
  /** Incoming attack DV & damage class */
  incomingDv: number;
  incomingDmgClass: 'L' | 'C' | 'N';
  /** True if attacker's strike is unarmed (triggers CORPS p. 57 "Ow!" rule vs weapon Block/Parry) */
  isIncomingUnarmed: boolean;
  /** Chosen active defense (null if none used) */
  defense: CorpsActiveDefenseEntry | null;
  /** Armor Soak on defender's primary hit location */
  targetLocArmor: number;
  /** Armor Soak on defender's blocking limb (for Unarmed Block or penetrated Shield) */
  blockingLimbArmor: number;
  /** Defender's Pain Tolerance (WIL Apt if conscious & aware, else 0) */
  defenderPainTolerance?: number;
  /** Attacker's limb armor (for "Ow!" inverse-graze weapon damage) */
  attackerLimbArmor?: number;
}

export interface CorpsBlockParryResolution {
  outcome:
    | 'miss_base'
    | 'hit_bypassed'
    | 'parried_clean'
    | 'shield_or_weapon_blocked'
    | 'unarmed_block_limb_hit';
  /** Damage tier applied to the recipient */
  damageTier: 'miss' | 'graze' | 'half' | 'full';
  /** Penetrating damage dealt to defender's hit location (if bypassed) or blocking limb (if unarmed block / penetrated shield) */
  defenderDamage: number;
  /** Damage remaining after Pain Tolerance for defender (applies to NL portion) */
  defenderDamageAfterPain: number;
  /** Where defender damage applies ('target' | 'blocking_limb' | 'none') */
  defenderDamageTarget: 'target' | 'blocking_limb' | 'none';
  /** Shield/Weapon AV check result (Breaking Things p. 79) */
  shieldDamaged?: boolean;
  shieldPenetratedBy?: number;
  /** CORPS p. 57 "Ow!" weapon damage back to an unarmed attacker */
  owTriggered: boolean;
  owOptional?: boolean;
  owTier?: 'full' | 'half' | 'graze';
  owDamageToAttacker: number;
  summary: string;
}

function scalePenDamageByTier(penDv: number, tier: 'miss' | 'graze' | 'half' | 'full'): number {
  const pen = Math.max(0, Math.round(penDv));
  if (pen <= 0 || tier === 'miss') return 0;
  if (tier === 'graze') return 1;
  if (tier === 'half') return Math.ceil(pen / 2);
  return pen;
}

function evalMarginOverDef(
  effSkill: number,
  def: number,
  roll: number | null
): { hit: boolean; margin: number; failGap: number; onATen: boolean } {
  const gap = def - effSkill;
  const onATen = roll === 10;
  if (roll === null) {
    if (gap <= 0) return { hit: true, margin: -gap, failGap: 0, onATen: false };
    return { hit: false, margin: -1, failGap: gap, onATen: false };
  }
  if (gap <= 0) {
    // Risk roll or forced roll (target <= 9)
    const target = 9;
    if (roll <= target) return { hit: true, margin: target - roll, failGap: 0, onATen };
    return { hit: false, margin: -1, failGap: roll - target, onATen };
  }
  const target = 11 - 2 * gap;
  if (target < 1) return { hit: false, margin: -1, failGap: gap, onATen };
  if (roll <= target) return { hit: true, margin: target - roll, failGap: 0, onATen };
  return { hit: false, margin: -1, failGap: roll - target, onATen };
}

function tierFromMargin(margin: number): 'graze' | 'half' | 'full' {
  if (margin <= 0) return 'graze';
  if (margin === 1) return 'half';
  return 'full';
}

/**
 * Canonical CORPS v1.0 Block, Shield/Weapon Block, Parry & "Ow!" Inverse-Graze Resolver (pp. 40, 54, 57, 59, 67–68, 79).
 */
export function resolveBlockParryOutcome(inp: CorpsBlockParryResolutionInput): CorpsBlockParryResolution {
  const baseEval = evalMarginOverDef(inp.attackEffSkill, inp.baseDefense, inp.attackRoll);
  const modEval = inp.defense
    ? evalMarginOverDef(inp.attackEffSkill, inp.modifiedDefense, inp.attackRoll)
    : baseEval;
  const painTol = Math.max(0, Math.round(Number(inp.defenderPainTolerance) || 0));
  const atkArmor = Math.max(0, Math.round(Number(inp.attackerLimbArmor) || 0));

  const applyPain = (dmg: number): number => {
    if (dmg <= 0) return 0;
    if (inp.incomingDmgClass === 'N') return Math.max(0, dmg - painTol);
    return dmg;
  };

  // Helper: CORPS p. 57 "Ow!" weapon damage when unarmed attack meets a weapon Block/Parry:
  // - Missed Base Def (or rolled 10) => defender may deal Full weapon DV
  // - Made Base Def roll EXACTLY (baseEval.margin === 0) => Half weapon DV (round up after AV)
  // - Made Base Def roll by 1+ (baseEval.margin >= 1) => Graze (1 pt weapon DV if armor penetrated)
  const computeOw = (
    missedBaseOrTen: boolean,
    baseMargin: number
  ): { triggered: boolean; optional: boolean; tier: 'full' | 'half' | 'graze'; dmg: number; note: string } => {
    if (!inp.isIncomingUnarmed || !inp.defense || !inp.defense.isWeaponOrShield) {
      return { triggered: false, optional: false, tier: 'graze', dmg: 0, note: '' };
    }
    const wDv = Math.max(0, Math.round(Number(inp.defense.weaponDv) || 0));
    if (wDv <= 0) return { triggered: false, optional: false, tier: 'graze', dmg: 0, note: '' };
    const pen = Math.max(0, wDv - atkArmor);
    if (missedBaseOrTen) {
      const dmg = pen;
      return {
        triggered: true,
        optional: true,
        tier: 'full',
        dmg,
        note: `Ow! (Missed Base Def / 10): Defender may spend ${inp.defense.kind} to deal Full ${wDv}${inp.defense.weaponDmgClass || 'L'} (−${atkArmor} AV = ${dmg} dmg) to attacking limb`,
      };
    }
    if (baseMargin === 0) {
      const dmg = scalePenDamageByTier(pen, 'half');
      return {
        triggered: true,
        optional: false,
        tier: 'half',
        dmg,
        note: `Ow! (Made Base Def exactly, margin 0): Attacker takes Half weapon DV (${dmg} dmg after ${atkArmor} AV)`,
      };
    }
    const dmg = scalePenDamageByTier(pen, 'graze');
    return {
      triggered: true,
      optional: false,
      tier: 'graze',
      dmg,
      note: `Ow! (Made Base Def by ${baseMargin}): Attacker takes 1 pt weapon DV (${dmg} dmg after ${atkArmor} AV)`,
    };
  };

  // 1. Attack bypassed Modified Defense (or no defense used) -> Standard Graze rules over Modified Defense
  if (modEval.hit) {
    const tier = tierFromMargin(modEval.margin);
    const pen = Math.max(0, Math.round(inp.incomingDv) - Math.max(0, Math.round(inp.targetLocArmor)));
    const dmg = scalePenDamageByTier(pen, tier);
    const afterPain = applyPain(dmg);
    return {
      outcome: 'hit_bypassed',
      damageTier: tier,
      defenderDamage: dmg,
      defenderDamageAfterPain: afterPain,
      defenderDamageTarget: 'target',
      owTriggered: false,
      owDamageToAttacker: 0,
      summary: `${tier === 'full' ? 'Full Hit' : tier === 'half' ? 'Half Hit (ceil ½ after AV)' : 'Graze (1 dmg if pen)'} — ${dmg} dmg${inp.incomingDmgClass === 'N' && painTol > 0 ? ` (${afterPain} after PT ${painTol})` : ''}`,
    };
  }

  // 2. Attack missed Base Defense entirely (or rolled 10)
  if (!baseEval.hit || baseEval.onATen) {
    const ow = computeOw(true, baseEval.margin);
    return {
      outcome: 'miss_base',
      damageTier: 'miss',
      defenderDamage: 0,
      defenderDamageAfterPain: 0,
      defenderDamageTarget: 'none',
      owTriggered: ow.triggered,
      owOptional: ow.optional,
      owTier: ow.triggered ? ow.tier : undefined,
      owDamageToAttacker: ow.dmg,
      summary: ow.triggered ? `Missed Base Def — ${ow.note}` : 'Missed Base Defense (0 dmg, defense not needed)',
    };
  }

  // 3. Attack beat Base Defense, but was INTERCEPTED by the chosen Block / Parry!
  const def = inp.defense!;
  const ow = computeOw(false, baseEval.margin);

  // 3a. Weapon Parry / Called Parry: deflects cleanly for 0 damage!
  if (def.kind === 'parry' || def.kind === 'called_parry') {
    return {
      outcome: 'parried_clean',
      damageTier: 'miss',
      defenderDamage: 0,
      defenderDamageAfterPain: 0,
      defenderDamageTarget: 'none',
      owTriggered: ow.triggered,
      owOptional: false,
      owTier: ow.triggered ? ow.tier : undefined,
      owDamageToAttacker: ow.dmg,
      summary: `Parried cleanly (0 dmg to defender)${ow.triggered ? ` · ${ow.note}` : ''}`,
    };
  }

  // 3b. Shield / Weapon Block: shield/weapon absorbs hit vs AV first (Breaking Things p. 79; overflow hits shield arm p. 59)
  if (def.isWeaponOrShield || (def.shieldAv && def.shieldAv > 0)) {
    const objAv = Math.max(0, Math.round(Number(def.shieldAv ?? def.weaponAv) || 0));
    const baseTier = tierFromMargin(baseEval.margin);
    const shieldPen = Math.max(0, Math.round(inp.incomingDv) - objAv);
    const shieldDamaged = shieldPen > 0;
    let limbDmg = 0;
    if (shieldPen > 0) {
      // Remaining damage after shield AV strikes shield arm minus arm armor, scaled by Graze over Base Defense
      const armPen = Math.max(0, shieldPen - Math.max(0, Math.round(inp.blockingLimbArmor)));
      limbDmg = scalePenDamageByTier(armPen, baseTier);
    }
    const afterPain = applyPain(limbDmg);
    return {
      outcome: 'shield_or_weapon_blocked',
      damageTier: limbDmg > 0 ? baseTier : 'miss',
      defenderDamage: limbDmg,
      defenderDamageAfterPain: afterPain,
      defenderDamageTarget: limbDmg > 0 ? 'blocking_limb' : 'none',
      shieldDamaged,
      shieldPenetratedBy: shieldPen,
      owTriggered: ow.triggered,
      owOptional: false,
      owTier: ow.triggered ? ow.tier : undefined,
      owDamageToAttacker: ow.dmg,
      summary:
        limbDmg > 0
          ? `Blocked by ${def.weaponName || 'Shield/Weapon'} (AV ${objAv} penetrated by ${shieldPen}) -> Shield arm takes ${limbDmg} dmg (${baseTier})${ow.triggered ? ` · ${ow.note}` : ''}`
          : `Blocked by ${def.weaponName || 'Shield/Weapon'} (AV ${objAv} absorbed hit, 0 dmg to defender)${ow.triggered ? ` · ${ow.note}` : ''}`,
    };
  }

  // 3c. Unarmed Block: blocking limb takes incoming DV minus limb armor scaled by Graze over Base Defense (p. 54, 67-68)
  const baseTier = tierFromMargin(baseEval.margin);
  const limbPen = Math.max(0, Math.round(inp.incomingDv) - Math.max(0, Math.round(inp.blockingLimbArmor)));
  const limbDmg = scalePenDamageByTier(limbPen, baseTier);
  const afterPain = applyPain(limbDmg);
  return {
    outcome: 'unarmed_block_limb_hit',
    damageTier: limbDmg > 0 ? baseTier : 'miss',
    defenderDamage: limbDmg,
    defenderDamageAfterPain: afterPain,
    defenderDamageTarget: limbDmg > 0 ? 'blocking_limb' : 'none',
    owTriggered: false,
    owDamageToAttacker: 0,
    summary: `Unarmed Block intercepted (${baseTier} vs Base Def ${inp.baseDefense}) -> Blocking limb takes ${limbDmg} dmg after ${inp.blockingLimbArmor} AV${inp.incomingDmgClass === 'N' && painTol > 0 ? ` (${afterPain} after PT ${painTol})` : ''}`,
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
    handedness: partial.handedness ?? '',
    ambidexterityOffset: Math.max(0, Math.min(2, Math.round(Number(partial.ambidexterityOffset) || 0))),
    weaponSkillMod: Math.round(Number(partial.weaponSkillMod) || 0),
    locImp: partial.locImp ? { ...partial.locImp } : undefined,
    activeDefenses: Array.isArray(partial.activeDefenses) ? partial.activeDefenses : [],
    dodgeAllocated: partial.dodgeAllocated !== undefined ? Math.max(0, Math.round(Number(partial.dodgeAllocated) || 0)) : undefined,
    retreatActive: Boolean(partial.retreatActive),
    dodgeCarriedOver: Boolean(partial.dodgeCarriedOver),
    dodgeExpirySegment: partial.dodgeExpirySegment ?? null,
    martialArtsSkill: partial.martialArtsSkill !== undefined ? Math.max(0, Math.round(Number(partial.martialArtsSkill) || 0)) : undefined,
    turnShockHighest: Math.max(0, Math.round(Number(partial.turnShockHighest) || 0)),
    turnShockHitCount: Math.max(0, Math.round(Number(partial.turnShockHitCount) || 0)),
    turnShockValue: Math.max(0, Math.round(Number(partial.turnShockValue) || 0)),
    painTolerance: Math.max(0, Math.round(Number(partial.painTolerance) || 0)),
  };
}

/**
 * Sync legacy weaponDefense / calledBlockLocation summary fields from activeDefenses[].
 */
export function syncLegacyDefenseSummary(c: CorpsCombatantState): CorpsCombatantState {
  const list = Array.isArray(c.activeDefenses) ? c.activeDefenses : [];
  const unused = list.filter((d) => !d.used);
  if (unused.length === 0) {
    return { ...c, activeDefenses: list, weaponDefense: 'none', calledBlockLocation: '' };
  }
  const top = unused[unused.length - 1];
  const legacyKind: CorpsCombatWeaponDefense =
    top.kind === 'called_parry' ? 'parry' : top.kind;
  return {
    ...c,
    activeDefenses: list,
    weaponDefense: legacyKind,
    calledBlockLocation:
      top.kind === 'called_block' || top.kind === 'called_parry'
        ? top.calledLocation || 'torso'
        : '',
  };
}

/**
 * CORPS p. 54: Expire any carried-over Block/Parry when the combatant begins/acts on their first eligible action segment.
 * Calling this on the combatant's own turn preserves protection against equal-Initiative ties acting earlier on that segment.
 */
export function expireCarryOverBlocksOnTurnStart(c: CorpsCombatantState): CorpsCombatantState {
  const list = Array.isArray(c.activeDefenses) ? c.activeDefenses : [];
  const filtered = list.filter((d) => !d.carriedOver);
  if (filtered.length === list.length && !c.freeCarryOverBlock && c.carryoverDefense === 0) {
    return c;
  }
  return syncLegacyDefenseSummary({
    ...c,
    activeDefenses: filtered,
    freeCarryOverBlock: false,
    carryoverDefense: 0,
  });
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
      const newEntry: CorpsActiveDefenseEntry = {
        id: `def_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        kind: mode,
        skillName: mode === 'parry' ? 'Parry' : mode === 'called_block' ? 'Called Block' : 'Block',
        skillLevel: Math.max(0, c.blockSkill),
        weaponInitMod: c.weaponInitMod,
        calledLocation: mode === 'called_block' ? (c.calledBlockLocation || 'torso') : undefined,
        comboPenalty: Boolean(c.combinationActive),
        carriedOver: false,
      };
      const existing = (Array.isArray(c.activeDefenses) ? c.activeDefenses : []).filter((d) => !d.carriedOver);
      return syncLegacyDefenseSummary({
        ...c,
        activeDefenses: [...existing, newEntry],
        actionsTakenThisTurn: nextActions,
        nextActionSegment: nextSeg,
        freeCarryOverBlock: false,
        holdingAction: true,
        lastActionKind: 'block' as const,
        turnShock: false,
      });
    }
    if (options?.aim) {
      return expireCarryOverBlocksOnTurnStart({
        ...c,
        aimSeconds: c.aimSeconds + 1,
        holdingAction: true,
        lastActionKind: 'aim' as const,
        nextActionSegment: null,
      });
    }
    // Ending/passing a turn does NOT count as an action (no multi-action difficulty penalty).
    const nextActions = options?.doneForSecond
      ? c.actionsTakenThisTurn
      : c.actionsTakenThisTurn + 1;
    const nextSeg = options?.doneForSecond || seg - 2 < 0 ? null : seg - 2;
    const baseUpdated = options?.doneForSecond ? c : expireCarryOverBlocksOnTurnStart(c);
    return {
      ...baseUpdated,
      actionsTakenThisTurn: nextActions,
      nextActionSegment: nextSeg,
      turnShock: false,
      holdingAction: false,
      lastActionKind: options?.doneForSecond ? baseUpdated.lastActionKind : ('act' as const),
      freeCarryOverBlock: false,
      gatheringKiSegments: options?.releaseKi ? 0 : baseUpdated.gatheringKiSegments,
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
  options?: { jumpToNextActiveSegment?: boolean; promptSkillsOnNewRound?: boolean; forceEndTurn?: boolean }
): {
  session: CorpsCombatSession;
  wrappedNewSecond: boolean;
  expiredConditions: Array<{ combatantName: string; conditionLabel: string }>;
  activeActors: CorpsCombatantState[];
} {
  const expiredConditions: Array<{ combatantName: string; conditionLabel: string }> = [];

  if (!options?.forceEndTurn && session.currentSegment > 0) {
    let targetSeg = session.currentSegment - 1;
    if (options?.jumpToNextActiveSegment) {
      const nextOccupied = session.combatants.reduce((best, c) => {
        if (c.status === 'dead' || c.status === 'unconscious' || c.status === 'fled') return best;
        let candidate = best;
        if (c.nextActionSegment !== null && c.nextActionSegment < session.currentSegment) {
          candidate = Math.max(candidate, c.nextActionSegment);
        }
        // CRITICAL: Never skip past a queued Combination target segment!
        if (
          c.pendingCombo &&
          typeof c.pendingCombo.targetSeg === 'number' &&
          c.pendingCombo.targetSeg >= 0 &&
          c.pendingCombo.targetSeg < session.currentSegment
        ) {
          candidate = Math.max(candidate, c.pendingCombo.targetSeg);
        }
        // Also land on carried-over Dodge expiry segments so Dodge drops cleanly at AGL/MA/AGL Apt
        if (
          c.dodgeCarriedOver &&
          typeof c.dodgeExpirySegment === 'number' &&
          c.dodgeExpirySegment >= 0 &&
          c.dodgeExpirySegment < session.currentSegment
        ) {
          candidate = Math.max(candidate, c.dodgeExpirySegment);
        }
        return candidate;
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
        // CORPS p. 56: Carried-over Dodge/Retreat expires once combatant reaches their AGL / MA / AGL Apt segment
        const expireCarriedDodge =
          Boolean(c.dodgeCarriedOver) &&
          typeof c.dodgeExpirySegment === 'number' &&
          targetSeg <= c.dodgeExpirySegment;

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
          ...(expireCarriedDodge
            ? {
                defenseMode: 'none' as const,
                dodgeAllocated: 0,
                retreatActive: false,
                dodgeCarriedOver: false,
                dodgeExpirySegment: null,
              }
            : {}),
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
    const heldOffensive =
      nextStatus === 'active' &&
      (c.lastActionKind === 'hold' ||
        c.lastActionKind === 'gather_ki' ||
        c.lastActionKind === 'aim' ||
        c.gatheringKiSegments > 0 ||
        (c.holdingAction && c.lastActionKind !== 'block'));

    // Carry over AT MOST 1 unused Block/Parry (most recent/best, NONE if an offensive action was held), at 0 prior-turn consecutive penalty
    const existingDefs = Array.isArray(c.activeDefenses) ? c.activeDefenses : [];
    const nonCarriedDefs = existingDefs.filter((d) => !d.carriedOver);
    let carriedDefList: CorpsActiveDefenseEntry[] = [];
    if (nextStatus === 'active' && !heldOffensive) {
      if (nonCarriedDefs.length > 0) {
        const best = nonCarriedDefs[nonCarriedDefs.length - 1];
        carriedDefList = [{ ...best, comboPenalty: false, carriedOver: true }];
      } else if (c.weaponDefense !== 'none') {
        carriedDefList = [
          {
            id: `carry_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
            kind: c.weaponDefense,
            skillName: c.weaponDefense === 'parry' ? 'Parry' : c.weaponDefense === 'called_block' ? 'Called Block' : 'Block',
            skillLevel: Math.max(0, c.blockSkill),
            weaponInitMod: c.weaponInitMod,
            calledLocation: c.calledBlockLocation || undefined,
            comboPenalty: false,
            carriedOver: true,
          },
        ];
      }
    }

    // CORPS p. 56: Dodge / Martial Dodge / Retreat carries into next round until AGL / MA skill / AGL Apt segment
    const hadActiveDodge =
      nextStatus === 'active' &&
      !c.dodgeCarriedOver &&
      (c.defenseMode !== 'none' || Boolean(c.retreatActive));
    let nextDefMode: CorpsCombatDefenseMode = 'none';
    let nextDodgeAlloc = 0;
    let nextRetreat = false;
    let nextDodgeCarried = false;
    let nextDodgeExpiry: number | null = null;
    if (hadActiveDodge) {
      nextDefMode = c.defenseMode;
      nextRetreat = Boolean(c.retreatActive) || c.defenseMode === 'retreat';
      nextDodgeAlloc =
        c.dodgeAllocated !== undefined
          ? Math.max(0, Math.round(Number(c.dodgeAllocated)))
          : c.defenseMode === 'martial_dodge'
            ? Math.max(c.baseDefense, c.dodgeSkill)
            : c.defenseMode === 'dodge'
              ? c.baseDefense
              : 0;
      nextDodgeCarried = true;
      nextDodgeExpiry =
        c.defenseMode === 'martial_dodge'
          ? Math.max(c.aglAttr, c.martialArtsSkill ?? c.dodgeSkill)
          : nextRetreat && c.defenseMode !== 'dodge'
            ? c.baseDefense
            : c.aglAttr;
    }

    const endedWithBlock = carriedDefList.length > 0;
    const defInfo = computeCombatantDefenses(c);
    const carryover = endedWithBlock ? defInfo.modifiedDef : 0;

    const updatedBase: CorpsCombatantState = syncLegacyDefenseSummary({
      ...c,
      heldBonus: heldOffensive,
      freeCarryOverBlock: endedWithBlock,
      holdingAction: false,
      lastActionKind: null,
      readying: false,
      turnShock: false,
      turnShockHighest: 0,
      turnShockHitCount: 0,
      turnShockValue: 0,
      actionsTakenThisTurn: 0,
      carryoverDefense: carryover,
      activeDefenses: carriedDefList,
      defenseMode: nextDefMode,
      dodgeAllocated: nextDodgeAlloc,
      retreatActive: nextRetreat,
      dodgeCarriedOver: nextDodgeCarried,
      dodgeExpirySegment: nextDodgeExpiry,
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
    });

    const nextInit = computeCorpsInitiative(updatedBase);
    const conscious =
      updatedBase.status !== 'dead' && updatedBase.status !== 'unconscious' && updatedBase.status !== 'fled';
    return {
      ...updatedBase,
      initiative: nextInit,
      initMod: updatedBase.openingSkillLevel,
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
        text: `${options?.forceEndTurn ? 'Turn ended (+1s) → ' : ''}Second ${nextRound} begins (Elapsed: ${formatCombatClock(nextElapsed)} · Top Seg ${highestSegment})`,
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
 * End the current 1-second combat turn immediately and advance cleanly to Second N+1 (+1s).
 */
export function endCorpsCombatTurn(
  session: CorpsCombatSession,
  options?: { promptSkillsOnNewRound?: boolean }
) {
  return advanceCorpsSegmentOrRound(session, {
    ...options,
    forceEndTurn: true,
  });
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
  /** CORPS p. 37: Untrained Aptitude (no Familiarity/SP) NEVER auto-succeeds; 1d10 roll always required & 10 always fails */
  isUntrainedAptitude?: boolean;
  /** CORPS p. 40: Voluntarily roll 1d10 at Diff = effSkill + 1 (target <= 9) to risk a Solid Full Hit instead of Auto-Graze/Half */
  riskRollForSolidHit?: boolean;
  /** CORPS Basic p. 40 Point Blank: single unopposed task after 1s prep within RM + Skill; ignores injury penalties, succeeds on 1-9 (10 fails) */
  pointBlank?: boolean;
  /** CORPS Basic p. 39 Long Shot: when Diff - Skill is 6..10, rolling 1 triggers a confirmation roll at -5 Diff (default: true) */
  allowLongShot?: boolean;
  /** Force a specific 1d10 roll (for deterministic testing) */
  forcedRoll?: number;
  /** Force the second 1d10 Long Shot confirmation roll (for deterministic testing) */
  forcedLongShotRoll?: number;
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
  longShotAttempted?: boolean;
  longShotTarget?: number | null;
  longShotRoll?: number | null;
  pointBlankUsed?: boolean;
  /** True when trained/Familiarity attack auto-succeeded by 0 or 1 and may opt into Risk Roll (<=9) */
  canRiskSolidHit?: boolean;
  riskRollUsed?: boolean;
  breakdown: string[];
  summaryText: string;
}

export function evaluateCorpsCheck(input: CorpsCheckInput): CorpsCheckResult {
  const breakdown: string[] = [];
  let effSkill = Math.round(Number(input.baseSkill) || 0);
  let effDiff = Math.round(Number(input.difficulty) || 0);

  breakdown.push(`Base Skill ${effSkill}`);
  breakdown.push(`Base Diff ${effDiff}`);

  // CORPS Basic p. 40 Point Blank: ignores injury/impairment penalties, succeeds on any roll except 10
  if (input.pointBlank) {
    breakdown.push('Point Blank (CORPS p. 40: ignores wound penalties, succeeds on 1–9; 10 fails)');
    const roll =
      typeof input.forcedRoll === 'number' && input.forcedRoll >= 1 && input.forcedRoll <= 10
        ? Math.round(input.forcedRoll)
        : Math.floor(Math.random() * 10) + 1;
    if (roll < 10) {
      return {
        label: input.label,
        effectiveSkill: effSkill,
        effectiveDifficulty: effDiff,
        diffGap: 0,
        targetRoll: 9,
        roll,
        outcome: 'success',
        damageTier: input.isAttack ? 'full' : undefined,
        pointBlankUsed: true,
        breakdown,
        summaryText: `${input.label}: POINT BLANK SUCCESS — Rolled ${roll} (only 10 fails)${input.isAttack ? ' · Solid Full Hit' : ''}`,
      };
    }
    return {
      label: input.label,
      effectiveSkill: effSkill,
      effectiveDifficulty: effDiff,
      diffGap: 0,
      targetRoll: 9,
      roll: 10,
      outcome: 'failure',
      damageTier: input.isAttack ? 'miss' : undefined,
      onATen: true,
      pointBlankUsed: true,
      breakdown,
      summaryText: `${input.label}: POINT BLANK FAIL — Rolled 10 (ON A 10 — Complication/Botch!)`,
    };
  }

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

  const rawGap = effDiff - effSkill;
  const isAptitudeOnly = Boolean(input.isUntrainedAptitude);

  // CORPS p. 37 Aptitude Guard: Untrained Aptitude NEVER auto-succeeds (always rolls 1d10, 10 always fails)
  // CORPS p. 40 Risk Roll: Trained marginal auto-hit (gap === 0 or -1) may opt to roll at Diff = effSkill + 1 (target <= 9)
  const useRiskRoll =
    Boolean(input.riskRollForSolidHit) &&
    Boolean(input.isAttack) &&
    !isAptitudeOnly &&
    (rawGap === 0 || rawGap === -1);

  if (rawGap <= 0 && !isAptitudeOnly && !useRiskRoll) {
    // CORPS v1.0 p. 40: auto-success by 0 => Graze, by 1 => Half DV, by 2+ => Full DV
    const autoTier: CorpsCheckResult['damageTier'] = input.isAttack
      ? rawGap === 0
        ? 'graze'
        : rawGap === -1
          ? 'half'
          : 'full'
      : undefined;
    const canRiskSolidHit = Boolean(input.isAttack && (rawGap === 0 || rawGap === -1));
    const autoOutcome: CorpsCheckResult['outcome'] =
      input.isAttack && rawGap === 0 ? 'graze' : 'auto_success';
    const autoTag =
      input.isAttack
        ? autoTier === 'graze'
          ? ' · Graze (1 dmg if armor penetrated)'
          : autoTier === 'half'
            ? ' · Half Hit (½ DV, round up after AV)'
            : ' · Full Hit'
        : '';
    return {
      label: input.label,
      effectiveSkill: effSkill,
      effectiveDifficulty: effDiff,
      diffGap: rawGap,
      targetRoll: null,
      roll: null,
      outcome: autoOutcome,
      damageTier: autoTier,
      canRiskSolidHit,
      riskRollUsed: false,
      breakdown,
      summaryText: `${input.label}: AUTO SUCCESS${autoTag} (Eff Skill ${effSkill} ≥ Diff ${effDiff})`,
    };
  }

  if (useRiskRoll) {
    effDiff = effSkill + 1;
    breakdown.push(`Risk Solid Hit (Diff set to ${effDiff} -> roll ≤9)`);
  } else if (isAptitudeOnly && rawGap <= 0) {
    breakdown.push('Untrained Aptitude (CORPS p. 37: no auto-success, 10 always fails -> roll ≤9)');
  }

  const gap = useRiskRoll || (isAptitudeOnly && rawGap <= 0) ? 1 : rawGap;
  const target = 11 - 2 * gap;
  const allowLongShot = input.allowLongShot !== false;

  // CORPS Basic p. 39 Long Shot: when gap is 6..10, roll 1d10 -> on a 1, confirm at -5 Diff (target = 11 - 2*(gap - 5))
  if (target < 1) {
    const secondGap = rawGap - 5;
    const secondTarget = 11 - 2 * secondGap;
    if (!allowLongShot || secondTarget < 1) {
      return {
        label: input.label,
        effectiveSkill: effSkill,
        effectiveDifficulty: effDiff,
        diffGap: rawGap,
        targetRoll: 0,
        roll: null,
        outcome: 'impossible',
        damageTier: input.isAttack ? 'miss' : undefined,
        longShot: secondTarget >= 1,
        longShotTarget: secondTarget >= 1 ? secondTarget : null,
        breakdown,
        summaryText: `${input.label}: IMPOSSIBLE (Eff Skill ${effSkill} vs Diff ${effDiff}, Gap +${rawGap})`,
      };
    }

    const firstRoll =
      typeof input.forcedRoll === 'number' && input.forcedRoll >= 1 && input.forcedRoll <= 10
        ? Math.round(input.forcedRoll)
        : Math.floor(Math.random() * 10) + 1;
    breakdown.push(`Long Shot (CORPS p. 39: roll 1, then ≤${secondTarget} at −5 Diff)`);

    if (firstRoll !== 1) {
      const onATen = firstRoll === 10;
      return {
        label: input.label,
        effectiveSkill: effSkill,
        effectiveDifficulty: effDiff,
        diffGap: rawGap,
        targetRoll: 1,
        roll: firstRoll,
        outcome: 'failure',
        damageTier: input.isAttack ? 'miss' : undefined,
        onATen,
        longShot: true,
        longShotAttempted: true,
        longShotTarget: secondTarget,
        longShotRoll: null,
        breakdown,
        summaryText: `${input.label}: LONG SHOT FAIL — Rolled ${firstRoll} (needed 1, then ≤${secondTarget})${onATen ? ' (ON A 10!)' : ''}`,
      };
    }

    const confirmRoll =
      typeof input.forcedLongShotRoll === 'number' &&
      input.forcedLongShotRoll >= 1 &&
      input.forcedLongShotRoll <= 10
        ? Math.round(input.forcedLongShotRoll)
        : Math.floor(Math.random() * 10) + 1;

    if (confirmRoll <= secondTarget) {
      const margin = secondTarget - confirmRoll;
      const hitTier: CorpsCheckResult['damageTier'] = input.isAttack
        ? margin === 0
          ? 'graze'
          : margin === 1
            ? 'half'
            : 'full'
        : undefined;
      return {
        label: input.label,
        effectiveSkill: effSkill,
        effectiveDifficulty: effDiff,
        diffGap: rawGap,
        targetRoll: 1,
        roll: firstRoll,
        outcome: input.isAttack && margin === 0 ? 'graze' : 'success',
        damageTier: hitTier,
        longShot: true,
        longShotAttempted: true,
        longShotTarget: secondTarget,
        longShotRoll: confirmRoll,
        breakdown,
        summaryText: `${input.label}: LONG SHOT ${hitTier === 'graze' ? 'GRAZE' : 'SUCCESS'}! Rolled 1, then ${confirmRoll} vs ≤${secondTarget}${
          input.isAttack
            ? hitTier === 'graze'
              ? ' · Exact hit (1 dmg if pen)'
              : hitTier === 'half'
                ? ' · Half DV'
                : ' · Solid Full Hit'
            : ''
        }`,
      };
    }

    return {
      label: input.label,
      effectiveSkill: effSkill,
      effectiveDifficulty: effDiff,
      diffGap: rawGap,
      targetRoll: 1,
      roll: firstRoll,
      outcome: 'failure',
      damageTier: input.isAttack ? 'miss' : undefined,
      onATen: confirmRoll === 10,
      longShot: true,
      longShotAttempted: true,
      longShotTarget: secondTarget,
      longShotRoll: confirmRoll,
      breakdown,
      summaryText: `${input.label}: LONG SHOT FAIL — Rolled 1, then ${confirmRoll} vs ≤${secondTarget}`,
    };
  }

  const roll =
    typeof input.forcedRoll === 'number' && input.forcedRoll >= 1 && input.forcedRoll <= 10
      ? Math.round(input.forcedRoll)
      : Math.floor(Math.random() * 10) + 1;

  if (roll <= target) {
    // CORPS v1.0 p. 37 & p. 40:
    // For Untrained Aptitude with rawGap < 0 (Skill > Diff), 10 still fails (target = 9),
    // but excess Skill over Diff still counts toward solid hit margin so easy rolls aren't downgraded to Graze!
    const untrainedSurplus = isAptitudeOnly && !useRiskRoll && rawGap < 0 ? -rawGap : 0;
    const margin = target - roll + untrainedSurplus;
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
      canRiskSolidHit: false,
      riskRollUsed: useRiskRoll,
      breakdown,
      summaryText: `${input.label}: ${hitTier === 'graze' ? 'GRAZE' : 'SUCCESS'}${useRiskRoll ? ' [RISK ROLL]' : ''} — Rolled ${roll} vs ≤${target} (Eff Skill ${effSkill} vs Diff ${effDiff})${
        input.isAttack
          ? hitTier === 'graze'
            ? ' · Exact hit (1 dmg if armor penetrated)'
            : hitTier === 'half'
              ? ' · Made by 1 (½ DV, round up after AV)'
              : ' · Solid Full Hit'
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
    canRiskSolidHit: false,
    riskRollUsed: useRiskRoll,
    breakdown,
    summaryText: `${input.label}: FAIL${useRiskRoll ? ' [RISK ROLL]' : ''} — Rolled ${roll} vs ≤${target}${onATen ? ' (ON A 10 — Complication/Botch!)' : ''} (Eff Skill ${effSkill} vs Diff ${effDiff})`,
  };
}
