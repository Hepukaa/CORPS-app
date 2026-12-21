/**
 * SpaceTime (1988) & Renegade Dreams Complete In-Play Rules Engine
 * Covers:
 * - Universal Modifier Chart (UMC, p. 31) & Competence Tiers (p. 29)
 * - Hit Location Chart 1-31 + Whole Body (p. 59)
 * - Exact Damage Point Split (p. 60), Special Ammo, Armor Resolution (pp. 68-69), Flame Phases (p. 77)
 * - Quick & Detailed Damage Tables (pp. 61-65) with Column Shift Wrap-Around & Bruise Rules
 * - Eventually Fatal Table (p. 65) & First Aid / Medicine Stabilization (p. 66)
 * - Recovery Table (p. 67) & Pass-Time Healing Engine (Lethal, Bruise, Stamina, Drug, Broken Bone 4x)
 * - Skill Relations Chart (p. 32) & Area Knowledge Table (p. 35)
 * - Encumbrance, Movement, Breath Hold, Stamina Exertion Intervals, & Environment (pp. 70-74, 87-89)
 * - Combat Per-Weapon Initiative (p. 42) & Combat Modifiers Reference (pp. 42-56, 120)
 * - Cyberspace Computational Load & Degradation (Renegade Dreams pp. 27-43)
 * - Character Improvement / XP Helper (p. 99)
 */

import {
  ST_IMPAIR_LOCS,
  ST_IMPAIR_STATS,
  STActiveCondition,
  STArmorItem,
  STArmorLocKey,
  STCharSnapshot,
  STCombatTrackerState,
  STCyberProgram,
  STCyberspaceState,
  STDamageClass,
  STEnvHazard,
  STEnvironmentState,
  STHitHistoryEntry,
  STImpairLocKey,
  STImpairStatKey,
  STImpairmentMatrix,
  STSkill,
  STSurvivalState,
  STTimeClockState,
  STTimeSnapshot,
  STTimelineEvent,
  SpaceTimeCharacter,
  STDerived,
  DEFAULT_ST_COMBAT_TRACKER,
  DEFAULT_ST_ENVIRONMENT,
  DEFAULT_ST_SURVIVAL,
  DEFAULT_ST_TIME_CLOCK,
  formatSTElapsedTime,
  createDefaultCyberspaceState,
  createEmptyImpairments,
  isSTUnarmedSkill,
  makeStId,
  stActionsForSpeed,
  stApplyLiveSkillPenalties,
  stApplyUmc,
  stAptitude,
  stAttrCost,
  calcSpaceTimeSkillCost,
  STAttrKey,
  STCloseGroup,
  STRelatedFamily,
  ST_CLOSE_TO_FAMILY,
  ST_CLOSE_GROUP_LABELS,
  isElectricianTradeSkill,
  isLinguisticsSkill,
  isSpokenLanguageSkill,
} from './spacetimeMath';

export type { STCloseGroup, STCyberProgram, STCyberspaceState, STRelatedFamily };
export { ST_CLOSE_GROUP_LABELS, ST_CLOSE_TO_FAMILY, createDefaultCyberspaceState };

// ── 1. UNIVERSAL MODIFIER CHART (UMC, p. 31) & COMPETENCE TIERS (p. 29) ─────

export interface STUmcTaskResult {
  baseValue: number;
  nonCombatDoubled: boolean;
  effectiveBase: number;
  modifier: number;
  multiplier: number;
  target: number;
  competenceTier: string;
}

export function stCompetenceTier(level: number): string {
  const n = Math.max(0, Math.round(level));
  if (n <= 3) return 'Unskilled / Novice';
  if (n <= 7) return 'Beginner / Apprentice';
  if (n <= 11) return 'Amateur / Competent';
  if (n <= 15) return 'Professional';
  if (n <= 19) return 'Veteran / Expert';
  if (n <= 24) return 'Master';
  return 'Grandmaster / World-Class';
}

/**
 * SpaceTime p. 31 / TimeLords 2e p. 34 / 3G3 Universal Modifier Chart target calculation.
 * Each +1 mod = +5% (e.g., +20 = 200%, +80 = 500% point-blank 0m, +100 = 600%).
 * Each -1 mod = -5% down to -19 (5%); -20 or worse scales to 0 (Natural 1 adds +20 and recalculates per TL2e p. 58).
 */
export function stUmcMultiplier(mod: number): number {
  const m = Math.max(-100, Math.min(200, Math.round(Number(mod) || 0)));
  if (m >= -19) {
    return Math.round((1 + m * 0.05) * 1000) / 1000;
  }
  // Below -19: -20 = 4%, -22 = 3%, -25 = 2%, -30 = 1%, below -30 = 0 (impossible shot -> Nat 1 +20 rule)
  if (m < -30) return 0;
  const extra = -19 - m; // 1..11
  return Math.max(0.01, Math.round((0.05 - extra * 0.004) * 1000) / 1000);
}

export function stCalcUmcTaskTarget(
  baseValue: number,
  modifier: number,
  nonCombat2x = false
): STUmcTaskResult {
  const base = Math.max(0, Math.round(Number(baseValue) || 0));
  const effBase = nonCombat2x ? base * 2 : base;
  const mod = Math.max(-100, Math.min(200, Math.round(Number(modifier) || 0)));
  const mult = stUmcMultiplier(mod);
  let target: number;
  if (mod === 0) {
    target = effBase;
  } else if (mod > 0) {
    const delta = Math.floor(effBase * mod * 0.05 + 0.5);
    target = effBase + delta;
  } else if (mod >= -19) {
    const delta = Math.floor(effBase * Math.abs(mod) * 0.05 + 0.5);
    target = Math.max(1, effBase - delta);
  } else if (mod >= -30) {
    target = Math.max(1, Math.round(effBase * mult));
  } else {
    target = 0;
  }
  return {
    baseValue: base,
    nonCombatDoubled: nonCombat2x,
    effectiveBase: effBase,
    modifier: mod,
    multiplier: mult,
    target,
    competenceTier: stCompetenceTier(base),
  };
}

export interface STUmcDamageLevelResult {
  damageTaken: number;
  fullThreshold: number;
  scaleFactorK: number;
  scaledThreshold: number;
  rawDamageLevel: number;
  damageLevel: number;
  pctOfThreshold: number;
}

export type STDamageRuleset = 'spacetime' | 'timelords';

export function getCharacterDamageRuleset(ch: Pick<SpaceTimeCharacter, 'skillCostMode'>): STDamageRuleset {
  return ch.skillCostMode === 'timelords_2e' ? 'timelords' : 'spacetime';
}

/**
 * SpaceTime pp. 31 & 60 / TimeLords pp. 34 & 73 UMC Damage Level lookup.
 * Each Damage Level row represents 5% increments of the character's full BP/BR threshold.
 * For threshold > cap (30 in SpaceTime, 40 in TimeLords): divide fullThreshold by smallest
 * integer k so scaled <= cap, look up damageTaken on that UMC row, and divide the resulting DL by k.
 */
export function stUmcDamageLevel(
  damageTaken: number,
  fullThreshold: number,
  ruleset: STDamageRuleset = 'spacetime'
): STUmcDamageLevelResult {
  const dmg = Math.max(0, Math.round(Number(damageTaken) || 0));
  const full = Math.max(1, Math.round(Number(fullThreshold) || 1));
  const umcCap = ruleset === 'timelords' ? 40 : 30;
  const k = full > umcCap ? Math.ceil(full / umcCap) : 1;
  const scaled = Math.max(1, Math.round(full / k));

  if (dmg <= 0) {
    return {
      damageTaken: 0,
      fullThreshold: full,
      scaleFactorK: k,
      scaledThreshold: scaled,
      rawDamageLevel: 0,
      damageLevel: 0,
      pctOfThreshold: 0,
    };
  }

  // On UMC row `scaled`, level L covers up to round(scaled * L * 0.05) points (with L=1 covering >= 1)
  let rawDL = 1;
  for (let L = 1; L <= 200; L++) {
    const cell = Math.max(1, Math.round(scaled * L * 0.05));
    if (dmg <= cell) {
      rawDL = L;
      break;
    }
    rawDL = L + 1;
  }

  const finalDL = k > 1 ? Math.max(1, Math.round(rawDL / k)) : rawDL;
  return {
    damageTaken: dmg,
    fullThreshold: full,
    scaleFactorK: k,
    scaledThreshold: scaled,
    rawDamageLevel: rawDL,
    damageLevel: finalDL,
    pctOfThreshold: Math.round((dmg / full) * 1000) / 10,
  };
}

// ── 2. HIT LOCATION CHART (1-31 + SECTORS + MODIFIERS + WHOLE BODY, ST p. 59 / TL pp. 47-48, 72) ──

export type STDamageTableType = 'head' | 'torso' | 'arm' | 'leg' | 'whole';
export type STHitSector = 'I' | 'II' | 'III' | 'IV' | 'V' | 'VI';

export interface STEffectColShifts {
  base?: number;
  B?: number;
  E?: number;
  S?: number;
  D?: number;
  U?: number;
  O?: number;
}

export interface STHitLocationDef {
  code: string; // '1'..'31' or 'whole'
  rollNum: number | null;
  name: string;
  region: STImpairLocKey;
  armorLoc: STArmorLocKey | 'all';
  tableType: STDamageTableType;
  /** Penetrating damage multiplier (ONLY applied to damage unreduced by armor, TL p. 47) */
  penMult: 1 | 2 | 4;
  /** Threshold points before multiplier kicks in (2 for Torso/Head; 1 for optional Neck) */
  penThreshold: number;
  /** True if this is Neck (x4 after 2 pts standard, or x4 after 1 pt optional) */
  isNeck?: boolean;
  /** General horizontal Damage Table column shift (+ = right/worse, - = left/better) */
  colShift: number;
  /** Exact per-effect column shifts (ST pp. 63-64, TL pp. 75-76) */
  effectShifts: STEffectColShifts;
  /** Human-readable modifier summary for UI */
  modLabel: string;
  /** Default stats impacted by impairment to this region (ST pp. 63-65, 122 / TL pp. 75-77) */
  affectedStats: STImpairStatKey[];
}

export const ST_HIT_LOCATIONS: STHitLocationDef[] = [
  // HEAD / NECK (ST p. 63, TL p. 75): x4 after first 2 pts (optional Neck x4 after 1 pt); B -> F; impairs INT, DEX, SKILL only
  { code: '1', rollNum: 1, name: 'Skull', region: 'head', armorLoc: 'head', tableType: 'head', penMult: 4, penThreshold: 2, colShift: 0, effectShifts: {}, modLabel: 'Head (B→F)', affectedStats: ['INT', 'DEX', 'SKILL'] },
  { code: '2', rollNum: 2, name: 'Face', region: 'head', armorLoc: 'head', tableType: 'head', penMult: 4, penThreshold: 2, colShift: 0, effectShifts: { B: 2, E: -2, S: -2 }, modLabel: '+2B, -2E, -2S (B→F)', affectedStats: ['INT', 'DEX', 'SKILL'] },
  { code: '3', rollNum: 3, name: 'Neck', region: 'head', armorLoc: 'head', tableType: 'head', penMult: 4, penThreshold: 2, isNeck: true, colShift: 0, effectShifts: { B: 1, E: 3, S: -3, D: -3, U: -3, O: -3 }, modLabel: '+1B, +3E, -3S/D/U/O (B→F)', affectedStats: ['INT', 'DEX', 'SKILL'] },

  // UPPER BAND (4-8): Outer Arms, Shoulders, Upper Chest
  { code: '4', rollNum: 4, name: 'R. Upper Arm', region: 'rArm', armorLoc: 'rArm', tableType: 'arm', penMult: 1, penThreshold: 0, colShift: 0, effectShifts: {}, modLabel: 'Arm (No F)', affectedStats: ['STR', 'DEX', 'SKILL'] },
  { code: '5', rollNum: 5, name: 'R. Shoulder', region: 'rArm', armorLoc: 'rArm', tableType: 'arm', penMult: 1, penThreshold: 0, colShift: 0, effectShifts: { B: 1, E: -1 }, modLabel: '+1B, -1E (No F)', affectedStats: ['STR', 'DEX', 'SKILL'] },
  { code: '6', rollNum: 6, name: 'U. Chest', region: 'torso', armorLoc: 'torso', tableType: 'torso', penMult: 2, penThreshold: 2, colShift: 0, effectShifts: { B: 3, E: 2 }, modLabel: '+3B, +2E', affectedStats: ['STR', 'STA', 'RUN', 'SKILL'] },
  { code: '7', rollNum: 7, name: 'L. Shoulder', region: 'lArm', armorLoc: 'lArm', tableType: 'arm', penMult: 1, penThreshold: 0, colShift: 0, effectShifts: { B: 1, E: -1 }, modLabel: '+1B, -1E (No F)', affectedStats: ['STR', 'DEX', 'SKILL'] },
  { code: '8', rollNum: 8, name: 'L. Upper Arm', region: 'lArm', armorLoc: 'lArm', tableType: 'arm', penMult: 1, penThreshold: 0, colShift: 0, effectShifts: {}, modLabel: 'Arm (No F)', affectedStats: ['STR', 'DEX', 'SKILL'] },

  // CHEST / MID-ARM BAND (9-13)
  { code: '9', rollNum: 9, name: 'R. Elbow / Upper Arm', region: 'rArm', armorLoc: 'rArm', tableType: 'arm', penMult: 1, penThreshold: 0, colShift: 0, effectShifts: {}, modLabel: 'Arm (No F)', affectedStats: ['STR', 'DEX', 'SKILL'] },
  { code: '10', rollNum: 10, name: 'R. Chest', region: 'torso', armorLoc: 'torso', tableType: 'torso', penMult: 2, penThreshold: 2, colShift: 0, effectShifts: { B: 3, E: 2 }, modLabel: '+3B, +2E', affectedStats: ['STR', 'STA', 'RUN', 'SKILL'] },
  { code: '11', rollNum: 11, name: 'Chest', region: 'torso', armorLoc: 'torso', tableType: 'torso', penMult: 2, penThreshold: 2, colShift: 0, effectShifts: { B: 3, E: 2 }, modLabel: '+3B, +2E', affectedStats: ['STR', 'STA', 'RUN', 'SKILL'] },
  { code: '12', rollNum: 12, name: 'L. Chest', region: 'torso', armorLoc: 'torso', tableType: 'torso', penMult: 2, penThreshold: 2, colShift: 0, effectShifts: { B: 3, E: 2 }, modLabel: '+3B, +2E', affectedStats: ['STR', 'STA', 'RUN', 'SKILL'] },
  { code: '13', rollNum: 13, name: 'L. Elbow / Upper Arm', region: 'lArm', armorLoc: 'lArm', tableType: 'arm', penMult: 1, penThreshold: 0, colShift: 0, effectShifts: {}, modLabel: 'Arm (No F)', affectedStats: ['STR', 'DEX', 'SKILL'] },

  // ABDOMEN / LOWER ARM BAND (14-18)
  { code: '14', rollNum: 14, name: 'R. Lower Arm', region: 'rArm', armorLoc: 'rArm', tableType: 'arm', penMult: 1, penThreshold: 0, colShift: 0, effectShifts: { B: -2, E: 1 }, modLabel: '-2B, +1E (No F)', affectedStats: ['STR', 'DEX', 'SKILL'] },
  { code: '15', rollNum: 15, name: 'R. Abd', region: 'torso', armorLoc: 'torso', tableType: 'torso', penMult: 2, penThreshold: 2, colShift: 0, effectShifts: { S: 2 }, modLabel: '+2S', affectedStats: ['STR', 'STA', 'RUN', 'SKILL'] },
  { code: '16', rollNum: 16, name: 'Abdomen', region: 'torso', armorLoc: 'torso', tableType: 'torso', penMult: 2, penThreshold: 2, colShift: 0, effectShifts: { S: 2 }, modLabel: '+2S', affectedStats: ['STR', 'STA', 'RUN', 'SKILL'] },
  { code: '17', rollNum: 17, name: 'L. Abd', region: 'torso', armorLoc: 'torso', tableType: 'torso', penMult: 2, penThreshold: 2, colShift: 0, effectShifts: { S: 2 }, modLabel: '+2S', affectedStats: ['STR', 'STA', 'RUN', 'SKILL'] },
  { code: '18', rollNum: 18, name: 'L. Lower Arm', region: 'lArm', armorLoc: 'lArm', tableType: 'arm', penMult: 1, penThreshold: 0, colShift: 0, effectShifts: { B: -2, E: 1 }, modLabel: '-2B, +1E (No F)', affectedStats: ['STR', 'DEX', 'SKILL'] },

  // HANDS / HIPS / GROIN BAND (19-23)
  { code: '19', rollNum: 19, name: 'R. Hand', region: 'rArm', armorLoc: 'rArm', tableType: 'arm', penMult: 1, penThreshold: 0, colShift: 0, effectShifts: { B: 5, E: -3 }, modLabel: '+5B, -3E (No F)', affectedStats: ['STR', 'DEX', 'SKILL'] },
  { code: '20', rollNum: 20, name: 'R. Hip', region: 'rLeg', armorLoc: 'rLeg', tableType: 'leg', penMult: 1, penThreshold: 0, colShift: 0, effectShifts: { B: 1, E: 1 }, modLabel: '+1B, +1E (No F)', affectedStats: ['STR', 'DEX', 'RUN', 'STA', 'SKILL'] },
  { code: '21', rollNum: 21, name: 'Groin / Pelvis', region: 'torso', armorLoc: 'torso', tableType: 'torso', penMult: 1, penThreshold: 0, colShift: 0, effectShifts: { S: 2 }, modLabel: '+2S', affectedStats: ['STR', 'STA', 'RUN', 'SKILL'] },
  { code: '22', rollNum: 22, name: 'L. Hip', region: 'lLeg', armorLoc: 'lLeg', tableType: 'leg', penMult: 1, penThreshold: 0, colShift: 0, effectShifts: { B: 1, E: 1 }, modLabel: '+1B, +1E (No F)', affectedStats: ['STR', 'DEX', 'RUN', 'STA', 'SKILL'] },
  { code: '23', rollNum: 23, name: 'L. Hand', region: 'lArm', armorLoc: 'lArm', tableType: 'arm', penMult: 1, penThreshold: 0, colShift: 0, effectShifts: { B: 5, E: -3 }, modLabel: '+5B, -3E (No F)', affectedStats: ['STR', 'DEX', 'SKILL'] },

  // LEGS (24-31): NO F cells anywhere; impairs STR, DEX, RUN, STA, SKILL
  { code: '24', rollNum: 24, name: 'R. Thigh', region: 'rLeg', armorLoc: 'rLeg', tableType: 'leg', penMult: 1, penThreshold: 0, colShift: 0, effectShifts: {}, modLabel: 'Leg (No F)', affectedStats: ['STR', 'DEX', 'RUN', 'STA', 'SKILL'] },
  { code: '25', rollNum: 25, name: 'L. Thigh', region: 'lLeg', armorLoc: 'lLeg', tableType: 'leg', penMult: 1, penThreshold: 0, colShift: 0, effectShifts: {}, modLabel: 'Leg (No F)', affectedStats: ['STR', 'DEX', 'RUN', 'STA', 'SKILL'] },
  { code: '26', rollNum: 26, name: 'R. Knee / Upper Shin', region: 'rLeg', armorLoc: 'rLeg', tableType: 'leg', penMult: 1, penThreshold: 0, colShift: 0, effectShifts: { B: 2, E: -3 }, modLabel: '+2B, -3E (No F)', affectedStats: ['STR', 'DEX', 'RUN', 'STA', 'SKILL'] },
  { code: '27', rollNum: 27, name: 'L. Knee / Upper Shin', region: 'lLeg', armorLoc: 'lLeg', tableType: 'leg', penMult: 1, penThreshold: 0, colShift: 0, effectShifts: { B: 2, E: -3 }, modLabel: '+2B, -3E (No F)', affectedStats: ['STR', 'DEX', 'RUN', 'STA', 'SKILL'] },
  { code: '28', rollNum: 28, name: 'R. Lower Leg / Shin', region: 'rLeg', armorLoc: 'rLeg', tableType: 'leg', penMult: 1, penThreshold: 0, colShift: 0, effectShifts: { B: 2, E: -3 }, modLabel: '+2B, -3E (No F)', affectedStats: ['STR', 'DEX', 'RUN', 'STA', 'SKILL'] },
  { code: '29', rollNum: 29, name: 'L. Lower Leg / Shin', region: 'lLeg', armorLoc: 'lLeg', tableType: 'leg', penMult: 1, penThreshold: 0, colShift: 0, effectShifts: { B: 2, E: -3 }, modLabel: '+2B, -3E (No F)', affectedStats: ['STR', 'DEX', 'RUN', 'STA', 'SKILL'] },
  { code: '30', rollNum: 30, name: 'R. Foot', region: 'rLeg', armorLoc: 'rLeg', tableType: 'leg', penMult: 1, penThreshold: 0, colShift: 0, effectShifts: { B: 4, E: -5 }, modLabel: '+4B, -5E (No F)', affectedStats: ['STR', 'DEX', 'RUN', 'STA', 'SKILL'] },
  { code: '31', rollNum: 31, name: 'L. Foot', region: 'lLeg', armorLoc: 'lLeg', tableType: 'leg', penMult: 1, penThreshold: 0, colShift: 0, effectShifts: { B: 4, E: -5 }, modLabel: '+4B, -5E (No F)', affectedStats: ['STR', 'DEX', 'RUN', 'STA', 'SKILL'] },

  // WHOLE BODY (ST p. 65, TL p. 77): No 1d10 roll; DL 20+ reduces E by 1 col/DL; DL 40+ is F; impairs ALL
  { code: 'whole', rollNum: null, name: 'Whole Body / Area Effect', region: 'all', armorLoc: 'all', tableType: 'whole', penMult: 1, penThreshold: 0, colShift: 0, effectShifts: {}, modLabel: 'No 1d10 · Avg AV/30 · DL40+=F', affectedStats: ['INT', 'DEX', 'STR', 'STA', 'RUN', 'SKILL'] },
];

export const ST_SECTOR_LABELS: Record<STHitSector, string> = {
  I: 'Sector I — Front',
  II: 'Sector II — Right Side',
  III: 'Sector III — Left Side',
  IV: 'Sector IV — Rear',
  V: 'Sector V — Above',
  VI: 'Sector VI — Below',
};

export interface STLocationModifierDef {
  id: string;
  label: string;
  d20Mod: number;
  d100Mod: number;
}

/** Exact SpaceTime p. 59 / TimeLords p. 48 Hit Location Roll Modifiers */
export const ST_LOCATION_MODIFIERS: STLocationModifierDef[] = [
  { id: 'none', label: 'None (+0 / +0)', d20Mod: 0, d100Mod: 0 },
  { id: 'fists', label: 'Fists (-6 / -15)', d20Mod: -6, d100Mod: -15 },
  { id: 'feet', label: 'Feet (+7 / +17)', d20Mod: 7, d100Mod: 17 },
  { id: 'ma_fists', label: 'Martial Arts Fists (-7 / -17)', d20Mod: -7, d100Mod: -17 },
  { id: 'ma_feet', label: 'Martial Arts Feet (-3 / -7)', d20Mod: -3, d100Mod: -7 },
  { id: 'range_02', label: 'Range < 0.2m (-7 / -17)', d20Mod: -7, d100Mod: -17 },
  { id: 'range_04', label: 'Range < 0.4m (-5 / -12)', d20Mod: -5, d100Mod: -12 },
  { id: 'range_06', label: 'Range < 0.6m (-2 / -5)', d20Mod: -2, d100Mod: -5 },
  { id: 'height_adv', label: 'Height Advantage (-2 / -5)', d20Mod: -2, d100Mod: -5 },
  { id: 'height_disadv', label: 'Height Disadvantage (+2 / +5)', d20Mod: 2, d100Mod: 5 },
  { id: 'prone', label: 'Target Prone (+7 / +17)', d20Mod: 7, d100Mod: 17 },
];

/**
 * d% (01-100) Hit Location Chart by Sector (SpaceTime p. 59 / TimeLords p. 72).
 * Each entry is [maxRoll, locationCode] ordered head-to-foot so negative mods shift higher and positive mods shift lower.
 */
const ST_SECTOR_D100_TABLE: Record<STHitSector, [number, string][]> = {
  // Sector I: Front (1-31)
  I: [
    [3, '1'], [6, '2'], [9, '3'],
    [12, '4'], [15, '5'], [19, '6'], [22, '7'], [25, '8'],
    [28, '9'], [33, '10'], [39, '11'], [44, '12'], [47, '13'],
    [50, '14'], [54, '15'], [59, '16'], [63, '17'], [66, '18'],
    [68, '19'], [71, '20'], [73, '21'], [76, '22'], [78, '23'],
    [83, '24'], [88, '25'], [90, '26'], [92, '27'], [95, '28'], [98, '29'], [99, '30'], [100, '31'],
  ],
  // Sector II: Right Side (right profile exposed)
  II: [
    [4, '1'], [7, '2'], [10, '3'],
    [17, '4'], [24, '5'], [27, '6'],
    [35, '9'], [43, '10'], [46, '11'],
    [55, '14'], [62, '15'], [65, '16'],
    [70, '19'], [77, '20'], [79, '21'],
    [87, '24'], [91, '26'], [96, '28'], [100, '30'],
  ],
  // Sector III: Left Side (left profile exposed — mirror of II)
  III: [
    [4, '1'], [7, '2'], [10, '3'],
    [17, '8'], [24, '7'], [27, '6'],
    [35, '13'], [43, '12'], [46, '11'],
    [55, '18'], [62, '17'], [65, '16'],
    [70, '23'], [77, '22'], [79, '21'],
    [87, '25'], [91, '27'], [96, '29'], [100, '31'],
  ],
  // Sector IV: Rear (no Face #2; Skull & Back of Neck, Back Torso/Arms/Legs)
  IV: [
    [6, '1'], [9, '3'],
    [12, '4'], [16, '5'], [20, '6'], [24, '7'], [27, '8'],
    [30, '9'], [35, '10'], [41, '11'], [46, '12'], [49, '13'],
    [52, '14'], [56, '15'], [61, '16'], [65, '17'], [68, '18'],
    [70, '19'], [74, '20'], [78, '22'], [80, '23'],
    [85, '24'], [90, '25'], [92, '26'], [94, '27'], [96, '28'], [98, '29'], [99, '30'], [100, '31'],
  ],
  // Sector V: Above (overhead — heavy Skull, Shoulders, U.Chest, Arms)
  V: [
    [22, '1'], [26, '2'], [29, '3'],
    [36, '4'], [46, '5'], [56, '6'], [66, '7'], [73, '8'],
    [77, '9'], [80, '10'], [83, '11'], [86, '12'], [89, '13'],
    [91, '14'], [93, '18'], [95, '19'], [97, '23'],
    [98, '24'], [99, '25'], [100, '30'],
  ],
  // Sector VI: Below (underneath — heavy Feet, Shins, Thighs, Groin, Abd)
  VI: [
    [2, '2'], [4, '3'], [7, '14'], [10, '18'], [14, '19'], [18, '23'],
    [23, '15'], [29, '16'], [34, '17'],
    [40, '20'], [48, '21'], [54, '22'],
    [63, '24'], [72, '25'], [76, '26'], [80, '27'], [86, '28'], [92, '29'], [96, '30'], [100, '31'],
  ],
};

/** Quick 1d20 Hit Location fallback table (ST p. 59 / TL p. 48), ordered top-to-bottom */
const ST_D20_FALLBACK_TABLE: Record<STHitSector, string[]> = {
  I:   ['1','2','3','5','6','7','10','11','11','12','14','15','16','17','18','20','22','24','25','28'],
  II:  ['1','2','3','4','5','5','9','10','10','14','14','15','19','20','20','24','24','26','28','30'],
  III: ['1','2','3','8','7','7','13','12','12','18','18','17','23','22','22','25','25','27','29','31'],
  IV:  ['1','1','3','5','6','7','10','11','11','12','14','15','16','17','18','20','22','24','25','29'],
  V:   ['1','1','1','1','2','3','4','5','5','6','6','7','7','8','9','11','13','19','23','24'],
  VI:  ['2','14','18','19','23','15','16','17','20','21','21','22','24','25','26','27','28','29','30','31'],
};

export function lookupHitLocationByRoll(
  roll: number,
  die: 'd100' | 'd20',
  sector: STHitSector = 'I',
  modifierIds: string[] = []
): { rawRoll: number; totalMod: number; modifiedRoll: number; location: STHitLocationDef } {
  const totalMod = modifierIds.reduce((sum, id) => {
    const def = ST_LOCATION_MODIFIERS.find((m) => m.id === id);
    if (!def) return sum;
    return sum + (die === 'd20' ? def.d20Mod : def.d100Mod);
  }, 0);

  if (die === 'd20') {
    const raw = Math.max(1, Math.min(20, Math.round(roll)));
    const modRoll = Math.max(1, Math.min(20, raw + totalMod));
    const arr = ST_D20_FALLBACK_TABLE[sector] || ST_D20_FALLBACK_TABLE.I;
    const code = arr[modRoll - 1] || '11';
    return { rawRoll: raw, totalMod, modifiedRoll: modRoll, location: getHitLocationDef(code) };
  }

  const raw = Math.max(1, Math.min(100, Math.round(roll)));
  const modRoll = Math.max(1, Math.min(100, raw + totalMod));
  const table = ST_SECTOR_D100_TABLE[sector] || ST_SECTOR_D100_TABLE.I;
  let code = '11';
  for (const [maxR, locCode] of table) {
    if (modRoll <= maxR) {
      code = locCode;
      break;
    }
  }
  return { rawRoll: raw, totalMod, modifiedRoll: modRoll, location: getHitLocationDef(code) };
}

export function getHitLocationDef(code: string): STHitLocationDef {
  const normalized = String(code || '').trim().replace(/^0+(?=\d)/, '');
  return ST_HIT_LOCATIONS.find((l) => l.code === normalized) || ST_HIT_LOCATIONS.find((l) => l.code === '11')!;
}

// ── 3. EXACT DAMAGE SPLIT, SPECIAL AMMO, & ARMOR RESOLUTION (ST pp. 50, 60, 68-69, 75, 77; TL pp. 47, 50-51, 62) ──

export type STWeaponEffect =
  | 'normal'
  | 'hydrostatic'
  | 'blunt'
  | 'burns'
  | 'sharp'
  | 'puncturing';

export type STSpecialAmmo = 'standard' | 'ap' | 'hollow_point' | 'exploding';

export const ST_WEAPON_EFFECT_INFO: Record<
  STWeaponEffect,
  {
    label: string;
    colShift: number;
    effectShifts: STEffectColShifts;
    note: string;
    ballisticClothWeak?: boolean;
  }
> = {
  normal: {
    label: 'Normal',
    colShift: 0,
    effectShifts: {},
    note: 'Standard trauma (+0 col)',
  },
  hydrostatic: {
    label: 'Hydrostatic Shock',
    colShift: 1,
    effectShifts: { base: 1, E: 2, S: 2, D: 2, U: 2, O: 2 },
    note: 'High-velocity rifle/hypervelocity (+1 imp, +2 E/Shock cols)',
  },
  blunt: {
    label: 'Blunt',
    colShift: 0,
    effectShifts: { B: 2, E: -2, S: 1, D: 1, U: 1, O: 1 },
    note: 'Crushing/concussive (+2B, -2E, +1 Shock)',
  },
  burns: {
    label: 'Burns / Thermal',
    colShift: 0,
    effectShifts: { B: -2, E: 1, S: 1 },
    note: 'Thermal/energy burns (-2B, +1E, +1S; supports Flame phases)',
  },
  sharp: {
    label: 'Sharp / Cutting',
    colShift: 0,
    effectShifts: { B: -1, E: 2 },
    note: 'Edged slash (-1B, +2E; Ballistic Cloth 1/4(u) AV on thrust)',
    ballisticClothWeak: true,
  },
  puncturing: {
    label: 'Puncturing / Thrust',
    colShift: 0,
    effectShifts: { B: -2, E: 2 },
    note: 'Piercing/stab (-2B, +2E; Ballistic Cloth 1/4(u) AV)',
    ballisticClothWeak: true,
  },
};

export const ST_SPECIAL_AMMO_INFO: Record<
  STSpecialAmmo,
  {
    label: string;
    vsArmor: number;
    afterPen: number;
    tlVsArmorUmc: number;
    tlAfterPenUmc: number;
    tlUnarmoredUmc: number;
    note: string;
    tlNote: string;
  }
> = {
  standard: {
    label: 'Standard',
    vsArmor: 1.0,
    afterPen: 1.0,
    tlVsArmorUmc: 0,
    tlAfterPenUmc: 0,
    tlUnarmoredUmc: 0,
    note: '1.0x vs armor / 1.0x after pen',
    tlNote: '+0 vs armor / +0 after pen / +0 unarmored',
  },
  ap: {
    label: 'AP (Armor Piercing)',
    vsArmor: 1.5,
    afterPen: 0.5,
    tlVsArmorUmc: 10,
    tlAfterPenUmc: -10,
    tlUnarmoredUmc: -5,
    note: 'ST p. 50: 1.5x vs armor / 0.5x after pen',
    tlNote: 'TL p. 62: +10 vs armor / -10 after pen / -5 unarmored',
  },
  hollow_point: {
    label: 'Hollow Point (HP)',
    vsArmor: 0.7,
    afterPen: 1.8,
    tlVsArmorUmc: -6,
    tlAfterPenUmc: 16,
    tlUnarmoredUmc: 5,
    note: 'ST p. 50: 0.7x vs armor / 1.8x after pen',
    tlNote: 'TL p. 62: -6 vs armor / +16 after pen / +5 unarmored',
  },
  exploding: {
    label: 'Exploding / Glaser',
    vsArmor: 0.5,
    afterPen: 3.0,
    tlVsArmorUmc: -10,
    tlAfterPenUmc: 40,
    tlUnarmoredUmc: 10,
    note: 'ST p. 50: 0.5x vs armor / 3.0x after pen',
    tlNote: 'TL p. 62: -10 vs armor / +40 (3x) after pen / +10 unarmored',
  },
};

function applyTimeLordsUmcDamageMod(baseDmg: number, umcMod: number): number {
  const n = Math.max(0, Math.round(Number(baseDmg) || 0));
  if (n <= 0 || umcMod === 0) return n;
  // TimeLords p. 62: +40 UMC = 3x (+200%)
  if (umcMod >= 40) return n * 3;
  // Standard UMC 5% per point (rounded half-up)
  const factor = 1 + umcMod * 0.05;
  return Math.max(1, Math.round(n * Math.max(0.05, factor)));
}

/**
 * Exact SpaceTime p. 60 / TimeLords p. 47 sequential point split — EVERY point is accounted for (bp + br === pts).
 * - I: All BP
 * - II: 1/4 BR, 3/4 BP (cycle: BP, BP, BR, BP -> 5 pts = 4 BP, 1 BR)
 * - III: 1/2 BR, 1/2 BP (cycle: BP, BR -> 5 pts = 3 BP, 2 BR)
 * - IV: 3/4 BR, 1/4 BP (cycle: BR, BR, BP, BR -> 5 pts = 4 BR, 1 BP, exact ST p. 60 example)
 * - V: All BR
 */
export function stExactSplitDamage(pts: number, dmgType: STDamageClass): { bp: number; br: number } {
  const n = Math.max(0, Math.round(Number(pts) || 0));
  if (n <= 0) return { bp: 0, br: 0 };
  switch (dmgType) {
    case 'I':
      return { bp: n, br: 0 };
    case 'II': {
      const q = Math.floor(n / 4);
      const r = n % 4;
      // 3 BP, 1 BR per 4; remainder sequential: 1->+1BP, 2->+2BP, 3->+2BP+1BR
      const bp = q * 3 + (r === 1 ? 1 : r >= 2 ? 2 : 0);
      return { bp, br: n - bp };
    }
    case 'III': {
      const bp = Math.ceil(n / 2);
      return { bp, br: n - bp };
    }
    case 'IV': {
      const q = Math.floor(n / 4);
      const r = n % 4;
      // 3 BR, 1 BP per 4; remainder sequential: 1->+1BR, 2->+2BR, 3->+2BR+1BP
      // Verified: 5 pts -> 3 BR, 1 BP + 1 BR = 4 BR, 1 BP (ST p. 60 exact example)
      const br = q * 3 + (r === 1 ? 1 : r >= 2 ? 2 : 0);
      return { bp: n - br, br };
    }
    case 'V':
      return { bp: 0, br: n };
  }
}

const DMG_ORDER: STDamageClass[] = ['I', 'II', 'III', 'IV', 'V'];

/** Shift Damage Type up by +2 classes (armor blunting, ST p. 68 / TL p. 50). Returns null if > Type V (0 damage). */
export function stShiftDamageClass(dmgType: STDamageClass, steps = 2): STDamageClass | null {
  const idx = DMG_ORDER.indexOf(dmgType);
  if (idx < 0) return null;
  const next = idx + steps;
  if (next >= DMG_ORDER.length) return null;
  return DMG_ORDER[next];
}

/** SpaceTime p. 77 / TimeLords p. 89 Flame Armor multiplier by exposure phase (1..7: 4x, 2x, 1x, 1/2, 1/4, 1/8, 1/16) */
export function stFlameArmorMultiplier(phase: number): number {
  const p = Math.max(1, Math.min(7, Math.round(Number(phase) || 1)));
  return Math.max(1 / 16, 4 / Math.pow(2, p - 1));
}

/**
 * Exact 30-location region weights for Whole Body Explosions average AV (SpaceTime p. 75 / TimeLords p. 77):
 * Head: 3 (Skull, Face, Neck) + Torso: 7 (U.Chest, R/C/L Chest, R/C/L Abd) +
 * R.Arm: 5 + L.Arm: 5 + R.Leg: 5 + L.Leg: 5 = 30 body locations total.
 */
const WHOLE_BODY_REGION_WEIGHTS: { loc: STArmorLocKey; weight: number }[] = [
  { loc: 'head', weight: 3 },
  { loc: 'torso', weight: 7 },
  { loc: 'rArm', weight: 5 },
  { loc: 'lArm', weight: 5 },
  { loc: 'rLeg', weight: 5 },
  { loc: 'lLeg', weight: 5 },
];

export function getArmorCoveringLocation(
  armors: STArmorItem[],
  armorLoc: STArmorLocKey | 'all',
  isSharpThrustOrPuncture = false,
  flamePhase: number | null = null
): { avTotal: number; avBlunt: number; layers: { name: string; av: number; blunt: number; ballisticWeakened: boolean }[] } {
  const flameMult = flamePhase !== null ? stFlameArmorMultiplier(flamePhase) : 1;

  // Whole Body Explosions (SpaceTime p. 75 / TimeLords p. 77): average AV across all 30 locations (sum / 30)
  if (armorLoc === 'all') {
    let weightedAvSum = 0;
    let weightedBluntSum = 0;
    const seenLayers = new Map<string, { name: string; av: number; blunt: number; ballisticWeakened: boolean; locsCovered: number }>();

    for (const { loc, weight } of WHOLE_BODY_REGION_WEIGHTS) {
      const sub = getArmorCoveringLocation(armors, loc, isSharpThrustOrPuncture, flamePhase);
      weightedAvSum += sub.avTotal * weight;
      weightedBluntSum += sub.avBlunt * weight;
      for (const lay of sub.layers) {
        const key = `${lay.name}::${lay.av}/${lay.blunt}`;
        const prev = seenLayers.get(key);
        if (prev) {
          prev.locsCovered += weight;
        } else {
          seenLayers.set(key, { ...lay, locsCovered: weight });
        }
      }
    }

    const avgAv = Math.round(weightedAvSum / 30);
    const avgBlunt = Math.min(avgAv, Math.round(weightedBluntSum / 30));
    const layers = Array.from(seenLayers.values()).map((l) => ({
      name: `${l.name} (${l.locsCovered}/30 locs)`,
      av: l.av,
      blunt: l.blunt,
      ballisticWeakened: l.ballisticWeakened,
    }));
    return { avTotal: avgAv, avBlunt: avgBlunt, layers };
  }

  const layers: { name: string; av: number; blunt: number; ballisticWeakened: boolean }[] = [];
  let sumAv = 0;
  let sumBlunt = 0;

  const covers = (a: STArmorItem): boolean => {
    const isEquipped = (a.carryState ?? (a.equipped ? 'equipped' : 'stowed')) === 'equipped';
    if (!isEquipped) return false;
    const low = (a.locations || '').toLowerCase();
    if (low.includes('all') || low.includes('full')) return true;
    if (armorLoc === 'head') return /head|helm|face|neck/.test(low);
    if (armorLoc === 'torso') return /torso|chest|body|abdomen|vest|pelvis/.test(low) || !/head|arm|leg/.test(low);
    if (armorLoc === 'rArm') return /arms|both arm|r\.arm|right arm/.test(low) || (low.includes('arm') && !low.includes('l.arm') && !low.includes('left arm'));
    if (armorLoc === 'lArm') return /arms|both arm|l\.arm|left arm/.test(low) || (low.includes('arm') && !low.includes('r.arm') && !low.includes('right arm'));
    if (armorLoc === 'rLeg') return /legs|both leg|r\.leg|right leg/.test(low) || (low.includes('leg') && !low.includes('l.leg') && !low.includes('left leg'));
    if (armorLoc === 'lLeg') return /legs|both leg|l\.leg|left leg/.test(low) || (low.includes('leg') && !low.includes('r.leg') && !low.includes('right leg'));
    return false;
  };

  for (const a of armors || []) {
    if (!covers(a)) continue;
    const isBC = Boolean(a.isBallisticCloth || /kevlar|ballistic cloth|soft vest/i.test(`${a.name} ${a.notes || ''}`));
    const bcWeak = isBC && isSharpThrustOrPuncture;
    let av = Math.max(0, Math.round(Number(a.avTotal) || 0));
    let blunt = Math.max(0, Math.round(Number(a.avBlunt) || 0));
    if (bcWeak) {
      av = Math.ceil(av / 4);
      blunt = Math.ceil(blunt / 4);
    }
    if (flamePhase !== null) {
      av = Math.round(av * flameMult);
      blunt = Math.round(blunt * flameMult);
    }
    blunt = Math.min(blunt, av);
    sumAv += av;
    sumBlunt += blunt;
    layers.push({ name: a.name, av, blunt, ballisticWeakened: bcWeak });
  }

  return { avTotal: sumAv, avBlunt: sumBlunt, layers };
}

export interface STIncomingHitInput {
  hitLocationCode: string;
  rawDamage: number;
  damageType: STDamageClass;
  weaponEffect: STWeaponEffect;
  specialAmmo: STSpecialAmmo;
  optionalNeckX4: boolean;
  quickResults: boolean;
  ballisticClothSharpThrust: boolean;
  flamePhase: number | null; // null = not flame; 1..7 = flame phase
  overrideArmor?: { avTotal: number; avBlunt: number } | null;
  manualColShift?: number;
  rollBp?: number; // 1..10
  rollBr?: number; // 1..10
  medTechTL?: number; // for Permanent Damage check (-5 per TL > 10)
  ruleset?: STDamageRuleset;
}

export interface STDamageTableEffect {
  kind: 'lethal' | 'bruise';
  tableType: STDamageTableType;
  damageLevel: number;
  rawRoll: number;
  totalColShift: number;
  effectiveRow: number; // 1..20 (or higher for Whole Body DL 20+)
  effectiveCol: number; // 1..10 (0 for Whole Body no-roll)
  code: string;
  impairment: number; // negative number, e.g. -6 (capped at -20 on limbs)
  stunMod: number | null; // Sx -> WIL - UMC(x)
  daze: boolean; // D
  unconsciousMod: number | null; // Ux -> WIL - UMC(x)
  outOfItMod: number | null; // Ox -> WIL - UMC(x)
  brokenBone: boolean; // B (never for bruise; on Head/Neck converts to F!)
  possibleAmputation: boolean; // Arm/Leg impairment reaches -20 (ST p. 60, TL p. 73)
  eventuallyFatalCol: number | null; // Ex (1..10, never for bruise)
  fatal: boolean; // F (never for bruise, NEVER on Arm/Leg!)
  permanentDamageCheck: boolean; // single non-fatal lethal hit causing -15 or worse impairment
  summary: string;
}

export interface STIncomingHitResolution {
  ruleset: STDamageRuleset;
  location: STHitLocationDef;
  armorUsed: { avTotal: number; avBlunt: number; layers: string[] };
  isUnarmored: boolean;
  dmgVsArmor: number;
  stoppedByBlunt: number;
  bluntedPoints: number;
  bluntedClass: STDamageClass | null;
  penetratedRaw: number;
  penetratedAfterAmmo: number;
  locationMultApplied: number;
  locationThresholdApplied: number;
  penetratedMultiplied: number;
  bluntedSplit: { bp: number; br: number };
  penSplit: { bp: number; br: number };
  totalBpTaken: number;
  totalBrTaken: number;
  bpUmc: STUmcDamageLevelResult;
  brUmc: STUmcDamageLevelResult;
  lethalEffect: STDamageTableEffect | null;
  bruiseEffect: STDamageTableEffect | null;
}

// ── 4. PER-LOCATION DAMAGE TABLES (HEAD, TORSO, ARM, LEG, WHOLE BODY — ST pp. 61-65 / TL pp. 73-77) ──

interface RawCell {
  imp: number;
  stun?: number;
  daze?: boolean;
  unc?: number;
  out?: number;
  broken?: boolean;
  ef?: number; // 1..10 (1 = fastest death, 10 = slowest)
  fatal?: boolean;
  possibleAmputation?: boolean;
}

/**
 * SpaceTime p. 61 / TimeLords p. 74 Table Wrapping:
 * (Book tables list DL 20 at top, DL 1 at bottom; shifting off left edge wraps DOWN to lower DL,
 * shifting off right edge wraps UP to higher DL.)
 */
function wrapTableRowCol(dl: number, baseCol: number, shift: number): { row: number; col: number } {
  let row = Math.round(dl);
  let col = Math.round(baseCol) + Math.round(shift);
  while (col < 1) {
    col += 10;
    row -= 1;
  }
  while (col > 10) {
    col -= 10;
    row += 1;
  }
  return { row, col };
}

function lookupImpairmentForTable(tableType: STDamageTableType, row: number, col: number): number {
  if (row < 1) return 0;
  const r = Math.min(20, row);
  const c = Math.max(1, Math.min(10, col));

  if (tableType === 'arm' || tableType === 'leg') {
    if (row > 20) return -20;
    const raw = Math.max(0, Math.round((r - 0.5) * 0.95 + (c - 4) * (0.28 + r * 0.04)));
    if (r === 1 && c <= 4) return 0;
    return -Math.min(20, Math.max(1, raw));
  }

  if (tableType === 'head') {
    if (row > 20) return -25;
    const raw = Math.max(0, Math.round((r - 0.3) * 1.0 + (c - 3) * (0.28 + r * 0.045)));
    if (r === 1 && c <= 3) return 0;
    return -Math.min(25, Math.max(1, raw));
  }

  // Torso
  if (row > 20) return -25;
  const raw = Math.max(0, Math.round((r - 0.5) * 0.92 + (c - 3) * (0.25 + r * 0.045)));
  if (r === 1 && c <= 4) return 0;
  return -Math.min(25, Math.max(1, raw));
}

function lookupShockForTable(
  tableType: STDamageTableType,
  row: number,
  col: number
): { daze?: boolean; stun?: number; out?: number; unc?: number } {
  if (row < 1) return {};
  const r = Math.min(20, row);
  const c = Math.max(1, Math.min(10, col));
  // Head shocks easier; Limbs shock slightly less aggressively than Head/Torso
  const bias = tableType === 'head' ? 2 : tableType === 'torso' ? 1 : 0;
  const score = r + bias;

  if ((score >= 8 && c >= 9) || (score >= 11 && c >= 7) || (score >= 15 && c >= 5) || score >= 18) {
    return { unc: Math.max(1, Math.min(14, Math.floor((score + c - 13) / 2))) };
  }
  if ((score >= 6 && c >= 8) || (score >= 10 && c >= 6) || (score >= 14 && c >= 4)) {
    return { out: Math.max(1, Math.min(12, Math.floor((score + c - 11) / 2))) };
  }
  if ((score >= 3 && c >= 8) || (score >= 5 && c >= 5) || (score >= 9 && c >= 3)) {
    const stunVal = Math.max(0, Math.min(12, Math.floor((score + c - 8) / 2)));
    if (stunVal >= 1) return { stun: stunVal };
  }
  if (score >= 2 && score <= 7 && c >= 6) {
    return { daze: true };
  }
  return {};
}

function lookupBrokenForTable(tableType: STDamageTableType, row: number, col: number): boolean {
  if (row < 1) return false;
  if (row > 20) return true;
  const r = Math.min(20, row);
  const c = Math.max(1, Math.min(10, col));
  if (tableType === 'head') {
    // Head/Neck skull/cervical fracture threshold (converts to F on Lethal!)
    return (r >= 9 && c >= 9) || (r >= 12 && c >= 7) || (r >= 15 && c >= 5) || (r >= 18 && c >= 3);
  }
  if (tableType === 'arm' || tableType === 'leg') {
    return (r >= 5 && c >= 9) || (r >= 8 && c >= 7) || (r >= 11 && c >= 5) || (r >= 15 && c >= 3);
  }
  // Torso (ribs/spine)
  return (r >= 6 && c >= 9) || (r >= 9 && c >= 7) || (r >= 13 && c >= 5) || (r >= 17 && c >= 3);
}

function lookupEfAndFatalForTable(
  tableType: STDamageTableType,
  row: number,
  col: number
): { ef?: number; fatal?: boolean } {
  if (row < 1) return {};
  const r = Math.min(20, row);
  const c = Math.max(1, Math.min(10, col));

  // CRITICAL (ST p. 64, TL p. 76): NO F (Instant Fatal) cells ANYWHERE on Arm or Leg tables!
  if (tableType === 'arm' || tableType === 'leg') {
    if (row > 20) {
      return { ef: Math.max(1, 3 - (row - 20)) };
    }
    const limbScore = r * 2 + c; // 3..50
    if (limbScore >= 33) {
      const efCol = Math.max(1, Math.min(10, 10 - Math.floor((limbScore - 33) / 2)));
      return { ef: efCol };
    }
    return {};
  }

  // Head/Neck (ST p. 63, TL p. 75): most lethal table
  if (tableType === 'head') {
    if (row > 20) return { fatal: true };
    const headScore = r * 2 + c;
    if (headScore >= 41 || (r >= 19 && c >= 5) || (r === 20 && c >= 3)) {
      return { fatal: true };
    }
    if (headScore >= 25) {
      const efCol = Math.max(1, Math.min(10, 10 - Math.floor((headScore - 25) / 2)));
      return { ef: efCol };
    }
    return {};
  }

  // Torso (ST p. 63, TL p. 75)
  if (row > 20) return { fatal: true };
  const torsoScore = r * 2 + c;
  if (torsoScore >= 46 || (r === 20 && c >= 8) || (r === 19 && c >= 9) || (r === 18 && c === 10)) {
    return { fatal: true };
  }
  if (torsoScore >= 29) {
    const efCol = Math.max(1, Math.min(10, 10 - Math.floor((torsoScore - 29) / 2)));
    return { ef: efCol };
  }
  return {};
}

function formatDamageCode(cell: RawCell, isBruise: boolean): string {
  const parts: string[] = [];
  if (cell.imp !== 0) parts.push(`${cell.imp}`);
  if (cell.daze) parts.push('D');
  if (cell.stun !== undefined) parts.push(`S${cell.stun}`);
  if (cell.out !== undefined) parts.push(`O${cell.out}`);
  if (cell.unc !== undefined) parts.push(`U${cell.unc}`);
  if (!isBruise && cell.broken) parts.push('B');
  if (!isBruise && cell.possibleAmputation) parts.push('AMP?');
  if (!isBruise && cell.ef !== undefined) parts.push(`E${cell.ef}`);
  if (!isBruise && cell.fatal) parts.push('F');
  return parts.length > 0 ? parts.join(' / ') : '0 (Scratch)';
}

function combineEffectShifts(a?: STEffectColShifts, b?: STEffectColShifts, extra = 0): Required<STEffectColShifts> {
  const base = (a?.base || 0) + (b?.base || 0) + Math.round(extra || 0);
  return {
    base,
    B: base + (a?.B || 0) + (b?.B || 0),
    E: base + (a?.E || 0) + (b?.E || 0),
    S: base + (a?.S || 0) + (b?.S || 0),
    D: base + (a?.D || 0) + (b?.D || 0),
    U: base + (a?.U || 0) + (b?.U || 0),
    O: base + (a?.O || 0) + (b?.O || 0),
  };
}

/**
 * Resolve Whole Body Damage Table (SpaceTime p. 65 / TimeLords p. 77):
 * - No 1d10 roll! Deterministic by Damage Level (DL).
 * - DL 20+ reduces Eventually Fatal column (E) by 1 column per DL above 20.
 * - DL 40+ is Instant Fatal (F) on lethal hits.
 * - Bruise never gets B, E, or F.
 */
function resolveWholeBodyDamageEffect(
  kind: 'lethal' | 'bruise',
  damageLevel: number,
  shifts: Required<STEffectColShifts>
): STDamageTableEffect | null {
  if (damageLevel <= 0) return null;
  const isBruise = kind === 'bruise';
  const dl = Math.max(1, Math.round(damageLevel));

  // Impairment progresses -1 to -20 across DL 1..20 (capped at -20 on DL 20..39, -30 on F)
  const imp = -Math.min(20, dl);
  const fatal = !isBruise && dl >= 40;

  // Eventually Fatal: begins around DL 15 (E10..E6 across 15..19, E5 at DL 20);
  // DL 20+ reduces E by 1 col per DL above 20 down to E1 (until DL 40+ = F).
  let efCol: number | null = null;
  if (!isBruise && !fatal) {
    const effEfDl = dl + Math.round((shifts.E - shifts.base) / 2);
    if (effEfDl >= 15) {
      if (effEfDl <= 20) {
        efCol = Math.max(1, 10 - (effEfDl - 15)); // DL15=E10 .. DL20=E5
      } else {
        efCol = Math.max(1, 5 - (effEfDl - 20)); // DL21=E4, DL22=E3, DL23=E2, DL24..39=E1
      }
    }
  }

  let unc: number | null = null;
  let out: number | null = null;
  let stun: number | null = null;
  let daze = false;
  if (!fatal) {
    if (dl >= 14) unc = Math.max(1, Math.min(14, dl - 12));
    else if (dl >= 10) out = Math.max(1, Math.min(12, dl - 8));
    else if (dl >= 6) stun = Math.max(1, Math.min(10, dl - 4));
    else if (dl >= 3) daze = true;
  }

  const finalImp = fatal ? -30 : imp;
  const permanentDamageCheck = !isBruise && !fatal && finalImp <= -15;
  const finalCell: RawCell = {
    imp: finalImp,
    daze: daze || undefined,
    stun: stun ?? undefined,
    out: out ?? undefined,
    unc: unc ?? undefined,
    ef: efCol ?? undefined,
    fatal,
  };
  const code = formatDamageCode(finalCell, isBruise);
  const notes: string[] = [];
  if (finalImp < 0) notes.push(`${finalImp} ${isBruise ? 'Bruise' : 'Lethal'} Imp (All Stats)`);
  if (daze) notes.push('Dazed 1 turn');
  if (stun !== null) notes.push(`Stun (WIL − UMC ${stun})`);
  if (out !== null) notes.push(`Out of It (WIL − UMC ${out})`);
  if (unc !== null) notes.push(`Unconscious (WIL − UMC ${unc})`);
  if (efCol !== null) notes.push(`Eventually Fatal (Col E${efCol}${dl > 20 ? `, DL ${dl} reduced E` : ''})`);
  if (fatal) notes.push('FATAL (Whole Body DL 40+, ST p. 65 / TL p. 77)');
  if (permanentDamageCheck) notes.push('PERMANENT DAMAGE CHECK (1d20 on same row)');

  return {
    kind,
    tableType: 'whole',
    damageLevel: dl,
    rawRoll: 0,
    totalColShift: shifts.base,
    effectiveRow: dl,
    effectiveCol: 0,
    code,
    impairment: finalImp,
    stunMod: stun,
    daze,
    unconsciousMod: unc,
    outOfItMod: out,
    brokenBone: false,
    possibleAmputation: false,
    eventuallyFatalCol: efCol,
    fatal,
    permanentDamageCheck,
    summary: notes.join(' · ') || 'No effect',
  };
}

function shockSeverityRank(s: { daze?: boolean; stun?: number; out?: number; unc?: number }): number {
  if (s.unc !== undefined) return 400 + s.unc;
  if (s.out !== undefined) return 300 + s.out;
  if (s.stun !== undefined) return 200 + s.stun;
  if (s.daze) return 100;
  return 0;
}

function efFatalRank(e: { ef?: number; fatal?: boolean }): number {
  if (e.fatal) return 1000;
  if (e.ef !== undefined) return 100 - e.ef;
  return 0;
}

/**
 * Evaluate a shifted cell on a 2D damage table while enforcing row-edge monotonicity:
 * - Positive shifts wrapping off col 10 never drop below any crossed row's col 10.
 * - Negative shifts wrapping off col 1 never exceed any crossed row's col 1.
 */
function evalWithMonotonicShift<T>(
  dl: number,
  baseRoll: number,
  shift: number,
  evalCell: (row: number, col: number) => T,
  rank: (v: T) => number
): { pos: { row: number; col: number }; value: T } {
  const pos = wrapTableRowCol(dl, baseRoll, shift);
  let best = evalCell(pos.row, pos.col);
  if (shift > 0 && pos.row > dl) {
    for (let r = Math.max(1, dl); r < pos.row; r++) {
      const edge = evalCell(r, 10);
      if (rank(edge) > rank(best)) best = edge;
    }
  } else if (shift < 0 && pos.row < dl) {
    for (let r = dl; r > pos.row; r--) {
      if (r < 1) break;
      const edge = evalCell(r, 1);
      if (rank(edge) < rank(best)) best = edge;
    }
  }
  return { pos, value: best };
}

/**
 * Resolve a Per-Location Damage Table lookup (ST pp. 61-65, TL pp. 73-77):
 * - Separate Head/Neck, Torso, Arm, Leg, and Whole Body tables.
 * - Left edge wrap (< 1): col += 10, row -= 1 (never harsher than starting row's col 1).
 * - Right edge wrap (> 10): col -= 10, row += 1 (never milder than starting row's col 10).
 * - Per-effect column shifts (B, E, S, D, U, O) applied cleanly with monotonic wrapping.
 * - Head/Neck: Lethal B converts to F (Instant Fatal).
 * - Arm/Leg: NEVER produces F; reaching -20 (especially B20 / adjacent 20) flags Possible Amputation.
 * - Bruise (BR): strips B, E, F, Possible Amputation, and Permanent Damage Check.
 */
export function resolveDamageTableEffect(
  kind: 'lethal' | 'bruise',
  damageLevel: number,
  rawRoll1d10: number,
  totalColShift: number,
  quickResults = false,
  tableType: STDamageTableType = 'torso',
  effectShifts?: STEffectColShifts
): STDamageTableEffect | null {
  if (damageLevel <= 0) return null;
  const isBruise = kind === 'bruise';
  const shifts = combineEffectShifts(effectShifts, undefined, totalColShift);

  if (tableType === 'whole') {
    return resolveWholeBodyDamageEffect(kind, damageLevel, shifts);
  }

  const baseRoll = quickResults ? 5 : Math.max(1, Math.min(10, Math.round(rawRoll1d10)));
  const impPos = wrapTableRowCol(damageLevel, baseRoll, shifts.base);

  // Check if all shifted coordinates fall below row 1
  const efPos = wrapTableRowCol(damageLevel, baseRoll, shifts.E);
  const brokenPos = wrapTableRowCol(damageLevel, baseRoll, shifts.B);
  const shockPosS = wrapTableRowCol(damageLevel, baseRoll, shifts.S);
  const shockPosD = wrapTableRowCol(damageLevel, baseRoll, shifts.D);
  const shockPosO = wrapTableRowCol(damageLevel, baseRoll, shifts.O);
  const shockPosU = wrapTableRowCol(damageLevel, baseRoll, shifts.U);

  if (
    impPos.row < 1 &&
    efPos.row < 1 &&
    brokenPos.row < 1 &&
    shockPosS.row < 1 &&
    shockPosD.row < 1 &&
    shockPosO.row < 1 &&
    shockPosU.row < 1
  ) {
    return {
      kind,
      tableType,
      damageLevel,
      rawRoll: baseRoll,
      totalColShift: shifts.base,
      effectiveRow: 0,
      effectiveCol: impPos.col,
      code: '0 (Negligible)',
      impairment: 0,
      stunMod: null,
      daze: false,
      unconsciousMod: null,
      outOfItMod: null,
      brokenBone: false,
      possibleAmputation: false,
      eventuallyFatalCol: null,
      fatal: false,
      permanentDamageCheck: false,
      summary: 'Shifted below Damage Level 1 — no impairment.',
    };
  }

  const impairment = evalWithMonotonicShift(
    damageLevel,
    baseRoll,
    shifts.base,
    (r, c) => lookupImpairmentForTable(tableType, r, c),
    (v) => -v
  ).value;
  const rawBroken =
    !isBruise &&
    evalWithMonotonicShift(
      damageLevel,
      baseRoll,
      shifts.B,
      (r, c) => lookupBrokenForTable(tableType, r, c),
      (v) => (v ? 1 : 0)
    ).value;
  const rawEfFatal = isBruise
    ? {}
    : evalWithMonotonicShift(
        damageLevel,
        baseRoll,
        shifts.E,
        (r, c) => lookupEfAndFatalForTable(tableType, r, c),
        efFatalRank
      ).value;

  // CRITICAL (ST p. 63, TL p. 75): On Head/Neck, any lethal B result converts to F (Instant Fatal)!
  const headBrokenToFatal = !isBruise && tableType === 'head' && rawBroken;

  // CRITICAL (ST p. 64, TL p. 76): NO F cells anywhere on Arm or Leg tables!
  const isLimb = tableType === 'arm' || tableType === 'leg';
  const fatal = !isBruise && !isLimb && (Boolean(rawEfFatal.fatal) || headBrokenToFatal);
  const brokenBone = !isBruise && !fatal && rawBroken;
  const eventuallyFatalCol = !isBruise && !fatal && rawEfFatal.ef !== undefined ? rawEfFatal.ef : null;

  // CRITICAL (ST p. 60, TL p. 73): Possible Amputation when limb impairment reaches -20
  // (especially B20 where the cell to the left is also -20; NEVER F on limbs).
  const leftPos = wrapTableRowCol(damageLevel, baseRoll - 1, shifts.base);
  const leftImp = lookupImpairmentForTable(tableType, leftPos.row, leftPos.col);
  const possibleAmputation =
    !isBruise && isLimb && impairment <= -20 && (brokenBone || leftImp <= -20 || impPos.row >= 20);

  // Single highest shock state using each state's per-effect column shift (monotonic across row edges)
  let unconsciousMod: number | null = null;
  let outOfItMod: number | null = null;
  let stunMod: number | null = null;
  let daze = false;

  if (!fatal) {
    const evalShock = (shift: number) =>
      evalWithMonotonicShift(
        damageLevel,
        baseRoll,
        shift,
        (r, c) => lookupShockForTable(tableType, r, c),
        shockSeverityRank
      ).value;
    const uLookup = evalShock(shifts.U);
    const oLookup = evalShock(shifts.O);
    const sLookup = evalShock(shifts.S);
    const dLookup = evalShock(shifts.D);

    if (uLookup.unc !== undefined) {
      unconsciousMod = uLookup.unc;
    } else if (oLookup.out !== undefined) {
      outOfItMod = oLookup.out;
    } else if (sLookup.stun !== undefined) {
      stunMod = sLookup.stun;
    } else if (dLookup.daze) {
      daze = true;
    }
  }

  // Permanent Damage Check (ST p. 60, TL p. 73): ONLY on single non-fatal lethal hit causing -15 or worse
  const permanentDamageCheck = !isBruise && !fatal && impairment <= -15;

  const finalCell: RawCell = {
    imp: impairment,
    daze: daze || undefined,
    stun: stunMod ?? undefined,
    out: outOfItMod ?? undefined,
    unc: unconsciousMod ?? undefined,
    broken: brokenBone,
    possibleAmputation,
    ef: eventuallyFatalCol ?? undefined,
    fatal,
  };

  const code = formatDamageCode(finalCell, isBruise);
  const notes: string[] = [];
  if (impairment < 0) notes.push(`${impairment} ${isBruise ? 'Bruise' : 'Lethal'} Imp`);
  if (daze) notes.push('Dazed 1 turn');
  if (stunMod !== null) notes.push(`Stun (WIL − UMC ${stunMod})`);
  if (outOfItMod !== null) notes.push(`Out of It (WIL − UMC ${outOfItMod})`);
  if (unconsciousMod !== null) notes.push(`Unconscious (WIL − UMC ${unconsciousMod})`);
  if (brokenBone) notes.push('Broken Bone (first 1 pt heals at 4x time)');
  if (possibleAmputation) notes.push('POSSIBLE AMPUTATION / LIMB SEVERED (−20 limb trauma, ST p. 60 / TL p. 73)');
  if (eventuallyFatalCol !== null) notes.push(`Eventually Fatal (Col E${eventuallyFatalCol})`);
  if (fatal) {
    notes.push(
      headBrokenToFatal
        ? 'FATAL (Head/Neck B→F · 15-min TL14-15 resuscitation window)'
        : 'FATAL (15-min TL14-15 resuscitation window)'
    );
  }
  if (permanentDamageCheck) notes.push('PERMANENT DAMAGE CHECK (1d20 on same row)');

  return {
    kind,
    tableType,
    damageLevel,
    rawRoll: baseRoll,
    totalColShift: shifts.base,
    effectiveRow: Math.max(0, Math.min(20, impPos.row)),
    effectiveCol: impPos.col,
    code,
    impairment,
    stunMod,
    daze,
    unconsciousMod,
    outOfItMod,
    brokenBone,
    possibleAmputation,
    eventuallyFatalCol,
    fatal,
    permanentDamageCheck,
    summary: notes.join(' · ') || 'Scratch (no effect)',
  };
}

/** Complete Incoming Hit Resolver combining Ammo (ST vs TL) -> Armor -> Location Mult -> UMC -> Per-Location Damage Tables */
export function resolveIncomingHit(
  ch: SpaceTimeCharacter,
  derived: STDerived,
  input: STIncomingHitInput
): STIncomingHitResolution {
  const ruleset: STDamageRuleset = input.ruleset ?? getCharacterDamageRuleset(ch);
  const loc = getHitLocationDef(input.hitLocationCode);
  const ammo = ST_SPECIAL_AMMO_INFO[input.specialAmmo] || ST_SPECIAL_AMMO_INFO.standard;
  const effInfo = ST_WEAPON_EFFECT_INFO[input.weaponEffect] || ST_WEAPON_EFFECT_INFO.normal;

  const sharpOrPunc =
    input.ballisticClothSharpThrust ||
    input.weaponEffect === 'puncturing' ||
    input.weaponEffect === 'sharp';

  const autoArmor = getArmorCoveringLocation(
    ch.armors || [],
    loc.armorLoc,
    sharpOrPunc,
    input.flamePhase
  );

  const avTotal = input.overrideArmor ? Math.max(0, Math.round(input.overrideArmor.avTotal)) : autoArmor.avTotal;
  const avBlunt = input.overrideArmor
    ? Math.min(avTotal, Math.max(0, Math.round(input.overrideArmor.avBlunt)))
    : autoArmor.avBlunt;
  const layers = input.overrideArmor
    ? [`Manual (${avTotal}/${avBlunt})`]
    : autoArmor.layers.map((l) => `${l.name} (${l.av}/${l.blunt}${l.ballisticWeakened ? ' BC¼' : ''})`);

  const isUnarmored = avTotal <= 0;
  const raw = Math.max(0, Math.round(Number(input.rawDamage) || 0));

  let dmgVsArmor = raw;
  let stoppedByBlunt = 0;
  let bluntedPoints = 0;
  let penetratedRaw = 0;
  let penetratedAfterAmmo = 0;

  if (isUnarmored) {
    // Unarmored hit: bypass vs-armor modifier; apply unarmored/after-pen special ammo modifier directly
    stoppedByBlunt = 0;
    bluntedPoints = 0;
    penetratedRaw = raw;
    if (raw <= 0) {
      penetratedAfterAmmo = 0;
    } else if (ruleset === 'timelords') {
      penetratedAfterAmmo = applyTimeLordsUmcDamageMod(raw, ammo.tlUnarmoredUmc);
    } else {
      penetratedAfterAmmo =
        input.specialAmmo === 'standard' ? raw : Math.max(1, Math.round(raw * ammo.afterPen));
    }
    dmgVsArmor = raw;
  } else {
    // Armored hit (ST pp. 50, 68-69 vs TL pp. 50-51, 62)
    dmgVsArmor =
      ruleset === 'timelords'
        ? applyTimeLordsUmcDamageMod(raw, ammo.tlVsArmorUmc)
        : Math.round(raw * ammo.vsArmor);

    stoppedByBlunt = Math.min(dmgVsArmor, avBlunt);
    bluntedPoints = Math.max(0, Math.min(dmgVsArmor, avTotal) - avBlunt);
    penetratedRaw = Math.max(0, dmgVsArmor - avTotal);

    if (penetratedRaw <= 0) {
      penetratedAfterAmmo = 0;
    } else if (ruleset === 'timelords') {
      penetratedAfterAmmo = applyTimeLordsUmcDamageMod(penetratedRaw, ammo.tlAfterPenUmc);
    } else {
      penetratedAfterAmmo = Math.max(1, Math.round(penetratedRaw * ammo.afterPen));
    }
  }

  // CRITICAL (ST p. 59, TL p. 47): Location multiplication applies ONLY to damage unreduced by armor!
  // Torso/Abdomen: x2 after first 2 pts; Head/Face/Neck: x4 after first 2 pts (optional Neck: x4 after first 1 pt).
  const mult: number = loc.penMult;
  const thresh: number = loc.isNeck && input.optionalNeckX4 ? 1 : loc.penThreshold;
  const penetratedMultiplied =
    penetratedAfterAmmo > 0 && mult > 1 && penetratedAfterAmmo > thresh
      ? thresh + (penetratedAfterAmmo - thresh) * mult
      : penetratedAfterAmmo;

  // Convert blunted points to +2 Damage Types higher (> V = 0). NEVER multiplied by location!
  const bluntedClass = bluntedPoints > 0 ? stShiftDamageClass(input.damageType, 2) : null;
  const bluntedSplit =
    bluntedClass && bluntedPoints > 0
      ? stExactSplitDamage(bluntedPoints, bluntedClass)
      : { bp: 0, br: 0 };

  const penSplit =
    penetratedMultiplied > 0
      ? stExactSplitDamage(penetratedMultiplied, input.damageType)
      : { bp: 0, br: 0 };

  const totalBpTaken = bluntedSplit.bp + penSplit.bp;
  const totalBrTaken = bluntedSplit.br + penSplit.br;

  const bpUmc = stUmcDamageLevel(totalBpTaken, derived.bodyPoints, ruleset);
  const brUmc = stUmcDamageLevel(totalBrTaken, derived.bruisePoints, ruleset);

  const combinedShifts = combineEffectShifts(loc.effectShifts, effInfo.effectShifts, loc.colShift + Math.round(input.manualColShift || 0));

  const lethalEffect = resolveDamageTableEffect(
    'lethal',
    bpUmc.damageLevel,
    input.rollBp ?? 5,
    0,
    input.quickResults,
    loc.tableType,
    combinedShifts
  );
  const bruiseEffect = resolveDamageTableEffect(
    'bruise',
    brUmc.damageLevel,
    input.rollBr ?? 5,
    0,
    input.quickResults,
    loc.tableType,
    combinedShifts
  );

  return {
    ruleset,
    location: loc,
    armorUsed: { avTotal, avBlunt, layers },
    isUnarmored,
    dmgVsArmor,
    stoppedByBlunt,
    bluntedPoints,
    bluntedClass,
    penetratedRaw,
    penetratedAfterAmmo,
    locationMultApplied: mult,
    locationThresholdApplied: thresh,
    penetratedMultiplied,
    bluntedSplit,
    penSplit,
    totalBpTaken,
    totalBrTaken,
    bpUmc,
    brUmc,
    lethalEffect,
    bruiseEffect,
  };
}

// ── 5. EVENTUALLY FATAL TABLE (ST p. 65 / TL p. 77) & STABILIZATION (ST p. 66 / TL p. 78) ──

export interface STEventuallyFatalCell {
  col: number; // 1..10 (1 = worst, 10 = slowest)
  roll: number; // 1..10
  countdown: string; // e.g., '3p', '4t', '10m', '2h', '3d'
  unit: 'p' | 't' | 'm' | 'h' | 'd';
  amount: number;
  shaded: boolean; // true = cannot be treated by First Aid (Medicine required)
  stabilized: boolean;
}

const EF_GRID: { text: string; shaded?: boolean }[][] = [
  // Row = 1d10 roll (1..10), Col = E1..E10 (index 0..9)
  [ { text: '1p', shaded: true }, { text: '2p', shaded: true }, { text: '4p', shaded: true }, { text: '1t', shaded: true }, { text: '3t', shaded: true }, { text: '1m', shaded: true }, { text: '5m' }, { text: '15m' }, { text: '1h' }, { text: '6h' } ],
  [ { text: '1p', shaded: true }, { text: '3p', shaded: true }, { text: '5p', shaded: true }, { text: '2t', shaded: true }, { text: '5t', shaded: true }, { text: '2m' }, { text: '10m' }, { text: '30m' }, { text: '2h' }, { text: '12h' } ],
  [ { text: '2p', shaded: true }, { text: '4p', shaded: true }, { text: '1t', shaded: true }, { text: '3t', shaded: true }, { text: '1m' }, { text: '4m' }, { text: '15m' }, { text: '45m' }, { text: '4h' }, { text: '1d' } ],
  [ { text: '2p', shaded: true }, { text: '5p', shaded: true }, { text: '2t', shaded: true }, { text: '5t', shaded: true }, { text: '2m' }, { text: '6m' }, { text: '20m' }, { text: '1h' }, { text: '6h' }, { text: '2d' } ],
  [ { text: '3p', shaded: true }, { text: '1t', shaded: true }, { text: '3t', shaded: true }, { text: '1m' }, { text: '4m' }, { text: '10m' }, { text: '30m' }, { text: '2h' }, { text: '8h' }, { text: '3d' } ],
  [ { text: '4p', shaded: true }, { text: '2t', shaded: true }, { text: '4t', shaded: true }, { text: '2m' }, { text: '6m' }, { text: '15m' }, { text: '45m' }, { text: '3h' }, { text: '12h' }, { text: '4d' } ],
  [ { text: '5p', shaded: true }, { text: '3t', shaded: true }, { text: '1m' }, { text: '4m' }, { text: '10m' }, { text: '20m' }, { text: '1h' }, { text: '4h' }, { text: '1d' }, { text: '5d' } ],
  [ { text: '1t', shaded: true }, { text: '4t', shaded: true }, { text: '2m' }, { text: '6m' }, { text: '15m' }, { text: '30m' }, { text: '2h' }, { text: '6h' }, { text: '2d' }, { text: '7d' } ],
  [ { text: '2t', shaded: true }, { text: '5t', shaded: true }, { text: '4m' }, { text: '10m' }, { text: '20m' }, { text: '45m' }, { text: '4h' }, { text: '12h' }, { text: '3d' }, { text: '10d' } ],
  [ { text: '3t', shaded: true }, { text: '1m' }, { text: '6m' }, { text: '15m' }, { text: '30m' }, { text: '1h' }, { text: '6h' }, { text: '1d' }, { text: '5d' }, { text: '14d' } ],
];

export function lookupEventuallyFatal(col: number, roll1d10: number): STEventuallyFatalCell {
  const r = Math.max(1, Math.min(10, Math.round(roll1d10)));
  if (col > 10) {
    return { col, roll: r, countdown: 'STABILIZED', unit: 'd', amount: 0, shaded: false, stabilized: true };
  }
  const c = Math.max(1, Math.min(10, Math.round(col)));
  const entry = EF_GRID[r - 1][c - 1];
  const match = entry.text.match(/^(\d+)([ptmhd])$/);
  const amount = match ? parseInt(match[1], 10) : 1;
  const unit = (match ? match[2] : 'm') as 'p' | 't' | 'm' | 'h' | 'd';
  return {
    col: c,
    roll: r,
    countdown: entry.text,
    unit,
    amount,
    shaded: Boolean(entry.shaded),
    stabilized: false,
  };
}

/**
 * SpaceTime p. 66 / TimeLords p. 78 Stabilization:
 * - First Aid: +2 columns right per point made (max 1/turn, cannot treat shaded cells)
 * - Medicine: +4 columns right per point made (1/10 min, can treat shaded cells)
 * Shifting past column 10 stabilizes the patient!
 */
export function applyStabilization(
  currentCol: number,
  roll1d10: number,
  method: 'first_aid' | 'medicine',
  marginOfSuccess: number
): { allowed: boolean; reason?: string; newCol: number; result: STEventuallyFatalCell } {
  const cur = lookupEventuallyFatal(currentCol, roll1d10);
  if (cur.stabilized) {
    return { allowed: true, newCol: currentCol, result: cur };
  }
  if (method === 'first_aid' && cur.shaded) {
    return {
      allowed: false,
      reason: 'Shaded cell — too severe for First Aid (Medicine skill required, ST p. 66 / TL p. 78).',
      newCol: currentCol,
      result: cur,
    };
  }
  const ptsMade = Math.max(0, Math.round(marginOfSuccess));
  const shift = ptsMade * (method === 'medicine' ? 4 : 2);
  const newCol = currentCol + shift;
  return {
    allowed: true,
    newCol,
    result: lookupEventuallyFatal(newCol, roll1d10),
  };
}

/** SpaceTime p. 60 / TimeLords p. 73 Permanent Damage check (1d20 across same Damage Table row; -5 per TL > 10) */
export function rollPermanentDamageCheck(
  damageLevelRow: number,
  medTechTL: number,
  roll1d20: number,
  tableType: STDamageTableType = 'torso'
): { rawRoll: number; tlMod: number; effectiveRoll: number; permanentImpairment: number; note: string } {
  const tl = Math.max(0, Math.round(medTechTL));
  const tlMod = tl > 10 ? -(tl - 10) * 5 : 0;
  const effectiveRoll = roll1d20 + tlMod;
  if (effectiveRoll <= 10) {
    return {
      rawRoll: roll1d20,
      tlMod,
      effectiveRoll,
      permanentImpairment: 0,
      note: 'No permanent damage (modern medtech & resilience prevent lasting injury).',
    };
  }
  const col = Math.max(1, Math.min(10, effectiveRoll - 10));
  const rawImp = lookupImpairmentForTable(tableType, damageLevelRow, col);
  const permImp = Math.max(-10, Math.round(rawImp * 0.25));
  return {
    rawRoll: roll1d20,
    tlMod,
    effectiveRoll,
    permanentImpairment: permImp,
    note: `Permanent impairment: ${permImp} (Row ${damageLevelRow}, shifted roll ${effectiveRoll}).`,
  };
}

function cloneImpairMatrix(m?: STImpairmentMatrix): STImpairmentMatrix {
  const out = createEmptyImpairments();
  if (!m) return out;
  for (const loc of ST_IMPAIR_LOCS) {
    for (const st of ST_IMPAIR_STATS) {
      out[loc.key][st] = Math.round(Number(m[loc.key]?.[st]) || 0);
    }
  }
  return out;
}

function sumImpairMatrices(a: STImpairmentMatrix, b: STImpairmentMatrix): STImpairmentMatrix {
  const out = createEmptyImpairments();
  for (const loc of ST_IMPAIR_LOCS) {
    for (const st of ST_IMPAIR_STATS) {
      out[loc.key][st] = (a[loc.key]?.[st] || 0) + (b[loc.key]?.[st] || 0);
    }
  }
  return out;
}

/**
 * Apply a resolved SpaceTime / TimeLords hit to a character (used by both Incoming / My Health
 * and Deal Damage (To Target)). Logs lethal & bruise impairments, broken bones, Possible Amputation,
 * shock ladder (single highest state per hit), Eventually Fatal timer, and Permanent Damage Check.
 */
export function applySpaceTimeHitToCharacter(
  prev: SpaceTimeCharacter,
  hitRes: STIncomingHitResolution,
  statsOverride?: STImpairStatKey[] | null,
  meta?: {
    source?: string;
    sector?: string;
    specialAmmo?: string;
    notes?: string;
    targetWil?: number;
    rawDamage?: number;
    damageType?: STDamageClass;
  }
): SpaceTimeCharacter {
  const lEff = hitRes.lethalEffect;
  const bEff = hitRes.bruiseEffect;
  if (!lEff && !bEff) return prev;

  const region = hitRes.location.region;
  const statsToApply =
    statsOverride && statsOverride.length > 0 ? statsOverride : hitRes.location.affectedStats;

  const nextLethal = cloneImpairMatrix(prev.lethalImpairments);
  const nextBruise = cloneImpairMatrix(prev.bruiseImpairments);
  const nextBroken = {
    ...(prev.brokenLocations || {
      head: false,
      rArm: false,
      lArm: false,
      torso: false,
      rLeg: false,
      lLeg: false,
      all: false,
    }),
  };
  const nextConds: STActiveCondition[] = [...(prev.activeConditions || [])];
  const addedConditionIds: string[] = [];
  const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const lethalDelta = lEff && lEff.impairment < 0 ? lEff.impairment : 0;
  const bruiseDelta = bEff && bEff.impairment < 0 ? bEff.impairment : 0;

  if (lethalDelta < 0) {
    for (const st of statsToApply) {
      nextLethal[region][st] = (nextLethal[region][st] || 0) + lethalDelta;
    }
  }
  if (bruiseDelta < 0) {
    for (const st of statsToApply) {
      nextBruise[region][st] = (nextBruise[region][st] || 0) + bruiseDelta;
    }
  }

  const wasBroken = Boolean(nextBroken[region]);
  const newlyBroken = Boolean(lEff?.brokenBone && !wasBroken);
  if (lEff?.brokenBone) {
    nextBroken[region] = true;
  }

  const pushCond = (cond: STActiveCondition) => {
    addedConditionIds.push(cond.id);
    nextConds.unshift(cond);
  };

  const pushCondFromEff = (eff: STDamageTableEffect, tag: string) => {
    if (eff.fatal) {
      pushCond({
        id: makeStId('cond'),
        kind: 'fatal',
        label: `FATAL WOUND (${hitRes.location.name})`,
        location: region,
        durationNote: 'Instant fatality — 15-minute TL14–15 resuscitation window (ST p. 62 / TL p. 75)',
        createdAt: nowStr,
      });
      return;
    }

    if (eff.unconsciousMod !== null) {
      pushCond({
        id: makeStId('cond'),
        kind: 'unconscious',
        label: `Unconscious U${eff.unconsciousMod} (${tag} · ${hitRes.location.name})`,
        location: region,
        wilPenalty: eff.unconsciousMod,
        durationNote: `Roll ≤ WIL − UMC(${eff.unconsciousMod}) or lose consciousness`,
        createdAt: nowStr,
      });
    } else if (eff.outOfItMod !== null) {
      pushCond({
        id: makeStId('cond'),
        kind: 'out_of_it',
        label: `Out of It O${eff.outOfItMod} (${tag} · ${hitRes.location.name})`,
        location: region,
        wilPenalty: eff.outOfItMod,
        durationNote: `Roll ≤ WIL − UMC(${eff.outOfItMod}) to act; severe shock`,
        createdAt: nowStr,
      });
    } else if (eff.stunMod !== null) {
      pushCond({
        id: makeStId('cond'),
        kind: 'stun',
        label: `Stunned S${eff.stunMod} (${tag} · ${hitRes.location.name})`,
        location: region,
        wilPenalty: eff.stunMod,
        durationNote: `Roll ≤ WIL − UMC(${eff.stunMod}) each turn to recover`,
        createdAt: nowStr,
      });
    } else if (eff.daze) {
      pushCond({
        id: makeStId('cond'),
        kind: 'daze',
        label: `Dazed (${tag} · ${hitRes.location.name})`,
        location: region,
        durationNote: '1 turn (no active offensive actions)',
        createdAt: nowStr,
      });
    }

    if (eff.possibleAmputation) {
      pushCond({
        id: makeStId('cond'),
        kind: 'possible_amputation',
        label: `Possible Amputation / Limb Severed (${hitRes.location.name})`,
        location: region,
        durationNote:
          'Limb reached −20 impairment (ST p. 60 / TL p. 73) — limb severed/crushed beyond use; check Ex bleeding timer (never F on limbs).',
        createdAt: nowStr,
      });
    }

    if (eff.eventuallyFatalCol !== null) {
      const efRoll = Math.floor(Math.random() * 10) + 1;
      const efCell = lookupEventuallyFatal(eff.eventuallyFatalCol, efRoll);
      pushCond({
        id: makeStId('cond'),
        kind: 'eventually_fatal',
        label: `Eventually Fatal E${eff.eventuallyFatalCol} (${hitRes.location.name})`,
        location: region,
        efCol: eff.eventuallyFatalCol,
        efRoll,
        efCountdown: efCell.countdown,
        efShaded: efCell.shaded,
        efStabilized: efCell.stabilized,
        durationNote: efCell.shaded
          ? 'SHADED CELL: Medicine required (First Aid cannot treat, ST p. 66 / TL p. 78)'
          : 'First Aid (+2 cols/pt, 1/turn) or Medicine (+4 cols/pt, 1/10m)',
        createdAt: nowStr,
      });
    }

    if (eff.permanentDamageCheck) {
      pushCond({
        id: makeStId('cond'),
        kind: 'permanent_damage',
        label: `Permanent Damage Check (${hitRes.location.name}, ${eff.impairment} Lethal)`,
        location: region,
        permRow: eff.effectiveRow,
        durationNote:
          'Single lethal hit ≤ -15: Roll 1d20 across same Damage Table row (-5 per TL > 10, ST p. 60 / TL p. 73)',
        createdAt: nowStr,
      });
    }
  };

  if (lEff) pushCondFromEff(lEff, 'Lethal');
  if (bEff) pushCondFromEff(bEff, 'Bruise');

  const worstShockMod =
    lEff?.unconsciousMod ??
    lEff?.outOfItMod ??
    lEff?.stunMod ??
    bEff?.unconsciousMod ??
    bEff?.outOfItMod ??
    bEff?.stunMod ??
    null;
  const shockWilTarget =
    worstShockMod !== null && meta?.targetWil !== undefined
      ? stApplyUmc(meta.targetWil, -worstShockMod)
      : null;

  const ct = prev.combatTracker || DEFAULT_ST_COMBAT_TRACKER;
  const curClock: STTimeClockState = prev.timeClock || {
    ...DEFAULT_ST_TIME_CLOCK,
    timeline: [],
    snapshots: [],
  };
  const elapsedAtHit = Math.max(0, Number(curClock.elapsedMin) || 0);
  const stampStr = elapsedAtHit > 0 ? formatSTElapsedTime(elapsedAtHit) : nowStr;
  const historyEntry: STHitHistoryEntry = {
    id: makeStId('hit'),
    timestamp: stampStr,
    turnPhase: `T${ct.turn}·P${ct.phase}`,
    source: meta?.source?.trim() || 'Incoming Attack',
    locationCode: hitRes.location.code,
    locationName: hitRes.location.name,
    sector: meta?.sector,
    rawDamage: meta?.rawDamage ?? hitRes.dmgVsArmor,
    damageType: meta?.damageType ?? hitRes.bluntedClass ?? 'I',
    specialAmmo: meta?.specialAmmo && meta.specialAmmo !== 'standard' ? meta.specialAmmo : undefined,
    armorStopped: hitRes.stoppedByBlunt,
    bluntedPoints: hitRes.bluntedPoints,
    penetratedDamage: hitRes.penetratedMultiplied,
    bpTaken: hitRes.totalBpTaken,
    brTaken: hitRes.totalBrTaken,
    lethalCode: lEff?.code ?? '0',
    bruiseCode: bEff?.code ?? '0',
    shockWilTarget,
    notes: meta?.notes?.trim() || undefined,
    revertData: {
      region,
      stats: [...statsToApply],
      lethalDelta,
      bruiseDelta,
      newlyBroken,
      addedConditionIds,
    },
  };

  const timelineEvent: STTimelineEvent = {
    id: makeStId('tl'),
    atMin: elapsedAtHit,
    kind: 'hit',
    label: `${historyEntry.source} → #${hitRes.location.code} ${hitRes.location.name}`,
    detail: `Raw ${historyEntry.rawDamage} Class ${historyEntry.damageType} · BP ${hitRes.totalBpTaken} (${lEff?.code ?? '0'}) / BR ${hitRes.totalBrTaken} (${bEff?.code ?? '0'})${newlyBroken ? ' · BROKEN' : ''}`,
  };

  return {
    ...prev,
    lethalImpairments: nextLethal,
    bruiseImpairments: nextBruise,
    impairments: sumImpairMatrices(nextLethal, nextBruise),
    brokenLocations: nextBroken,
    activeConditions: nextConds,
    hitHistory: [historyEntry, ...(prev.hitHistory || [])].slice(0, 100),
    timeClock: {
      ...curClock,
      timeline: [...(curClock.timeline || []), timelineEvent].slice(-120),
    },
  };
}

/** Revert a previously applied hit history entry, rolling back its exact lethal/bruise deltas, broken flag, and conditions */
export function revertSpaceTimeHitEntry(
  prev: SpaceTimeCharacter,
  entryId: string
): SpaceTimeCharacter {
  const list = prev.hitHistory || [];
  const entry = list.find((h) => h.id === entryId);
  if (!entry) return prev;
  const rev = entry.revertData;
  const nextHistory = list.filter((h) => h.id !== entryId);
  if (!rev) {
    return { ...prev, hitHistory: nextHistory };
  }

  const nextLethal = cloneImpairMatrix(prev.lethalImpairments);
  const nextBruise = cloneImpairMatrix(prev.bruiseImpairments);
  for (const st of rev.stats) {
    if (rev.lethalDelta < 0) {
      nextLethal[rev.region][st] = Math.min(0, (nextLethal[rev.region][st] || 0) - rev.lethalDelta);
    }
    if (rev.bruiseDelta < 0) {
      nextBruise[rev.region][st] = Math.min(0, (nextBruise[rev.region][st] || 0) - rev.bruiseDelta);
    }
  }
  const nextBroken = {
    ...(prev.brokenLocations || {
      head: false,
      rArm: false,
      lArm: false,
      torso: false,
      rLeg: false,
      lLeg: false,
      all: false,
    }),
  };
  if (rev.newlyBroken) {
    nextBroken[rev.region] = false;
  }
  const removeIds = new Set(rev.addedConditionIds || []);
  const nextConds = (prev.activeConditions || []).filter((c) => !removeIds.has(c.id));

  return {
    ...prev,
    lethalImpairments: nextLethal,
    bruiseImpairments: nextBruise,
    impairments: sumImpairMatrices(nextLethal, nextBruise),
    brokenLocations: nextBroken,
    activeConditions: nextConds,
    hitHistory: nextHistory,
  };
}

// ── 6. RECOVERY TABLE & HEALING ENGINE (SpaceTime p. 67) ────────────────────

export type STCareCondition = 'poor' | 'fair' | 'average' | 'trained' | 'hospital';
export type STActivityLevel = 'resting' | 'moderate' | 'strenuous';

export interface STRecoveryInput {
  baseCon: number;
  careCondition: STCareCondition;
  trainedCareSkill: number;
  techLevel: number;
  activity: STActivityLevel;
}

export interface STRecoveryRates {
  effectiveCon: number;
  careMod: number;
  tlMod: number;
  activityTimeMult: number;
  lethalDaysPerPoint: number;
  brokenFirstPointDays: number;
  bruiseHoursPerPoint: number;
  staminaMinutesPerPoint: number;
  drugStepNote: string;
}

/**
 * SpaceTime p. 67 Recovery Table:
 * - Care: Poor -10, Fair -5, Average +0, Trained Care +Skill, Hospital +5 (min eff CON 20)
 * - Tech Level: +(TL - 10)
 * - Activity: Resting 1x, Moderate 1/2 rate (2x time), Strenuous 1/3 rate (3x time)
 */
export function calcRecoveryRates(input: STRecoveryInput): STRecoveryRates {
  let careMod = 0;
  if (input.careCondition === 'poor') careMod = -10;
  else if (input.careCondition === 'fair') careMod = -5;
  else if (input.careCondition === 'trained') careMod = Math.max(0, Math.round(input.trainedCareSkill || 0));
  else if (input.careCondition === 'hospital') careMod = 5;

  const tlMod = Math.round((Number(input.techLevel) || 10) - 10);
  let effectiveCon = Math.round((Number(input.baseCon) || 10) + careMod + tlMod);
  if (input.careCondition === 'hospital') {
    effectiveCon = Math.max(20, effectiveCon);
  }

  const activityTimeMult =
    input.activity === 'strenuous' ? 3 : input.activity === 'moderate' ? 2 : 1;

  // Base p. 67 table: Lethal days per 1 impairment point & Bruise hours per 1 impairment point
  let baseLethalDays = 3;
  let baseBruiseHours = 8;
  if (effectiveCon <= 3) {
    baseLethalDays = 10;
    baseBruiseHours = 24;
  } else if (effectiveCon <= 6) {
    baseLethalDays = 7;
    baseBruiseHours = 18;
  } else if (effectiveCon <= 9) {
    baseLethalDays = 5;
    baseBruiseHours = 12;
  } else if (effectiveCon <= 12) {
    baseLethalDays = 3;
    baseBruiseHours = 8;
  } else if (effectiveCon <= 15) {
    baseLethalDays = 2;
    baseBruiseHours = 6;
  } else if (effectiveCon <= 18) {
    baseLethalDays = 1.5;
    baseBruiseHours = 4;
  } else if (effectiveCon <= 22) {
    baseLethalDays = 1;
    baseBruiseHours = 3;
  } else if (effectiveCon <= 28) {
    baseLethalDays = 0.5;
    baseBruiseHours = 2;
  } else {
    baseLethalDays = 0.25;
    baseBruiseHours = 1;
  }

  const lethalDaysPerPoint = Math.round(baseLethalDays * activityTimeMult * 100) / 100;
  const brokenFirstPointDays = Math.round(lethalDaysPerPoint * 4 * 100) / 100;
  const bruiseHoursPerPoint = Math.round(baseBruiseHours * activityTimeMult * 100) / 100;
  const staminaMinutesPerPoint = input.activity === 'resting' ? 15 : 60;

  return {
    effectiveCon,
    careMod,
    tlMod,
    activityTimeMult,
    lethalDaysPerPoint,
    brokenFirstPointDays,
    bruiseHoursPerPoint,
    staminaMinutesPerPoint,
    drugStepNote: '1/10th of max drug effect per hour',
  };
}

// ── 7. SKILL RELATIONS CHART (p. 32) & AREA KNOWLEDGE TABLE (p. 35) ─────────

export interface STSkillDefaultResult {
  skillName: string;
  apt: number;
  defaultLevel: number;
  basis: 'owned' | 'closely_related' | 'related' | 'unrelated';
  sourceSkillName?: string;
  sourceSkillLevel?: number;
}

/**
 * SpaceTime p. 32 Skill Relations Default Calculator:
 * - Closely Related (same box): max(Apt + 1, ceil(bestInBox / 2))
 * - Related (same rounded family): Apt + 1 if bestInFamily >= 2 * Apt
 * - Unrelated: Apt
 * - Spoken languages do not discount each other; only Linguistics [LING] gives ceil(LING / 2) one-way to languages.
 * - Electrician [ELEC] (DEX/INT) is excluded from Engineering.
 * - Only skills bought strictly above their own governing aptitude grant defaults (no chaining).
 */
export function calcUnboughtSkillDefault(
  targetName: string,
  targetAttrs: STAttrKey[],
  targetCloseGroup: STCloseGroup | undefined,
  ownedSkills: (STSkill & { closeGroup?: STCloseGroup })[],
  effectiveAttrs: Record<STAttrKey, number>,
  catalogGroupLookup?: (name: string, abbr?: string, attrs?: STAttrKey[]) => STCloseGroup | undefined
): STSkillDefaultResult {
  const noApt = targetAttrs.length === 0 || /\b(wounding|matrix operation)\b|\(woun\)|\[woun\]/i.test(targetName);
  const apt = noApt ? 0 : Math.max(...targetAttrs.map((a) => stAptitude(effectiveAttrs[a] ?? 10)));
  const cleanTarget = targetName.replace(/\([^)]*\)/g, '').replace(/\[[^\]]*\]/g, '').trim().toLowerCase();

  const targetIsElectrician = isElectricianTradeSkill(targetName, undefined, targetAttrs);
  const targetIsSpokenLang = isSpokenLanguageSkill(targetName);
  const targetIsLing = isLinguisticsSkill(targetName);

  const exactOwned = ownedSkills.find((s) => {
    if (s.isSpecific) return false;
    const sClean = s.name.replace(/\([^)]*\)/g, '').replace(/\[[^\]]*\]/g, '').trim().toLowerCase();
    return sClean === cleanTarget && isElectricianTradeSkill(s.name, s.abbr, s.attrs && s.attrs.length > 0 ? s.attrs : [s.attr]) === targetIsElectrician;
  });
  if (exactOwned && exactOwned.level > 0) {
    return {
      skillName: targetName,
      apt,
      defaultLevel: exactOwned.level,
      basis: 'owned',
      sourceSkillName: exactOwned.name,
      sourceSkillLevel: exactOwned.level,
    };
  }

  if (noApt || !targetCloseGroup || targetIsElectrician) {
    return { skillName: targetName, apt, defaultLevel: apt, basis: 'unrelated' };
  }

  // Spoken languages only receive a one-way Closely Related base of ceil(LING / 2) from Linguistics
  if (targetIsSpokenLang) {
    let bestLing: { name: string; level: number } | null = null;
    for (const sk of ownedSkills) {
      if (sk.isSpecific || sk.level <= 0) continue;
      if (!isLinguisticsSkill(sk.name, sk.abbr)) continue;
      const sAttrs = sk.noGovAttr ? [] : (sk.attrs && sk.attrs.length > 0 ? sk.attrs : [sk.attr]);
      const sApt = sk.noAptitude || sk.noGovAttr || sAttrs.length === 0
        ? 0
        : Math.max(...sAttrs.map((a) => stAptitude(effectiveAttrs[a] ?? 10)));
      if (sk.level <= sApt) continue;
      if (!bestLing || sk.level > bestLing.level) {
        bestLing = { name: sk.name, level: sk.level };
      }
    }
    if (bestLing) {
      const defLvl = Math.ceil(bestLing.level / 2);
      if (defLvl > apt) {
        return {
          skillName: targetName,
          apt,
          defaultLevel: defLvl,
          basis: 'closely_related',
          sourceSkillName: bestLing.name,
          sourceSkillLevel: bestLing.level,
        };
      }
    }
    return { skillName: targetName, apt, defaultLevel: apt, basis: 'unrelated' };
  }

  const targetFamily = ST_CLOSE_TO_FAMILY[targetCloseGroup];
  let bestClose: { name: string; level: number } | null = null;
  let bestRel: { name: string; level: number } | null = null;

  for (const sk of ownedSkills) {
    if (sk.isSpecific || sk.level <= 0) continue;
    const sAttrs = sk.noGovAttr ? [] : (sk.attrs && sk.attrs.length > 0 ? sk.attrs : [sk.attr]);
    // Never allow Electrician Trade or spoken languages to grant bonuses to other skills (incl. Linguistics)
    if (isElectricianTradeSkill(sk.name, sk.abbr, sAttrs)) continue;
    if (isSpokenLanguageSkill(sk.name, sk.abbr, sk.isFreeNative)) continue;
    if (targetIsLing && isSpokenLanguageSkill(sk.name, sk.abbr, sk.isFreeNative)) continue;

    // Must be actually bought above aptitude baseline
    const sApt = sk.noAptitude || sk.noGovAttr || sAttrs.length === 0
      ? 0
      : Math.max(...sAttrs.map((a) => stAptitude(effectiveAttrs[a] ?? 10)));
    if (sk.level <= sApt) continue;

    const grp = sk.closeGroup || catalogGroupLookup?.(sk.name, sk.abbr, sAttrs);
    if (!grp) continue;
    if (grp === targetCloseGroup) {
      if (!bestClose || sk.level > bestClose.level) {
        bestClose = { name: sk.name, level: sk.level };
      }
    } else if (ST_CLOSE_TO_FAMILY[grp] === targetFamily) {
      if (!bestRel || sk.level > bestRel.level) {
        bestRel = { name: sk.name, level: sk.level };
      }
    }
  }

  if (bestClose) {
    return {
      skillName: targetName,
      apt,
      defaultLevel: Math.max(apt + 1, Math.ceil(bestClose.level / 2)),
      basis: 'closely_related',
      sourceSkillName: bestClose.name,
      sourceSkillLevel: bestClose.level,
    };
  }

  if (bestRel && bestRel.level >= 2 * apt) {
    return {
      skillName: targetName,
      apt,
      defaultLevel: apt + 1,
      basis: 'related',
      sourceSkillName: bestRel.name,
      sourceSkillLevel: bestRel.level,
    };
  }

  return { skillName: targetName, apt, defaultLevel: apt, basis: 'unrelated' };
}

/** SpaceTime p. 35 Area Knowledge Multiplier Table */
export const ST_AREA_KNOWLEDGE_TABLE = [
  { scope: 'Neighborhood / District', areaSqKm: '1–10 km²', popRange: '< 50,000', diffMod: '-4 (Easy)' },
  { scope: 'Small Town / Colony Dome', areaSqKm: '10–100 km²', popRange: '50k–250k', diffMod: '-2' },
  { scope: 'Major City / Sprawl', areaSqKm: '100–2,500 km²', popRange: '250k–5M', diffMod: '+0 (Standard)' },
  { scope: 'Metroplex / State / Province', areaSqKm: '2,500–250k km²', popRange: '5M–50M', diffMod: '+2' },
  { scope: 'Nation / Orbital Cluster', areaSqKm: '250k–10M km²', popRange: '50M–500M', diffMod: '+4' },
  { scope: 'Continent / Moon', areaSqKm: '10M–50M km²', popRange: '500M–2B', diffMod: '+6' },
  { scope: 'Whole Planet (e.g. Earth/Mars)', areaSqKm: '> 50M km²', popRange: '> 2B', diffMod: '+8 (Very Hard)' },
];

// ── 8. MOVEMENT, STAMINA EXERTION, & ENVIRONMENT (pp. 70-74, 87-89) ─────────

export interface STEnvironmentInput {
  tempC: number;
  gravityG: number;
  pressureAtm?: number;
  o2Pct?: number;
  altitudeM?: number;
  windKph?: number;
  hazard?: STEnvHazard;
  /** Legacy compatibility fallback */
  atmosphere?: 'standard' | 'high_altitude' | 'thin' | 'vacuum' | 'toxic';
}

export interface STMovementSummary {
  walkMs: number;
  type1JogMs: number;
  type2RunMs: number;
  type3SprintMs: number;
  crawlMs: number;
  jumpHorizStandingM: number;
  jumpHorizRunningM: number;
  jumpVertM: number;
  swimMs: number;
  breathHoldBaseSec: number;
  breathHoldFormula: string;
  effectiveGravityMassKg: number;
  effectivePressureAtm: number;
  effectivePressureKpa: number;
  ppO2Atm: number;
  windChillC: number;
  throwRangeMult: number;
  fallVelocity10mMs: number;
  isVacuumForEnergy: boolean;
  hypoxiaStatus: 'normal' | 'mild' | 'moderate' | 'severe' | 'vacuum';
  hypoxiaStaPenalty: number;
  envPenalties: string[];
}

export function calcMovementAndEnvironment(
  derived: STDerived,
  env: STEnvironmentInput
): STMovementSummary {
  const run = Math.max(0, derived.runningSpeedMs);
  const canMove = run > 0;
  const rawG = Math.max(0, Number(env.gravityG ?? 1));
  const gEff = Math.max(0.01, rawG);
  const str = Math.max(0, derived.effectiveAttrs.STR);
  const dex = Math.max(1, derived.effectiveAttrs.DEX);
  const sta = Math.max(1, derived.effectiveAttrs.STA);
  const wil = Math.max(1, derived.effectiveAttrs.WIL);

  // Resolve real atmospheric parameters (with legacy fallback)
  let baseAtm = env.pressureAtm !== undefined ? Math.max(0, Number(env.pressureAtm)) : 1.0;
  let o2Pct = env.o2Pct !== undefined ? Math.max(0, Math.min(100, Number(env.o2Pct))) : 21;
  let altM = env.altitudeM !== undefined ? Math.max(0, Number(env.altitudeM)) : 0;
  let hazard: STEnvHazard = env.hazard || 'none';
  if (env.pressureAtm === undefined && env.atmosphere) {
    if (env.atmosphere === 'high_altitude') altM = 4000;
    else if (env.atmosphere === 'thin') { baseAtm = 0.25; hazard = 'trace'; }
    else if (env.atmosphere === 'vacuum') { baseAtm = 0; o2Pct = 0; hazard = 'vacuum'; }
    else if (env.atmosphere === 'toxic') { hazard = 'toxic'; }
  }

  const altFactor = altM > 0 ? Math.exp(-altM / 8500) : 1;
  const effectivePressureAtm =
    hazard === 'vacuum' ? 0 : Math.round(baseAtm * altFactor * 1000) / 1000;
  const effectivePressureKpa = Math.round(effectivePressureAtm * 101.325 * 10) / 10;
  const ppO2Atm = Math.round(effectivePressureAtm * (o2Pct / 100) * 1000) / 1000;
  const isVacuumForEnergy = hazard === 'vacuum' || effectivePressureAtm < 0.05;

  // Wind chill effective temperature (when temp <= 10°C and wind >= 5 km/h)
  const windKph = Math.max(0, Number(env.windKph || 0));
  const tempC = Number.isFinite(Number(env.tempC)) ? Number(env.tempC) : 20;
  const windChillC =
    tempC <= 10 && windKph >= 5 && effectivePressureAtm >= 0.2
      ? Math.round((13.12 + 0.6215 * tempC - 11.37 * Math.pow(windKph, 0.16) + 0.3965 * tempC * Math.pow(windKph, 0.16)) * 10) / 10
      : tempC;

  // Gravity scales effective jump height/distance & throwing range inversely
  const gravJumpMult = rawG <= 0.01 ? 10 : Math.min(8, Math.max(0.15, 1 / gEff));
  const throwRangeMult = Math.round((rawG <= 0.01 ? 10 : Math.min(8, Math.max(0.2, 1 / gEff))) * 100) / 100;
  const gravRunMult = rawG > 1 ? Math.max(0.3, 1 / Math.sqrt(rawG)) : rawG < 0.15 ? 0.6 : 1;

  const effRun = canMove ? Math.max(1, Math.round(run * gravRunMult * 10) / 10) : 0;
  const walkMs = canMove ? Math.max(0.8, Math.round(Math.min(2.2, effRun * 0.28) * 10) / 10) : 0;
  const type1JogMs = canMove ? Math.max(1, Math.round(effRun * 0.45 * 10) / 10) : 0;
  const type2RunMs = canMove ? Math.max(1.5, Math.round(effRun * 0.75 * 10) / 10) : 0;
  const type3SprintMs = effRun;
  const crawlMs = canMove ? Math.max(0.4, Math.round(effRun * 0.15 * 10) / 10) : 0;
  const swimMs = canMove ? Math.max(0.4, Math.round(effRun * 0.25 * 10) / 10) : 0;

  const canJump = canMove && str > 0;
  const jumpHorizStandingM = canJump ? Math.round((str * 0.14 + 0.5) * gravJumpMult * 10) / 10 : 0;
  const jumpHorizRunningM = canJump ? Math.round((str * 0.22 + effRun * 0.35) * gravJumpMult * 10) / 10 : 0;
  const jumpVertM = canJump ? Math.round((str * 0.035 + dex * 0.015 + 0.15) * gravJumpMult * 100) / 100 : 0;
  const fallVelocity10mMs = Math.round(Math.sqrt(2 * 9.81 * rawG * 10) * 10) / 10;

  // Breath hold scales down in thin/low-ppO2 air
  const breathFactor = ppO2Atm >= 0.16 ? 1 : ppO2Atm >= 0.10 ? 0.65 : 0.35;
  const breathHoldBaseSec = Math.max(10, Math.round((sta + wil) * 4 * breathFactor));
  const effectiveGravityMassKg = Math.round(derived.carriedMassKg * rawG * 10) / 10;

  let hypoxiaStatus: STMovementSummary['hypoxiaStatus'] = 'normal';
  let hypoxiaStaPenalty = 0;
  if (isVacuumForEnergy) {
    hypoxiaStatus = 'vacuum';
    hypoxiaStaPenalty = 6;
  } else if (ppO2Atm < 0.08) {
    hypoxiaStatus = 'severe';
    hypoxiaStaPenalty = 6;
  } else if (ppO2Atm < 0.12) {
    hypoxiaStatus = 'moderate';
    hypoxiaStaPenalty = 4;
  } else if (ppO2Atm < 0.16 || altM >= 3000) {
    hypoxiaStatus = 'mild';
    hypoxiaStaPenalty = 2;
  }

  const envPenalties: string[] = [];
  if (windChillC <= -30) envPenalties.push(`Extreme Cold (Eff ${windChillC}°C): STA roll every 10 min or -1 Stamina & hypothermia risk (p. 87)`);
  else if (windChillC <= 0) envPenalties.push(`Freezing (Eff ${windChillC}°C): STA roll every 30 min without thermal gear; -2 fine DEX tasks`);
  else if (tempC >= 45) envPenalties.push(`Extreme Heat (${tempC}°C): STA roll every 10 min; double water consumption`);
  else if (tempC >= 32) envPenalties.push(`Hot (${tempC}°C): STA roll every 30 min during exertion`);

  if (rawG === 0) envPenalties.push(`Zero-G (0.00G): Free-fall movement; Zero-G skill required (-4 physical tasks without); carried mass 0 kg weight (inertia unchanged)`);
  else if (rawG < 0.2) envPenalties.push(`Micro/Lunar Gravity (${rawG}G): Low-G skill required (-4 physical tasks without); effective weight ${effectiveGravityMassKg} kg`);
  else if (rawG < 0.8) envPenalties.push(`Low Gravity (${rawG}G): Effective carried weight ${effectiveGravityMassKg} kg; jumps/throws ${gravJumpMult.toFixed(1)}×`);
  else if (rawG > 1.2) envPenalties.push(`High Gravity (${rawG}G): Effective carried weight ${effectiveGravityMassKg} kg; extra Stamina drain & reduced Run (${Math.round(gravRunMult * 100)}%)`);

  if (isVacuumForEnergy) {
    envPenalties.push(`Hard Vacuum (${effectivePressureAtm} atm / ${effectivePressureKpa} kPa): Pressure suit mandatory; unprotected exposure causes ebullism & unconsciousness in ~15s. 3G3 Energy weapons lose 40% less DV at range.`);
  } else if (hypoxiaStatus === 'severe') {
    envPenalties.push(`Severe Hypoxia (ppO₂ ${ppO2Atm} atm): Unbreathable — respirator mandatory; unconsciousness within ~30–60s (-6 STA).`);
  } else if (hypoxiaStatus === 'moderate') {
    envPenalties.push(`Moderate Hypoxia (ppO₂ ${ppO2Atm} atm, ${effectivePressureKpa} kPa): -4 effective STA, exertion intervals halved, respirator strongly advised.`);
  } else if (hypoxiaStatus === 'mild') {
    envPenalties.push(`Mild Hypoxia / High Altitude (${altM}m, ppO₂ ${ppO2Atm} atm): -2 effective STA, exertion interval halved.`);
  } else if (ppO2Atm > 0.5) {
    envPenalties.push(`Hyperoxic Atmosphere (ppO₂ ${ppO2Atm} atm): High fire hazard; prolonged exposure (>12h) risks O₂ toxicity.`);
  }

  if (effectivePressureAtm >= 3.0) {
    envPenalties.push(`High Pressure (${effectivePressureAtm} atm / ${effectivePressureKpa} kPa): Nitrogen narcosis risk & decompression required when ascending.`);
  }
  if (hazard === 'toxic') {
    envPenalties.push('Toxic Atmosphere: Sealed respirator/filter required; unsealed breath triggers CON/STA toxin check.');
  } else if (hazard === 'corrosive') {
    envPenalties.push('Corrosive Atmosphere: Sealed hazard suit required; exposed skin/gear suffers progressive acid/chemical damage.');
  } else if (hazard === 'trace') {
    envPenalties.push('Trace Atmosphere: Unbreathable without oxygen supply; sound barely carries.');
  }

  return {
    walkMs,
    type1JogMs,
    type2RunMs,
    type3SprintMs,
    crawlMs,
    jumpHorizStandingM,
    jumpHorizRunningM,
    jumpVertM,
    swimMs,
    breathHoldBaseSec,
    breathHoldFormula: `(${sta} STA + ${wil} WIL) × 4${breathFactor < 1 ? ` × ${breathFactor}` : ''} + 1d10 = ${breathHoldBaseSec}s + 1d10s`,
    effectiveGravityMassKg,
    effectivePressureAtm,
    effectivePressureKpa,
    ppO2Atm,
    windChillC,
    throwRangeMult,
    fallVelocity10mMs,
    isVacuumForEnergy,
    hypoxiaStatus,
    hypoxiaStaPenalty,
    envPenalties,
  };
}

export const ST_EXERTION_INTERVALS = [
  { effort: 'Walking / Light Patrol', speedRef: 'Walk', interval: 'Every 1 hour', note: 'Normal encumbrance' },
  { effort: 'Type I (Jog / Light Combat)', speedRef: 'Type I', interval: 'Every 10 minutes', note: 'Sustained jog or moderate labor' },
  { effort: 'Type II (Fast Run / Active Melee)', speedRef: 'Type II', interval: 'Every 2 minutes (12 turns)', note: 'Active HTH combat or hard run' },
  { effort: 'Type III (All-Out Sprint / Heavy Lift)', speedRef: 'Type III', interval: 'Every 15 seconds (3 turns)', note: 'Max sprint, grappling, or lifting >50% max lift' },
];

// ── 9. COMBAT INITIATIVE & MODIFIERS REFERENCE (pp. 42-56, 120) ─────────────

export type STCombatSector = 'front' | 'flank' | 'side' | 'rear';

export const ST_SECTOR_MODS: Record<STCombatSector, { label: string; mod: number }> = {
  front: { label: 'Front (0)', mod: 0 },
  flank: { label: 'Flank (-1)', mod: -1 },
  side: { label: 'Side (-3)', mod: -3 },
  rear: { label: 'Rear (-5)', mod: -5 },
};

export interface STWeaponInitInput {
  weaponName: string;
  weaponSkillName: string;
  skillLevel: number;
  weaponInit: number;
  isFirearm: boolean;
  physicalSpeedEff: number;
  charInitMod: number;
  holding: boolean; // +5
  nonCombat: boolean; // -3
  hipfire: boolean; // -3 (Unready / partially ready / quick-draw)
  lengthAdvantage: boolean; // +5 (>=30cm reach advantage)
  sector: STCombatSector;
  ruleset?: STDamageRuleset; // timelords: firearm min 10 (TL p. 44); spacetime: firearm min 12 (ST p. 47)
}

export interface STWeaponInitResult {
  rawAvg: number;
  firearmFloorApplied: boolean;
  firearmMinUsed: number;
  baseBeforeMods: number;
  totalMods: number;
  finalInit: number;
  breakdown: string;
}

/**
 * SpaceTime p. 42, 47 / TimeLords 2e p. 44 Per-Weapon Initiative:
 * base = floor((WeaponSkill + PhysicalSpeed) / 2); minimum 10 (TimeLords 2e) or 12 (SpaceTime 1988) for firearms BEFORE modifiers.
 * Then add WeaponInit + Holding(+5) + Non-Combat(-3) + Unready(-3) + LengthAdv(+5) + Sector(-1/-3/-5) + CharInitMod.
 */
export function calcWeaponInitiative(inp: STWeaponInitInput): STWeaponInitResult {
  const rawAvg = Math.floor((inp.skillLevel + inp.physicalSpeedEff) / 2);
  const firearmMinUsed = inp.ruleset === 'timelords' ? 10 : 12;
  const firearmFloorApplied = inp.isFirearm && rawAvg < firearmMinUsed;
  const baseBeforeMods = firearmFloorApplied ? firearmMinUsed : rawAvg;

  let mods = (inp.weaponInit || 0) + (inp.charInitMod || 0);
  const parts: string[] = [
    firearmFloorApplied
      ? `Base ${firearmMinUsed} (Firearm min; raw ⌊(${inp.skillLevel}+${inp.physicalSpeedEff})/2⌋=${rawAvg})`
      : `Base ${baseBeforeMods} (⌊(${inp.skillLevel}+${inp.physicalSpeedEff})/2⌋)`,
  ];
  if (inp.weaponInit) parts.push(`Wpn ${inp.weaponInit >= 0 ? '+' : ''}${inp.weaponInit}`);
  if (inp.charInitMod) parts.push(`Mod ${inp.charInitMod >= 0 ? '+' : ''}${inp.charInitMod}`);
  if (inp.holding) {
    mods += 5;
    parts.push('Holding +5');
  }
  if (inp.nonCombat) {
    mods -= 3;
    parts.push('Non-combat -3');
  }
  if (inp.hipfire) {
    mods -= 3;
    parts.push('Unready -3');
  }
  if (inp.lengthAdvantage) {
    mods += 5;
    parts.push('Length Adv +5');
  }
  const secMod = ST_SECTOR_MODS[inp.sector]?.mod ?? 0;
  if (secMod !== 0) {
    mods += secMod;
    parts.push(`${ST_SECTOR_MODS[inp.sector].label}`);
  }

  return {
    rawAvg,
    firearmFloorApplied,
    firearmMinUsed,
    baseBeforeMods,
    totalMods: mods,
    finalInit: baseBeforeMods + mods,
    breakdown: parts.join(' · '),
  };
}

export type STRecoilStance = '1h' | '2h' | '2h_as_1h' | 'bipod' | 'tripod';

/**
 * TimeLords 2e pp. 57, 136 / 3G3 p. 21 Consecutive Shot Recoil Penalty:
 * 1H: -round(DV / STR) · 2H grip: -round(DV / (STR × 1.5)) · 2H weapon 1-handed: -round(DV / max(1, STR - 6))
 * Bipod: -round(DV / (STR × 2)) · Tripod: -round(DV / (STR × 4)) · Energy/recoilless: 0.
 */
export function calcConsecutiveRecoilPenalty(
  dv: number,
  effStr: number,
  stance: STRecoilStance = '1h',
  isEnergy = false
): number {
  if (isEnergy || dv <= 0) return 0;
  const s = Math.max(1, Math.round(effStr));
  let denom = s;
  if (stance === '2h') denom = s * 1.5;
  else if (stance === '2h_as_1h') denom = Math.max(1, s - 6);
  else if (stance === 'bipod') denom = s * 2;
  else if (stance === 'tripod') denom = s * 4;
  return -Math.round(Math.max(0, dv) / Math.max(1, denom));
}

// ── OFFICIAL TIMELORDS 2e (pp. 55, 136) / SPACETIME / 3G3 (Aid Sheet 2) RANGE TABLES ──

export interface STRangeBandDef {
  label: string;
  minM: number;
  maxM: number;
}

export const ST_RANGE_BANDS: STRangeBandDef[] = [
  { label: '0m', minM: 0, maxM: 0 },
  { label: '1m', minM: 1, maxM: 1 },
  { label: '2–3', minM: 2, maxM: 3 },
  { label: '4–5', minM: 4, maxM: 5 },
  { label: '6–7', minM: 6, maxM: 7 },
  { label: '8–10', minM: 8, maxM: 10 },
  { label: '11–15', minM: 11, maxM: 15 },
  { label: '16–20', minM: 16, maxM: 20 },
  { label: '21–25', minM: 21, maxM: 25 },
  { label: '26–35', minM: 26, maxM: 35 },
  { label: '36–50', minM: 36, maxM: 50 },
  { label: '51–70', minM: 51, maxM: 70 },
  { label: '71–100', minM: 71, maxM: 100 },
  { label: '101–150', minM: 101, maxM: 150 },
  { label: '151–200', minM: 151, maxM: 200 },
  { label: '201–300', minM: 201, maxM: 300 },
  { label: '301–400', minM: 301, maxM: 400 },
  { label: '401–600', minM: 401, maxM: 600 },
  { label: '601–800', minM: 601, maxM: 800 },
  { label: '801–1K', minM: 801, maxM: 1000 },
  { label: '1–1.5K', minM: 1001, maxM: 1500 },
  { label: '1.5–2K', minM: 1501, maxM: 2000 },
  { label: '2–3K', minM: 2001, maxM: 3000 },
  { label: '3–4K', minM: 3001, maxM: 4000 },
  { label: '4–6K', minM: 4001, maxM: 6000 },
  { label: '6–8K', minM: 6001, maxM: 8000 },
  { label: '8–10K', minM: 8001, maxM: 10000 },
];

/**
 * Official Aiming Range Modifiers (TimeLords 2e pp. 55, 136 & 3G3 Design Aid Sheet 2).
 * 0m point-blank = +80 across ALL RCs; 1m = +30 (RC1) up to +55 (RC7–8).
 * Values are UMC modifiers applied directly to the character's ranged skill!
 */
export const ST_AIM_RC_TABLE: Record<number, (number | null)[]> = {
  1: [80, 30,  8,  4,  1,  0, -1, -3, -6, -13, -30, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
  2: [80, 35, 13,  8,  3,  2,  1,  0, -1,  -2,  -5,  -9, -17, -30, null, null, null, null, null, null, null, null, null, null, null, null, null],
  3: [80, 40, 18, 12,  6,  4,  2,  1,  0,   0,  -1,  -2,  -4,  -7, -12, -20, -30, null, null, null, null, null, null, null, null, null, null],
  4: [80, 45, 20, 16,  9,  6,  4,  2,  1,   1,   0,   0,  -1,  -2,  -4,  -6,  -9, -14, -20, -30, null, null, null, null, null, null, null],
  5: [80, 50, 26, 19, 13,  9,  6,  4,  3,   2,   1,   1,   0,  -1,  -1,  -2,  -3,  -5,  -8, -11, -16, -24, -34, -48, null, null, null],
  6: [80, 50, 30, 23, 16, 12,  9,  6,  4,   3,   2,   1,   1,   0,   0,  -1,  -1,  -2,  -3,  -5,  -7,  -9, -13, -18, -25, -34, -47],
  7: [80, 55, 33, 26, 19, 15, 11,  8,  6,   4,   3,   2,   1,   1,   0,   0,   0,  -1,  -1,  -2,  -3,  -4,  -6,  -8, -11, -15, -20],
  8: [80, 55, 36, 29, 21, 17, 13, 10,  9,   6,   4,   3,   2,   1,   1,   1,   0,   0,   0,  -1,  -1,  -2,  -2,  -3,  -5,  -7,  -9],
};

/**
 * Official Damage Range Modifiers (TimeLords 2e p. 136 & 3G3 Design Aid Sheet 2).
 * Values are UMC modifiers applied to base DV (0 = full damage, -10 = -50% DV, -20 = 0 DV / max range).
 */
export const ST_DMG_RC_TABLE: Record<number, (number | null)[]> = {
  1: [0, 0, -1, -2, -3, -5, -8, -11, -16, -20, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
  2: [0, 0,  0, -1, -1, -2, -3,  -5,  -7,  -9, -13, -17, -20, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
  3: [0, 0,  0,  0,  0, -1, -1,  -2,  -3,  -4,  -6,  -8, -11, -15, -19, -20, null, null, null, null, null, null, null, null, null, null, null],
  4: [0, 0,  0,  0,  0,  0,  0,  -1,  -1,  -2,  -2,  -4,  -5,  -8, -10, -14, -18, -20, null, null, null, null, null, null, null, null, null],
  5: [0, 0,  0,  0,  0,  0,  0,   0,   0,  -1,  -1,  -1,  -2,  -3,  -5,  -7,  -9, -13, -17, -20, null, null, null, null, null, null, null],
  6: [0, 0,  0,  0,  0,  0,  0,   0,   0,   0,   0,   0,  -1,  -1,  -2,  -3,  -4,  -6,  -8, -10, -14, -18, -20, null, null, null, null],
  7: [0, 0,  0,  0,  0,  0,  0,   0,   0,   0,   0,   0,   0,   0,  -1,  -1,  -2,  -3,  -4,  -5,  -7,  -9, -13, -17, -20, null, null],
  8: [0, 0,  0,  0,  0,  0,  0,   0,   0,   0,   0,   0,   0,   0,   0,   0,  -1,  -1,  -2,  -2,  -3,  -4,  -6,  -8, -12, -16, -20],
};

export function lookupRangeBandIndex(rangeMeters: number): number {
  const r = Math.max(0, Math.round(Number(rangeMeters) || 0));
  for (let i = 0; i < ST_RANGE_BANDS.length; i++) {
    if (r >= ST_RANGE_BANDS[i].minM && r <= ST_RANGE_BANDS[i].maxM) return i;
  }
  return ST_RANGE_BANDS.length - 1;
}

export function lookupRangeModifiers(
  aimRc: number,
  dmgRc: number,
  rangeMeters: number
): {
  bandLabel: string;
  aimMod: number | null;
  dmgMod: number | null;
  outOfAimRange: boolean;
  outOfDmgRange: boolean;
} {
  const aRc = Math.max(1, Math.min(8, Math.round(aimRc || 3)));
  const dRc = Math.max(1, Math.min(8, Math.round(dmgRc || aRc)));
  const idx = lookupRangeBandIndex(rangeMeters);
  const aimMod = ST_AIM_RC_TABLE[aRc]?.[idx] ?? null;
  const dmgMod = ST_DMG_RC_TABLE[dRc]?.[idx] ?? null;
  return {
    bandLabel: ST_RANGE_BANDS[idx].label,
    aimMod,
    dmgMod,
    outOfAimRange: aimMod === null,
    outOfDmgRange: dmgMod === null || dmgMod <= -20,
  };
}

export interface STRangedAttackInput {
  skillLevel: number;
  weaponIa: number;
  weaponDv: number;
  aimRc: number;
  dmgRc: number;
  rangeMeters: number;
  /** Energy weapon (+4 UMC / +20% to hit & reduced range dmg drop-off per 3G3 pp. 44, 52) */
  isEnergyWeapon?: boolean;
  /** In vacuum (energy weapons reduce range damage loss by 40% instead of 10%, 3G3 p. 44) */
  inVacuum?: boolean;
  /** Phases spent steadying: +5/phase up to +15 (+20 if 2H on 1H firearm) */
  steadyPhases?: number;
  twoHandsOn1H?: boolean;
  /** Phases spent bracing: +10/phase up to +20 (replaces steadying if higher) */
  bracePhases?: number;
  laserSight?: boolean; // +5 and negates hipfire
  scopePower?: number; // 1 = iron sights, 2/4/8x divides effective range for aiming when aimed >=1 phase
  hipfire?: boolean; // -15 (reduced by 3 per prior shot seen, min -5; negated by laser sight)
  priorShotsSeen?: number;
  visualCover?: boolean; // -5
  camouflage?: boolean; // -4
  firerMoveMeters?: number; // -4 per meter (doubled if dodging; halved if gyro)
  firerDodging?: boolean;
  gyroStabilized?: boolean; // halves firer movement penalty (3G3 p. 28)
  targetMoveMeters?: number; // -2 per meter (doubled if dodging)
  targetDodging?: boolean;
  firingArc?: 'I' | 'II_VI' | 'III_V' | 'IV'; // 0 / -2 / -4 / -8
  firingTwoWeapons?: boolean; // -15
  twoHandedFired1H?: boolean; // -15
  calledShot?: boolean; // -10
  consecutiveShotIndex?: number; // 1 = first shot (0 recoil), 2+ applies recoil*(n-1)
  recoilPerShot?: number; // negative number e.g. -2
  rofBurst?: number; // >=2 for autofire average hits
  extraMod?: number;
}

export interface STRangedAttackResult {
  effectiveAimRangeM: number;
  bandLabel: string;
  rangeAimMod: number | null;
  rangeDmgMod: number | null;
  totalSkillMod: number;
  finalTarget: number;
  impossibleShot: boolean;
  effectiveDv: number;
  avgAutofireHits: number | null;
  breakdown: { label: string; value: number }[];
}

export function calcRangedAttackResolution(inp: STRangedAttackInput): STRangedAttackResult {
  const scope = Math.max(1, Number(inp.scopePower) || 1);
  const aimedWithScope = scope > 1 && ((inp.steadyPhases || 0) > 0 || (inp.bracePhases || 0) > 0);
  const effectiveAimRangeM = aimedWithScope
    ? Math.max(1, Math.round(inp.rangeMeters / scope))
    : Math.max(0, Math.round(inp.rangeMeters));

  const aimLookup = lookupRangeModifiers(inp.aimRc, inp.dmgRc, effectiveAimRangeM);
  const dmgLookup = lookupRangeModifiers(inp.aimRc, inp.dmgRc, inp.rangeMeters);

  const breakdown: { label: string; value: number }[] = [];

  if (aimLookup.aimMod !== null) {
    breakdown.push({
      label: `Range ${aimLookup.bandLabel} (RC${inp.aimRc}${aimedWithScope ? `, ${scope}× scope` : ''})`,
      value: aimLookup.aimMod,
    });
  }
  if (inp.weaponIa) {
    breakdown.push({ label: 'Weapon IA', value: inp.weaponIa });
  }
  if (inp.isEnergyWeapon) {
    breakdown.push({ label: 'Energy Weapon (3G3 +20%)', value: 4 });
  }

  // Steadying (+5/phase, max +15; +20 with 2H on 1H) vs Bracing (+10/phase, max +20)
  const steadyMax = inp.twoHandsOn1H ? 20 : 15;
  const steadyBonus = Math.min(steadyMax, Math.max(0, Math.round(inp.steadyPhases || 0)) * 5);
  const braceBonus = Math.min(20, Math.max(0, Math.round(inp.bracePhases || 0)) * 10);
  if (braceBonus > 0 && braceBonus >= steadyBonus) {
    breakdown.push({ label: `Bracing (${inp.bracePhases} ph)`, value: braceBonus });
  } else if (steadyBonus > 0) {
    breakdown.push({
      label: `Steadying (${inp.steadyPhases} ph${inp.twoHandsOn1H ? ', 2H' : ''})`,
      value: steadyBonus,
    });
  } else if (inp.twoHandsOn1H) {
    breakdown.push({ label: '2 Hands on 1H Firearm', value: 5 });
  }

  if (inp.laserSight) {
    breakdown.push({ label: 'Laser Sight', value: 5 });
  }
  if (inp.hipfire && !inp.laserSight) {
    const hipPen = Math.min(-5, -15 + Math.max(0, Math.round(inp.priorShotsSeen || 0)) * 3);
    breakdown.push({ label: 'Hipfiring', value: hipPen });
  }
  if (inp.visualCover) breakdown.push({ label: 'Visual Cover', value: -5 });
  if (inp.camouflage) breakdown.push({ label: 'Camouflage', value: -4 });

  if ((inp.firerMoveMeters || 0) > 0) {
    let fMod = -Math.round(inp.firerMoveMeters || 0) * 4 * (inp.firerDodging ? 2 : 1);
    if (inp.gyroStabilized) fMod = Math.ceil(fMod / 2);
    breakdown.push({
      label: `Firer Move (${inp.firerMoveMeters}m${inp.firerDodging ? ' dodge' : ''}${inp.gyroStabilized ? ', gyro' : ''})`,
      value: fMod,
    });
  }
  if ((inp.targetMoveMeters || 0) > 0) {
    const tMod = -Math.round(inp.targetMoveMeters || 0) * 2 * (inp.targetDodging ? 2 : 1);
    breakdown.push({
      label: `Target Move (${inp.targetMoveMeters}m${inp.targetDodging ? ' dodge' : ''})`,
      value: tMod,
    });
  }

  const arcMap: Record<NonNullable<STRangedAttackInput['firingArc']>, number> = {
    I: 0,
    II_VI: -2,
    III_V: -4,
    IV: -8,
  };
  if (inp.firingArc && arcMap[inp.firingArc] !== 0) {
    breakdown.push({ label: `Firing Arc ${inp.firingArc.replace('_', '/')}`, value: arcMap[inp.firingArc] });
  }
  if (inp.firingTwoWeapons) breakdown.push({ label: 'Firing 2 Weapons', value: -15 });
  if (inp.twoHandedFired1H) breakdown.push({ label: '2H Weapon Fired 1H', value: -15 });
  if (inp.calledShot) breakdown.push({ label: 'Called Shot', value: -10 });

  const shotIdx = Math.max(1, Math.round(inp.consecutiveShotIndex || 1));
  if (shotIdx > 1 && inp.recoilPerShot && inp.recoilPerShot < 0) {
    const recTot = inp.recoilPerShot * (shotIdx - 1);
    breakdown.push({ label: `Consecutive Recoil (Shot #${shotIdx})`, value: recTot });
  }
  if (inp.extraMod) {
    breakdown.push({ label: 'Other Mod', value: Math.round(inp.extraMod) });
  }

  const totalSkillMod = breakdown.reduce((s, b) => s + b.value, 0);
  const umcRes = stCalcUmcTaskTarget(inp.skillLevel, totalSkillMod, false);
  const impossibleShot = aimLookup.outOfAimRange || umcRes.target <= 0;

  // Damage at range (3G3 pp. 44, 52: energy weapons lose 10% less DV at range, 40% less in vacuum)
  let effectiveDmgMod = dmgLookup.dmgMod;
  if (effectiveDmgMod !== null && effectiveDmgMod < 0 && inp.isEnergyWeapon) {
    const reductionFactor = inp.inVacuum ? 0.6 : 0.9;
    effectiveDmgMod = Math.round(effectiveDmgMod * reductionFactor);
  }
  let effectiveDv = 0;
  if (effectiveDmgMod !== null && effectiveDmgMod > -20) {
    effectiveDv = Math.max(1, stCalcUmcTaskTarget(inp.weaponDv, effectiveDmgMod, false).target);
  }

  // Autofire Average Hits (TL2e p. 57 / 3G3 p. 23): ROF * min(19, target) / 20
  let avgAutofireHits: number | null = null;
  if ((inp.rofBurst || 0) >= 2 && !impossibleShot) {
    const effChance = Math.min(19, Math.max(1, umcRes.target));
    avgAutofireHits = Math.round(((inp.rofBurst || 0) * effChance) / 20 * 10) / 10;
  }

  return {
    effectiveAimRangeM,
    bandLabel: aimLookup.bandLabel,
    rangeAimMod: aimLookup.aimMod,
    rangeDmgMod: effectiveDmgMod,
    totalSkillMod,
    finalTarget: impossibleShot ? 0 : umcRes.target,
    impossibleShot,
    effectiveDv,
    avgAutofireHits,
    breakdown,
  };
}

/** Compact summary rows derived directly from official ST_AIM_RC_TABLE (TL2e pp. 55, 136 / 3G3 Aid Sheet 2) */
export const ST_RANGE_CLASSES = [
  { rc: 'RC 1', zeroM: '+80', oneM: '+30', zeroMod: '8–10m', minus5: '16–25m', maxRange: '36–50m (-30)', note: 'Thrown / Holdout' },
  { rc: 'RC 2', zeroM: '+80', oneM: '+35', zeroMod: '16–20m', minus5: '36–50m', maxRange: '101–150m (-30)', note: 'Compact Pistol / Shotgun' },
  { rc: 'RC 3', zeroM: '+80', oneM: '+40', zeroMod: '21–35m', minus5: '101–150m', maxRange: '301–400m (-30)', note: 'Service Pistol / SMG' },
  { rc: 'RC 4', zeroM: '+80', oneM: '+45', zeroMod: '36–70m', minus5: '201–300m', maxRange: '801–1K (-30)', note: 'Carbine / Assault Rifle' },
  { rc: 'RC 5', zeroM: '+80', oneM: '+50', zeroMod: '71–100m', minus5: '401–600m', maxRange: '3–4K (-48)', note: 'Battle Rifle / LMG' },
  { rc: 'RC 6', zeroM: '+80', oneM: '+50', zeroMod: '101–200m', minus5: '801–1K', maxRange: '8–10K (-47)', note: 'Sniper / Heavy MG' },
  { rc: 'RC 7', zeroM: '+80', oneM: '+55', zeroMod: '151–400m', minus5: '2–3K', maxRange: '10K+ (-20)', note: 'Autocannon / Heavy Laser' },
  { rc: 'RC 8', zeroM: '+80', oneM: '+55', zeroMod: '301–800m', minus5: '4–6K', maxRange: '10K+ (-9)', note: 'Tank Cannon / Railgun' },
];

export const ST_COMBAT_MODIFIERS_REF = [
  { category: 'Ranged Aiming & Optics (TL2e pp. 55–58, 136 / 3G3)', items: [
    'Point-Blank (0m): +80 UMC across all RCs · 1m: +30 (RC1) to +55 (RC7–8)',
    'Steadying: +5/phase (max +15; +20 with 2H on 1H firearm) · Bracing: +10/phase (max +20)',
    'Laser Sight: +5 & negates hipfire · Energy Weapons (3G3): +4 (+20%) to hit, 0 recoil',
    'Hipfiring: -15 (reduces by +3/shot to min -5 if impact visible) · 2 Weapons / 2H-as-1H: -15',
  ]},
  { category: 'Movement, Cover, Recoil & Autofire (TL2e pp. 56–58 / 3G3)', items: [
    'Firer Moving: -4/m (×2 dodging; ÷2 with 3G3 Gyro) · Target Moving: -2/m (×2 dodging)',
    'Visual Cover: -5 · Camouflage: -4 · Firing Arc: I (0), II/VI (-2), III/V (-4), IV (-8)',
    'Consecutive Recoil: -round(DV / STR) [2H: STR×1.5 · Bipod: STR×2 · Tripod: STR×4 · 2H-as-1H: STR-6]',
    'Called Shot: -10 · Impossible Shots (target ≤ 0): Natural 1 adds +20 and recalculates',
  ]},
  { category: 'HTH Facing, Melee STR & Defense (TL2e pp. 44–46, 70 / 3G3)', items: [
    'Melee STR Mod: ±2 UMC (±10%) per STR above/below 10 · 1H/2H used 2H: +10 UMC (×1.5 DV)',
    'Attacking Target Sector: I (+0), II/VI (+4), III/V (+8), IV (+14)',
    'Target in Attacker Sector: I (+0), II/VI (-6), III/V (-12), IV (-18)',
    'Initiative Mods: Holding (+5), Length ≥30cm (+5), Non-Combat (-3), Unready (-3), Sector II/VI (-1), III/V (-3), IV (-5)',
  ]},
];

// ── 10. CYBERSPACE ENGINE (RENEGADE DREAMS pp. 27-43) ───────────────────────

export interface STCyberspaceCalc {
  baseInt: number;
  implantBonus: number;
  deckBonus: number;
  effectiveCyberInt: number;
  cyberIntApt: number;
  unencumberedLoad: number; // 0.20 * (Eff INT)^2
  maxLoad: number; // (Eff INT)^2
  activeLoad: number; // sum(effLevel^2) of active items
  loadPct: number;
  overUnencumberedSteps: number; // 10%(u) steps over 20%
  mentalSpeedBase: number;
  mentalSpeedPenalty: number;
  mentalSpeedEff: number;
  mentalPhases: number[];
  mentalOffPhaseMod: number;
  disconnected: boolean; // > 100%
  severeOverload: boolean; // 90-100% -> -80% Mental Speed
  activeCount: number;
  simultaneousCap: number; // <= INT Apt without -2
  simultaneousOverBy: number;
  simultaneousPenalty: number;
}

/**
 * Renegade Dreams pp. 27-43 Cyberspace Calculation:
 * - Brain Implant: +2 INT
 * - Cyberdeck: Deck INT adds to Character INT when jacked in
 * - Unencumbered Load = 0.20 * (Eff INT)^2
 * - Max Load = (Eff INT)^2 (100%)
 * - Active Load = sum(active level^2)
 * - Load Penalty:
 *     > 100%: FORCED DISCONNECT
 *     90%..100%: -80% Mental Speed
 *     20%..89.9%: -2 Mental Speed per 10%(u) over 20%
 * - Simultaneous active items > Cyber INT Apt: -2 per extra active item
 */
export function calcCyberspaceState(
  baseEffInt: number,
  cyb: STCyberspaceState
): STCyberspaceCalc {
  const implantBonus = cyb.hasBrainImplant ? 2 : 0;
  const deckBonus = cyb.jackedIn ? Math.max(0, Math.round(Number(cyb.deckInt) || 0)) : 0;
  const effectiveCyberInt = Math.max(1, Math.round(baseEffInt) + implantBonus + deckBonus);
  const cyberIntApt = stAptitude(effectiveCyberInt);

  const maxLoad = effectiveCyberInt * effectiveCyberInt;
  const unencumberedLoad = Math.round(0.2 * maxLoad * 10) / 10;

  const activeItems = (cyb.programs || []).filter((p) => p.active);
  const activeLoad = activeItems.reduce((sum, p) => {
    const baseLvl = Math.max(0, Math.round(Number(p.level) || 0));
    return sum + baseLvl * baseLvl;
  }, 0);

  const loadPct = maxLoad > 0 ? Math.round((activeLoad / maxLoad) * 1000) / 10 : 0;
  const disconnected = loadPct > 100;
  const severeOverload = !disconnected && loadPct >= 90;

  const mentalSpeedBase = effectiveCyberInt;
  let overUnencumberedSteps = 0;
  let mentalSpeedPenalty = 0;
  let mentalSpeedEff = mentalSpeedBase;

  if (disconnected) {
    mentalSpeedEff = 0;
    mentalSpeedPenalty = mentalSpeedBase;
    overUnencumberedSteps = 9;
  } else if (severeOverload) {
    mentalSpeedEff = Math.max(1, Math.round(mentalSpeedBase * 0.2));
    mentalSpeedPenalty = mentalSpeedBase - mentalSpeedEff;
    overUnencumberedSteps = 8;
  } else if (activeLoad > unencumberedLoad) {
    overUnencumberedSteps = Math.ceil((loadPct - 20) / 10);
    mentalSpeedPenalty = overUnencumberedSteps * 2;
    mentalSpeedEff = Math.max(1, mentalSpeedBase - mentalSpeedPenalty);
  }

  // Renegade Dreams p. 34: No Speed chart in cyberspace — full effectiveness on all 10 phases when jacked in
  const actions = stActionsForSpeed(Math.max(1, mentalSpeedEff));
  const mentalPhases = disconnected
    ? []
    : cyb.jackedIn
      ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
      : actions.phases;
  const mentalOffPhaseMod = disconnected ? -10 : cyb.jackedIn ? 0 : actions.offPhaseMod;

  const activeCount = activeItems.length;
  const simultaneousCap = cyberIntApt;
  const simultaneousOverBy = Math.max(0, activeCount - simultaneousCap);
  const simultaneousPenalty = simultaneousOverBy * -2;

  return {
    baseInt: baseEffInt,
    implantBonus,
    deckBonus,
    effectiveCyberInt,
    cyberIntApt,
    unencumberedLoad,
    maxLoad,
    activeLoad,
    loadPct,
    overUnencumberedSteps,
    mentalSpeedBase,
    mentalSpeedPenalty,
    mentalSpeedEff,
    mentalPhases,
    mentalOffPhaseMod,
    disconnected,
    severeOverload,
    activeCount,
    simultaneousCap,
    simultaneousOverBy,
    simultaneousPenalty,
  };
}

// ── 11. CHARACTER IMPROVEMENT / XP HELPER (SpaceTime p. 99) ─────────────────

export function calcAttrNextLevelCost(currentBase: number): number {
  const cur = Math.max(0, Math.round(currentBase));
  return Math.max(1, stAttrCost(cur + 1) - stAttrCost(cur));
}

export function calcSkillNextLevelCost(
  ch: SpaceTimeCharacter,
  skill: STSkill
): number {
  const basePlusAdj = {} as Record<STAttrKey, number>;
  for (const k of Object.keys(ch.attrs) as STAttrKey[]) {
    basePlusAdj[k] = Math.max(0, Math.round((ch.attrs[k]?.base || 0) + (ch.attrs[k]?.adj || 0)));
  }
  const parent = skill.isSpecific && skill.parentSkillId
    ? ch.skills.find((s) => s.id === skill.parentSkillId) || null
    : null;
  const now = calcSpaceTimeSkillCost(
    { ...skill, bank: 0 },
    basePlusAdj,
    ch.skillCostMode,
    ch.useOptionalDiff,
    parent,
    Boolean(ch.illiterate)
  ).spCost;
  const next = calcSpaceTimeSkillCost(
    { ...skill, level: skill.level + 1, bank: 0 },
    basePlusAdj,
    ch.skillCostMode,
    ch.useOptionalDiff,
    parent,
    Boolean(ch.illiterate)
  ).spCost;
  return Math.max(1, next - now);
}

export interface STImprovementRollResult {
  roll1d20: number;
  currentLevel: number;
  succeeded: boolean;
  diceCount: 1 | 2 | 3;
  diceRolls: number[];
  pointsGained: number;
  note: string;
}

/**
 * SpaceTime p. 99 Improvement Check:
 * Roll 1d20. Succeeds if roll > current level OR natural 20.
 * Gain 1d3 (minor/routine), 2d3 (significant/combat), or 3d3 (intensive/training) bank points.
 */
export function rollImprovementCheck(
  currentLevel: number,
  diceCount: 1 | 2 | 3
): STImprovementRollResult {
  const roll1d20 = Math.floor(Math.random() * 20) + 1;
  const succeeded = roll1d20 === 20 || roll1d20 > currentLevel;
  const diceRolls: number[] = [];
  let pointsGained = 0;
  if (succeeded) {
    for (let i = 0; i < diceCount; i++) {
      const d = Math.floor(Math.random() * 3) + 1;
      diceRolls.push(d);
      pointsGained += d;
    }
  }
  return {
    roll1d20,
    currentLevel,
    succeeded,
    diceCount,
    diceRolls,
    pointsGained,
    note: succeeded
      ? `Rolled ${roll1d20} (${roll1d20 === 20 ? 'Natural 20!' : `> ${currentLevel}`}) → +${pointsGained} Bank pts (${diceCount}d3: [${diceRolls.join(', ')}])`
      : `Rolled ${roll1d20} (needed > ${currentLevel} or 20) → No improvement this session.`,
  };
}

// ── 12. COMBAT PHASE STEPPING, GLOBAL TIME, UNARMED MANEUVERS, HAZARDS & CHECKPOINTS ─

/** Parse a SpaceTime EF countdown string like "45 sec", "3 min", "2 hrs" into seconds (null if stabilized/unparseable) */
function parseCountdownToSeconds(text?: string): number | null {
  if (!text) return null;
  const s = text.toLowerCase().trim();
  if (s.includes('stab') || s.includes('ok')) return null;
  const m = /(\d+(?:\.\d+)?)\s*(ph|phase|turn|sec|s|min|m|hr|hour|h|day|d)\b/.exec(s);
  if (!m) return null;
  const val = parseFloat(m[1]);
  const u = m[2];
  if (u === 'ph' || u === 'phase') return val * 0.5;
  if (u === 'turn') return val * 5;
  if (u === 'sec' || u === 's') return val;
  if (u === 'min' || u === 'm') return val * 60;
  if (u === 'hr' || u === 'hour' || u === 'h') return val * 3600;
  if (u === 'day' || u === 'd') return val * 86400;
  return null;
}

function formatSecondsCompact(sec: number): string {
  if (sec <= 0) return 'EXPIRED (0s — FATAL!)';
  if (sec < 60) return `${Math.round(sec * 10) / 10} sec`;
  if (sec < 3600) return `${Math.round((sec / 60) * 10) / 10} min`;
  if (sec < 86400) return `${Math.round((sec / 3600) * 10) / 10} hr`;
  return `${Math.round((sec / 86400) * 10) / 10} day`;
}

/**
 * Advance Combat Phase (1 phase = 0.5 sec; 10 phases = 1 turn = 5 sec).
 * Auto-ticks Eventually Fatal countdowns, clears Daze after 1 full turn, and resets per-turn counters on turn rollover.
 */
export function advanceSpaceTimeCombatPhase(
  prev: SpaceTimeCharacter,
  deltaPhases: number
): { next: SpaceTimeCharacter; turnedOver: boolean; alerts: string[] } {
  const cur: STCombatTrackerState = prev.combatTracker || DEFAULT_ST_COMBAT_TRACKER;
  const totalPhaseIndex = (cur.turn - 1) * 10 + (cur.phase - 1) + Math.max(1, Math.round(deltaPhases));
  const nextTurn = Math.floor(totalPhaseIndex / 10) + 1;
  const nextPhase = (totalPhaseIndex % 10) + 1;
  const turnedOver = nextTurn > cur.turn;
  const elapsedSec = Math.max(1, Math.round(deltaPhases)) * 0.5;
  const alerts: string[] = [];

  const nextConds: STActiveCondition[] = [];
  for (const c of prev.activeConditions || []) {
    if (c.kind === 'daze' && turnedOver) {
      alerts.push(`Daze expired (${c.label}).`);
      continue;
    }
    if (c.kind === 'eventually_fatal' && !c.efStabilized && c.efCountdown) {
      const rem = parseCountdownToSeconds(c.efCountdown);
      if (rem !== null) {
        const nextRem = Math.max(0, rem - elapsedSec);
        const formatted = formatSecondsCompact(nextRem);
        if (nextRem <= 0) {
          alerts.push(`CRITICAL: ${c.label} countdown reached 0!`);
        }
        nextConds.push({ ...c, efCountdown: formatted });
        continue;
      }
    }
    nextConds.push(c);
  }

  const curClock: STTimeClockState = prev.timeClock || {
    ...DEFAULT_ST_TIME_CLOCK,
    timeline: [],
    snapshots: [],
  };
  const nextElapsedMin = Math.round(((curClock.elapsedMin || 0) + elapsedSec / 60) * 10000) / 10000;

  return {
    next: {
      ...prev,
      activeConditions: nextConds,
      combatTracker: {
        ...cur,
        turn: nextTurn,
        phase: nextPhase,
        spentPhases: turnedOver ? [] : cur.spentPhases,
        heldPhases: turnedOver ? [] : cur.heldPhases,
        consecutiveShots: turnedOver ? 1 : cur.consecutiveShots,
      },
      timeClock: {
        ...curClock,
        elapsedMin: nextElapsedMin,
      },
    },
    turnedOver,
    alerts,
  };
}

function makeEmptyBrokenCarry(): Record<STImpairLocKey, number> {
  return { head: 0, rArm: 0, lArm: 0, torso: 0, rLeg: 0, lLeg: 0, all: 0 };
}

function captureTimeSnapshot(prev: SpaceTimeCharacter, label: string): STTimeSnapshot {
  const curClock: STTimeClockState = prev.timeClock || {
    ...DEFAULT_ST_TIME_CLOCK,
    timeline: [],
    snapshots: [],
  };
  return {
    elapsedMin: Number(curClock.elapsedMin) || 0,
    label,
    staminaLoss: prev.staminaLoss || 0,
    drugImpairment: prev.drugImpairment || 0,
    powerBurned: prev.powerBurned || 0,
    lethalImpairments: cloneImpairMatrix(prev.lethalImpairments),
    bruiseImpairments: cloneImpairMatrix(prev.bruiseImpairments),
    brokenLocations: {
      ...(prev.brokenLocations || {
        head: false,
        rArm: false,
        lArm: false,
        torso: false,
        rLeg: false,
        lLeg: false,
        all: false,
      }),
    },
    activeConditions: (prev.activeConditions || []).map((c) => ({ ...c })),
    survival: { ...(prev.survival || DEFAULT_ST_SURVIVAL) },
    staminaCarryMin: Number(curClock.staminaCarryMin) || 0,
    bruiseCarryHr: Number(curClock.bruiseCarryHr) || 0,
    lethalCarryDay: Number(curClock.lethalCarryDay) || 0,
    drugCarryHr: Number(curClock.drugCarryHr) || 0,
    powerCarryHr: Number(curClock.powerCarryHr) || 0,
    brokenCarryDay: { ...(curClock.brokenCarryDay || makeEmptyBrokenCarry()) },
  };
}

function formatStepDuration(mins: number): string {
  if (mins < 1) return `${Math.round(mins * 60)}s`;
  if (mins < 60) return `${Math.round(mins * 10) / 10}m`;
  if (mins < 1440) return `${Math.round((mins / 60) * 10) / 10}h`;
  return `${Math.round((mins / 1440) * 10) / 10}d`;
}

/**
 * Unified Global Time Advance: compounds elapsed time & fractional recovery carries across small steps,
 * snapshots prior state for undo/reverse, logs a timeline event, and ONLY ticks survival clocks when
 * `opts.advanceSurvival === true`.
 */
export function advanceSpaceTimeGlobalTime(
  prev: SpaceTimeCharacter,
  derived: STDerived,
  minutes: number,
  recoveryOpts?: Partial<STRecoveryInput>,
  opts?: { advanceSurvival?: boolean; restingSleep?: boolean; label?: string }
): { next: SpaceTimeCharacter; summary: string } {
  const mins = Math.max(0.05, Number(minutes) || 0);
  const hours = mins / 60;
  const days = mins / 1440;
  const stepLabel = opts?.label || `+${formatStepDuration(mins)}`;

  const curClock: STTimeClockState = prev.timeClock || {
    ...DEFAULT_ST_TIME_CLOCK,
    timeline: [],
    snapshots: [],
  };
  const snap = captureTimeSnapshot(prev, stepLabel);
  const nextElapsedMin = Math.round(((Number(curClock.elapsedMin) || 0) + mins) * 10000) / 10000;

  const rec = calcRecoveryRates({
    baseCon: derived.effectiveAttrs.CON,
    careCondition: recoveryOpts?.careCondition || 'average',
    trainedCareSkill: recoveryOpts?.trainedCareSkill ?? 10,
    techLevel: recoveryOpts?.techLevel ?? 12,
    activity: recoveryOpts?.activity || 'resting',
  });

  const nextLethal = cloneImpairMatrix(prev.lethalImpairments);
  const nextBruise = cloneImpairMatrix(prev.bruiseImpairments);
  const nextBroken = {
    ...(prev.brokenLocations || {
      head: false,
      rArm: false,
      lArm: false,
      torso: false,
      rLeg: false,
      lLeg: false,
      all: false,
    }),
  };

  // Compound fractional recovery carries so 24× "+1 hr" matches "+1 day"
  const EPS = 1e-6;
  const staInterval = Math.max(1, rec.staminaMinutesPerPoint);
  const totalStaMin = (Number(curClock.staminaCarryMin) || 0) + mins;
  const staminaHealed = Math.floor((totalStaMin + EPS) / staInterval);
  const nextStaCarry = Math.max(0, totalStaMin - staminaHealed * staInterval);

  const bruiseInterval = Math.max(0.1, rec.bruiseHoursPerPoint);
  const totalBruiseHr = (Number(curClock.bruiseCarryHr) || 0) + hours;
  const bruisePts = Math.floor((totalBruiseHr + EPS) / bruiseInterval);
  const nextBruiseCarry = Math.max(0, totalBruiseHr - bruisePts * bruiseInterval);

  const lethalInterval = Math.max(0.1, rec.lethalDaysPerPoint);
  const totalLethalDay = (Number(curClock.lethalCarryDay) || 0) + days;
  const lethalPts = Math.floor((totalLethalDay + EPS) / lethalInterval);
  const nextLethalCarry = Math.max(0, totalLethalDay - lethalPts * lethalInterval);

  const totalDrugHr = (Number(curClock.drugCarryHr) || 0) + hours;
  const drugWholeHrs = Math.floor(totalDrugHr + EPS);
  const nextDrugCarry = Math.max(0, totalDrugHr - drugWholeHrs);
  const drugHealed =
    drugWholeHrs > 0 && (prev.drugImpairment || 0) > 0
      ? Math.max(1, Math.ceil((prev.drugImpairment || 0) * 0.1 * drugWholeHrs))
      : 0;

  // Power recovery: TL2e = 1 pt per (burned * 0.5) hours; ST = 1 pt per hour
  const curBurned = Math.max(0, Math.round(prev.powerBurned || 0));
  const totalPowerHr = curBurned > 0 ? (Number(curClock.powerCarryHr) || 0) + hours : 0;
  let powerRecovered = 0;
  let nextPowerCarry = 0;
  if (curBurned > 0) {
    const hrsPerPt = prev.skillCostMode === 'timelords_2e' ? Math.max(0.5, curBurned * 0.5) : 1;
    powerRecovered = Math.min(curBurned, Math.floor((totalPowerHr + EPS) / hrsPerPt));
    nextPowerCarry =
      powerRecovered >= curBurned ? 0 : Math.max(0, totalPowerHr - powerRecovered * hrsPerPt);
  }

  const nextBrokenCarry: Record<STImpairLocKey, number> = {
    ...makeEmptyBrokenCarry(),
    ...(curClock.brokenCarryDay || {}),
  };

  let actualBruiseHealed = 0;
  let actualLethalHealed = 0;
  const unbrokeLocs: string[] = [];

  for (const loc of ST_IMPAIR_LOCS) {
    if (bruisePts > 0) {
      for (const st of ST_IMPAIR_STATS) {
        if (nextBruise[loc.key][st] < 0) {
          const before = nextBruise[loc.key][st];
          nextBruise[loc.key][st] = Math.min(0, before + bruisePts);
          actualBruiseHealed = Math.max(actualBruiseHealed, nextBruise[loc.key][st] - before);
        }
      }
    }
    let effLethal = lethalPts;
    if (nextBroken[loc.key]) {
      const bankedBroken = (nextBrokenCarry[loc.key] || 0) + days;
      if (bankedBroken + EPS >= rec.brokenFirstPointDays) {
        nextBroken[loc.key] = false;
        nextBrokenCarry[loc.key] = 0;
        unbrokeLocs.push(loc.label);
        effLethal =
          1 + Math.floor(Math.max(0, bankedBroken - rec.brokenFirstPointDays + EPS) / lethalInterval);
      } else {
        nextBrokenCarry[loc.key] = bankedBroken;
        effLethal = 0;
      }
    } else {
      nextBrokenCarry[loc.key] = 0;
    }
    if (effLethal > 0) {
      for (const st of ST_IMPAIR_STATS) {
        if (nextLethal[loc.key][st] < 0) {
          const before = nextLethal[loc.key][st];
          nextLethal[loc.key][st] = Math.min(0, before + effLethal);
          actualLethalHealed = Math.max(actualLethalHealed, nextLethal[loc.key][st] - before);
        }
      }
    }
  }

  // Strictly opt-in survival clocks: never tick hunger/thirst/sleep unless explicitly checked
  const curSurv: STSurvivalState = prev.survival || DEFAULT_ST_SURVIVAL;
  let nextSurv = curSurv;
  if (opts?.advanceSurvival === true) {
    nextSurv = {
      ...curSurv,
      sleepHoursAwake: opts.restingSleep
        ? 0
        : Math.round((curSurv.sleepHoursAwake + hours) * 10) / 10,
      hungerHours: Math.round((curSurv.hungerHours + hours) * 10) / 10,
      thirstHours: Math.round((curSurv.thirstHours + hours) * 10) / 10,
    };
  } else if (opts?.restingSleep && curSurv.sleepHoursAwake > 0) {
    nextSurv = {
      ...curSurv,
      sleepHoursAwake: 0,
    };
  }

  // Tick unstabilized EF timers by minutes * 60 seconds
  const elapsedSec = mins * 60;
  const nextConds = (prev.activeConditions || []).map((c) => {
    if (c.kind === 'eventually_fatal' && !c.efStabilized && c.efCountdown) {
      const rem = parseCountdownToSeconds(c.efCountdown);
      if (rem !== null) {
        return { ...c, efCountdown: formatSecondsCompact(Math.max(0, rem - elapsedSec)) };
      }
    }
    return c;
  });

  const parts: string[] = [];
  if (staminaHealed > 0 && prev.staminaLoss > 0) parts.push(`-${Math.min(prev.staminaLoss, staminaHealed)} STA loss`);
  if (actualBruiseHealed > 0) parts.push(`+${actualBruiseHealed} Bruise heal`);
  if (actualLethalHealed > 0) parts.push(`+${actualLethalHealed} Lethal heal`);
  if (unbrokeLocs.length > 0) parts.push(`Unbroke ${unbrokeLocs.join(', ')}`);
  if (powerRecovered > 0) parts.push(`+${powerRecovered} POW recovered`);
  if (drugHealed > 0) parts.push(`-${Math.min(prev.drugImpairment, drugHealed)} Drug`);
  if (opts?.advanceSurvival === true) parts.push('survival ticked');

  const summary =
    parts.length > 0
      ? `${stepLabel} → ${parts.join(' · ')}`
      : `${stepLabel} (${formatSTElapsedTime(nextElapsedMin)}) — banked toward next healing threshold.`;

  const tlEvent: STTimelineEvent = {
    id: makeStId('tl'),
    atMin: nextElapsedMin,
    kind: parts.some((p) => !p.includes('survival')) ? 'heal' : 'time',
    label: `Time ${stepLabel}${opts?.restingSleep ? ' (Sleep)' : ''}`,
    detail: parts.length > 0 ? parts.join(' · ') : 'No recovery threshold reached yet (progress banked)',
  };

  // Avoid leaking carry when nothing is injured? Keep carries running so compounding always works seamlessly
  return {
    next: {
      ...prev,
      staminaLoss: Math.max(0, (prev.staminaLoss || 0) - staminaHealed),
      drugImpairment: Math.max(0, (prev.drugImpairment || 0) - drugHealed),
      powerBurned: Math.max(0, curBurned - powerRecovered),
      lethalImpairments: nextLethal,
      bruiseImpairments: nextBruise,
      impairments: sumImpairMatrices(nextLethal, nextBruise),
      brokenLocations: nextBroken,
      activeConditions: nextConds,
      survival: nextSurv,
      timeClock: {
        elapsedMin: nextElapsedMin,
        staminaCarryMin: nextStaCarry,
        bruiseCarryHr: nextBruiseCarry,
        lethalCarryDay: nextLethalCarry,
        drugCarryHr: nextDrugCarry,
        powerCarryHr: nextPowerCarry,
        brokenCarryDay: nextBrokenCarry,
        timeline: [...(curClock.timeline || []), tlEvent].slice(-120),
        snapshots: (() => {
          const next = [...(curClock.snapshots || []), snap];
          return next.length > 20 ? [next[0], ...next.slice(-19)] : next;
        })(),
      },
    },
    summary,
  };
}

/** Tick only the elapsed clock & EF timers (no healing/survival) — useful for tracking combat/scene minutes */
export function tickSpaceTimeTimerOnly(
  prev: SpaceTimeCharacter,
  minutes: number,
  label?: string
): SpaceTimeCharacter {
  const mins = Math.max(0.05, Number(minutes) || 0);
  const curClock: STTimeClockState = prev.timeClock || {
    ...DEFAULT_ST_TIME_CLOCK,
    timeline: [],
    snapshots: [],
  };
  const stepLabel = label || `+${formatStepDuration(mins)} (Clock)`;
  const snap = captureTimeSnapshot(prev, stepLabel);
  const nextElapsedMin = Math.round(((Number(curClock.elapsedMin) || 0) + mins) * 10000) / 10000;
  const elapsedSec = mins * 60;
  const nextConds = (prev.activeConditions || []).map((c) => {
    if (c.kind === 'eventually_fatal' && !c.efStabilized && c.efCountdown) {
      const rem = parseCountdownToSeconds(c.efCountdown);
      if (rem !== null) {
        return { ...c, efCountdown: formatSecondsCompact(Math.max(0, rem - elapsedSec)) };
      }
    }
    return c;
  });
  const tlEvent: STTimelineEvent = {
    id: makeStId('tl'),
    atMin: nextElapsedMin,
    kind: 'time',
    label: stepLabel,
    detail: 'Timer ticked (no healing or survival applied)',
  };
  return {
    ...prev,
    activeConditions: nextConds,
    timeClock: {
      ...curClock,
      elapsedMin: nextElapsedMin,
      timeline: [...(curClock.timeline || []), tlEvent].slice(-120),
      snapshots: (() => {
        const next = [...(curClock.snapshots || []), snap];
        return next.length > 20 ? [next[0], ...next.slice(-19)] : next;
      })(),
    },
  };
}

/** Reset the elapsed clock & carries to 0 WITHOUT reversing any injuries, healing, or conditions */
export function resetSpaceTimeTimerKeepDamage(prev: SpaceTimeCharacter): SpaceTimeCharacter {
  const curClock: STTimeClockState = prev.timeClock || {
    ...DEFAULT_ST_TIME_CLOCK,
    timeline: [],
    snapshots: [],
  };
  const prevElapsed = formatSTElapsedTime(curClock.elapsedMin || 0);
  const tlEvent: STTimelineEvent = {
    id: makeStId('tl'),
    atMin: 0,
    kind: 'reset',
    label: `Timer reset to T+0m (from ${prevElapsed})`,
    detail: 'Kept all current injuries, healing, and conditions',
  };
  return {
    ...prev,
    timeClock: {
      elapsedMin: 0,
      staminaCarryMin: 0,
      bruiseCarryHr: 0,
      lethalCarryDay: 0,
      drugCarryHr: 0,
      powerCarryHr: 0,
      brokenCarryDay: makeEmptyBrokenCarry(),
      timeline: [...(curClock.timeline || []), tlEvent].slice(-120),
      snapshots: [],
    },
  };
}

/** Undo/Reverse time back to a saved snapshot (default: most recent step; pass 0 to rewind to earliest) */
export function undoSpaceTimeTimeStep(
  prev: SpaceTimeCharacter,
  snapshotIndex?: number
): { next: SpaceTimeCharacter; restoredLabel: string | null } {
  const curClock: STTimeClockState = prev.timeClock || {
    ...DEFAULT_ST_TIME_CLOCK,
    timeline: [],
    snapshots: [],
  };
  const snaps = curClock.snapshots || [];
  if (snaps.length === 0) return { next: prev, restoredLabel: null };
  const idx =
    snapshotIndex === undefined
      ? snaps.length - 1
      : Math.max(0, Math.min(snaps.length - 1, snapshotIndex));
  const target = snaps[idx];
  const remainingSnaps = snaps.slice(0, idx);
  const prunedTimeline = (curClock.timeline || []).filter((e) => e.atMin <= target.elapsedMin);
  const nextLethal = cloneImpairMatrix(target.lethalImpairments);
  const nextBruise = cloneImpairMatrix(target.bruiseImpairments);
  return {
    next: {
      ...prev,
      staminaLoss: target.staminaLoss,
      drugImpairment: target.drugImpairment,
      powerBurned: target.powerBurned,
      lethalImpairments: nextLethal,
      bruiseImpairments: nextBruise,
      impairments: sumImpairMatrices(nextLethal, nextBruise),
      brokenLocations: { ...target.brokenLocations },
      activeConditions: target.activeConditions.map((c) => ({ ...c })),
      survival: { ...target.survival },
      timeClock: {
        elapsedMin: target.elapsedMin,
        staminaCarryMin: target.staminaCarryMin,
        bruiseCarryHr: target.bruiseCarryHr,
        lethalCarryDay: target.lethalCarryDay,
        drugCarryHr: target.drugCarryHr,
        powerCarryHr: target.powerCarryHr,
        brokenCarryDay: { ...(target.brokenCarryDay || makeEmptyBrokenCarry()) },
        timeline: prunedTimeline,
        snapshots: remainingSnaps,
      },
    },
    restoredLabel: `${formatSTElapsedTime(target.elapsedMin)} (undid ${target.label})`,
  };
}

export type STUnarmedManeuverId =
  | 'punch'
  | 'kick'
  | 'grapple'
  | 'throw'
  | 'hold_pin'
  | 'choke'
  | 'disarm';

export interface STUnarmedManeuverResult {
  id: STUnarmedManeuverId;
  label: string;
  skillUsed: string;
  skillLevel: number;
  umcMod: number;
  targetNumber: number;
  dv: number;
  dmgClass: STDamageClass;
  effectText: string;
}

export function calcUnarmedManeuver(
  ch: SpaceTimeCharacter,
  derived: STDerived,
  maneuver: STUnarmedManeuverId,
  targetStr = 10
): STUnarmedManeuverResult {
  const unarmedSkills = (ch.skills || [])
    .filter((s) => !s.isSpecific && s.level > 0 && isSTUnarmedSkill(s))
    .sort((a, b) => b.level - a.level);

  const findPreferred = (rx: RegExp) => unarmedSkills.find((s) => rx.test(`${s.name} ${s.abbr || ''}`));
  const bestStrike =
    findPreferred(/martial|mrts|box|boxg|brawl|brwl/i) || unarmedSkills[0] || null;
  const bestGrapple =
    findPreferred(/wrestl|wrts|martial|mrts|brawl|brwl/i) || unarmedSkills[0] || null;

  const isGrappleMove = maneuver === 'grapple' || maneuver === 'throw' || maneuver === 'hold_pin' || maneuver === 'choke';
  const picked = isGrappleMove ? bestGrapple : bestStrike;
  const rawSkill = picked
    ? stApplyLiveSkillPenalties(picked.level, ch.staminaLoss || 0, derived.totalSkillUmcMod)
    : stApplyLiveSkillPenalties(
        Math.floor((derived.healthyAttrs.STR + derived.healthyAttrs.DEX) / 4),
        ch.staminaLoss || 0,
        derived.totalSkillUmcMod
      );
  const skillUsed = picked ? picked.name.replace(/\[[^\]]*\]/g, '').trim() : 'Unarmed Default (STR/DEX Apt)';
  const effStr = derived.effectiveAttrs.STR;
  const strDiff = effStr - Math.max(1, targetStr);

  let label = 'Punch';
  let umcMod = 0;
  let dv = derived.punchDv;
  let dmgClass: STDamageClass = derived.punchClass;
  let effectText = 'Standard unarmed strike (blunt).';

  if (maneuver === 'kick') {
    label = 'Kick';
    umcMod = -4;
    dv = derived.kickDv;
    dmgClass = derived.kickClass;
    effectText = '2× Punch DV (blunt). Miss by ≥10 risks losing balance (DEX check).';
  } else if (maneuver === 'grapple') {
    label = 'Grapple / Grab';
    umcMod = 2;
    dv = 0;
    dmgClass = 'V';
    effectText = `Establishes grip on hit. Target must win STR contest (your STR ${effStr} vs ${targetStr}, diff ${strDiff >= 0 ? `+${strDiff}` : strDiff}) to break free.`;
  } else if (maneuver === 'throw') {
    label = 'Throw / Takedown';
    umcMod = -4 + Math.max(-8, Math.min(8, strDiff));
    dv = Math.max(2, Math.round(derived.punchDv * 1.25));
    dmgClass = 'IV';
    effectText = `Slams target prone (blunt DV ${Math.max(2, Math.round(derived.punchDv * 1.25))} Type IV vs Torso/Whole Body); target loses next action phase.`;
  } else if (maneuver === 'hold_pin') {
    label = 'Joint Lock / Pin';
    umcMod = -6;
    dv = Math.max(2, Math.round(effStr * 0.8));
    dmgClass = 'IV';
    effectText = `Immobilizes limb/target; wrenching deals ${Math.max(2, Math.round(effStr * 0.8))} Type IV blunt per phase held.`;
  } else if (maneuver === 'choke') {
    label = 'Choke / Stranglehold';
    umcMod = -8;
    dv = Math.max(3, effStr);
    dmgClass = 'V';
    effectText = 'From Grapple/Rear: blocks breathing (forces Breath Hold & unconsciousness check each turn; Type V bruise/asphyxiation).';
  } else if (maneuver === 'disarm') {
    label = 'Disarm';
    umcMod = -10;
    dv = 0;
    dmgClass = 'V';
    effectText = `Called shot to weapon hand (-10 UMC). On hit, target must roll ≤ STR (${targetStr}) − margin or drop weapon.`;
  }

  const targetNumber = stApplyUmc(rawSkill, umcMod);
  return {
    id: maneuver,
    label,
    skillUsed,
    skillLevel: rawSkill,
    umcMod,
    targetNumber,
    dv,
    dmgClass,
    effectText,
  };
}

export type STHazardKind = 'fall' | 'explosion' | 'fire' | 'electrical';

export interface STHazardInput {
  kind: STHazardKind;
  /** Fall height in meters */
  fallMeters?: number;
  /** Local gravity G (uses real environment G!) */
  gravityG?: number;
  /** Landing surface factor (0.5 soft/water, 1.0 earth/wood, 1.5 concrete/rock) */
  surfaceFactor?: number;
  /** Explosion base DV at ground zero (0–1m) */
  blastBaseDv?: number;
  /** Distance from blast center in meters */
  blastDistanceM?: number;
  /** Fire intensity (1 = torch/campfire, 2 = gasoline/napalm, 3 = plasma/thermite) */
  fireIntensity?: 1 | 2 | 3;
  /** Exposure phases in fire (1–10) */
  firePhases?: number;
  /** Electrical severity (1 = taser/120V, 2 = 240V/industrial, 3 = high-voltage/lightning) */
  elecSeverity?: 1 | 2 | 3;
}

export interface STHazardDamageResult {
  label: string;
  rawDamage: number;
  damageType: STDamageClass;
  weaponEffect: STWeaponEffect;
  locationCode: string;
  detail: string;
}

export function calcHazardDamage(inp: STHazardInput): STHazardDamageResult {
  if (inp.kind === 'fall') {
    const h = Math.max(0.5, Number(inp.fallMeters) || 3);
    const g = Math.max(0.01, Number(inp.gravityG ?? 1));
    const surf = Number(inp.surfaceFactor) || 1;
    const impactVel = Math.sqrt(2 * 9.81 * g * h);
    // SpaceTime/TimeLords falling impact scaling: ~3m at 1G (~7.7 m/s) ≈ 10 DV Type IV, scaling with velocity
    const rawDamage = Math.max(1, Math.round(impactVel * 1.45 * surf));
    return {
      label: `Fall (${h}m @ ${g}G)`,
      rawDamage,
      damageType: 'IV',
      weaponEffect: 'blunt',
      locationCode: 'whole',
      detail: `Impact velocity ${impactVel.toFixed(1)} m/s at ${g}G (surface ×${surf}) → ${rawDamage} DV Type IV Blunt (Whole Body / Legs).`,
    };
  }
  if (inp.kind === 'explosion') {
    const base = Math.max(1, Number(inp.blastBaseDv) || 40);
    const dist = Math.max(0, Number(inp.blastDistanceM) || 2);
    // Inverse-distance blast attenuation (full at ≤1m, drops sharply with distance)
    const atten = dist <= 1 ? 1 : 1 / Math.pow(dist, 0.85);
    const rawDamage = Math.max(0, Math.round(base * atten));
    return {
      label: `Explosion (${dist}m from ${base} DV)`,
      rawDamage,
      damageType: 'III',
      weaponEffect: 'normal',
      locationCode: 'whole',
      detail: `Blast wave at ${dist}m (${Math.round(atten * 100)}% of ${base} DV) → ${rawDamage} DV Type III (Whole Body; apply half DV if prone/behind cover).`,
    };
  }
  if (inp.kind === 'fire') {
    const tier = inp.fireIntensity || 1;
    const phases = Math.max(1, Math.min(10, Math.round(inp.firePhases || 2)));
    const basePerPhase = tier === 3 ? 12 : tier === 2 ? 6 : 3;
    const rawDamage = basePerPhase * phases;
    return {
      label: `Fire / Thermal (Tier ${tier}, ${phases} ph)`,
      rawDamage,
      damageType: tier === 3 ? 'II' : 'III',
      weaponEffect: 'burns',
      locationCode: 'whole',
      detail: `Flame exposure (${phases} phases × ${basePerPhase} DV/ph) → ${rawDamage} DV Burns (ST p. 77).`,
    };
  }
  const sev = inp.elecSeverity || 1;
  const rawDamage = sev === 3 ? 35 : sev === 2 ? 18 : 8;
  return {
    label: `Electrical Shock (Tier ${sev})`,
    rawDamage,
    damageType: sev === 3 ? 'II' : 'IV',
    weaponEffect: 'burns',
    locationCode: 'whole',
    detail: `Electrical current (Tier ${sev}) → ${rawDamage} DV Type ${sev === 3 ? 'II' : 'IV'} Burns + shock/stun WIL check.`,
  };
}

export function createSpaceTimeSnapshot(
  ch: SpaceTimeCharacter,
  name?: string
): STCharSnapshot {
  const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const weaponAmmo: STCharSnapshot['weaponAmmo'] = {};
  for (const w of ch.rangedWeapons || []) {
    weaponAmmo[w.id] = {
      loaded: w.loaded,
      spareMags: w.spareMags,
      weaponStatus: w.weaponStatus,
    };
  }
  return {
    id: makeStId('snap'),
    name: name?.trim() || `Checkpoint (${nowStr})`,
    createdAt: nowStr,
    staminaLoss: ch.staminaLoss || 0,
    drugImpairment: ch.drugImpairment || 0,
    powerBurned: ch.powerBurned || 0,
    lethalImpairments: cloneImpairMatrix(ch.lethalImpairments),
    bruiseImpairments: cloneImpairMatrix(ch.bruiseImpairments),
    brokenLocations: {
      ...(ch.brokenLocations || {
        head: false,
        rArm: false,
        lArm: false,
        torso: false,
        rLeg: false,
        lLeg: false,
        all: false,
      }),
    },
    activeConditions: (ch.activeConditions || []).map((c) => ({ ...c })),
    weaponAmmo,
    combatTracker: { ...(ch.combatTracker || DEFAULT_ST_COMBAT_TRACKER) },
    survival: {
      ...(ch.survival || DEFAULT_ST_SURVIVAL),
      toxins: ((ch.survival || DEFAULT_ST_SURVIVAL).toxins || []).map((t) => ({ ...t })),
    },
  };
}

export function restoreSpaceTimeSnapshot(
  ch: SpaceTimeCharacter,
  snap: STCharSnapshot
): SpaceTimeCharacter {
  const nextLethal = cloneImpairMatrix(snap.lethalImpairments);
  const nextBruise = cloneImpairMatrix(snap.bruiseImpairments);
  return {
    ...ch,
    staminaLoss: snap.staminaLoss,
    drugImpairment: snap.drugImpairment,
    powerBurned: snap.powerBurned,
    lethalImpairments: nextLethal,
    bruiseImpairments: nextBruise,
    impairments: sumImpairMatrices(nextLethal, nextBruise),
    brokenLocations: { ...snap.brokenLocations },
    activeConditions: snap.activeConditions.map((c) => ({ ...c })),
    rangedWeapons: (ch.rangedWeapons || []).map((w) => {
      const saved = snap.weaponAmmo[w.id];
      if (!saved) return w;
      return {
        ...w,
        loaded: saved.loaded,
        spareMags: saved.spareMags,
        weaponStatus: saved.weaponStatus,
      };
    }),
    combatTracker: { ...snap.combatTracker },
    survival: {
      ...snap.survival,
      toxins: (snap.survival.toxins || []).map((t) => ({ ...t })),
    },
  };
}
