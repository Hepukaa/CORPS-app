import type { SavedBuild } from '../lib/storage.ts';
import type { CorpsCombatCondition, CorpsCombatSession } from './corpsCombatEngine.ts';
import {
  type ArmorInput,
  DEFAULT_ARMOR,
  calcArmor,
  calcBuilding,
  DEFAULT_BUILDING,
  type BuildingInput,
  calcVehicleWeapon,
  DEFAULT_VEH_WEAPON,
  type VehicleWeaponInput,
  resolveArmorMaterialDef,
} from './systemsMath.ts';
import { vdsArmorAv10mm, calcVehicle, DEFAULT_VEHICLE, type VehicleInput } from './vehicleMath.ts';
import {
  r,
  calcConventional,
  DEFAULT_CONV,
  type ConventionalInput,
  calcEnergy,
  DEFAULT_ENERGY,
  type EnergyInput,
  calcMelee,
  DEFAULT_MELEE,
  type MeleeInput,
  calcSpecial,
  DEFAULT_SPECIAL,
  type SpecialInput,
  calcReverse,
  DEFAULT_REVERSE,
  type ReverseInput,
} from './weaponMath.ts';

export type CharAttrKey = 'STR' | 'AGL' | 'AWR' | 'WIL' | 'HLT' | 'POW';

export const CHAR_ATTR_KEYS: CharAttrKey[] = ['STR', 'AGL', 'AWR', 'WIL', 'HLT', 'POW'];

export interface CharPhoto {
  id: string;
  imageData: string;
  caption: string;
  mediaType?: 'image' | 'video';
}

export type TraitModTarget =
  | 'STR' | 'AGL' | 'AWR' | 'WIL' | 'HLT' | 'POW'
  | 'STR_upper_body' | 'STR_grip' | 'STR_legs' | 'STR_throwing' | 'STR_lift' | 'STR_lift_arms' | 'STR_lift_legs' | 'STR_damage' | 'STR_custom'
  | 'AGL_fine' | 'AGL_contortion' | 'AGL_balance' | 'AGL_offhand' | 'AGL_reflexes' | 'AGL_movement' | 'AGL_custom'
  | 'AWR_sight' | 'AWR_hearing' | 'AWR_smell_taste' | 'AWR_memory' | 'AWR_alertness' | 'AWR_cognitive' | 'AWR_senses' | 'AWR_custom'
  | 'WIL_persuasion' | 'WIL_intimidation' | 'WIL_appearance' | 'WIL_pain' | 'WIL_fear' | 'WIL_resist' | 'WIL_custom'
  | 'HLT_exertion' | 'HLT_healing' | 'HLT_resist' | 'HLT_temperature' | 'HLT_custom'
  | 'POW_projection' | 'POW_resist' | 'POW_sensory' | 'POW_custom'
  | 'movement'
  | 'sizeLevel'
  | 'heightCm'
  | 'weightKg'
  | 'dodge'
  | 'block'
  | 'punchDv'
  | 'kickDv'
  | 'exertionMax'
  | 'apBudget'
  | 'spBudget'
  | 'asp'
  | 'soak_all' | 'bt_all'
  | 'soak_head' | 'bt_head'
  | 'soak_torso' | 'bt_torso'
  | 'soak_lArm' | 'bt_lArm'
  | 'soak_rArm' | 'bt_rArm'
  | 'soak_abdomen' | 'bt_abdomen'
  | 'soak_lLeg' | 'bt_lLeg'
  | 'soak_rLeg' | 'bt_rLeg'
  | 'bankCr' | 'incomeCr' | 'goodsCr'
  | 'custom_attack'
  | 'custom_stat';

export const TRAIT_MOD_TARGET_META: {
  target: TraitModTarget;
  label: string;
  shortLabel?: string;
  group: string;
  unit?: string;
  parentAttr?: CharAttrKey;
  isCustom?: boolean;
}[] = [
  { target: 'STR', label: 'Strength (STR — Full)', shortLabel: 'Full Attribute', group: 'Attributes' },
  { target: 'AGL', label: 'Agility (AGL — Full)', shortLabel: 'Full Attribute', group: 'Attributes' },
  { target: 'AWR', label: 'Awareness (AWR — Full)', shortLabel: 'Full Attribute', group: 'Attributes' },
  { target: 'WIL', label: 'Willpower (WIL — Full)', shortLabel: 'Full Attribute', group: 'Attributes' },
  { target: 'HLT', label: 'Health (HLT — Full)', shortLabel: 'Full Attribute', group: 'Attributes' },
  { target: 'POW', label: 'Power (POW — Full)', shortLabel: 'Full Attribute', group: 'Attributes' },

  // STR Aspects
  { target: 'STR_upper_body', label: 'STR — Upper Body / Punches', shortLabel: 'Upper Body / Punches', group: 'Attribute Aspects (Named)', parentAttr: 'STR' },
  { target: 'STR_grip', label: 'STR — Grip / Holding', shortLabel: 'Grip / Holding', group: 'Attribute Aspects (Named)', parentAttr: 'STR' },
  { target: 'STR_legs', label: 'STR — Legs / Kicks & Jumping', shortLabel: 'Legs / Kicks & Jumping', group: 'Attribute Aspects (Named)', parentAttr: 'STR' },
  { target: 'STR_throwing', label: 'STR — Throwing', shortLabel: 'Throwing', group: 'Attribute Aspects (Named)', parentAttr: 'STR' },
  { target: 'STR_lift', label: 'STR — Lifting / Carrying', shortLabel: 'Lifting / Carrying', group: 'Attribute Aspects (Named)', parentAttr: 'STR' },
  { target: 'STR_lift_arms', label: 'STR — Lifting (Arms Only)', shortLabel: 'Lifting (Arms Only)', group: 'Attribute Aspects (Named)', parentAttr: 'STR' },
  { target: 'STR_lift_legs', label: 'STR — Lifting (Legs Only)', shortLabel: 'Lifting (Legs Only)', group: 'Attribute Aspects (Named)', parentAttr: 'STR' },
  { target: 'STR_damage', label: 'STR — Damage Only (Melee/Unarmed)', shortLabel: 'Damage Only', group: 'Attribute Aspects (Named)', parentAttr: 'STR' },
  { target: 'STR_custom', label: 'STR — Custom Aspect...', shortLabel: 'Custom STR Aspect', group: 'Attribute Aspects (Named)', parentAttr: 'STR', isCustom: true },

  // AGL Aspects
  { target: 'AGL_fine', label: 'AGL — Manual Dexterity / Fine Motor', shortLabel: 'Manual Dexterity', group: 'Attribute Aspects (Named)', parentAttr: 'AGL' },
  { target: 'AGL_contortion', label: 'AGL — Contortion / Escape', shortLabel: 'Contortion / Escape', group: 'Attribute Aspects (Named)', parentAttr: 'AGL' },
  { target: 'AGL_balance', label: 'AGL — Balance', shortLabel: 'Balance', group: 'Attribute Aspects (Named)', parentAttr: 'AGL' },
  { target: 'AGL_offhand', label: 'AGL — Off-Hand (Ambidexterity)', shortLabel: 'Off-Hand', group: 'Attribute Aspects (Named)', parentAttr: 'AGL' },
  { target: 'AGL_reflexes', label: 'AGL — Combat Reflexes / Initiative', shortLabel: 'Combat Reflexes', group: 'Attribute Aspects (Named)', parentAttr: 'AGL' },
  { target: 'AGL_movement', label: 'AGL — Movement / Footwork', shortLabel: 'Movement / Footwork', group: 'Attribute Aspects (Named)', parentAttr: 'AGL' },
  { target: 'AGL_custom', label: 'AGL — Custom Aspect...', shortLabel: 'Custom AGL Aspect', group: 'Attribute Aspects (Named)', parentAttr: 'AGL', isCustom: true },

  // AWR Aspects
  { target: 'AWR_sight', label: 'AWR — Sight / Keen Eyesight', shortLabel: 'Sight', group: 'Attribute Aspects (Named)', parentAttr: 'AWR' },
  { target: 'AWR_hearing', label: 'AWR — Hearing / Directional Hearing', shortLabel: 'Hearing', group: 'Attribute Aspects (Named)', parentAttr: 'AWR' },
  { target: 'AWR_smell_taste', label: 'AWR — Smell & Taste', shortLabel: 'Smell & Taste', group: 'Attribute Aspects (Named)', parentAttr: 'AWR' },
  { target: 'AWR_memory', label: 'AWR — Memory', shortLabel: 'Memory', group: 'Attribute Aspects (Named)', parentAttr: 'AWR' },
  { target: 'AWR_alertness', label: 'AWR — Light Sleeper / Alertness', shortLabel: 'Alertness', group: 'Attribute Aspects (Named)', parentAttr: 'AWR' },
  { target: 'AWR_cognitive', label: 'AWR — Cognitive / Deduction', shortLabel: 'Cognitive / Deduction', group: 'Attribute Aspects (Named)', parentAttr: 'AWR' },
  { target: 'AWR_senses', label: 'AWR — Senses / General Perception', shortLabel: 'Senses', group: 'Attribute Aspects (Named)', parentAttr: 'AWR' },
  { target: 'AWR_custom', label: 'AWR — Custom Aspect...', shortLabel: 'Custom AWR Aspect', group: 'Attribute Aspects (Named)', parentAttr: 'AWR', isCustom: true },

  // WIL Aspects
  { target: 'WIL_persuasion', label: 'WIL — Persuasion / Social', shortLabel: 'Persuasion / Social', group: 'Attribute Aspects (Named)', parentAttr: 'WIL' },
  { target: 'WIL_intimidation', label: 'WIL — Intimidation / Presence', shortLabel: 'Intimidation / Presence', group: 'Attribute Aspects (Named)', parentAttr: 'WIL' },
  { target: 'WIL_appearance', label: 'WIL — Sex Appeal / Looks', shortLabel: 'Sex Appeal / Looks', group: 'Attribute Aspects (Named)', parentAttr: 'WIL' },
  { target: 'WIL_pain', label: 'WIL — Pain Resistance', shortLabel: 'Pain Resistance', group: 'Attribute Aspects (Named)', parentAttr: 'WIL' },
  { target: 'WIL_fear', label: 'WIL — Fear / Mental Strength', shortLabel: 'Fear / Mental Strength', group: 'Attribute Aspects (Named)', parentAttr: 'WIL' },
  { target: 'WIL_resist', label: 'WIL — Mental Resistance / Focus', shortLabel: 'Mental Resistance', group: 'Attribute Aspects (Named)', parentAttr: 'WIL' },
  { target: 'WIL_custom', label: 'WIL — Custom Aspect...', shortLabel: 'Custom WIL Aspect', group: 'Attribute Aspects (Named)', parentAttr: 'WIL', isCustom: true },

  // HLT Aspects
  { target: 'HLT_exertion', label: 'HLT — Exertion / Stamina', shortLabel: 'Exertion / Stamina', group: 'Attribute Aspects (Named)', parentAttr: 'HLT' },
  { target: 'HLT_healing', label: 'HLT — Healing / Recovery', shortLabel: 'Healing / Recovery', group: 'Attribute Aspects (Named)', parentAttr: 'HLT' },
  { target: 'HLT_resist', label: 'HLT — Disease & Toxin Resistance', shortLabel: 'Disease & Toxin Resist', group: 'Attribute Aspects (Named)', parentAttr: 'HLT' },
  { target: 'HLT_temperature', label: 'HLT — Cold / Heat Tolerance', shortLabel: 'Cold / Heat Tolerance', group: 'Attribute Aspects (Named)', parentAttr: 'HLT' },
  { target: 'HLT_custom', label: 'HLT — Custom Aspect...', shortLabel: 'Custom HLT Aspect', group: 'Attribute Aspects (Named)', parentAttr: 'HLT', isCustom: true },

  // POW Aspects
  { target: 'POW_projection', label: 'POW — Psionic / Magic Projection', shortLabel: 'Projection', group: 'Attribute Aspects (Named)', parentAttr: 'POW' },
  { target: 'POW_resist', label: 'POW — Resistance / Defense', shortLabel: 'Resistance / Defense', group: 'Attribute Aspects (Named)', parentAttr: 'POW' },
  { target: 'POW_sensory', label: 'POW — Sensory / Detection', shortLabel: 'Sensory / Detection', group: 'Attribute Aspects (Named)', parentAttr: 'POW' },
  { target: 'POW_custom', label: 'POW — Specialized Power Pool / Custom...', shortLabel: 'Specialized Power Pool', group: 'Attribute Aspects (Named)', parentAttr: 'POW', isCustom: true },

  { target: 'movement', label: 'Movement Speed (m/s)', shortLabel: 'Move Speed', group: 'Body & Mobility', unit: 'm/s' },
  { target: 'sizeLevel', label: 'Size Level', group: 'Body & Mobility' },
  { target: 'heightCm', label: 'Height', group: 'Body & Mobility', unit: 'cm' },
  { target: 'weightKg', label: 'Weight', group: 'Body & Mobility', unit: 'kg' },
  { target: 'dodge', label: 'Dodge Bonus', group: 'Combat & Defense' },
  { target: 'block', label: 'Block Bonus', group: 'Combat & Defense' },
  { target: 'punchDv', label: 'Punch Damage', group: 'Combat & Defense', unit: 'DV' },
  { target: 'kickDv', label: 'Kick Damage', group: 'Combat & Defense', unit: 'DV' },
  { target: 'exertionMax', label: 'Exertion Pool', group: 'Combat & Defense', unit: 'pts' },
  { target: 'soak_all', label: 'Soak — Entire Body', group: 'Armor & Soak' },
  { target: 'bt_all', label: 'B.T. — Entire Body', group: 'Armor & Soak' },
  { target: 'soak_head', label: 'Soak — Head', group: 'Armor & Soak' },
  { target: 'bt_head', label: 'B.T. — Head', group: 'Armor & Soak' },
  { target: 'soak_torso', label: 'Soak — Torso', group: 'Armor & Soak' },
  { target: 'bt_torso', label: 'B.T. — Torso', group: 'Armor & Soak' },
  { target: 'soak_abdomen', label: 'Soak — Abdomen', group: 'Armor & Soak' },
  { target: 'bt_abdomen', label: 'B.T. — Abdomen', group: 'Armor & Soak' },
  { target: 'soak_lArm', label: 'Soak — Left Arm', group: 'Armor & Soak' },
  { target: 'bt_lArm', label: 'B.T. — Left Arm', group: 'Armor & Soak' },
  { target: 'soak_rArm', label: 'Soak — Right Arm', group: 'Armor & Soak' },
  { target: 'bt_rArm', label: 'B.T. — Right Arm', group: 'Armor & Soak' },
  { target: 'soak_lLeg', label: 'Soak — Left Leg', group: 'Armor & Soak' },
  { target: 'bt_lLeg', label: 'B.T. — Left Leg', group: 'Armor & Soak' },
  { target: 'soak_rLeg', label: 'Soak — Right Leg', group: 'Armor & Soak' },
  { target: 'bt_rLeg', label: 'B.T. — Right Leg', group: 'Armor & Soak' },
  { target: 'apBudget', label: 'AP Budget Bonus', group: 'Points & Wealth', unit: 'AP' },
  { target: 'spBudget', label: 'SP Budget Bonus', group: 'Points & Wealth', unit: 'SP' },
  { target: 'asp', label: 'ASP Pool', group: 'Points & Wealth', unit: 'ASP' },
  { target: 'bankCr', label: 'Bank Credits', group: 'Points & Wealth', unit: 'Cr' },
  { target: 'incomeCr', label: 'Monthly Income', group: 'Points & Wealth', unit: 'Cr' },
  { target: 'goodsCr', label: 'Material Goods', group: 'Points & Wealth', unit: 'Cr' },
  { target: 'custom_attack', label: 'Custom Attack (DV)', shortLabel: 'Custom Attack', group: 'Custom Attacks & Stats', unit: 'DV' },
  { target: 'custom_stat', label: 'Custom Stat / Ability', shortLabel: 'Custom Stat', group: 'Custom Attacks & Stats' },
];

export interface CorpsAttrAspectGroup {
  attr: CharAttrKey;
  title: string;
  options: { target: TraitModTarget; label: string; isFull?: boolean; isCustom?: boolean }[];
}

export const CORPS_ATTR_ASPECT_GROUPS: CorpsAttrAspectGroup[] = [
  {
    attr: 'STR',
    title: 'Strength (STR)',
    options: [
      { target: 'STR', label: 'Full Attribute (STR)', isFull: true },
      { target: 'STR_upper_body', label: 'Upper Body / Punches' },
      { target: 'STR_grip', label: 'Grip / Holding' },
      { target: 'STR_legs', label: 'Legs / Kicks & Jumping' },
      { target: 'STR_throwing', label: 'Throwing' },
      { target: 'STR_lift', label: 'Lifting / Carrying' },
      { target: 'STR_lift_arms', label: 'Lifting (Arms Only)' },
      { target: 'STR_lift_legs', label: 'Lifting (Legs Only)' },
      { target: 'STR_damage', label: 'Damage Only (Melee/Unarmed)' },
      { target: 'STR_custom', label: 'Custom Aspect...', isCustom: true },
    ],
  },
  {
    attr: 'AGL',
    title: 'Agility (AGL)',
    options: [
      { target: 'AGL', label: 'Full Attribute (AGL)', isFull: true },
      { target: 'AGL_fine', label: 'Manual Dexterity / Fine Motor' },
      { target: 'AGL_contortion', label: 'Contortion / Escape' },
      { target: 'AGL_balance', label: 'Balance' },
      { target: 'AGL_offhand', label: 'Off-Hand (Ambidexterity)' },
      { target: 'AGL_reflexes', label: 'Combat Reflexes / Initiative' },
      { target: 'AGL_movement', label: 'Movement / Footwork' },
      { target: 'AGL_custom', label: 'Custom Aspect...', isCustom: true },
    ],
  },
  {
    attr: 'AWR',
    title: 'Awareness (AWR)',
    options: [
      { target: 'AWR', label: 'Full Attribute (AWR)', isFull: true },
      { target: 'AWR_sight', label: 'Sight / Keen Eyesight' },
      { target: 'AWR_hearing', label: 'Hearing / Directional Hearing' },
      { target: 'AWR_smell_taste', label: 'Smell & Taste' },
      { target: 'AWR_memory', label: 'Memory' },
      { target: 'AWR_alertness', label: 'Light Sleeper / Alertness' },
      { target: 'AWR_cognitive', label: 'Cognitive / Deduction' },
      { target: 'AWR_senses', label: 'Senses / General Perception' },
      { target: 'AWR_custom', label: 'Custom Aspect...', isCustom: true },
    ],
  },
  {
    attr: 'WIL',
    title: 'Willpower (WIL)',
    options: [
      { target: 'WIL', label: 'Full Attribute (WIL)', isFull: true },
      { target: 'WIL_persuasion', label: 'Persuasion / Social' },
      { target: 'WIL_intimidation', label: 'Intimidation / Presence' },
      { target: 'WIL_appearance', label: 'Sex Appeal / Looks' },
      { target: 'WIL_pain', label: 'Pain Resistance' },
      { target: 'WIL_fear', label: 'Fear / Mental Strength' },
      { target: 'WIL_resist', label: 'Mental Resistance / Focus' },
      { target: 'WIL_custom', label: 'Custom Aspect...', isCustom: true },
    ],
  },
  {
    attr: 'HLT',
    title: 'Health (HLT)',
    options: [
      { target: 'HLT', label: 'Full Attribute (HLT)', isFull: true },
      { target: 'HLT_exertion', label: 'Exertion / Stamina' },
      { target: 'HLT_healing', label: 'Healing / Recovery' },
      { target: 'HLT_resist', label: 'Disease & Toxin Resistance' },
      { target: 'HLT_temperature', label: 'Cold / Heat Tolerance' },
      { target: 'HLT_custom', label: 'Custom Aspect...', isCustom: true },
    ],
  },
  {
    attr: 'POW',
    title: 'Power (POW)',
    options: [
      { target: 'POW', label: 'Full Attribute (POW)', isFull: true },
      { target: 'POW_projection', label: 'Psionic / Magic Projection' },
      { target: 'POW_resist', label: 'Resistance / Defense' },
      { target: 'POW_sensory', label: 'Sensory / Detection' },
      { target: 'POW_custom', label: 'Specialized Power Pool / Custom...', isCustom: true },
    ],
  },
];

export function isCustomCorpsAspectTarget(target: TraitModTarget): boolean {
  return String(target).endsWith('_custom');
}

export function getParentAttrForTarget(target: TraitModTarget): CharAttrKey | null {
  const meta = TRAIT_MOD_TARGET_META.find((m) => m.target === target);
  return meta?.parentAttr ?? null;
}

export type TraitModValueMode = 'fixed' | 'attr' | 'apt' | 'power_pow';
export type TraitModDamageType = 'NL' | 'LT' | 'Comb';

export interface TraitModEvalContext {
  attrs?: Partial<Record<CharAttrKey, number>>;
  powerEffectivePow?: number;
}

export interface TraitStatModifier {
  id: string;
  target: TraitModTarget;
  delta: number;
  /** Optional custom name shown in the Attributes panel and skill dropdown */
  customLabel?: string;
  /** Allow selecting this specialized attribute attachment for skills (default true for sub-attributes) */
  allowForSkills?: boolean;
  /** How the numeric value is determined (defaults to 'fixed') */
  valueMode?: TraitModValueMode;
  /** Sign multiplier for dynamic valueMode (+1 or -1, defaults to +1) */
  sign?: 1 | -1;
  /** Referenced attribute for 'attr' / 'apt' value modes */
  attrRef?: CharAttrKey;
  /** Optional flat offset added after sign * base for dynamic value modes */
  offset?: number;
  /** Damage type for 'custom_attack' target */
  damageType?: TraitModDamageType;
  /** Optional unit label for 'custom_stat' target (e.g. 'm/s', 'AV', 'km') */
  customUnit?: string;
}

export interface AttachedCustomStatEntry {
  id: string;
  kind: 'attack' | 'stat';
  label: string;
  value: number;
  formulaLabel?: string;
  damageType?: TraitModDamageType;
  unit?: string;
  sourceKind: 'trait' | 'power';
  sourceId: string;
  sourceName: string;
  color: string;
}

export function resolveTraitModifierDelta(
  m: TraitStatModifier,
  ctx?: TraitModEvalContext
): number {
  if (!m.valueMode || m.valueMode === 'fixed') {
    return Number(m.delta) || 0;
  }
  const sign: 1 | -1 = m.sign === -1 ? -1 : 1;
  const offset = Number(m.offset) || 0;
  const attrKey: CharAttrKey = m.attrRef || 'POW';
  let base = 0;
  if (m.valueMode === 'power_pow') {
    base = Number(ctx?.powerEffectivePow ?? ctx?.attrs?.POW ?? 0) || 0;
  } else if (m.valueMode === 'attr') {
    base = Number(ctx?.attrs?.[attrKey] ?? 0) || 0;
  } else if (m.valueMode === 'apt') {
    base = Math.round((Number(ctx?.attrs?.[attrKey] ?? 0) || 0) / 4);
  }
  return Math.round((sign * base + offset) * 1000) / 1000;
}

export function formatTraitModFormula(m: TraitStatModifier): string {
  if (!m.valueMode || m.valueMode === 'fixed') {
    const deltaNum = Number(m.delta) || 0;
    return deltaNum >= 0 ? `+${deltaNum}` : `${deltaNum}`;
  }
  const signChar = m.sign === -1 ? '-' : '+';
  const attrKey: CharAttrKey = m.attrRef || 'POW';
  const baseName =
    m.valueMode === 'power_pow'
      ? 'Eff. POW'
      : m.valueMode === 'apt'
        ? `${attrKey} Apt`
        : attrKey;
  const offset = Number(m.offset) || 0;
  const offsetPart =
    offset > 0 ? ` + ${offset}` : offset < 0 ? ` - ${Math.abs(offset)}` : '';
  return `${signChar}${baseName}${offsetPart}`;
}

export function formatTraitModChip(
  m: TraitStatModifier,
  ctx?: TraitModEvalContext
): string {
  const normalizedTarget: TraitModTarget =
    (m.target as string) === 'HLT_movement' ? 'HLT_exertion' : m.target;
  const isDynamic = Boolean(m.valueMode && m.valueMode !== 'fixed');
  const formulaStr = formatTraitModFormula(m);
  const resolved = ctx ? resolveTraitModifierDelta(m, ctx) : null;

  if (normalizedTarget === 'custom_attack') {
    const lbl = m.customLabel?.trim() || 'Custom Attack';
    const dmgType = m.damageType || 'NL';
    if (isDynamic) {
      const valText =
        resolved !== null
          ? `${resolved} DV [${formulaStr}]`
          : `${formulaStr} DV`;
      return `${lbl}: ${valText} (${dmgType})`;
    }
    return `${lbl}: ${Number(m.delta) || 0} DV (${dmgType})`;
  }

  if (normalizedTarget === 'custom_stat') {
    const lbl = m.customLabel?.trim() || 'Custom Stat';
    const unitPart = m.customUnit?.trim() ? ` ${m.customUnit.trim()}` : '';
    if (isDynamic) {
      const valText =
        resolved !== null
          ? `${resolved}${unitPart} [${formulaStr}]`
          : `${formulaStr}${unitPart}`;
      return `${lbl}: ${valText}`;
    }
    return `${lbl}: ${Number(m.delta) || 0}${unitPart}`;
  }

  const valPart =
    isDynamic && resolved !== null
      ? `${formulaStr} (=${resolved >= 0 ? `+${resolved}` : resolved})`
      : formulaStr;
  const meta = TRAIT_MOD_TARGET_META.find((t) => t.target === normalizedTarget);
  if (meta?.parentAttr) {
    const aspectName = m.customLabel?.trim() || meta.shortLabel || meta.label;
    return `${valPart} ${meta.parentAttr} (${aspectName})`;
  }
  if ((normalizedTarget as string) in { STR: 1, AGL: 1, AWR: 1, WIL: 1, HLT: 1, POW: 1 }) {
    return `${valPart} ${normalizedTarget}${m.customLabel?.trim() ? ` (${m.customLabel.trim()})` : ''}`;
  }
  const unit = meta?.unit ? ` ${meta.unit}` : '';
  return `${valPart}${unit} ${m.customLabel?.trim() || meta?.shortLabel || meta?.label || normalizedTarget}`;
}

export interface AttrSubAttachment {
  id: string;
  sourceKind: 'trait' | 'power';
  sourceId: string;
  sourceName: string;
  parentAttr: CharAttrKey;
  target: TraitModTarget;
  label: string;
  delta: number;
  effectiveValue: number;
  effectiveApt: number;
  color: string;
  allowForSkills: boolean;
}

export interface TraitModEntry {
  total: number;
  color: string;
  sources: { traitId: string; traitName: string; delta: number; color: string; sourceKind?: 'trait' | 'power'; customLabel?: string }[];
}

export interface AttackFormulaConfig {
  label?: string;
  baseMode: 'attr' | 'flat' | 'punch';
  attr?: CharAttrKey;
  flatBase?: number;
  preAdd: number;
  op: 'none' | 'multiply' | 'divide';
  factor: number;
  roundMode: 'nearest' | 'floor' | 'ceil';
  postAdd: number;
  /** Optional Dual DV display (e.g. 4/3DV or +3/+2) */
  dualEnabled?: boolean;
  secondaryPostAdd?: number;
  dualDisplayStyle?: 'total' | 'signed';
  unit: string;
}

export function evalAttackFormula(
  cfg: AttackFormulaConfig,
  attrs: Record<CharAttrKey, number>,
  extraPreAdd = 0,
  punchDvBase = 0
): {
  baseVal: number;
  sumBeforeOp: number;
  rawAfterOp: number;
  rounded: number;
  total: number;
  secondaryTotal?: number;
  displayText: string;
  formulaText: string;
} {
  const baseVal =
    cfg.baseMode === 'flat'
      ? Number(cfg.flatBase) || 0
      : cfg.baseMode === 'punch'
        ? Math.max(0, Math.round(Number(punchDvBase) || 0))
        : Math.max(0, Math.round(Number(attrs[cfg.attr || 'STR']) || 0));
  const preAdd = Number(cfg.preAdd) || 0;
  const sumBeforeOp = baseVal + preAdd + extraPreAdd;
  const factor = Math.max(0.01, Number(cfg.factor) || 1);
  const rawAfterOp =
    cfg.op === 'multiply'
      ? sumBeforeOp * factor
      : cfg.op === 'divide'
        ? sumBeforeOp / factor
        : sumBeforeOp;
  const rounded =
    cfg.roundMode === 'floor'
      ? Math.floor(rawAfterOp)
      : cfg.roundMode === 'ceil'
        ? Math.ceil(rawAfterOp)
        : Math.round(rawAfterOp);
  const postAdd = Number(cfg.postAdd) || 0;
  const total = rounded + postAdd;
  const dualEnabled = Boolean(cfg.dualEnabled);
  const secPostAdd = Number(cfg.secondaryPostAdd ?? postAdd) || 0;
  const secondaryTotal = dualEnabled ? rounded + secPostAdd : undefined;

  const baseName =
    cfg.baseMode === 'flat'
      ? `${baseVal}`
      : cfg.baseMode === 'punch'
        ? `Punch(${baseVal})`
        : `${cfg.attr || 'STR'}(${baseVal})`;
  const totalPre = preAdd + extraPreAdd;
  const preStr = totalPre !== 0 ? `${totalPre > 0 ? ' + ' : ' − '}${Math.abs(totalPre)}` : '';
  const coreStr = totalPre !== 0 && cfg.op !== 'none' ? `(${baseName}${preStr})` : `${baseName}${preStr}`;
  const opStr = cfg.op === 'multiply' ? ` × ${factor}` : cfg.op === 'divide' ? ` ÷ ${factor}` : '';
  const unitClean = cfg.unit?.trim() || '';
  const unitSuffix = unitClean ? (unitClean.toUpperCase() === 'DV' ? 'DV' : ` ${unitClean}`) : '';

  const fmtSigned = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
  let displayText: string;
  if (dualEnabled && secondaryTotal !== undefined) {
    if (cfg.dualDisplayStyle === 'signed') {
      displayText = `${fmtSigned(total)}/${fmtSigned(secondaryTotal)}`;
    } else {
      displayText = `${total}/${secondaryTotal}${unitSuffix}`;
    }
  } else {
    displayText = `${total}${unitSuffix}`;
  }

  const postStr = dualEnabled
    ? ` + (${fmtSigned(postAdd)}/${fmtSigned(secPostAdd)})`
    : postAdd !== 0
      ? `${postAdd > 0 ? ' + ' : ' − '}${Math.abs(postAdd)}`
      : '';
  const formulaText = `${coreStr}${opStr}${postStr} = ${displayText}`;

  return { baseVal, sumBeforeOp, rawAfterOp, rounded, total, secondaryTotal, displayText, formulaText };
}

export const DEFAULT_TRAIT_HIGHLIGHT_COLOR = '#16a34a';

export interface CharAdvDisad {
  id: string;
  name: string;
  ap: number;
  sp: number;
  note?: string;
  modifiers?: TraitStatModifier[];
  highlightColor?: string;
  /** Lock trait to top of list in user's custom order (excluded from auto-sorting) */
  pinned?: boolean;
}

export interface CorpsTraitPreset {
  id: string;
  name: string;
  kind: 'advantage' | 'disadvantage' | 'variable';
  category: 'core' | 'expansion' | 'supplement';
  group: string;
  defaultAp: number;
  defaultSp: number;
  summary: string;
  defaultMods?: Array<{ target: TraitModTarget; value: number; note?: string }>;
}

/**
 * CRITICAL SIGN CONVENTION (matches CORPS Sheet & Lu Hon-Wo):
 *   remainingAp = totalApBudget - attrApSpent - advApSum
 *   remainingSp = totalSpBudget - advSpSum - skillCostSum - skillMiscSum
 * Therefore:
 *   POSITIVE AP/SP = COST (Advantage)
 *   NEGATIVE AP/SP = BONUS POINTS GRANTED (Disadvantage)
 */
export const CORPS_TRAITS_CATALOG: CorpsTraitPreset[] = [
  // ── CORPS 2ND ED CORE BOOK TRAITS ──────────────────────────────────────────
  { id: 'tr_auth_res', name: 'Authority (Reasonable)', kind: 'advantage', category: 'core', group: 'Social & Duty', defaultAp: 0, defaultSp: 1, summary: 'Legal/official sanction with cause (requires Duty).' },
  { id: 'tr_auth_unres', name: 'Authority (Unreasonable)', kind: 'advantage', category: 'core', group: 'Social & Duty', defaultAp: 0, defaultSp: 2, summary: 'Broad warrantless authority (requires Duty).' },
  { id: 'tr_background', name: 'Background (Written History)', kind: 'disadvantage', category: 'core', group: 'Background', defaultAp: 0, defaultSp: -5, summary: '1 AP or SP per 100 words + 2 for character sketch (negative = bonus).' },
  { id: 'tr_contact_1', name: 'Contact-1', kind: 'advantage', category: 'core', group: 'Social & Duty', defaultAp: 0, defaultSp: 5, summary: 'Acquaintance willing to do minor low-risk favors (+5 SP/lvl).' },
  { id: 'tr_contact_2', name: 'Contact-2', kind: 'advantage', category: 'core', group: 'Social & Duty', defaultAp: 0, defaultSp: 10, summary: 'Friend willing to take moderate reprimand risk (+5 SP/lvl).' },
  { id: 'tr_contact_3', name: 'Contact-3', kind: 'advantage', category: 'core', group: 'Social & Duty', defaultAp: 0, defaultSp: 15, summary: 'Close friend risking job for rare major favors (+5 SP/lvl).' },
  { id: 'tr_dep_1', name: 'Dependence (Physical/Psych)', kind: 'disadvantage', category: 'core', group: 'Physical & Health', defaultAp: 0, defaultSp: -5, summary: 'Need/addiction granting 5 AP or SP (−10 if +2/day).' },
  { id: 'tr_destiny', name: 'Destiny', kind: 'disadvantage', category: 'core', group: 'Background', defaultAp: -25, defaultSp: 0, summary: 'Inescapable appointment with fate (−25 AP or SP gained).' },
  { id: 'tr_duty', name: 'Duty Package', kind: 'variable', category: 'core', group: 'Social & Duty', defaultAp: 0, defaultSp: 0, summary: 'Balanced organizational obligations & perks.' },
  { id: 'tr_enemy_1', name: 'Enemies-1', kind: 'disadvantage', category: 'core', group: 'Social & Duty', defaultAp: 0, defaultSp: -5, summary: 'Group keeping a file on you (−5 AP or SP/lvl).' },
  { id: 'tr_enemy_2', name: 'Enemies-2', kind: 'disadvantage', category: 'core', group: 'Social & Duty', defaultAp: 0, defaultSp: -10, summary: 'Active hostile foe seeking to hinder you (−5 AP or SP/lvl).' },
  { id: 'tr_enemy_3', name: 'Enemies-3', kind: 'disadvantage', category: 'core', group: 'Social & Duty', defaultAp: 0, defaultSp: -15, summary: 'Capture-on-sight priority enemy (−5 AP or SP/lvl).' },
  { id: 'tr_extra_limb_manip', name: 'Extra Limb (Manipulation)', kind: 'advantage', category: 'core', group: 'Physical & Health', defaultAp: 5, defaultSp: 0, summary: 'Basic p.20: Extra limb usable for manipulation (+5 AP; add +5 AP for STR and/or +5 AP for locomotion).' },
  { id: 'tr_extra_limb_full', name: 'Extra Limb (Full: Manip+STR+Move)', kind: 'advantage', category: 'core', group: 'Physical & Health', defaultAp: 15, defaultSp: 0, summary: 'Basic p.20: Full extra limb with manipulation, STR, and locomotion (+15 AP).' },
  { id: 'tr_fame_pos', name: 'Fame (+1)', kind: 'advantage', category: 'core', group: 'Social & Duty', defaultAp: 2, defaultSp: 0, summary: 'Public recognition (+1 Influence, +2 AP or SP/lvl).' },
  { id: 'tr_fame_neg', name: 'Fame (-1 Infamy)', kind: 'disadvantage', category: 'core', group: 'Social & Duty', defaultAp: -2, defaultSp: 0, summary: 'Bad reputation (−2 AP or SP/lvl gained).' },
  { id: 'tr_frail_1', name: 'Frailness-1 (×1.1)', kind: 'disadvantage', category: 'core', group: 'Physical & Health', defaultAp: -5, defaultSp: 0, summary: '+0.1 damage taken multiplier & +1 Drug/Alcohol Diff per lvl (−5 AP or SP/lvl).' },
  { id: 'tr_habit', name: 'Habitual Behavior', kind: 'disadvantage', category: 'core', group: 'Psychological', defaultAp: 0, defaultSp: -3, summary: 'Unconscious tell (+2 Diff to blend/disguise, −3 SP).' },
  { id: 'tr_immort_lim', name: 'Immortality (Limited)', kind: 'advantage', category: 'core', group: 'Physical & Health', defaultAp: 50, defaultSp: 0, summary: 'No aging & slow limb regen (10× heal time); requires periodic renewal (+50 AP).' },
  { id: 'tr_immort_perm', name: 'Immortality (Permanent)', kind: 'advantage', category: 'core', group: 'Physical & Health', defaultAp: 100, defaultSp: 0, summary: 'Basic p.22: Permanent agelessness & regrows lost body parts in 10× injury heal time (+100 AP).' },
  { id: 'tr_inheritance', name: 'Inheritance', kind: 'advantage', category: 'core', group: 'Wealth & Social', defaultAp: 0, defaultSp: 5, summary: 'Basic p.22: Inherited property/title/trust fund (+5 SP+ depending on value & restrictions).' },
  { id: 'tr_luck_good', name: 'Good Luck', kind: 'advantage', category: 'core', group: 'Metaphysical', defaultAp: 5, defaultSp: 0, summary: 'Rounding, ties & random luck go your way (+5 AP).' },
  { id: 'tr_luck_bad', name: 'Bad Luck', kind: 'disadvantage', category: 'core', group: 'Metaphysical', defaultAp: -5, defaultSp: 0, summary: 'Rounding & random disasters hit you first (−5 AP gained).' },
  { id: 'tr_nat_apt', name: 'Natural Aptitude', kind: 'advantage', category: 'core', group: 'Attributes & Skills', defaultAp: 10, defaultSp: 0, summary: 'Halves cost (round up) of 1 Attribute or Primary skill (+10 AP).' },
  { id: 'tr_nat_deb', name: 'Natural Debility', kind: 'disadvantage', category: 'core', group: 'Attributes & Skills', defaultAp: -20, defaultSp: 0, summary: 'Doubles cost of 1 Attribute or Primary skill (−20 AP or SP gained).' },
  { id: 'tr_noncombat', name: 'Non-combatant', kind: 'disadvantage', category: 'core', group: 'Attributes & Skills', defaultAp: 0, defaultSp: -5, summary: 'No weapon/combat skills above Aptitude at start (−5 SP gained).' },
  { id: 'tr_pain_tol', name: 'Pain Tolerance', kind: 'advantage', category: 'core', group: 'Physical & Health', defaultAp: 5, defaultSp: 0, summary: 'Single flat advantage (+5 AP). Ignore non-lethal damage/impairment per hit up to WIL Aptitude.' },
  { id: 'tr_papers', name: 'False Papers / Permits', kind: 'advantage', category: 'core', group: 'Social & Duty', defaultAp: 0, defaultSp: 4, summary: 'Forged ID/passport/permit costing Influence level in SP.' },
  { id: 'tr_phys_ad', name: 'Physical Advantage', kind: 'advantage', category: 'core', group: 'Physical & Health', defaultAp: 5, defaultSp: 0, summary: '+2 bonus in one specific aspect of an Attribute (+5 AP).' },
  {
    id: 'tr_phys_ambidext',
    name: 'Physical Ad: Ambidexterity',
    kind: 'advantage',
    category: 'core',
    group: 'Physical & Health',
    defaultAp: 5,
    defaultSp: 0,
    summary: 'Basic p.24: Physical Advantage (+5 AP). Negates up to +2 off-hand Diff (melee/ranged), +1 unarmed/block Diff, −2 STR off-hand throw, & dominant-side longarm side-arc penalty.',
    defaultMods: [{ target: 'AGL_offhand', value: 2, note: 'Ambidexterity (CORPS p. 24)' }],
  },
  { id: 'tr_phys_lim_2', name: 'Physical Limitation-2', kind: 'disadvantage', category: 'core', group: 'Physical & Health', defaultAp: -4, defaultSp: 0, summary: 'Partial impairment subtracting from specific tasks (−2 AP or SP/lvl).' },
  { id: 'tr_psych_1', name: 'Psych Lim-1 (Personality)', kind: 'disadvantage', category: 'core', group: 'Psychological', defaultAp: 0, defaultSp: -2, summary: 'Minor quirk (−2 AP/SP per lvl). Expansion p.6: resist with WIL test at Diff WIL + Level; Phobias add +1 Fear Rating.' },
  { id: 'tr_psych_2', name: 'Psych Lim-2 (Bias)', kind: 'disadvantage', category: 'core', group: 'Psychological', defaultAp: 0, defaultSp: -4, summary: 'Strong bias/compulsion (−2 AP/SP per lvl). Expansion p.6: resist with WIL test at Diff WIL + Level; Phobias add +1 Fear Rating.' },
  { id: 'tr_psych_3', name: 'Psych Lim-3 (Phobia/Fixation)', kind: 'disadvantage', category: 'core', group: 'Psychological', defaultAp: 0, defaultSp: -6, summary: 'Borderline psychosis (−2 AP/SP per lvl). Expansion p.6: resist with WIL test at Diff WIL + Level; Phobias add +1 Fear Rating.' },
  { id: 'tr_size_inc', name: 'Size +1 (Large)', kind: 'advantage', category: 'core', group: 'Physical & Health', defaultAp: 5, defaultSp: 0, summary: '+5 AP/lvl. ×1.5 mass & +1 melee reach/lvl; per 2 lvls: −1 Diff to be hit, +1 max move, +1m height, fills hex; per 4 lvls: +1 hex reach.' },
  { id: 'tr_size_dec', name: 'Size -1 (Small)', kind: 'variable', category: 'core', group: 'Physical & Health', defaultAp: 5, defaultSp: 0, summary: '+5 AP/lvl. ×0.5 mass, −1 reach, −1 max move, +1 Diff to be hit/lvl; per 2 lvls: half height/length.' },
  { id: 'tr_tough_1', name: 'Toughness-1 (×0.9)', kind: 'advantage', category: 'core', group: 'Physical & Health', defaultAp: 5, defaultSp: 0, summary: '−0.1 damage taken multiple & −1 Drug/Alcohol Diff per lvl (+5 AP/SP first lvl, doubles).' },
  { id: 'tr_trick', name: 'Trick', kind: 'advantage', category: 'core', group: 'Attributes & Skills', defaultAp: 0, defaultSp: 5, summary: 'Reliable minor talent (+1 situational mod, +5 AP or SP).' },
  { id: 'tr_vuln_1', name: 'Vulnerability-1 (NL)', kind: 'disadvantage', category: 'core', group: 'Physical & Health', defaultAp: -2, defaultSp: 0, summary: 'Allergy/susceptibility causing NL damage (−2 AP/SP per lvl, −5 for Lethal).' },
  { id: 'tr_wealth_pos', name: 'Social Status / Extra Savings', kind: 'advantage', category: 'core', group: 'Wealth & Social', defaultAp: 5, defaultSp: 0, summary: 'Core book extra savings or social status bump.' },

  // ── CORPS RULES EXPANSION (pp. 1–8) ────────────────────────────────────────
  { id: 'exp_accel_tol', name: 'Acceleration Tolerance', kind: 'advantage', category: 'expansion', group: 'Physical & Health', defaultAp: 2, defaultSp: 0, summary: 'Exp p.1: Add WIL Aptitude to HLT when resisting high-G acceleration blackouts (+2 AP).' },

  { id: 'exp_app_n3', name: 'Appearance (-3 Hideous)', kind: 'disadvantage', category: 'expansion', group: 'Social & Duty', defaultAp: -15, defaultSp: 0, summary: 'Exp p.1: −3 WIL for sex appeal / attractiveness tests (−15 AP).' },
  { id: 'exp_app_n2', name: 'Appearance (-2 Ugly)', kind: 'disadvantage', category: 'expansion', group: 'Social & Duty', defaultAp: -10, defaultSp: 0, summary: 'Exp p.1: −2 WIL for sex appeal / attractiveness tests (−10 AP).' },
  { id: 'exp_app_n1', name: 'Appearance (-1 Plain)', kind: 'disadvantage', category: 'expansion', group: 'Social & Duty', defaultAp: -5, defaultSp: 0, summary: 'Exp p.1: −1 WIL for sex appeal / attractiveness tests (−5 AP).' },
  { id: 'exp_app_p1', name: 'Appearance (+1 Attractive)', kind: 'advantage', category: 'expansion', group: 'Social & Duty', defaultAp: 5, defaultSp: 0, summary: 'Exp p.1: +1 WIL for sex appeal / attractiveness tests (+5 AP).' },
  { id: 'exp_app_p2', name: 'Appearance (+2 Striking)', kind: 'advantage', category: 'expansion', group: 'Social & Duty', defaultAp: 10, defaultSp: 0, summary: 'Exp p.1: +2 WIL for sex appeal / attractiveness tests (+10 AP).' },
  { id: 'exp_app_p3', name: 'Appearance (+3 Gorgeous)', kind: 'advantage', category: 'expansion', group: 'Social & Duty', defaultAp: 15, defaultSp: 0, summary: 'Exp p.1: +3 WIL for sex appeal / attractiveness tests (+15 AP).' },

  { id: 'exp_crim_served', name: 'Criminal Record (Served Time)', kind: 'disadvantage', category: 'expansion', group: 'Social & Duty', defaultAp: 0, defaultSp: -10, summary: 'Exp p.1: Law enforcement Enemy Lvl 2 max; background checks flag felony (−10 AP/SP).' },
  { id: 'exp_crim_wanted', name: 'Criminal Record (Wanted/Escaped)', kind: 'disadvantage', category: 'expansion', group: 'Social & Duty', defaultAp: 0, defaultSp: -15, summary: 'Exp p.1: Law enforcement Enemy Lvl 3+ active manhunt (−15+ AP/SP).' },

  { id: 'exp_secret_1', name: 'Dark Secret (Lvl 1)', kind: 'disadvantage', category: 'expansion', group: 'Background', defaultAp: 0, defaultSp: -5, summary: 'Exp p.1: Embarrassing/minor blackmail secret (−5 AP/SP).' },
  { id: 'exp_secret_2', name: 'Dark Secret (Lvl 2)', kind: 'disadvantage', category: 'expansion', group: 'Background', defaultAp: 0, defaultSp: -10, summary: 'Exp p.1: Career-ruining or criminal secret (−10 AP/SP).' },
  { id: 'exp_secret_3', name: 'Dark Secret (Lvl 3)', kind: 'disadvantage', category: 'expansion', group: 'Background', defaultAp: 0, defaultSp: -15, summary: 'Exp p.1: Imprisonment or life-threatening secret (−15 AP/SP).' },
  { id: 'exp_secret_4', name: 'Dark Secret (Lvl 4)', kind: 'disadvantage', category: 'expansion', group: 'Background', defaultAp: 0, defaultSp: -20, summary: 'Exp p.1: Immediate death/execution if revealed (−20 AP/SP).' },

  { id: 'exp_regen_1', name: 'Enhanced Regeneration (Normal)', kind: 'advantage', category: 'expansion', group: 'Physical & Health', defaultAp: 20, defaultSp: 0, summary: 'Exp p.2: Recover Exertion HLT/min, NL HLT/hr, Lethal/Attr HLT/week; regrow minor parts (+20 AP).' },
  { id: 'exp_regen_2', name: 'Enhanced Regeneration (Super)', kind: 'advantage', category: 'expansion', group: 'Physical & Health', defaultAp: 40, defaultSp: 0, summary: 'Exp p.2: Recover Exertion HLT/sec, NL HLT/min, Lethal/Attr HLT/day; regrow limbs (+40 AP).' },
  { id: 'exp_regen_3', name: 'Enhanced Regeneration (Meta)', kind: 'advantage', category: 'expansion', group: 'Physical & Health', defaultAp: 60, defaultSp: 0, summary: 'Exp p.2: Recover Exertion & NL HLT/sec, Lethal/Attr HLT/hr (+60 AP).' },
  { id: 'exp_regen_4', name: 'Enhanced Regeneration (Semi-Divine)', kind: 'advantage', category: 'expansion', group: 'Physical & Health', defaultAp: 80, defaultSp: 0, summary: 'Exp p.2: Recover Exertion & NL HLT/sec, Lethal/Attr HLT/min (+80 AP).' },
  { id: 'exp_regen_5', name: 'Enhanced Regeneration (Divine)', kind: 'advantage', category: 'expansion', group: 'Physical & Health', defaultAp: 100, defaultSp: 0, summary: 'Exp p.2: Recover Exertion, NL & Lethal/Attr HLT/sec; survives massive trauma (+100 AP).' },

  { id: 'exp_flash_1', name: 'Flashbacks (Minor)', kind: 'disadvantage', category: 'expansion', group: 'Psychological', defaultAp: 0, defaultSp: -5, summary: 'Exp p.2: Triggered vivid memory; resist WIL test at Diff WIL + 1 (−5 AP/SP).' },
  { id: 'exp_flash_2', name: 'Flashbacks (Major)', kind: 'disadvantage', category: 'expansion', group: 'Psychological', defaultAp: 0, defaultSp: -10, summary: 'Exp p.2: Disruptive episode; resist WIL test at Diff WIL + 3 (−10 AP/SP).' },
  { id: 'exp_flash_3', name: 'Flashbacks (Severe)', kind: 'disadvantage', category: 'expansion', group: 'Psychological', defaultAp: 0, defaultSp: -15, summary: 'Exp p.2: Incapacitating hallucination; resist WIL test at Diff WIL + 5 (−15 AP/SP).' },

  { id: 'exp_hw_obese', name: 'Height & Weight: Obese (+200%)', kind: 'disadvantage', category: 'expansion', group: 'Height & Weight', defaultAp: -80, defaultSp: -20, summary: 'Exp p.3: +200% normal weight (−80 AP / −20 SP). Buy Toughness/Frailness separately.' },
  { id: 'exp_hw_huge', name: 'Height & Weight: Huge (+100%)', kind: 'disadvantage', category: 'expansion', group: 'Height & Weight', defaultAp: -40, defaultSp: -10, summary: 'Exp p.3: +100% normal weight (−40 AP / −10 SP). Buy Toughness/Frailness separately.' },
  { id: 'exp_hw_fat', name: 'Height & Weight: Fat (+50%)', kind: 'disadvantage', category: 'expansion', group: 'Height & Weight', defaultAp: -20, defaultSp: -5, summary: 'Exp p.3: +50% normal weight (−20 AP / −5 SP). Buy Toughness/Frailness separately.' },
  { id: 'exp_hw_plump', name: 'Height & Weight: Plump (+30%)', kind: 'disadvantage', category: 'expansion', group: 'Height & Weight', defaultAp: -12, defaultSp: -3, summary: 'Exp p.3: +30% normal weight (−12 AP / −3 SP).' },
  { id: 'exp_hw_slim', name: 'Height & Weight: Slim (-20%)', kind: 'disadvantage', category: 'expansion', group: 'Height & Weight', defaultAp: -8, defaultSp: -2, summary: 'Exp p.3: −20% normal weight (−8 AP / −2 SP).' },
  { id: 'exp_hw_thin', name: 'Height & Weight: Thin (-30%)', kind: 'disadvantage', category: 'expansion', group: 'Height & Weight', defaultAp: -12, defaultSp: -3, summary: 'Exp p.3: −30% normal weight (−12 AP / −3 SP).' },
  { id: 'exp_hw_skinny', name: 'Height & Weight: Skinny (-40%)', kind: 'disadvantage', category: 'expansion', group: 'Height & Weight', defaultAp: -16, defaultSp: -4, summary: 'Exp p.3: −40% normal weight (−16 AP / −4 SP).' },
  { id: 'exp_hw_anorexic', name: 'Height & Weight: Anorexic (-50%)', kind: 'disadvantage', category: 'expansion', group: 'Height & Weight', defaultAp: -20, defaultSp: -5, summary: 'Exp p.3: −50% normal weight (−20 AP / −5 SP).' },

  { id: 'exp_imm_common', name: 'Immunity (Common / Poison / Alcohol)', kind: 'advantage', category: 'expansion', group: 'Physical & Health', defaultAp: 5, defaultSp: 0, summary: 'Exp p.3: Immune to common viral/influenza, alcohol, or one specific poison (+5 AP).' },
  { id: 'exp_imm_rare', name: 'Immunity (Rare / Deadly Disease)', kind: 'advantage', category: 'expansion', group: 'Physical & Health', defaultAp: 10, defaultSp: 0, summary: 'Exp p.3: Immune to rabies or rare deadly disease/toxin (+10 AP).' },

  { id: 'exp_longevity', name: 'Longevity / Slowed Aging', kind: 'advantage', category: 'expansion', group: 'Physical & Health', defaultAp: 25, defaultSp: 0, summary: 'Exp p.3: Age at half normal rate; lose half AP/SP on failed aging rolls (+25 AP).' },

  { id: 'exp_meta_lucid', name: 'Metaphysical Adv: Lucid Dreams', kind: 'advantage', category: 'expansion', group: 'Metaphysical', defaultAp: 5, defaultSp: 0, summary: 'Exp p.4: Conscious control of dreams & dream-plane resistance (+5 AP).' },
  { id: 'exp_meta_guardian', name: 'Metaphysical Adv: Guardian Angel', kind: 'advantage', category: 'expansion', group: 'Metaphysical', defaultAp: 5, defaultSp: 0, summary: 'Exp p.4: Subtle protective providence in lethal crises (+5 AP).' },
  { id: 'exp_meta_animal', name: 'Metaphysical Adv: Animal Empathy', kind: 'advantage', category: 'expansion', group: 'Metaphysical', defaultAp: 5, defaultSp: 0, summary: 'Exp p.4: Intuitive rapport and calming presence with animals (+5 AP).' },
  { id: 'exp_meta_sensitive', name: 'Metaphysical Adv: Sensitive', kind: 'advantage', category: 'expansion', group: 'Metaphysical', defaultAp: 5, defaultSp: 0, summary: 'Exp p.4: Sense supernatural/psychic presences and echoes (+5 AP).' },
  { id: 'exp_meta_aura', name: 'Metaphysical Adv: Aura of Power', kind: 'advantage', category: 'expansion', group: 'Metaphysical', defaultAp: 5, defaultSp: 0, summary: 'Exp p.4: Commanding metaphysical presence noticed by sensitives (+5 AP).' },

  { id: 'exp_mlim_creepy', name: 'Metaphysical Lim: Creepy (Lvl 1)', kind: 'disadvantage', category: 'expansion', group: 'Metaphysical', defaultAp: 0, defaultSp: -2, summary: 'Exp p.4: Unnerving aura around animals/people (−2 AP/SP per lvl, max 5).' },
  { id: 'exp_mlim_tainted', name: 'Metaphysical Lim: Tainted (Lvl 1)', kind: 'disadvantage', category: 'expansion', group: 'Metaphysical', defaultAp: 0, defaultSp: -2, summary: 'Exp p.4: Dark/corrupted resonance detected by sensitives (−2 AP/SP per lvl, max 5).' },
  { id: 'exp_mlim_haunted', name: 'Metaphysical Lim: Haunted (Lvl 1)', kind: 'disadvantage', category: 'expansion', group: 'Metaphysical', defaultAp: 0, defaultSp: -2, summary: 'Exp p.4: Followed by minor spirits/phenomena (−2 AP/SP per lvl, max 5).' },
  { id: 'exp_mlim_attractor', name: 'Metaphysical Lim: Attractor (Lvl 1)', kind: 'disadvantage', category: 'expansion', group: 'Metaphysical', defaultAp: 0, defaultSp: -2, summary: 'Exp p.4: Draws weirdness and supernatural encounters (−2 AP/SP per lvl, max 5).' },
  { id: 'exp_mlim_marked', name: 'Metaphysical Lim: Marked (Lvl 1)', kind: 'disadvantage', category: 'expansion', group: 'Metaphysical', defaultAp: 0, defaultSp: -4, summary: 'Exp p.4: Unmistakable mystical mark/brand; double value (−4 AP/SP per lvl, max 5).' },

  { id: 'exp_padv_night', name: 'Physical Adv: Night Vision', kind: 'advantage', category: 'expansion', group: 'Physical & Health', defaultAp: 5, defaultSp: 0, summary: 'Exp p.4: Reduced low-light penalties (+2 effective vision in dim light, +5 AP).' },
  { id: 'exp_padv_hear', name: 'Physical Adv: Directional Hearing', kind: 'advantage', category: 'expansion', group: 'Physical & Health', defaultAp: 5, defaultSp: 0, summary: 'Exp p.4: Pinpoint sound origin accurately (+5 AP).' },
  { id: 'exp_padv_joint', name: 'Physical Adv: Double Jointed', kind: 'advantage', category: 'expansion', group: 'Physical & Health', defaultAp: 5, defaultSp: 0, summary: 'Exp p.4: +2 escape/contortion/tight spaces (+5 AP).' },
  { id: 'exp_padv_reflex', name: 'Physical Adv: Combat Reflexes', kind: 'advantage', category: 'expansion', group: 'Physical & Health', defaultAp: 5, defaultSp: 0, summary: 'Exp p.4: Fast combat reaction/initiative edge (+5 AP).' },
  { id: 'exp_padv_periph', name: 'Physical Adv: Good Peripheral Vision', kind: 'advantage', category: 'expansion', group: 'Physical & Health', defaultAp: 5, defaultSp: 0, summary: 'Exp p.4: Wide field of view against flanking/ambush (+5 AP).' },
  { id: 'exp_padv_dir', name: 'Physical Adv: Direction Sense', kind: 'advantage', category: 'expansion', group: 'Physical & Health', defaultAp: 5, defaultSp: 0, summary: 'Exp p.4: Intuitive sense of north and orientation (+5 AP).' },
  { id: 'exp_padv_dist', name: 'Physical Adv: Distance Sense', kind: 'advantage', category: 'expansion', group: 'Physical & Health', defaultAp: 5, defaultSp: 0, summary: 'Exp p.4: Accurately judge ranges and dimensions (+5 AP).' },
  { id: 'exp_padv_pitch', name: 'Physical Adv: Perfect Pitch', kind: 'advantage', category: 'expansion', group: 'Physical & Health', defaultAp: 5, defaultSp: 0, summary: 'Exp p.4: Exact tone/frequency recognition (+5 AP).' },
  { id: 'exp_padv_time', name: 'Physical Adv: Time Sense', kind: 'advantage', category: 'expansion', group: 'Physical & Health', defaultAp: 5, defaultSp: 0, summary: 'Exp p.4: Accurate internal clock without a timepiece (+5 AP).' },
  { id: 'exp_padv_heal', name: 'Physical Adv: Rapid Healing', kind: 'advantage', category: 'expansion', group: 'Physical & Health', defaultAp: 5, defaultSp: 0, summary: 'Exp p.4: +2 effective HLT for natural healing rolls (+5 AP).' },

  { id: 'exp_plim_finger', name: 'Physical Lim: Loss of Finger/Toe', kind: 'disadvantage', category: 'expansion', group: 'Physical & Health', defaultAp: -1, defaultSp: 0, summary: 'Exp p.5: Missing digit (−1 AP each).' },
  { id: 'exp_plim_albino', name: 'Physical Lim: Albino', kind: 'disadvantage', category: 'expansion', group: 'Physical & Health', defaultAp: -5, defaultSp: 0, summary: 'Exp p.5: Severe sunburn/bright-light sensitivity & distinctive look (−5 AP).' },
  { id: 'exp_plim_color', name: 'Physical Lim: Color Blindness', kind: 'disadvantage', category: 'expansion', group: 'Physical & Health', defaultAp: -5, defaultSp: 0, summary: 'Exp p.5: Cannot distinguish color-coded wires/signals (−5 AP).' },
  { id: 'exp_plim_epi_p', name: 'Physical Lim: Epilepsy (Petite Mal)', kind: 'disadvantage', category: 'expansion', group: 'Physical & Health', defaultAp: -5, defaultSp: 0, summary: 'Exp p.5: Brief absence seizures under triggers/stress (−5 AP).' },
  { id: 'exp_plim_epi_g', name: 'Physical Lim: Epilepsy (Grand Mal)', kind: 'disadvantage', category: 'expansion', group: 'Physical & Health', defaultAp: -10, defaultSp: 0, summary: 'Exp p.5: Full convulsive seizures under triggers/stress (−10 AP).' },
  { id: 'exp_plim_hemo', name: 'Physical Lim: Hemophilia', kind: 'disadvantage', category: 'expansion', group: 'Physical & Health', defaultAp: -10, defaultSp: 0, summary: 'Exp p.5: Severe clotting disorder; bleeding wounds worsen rapidly (−10 AP).' },
  { id: 'exp_plim_smell', name: 'Physical Lim: No Sense of Smell/Taste', kind: 'disadvantage', category: 'expansion', group: 'Physical & Health', defaultAp: -5, defaultSp: 0, summary: 'Exp p.5: Cannot detect gas leaks, smoke by scent, or poisoned food (−5 AP).' },
  { id: 'exp_plim_para', name: 'Physical Lim: Paraplegic', kind: 'disadvantage', category: 'expansion', group: 'Physical & Health', defaultAp: -25, defaultSp: 0, summary: 'Exp p.5: Paralysis of lower body/legs (−25 AP).' },
  { id: 'exp_plim_quad', name: 'Physical Lim: Quadriplegic', kind: 'disadvantage', category: 'expansion', group: 'Physical & Health', defaultAp: -50, defaultSp: 0, summary: 'Exp p.5: Paralysis of all four limbs (−50 AP).' },
  { id: 'exp_plim_lame', name: 'Physical Lim: Lame (per 1m/s lost)', kind: 'disadvantage', category: 'expansion', group: 'Physical & Health', defaultAp: -2, defaultSp: 0, summary: 'Exp p.5: −2 AP per 1 m/s of top running speed lost.' },

  { id: 'exp_psadv_art', name: 'Psych Adv: Artistic', kind: 'advantage', category: 'expansion', group: 'Psychological', defaultAp: 5, defaultSp: 0, summary: 'Exp p.5: +2 bonus on artistic/aesthetic tasks (+5 AP).' },
  { id: 'exp_psadv_calc', name: 'Psych Adv: Calculator', kind: 'advantage', category: 'expansion', group: 'Psychological', defaultAp: 5, defaultSp: 0, summary: 'Exp p.5: Rapid mental arithmetic & math aptitude (+5 AP).' },
  { id: 'exp_psadv_code', name: 'Psych Adv: Code Breaker', kind: 'advantage', category: 'expansion', group: 'Psychological', defaultAp: 5, defaultSp: 0, summary: 'Exp p.5: +2 bonus on ciphers, puzzles, and pattern analysis (+5 AP).' },
  { id: 'exp_psadv_comp', name: 'Psych Adv: Computer', kind: 'advantage', category: 'expansion', group: 'Psychological', defaultAp: 5, defaultSp: 0, summary: 'Exp p.5: Intuitive mastery of software/interfaces (+5 AP).' },
  { id: 'exp_psadv_pilot', name: 'Psych Adv: Natural Pilot', kind: 'advantage', category: 'expansion', group: 'Psychological', defaultAp: 5, defaultSp: 0, summary: 'Exp p.5: +2 intuitive handling of vehicles/aircraft (+5 AP).' },
  { id: 'exp_psadv_eng', name: 'Psych Adv: Engineer', kind: 'advantage', category: 'expansion', group: 'Psychological', defaultAp: 5, defaultSp: 0, summary: 'Exp p.5: +2 bonus diagnosing mechanical/structural systems (+5 AP).' },
  { id: 'exp_psadv_style', name: 'Psych Adv: Stylish', kind: 'advantage', category: 'expansion', group: 'Psychological', defaultAp: 5, defaultSp: 0, summary: 'Exp p.5: Effortless fashion/presentation edge (+5 AP).' },
  { id: 'exp_psadv_cool', name: 'Psych Adv: Cool', kind: 'advantage', category: 'expansion', group: 'Psychological', defaultAp: 5, defaultSp: 0, summary: 'Exp p.5: Unflappable composure under social/tactical pressure (+5 AP).' },

  { id: 'exp_pslim_homo', name: 'Psych Lim: Homophobia (Lvl 1)', kind: 'disadvantage', category: 'expansion', group: 'Psychological', defaultAp: 0, defaultSp: -2, summary: 'Exp p.6: Irrational bias (−2 AP/SP per lvl; resist WIL + Level).' },
  { id: 'exp_pslim_panza', name: 'Psych Lim: Panzaism (Lvl 1)', kind: 'disadvantage', category: 'expansion', group: 'Psychological', defaultAp: 0, defaultSp: -2, summary: 'Exp p.6: Cynical pragmatist/self-preservation reflex (−2 AP/SP per lvl).' },
  { id: 'exp_pslim_quix', name: 'Psych Lim: Quixotism (Lvl 1)', kind: 'disadvantage', category: 'expansion', group: 'Psychological', defaultAp: 0, defaultSp: -2, summary: 'Exp p.6: Impractical romantic idealism (−2 AP/SP per lvl).' },
  { id: 'exp_pslim_slave', name: 'Psych Lim: Slave Mentality (Lvl 1)', kind: 'disadvantage', category: 'expansion', group: 'Psychological', defaultAp: 0, defaultSp: -2, summary: 'Exp p.6: Deep deference to authority/dominance (−2 AP/SP per lvl).' },
  { id: 'exp_pslim_hr', name: 'Psych Lim: Human Rights (Cultural, Lvl 1)', kind: 'disadvantage', category: 'expansion', group: 'Psychological', defaultAp: 0, defaultSp: -2, summary: 'Exp p.6: Cultural commitment to universal rights (−2 AP/SP per lvl).' },

  { id: 'exp_short_1', name: 'Short Lifespan (Lvl 1)', kind: 'disadvantage', category: 'expansion', group: 'Physical & Health', defaultAp: -10, defaultSp: 0, summary: 'Exp p.6: Halves aging roll start age & doubles roll frequency (−10 AP/lvl).' },
  { id: 'exp_short_2', name: 'Short Lifespan (Lvl 2)', kind: 'disadvantage', category: 'expansion', group: 'Physical & Health', defaultAp: -20, defaultSp: 0, summary: 'Exp p.6: Quartered aging start age & ×4 aging rate (−20 AP).' },
  { id: 'exp_short_3', name: 'Short Lifespan (Lvl 3)', kind: 'disadvantage', category: 'expansion', group: 'Physical & Health', defaultAp: -30, defaultSp: 0, summary: 'Exp p.6: Rapid aging (−30 AP).' },
  { id: 'exp_short_5', name: 'Short Lifespan (Lvl 5)', kind: 'disadvantage', category: 'expansion', group: 'Physical & Health', defaultAp: -50, defaultSp: 0, summary: 'Exp p.6: Very brief lifespan (−50 AP).' },
  { id: 'exp_short_10', name: 'Short Lifespan (Lvl 10)', kind: 'disadvantage', category: 'expansion', group: 'Physical & Health', defaultAp: -100, defaultSp: 0, summary: 'Exp p.6: Ephemeral lifespan (−100 AP).' },

  { id: 'exp_sc_n4', name: 'Social Class (-4 Destitute, ×0.125)', kind: 'disadvantage', category: 'expansion', group: 'Wealth & Social', defaultAp: -40, defaultSp: 0, summary: 'Exp p.7: Money Mult ×1/8 (Bank & Salary). −40 AP/SP.' },
  { id: 'exp_sc_n3', name: 'Social Class (-3 Impoverished, ×0.167)', kind: 'disadvantage', category: 'expansion', group: 'Wealth & Social', defaultAp: -30, defaultSp: 0, summary: 'Exp p.7: Money Mult ×1/6 (Bank & Salary). −30 AP/SP.' },
  { id: 'exp_sc_n2', name: 'Social Class (-2 Poor, ×0.25)', kind: 'disadvantage', category: 'expansion', group: 'Wealth & Social', defaultAp: -20, defaultSp: 0, summary: 'Exp p.7: Money Mult ×1/4 (Bank & Salary). −20 AP/SP.' },
  { id: 'exp_sc_n1', name: 'Social Class (-1 Struggling, ×0.5)', kind: 'disadvantage', category: 'expansion', group: 'Wealth & Social', defaultAp: -10, defaultSp: 0, summary: 'Exp p.7: Money Mult ×1/2 (Bank & Salary). −10 AP/SP.' },
  { id: 'exp_sc_p1', name: 'Social Class (+1 Comfortable, ×2)', kind: 'advantage', category: 'expansion', group: 'Wealth & Social', defaultAp: 10, defaultSp: 0, summary: 'Exp p.7: Money Mult ×2 (Bank & Salary), counts as Influence +1 (+10 AP/SP).' },
  { id: 'exp_sc_p2', name: 'Social Class (+2 Upper-Middle, ×4)', kind: 'advantage', category: 'expansion', group: 'Wealth & Social', defaultAp: 20, defaultSp: 0, summary: 'Exp p.7: Money Mult ×4 (Bank & Salary), Influence +2 (+20 AP/SP).' },
  { id: 'exp_sc_p3', name: 'Social Class (+3 Elite, ×8)', kind: 'advantage', category: 'expansion', group: 'Wealth & Social', defaultAp: 30, defaultSp: 0, summary: 'Exp p.7: Money Mult ×8 (Bank & Salary), Influence +3 (+30 AP/SP).' },
  { id: 'exp_sc_p4', name: 'Social Class (+4 High Society, ×16)', kind: 'advantage', category: 'expansion', group: 'Wealth & Social', defaultAp: 40, defaultSp: 0, summary: 'Exp p.7: Money Mult ×16 (Bank & Salary), Influence +4 (+40 AP/SP).' },
  { id: 'exp_sc_p5', name: 'Social Class (+5 Magnate, ×32)', kind: 'advantage', category: 'expansion', group: 'Wealth & Social', defaultAp: 50, defaultSp: 0, summary: 'Exp p.7: Money Mult ×32 (Bank & Salary), Influence +5 (+50 AP/SP).' },
  { id: 'exp_sc_p6', name: 'Social Class (+6 Tycoon, ×64)', kind: 'advantage', category: 'expansion', group: 'Wealth & Social', defaultAp: 60, defaultSp: 0, summary: 'Exp p.7: Money Mult ×64 (Bank & Salary), Influence +6 (+60 AP/SP).' },
  { id: 'exp_sc_p7', name: 'Social Class (+7 Oligarch, ×125)', kind: 'advantage', category: 'expansion', group: 'Wealth & Social', defaultAp: 70, defaultSp: 0, summary: 'Exp p.7: Money Mult ×125 (Bank & Salary), Influence +7 (+70 AP/SP).' },
  { id: 'exp_sc_p8', name: 'Social Class (+8 Mogul, ×250)', kind: 'advantage', category: 'expansion', group: 'Wealth & Social', defaultAp: 80, defaultSp: 0, summary: 'Exp p.7: Money Mult ×250 (Bank & Salary), Influence +8 (+80 AP/SP).' },
  { id: 'exp_sc_p9', name: 'Social Class (+9 Dynasty, ×500)', kind: 'advantage', category: 'expansion', group: 'Wealth & Social', defaultAp: 90, defaultSp: 0, summary: 'Exp p.7: Money Mult ×500 (Bank & Salary), Influence +9 (+90 AP/SP).' },
  { id: 'exp_sc_p10', name: 'Social Class (+10 Royal/Titan, ×1000)', kind: 'advantage', category: 'expansion', group: 'Wealth & Social', defaultAp: 100, defaultSp: 0, summary: 'Exp p.7: Money Mult ×1,000 (Bank & Salary), Influence +10 (+100 AP/SP).' },
  { id: 'exp_sc_p11', name: 'Social Class (+11 Monarch, ×2000)', kind: 'advantage', category: 'expansion', group: 'Wealth & Social', defaultAp: 110, defaultSp: 0, summary: 'Exp p.7: Money Mult ×2,000 (Bank & Salary), Influence +11 (+110 AP/SP).' },
  { id: 'exp_sc_p12', name: 'Social Class (+12 Hegemon, ×4000)', kind: 'advantage', category: 'expansion', group: 'Wealth & Social', defaultAp: 120, defaultSp: 0, summary: 'Exp p.7: Money Mult ×4,000 (Bank & Salary), Influence +12 (+120 AP/SP).' },
  { id: 'exp_sc_p13', name: 'Social Class (+13 Archon, ×8000)', kind: 'advantage', category: 'expansion', group: 'Wealth & Social', defaultAp: 130, defaultSp: 0, summary: 'Exp p.7: Money Mult ×8,000 (Bank & Salary), Influence +13 (+130 AP/SP).' },
  { id: 'exp_sc_p14', name: 'Social Class (+14 Imperator, ×16000)', kind: 'advantage', category: 'expansion', group: 'Wealth & Social', defaultAp: 140, defaultSp: 0, summary: 'Exp p.7: Money Mult ×16,000 (Bank & Salary), Influence +14 (+140 AP/SP).' },
  { id: 'exp_sc_p15', name: 'Social Class (+15 Sovereign, ×32000)', kind: 'advantage', category: 'expansion', group: 'Wealth & Social', defaultAp: 150, defaultSp: 0, summary: 'Exp p.7: Money Mult ×32,000 (Bank & Salary), Influence +15 (+150 AP/SP).' },

  { id: 'exp_vuln_fast_nl', name: 'Vulnerability — Fast Effect (NL, Lvl 1)', kind: 'disadvantage', category: 'expansion', group: 'Physical & Health', defaultAp: -4, defaultSp: 0, summary: 'Exp p.8: Triggers in seconds and every minute; doubles value (−4 AP/SP per lvl NL).' },
  { id: 'exp_vuln_fast_lt', name: 'Vulnerability — Fast Effect (Lethal, Lvl 1)', kind: 'disadvantage', category: 'expansion', group: 'Physical & Health', defaultAp: -10, defaultSp: 0, summary: 'Exp p.8: Triggers in seconds and every minute; doubles value (−10 AP/SP per lvl Lethal).' },

  { id: 'exp_w_affluent', name: 'Wealth: Affluent (×10 Bank)', kind: 'advantage', category: 'expansion', group: 'Wealth & Social', defaultAp: 10, defaultSp: 0, summary: 'Exp p.8: Multiplies Bank ONLY by ×10 (not Salary). Set Bank Mult = 10 (+10 AP).' },
  { id: 'exp_w_wealthy', name: 'Wealth: Wealthy (×100 Bank)', kind: 'advantage', category: 'expansion', group: 'Wealth & Social', defaultAp: 20, defaultSp: 0, summary: 'Exp p.8: Multiplies Bank ONLY by ×100 (not Salary). Set Bank Mult = 100 (+20 AP).' },
  { id: 'exp_w_rich', name: 'Wealth: Rich (×1,000 Bank)', kind: 'advantage', category: 'expansion', group: 'Wealth & Social', defaultAp: 30, defaultSp: 0, summary: 'Exp p.8: Multiplies Bank ONLY by ×1,000 (not Salary). Set Bank Mult = 1000 (+30 AP).' },
  { id: 'exp_w_vrich', name: 'Wealth: Very Rich (×10,000 Bank)', kind: 'advantage', category: 'expansion', group: 'Wealth & Social', defaultAp: 40, defaultSp: 0, summary: 'Exp p.8: Multiplies Bank ONLY by ×10,000 (not Salary). Set Bank Mult = 10000 (+40 AP).' },

  // ── OFFICIAL BTRC SUPPLEMENTS (TimeLords / Dreamtime / Apocalypse) ─────────
  { id: 'sup_tl_timesick', name: 'Timesickness (Lvl 3–6) [TimeLords]', kind: 'disadvantage', category: 'supplement', group: 'TimeLords', defaultAp: 0, defaultSp: -6, summary: 'TimeLords p.20: Physical Lim (−2 SP/lvl, lvl 3–6). Post-Jump penalty to all actions, drops by 1 per 10s; buy off with age-based SP once ≥1 Jump made.' },

  { id: 'sup_dt_afflicted', name: 'Afflicted (POW 1) [Dreamtime]', kind: 'disadvantage', category: 'supplement', group: 'Dreamtime', defaultAp: 0, defaultSp: 0, summary: 'Dreamtime p.13: POW 1 + Natural Debility in POW; cannot cast magic or be heard by spirits, immune to spiritual taboo backlashes. May buy Inherent Block (16 SP: always-on −1 POW vs magic targeting self).' },
  { id: 'sup_dt_pow_res', name: 'Physical Ad: POW Resistance (+2) [Dreamtime]', kind: 'advantage', category: 'supplement', group: 'Dreamtime', defaultAp: 5, defaultSp: 0, summary: 'Dreamtime p.13: +2 effective POW when resisting spells (+5 AP; allowed even for Afflicted).' },
  { id: 'sup_dt_pow_cast', name: 'Physical Ad: POW Casting (+2) [Dreamtime]', kind: 'advantage', category: 'supplement', group: 'Dreamtime', defaultAp: 5, defaultSp: 0, summary: 'Dreamtime p.13: +2 effective POW when casting spells (+5 AP).' },
  { id: 'sup_dt_shaman_auth', name: 'Shaman Authority [Dreamtime]', kind: 'advantage', category: 'supplement', group: 'Dreamtime', defaultAp: 0, defaultSp: 0, summary: 'Dreamtime p.17: 0 net SP (3 SP authorities − 2 SP req Spirit Knowledge 4 − 1 SP req POW 4): village spiritual matters (1), rituals for dead (1), arrest in jurisdiction (1).' },
  { id: 'sup_dt_clan_ft', name: 'Clan Far Traveller Limitation (Female) [Dreamtime]', kind: 'disadvantage', category: 'supplement', group: 'Dreamtime', defaultAp: -10, defaultSp: 0, summary: 'Dreamtime p.35: Physical Lim (−10 AP or SP). +10 Diff to call female-aspected or animal shakt (except Clan shakt, Earth Mother, Moon shakt).' },
  { id: 'sup_dt_clan_sem', name: 'Clan Sem Limitation [Dreamtime]', kind: 'disadvantage', category: 'supplement', group: 'Dreamtime', defaultAp: 0, defaultSp: -4, summary: 'Dreamtime p.36: Mandatory Level 2 Psych Lim (−4 AP or SP): deep distrust of outsiders.' },
  { id: 'sup_dt_clan_ugrik', name: 'Clan Ugrik Limitation [Dreamtime]', kind: 'disadvantage', category: 'supplement', group: 'Dreamtime', defaultAp: 0, defaultSp: 0, summary: 'Dreamtime p.35: Racial/cultural trait (0 pts): may never have a great Destiny; cannot start with any Attribute or Skill higher than another Clan’s best PC.' },
  { id: 'sup_dt_taboo', name: 'Cultural Taboo Defiance [Dreamtime]', kind: 'disadvantage', category: 'supplement', group: 'Dreamtime', defaultAp: 0, defaultSp: -4, summary: 'Dreamtime p.25: Lacking respect for elderly, shamans, elders, taboos, or hunted shakt (−4 AP or SP each; +2 Diff social tasks).' },

  { id: 'sup_ap_rot', name: 'The Rot (Rotted One) [Apocalypse]', kind: 'disadvantage', category: 'supplement', group: 'Apocalypse', defaultAp: -10, defaultSp: 0, summary: 'Apocalypse p.14: Wasting living-death disease (humans/half-Alferi only). Every 1d10×1d10 days lose 1 AP from random STR/AGL/HLT; cannot gain AP by training; undead ignore Rotted Ones; −5 Fame to non-rotted; turns into Zombie on organ failure.' },
  { id: 'sup_ap_lunarri_syn', name: 'Lunarri Syndrome [Apocalypse]', kind: 'disadvantage', category: 'supplement', group: 'Apocalypse', defaultAp: 0, defaultSp: 0, summary: 'Apocalypse p.11: Racial mental block (0 pts) preventing Lunarri technology from advancing past late TL9; 25%+ researcher insanity rate.' },
  { id: 'sup_ap_alferi', name: 'Alferi Longevity & Racial Framework [Apocalypse]', kind: 'advantage', category: 'supplement', group: 'Apocalypse', defaultAp: 0, defaultSp: 0, summary: 'Apocalypse pp.9–13: ~1,200 yr lifespan (half-Alferi ~300 yr); Solarri=Ritual only, Lunarri=Psionics only, Obscurarri=Necromancy only, Indomitarri=Totemic/Elemental only.' },
  { id: 'sup_ap_totem_scar', name: 'Totem Dance Scarred (Indomitarri) [Apocalypse]', kind: 'advantage', category: 'supplement', group: 'Apocalypse', defaultAp: 0, defaultSp: 0, summary: 'Apocalypse p.12: Completed Diff 15 (AGL+HLT) annual Dance of the Dead; unlocks up to 10 SP in 1 totemic power + 1 level Fame.' },
];

export interface CharSubSkill {
  id: string;
  name: string;
  level: number;
  costShift: number; // Difficulty modifier (+1 harder, -1 easier)
  misc: number;
  exp: number;
  costMultMode?: TraitCostModValue; // CORPS p. 23: Natural Aptitude (÷N ceil) / Natural Debility (×N)
  checkDiffPenalty?: boolean;       // CORPS p. 23: Natural Debility (+4 difficulty on checks, does NOT alter learning cost)
  tertiary?: CharSubSkill[];
}

export type TraitCostMultMode = 'normal' | 'aptitude' | 'debility';

export interface TraitCostMod {
  kind: 'normal' | 'divide' | 'multiply';
  factor: number;
}

export type TraitCostModValue = TraitCostMod | TraitCostMultMode;

export function normalizeTraitCostMod(raw?: TraitCostModValue | null): TraitCostMod {
  if (!raw || raw === 'normal') return { kind: 'normal', factor: 1 };
  if (raw === 'aptitude') return { kind: 'divide', factor: 2 };
  if (raw === 'debility') return { kind: 'multiply', factor: 2 };
  if (typeof raw === 'object') {
    const kind = raw.kind === 'divide' || raw.kind === 'multiply' ? raw.kind : 'normal';
    const rawFactor = Number(raw.factor);
    const factor = Number.isFinite(rawFactor) && rawFactor > 1 ? Math.round(rawFactor * 100) / 100 : 1;
    if (kind === 'normal' || factor <= 1) return { kind: 'normal', factor: 1 };
    return { kind, factor };
  }
  return { kind: 'normal', factor: 1 };
}

export function applyTraitCostMod(baseCost: number, raw?: TraitCostModValue | null): number {
  const m = normalizeTraitCostMod(raw);
  if (baseCost <= 0 || m.kind === 'normal') return baseCost;
  if (m.kind === 'divide') return Math.ceil(baseCost / Math.max(1, m.factor));
  return Math.round(baseCost * Math.max(1, m.factor));
}

export function formatTraitCostModLabel(raw?: TraitCostModValue | null): string {
  const m = normalizeTraitCostMod(raw);
  if (m.kind === 'normal') return '1×';
  return m.kind === 'divide' ? `÷${m.factor}` : `×${m.factor}`;
}

export interface CharAgingConfig {
  /** When false, Age contributes 0 AP and 0 SP (still tracks mechanical vs physical age). */
  countAgeForPoints: boolean;
  maturityAge: number;
  /** Optional house-rule cap age for positive age point bonuses (CORPS v1.0 p. 16 has NO cap: null = uncapped). */
  maxBonusAge: number | null;
  /** Set true when a user/preset intentionally configures a numeric cap (distinguishes intentional 30 from legacy auto-default 30). */
  maxBonusAgeExplicit?: boolean;
  apPerYearOver: number;
  spPerYearOver: number;
  apLossPerYearUnder: number;
  spLossPerYearUnder: number;
  ageScaleStart: number;
  ageScaleNum: number;
  ageScaleDen: number;
  ageScaleRounding: 'round' | 'floor' | 'ceil' | 'exact';
}

export const DEFAULT_AGING_CONFIG: CharAgingConfig = {
  countAgeForPoints: true,
  maturityAge: 16,
  maxBonusAge: null,
  apPerYearOver: 2,
  spPerYearOver: 4,
  apLossPerYearUnder: 4,
  spLossPerYearUnder: 8,
  ageScaleStart: 16,
  ageScaleNum: 1,
  ageScaleDen: 1,
  ageScaleRounding: 'round',
};

export const AGING_PRESETS: { id: string; label: string; desc: string; config: CharAgingConfig }[] = [
  {
    id: 'human_raw',
    label: 'Human RAW (Mat 16, +2/+4)',
    desc: 'CORPS v1.0 p. 16 baseline: Mature at 16, +2 AP / +4 SP per yr over (uncapped; aging rolls > 30), −4 AP / −8 SP under.',
    config: { ...DEFAULT_AGING_CONFIG },
  },
  {
    id: 'human_cap_30',
    label: 'Human (House Cap 30)',
    desc: 'Optional house rule: Mature at 16, +2 AP / +4 SP per yr over up to age 30 max (+28/+56), −4 AP / −8 SP under.',
    config: {
      ...DEFAULT_AGING_CONFIG,
      maxBonusAge: 30,
      maxBonusAgeExplicit: true,
    },
  },
  {
    id: 'human_2_3_past_16',
    label: 'Human 2/3 Physical Past 16',
    desc: 'Long-lived / slow-aging human: full mechanical AP/SP for inputted age (uncapped), while physical/apparent age advances at 2/3 rate past 16.',
    config: {
      ...DEFAULT_AGING_CONFIG,
      ageScaleStart: 16,
      ageScaleNum: 2,
      ageScaleDen: 3,
      ageScaleRounding: 'round',
    },
  },
  {
    id: 'goblin',
    label: 'Goblin (Mat 12, +4/+8, −4/−8)',
    desc: 'Fast-maturing species: Mature at 12, +4 AP / +8 SP per year over, −4 AP / −8 SP under.',
    config: {
      countAgeForPoints: true,
      maturityAge: 12,
      maxBonusAge: null,
      apPerYearOver: 4,
      spPerYearOver: 8,
      apLossPerYearUnder: 4,
      spLossPerYearUnder: 8,
      ageScaleStart: 12,
      ageScaleNum: 1,
      ageScaleDen: 1,
      ageScaleRounding: 'round',
    },
  },
  {
    id: 'no_age_points',
    label: 'Age Points OFF (0 AP / 0 SP)',
    desc: 'Disable AP/SP bonuses and penalties from Age while still tracking Mechanical vs. Apparent Age.',
    config: {
      ...DEFAULT_AGING_CONFIG,
      countAgeForPoints: false,
    },
  },
];

export function resolveAgingConfig(raw?: Partial<CharAgingConfig> | null): CharAgingConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_AGING_CONFIG };
  const num = (v: unknown, fb: number, minVal = 0) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(minVal, n) : fb;
  };
  const rounding =
    raw.ageScaleRounding === 'floor' ||
    raw.ageScaleRounding === 'ceil' ||
    raw.ageScaleRounding === 'exact'
      ? raw.ageScaleRounding
      : 'round';
  const rawCap = raw.maxBonusAge;
  const maxBonusAgeExplicit = raw.maxBonusAgeExplicit === true;
  let maxBonusAge: number | null;
  if (rawCap === null || rawCap === 0 || rawCap === undefined) {
    maxBonusAge = null;
  } else {
    const parsedCap = Number(rawCap);
    // Migrate legacy auto-saved default cap (30 without explicit flag) to uncapped per CORPS v1.0 p. 16
    if (!Number.isFinite(parsedCap) || parsedCap <= 0) {
      maxBonusAge = null;
    } else if (Math.round(parsedCap) === 30 && !maxBonusAgeExplicit) {
      maxBonusAge = null;
    } else {
      maxBonusAge = Math.round(parsedCap);
    }
  }
  return {
    countAgeForPoints: raw.countAgeForPoints !== false,
    maturityAge: num(raw.maturityAge, DEFAULT_AGING_CONFIG.maturityAge, 0),
    maxBonusAge,
    ...(maxBonusAge !== null && maxBonusAgeExplicit ? { maxBonusAgeExplicit: true } : {}),
    apPerYearOver: num(raw.apPerYearOver, DEFAULT_AGING_CONFIG.apPerYearOver, 0),
    spPerYearOver: num(raw.spPerYearOver, DEFAULT_AGING_CONFIG.spPerYearOver, 0),
    apLossPerYearUnder: num(raw.apLossPerYearUnder, DEFAULT_AGING_CONFIG.apLossPerYearUnder, 0),
    spLossPerYearUnder: num(raw.spLossPerYearUnder, DEFAULT_AGING_CONFIG.spLossPerYearUnder, 0),
    ageScaleStart: num(raw.ageScaleStart, DEFAULT_AGING_CONFIG.ageScaleStart, 0),
    ageScaleNum: num(raw.ageScaleNum, DEFAULT_AGING_CONFIG.ageScaleNum, 0),
    ageScaleDen: Math.max(1, num(raw.ageScaleDen, DEFAULT_AGING_CONFIG.ageScaleDen, 1)),
    ageScaleRounding: rounding,
  };
}

export interface CharSkill {
  id: string;
  name: string;
  attr: CharAttrKey;
  level: number;
  costShift: number; // 0 normal, +1 harder (e.g. Martial Arts, Medicine), -1/-2 easier
  misc: number;      // extra SP spent (e.g. specialty offset)
  exp: number;
  isFree?: boolean;      // CORPS p. 12: Native Language / Native Culture (0 SP)
  familiarity?: boolean; // CORPS p. 7: Familiarity (2 SP, credited when raising past Aptitude)
  costMultMode?: TraitCostModValue; // CORPS p. 23: Natural Aptitude (÷N ceil) / Natural Debility (×N)
  checkDiffPenalty?: boolean;       // CORPS p. 23: Natural Debility (+4 difficulty on checks, does NOT alter learning cost)
  /** Optional ID of a specialized Trait/Power attribute attachment (e.g. Movement HLT, Cognitive AWR) */
  customAttrModId?: string;
  /** Lock skill to top of list in user's custom order (excluded from auto-sorting) */
  pinned?: boolean;
  secondary?: CharSubSkill[];
}

export interface WeaponMag {
  id: string;
  label: string;        // e.g. "Mag 1", "Speedloader", "Belt"
  loaded: number;       // current rounds inside this mag
  capacity: number;     // max capacity of this mag
  ammoType: string;     // e.g. "Ball", "HP", "AP", "Subsonic", "Buckshot"
}

export interface WeaponAmmoState {
  enabled: boolean;
  feedType: 'clip' | 'internal' | 'revolver' | 'belt' | 'single';
  capacity: number;     // rounds in gun's active mag/cylinder/chamber
  loaded: number;       // current rounds in active weapon
  activeMagLabel: string;
  ammoType: string;     // active ammo type
  extraMags: WeaponMag[];
  looseRounds: number;  // individual loose bullets carried
  extraClipMassKg?: number;
  roundMassG?: number;  // single cartridge/round mass in grams
}

/** Calculate total carried ammo weight (kg) from spare magazines (accounting for loaded rounds) + loose bullets */
export function calcItemAmmoMassKg(ammo?: WeaponAmmoState): number {
  if (!ammo || !ammo.enabled) return 0;
  const clipKg = Math.max(0, Number(ammo.extraClipMassKg) || 0);
  const baseCap = Math.max(1, Math.round(Number(ammo.capacity) || 1));
  const explicitRoundG = Number(ammo.roundMassG);
  const hasExplicitRoundG = Number.isFinite(explicitRoundG) && explicitRoundG > 0;
  const roundG = hasExplicitRoundG
    ? explicitRoundG
    : clipKg > 0
      ? baseCap === 1
        ? clipKg * 1000
        : (clipKg * 1000 * 0.85) / baseCap
      : 0;

  let totalKg = 0;
  for (const mag of ammo.extraMags || []) {
    const mCap = Math.max(1, Math.round(Number(mag.capacity) || baseCap));
    const mLoaded = Math.max(0, Math.round(Number(mag.loaded) || 0));
    if (hasExplicitRoundG) {
      const emptyMagKg = Math.max(0, clipKg - mCap * (explicitRoundG / 1000));
      totalKg += emptyMagKg + mLoaded * (explicitRoundG / 1000);
    } else if (clipKg > 0) {
      totalKg += clipKg * (0.17 + 0.83 * Math.min(1, mLoaded / mCap));
    }
  }

  const loose = Math.max(0, Math.round(Number(ammo.looseRounds) || 0));
  if (loose > 0 && roundG > 0) {
    totalKg += loose * (roundG / 1000);
  }

  return r(totalKg, 3);
}

export interface BleedingWound {
  id: string;
  location: string;           // e.g. "Torso", "L. Arm", "Throat"
  damage: number;             // lethal damage that caused the bleed
  evFatalTarget: number;      // 1d10 roll target (also First Aid / Medicine Diff)
  rollIntervalMin: number;    // 1d10 roll that triggered eventually fatal (1..10 min)
  nextTickMin: number;        // starts at rollIntervalMin, doubles every tick (3 -> 6 -> 12 -> 24)
  elapsedMin: number;         // minutes elapsed since wound
  hltLost: number;            // HLT lost to this bleeder so far
  status: 'bleeding' | 'bandaged' | 'stitched';
  brokenBone: boolean;
  notes?: string;
}

export interface CharCompanion {
  id: string;
  creatureId?: string;
  name: string;
  species: string;
  str: number;
  agl: number;
  awr: string;
  wil: number;
  hlt: number;
  av: string;
  movement: string;
  attacks: string;
  nlDamage: number;
  ltDamage: number;
  carriedKg: number;          // saddlebags + rider weight
  monthlyUpkeepCr: number;
  chargeMonthlyTo?: 'none' | 'income';
  notes: string;
}

export type HitLocKey =
  | 'head'
  | 'torso'
  | 'lArm'
  | 'rArm'
  | 'abdomen'
  | 'lLeg'
  | 'rLeg'
  | 'wholeBody';

export interface HitLocationDamage {
  nl: number;
  lt: number;
  imp: number;
  /** True when `imp` was computed with location/ammo modifiers or explicitly edited */
  exactImp?: boolean;
  /** Highest single Lethal hit taken on this location (CORPS 2E pp. 47–48 stacking tracker) */
  maxLt?: number;
  /** Highest single Lethal impairment taken on this location (for modified stacking) */
  maxLethalImp?: number;
  /** Temporary turn-shock impairment from a Non-Lethal hit (cleared on End Turn) */
  turnShock?: number;
  /** Partial healing progress (0..3 HLT) banked toward healing 1 pt of Broken Bone lethal impairment (4 HLT per 1 LT) */
  ltHealProgress?: number;
  /** Manual broken bone tag override (allows tagging broken bones even when LT <= 5, or clearing automatic lt > 5) */
  brokenBone?: boolean;
  manualArmor: number; // legacy Soak modifier fallback
  modSoak?: number;    // +/- power / innate / environmental Soak modifier
  modBt?: number;      // +/- power / innate / environmental Blunt Trauma modifier
}

/** CORPS 2nd Edition adjacent hit locations for Impairment spillover (floor(Imp / 2)) */
export const HIT_LOC_ADJACENCY: Record<HitLocKey, Exclude<HitLocKey, 'wholeBody'>[]> = {
  head: ['torso'],
  torso: ['head', 'lArm', 'rArm', 'abdomen'],
  lArm: ['torso'],
  rArm: ['torso'],
  abdomen: ['torso', 'lLeg', 'rLeg'],
  lLeg: ['abdomen'],
  rLeg: ['abdomen'],
  wholeBody: [],
};

export function getHitLocPerHitCap(locKey: HitLocKey): number {
  // CORPS Basic p. 47: Maximum impairment per hit is +10 for Head, +5 for torso, limbs, and whole body
  return locKey === 'head' ? 10 : 5;
}

export function getHitLocImpMod(locKey: HitLocKey): number {
  // CORPS Basic p. 47: Head −1 Impairment, Limbs (Arms/Legs) +1 Impairment, Torso/Abdomen/Whole Body 0
  if (locKey === 'head') return -1;
  if (locKey === 'lArm' || locKey === 'rArm' || locKey === 'lLeg' || locKey === 'rLeg') return 1;
  return 0;
}

/** Normalize manual edits to NL / LT per CORPS 2nd Edition pp. 47–48 rules */
export function normalizeManualHitLocEdit(
  prev: HitLocationDamage,
  field: 'nl' | 'lt' | 'imp' | 'modSoak' | 'modBt',
  val: number,
  locKey: HitLocKey
): HitLocationDamage {
  const locCap = getHitLocPerHitCap(locKey);
  const locImpMod = getHitLocImpMod(locKey);
  if (field === 'modSoak') {
    return { ...prev, modSoak: val, manualArmor: val };
  }
  if (field === 'modBt') {
    return { ...prev, modBt: val };
  }
  if (field === 'imp') {
    return { ...prev, imp: Math.max(0, Math.min(10, Math.round(val))), exactImp: true };
  }
  if (field === 'lt') {
    const nextLt = Math.max(0, Math.min(10, Math.round(val)));
    const nextNl = Math.max(0, Math.min(Math.max(0, Math.round(prev.nl || 0)), 10 - nextLt));
    let nextMaxLt = prev.maxLt ?? 0;
    if (nextLt === 0) nextMaxLt = 0;
    else if (nextLt > nextMaxLt) nextMaxLt = Math.min(locCap, nextLt);
    const lethalImp = nextLt > 0 ? Math.min(10, Math.max(1, nextLt + locImpMod)) : 0;
    const nextImp = Math.min(10, lethalImp + nextNl);
    const nextMaxLethalImp =
      nextLt === 0 ? 0 : Math.min(locCap, Math.max(1, nextMaxLt + locImpMod));
    return {
      ...prev,
      lt: nextLt,
      nl: nextNl,
      imp: nextImp,
      exactImp: true,
      maxLt: nextMaxLt,
      maxLethalImp: nextMaxLethalImp,
    };
  }
  // field === 'nl'
  const curLt = Math.max(0, Math.min(10, Math.round(prev.lt || 0)));
  const nextNl = Math.max(0, Math.min(10 - curLt, Math.round(val)));
  const lethalImp = curLt > 0 ? Math.min(10, Math.max(1, curLt + locImpMod)) : 0;
  const nextImp = Math.min(10, lethalImp + nextNl);
  return {
    ...prev,
    nl: nextNl,
    lt: curLt,
    imp: nextImp,
    exactImp: true,
  };
}

export interface CorpsHitResult {
  next: HitLocationDamage;
  dmgAfterArmor: number;
  appliedAs: 'none' | 'nl' | 'lt' | 'both';
  addedNl: number;
  addedLt: number;
  turnShockAdded: number;
  brokenBone: boolean;
  ampFatal: boolean;
  summary: string;
}

/**
 * Apply an incoming hit to a hit location using CORPS 2nd Edition pp. 46–48 rules:
 * - Armor: Subtract Soak first, scale by Toughness/Frailness, convert up to BT points to NL (remainder Lethal).
 * - HP: Soak & BT ×1.5 rounded UP, +1 Lethal Impairment; AP: Soak & BT ÷2 rounded DOWN, −2 Lethal Impairment.
 * - Automatic Location Impairment Modifiers: Head −1, Limbs +1, Torso/Abdomen/Whole Body 0 (unless overridden).
 * - Per-hit max Impairment: +10 Head, +5 all other locations (including Whole Body).
 * - Lethal stacking: tracks maxLt; hits <= maxLt add +1 LT; hits > maxLt become dmg + priorSmaller + 1.
 * - Pain Tolerance removes up to WIL Aptitude DV from Non-Lethal damage after Soak, Toughness, and B.T.
 */
export function resolveArmorSoak(it: {
  soak?: number | null;
  bt?: number | null;
  av?: number | null;
}): number {
  if (it.soak !== undefined && it.soak !== null && Number.isFinite(Number(it.soak))) {
    return Math.max(0, Number(it.soak) || 0);
  }
  const av = Math.max(0, Number(it.av) || 0);
  const bt = Math.max(0, Number(it.bt) || 0);
  if (bt > 0 && av >= bt) return Math.max(0, av - bt);
  return av;
}

export function applyCorpsHitToLocation(
  cur: HitLocationDamage,
  locKey: HitLocKey,
  opts: {
    rawDv: number;
    isLethal: boolean;
    damageMode?: 'lethal' | 'non_lethal' | 'combination';
    ammoMode: 'normal' | 'ap' | 'hp';
    /** Optional full CORPS attack type (Basic pp. 46–47); overrides ammoMode/damageMode when provided */
    attackType?: 'normal' | 'melee_thrust' | 'hollow_point' | 'ap' | 'energy' | 'non_lethal' | 'combination';
    soak: number;
    bt: number;
    fabricArmor?: boolean;
    /** CORPS Basic p. 129 Hardened armor (H) negates AP halving */
    hardenedArmor?: boolean;
    locMod?: number;
    toughnessMult?: number;
    painToleranceIgnore?: number;
  }
): CorpsHitResult {
  const locCap = getHitLocPerHitCap(locKey);
  const rawDv = Math.max(0, Math.round(Number(opts.rawDv) || 0));
  const isLimb = locKey === 'lArm' || locKey === 'rArm' || locKey === 'lLeg' || locKey === 'rLeg';
  const defaultLocMod = locKey === 'head' ? -1 : isLimb ? 1 : 0;
  const locMod = opts.locMod !== undefined ? Math.round(Number(opts.locMod) || 0) : defaultLocMod;
  const soak = Math.max(0, Math.round(Number(opts.soak) || 0));
  const bt = Math.max(0, Math.round(Number(opts.bt) || 0));
  const toughMult = Math.max(0.1, Number(opts.toughnessMult) || 1);
  const painIgnore = Math.max(0, Math.round(Number(opts.painToleranceIgnore) || 0));

  const resolvedAttackType =
    opts.attackType ??
    (opts.damageMode === 'non_lethal' || (!opts.damageMode && !opts.isLethal)
      ? 'non_lethal'
      : opts.damageMode === 'combination'
        ? 'combination'
        : opts.ammoMode === 'ap'
          ? 'ap'
          : opts.ammoMode === 'hp'
            ? 'hollow_point'
            : 'normal');

  // CORPS Basic pp. 46, 129 Armor Interaction:
  // - Energy: adds Soak + BT together as pure Soak (no blunt trauma)
  // - Hollow Point: Soak & BT ×1.5 rounded up
  // - AP (or Melee Thrust vs fabric armor): Soak & BT halved rounded down, UNLESS Hardened (H)
  let effSoak = soak;
  let effBt = bt;
  if (resolvedAttackType === 'energy') {
    effSoak = soak + bt;
    effBt = 0;
  } else if (resolvedAttackType === 'hollow_point') {
    effSoak = Math.ceil(soak * 1.5);
    effBt = Math.ceil(bt * 1.5);
  } else if (
    !opts.hardenedArmor &&
    (resolvedAttackType === 'ap' || (resolvedAttackType === 'melee_thrust' && opts.fabricArmor))
  ) {
    effSoak = Math.floor(soak / 2);
    effBt = Math.floor(bt / 2);
  }

  const curNl = Math.max(0, Math.min(10, Math.round(cur.nl || 0)));
  const curLt = Math.max(0, Math.min(10, Math.round(cur.lt || 0)));
  const curMaxLt = cur.maxLt ?? (curLt > 0 ? Math.min(10, curLt) : 0);
  const defaultCurLethalImp = curLt > 0 ? Math.min(10, Math.max(1, curLt + locMod)) : 0;
  const curImp =
    cur.exactImp && Number.isFinite(Number(cur.imp))
      ? Math.max(0, Math.min(10, Math.round(Number(cur.imp))))
      : Math.min(10, defaultCurLethalImp + curNl);
  const curLethalImp = Math.max(0, curImp - curNl);
  const curMaxLethalImp =
    cur.maxLethalImp ??
    (curLt > 0 ? Math.min(locCap, Math.max(1, curMaxLt + locMod)) : 0);
  const curShock = Math.max(0, Math.min(10, Math.round(cur.turnShock || 0)));

  if (rawDv <= 0) {
    return {
      next: { ...cur, nl: curNl, lt: curLt, imp: curImp, maxLt: curMaxLt, maxLethalImp: curMaxLethalImp, turnShock: curShock },
      dmgAfterArmor: 0,
      appliedAs: 'none',
      addedNl: 0,
      addedLt: 0,
      turnShockAdded: 0,
      brokenBone:
        cur.brokenBone !== undefined
          ? Boolean(cur.brokenBone)
          : locKey !== 'head' && locKey !== 'wholeBody' && curLt > 5,
      ampFatal: curLt >= 10,
      summary: 'No damage applied.',
    };
  }

  const damageMode: 'lethal' | 'non_lethal' | 'combination' =
    resolvedAttackType === 'non_lethal'
      ? 'non_lethal'
      : resolvedAttackType === 'combination'
        ? 'combination'
        : 'lethal';
  const afterSoak = Math.max(0, rawDv - effSoak);
  // Nearest integer rounding (0.5 rounds up, <0.5 rounds down; toFixed(6) avoids IEEE-754 float drift)
  const scaledPen = Math.max(0, Math.round(Number((afterSoak * toughMult).toFixed(6))));

  let lethalPen = 0;
  let nlPen = 0;
  if (damageMode === 'lethal') {
    const btConv = Math.min(scaledPen, effBt);
    lethalPen = Math.max(0, scaledPen - btConv);
    nlPen = btConv;
  } else if (damageMode === 'combination') {
    // CORPS pp. 45–46: Blunt trauma has no effect vs combination; split half each, fractions toward NL
    lethalPen = Math.floor(scaledPen / 2);
    nlPen = Math.ceil(scaledPen / 2);
  } else {
    // CORPS p. 46: Blunt trauma has no effect vs non-lethal attacks
    nlPen = scaledPen;
  }

  // CORPS Pain Tolerance: removes up to WIL Aptitude from Non-Lethal DV after Soak, Toughness, and BT/Type split
  const painIgnoredOnHit = Math.min(nlPen, painIgnore);
  const effectiveNl = Math.max(0, nlPen - painIgnoredOnHit);

  if (lethalPen <= 0 && effectiveNl <= 0) {
    const stoppedNote =
      nlPen > 0 && effectiveNl === 0
        ? `Pain Tolerance ignored all ${nlPen} NL.`
        : afterSoak <= 0
          ? `Stopped by armor (DV ${rawDv} ≤ Soak ${effSoak}).`
          : `Stopped after Toughness (×${toughMult}: ${afterSoak} → 0).`;
    return {
      next: { ...cur, nl: curNl, lt: curLt, imp: curImp, maxLt: curMaxLt, maxLethalImp: curMaxLethalImp, turnShock: curShock },
      dmgAfterArmor: 0,
      appliedAs: 'none',
      addedNl: 0,
      addedLt: 0,
      turnShockAdded: 0,
      brokenBone:
        cur.brokenBone !== undefined
          ? Boolean(cur.brokenBone)
          : locKey !== 'head' && locKey !== 'wholeBody' && curLt > 5,
      ampFatal: curLt >= 10,
      summary: stoppedNote,
    };
  }

  let nextLt = curLt;
  let nextMaxLt = curMaxLt;
  let nextLethalImp = curLethalImp;
  let nextMaxLethalImp = curMaxLethalImp;
  let nextNl = curNl;
  let nextShock = curShock;
  let cappedLtImp = 0;
  let nlGain = 0;
  const ammoImpMod =
    resolvedAttackType === 'hollow_point'
      ? 1
      : resolvedAttackType === 'ap'
        ? -2
        : resolvedAttackType === 'melee_thrust'
          ? -1
          : 0;

  // Apply Lethal portion (if any): store actual lethal damage in `lt` and modified impairment in `imp`
  if (lethalPen > 0) {
    const hitLtActual = Math.min(10, Math.max(1, Math.round(lethalPen)));
    if (curLt === 0) {
      nextMaxLt = hitLtActual;
      nextLt = hitLtActual;
    } else if (hitLtActual <= curMaxLt) {
      nextLt = Math.min(10, curLt + 1);
    } else {
      const priorSmaller = Math.max(0, curLt - curMaxLt);
      nextLt = Math.min(10, hitLtActual + priorSmaller + 1);
      nextMaxLt = hitLtActual;
    }

    const rawLtImp = Math.max(1, lethalPen + locMod + ammoImpMod);
    cappedLtImp = Math.max(1, Math.min(locCap, rawLtImp));
    if (curLethalImp === 0) {
      nextMaxLethalImp = cappedLtImp;
      nextLethalImp = Math.min(10, cappedLtImp);
    } else if (cappedLtImp <= curMaxLethalImp) {
      nextLethalImp = Math.min(10, curLethalImp + 1);
    } else {
      const priorSmallerImp = Math.max(0, curLethalImp - curMaxLethalImp);
      nextLethalImp = Math.min(10, cappedLtImp + priorSmallerImp + 1);
      nextMaxLethalImp = cappedLtImp;
    }

    if (nextNl + nextLt > 10) {
      nextNl = Math.max(0, 10 - nextLt);
    }
  }

  // Apply Non-Lethal / Blunt Trauma portion (if any, after Pain Tolerance)
  if (effectiveNl > 0) {
    nlGain = Math.max(1, Math.ceil(effectiveNl / 10));
    const room = Math.max(0, 10 - nextLt);
    nextNl = Math.min(room, nextNl + nlGain);
  }

  // CORPS Basic p. 47 & Sample Combat p. 68:
  // - Lasting NL impairment (`nl` box) = ceil(effectiveNl / 10), NO location modifier.
  // - Turn impairment / shock applies hit location modifier (Head −1, Limbs +1, Torso/Abd/WB 0)
  //   ONCE per hit and is capped at locCap (10 Head, 5 elsewhere).
  const lastingFromHit = Math.min(locCap, (lethalPen > 0 ? cappedLtImp : 0) + nlGain);
  let shockFromHit = 0;
  let totalTurnImp = 0;
  if (lethalPen > 0 && effectiveNl > 0) {
    const rawCombinedTurn = Math.max(1, lethalPen + effectiveNl + locMod + ammoImpMod);
    totalTurnImp = Math.min(locCap, Math.max(lastingFromHit, rawCombinedTurn));
    shockFromHit = Math.max(0, totalTurnImp - cappedLtImp);
  } else if (effectiveNl > 0) {
    shockFromHit = Math.max(0, Math.min(locCap, effectiveNl + locMod));
    totalTurnImp = Math.min(locCap, Math.max(lastingFromHit, shockFromHit));
  } else if (lethalPen > 0) {
    totalTurnImp = lastingFromHit;
  }
  if (shockFromHit > 0) {
    nextShock = Math.max(nextShock, shockFromHit);
  }

  const nextImp = Math.min(10, nextLethalImp + nextNl);
  const autoBroken = locKey !== 'head' && locKey !== 'wholeBody' && nextLt > 5;
  const freshlyBroken = locKey !== 'head' && locKey !== 'wholeBody' && curLt <= 5 && nextLt > 5;
  const brokenBone = freshlyBroken
    ? true
    : cur.brokenBone !== undefined
      ? Boolean(cur.brokenBone)
      : autoBroken;
  const ampFatal = nextLt >= 10;
  const appliedAs: CorpsHitResult['appliedAs'] =
    lethalPen > 0 && effectiveNl > 0 ? 'both' : lethalPen > 0 ? 'lt' : 'nl';

  const summaryParts: string[] = [];
  if (lethalPen > 0) {
    summaryParts.push(`Lethal ${lethalPen}LT (Imp +${cappedLtImp}) → LT ${curLt}→${nextLt} (Max ${nextMaxLt})`);
  }
  if (effectiveNl > 0) {
    const ptNote = painIgnoredOnHit > 0 ? `PT −${painIgnoredOnHit} of ${nlPen}` : '';
    const shockNote = shockFromHit > 0 ? ` (Shock ${shockFromHit} for 1 turn, turn Imp ${totalTurnImp})` : '';
    summaryParts.push(`NL ${effectiveNl} → NL ${curNl}→${nextNl}${shockNote}${ptNote ? ` (${ptNote})` : ''}`);
  } else if (painIgnoredOnHit > 0) {
    summaryParts.push(`Pain Tol ignored ${painIgnoredOnHit} NL`);
  }
  summaryParts.push(`Imp ${nextImp}`);
  if (ampFatal) summaryParts.push('[Amp/Fatal]');
  else if (brokenBone) summaryParts.push('[Broken]');

  return {
    next: {
      ...cur,
      nl: nextNl,
      lt: nextLt,
      imp: nextImp,
      exactImp: true,
      maxLt: nextMaxLt,
      maxLethalImp: nextMaxLethalImp,
      turnShock: nextShock,
      ...(freshlyBroken ? { brokenBone: true } : {}),
    },
    dmgAfterArmor: cappedLtImp + effectiveNl,
    appliedAs,
    addedNl: nextNl - curNl,
    addedLt: nextLt - curLt,
    turnShockAdded: nextShock - curShock,
    brokenBone,
    ampFatal,
    summary: summaryParts.join(' · '),
  };
}

export type EquipSlot =
  | 'weapon_hand'
  | 'head'
  | 'torso'
  | 'arms'
  | 'hands'
  | 'legs'
  | 'feet'
  | 'full_suit'
  | 'carried'
  | 'stowed';

export type ChargeSource = 'free' | 'bank' | 'income' | 'goods' | 'split' | 'loan';

export type EquipReadiness = 'drawn' | 'carried' | 'stowed';

export const EQUIP_READINESS_LABELS: Record<EquipReadiness, string> = {
  drawn: 'Drawn / Readied',
  carried: 'Carried (On Person)',
  stowed: 'Stowed / Locker',
};

export interface CharLoanEntry {
  id: string;
  name: string;
  lender: string;
  /** 'goods' counts against CORPS p. 28 10x Material Goods cap; 'cash' deposits principal to Bank; 'starting_debt' tracks debt at chargen (2 SP/yr sold) */
  loanType: 'goods' | 'cash' | 'starting_debt';
  principalCr: number;
  paidPrincipalCr: number;
  monthlyPaymentCr: number;
  interestApr?: number;
  termMonths?: number;
  missedPayments?: number;
  deductFromIncome?: boolean;
  depositToBank?: boolean;
  spGained?: number;
  note?: string;
}

/** Standard CORPS p. 29 loan payment helper (2.5%/mo default if apr=0 & no term, or standard amortized payment when APR & term provided) */
export function calcLoanMonthlyPayment(principalCr: number, termMonths?: number, interestApr?: number): number {
  const p = Math.max(0, Number(principalCr) || 0);
  if (p <= 0) return 0;
  const n = Math.max(0, Math.round(Number(termMonths) || 0));
  const apr = Math.max(0, Number(interestApr) || 0);
  if (n <= 0) {
    // CORPS Basic p. 29 standard financing benchmark: 250 Cr/mo per 10,000 Cr (2.5%/mo)
    return Math.round(p * 0.025);
  }
  if (apr <= 0) return Math.round(p / n);
  const rMonth = apr / 100 / 12;
  const factor = Math.pow(1 + rMonth, n);
  return Math.round((p * (rMonth * factor)) / (factor - 1));
}

export interface CharEquipmentItem {
  id: string;
  sourceBuildId?: string;
  sourceCategory?: string;
  name: string;
  tl?: string | number;
  summaryText: string;
  size: number;
  massKg: number;
  costCr: number;
  chargeTo?: ChargeSource;
  /** When chargeTo === 'split', portion charged to Material Goods */
  splitGoodsCr?: number;
  /** When chargeTo === 'split', portion charged to In the Bank */
  splitBankCr?: number;
  /** When chargeTo === 'split', portion financed via Loan (10× Cap) */
  splitLoanCr?: number;
  /** When chargeTo === 'loan', optional upfront down payment deducted from In the Bank */
  loanDownPaymentCr?: number;
  /** When chargeTo === 'loan', optional upfront down payment deducted from Material Goods */
  loanDownGoodsCr?: number;
  monthlyCostCr?: number;
  chargeMonthlyTo?: 'none' | 'income';
  equipped: boolean;
  /** 3-state carrying readiness: drawn (in hand/ready), carried (on person, not drawn), stowed (stored away, excluded from carried weight) */
  readiness?: EquipReadiness;
  /** Container / Backpack support */
  isContainer?: boolean;
  containerCapacityKg?: number;
  /** Maximum container volume capacity in CORPS Size units (sum of contained items' Size) */
  containerCapacitySize?: number;
  containerId?: string | null;
  slot: EquipSlot;
  av: number;
  soak?: number;
  bt?: number;
  hardened?: boolean;
  locArmor?: Partial<Record<HitLocKey, { soak: number; bt: number }>>;
  /** Explicit per-limb coverage for armor/clothing (even when Soak/BT is 0, e.g. Winter Clothing excluding Head) */
  coveredLimbs?: HitLocKey[];
  /** Medieval / ballistic hand-held shield metadata */
  isShield?: boolean;
  shieldBlockBonus?: number;
  weaponAv?: number;
  avPer10mm: number;
  avPer1mm: number;
  armorMm: number;
  volMult: number;
  dvSummary: string;
  rm?: number;
  rmM: number;
  rof: string;
  clip?: string;
  initMod: number;
  initSummary?: string;
  meleeLength?: number;
  meleeHands?: string;
  meleeSkillMod?: number;
  damageType?: string;
  ammo?: WeaponAmmoState;
  imageData: string;
  notes: string;
  /** Optional thermal / clothing / climate-control metadata from Armor & Personal Forge */
  winterClothing?: boolean;
  winterTl?: number;
  clothingLayer?: boolean;
  thermalShiftC?: number;
  climateLvl?: number;
  sealedSuit?: boolean;
  /** Optional per-item customizable DV formula & cosmetic attack display name in Stats box */
  dvFormula?: AttackFormulaConfig;
  attackDisplayName?: string;
  /** 1-click Drop Pack toggle: drops item (and any items inside if container) from personal encumbrance without unequipping or losing container links */
  dropped?: boolean;
  /** Linked vehicle/mount/drone ID if item is stowed inside a vehicle's cargo bay (excluded from personal encumbrance) */
  stowedInVehicleId?: string | null;
  /** Armor Ablation / Damage tracking: reduces this piece's effective Soak and BT until repaired */
  ablationSoak?: number;
  ablationBt?: number;
  /** Compact Forge build metadata so teammates who carry & copy this custom item can also copy the Forge design */
  sourceBuildSnapshot?: {
    name: string;
    category: string;
    subTab: string;
    tl: number;
    notes: string;
    summary: Record<string, unknown>;
    payload: Record<string, unknown>;
  };
}

export interface CorpsLoadoutPreset {
  id: string;
  name: string;
  /** Snapshot of item states keyed by equipment item ID */
  items: Record<
    string,
    {
      readiness: EquipReadiness;
      dropped?: boolean;
      stowedInVehicleId?: string | null;
    }
  >;
}

export type VehicleHitLocKey =
  | 'body'
  | 'controls'
  | 'engine'
  | 'window'
  | 'fuel'
  | 'cargo'
  | 'accessory';

export const VEHICLE_HIT_LOC_META: Array<{ key: VehicleHitLocKey; label: string; roll: string; note: string }> = [
  { key: 'body', label: 'Body / Hull', roll: '1–4', note: 'Structural frame & hull armor' },
  { key: 'controls', label: 'Controls / Steering', roll: '5', note: 'Steering, avionics & helm controls' },
  { key: 'engine', label: 'Engine / Drivetrain', roll: '6', note: 'Power plant, propulsion & speed' },
  { key: 'window', label: 'Window / Canopy', roll: '7', note: 'Windshield, viewport & sensors' },
  { key: 'fuel', label: 'Fuel / Power Cell', roll: '8', note: 'Fuel tank, batteries or reactor' },
  { key: 'cargo', label: 'Cargo / Passenger Bay', roll: '9', note: 'Stowed cargo & passenger compartment' },
  { key: 'accessory', label: 'Accessory / Turret', roll: '10', note: 'Mounted weapon, wheel/track or external pod' },
];

export interface FundableAssetFields {
  costCr?: number;
  chargeTo?: ChargeSource;
  splitGoodsCr?: number;
  splitBankCr?: number;
  splitLoanCr?: number;
  loanDownPaymentCr?: number;
  loanDownGoodsCr?: number;
  monthlyCostCr?: number;
  chargeMonthlyTo?: 'none' | 'income';
}

export interface CharLinkedVehicle extends FundableAssetFields {
  id: string;
  name: string;
  kind: 'vehicle' | 'mount' | 'drone';
  sourceBuildId?: string;
  tl?: number;
  armorSummary?: string;
  speedSummary?: string;
  cargoCapacityKg: number;
  fuelMax: number;
  fuelCurrent: number;
  fuelUnit: string;
  passengers: string;
  mountedWeapons: string;
  /** CORPS pp. 71–73 component impairment (0–10 per location) */
  componentDamage: Partial<Record<VehicleHitLocKey, number>>;
  notes: string;
}

export function resolveItemReadiness(it: CharEquipmentItem): EquipReadiness {
  if (it.readiness === 'drawn' || it.readiness === 'carried' || it.readiness === 'stowed') {
    return it.readiness;
  }
  if (!it.equipped || it.slot === 'stowed') return 'stowed';
  if (it.slot === 'weapon_hand') return 'drawn';
  return 'carried';
}

export function isItemEffectivelyStowed(
  it: CharEquipmentItem,
  allItems: CharEquipmentItem[],
  excludedSet?: Set<string> | null
): boolean {
  if (excludedSet && excludedSet.has(it.id)) return true;
  if (it.dropped) return true;
  if (it.stowedInVehicleId) return true;
  if (resolveItemReadiness(it) === 'stowed') return true;
  let curParentId = it.containerId || null;
  const visited = new Set<string>([it.id]);
  while (curParentId) {
    if (visited.has(curParentId)) break;
    visited.add(curParentId);
    if (excludedSet && excludedSet.has(curParentId)) return true;
    const parent = allItems.find((x) => x.id === curParentId);
    if (!parent) break;
    if (parent.dropped || parent.stowedInVehicleId) return true;
    if (resolveItemReadiness(parent) === 'stowed') return true;
    curParentId = parent.containerId || null;
  }
  return false;
}

export function calcContainerContentsMassKg(containerId: string, allItems: CharEquipmentItem[]): number {
  const visited = new Set<string>([containerId]);
  const sumChildren = (parentId: string): number => {
    let total = 0;
    for (const item of allItems) {
      if (item.containerId !== parentId || visited.has(item.id)) continue;
      visited.add(item.id);
      total += calcItemTotalMassKg(item);
      if (item.isContainer) {
        total += sumChildren(item.id);
      }
    }
    return total;
  };
  return r(sumChildren(containerId), 2);
}

/** Sum CORPS Size units occupied by all items packed inside a backpack / container (including nested containers). Size 0 items count as 0.2 Size each. */
export function calcContainerContentsSize(containerId: string, allItems: CharEquipmentItem[]): number {
  const visited = new Set<string>([containerId]);
  const sumChildren = (parentId: string): number => {
    let total = 0;
    for (const item of allItems) {
      if (item.containerId !== parentId || visited.has(item.id)) continue;
      visited.add(item.id);
      const sz = Number(item.size) || 0;
      total += sz <= 0 ? 0.2 : sz;
      if (item.isContainer) {
        total += sumChildren(item.id);
      }
    }
    return total;
  };
  return r(sumChildren(containerId), 1);
}

export const BODY_LIMB_KEYS: HitLocKey[] = ['head', 'torso', 'abdomen', 'lArm', 'rArm', 'lLeg', 'rLeg'];

/** Body surface-area fraction per Character Sheet hit location (sums to 1.00) */
export const BODY_LIMB_WEIGHTS: Record<Exclude<HitLocKey, 'wholeBody'>, number> = {
  head: 0.08,
  torso: 0.24,
  abdomen: 0.12,
  lArm: 0.115,
  rArm: 0.115,
  lLeg: 0.165,
  rLeg: 0.165,
};

export const BODY_LIMB_SHORT_LABELS: Record<Exclude<HitLocKey, 'wholeBody'>, string> = {
  head: 'Head',
  torso: 'Torso',
  abdomen: 'Abd',
  lArm: 'L.Arm',
  rArm: 'R.Arm',
  lLeg: 'L.Leg',
  rLeg: 'R.Leg',
};

/** Resolve which individual body limbs a worn armor/clothing item covers */
export function getItemCoveredLimbs(it: CharEquipmentItem): Exclude<HitLocKey, 'wholeBody'>[] {
  if (it.isShield) return [];
  if (Array.isArray(it.coveredLimbs)) {
    return it.coveredLimbs.filter((k): k is Exclude<HitLocKey, 'wholeBody'> => k !== 'wholeBody' && k in BODY_LIMB_WEIGHTS);
  }
  if (it.locArmor && Object.keys(it.locArmor).length > 0) {
    const out: Exclude<HitLocKey, 'wholeBody'>[] = [];
    for (const k of BODY_LIMB_KEYS) {
      if (k === 'wholeBody') continue;
      const z = it.locArmor[k];
      if (z && ((Number(z.soak) || 0) > 0 || (Number(z.bt) || 0) > 0)) {
        out.push(k);
      }
    }
    if (out.length > 0) return out;
    if (it.locArmor.wholeBody && ((Number(it.locArmor.wholeBody.soak) || 0) > 0 || (Number(it.locArmor.wholeBody.bt) || 0) > 0)) {
      return [...(BODY_LIMB_KEYS as Exclude<HitLocKey, 'wholeBody'>[])];
    }
  }
  if (it.slot === 'full_suit') return [...(BODY_LIMB_KEYS as Exclude<HitLocKey, 'wholeBody'>[])];
  if (it.slot === 'head') return ['head'];
  if (it.slot === 'torso') return ['torso', 'abdomen'];
  if (it.slot === 'arms') return ['lArm', 'rArm'];
  if (it.slot === 'legs') return ['lLeg', 'rLeg'];
  return [];
}

export function isWinterClothingItem(it: CharEquipmentItem): boolean {
  if (it.winterClothing) return true;
  const nm = `${it.name || ''} ${it.notes || ''}`;
  return /\b(winter|arctic|parka|cold[\s-]?weather|thermal suit|insulated coat|snowsuit)\b/i.test(nm);
}

/** Resolve an equipment item's effective Tech Level (honoring "8+" relative to campaign TL) */
export function resolveItemTechLevel(it: CharEquipmentItem, fallbackTl = 10): number {
  const campaignTl = Number.isFinite(Number(fallbackTl)) && Number(fallbackTl) > 0 ? Number(fallbackTl) : 10;
  if (typeof it.winterTl === 'number' && Number.isFinite(it.winterTl) && it.winterTl > 0) {
    return it.winterTl;
  }
  const snapTl = Number(it.sourceBuildSnapshot?.tl);
  if (Number.isFinite(snapTl) && snapTl > 0) return snapTl;
  if (typeof it.tl === 'number' && Number.isFinite(it.tl) && it.tl > 0) return it.tl;
  if (typeof it.tl === 'string') {
    const m = it.tl.trim().match(/^(\d+(?:\.\d+)?)\s*(\+)?/);
    if (m) {
      const baseTl = Number(m[1]);
      if (Number.isFinite(baseTl) && baseTl > 0) {
        return m[2] === '+' ? Math.max(baseTl, campaignTl) : baseTl;
      }
    }
  }
  return campaignTl;
}

/** CORPS v1.0 p. 83 thermal coverage multiplier tier: Torso=x1, Torso+Head or Torso+Arms+Legs=x2, Whole Body=x3 */
export function getCorpsCoverageTier(
  limbs: Exclude<HitLocKey, 'wholeBody'>[]
): 'none' | 'torso' | 'partial' | 'full' {
  if (limbs.length === 0) return 'none';
  const set = new Set(limbs);
  const hasHead = set.has('head');
  const hasTorso = set.has('torso') || set.has('abdomen');
  const hasArms = set.has('lArm') || set.has('rArm');
  const hasLegs = set.has('lLeg') || set.has('rLeg');
  if (hasHead && hasTorso && hasArms && hasLegs) return 'full';
  if (
    (hasTorso && (hasHead || (hasArms && hasLegs))) ||
    (hasHead && hasArms && hasLegs)
  ) {
    return 'partial';
  }
  return 'torso';
}

export interface WornCoverageSummary {
  armorLimbs: Exclude<HitLocKey, 'wholeBody'>[];
  nonWinterArmorLimbs: Exclude<HitLocKey, 'wholeBody'>[];
  clothingLimbs: Exclude<HitLocKey, 'wholeBody'>[];
  winterLimbs: Exclude<HitLocKey, 'wholeBody'>[];
  armorCoverageFrac: number;
  clothingCoverageFrac: number;
  winterCoverageFrac: number;
  armorCoverageTier: 'none' | 'torso' | 'partial' | 'full';
  nonWinterArmorTier: 'none' | 'torso' | 'partial' | 'full';
  winterCoverageTier: 'none' | 'torso' | 'partial' | 'full';
  armorCoverageLabel: string;
  weightedArmorBt: number;
  nonWinterArmorBt: number;
  winterBt: number;
}

export function formatLimbCoverageLabel(limbs: Exclude<HitLocKey, 'wholeBody'>[]): string {
  if (limbs.length === 0) return 'None';
  const set = new Set(limbs);
  const all = BODY_LIMB_KEYS as Exclude<HitLocKey, 'wholeBody'>[];
  if (all.every((k) => set.has(k))) return 'Full Body (100%)';
  const pct = Math.round(limbs.reduce((s, k) => s + BODY_LIMB_WEIGHTS[k], 0) * 100);
  const missing = all.filter((k) => !set.has(k));
  if (missing.length <= 2) {
    return `Full − ${missing.map((k) => BODY_LIMB_SHORT_LABELS[k]).join(', ')} (${pct}%)`;
  }
  if (limbs.length <= 3) {
    return `${limbs.map((k) => BODY_LIMB_SHORT_LABELS[k]).join(' + ')} (${pct}%)`;
  }
  return `${limbs.length}/7 limbs (${pct}%)`;
}

export function calcWornCoverageSummary(
  equip: CharEquipmentItem[],
  excludedSet?: Set<string> | null
): WornCoverageSummary {
  const armorBtByLimb: Partial<Record<Exclude<HitLocKey, 'wholeBody'>, number>> = {};
  const nonWinterArmorBtByLimb: Partial<Record<Exclude<HitLocKey, 'wholeBody'>, number>> = {};
  const winterBtByLimb: Partial<Record<Exclude<HitLocKey, 'wholeBody'>, number>> = {};
  const clothingSet = new Set<Exclude<HitLocKey, 'wholeBody'>>();
  const winterSet = new Set<Exclude<HitLocKey, 'wholeBody'>>();

  for (const it of equip) {
    if (isItemEffectivelyStowed(it, equip, excludedSet) || it.containerId || it.isShield) continue;
    const limbs = getItemCoveredLimbs(it);
    if (limbs.length === 0) continue;

    const isWinter = isWinterClothingItem(it);
    if (isWinter) {
      for (const k of limbs) {
        winterSet.add(k);
        clothingSet.add(k);
        const locZ = it.locArmor?.[k];
        const btVal = locZ !== undefined ? Math.max(0, Number(locZ.bt) || 0) : Math.max(0, Number(it.bt) || 0);
        // Pure non-armored winter coats still behave as at least BT 1 base jacket rating for CORPS p. 83 (TL/2) scaling
        winterBtByLimb[k] = Math.max(winterBtByLimb[k] || 0, Math.max(1, btVal));
      }
    } else if (it.clothingLayer || (Number(it.thermalShiftC) || 0) !== 0) {
      for (const k of limbs) clothingSet.add(k);
    }

    for (const k of limbs) {
      const locZ = it.locArmor?.[k];
      const btVal = locZ !== undefined ? Math.max(0, Number(locZ.bt) || 0) : Math.max(0, Number(it.bt) || 0);
      const soakVal = locZ !== undefined ? Math.max(0, Number(locZ.soak) || 0) : Math.max(0, Number(it.soak) || 0);
      if (btVal > 0 || soakVal > 0) {
        armorBtByLimb[k] = Math.max(armorBtByLimb[k] || 0, btVal);
        if (!isWinter) {
          nonWinterArmorBtByLimb[k] = Math.max(nonWinterArmorBtByLimb[k] || 0, btVal);
        }
      }
    }
  }

  const allLimbs = BODY_LIMB_KEYS as Exclude<HitLocKey, 'wholeBody'>[];
  const armorLimbs = allLimbs.filter((k) => armorBtByLimb[k] !== undefined);
  const nonWinterArmorLimbs = allLimbs.filter((k) => nonWinterArmorBtByLimb[k] !== undefined);
  const clothingLimbs = allLimbs.filter((k) => clothingSet.has(k));
  const winterLimbs = allLimbs.filter((k) => winterSet.has(k));

  const armorCoverageFrac = r(
    armorLimbs.reduce((s, k) => s + BODY_LIMB_WEIGHTS[k], 0),
    3
  );
  const clothingCoverageFrac = r(
    clothingLimbs.reduce((s, k) => s + BODY_LIMB_WEIGHTS[k], 0),
    3
  );
  const winterCoverageFrac = r(
    winterLimbs.reduce((s, k) => s + BODY_LIMB_WEIGHTS[k], 0),
    3
  );

  const calcWeightedBt = (
    limbs: Exclude<HitLocKey, 'wholeBody'>[],
    map: Partial<Record<Exclude<HitLocKey, 'wholeBody'>, number>>
  ): number => {
    let sum = 0;
    let den = 0;
    for (const k of limbs) {
      const bt = map[k] || 0;
      if (bt > 0) {
        sum += bt * BODY_LIMB_WEIGHTS[k];
        den += BODY_LIMB_WEIGHTS[k];
      }
    }
    return den > 0 ? r(sum / den, 1) : 0;
  };

  const weightedArmorBt = calcWeightedBt(armorLimbs, armorBtByLimb);
  const nonWinterArmorBt = calcWeightedBt(nonWinterArmorLimbs, nonWinterArmorBtByLimb);
  const winterBt = calcWeightedBt(winterLimbs, winterBtByLimb);

  const armorCoverageTier = getCorpsCoverageTier(armorLimbs);
  const nonWinterArmorTier = getCorpsCoverageTier(nonWinterArmorLimbs);
  const winterCoverageTier = getCorpsCoverageTier(winterLimbs);

  return {
    armorLimbs,
    nonWinterArmorLimbs,
    clothingLimbs,
    winterLimbs,
    armorCoverageFrac,
    clothingCoverageFrac,
    winterCoverageFrac,
    armorCoverageTier,
    nonWinterArmorTier,
    winterCoverageTier,
    armorCoverageLabel: formatLimbCoverageLabel(armorLimbs),
    weightedArmorBt,
    nonWinterArmorBt,
    winterBt,
  };
}

export interface PartyCarryAdjustment {
  /** Extra kg carried from teammates' bodies and/or carried teammate items */
  extraMassKg?: number;
  /** Own equipment item IDs currently being carried by a teammate (subtracted from owner's carried mass) */
  excludedItemIds?: string[];
  /** Character's monthly share of Shared Party Stash upkeep deducted automatically from CORPS Monthly Income */
  extraMonthlyUpkeepCr?: number;
}

export interface CharJournalEntry {
  id: string;
  date: string;
  title: string;
  notes: string;
  apDelta: number;
  spDelta: number;
  aspDelta: number;
  bankDelta: number;
  incomeDelta: number;
  goodsDelta: number;
  traitAdded?: CharAdvDisad;
}

export type PresencePrivacy = 'public' | 'viewing_only' | 'hidden';
export type AspPoolSource = 'ap' | 'sp' | 'none';

export interface CharPowerConditionalState {
  label: string;
  contextDiffs: string;
  effectivePow: number;
  effectSummary: string;
  rangeLabel: string;
  areaLabel: string;
  durationLabel: string;
  rollHint?: string;
}

export interface CharPowerEntry {
  id: string;
  name: string;
  category: string;
  powerLevel: number;
  attrSource?: 'pow' | 'hlt' | 'item_pow' | CharAttrKey;
  baseEffect: string;
  rangeLabel: string;
  areaLabel: string;
  durationLabel: string;
  activationLabel: string;
  visibleLabel?: 'Visible' | 'Invisible';
  categoryBreakdown?: string;
  limitationsText: string;
  apCost: number;
  spCost: number;
  focusCostCr?: number;
  religiousMagicDiff?: number;
  exertionCost: number;
  difficulty: number;
  rollAttr?: CharAttrKey;
  rollHint?: string;
  castingSkillKey?: string;
  combatSkillKey?: string;
  combatSkillName?: string;
  conditionalStates?: CharPowerConditionalState[];
  summary: string;
  notes?: string;
  payloadJson?: string;
  /** Optional ID of the Powers Forge library entry this power was copied from (edits stay local to the character) */
  sourceBuildId?: string;
  sourceBuildName?: string;
  /** Optional structured stat/attribute attachments (just like Traits), active when modsActive !== false */
  statModifiers?: TraitStatModifier[];
  highlightColor?: string;
  modsActive?: boolean;
  /** Whether this power appears on the Main Sheet (defaults to true when undefined) */
  showOnMainSheet?: boolean;
}

export interface PermanentInjuryEntry {
  id: string;
  description: string;
  apLost: number;
  targetAttr?: CharAttrKey | 'physLim';
  recovered?: boolean;
  surgeryRecovered?: boolean;
  notes?: string;
}

export interface AgingRollEntry {
  id: string;
  ageRolled: number;
  blockYears: 1 | 5;
  hltUsed: number;
  diff: number;
  roll: number;
  passed: boolean;
  apSpLost: number;
  offsetWithFrailness?: boolean;
  note?: string;
}

export interface SurvivalTrackerState {
  daysNoFood: number;
  halfRations: boolean;
  restingFood: boolean;
  hoursNoWater: number;
  hotHumidWater: boolean;
  /** CORPS Core p. 94: cumulative nights/days short of (12 - HLT) hrs sleep (+1 Diff / -1 Attr each). */
  daysSleepMissed?: number;
  /** @deprecated legacy field kept for backward compatibility; converted to days if daysSleepMissed is unset */
  hoursSleepMissed: number;
  poorSleepConditions: boolean;
  secondWindActive?: boolean;
}

export interface CorpsWeatherState {
  ambientC: number;
  medium: 'air' | 'water';
  windMs: number;
  wet: boolean;
  humid: boolean;
  winterClothing?: boolean;
  winterTl?: number;
  winterBt?: number;
  winterCoverage?: 'none' | 'torso' | 'partial' | 'full';
  clothingWarmthC?: number;
  climateControlC?: number;
  sealedSuit?: boolean;
  waterInsulated?: boolean;
  useFahrenheit?: boolean;
}

export interface CorpsCharacter {
  id: string;
  name: string;
  occupation: string;
  handedness?: 'right' | 'left' | '';
  folder?: string;
  campaignTl?: number;
  presencePrivacy?: PresencePrivacy;
  background: string;
  heightCm: number;
  weightKg: number;
  weightDetachedFromStr?: boolean;
  /** True once user manually edits Weight so STR changes won't overwrite custom human mass until re-synced */
  weightManualOverride?: boolean;
  ignoreOverweightEncumbrance?: boolean;
  sizeLevel?: number; // CORPS p. 26: integer -10 to +20 (5 AP per level in Ads & Disads)
  moveBonus?: number; // Custom flat m/s movement modifier
  age: number;
  agingConfig?: Partial<CharAgingConfig>;
  agingRolls?: AgingRollEntry[];
  locked?: boolean;
  baseAp: number;
  baseSp: number;
  asp: number;
  aspSource?: AspPoolSource;
  aspFromAp?: number;
  aspFromSp?: number;
  aspFree?: number;
  attrs: Record<CharAttrKey, number>;
  attrCostMods?: Partial<Record<CharAttrKey, TraitCostModValue>>;
  dodgeLvl: number;
  blockLvl: number;
  martialPunchBonus: number;
  martialKickBonus: number;
  punchFormula?: AttackFormulaConfig;
  kickFormula?: AttackFormulaConfig;
  punchDisplayName?: string;
  kickDisplayName?: string;
  customStats: string[];
  customStatFormulas?: (AttackFormulaConfig | null)[];
  hitLocs: Record<HitLocKey, HitLocationDamage>;
  /** When true, disables all automatic penalties/changes caused by taking damage (movement drop, bleed HLT loss, impairment & spillover penalties) */
  disableAutoDamageEffects?: boolean;
  exertionUsed: number;
  /** CORPS compounding rest/recovery timer + HLT modifier (Hospital, Good Rest, Harsh, etc.) */
  recoveryClock?: {
    elapsedHours: number;
    carryNlHours: number;
    carryLtDays: number;
    carryExHours?: number;
    exHealProgress?: number;
    nlHealProgress?: number;
    ltHealProgress?: number;
    careCostAccruedCr?: number;
    hltMod: number;
    hltModPreset?: string;
  };
  /** CORPS Basic p. 52: Lifetime cumulative lethal impairment taken (every +10 = −1 AP or equivalent Physical Lim) */
  cumulativeLethalTaken?: number;
  permanentInjuries?: PermanentInjuryEntry[];
  survivalState?: SurvivalTrackerState;
  weatherState?: CorpsWeatherState;
  injuries: string[];
  advDisads: CharAdvDisad[];
  powers?: CharPowerEntry[];
  skills: CharSkill[];
  journal: CharJournalEntry[];
  notes: string;
  yearsOfWork: number;
  /** CORPS Basic p. 28: Optional Seniority rule (+5 Cr/yr up to 10 yrs); default false per core rules */
  useWealthSeniority?: boolean;
  skillLevelWealth: number;
  extraSavingsCr: number;
  spentCr: number;
  moneyMultiplier: number; // Social Class multiplier (scales BOTH Bank and Salary)
  bankMultiplier: number;  // Expansion Wealth multiplier (scales Bank ONLY; default 1)
  loans?: CharLoanEntry[]; // CORPS Basic pp. 28–29 loans, financed goods (10x cap) & starting debt
  equipment: CharEquipmentItem[];
  loadoutPresets?: CorpsLoadoutPreset[];
  linkedVehicles?: CharLinkedVehicle[];
  combatConditions?: CorpsCombatCondition[];
  soloCombat?: CorpsCombatSession;
  bleedingWounds?: BleedingWound[];
  companions?: CharCompanion[];
  photos: CharPhoto[];
  activePhotoIdx: number;
  photoViewMode: 'single' | 'grid';
}

// CORPS Basic p. 47 exact 1d10 Hit Location table:
// 1 = Head/neck, 2 = Right arm, 3-4 = Chest, 5 = Left arm, 6 = Abdomen,
// 7 = Upper right leg, 8 = Upper left leg, 9 = Lower right leg, 10 = Lower left leg
export const HIT_LOCATION_META: { key: HitLocKey; label: string; roll: string; slots: EquipSlot[] }[] = [
  { key: 'head', label: 'Head (1)', roll: '1', slots: ['head', 'full_suit'] },
  { key: 'torso', label: 'Torso (3-4)', roll: '3-4', slots: ['torso', 'full_suit'] },
  { key: 'rArm', label: 'R. Arm (2)', roll: '2', slots: ['arms', 'hands', 'full_suit'] },
  { key: 'lArm', label: 'L. Arm (5)', roll: '5', slots: ['arms', 'hands', 'full_suit'] },
  { key: 'abdomen', label: 'Abdomen (6)', roll: '6', slots: ['torso', 'full_suit'] },
  { key: 'rLeg', label: 'R. Leg (7,9)', roll: '7,9', slots: ['legs', 'feet', 'full_suit'] },
  { key: 'lLeg', label: 'L. Leg (8,10)', roll: '8,10', slots: ['legs', 'feet', 'full_suit'] },
  { key: 'wholeBody', label: 'Whole Body', roll: 'All', slots: ['full_suit'] },
];

export const EQUIP_SLOT_LABELS: Record<EquipSlot, string> = {
  weapon_hand: 'Ready / Weapon',
  head: 'Head / Helmet',
  torso: 'Torso / Vest',
  arms: 'Arms / Sleeves',
  hands: 'Hands / Gauntlets',
  legs: 'Legs / Greaves',
  feet: 'Feet / Boots',
  full_suit: 'Full Suit / Sealed',
  carried: 'Carried Gear',
  stowed: 'Owned / Stowed (Locker)',
};

export const CHARGE_SOURCE_LABELS: Record<ChargeSource, string> = {
  free: 'Not Charged (Owned)',
  goods: 'Charge: Material Goods',
  bank: 'Charge: In the Bank',
  split: 'Multi-Pool Split (Goods / Bank / Loan)',
  loan: 'Buy on Loan (10× Cap)',
  income: 'Charge: Monthly Income',
};

/** Resolve exact funding split across Goods, Bank, Income, and Loan for an equipment item or linked vehicle */
export function calcItemFundingSplit(it: FundableAssetFields): {
  bankCr: number;
  goodsCr: number;
  incomeCr: number;
  loanCr: number;
} {
  const cost = Math.max(0, Math.round(Number(it.costCr) || 0));
  const src = it.chargeTo || 'free';
  if (src === 'bank') return { bankCr: cost, goodsCr: 0, incomeCr: 0, loanCr: 0 };
  if (src === 'goods') return { bankCr: 0, goodsCr: cost, incomeCr: 0, loanCr: 0 };
  if (src === 'income') return { bankCr: 0, goodsCr: 0, incomeCr: cost, loanCr: 0 };
  if (src === 'split') {
    const hasExplicitParts =
      it.splitGoodsCr !== undefined || it.splitBankCr !== undefined || it.splitLoanCr !== undefined;
    const goodsPart = Math.max(
      0,
      Math.round(Number(it.splitGoodsCr ?? (hasExplicitParts ? 0 : Math.floor(cost / 2))) || 0)
    );
    const loanPart = Math.max(0, Math.round(Number(it.splitLoanCr ?? 0) || 0));
    const bankPart =
      it.splitBankCr !== undefined
        ? Math.max(0, Math.round(Number(it.splitBankCr) || 0))
        : Math.max(0, cost - goodsPart - loanPart);
    return { bankCr: bankPart, goodsCr: goodsPart, incomeCr: 0, loanCr: loanPart };
  }
  if (src === 'loan') {
    const downBank = Math.max(0, Math.min(cost, Math.round(Number(it.loanDownPaymentCr) || 0)));
    const downGoods = Math.max(
      0,
      Math.min(Math.max(0, cost - downBank), Math.round(Number(it.loanDownGoodsCr) || 0))
    );
    return {
      bankCr: downBank,
      goodsCr: downGoods,
      incomeCr: 0,
      loanCr: Math.max(0, cost - downBank - downGoods),
    };
  }
  return { bankCr: 0, goodsCr: 0, incomeCr: 0, loanCr: 0 };
}

export interface SizeEffectsSummary {
  sizeLevel: number;
  massMult: number;
  meleeReachMod: number;
  toHitDiffMod: number;
  moveMod: number;
  fillsHex: boolean;
  hexCount: number;
  heightDeltaCm: number;
  heightMult: number;
  hexReachBonus: number;
  summary: string;
}

export function sizeMassMultiplier(sizeLevel: number): number {
  const s = Math.round(Number(sizeLevel) || 0);
  const raw = s >= 0 ? Math.pow(1.5, s) : Math.pow(0.5, Math.abs(s));
  return Number.isFinite(raw) ? raw : s >= 0 ? Number.MAX_VALUE : 0;
}

/** CORPS Size rules (Core p. 26) with per-level automatic Height scaling (+50cm/lvl up, ÷1.5/÷2 down) */
export function calcSizeEffects(sizeLevel: number): SizeEffectsSummary {
  const s = Math.round(Number(sizeLevel) || 0);
  const massMult = sizeMassMultiplier(s);
  if (s >= 0) {
    const pairs = Math.floor(s / 2);
    const hexReachBonus = Math.floor(s / 4);
    const roundedMass = r(massMult, 3);
    const heightDeltaCm = s * 50;
    const heightM = r(heightDeltaCm / 100, 1);
    const summary =
      s === 0
        ? 'Normal human size (×1 mass)'
        : `Size +${s}: ×${roundedMass} mass, +${s} melee reach, +${heightM}m height${pairs > 0 ? `, −${pairs} to be hit, +${pairs} move` : ''}${hexReachBonus > 0 ? `, +${hexReachBonus} hex reach` : ''}`;
    return {
      sizeLevel: s,
      massMult: roundedMass,
      meleeReachMod: s,
      toHitDiffMod: -pairs,
      moveMod: pairs,
      fillsHex: s >= 2,
      hexCount: s >= 2 ? Math.max(1, pairs) : 0,
      heightDeltaCm,
      heightMult: 1,
      hexReachBonus,
      summary,
    };
  }
  const d = Math.abs(s);
  const roundedMass = r(massMult, 4);
  // Every -2 Size halves height, with ×1.5 intermediate steps on odd levels:
  // 0 -> /1, -1 -> /1.5, -2 -> /2, -3 -> /3, -4 -> /4, -5 -> /6, -6 -> /8 ...
  const heightDivisor =
    d % 2 === 0 ? Math.pow(2, d / 2) : 1.5 * Math.pow(2, (d - 1) / 2);
  const heightMult = 1 / heightDivisor;
  const divisorLabel = Number.isInteger(heightDivisor) ? `${heightDivisor}` : `${r(heightDivisor, 2)}`;
  const summary = `Size −${d}: ×${roundedMass} mass, ÷${divisorLabel} height, −${d} melee reach, +${d} to be hit, −${d} move`;
  return {
    sizeLevel: s,
    massMult: roundedMass,
    meleeReachMod: -d,
    toHitDiffMod: d,
    moveMod: -d,
    fillsHex: false,
    hexCount: 0,
    heightDeltaCm: 0,
    heightMult,
    hexReachBonus: 0,
    summary,
  };
}

export function scaleBodyForSizeChange(
  weightKg: number,
  heightCm: number,
  oldSizeLevel: number,
  newSizeLevel: number
): { weightKg: number; heightCm: number; sizeLevel: number } {
  const prevS = Math.round(Number(oldSizeLevel) || 0);
  const nextS = Math.round(Number(newSizeLevel) || 0);
  if (prevS === nextS) {
    return { weightKg, heightCm, sizeLevel: nextS };
  }
  const prevFx = calcSizeEffects(prevS);
  const nextFx = calcSizeEffects(nextS);

  // Exact CORPS mass scaling: 1.5^n for positive size, 0.5^|n| for negative size
  const massRatio =
    prevFx.massMult > 0 && Number.isFinite(nextFx.massMult / prevFx.massMult)
      ? nextFx.massMult / prevFx.massMult
      : 1;
  const rawWeight = Math.max(0, (Number(weightKg) || 60) * massRatio);
  const scaledWeight = !Number.isFinite(rawWeight)
    ? weightKg
    : rawWeight < 10
      ? r(rawWeight, 3)
      : Math.round(rawWeight * 10) / 10;

  // Per-level automatic height scaling:
  // Positive size: +50cm (+0.5m) per level (+1m per 2 levels)
  // Negative size: every -2 halves height with ×1.5 odd steps
  const curH = Math.max(0.01, Number(heightCm) || 175);
  const baseH =
    prevS >= 0
      ? Math.max(1, curH - prevFx.heightDeltaCm)
      : Math.max(1, prevFx.heightMult > 0 ? curH / prevFx.heightMult : curH);
  const rawHeight =
    nextS >= 0
      ? baseH + nextFx.heightDeltaCm
      : baseH * nextFx.heightMult;
  const scaledHeight = !Number.isFinite(rawHeight)
    ? heightCm
    : rawHeight < 10
      ? r(Math.max(0, rawHeight), 2)
      : Math.round(rawHeight);

  return {
    weightKg: scaledWeight,
    heightCm: scaledHeight,
    sizeLevel: nextS,
  };
}

export function makeDefaultCharacter(): CorpsCharacter {
  return {
    id: '',
    name: '',
    occupation: '',
    folder: 'General',
    campaignTl: 10,
    presencePrivacy: 'public',
    background: '',
    heightCm: 175,
    weightKg: 60,
    weightDetachedFromStr: false,
    sizeLevel: 0,
    moveBonus: 0,
    age: 20,
    agingConfig: { ...DEFAULT_AGING_CONFIG },
    locked: false,
    baseAp: 150,
    baseSp: 100,
    asp: 0,
    aspSource: 'ap',
    aspFromAp: 0,
    aspFromSp: 0,
    aspFree: 0,
    attrs: {
      STR: 4,
      AGL: 4,
      AWR: 4,
      WIL: 4,
      HLT: 4,
      POW: 1,
    },
    attrCostMods: {
      STR: { kind: 'normal', factor: 1 },
      AGL: { kind: 'normal', factor: 1 },
      AWR: { kind: 'normal', factor: 1 },
      WIL: { kind: 'normal', factor: 1 },
      HLT: { kind: 'normal', factor: 1 },
      POW: { kind: 'normal', factor: 1 },
    },
    dodgeLvl: 0,
    blockLvl: 0,
    martialPunchBonus: 0,
    martialKickBonus: 0,
    customStats: ['', '', ''],
    customStatFormulas: [null, null, null],
    hitLocs: {
      head: { nl: 0, lt: 0, imp: 0, manualArmor: 0, modSoak: 0, modBt: 0 },
      torso: { nl: 0, lt: 0, imp: 0, manualArmor: 0, modSoak: 0, modBt: 0 },
      lArm: { nl: 0, lt: 0, imp: 0, manualArmor: 0, modSoak: 0, modBt: 0 },
      rArm: { nl: 0, lt: 0, imp: 0, manualArmor: 0, modSoak: 0, modBt: 0 },
      abdomen: { nl: 0, lt: 0, imp: 0, manualArmor: 0, modSoak: 0, modBt: 0 },
      lLeg: { nl: 0, lt: 0, imp: 0, manualArmor: 0, modSoak: 0, modBt: 0 },
      rLeg: { nl: 0, lt: 0, imp: 0, manualArmor: 0, modSoak: 0, modBt: 0 },
      wholeBody: { nl: 0, lt: 0, imp: 0, manualArmor: 0, modSoak: 0, modBt: 0 },
    },
    exertionUsed: 0,
    injuries: [],
    advDisads: [],
    powers: [],
    skills: [],
    journal: [],
    notes: '',
    yearsOfWork: 0,
    skillLevelWealth: 0,
    extraSavingsCr: 0,
    spentCr: 0,
    moneyMultiplier: 1,
    bankMultiplier: 1,
    equipment: [],
    bleedingWounds: [],
    companions: [],
    photos: [],
    activePhotoIdx: 0,
    photoViewMode: 'single',
  };
}

export const CHARACTER_TEMPLATES: { id: string; label: string; desc: string; build: () => CorpsCharacter }[] = [
  {
    id: 'blank_100_50',
    label: 'Blank Sheet (100 AP / 50 SP)',
    desc: 'Low-powered / everyday civilian starting budget (100 AP / 50 SP).',
    build: () => {
      const ch = makeDefaultCharacter();
      ch.baseAp = 100;
      ch.baseSp = 50;
      return ch;
    },
  },
  {
    id: 'blank_150',
    label: 'Blank Sheet (150 AP / 100 SP)',
    desc: 'Standard CORPS starting operative budget (150 AP / 100 SP).',
    build: makeDefaultCharacter,
  },
  {
    id: 'blank_200_150',
    label: 'Blank Sheet (200 AP / 150 SP)',
    desc: 'Experienced / veteran operative starting budget (200 AP / 150 SP).',
    build: () => {
      const ch = makeDefaultCharacter();
      ch.baseAp = 200;
      ch.baseSp = 150;
      return ch;
    },
  },
  {
    id: 'blank_200_200',
    label: 'Blank Sheet (200 AP / 200 SP)',
    desc: 'Elite / heroic specialist starting budget (200 AP / 200 SP).',
    build: () => {
      const ch = makeDefaultCharacter();
      ch.baseAp = 200;
      ch.baseSp = 200;
      return ch;
    },
  },
  {
    id: 'investigator',
    label: 'Field Investigator (150 AP)',
    desc: 'Perception, social, forensics, and light sidearm training — no prefilled name.',
    build: () => {
      const ch = makeDefaultCharacter();
      ch.occupation = 'Investigator';
      ch.age = 26;
      ch.weightKg = 60;
      ch.attrs = { STR: 4, AGL: 5, AWR: 7, WIL: 6, HLT: 5, POW: 1 };
      ch.dodgeLvl = 2;
      ch.yearsOfWork = 4;
      ch.skillLevelWealth = 5;
      ch.skills = [
        { id: 'sk_1', name: 'Firearms', attr: 'AGL', level: 4, costShift: 0, misc: 0, exp: 0, secondary: [] },
        { id: 'sk_2', name: 'Observation', attr: 'AWR', level: 5, costShift: 0, misc: 0, exp: 0, secondary: [] },
        { id: 'sk_3', name: 'Invest. Res.', attr: 'AWR', level: 5, costShift: 0, misc: 0, exp: 0, secondary: [] },
        { id: 'sk_4', name: 'Psychology', attr: 'AWR', level: 4, costShift: 0, misc: 0, exp: 0, secondary: [] },
        { id: 'sk_5', name: 'Stealth', attr: 'AGL', level: 4, costShift: 0, misc: 0, exp: 0, secondary: [] },
        { id: 'sk_6', name: 'Land Vehicles', attr: 'AGL', level: 3, costShift: 0, misc: 0, exp: 0, secondary: [] },
      ];
      return ch;
    },
  },
  {
    id: 'tactical',
    label: 'Tactical Specialist (150 AP)',
    desc: 'Athletic combatant with firearms, martial arts sub-skills, and load tolerance.',
    build: () => {
      const ch = makeDefaultCharacter();
      ch.occupation = 'Security Specialist';
      ch.age = 28;
      ch.weightKg = 90;
      ch.attrs = { STR: 6, AGL: 6, AWR: 5, WIL: 5, HLT: 6, POW: 1 };
      ch.dodgeLvl = 2;
      ch.blockLvl = 2;
      ch.yearsOfWork = 6;
      ch.skillLevelWealth = 6;
      ch.advDisads = [{ id: 'ad_1', name: 'Pain Tolerance', ap: 5, sp: 0, note: 'Ignores NL impairment per hit up to WIL Apt.' }];
      ch.skills = [
        {
          id: 'sk_1',
          name: 'Firearms',
          attr: 'AGL',
          level: 6,
          costShift: 0,
          misc: 0,
          exp: 0,
          secondary: [
            { id: 'sec_1', name: 'Pistols', level: 2, costShift: 0, misc: 0, exp: 0, tertiary: [] },
          ],
        },
        {
          id: 'sk_2',
          name: 'Martial Arts',
          attr: 'AGL',
          level: 5,
          costShift: 1, // CORPS p.7: Normal Martial Arts is +1 Difficulty
          misc: 0,
          exp: 0,
          secondary: [
            { id: 'sec_2', name: 'Punch', level: 2, costShift: 0, misc: 0, exp: 0, tertiary: [] },
            { id: 'sec_3', name: 'Dodge', level: 2, costShift: 0, misc: 0, exp: 0, tertiary: [] },
          ],
        },
        { id: 'sk_3', name: 'Athletics', attr: 'STR', level: 4, costShift: 0, misc: 0, exp: 0, secondary: [] },
        { id: 'sk_4', name: 'First Aid', attr: 'AWR', level: 3, costShift: 0, misc: 0, exp: 0, secondary: [] },
        { id: 'sk_5', name: 'Survival', attr: 'AWR', level: 3, costShift: 0, misc: 0, exp: 0, secondary: [] },
      ];
      return ch;
    },
  },
  {
    id: 'sup_dreamtime_hero',
    label: 'Dreamtime Hero (150 AP / 150 SP)',
    desc: 'Dreamtime (TL1): 150 AP / 150 SP; avg STR 5, AGL 4, AWR 4, WIL 4, HLT 5, POW 3; 10 free SP Poetic Magic + 8 starting items & 1-person hut.',
    build: () => {
      const ch = makeDefaultCharacter();
      ch.baseAp = 150;
      ch.baseSp = 150;
      ch.occupation = 'Clan Hunter / Seeker';
      ch.attrs = { STR: 5, AGL: 4, AWR: 4, WIL: 4, HLT: 5, POW: 3 };
      ch.notes = 'Dreamtime starting gear: 8 equipment items + 1-person hut (or 4 extra items). All non-Afflicted PCs get 10 free SP toward Poetic Magic.';
      return ch;
    },
  },
  {
    id: 'sup_apoc_human',
    label: 'Apocalypse Human (120 AP / 80 SP)',
    desc: 'Apocalypse pp.8–9: 120 AP / 80 SP; over age 50 gains Natural Debility (POW); may use any power framework with background.',
    build: () => {
      const ch = makeDefaultCharacter();
      ch.baseAp = 120;
      ch.baseSp = 80;
      ch.occupation = 'Wasteland Survivor';
      ch.notes = 'Apocalypse Human: 120 AP / 80 SP. Humans over age 50 receive Natural Debility in POW; may access any power framework with GM approval.';
      return ch;
    },
  },
  {
    id: 'sup_apoc_solarri',
    label: 'Apocalypse Solarri — Gold Alferi (150 AP / 150 SP)',
    desc: 'Apocalypse p.10: 150 AP / 150 SP; ~1,200 yr lifespan; Ritual magic framework only.',
    build: () => {
      const ch = makeDefaultCharacter();
      ch.baseAp = 150;
      ch.baseSp = 150;
      ch.occupation = 'Solarri (Gold Alferi)';
      ch.attrs = { STR: 4, AGL: 5, AWR: 5, WIL: 5, HLT: 4, POW: 4 };
      ch.advDisads = [
        { id: 'ad_sol', name: 'Alferi Longevity & Racial Framework [Apocalypse]', ap: 0, sp: 0, note: 'Solarri: ~1,200 yr lifespan; Ritual magic only.' },
      ];
      return ch;
    },
  },
  {
    id: 'sup_apoc_lunarri',
    label: 'Apocalypse Lunarri — Silver Alferi (150 AP / 150 SP)',
    desc: 'Apocalypse p.11: 150 AP / 150 SP; ~1,200 yr lifespan; Psionics only; subject to Lunarri Syndrome (late TL9 cap).',
    build: () => {
      const ch = makeDefaultCharacter();
      ch.baseAp = 150;
      ch.baseSp = 150;
      ch.occupation = 'Lunarri (Silver Alferi)';
      ch.attrs = { STR: 4, AGL: 5, AWR: 5, WIL: 5, HLT: 4, POW: 4 };
      ch.advDisads = [
        { id: 'ad_lun1', name: 'Alferi Longevity & Racial Framework [Apocalypse]', ap: 0, sp: 0, note: 'Lunarri: ~1,200 yr lifespan; Psionics only.' },
        { id: 'ad_lun2', name: 'Lunarri Syndrome [Apocalypse]', ap: 0, sp: 0, note: 'Mental block caps Lunarri tech at late TL9; 25%+ researcher insanity rate.' },
      ];
      return ch;
    },
  },
  {
    id: 'sup_apoc_obscurarri',
    label: 'Apocalypse Obscurarri — Dark Alferi (150 AP / 150 SP)',
    desc: 'Apocalypse p.11: 150 AP / 150 SP; ~1,200 yr lifespan; Necromancy only & undead symbiosis.',
    build: () => {
      const ch = makeDefaultCharacter();
      ch.baseAp = 150;
      ch.baseSp = 150;
      ch.occupation = 'Obscurarri (Dark Alferi)';
      ch.attrs = { STR: 4, AGL: 5, AWR: 5, WIL: 5, HLT: 4, POW: 4 };
      ch.advDisads = [
        { id: 'ad_obs', name: 'Alferi Longevity & Racial Framework [Apocalypse]', ap: 0, sp: 0, note: 'Obscurarri: ~1,200 yr lifespan; Necromancy only & undead symbiosis.' },
      ];
      return ch;
    },
  },
  {
    id: 'sup_apoc_indomitarri',
    label: 'Apocalypse Indomitarri — Wild Alferi (180 AP / 120 SP)',
    desc: 'Apocalypse p.12: 180 AP / 120 SP; ~1,200 yr lifespan; Totemic/Elemental magic only (Dance of the Dead).',
    build: () => {
      const ch = makeDefaultCharacter();
      ch.baseAp = 180;
      ch.baseSp = 120;
      ch.occupation = 'Indomitarri (Wild Alferi)';
      ch.attrs = { STR: 5, AGL: 6, AWR: 5, WIL: 5, HLT: 6, POW: 3 };
      ch.advDisads = [
        { id: 'ad_ind', name: 'Alferi Longevity & Racial Framework [Apocalypse]', ap: 0, sp: 0, note: 'Indomitarri: ~1,200 yr lifespan; Totemic/Elemental magic only.' },
      ];
      return ch;
    },
  },
  {
    id: 'sup_apoc_half_alferi',
    label: 'Apocalypse Half-Alferi (135 AP / 115 SP)',
    desc: 'Apocalypse p.13: 135 AP / 115 SP (average of Human + Alferi parents); ~300 yr lifespan.',
    build: () => {
      const ch = makeDefaultCharacter();
      ch.baseAp = 135;
      ch.baseSp = 115;
      ch.occupation = 'Half-Alferi';
      ch.notes = 'Apocalypse Half-Alferi: average of Human (120/80) and Alferi parent (150/150 or 180/120); ~300 yr lifespan.';
      return ch;
    },
  },
  {
    id: 'sup_tl_patrol',
    label: 'TimeLords Patrol Agent (100 AP / 100 SP)',
    desc: 'TimeLords: Secondary/Patrol agent starting budget (100 AP / 100 SP; bump to 150/150 for heroic Patrol) with Matrix/Knowing/Feeling skills.',
    build: () => {
      const ch = makeDefaultCharacter();
      ch.baseAp = 100;
      ch.baseSp = 100;
      ch.occupation = 'Time Patrol Agent';
      ch.skills = [
        { id: 'sk_tl1', name: 'Matrix', attr: 'WIL', level: 4, costShift: 0, misc: 0, exp: 0, secondary: [] },
        { id: 'sk_tl2', name: 'Knowing', attr: 'AWR', level: 3, costShift: 0, misc: 0, exp: 0, secondary: [] },
        { id: 'sk_tl3', name: 'Feeling', attr: 'AWR', level: 3, costShift: 0, misc: 0, exp: 0, secondary: [] },
      ];
      return ch;
    },
  },
];

export interface CharCarryRow {
  label: string;
  maxKg: number;
  penalty: number;
  active: boolean;
}

export interface CharTertiaryComputed extends CharSubSkill {
  /** Effective total skill level = Primary + Secondary + Tertiary */
  totalLevel: number;
  cost: number;
  maxAllowed: number;
  exceedsLimit: boolean;
  easyZeroWarning: boolean;
}

export interface CharSecondaryComputed extends CharSubSkill {
  /** Effective total skill level = Primary + Secondary */
  totalLevel: number;
  cost: number;
  subCostSum: number;
  maxAllowed: number;
  exceedsLimit: boolean;
  easyZeroWarning: boolean;
  tertiaryComputed: CharTertiaryComputed[];
}

export interface CharSkillComputed extends CharSkill {
  apt: number;
  attrMax: number;
  /** Effective skill level including any active Power Aptitude boost (does not add SP cost) */
  effectiveLevel: number;
  /** Bonus/delta granted by Power attribute boosts that raised governing Aptitude */
  powerSkillBoost: number;
  powerBoostColor?: string;
  activeAttrMod?: AttrSubAttachment;
  cost: number;
  subSkillCost: number;
  totalSp: number;
  exceedsAttr: boolean;
  easyZeroWarning: boolean;
  secondaryComputed: CharSecondaryComputed[];
}

export interface CharHitLocComputed {
  key: HitLocKey;
  label: string;
  nl: number;
  lt: number;
  imp: number;
  maxLt: number;
  turnShock: number;
  adjSpillover: number;
  globalPenalty: number;
  totalSkillPenalty: number;
  skillPenaltyBreakdown: string;
  brokenBone: boolean;
  manualBrokenBone?: boolean;
  ampFatal: boolean;
  /** User's own raw manual modifier stored on this specific hit location */
  ownModSoak: number;
  ownModBt: number;
  /** Automatic modifier contributed by powers, traits, and Whole Body modifier */
  traitModSoak: number;
  traitModBt: number;
  /** Combined modifier (ownMod + traitMod) */
  modSoak: number;
  modBt: number;
  armorAv: number;
  soak: number;
  bt: number;
}

export interface CharDerived {
  effectiveAttrs: Record<CharAttrKey, number>;
  traitMods: Partial<Record<TraitModTarget, TraitModEntry>>;
  attrAttachments: Record<CharAttrKey, AttrSubAttachment[]>;
  powerAptSkillBoost: Record<CharAttrKey, number>;
  attrApt: Record<CharAttrKey, number>;
  attrCost: Record<CharAttrKey, number>;
  attrApSpent: number;
  mechanicalAge: number;
  apparentAge: number;
  resolvedAgingConfig: CharAgingConfig;
  ageBonusAp: number;
  ageBonusSp: number;
  agingRollApLoss: number;
  agingRollSpLoss: number;
  agingRollsCount: number;
  advApSum: number;
  advSpSum: number;
  powerApSum: number;
  powerSpSum: number;
  aspSource: AspPoolSource;
  aspFromAp: number;
  aspFromSp: number;
  aspFree: number;
  aspApSpent: number;
  aspSpSpent: number;
  journalApDelta: number;
  journalSpDelta: number;
  journalAspDelta: number;
  journalBankDelta: number;
  journalIncomeDelta: number;
  journalGoodsDelta: number;
  totalApBudget: number;
  remainingAp: number;
  totalSpBudget: number;
  skillPrimaryCostSum: number;
  skillSubCostSum: number;
  skillCostSum: number;
  skillMiscSum: number;
  remainingSp: number;
  aspTotal: number;
  sizeLevel: number;
  sizeEffects: SizeEffectsSummary;
  sizeToHitMod: number;
  sizeReachMod: number;
  sizeReachHexBonus: number;
  sizeMoveMod: number;
  effectiveHeightCm: number;
  effectiveWeightKg: number;
  normalHeightCm: number;
  heightPctVsAvg: number;
  normalWeightKg: number;
  weightPctVsAvg: number;
  weightDetachedFromStr: boolean;
  overweightEncumbranceKg: number;
  ownFearRating: number;
  carryRows: CharCarryRow[];
  carriedMassKg: number;
  droppedMassKg: number;
  vehicleStowedMassKg: number;
  ownedMassKg: number;
  encumbrancePenalty: number;
  encumbranceLabel: string;
  armorLayerWarnings: string[];
  baseDefense: number;
  plusDodge: number;
  plusBlock: string;
  plusBlockVal: number;
  shieldBlockBonus: number;
  plusBoth: string;
  punchSkillEffective: number;
  kickSkillEffective: number;
  /** Pure STR Aptitude base DV for armed melee weapons (CORPS Basic p. 45: round(STR / 4), without Martial Arts). */
  meleeBaseDamage: number;
  punchDamage: number;
  kickDamage: number;
  punchSecondaryDamage?: number;
  kickSecondaryDamage?: number;
  punchDamageDisplay: string;
  kickDamageDisplay: string;
  punchFormulaText: string;
  kickFormulaText: string;
  ambidexterityOffset: number;
  exertionBaseHlt: number;
  exertionCurrentHlt: number;
  exertionHltLost: number;
  exertionKoRemaining: number;
  /** CORPS pp. 51, 83–84: Exertion Recovery Base HLT (strictly Base HLT — not Exertion Advs or Healthy) */
  exertionRecoveryBaseHlt: number;
  /** Current Exertion Recovery HLT: max(1, Base HLT - (exertionHltLost + bleedHltLost)) per CORPS p. 84 */
  currentExertionRecoveryHlt: number;
  /** CORPS p. 24: Injury Healing HLT (Base HLT + HLT_healing reduced by bleeding & sub-baseline exertion; NOT floored at 1 before care) */
  recoveryHlt: number;
  exertionMax: number;
  survivalExertion: number;
  totalExertionUsed: number;
  exertionRemaining: number;
  currentHlt: number;
  exertionPenalty: number;
  sleepPenalty: number;
  survivalSummary: ReturnType<typeof calcSurvivalDeprivation>;
  weatherExposure: ReturnType<typeof calcFeltTemperature>;
  bleedHltLost: number;
  activeBleedersCount: number;
  bleedKoHltBudget: number;
  bleedDeathHltBudget: number;
  bleedUnconsciousMin: number | null;
  bleedDeathMin: number | null;
  /** @deprecated alias kept for backwards compatibility — use currentHlt */
  exertionBt: number;
  btBase: number;
  hitLocRows: CharHitLocComputed[];
  wornCoverage: WornCoverageSummary;
  skillsComputed: CharSkillComputed[];
  skillWarnings: string[];
  baseMonthlyIncomeCr: number;
  baseBankCr: number;
  startingBankCr: number;
  baseMaterialGoodsCr: number;
  chargedToBankCr: number;
  chargedToIncomeCr: number;
  chargedToGoodsCr: number;
  chargedToLoanCr: number;
  cashLoansBankCr: number;
  totalLoanPrincipalCr: number;
  totalLoanRemainingCr: number;
  totalLoanMonthlyCr: number;
  loanCapacityRemainingCr: number;
  loanOverCap: boolean;
  totalMissedLoanPayments: number;
  loanSpBonus: number;
  totalMonthlyUpkeepCr: number;
  sharedPartyUpkeepCr: number;
  inTheBankCr: number;
  monthlyIncomeCr: number;
  materialGoodsCr: number;
  maxLoanedGoodsCr: number;
  totalEquipmentCostCr: number;
  attachedCustomStats: AttachedCustomStatEntry[];
}

export function calcItemTotalMassKg(it: CharEquipmentItem): number {
  const base = Math.max(0, Number(it.massKg) || 0);
  const ammoMass = calcItemAmmoMassKg(it.ammo);
  return base + ammoMass;
}

export function calcCharacter(ch: CorpsCharacter, carryAdjust?: PartyCarryAdjustment): CharDerived {
  // 0. Collect structured stat modifiers from Advantages/Disadvantages AND active Powers
  const traitMods: Partial<Record<TraitModTarget, TraitModEntry>> = {};
  const traitOnlyAttrDelta: Record<CharAttrKey, number> = { STR: 0, AGL: 0, AWR: 0, WIL: 0, HLT: 0, POW: 0 };
  const powerAttrDelta: Record<CharAttrKey, number> = { STR: 0, AGL: 0, AWR: 0, WIL: 0, HLT: 0, POW: 0 };
  const powerAttrColor: Partial<Record<CharAttrKey, string>> = {};
  const rawAttachments: Array<{
    id: string;
    sourceKind: 'trait' | 'power';
    sourceId: string;
    sourceName: string;
    parentAttr: CharAttrKey;
    target: TraitModTarget;
    label: string;
    delta: number;
    color: string;
    allowForSkills: boolean;
  }> = [];

  const attachedCustomStats: AttachedCustomStatEntry[] = [];

  const pushModifier = (
    sourceKind: 'trait' | 'power',
    sourceId: string,
    sourceName: string,
    color: string,
    m: TraitStatModifier,
    resolvedDelta: number
  ) => {
    const target: TraitModTarget =
      (m.target as string) === 'HLT_movement' ? 'HLT_exertion' : m.target;
    if (!target) return;

    if (target === 'custom_attack' || target === 'custom_stat') {
      const isDynamic = Boolean(m.valueMode && m.valueMode !== 'fixed');
      attachedCustomStats.push({
        id: m.id || `${sourceId}_${target}_${attachedCustomStats.length}`,
        kind: target === 'custom_attack' ? 'attack' : 'stat',
        label:
          m.customLabel?.trim() ||
          (target === 'custom_attack' ? `${sourceName} Attack` : `${sourceName} Stat`),
        value: resolvedDelta,
        formulaLabel: isDynamic ? formatTraitModFormula(m) : undefined,
        damageType: target === 'custom_attack' ? (m.damageType || 'NL') : undefined,
        unit: target === 'custom_stat' ? (m.customUnit?.trim() || undefined) : 'DV',
        sourceKind,
        sourceId,
        sourceName,
        color,
      });
      return;
    }

    const delta = resolvedDelta;
    if (delta === 0) return;
    const cur = traitMods[target];
    const srcEntry = {
      traitId: sourceId,
      traitName: sourceName,
      delta,
      color,
      sourceKind,
      customLabel: m.customLabel?.trim() || undefined,
    };
    if (!cur) {
      traitMods[target] = {
        total: delta,
        color,
        sources: [srcEntry],
      };
    } else {
      cur.total = r(cur.total + delta, 3);
      cur.sources.push(srcEntry);
    }
    if ((CHAR_ATTR_KEYS as string[]).includes(target)) {
      const ak = target as CharAttrKey;
      if (sourceKind === 'power') {
        powerAttrDelta[ak] = r(powerAttrDelta[ak] + delta, 3);
        if (!powerAttrColor[ak]) powerAttrColor[ak] = color;
      } else {
        traitOnlyAttrDelta[ak] = r(traitOnlyAttrDelta[ak] + delta, 3);
      }
    }
    const parentAttr = getParentAttrForTarget(target);
    if (parentAttr) {
      const meta = TRAIT_MOD_TARGET_META.find((t) => t.target === target);
      rawAttachments.push({
        id: m.id || `${sourceId}_${target}`,
        sourceKind,
        sourceId,
        sourceName,
        parentAttr,
        target,
        label: m.customLabel?.trim() || meta?.shortLabel || meta?.label || target,
        delta,
        color,
        allowForSkills: m.allowForSkills !== false,
      });
    }
  };

  interface RawModItem {
    sourceKind: 'trait' | 'power';
    sourceId: string;
    sourceName: string;
    color: string;
    mod: TraitStatModifier;
    powerEffectivePow?: number;
  }

  const allRawMods: RawModItem[] = [];
  for (const ad of ch.advDisads || []) {
    const color = ad.highlightColor || DEFAULT_TRAIT_HIGHLIGHT_COLOR;
    for (const m of ad.modifiers || []) {
      allRawMods.push({
        sourceKind: 'trait',
        sourceId: ad.id,
        sourceName: ad.name || 'Trait',
        color,
        mod: m,
      });
    }
  }
  for (const p of ch.powers || []) {
    if (p.modsActive === false) continue;
    const color = p.highlightColor || '#8b5cf6';
    for (const m of p.statModifiers || []) {
      allRawMods.push({
        sourceKind: 'power',
        sourceId: p.id,
        sourceName: p.name || 'Power',
        color,
        mod: m,
        powerEffectivePow: Number(p.powerLevel) || undefined,
      });
    }
  }

  // Pass 1: Fixed modifiers
  for (const item of allRawMods) {
    if (!item.mod.valueMode || item.mod.valueMode === 'fixed') {
      pushModifier(
        item.sourceKind,
        item.sourceId,
        item.sourceName,
        item.color,
        item.mod,
        Number(item.mod.delta) || 0
      );
    }
  }

  // Compute Pass-1 effective attributes so dynamic modifiers evaluate cleanly without circularity
  const pass1Attrs: Record<CharAttrKey, number> = {
    STR: Math.max(0, Math.round((Number(ch.attrs.STR) || 0) + traitOnlyAttrDelta.STR + powerAttrDelta.STR)),
    AGL: Math.max(0, Math.round((Number(ch.attrs.AGL) || 0) + traitOnlyAttrDelta.AGL + powerAttrDelta.AGL)),
    AWR: Math.max(0, Math.round((Number(ch.attrs.AWR) || 0) + traitOnlyAttrDelta.AWR + powerAttrDelta.AWR)),
    WIL: Math.max(0, Math.round((Number(ch.attrs.WIL) || 0) + traitOnlyAttrDelta.WIL + powerAttrDelta.WIL)),
    HLT: Math.max(0, Math.round((Number(ch.attrs.HLT) || 0) + traitOnlyAttrDelta.HLT + powerAttrDelta.HLT)),
    POW: Math.max(0, Math.round((Number(ch.attrs.POW) || 0) + traitOnlyAttrDelta.POW + powerAttrDelta.POW)),
  };

  // Pass 2: Dynamic modifiers (Attribute, Aptitude, or Effective POW scaling)
  for (const item of allRawMods) {
    if (item.mod.valueMode && item.mod.valueMode !== 'fixed') {
      const resolved = resolveTraitModifierDelta(item.mod, {
        attrs: pass1Attrs,
        powerEffectivePow: item.powerEffectivePow,
      });
      pushModifier(
        item.sourceKind,
        item.sourceId,
        item.sourceName,
        item.color,
        item.mod,
        resolved
      );
    }
  }
  const getMod = (t: TraitModTarget): number => traitMods[t]?.total ?? 0;

  const effectiveAttrs = {} as Record<CharAttrKey, number>;
  const prePowerAttrs = {} as Record<CharAttrKey, number>;
  const prePowerAttrApt = {} as Record<CharAttrKey, number>;
  const attrApt = {} as Record<CharAttrKey, number>;
  const powerAptSkillBoost = {} as Record<CharAttrKey, number>;
  const attrCost = {} as Record<CharAttrKey, number>;
  let attrApSpent = 0;

  for (const k of CHAR_ATTR_KEYS) {
    const baseLvl = Math.max(0, Math.round(Number(ch.attrs[k]) || 0));
    const prePwrLvl = Math.max(0, Math.round(baseLvl + traitOnlyAttrDelta[k]));
    const effLvl = Math.max(0, Math.round(baseLvl + traitOnlyAttrDelta[k] + powerAttrDelta[k]));
    prePowerAttrs[k] = prePwrLvl;
    effectiveAttrs[k] = effLvl;
    // CORPS p. 6: Aptitude = 1/4 of effective Attribute, rounded nearest
    prePowerAttrApt[k] = Math.round(prePwrLvl / 4);
    attrApt[k] = Math.round(effLvl / 4);
    // CORPS Power rule: Power attribute increases that raise Aptitude grant that Aptitude increase to every skill using the attribute!
    powerAptSkillBoost[k] = attrApt[k] - prePowerAttrApt[k];
    const basePts = baseLvl * baseLvl;
    // CORPS p. 23: Natural Aptitude = ÷N cost rounded up; Natural Debility = ×N cost (paid on base attribute)
    const pts = applyTraitCostMod(basePts, ch.attrCostMods?.[k]);
    attrCost[k] = pts;
    attrApSpent += pts;
  }

  const attrAttachments: Record<CharAttrKey, AttrSubAttachment[]> = {
    STR: [],
    AGL: [],
    AWR: [],
    WIL: [],
    HLT: [],
    POW: [],
  };
  for (const att of rawAttachments) {
    const effVal = Math.max(0, Math.round((effectiveAttrs[att.parentAttr] ?? 0) + att.delta));
    attrAttachments[att.parentAttr].push({
      ...att,
      effectiveValue: effVal,
      effectiveApt: Math.round(effVal / 4),
    });
  }
  const allAttrAttachments = CHAR_ATTR_KEYS.flatMap((k) => attrAttachments[k]);

  // CORPS p. 16 + Flipped Mechanical vs Physical (Apparent) Age Rules:
  // Inputted Age ALWAYS drives mechanical points/aging brackets,
  // while Apparent/Physical Age reflects the scaled aging rate (e.g., 2/3 past 16).
  const resolvedAgingConfig = resolveAgingConfig(ch.agingConfig);
  const actualAge = Math.max(0, Number.isFinite(Number(ch.age)) ? Number(ch.age) : 16);
  const mechanicalAge = actualAge;
  let apparentAge: number;
  if (actualAge <= resolvedAgingConfig.ageScaleStart) {
    apparentAge = actualAge;
  } else {
    const rawApp =
      resolvedAgingConfig.ageScaleStart +
      (actualAge - resolvedAgingConfig.ageScaleStart) *
        (resolvedAgingConfig.ageScaleNum / Math.max(1, resolvedAgingConfig.ageScaleDen));
    if (resolvedAgingConfig.ageScaleRounding === 'floor') apparentAge = Math.floor(rawApp);
    else if (resolvedAgingConfig.ageScaleRounding === 'ceil') apparentAge = Math.ceil(rawApp);
    else if (resolvedAgingConfig.ageScaleRounding === 'exact') apparentAge = r(rawApp, 2);
    else apparentAge = Math.round(rawApp);
  }
  const cappedMechanicalAge =
    resolvedAgingConfig.maxBonusAge !== null && mechanicalAge > resolvedAgingConfig.maturityAge
      ? Math.min(mechanicalAge, Math.max(resolvedAgingConfig.maturityAge, resolvedAgingConfig.maxBonusAge))
      : mechanicalAge;
  const ageDiff = cappedMechanicalAge - resolvedAgingConfig.maturityAge;
  const ageBonusAp = !resolvedAgingConfig.countAgeForPoints
    ? 0
    : ageDiff >= 0
      ? Math.round(ageDiff * resolvedAgingConfig.apPerYearOver)
      : Math.round(ageDiff * resolvedAgingConfig.apLossPerYearUnder);
  const ageBonusSp = !resolvedAgingConfig.countAgeForPoints
    ? 0
    : ageDiff >= 0
      ? Math.round(ageDiff * resolvedAgingConfig.spPerYearOver)
      : Math.round(ageDiff * resolvedAgingConfig.spLossPerYearUnder);

  // CORPS p. 16 & p. 22: Failed aging rolls automatically deduct AP and SP.
  // Taking Frailness (−5 AP/lvl, max ×1.3) offsets AP loss only; SP loss always applies.
  const agingRolls = Array.isArray(ch.agingRolls) ? ch.agingRolls : [];
  const agingRollApLoss = agingRolls.reduce(
    (s, entry) => s + (entry.passed || entry.offsetWithFrailness ? 0 : Math.max(0, Math.round(Number(entry.apSpLost) || 0))),
    0
  );
  const agingRollSpLoss = agingRolls.reduce(
    (s, entry) => s + (entry.passed ? 0 : Math.max(0, Math.round(Number(entry.apSpLost) || 0))),
    0
  );
  const agingRollsCount = agingRolls.length;

  const journal = Array.isArray(ch.journal) ? ch.journal : [];
  const journalApDelta = journal.reduce((s, e) => s + (Number(e.apDelta) || 0), 0);
  const journalSpDelta = journal.reduce((s, e) => s + (Number(e.spDelta) || 0), 0);
  const journalAspDelta = journal.reduce((s, e) => s + (Number(e.aspDelta) || 0), 0);
  const journalBankDelta = journal.reduce((s, e) => s + (Number(e.bankDelta) || 0), 0);
  const journalIncomeDelta = journal.reduce((s, e) => s + (Number(e.incomeDelta) || 0), 0);
  const journalGoodsDelta = journal.reduce((s, e) => s + (Number(e.goodsDelta) || 0), 0);

  const advApSum = (ch.advDisads || []).reduce((s, a) => s + (Number(a.ap) || 0), 0);
  const advSpSum = (ch.advDisads || []).reduce((s, a) => s + (Number(a.sp) || 0), 0);
  const powerApSum = (ch.powers || []).reduce((s, p) => s + (Number(p.apCost) || 0), 0);
  const powerSpSum = (ch.powers || []).reduce((s, p) => s + (Number(p.spCost) || 0), 0);

  const hasSplitAsp =
    ch.aspFromAp !== undefined || ch.aspFromSp !== undefined || ch.aspFree !== undefined;
  const legacyAsp = Math.max(0, Number(ch.asp) || 0);
  const aspSource: AspPoolSource =
    ch.aspSource === 'ap' || ch.aspSource === 'sp' || ch.aspSource === 'none'
      ? ch.aspSource
      : 'none';
  const aspFromAp = hasSplitAsp
    ? Math.max(0, Number(ch.aspFromAp) || 0)
    : aspSource === 'ap'
      ? legacyAsp
      : 0;
  const aspFromSp = hasSplitAsp
    ? Math.max(0, Number(ch.aspFromSp) || 0)
    : aspSource === 'sp'
      ? legacyAsp
      : 0;
  const aspFree = hasSplitAsp
    ? Math.max(0, Number(ch.aspFree) || 0)
    : aspSource === 'none'
      ? legacyAsp
      : 0;
  const aspApSpent = aspFromAp;
  const aspSpSpent = aspFromSp;
  const aspBaseTotal = aspFromAp + aspFromSp + aspFree;

  const baseAp = Number.isFinite(Number(ch.baseAp)) ? Number(ch.baseAp) : 150;
  const baseSp = Number.isFinite(Number(ch.baseSp)) ? Number(ch.baseSp) : 100;

  // Positive AP trait / power / ASP-from-AP costs AP, negative AP trait grants AP; failed aging rolls deduct AP automatically
  const totalApBudget = baseAp + ageBonusAp - agingRollApLoss + journalApDelta + Math.round(getMod('apBudget'));
  const remainingAp = totalApBudget - attrApSpent - advApSum - powerApSum - aspApSpent;

  const skillWarnings: string[] = [];

  const skillsComputed: CharSkillComputed[] = (ch.skills || []).map((sk) => {
    const activeAttrMod = sk.customAttrModId
      ? allAttrAttachments.find((a) => a.id === sk.customAttrModId && a.allowForSkills)
      : undefined;
    const governingAttr: CharAttrKey = activeAttrMod ? activeAttrMod.parentAttr : sk.attr;
    const prePwrApt = activeAttrMod
      ? activeAttrMod.sourceKind === 'power'
        ? prePowerAttrApt[governingAttr] ?? 0
        : activeAttrMod.effectiveApt
      : prePowerAttrApt[governingAttr] ?? 0;
    const apt = activeAttrMod ? activeAttrMod.effectiveApt : (attrApt[governingAttr] ?? 0);
    const attrMax = activeAttrMod ? activeAttrMod.effectiveValue : (effectiveAttrs[governingAttr] ?? 0);
    const powerSkillBoost = activeAttrMod
      ? activeAttrMod.sourceKind === 'power'
        ? activeAttrMod.effectiveApt - prePwrApt
        : powerAptSkillBoost[governingAttr] ?? 0
      : powerAptSkillBoost[governingAttr] ?? 0;
    const powerBoostColor =
      powerSkillBoost !== 0
        ? (activeAttrMod?.sourceKind === 'power' ? activeAttrMod.color : powerAttrColor[governingAttr]) || '#8b5cf6'
        : undefined;

    const lvl = Math.max(0, Math.round(Number(sk.level) || 0));
    // CORPS Basic p. 7 & p. 104: Trained skills shift by Power Aptitude delta; Familiarity-only (lvl 0) uses current Aptitude.
    const effectiveSkillLevel =
      lvl === 0
        ? sk.familiarity
          ? Math.max(0, apt)
          : 0
        : Math.max(0, lvl + powerSkillBoost);
    const shift = Number(sk.costShift) || 0;
    const effectiveLvl = Math.max(0, lvl + shift);
    // SP cost uses bought skill level & pre-power Aptitude so active buff Powers don't distort spent SP
    const rawBaseCost = sk.isFree ? 0 : (lvl <= 0 ? 0 : Math.max(0, effectiveLvl * effectiveLvl - prePwrApt * prePwrApt));
    // CORPS p. 23: Natural Aptitude (÷N ceil) / Natural Debility (×N) applied BEFORE Familiarity
    const baseCost = sk.isFree ? 0 : applyTraitCostMod(rawBaseCost, sk.costMultMode);
    // CORPS p. 7: Familiarity (2 SP) applies toward raising the skill past Aptitude
    const cost =
      !sk.isFree && sk.familiarity
        ? lvl <= prePwrApt || baseCost === 0
          ? 2
          : Math.max(2, baseCost)
        : baseCost;
    const exceedsAttr = effectiveSkillLevel > attrMax;
    const easyZeroWarning = !sk.isFree && lvl > 0 && shift < 0 && baseCost <= 0;

    if (exceedsAttr) {
      skillWarnings.push(
        `${sk.name || 'Primary skill'} (${effectiveSkillLevel}) exceeds governing ${
          activeAttrMod ? `${governingAttr}:${activeAttrMod.label}` : governingAttr
        } (${attrMax}).`
      );
    }
    if (easyZeroWarning) {
      skillWarnings.push(`${sk.name || 'Easy skill'} has negative difficulty (${shift}) at 0 SP cost — CORPS p.8 requires paying at least Aptitude+1 SP.`);
    }

    const secMax = (!sk.isFree && lvl <= prePwrApt) || lvl <= 0 ? 0 : Math.max(1, Math.floor(lvl / 2));

    const secondaryComputed: CharSecondaryComputed[] = (sk.secondary || []).map((sec) => {
      const secLvl = Math.max(0, Math.round(Number(sec.level) || 0));
      const secShift = Number(sec.costShift) || 0;
      const secEff = Math.max(0, secLvl + secShift);
      // CORPS p.8: Secondary cost = (level + difficulty)^2, NO Aptitude subtracted
      const rawSecCost = secLvl <= 0 ? 0 : secEff * secEff;
      const secCost = applyTraitCostMod(rawSecCost, sec.costMultMode);
      const secExceeds = secLvl > secMax;
      const secEasyZero = secLvl > 0 && secShift < 0 && secCost <= 0;

      if (secExceeds) {
        skillWarnings.push(
          secMax === 0
            ? `Secondary "${sec.name || 'Sub-skill'}" (${secLvl}) requires at least 1 level above Aptitude (${prePwrApt}) in ${sk.name || 'Primary'} (CORPS p. 8).`
            : `Secondary "${sec.name || 'Sub-skill'}" (${secLvl}) exceeds max ${secMax} (half of ${sk.name || 'Primary'} ${lvl}).`
        );
      }

      const terMax = secLvl <= 0 ? 0 : Math.max(1, Math.floor(secLvl / 2));

      const tertiaryComputed: CharTertiaryComputed[] = (sec.tertiary || []).map((ter) => {
        const terLvl = Math.max(0, Math.round(Number(ter.level) || 0));
        const terShift = Number(ter.costShift) || 0;
        const terEff = Math.max(0, terLvl + terShift);
        const rawTerCost = terLvl <= 0 ? 0 : terEff * terEff;
        const terCost = applyTraitCostMod(rawTerCost, ter.costMultMode);
        const terExceeds = terLvl > terMax;
        const terEasyZero = terLvl > 0 && terShift < 0 && terCost <= 0;
        if (terExceeds) {
          skillWarnings.push(
            `Tertiary "${ter.name || 'Specialty'}" (${terLvl}) exceeds max ${terMax} (half of ${sec.name || 'Secondary'} ${secLvl}).`
          );
        }
        return {
          ...ter,
          totalLevel: effectiveSkillLevel + secLvl + terLvl,
          cost: terCost,
          maxAllowed: terMax,
          exceedsLimit: terExceeds,
          easyZeroWarning: terEasyZero,
        };
      });

      const subCostSum = tertiaryComputed.reduce((acc, t) => acc + t.cost, 0);

      return {
        ...sec,
        totalLevel: effectiveSkillLevel + secLvl,
        cost: secCost,
        subCostSum,
        maxAllowed: secMax,
        exceedsLimit: secExceeds,
        easyZeroWarning: secEasyZero,
        tertiaryComputed,
      };
    });

    const subSkillCost = secondaryComputed.reduce((acc, sec) => acc + sec.cost + sec.subCostSum, 0);
    const misc = Number(sk.misc) || 0;

    return {
      ...sk,
      apt,
      attrMax,
      effectiveLevel: effectiveSkillLevel,
      powerSkillBoost,
      powerBoostColor,
      activeAttrMod,
      cost,
      subSkillCost,
      totalSp: cost + subSkillCost + misc,
      exceedsAttr,
      easyZeroWarning,
      secondaryComputed,
    };
  });

  const skillPrimaryCostSum = skillsComputed.reduce((s, sk) => s + sk.cost, 0);
  const skillSubCostSum = skillsComputed.reduce((s, sk) => s + sk.subSkillCost, 0);
  const skillCostSum = skillPrimaryCostSum + skillSubCostSum;
  const skillMiscSum = skillsComputed.reduce(
    (s, sk) =>
      s +
      (Number(sk.misc) || 0) +
      sk.secondaryComputed.reduce(
        (ss, sec) =>
          ss +
          (Number(sec.misc) || 0) +
          sec.tertiaryComputed.reduce((ts, t) => ts + (Number(t.misc) || 0), 0),
        0
      ),
    0
  );

  // Misc SP, Powers SP, and ASP-from-SP count toward SP spent!
  const loanSpBonus = Math.round(
    (ch.loans || []).reduce((s, l) => s + (l.loanType === 'starting_debt' ? Math.max(0, Number(l.spGained) || 0) : 0), 0)
  );
  const totalSpBudget = baseSp + ageBonusSp - agingRollSpLoss + journalSpDelta + loanSpBonus + Math.round(getMod('spBudget'));
  const remainingSp = totalSpBudget - advSpSum - powerSpSum - aspSpSpent - skillCostSum - skillMiscSum;
  const aspTotal = aspBaseTotal + journalAspDelta + Math.round(getMod('asp'));

  // Height, Size Level (exact CORPS p. 26) & Weight (optional detach from STR)
  const str = Math.max(1, effectiveAttrs.STR || 1);
  const sizeLevel = Math.round((Number(ch.sizeLevel) || 0) + getMod('sizeLevel'));
  const sizeEffects = calcSizeEffects(sizeLevel);
  const weightDetachedFromStr = Boolean(ch.weightDetachedFromStr);
  const rawEffH = (Number(ch.heightCm) || 175) + getMod('heightCm');
  const effectiveHeightCm = rawEffH < 10 ? r(Math.max(0, rawEffH), 2) : Math.round(rawEffH);
  const effectiveWeightKg = Math.max(0, r((Number(ch.weightKg) || 60) + getMod('weightKg'), 2));

  const normalWeightKg = weightDetachedFromStr
    ? effectiveWeightKg
    : r(str * 15 * sizeEffects.massMult, 2);
  const rawNormalH =
    sizeLevel >= 0
      ? 175 + sizeEffects.heightDeltaCm
      : 175 * sizeEffects.heightMult;
  const normalHeightCm = rawNormalH < 10 ? r(Math.max(0, rawNormalH), 2) : Math.round(rawNormalH);
  const sizeToHitMod = sizeEffects.toHitDiffMod;
  const sizeReachMod = sizeEffects.meleeReachMod;
  const sizeReachHexBonus = sizeEffects.hexReachBonus;
  const sizeMoveMod = sizeEffects.moveMod;

  const heightPctVsAvg = Math.round(
    ((effectiveHeightCm - normalHeightCm) / Math.max(1, normalHeightCm)) * 100
  );
  const weightPctVsAvg = weightDetachedFromStr
    ? 0
    : Math.round(((effectiveWeightKg - normalWeightKg) / Math.max(0.1, normalWeightKg)) * 100);

  // CORPS Basic p. 22: Extra weight above normal body weight counts as permanent encumbrance
  const overweightEncumbranceKg =
    !weightDetachedFromStr && !ch.ignoreOverweightEncumbrance && effectiveWeightKg > normalWeightKg
      ? r(effectiveWeightKg - normalWeightKg, 2)
      : 0;

  // Equipment Weight, 3-State Readiness, Containers/Backpacks & Funding Pools
  const equip = ch.equipment || [];
  const excludedSet =
    carryAdjust?.excludedItemIds && carryAdjust.excludedItemIds.length > 0
      ? new Set(carryAdjust.excludedItemIds)
      : null;
  const extraCarryKg = Math.max(0, Number(carryAdjust?.extraMassKg) || 0);
  const carriedItems = equip.filter((it) => !isItemEffectivelyStowed(it, equip, excludedSet));
  const droppedMassKg = r(
    equip
      .filter((it) => {
        if (it.dropped) return true;
        let pId = it.containerId || null;
        const vis = new Set<string>([it.id]);
        while (pId) {
          if (vis.has(pId)) break;
          vis.add(pId);
          const p = equip.find((x) => x.id === pId);
          if (!p) break;
          if (p.dropped) return true;
          pId = p.containerId || null;
        }
        return false;
      })
      .reduce((s, it) => s + calcItemTotalMassKg(it), 0),
    2
  );
  const vehicleStowedMassKg = r(
    equip
      .filter((it) => Boolean(it.stowedInVehicleId))
      .reduce((s, it) => s + calcItemTotalMassKg(it), 0),
    2
  );
  const carriedMassKg = r(
    carriedItems.reduce((s, it) => s + calcItemTotalMassKg(it), 0) + extraCarryKg + overweightEncumbranceKg,
    2
  );
  const ownedMassKg = r(
    equip.reduce((s, it) => s + calcItemTotalMassKg(it), 0),
    2
  );
  const linkedVehicles = Array.isArray(ch.linkedVehicles) ? ch.linkedVehicles : [];
  const totalEquipmentCostCr = Math.round(
    equip.reduce((s, it) => s + Math.max(0, Number(it.costCr) || 0), 0) +
      linkedVehicles.reduce((s, v) => s + Math.max(0, Number(v.costCr) || 0), 0)
  );

  let chargedToBankCr = 0;
  let chargedToIncomeCr = 0;
  let chargedToGoodsCr = 0;
  let equipChargedToLoanCr = 0;
  for (const it of equip) {
    const sp = calcItemFundingSplit(it);
    chargedToBankCr += sp.bankCr;
    chargedToGoodsCr += sp.goodsCr;
    chargedToIncomeCr += sp.incomeCr;
    equipChargedToLoanCr += sp.loanCr;
  }
  for (const veh of linkedVehicles) {
    const sp = calcItemFundingSplit(veh);
    chargedToBankCr += sp.bankCr;
    chargedToGoodsCr += sp.goodsCr;
    chargedToIncomeCr += sp.incomeCr;
    equipChargedToLoanCr += sp.loanCr;
  }
  chargedToBankCr = Math.round(chargedToBankCr);
  chargedToIncomeCr = Math.round(chargedToIncomeCr);
  chargedToGoodsCr = Math.round(chargedToGoodsCr);
  equipChargedToLoanCr = Math.round(equipChargedToLoanCr);

  const loansList = Array.isArray(ch.loans) ? ch.loans : [];
  const manualGoodsLoansCr = Math.round(
    loansList
      .filter((l) => l.loanType === 'goods')
      .reduce((s, l) => s + Math.max(0, (Number(l.principalCr) || 0) - (Number(l.paidPrincipalCr) || 0)), 0)
  );
  const chargedToLoanCr = equipChargedToLoanCr + manualGoodsLoansCr;
  const cashLoansBankCr = Math.round(
    loansList
      .filter((l) => l.loanType === 'cash' && l.depositToBank !== false)
      .reduce((s, l) => s + Math.max(0, Number(l.principalCr) || 0), 0)
  );
  const totalLoanPrincipalCr = Math.round(
    equipChargedToLoanCr + loansList.reduce((s, l) => s + Math.max(0, Number(l.principalCr) || 0), 0)
  );
  const totalLoanRemainingCr = Math.round(
    equipChargedToLoanCr +
      loansList.reduce(
        (s, l) => s + Math.max(0, (Number(l.principalCr) || 0) - (Number(l.paidPrincipalCr) || 0)),
        0
      )
  );
  const totalLoanMonthlyCr = Math.round(
    loansList
      .filter((l) => l.deductFromIncome !== false && (Number(l.principalCr) || 0) > (Number(l.paidPrincipalCr) || 0))
      .reduce((s, l) => s + Math.max(0, Number(l.monthlyPaymentCr) || 0), 0)
  );
  const totalMissedLoanPayments = loansList.reduce((s, l) => s + Math.max(0, Math.round(Number(l.missedPayments) || 0)), 0);

  const companionUpkeepCr = (ch.companions || [])
    .filter((c) => c.chargeMonthlyTo === 'income')
    .reduce((s, c) => s + Math.max(0, Number(c.monthlyUpkeepCr) || 0), 0);
  const vehicleUpkeepCr = linkedVehicles
    .filter((v) => v.chargeMonthlyTo === 'income')
    .reduce((s, v) => s + Math.max(0, Number(v.monthlyCostCr) || 0), 0);
  const sharedPartyUpkeepCr = Math.max(
    0,
    Math.round(Number(carryAdjust?.extraMonthlyUpkeepCr) || 0)
  );
  const totalMonthlyUpkeepCr = Math.round(
    equip
      .filter((it) => it.chargeMonthlyTo === 'income')
      .reduce((s, it) => s + Math.max(0, Number(it.monthlyCostCr) || 0), 0) +
      vehicleUpkeepCr +
      companionUpkeepCr +
      sharedPartyUpkeepCr
  );

  // Carrying Capacity (CORPS p. 5: STR^2 base, incorporating STR_lift sub-attribute mods)
  const carryStr = Math.max(1, Math.round(str + getMod('STR_lift')));
  const strSq = carryStr * carryStr;
  const carryDefs = [
    { label: 'Unencumbered', maxKg: Math.round(strSq * 0.25), penalty: 0 },
    { label: 'Half Encumbered', maxKg: Math.round(strSq * 0.5), penalty: -1 },
    { label: 'Full Encumbered', maxKg: strSq, penalty: -2 },
    { label: '2x Encumbered', maxKg: strSq * 2, penalty: -4 },
    { label: '3x Encumbered', maxKg: strSq * 3, penalty: -6 },
    { label: '4x Encumbered', maxKg: strSq * 4, penalty: -8 },
    { label: '5x Encumbered', maxKg: strSq * 5, penalty: -10 },
  ];

  let activeIdx = carryDefs.findIndex((row) => carriedMassKg <= row.maxKg);
  if (activeIdx < 0) activeIdx = carryDefs.length - 1;
  const encumbrancePenalty = carriedMassKg > carryDefs[carryDefs.length - 1].maxKg ? -12 : carryDefs[activeIdx].penalty;
  const encumbranceLabel =
    carriedMassKg > carryDefs[carryDefs.length - 1].maxKg ? 'Over Max Lift!' : carryDefs[activeIdx].label;

  const carryRows: CharCarryRow[] = carryDefs.map((row, idx) => ({
    ...row,
    active: idx === activeIdx,
  }));

  // Stats Block (CORPS pp. 45, 53–57)
  const hlt = Math.max(1, effectiveAttrs.HLT || 1);
  const baseDefense = attrApt.AGL;
  const dodgeVal = Math.max(0, Math.round((Number(ch.dodgeLvl) || 0) + getMod('dodge')));
  const shieldBlockBonus = equip.reduce((mx, it) => {
    if (!it.isShield) return mx;
    if (isItemEffectivelyStowed(it, equip, excludedSet) || it.containerId) return mx;
    if (resolveItemReadiness(it) !== 'drawn') return mx;
    return Math.max(mx, Math.max(0, Math.round(Number(it.shieldBlockBonus) || 0)));
  }, 0);
  const blockVal = Math.max(0, Math.round((Number(ch.blockLvl) || 0) + getMod('block')) + shieldBlockBonus);
  const effectiveDodgeBonus = dodgeVal > 0 ? dodgeVal : attrApt.AGL;
  const plusDodge = baseDefense + effectiveDodgeBonus;
  const plusBlockVal = blockVal > 0 ? baseDefense + blockVal : baseDefense;
  const plusBlock = blockVal > 0 ? `${baseDefense}/${baseDefense + blockVal}` : `${baseDefense}`;
  const plusBoth =
    blockVal > 0
      ? `${plusDodge}/${Math.max(plusDodge, plusDodge + blockVal - 2)}`
      : `${plusDodge}/${plusDodge}`;

  // CORPS pp. 45 & 55: ONLY Martial Arts adds skill to STR for Punch/Kick damage (unless custom formula configured)
  const maSkills = skillsComputed.filter((sk) =>
    /martial|karate|kung\s*fu|judo|taekwondo|aikido|boxing|muay/i.test(sk.name)
  );
  let bestPunchSkill = 0;
  let bestKickSkill = 0;
  for (const ms of maSkills) {
    const base = Math.max(0, Math.round(Number(ms.effectiveLevel ?? ms.level) || 0));
    const punchSub = ms.secondaryComputed
      .filter((s) => /punch|jab|fist|strike/i.test(s.name))
      .reduce((mx, s) => Math.max(mx, Math.round(Number(s.level) || 0)), 0);
    const kickSub = ms.secondaryComputed
      .filter((s) => /kick|knee|foot/i.test(s.name))
      .reduce((mx, s) => Math.max(mx, Math.round(Number(s.level) || 0)), 0);
    bestPunchSkill = Math.max(bestPunchSkill, base + punchSub);
    bestKickSkill = Math.max(bestKickSkill, base + kickSub);
  }
  const punchSkillEffective = Math.max(0, bestPunchSkill + (Number(ch.martialPunchBonus) || 0));
  const kickSkillEffective = Math.max(0, bestKickSkill + (Number(ch.martialKickBonus) || 0));

  const dmgEffectiveAttrs: Record<CharAttrKey, number> = {
    ...effectiveAttrs,
    STR: Math.max(1, Math.round(effectiveAttrs.STR + getMod('STR_damage'))),
  };

  const punchEval = ch.punchFormula
    ? evalAttackFormula(ch.punchFormula, dmgEffectiveAttrs, punchSkillEffective)
    : evalAttackFormula(
        { baseMode: 'attr', attr: 'STR', preAdd: 0, op: 'divide', factor: 4, roundMode: 'nearest', postAdd: 0, unit: 'DV' },
        dmgEffectiveAttrs,
        punchSkillEffective
      );
  const kickEval = ch.kickFormula
    ? evalAttackFormula(ch.kickFormula, dmgEffectiveAttrs, kickSkillEffective)
    : evalAttackFormula(
        { baseMode: 'attr', attr: 'STR', preAdd: 0, op: 'divide', factor: 3, roundMode: 'nearest', postAdd: 0, unit: 'DV' },
        dmgEffectiveAttrs,
        kickSkillEffective
      );

  const punchTraitMod = Math.round(getMod('punchDv'));
  const kickTraitMod = Math.round(getMod('kickDv'));
  // CORPS Basic p. 45: Armed melee weapons add their DV bonus to STR Aptitude (round(STR/4)), NOT Martial Arts Punch DV
  const meleeBaseDamage = Math.max(0, Math.round(dmgEffectiveAttrs.STR / 4));
  const punchDamage = Math.max(0, punchEval.total + punchTraitMod);
  const kickDamage = Math.max(0, kickEval.total + kickTraitMod);
  const fmtSignedVal = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
  const formatUnarmedDisplay = (
    cfg: AttackFormulaConfig | undefined,
    ev: ReturnType<typeof evalAttackFormula>,
    primary: number,
    traitMod: number
  ): { display: string; secondary?: number; formulaText: string } => {
    const unitClean = cfg?.unit?.trim() || '';
    const unitSuffix =
      unitClean && unitClean.toUpperCase() !== 'DV'
        ? ` ${unitClean}`
        : cfg?.dualEnabled && unitClean.toUpperCase() === 'DV'
          ? 'DV'
          : '';
    if (cfg?.dualEnabled && ev.secondaryTotal !== undefined) {
      const secVal = cfg.dualDisplayStyle === 'signed'
        ? ev.secondaryTotal + traitMod
        : Math.max(0, ev.secondaryTotal + traitMod);
      const priVal = cfg.dualDisplayStyle === 'signed' ? ev.total + traitMod : primary;
      const disp =
        cfg.dualDisplayStyle === 'signed'
          ? `${fmtSignedVal(priVal)}/${fmtSignedVal(secVal)}`
          : `${priVal}/${secVal}${unitSuffix}`;
      const fTxt = traitMod !== 0 ? `${ev.formulaText} (${fmtSignedVal(traitMod)} trait → ${disp})` : ev.formulaText;
      return { display: disp, secondary: Math.max(0, secVal), formulaText: fTxt };
    }
    const disp = `${primary}${unitSuffix}`;
    const fTxt = traitMod !== 0 ? `${ev.formulaText} (${fmtSignedVal(traitMod)} trait → ${disp})` : ev.formulaText;
    return { display: disp, secondary: undefined, formulaText: fTxt };
  };
  const punchFmt = formatUnarmedDisplay(ch.punchFormula, punchEval, punchDamage, punchTraitMod);
  const kickFmt = formatUnarmedDisplay(ch.kickFormula, kickEval, kickDamage, kickTraitMod);
  const punchDamageDisplay = punchFmt.display;
  const kickDamageDisplay = kickFmt.display;
  const punchSecondaryDamage = punchFmt.secondary;
  const kickSecondaryDamage = kickFmt.secondary;
  const punchFormulaText = punchFmt.formulaText;
  const kickFormulaText = kickFmt.formulaText;

  // Ambidexterity Physical Advantage offset (CORPS p. 24: +2 AGL_offhand removes up to +2 off-hand Diff & -2 STR throw)
  const explicitOffhandMod = Math.round(getMod('AGL_offhand'));
  const hasNamedAmbidexTrait = (ch.advDisads || []).some(
    (ad) => /ambidext/i.test(ad.name || '') && !(ad.modifiers || []).some((m) => m.target === 'AGL_offhand')
  );
  const ambidexterityOffset = Math.max(
    0,
    Math.min(2, explicitOffhandMod + (hasNamedAmbidexTrait ? 2 : 0))
  );

  // Exertion Max = sum(1..exertionBaseHlt) + flat Exertion Pool mod (CORPS p. 82)
  // HLT_exertion aspect (High Stamina / Oxygen Extractor) shifts Exertion HLT & KO threshold WITHOUT altering baseline/death/healing HLT.
  // HLT_healing aspect (Healthy) shifts Recovery HLT ONLY — never exertion pool or KO threshold.
  const hltExertionDelta = Math.round(getMod('HLT_exertion'));
  const hltHealingDelta = Math.round(getMod('HLT_healing'));
  const exertionBaseHlt = Math.max(1, hlt + hltExertionDelta);
  const exertionMax = Math.max(
    1,
    Math.round((exertionBaseHlt * (exertionBaseHlt + 1)) / 2) + Math.round(getMod('exertionMax'))
  );
  const rawSurvState = ch.survivalState;
  const survivalInitial = calcSurvivalDeprivation({
    hlt,
    exertionMax,
    exertionLostHltToday: 0,
    daysNoFood: rawSurvState?.daysNoFood ?? 0,
    halfRations: rawSurvState?.halfRations ?? false,
    restingFood: rawSurvState?.restingFood ?? false,
    hoursNoWater: rawSurvState?.hoursNoWater ?? 0,
    hotHumidWater: rawSurvState?.hotHumidWater ?? false,
    daysSleepMissed: rawSurvState?.daysSleepMissed,
    hoursSleepMissed: rawSurvState?.hoursSleepMissed ?? 0,
    poorSleepConditions: rawSurvState?.poorSleepConditions ?? false,
  });
  const survivalExertion = survivalInitial.totalSurvivalExertion;
  const manualExertionUsed = Math.max(0, Math.round(Number(ch.exertionUsed) || 0));
  const totalExertionUsed = manualExertionUsed + survivalExertion;
  const exertionRemaining = Math.max(0, exertionMax - totalExertionUsed);
  const exertionCurrentHlt =
    exertionRemaining <= 0
      ? 0
      : Math.min(exertionBaseHlt, Math.ceil((-1 + Math.sqrt(1 + 8 * exertionRemaining)) / 2));
  const exertionHltLost = Math.max(0, exertionBaseHlt - exertionCurrentHlt);

  const autoDamageDisabled = Boolean(ch.disableAutoDamageEffects);
  const bleeders = Array.isArray(ch.bleedingWounds) ? ch.bleedingWounds : [];
  const rawBleedHltLost = bleeders.reduce((s, w) => s + Math.max(0, Math.round(Number(w.hltLost) || 0)), 0);
  // Cap bleeding HLT penalty to Base HLT (once HLT reaches 0 the character is already dead); 0 when auto damage effects disabled
  const bleedHltLost = autoDamageDisabled ? 0 : Math.min(hlt, rawBleedHltLost);
  const activeBleeders = bleeders.filter((w) => w.status === 'bleeding');
  const activeBleedersCount = activeBleeders.length;
  // Decoupled HLT tracks (CORPS pp. 24, 51, 82–84):
  // - exertionKoRemaining: shifted Exertion HLT remaining after bleeding (KO at 0)
  // - currentHlt: baseline HLT reduced by bleeding and by exertion only once exertionCurrentHlt drops below baseline hlt
  // - exertionRecoveryBaseHlt / currentExertionRecoveryHlt: strictly Base HLT minus actual HLT lost, floored at 1 (p. 84)
  // - recoveryHlt (Injury Healing HLT): Base HLT + HLT_healing reduced by bleeding & sub-baseline exertion (NOT floored at 1 before care, pp. 51–52)
  const exertionKoRemaining = Math.max(0, exertionCurrentHlt - bleedHltLost);
  const currentHlt = Math.max(0, hlt - bleedHltLost - Math.max(0, hlt - exertionCurrentHlt));
  const actualHltLost = exertionHltLost + bleedHltLost;
  const exertionRecoveryBaseHlt = hlt;
  const currentExertionRecoveryHlt = Math.max(1, hlt - actualHltLost);
  const recoveryHlt = Math.max(0, hlt + hltHealingDelta - bleedHltLost - Math.max(0, hlt - exertionCurrentHlt));
  const exertionPenalty = Math.max(0, exertionBaseHlt - exertionKoRemaining);
  const survivalSummary = calcSurvivalDeprivation({
    hlt,
    exertionMax,
    exertionLostHltToday: actualHltLost,
    daysNoFood: rawSurvState?.daysNoFood ?? 0,
    halfRations: rawSurvState?.halfRations ?? false,
    restingFood: rawSurvState?.restingFood ?? false,
    hoursNoWater: rawSurvState?.hoursNoWater ?? 0,
    hotHumidWater: rawSurvState?.hotHumidWater ?? false,
    daysSleepMissed: rawSurvState?.daysSleepMissed,
    hoursSleepMissed: rawSurvState?.hoursSleepMissed ?? 0,
    poorSleepConditions: rawSurvState?.poorSleepConditions ?? false,
  });
  const sleepPenalty = survivalSummary.sleepPenalty;
  const exertionBt = currentHlt;
  const btBase = currentHlt;

  const wholeBodyNl = Math.max(0, Math.min(10, Math.round(Number(ch.hitLocs?.wholeBody?.nl) || 0)));
  const wholeBodyLt = Math.max(0, Math.min(10, Math.round(Number(ch.hitLocs?.wholeBody?.lt) || 0)));
  const bleedKoHltBudget = Math.max(0, exertionCurrentHlt - wholeBodyNl);
  const bleedDeathHltBudget = Math.max(0, hlt - wholeBodyLt);

  let bleedUnconsciousMin: number | null = null;
  let bleedDeathMin: number | null = null;
  if (activeBleedersCount > 0) {
    if (bleedHltLost >= bleedKoHltBudget) bleedUnconsciousMin = 0;
    if (bleedHltLost >= bleedDeathHltBudget) bleedDeathMin = 0;
    if (bleedUnconsciousMin === null || bleedDeathMin === null) {
      const sim = activeBleeders.map((w) => ({
        elapsed: Math.max(0, Number(w.elapsedMin) || 0),
        nextTick: Math.max(1, Number(w.nextTickMin) || 1),
      }));
      let simRemainingElapsed = 0;
      let simTotalBleed = bleedHltLost;
      for (let step = 0; step < 64 && (bleedUnconsciousMin === null || bleedDeathMin === null); step++) {
        let minDt = Infinity;
        for (const s of sim) {
          const wait = Math.max(0.001, s.nextTick - s.elapsed);
          if (wait < minDt) minDt = wait;
        }
        if (!Number.isFinite(minDt) || minDt > 100000) break;
        simRemainingElapsed += minDt;
        for (const s of sim) {
          s.elapsed += minDt;
          if (s.elapsed + 0.0001 >= s.nextTick) {
            simTotalBleed += 1;
            s.nextTick *= 2;
          }
        }
        if (bleedUnconsciousMin === null && simTotalBleed >= bleedKoHltBudget) {
          bleedUnconsciousMin = Math.round(simRemainingElapsed);
        }
        if (bleedDeathMin === null && simTotalBleed >= bleedDeathHltBudget) {
          bleedDeathMin = Math.round(simRemainingElapsed);
        }
      }
    }
  }

  // Hit Locations + Multi-Zone Armor Soak / B.T. + CORPS 2E Impairment & Adjacent Spillover
  const wbRaw = (ch.hitLocs && ch.hitLocs.wholeBody) || { nl: 0, lt: 0, imp: 0, manualArmor: 0, modSoak: 0, modBt: 0 };
  const wholeBodyModSoak = Number.isFinite(Number(wbRaw.modSoak)) ? Number(wbRaw.modSoak) : (Number(wbRaw.manualArmor) || 0);
  const wholeBodyModBt = Number.isFinite(Number(wbRaw.modBt)) ? Number(wbRaw.modBt) : 0;
  const traitAllSoak = Math.round(getMod('soak_all'));
  const traitAllBt = Math.round(getMod('bt_all'));

  const armorLayerWarnings: string[] = [];

  // First pass: normalized per-location NL, LT, Imp (min(10, NL+LT)), turnShock, armor (with Ablation & Layering tracking)
  const baseHitLocs = HIT_LOCATION_META.map((meta) => {
    const raw = (ch.hitLocs && ch.hitLocs[meta.key]) || { nl: 0, lt: 0, imp: 0, manualArmor: 0, modSoak: 0, modBt: 0 };
    const locCap = getHitLocPerHitCap(meta.key);

    let equipSoak = 0;
    let equipBt = 0;
    let armorLayersOnLoc = 0;
    for (const it of equip) {
      if (isItemEffectivelyStowed(it, equip, excludedSet) || it.containerId || it.isShield) continue;
      if (Array.isArray(it.coveredLimbs)) {
        if (meta.key === 'wholeBody') {
          const allBodyCovered = (BODY_LIMB_KEYS as Exclude<HitLocKey, 'wholeBody'>[]).every((k) =>
            it.coveredLimbs!.includes(k)
          );
          if (!allBodyCovered) continue;
        } else if (!it.coveredLimbs.includes(meta.key)) {
          continue;
        }
      }
      const ablSk = Math.max(0, Math.round(Number(it.ablationSoak) || 0));
      const ablBt = Math.max(0, Math.round(Number(it.ablationBt) || 0));
      if (it.locArmor && Object.keys(it.locArmor).length > 0) {
        const z =
          it.locArmor[meta.key] ||
          (meta.key !== 'wholeBody' && !Array.isArray(it.coveredLimbs) ? it.locArmor.wholeBody : undefined);
        if (z) {
          const sVal = Math.max(0, (Number(z.soak) || 0) - ablSk);
          const bVal = Math.max(0, (Number(z.bt) || 0) - ablBt);
          if ((Number(z.soak) || 0) > 0 || (Number(z.bt) || 0) > 0) armorLayersOnLoc += 1;
          equipSoak = Math.max(equipSoak, sVal);
          equipBt = Math.max(equipBt, bVal);
        } else if (Array.isArray(it.coveredLimbs) && meta.key !== 'wholeBody' && it.coveredLimbs.includes(meta.key)) {
          const rawS = resolveArmorSoak(it);
          const rawB = Number(it.bt) || 0;
          if (rawS > 0 || rawB > 0) {
            armorLayersOnLoc += 1;
            equipSoak = Math.max(equipSoak, Math.max(0, rawS - ablSk));
            equipBt = Math.max(equipBt, Math.max(0, rawB - ablBt));
          }
        }
        continue;
      }
      if (!Array.isArray(it.coveredLimbs) && !meta.slots.includes(it.slot)) continue;
      const rawS = resolveArmorSoak(it);
      const rawB = Number(it.bt) || 0;
      if (rawS > 0 || rawB > 0) {
        armorLayersOnLoc += 1;
        equipSoak = Math.max(equipSoak, Math.max(0, rawS - ablSk));
        equipBt = Math.max(equipBt, Math.max(0, rawB - ablBt));
      }
    }
    if (meta.key !== 'wholeBody' && armorLayersOnLoc >= 2) {
      armorLayerWarnings.push(`${meta.label.split(' (')[0]} (${armorLayersOnLoc} layers — only highest AV applies; bulk adds −1 AGL/init per extra rigid layer)`);
    }

    const ownModSoak = Number.isFinite(Number(raw.modSoak)) ? Number(raw.modSoak) : (Number(raw.manualArmor) || 0);
    const ownModBt = Number.isFinite(Number(raw.modBt)) ? Number(raw.modBt) : 0;
    const locTraitSoak = meta.key !== 'wholeBody' ? Math.round(getMod(`soak_${meta.key}` as TraitModTarget)) : 0;
    const locTraitBt = meta.key !== 'wholeBody' ? Math.round(getMod(`bt_${meta.key}` as TraitModTarget)) : 0;
    const traitModSoak = (meta.key !== 'wholeBody' ? wholeBodyModSoak : 0) + traitAllSoak + locTraitSoak;
    const traitModBt = (meta.key !== 'wholeBody' ? wholeBodyModBt : 0) + traitAllBt + locTraitBt;

    const modSoak = ownModSoak + traitModSoak;
    const modBt = ownModBt + traitModBt;

    const soak = Math.max(0, equipSoak + modSoak);
    const bt = Math.max(0, equipBt + modBt);

    const locImpMod = getHitLocImpMod(meta.key);
    const lt = Math.max(0, Math.min(10, Math.round(Number(raw.lt) || 0)));
    const nl = Math.max(0, Math.min(10 - lt, Math.round(Number(raw.nl) || 0)));
    const defaultLethalImp = lt > 0 ? Math.min(10, Math.max(1, lt + locImpMod)) : 0;
    const defaultImp = Math.min(10, defaultLethalImp + nl);
    const rawImpNum = Number(raw.imp);
    const hasExplicitImp =
      Boolean(raw.exactImp) ||
      (Number.isFinite(rawImpNum) && rawImpNum >= 0 && rawImpNum !== Math.min(10, nl + lt));
    const imp =
      nl + lt === 0
        ? 0
        : hasExplicitImp && Number.isFinite(rawImpNum)
          ? Math.max(0, Math.min(10, Math.round(rawImpNum)))
          : defaultImp;
    const maxLt = Math.max(0, Math.min(10, Math.round(Number(raw.maxLt ?? (lt > 0 ? lt : 0)) || 0)));
    const turnShock = Math.max(0, Math.min(10, Math.round(Number(raw.turnShock) || 0)));
    const autoBroken = meta.key !== 'head' && meta.key !== 'wholeBody' && lt > 5;
    const manualBrokenBone = raw.brokenBone !== undefined ? Boolean(raw.brokenBone) : undefined;
    const brokenBone = lt > 0 && (manualBrokenBone !== undefined ? manualBrokenBone : autoBroken);

    return {
      key: meta.key,
      label: meta.label,
      nl,
      lt,
      imp,
      maxLt,
      turnShock,
      brokenBone,
      manualBrokenBone,
      ownModSoak,
      ownModBt,
      traitModSoak,
      traitModBt,
      modSoak,
      modBt,
      armorAv: soak,
      soak,
      bt,
    };
  });

  // Second pass: adjacent spillover (floor(Imp / 2)) + Entire Body Imp + lost HLT
  const impByKey = new Map<HitLocKey, number>(baseHitLocs.map((row) => [row.key, row.imp]));
  const wholeBodyImp = impByKey.get('wholeBody') || 0;
  const lostHltPenalty = Math.max(0, hlt - currentHlt);
  const globalPenalty = autoDamageDisabled ? 0 : wholeBodyImp + lostHltPenalty;

  const hitLocRows: CharHitLocComputed[] = baseHitLocs.map((row) => {
    const adjKeys = HIT_LOC_ADJACENCY[row.key] || [];
    const adjParts: string[] = [];
    let adjSpillover = 0;
    if (!autoDamageDisabled) {
      for (const ak of adjKeys) {
        const aImp = impByKey.get(ak) || 0;
        const spill = Math.floor(aImp / 2);
        if (spill > 0) {
          adjSpillover += spill;
          const aMeta = HIT_LOCATION_META.find((m) => m.key === ak);
          adjParts.push(`+${spill} ${aMeta ? aMeta.label.split(' (')[0] : ak}`);
        }
      }
    }
    const lethalImpPart = Math.max(0, row.imp - row.nl);
    const ownEffImp = autoDamageDisabled
      ? 0
      : row.turnShock > 0
        ? Math.min(10, Math.max(row.imp, lethalImpPart + row.turnShock))
        : Math.min(10, row.imp);
    const totalSkillPenalty = autoDamageDisabled
      ? 0
      : row.key === 'wholeBody'
        ? globalPenalty
        : ownEffImp + adjSpillover + globalPenalty;
    const parts: string[] = [];
    if (!autoDamageDisabled) {
      if (row.key !== 'wholeBody' && row.turnShock > 0) {
        if (lethalImpPart > 0) parts.push(`LT Imp ${lethalImpPart}`);
        parts.push(`Shock ${row.turnShock} (1 turn; replaces NL ${row.nl})`);
      } else if (row.key !== 'wholeBody' && row.imp > 0) {
        parts.push(`Own Imp ${row.imp}`);
      }
      if (adjSpillover > 0) parts.push(`Adj Spillover ${adjSpillover} (${adjParts.join(', ')})`);
      if (wholeBodyImp > 0) parts.push(`Entire Body ${wholeBodyImp}`);
      if (lostHltPenalty > 0) parts.push(`Lost HLT ${lostHltPenalty}`);
    }
    const skillPenaltyBreakdown = autoDamageDisabled
      ? 'Auto damage effects disabled (manual tracking)'
      : parts.length > 0
        ? `Skill Penalty −${totalSkillPenalty}: ${parts.join(' + ')}`
        : 'No skill penalty (0)';

    return {
      ...row,
      adjSpillover,
      globalPenalty,
      totalSkillPenalty,
      skillPenaltyBreakdown,
      brokenBone: row.brokenBone,
      manualBrokenBone: row.manualBrokenBone,
      ampFatal: row.lt >= 10,
    };
  });

  const wornCoverage = calcWornCoverageSummary(equip, excludedSet);

  // Weather & Thermal Exposure (CORPS p. 83) synced with worn armor BT & winter gear
  const ws = ch.weatherState;
  const hasWornWinterGear = wornCoverage.winterCoverageTier !== 'none';
  const weatherExposure = calcFeltTemperature({
    ambientC: Number.isFinite(Number(ws?.ambientC)) ? Number(ws!.ambientC) : 22,
    medium: ws?.medium === 'water' ? 'water' : 'air',
    windMs: Math.max(0, Number(ws?.windMs) || 0),
    wet: Boolean(ws?.wet),
    humid: Boolean(ws?.humid),
    armorBt: wornCoverage.nonWinterArmorBt,
    armorCoverage: wornCoverage.nonWinterArmorTier,
    winterClothing: ws?.winterClothing !== undefined ? Boolean(ws.winterClothing) : hasWornWinterGear,
    winterTl: Number.isFinite(Number(ws?.winterTl)) ? Number(ws!.winterTl) : (Number.isFinite(Number(ch.campaignTl)) ? Number(ch.campaignTl) : 10),
    winterBt: Number.isFinite(Number(ws?.winterBt)) ? Number(ws!.winterBt) : (hasWornWinterGear ? Math.max(1, wornCoverage.winterBt) : 1),
    winterCoverage: ws?.winterCoverage ?? (hasWornWinterGear ? wornCoverage.winterCoverageTier : 'full'),
    clothingWarmthC: Number(ws?.clothingWarmthC) || 0,
    climateControlC: Number(ws?.climateControlC) || 0,
    sealedSuit: Boolean(ws?.sealedSuit),
    waterInsulated: Boolean(ws?.waterInsulated),
  });

  // Own Fear Rating (Expansion pp. 28–29): Size Mod base (7 − sizeToHitMod) vs unarmed DV,
  // plus Expansion p. 29 Weapon Fear Rating Modifier for drawn weapons (melee +DV adds STR).
  const campTl = Number.isFinite(Number(ch.campaignTl)) ? Number(ch.campaignTl) : 11;
  let bestWeaponFearMod = 0;
  for (const it of equip) {
    if (isItemEffectivelyStowed(it, equip, excludedSet) || it.containerId || it.isShield) continue;
    if (resolveItemReadiness(it) !== 'drawn') continue;
    const rawDvStr = (it.dvSummary || '').trim();
    if (!rawDvStr) continue;
    const isRelativeMelee =
      /(?:^|\bDV\s*[:=]?\s*)\+\s*\d/i.test(rawDvStr) ||
      (it.sourceCategory === 'core:melee' && !/\d+\s*E\b/i.test(rawDvStr));
    const parsedDv = parseBaseDvFromSummary(rawDvStr);
    if (parsedDv <= 0 && !isRelativeMelee) continue;
    // CORPS Basic p. 45: Armed melee +DV adds to pure STR Aptitude (round(STR/4)), not Martial Arts Punch DV
    const totalWpnDv = isRelativeMelee ? meleeBaseDamage + parsedDv : parsedDv;
    const isExplosive = /\d+\s*E\b/i.test(rawDvStr) || /grenade|bomb|dynamite|c-?4|mine|rocket|missile|explosive/i.test(it.name || '');
    const isMelee = isRelativeMelee || it.meleeLength !== undefined || it.sourceCategory === 'core:melee';
    const sensitivity: WeaponFearSensitivity = isExplosive
      ? 'sensitive'
      : isMelee
        ? campTl <= 6
          ? 'desensitized'
          : 'normal'
        : campTl <= 6
          ? 'sensitive'
          : 'desensitized';
    bestWeaponFearMod = Math.max(bestWeaponFearMod, calcWeaponFearMod(totalWpnDv, sensitivity));
  }
  const ownFearRating = calcCharacterOwnFearRating(
    sizeLevel,
    Math.max(punchDamage, punchSecondaryDamage ?? 0, kickDamage, kickSecondaryDamage ?? 0),
    sizeToHitMod,
    bestWeaponFearMod
  );

  // Wealth (CORPS p. 28: base 50 Cr × skill²; optional Seniority adds +5 Cr/yr up to 10 yrs)
  const wLvl = Math.max(0, Number(ch.skillLevelWealth) || 0);
  const wMult = Number.isFinite(Number(ch.moneyMultiplier)) ? Math.max(0, Number(ch.moneyMultiplier)) : 1;
  const bankMult = Number.isFinite(Number(ch.bankMultiplier)) ? Math.max(0, Number(ch.bankMultiplier)) : 1;
  const years = Math.max(0, Number(ch.yearsOfWork) || 0);
  const seniorityRate = ch.useWealthSeniority ? 50 + Math.min(10, years) * 5 : 50;
  const baseMonthlyIncomeCr = Math.round(wLvl * wLvl * seniorityRate * wMult);
  const baseBankCr = Math.round(wLvl * wLvl * 20 * years * wMult * bankMult);
  const startingBankCr = baseBankCr + (Number(ch.extraSavingsCr) || 0);
  const baseMaterialGoodsCr = Math.round(startingBankCr * 2);

  const inTheBankCr =
    startingBankCr + cashLoansBankCr + journalBankDelta + Math.round(getMod('bankCr')) - (Number(ch.spentCr) || 0) - chargedToBankCr;
  const monthlyIncomeCr =
    baseMonthlyIncomeCr + journalIncomeDelta + Math.round(getMod('incomeCr')) - chargedToIncomeCr - totalMonthlyUpkeepCr - totalLoanMonthlyCr;
  const materialGoodsCr =
    baseMaterialGoodsCr + journalGoodsDelta + Math.round(getMod('goodsCr')) - chargedToGoodsCr;
  const maxLoanedGoodsCr = Math.max(0, baseMaterialGoodsCr * 10);
  const loanCapacityRemainingCr = maxLoanedGoodsCr - chargedToLoanCr;
  const loanOverCap = chargedToLoanCr > maxLoanedGoodsCr;

  return {
    effectiveAttrs,
    traitMods,
    attrAttachments,
    powerAptSkillBoost,
    attrApt,
    attrCost,
    attrApSpent,
    mechanicalAge,
    apparentAge,
    resolvedAgingConfig,
    ageBonusAp,
    ageBonusSp,
    agingRollApLoss,
    agingRollSpLoss,
    agingRollsCount,
    advApSum,
    advSpSum,
    powerApSum,
    powerSpSum,
    aspSource,
    aspFromAp,
    aspFromSp,
    aspFree,
    aspApSpent,
    aspSpSpent,
    journalApDelta,
    journalSpDelta,
    journalAspDelta,
    journalBankDelta,
    journalIncomeDelta,
    journalGoodsDelta,
    totalApBudget,
    remainingAp,
    totalSpBudget,
    skillPrimaryCostSum,
    skillSubCostSum,
    skillCostSum,
    skillMiscSum,
    remainingSp,
    aspTotal,
    sizeLevel,
    sizeEffects,
    sizeToHitMod,
    sizeReachMod,
    sizeReachHexBonus,
    sizeMoveMod,
    effectiveHeightCm,
    effectiveWeightKg,
    normalHeightCm,
    heightPctVsAvg,
    normalWeightKg,
    weightPctVsAvg,
    weightDetachedFromStr,
    overweightEncumbranceKg,
    ownFearRating,
    carryRows,
    carriedMassKg,
    droppedMassKg,
    vehicleStowedMassKg,
    ownedMassKg,
    encumbrancePenalty,
    encumbranceLabel,
    armorLayerWarnings,
    baseDefense,
    plusDodge,
    plusBlock,
    plusBlockVal,
    shieldBlockBonus,
    plusBoth,
    punchSkillEffective,
    kickSkillEffective,
    meleeBaseDamage,
    punchDamage,
    kickDamage,
    punchSecondaryDamage,
    kickSecondaryDamage,
    punchDamageDisplay,
    kickDamageDisplay,
    punchFormulaText,
    kickFormulaText,
    ambidexterityOffset,
    exertionBaseHlt,
    exertionCurrentHlt,
    exertionHltLost,
    exertionKoRemaining,
    exertionRecoveryBaseHlt,
    currentExertionRecoveryHlt,
    recoveryHlt,
    exertionMax,
    survivalExertion,
    totalExertionUsed,
    exertionRemaining,
    currentHlt,
    exertionPenalty,
    sleepPenalty,
    survivalSummary,
    weatherExposure,
    bleedHltLost,
    activeBleedersCount,
    bleedKoHltBudget,
    bleedDeathHltBudget,
    bleedUnconsciousMin,
    bleedDeathMin,
    exertionBt,
    btBase,
    hitLocRows,
    wornCoverage,
    skillsComputed,
    skillWarnings,
    baseMonthlyIncomeCr,
    baseBankCr,
    startingBankCr,
    baseMaterialGoodsCr,
    chargedToBankCr,
    chargedToIncomeCr,
    chargedToGoodsCr,
    chargedToLoanCr,
    cashLoansBankCr,
    totalLoanPrincipalCr,
    totalLoanRemainingCr,
    totalLoanMonthlyCr,
    loanCapacityRemainingCr,
    loanOverCap,
    totalMissedLoanPayments,
    loanSpBonus,
    totalMonthlyUpkeepCr,
    sharedPartyUpkeepCr,
    inTheBankCr,
    monthlyIncomeCr,
    materialGoodsCr,
    maxLoanedGoodsCr,
    totalEquipmentCostCr,
    attachedCustomStats,
  };
}

function splitArmorSoakBt(av: number, construction: ArmorInput['construction']): { soak: number; bt: number } {
  const clean = Math.max(0, Math.round(av));
  if (clean <= 0) return { soak: 0, bt: 0 };
  if (construction === 'common_clothing') {
    const soak = Math.floor(clean * 0.25);
    return { soak, bt: Math.max(0, clean - soak) };
  }
  if (construction === 'soft' || construction === 'archaic_soft') {
    const soak = Math.floor(clean * 0.45);
    return { soak, bt: Math.max(0, clean - soak) };
  }
  if (construction === 'chain') {
    const soak = Math.ceil(clean * 0.5);
    return { soak, bt: Math.max(0, clean - soak) };
  }
  if (construction === 'scale_lamellar') {
    const soak = Math.round(clean * 0.7);
    return { soak, bt: Math.max(0, clean - soak) };
  }
  const soak = Math.max(1, Math.round(clean * 0.85));
  return { soak, bt: Math.max(0, clean - soak) };
}

/** Recompute accurate extraClipMassKg and roundMassG from a SavedBuild's summary or payload (never full weapon mass) */
export function recomputeBuildAmmoMass(build: SavedBuild): { extraClipMassKg?: number; roundMassG?: number } {
  const s = build.summary;
  let extraClipMassKg =
    typeof s.extraClipMassKg === 'number' && Number.isFinite(s.extraClipMassKg) && s.extraClipMassKg > 0
      ? s.extraClipMassKg
      : undefined;
  let roundMassG =
    typeof s.roundMassG === 'number' && Number.isFinite(s.roundMassG) && s.roundMassG > 0
      ? s.roundMassG
      : undefined;

  if (extraClipMassKg !== undefined && roundMassG !== undefined) {
    return { extraClipMassKg, roundMassG };
  }

  try {
    const p = (build.payload || {}) as Record<string, unknown>;
    if (build.category === 'conventional') {
      const res = calcConventional({ ...DEFAULT_CONV, ...(p as Partial<ConventionalInput>) });
      const d = ((res.debug as Record<string, unknown> | undefined)?.derived as Record<string, unknown> | undefined) || {};
      if (extraClipMassKg === undefined && Number(d.extraClipMassKg) > 0) {
        extraClipMassKg = r(Number(d.extraClipMassKg), 3);
      }
      if (roundMassG === undefined && Number(d.roundMassG) > 0) {
        roundMassG = r(Number(d.roundMassG), 2);
      }
    } else if (build.category === 'energy') {
      const res = calcEnergy({ ...DEFAULT_ENERGY, ...(p as Partial<EnergyInput>) });
      const d = ((res.debug as Record<string, unknown> | undefined)?.derived as Record<string, unknown> | undefined) || {};
      if (extraClipMassKg === undefined && Number(d.extraClipMassKg) > 0) {
        extraClipMassKg = r(Number(d.extraClipMassKg), 3);
      }
      if (roundMassG === undefined && Number(d.roundMassG) > 0) {
        roundMassG = r(Number(d.roundMassG), 2);
      }
    }
  } catch {
    // Graceful fallback below
  }

  return { extraClipMassKg, roundMassG };
}

/** Auto-sanitize legacy saved equipment where extraClipMassKg was erroneously set to the full weapon massKg */
export function sanitizeEquipmentAmmo(items: CharEquipmentItem[], builds?: SavedBuild[]): CharEquipmentItem[] {
  const buildMap = new Map<string, SavedBuild>();
  for (const b of builds || []) buildMap.set(b.id, b);

  return items.map((it) => {
    if (!it.ammo || !it.ammo.enabled) return it;
    const cap = Math.max(1, Math.round(Number(it.ammo.capacity) || 1));
    const curClip = Number(it.ammo.extraClipMassKg);
    const curRoundG = Number(it.ammo.roundMassG);
    const looksCorrupted =
      it.massKg > 0 &&
      Number.isFinite(curClip) &&
      curClip > 0 &&
      Math.abs(curClip - it.massKg) <= 0.015 &&
      cap > 1;
    const missingRound = !Number.isFinite(curRoundG) || curRoundG <= 0;

    if (!looksCorrupted && !missingRound) return it;

    let nextClip = looksCorrupted ? undefined : (Number.isFinite(curClip) && curClip > 0 ? curClip : undefined);
    let nextRoundG = !missingRound ? curRoundG : undefined;

    if (it.sourceBuildId && buildMap.has(it.sourceBuildId)) {
      const rec = recomputeBuildAmmoMass(buildMap.get(it.sourceBuildId)!);
      if (looksCorrupted && rec.extraClipMassKg && rec.extraClipMassKg > 0) {
        nextClip = rec.extraClipMassKg;
      }
      if ((looksCorrupted || missingRound) && rec.roundMassG && rec.roundMassG > 0) {
        nextRoundG = rec.roundMassG;
      }
    }

    if (nextClip === undefined && it.massKg > 0) {
      nextClip = r(it.massKg * 0.25, 2);
    }
    if (nextRoundG === undefined && nextClip && nextClip > 0) {
      nextRoundG = cap === 1 ? r(nextClip * 1000, 1) : r((nextClip * 1000 * 0.85) / cap, 1);
    }

    return {
      ...it,
      ammo: {
        ...it.ammo,
        extraClipMassKg: nextClip,
        roundMassG: nextRoundG,
      },
    };
  });
}

/** Convert any saved 3G3/CORPS Forge build (weapon, armor, equipment, vehicle) into a Character Equipment item */
export function savedBuildToEquipment(
  build: SavedBuild,
  defaultEquipped = true,
  chargeTo: ChargeSource = 'free'
): CharEquipmentItem {
  const s = build.summary;
  const p = (build.payload || {}) as Record<string, unknown>;
  let slot: EquipSlot = defaultEquipped ? 'carried' : 'stowed';
  let av = 0;
  let soak = 0;
  let bt = 0;
  let locArmor: Partial<Record<HitLocKey, { soak: number; bt: number }>> | undefined;
  let weaponAv = Number.isFinite(Number(s.weaponAv)) ? Number(s.weaponAv) : 0;
  let avPer10mm = 0;
  let avPer1mm = 0;
  let armorMm = 0;
  let volMult = 0;
  let size = Number.isFinite(Number(s.sizeMod)) ? Number(s.sizeMod) : 0;
  let massKg = r(Math.max(0, Number(s.massKg) || 0), 2);
  let costCr = Math.round(Math.max(0, Number(s.costCr) || 0));
  let dvSummary = s.dvSummary || '';
  let rm: number | undefined = Number.isFinite(Number(s.rm)) ? Number(s.rm) : undefined;
  let rmM = Number(s.rangeM) || 0;
  let rof = s.rof || '';
  let clip = s.clip || '';
  let extraClipMassKg: number | undefined =
    typeof s.extraClipMassKg === 'number' && Number.isFinite(s.extraClipMassKg) && s.extraClipMassKg > 0
      ? s.extraClipMassKg
      : undefined;
  let roundMassG: number | undefined =
    typeof s.roundMassG === 'number' && Number.isFinite(s.roundMassG) && s.roundMassG > 0
      ? s.roundMassG
      : undefined;
  let initMod = Number.isFinite(Number(s.initMod)) ? Number(s.initMod) : 0;
  let initSummary: string | undefined =
    typeof s.initSummary === 'string' && s.initSummary.trim() ? s.initSummary.trim() : undefined;
  let meleeLength = Number.isFinite(Number(s.meleeLength)) ? Number(s.meleeLength) : undefined;
  let meleeHands = s.meleeHands;
  let meleeSkillMod = Number.isFinite(Number(s.meleeSkillMod)) ? Number(s.meleeSkillMod) : undefined;
  let damageType = s.damageType;

  let coveredLimbs: HitLocKey[] | undefined;
  let isShield: boolean | undefined = s.isShield ? true : undefined;
  let shieldBlockBonus: number | undefined =
    Number.isFinite(Number(s.shieldBlockBonus)) && Number(s.shieldBlockBonus) > 0
      ? Math.round(Number(s.shieldBlockBonus))
      : undefined;

  let winterClothing: boolean | undefined;
  let winterTl: number | undefined;
  let clothingLayer: boolean | undefined;
  let thermalShiftC: number | undefined;
  let climateLvl: number | undefined;
  let sealedSuit: boolean | undefined;

  // Always prefer authoritative CORPS stats from payload so 3G3 Initiative or 3G3 stats NEVER leak onto Character Sheet
  try {
    if (build.category === 'systems' && build.subTab === 'armor') {
      const armorInput: ArmorInput = {
        ...DEFAULT_ARMOR,
        ...(p as Partial<ArmorInput>),
      };
      const res = calcArmor(armorInput);
      const der = ((res.debug as Record<string, unknown> | undefined)?.derived as Record<string, unknown> | undefined) || {};
      const effTl = Math.max(1, Math.round((armorInput.tl || 11) + Math.min(0, Math.round(armorInput.tlOffset || 0))));
      const matDef = resolveArmorMaterialDef(armorInput.material);
      avPer10mm = vdsArmorAv10mm(effTl);
      avPer1mm = r(avPer10mm / 10, 2);
      av = Math.round(Number(der.effAv ?? der.maxAv ?? armorInput.avTorso ?? armorInput.panelAv ?? 0));
      armorMm = r(Number(der.thickMm ?? der.maxThickMm ?? 10), 1);
      volMult = matDef ? matDef.thickMult : 1;
      if (Number(der.totalCostCr) > 0) costCr = Math.round(Number(der.totalCostCr));
      if (Number(der.totalMassKg) > 0) massKg = r(Number(der.totalMassKg), 2);
      if (Number.isFinite(Number(der.corpsSize))) {
        size = Number(der.corpsSize);
      } else if (size === 0) {
        size = Math.max(1, Math.round(Math.sqrt(Math.max(0.25, massKg)) * 3));
      }

      if (armorInput.mode === 'shield') {
        isShield = true;
        shieldBlockBonus = Math.max(0, Math.round(Number(der.shieldBlockBonus ?? armorInput.shieldBlockBonus ?? 0)));
        slot = defaultEquipped ? 'weapon_hand' : 'stowed';
        weaponAv = av;
        soak = Math.max(0, Math.round(Number(der.soak ?? av)));
        bt = Math.max(0, Math.round(Number(der.bt ?? 0)));
        initMod = Number.isFinite(Number(der.shieldInitMod)) ? Number(der.shieldInitMod) : 0;
        const bashDv = Math.max(0, Math.round(Number(der.shieldBashDv || 0)));
        dvSummary = bashDv > 0 ? `${bashDv}DV (Bash)` : '';
      } else {
        if (armorInput.winterClothing) {
          winterClothing = true;
          winterTl = effTl;
        }
        if (armorInput.construction === 'common_clothing' || armorInput.winterClothing) {
          clothingLayer = true;
        }
        if (typeof der.thermalShiftC === 'number' && Number.isFinite(der.thermalShiftC) && der.thermalShiftC !== 0) {
          thermalShiftC = der.thermalShiftC;
        }
        if (Number(armorInput.climateLvl) > 0) {
          climateLvl = Math.round(Number(armorInput.climateLvl));
        }
        if (armorInput.sealed) {
          sealedSuit = true;
        }

        const isSplit = armorInput.protectionMode === 'split';
        if (isSplit) {
          soak = Math.max(0, Math.round(Number(der.soak ?? armorInput.soakTorso ?? armorInput.panelSoak ?? 0)));
          bt = Math.max(0, Math.round(Number(der.bt ?? armorInput.btTorso ?? armorInput.panelBt ?? 0)));
        } else {
          const mainSplit = splitArmorSoakBt(av, armorInput.construction);
          soak = mainSplit.soak;
          bt = mainSplit.bt;
        }

        if (armorInput.mode === 'panel') {
          slot = 'carried';
          weaponAv = av;
          soak = 0;
          bt = 0;
        } else {
          // Build exact per-limb locArmor & coveredLimbs from granular Armor Forge limbs
          const zones: Partial<Record<HitLocKey, { soak: number; bt: number }>> = {};
          const lp = (der.limbProtection as Record<string, { enabled?: boolean; av: number; soak: number; bt: number }> | undefined) || {};
          const zp = (der.zoneProtection as Record<string, { av: number; soak: number; bt: number }> | undefined) || {};
          const getFallbackZone = (name: string, avFallback: number) => {
            if (zp[name]) return { soak: Math.max(0, Math.round(zp[name].soak)), bt: Math.max(0, Math.round(zp[name].bt)) };
            return splitArmorSoakBt(Math.max(0, Math.round(avFallback)), armorInput.construction);
          };

          const resolvedCovered: HitLocKey[] = [];
          const limbKeys: Exclude<HitLocKey, 'wholeBody'>[] = ['head', 'torso', 'abdomen', 'lArm', 'rArm', 'lLeg', 'rLeg'];
          const limbToZone: Record<Exclude<HitLocKey, 'wholeBody'>, { z: string; av: number }> = {
            head: { z: 'head', av: Number(armorInput.avHead) || 0 },
            torso: { z: 'torso', av: Number(armorInput.avTorso) || 0 },
            abdomen: { z: 'torso', av: Number(armorInput.avTorso) || 0 },
            lArm: { z: 'arms', av: Number(armorInput.avArms) || 0 },
            rArm: { z: 'arms', av: Number(armorInput.avArms) || 0 },
            lLeg: { z: 'legs', av: Number(armorInput.avLegs) || 0 },
            rLeg: { z: 'legs', av: Number(armorInput.avLegs) || 0 },
          };

          const hasGranularLimbs = Object.keys(lp).length > 0;
          for (const lk of limbKeys) {
            if (hasGranularLimbs) {
              const entry = lp[lk];
              if (!entry || entry.enabled === false) continue;
              const sVal = Math.max(0, Math.round(entry.soak || 0));
              const bVal = Math.max(0, Math.round(entry.bt || 0));
              if (sVal > 0 || bVal > 0 || clothingLayer || winterClothing) {
                resolvedCovered.push(lk);
              }
              if (sVal > 0 || bVal > 0) {
                zones[lk] = { soak: sVal, bt: bVal };
              }
            } else {
              const zInfo = limbToZone[lk];
              const pZ = getFallbackZone(zInfo.z, zInfo.av);
              if (pZ.soak > 0 || pZ.bt > 0) {
                resolvedCovered.push(lk);
                zones[lk] = pZ;
              }
            }
          }

          if (resolvedCovered.length > 0) {
            coveredLimbs = resolvedCovered;
          }
          if (limbKeys.every((lk) => zones[lk] && (zones[lk]!.soak > 0 || zones[lk]!.bt > 0))) {
            zones.wholeBody = {
              soak: Math.min(...limbKeys.map((lk) => zones[lk]!.soak)),
              bt: Math.min(...limbKeys.map((lk) => zones[lk]!.bt)),
            };
          }
          if (Object.keys(zones).length > 0) {
            locArmor = zones;
          }

          const hasTorso = resolvedCovered.includes('torso') || resolvedCovered.includes('abdomen');
          const hasArms = resolvedCovered.includes('lArm') || resolvedCovered.includes('rArm');
          const hasLegs = resolvedCovered.includes('lLeg') || resolvedCovered.includes('rLeg');
          const hasHead = resolvedCovered.includes('head');

          if (armorInput.sealed || armorInput.powered || (hasTorso && hasArms && hasLegs) || (resolvedCovered.length >= 4)) {
            slot = 'full_suit';
          } else if (hasHead && !hasTorso && !hasArms && !hasLegs) {
            slot = 'head';
          } else if (hasArms && !hasTorso && !hasLegs) {
            slot = 'arms';
          } else if (hasLegs && !hasTorso && !hasArms) {
            slot = 'legs';
          } else {
            slot = 'torso';
          }
        }
      }
    } else if (build.category === 'conventional') {
      slot = defaultEquipped ? 'weapon_hand' : 'stowed';
      if (Object.keys(p).length > 0) {
        const res = calcConventional({ ...DEFAULT_CONV, ...(p as Partial<ConventionalInput>) });
        const d = ((res.debug as Record<string, unknown> | undefined)?.derived as Record<string, unknown> | undefined) || {};
        // Always enforce CORPS stats (never 3G3 Initiative/Size/AV)
        if (Number.isFinite(Number(d.corpsSize))) size = Number(d.corpsSize);
        if (Number.isFinite(Number(d.corpsRm))) rm = Number(d.corpsRm);
        if (Number.isFinite(Number(d.effRangeM))) rmM = Number(d.effRangeM);
        if (Number.isFinite(Number(d.corpsIni))) initMod = Number(d.corpsIni);
        if (Number.isFinite(Number(d.corpsAv))) weaponAv = Number(d.corpsAv);
        if (Number.isFinite(Number(d.dvCorps))) dvSummary = `${d.dvCorps}DV`;
        if (!rof && d.rofStr) rof = String(d.rofStr);
        if (!clip && d.clipCode) clip = String(d.clipCode);
        if (costCr === 0 && Number.isFinite(Number(d.costCr))) costCr = Math.round(Number(d.costCr));
        if (massKg === 0 && Number.isFinite(Number(d.loadedG))) massKg = r(Number(d.loadedG) / 1000, 2);
        if (extraClipMassKg === undefined && Number(d.extraClipMassKg) > 0) {
          extraClipMassKg = r(Number(d.extraClipMassKg), 3);
        }
        if (roundMassG === undefined && Number(d.roundMassG) > 0) {
          roundMassG = r(Number(d.roundMassG), 2);
        }
      }
    } else if (build.category === 'energy') {
      slot = defaultEquipped ? 'weapon_hand' : 'stowed';
      if (Object.keys(p).length > 0) {
        const res = calcEnergy({ ...DEFAULT_ENERGY, ...(p as Partial<EnergyInput>) });
        const d = ((res.debug as Record<string, unknown> | undefined)?.derived as Record<string, unknown> | undefined) || {};
        // Always enforce CORPS stats (never 3G3 Initiative/Size/AV)
        if (Number.isFinite(Number(d.corpsSize))) size = Number(d.corpsSize);
        if (Number.isFinite(Number(d.corpsRm))) rm = Number(d.corpsRm);
        if (Number.isFinite(Number(d.effRangeM))) rmM = Number(d.effRangeM);
        if (Number.isFinite(Number(d.corpsIni))) initMod = Number(d.corpsIni);
        if (Number.isFinite(Number(d.corpsAv))) weaponAv = Number(d.corpsAv);
        if (Number.isFinite(Number(d.dvCorps))) dvSummary = `${d.dvCorps}DV`;
        if (!rof && d.rofStr) rof = String(d.rofStr);
        if (!clip && d.clipCode) clip = String(d.clipCode);
        if (costCr === 0 && Number.isFinite(Number(d.costCr))) costCr = Math.round(Number(d.costCr));
        if (massKg === 0 && Number.isFinite(Number(d.massKg))) massKg = r(Number(d.massKg), 2);
        if (extraClipMassKg === undefined && Number(d.extraClipMassKg) > 0) {
          extraClipMassKg = r(Number(d.extraClipMassKg), 3);
        }
        if (roundMassG === undefined && Number(d.roundMassG) > 0) {
          roundMassG = r(Number(d.roundMassG), 2);
        }
      }
    } else if (build.category === 'melee') {
      slot = defaultEquipped ? 'weapon_hand' : 'stowed';
      if (Object.keys(p).length > 0) {
        const res = calcMelee({ ...DEFAULT_MELEE, ...(p as Partial<MeleeInput>) });
        const d = ((res.debug as Record<string, unknown> | undefined)?.derived as Record<string, unknown> | undefined) || {};
        // Always enforce CORPS stats (never 3G3 Initiative/Size/AV)
        if (Number.isFinite(Number(d.cSize))) size = Number(d.cSize);
        if (Number.isFinite(Number(d.cIni1 ?? d.cIni))) initMod = Number(d.cIni1 ?? d.cIni);
        if (typeof d.cIniSummary === 'string' && String(d.cIniSummary).includes('/')) {
          initSummary = String(d.cIniSummary);
        }
        if (Number.isFinite(Number(d.cAv))) weaponAv = Number(d.cAv);
        if (Number.isFinite(Number(d.cLen))) meleeLength = Number(d.cLen);
        if (d.meleeHands) meleeHands = String(d.meleeHands);
        if (Number.isFinite(Number(d.meleeSkillMod))) meleeSkillMod = Number(d.meleeSkillMod);
        if (d.damageType) damageType = String(d.damageType);
        if (Number.isFinite(Number(d.throwRm))) rm = Number(d.throwRm);
        else rm = undefined;
        if (Number.isFinite(Number(d.throwMaxM))) rmM = Number(d.throwMaxM);
        if (Boolean(d.hasSecondary) && typeof d.dualSbStr === 'string' && String(d.dualSbStr).includes('/')) {
          dvSummary = `DV ${d.dualSbStr}`;
        } else if (Number.isFinite(Number(d.activeSb1 ?? d.sb))) {
          const fmtSigned = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
          const sb1 = Math.round(Number(d.sb1 ?? d.sb));
          const sb2 = Number.isFinite(Number(d.sb2H)) ? Math.round(Number(d.sb2H)) : sb1;
          const isOneHCapable = Boolean(d.oneH);
          const using2H = Boolean(d.using2HBonus);
          if (isOneHCapable && !using2H && sb2 !== sb1) {
            dvSummary = `DV ${fmtSigned(sb1)}/${fmtSigned(sb2)}`;
          } else {
            const effSb = using2H ? sb2 : sb1;
            dvSummary = `DV ${fmtSigned(effSb)}`;
          }
        } else if (Number.isFinite(Number(d.totalCorpsDv1H))) {
          const dv1 = Math.round(Number(d.totalCorpsDv1H));
          const dv2 = Number.isFinite(Number(d.totalCorpsDv2H)) ? Math.round(Number(d.totalCorpsDv2H)) : dv1;
          dvSummary = dv2 !== dv1 ? `${dv1}/${dv2}DV` : `${dv1}DV`;
        }
        if (costCr === 0 && Number.isFinite(Number(d.costCr))) costCr = Math.round(Number(d.costCr));
      }
    } else if (build.category === 'special' || build.category === 'reverse') {
      slot = defaultEquipped ? 'weapon_hand' : 'stowed';
      if (Object.keys(p).length > 0) {
        const res =
          build.category === 'special'
            ? calcSpecial({ ...DEFAULT_SPECIAL, ...(p as Partial<SpecialInput>) })
            : calcReverse({ ...DEFAULT_REVERSE, ...(p as Partial<ReverseInput>) });
        const d = ((res.debug as Record<string, unknown> | undefined)?.derived as Record<string, unknown> | undefined) || {};
        if (Number.isFinite(Number(d.cSize))) size = Number(d.cSize);
        else if (Number.isFinite(Number(d.corpsSize))) size = Number(d.corpsSize);
        if (Number.isFinite(Number(d.corpsIni))) initMod = Number(d.corpsIni);
        else if (Number.isFinite(Number(d.cIni))) initMod = Number(d.cIni);
        if (Number.isFinite(Number(d.corpsRm))) rm = Number(d.corpsRm);
        if (Number.isFinite(Number(d.corpsAv))) weaponAv = Number(d.corpsAv);
        if (Number.isFinite(Number(d.effRangeM))) rmM = Number(d.effRangeM);
        if (Number.isFinite(Number(d.dvC))) dvSummary = `${d.dvC}DV`;
      }
    } else if (build.category === 'vehicle') {
      slot = 'stowed';
      if (size === 0 || costCr === 0) {
        const vRes = calcVehicle({ ...DEFAULT_VEHICLE, ...(p as Partial<VehicleInput>) });
        const vDbg = (vRes.debug as { derived?: { totalCostCr?: number } } | undefined)?.derived;
        if (size === 0 && Number.isFinite(vRes.visual.corpsSizeMod)) size = vRes.visual.corpsSizeMod;
        if (costCr === 0 && Number.isFinite(Number(vDbg?.totalCostCr))) costCr = Math.round(Number(vDbg?.totalCostCr));
        if (massKg === 0 && Number.isFinite(vRes.visual.totalMassKg)) massKg = r(vRes.visual.totalMassKg, 1);
      }
    } else if (build.category === 'systems' && build.subTab === 'veh_weapon') {
      slot = 'stowed';
      if (size === 0 || rm === undefined) {
        const res = calcVehicleWeapon({ ...DEFAULT_VEH_WEAPON, ...(p as Partial<VehicleWeaponInput>) });
        const d = ((res.debug as Record<string, unknown> | undefined)?.derived as Record<string, unknown> | undefined) || {};
        if (Number.isFinite(Number(d.corpsSize))) size = Number(d.corpsSize);
        if (rm === undefined && Number.isFinite(Number(d.rm))) rm = Number(d.rm);
        if (!rof && d.rof) rof = String(d.rof);
      }
    } else if (build.category === 'systems' && build.subTab === 'building') {
      slot = 'stowed';
      if (size === 0) {
        const res = calcBuilding({ ...DEFAULT_BUILDING, ...(p as Partial<BuildingInput>) });
        const d = ((res.debug as Record<string, unknown> | undefined)?.derived as Record<string, unknown> | undefined) || {};
        if (Number.isFinite(Number(d.sizeMod))) size = Number(d.sizeMod);
      }
    }
  } catch {
    // Fallback gracefully to summary fields if legacy payload shape differs
  }

  // Avoid copying huge base64 thumbnails into character payload (resolved via sourceBuildId in UI)
  const rawImg = build.imageData || '';
  const safeImageData =
    build.id && rawImg.startsWith('data:image/') && rawImg.length > 12_000 ? '' : rawImg;

  const summaryBits: string[] = [];
  if (isShield && shieldBlockBonus) summaryBits.push(`+${shieldBlockBonus} Block/Parry`);
  if (dvSummary) summaryBits.push(dvSummary);
  if (rm !== undefined) summaryBits.push(`RM ${rm}`);
  if (initSummary) summaryBits.push(`Init ${initSummary}`);
  else if (initMod !== 0) summaryBits.push(`Init ${initMod > 0 ? `+${initMod}` : initMod}`);
  if (rof) summaryBits.push(`ROF ${rof}`);
  if (clip) summaryBits.push(`Clip ${clip}`);
  if (meleeLength !== undefined) summaryBits.push(`Len ${meleeLength}`);
  if (meleeHands) summaryBits.push(meleeHands);
  if (damageType) summaryBits.push(damageType);
  if (soak > 0 || bt > 0) summaryBits.push(`AV ${soak}/${bt}`);
  else if (weaponAv > 0) summaryBits.push(`${isShield ? 'Shield' : 'Item'} AV ${weaponAv}`);
  else if (s.avSummary) summaryBits.push(s.avSummary);

  return {
    id: `eq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    sourceBuildId: build.id,
    sourceCategory: `${build.category}${build.subTab ? `:${build.subTab}` : ''}`,
    name: build.name,
    tl: build.tl,
    summaryText: summaryBits.join(' · ') || s.primaryStat || '',
    size,
    massKg,
    costCr,
    chargeTo,
    monthlyCostCr: 0,
    chargeMonthlyTo: 'none',
    equipped: slot !== 'stowed' && defaultEquipped,
    readiness: slot === 'stowed' || !defaultEquipped ? 'stowed' : slot === 'weapon_hand' ? 'drawn' : 'carried',
    slot,
    av,
    soak,
    bt,
    locArmor,
    coveredLimbs,
    isShield,
    shieldBlockBonus,
    weaponAv,
    avPer10mm,
    avPer1mm,
    armorMm,
    volMult,
    dvSummary,
    rm,
    rmM,
    rof,
    clip,
    initMod,
    initSummary,
    meleeLength,
    meleeHands,
    meleeSkillMod,
    damageType,
    ammo: parseClipToAmmoState(
      clip,
      extraClipMassKg,
      build.category === 'energy' ? 'Cell' : 'Ball',
      roundMassG,
      massKg
    ),
    imageData: safeImageData,
    winterClothing,
    winterTl,
    clothingLayer,
    thermalShiftC,
    climateLvl,
    sealedSuit,
    notes: build.notes || '',
    sourceBuildSnapshot: (() => {
      try {
        const snap = {
          name: build.name,
          category: build.category,
          subTab: build.subTab || '',
          tl: Number(build.tl) || 10,
          notes: (build.notes || '').slice(0, 500),
          summary: (build.summary || {}) as unknown as Record<string, unknown>,
          payload: (build.payload || {}) as unknown as Record<string, unknown>,
        };
        if (JSON.stringify(snap).length <= 36000) return snap;
      } catch {
        // skip oversized snapshot
      }
      return undefined;
    })(),
  };
}

/** Parse CORPS clip string (e.g. "15c", "6i", "200e", "1i", "100c") into WeaponAmmoState */
export function parseClipToAmmoState(
  clipStr?: string,
  extraClipMassKg?: number,
  defaultAmmoType = 'Ball',
  roundMassG?: number,
  fallbackWeaponMassKg?: number
): WeaponAmmoState | undefined {
  const raw = (clipStr || '').trim();
  if (!raw || raw === '-' || raw === '0') return undefined;
  const m = raw.match(/(\d+)\s*([a-zA-Z]*)/);
  if (!m) return undefined;
  const cap = Math.max(1, parseInt(m[1], 10));
  const suffix = (m[2] || '').toLowerCase();
  let feedType: WeaponAmmoState['feedType'] = 'clip';
  let activeMagLabel = 'Mag 1';
  if (cap === 1) {
    feedType = 'single';
    activeMagLabel = 'Chamber';
  } else if (suffix === 'e' || suffix === 'b' || (cap >= 100 && suffix !== 'c')) {
    feedType = 'belt';
    activeMagLabel = 'Belt 1';
  } else if (suffix === 'r') {
    feedType = 'revolver';
    activeMagLabel = 'Cylinder';
  } else if (suffix === 'i') {
    feedType = cap <= 8 ? 'revolver' : 'internal';
    activeMagLabel = cap <= 8 ? 'Cylinder' : 'Internal Mag';
  } else {
    feedType = 'clip';
    activeMagLabel = 'Mag 1';
  }

  // Never use full gun mass as clip mass: if extraClipMassKg is unavailable, estimate 25% of gun mass
  let resolvedClipKg =
    typeof extraClipMassKg === 'number' && Number.isFinite(extraClipMassKg) && extraClipMassKg > 0
      ? r(extraClipMassKg, 3)
      : undefined;
  if (resolvedClipKg === undefined && typeof fallbackWeaponMassKg === 'number' && fallbackWeaponMassKg > 0) {
    resolvedClipKg = r(fallbackWeaponMassKg * 0.25, 2);
  }

  let resolvedRoundG =
    typeof roundMassG === 'number' && Number.isFinite(roundMassG) && roundMassG > 0
      ? r(roundMassG, 2)
      : undefined;
  if (resolvedRoundG === undefined && resolvedClipKg && resolvedClipKg > 0) {
    resolvedRoundG = cap === 1 ? r(resolvedClipKg * 1000, 1) : r((resolvedClipKg * 1000 * 0.85) / cap, 1);
  }

  return {
    enabled: true,
    feedType,
    capacity: cap,
    loaded: cap,
    activeMagLabel,
    ammoType: defaultAmmoType,
    extraMags:
      feedType === 'clip' || feedType === 'belt'
        ? [
            {
              id: `mag_${Math.random().toString(36).slice(2, 7)}`,
              label: feedType === 'belt' ? 'Belt 2' : 'Mag 2',
              loaded: cap,
              capacity: cap,
              ammoType: defaultAmmoType,
            },
          ]
        : [],
    looseRounds: feedType === 'internal' || feedType === 'revolver' || feedType === 'single' ? Math.max(12, cap * 2) : 0,
    extraClipMassKg: resolvedClipKg,
    roundMassG: resolvedRoundG,
  };
}

/** Extract numeric primary DV from equipment dvSummary (e.g. "5/4DV", "DV 6", "SIP10, DV8, 4AV", "5(+1)" -> 5, 6, 8, 5) */
export function parseBaseDvFromSummary(dvSummary?: string): number {
  const raw = (dvSummary || '').trim();
  if (!raw) return 0;
  const dualMatch = raw.match(/(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s*(?:DV)?/i);
  if (dualMatch) return Math.max(0, Math.round(Number(dualMatch[1]) || 0));
  const dvMatch = raw.match(/\bDV\s*[:=]?\s*(\d+(?:\.\d+)?)/i);
  if (dvMatch) return Math.max(0, Math.round(Number(dvMatch[1]) || 0));
  const m = raw.match(/(\d+(?:\.\d+)?)/);
  if (!m) return 0;
  return Math.max(0, Math.round(Number(m[1]) || 0));
}

/** Format equipment DV string cleanly for Character Dossier Stats (e.g. "5/4" -> "5/4DV", "CORPS DV 6" -> "6DV", "5/4DV" -> "5/4DV") */
export function formatWeaponDvStat(dvSummary?: string): string {
  let s = (dvSummary || '').trim();
  if (!s) return '';
  s = s.replace(/^CORPS\s+DV\s*[:=]?\s*/i, '').replace(/^DV\s*[:=]?\s*/i, '').trim();
  if (!s) return '';
  if (/^\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)*$/.test(s)) {
    return `${s.replace(/\s+/g, '')}DV`;
  }
  if (/DV\b/i.test(s)) return s;
  return `${s}DV`;
}

export interface CharacterSkillOption {
  id: string;
  label: string;
  level: number;
  attr: CharAttrKey;
}

/** Flatten character skills (primary + secondary + tertiary + attribute aptitudes) for calculator pickers */
export function getCharacterSkillOptions(ch: CorpsCharacter, derived: CharDerived): CharacterSkillOption[] {
  const out: CharacterSkillOption[] = [];
  for (const sk of derived.skillsComputed) {
    const nm = sk.name.trim() || 'Unnamed Skill';
    out.push({
      id: `sk:${sk.id}`,
      label: `${nm} (${sk.attr} · Lvl ${sk.level})`,
      level: sk.level,
      attr: sk.attr,
    });
    for (const sec of sk.secondaryComputed) {
      const secNm = sec.name.trim() || 'Secondary';
      const secTotal = sk.level + sec.level;
      out.push({
        id: `sec:${sk.id}:${sec.id}`,
        label: `↳ ${nm} → ${secNm} (${sk.level}+${sec.level} = ${secTotal})`,
        level: secTotal,
        attr: sk.attr,
      });
      for (const ter of sec.tertiaryComputed) {
        const terNm = ter.name.trim() || 'Tertiary';
        const terTotal = secTotal + ter.level;
        out.push({
          id: `ter:${sk.id}:${sec.id}:${ter.id}`,
          label: `  ↳ ${nm} → ${secNm} → ${terNm} (${secTotal}+${ter.level} = ${terTotal})`,
          level: terTotal,
          attr: sk.attr,
        });
      }
    }
  }
  out.push({
    id: 'apt:AGL',
    label: `Unskilled AGL Aptitude (${derived.attrApt.AGL})`,
    level: derived.attrApt.AGL,
    attr: 'AGL',
  });
  out.push({
    id: 'apt:AWR',
    label: `Unskilled AWR Aptitude (${derived.attrApt.AWR})`,
    level: derived.attrApt.AWR,
    attr: 'AWR',
  });
  return out;
}

/**
 * Compute Total DV Damage for a drawn weapon / combat item in the Stats box.
 * - If item.dvFormula is configured, evaluates the user's custom formula (including Dual DV display!).
 * - Strips leading "DV" / "CORPS DV" prefixes (e.g. Core Book "DV +3/+2", "DV +2") and adds melee bonuses
 *   onto the character's actual Punch DV (derived.punchDamage), displaying e.g. "4/3DV" or "3DV".
 * - For fixed-DV weapons (firearms, energy, explosives), displays their total DV directly.
 */
export function computeItemTotalDv(
  item: CharEquipmentItem,
  derived: CharDerived
): {
  totalText: string;
  formulaText: string;
  defaultFormula: AttackFormulaConfig;
  isCustomFormula: boolean;
} {
  // CORPS Basic p. 45: Armed melee weapons add their +DV bonus to pure STR Aptitude (round(STR/4)),
  // NOT Punch DV with Martial Arts (users can still switch baseMode to 'punch' in a custom dvFormula).
  const meleeBase = Math.max(0, Number(derived.meleeBaseDamage ?? Math.round((derived.effectiveAttrs?.STR || 4) / 4)) || 0);
  const punchBase = Math.max(0, Number(derived.punchDamage) || 0);
  const raw = (item.dvSummary || '').trim();
  const cleaned = raw.replace(/^(?:CORPS\s+)?DV\s*[:=]?\s*/i, '').trim();

  // Detect melee / thrown STR-based bonus notation:
  // "+2", "+3/+2", "+0/+0", "STR/4 +2", "STR/4 +1/+1", "STR/4(n)", "STR/4(n)+2", "STR+3 L", "STR Apt +2", "Punch+3/+2"
  const meleeDualMatch = cleaned.match(
    /^(?:(?:STR(?:\s*\/\s*4(?:\s*\(n\))?|\s*Apt)?|Punch|P)\s*)?([+-]\s*\d+(?:\.\d+)?)\s*\/\s*(?:(?:STR(?:\s*\/\s*4(?:\s*\(n\))?|\s*Apt)?|Punch|P)\s*)?([+-]\s*\d+(?:\.\d+)?)(?:\s*(?:DV|L|NL))?$/i
  );
  const meleeSingleMatch = !meleeDualMatch
    ? cleaned.match(
        /^(?:(?:STR(?:\s*\/\s*4(?:\s*\(n\))?|\s*Apt)?|Punch|P)\s*)?([+-]\s*\d+(?:\.\d+)?)(?:\s*(?:DV|L|NL))?$/i
      )
    : null;
  const meleeBareMatch =
    !meleeDualMatch && !meleeSingleMatch
      ? cleaned.match(/^(?:STR(?:\s*\/\s*4(?:\s*\(n\))?|\s*Apt)?|Punch)(?:\s*(?:DV|L|NL))?$/i)
      : null;
  const fixedDualMatch =
    !meleeDualMatch && !meleeSingleMatch && !meleeBareMatch
      ? cleaned.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)(?:\s*DV)?$/i)
      : null;

  let defaultFormula: AttackFormulaConfig;
  let computedTotalText: string;
  let computedFormulaText: string;

  if (meleeDualMatch) {
    const b1 = Number(meleeDualMatch[1].replace(/\s+/g, '')) || 0;
    const b2 = Number(meleeDualMatch[2].replace(/\s+/g, '')) || 0;
    const t1 = Math.max(0, meleeBase + b1);
    const t2 = Math.max(0, meleeBase + b2);
    computedTotalText = `${t1}/${t2}DV`;
    computedFormulaText = `STR Apt(${meleeBase}) + Weapon (${b1 >= 0 ? `+${b1}` : b1}/${b2 >= 0 ? `+${b2}` : b2}) = ${computedTotalText}`;
    defaultFormula = {
      label: item.attackDisplayName || item.name,
      baseMode: 'attr',
      attr: 'STR',
      flatBase: 0,
      preAdd: 0,
      op: 'divide',
      factor: 4,
      roundMode: 'nearest',
      postAdd: b1,
      dualEnabled: true,
      secondaryPostAdd: b2,
      dualDisplayStyle: 'total',
      unit: 'DV',
    };
  } else if (meleeSingleMatch || meleeBareMatch) {
    const b1 = meleeSingleMatch ? Number(meleeSingleMatch[1].replace(/\s+/g, '')) || 0 : 0;
    const t1 = Math.max(0, meleeBase + b1);
    computedTotalText = `${t1}DV`;
    computedFormulaText =
      b1 === 0
        ? `STR Apt(${meleeBase}) = ${t1}DV`
        : `STR Apt(${meleeBase}) + Weapon (${b1 >= 0 ? `+${b1}` : b1}) = ${t1}DV`;
    defaultFormula = {
      label: item.attackDisplayName || item.name,
      baseMode: 'attr',
      attr: 'STR',
      flatBase: 0,
      preAdd: 0,
      op: 'divide',
      factor: 4,
      roundMode: 'nearest',
      postAdd: b1,
      dualEnabled: false,
      secondaryPostAdd: b1,
      dualDisplayStyle: 'total',
      unit: 'DV',
    };
  } else if (fixedDualMatch) {
    const n1 = Number(fixedDualMatch[1]) || 0;
    const n2 = Number(fixedDualMatch[2]) || 0;
    computedTotalText = `${n1}/${n2}DV`;
    computedFormulaText = `Weapon Dual DV: ${computedTotalText}`;
    defaultFormula = {
      label: item.attackDisplayName || item.name,
      baseMode: 'flat',
      attr: 'STR',
      flatBase: 0,
      preAdd: 0,
      op: 'none',
      factor: 1,
      roundMode: 'nearest',
      postAdd: n1,
      dualEnabled: true,
      secondaryPostAdd: n2,
      dualDisplayStyle: 'total',
      unit: 'DV',
    };
  } else {
    const baseNum = parseBaseDvFromSummary(raw);
    const formatted = formatWeaponDvStat(raw);
    computedTotalText = formatted || (baseNum > 0 ? `${baseNum}DV` : '');
    computedFormulaText = raw ? `Weapon base: ${raw}` : 'Flat 0 DV';
    defaultFormula = {
      label: item.attackDisplayName || item.name,
      baseMode: 'flat',
      attr: 'STR',
      flatBase: baseNum,
      preAdd: 0,
      op: 'none',
      factor: 1,
      roundMode: 'nearest',
      postAdd: 0,
      dualEnabled: false,
      secondaryPostAdd: 0,
      dualDisplayStyle: 'total',
      unit: 'DV',
    };
  }

  if (item.dvFormula) {
    const ev = evalAttackFormula(item.dvFormula, derived.effectiveAttrs, 0, punchBase);
    return {
      totalText: ev.displayText,
      formulaText: ev.formulaText,
      defaultFormula,
      isCustomFormula: true,
    };
  }

  return {
    totalText: computedTotalText,
    formulaText: computedFormulaText,
    defaultFormula,
    isCustomFormula: false,
  };
}

/**
 * CORPS 2nd Edition Physical Measures (pp. 5, 41, 83, 92–93)
 * Strictly derived from:
 * - strApt = floor((STR + 2) / 4)   (CORPS round-half-up: STR 9 -> 2)
 * - fullLoad = STR * STR            (Normal Full Carrying Capacity, +2 enc.)
 * - maxCap = 5 * (STR * STR)        (Maximum Carrying Capacity, +10 enc.)
 */
export function calcPhysicalLimits(ch: CorpsCharacter, derived: CharDerived) {
  const str = Math.max(1, Math.round(Number(derived.effectiveAttrs?.STR ?? ch.attrs.STR) || 4));
  const hlt = Math.max(1, Math.round(Number(derived.effectiveAttrs?.HLT ?? ch.attrs.HLT) || 4));
  const strApt = Math.floor((str + 2) / 4);
  const hltApt = Math.floor((hlt + 2) / 4);

  const lamePenalty = (ch.advDisads || [])
    .filter((a) => /lame/i.test(a.name))
    .reduce((s, a) => s + Math.max(1, Math.round(Math.abs(a.ap) / 2)), 0);
  // CORPS v1.0 p. 5: Full encumbrance penalty subtracts directly from maximum move (9 m/s base);
  // nothing can be moved past the +10 level (5x STR^2).
  const isOverMaxLift = derived.encumbrancePenalty < -10;
  const encSpeedDrop = Math.abs(derived.encumbrancePenalty);
  const sizeMoveMod = derived.sizeMoveMod ?? calcSizeEffects(derived.sizeLevel ?? ch.sizeLevel ?? 0).moveMod;
  const customMoveBonus = r(Number(ch.moveBonus) || 0, 2);
  const traitMoveBonus = r(Number(derived.traitMods?.movement?.total ?? 0), 2);

  // Leg & Full-Body injury penalties to Movement Speed:
  // Average of both legs' impairment rounded down: floor((lLegImp + rLegImp) / 2),
  // plus full-body impairment applied in full.
  const findLocImp = (k: HitLocKey): number => {
    const row = derived.hitLocRows?.find((hr) => hr.key === k);
    if (row) return Math.max(0, row.imp);
    const cell = ch.hitLocs?.[k];
    return Math.min(
      10,
      Math.max(0, Math.round(Number(cell?.nl) || 0)) + Math.max(0, Math.round(Number(cell?.lt) || 0))
    );
  };
  const autoDamageDisabled = Boolean(ch.disableAutoDamageEffects);
  const lLegImp = findLocImp('lLeg');
  const rLegImp = findLocImp('rLeg');
  const legInjuryMovePenalty = autoDamageDisabled ? 0 : Math.floor((lLegImp + rLegImp) / 2);
  const wholeBodyMovePenalty = autoDamageDisabled ? 0 : findLocImp('wholeBody');
  const injuryMovePenalty = legInjuryMovePenalty + wholeBodyMovePenalty;

  // Max movement (base 9 m/s adjusted for Size, custom bonus, trait/power Movement Speed mods,
  // Exertion, full Encumbrance penalty, Lame, Leg average impairment, and Full-Body impairment)
  const rawMaxRunMs = r(
    9 +
      sizeMoveMod +
      customMoveBonus +
      traitMoveBonus -
      derived.exertionPenalty -
      encSpeedDrop -
      lamePenalty -
      injuryMovePenalty,
    2
  );
  const maxRunMs = isOverMaxLift ? 0 : Math.max(0, rawMaxRunMs);
  const jogMs = maxRunMs <= 0 ? 0 : r(maxRunMs * 0.5, 1);
  const walkMs = maxRunMs <= 0 ? 0 : r(maxRunMs * 0.25, 2);

  // CORPS Carrying & Lift/Push Capacities (pp. 5, 83, 92–93)
  // Support granular Lifting STR, Arm-Only Lifting STR, and Leg-Only Lifting STR attachments
  const liftStr = Math.max(1, Math.round(str + (derived.traitMods?.STR_lift?.total ?? 0)));
  const armLiftStr = Math.max(1, Math.round(liftStr + (derived.traitMods?.STR_lift_arms?.total ?? 0)));
  const legLiftStr = Math.max(1, Math.round(liftStr + (derived.traitMods?.STR_lift_legs?.total ?? 0)));

  const fullLoadKg = liftStr * liftStr;
  const unencumberedKg = Math.round(fullLoadKg * 0.25);
  const maxCapKg = 5 * fullLoadKg;
  const armMaxCapKg = 5 * armLiftStr * armLiftStr;
  const legMaxCapKg = 5 * legLiftStr * legLiftStr;

  // Hold / Pull / Deadlift: 2-Arm = armMaxCap, 1-Arm = armMaxCap / 2
  const holdPullDeadlift2ArmKg = r(armMaxCapKg, 2);
  const holdPullDeadlift1ArmKg = r(armMaxCapKg / 2, 2);
  // Arm Push / Press: 2-Arm = armMaxCap / 2, 1-Arm = armMaxCap / 4
  const armPushPress2ArmKg = r(armMaxCapKg / 2, 2);
  const armPushPress1ArmKg = r(armMaxCapKg / 4, 2);
  // Leg Push, Braced: 2-Leg = legMaxCap * 4, 1-Leg = legMaxCap * 2
  const legPush2LegKg = r(legMaxCapKg * 4, 2);
  const legPush1LegKg = r(legMaxCapKg * 2, 2);

  // CORPS Jumping (p. 92):
  // - Standing horizontal = 2 × (effective Jump STR / 4) = effective Jump STR / 2 m
  //   ("twice their STR Aptitude in meters, which may keep fractions if necessary")
  // - Running jump adds 1m per 2m/s of movement (+ maxRunMs / 2)
  // - Jumping up subtracts 4m horizontally per 1m vertical (Vert = Horiz / 4)
  // - Overweight (already included in encumbrancePenalty) & encumbrance penalize effective STR;
  //   underweight adds +1 effective STR per 10% below normal body weight (pp. 22, 92).
  // - Also includes STR_legs ("Legs / Kicks & Jumping"), exertion, lame, and leg/body injuries.
  const jumpLegBonus = r(Number(derived.traitMods?.STR_legs?.total ?? 0), 2);
  const underweightJumpBonus =
    !ch.weightDetachedFromStr && (derived.weightPctVsAvg ?? 0) < 0
      ? Math.floor(Math.abs(derived.weightPctVsAvg) / 10)
      : 0;
  const rawJumpStr =
    str +
    jumpLegBonus +
    underweightJumpBonus -
    encSpeedDrop -
    derived.exertionPenalty -
    lamePenalty -
    injuryMovePenalty;
  const jumpStr = isOverMaxLift ? 0 : Math.max(0, r(rawJumpStr, 2));
  const jumpStrApt = r(jumpStr / 4, 2);
  const standingHorizJumpM = r(jumpStr / 2, 2);
  const runningHorizJumpM = isOverMaxLift ? 0 : r(standingHorizJumpM + maxRunMs / 2, 2);
  const standingVertJumpM = r(standingHorizJumpM / 4, 2);
  const runningVertJumpM = r(runningHorizJumpM / 4, 2);

  // CORPS Throwing (p. 92): min(100, (armLiftStr^2) / (2 * mass_kg))
  const maxThrow1KgM = r(Math.min(100, (armLiftStr * armLiftStr) / 2), 1);
  const maxThrow5KgM = r(Math.min(100, (armLiftStr * armLiftStr) / 10), 1);

  // CORPS Swimming Task Readout (p. 41, 93): 1 m/s = Diff 3 vs Swimming (HLT)
  let swimSkillLevel = hltApt;
  let swimSkillSource = `HLT Apt (${hltApt})`;
  for (const sk of derived.skillsComputed || []) {
    if (/swim/i.test(sk.name)) {
      const skEff = sk.effectiveLevel ?? sk.level;
      if (skEff > swimSkillLevel) {
        swimSkillLevel = skEff;
        swimSkillSource = `${sk.name} (${skEff})`;
      }
    }
    for (const sec of sk.secondaryComputed || []) {
      if (/swim/i.test(sec.name) && sec.totalLevel > swimSkillLevel) {
        swimSkillLevel = sec.totalLevel;
        swimSkillSource = `${sec.name} (${sec.totalLevel})`;
      }
      for (const ter of sec.tertiaryComputed || []) {
        if (/swim/i.test(ter.name) && ter.totalLevel > swimSkillLevel) {
          swimSkillLevel = ter.totalLevel;
          swimSkillSource = `${ter.name} (${ter.totalLevel})`;
        }
      }
    }
  }
  const swimCheck = corpsRollTarget(swimSkillLevel, 3);
  const swimAutoSuccess = swimCheck.diffDelta >= 0;
  const swimStatusLabel = swimAutoSuccess
    ? 'Auto-Success'
    : swimCheck.target !== null && swimCheck.target > 0
      ? `Roll ≤${swimCheck.target}/10`
      : 'Impossible';
  const exertionPool = derived.exertionMax;

  // CORPS pp. 93–94: Daily food & water add-ons scale strictly from actual HLT lost (exertionHltLost + bleedHltLost)
  const actualHltLost = Math.max(0, (derived.exertionHltLost ?? 0) + (derived.bleedHltLost ?? 0));
  const dailyFoodKg = r(1 + Math.floor(actualHltLost / 4) * 0.5, 2);
  const dailyWaterL = r(2 + Math.floor(actualHltLost / 2), 1);

  const sleepHours = Math.max(1, 12 - hlt);
  return {
    strApt,
    hltApt,
    maxRunMs,
    maxRunKph: r(maxRunMs * 3.6, 1),
    jogMs,
    walkMs,
    sizeMoveMod,
    customMoveBonus,
    traitMoveBonus,
    lLegImp,
    rLegImp,
    legInjuryMovePenalty,
    wholeBodyMovePenalty,
    injuryMovePenalty,
    encSpeedDrop,
    lamePenalty,
    fullLoadKg,
    unencumberedKg,
    maxCapKg,
    holdPullDeadlift2ArmKg,
    holdPullDeadlift1ArmKg,
    armPushPress2ArmKg,
    armPushPress1ArmKg,
    legPush2LegKg,
    legPush1LegKg,
    jumpStr,
    jumpStrApt,
    jumpLegBonus,
    underweightJumpBonus,
    standingHorizJumpM,
    runningHorizJumpM,
    standingVertJumpM,
    runningVertJumpM,
    maxThrow1KgM,
    maxThrow5KgM,
    swimSkillLevel,
    swimSkillSource,
    swimAutoSuccess,
    swimStatusLabel,
    exertionPool,
    dailyFoodKg,
    dailyWaterL,
    sleepHours,
  };
}

/** CORPS Core pp. 46–50 & Rules Expansion pp. 9, 12–14 Incoming Hit / Wound Calculator */
export type IncomingHitCalledShot =
  | 'none'
  | 'face'
  | 'jaw'
  | 'skull'
  | 'throat'
  | 'eye'
  | 'ear'
  | 'ribs'
  | 'collar'
  | 'spine'
  | 'heart'
  | 'groin'
  | 'shoulder'
  | 'upperArm'
  | 'elbow'
  | 'lowerArm'
  | 'hand'
  | 'fingers'
  | 'hip'
  | 'thigh'
  | 'knee'
  | 'shin'
  | 'foot'
  | 'toes';

export function calcIncomingHit(inp: {
  incomingDv: number;
  attackType: 'normal' | 'melee_thrust' | 'hollow_point' | 'ap' | 'energy' | 'non_lethal' | 'combination';
  locationKey: HitLocKey;
  calledShot: IncomingHitCalledShot;
  soak: number;
  bt: number;
  hlt: number;
  wil: number;
  wilApt: number;
  str?: number;
  fabricArmor?: boolean;
  hardenedArmor?: boolean;
  toughnessMult: number; // 1.0 normal, 0.9 Tough-1, 1.1 Frail-1
  hasPainTolerance: boolean;
}) {
  const rawDv = Math.max(0, Math.round(Number(inp.incomingDv) || 0));
  const wil = Math.max(1, Math.round(Number(inp.wil) || 4));
  const wilApt = Math.max(0, Math.round(Number(inp.wilApt) || 1));
  const str = Math.max(1, Math.round(Number(inp.str) || 5));
  const toughMult = Math.max(0.1, Number(inp.toughnessMult) || 1);
  const baseSoak = Math.max(0, Number(inp.soak) || 0);
  const baseBt = Math.max(0, Number(inp.bt) || 0);

  // Armor interaction by attack type (CORPS Core pp. 46–47, 129):
  // - Eye called shot bypasses unsealed armor (0/0)
  // - Energy attack (laser, non-impact): armor gets full sum (Soak + BT) as pure Soak, 0 BT
  // - Hollow-Point: BOTH Soak & BT ×1.5 rounded up (Math.ceil)
  // - Armor-Piercing (or Melee Thrust vs fabric armor): BOTH Soak & BT halved rounded down unless Hardened (H)
  let effSoak = baseSoak;
  let effBt = baseBt;
  if (inp.calledShot === 'eye') {
    effSoak = 0;
    effBt = 0;
  } else if (inp.attackType === 'energy') {
    effSoak = baseSoak + baseBt;
    effBt = 0;
  } else if (inp.attackType === 'hollow_point') {
    effSoak = Math.ceil(baseSoak * 1.5);
    effBt = Math.ceil(baseBt * 1.5);
  } else if (
    !inp.hardenedArmor &&
    (inp.attackType === 'ap' || (inp.attackType === 'melee_thrust' && inp.fabricArmor))
  ) {
    effSoak = Math.floor(baseSoak / 2);
    effBt = Math.floor(baseBt / 2);
  }

  const afterSoak = Math.max(0, rawDv - effSoak);
  const scaledPen = Math.max(0, Math.round(Number((afterSoak * toughMult).toFixed(6))));

  let lethal = 0;
  let nonLethal = 0;

  if (inp.attackType === 'non_lethal') {
    // CORPS p. 46: Blunt trauma value has no effect vs. non-lethal attacks
    nonLethal = scaledPen;
  } else if (inp.attackType === 'combination') {
    // CORPS pp. 45–46: Blunt trauma has no effect vs. combination; split half each, fractions toward NL
    lethal = Math.floor(scaledPen / 2);
    nonLethal = Math.ceil(scaledPen / 2);
  } else {
    // Lethal penetration vs Blunt Trauma conversion (Core p. 46)
    const btConverted = Math.min(scaledPen, effBt);
    lethal = Math.max(0, scaledPen - btConverted);
    nonLethal = btConverted;
  }

  const isLimb =
    inp.locationKey === 'lArm' ||
    inp.locationKey === 'rArm' ||
    inp.locationKey === 'lLeg' ||
    inp.locationKey === 'rLeg';

  // Location Impairment & Ev. Fatal modifiers (Core p. 47)
  // Throat is a Head sub-location (+1 EF, Blowthrough 4, Frontal Broken Bone = crushed trachea, Rear = paralysis)
  const locImpMod = inp.locationKey === 'head' ? -1 : isLimb ? 1 : 0;
  const locEvFatalMod = inp.locationKey === 'head' || inp.calledShot === 'throat' ? 1 : isLimb ? -1 : 0;
  const maxLocImp = inp.locationKey === 'head' ? 10 : 5;

  // Attack type Impairment & Ev. Fatal modifiers (Core p. 47)
  const atkImpMod =
    inp.attackType === 'hollow_point'
      ? 1
      : inp.attackType === 'ap'
        ? -2
        : inp.attackType === 'melee_thrust'
          ? -1
          : 0;
  const atkEvFatalMod =
    inp.attackType === 'hollow_point' ? 1 : inp.attackType === 'ap' ? -1 : 0;

  // Lethal Impairment (Core pp. 47–48):
  // Minimum +1 impairment on any lethal hit doing >= 1 damage (or >= 0 penetrating on arms/legs).
  let lethalImp = 0;
  let rawLethalImpUnclamped = 0;
  if (lethal >= 1) {
    rawLethalImpUnclamped = lethal + locImpMod + atkImpMod;
    lethalImp = Math.min(maxLocImp, Math.max(1, rawLethalImpUnclamped));
  } else if (
    isLimb &&
    inp.attackType !== 'non_lethal' &&
    nonLethal === 0 &&
    (rawDv > effSoak || (rawDv === 0 && effSoak === 0))
  ) {
    // CORPS Basic p. 46: If rawDv <= effSoak, armor stops the attack completely (no effect).
    // Only a penetrating hit reduced to 0 by Toughness or an unarmored 0-DV limb graze inflicts +1 Imp.
    rawLethalImpUnclamped = Math.max(1, 0 + locImpMod + atkImpMod);
    lethalImp = Math.min(maxLocImp, rawLethalImpUnclamped);
  }

  // Non-Lethal Damage & Pain Tolerance (Core pp. 23, 27, 47):
  // Pain Tolerance removes up to WIL Aptitude DV from Non-Lethal damage after Soak, Toughness, and B.T.
  const painIgnore = inp.hasPainTolerance ? wilApt : 0;
  const painIgnored = Math.min(nonLethal, painIgnore);
  const effNonLethal = Math.max(0, nonLethal - painIgnored);
  const nlLastingImp = effNonLethal > 0 ? Math.min(maxLocImp, Math.ceil(effNonLethal / 10)) : 0;

  // CORPS Basic p. 47 & Sample Combat p. 68:
  // Turn impairment / shock applies hit location modifier (Head −1, Limbs +1, Torso/Abd/WB 0)
  // ONCE per hit and is capped at maxLocImp (10 Head, 5 elsewhere).
  const totalImp = Math.min(maxLocImp, lethalImp + nlLastingImp);
  let nlTurnImp = 0;
  let turnImpairment = totalImp;
  if (lethal > 0 && effNonLethal > 0) {
    const rawCombinedTurn = Math.max(1, lethal + effNonLethal + locImpMod + atkImpMod);
    turnImpairment = Math.min(maxLocImp, Math.max(totalImp, rawCombinedTurn));
    nlTurnImp = Math.max(0, turnImpairment - lethalImp);
  } else if (effNonLethal > 0) {
    nlTurnImp = Math.max(0, Math.min(maxLocImp, effNonLethal + locImpMod));
    turnImpairment = Math.min(maxLocImp, Math.max(totalImp, nlTurnImp));
  }

  // Blowthrough & Blowoff (CORPS Rules Expansion p. 9 + Basic p. 48):
  const subLocBlowthroughMap: Partial<Record<IncomingHitCalledShot, number>> = {
    face: 8,
    jaw: 6,
    skull: 10,
    throat: 4,
    eye: 2,
    ear: 2,
    ribs: 4,
    collar: 3,
    spine: 5,
    heart: 5,
    groin: 3,
    shoulder: 5,
    upperArm: 4,
    elbow: 3,
    lowerArm: 4,
    hand: 3,
    fingers: 2,
    hip: 5,
    thigh: 4,
    knee: 3,
    shin: 5,
    foot: 4,
    toes: 3,
  };
  const blowthroughThreshold =
    subLocBlowthroughMap[inp.calledShot] ?? (inp.locationKey === 'head' ? 10 : 5);
  // CORPS Basic p. 48:
  // - Blowthrough: "Any damage in excess of armor plus the maximum damage a location can take is assumed
  //   to go through the character and continue on its normal path." (NOT an instant autokill!)
  // - Blowoff: "hit by a beam or projectile for > 10 × STR in a single hit -> location no longer attached;
  //   this DOES count as an autokill for torso or head hits" (Expansion p. 9 exempts Ear, Eye, Jaw/Mouth).
  const blowthroughExcessDv =
    inp.attackType !== 'non_lethal' ? Math.max(0, scaledPen - blowthroughThreshold) : 0;
  const blowthrough = blowthroughExcessDv > 0;
  const blowoff = inp.attackType !== 'non_lethal' && rawDv > 10 * str;

  const nonAutokillHeadSubLoc =
    inp.calledShot === 'eye' || inp.calledShot === 'ear' || inp.calledShot === 'jaw';
  const autoKillFromBlowthrough =
    blowoff &&
    ((inp.locationKey === 'head' && !nonAutokillHeadSubLoc) || inp.locationKey === 'torso');
  const autoEfFromBlowthrough = blowoff && !autoKillFromBlowthrough;

  // Eventually Fatal target (Core pp. 47, 49) — kept uncapped so high lethal damage scales Autokill to 100% and sets First Aid Diff.
  // Blowoff automatically guarantees Eventually Fatal; normal Blowthrough uses standard Core p. 49 EF & Autokill rolls.
  const baseEvFatalTarget =
    lethal <= 0 ? 0 : Math.max(0, lethal + locEvFatalMod + atkEvFatalMod);
  const evFatalTarget = blowoff ? Math.max(10, baseEvFatalTarget) : baseEvFatalTarget;

  // Autokill thresholds (Core p. 49) from uncapped evFatalTarget:
  // Head = EF - 3 (12+ dmg = 100%), Chest/Torso = EF - 5 (15+ dmg = 100%), Abdomen/Whole Body = EF - 7 (17+ dmg = 100%), Limbs = 0
  const baseAutokillTarget =
    baseEvFatalTarget <= 0
      ? 0
      : inp.locationKey === 'head' || inp.calledShot === 'throat'
        ? Math.max(0, baseEvFatalTarget - 3)
        : inp.locationKey === 'torso'
          ? Math.max(0, baseEvFatalTarget - 5)
          : inp.locationKey === 'abdomen' || inp.locationKey === 'wholeBody'
            ? Math.max(0, baseEvFatalTarget - 7)
            : 0;
  const autokillTarget = autoKillFromBlowthrough ? Math.max(10, baseAutokillTarget) : baseAutokillTarget;

  // Knockout / Stun Difficulty (Core pp. 46, 50 & Exp p. 14):
  // 2 * evFatalEquivalent of the LARGEST of effective NL (after Pain Tolerance) or Lethal taken (Groin uses Head's +1 mod);
  // capped at 8 (limbs), 10 (torso/abdomen/wholeBody), 12 (head or groin).
  const largestDmg = Math.max(lethal, effNonLethal);
  const koHeadOrGroin =
    inp.locationKey === 'head' ||
    inp.calledShot === 'groin' ||
    inp.calledShot === 'throat' ||
    inp.calledShot === 'eye';
  const koLocMod = koHeadOrGroin ? 1 : isLimb ? -1 : 0;
  const koAtkMod = lethal >= effNonLethal && lethal > 0 ? atkEvFatalMod : 0;
  const evFatalEquivalent = largestDmg > 0 ? Math.max(0, largestDmg + koLocMod + koAtkMod) : 0;
  const koCap = koHeadOrGroin ? 12 : isLimb ? 8 : 10;
  const koDiff = evFatalEquivalent > 0 ? Math.min(koCap, 2 * evFatalEquivalent) : 0;
  const koRoll = koDiff > 0 ? corpsRollTarget(wil, koDiff) : null;

  const brokenBone =
    rawLethalImpUnclamped > maxLocImp ||
    (blowoff && (isLimb || inp.locationKey === 'torso' || inp.calledShot === 'throat' || inp.calledShot === 'eye'));
  const spineParalysisCheck = inp.calledShot === 'spine' && (brokenBone || lethal >= 3);

  return {
    effSoak,
    effBt,
    lethal,
    nonLethal: effNonLethal,
    rawNonLethal: nonLethal,
    lethalImp,
    nlLastingImp,
    nlTurnImp,
    painIgnored,
    impairment: totalImp,
    turnImpairment,
    koDiff,
    koRoll,
    evFatalTarget,
    autokillTarget,
    blowthroughThreshold,
    blowthroughExcessDv,
    blowthrough,
    blowoff,
    autoEfFromBlowthrough,
    autoKillFromBlowthrough,
    brokenBone,
    spineParalysisCheck,
  };
}

// ── CORPS 1D10 TASK RESOLUTION HELPER ─────────────────────────────────────────

export function corpsRollTarget(skill: number, difficulty: number): {
  label: string;
  target: number | null;
  diffDelta: number;
  oddsPct: number;
} {
  const s = Math.round(Number(skill) || 0);
  const d = Math.max(0, Math.round(Number(difficulty) || 0));
  const delta = d - s;
  if (delta <= 0) {
    return { label: 'Auto (No Roll)', target: 10, diffDelta: delta, oddsPct: 100 };
  }
  if (delta <= 5) {
    const target = 11 - 2 * delta;
    return { label: `${target} or less on 1d10`, target, diffDelta: delta, oddsPct: target * 10 };
  }
  // Long Shot (CORPS p. 34): roll a 1, then roll 11 - 2*(delta - 5) or less
  const secondDelta = delta - 5;
  if (secondDelta <= 5) {
    const secondTarget = 11 - 2 * secondDelta;
    return {
      label: `Long Shot (1, then ${secondTarget}-)`,
      target: 1,
      diffDelta: delta,
      oddsPct: r(secondTarget, 1),
    };
  }
  return { label: 'Impossible (Diff − Skill > 10)', target: 0, diffDelta: delta, oddsPct: 0 };
}

// ── 1. RANGED DISTANCE & VELOCITY (CORPS 2ND ED pp. 61–65) ────────────────────

export function calcRangedShot(inp: {
  distanceM: number;
  weaponRm: number;
  baseDv: number;
  targetSizeMod: number; // +1 harder to hit (small), -1 easier to hit (large)
  targetSpeedMs: number;
  shooterSpeedMs: number;
  aimSec: number;
  braced: boolean;
  lightPen: number;
  coverPen: number;
  calledShotPen?: number;
  underwater?: boolean;
  outOfCombat?: boolean;
  targetDodgeAglApt?: number;
  scopePower?: number;
  laserSight?: boolean;
  offHand?: boolean;
  oneHandedLongarm?: boolean;
  skillLevel: number;
}) {
  const dist = Math.max(0, Number(inp.distanceM) || 0);
  const rm = Math.round(Number(inp.weaponRm) || 0);
  const baseBracedRm = rm + (inp.braced ? 1 : 0);
  const aimSecBase = Math.max(0, Number(inp.aimSec) || 0);
  // CORPS Basic p. 65: "Hipfiring counts as firing one-handed in most cases (laser sights negate hipfiring, but will no longer give a bonus)."
  const laserNegatesHipfire = Boolean(inp.laserSight && inp.oneHandedLongarm);
  const effectiveAimSec = aimSecBase + (inp.laserSight && !laserNegatesHipfire ? 1 : 0);
  // CORPS Basic p. 65: Telescopic sight (2× or higher) adds +min(scopePower, baseBracedRm) to RM on set/braced shots (requires firearms task Diff = scopePower).
  // 0 or 1 means no telescopic magnification (1× naked eye / iron sights).
  const rawScopePower = Math.max(0, Math.round(Number(inp.scopePower) || 0));
  const scopePower = rawScopePower >= 2 ? rawScopePower : 0;
  const scopeRmBonus =
    scopePower >= 2 && (effectiveAimSec >= 1 || inp.braced)
      ? Math.min(scopePower, Math.max(0, baseBracedRm))
      : 0;
  const effectiveRm = baseBracedRm + scopeRmBonus;
  const baseDv = Math.max(0, Math.round(Number(inp.baseDv) || 0));

  // CORPS p. 61 & p. 65: Base Range Diff = ceil(sqrt(dist)) + 2; RM reduces Range Diff down to minimum 0 (NOT 2!)
  const rangeBand = dist <= 0 ? 0 : Math.ceil(Math.sqrt(dist));
  const baseRangeDiff = rangeBand + 2;
  const effMaxBand = Math.max(1, effectiveRm + 8);
  const effMaxM = effMaxBand * effMaxBand;
  const beyondEff = rangeBand > effMaxBand;
  const extraBeyond = beyondEff ? rangeBand - effMaxBand : 0;

  const netRangeDiff = Math.max(0, baseRangeDiff - effectiveRm) + extraBeyond;

  // CORPS p. 62: Firer Move = +ceil(sqrt(v)), Target Move = +ceil(ceil(sqrt(v)) / 2)
  // CORPS p. 65 (Moving and Range Mod): If baseRangeDiff <= weapon RM AND target is moving,
  // ALL movement penalties (both firer movement and target movement) increase by +1 / +2 / +3.
  const firerV = Math.max(0, Number(inp.shooterSpeedMs) || 0);
  const targetV = Math.max(0, Number(inp.targetSpeedMs) || 0);
  const rawFirerMoveDiff = firerV <= 0 ? 0 : Math.ceil(Math.sqrt(firerV));
  const rawTargetMoveDiff = targetV <= 0 ? 0 : Math.ceil(Math.ceil(Math.sqrt(targetV)) / 2);
  let closeRmMovePen = 0;
  if (targetV > 0 && rm > 0 && baseRangeDiff <= rm) {
    if (baseRangeDiff <= Math.floor(rm / 4)) closeRmMovePen = 3;
    else if (baseRangeDiff <= Math.floor(rm / 2)) closeRmMovePen = 2;
    else closeRmMovePen = 1;
  }
  const firerMoveDiff = rawFirerMoveDiff + (firerV > 0 ? closeRmMovePen : 0);
  const targetMoveDiff = rawTargetMoveDiff + closeRmMovePen;

  // CORPS p. 65: Setting = -min(max(1, effectiveRm), ceil(sqrt(effectiveAimSec))), minimum -1 for 1 sec set regardless of weapon RM
  const maxAimCap = Math.max(1, effectiveRm);
  const aimBonus = effectiveAimSec <= 0 ? 0 : Math.min(maxAimCap, Math.ceil(Math.sqrt(effectiveAimSec)));

  const lightPen = Math.max(0, Math.round(Number(inp.lightPen) || 0));
  const coverPen = Math.max(0, Math.round(Number(inp.coverPen) || 0));
  const calledShotPen = Math.max(0, Math.round(Number(inp.calledShotPen) || 0));
  const sizeDiff = Math.round(Number(inp.targetSizeMod) || 0);
  const oocBonus = inp.outOfCombat ? -2 : 0;
  const dodgePen = Math.max(0, Math.round(Number(inp.targetDodgeAglApt) || 0));
  const offHandPen = inp.offHand ? 2 : 0;
  const oneHandedPen = inp.oneHandedLongarm && !laserNegatesHipfire ? 3 : 0;

  // CORPS Basic p. 62: Minimum Called Shot Size at Range
  // Min size increases by 1 every (max(1, effectiveRm) + 1) range bands past 0m
  const calledShotStep = Math.max(1, effectiveRm) + 1;
  const maxCalledShotPenAtRange = Math.max(0, 4 - Math.floor(rangeBand / calledShotStep));
  const calledShotTooSmallWarning =
    calledShotPen > maxCalledShotPenAtRange
      ? `Weapon accuracy limit (Basic p. 62): at ${dist}m with RM ${effectiveRm}, max called shot is +${maxCalledShotPenAtRange} (every ${calledShotStep} bands reduces precision by 1).`
      : null;

  const totalDiff = Math.max(
    0,
    netRangeDiff +
      firerMoveDiff +
      targetMoveDiff +
      sizeDiff +
      lightPen +
      coverPen +
      calledShotPen +
      dodgePen +
      offHandPen +
      oneHandedPen +
      oocBonus -
      aimBonus
  );

  // CORPS p. 62: Most ranged weapons lose 1 DV per 6 range bands past 0m (1 DV per range band underwater)
  // CORPS p. 40: Graze (exact success) deals 1 DV (if armor penetrated); Margin-1 hit deals half remaining DV rounded up
  const dvDrop = inp.underwater ? rangeBand : Math.floor(rangeBand / 6);
  const dvAtRange = Math.max(0, baseDv - dvDrop);
  const grazeDv = dvAtRange > 0 ? 1 : 0;
  const marginOneDv = Math.ceil(dvAtRange / 2);

  const bandSpan = (band: number) => {
    if (band <= 0) return { minM: 0, maxM: 0, label: '0m' };
    const minM = (band - 1) * (band - 1) + 1;
    const maxM = band * band;
    return { minM, maxM, label: minM === maxM ? `${maxM}m` : `${minM}–${maxM}m` };
  };

  const nextDropBand = inp.underwater ? rangeBand + 1 : (dvDrop + 1) * 6;
  const nextDropSpan = bandSpan(nextDropBand);
  const zeroDvBand = inp.underwater ? baseDv : baseDv * 6;
  const zeroDvSpan = bandSpan(zeroDvBand);
  const roll = corpsRollTarget(inp.skillLevel, totalDiff);

  return {
    rangeBand,
    effectiveRm,
    scopeRmBonus,
    scopeTaskDiff: scopePower,
    laserInitMod: inp.laserSight ? -1 : 0,
    baseRangeDiff,
    netRangeDiff,
    effMaxBand,
    effMaxM,
    beyondEff,
    extraBeyond,
    firerMoveDiff,
    targetMoveDiff,
    closeRmMovePen,
    aimBonus,
    calledShotPen,
    maxCalledShotPenAtRange,
    calledShotTooSmallWarning,
    oocBonus,
    dodgePen,
    offHandPen,
    oneHandedPen,
    totalDiff,
    baseDv,
    dvDrop,
    dvAtRange,
    grazeDv,
    marginOneDv,
    nextDvDropMinM: nextDropSpan.minM,
    nextDvDropM: nextDropSpan.maxM,
    nextDvDropRange: nextDropSpan.label,
    zeroDvMinM: zeroDvSpan.minM,
    zeroDvM: zeroDvSpan.maxM,
    zeroDvRange: zeroDvSpan.label,
    roll,
  };
}

// ── 2. FALL DAMAGE & IMPACT (CORPS 2ND ED p. 93) ──────────────────────────────

export function calcFallImpact(inp: {
  heightM: number;
  gravityG: number;
  str: number;
  agl: number;
  controlled: boolean;
  acrobaticsLvl: number;
  armorSoak: number;
  impactAbsorbingArmor: boolean;
  surface: 'soft' | 'normal' | 'hard';
  inAtmosphere: boolean;
}) {
  const h = Math.max(0, Number(inp.heightM) || 0);
  const gVal = Math.max(0.05, Number(inp.gravityG) || 1);
  const gMs2 = gVal * 9.81;

  // Equivalent height at 1G (CORPS p. 93)
  const eqHeightM = h * gVal;
  const rawImpactMs = Math.sqrt(2 * gMs2 * h);
  const terminalCapMs = inp.inAtmosphere ? 54 * Math.sqrt(gVal) : Infinity;
  const impactMs = Math.min(rawImpactMs, terminalCapMs);
  const impactKph = impactMs * 3.6;
  const airTimeS = Math.sqrt((2 * h) / gMs2);

  // CORPS p. 93: Base DV = ceil(sqrt(eqHeightM)), capped at 10 terminal velocity in ~1G air
  const uncappedDv = eqHeightM <= 0 ? 0 : Math.ceil(Math.sqrt(eqHeightM));
  const baseDv = inp.inAtmosphere && gVal <= 1.25 ? Math.min(10, uncappedDv) : uncappedDv;

  const strApt = Math.round(Math.max(1, inp.str) / 4);
  const aglApt = Math.round(Math.max(1, inp.agl) / 4);
  // Controlled fall: subtract max(STR Apt, AGL Apt), adding Acrobatics before Aptitude if skilled
  const controlBase = Math.max(inp.str, inp.agl) + Math.max(0, inp.acrobaticsLvl);
  const controlReduction = inp.controlled ? Math.max(Math.max(strApt, aglApt), Math.round(controlBase / 4)) : 0;

  const surfaceDelta = inp.surface === 'soft' ? -2 : inp.surface === 'hard' ? 1 : 0;
  const finalDv = Math.max(0, baseDv - controlReduction + surfaceDelta);

  // CORPS p. 93: inflicts `finalDv` SEPARATE hits of `finalDv` Combination damage (odd pts lethal on hard surface)
  const armorStoppedPerHit = inp.impactAbsorbingArmor
    ? Math.max(0, Math.round(inp.armorSoak))
    : Math.min(Math.max(0, Math.round(inp.armorSoak)), strApt);
  const netDvPerHit = Math.max(0, finalDv - armorStoppedPerHit);
  const ltPerHit = inp.surface === 'hard' ? Math.ceil(netDvPerHit / 2) : Math.floor(netDvPerHit / 2);
  const nlPerHit = Math.max(0, netDvPerHit - ltPerHit);

  return {
    eqHeightM: r(eqHeightM, 1),
    impactMs: r(impactMs, 1),
    impactKph: r(impactKph, 1),
    airTimeS: r(airTimeS, 2),
    baseDv,
    controlReduction,
    finalDv,
    hitsCount: finalDv,
    armorStoppedPerHit,
    strAptCap: strApt,
    netDvPerHit,
    ltPerHit,
    nlPerHit,
    totalPotentialPts: finalDv * netDvPerHit,
    severity:
      finalDv === 0 || netDvPerHit === 0
        ? 'No Injury (Absorbed / Controlled)'
        : finalDv <= 2
          ? 'Minor Tumbling Bruises'
          : finalDv <= 4
            ? 'Moderate Multi-Location Trauma'
            : finalDv <= 7
              ? 'Severe — High Fracture / Knockdown Risk'
              : 'Extreme / Lethal Impact',
  };
}

// ── 3. FELT TEMPERATURE & HUNGER / THIRST / SLEEP (CORPS pp. 83, 93–94) ───────

export interface TempPreset {
  id: string;
  label: string;
  ambientC: number;
  medium: 'air' | 'water';
  windMs: number;
  wet: boolean;
  humid?: boolean;
  winterClothing: boolean;
  winterTl: number;
}

export const TEMP_PRESETS: TempPreset[] = [
  { id: 'room', label: 'Temperate Room (22°C)', ambientC: 22, medium: 'air', windMs: 0, wet: false, humid: false, winterClothing: false, winterTl: 11 },
  { id: 'desert', label: 'Hot Desert (42°C)', ambientC: 42, medium: 'air', windMs: 3, wet: false, humid: false, winterClothing: false, winterTl: 11 },
  { id: 'jungle', label: 'Humid Jungle (35°C Humid)', ambientC: 35, medium: 'air', windMs: 0, wet: false, humid: true, winterClothing: false, winterTl: 11 },
  { id: 'rain', label: 'Freezing Rain (2°C Wet + Wind)', ambientC: 2, medium: 'air', windMs: 5, wet: true, humid: false, winterClothing: false, winterTl: 11 },
  { id: 'arctic', label: 'Arctic Blizzard (-25°C)', ambientC: -25, medium: 'air', windMs: 5, wet: false, humid: false, winterClothing: true, winterTl: 11 },
  { id: 'ocean', label: 'Cold Ocean Water (10°C)', ambientC: 10, medium: 'water', windMs: 0, wet: true, humid: false, winterClothing: false, winterTl: 11 },
];

export function calcFeltTemperature(inp: {
  ambientC: number;
  medium: 'air' | 'water';
  windMs: number;
  wet: boolean;
  /** Very humid air (CORPS p. 83: adds +1 exertion in warm/hot air ≥16°C and halves thirst grace to 3h) */
  humid?: boolean;
  /** Blunt Trauma rating of non-winter armor (never double-counted with winter gear) */
  armorBt: number;
  armorCoverage: 'none' | 'torso' | 'partial' | 'full'; // ×0, ×1, ×2, ×3
  /** @deprecated CORPS p. 83 uses discrete ×1 / ×2 / ×3 coverage tiers */
  armorCoverageFrac?: number;
  winterClothing: boolean;
  winterTl: number;
  /** Base Blunt Trauma rating of worn winter garment (defaults to 1 for pure civilian winter jacket) */
  winterBt?: number;
  /** CORPS coverage tier of worn winter garment (defaults to armorCoverage when omitted) */
  winterCoverage?: 'none' | 'torso' | 'partial' | 'full';
  /** @deprecated kept for backwards compatibility */
  clothingCoverageFrac?: number;
  clothingWarmthC?: number; // extra insulation shift from unarmored clothing / blankets (°C)
  climateControlC?: number; // active suit climate regulation ±°C (20 / 40 / 60)
  sealedSuit?: boolean;     // pressurized/sealed suit (vacc suit, drysuit, hazmat) blocks wind & water immersion
  waterInsulated?: boolean; // wetsuit / diving suit retains thermal insulation while submerged in water
}) {
  const T = Number.isFinite(Number(inp.ambientC)) ? Number(inp.ambientC) : 0;
  const windCapped = Math.max(0, Math.min(5, Number(inp.windMs) || 0));
  const isSealed = Boolean(inp.sealedSuit);
  const isUnsealedWater = inp.medium === 'water' && !isSealed;
  const isWaterInsulated = Boolean(inp.waterInsulated);

  const tierToMult = (tier: 'none' | 'torso' | 'partial' | 'full'): number =>
    tier === 'full' ? 3 : tier === 'partial' ? 2 : tier === 'torso' ? 1 : 0;

  // CORPS p. 83: Wind = -1°C per m/s up to 5 m/s (×3 if wet → up to -15°C) in air; sealed suits and underwater block windchill
  const windChillC =
    inp.medium === 'air' && !isSealed ? -windCapped * (inp.wet ? 3 : 1) : 0;

  // CORPS p. 83: Armor adds B.T. ×1 (torso), ×2 (torso + head or arms/legs), ×3 (whole body)
  const armorCovMult = tierToMult(inp.armorCoverage);
  const rawArmorWarmthC = r(Math.max(0, Number(inp.armorBt) || 0) * armorCovMult, 1);

  // CORPS p. 83: Insulating cold-weather clothes have (TL / 2) times the normal effect of a garment with the same B.T. rating
  const winterTier = inp.winterCoverage ?? inp.armorCoverage;
  const winterCovMult = tierToMult(winterTier);
  const winterBaseBt = Math.max(0, Number(inp.winterBt ?? 1) || 0);
  const winterTlMult = Math.max(1, (Number(inp.winterTl) || 10) / 2);
  const rawWinterBonusC =
    inp.winterClothing && winterCovMult > 0
      ? r(winterBaseBt * winterCovMult * winterTlMult, 1)
      : 0;

  const rawExtraClothingC = r(Number(inp.clothingWarmthC) || 0, 1);

  // In unsealed water, flooded armor/clothing/blankets lose insulation completely (water conducts heat ~25× faster than air);
  // only sealed suits (drysuit/vacc suit) or dedicated wetsuits (waterInsulated) retain warmth in water.
  const appliedArmorWarmthC =
    isUnsealedWater && !isWaterInsulated ? 0 : rawArmorWarmthC;
  const appliedWinterBonusC =
    isUnsealedWater && !isWaterInsulated ? 0 : rawWinterBonusC;
  const appliedClothingWarmthC = isUnsealedWater ? 0 : rawExtraClothingC;

  // CORPS p. 83: Armor & insulating clothes add their thermal effect to effective temperature in both cold and heat
  let rawEffectiveC =
    T + windChillC + appliedArmorWarmthC + appliedWinterBonusC + appliedClothingWarmthC;

  // Active Suit Climate Control pulls felt temperature toward comfortable 22°C by up to ±climateControlC
  const climCap = Math.max(0, Number(inp.climateControlC) || 0);
  let climateShiftC = 0;
  if (climCap > 0) {
    const targetC = 22;
    const diff = targetC - rawEffectiveC;
    climateShiftC = r(Math.sign(diff) * Math.min(Math.abs(diff), climCap), 1);
    rawEffectiveC += climateShiftC;
  }

  const feltC = r(rawEffectiveC, 1);
  const feltF = r((feltC * 9) / 5 + 32, 1);

  // Exact CORPS p. 83 Air-equivalent temperature for unsealed water:
  // Water 21–35°C = Air 16–30°C (-5°C shift); each 5°C below 21°C = 10°C Air bracket (2*feltC - 27); >35°C = as in air.
  const airEquivalentC = isUnsealedWater
    ? feltC < 21
      ? r(2 * feltC - 27, 1)
      : feltC <= 35
        ? r(feltC - 5, 1)
        : feltC
    : feltC;
  const airEquivalentF = r((airEquivalentC * 9) / 5 + 32, 1);

  let tempExertionMod = 0;
  let humidMod = 0;
  let zone: 'cold' | 'comfortable' | 'hot' = 'comfortable';
  let condition = 'Comfortable (16–30°C · Normal)';
  let forcesBaseExertion = false;

  if (isUnsealedWater) {
    // CORPS p. 83: Water safe range 21–35°C; each 5°C below 21°C maps to the next lower Air bracket
    // (16–20°C = 5–15°C air [+0, Lvl 1 cold]; 11–15°C = -5..4°C air [+1]; 6–10°C = -15..-6°C air [+2]; 1–5°C = -25..-16°C air [+3]);
    // >35°C as in air, physical burn at 60°C+.
    if (feltC < 16) {
      zone = 'cold';
      tempExertionMod = Math.ceil((16 - feltC) / 5);
      forcesBaseExertion = true;
      const waterHi = 21 - tempExertionMod * 5;
      const waterLo = waterHi - 4;
      const airHi = 14 - tempExertionMod * 10;
      const airLo = 5 - tempExertionMod * 10;
      const rangeLabel =
        feltC <= 0
          ? `≤ 0°C water ≈ < −25°C air`
          : `${waterLo}–${waterHi}°C water ≈ ${airLo} to ${airHi}°C air`;
      condition =
        feltC <= 5
          ? `Severe Cold-Water Immersion (${rangeLabel} · +${tempExertionMod} Ex, Lvl 1 base)`
          : `Cold Water Exposure (${rangeLabel} · +${tempExertionMod} Ex, Lvl 1 base)`;
    } else if (feltC < 21) {
      zone = 'cold';
      tempExertionMod = 0;
      forcesBaseExertion = true;
      condition = 'Cool Water (16–20°C water ≈ 5–15°C air · +0 Ex, Lvl 1 cold)';
    } else if (feltC > 35) {
      zone = 'hot';
      tempExertionMod = Math.ceil((feltC - 30) / 5);
      forcesBaseExertion = true;
      condition =
        feltC >= 60
          ? `Scalding Water (≥ 60°C Physical Burn · +${tempExertionMod} Ex)`
          : `Hot Water Fatigue (> 35°C as in air · +${tempExertionMod} Ex)`;
    } else {
      zone = 'comfortable';
      tempExertionMod = 0;
      condition = 'Comfortable (Water 21–35°C · Normal)';
    }
  } else {
    // CORPS p. 83 Air (or inside sealed suit):
    // 16–30°C Normal; 5–15°C +0 Ex (cold Lvl 1 base); -5–4°C +1; -15–-6°C +2; -25–-16°C +3; >30°C +1 per 5°C step
    const applyHumid = Boolean(inp.humid) && inp.medium === 'air' && !isSealed && feltC >= 16;
    if (feltC < 5) {
      zone = 'cold';
      tempExertionMod = Math.ceil((5 - feltC) / 10);
      forcesBaseExertion = true;
      if (feltC < -25) {
        condition = `Extreme Arctic Cold (< −25°C · +${tempExertionMod} Ex, Lvl 1 base)`;
      } else if (feltC < -15) {
        condition = 'Severe Cold (−25 to −16°C · +3 Ex, Lvl 1 base)';
      } else if (feltC < -5) {
        condition = 'Freezing Cold (−15 to −6°C · +2 Ex, Lvl 1 base)';
      } else {
        condition = 'Chilling Cold (−5 to 4°C · +1 Ex, Lvl 1 base)';
      }
    } else if (feltC < 16) {
      zone = 'cold';
      tempExertionMod = 0;
      forcesBaseExertion = true;
      condition = 'Cool (5–15°C · +0 Ex, Lvl 1 cold)';
    } else if (feltC > 30) {
      zone = 'hot';
      const heatMod = Math.ceil((feltC - 30) / 5);
      humidMod = applyHumid ? 1 : 0;
      tempExertionMod = heatMod + humidMod;
      forcesBaseExertion = true;
      const humidTag = humidMod > 0 ? ', +1 Humid' : '';
      if (feltC > 45) {
        condition = `Extreme Heatstroke (> 45°C${humidTag} · +${tempExertionMod} Ex)`;
      } else if (feltC > 40) {
        condition = `Extreme Heat (41–45°C${humidTag} · +${tempExertionMod} Ex)`;
      } else if (feltC > 35) {
        condition = `Very Hot (36–40°C${humidTag} · +${tempExertionMod} Ex)`;
      } else {
        condition = `Hot (31–35°C${humidTag} · +${tempExertionMod} Ex)`;
      }
    } else if (applyHumid) {
      // CORPS p. 83: "If hotter than this, or very humid, all exertion levels have 1 point added to them"
      zone = 'hot';
      humidMod = 1;
      tempExertionMod = 1;
      forcesBaseExertion = true;
      condition = 'Very Humid (16–30°C · +1 Ex, 3h Thirst)';
    }
  }

  return {
    feltC,
    feltF,
    airEquivalentC,
    airEquivalentF,
    isUnsealedWater,
    windChillC: r(windChillC, 1),
    armorWarmthC: appliedArmorWarmthC,
    winterBonusC: appliedWinterBonusC,
    clothingWarmthC: appliedClothingWarmthC,
    climateShiftC,
    humidMod,
    tempExertionMod,
    forcesBaseExertion,
    zone,
    condition,
  };
}

export function calcHungerThirstSleep(inp: {
  hlt: number;
  exertionMax: number;
  hotOrHumid: boolean;
  resting: boolean;
  hoursAwake: number;
}) {
  const hlt = Math.max(1, Math.round(inp.hlt));
  const exMax = Math.max(1, Math.round(inp.exertionMax));
  // CORPS pp. 93–94: Starvation & dehydration are fatal when HLT reaches 0 (exertionMax points)
  // Hunger: 1 unrecoverable exertion pt/day (0.5/day resting) -> fatal at HLT 0 (exMax / hungerPtsPerDay)
  const hungerPtsPerDay = inp.resting ? 0.5 : 1;
  const hungerDeathDays = r(exMax / hungerPtsPerDay, 1);
  const hungerCollapseDays = hungerDeathDays;

  // Thirst: 1 unrecoverable exertion pt/hr after first 6h (3h if hot/humid) -> fatal at HLT 0 (grace + exMax)
  const thirstGraceH = inp.hotOrHumid ? 3 : 6;
  const thirstDeathHours = thirstGraceH + exMax;
  const thirstComaHours = thirstDeathHours;

  // Sleep (CORPS Core p. 94): needs (12 - HLT) hours/night; cumulative +1 penalty per missed night/day,
  // starting HLT hours after the normal sleep period begins (+1 at normalAwakeHours + HLT, then +1 per 24h day).
  const sleepNeededHours = Math.max(1, 12 - hlt);
  const normalAwakeHours = 24 - sleepNeededHours;
  const hoursPastDue = Math.max(0, (Number(inp.hoursAwake) || 0) - normalAwakeHours);
  const sleepPenalty = hoursPastDue < hlt ? 0 : 1 + Math.floor((hoursPastDue - hlt) / 24);

  return {
    hungerPtsPerDay,
    hungerCollapseDays,
    hungerDeathDays,
    thirstGraceH,
    thirstComaHours,
    thirstDeathHours,
    sleepNeededHours,
    normalAwakeHours,
    sleepPenalty,
  };
}

// ── 4. EXERTION DURATION & RECOVERY SIMULATION (CORPS pp. 82–84) ──────────────

export type ExertionPressure =
  | 'normal'
  | 'thin'
  | 'very_thin'
  | 'too_thin'
  | 'thick'
  | 'very_thick'
  | 'too_thick'
  | 'breath_hold'
  | 'vacuum'
  | 'liquid';

export interface ExertionPreset {
  id: string;
  label: string;
  activityLevel: number; // 0=Rest, 1=Walk, 2=Jog, 3=Sprint, 4=Super-Sprint
  encumbranceLevels: number;
  pressure: ExertionPressure;
  tempExertionMod: number;
  disableRecovery: boolean;
}

export const EXERTION_PRESETS: ExertionPreset[] = [
  { id: 'jog', label: 'Standard Jog (2–4 m/s)', activityLevel: 2, encumbranceLevels: 0, pressure: 'normal', tempExertionMod: 0, disableRecovery: false },
  { id: 'sprint', label: 'Full Sprint (5–9 m/s)', activityLevel: 3, encumbranceLevels: 0, pressure: 'normal', tempExertionMod: 0, disableRecovery: false },
  { id: 'super', label: '4-Min Mile / Max Sprint', activityLevel: 4, encumbranceLevels: 0, pressure: 'normal', tempExertionMod: 0, disableRecovery: false },
  { id: 'drown', label: 'Holding Breath / Drowning', activityLevel: 1, encumbranceLevels: 0, pressure: 'breath_hold', tempExertionMod: 0, disableRecovery: true },
  { id: 'freeze', label: 'Freezing Huddle (-20°C)', activityLevel: 0, encumbranceLevels: 0, pressure: 'normal', tempExertionMod: 3, disableRecovery: true },
  { id: 'march', label: 'Heavy Pack March (2× Load)', activityLevel: 1, encumbranceLevels: 2, pressure: 'normal', tempExertionMod: 1, disableRecovery: false },
];

export const PRESSURE_META: Record<ExertionPressure, { label: string; levelMod: number; blocksRecovery: boolean; lethalAtZero: boolean }> = {
  normal: { label: 'Normal Atmosphere (+0)', levelMod: 0, blocksRecovery: false, lethalAtZero: false },
  thin: { label: 'Thin Atmosphere (+1*)', levelMod: 1, blocksRecovery: false, lethalAtZero: false },
  very_thin: { label: 'Very Thin Atmosphere (+2*)', levelMod: 2, blocksRecovery: false, lethalAtZero: false },
  too_thin: { label: 'Too Thin / No O2 (+3**)', levelMod: 3, blocksRecovery: true, lethalAtZero: true },
  thick: { label: 'Thick Atmosphere (+1*)', levelMod: 1, blocksRecovery: false, lethalAtZero: false },
  very_thick: { label: 'Very Thick Atmosphere (+2*)', levelMod: 2, blocksRecovery: false, lethalAtZero: false },
  too_thick: { label: 'Too Thick / Toxic (+3**)', levelMod: 3, blocksRecovery: true, lethalAtZero: true },
  breath_hold: { label: 'Holding Breath / Suffocating (+3**)', levelMod: 3, blocksRecovery: true, lethalAtZero: true },
  vacuum: { label: 'Vacuum (+4***)', levelMod: 4, blocksRecovery: true, lethalAtZero: true },
  liquid: { label: 'Submerged / Liquid (+4***)', levelMod: 4, blocksRecovery: true, lethalAtZero: true },
};

export function formatDurationMinutes(mins: number | null): string {
  if (mins === null || !Number.isFinite(mins)) return 'Sustainable indefinitely';
  if (mins <= 0) return '0 sec';
  const totalSec = Math.round(mins * 60);
  if (totalSec < 60) return `${totalSec} sec`;
  if (totalSec < 3600) {
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return s > 0 ? `${m}m ${s}s` : `${m} min`;
  }
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  if (h >= 48) return `${r(h / 24, 1)} days (${h}h)`;
  return m > 0 ? `${h}h ${m}m` : `${h} hr`;
}

/** Helper: decompose triangular exertion points used against exertionBaseHlt into (exHlt, exProgress on current step) */
function decomposeExertionStep(exBaseHlt: number, exUsed: number): { exHlt: number; exProgress: number } {
  let exHlt = Math.max(1, Math.round(exBaseHlt));
  let rem = Math.max(0, Math.round(exUsed));
  while (exHlt > 0 && rem >= exHlt) {
    rem -= exHlt;
    exHlt -= 1;
  }
  return { exHlt, exProgress: exHlt > 0 ? rem : 0 };
}

export function calcExertionTime(inp: {
  /** Exertion Pool Base HLT (Base HLT + HLT_exertion aspects like Good Stamina) */
  baseHlt: number;
  /** Exertion Recovery Base HLT (strictly Base HLT — not HLT_exertion or HLT_healing; defaults to baseHlt if omitted) */
  recoveryBaseHlt?: number;
  /** Bleeding HLT lost (reduces current Exertion Recovery HLT, floored at 1 per CORPS p. 84) */
  bleedHltLost?: number;
  exertionUsed: number;
  activityLevel: number; // 0..4
  encumbranceLevels: number; // 0..5 (+1 level per load multiple past STR^2)
  pressure: ExertionPressure;
  tempExertionMod: number; // +0, +1, +2, +3...
  /** True in cold conditions (CORPS p. 83: automatically accrues at least Level 1 rate, 1 per 10 min) */
  forceMinLevel1?: boolean;
  /** Thermal zone from calcFeltTemperature: hot at rest accrues tempMod pts/hr (CORPS p. 83), cold at rest accrues Level 1 (1+tempMod per 10 min) */
  tempZone?: 'cold' | 'comfortable' | 'hot';
  /** True when Link Temp is active (enables CORPS p. 83 hourly batch recovery for passive thermal exposure at rest/cold base) */
  linkTempActive?: boolean;
  disableRecovery: boolean;
}) {
  const baseHlt = Math.max(1, Math.round(Number(inp.baseHlt) || 4));
  const recoveryBaseHlt = Math.max(1, Math.round(Number(inp.recoveryBaseHlt ?? inp.baseHlt) || baseHlt));
  const bleedLost = Math.max(0, Math.round(Number(inp.bleedHltLost) || 0));
  const exMax = Math.round((baseHlt * (baseHlt + 1)) / 2);
  const exUsed = Math.max(0, Math.round(Number(inp.exertionUsed) || 0));
  const startRemaining = Math.max(0, exMax - exUsed);
  const { exHlt: startExHlt, exProgress: startExProgress } = decomposeExertionStep(baseHlt, exUsed);
  const currentHlt = startExHlt;
  const startHltLost = Math.max(0, baseHlt - startExHlt) + bleedLost;
  const recoveryCurrentHlt = Math.max(1, recoveryBaseHlt - startHltLost);

  const pMeta = PRESSURE_META[inp.pressure] || PRESSURE_META.normal;
  const actLvl = Math.max(0, Math.min(4, Math.round(Number(inp.activityLevel) || 0)));
  const encLvl = Math.max(0, Math.round(Number(inp.encumbranceLevels) || 0));
  const tempMod = Math.max(0, Math.round(Number(inp.tempExertionMod) || 0));

  // CORPS pp. 82–84:
  // - Atmosphere/Pressure (p. 82) and Encumbrance (p. 84) shift Exertion Level (1->2->3->4)
  // - Temperature (p. 83) adds +1/+2/+3 exertion points PER INTERVAL (never shifts Exertion Level)
  // - Cold at rest (Level 0) forces minimum Level 1 (10 min interval) and adds tempMod -> (1 + tempMod) pts / 10 min
  // - Hot/humid at rest (Level 0, >30°C / humid) accrues tempMod pts / 1 hr (min 1 pt/hr when hot/humid)
  const rawBaseLevel = actLvl + (actLvl > 0 ? encLvl : 0) + pMeta.levelMod;
  const isHotRest = rawBaseLevel === 0 && inp.tempZone === 'hot' && tempMod > 0 && !inp.forceMinLevel1;
  const effectiveLevel =
    rawBaseLevel === 0 && !isHotRest && (tempMod > 0 || inp.forceMinLevel1) ? 1 : rawBaseLevel;

  const intervalPtsPerHour = (lvl: number, extraTempPts: number): { ptsPerHr: number; intervalLabel: string } => {
    const tempSuffix = extraTempPts > 0 ? ` (+${extraTempPts} Temp)` : '';
    if (lvl <= 0) {
      if (isHotRest) {
        return {
          ptsPerHr: extraTempPts,
          intervalLabel: `${extraTempPts} pt${extraTempPts === 1 ? '' : 's'} / 1 hr${tempSuffix}`,
        };
      }
      return { ptsPerHr: 0, intervalLabel: 'At Rest (0 pts)' };
    }
    const ptsPerTick = 1 + extraTempPts;
    const ptUnit = ptsPerTick === 1 ? 'pt' : 'pts';
    if (lvl === 1) return { ptsPerHr: ptsPerTick * 6, intervalLabel: `${ptsPerTick} ${ptUnit} / 10 min${tempSuffix}` };
    if (lvl === 2) return { ptsPerHr: ptsPerTick * 60, intervalLabel: `${ptsPerTick} ${ptUnit} / 1 min${tempSuffix}` };
    if (lvl === 3) return { ptsPerHr: ptsPerTick * 360, intervalLabel: `${ptsPerTick} ${ptUnit} / 10 sec${tempSuffix}` };
    if (lvl === 4) return { ptsPerHr: ptsPerTick * 3600, intervalLabel: `${ptsPerTick} ${ptUnit} / 1 sec${tempSuffix}` };
    const mult = lvl - 3; // Lvl 5 = 2/sec, Lvl 6 = 3/sec, etc.
    const perSec = mult + extraTempPts;
    return { ptsPerHr: perSec * 3600, intervalLabel: `${perSec} pts / 1 sec${tempSuffix}` };
  };

  const { ptsPerHr: burnPerHour, intervalLabel: effectiveIntervalLabel } = intervalPtsPerHour(
    effectiveLevel,
    tempMod
  );

  const recoveryBlocked = inp.disableRecovery || pMeta.blocksRecovery;
  const startRecoveryPerHour = recoveryBlocked ? 0 : recoveryCurrentHlt;
  const isThermalPassiveMode =
    Boolean(inp.linkTempActive) &&
    actLvl === 0 &&
    pMeta.levelMod === 0 &&
    (isHotRest || (inp.tempZone === 'cold' && (tempMod > 0 || Boolean(inp.forceMinLevel1))));

  let sustainable = false;
  let timeToPassOutMin: number | null = null;
  let timeToDeathMin: number | null = null;

  if (burnPerHour <= 0) {
    sustainable = true;
  } else if (startExHlt <= 0) {
    timeToPassOutMin = 0;
    if (recoveryBlocked || pMeta.lethalAtZero) {
      timeToDeathMin = r((exMax / burnPerHour) * 60, 2);
    }
  } else if (isThermalPassiveMode) {
    // CORPS p. 83 Passive Thermal Exposure:
    // Accrue exertion across each 60-minute block (passing out immediately if exHlt <= 0 mid-hour),
    // then apply currentRecoveryHlt HLT recovery at each 60-minute mark.
    let exHlt = startExHlt;
    let exProgress = startExProgress;
    let elapsedMin = 0;
    const seen = new Set<string>([`${exHlt}:${Math.round(exProgress * 1000)}`]);
    const maxHours = 10_000;

    for (let hr = 0; hr < maxHours; hr++) {
      const ptsToZero = (exHlt - exProgress) + ((exHlt - 1) * exHlt) / 2;
      if (burnPerHour >= ptsToZero) {
        timeToPassOutMin = r(elapsedMin + (ptsToZero / burnPerHour) * 60, 2);
        if (recoveryBlocked || pMeta.lethalAtZero) {
          timeToDeathMin = r(timeToPassOutMin + (exMax / burnPerHour) * 60, 2);
        }
        break;
      }

      exProgress += burnPerHour;
      while (exHlt > 0 && exProgress >= exHlt) {
        exProgress -= exHlt;
        exHlt -= 1;
      }
      elapsedMin += 60;

      if (!recoveryBlocked) {
        const hltLostNow = Math.max(0, baseHlt - exHlt) + bleedLost;
        const recHltNow = Math.max(1, recoveryBaseHlt - hltLostNow);
        if (exHlt < baseHlt) {
          exHlt = Math.min(baseHlt, exHlt + recHltNow);
          if (exHlt >= baseHlt) {
            exProgress = 0;
          }
        } else if (exProgress > 0) {
          // Full hour of recovery clears leftover partial exertion points on the top HLT step
          exProgress = 0;
        }
      }

      const key = `${exHlt}:${Math.round(exProgress * 1000)}`;
      if (seen.has(key)) {
        sustainable = true;
        break;
      }
      seen.add(key);
    }

    if (timeToPassOutMin === null && !sustainable) {
      sustainable = true;
    }
  } else {
    // CORPS p. 84 Active Exertion:
    // Discrete +1 HLT recovery ticks at currentRecoveryHlt HLT/hr (keeping leftover exProgress on step-up,
    // clearing leftover exProgress once restored to exertionBaseHlt).
    const burnPerSec = burnPerHour / 3600;
    const dt = burnPerHour >= 1200 ? 0.25 : burnPerHour >= 120 ? 1 : 5;
    const maxSec = 48 * 3600; // 48 hours cap for guaranteed sustainability
    let exHlt = startExHlt;
    let exProgress = startExProgress;
    let recProgress = 0;
    let elapsedSec = 0;
    let hadTopStepClear = false;

    while (elapsedSec < maxSec) {
      exProgress += burnPerSec * dt;
      while (exHlt > 0 && exProgress >= exHlt) {
        exProgress -= exHlt;
        exHlt -= 1;
      }
      elapsedSec += dt;

      if (exHlt <= 0) {
        timeToPassOutMin = r(elapsedSec / 60, 2);
        if (recoveryBlocked || pMeta.lethalAtZero) {
          timeToDeathMin = r(timeToPassOutMin + (exMax / burnPerHour) * 60, 2);
        }
        break;
      }

      if (!recoveryBlocked && (exHlt < baseHlt || exProgress > 0)) {
        const hltLostNow = Math.max(0, baseHlt - exHlt) + bleedLost;
        const recHltNow = Math.max(1, recoveryBaseHlt - hltLostNow);
        recProgress += (recHltNow / 3600) * dt;
        while (recProgress >= 1) {
          recProgress -= 1;
          if (exHlt < baseHlt) {
            exHlt += 1;
          } else {
            exProgress = 0;
            hadTopStepClear = true;
          }
        }
        if (exHlt >= baseHlt && exProgress <= 0) {
          recProgress = 0;
          if (hadTopStepClear) {
            sustainable = true;
            break;
          }
        }
      }
    }

    if (timeToPassOutMin === null && !sustainable) {
      sustainable = true;
    }
  }

  return {
    baseHlt,
    currentHlt,
    recoveryBaseHlt,
    recoveryCurrentHlt,
    exertionMax: exMax,
    startRemaining,
    effectiveLevel,
    atmLevelMod: pMeta.levelMod,
    tempModApplied: tempMod,
    effectiveIntervalLabel,
    burnPerHour: r(burnPerHour, 1),
    recoveryPerHour: startRecoveryPerHour,
    recoveryBlocked,
    thermalPassiveMode: isThermalPassiveMode,
    lethalAtZero: pMeta.lethalAtZero || inp.disableRecovery,
    sustainable,
    timeToPassOutMin,
    timeToDeathMin,
    passOutLabel: sustainable ? 'Sustainable indefinitely' : formatDurationMinutes(timeToPassOutMin),
    deathLabel:
      sustainable
        ? 'No fatal exhaustion'
        : timeToDeathMin !== null
          ? formatDurationMinutes(timeToDeathMin)
          : 'Unconscious (Recovers if safe)',
  };
}

// ── 5. COMBAT RECOVERY & ENHANCED REGENERATION (CORPS p. 51 + EXPANSION p. 2) ─

export type RegenTier = 'none' | 'normal' | 'super' | 'meta' | 'semi_divine' | 'divine';

export const REGEN_TIER_LABELS: Record<RegenTier, string> = {
  none: 'Standard Human (No Regen)',
  normal: 'Enhanced Regen: Normal (+20 AP)',
  super: 'Enhanced Regen: Super (+40 AP)',
  meta: 'Enhanced Regen: Meta (+60 AP)',
  semi_divine: 'Enhanced Regen: Semi-Divine (+80 AP)',
  divine: 'Enhanced Regen: Divine (+100 AP)',
};

export function calcCombatRecovery(inp: {
  /** Base HLT (used as Exertion Recovery Base HLT — neither HLT_exertion nor HLT_healing) */
  hlt: number;
  /** Current baseline HLT (fallback for injury healing if injuryRecoveryHlt omitted) */
  currentHlt: number;
  /** Exertion Pool Base HLT (Base HLT + HLT_exertion aspects like Good Stamina; defaults to hlt) */
  exertionBaseHlt?: number;
  /** Bleeding HLT lost (reduces current Exertion Recovery HLT, floored at 1 per CORPS p. 84) */
  bleedHltLost?: number;
  /** Injury Healing HLT = Base HLT + HLT_healing reduced by bleeding & sub-baseline exertion (NOT floored at 1 before care) */
  injuryRecoveryHlt?: number;
  exertionUsed: number;
  nlDamage: number;
  ltDamage: number;
  largestSingleLtImp: number;
  careLevel: number; // -4..+6
  brokenBone: boolean;
  regenTier: RegenTier;
}) {
  const baseHlt = Math.max(1, Math.round(Number(inp.hlt) || 4));
  const exBaseHlt = Math.max(1, Math.round(Number(inp.exertionBaseHlt ?? inp.hlt) || baseHlt));
  const bleedLost = Math.max(0, Math.round(Number(inp.bleedHltLost) || 0));
  const exUsed = Math.max(0, Math.round(Number(inp.exertionUsed) || 0));
  const { exHlt: startExHlt, exProgress: startExProgress } = decomposeExertionStep(exBaseHlt, exUsed);
  const exHltLost = Math.max(0, exBaseHlt - startExHlt);
  // CORPS p. 84: Exertion Recovery HLT = max(1, Base HLT - (exertionHltLost + bleedHltLost))
  const exRecoveryHlt = Math.max(1, baseHlt - (exHltLost + bleedLost));

  // CORPS pp. 24, 51–52: Injury Healing HLT (Base HLT + HLT_healing, reduced by bleeding/sub-baseline exertion).
  // NEVER floor Injury Healing HLT at 1 before Medical Care modifiers so poor/extremely poor care (-2/-4) can drive effectiveLethalHlt <= 0.
  const injuryHlt = Math.max(
    0,
    Math.round(
      inp.injuryRecoveryHlt !== undefined && Number.isFinite(Number(inp.injuryRecoveryHlt))
        ? Number(inp.injuryRecoveryHlt)
        : Number(inp.currentHlt ?? baseHlt)
    )
  );
  const nlRecoveryHlt = injuryHlt;

  const rawCare = Math.max(-4, Math.min(6, Math.round(Number(inp.careLevel) || 0)));
  // CORPS p. 51: Positive care bonus is capped at the largest single lethal impairment; recovery uses Injury Healing HLT
  const maxPosCare = Math.max(0, Math.round(Number(inp.largestSingleLtImp) || 0));
  const effectiveCare = rawCare > 0 && maxPosCare > 0 ? Math.min(rawCare, maxPosCare) : rawCare;
  const effectiveLethalHlt = injuryHlt + effectiveCare; // Can be <= 0 with poor care + blood loss (wounds worsen!)
  const woundsWorsening = effectiveLethalHlt <= 0;

  // Unit time scales per Regeneration tier (CORPS Rules Expansion p. 2)
  const nlRateNum = nlRecoveryHlt > 0 ? `${nlRecoveryHlt} pts` : 'Stalled (0)';
  const ltRateNum =
    effectiveLethalHlt > 0
      ? `${effectiveLethalHlt} pts`
      : effectiveLethalHlt === 0
        ? 'Stalled (0)'
        : `Worsens ${effectiveLethalHlt} pts`;
  const tierMeta: Record<
    RegenTier,
    { exUnitMin: number; nlUnitMin: number; ltUnitMin: number; exLabel: string; nlLabel: string; ltLabel: string }
  > = {
    none: {
      exUnitMin: 60,
      nlUnitMin: 1440,
      ltUnitMin: 43200,
      exLabel: `${exRecoveryHlt} HLT / hr`,
      nlLabel: `${nlRateNum} / day`,
      ltLabel: `${ltRateNum} / 30 days`,
    },
    normal: {
      exUnitMin: 1,
      nlUnitMin: 60,
      ltUnitMin: 10080,
      exLabel: `${exRecoveryHlt} HLT / min`,
      nlLabel: `${nlRateNum} / hr`,
      ltLabel: `${ltRateNum} / week`,
    },
    super: {
      exUnitMin: 1 / 60,
      nlUnitMin: 1,
      ltUnitMin: 1440,
      exLabel: `${exRecoveryHlt} HLT / sec`,
      nlLabel: `${nlRateNum} / min`,
      ltLabel: `${ltRateNum} / day`,
    },
    meta: {
      exUnitMin: 1 / 60,
      nlUnitMin: 1 / 60,
      ltUnitMin: 60,
      exLabel: `${exRecoveryHlt} HLT / sec`,
      nlLabel: `${nlRateNum} / sec`,
      ltLabel: `${ltRateNum} / hr`,
    },
    semi_divine: {
      exUnitMin: 1 / 60,
      nlUnitMin: 1 / 60,
      ltUnitMin: 1,
      exLabel: `${exRecoveryHlt} HLT / sec`,
      nlLabel: `${nlRateNum} / sec`,
      ltLabel: `${ltRateNum} / min`,
    },
    divine: {
      exUnitMin: 1 / 60,
      nlUnitMin: 1 / 60,
      ltUnitMin: 1 / 60,
      exLabel: `${exRecoveryHlt} HLT / sec`,
      nlLabel: `${nlRateNum} / sec`,
      ltLabel: `${ltRateNum} / sec`,
    },
  };
  const tm = tierMeta[inp.regenTier] || tierMeta.none;

  const nlPts = Math.max(0, Number(inp.nlDamage) || 0);
  const rawLtPts = Math.max(0, Number(inp.ltDamage) || 0);
  // Broken bones take 4× as long to heal (shorthand: 4 HLT points per 1 point of lethal impairment)
  const ltPtsNeeded = rawLtPts <= 0 ? 0 : inp.brokenBone ? rawLtPts * 4 : rawLtPts;

  // CORPS pp. 51, 84: Step up HLT levels at exUnitMin / max(1, currentExRecoveryHlt) per HLT point,
  // plus exUnitMin / topRecHlt to clear any leftover partial exertion points on the current step.
  let exTimeMin = 0;
  if (exUsed > 0) {
    let simHlt = startExHlt;
    while (simHlt < exBaseHlt) {
      const lostNow = (exBaseHlt - simHlt) + bleedLost;
      const recNow = Math.max(1, baseHlt - lostNow);
      exTimeMin += tm.exUnitMin / recNow;
      simHlt += 1;
    }
    if (startExProgress > 0) {
      const topRec = Math.max(1, baseHlt - bleedLost);
      exTimeMin += tm.exUnitMin / topRec;
    }
  }

  const nlTimeMin = nlPts <= 0 || nlRecoveryHlt <= 0 ? 0 : (nlPts / nlRecoveryHlt) * tm.nlUnitMin;
  const ltTimeMin = ltPtsNeeded <= 0 || effectiveLethalHlt <= 0 ? 0 : (ltPtsNeeded / effectiveLethalHlt) * tm.ltUnitMin;

  return {
    exRecoveryHlt,
    injuryRecoveryHlt: injuryHlt,
    effectiveCare,
    careCapped: rawCare > 0 && maxPosCare > 0 && rawCare > maxPosCare,
    effectiveLethalHlt,
    woundsWorsening,
    ltPtsNeeded,
    exRateLabel: tm.exLabel,
    nlRateLabel: tm.nlLabel,
    ltRateLabel: tm.ltLabel,
    exDurationLabel: exUsed <= 0 ? 'Full' : formatDurationMinutes(exTimeMin),
    nlDurationLabel:
      nlPts <= 0 ? 'Healed' : nlRecoveryHlt <= 0 ? 'Stalled (0 HLT)' : formatDurationMinutes(nlTimeMin),
    ltDurationLabel:
      rawLtPts <= 0
        ? 'Healed'
        : effectiveLethalHlt < 0
          ? `Worsens (${effectiveLethalHlt} LT / period)`
          : effectiveLethalHlt === 0
            ? 'Stalled (0 HLT net)'
            : formatDurationMinutes(ltTimeMin),
  };
}

// ── 6. HAZARDS & ALCOHOL CALCULATORS (CORPS pp. 81–82 & EXPANSION pp. 15–21) ─

export function calcAlcoholHazard(inp: {
  doses: number;
  hlt: number;
  awr: number;
  drinkingSkill: number;
  toughnessLvls: number;
  frailnessLvls: number;
  sizeModLvls: number; // +1 Increased Size (-1 Diff), -1 Decreased Size (+1 Diff)
  firstAidBonus: number;
  antidoteBonus: number;
}) {
  const doses = Math.max(0, Number(inp.doses) || 0);
  const hlt = Math.max(1, Math.round(Number(inp.hlt) || 4));
  const awr = Math.max(1, Math.round(Number(inp.awr) || 4));
  const drink = Math.max(0, Math.round(Number(inp.drinkingSkill) || 0));
  const tough = Math.max(0, Math.round(Number(inp.toughnessLvls) || 0));
  const frail = Math.max(0, Math.round(Number(inp.frailnessLvls) || 0));
  const sizeLvl = Math.round(Number(inp.sizeModLvls) || 0); // positive = larger (easier to resist)
  const aid = Math.max(0, Math.round(Number(inp.firstAidBonus) || 0));
  const antidote = Math.max(0, Math.round(Number(inp.antidoteBonus) || 0));

  // CORPS p. 81: Base Diff = doses * 2; Toughness & +Size reduce Diff, Frailness & -Size raise Diff
  const baseDiff = Math.round(doses * 2);
  const effDiff = Math.max(0, baseDiff - tough - sizeLvl + frail - aid - antidote);
  const effHlt = hlt + drink;
  const roll = corpsRollTarget(effHlt, effDiff);

  // Typical failure impairment = max(1, effDiff - effHlt) on AGL & AWR; passes out when AWR reaches 0
  const expectedPenaltyIfFail = Math.max(1, effDiff - effHlt);
  const soberHoursPerUnit = r(baseDiff / Math.max(1, hlt), 1);

  return {
    baseDiff,
    effDiff,
    effHlt,
    roll,
    expectedPenaltyIfFail,
    passOutThresholdAwr: awr,
    soberHours: soberHoursPerUnit,
    note:
      doses === 0
        ? 'Sober (0 drinks)'
        : roll.diffDelta <= 0
          ? 'Automatic resist — no impairment at this intake.'
          : `Failed test applies −1 AGL & −1 AWR per pt failed (passes out when AWR hits 0, i.e., −${awr}).`,
  };
}

export interface DrugPoisonPreset {
  id: string;
  name: string;
  baseDiff: number;
  resistAttr: 'HLT' | 'WIL';
  onset: string;
  duration: string;
  effect: string;
  addiction: string;
}

export const DRUG_POISON_PRESETS: DrugPoisonPreset[] = [
  {
    id: 'mace',
    name: 'Mace / Tear Gas',
    baseDiff: 10,
    resistAttr: 'WIL',
    onset: 'Immediate (WIL check; decays 9, 8, 7.../sec)',
    duration: '10 sec decay',
    effect: 'Targets WIL (Diff 10, then 9, 8, 7... per sec); −1 AWR & all skills per point failed.',
    addiction: 'None',
  },
  {
    id: 'chloral',
    name: 'Chloral Hydrate',
    baseDiff: 10,
    resistAttr: 'HLT',
    onset: '15 min (4 HLT checks @ 15m intervals)',
    duration: 'Hours',
    effect: '4 Diff 10 HLT checks at 15-min intervals; cumulative sedation/unconsciousness.',
    addiction: 'None',
  },
  {
    id: 'lsd',
    name: 'LSD (Hallucinogen)',
    baseDiff: 10,
    resistAttr: 'HLT',
    onset: '10 min (4 HLT checks @ 10m intervals)',
    duration: '6–12 hr',
    effect: '4 Diff 10 HLT checks at 10-min intervals; severe sensory distortion & hallucinations.',
    addiction: '4/1',
  },
  {
    id: 'heroin',
    name: 'Heroin (Opioid)',
    baseDiff: 12,
    resistAttr: 'HLT',
    onset: 'HLT min (2 HLT checks @ HLT min)',
    duration: 'Wears off like NL',
    effect: '2 Diff 12 HLT checks at HLT-min intervals; +1 WIL pain tolerance vs all damage & −2 AWR per fail.',
    addiction: '12/1',
  },
  {
    id: 'venom1',
    name: 'Venom 1 (Hemotoxic / Rattlesnake)',
    baseDiff: 8,
    resistAttr: 'HLT',
    onset: 'HLT min (5 HLT checks, doubling interval)',
    duration: 'Heals as Lethal',
    effect: '5 Diff 8 HLT checks at doubling HLT-min intervals; +1 lethal impairment at bite site & Ev. Fatal roll per fail.',
    addiction: 'None',
  },
  {
    id: 'venom2',
    name: 'Venom 2 (Neurotoxin / Cobra)',
    baseDiff: 10,
    resistAttr: 'HLT',
    onset: 'HLT min (5 HLT checks, doubling interval)',
    duration: 'Heals as Lethal',
    effect: '5 Diff 10 HLT checks at doubling HLT-min intervals; +1 overall lethal impairment & Ev. Fatal roll (requires antivenin/modern med).',
    addiction: 'None',
  },
  {
    id: 'tvdrug',
    name: 'TV Drug (Instant Knockout)',
    baseDiff: 12,
    resistAttr: 'HLT',
    onset: 'Instant (1 HLT check)',
    duration: 'Recovers as Exertion',
    effect: 'Instant Diff 12 HLT check; penalty to all rolls = fail margin (pass out if > WIL; stop breathing if > 2× HLT).',
    addiction: 'None',
  },
  // ── DREAMTIME HERBS (pp. 11–12) ────────────────────────────────────────────
  {
    id: 'dt_stip_grass',
    name: 'Stip Grass [Dreamtime]',
    baseDiff: 4,
    resistAttr: 'HLT',
    onset: 'Find Diff 4 (1 hr search)',
    duration: 'Immediate dressing',
    effect: 'Crushed stems slow bleeding and grant −1 Diff to First Aid checks.',
    addiction: 'None',
  },
  {
    id: 'dt_bac_grass',
    name: 'Bac Grass [Dreamtime]',
    baseDiff: 5,
    resistAttr: 'HLT',
    onset: 'Find Diff 5 (1 hr search)',
    duration: '1 day (reapply daily)',
    effect: 'Bound onto a wound to add +1 effective HLT for natural healing rolls.',
    addiction: 'None',
  },
  {
    id: 'dt_marion_berries',
    name: 'Marion Berries [Dreamtime]',
    baseDiff: 7,
    resistAttr: 'HLT',
    onset: 'Find Diff 7 (4 hr search)',
    duration: 'Brief / All night',
    effect: 'Fresh: +1 AGL briefly; dried tea: stay awake all night. Crash: −1 AWR until next sunrise/sunset.',
    addiction: 'Mild',
  },
  {
    id: 'dt_shaktbane',
    name: 'Shaktbane [Dreamtime]',
    baseDiff: 9,
    resistAttr: 'WIL',
    onset: 'Find Diff 9 (4 hr search)',
    duration: 'While fresh fern carried',
    effect: '+2 Diff to all magic cast by or against carrier; −2 Diff when coercing unwholesome shakt.',
    addiction: 'None',
  },
  {
    id: 'dt_fire_eyes',
    name: 'Fire Eyes [Dreamtime]',
    baseDiff: 9,
    resistAttr: 'WIL',
    onset: 'Find Diff 9 (4 hr search)',
    duration: 'Until sunset',
    effect: 'Tossed into fire: fire shakt reveals events within sight of any fire <1 day’s walk away, OR ignites 1 touched object before sunset.',
    addiction: 'None',
  },
  {
    id: 'dt_gonzoroot',
    name: 'Gonzoroot [Dreamtime]',
    baseDiff: 8,
    resistAttr: 'WIL',
    onset: 'Find Diff 8 (4 hr search)',
    duration: 'Combat / Vision trance',
    effect: 'Grants Pain Tolerance (or upgrades existing Pain Tolerance to work vs lethal), +2 Initiative (+1 extra action/turn), all skills at +2 Diff, visions of living & dead; overuse risks permanent possession.',
    addiction: 'Risk of possession',
  },
  {
    id: 'dt_visionroot',
    name: 'Visionroot [Dreamtime]',
    baseDiff: 8,
    resistAttr: 'HLT',
    onset: 'Find Diff 8 (4 hr search)',
    duration: 'Astral spirit walk',
    effect: 'Induces astral spirit walk; AWR task (Diff 10+) for vision info, then Diff 8 HLT task or suffer +1 lethal impairment per point failed.',
    addiction: 'None',
  },
  // ── APOCALYPSE ENHANCERS (pp. 46, 81) ──────────────────────────────────────
  {
    id: 'ap_mana_root',
    name: 'Mana Root [Apocalypse]',
    baseDiff: 10,
    resistAttr: 'HLT',
    onset: '10 sec',
    duration: '1 hour (+~1 day crash)',
    effect: '+5 POW for 1 hour (all magic/psionics); crash caps POW at −1 below normal for ~1 day. Storm-grown roots may trigger an imprinted power.',
    addiction: 'Moderate',
  },
  {
    id: 'ap_cacao',
    name: 'Cacao Beans [Apocalypse]',
    baseDiff: 8,
    resistAttr: 'WIL',
    onset: 'Minutes',
    duration: 'Hours',
    effect: 'Addictive power-enhancing stimulant favored by paranormal users; Dependence disadvantage risk on regular use.',
    addiction: 'Dependence risk',
  },
];

export function calcAccelerationHazard(inp: {
  gs: number;
  durationSec: number;
  hlt: number;
  wilApt: number;
  hasAccelTol: boolean;
  turnMode: number;
  turnDeg: 0 | 15 | 30 | 60 | 90;
}) {
  // CORPS Expansion p. 15: Turn Gs from Turn Mode
  const tm = Math.max(0, Number(inp.turnMode) || 0);
  const turnGs =
    inp.turnDeg === 15
      ? Math.max(0, tm / 10 - 2)
      : inp.turnDeg === 30
        ? tm / 10
        : inp.turnDeg === 60
          ? tm / 10 + 2
          : inp.turnDeg === 90
            ? tm / 10 + 4
            : 0;

  const totalGs = r(Math.max(0, Number(inp.gs) || 0) + turnGs, 1);
  const dur = Math.max(1, Number(inp.durationSec) || 10);
  // Diff starts at ceil(Gs), increases +1 every 10s after the first 10s
  const intervals = Math.max(1, Math.ceil(dur / 10));
  const initialDiff = Math.ceil(totalGs);
  const peakDiff = initialDiff + (intervals - 1);
  const effHlt = Math.max(1, Math.round(inp.hlt)) + (inp.hasAccelTol ? Math.round(inp.wilApt) : 0);
  const initialRoll = corpsRollTarget(effHlt, initialDiff);
  const peakRoll = corpsRollTarget(effHlt, peakDiff);
  const failByPeak = Math.max(0, peakDiff - effHlt);
  const blackoutSec = failByPeak > 0 ? 10 * Math.pow(2, Math.min(10, failByPeak - 1)) : 0;
  const lethalWarning = failByPeak > effHlt;

  return {
    turnGs: r(turnGs, 1),
    totalGs,
    intervals,
    initialDiff,
    peakDiff,
    effHlt,
    initialRoll,
    peakRoll,
    blackoutSec,
    lethalWarning,
  };
}

export function calcRadiationHazard(inp: { rads: number; hlt: number; currentHltAfterLoss?: number }) {
  const rads = Math.max(0, Number(inp.rads) || 0);
  const hlt = Math.max(1, Math.round(Number(inp.hlt) || 4));
  const curHlt = Math.max(0, Math.min(hlt, Math.round(Number(inp.currentHltAfterLoss ?? Math.max(0, hlt - 1)))));

  // CORPS Expansion pp. 16–18: 10..100 rads → Diff 1..10; 200 → 11; 400 → 12; doubles per +1 above 100
  let hltDiff = 0;
  if (rads >= 10 && rads <= 100) {
    hltDiff = Math.ceil(rads / 10);
  } else if (rads > 100) {
    hltDiff = 10 + Math.ceil(Math.log2(rads / 100));
  }

  const roll = corpsRollTarget(hlt, hltDiff);
  // Expansion pp. 17–18: Three separate HLT checks (Sickness, Cancer, Mutagenic).
  // Severity is determined by the DIE ROLL FAILURE MARGIN (roll - target): 1–2 Minor/Slight, 3–4 Major/Serious, 5+ Fatal/Deadly.
  const maxPossibleDieFail =
    hltDiff === 0 || roll.diffDelta <= 0
      ? 0
      : roll.target !== null
        ? Math.max(0, 10 - roll.target)
        : 10;

  const cancerApLostFor1Hlt = Math.max(1, hlt * hlt - curHlt * curHlt);
  const cancerTherapyCostCr = cancerApLostFor1Hlt * 1000;

  const describeForFailMargin = (margin: number) => {
    if (margin <= 0) return { sickness: 'Resisted', cancer: 'Resisted', mutagenic: 'Resisted' };
    if (margin >= 5) {
      return {
        sickness: 'Fatal Radiation Sickness (Death in days)',
        cancer: 'Deadly Cancer (−1 HLT / 3 mo)',
        mutagenic: 'Serious Mutations (self & offspring)',
      };
    }
    if (margin >= 3) {
      return {
        sickness: 'Major Sickness (2d10 days incapacitated)',
        cancer: 'Serious Cancer (−1 HLT / 6 mo)',
        mutagenic: 'Major Genetic Damage',
      };
    }
    return {
      sickness: 'Slight Sickness (1d10 days at half stats)',
      cancer: `Minor Cancer (−1 HLT / yr; therapy ${cancerTherapyCostCr.toLocaleString()} Cr per AP lost)`,
      mutagenic: 'Minor Hereditary Mutation',
    };
  };

  const worstCase = describeForFailMargin(maxPossibleDieFail);

  return {
    rads,
    hltDiff,
    roll,
    maxPossibleDieFail,
    cancerApLostFor1Hlt,
    cancerTherapyCostCr,
    sickness:
      hltDiff === 0
        ? 'None (<10 rads)'
        : roll.diffDelta <= 0
          ? 'Auto-Resisted (HLT ≥ Diff)'
          : `Roll 1d10 vs ${roll.label} · Fail 1–2: Slight | 3–4: Major | 5+: Fatal (max possible fail: ${maxPossibleDieFail})`,
    cancer:
      hltDiff === 0
        ? 'Negligible'
        : roll.diffDelta <= 0
          ? 'Auto-Resisted'
          : `Fail 1–2: Minor (−1 HLT/yr) | 3–4: Serious (−1/6mo) | 5+: Deadly (−1/3mo) · Therapy: ${cancerTherapyCostCr.toLocaleString()} Cr (${cancerApLostFor1Hlt} AP lost)`,
    mutagenic:
      hltDiff === 0
        ? 'None'
        : roll.diffDelta <= 0
          ? 'Auto-Resisted'
          : 'Fail 1–2: Minor Hereditary | 3–4: Major Genetic | 5+: Serious Mutations',
    worstCase,
    describeForFailMargin,
  };
}

export function calcGravityHazard(inp: {
  gravityG: number;
  str: number;
  weightKg: number;
  carriedKg: number;
  gravSkill: number; // Zero-G or High-G Movement skill
  wil: number;
}) {
  const g = Math.max(0, Number(inp.gravityG) || 0);
  const str = Math.max(1, Math.round(Number(inp.str) || 4));
  const bodyKg = Math.max(1, Number(inp.weightKg) || 70);
  const carried = Math.max(0, Number(inp.carriedKg) || 0);
  const skill = Math.max(0, Math.round(Number(inp.gravSkill) || 0));
  const wil = Math.max(1, Math.round(Number(inp.wil) || 4));
  const strSq = str * str;

  if (g < 0.99) {
    // Low / Zero Gravity (Expansion pp. 18–20): +1 penalty per -0.1G, reduced point-for-point by Zero-G skill
    const isZeroG = g <= 0.05;
    const rawPenalty = Math.min(10, Math.max(1, Math.round((1 - g) * 10)));
    const netActionPenalty = Math.max(0, rawPenalty - skill);
    const effectiveCarryCapKg = g <= 0.01 ? Infinity : Math.round(strSq / g);
    // Space Sickness applies only in true Zero-G (Exp p. 20)
    const spaceSicknessRoll = isZeroG ? corpsRollTarget(wil, 6) : null;
    return {
      mode: isZeroG ? ('zero_g' as const) : ('low_g' as const),
      rawPenalty,
      netActionPenalty,
      extraEncumbranceKg: 0,
      totalEffectiveLoadKg: r(carried * g, 1),
      effectiveCarryCapKg,
      spaceSicknessRoll,
      summary:
        isZeroG && spaceSicknessRoll
          ? `Zero-G: Raw −${rawPenalty} penalty (net −${netActionPenalty} with skill ${skill}). Space Sickness: WIL vs Diff 6 (${spaceSicknessRoll.label}).`
          : `Low-G (${g}G): Raw −${rawPenalty} penalty (net −${netActionPenalty}). Full carry cap rises to ${effectiveCarryCapKg} kg.`,
    };
  }

  if (g > 1.01) {
    // High Gravity (Expansion pp. 20–21): Permanent encumbrance = weightKg * (G - 1) + carriedKg * G
    const extraEncumbranceKg = r(bodyKg * (g - 1), 1);
    const totalEffectiveLoadKg = r(extraEncumbranceKg + carried * g, 1);
    let rawEncPen = 0;
    if (totalEffectiveLoadKg <= strSq * 0.25) rawEncPen = 0;
    else if (totalEffectiveLoadKg <= strSq * 0.5) rawEncPen = 1;
    else if (totalEffectiveLoadKg <= strSq) rawEncPen = 2;
    else if (totalEffectiveLoadKg <= strSq * 2) rawEncPen = 4;
    else if (totalEffectiveLoadKg <= strSq * 3) rawEncPen = 6;
    else if (totalEffectiveLoadKg <= strSq * 4) rawEncPen = 8;
    else if (totalEffectiveLoadKg <= strSq * 5) rawEncPen = 10;
    else rawEncPen = 12;

    const netActionPenalty = Math.max(0, rawEncPen - skill);
    return {
      mode: 'high_g' as const,
      rawPenalty: rawEncPen,
      netActionPenalty,
      extraEncumbranceKg,
      totalEffectiveLoadKg,
      effectiveCarryCapKg: strSq,
      spaceSicknessRoll: null,
      summary: `High-G (${g}G): +${extraEncumbranceKg} kg body load → ${totalEffectiveLoadKg} kg total (raw −${rawEncPen}, net −${netActionPenalty} w/ High-G skill ${skill}).`,
    };
  }

  return {
    mode: 'normal_g' as const,
    rawPenalty: 0,
    netActionPenalty: 0,
    extraEncumbranceKg: 0,
    totalEffectiveLoadKg: carried,
    effectiveCarryCapKg: strSq,
    spaceSicknessRoll: null,
    summary: 'Standard 1.0G Earth gravity — no gravity penalty.',
  };
}

// ── 7. RECOIL, AUTOFIRE, SPRAY FIRE & SHOTGUNS (CORPS BASIC pp. 62–64) ───────

export type RecoilStance = 'one_hand' | 'two_hands' | 'tripod' | 'fixed_mount';
export type ShotgunGauge = '410ga' | '20ga' | '16ga' | '12ga' | '10ga' | '8ga' | '4ga';
export type ShotgunPellet = '00_buck' | 'num2_buck' | 'num4_buck' | 'birdshot';

export function calcAutofireAndShotgun(inp: {
  mode: 'single_recoil' | 'autofire' | 'spray_fire' | 'shotgun';
  skillLevel: number;
  baseShotDiff: number;
  weaponDv: number;
  weaponRm: number;
  rangeDiff: number;
  str: number;
  stance: RecoilStance;
  recoilless?: boolean;
  shotsFired: number;
  changeTarget?: boolean;
  sprayHexes?: number;
  braced?: boolean;
  targetProneOrCoverMod?: number;
  shotgunGauge: ShotgunGauge;
  shotgunPellet: ShotgunPellet;
}) {
  const skill = Math.round(Number(inp.skillLevel) || 0);
  const baseDiff = Math.max(0, Math.round(Number(inp.baseShotDiff) || 0));
  const dv = Math.max(0, Math.round(Number(inp.weaponDv) || 0));
  const str = Math.max(1, Math.round(Number(inp.str) || 4));
  const shots = Math.max(1, Math.round(Number(inp.shotsFired) || 1));

  // CORPS Basic p. 63: Recoil per shot = floor(DV / effectiveSTR), max +1 on fixed mount, 0 if recoilless
  let recoilPerShot = 0;
  if (!inp.recoilless) {
    if (inp.stance === 'fixed_mount') {
      recoilPerShot = Math.min(1, Math.floor(dv / (str * 3)));
    } else {
      const effStr = inp.stance === 'tripod' ? str * 3 : inp.stance === 'two_hands' ? str * 2 : str;
      recoilPerShot = Math.floor(dv / Math.max(1, effStr));
    }
  }

  // Single / Semi-auto consecutive shot penalties (CORPS Basic p. 63):
  // Recoilless weapons avoid recoil & consecutive action penalty on the SAME target,
  // but changing targets still incurs the +2 consecutive action penalty.
  const consecTargetPen = inp.changeTarget ? 2 : 0;
  const semiAutoSteps = Array.from({ length: Math.min(10, shots) }, (_, idx) => {
    const shotNum = idx + 1;
    const pen = idx === 0 ? 0 : idx * recoilPerShot + consecTargetPen;
    const diff = baseDiff + pen;
    return { shotNum, pen, diff, roll: corpsRollTarget(skill, diff) };
  });

  // Autofire burst (3+ rounds, Basic p. 63):
  // First round at baseDiff; remaining (shots - 1) fired as group at baseDiff + floor(((shots - 1) * recoilPerShot) / 2)
  const burstExtraRounds = Math.max(0, shots - 1);
  const totalBurstRecoil = burstExtraRounds * recoilPerShot;
  const burstGroupPen = Math.floor(totalBurstRecoil / 2);
  const burstFirstRoll = corpsRollTarget(skill, baseDiff);
  const burstGroupDiff = baseDiff + burstGroupPen;
  const burstGroupRoll = corpsRollTarget(skill, burstGroupDiff);
  const burstAutoExtraHits =
    burstExtraRounds <= 0
      ? 0
      : burstGroupRoll.diffDelta <= 0
        ? Math.min(burstExtraRounds, Math.abs(burstGroupRoll.diffDelta) + 1)
        : 0;

  // Spray Fire (Basic p. 64):
  // Min hexes = max(1, rangeDiff - effectiveRm); bullets/hex = floor(shots / hexes)
  // Spray Skill = min(bulletsPerHex, skill) - rangeDiff; Target Diff = 0 + prone/cover mod
  const effRm = Math.round(Number(inp.weaponRm) || 0) + (inp.braced ? 1 : 0);
  const rangeDiff = Math.max(0, Math.round(Number(inp.rangeDiff) || 0));
  const minSprayHexes = Math.max(1, rangeDiff - effRm);
  const actualSprayHexes = Math.max(minSprayHexes, Math.round(Number(inp.sprayHexes) || minSprayHexes));
  const bulletsPerHex = Math.floor(shots / actualSprayHexes);
  const spraySkill = Math.min(bulletsPerHex, skill) - rangeDiff;
  const sprayTargetDiff = Math.max(0, Math.round(Number(inp.targetProneOrCoverMod) || 0));
  const sprayRoll = corpsRollTarget(spraySkill, sprayTargetDiff);

  // Shotgun Pellets (Basic p. 63):
  const gaugeBonusMap: Record<ShotgunGauge, number> = {
    '410ga': -2,
    '20ga': -1,
    '16ga': 0,
    '12ga': 0,
    '10ga': 1,
    '8ga': 1,
    '4ga': 2,
  };
  const pelletBonusMap: Record<ShotgunPellet, number> = {
    '00_buck': 0,
    num2_buck: 1,
    num4_buck: 2,
    birdshot: 3,
  };
  const shotgunBaseRoll = corpsRollTarget(skill, baseDiff);
  const shotgunMod = (gaugeBonusMap[inp.shotgunGauge] || 0) + (pelletBonusMap[inp.shotgunPellet] || 0);
  // Mod alters the die roll target needed (not skill vs diff directly)
  const shotgunEffectiveTarget =
    shotgunBaseRoll.diffDelta <= 0
      ? 11 + Math.abs(shotgunBaseRoll.diffDelta) * 2 + shotgunMod
      : shotgunBaseRoll.target !== null
        ? Math.max(0, shotgunBaseRoll.target + shotgunMod)
        : 0;

  return {
    recoilPerShot,
    semiAutoSteps,
    burstExtraRounds,
    burstGroupPen,
    burstFirstRoll,
    burstGroupDiff,
    burstGroupRoll,
    burstAutoExtraHits,
    minSprayHexes,
    actualSprayHexes,
    bulletsPerHex,
    spraySkill,
    sprayTargetDiff,
    sprayRoll,
    shotgunBaseRoll,
    shotgunMod,
    shotgunEffectiveTarget,
  };
}

/**
 * CORPS Basic p. 63 Shotgun Pellet Hits for a given 1d10 roll vs effective target:
 * - Roll === effectiveTarget => 0 solid + 1 grazing hit
 * - Roll < effectiveTarget => (effectiveTarget - roll) solid hits + 1 grazing hit
 * - Roll > effectiveTarget => 0 hits
 */
export function calcShotgunHitsForRoll(
  effectiveTarget: number,
  roll: number
): { solidHits: number; grazingHits: number; totalHits: number } {
  const t = Math.round(Number(effectiveTarget) || 0);
  const rVal = Math.round(Number(roll) || 10);
  if (t <= 0 || rVal > t) return { solidHits: 0, grazingHits: 0, totalHits: 0 };
  const solidHits = Math.max(0, t - rVal);
  return { solidHits, grazingHits: 1, totalHits: solidHits + 1 };
}

// ── 8. MELEE COMBAT CALCULATOR (CORPS BASIC pp. 56–60) ───────────────────────

export type MeleeManeuver =
  | 'normal_strike'
  | 'grab'
  | 'throw'
  | 'pin'
  | 'feint'
  | 'lethal_blow'
  | 'called_block'
  | 'moving_attack';

export function calcMeleeCombat(inp: {
  attackerSkill: number;
  attackerStr: number;
  attackerAgl: number;
  attackerWeaponLen: number;
  attackerWeaponDvBonus: number;
  attackerWeaponSkillMod: number;
  defenderBaseDef: number;
  defenderWeaponLen: number;
  defenderDodge: boolean;
  defenderDodgeLvl: number;
  defenderBlock: boolean;
  defenderBlockLvl: number;
  defenderShieldBonus: number;
  maneuver: MeleeManeuver;
  calledShotPen: number;
  offHand: boolean;
  isUnarmed: boolean;
  isLethalWeapon: boolean;
  attackerMoveMs: number;
  targetSpeedMs: number;
  /** Optional unarmed Punch DV (including Martial Arts / traits) when isUnarmed is true */
  unarmedBaseDv?: number;
}) {
  const atkSkill = Math.round(Number(inp.attackerSkill) || 0);
  const str = Math.max(1, Math.round(Number(inp.attackerStr) || 4));
  const strApt = Math.round(str / 4);
  const aglApt = Math.round(Math.max(1, Math.round(Number(inp.attackerAgl) || 4)) / 4);

  // Basic p. 57: Weapon Length difference
  // Longer weapon gets Initiative advantage equal to length difference (and defender with longer weapon can strike first on approach)
  const lenDiff = Math.round(Number(inp.attackerWeaponLen) || 1) - Math.round(Number(inp.defenderWeaponLen) || 1);
  const lengthInitMod = lenDiff;

  // Defender total Defense Difficulty (Basic pp. 56–59)
  let defenseDiff = Math.max(0, Math.round(Number(inp.defenderBaseDef) || 3));
  if (inp.defenderDodge) defenseDiff += Math.max(0, Math.round(Number(inp.defenderDodgeLvl) || 0));
  if (inp.defenderBlock) defenseDiff += Math.max(0, Math.round(Number(inp.defenderBlockLvl) || 0)) + Math.max(0, Math.round(Number(inp.defenderShieldBonus) || 0));

  // Maneuver modifiers (Basic pp. 56–60)
  let maneuverDiff = 0;
  let maneuverNote = '';
  // CORPS Basic p. 45: Armed melee adds weapon DV bonus to pure STR Aptitude (round(STR/4));
  // Unarmed strikes use Punch DV (which includes Martial Arts skill / unarmed traits if supplied).
  const baseStrikeDv =
    inp.isUnarmed && inp.unarmedBaseDv !== undefined && Number.isFinite(Number(inp.unarmedBaseDv))
      ? Math.max(0, Math.round(Number(inp.unarmedBaseDv)))
      : strApt;
  let damageDv = Math.max(1, baseStrikeDv + Math.round(Number(inp.attackerWeaponDvBonus) || 0));
  let damageTypeLabel = inp.isLethalWeapon ? 'Lethal' : inp.isUnarmed ? 'Non-Lethal' : 'Combination';
  let owSelfDamageNl = 0;

  switch (inp.maneuver) {
    case 'grab':
      maneuverDiff = 0;
      maneuverNote = 'Grab (Basic p. 56): Success holds target; target must win STR/AGL contest to break free. +1 Diff per target AGL Apt if moving.';
      damageDv = 0;
      break;
    case 'throw':
      maneuverDiff = 1;
      maneuverNote = `Throw (Basic p. 56 / Exp p. 11): Throws target up to STR Apt (${strApt}m) or half moving speed (${r(Math.max(0, inp.targetSpeedMs) / 2, 1)}m) — impact uses Falling Table DV.`;
      damageDv = Math.max(1, Math.ceil(Math.sqrt(Math.max(1, strApt))));
      damageTypeLabel = 'Fall Impact (Comb.)';
      break;
    case 'pin':
      maneuverDiff = 2;
      maneuverNote = 'Pin (Basic p. 56): Immobilizes grabbed target; requires STR vs STR contest to escape.';
      damageDv = 0;
      break;
    case 'feint':
      maneuverDiff = 0;
      maneuverNote = 'Feint (Basic p. 59): Opposed melee/AWR roll; margin of success reduces Difficulty of your next attack against this foe.';
      damageDv = 0;
      break;
    case 'lethal_blow':
      maneuverDiff = 2;
      if (inp.isUnarmed) {
        damageTypeLabel = 'Combination (or Lethal)';
        owSelfDamageNl = strApt;
        maneuverNote = `Lethal Blow Unarmed (Basic p. 58): +2 Diff; attacker takes "Ow!" self-damage = STR Apt (${strApt} NL) to striking limb unless using weapon/hand armor.`;
      } else {
        damageDv += 1;
        maneuverNote = 'Lethal / Increased-Damage Blow (Basic p. 58): +2 Diff for +1 DV (or lethal conversion).';
      }
      break;
    case 'called_block':
      maneuverDiff = 2;
      maneuverNote = 'Called Block / Parry (Basic p. 58): +2 Diff to deflect weapon aside or strike attacking limb directly.';
      break;
    case 'moving_attack': {
      const moveBonus = Math.floor(Math.max(0, Number(inp.attackerMoveMs) || 0) / 3);
      const movePen = Math.ceil(Math.sqrt(Math.max(0, Number(inp.attackerMoveMs) || 0)));
      maneuverDiff = movePen;
      damageDv += moveBonus;
      maneuverNote = `Moving Attack (Basic p. 59): +${movePen} Diff from speed, +${moveBonus} DV (+1 per 3 m/s).`;
      break;
    }
    default:
      maneuverNote = 'Standard melee strike. Exact success = Graze (1 DV); Margin 1 = half DV (round up); Margin 2+ = full DV.';
      break;
  }

  const offHandPen = inp.offHand ? 2 : 0;
  const calledShotPen = Math.max(0, Math.round(Number(inp.calledShotPen) || 0));
  const effectiveSkill = atkSkill + Math.round(Number(inp.attackerWeaponSkillMod) || 0);
  const totalDiff = Math.max(0, defenseDiff + maneuverDiff + calledShotPen + offHandPen);
  const roll = corpsRollTarget(effectiveSkill, totalDiff);

  return {
    effectiveSkill,
    defenseDiff,
    maneuverDiff,
    totalDiff,
    lengthInitMod,
    damageDv,
    damageTypeLabel,
    owSelfDamageNl,
    maneuverNote,
    aglApt,
    strApt,
    roll,
  };
}

// ── 9. EXPLOSIONS, KNOCKBACK, DEAFENING & UNDERWATER (EXPANSION pp. 13–14) ───

export function calcExplosionHazard(inp: {
  blastDv: number;
  distanceM: number;
  underwater: boolean;
  stance: 'standing' | 'kneeling' | 'prone';
  targetAglApt: number;
  targetArmorSoak: number;
}) {
  const baseDv = Math.max(0, Math.round(Number(inp.blastDv) || 0));
  const dist = Math.max(0, Number(inp.distanceM) || 0);
  const aglApt = Math.max(0, Math.round(Number(inp.targetAglApt) || 1));
  const rangeBand = dist <= 0 ? 0 : Math.ceil(Math.sqrt(dist));

  // Normal air blast: halves per range band (CORPS Basic p. 70)
  // Underwater (Expansion p. 14):
  // - Shockwave (NL): halved every 2 range steps (floor(rangeBand / 2))
  // - Fragmentation (Lethal): halved every range step at 2× actual distance
  let shockwaveNlDv = 0;
  let fragLethalDv = 0;
  if (inp.underwater) {
    shockwaveNlDv = Math.floor(baseDv / Math.pow(2, Math.floor(rangeBand / 2)));
    const doubleDistBand = dist <= 0 ? 0 : Math.ceil(Math.sqrt(dist * 2));
    fragLethalDv = Math.floor(baseDv / Math.pow(2, doubleDistBand));
  } else {
    const dvAtBand = Math.floor(baseDv / Math.pow(2, rangeBand));
    shockwaveNlDv = dvAtBand;
    fragLethalDv = dvAtBand;
  }

  const maxListedDv = Math.max(shockwaveNlDv, fragLethalDv);
  // Knockback (Expansion p. 14): distance = sqrt(listed DV before armor); kneeling ×0.5, prone ×0.1
  const rawKbM = Math.sqrt(Math.max(0, maxListedDv));
  const stanceMult = inp.stance === 'prone' ? 0.1 : inp.stance === 'kneeling' ? 0.5 : 1;
  const knockbackM = r(rawKbM * stanceMult, 1);

  // Knockback impact treated as a fall of equivalent distance reduced by AGL Aptitude
  const kbBand = knockbackM < 1 ? 0 : Math.ceil(Math.sqrt(knockbackM));
  const knockbackImpactDv = knockbackM < 1 ? 0 : Math.max(0, kbBand - aglApt);

  // Deafening (Expansion p. 14): anyone taking ANY damage rolls 1d10 = minutes at +2 Hearing AWR, then same duration at +1
  const deafeningTriggered = maxListedDv > Math.max(0, Math.round(Number(inp.targetArmorSoak) || 0));

  return {
    rangeBand,
    shockwaveNlDv,
    fragLethalDv,
    maxListedDv,
    knockbackM,
    knockbackImpactDv,
    deafeningTriggered,
    deafeningRule: deafeningTriggered
      ? 'Roll 1d10: +2 Hearing AWR Diff for that many minutes, then +1 Diff for an equal period before recovery.'
      : 'No blast damage penetrates armor — no deafening roll required.',
  };
}

// ── 10. FEAR RATINGS & FEAR CHECKS (BASIC p. 114; EXPANSION pp. 28–29) ───────

export type WeaponFearSensitivity = 'desensitized' | 'normal' | 'sensitive';

/**
 * CORPS Rules Expansion p. 29 — Weapons and Fear Rating Modifier Table.
 * Adds to the wielder's base Fear Rating (and to WIL for intimidation/coercion).
 */
export function calcWeaponFearMod(dv: number, sensitivity: WeaponFearSensitivity = 'normal'): number {
  const d = Math.max(0, Math.round(Number(dv) || 0));
  if (d <= 0) return 0;
  let base: number; // 'normal' column
  if (d <= 1) base = -1;
  else if (d <= 4) base = 0;
  else if (d <= 9) base = 1;
  else if (d <= 16) base = 2;
  else if (d <= 25) base = 3;
  else if (d <= 36) base = 4;
  else if (d <= 49) base = 5;
  else if (d <= 64) base = 6;
  else base = 7;
  if (sensitivity === 'desensitized') return base - 1;
  if (sensitivity === 'sensitive') return base + 1;
  return base;
}

/**
 * Parse Toughness, Frailness, and Pain Tolerance from a character's Adv/Disads list.
 * Supports explicit multipliers ("Toughness (×0.7)"), level suffixes ("Toughness-3"),
 * and both AP-paid and SP-paid entries.
 */
export function parseToughnessAndPainTraits(
  advDisads: { name?: string; ap?: number; sp?: number }[] | undefined,
  wilApt: number
): {
  toughnessMult: number;
  toughnessLvls: number;
  frailnessLvls: number;
  hasPainTolerance: boolean;
  painToleranceIgnore: number;
} {
  let mult = 1.0;
  let toughnessLvls = 0;
  let frailnessLvls = 0;
  let hasPainTolerance = false;
  let painToleranceIgnore = 0;

  for (const ad of advDisads || []) {
    const nm = (ad.name || '').trim().toLowerCase();
    if (!nm) continue;
    const totalPts = Math.abs(Number(ad.ap) || 0) + Math.abs(Number(ad.sp) || 0);

    if (nm.includes('toughness')) {
      const multMatch = nm.match(/[×x]\s*(0?\.\d+)/i);
      const lvlMatch = nm.match(/toughness[-\s]*(\d+)/i);
      if (multMatch) {
        const parsedMult = Number(multMatch[1]);
        if (parsedMult > 0 && parsedMult < 1) {
          const lvls = Math.max(1, Math.round((1 - parsedMult) / 0.1));
          toughnessLvls += lvls;
          mult -= lvls * 0.1;
          continue;
        }
      }
      if (lvlMatch) {
        const lvls = Math.max(1, Number(lvlMatch[1]));
        toughnessLvls += lvls;
        mult -= lvls * 0.1;
      } else {
        // CORPS Basic p. 27: Toughness costs 5 AP or SP per level (−0.1 mult each, min ×0.1 = max 9 levels)
        const lvls = totalPts > 0 ? Math.max(1, Math.min(9, Math.round(totalPts / 5))) : 1;
        toughnessLvls += lvls;
        mult -= lvls * 0.1;
      }
    } else if (nm.includes('frailness')) {
      const multMatch = nm.match(/[×x]\s*(1\.\d+|[2-9](?:\.\d+)?)/i);
      const lvlMatch = nm.match(/frailness[-\s]*(\d+)/i);
      if (multMatch) {
        const parsedMult = Number(multMatch[1]);
        if (parsedMult > 1) {
          const lvls = Math.max(1, Math.round((parsedMult - 1) / 0.1));
          frailnessLvls += lvls;
          mult += lvls * 0.1;
          continue;
        }
      }
      if (lvlMatch) {
        const lvls = Math.max(1, Number(lvlMatch[1]));
        frailnessLvls += lvls;
        mult += lvls * 0.1;
      } else {
        // CORPS Basic p. 22: Each level of Frailness grants 5 AP or SP (+0.1 mult each)
        const lvls = totalPts > 0 ? Math.max(1, Math.round(totalPts / 5)) : 1;
        frailnessLvls += lvls;
        mult += lvls * 0.1;
      }
    } else if (nm.includes('pain tolerance')) {
      hasPainTolerance = true;
      const lvlMatch = nm.match(/pain\s*tolerance[-\s]*(\d+)/i);
      const lvls = lvlMatch ? Math.max(1, Number(lvlMatch[1])) : Math.max(1, Math.round((totalPts || 5) / 5));
      // CORPS Basic p. 6: WIL 1 has Aptitude 0; do not inflate WIL Apt 0 to 1
      painToleranceIgnore += Math.max(0, Math.round(Number(wilApt) || 0)) * lvls;
    }
  }

  return {
    toughnessMult: Math.max(0.1, Math.round(mult * 10) / 10),
    toughnessLvls,
    frailnessLvls,
    hasPainTolerance,
    painToleranceIgnore,
  };
}

export function calcCharacterOwnFearRating(
  sizeLevel: number,
  naturalDv: number,
  sizeToHitMod?: number,
  drawnWeaponFearMod = 0
): number {
  // CORPS Rules Expansion pp. 28–29:
  // Base Size FR uses Creature Size Modifier to hit: 0 -> 7, -1 -> 8, -2 -> 9, ..., +1 -> 6, ..., +6 -> 1.
  const s = Math.round(Number(sizeLevel) || 0);
  const resolvedHitMod =
    typeof sizeToHitMod === 'number' && Number.isFinite(sizeToHitMod)
      ? sizeToHitMod
      : s > 0
        ? -Math.floor(s / 2)
        : Math.abs(s);
  const sizeFr = Math.max(1, 7 - resolvedHitMod);
  let dvFr = 4;
  if (naturalDv >= 19) dvFr = 13;
  else if (naturalDv >= 16) dvFr = 12;
  else if (naturalDv >= 13) dvFr = 11;
  else if (naturalDv >= 10) dvFr = 10;
  else if (naturalDv >= 7) dvFr = 9;
  else if (naturalDv >= 4) dvFr = 8;
  else if (naturalDv >= 3) dvFr = 7;
  else if (naturalDv >= 2) dvFr = 6;
  else if (naturalDv >= 1) dvFr = 5;
  const baseFr = Math.max(sizeFr, dvFr);
  return Math.max(1, baseFr + Math.max(0, Math.round(Number(drawnWeaponFearMod) || 0)));
}

export function calcFearCheck(inp: {
  baseFearRating: number;
  sizeDoublings: number; // +1 per 2× human size (up to +5)
  quantityCount: number; // +1 per 2× quantity (up to +5)
  weaponDv?: number;     // Expansion p. 29: Weapons and Fear modifier by DV & sensitivity
  weaponSensitivity?: WeaponFearSensitivity;
  phobiaBonus?: number;  // Expansion p. 6: Phobia Psych Lim adds +1 Fear Rating
  emotionalSupport: boolean; // -1 if nearby emotional support
  mentalStrengthBonus: number; // Basic p. 114: Mental Strength Physical Ad adds to WIL
  wil: number;
}) {
  const base = Math.max(0, Math.round(Number(inp.baseFearRating) || 0));
  const sizeMod = Math.min(5, Math.max(0, Math.round(Number(inp.sizeDoublings) || 0)));
  const qty = Math.max(1, Math.round(Number(inp.quantityCount) || 1));
  const qtyMod = Math.min(5, Math.floor(Math.log2(qty)));
  const supportMod = inp.emotionalSupport ? -1 : 0;
  const phobiaMod = Math.max(0, Math.round(Number(inp.phobiaBonus) || 0));
  const weaponMod =
    inp.weaponDv && inp.weaponDv > 0
      ? calcWeaponFearMod(inp.weaponDv, inp.weaponSensitivity || 'normal')
      : 0;
  const totalFearRating = Math.max(1, base + weaponMod + sizeMod + qtyMod + phobiaMod + supportMod);
  const effWil = Math.max(1, Math.round(Number(inp.wil) || 4) + Math.max(0, Math.round(Number(inp.mentalStrengthBonus) || 0)));
  const roll = corpsRollTarget(effWil, totalFearRating);

  return {
    totalFearRating,
    effWil,
    sizeMod,
    qtyMod,
    weaponFr: weaponMod,
    supportMod,
    phobiaMod,
    roll,
    describeRollOutcome: (d10: number) => {
      if (roll.diffDelta <= 0) return { status: 'UNAFFECTED', detail: 'Automatic success — composed and rational.' };
      if (roll.target !== null && d10 <= roll.target) {
        return { status: 'UNAFFECTED', detail: `Rolled ${d10} ≤ ${roll.target} — overcame fear, acts normally.` };
      }
      const margin = roll.target !== null ? d10 - roll.target : d10;
      if (margin > effWil) {
        return {
          status: 'TERROR / PANIC!',
          detail: `Failed by ${margin} (> WIL ${effWil}): Frozen in terror, drops gear & flees at max speed, or attacks blindly (base defense only). Snap out on WIL Init out of sight (FR drops −1/sec).`,
        };
      }
      return {
        status: 'SHAKEN',
        detail: `Failed by ${margin} (≤ WIL ${effWil}): +${margin} Difficulty penalty on all actions (except further fright checks).`,
      };
    },
  };
}

// ── 11. AGING ROLLS (BASIC p. 16; EXPANSION pp. 3, 6) ────────────────────────

export function calcAgingRollParams(inp: {
  age: number;
  hlt: number;
  blockYears: 1 | 5;
  hasLongevity: boolean;
  shortLifespanLvls: number;
  isImmortal: boolean;
}) {
  const age = Math.max(1, Math.round(Number(inp.age) || 30));
  const hlt = Math.max(1, Math.round(Number(inp.hlt) || 4));
  const shortLvls = Math.max(0, Math.round(Number(inp.shortLifespanLvls) || 0));

  if (inp.isImmortal) {
    return {
      agingStartAge: Infinity,
      needsRoll: false,
      diff: 0,
      apSpLossOnFail: 0,
      roll: corpsRollTarget(hlt, 0),
      note: 'Immortal character does not make aging rolls.',
    };
  }

  // Short Lifespan halves start age per level (Exp p. 6); Longevity halves aging rate & loss (Exp p. 3)
  const agingStartAge = shortLvls > 0 ? Math.max(1, Math.round(30 / Math.pow(2, shortLvls))) : inp.hasLongevity ? 60 : 30;
  const effectiveAgeForTable = shortLvls > 0 ? age * Math.pow(2, shortLvls) : inp.hasLongevity ? Math.ceil(age / 2) : age;
  const needsRoll = age > agingStartAge;
  const diff = Math.ceil(effectiveAgeForTable / 5);
  const baseLoss = Math.ceil(effectiveAgeForTable / 10);
  const blockLoss = baseLoss * inp.blockYears;
  const apSpLossOnFail = inp.hasLongevity ? Math.max(1, Math.ceil(blockLoss / 2)) : blockLoss;
  const roll = corpsRollTarget(hlt, diff);

  return {
    agingStartAge,
    needsRoll,
    diff,
    apSpLossOnFail,
    roll,
    note: needsRoll
      ? `HLT (${hlt}) vs Diff ${diff} (ceil(${effectiveAgeForTable}/5)): Failure loses ${apSpLossOnFail} AP & ${apSpLossOnFail} SP${inp.blockYears === 5 ? ' (5-yr block)' : ''}. May take Frailness (−5 AP/lvl, max ×1.3) to offset AP loss.`
      : `Age ${age} ≤ ${agingStartAge} — no aging rolls required yet.`,
  };
}

export function getCoveredAgingYears(rolls: AgingRollEntry[]): Set<number> {
  const covered = new Set<number>();
  for (const entry of rolls) {
    const endYr = Math.floor(Number(entry.ageRolled) || 0);
    if (endYr <= 0) continue;
    const span = entry.blockYears === 5 ? 5 : 1;
    for (let y = Math.max(1, endYr - span + 1); y <= endYr; y++) {
      covered.add(y);
    }
  }
  return covered;
}

export function buildAgingRollPlan(inp: {
  age: number;
  agingStartAge: number;
  mode: 1 | 5;
  existingRolls: AgingRollEntry[];
}): Array<{ ageRolled: number; blockYears: 1 | 5 }> {
  const targetAge = Math.floor(Number(inp.age) || 0);
  if (!Number.isFinite(inp.agingStartAge) || targetAge <= inp.agingStartAge) return [];
  const startYr = Math.floor(inp.agingStartAge) + 1;
  const covered = getCoveredAgingYears(inp.existingRolls);
  const plan: Array<{ ageRolled: number; blockYears: 1 | 5 }> = [];

  if (inp.mode === 1) {
    for (let y = startYr; y <= targetAge; y++) {
      if (!covered.has(y)) plan.push({ ageRolled: y, blockYears: 1 });
    }
    return plan;
  }

  // Streamlined 5-year blocks starting right after agingStartAge (e.g., 31–35 @ 35, 36–40 @ 40)
  // Partial trailing or partially-covered spans fall back to individual 1-year rolls so every year is covered cleanly.
  let y = startYr;
  while (y <= targetAge) {
    const bracketEnd = y + 4;
    if (bracketEnd <= targetAge) {
      let anyCovered = false;
      for (let k = y; k <= bracketEnd; k++) {
        if (covered.has(k)) {
          anyCovered = true;
          break;
        }
      }
      if (!anyCovered) {
        plan.push({ ageRolled: bracketEnd, blockYears: 5 });
        y = bracketEnd + 1;
        continue;
      }
    }
    const endLoop = Math.min(targetAge, bracketEnd);
    for (let k = y; k <= endLoop; k++) {
      if (!covered.has(k)) plan.push({ ageRolled: k, blockYears: 1 });
    }
    y = endLoop + 1;
  }
  return plan;
}

export function executeAgingRoll(inp: {
  ageRolled: number;
  blockYears: 1 | 5;
  hlt: number;
  hasLongevity: boolean;
  shortLifespanLvls: number;
  isImmortal: boolean;
}): AgingRollEntry {
  const params = calcAgingRollParams({
    age: inp.ageRolled,
    hlt: inp.hlt,
    blockYears: inp.blockYears,
    hasLongevity: inp.hasLongevity,
    shortLifespanLvls: inp.shortLifespanLvls,
    isImmortal: inp.isImmortal,
  });

  let d1 = 0;
  let passed = false;
  let rollNote = '';

  if (params.roll.diffDelta <= 0) {
    passed = true;
    d1 = 0;
    rollNote = 'Auto-Pass (Diff ≤ HLT)';
  } else if (params.roll.diffDelta > 10) {
    d1 = Math.floor(Math.random() * 10) + 1;
    passed = false;
    rollNote = 'Impossible (Diff − HLT > 10)';
  } else if (params.roll.diffDelta >= 6) {
    d1 = Math.floor(Math.random() * 10) + 1;
    const target2 = 11 - 2 * (params.roll.diffDelta - 5);
    if (d1 === 1) {
      const d2 = Math.floor(Math.random() * 10) + 1;
      passed = d2 <= target2;
      rollNote = `Long Shot 1 → 2nd d10=${d2} vs ${target2}-`;
    } else {
      passed = false;
      rollNote = `Long Shot (needed 1, then ${target2}-)`;
    }
  } else {
    d1 = Math.floor(Math.random() * 10) + 1;
    passed = d1 <= (params.roll.target ?? 1);
  }

  return {
    id: `ag_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    ageRolled: Math.round(inp.ageRolled),
    blockYears: inp.blockYears,
    hltUsed: Math.max(1, Math.round(Number(inp.hlt) || 4)),
    diff: params.diff,
    roll: d1,
    passed,
    apSpLost: passed ? 0 : params.apSpLossOnFail,
    offsetWithFrailness: false,
    note: rollNote || undefined,
  };
}

// ── 12. EXPERIENCE, TRAINING & ASP AWARDS (BASIC pp. 123–124) ────────────────

export function calcTrainingAndAdvancement(inp: {
  mode: 'attribute' | 'primary_skill' | 'sub_skill' | 'trait_buyoff';
  currentLevel: number;
  targetLevel: number;
  costShift?: number;
  trainingTier: 1 | 2 | 3 | 4; // 1 = base (1 pt), 2 = 100Cr×lvl, 3 = 200/400Cr×lvl, 4 = 400/1600Cr×lvl
  totalAttrLevels?: number;
  totalSkillLevels?: number;
}) {
  const cur = Math.max(0, Math.round(Number(inp.currentLevel) || 0));
  const tgt = Math.max(cur + 1, Math.round(Number(inp.targetLevel) || cur + 1));
  const shift = Math.round(Number(inp.costShift) || 0);
  const tier = inp.trainingTier;

  let pointsNeeded = 0;
  let pool: 'AP' | 'SP' = 'SP';
  if (inp.mode === 'attribute') {
    pool = 'AP';
    pointsNeeded = Math.max(1, tgt * tgt - cur * cur);
  } else if (inp.mode === 'primary_skill') {
    pool = 'SP';
    const curEff = Math.max(0, cur + shift);
    const tgtEff = Math.max(0, tgt + shift);
    pointsNeeded = Math.max(1, tgtEff * tgtEff - curEff * curEff);
  } else if (inp.mode === 'sub_skill') {
    pool = 'SP';
    const curEff = Math.max(0, cur + shift);
    const tgtEff = Math.max(0, tgt + shift);
    pointsNeeded = Math.max(1, tgtEff * tgtEff - curEff * curEff);
  } else {
    pool = 'SP';
    pointsNeeded = Math.max(1, tgt - cur);
  }

  // Basic p. 124:
  // Base: 1 SP / 3 mo (25 hrs, 2 hr/wk) or 1 AP / 6 mo (50 hrs, 2 hr/wk)
  // Paid training multiplies points per period by tier (1..4), hours/wk = 2 * 2^(tier-1)
  // Cost per period: SP = 0 / 100 / 200 / 400 Cr × current level; AP = 0 / 100 / 400 / 1600 Cr × current level (quadruples)
  const hrsPerWeek = 2 * Math.pow(2, tier - 1);
  const periodMonths = pool === 'AP' ? 6 : 3;
  const ptsPerPeriod = tier;
  const periodsNeeded = Math.ceil(pointsNeeded / ptsPerPeriod);
  const totalMonths = periodsNeeded * periodMonths;
  const totalHours = pointsNeeded * (pool === 'AP' ? 50 : 25);

  const lvlBasis = Math.max(1, cur);
  const costPerPeriodCr =
    tier === 1
      ? 0
      : pool === 'AP'
        ? 100 * Math.pow(4, tier - 2) * lvlBasis
        : 100 * Math.pow(2, tier - 2) * lvlBasis;
  const totalCostCr = costPerPeriodCr * periodsNeeded;

  // High-point maintenance (Basic p. 124): 1 AP/6mo per 25 attr levels, 1 SP/3mo per 25 skill levels
  const maintApPer6Mo = Math.floor(Math.max(0, Number(inp.totalAttrLevels) || 0) / 25);
  const maintSpPer3Mo = Math.floor(Math.max(0, Number(inp.totalSkillLevels) || 0) / 25);

  return {
    pool,
    pointsNeeded,
    ptsPerPeriod,
    periodMonths,
    periodsNeeded,
    totalMonths,
    totalHours,
    hrsPerWeek,
    costPerPeriodCr,
    totalCostCr,
    maintApPer6Mo,
    maintSpPer3Mo,
  };
}

// ── 13. CYBERNETICS SURGERY, NANOTECH & ENVIRONMENT (EXPANSION pp. 30–35) ────

export type CyberQualityTier = 'poor' | 'low' | 'typical' | 'quality' | 'designer' | 'cutting_edge';

export const CYBER_QUALITY_TABLE: Record<
  CyberQualityTier,
  { label: string; fameText: string; apDelta: number; costKCrDelta: number }
> = {
  poor: { label: 'Poor Quality', fameText: 'Infamy Lvl 2', apDelta: -4, costKCrDelta: -8 },
  low: { label: 'Low Quality', fameText: 'Infamy Lvl 1', apDelta: -2, costKCrDelta: -4 },
  typical: { label: 'Typical', fameText: 'None', apDelta: 0, costKCrDelta: 0 },
  quality: { label: 'Quality', fameText: 'Fame Lvl 1', apDelta: 2, costKCrDelta: 4 },
  designer: { label: 'Designer', fameText: 'Fame Lvl 2', apDelta: 4, costKCrDelta: 8 },
  cutting_edge: { label: 'Cutting Edge', fameText: 'Fame Lvl 3', apDelta: 6, costKCrDelta: 12 },
};

export function calcCyberwareSurgery(inp: {
  implantAp: number;
  implantSp: number;
  existingAp?: number;
  existingSp?: number;
  techLevel: number; // Base TL 12; each TL above 12 reduces Surgery Impairment by 1
  nanotechSurgery: boolean; // +5 SP / +5 KCr -> heals as Non-Lethal, Diff 3 injection
  qualityTier: CyberQualityTier;
  cyberPsychosisDiscount: boolean; // -3 SP / -3 KCr (Causes Psych Lim = POW)
  unshieldedEnvWeaknesses: number; // 0..4 (Water, Dust, Cold, EMP) -> -3 SP / -3 KCr each, works on 5-
  surgeonFailMargin?: number; // 0 if passed; >0 yields 2 AP/SP Physical/Psych Lim per point failed
}) {
  const newAp = Math.max(0, Math.round(Number(inp.implantAp) || 0));
  const newSp = Math.max(0, Math.round(Number(inp.implantSp) || 0));
  const oldAp = Math.max(0, Math.round(Number(inp.existingAp) || 0));
  const oldSp = Math.max(0, Math.round(Number(inp.existingSp) || 0));
  const diffAp = Math.max(0, newAp - oldAp);
  const diffSp = Math.max(0, newSp - oldSp);

  const q = CYBER_QUALITY_TABLE[inp.qualityTier] || CYBER_QUALITY_TABLE.typical;
  const envCount = Math.max(0, Math.min(4, Math.round(Number(inp.unshieldedEnvWeaknesses) || 0)));
  const nanoSp = inp.nanotechSurgery ? 5 : 0;
  const psychosisSp = inp.cyberPsychosisDiscount ? -3 : 0;
  const envSp = -3 * envCount;

  const netAp = Math.max(0, diffAp + q.apDelta);
  const netSp = Math.max(1, diffSp + nanoSp + psychosisSp + envSp);
  const totalApSpForSurgery = Math.max(1, diffAp + diffSp);

  // Expansion p. 31: Table matches max(0, ceil(sqrt(AP+SP)) - 2), reduced by 1 per TL above 12
  const tlReduction = Math.max(0, Math.round(Number(inp.techLevel) || 12) - 12);
  const rawImp = Math.max(0, Math.ceil(Math.sqrt(totalApSpForSurgery)) - 2);
  const surgeryImpairment = Math.max(0, rawImp - tlReduction);

  const surgeryHours = inp.nanotechSurgery ? 0.1 : surgeryImpairment;
  const surgeryDiff = inp.nanotechSurgery ? 3 : Math.max(1, Math.floor(surgeryImpairment / 2));
  const damageType = inp.nanotechSurgery ? 'Non-Lethal (Nano-build)' : 'Lethal (Broken Bone rate — 4×)';

  // Cost: 2 KCr/AP + 1 KCr/SP + quality/nanotech/discount deltas (Basic p. 112 + Exp pp. 31–33)
  const totalCostKCr = Math.max(
    1,
    diffAp * 2 + diffSp + q.costKCrDelta + (inp.nanotechSurgery ? 5 : 0) + (inp.cyberPsychosisDiscount ? -3 : 0) - 3 * envCount
  );

  const failMargin = Math.max(0, Math.round(Number(inp.surgeonFailMargin) || 0));
  const failLimPoints = failMargin * 2;

  return {
    totalApSpForSurgery,
    netAp,
    netSp,
    totalCostKCr,
    rawImp,
    tlReduction,
    surgeryImpairment,
    surgeryHours,
    surgeryDiff,
    damageType,
    failLimPoints,
    qualityMeta: q,
    envMalfunctionNote:
      envCount > 0
        ? `Unshielded (${envCount} env weaknesses, −${envCount * 3} KCr): Roll 5- per exposure interval (Water: 10m, Dust/Cold: 1hr, EMP: 1s); 10 ruins implant.`
        : 'Shielded against Water, Dust, Extreme Cold & EMP.',
  };
}

// ── 14. HUNGER, THIRST & SLEEP DEPRIVATION TRACKER (BASIC pp. 93–94) ─────────

export function calcSurvivalDeprivation(inp: {
  hlt: number;
  exertionMax?: number;
  exertionLostHltToday: number;
  daysNoFood: number;
  halfRations: boolean;
  restingFood: boolean;
  hoursNoWater: number;
  hotHumidWater: boolean;
  daysSleepMissed?: number;
  hoursSleepMissed?: number;
  poorSleepConditions: boolean;
}) {
  const hlt = Math.max(1, Math.round(Number(inp.hlt) || 4));
  const maxEx =
    inp.exertionMax !== undefined && Number.isFinite(Number(inp.exertionMax))
      ? Math.max(1, Math.round(Number(inp.exertionMax)))
      : (hlt * (hlt + 1)) / 2;
  const hltLostToday = Math.max(0, Math.round(Number(inp.exertionLostHltToday) || 0));

  // Food (Basic p. 93): 1 kg + 0.5 kg per 4 HLT lost; 1 unrecoverable Exertion/day (halved if half-rations or resting)
  const dailyFoodKg = r(1 + Math.floor(hltLostToday / 4) * 0.5, 2);
  const foodRateMult = (inp.halfRations ? 0.5 : 1) * (inp.restingFood ? 0.5 : 1);
  const hungerExertion = Math.floor(Math.max(0, Number(inp.daysNoFood) || 0) * foodRateMult);

  // Water (Basic p. 94): 2 L + 1 L per 2 HLT lost; +1 Exertion/hr after 6 hrs (3 hrs in hot/humid)
  const dailyWaterL = r(2 + Math.floor(hltLostToday / 2), 1);
  const waterGraceHrs = inp.hotHumidWater ? 3 : 6;
  const thirstExertion = Math.max(0, Math.floor(Math.max(0, Number(inp.hoursNoWater) || 0) - waterGraceHrs));

  const totalSurvivalExertion = hungerExertion + thirstExertion;
  const remainingSurvivalEx = Math.max(0, maxEx - totalSurvivalExertion);
  const daysUntilStarvation = Math.max(0, Math.ceil(remainingSurvivalEx / Math.max(0.25, foodRateMult)));
  const hoursUntilDehydrationDeath = remainingSurvivalEx;

  // Sleep (Basic p. 94): Requires (12 - HLT) hrs/night. Each night/day short of required sleep
  // applies a cumulative 1-point penalty (+1 Diff on skills, -1 on attributes), starting HLT hrs after bedtime.
  const sleepNeededHrs = Math.max(1, 12 - hlt);
  const legacyMissedHrs = Math.max(0, Number(inp.hoursSleepMissed) || 0);
  const daysSleepMissed =
    inp.daysSleepMissed !== undefined
      ? Math.max(0, Math.floor(Number(inp.daysSleepMissed) || 0))
      : legacyMissedHrs <= 0
        ? 0
        : Math.ceil(legacyMissedHrs / sleepNeededHrs);
  const sleepPenalty = daysSleepMissed;

  const survivalDeathImminent = totalSurvivalExertion >= maxEx;

  return {
    maxEx,
    dailyFoodKg,
    hungerExertion,
    daysUntilStarvation,
    dailyWaterL,
    waterGraceHrs,
    thirstExertion,
    hoursUntilDehydrationDeath,
    sleepNeededHrs,
    daysSleepMissed,
    sleepPenalty,
    sleepRecoveryNote: inp.poorSleepConditions
      ? 'Requires 2 full nights in poor conditions to clear sleep penalty.'
      : 'Clears after 1 full night (or afternoon nap for 1 night lost).',
    totalSurvivalExertion,
    survivalDeathImminent,
  };
}

export type WeaponAttackModusId = 'swing' | 'thrust' | 'blunt' | 'default';

export interface WeaponAttackModeOption {
  id: WeaponAttackModusId;
  label: string;
  dv: number;
  dvTag: string;
  dmgClass: 'L' | 'C' | 'N';
  initMod: number;
  skillMod: number;
  /** CORPS p. 47: Thrusting/puncturing attacks suffer -1 Impairment modifier on hits */
  isThrusting: boolean;
  /** CORPS p. 46: Thrusting/puncturing weapons gain AP vs soft/fabric/chain armor */
  apVsSoftArmor: boolean;
  /** CORPS p. 127: Two-handed melee/longarm capability */
  twoHandedCapable: boolean;
  weaponAv: number;
}

/**
 * Parses a CORPS weapon's `dvSummary` / `initSummary` / `damageType` into selectable attack modes
 * (e.g. Broadsword `+3/+2` with Init `-2/-1` -> Swing/Cut vs Thrust/Puncture; Knife `+1/+1` -> Cut vs Thrust).
 * CORPS p. 45: Melee +DV adds to pure STR Aptitude `Math.round(STR / 4)`, NOT Martial Arts punch bonus unless MA is used.
 */
export function parseWeaponAttackModes(
  item: Partial<
    Pick<
      CharEquipmentItem,
      'name' | 'dvSummary' | 'initMod' | 'initSummary' | 'meleeHands' | 'meleeSkillMod' | 'damageType' | 'sourceCategory' | 'weaponAv' | 'av'
    >
  >,
  meleeBaseDamage: number,
  extraDamageBonus = 0
): WeaponAttackModeOption[] {
  const rawDv = String(item.dvSummary || '').trim();
  const rawInit = String(item.initSummary || '').trim();
  const dmgTypeStr = String(item.damageType || '').trim();
  const handsStr = String(item.meleeHands || '').trim();
  const twoHandedCapable =
    /2|1\.5|both|two/i.test(handsStr) ||
    /\b(rifle|carbine|shotgun|smg|lmg|mg|bow|crossbow|spear|halberd|polearm|staff|greatsword|claymore|katana|battleaxe|warhammer|lance|pike)\b/i.test(
      item.name || ''
    );
  const skillMod = Number.isFinite(Number(item.meleeSkillMod)) ? Math.round(Number(item.meleeSkillMod)) : 0;
  const baseInit = Number.isFinite(Number(item.initMod)) ? Math.round(Number(item.initMod)) : 0;
  const weaponAv = Math.max(0, Math.round(Number(item.weaponAv ?? item.av) || 0));

  const inferDmgClass = (token: string, fallback: 'L' | 'C' | 'N' = 'L'): 'L' | 'C' | 'N' => {
    const t = token.toUpperCase();
    if (/\bNL\b|\bNON[-\s]?LETHAL\b|\d+\s*N\b/.test(t)) return 'N';
    if (/\bCOMB\b|\bCOMBINATION\b|\bBLUNT\b|\d+\s*C\b/.test(t)) return 'C';
    if (/\bLETHAL\b|\bCUT\b|\bTHRUST\b|\bPIERC|\bPUNCTUR|\bSLASH|\d+\s*L\b/.test(t)) return 'L';
    return fallback;
  };
  const defaultDmgClass = inferDmgClass(
    `${rawDv} ${dmgTypeStr} ${item.name || ''}`,
    /\b(club|baton|staff|mace|hammer|blackjack|sap|tonfa|nunchaku|flail|cane|stick|blunt)\b/i.test(item.name || '')
      ? 'C'
      : 'L'
  );

  // Split dual/triple mode summaries like "+3/+2", "Sw +3 / Th +2", "Sw 5L / Th 4L", "5C / 6L", "Cut +2, Thrust +1"
  const dvSlashMatch = rawDv.match(
    /([+-]?\d+\s*[LCN]?)\s*\/\s*(?:[A-Za-z.:\s]{0,18})?([+-]?\d+\s*[LCN]?)/i
  );
  const initSlashMatch = rawInit.match(/([+-]?\d+)\s*\/\s*([+-]?\d+)/);
  const isRelativeMelee =
    /(?:^|[\s/,(])\+?\s*\d/.test(rawDv) &&
    (rawDv.includes('+') || item.sourceCategory === 'core:melee' || /STR/i.test(rawDv));

  const calcTokenDv = (tok: string): number => {
    const m = tok.match(/([+-]?\d+)/);
    const val = m ? parseInt(m[1], 10) : 0;
    const rel = tok.includes('+') || (item.sourceCategory === 'core:melee' && !/\d+\s*E\b/i.test(tok));
    return Math.max(1, (rel ? meleeBaseDamage + val : val) + extraDamageBonus);
  };

  if (dvSlashMatch) {
    const tok1 = dvSlashMatch[1].trim();
    const tok2 = dvSlashMatch[2].trim();
    const init1 = initSlashMatch ? parseInt(initSlashMatch[1], 10) : baseInit;
    const init2 = initSlashMatch ? parseInt(initSlashMatch[2], 10) : Math.min(0, baseInit + 1);
    const dc1 = inferDmgClass(tok1, defaultDmgClass);
    const dc2 = inferDmgClass(tok2, 'L');
    const isBluntFirst = dc1 === 'C' && /\b(hammer|axe|halberd|pole|staff|spear|mace)\b/i.test(item.name || '');
    const dv1 = calcTokenDv(tok1);
    const dv2 = calcTokenDv(tok2);
    return [
      {
        id: isBluntFirst ? 'blunt' : 'swing',
        label: isBluntFirst ? 'Swing / Blunt' : 'Swing / Cut',
        dv: dv1,
        dvTag: `${dv1}${dc1}`,
        dmgClass: dc1,
        initMod: init1,
        skillMod,
        isThrusting: false,
        apVsSoftArmor: false,
        twoHandedCapable,
        weaponAv,
      },
      {
        id: 'thrust',
        label: 'Thrust / Puncture',
        dv: dv2,
        dvTag: `${dv2}${dc2}`,
        dmgClass: dc2,
        initMod: init2,
        skillMod,
        isThrusting: true,
        apVsSoftArmor: true,
        twoHandedCapable,
        weaponAv,
      },
    ];
  }

  // Named thrust-only or dual-capable melee weapons without explicit slash notation
  const lowerName = `${item.name || ''} ${dmgTypeStr}`.toLowerCase();
  const parsedBase = parseBaseDvFromSummary(rawDv);
  const singleDv = Math.max(
    1,
    (isRelativeMelee ? meleeBaseDamage + parsedBase : parsedBase || meleeBaseDamage) + extraDamageBonus
  );

  // Classic CORPS dual-mode blades (knives, daggers, swords, bayonets, spears, halberds) without slash string
  const isDualBlade =
    /\b(sword|blade|dagger|knife|katana|wakizashi|gladius|rapier|saber|sabre|bayonet|halberd|glaive|trident)\b/i.test(
      lowerName
    ) && !/\b(foil|stiletto|epee|lance|pike|arrow|bolt)\b/i.test(lowerName);
  if (isDualBlade) {
    const thrustDv = Math.max(1, singleDv - (/\b(knife|dagger|bayonet|gladius|rapier)\b/i.test(lowerName) ? 0 : 1));
    const thrustInit = baseInit < 0 ? baseInit + 1 : baseInit;
    return [
      {
        id: 'swing',
        label: 'Swing / Cut',
        dv: singleDv,
        dvTag: `${singleDv}${defaultDmgClass}`,
        dmgClass: defaultDmgClass,
        initMod: baseInit,
        skillMod,
        isThrusting: false,
        apVsSoftArmor: false,
        twoHandedCapable,
        weaponAv,
      },
      {
        id: 'thrust',
        label: 'Thrust / Puncture',
        dv: thrustDv,
        dvTag: `${thrustDv}L`,
        dmgClass: 'L',
        initMod: thrustInit,
        skillMod,
        isThrusting: true,
        apVsSoftArmor: true,
        twoHandedCapable,
        weaponAv,
      },
    ];
  }

  const isPureThrust = /\b(spear|pike|lance|foil|stiletto|epee|icepick|pick|thrust|pierc|punctur|stab)\b/i.test(lowerName);
  const isPureBlunt = defaultDmgClass === 'C' || defaultDmgClass === 'N';

  return [
    {
      id: isPureThrust ? 'thrust' : isPureBlunt ? 'blunt' : 'default',
      label: isPureThrust ? 'Thrust / Puncture' : isPureBlunt ? 'Strike / Blunt' : 'Standard Attack',
      dv: singleDv,
      dvTag: `${singleDv}${defaultDmgClass}`,
      dmgClass: defaultDmgClass,
      initMod: baseInit,
      skillMod,
      isThrusting: isPureThrust,
      apVsSoftArmor: isPureThrust,
      twoHandedCapable,
      weaponAv,
    },
  ];
}


