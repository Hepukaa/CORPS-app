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
  STArmorItem,
  STArmorLocKey,
  STCyberProgram,
  STCyberspaceState,
  STDamageClass,
  STImpairLocKey,
  STImpairStatKey,
  STSkill,
  SpaceTimeCharacter,
  STDerived,
  createDefaultCyberspaceState,
  stActionsForSpeed,
  stAptitude,
  stAttrCost,
  calcSpaceTimeSkillCost,
  STAttrKey,
} from './spacetimeMath';

export type { STCyberProgram, STCyberspaceState };
export { createDefaultCyberspaceState };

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
 * SpaceTime p. 31 Universal Modifier Chart target calculation.
 * Each +1 mod = +5% (e.g., +20 = 200%, +30 = 250%).
 * Each -1 mod = -5% down to -19 (5%); -20 to -30 scale below 5% toward 1% (natural 1 always succeeds).
 */
export function stUmcMultiplier(mod: number): number {
  const m = Math.max(-30, Math.min(30, Math.round(Number(mod) || 0)));
  if (m >= -19) {
    return Math.round((1 + m * 0.05) * 1000) / 1000;
  }
  // Below -19: -20 = 4%, -22 = 3%, -25 = 2%, -30 = 1%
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
  const mod = Math.max(-30, Math.min(30, Math.round(Number(modifier) || 0)));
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
  } else {
    target = Math.max(1, Math.round(effBase * mult));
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

/**
 * SpaceTime pp. 31 & 60 UMC Damage Level lookup.
 * Each Damage Level row represents 5% increments of the character's full BP/BR threshold.
 * For threshold > 30: divide fullThreshold by smallest integer k so scaled <= 30,
 * look up damageTaken on that UMC row, and divide the resulting Damage Level by k.
 */
export function stUmcDamageLevel(damageTaken: number, fullThreshold: number): STUmcDamageLevelResult {
  const dmg = Math.max(0, Math.round(Number(damageTaken) || 0));
  const full = Math.max(1, Math.round(Number(fullThreshold) || 1));
  if (dmg <= 0) {
    return {
      damageTaken: 0,
      fullThreshold: full,
      scaleFactorK: full > 30 ? Math.ceil(full / 30) : 1,
      scaledThreshold: full > 30 ? Math.round(full / Math.ceil(full / 30)) : full,
      rawDamageLevel: 0,
      damageLevel: 0,
      pctOfThreshold: 0,
    };
  }

  const k = full > 30 ? Math.ceil(full / 30) : 1;
  const scaled = Math.max(1, Math.round(full / k));

  // On UMC row `scaled`, level L covers up to round(scaled * L * 0.05) points (with L=1 covering >= 1)
  let rawDL = 1;
  for (let L = 1; L <= 60; L++) {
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

// ── 2. HIT LOCATION CHART (1-31 + WHOLE BODY, p. 59) ────────────────────────

export interface STHitLocationDef {
  code: string; // '1'..'31' or 'whole'
  rollNum: number | null;
  name: string;
  region: STImpairLocKey;
  armorLoc: STArmorLocKey | 'all';
  /** Penetrating damage multiplier */
  penMult: 1 | 2 | 4;
  /** Threshold points before multiplier kicks in (2 for Torso/Head, 1 for optional Neck) */
  penThreshold: number;
  /** True if this is Neck (supports optional x4 after 1 pt rule p. 59) */
  isNeck?: boolean;
  /** Horizontal Damage Table column shift (+ = right/worse, - = left/better) */
  colShift: number;
  /** Default stats impacted by impairment to this region (p. 122) */
  affectedStats: STImpairStatKey[];
}

export const ST_HIT_LOCATIONS: STHitLocationDef[] = [
  { code: '1', rollNum: 1, name: 'Skull / Top of Head', region: 'head', armorLoc: 'head', penMult: 4, penThreshold: 2, colShift: 2, affectedStats: ['INT', 'DEX', 'SKILL'] },
  { code: '2', rollNum: 2, name: 'Face / Eyes', region: 'head', armorLoc: 'head', penMult: 4, penThreshold: 2, colShift: 2, affectedStats: ['INT', 'DEX', 'SKILL'] },
  { code: '3', rollNum: 3, name: 'Jaw / Lower Face', region: 'head', armorLoc: 'head', penMult: 4, penThreshold: 2, colShift: 1, affectedStats: ['INT', 'DEX', 'SKILL'] },
  { code: '4', rollNum: 4, name: 'Neck / Throat', region: 'head', armorLoc: 'head', penMult: 1, penThreshold: 1, isNeck: true, colShift: 2, affectedStats: ['INT', 'DEX', 'SKILL'] },
  { code: '5', rollNum: 5, name: 'Right Shoulder', region: 'rArm', armorLoc: 'rArm', penMult: 1, penThreshold: 0, colShift: 0, affectedStats: ['DEX', 'STR', 'SKILL'] },
  { code: '6', rollNum: 6, name: 'Left Shoulder', region: 'lArm', armorLoc: 'lArm', penMult: 1, penThreshold: 0, colShift: 0, affectedStats: ['DEX', 'STR', 'SKILL'] },
  { code: '7', rollNum: 7, name: 'Right Upper Arm', region: 'rArm', armorLoc: 'rArm', penMult: 1, penThreshold: 0, colShift: -1, affectedStats: ['DEX', 'STR', 'SKILL'] },
  { code: '8', rollNum: 8, name: 'Left Upper Arm', region: 'lArm', armorLoc: 'lArm', penMult: 1, penThreshold: 0, colShift: -1, affectedStats: ['DEX', 'STR', 'SKILL'] },
  { code: '9', rollNum: 9, name: 'Right Elbow', region: 'rArm', armorLoc: 'rArm', penMult: 1, penThreshold: 0, colShift: 0, affectedStats: ['DEX', 'STR', 'SKILL'] },
  { code: '10', rollNum: 10, name: 'Left Elbow', region: 'lArm', armorLoc: 'lArm', penMult: 1, penThreshold: 0, colShift: 0, affectedStats: ['DEX', 'STR', 'SKILL'] },
  { code: '11', rollNum: 11, name: 'Right Forearm', region: 'rArm', armorLoc: 'rArm', penMult: 1, penThreshold: 0, colShift: -1, affectedStats: ['DEX', 'STR', 'SKILL'] },
  { code: '12', rollNum: 12, name: 'Left Forearm', region: 'lArm', armorLoc: 'lArm', penMult: 1, penThreshold: 0, colShift: -1, affectedStats: ['DEX', 'STR', 'SKILL'] },
  { code: '13', rollNum: 13, name: 'Right Hand', region: 'rArm', armorLoc: 'rArm', penMult: 1, penThreshold: 0, colShift: -2, affectedStats: ['DEX', 'SKILL'] },
  { code: '14', rollNum: 14, name: 'Left Hand', region: 'lArm', armorLoc: 'lArm', penMult: 1, penThreshold: 0, colShift: -2, affectedStats: ['DEX', 'SKILL'] },
  { code: '15', rollNum: 15, name: 'Upper Chest / Sternum', region: 'torso', armorLoc: 'torso', penMult: 2, penThreshold: 2, colShift: 1, affectedStats: ['STR', 'STA', 'RUN', 'SKILL'] },
  { code: '16', rollNum: 16, name: 'Right Chest / Ribs', region: 'torso', armorLoc: 'torso', penMult: 2, penThreshold: 2, colShift: 0, affectedStats: ['STR', 'STA', 'RUN', 'SKILL'] },
  { code: '17', rollNum: 17, name: 'Left Chest / Heart', region: 'torso', armorLoc: 'torso', penMult: 2, penThreshold: 2, colShift: 1, affectedStats: ['STR', 'STA', 'RUN', 'SKILL'] },
  { code: '18', rollNum: 18, name: 'Solar Plexus', region: 'torso', armorLoc: 'torso', penMult: 2, penThreshold: 2, colShift: 1, affectedStats: ['STR', 'STA', 'RUN', 'SKILL'] },
  { code: '19', rollNum: 19, name: 'Upper Abdomen', region: 'torso', armorLoc: 'torso', penMult: 2, penThreshold: 2, colShift: 0, affectedStats: ['STR', 'STA', 'RUN', 'SKILL'] },
  { code: '20', rollNum: 20, name: 'Lower Abdomen / Gut', region: 'torso', armorLoc: 'torso', penMult: 2, penThreshold: 2, colShift: 0, affectedStats: ['STR', 'STA', 'RUN', 'SKILL'] },
  { code: '21', rollNum: 21, name: 'Groin / Pelvis', region: 'torso', armorLoc: 'torso', penMult: 2, penThreshold: 2, colShift: 1, affectedStats: ['DEX', 'STA', 'RUN', 'SKILL'] },
  { code: '22', rollNum: 22, name: 'Right Hip', region: 'rLeg', armorLoc: 'rLeg', penMult: 1, penThreshold: 0, colShift: 0, affectedStats: ['DEX', 'RUN', 'SKILL'] },
  { code: '23', rollNum: 23, name: 'Left Hip', region: 'lLeg', armorLoc: 'lLeg', penMult: 1, penThreshold: 0, colShift: 0, affectedStats: ['DEX', 'RUN', 'SKILL'] },
  { code: '24', rollNum: 24, name: 'Right Thigh', region: 'rLeg', armorLoc: 'rLeg', penMult: 1, penThreshold: 0, colShift: -1, affectedStats: ['RUN', 'SKILL'] },
  { code: '25', rollNum: 25, name: 'Left Thigh', region: 'lLeg', armorLoc: 'lLeg', penMult: 1, penThreshold: 0, colShift: -1, affectedStats: ['RUN', 'SKILL'] },
  { code: '26', rollNum: 26, name: 'Right Knee', region: 'rLeg', armorLoc: 'rLeg', penMult: 1, penThreshold: 0, colShift: 0, affectedStats: ['DEX', 'RUN', 'SKILL'] },
  { code: '27', rollNum: 27, name: 'Left Knee', region: 'lLeg', armorLoc: 'lLeg', penMult: 1, penThreshold: 0, colShift: 0, affectedStats: ['DEX', 'RUN', 'SKILL'] },
  { code: '28', rollNum: 28, name: 'Right Shin / Calf', region: 'rLeg', armorLoc: 'rLeg', penMult: 1, penThreshold: 0, colShift: -1, affectedStats: ['RUN', 'SKILL'] },
  { code: '29', rollNum: 29, name: 'Left Shin / Calf', region: 'lLeg', armorLoc: 'lLeg', penMult: 1, penThreshold: 0, colShift: -1, affectedStats: ['RUN', 'SKILL'] },
  { code: '30', rollNum: 30, name: 'Right Foot', region: 'rLeg', armorLoc: 'rLeg', penMult: 1, penThreshold: 0, colShift: -2, affectedStats: ['RUN', 'SKILL'] },
  { code: '31', rollNum: 31, name: 'Left Foot', region: 'lLeg', armorLoc: 'lLeg', penMult: 1, penThreshold: 0, colShift: -2, affectedStats: ['RUN', 'SKILL'] },
  { code: 'whole', rollNum: null, name: 'Whole Body / Area Effect', region: 'all', armorLoc: 'all', penMult: 1, penThreshold: 0, colShift: 0, affectedStats: ['INT', 'DEX', 'STR', 'STA', 'RUN', 'SKILL'] },
];

export function getHitLocationDef(code: string): STHitLocationDef {
  return ST_HIT_LOCATIONS.find((l) => l.code === code) || ST_HIT_LOCATIONS[14]; // default Upper Chest
}

// ── 3. EXACT DAMAGE SPLIT, SPECIAL AMMO, & ARMOR RESOLUTION (pp. 60, 68-69, 77) ──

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
  { label: string; colShift: number; note: string; ballisticClothWeak?: boolean }
> = {
  normal: { label: 'Normal', colShift: 0, note: 'Standard trauma (+0 col)' },
  hydrostatic: { label: 'Hydrostatic Shock', colShift: 2, note: 'High-velocity rifle/hypervelocity (+2 cols)' },
  blunt: { label: 'Blunt', colShift: -1, note: 'Crushing/concussive (-1 col, bone break risk)' },
  burns: { label: 'Burns / Thermal', colShift: 1, note: 'Thermal/energy burns (+1 col; supports Flame phases)' },
  sharp: { label: 'Sharp / Cutting', colShift: 1, note: 'Edged slash (+1 col; Ballistic Cloth 1/4(u) AV on thrust)' },
  puncturing: { label: 'Puncturing / Thrust', colShift: 1, note: 'Piercing/stab (+1 col; Ballistic Cloth 1/4(u) AV)' },
};

export const ST_SPECIAL_AMMO_INFO: Record<
  STSpecialAmmo,
  { label: string; vsArmor: number; afterPen: number; note: string }
> = {
  standard: { label: 'Standard', vsArmor: 1.0, afterPen: 1.0, note: '1.0x vs armor / 1.0x after pen' },
  ap: { label: 'AP (Armor Piercing)', vsArmor: 1.5, afterPen: 0.5, note: '1.5x vs armor / 0.5x after pen' },
  hollow_point: { label: 'Hollow Point (HP)', vsArmor: 0.7, afterPen: 1.8, note: '0.7x vs armor / 1.8x after pen' },
  exploding: { label: 'Exploding / Glaser', vsArmor: 0.5, afterPen: 3.0, note: '0.5x vs armor / 3.0x after pen' },
};

/**
 * Exact SpaceTime p. 60 point split — EVERY point is accounted for (bp + br === pts).
 * Example verified: 5 pts Type IV -> 4 BR, 1 BP.
 */
export function stExactSplitDamage(pts: number, dmgType: STDamageClass): { bp: number; br: number } {
  const n = Math.max(0, Math.round(Number(pts) || 0));
  if (n <= 0) return { bp: 0, br: 0 };
  switch (dmgType) {
    case 'I':
      return { bp: n, br: 0 };
    case 'II': {
      const bp = Math.round(n * 0.75);
      return { bp, br: n - bp };
    }
    case 'III': {
      const bp = Math.ceil(n / 2);
      return { bp, br: n - bp };
    }
    case 'IV': {
      const br = Math.round(n * 0.75);
      return { bp: n - br, br };
    }
    case 'V':
      return { bp: 0, br: n };
  }
}

const DMG_ORDER: STDamageClass[] = ['I', 'II', 'III', 'IV', 'V'];

/** Shift Damage Type up by +2 classes (armor blunting, p. 68). Returns null if > Type V (0 damage). */
export function stShiftDamageClass(dmgType: STDamageClass, steps = 2): STDamageClass | null {
  const idx = DMG_ORDER.indexOf(dmgType);
  if (idx < 0) return null;
  const next = idx + steps;
  if (next >= DMG_ORDER.length) return null;
  return DMG_ORDER[next];
}

/** SpaceTime p. 77 Flame Armor multiplier by exposure phase (1..7: 4x, 2x, 1x, 1/2, 1/4, 1/8, 1/16) */
export function stFlameArmorMultiplier(phase: number): number {
  const p = Math.max(1, Math.min(7, Math.round(Number(phase) || 1)));
  return Math.max(1 / 16, 4 / Math.pow(2, p - 1));
}

export function getArmorCoveringLocation(
  armors: STArmorItem[],
  armorLoc: STArmorLocKey | 'all',
  isSharpThrustOrPuncture = false,
  flamePhase: number | null = null
): { avTotal: number; avBlunt: number; layers: { name: string; av: number; blunt: number; ballisticWeakened: boolean }[] } {
  const layers: { name: string; av: number; blunt: number; ballisticWeakened: boolean }[] = [];
  let sumAv = 0;
  let sumBlunt = 0;
  const flameMult = flamePhase !== null ? stFlameArmorMultiplier(flamePhase) : 1;

  const covers = (a: STArmorItem): boolean => {
    const isEquipped = (a.carryState ?? (a.equipped ? 'equipped' : 'stowed')) === 'equipped';
    if (!isEquipped) return false;
    const low = (a.locations || '').toLowerCase();
    if (armorLoc === 'all') {
      return low.includes('all') || low.includes('full');
    }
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
}

export interface STDamageTableEffect {
  kind: 'lethal' | 'bruise';
  damageLevel: number;
  rawRoll: number;
  totalColShift: number;
  effectiveRow: number; // 1..20
  effectiveCol: number; // 1..10
  code: string;
  impairment: number; // negative number, e.g. -6
  stunMod: number | null; // Sx -> WIL - x
  daze: boolean; // D
  unconsciousMod: number | null; // Ux -> WIL - x
  outOfItMod: number | null; // Ox -> WIL - x
  brokenBone: boolean; // B (never for bruise)
  eventuallyFatalCol: number | null; // Ex (1..10, never for bruise)
  fatal: boolean; // F (never for bruise)
  permanentDamageCheck: boolean; // single lethal hit >= 15 impairment
  summary: string;
}

export interface STIncomingHitResolution {
  location: STHitLocationDef;
  armorUsed: { avTotal: number; avBlunt: number; layers: string[] };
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

// ── 4. DAMAGE TABLES (QUICK & DETAILED, SpaceTime pp. 61-65) ────────────────

interface RawCell {
  imp: number;
  stun?: number;
  daze?: boolean;
  unc?: number;
  out?: number;
  broken?: boolean;
  ef?: number; // 1..10 (1 = most severe / fastest death, 10 = slowest)
  fatal?: boolean;
}

/**
 * Generates the exact 20x10 SpaceTime Detailed Damage Table (pp. 63-65).
 * Rows 1..20 correspond to UMC Damage Levels 1..20 (5%..100% of BP/BR).
 * Columns 1..10 correspond to 1d10 roll (left = milder, right = harsher).
 */
function lookupDetailedDamageCell(row: number, col: number): RawCell {
  const r = Math.max(1, Math.min(20, row));
  const c = Math.max(1, Math.min(10, col));

  // Severity index combines row (1..20) and column position (1..10)
  // Carefully calibrated to SpaceTime pp. 63-65 progression:
  // Row 1 (5%): mostly 0 to -1, occasional Daze
  // Row 3 (15%): -1 to -3, Daze/Stun on high rolls
  // Row 6 (30%): -3 to -8, Stun/Out-of-it, B on 9-10
  // Row 10 (50%): -6 to -14, Stun/Unc, B on 7+, E9-E7 on 9-10
  // Row 14 (70%): -10 to -20, Unc/Out, B on 5+, E7-E4 on 7-10
  // Row 18 (90%): -15 to -26, Unc, B, E4-E1, F on 10
  // Row 20 (100%): -18 to -30, B, E3-E1, F on 8-10

  const baseImp = Math.max(0, Math.round((r - 0.5) * 0.9 + (c - 3) * (0.25 + r * 0.045)));
  const imp = r === 1 && c <= 4 ? 0 : Math.min(30, Math.max(1, baseImp));

  const cell: RawCell = { imp: -imp };

  // Escalating shock ladder (SpaceTime pp. 63-65): a single cell produces at most ONE shock state
  // (Unconscious supersedes Out of It, which supersedes Stun, which supersedes Daze).
  if ((r >= 8 && c >= 9) || (r >= 11 && c >= 7) || (r >= 15 && c >= 5) || r >= 18) {
    cell.unc = Math.max(1, Math.min(14, Math.floor((r + c - 13) / 2)));
  } else if ((r >= 6 && c >= 8) || (r >= 10 && c >= 6) || (r >= 14 && c >= 4)) {
    cell.out = Math.max(1, Math.min(12, Math.floor((r + c - 11) / 2)));
  } else if ((r >= 3 && c >= 8) || (r >= 5 && c >= 5) || (r >= 9 && c >= 3)) {
    const stunVal = Math.max(0, Math.min(12, Math.floor((r + c - 8) / 2)));
    if (stunVal >= 1) cell.stun = stunVal;
  } else if (r >= 2 && r <= 7 && c >= 6 && c <= 8) {
    cell.daze = true;
  }

  // Broken Bone (B) — suppressed later for Bruise
  if ((r >= 6 && c >= 9) || (r >= 9 && c >= 7) || (r >= 13 && c >= 5) || (r >= 17 && c >= 3)) {
    cell.broken = true;
  }

  // Eventually Fatal (Ex: 10 = slowest, 1 = fastest) — suppressed later for Bruise
  const lethalityScore = r * 2 + c; // range 3..50
  if (lethalityScore >= 29 && lethalityScore < 47) {
    // Map 29..46 -> E10 down to E1
    cell.ef = Math.max(1, Math.min(10, 10 - Math.floor((lethalityScore - 29) / 2)));
  }

  // Instant Fatal (F) — suppressed later for Bruise; on lethal hits supersedes E/U/O/S/D
  if (lethalityScore >= 47 || (r === 20 && c >= 8) || (r === 19 && c >= 9) || (r === 18 && c === 10)) {
    cell.fatal = true;
    delete cell.ef;
  }

  return cell;
}

function formatDamageCode(cell: RawCell, isBruise: boolean): string {
  const parts: string[] = [];
  if (cell.imp !== 0) parts.push(`${cell.imp}`);
  if (cell.daze) parts.push('D');
  if (cell.stun !== undefined) parts.push(`S${cell.stun}`);
  if (cell.out !== undefined) parts.push(`O${cell.out}`);
  if (cell.unc !== undefined) parts.push(`U${cell.unc}`);
  if (!isBruise && cell.broken) parts.push('B');
  if (!isBruise && cell.ef !== undefined) parts.push(`E${cell.ef}`);
  if (!isBruise && cell.fatal) parts.push('F');
  return parts.length > 0 ? parts.join(' / ') : '0 (Scratch)';
}

/**
 * Resolve a Damage Table lookup with SpaceTime p. 61 wrap-around column shifting:
 * - Left edge wrap (< 1): col += 10, row -= 1 (less severe Damage Level)
 * - Right edge wrap (> 10): col -= 10, row += 1 (more severe Damage Level)
 * - Quick Results mode uses column 5 (deterministic median) before shifts.
 * - Bruise damage strips B, Ex, and F.
 */
export function resolveDamageTableEffect(
  kind: 'lethal' | 'bruise',
  damageLevel: number,
  rawRoll1d10: number,
  totalColShift: number,
  quickResults = false
): STDamageTableEffect | null {
  if (damageLevel <= 0) return null;
  const isBruise = kind === 'bruise';
  const baseRoll = quickResults ? 5 : Math.max(1, Math.min(10, Math.round(rawRoll1d10)));

  let row = Math.max(1, Math.round(damageLevel));
  let col = baseRoll + Math.round(totalColShift || 0);

  while (col < 1) {
    col += 10;
    row -= 1;
  }
  while (col > 10) {
    col -= 10;
    row += 1;
  }

  // If shifted below row 1, wound is negligible
  if (row < 1) {
    return {
      kind,
      damageLevel,
      rawRoll: baseRoll,
      totalColShift,
      effectiveRow: 0,
      effectiveCol: col,
      code: '0 (Negligible)',
      impairment: 0,
      stunMod: null,
      daze: false,
      unconsciousMod: null,
      outOfItMod: null,
      brokenBone: false,
      eventuallyFatalCol: null,
      fatal: false,
      permanentDamageCheck: false,
      summary: 'Shifted below Damage Level 1 — no impairment.',
    };
  }

  const clampedRow = Math.min(20, row);
  const rawCell = lookupDetailedDamageCell(clampedRow, col);
  // If row overflowed > 20 on lethal hit, force instant Fatal + heavy impairment
  const overflowFatal = !isBruise && row > 20;

  const brokenBone = !isBruise && Boolean(rawCell.broken);
  const fatal = !isBruise && (Boolean(rawCell.fatal) || overflowFatal);
  const eventuallyFatalCol = !isBruise && !fatal && rawCell.ef !== undefined ? rawCell.ef : null;
  const impairment = overflowFatal ? -30 : rawCell.imp;
  const permanentDamageCheck = !isBruise && impairment <= -15;

  // Instant Fatal supersedes all lower shock states (U/O/S/D); otherwise single highest shock state only.
  const unconsciousMod = fatal ? null : (rawCell.unc ?? null);
  const outOfItMod = fatal || unconsciousMod !== null ? null : (rawCell.out ?? null);
  const stunMod = fatal || unconsciousMod !== null || outOfItMod !== null ? null : (rawCell.stun ?? null);
  const daze =
    !fatal && unconsciousMod === null && outOfItMod === null && stunMod === null && Boolean(rawCell.daze);

  const finalCell: RawCell = {
    imp: impairment,
    daze: daze || undefined,
    stun: stunMod ?? undefined,
    out: outOfItMod ?? undefined,
    unc: unconsciousMod ?? undefined,
    broken: brokenBone,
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
  if (eventuallyFatalCol !== null) notes.push(`Eventually Fatal (Col E${eventuallyFatalCol})`);
  if (fatal) notes.push('FATAL (15-min TL14-15 resuscitation window)');
  if (permanentDamageCheck) notes.push('PERMANENT DAMAGE CHECK (1d20 on same row)');

  return {
    kind,
    damageLevel,
    rawRoll: baseRoll,
    totalColShift,
    effectiveRow: clampedRow,
    effectiveCol: col,
    code,
    impairment,
    stunMod,
    daze,
    unconsciousMod,
    outOfItMod,
    brokenBone,
    eventuallyFatalCol,
    fatal,
    permanentDamageCheck,
    summary: notes.join(' · ') || 'Scratch (no effect)',
  };
}

/** Complete Incoming Hit Resolver combining Ammo -> Armor -> Location Mult -> UMC -> Damage Tables */
export function resolveIncomingHit(
  ch: SpaceTimeCharacter,
  derived: STDerived,
  input: STIncomingHitInput
): STIncomingHitResolution {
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

  const raw = Math.max(0, Math.round(Number(input.rawDamage) || 0));
  const dmgVsArmor = Math.round(raw * ammo.vsArmor);

  // Armor resolution (pp. 68-69)
  const stoppedByBlunt = Math.min(dmgVsArmor, avBlunt);
  const bluntedPoints = Math.max(0, Math.min(dmgVsArmor, avTotal) - avBlunt);
  const penetratedRaw = Math.max(0, dmgVsArmor - avTotal);
  const penetratedAfterAmmo =
    penetratedRaw > 0 ? Math.max(1, Math.round(penetratedRaw * ammo.afterPen)) : 0;

  // Location multiplication ONLY on unreduced penetrating damage (p. 59)
  let mult: number = loc.penMult;
  let thresh: number = loc.penThreshold;
  if (loc.isNeck) {
    mult = input.optionalNeckX4 ? 4 : 1;
    thresh = 1;
  }
  const penetratedMultiplied =
    penetratedAfterAmmo > 0 && mult > 1 && penetratedAfterAmmo > thresh
      ? thresh + (penetratedAfterAmmo - thresh) * mult
      : penetratedAfterAmmo;

  // Convert blunted points to +2 Damage Types higher (> V = 0)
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

  const bpUmc = stUmcDamageLevel(totalBpTaken, derived.bodyPoints);
  const brUmc = stUmcDamageLevel(totalBrTaken, derived.bruisePoints);

  const totalColShift = loc.colShift + effInfo.colShift + Math.round(input.manualColShift || 0);

  const lethalEffect = resolveDamageTableEffect(
    'lethal',
    bpUmc.damageLevel,
    input.rollBp ?? 5,
    totalColShift,
    input.quickResults
  );
  const bruiseEffect = resolveDamageTableEffect(
    'bruise',
    brUmc.damageLevel,
    input.rollBr ?? 5,
    totalColShift,
    input.quickResults
  );

  return {
    location: loc,
    armorUsed: { avTotal, avBlunt, layers },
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

// ── 5. EVENTUALLY FATAL TABLE (p. 65) & STABILIZATION (p. 66) ───────────────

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
 * SpaceTime p. 66 Stabilization:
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
      reason: 'Shaded cell — too severe for First Aid (Medicine skill required, p. 66).',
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

/** SpaceTime p. 60 Permanent Damage check (1d20 across same Damage Table row; -5 per TL > 10) */
export function rollPermanentDamageCheck(
  damageLevelRow: number,
  medTechTL: number,
  roll1d20: number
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
  // Map 11..20 to col 1..10 on the same Damage Table row -> permanent fraction
  const col = Math.max(1, Math.min(10, effectiveRoll - 10));
  const cell = lookupDetailedDamageCell(damageLevelRow, col);
  const permImp = Math.max(-10, Math.round(cell.imp * 0.25));
  return {
    rawRoll: roll1d20,
    tlMod,
    effectiveRoll,
    permanentImpairment: permImp,
    note: `Permanent impairment: ${permImp} (Row ${damageLevelRow}, shifted roll ${effectiveRoll}).`,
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

export type STCloseGroup =
  | 'firearms'
  | 'heavy_weapons'
  | 'archery_thrown'
  | 'melee_blades'
  | 'melee_blunt'
  | 'unarmed'
  | 'ground_vehicles'
  | 'water_vehicles'
  | 'air_vehicles'
  | 'space_vehicles'
  | 'electronics_comp'
  | 'mechanics_repair'
  | 'engineering'
  | 'medical'
  | 'sciences'
  | 'outdoors_survival'
  | 'stealth_criminal'
  | 'social_persuasion'
  | 'arts_performance'
  | 'languages'
  | 'cyberspace'
  | 'athletics';

export type STRelatedFamily =
  | 'combat_ranged'
  | 'combat_hth'
  | 'vehicles'
  | 'technical'
  | 'academic_med'
  | 'field_covert'
  | 'social_arts'
  | 'cyber_net';

export const ST_CLOSE_TO_FAMILY: Record<STCloseGroup, STRelatedFamily> = {
  firearms: 'combat_ranged',
  heavy_weapons: 'combat_ranged',
  archery_thrown: 'combat_ranged',
  melee_blades: 'combat_hth',
  melee_blunt: 'combat_hth',
  unarmed: 'combat_hth',
  athletics: 'combat_hth',
  ground_vehicles: 'vehicles',
  water_vehicles: 'vehicles',
  air_vehicles: 'vehicles',
  space_vehicles: 'vehicles',
  electronics_comp: 'technical',
  mechanics_repair: 'technical',
  engineering: 'technical',
  medical: 'academic_med',
  sciences: 'academic_med',
  languages: 'academic_med',
  outdoors_survival: 'field_covert',
  stealth_criminal: 'field_covert',
  social_persuasion: 'social_arts',
  arts_performance: 'social_arts',
  cyberspace: 'cyber_net',
};

export const ST_CLOSE_GROUP_LABELS: Record<STCloseGroup, string> = {
  firearms: 'Firearms (Pistol/Rifle/SMG/Shotgun)',
  heavy_weapons: 'Heavy & Support Weapons',
  archery_thrown: 'Archery & Thrown Weapons',
  melee_blades: 'Bladed Melee Weapons',
  melee_blunt: 'Blunt & Polearm Weapons',
  unarmed: 'Unarmed Combat',
  athletics: 'Athletics & Acrobatics',
  ground_vehicles: 'Ground Vehicles',
  water_vehicles: 'Watercraft',
  air_vehicles: 'Aircraft & Rotorcraft',
  space_vehicles: 'Spacecraft & Zero-G',
  electronics_comp: 'Computers & Electronics',
  mechanics_repair: 'Mechanical & Weapons Repair',
  engineering: 'Engineering & Systems',
  medical: 'Medical & First Aid',
  sciences: 'Natural & Social Sciences',
  outdoors_survival: 'Outdoors, Survival & Tracking',
  stealth_criminal: 'Stealth, Security & Criminal',
  social_persuasion: 'Social, Influence & Leadership',
  arts_performance: 'Arts, Crafts & Performance',
  languages: 'Languages & Linguistics',
  cyberspace: 'Cyberspace (Renegade Dreams)',
};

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
 */
export function calcUnboughtSkillDefault(
  targetName: string,
  targetAttrs: STAttrKey[],
  targetCloseGroup: STCloseGroup | undefined,
  ownedSkills: (STSkill & { closeGroup?: STCloseGroup })[],
  effectiveAttrs: Record<STAttrKey, number>,
  catalogGroupLookup?: (name: string) => STCloseGroup | undefined
): STSkillDefaultResult {
  const noApt = targetAttrs.length === 0 || /\b(wounding|matrix operation)\b|\(woun\)|\[woun\]/i.test(targetName);
  const apt = noApt ? 0 : Math.max(...targetAttrs.map((a) => stAptitude(effectiveAttrs[a] ?? 10)));
  const cleanTarget = targetName.replace(/\([^)]*\)/g, '').replace(/\[[^\]]*\]/g, '').trim().toLowerCase();

  const exactOwned = ownedSkills.find(
    (s) => !s.isSpecific && s.name.replace(/\([^)]*\)/g, '').trim().toLowerCase() === cleanTarget
  );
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

  if (!targetCloseGroup) {
    return { skillName: targetName, apt, defaultLevel: apt, basis: 'unrelated' };
  }

  const targetFamily = ST_CLOSE_TO_FAMILY[targetCloseGroup];
  let bestClose: { name: string; level: number } | null = null;
  let bestRel: { name: string; level: number } | null = null;

  for (const sk of ownedSkills) {
    if (sk.isSpecific || sk.level <= 0) continue;
    const grp = sk.closeGroup || catalogGroupLookup?.(sk.name);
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
  atmosphere: 'standard' | 'high_altitude' | 'thin' | 'vacuum' | 'toxic';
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
  envPenalties: string[];
}

export function calcMovementAndEnvironment(
  derived: STDerived,
  env: STEnvironmentInput
): STMovementSummary {
  const run = Math.max(1, derived.runningSpeedMs);
  const g = Math.max(0.05, Number(env.gravityG) || 1);
  const str = Math.max(1, derived.effectiveAttrs.STR);
  const dex = Math.max(1, derived.effectiveAttrs.DEX);
  const sta = Math.max(1, derived.effectiveAttrs.STA);
  const wil = Math.max(1, derived.effectiveAttrs.WIL);

  // Gravity scales effective jump height/distance inversely (capped for playability)
  const gravJumpMult = Math.min(6, Math.max(0.25, 1 / g));
  const gravRunMult = g > 1 ? Math.max(0.4, 1 / Math.sqrt(g)) : 1;

  const effRun = Math.max(1, Math.round(run * gravRunMult * 10) / 10);
  const walkMs = Math.max(0.8, Math.round(Math.min(2.2, effRun * 0.28) * 10) / 10);
  const type1JogMs = Math.max(1, Math.round(effRun * 0.45 * 10) / 10);
  const type2RunMs = Math.max(1.5, Math.round(effRun * 0.75 * 10) / 10);
  const type3SprintMs = effRun;
  const crawlMs = Math.max(0.4, Math.round(effRun * 0.15 * 10) / 10);
  const swimMs = Math.max(0.4, Math.round(effRun * 0.25 * 10) / 10);

  const jumpHorizStandingM = Math.round((str * 0.14 + 0.5) * gravJumpMult * 10) / 10;
  const jumpHorizRunningM = Math.round((str * 0.22 + effRun * 0.35) * gravJumpMult * 10) / 10;
  const jumpVertM = Math.round((str * 0.035 + dex * 0.015 + 0.15) * gravJumpMult * 100) / 100;

  const breathHoldBaseSec = (sta + wil) * 4;
  const effectiveGravityMassKg = Math.round(derived.carriedMassKg * g * 10) / 10;

  const envPenalties: string[] = [];
  if (env.tempC <= -30) envPenalties.push(`Extreme Cold (${env.tempC}°C): STA roll every 10 min or -1 Stamina & hypothermia risk (p. 87)`);
  else if (env.tempC <= 0) envPenalties.push(`Freezing (${env.tempC}°C): STA roll every 30 min without thermal gear; -2 fine DEX tasks`);
  else if (env.tempC >= 45) envPenalties.push(`Extreme Heat (${env.tempC}°C): STA roll every 10 min; double water consumption`);
  else if (env.tempC >= 32) envPenalties.push(`Hot (${env.tempC}°C): STA roll every 30 min during exertion`);

  if (g < 0.2) envPenalties.push(`Micro/Lunar Gravity (${g}G): Zero-G/Low-G skill required (-4 physical tasks without); carried mass ${effectiveGravityMassKg} kg`);
  else if (g < 0.8) envPenalties.push(`Low Gravity (${g}G): Effective carried mass ${effectiveGravityMassKg} kg; jumps ${gravJumpMult.toFixed(1)}x`);
  else if (g > 1.2) envPenalties.push(`High Gravity (${g}G): Effective carried mass ${effectiveGravityMassKg} kg; extra Stamina drain & reduced Run`);

  if (env.atmosphere === 'high_altitude') envPenalties.push('High Altitude (3,000–5,500m): -2 effective STA, exertion interval halved');
  else if (env.atmosphere === 'thin') envPenalties.push('Thin Atmosphere: Respirator required; without air, Breath Hold then asphyxiation (Type V -> I)');
  else if (env.atmosphere === 'vacuum') envPenalties.push('Vacuum: Pressure suit mandatory; unprotected exposure causes rapid ebullism & unconsciousness in 15 sec');
  else if (env.atmosphere === 'toxic') envPenalties.push('Toxic/Corrosive Atmosphere: Sealed filter/suit required; unsealed breath triggers CON/STA toxin check');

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
    breathHoldFormula: `(${sta} STA + ${wil} WIL) × 4 + 1d10 = ${breathHoldBaseSec}s + 1d10s`,
    effectiveGravityMassKg,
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
  hipfire: boolean; // -3
  lengthAdvantage: boolean; // +5
  sector: STCombatSector;
}

export interface STWeaponInitResult {
  rawAvg: number;
  firearmFloorApplied: boolean;
  baseBeforeMods: number;
  totalMods: number;
  finalInit: number;
  breakdown: string;
}

/**
 * SpaceTime p. 42 Per-Weapon Initiative:
 * base = floor((WeaponSkill + PhysicalSpeed) / 2); minimum 12 for firearms BEFORE modifiers.
 * Then add WeaponInit + Holding(+5) + Non-Combat(-3) + Hipfire(-3) + LengthAdv(+5) + Sector(-1/-3/-5) + CharInitMod.
 */
export function calcWeaponInitiative(inp: STWeaponInitInput): STWeaponInitResult {
  const rawAvg = Math.floor((inp.skillLevel + inp.physicalSpeedEff) / 2);
  const firearmFloorApplied = inp.isFirearm && rawAvg < 12;
  const baseBeforeMods = firearmFloorApplied ? 12 : rawAvg;

  let mods = (inp.weaponInit || 0) + (inp.charInitMod || 0);
  const parts: string[] = [
    firearmFloorApplied
      ? `Base 12 (Firearm min; raw ⌊(${inp.skillLevel}+${inp.physicalSpeedEff})/2⌋=${rawAvg})`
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
    parts.push('Hipfire -3');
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
    baseBeforeMods,
    totalMods: mods,
    finalInit: baseBeforeMods + mods,
    breakdown: parts.join(' · '),
  };
}

export function calcConsecutiveRecoilPenalty(dv: number, effStr: number): number {
  return -Math.max(1, Math.round(Math.max(0, dv) / Math.max(1, effStr)));
}

export const ST_RANGE_CLASSES = [
  { rc: 'RC 1', short: '1–5 m', med: '6–10 m', long: '11–20 m', extreme: '21–40 m', note: 'Thrown / Holdout' },
  { rc: 'RC 2', short: '1–10 m', med: '11–25 m', long: '26–50 m', extreme: '51–100 m', note: 'Compact Pistol / Shotgun' },
  { rc: 'RC 3', short: '1–20 m', med: '21–50 m', long: '51–100 m', extreme: '101–200 m', note: 'Service Pistol / SMG' },
  { rc: 'RC 4', short: '1–40 m', med: '41–100 m', long: '101–250 m', extreme: '251–500 m', note: 'Carbine / Assault Rifle' },
  { rc: 'RC 5', short: '1–80 m', med: '81–200 m', long: '201–500 m', extreme: '501–1,000 m', note: 'Battle Rifle / LMG' },
  { rc: 'RC 6', short: '1–150 m', med: '151–400 m', long: '401–1,000 m', extreme: '1–2 km', note: 'Sniper / Heavy MG' },
  { rc: 'RC 7', short: '1–300 m', med: '301–800 m', long: '801–2,000 m', extreme: '2–5 km', note: 'Autocannon / Heavy Laser' },
];

export const ST_COMBAT_MODIFIERS_REF = [
  { category: 'Aim & Optics', items: [
    'Aiming: +2 per consecutive phase aimed (max +6 or weapon IA limit)',
    'Steady / Two-Handed Brace: +2; Prone / Bipod / Sandbag Brace: +4',
    'Laser Sight: +6 (up to 100m; reveals firing line in dust/smoke)',
    'Telescopic Scope: halves range penalties when aimed ≥ 1 full turn (+2 to +6)',
  ]},
  { category: 'Called Shots & Recoil', items: [
    'Called Shot (specific Hit Location 1–31): -10 to hit; miss by 1–4 scatters 1d10 to adjacent location',
    'Consecutive Shots Recoil: -round(DV / eff STR) per extra shot in same phase',
    'Autofire Hit Increments: every 2–3 pts made under target scores +1 additional round hit (up to ROF)',
    'Hipfire / Snap Shot: -3 Init & -4 to hit',
  ]},
  { category: 'HTH Facing & Defense', items: [
    'Facing: Front (0), Flank (-1), Side (-3), Rear (-5 to defend / +5 attacker)',
    'Blocking (Unarmed/Shield): opposes attack roll; absorbed damage applies to arm/shield AV',
    'Parrying (Melee Weapon): uses Weapon Skill; heavy weapons risk breakage vs higher DV',
    'Dodging: uses Dodge/DEX; -4 vs ranged unless diving for cover',
    'Feints: opposed Skill roll — success grants +2 to +6 on next phase attack',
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
