import { CharAttrKey, CharPowerConditionalState, CharPowerEntry, TraitStatModifier } from './characterMath';

/** CORPS standard round-half-up (e.g. 2.5 -> 3) */
export function roundHalfUp(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return n >= 0 ? Math.floor(n + 0.5) : Math.ceil(n - 0.5);
}

/** All 17 CORPS Basic Powers (pp. 104–110) + 2 Rules Expansion Powers (pp. 24–25) + Custom */
export type CorpsPowerType =
  | 'absorb'
  | 'add'
  | 'armor'
  | 'blast'
  | 'block'
  | 'clairsentience'
  | 'create'
  | 'detect'
  | 'dominate'
  | 'mental_blast'
  | 'precognition'
  | 'protect'
  | 'shapeshift'
  | 'subtract'
  | 'telekinesis'
  | 'telepathy'
  | 'teleport'
  | 'alter_probability'
  | 'thermokinesis'
  | 'custom'
  | 'divine_miracle';

export type PowerAttrSource = 'pow' | 'hlt' | 'item_pow' | CharAttrKey;
export type PowerFundingMode = 'character_pow' | 'dedicated_pow' | 'divine_skill';

const VALID_POWER_ATTR_KEYS: ReadonlySet<string> = new Set(['STR', 'AGL', 'AWR', 'WIL', 'HLT', 'POW']);

export function normalizePowerAttrSource(src?: string | null): CharAttrKey | 'item_pow' {
  if (!src) return 'POW';
  if (src === 'item_pow') return 'item_pow';
  const upper = src.toUpperCase();
  if (VALID_POWER_ATTR_KEYS.has(upper)) return upper as CharAttrKey;
  return 'POW';
}

export function formatPowerAttrLabel(src?: string | null): string {
  const norm = normalizePowerAttrSource(src);
  return norm === 'item_pow' ? 'Item POW' : norm;
}

export interface CorpsPowerTypeDef {
  id: CorpsPowerType;
  label: string;
  shortLabel: string;
  sourceBook: 'Basic' | 'Expansion' | 'Custom';
  refPage: string;
  defaultAttr: CharAttrKey;
  summary: string;
  effectFormulaHint: string;
}

export const CORPS_POWER_TYPES: CorpsPowerTypeDef[] = [
  // CORPS 2nd Edition Basic Powers (pp. 104–110)
  {
    id: 'absorb',
    label: 'Absorb',
    shortLabel: 'Absorb',
    sourceBook: 'Basic',
    refPage: 'Basic p. 104',
    defaultAttr: 'POW',
    summary: 'Drains target Attribute (except POW), Primary skill, AV, or paranormal power up to Effective POW and substitutes it for your own (does not add).',
    effectFormulaHint: 'Drains & substitutes Attr/Skill/AV/Power up to Eff. POW',
  },
  {
    id: 'add',
    label: 'Add',
    shortLabel: 'Add',
    sourceBook: 'Basic',
    refPage: 'Basic p. 104',
    defaultAttr: 'POW',
    summary: 'Increases an Attribute, Skill, or stat by up to Effective POW (or accelerates healing with Time Multiples).',
    effectFormulaHint: '+Eff. POW boost to chosen Attribute/Stat',
  },
  {
    id: 'armor',
    label: 'Armor',
    shortLabel: 'Armor',
    sourceBook: 'Basic',
    refPage: 'Basic p. 104',
    defaultAttr: 'POW',
    summary: 'Generates a paranormal protective field providing Armor Value (AV) equal to Effective POW.',
    effectFormulaHint: 'AV = Eff. POW (Soak or split Soak/Blunt)',
  },
  {
    id: 'blast',
    label: 'Blast',
    shortLabel: 'Blast',
    sourceBook: 'Basic',
    refPage: 'Basic p. 105',
    defaultAttr: 'AWR',
    summary: 'Projects lethal or non-lethal damage equal to Effective POW; targeted via AWR vs CORPS Range Diff (or combat roll).',
    effectFormulaHint: 'DV = Eff. POW (Lethal or Non-Lethal)',
  },
  {
    id: 'block',
    label: 'Block',
    shortLabel: 'Block',
    sourceBook: 'Basic',
    refPage: 'Basic p. 105',
    defaultAttr: 'POW',
    summary: 'Negates, dampens, or counters paranormal powers or incoming effects up to Effective POW.',
    effectFormulaHint: 'Negates effects up to Power/DV Eff. POW',
  },
  {
    id: 'clairsentience',
    label: 'Clairsentience',
    shortLabel: 'Clairsentience',
    sourceBook: 'Basic',
    refPage: 'Basic p. 105',
    defaultAttr: 'AWR',
    summary: 'Perceive sights, sounds, or impressions remotely across distance or barriers (AWR task vs Range Diff).',
    effectFormulaHint: 'Remote perception at Eff. POW range/clarity',
  },
  {
    id: 'create',
    label: 'Create',
    shortLabel: 'Create',
    sourceBook: 'Basic',
    refPage: 'Basic p. 105',
    defaultAttr: 'POW',
    summary: 'Conjures matter, objects, or paranormal items scaled to Effective POW (Core: STR lift 5×POW² kg or POW AP/SP; Exp.: POW² AP+SP).',
    effectFormulaHint: 'Core: 5×POW² kg or POW AP/SP · Exp.: POW² AP+SP',
  },
  {
    id: 'detect',
    label: 'Detect',
    shortLabel: 'Detect',
    sourceBook: 'Basic',
    refPage: 'Basic p. 105',
    defaultAttr: 'AWR',
    summary: 'Paranormal sense for hidden minds, life, substances, magic, radiation, or threats within range.',
    effectFormulaHint: 'Detects target class (AWR vs Range Diff, POW Eff.)',
  },
  {
    id: 'dominate',
    label: 'Dominate',
    shortLabel: 'Dominate',
    sourceBook: 'Basic',
    refPage: 'Basic p. 106',
    defaultAttr: 'POW',
    summary: 'Controls thoughts, issues mental commands, or overrides target volition (opposed against target WIL/POW).',
    effectFormulaHint: 'Mental control (Eff. POW vs Target WIL/POW)',
  },
  {
    id: 'mental_blast',
    label: 'Mental Blast',
    shortLabel: 'Mental Blast',
    sourceBook: 'Basic',
    refPage: 'Basic p. 108',
    defaultAttr: 'AWR',
    summary: 'Direct psychic assault bypassing physical armor; inflicts mental/stun trauma equal to Effective POW.',
    effectFormulaHint: 'Psychic DV = Eff. POW (ignores physical AV)',
  },
  {
    id: 'precognition',
    label: 'Precognition',
    shortLabel: 'Precognition',
    sourceBook: 'Basic',
    refPage: 'Basic p. 108',
    defaultAttr: 'AWR',
    summary: 'Perceive likely future events, incoming danger, or tactical outcomes scaled by Effective POW & Time.',
    effectFormulaHint: 'Foresight window & clarity scaled by Eff. POW',
  },
  {
    id: 'protect',
    label: 'Protect',
    shortLabel: 'Protect',
    sourceBook: 'Basic',
    refPage: 'Basic p. 108',
    defaultAttr: 'POW',
    summary: 'Shields against environmental hazards, toxins, pressure, radiation, or specific conditions up to Effective POW.',
    effectFormulaHint: 'Hazard/environment immunity rating Eff. POW',
  },
  {
    id: 'shapeshift',
    label: 'Shapeshift',
    shortLabel: 'Shapeshift',
    sourceBook: 'Basic',
    refPage: 'Basic p. 108',
    defaultAttr: 'POW',
    summary: 'Alters physical appearance, anatomy, or body form/mass using Effective POW.',
    effectFormulaHint: 'Core: 1/Attr or minor, 5/major · Exp.: ±1/Size, +5 species/stats',
  },
  {
    id: 'subtract',
    label: 'Subtract',
    shortLabel: 'Subtract',
    sourceBook: 'Basic',
    refPage: 'Basic p. 109',
    defaultAttr: 'POW',
    summary: 'Reduces a target Attribute, Skill, AV, or capability by up to Effective POW.',
    effectFormulaHint: '−Eff. POW penalty to chosen target stat',
  },
  {
    id: 'telekinesis',
    label: 'Telekinesis',
    shortLabel: 'Telekinesis',
    sourceBook: 'Basic',
    refPage: 'Basic p. 109',
    defaultAttr: 'POW',
    summary: 'Exerts remote physical force equal to STR = Effective POW (lift, manipulate, shove, or hurl objects).',
    effectFormulaHint: 'Remote STR = Eff. POW (Max Lift = 5×POW² kg; excess = m/s)',
  },
  {
    id: 'telepathy',
    label: 'Telepathy',
    shortLabel: 'Telepathy',
    sourceBook: 'Basic',
    refPage: 'Basic p. 110',
    defaultAttr: 'AWR',
    summary: 'Read surface/deep thoughts or transmit mind-to-mind communication across distance.',
    effectFormulaHint: 'Mind link / reading (Eff. POW vs resistance)',
  },
  {
    id: 'teleport',
    label: 'Teleport',
    shortLabel: 'Teleport',
    sourceBook: 'Basic',
    refPage: 'Basic p. 110',
    defaultAttr: 'AWR',
    summary: 'Instant spatial translocation; Target Multiples double carried mass or allow planar steps.',
    effectFormulaHint: 'Instant translocation (AWR vs Range Diff)',
  },
  // Rules Expansion Powers (pp. 24–25)
  {
    id: 'alter_probability',
    label: 'Alter Probability',
    shortLabel: 'Alter Prob.',
    sourceBook: 'Expansion',
    refPage: 'Exp. p. 24',
    defaultAttr: 'POW',
    summary: 'Bends luck, odds, and coincidences; shifts task difficulty or outcomes using Effective POW.',
    effectFormulaHint: 'Shifts probability/roll odds (Eff. POW pool)',
  },
  {
    id: 'thermokinesis',
    label: 'Thermokinesis',
    shortLabel: 'Thermokinesis',
    sourceBook: 'Expansion',
    refPage: 'Exp. p. 25',
    defaultAttr: 'AWR',
    summary: 'Raises or lowers temperature of matter/air (pyro- or cryokinesis) scaled by Effective POW.',
    effectFormulaHint: '±POW² °C/sec · Living HLT vs POW+3 · Object DV = POW−3',
  },
  // Custom Power
  {
    id: 'custom',
    label: 'Custom Power',
    shortLabel: 'Custom',
    sourceBook: 'Custom',
    refPage: 'GM / Custom',
    defaultAttr: 'POW',
    summary: 'Custom paranormal ability built with full CORPS 2nd Edition 6-category framework, modifiers, and Multiples.',
    effectFormulaHint: 'Custom effect rated at Eff. POW',
  },
];

export interface SixCategories {
  ranged: boolean;     // true = Ranged (+5 SP), false = Non-ranged / Touch / Same Hex (+2 SP)
  others: boolean;     // true = Usable on Others (+5 SP), false = Self Only (+2 SP)
  invisible: boolean;  // true = Invisible (+5 SP), false = Visible (+2 SP, AWR spot bonus = POW used)
  constant: boolean;   // true = Constant / No drain (+5 SP), false = Drains POW/HLT (+2 SP)
  conscious: boolean;  // true = Conscious (+5 SP), false = Automatic / Independent (+2 SP)
  inherent: boolean;   // true = Inherent (+5 SP), false = Requires a Focus (+2 SP)
}

export const DEFAULT_SIX_CATEGORIES: SixCategories = {
  ranged: true,
  others: true,
  invisible: false,
  constant: false,
  conscious: true,
  inherent: true,
};

export interface PowerCategoryChoice {
  id: keyof SixCategories;
  label: string;
  highLabel: string;
  highDesc: string;
  highSp: number;
  lowLabel: string;
  lowDesc: string;
  lowSp: number;
}

/** CORPS 2nd Edition Basic pp. 95–96: Mandatory 6-Category Framework (12–30 SP Base) */
export const CORPS_POWER_CATEGORIES: PowerCategoryChoice[] = [
  {
    id: 'ranged',
    label: '1. Range',
    highLabel: 'Ranged',
    highDesc: 'AWR task anywhere in sight',
    highSp: 5,
    lowLabel: 'Non-Ranged',
    lowDesc: 'Touch / same hex only',
    lowSp: 2,
  },
  {
    id: 'others',
    label: '2. Target',
    highLabel: 'Usable on Others',
    highDesc: 'Affects others (or self)',
    highSp: 5,
    lowLabel: 'Self Only',
    lowDesc: 'Only usable on Self',
    lowSp: 2,
  },
  {
    id: 'invisible',
    label: '3. Visibility',
    highLabel: 'Invisible',
    highDesc: 'Invisible effects',
    highSp: 5,
    lowLabel: 'Visible',
    lowDesc: 'Visible (AWR spot bonus = POW used)',
    lowSp: 2,
  },
  {
    id: 'constant',
    label: '4. Drain',
    highLabel: 'Constant / No Drain',
    highDesc: 'No POW or HLT drain',
    highSp: 5,
    lowLabel: 'Drains POW/HLT',
    lowDesc: 'Apt task vs POW/s or −1 pt (no roll ≤ Apt)',
    lowSp: 2,
  },
  {
    id: 'conscious',
    label: '5. Control',
    highLabel: 'Conscious',
    highDesc: 'Activated at will',
    highSp: 5,
    lowLabel: 'Automatic / Indep.',
    lowDesc: 'Triggers on survival/preset; won’t KO/kill via drain',
    lowSp: 2,
  },
  {
    id: 'inherent',
    label: '6. Source',
    highLabel: 'Inherent',
    highDesc: 'Innate to user',
    highSp: 5,
    lowLabel: 'Requires Focus',
    lowDesc: 'Requires focus item, symbol, or rig',
    lowSp: 2,
  },
];

export type ConcTimeOption = 'none' | '1s' | '2s' | '5s' | '10s' | '1m' | '10m' | '1h' | '5h';

export const CONC_TIME_OPTIONS: Array<{ id: ConcTimeOption; label: string; discount: number }> = [
  { id: 'none', label: 'Instant (0s)', discount: 0 },
  { id: '1s', label: '1 sec (−1 SP)', discount: 1 },
  { id: '2s', label: '2 sec (−2 SP)', discount: 2 },
  { id: '5s', label: '5 sec (−3 SP)', discount: 3 },
  { id: '10s', label: '10 sec (−4 SP)', discount: 4 },
  { id: '1m', label: '1 min (−5 SP)', discount: 5 },
  { id: '10m', label: '10 min (−6 SP)', discount: 6 },
  { id: '1h', label: '1 hr (−7 SP)', discount: 7 },
  { id: '5h', label: '5 hrs (−8 SP)', discount: 8 },
];

export type DelayedReleaseOption = 'none' | 'fixed' | 'variable';
export type GesturesVocalOption = 'none' | 'one' | 'both';
export type TargetResistLevel = 0 | 1 | 2 | 3 | 4 | 5;
export type CastingRollDiff = 0 | 6 | 8 | 10 | 12;
export type WeaknessRollOption = 'none' | 'common_3' | 'uncommon_5' | 'very_uncommon_7';
export type LimitedUsesOption = 'unlimited' | '1' | '2_3' | '4_8' | '9_15' | '16_24' | '25_plus';

export const TARGET_RESIST_OPTIONS: Array<{ level: TargetResistLevel; label: string; bonusText: string; discount: number }> = [
  { level: 0, label: 'None (0 SP)', bonusText: 'None', discount: 0 },
  { level: 1, label: 'vs Stat +0 (−1 SP)', bonusText: '+0', discount: 1 },
  { level: 2, label: 'vs Stat +2 (−2 SP)', bonusText: '+2', discount: 2 },
  { level: 3, label: 'vs Stat +4 (−3 SP)', bonusText: '+4', discount: 3 },
  { level: 4, label: 'vs Stat +6 (−4 SP)', bonusText: '+6', discount: 4 },
  { level: 5, label: 'vs Stat +8 (−5 SP)', bonusText: '+8', discount: 5 },
];

export const CASTING_ROLL_OPTIONS: Array<{ diff: CastingRollDiff; label: string; discount: number }> = [
  { diff: 0, label: 'None (0 SP)', discount: 0 },
  { diff: 6, label: 'Diff 6 (−1 SP)', discount: 1 },
  { diff: 8, label: 'Diff 8 (−2 SP)', discount: 2 },
  { diff: 10, label: 'Diff 10 (−3 SP)', discount: 3 },
  { diff: 12, label: 'Diff 12 (−4 SP)', discount: 4 },
];

export const WEAKNESS_OPTIONS: Array<{ id: WeaknessRollOption; label: string; discount: number }> = [
  { id: 'none', label: 'None (0 SP)', discount: 0 },
  { id: 'very_uncommon_7', label: 'Very Uncommon 7− (−1 SP)', discount: 1 },
  { id: 'uncommon_5', label: 'Uncommon 5− (−3 SP)', discount: 3 },
  { id: 'common_3', label: 'Common 3− (−5 SP)', discount: 5 },
];

export const LIMITED_USES_OPTIONS: Array<{ id: LimitedUsesOption; label: string; discount: number }> = [
  { id: 'unlimited', label: 'Unlimited (0 SP)', discount: 0 },
  { id: '25_plus', label: '25+ uses (0 SP)', discount: 0 },
  { id: '16_24', label: '16–24 uses (−1 SP)', discount: 1 },
  { id: '9_15', label: '9–15 uses (−2 SP)', discount: 2 },
  { id: '4_8', label: '4–8 uses (−3 SP)', discount: 3 },
  { id: '2_3', label: '2–3 uses (−4 SP)', discount: 4 },
  { id: '1', label: '1 use (−5 SP)', discount: 5 },
];

export interface CustomPowerEnhancement {
  id: string;
  label: string;
  /** Positive SP cost added (0..100) */
  spAddition: number;
  /** Optional custom value / mechanical effect (e.g. "+2 DV", "AP ½ AV", "×2 Range") */
  valueText?: string;
  note?: string;
}

export interface CustomPowerLimitation {
  id: string;
  label: string;
  /** Positive SP reduction (e.g. 2 = −2 SP); legacy negative values still supported */
  spReduction: number;
  /** Optional custom value / mechanical note */
  valueText?: string;
  note?: string;
}

/** Shared CORPS 2nd Edition Modifier & Limitation Block (pp. 96–101), usable on BOTH Base Power and each Multiple */
export interface PowerModifierBlock {
  // Threshold & Preparation
  minAttrRequired: boolean;      // -1 SP
  minAttrThreshold: number;
  concTime: ConcTimeOption;      // 0 to -8 SP (triggers Init 0 on last sec, AWR Init after)
  delayedRelease: DelayedReleaseOption; // +0, +ceil(conc/2), +conc
  concEachUse: boolean;          // -2 SP
  gesturesOrVocal: GesturesVocalOption; // 0, -1, -2 SP

  // Target Resistance
  targetResistLevel: TargetResistLevel; // 0 to -5 SP
  targetResistStat: 'POW' | 'STR' | 'WIL';

  // Skill / Combat Roll Requirements
  castingRollDiff: CastingRollDiff; // 0, -1, -2, -3, -4 SP
  castingSkillName: string;
  castingSkillKey?: string;
  combatRollEnabled: boolean;       // -3 SP
  combatRollType: 'melee' | 'ranged';
  combatRollExtraRm: number;        // +1 SP per extra RM (ranged only)
  combatSkillKey?: string;
  combatSkillName?: string;

  // General Modifiers
  omniPower: boolean;               // +10 SP (locks 6 cats to 30 SP max, final cost capped at 30 unless offset by limits)
  preparedTripwire: boolean;        // +5 SP (-1 current POW per active trap until triggered/released)
  causesSpecialEffects: string[];   // +5 SP each
  preventsSpecialEffects: string[]; // +1 SP each
  backfiresOnFail: boolean;         // -3 SP (must be able to fail)
  sideEffect: boolean;              // -1 SP (1 POW per 5 POW used diverted to detrimental effect)
  sideEffectNote: string;
  aptitudeOnly: boolean;            // -3 SP (disallows Power Multiples)
  psychLimRequired: boolean;        // -3 SP (same level as max base POW)
  limitedEffectSp: number;          // 0..5 (-1 to -5 SP)
  limitedEffectNote: string;
  weaknessRoll: WeaknessRollOption; // 0, -1, -3, -5 SP
  weaknessNote: string;
  immutable: boolean;               // -5 SP
  similarPowerSp: number;           // 0..5 (-1 to -5 SP inside school/element)
  similarPowerSphere: string;
  similarSchoolPenaltySp: number;   // 0..5 (+1 to +5 SP reverse penalty for powers outside school/element)
  similarSchoolPenaltySphere: string;

  // Focus / Object Modifiers (pp. 96, 99–101)
  inObject: boolean;                // +0 SP; Enchant Diff, Item AV bonus, 25 hrs / 1,000 Cr per SP
  bulkyOver5kg: boolean;            // -2 SP (>5 kg)
  immovableOver100kg: boolean;      // -5 SP (>100 kg)
  limitedUses: LimitedUsesOption;   // 0 to -5 SP
  rechargeable: boolean;            // 1 hr per SP per charge

  // Custom Enhancements (+SP) & Limitations (−SP)
  customEnhancements: CustomPowerEnhancement[];
  customLimitations: CustomPowerLimitation[];
}

export const DEFAULT_MODIFIER_BLOCK: PowerModifierBlock = {
  minAttrRequired: false,
  minAttrThreshold: 4,
  concTime: 'none',
  delayedRelease: 'none',
  concEachUse: false,
  gesturesOrVocal: 'none',

  targetResistLevel: 0,
  targetResistStat: 'POW',

  castingRollDiff: 0,
  castingSkillName: '',
  castingSkillKey: '',
  combatRollEnabled: false,
  combatRollType: 'ranged',
  combatRollExtraRm: 0,
  combatSkillKey: '',
  combatSkillName: '',

  omniPower: false,
  preparedTripwire: false,
  causesSpecialEffects: [],
  preventsSpecialEffects: [],
  backfiresOnFail: false,
  sideEffect: false,
  sideEffectNote: '',
  aptitudeOnly: false,
  psychLimRequired: false,
  limitedEffectSp: 0,
  limitedEffectNote: '',
  weaknessRoll: 'none',
  weaknessNote: '',
  immutable: false,
  similarPowerSp: 0,
  similarPowerSphere: '',
  similarSchoolPenaltySp: 0,
  similarSchoolPenaltySphere: '',

  inObject: false,
  bulkyOver5kg: false,
  immovableOver100kg: false,
  limitedUses: 'unlimited',
  rechargeable: false,

  customEnhancements: [],
  customLimitations: [],
};

export type PowerMultipleType = 'power' | 'area' | 'time' | 'target';
export type PowerMultipleDependencyMode = 'stacked' | 'independent';
export type PowerAreaMode = 'radius' | 'surround_to_fill' | 'explosion' | 'custom';

/** CORPS Basic pp. 106–108 Time Multiple cumulative progression */
export const CORPS_TIME_STEPS: Array<{ step: number; label: string; seconds: number; note?: string }> = [
  { step: 0, label: 'Instant / 1 sec', seconds: 1 },
  { step: 1, label: '4 sec (1 Time Mult)', seconds: 4 },
  { step: 2, label: '15 sec', seconds: 15, note: '15s cumulative = permanent (Basic p. 107)' },
  { step: 3, label: '1 min', seconds: 60 },
  { step: 4, label: '5 min', seconds: 300 },
  { step: 5, label: '20 min', seconds: 1200 },
  { step: 6, label: '1 hr', seconds: 3600 },
  { step: 7, label: '4 hrs', seconds: 14400 },
  { step: 8, label: '1 day', seconds: 86400 },
  { step: 9, label: '1 week', seconds: 604800 },
];

export interface PowerMultipleEntry {
  id: string;
  label: string;
  type: PowerMultipleType;
  dependencyMode: PowerMultipleDependencyMode;
  /** Number of multiples stacked in this entry (1 = +1× Base → 2× Total; 3 = +3× Base → 4× Total) */
  count: number;
  /** Per-step factor: ×2-based (1.05..2.0, default 2.0) for power/area/target; ×4-based (1.05..4.0, default 4.0) for time */
  factor: number;
  areaMode?: PowerAreaMode;
  areaCustomNote?: string;
  inheritCategories: boolean;
  categories: SixCategories;
  inheritModifiers: boolean;
  modifiers: PowerModifierBlock;
  conditionNote?: string;
}

export function createDefaultMultiple(
  type: PowerMultipleType,
  baseCategories: SixCategories,
  baseModifiers: PowerModifierBlock,
  indexNum: number
): PowerMultipleEntry {
  const defaultFactor = type === 'time' ? 4.0 : 2.0;
  const labelMap: Record<PowerMultipleType, string> = {
    power: `Power Multiple #${indexNum}`,
    area: `Area Multiple #${indexNum}`,
    time: `Time Multiple #${indexNum}`,
    target: `Target Multiple #${indexNum}`,
  };
  return {
    id: `mult_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    label: labelMap[type],
    type,
    dependencyMode: 'stacked',
    count: 1,
    factor: defaultFactor,
    areaMode: type === 'area' ? 'radius' : undefined,
    areaCustomNote: '',
    inheritCategories: true,
    categories: { ...baseCategories },
    inheritModifiers: true,
    modifiers: cloneModifierBlock(baseModifiers),
    conditionNote: '',
  };
}

export function cloneModifierBlock(m: PowerModifierBlock): PowerModifierBlock {
  return {
    ...m,
    causesSpecialEffects: [...(m.causesSpecialEffects || [])],
    preventsSpecialEffects: [...(m.preventsSpecialEffects || [])],
    customEnhancements: (m.customEnhancements || []).map((c) => ({ ...c })),
    customLimitations: (m.customLimitations || []).map((c) => ({ ...c })),
  };
}

export type PowerRulesMode = 'core' | 'expansion';

export interface PowerBuilderInput {
  name: string;
  powerType: CorpsPowerType;
  customPowerLabel?: string;
  rulesMode?: PowerRulesMode;
  /** POW (standard), HLT (Natural paranormal abilities p. 114), or Item/Cyber-Battery POW (p. 112) */
  attrSource: PowerAttrSource;
  /** Base attribute rating used to preview effects & dedicated Item POW AP cost */
  powLevel: number;
  /** Campaign Power Cost Multiplier (p. 95: 1.0, 0.5, 0.25, 0.1, or custom) */
  campaignCostMultiplier: number;
  /** Enforce 5 SP minimum before or after campaign multiplier */
  minCostOrder: 'before_multiplier' | 'after_multiplier';
  /** GM toggle: allow fractional multiples (< full ×2 / ×4 step) to cost < 5 SP */
  allowFractionalBelow5Sp: boolean;
  /** Time Multiple fractional scaling curve: linear (factor-1)/3 vs log4(factor) */
  timeFractionalFormula: 'linear' | 'log4';
  /** Optional Religious Magic Difficulty readout (Expansion p. 23) */
  showReligiousDifficulty: boolean;
  /** Active Framework Preset label (informational) */
  frameworkPresetId?: string;

  // Base Power 6 Mandatory Categories
  categories: SixCategories;
  // Base Power Modifiers & Limitations
  modifiers: PowerModifierBlock;
  // Attached Multiples (each built as its own sub-power entry)
  multiples: PowerMultipleEntry[];

  // Damage / display options
  damageMode: 'lethal' | 'nonlethal';
  baseDifficulty: number;
  notes: string;

  // Optional stat/attribute modifiers attached directly to this power (just like Traits)
  statModifiers?: TraitStatModifier[];
  highlightColor?: string;

  // Legacy fields retained only for seamless migration of previously saved powers
  fundingMode?: PowerFundingMode;
  ranged?: boolean;
  others?: boolean;
  invisible?: boolean;
  constant?: boolean;
  conscious?: boolean;
  inherent?: boolean;
  areaMultiple?: number;
  powerMultiple?: number;
  timeMultiple?: number;
  rangeMultiple?: number;
  enhancements?: string[];
  limitations?: string[];
  customLimitations?: CustomPowerLimitation[];
  customLimitationLabel?: string;
  customLimitationSp?: number;
}

export const DEFAULT_POWER_INPUT: PowerBuilderInput = {
  name: 'Kinetic Blast',
  powerType: 'blast',
  customPowerLabel: '',
  rulesMode: 'core',
  attrSource: 'pow',
  powLevel: 5,
  campaignCostMultiplier: 1.0,
  minCostOrder: 'before_multiplier',
  allowFractionalBelow5Sp: false,
  timeFractionalFormula: 'linear',
  showReligiousDifficulty: false,
  frameworkPresetId: '',
  categories: { ...DEFAULT_SIX_CATEGORIES },
  modifiers: cloneModifierBlock(DEFAULT_MODIFIER_BLOCK),
  multiples: [],
  damageMode: 'lethal',
  baseDifficulty: 4,
  notes: '',
};

/** Optional Framework Presets (Basic pp. 102–103) */
export interface CorpsFrameworkPreset {
  id: string;
  label: string;
  refPage: string;
  summary: string;
  apply: (prev: PowerBuilderInput) => PowerBuilderInput;
}

export const CORPS_FRAMEWORK_PRESETS: CorpsFrameworkPreset[] = [
  {
    id: 'psionics',
    label: 'Psionics',
    refPage: 'Basic p. 102',
    summary: 'Inherent mental power, invisible signature, drains POW, conscious control.',
    apply: (prev) => ({
      ...prev,
      frameworkPresetId: 'psionics',
      attrSource: 'pow',
      categories: {
        ranged: true,
        others: true,
        invisible: true,
        constant: false,
        conscious: true,
        inherent: true,
      },
      modifiers: {
        ...cloneModifierBlock(DEFAULT_MODIFIER_BLOCK),
        concTime: '1s',
        castingRollDiff: 6,
        castingSkillName: 'Psionics',
      },
    }),
  },
  {
    id: 'meditative',
    label: 'Meditative Techniques',
    refPage: 'Basic p. 102',
    summary: 'Inherent self-focused discipline (HLT or POW), non-ranged, requires brief stance/concentration.',
    apply: (prev) => ({
      ...prev,
      frameworkPresetId: 'meditative',
      attrSource: 'hlt',
      categories: {
        ranged: false,
        others: false,
        invisible: true,
        constant: false,
        conscious: true,
        inherent: true,
      },
      modifiers: {
        ...cloneModifierBlock(DEFAULT_MODIFIER_BLOCK),
        concTime: '2s',
        gesturesOrVocal: 'one',
        castingRollDiff: 6,
        castingSkillName: 'Meditation',
      },
    }),
  },
  {
    id: 'ritual_magic',
    label: 'Ritual Magic',
    refPage: 'Basic p. 102',
    summary: 'Focused visible magic requiring extended concentration, gestures + incantation, casting skill & backfire risk.',
    apply: (prev) => ({
      ...prev,
      frameworkPresetId: 'ritual_magic',
      attrSource: 'pow',
      categories: {
        ranged: true,
        others: true,
        invisible: false,
        constant: false,
        conscious: true,
        inherent: false,
      },
      modifiers: {
        ...cloneModifierBlock(DEFAULT_MODIFIER_BLOCK),
        concTime: '10m',
        concEachUse: true,
        gesturesOrVocal: 'both',
        castingRollDiff: 8,
        castingSkillName: 'Ritual Magic',
        backfiresOnFail: true,
      },
    }),
  },
  {
    id: 'elemental',
    label: 'Elemental Magic',
    refPage: 'Basic p. 102',
    summary: 'Visible elemental projection with Similar Power school discount and environmental weakness.',
    apply: (prev) => ({
      ...prev,
      frameworkPresetId: 'elemental',
      attrSource: 'pow',
      categories: {
        ranged: true,
        others: true,
        invisible: false,
        constant: false,
        conscious: true,
        inherent: true,
      },
      modifiers: {
        ...cloneModifierBlock(DEFAULT_MODIFIER_BLOCK),
        gesturesOrVocal: 'one',
        similarPowerSp: 2,
        similarPowerSphere: 'Chosen Element (2× penalty outside sphere)',
        weaknessRoll: 'uncommon_5',
        weaknessNote: 'Opposing element negates power',
      },
    }),
  },
  {
    id: 'necromancy',
    label: 'Necromancy',
    refPage: 'Basic p. 102',
    summary: 'Focused visible dark ritual with 1 min prep, undead/death scope limit, side effect, and Psych Lim.',
    apply: (prev) => ({
      ...prev,
      frameworkPresetId: 'necromancy',
      attrSource: 'pow',
      categories: {
        ranged: true,
        others: true,
        invisible: false,
        constant: false,
        conscious: true,
        inherent: false,
      },
      modifiers: {
        ...cloneModifierBlock(DEFAULT_MODIFIER_BLOCK),
        concTime: '1m',
        gesturesOrVocal: 'both',
        castingRollDiff: 8,
        castingSkillName: 'Necromancy',
        limitedEffectSp: 2,
        limitedEffectNote: 'Dead tissue / spirits / life-force only',
        sideEffect: true,
        sideEffectNote: 'Corruptive aura / backlash',
        psychLimRequired: true,
      },
    }),
  },
  {
    id: 'channeler',
    label: 'Channeler',
    refPage: 'Basic p. 103',
    summary: 'Channels external force with visible manifestation, brief invocation, and side-effect bleed.',
    apply: (prev) => ({
      ...prev,
      frameworkPresetId: 'channeler',
      attrSource: 'pow',
      categories: {
        ranged: true,
        others: true,
        invisible: false,
        constant: false,
        conscious: true,
        inherent: true,
      },
      modifiers: {
        ...cloneModifierBlock(DEFAULT_MODIFIER_BLOCK),
        concTime: '5s',
        gesturesOrVocal: 'both',
        sideEffect: true,
        sideEffectNote: 'Entity / patron influence',
      },
    }),
  },
  {
    id: 'divine_service',
    label: 'Divine Service',
    refPage: 'Basic p. 103 / Exp. p. 23',
    summary: 'Focused faithful invocation with Religious Magic Difficulty readout, vocal prayer, and Psych Lim vow.',
    apply: (prev) => ({
      ...prev,
      frameworkPresetId: 'divine_service',
      attrSource: 'pow',
      showReligiousDifficulty: true,
      categories: {
        ranged: true,
        others: true,
        invisible: false,
        constant: false,
        conscious: true,
        inherent: false,
      },
      modifiers: {
        ...cloneModifierBlock(DEFAULT_MODIFIER_BLOCK),
        concTime: '2s',
        gesturesOrVocal: 'one',
        psychLimRequired: true,
        castingRollDiff: 6,
        castingSkillName: 'Religion / Theology',
      },
    }),
  },
  {
    id: 'enchanted_item',
    label: 'Potions / Scrolls / Rings / Wands',
    refPage: 'Basic p. 103',
    summary: 'Power stored in a focus object with limited uses and enchanting Difficulty/Cr/Hours calculation.',
    apply: (prev) => ({
      ...prev,
      frameworkPresetId: 'enchanted_item',
      attrSource: 'item_pow',
      categories: {
        ranged: true,
        others: true,
        invisible: false,
        constant: true,
        conscious: true,
        inherent: false,
      },
      modifiers: {
        ...cloneModifierBlock(DEFAULT_MODIFIER_BLOCK),
        inObject: true,
        limitedUses: '4_8',
        rechargeable: true,
      },
    }),
  },
  {
    id: 'cyberware',
    label: 'Cyberware / Cyber-Battery',
    refPage: 'Basic pp. 103, 112',
    summary: 'Implanted device using dedicated Cyber-Battery POW (POW² AP), focused, immutable.',
    apply: (prev) => ({
      ...prev,
      frameworkPresetId: 'cyberware',
      attrSource: 'item_pow',
      categories: {
        ranged: true,
        others: true,
        invisible: false,
        constant: false,
        conscious: true,
        inherent: false,
      },
      modifiers: {
        ...cloneModifierBlock(DEFAULT_MODIFIER_BLOCK),
        inObject: true,
        immutable: true,
      },
    }),
  },
  {
    id: 'dreamtime_poetic',
    label: 'Poetic Magic (Dreamtime)',
    refPage: 'Dreamtime p. 20',
    summary: 'Non-ranged, Self, Visible, Drains POW, Conscious, Inherent, Vocal, Min POW ≥2, Poetry roll, Backfires, Uncommon weakness (10 SP base; all non-Afflicted PCs get 10 free SP).',
    apply: (prev) => ({
      ...prev,
      frameworkPresetId: 'dreamtime_poetic',
      attrSource: 'POW',
      categories: {
        ranged: false,
        others: false,
        invisible: false,
        constant: false,
        conscious: true,
        inherent: true,
      },
      modifiers: {
        ...cloneModifierBlock(DEFAULT_MODIFIER_BLOCK),
        gesturesOrVocal: 'one',
        minAttrRequired: true,
        minAttrThreshold: 2,
        castingRollDiff: 6,
        castingSkillName: 'Poetry (Diff = POW)',
        backfiresOnFail: true,
        weaknessRoll: 'very_uncommon_7',
        weaknessNote: 'Uncommon/site aspecting weakness (−1 SP); −1 SP permanent per repeat outside positively aspected sites.',
        customLimitations: [
          { id: 'dt_poetic_res', label: 'POW vs POW+0 (when targeting others)', spReduction: 1, note: 'Dreamtime p.20' },
        ],
      },
      notes: 'Dreamtime p.20 Poetic Magic (10 SP base): Non-Afflicted PCs start with 10 free SP toward any power. Repeating the same effect reduces SP by 1 permanently outside positively aspected areas; max duration 1 week.',
    }),
  },
];

export type SamplePowerSource = 'TimeLords' | 'Dreamtime' | 'Apocalypse';

export interface CorpsSamplePowerPreset {
  id: string;
  name: string;
  source: SamplePowerSource;
  categoryLabel: string;
  refPage: string;
  bookSp: number;
  powerType: CorpsPowerType;
  summary: string;
  apply: (prev: PowerBuilderInput) => PowerBuilderInput;
}

interface SamplePowerSpec {
  id: string;
  name: string;
  source: SamplePowerSource;
  categoryLabel: string;
  refPage: string;
  bookSp: number;
  powerType: CorpsPowerType;
  attrSource?: PowerAttrSource;
  damageMode?: 'lethal' | 'nonlethal';
  summary: string;
  notes?: string;
  categories: SixCategories;
  modifiers?: Partial<PowerModifierBlock>;
  multiples?: Array<{ type: PowerMultipleType; count?: number; label?: string; conditionNote?: string }>;
}

function makeSamplePreset(spec: SamplePowerSpec): CorpsSamplePowerPreset {
  return {
    id: spec.id,
    name: spec.name,
    source: spec.source,
    categoryLabel: spec.categoryLabel,
    refPage: spec.refPage,
    bookSp: spec.bookSp,
    powerType: spec.powerType,
    summary: spec.summary,
    apply: (prev) => {
      const cats = { ...spec.categories };
      const mods: PowerModifierBlock = {
        ...cloneModifierBlock(DEFAULT_MODIFIER_BLOCK),
        ...(spec.modifiers || {}),
        causesSpecialEffects: [...(spec.modifiers?.causesSpecialEffects || [])],
        preventsSpecialEffects: [...(spec.modifiers?.preventsSpecialEffects || [])],
        customEnhancements: (spec.modifiers?.customEnhancements || []).map((c) => ({ ...c })),
        customLimitations: (spec.modifiers?.customLimitations || []).map((c) => ({ ...c })),
      };
      const multiples: PowerMultipleEntry[] = (spec.multiples || []).map((m, idx) => {
        const entry = createDefaultMultiple(m.type, cats, mods, idx + 1);
        entry.count = m.count ?? 1;
        if (m.label) entry.label = m.label;
        if (m.conditionNote) entry.conditionNote = m.conditionNote;
        return entry;
      });
      return {
        ...prev,
        name: spec.name,
        powerType: spec.powerType,
        attrSource: spec.attrSource || 'POW',
        damageMode: spec.damageMode || 'lethal',
        frameworkPresetId: '',
        categories: cats,
        modifiers: mods,
        multiples,
        notes: spec.notes || `${spec.source} (${spec.refPage}) — ${spec.summary}`,
      };
    },
  };
}

const SAMPLE_POWER_SPECS: SamplePowerSpec[] = [
  // ── TIMELORDS (p. 22) ───────────────────────────────────────────────────────
  {
    id: 'tl_temporal_sense',
    name: 'Temporal Sense',
    source: 'TimeLords',
    categoryLabel: 'Temporal Ability',
    refPage: 'TimeLords p. 22',
    bookSp: 20,
    powerType: 'detect',
    attrSource: 'POW',
    summary: 'Inherent automatic sense for temporal/dimensional anomalies (Diff 6 skill roll vs effective AWR).',
    categories: { ranged: false, others: false, invisible: true, constant: true, conscious: false, inherent: true },
    modifiers: { castingRollDiff: 6, castingSkillName: 'Knowing / Effective AWR' },
  },

  // ── DREAMTIME NATURAL GIFTS (pp. 14–16) ─────────────────────────────────────
  {
    id: 'dt_wind_bow',
    name: 'Wind Bow',
    source: 'Dreamtime',
    categoryLabel: 'Natural Gift',
    refPage: 'Dreamtime p. 14',
    bookSp: 8,
    powerType: 'blast',
    attrSource: 'HLT',
    summary: 'Arrow focus driven by wind shakt (RM 4 ranged combat roll, drains HLT, Aptitude only, Immutable).',
    categories: { ranged: true, others: false, invisible: false, constant: false, conscious: true, inherent: false },
    modifiers: {
      concTime: '1s',
      concEachUse: true,
      gesturesOrVocal: 'one',
      combatRollEnabled: true,
      combatRollType: 'ranged',
      combatRollExtraRm: 4,
      combatSkillName: 'Bows / Projectile weapons',
      aptitudeOnly: true,
      immutable: true,
    },
  },
  {
    id: 'dt_firemaker',
    name: 'Firemaker',
    source: 'Dreamtime',
    categoryLabel: 'Natural Gift',
    refPage: 'Dreamtime p. 14',
    bookSp: 5,
    powerType: 'blast',
    attrSource: 'HLT',
    summary: 'Kindles flame on burnable focus with selective burn (10s conc, drains HLT, Aptitude only, Immutable).',
    categories: { ranged: false, others: false, invisible: false, constant: false, conscious: true, inherent: false },
    modifiers: {
      concTime: '10s',
      concEachUse: true,
      gesturesOrVocal: 'one',
      causesSpecialEffects: ['Selective burn'],
      aptitudeOnly: true,
      immutable: true,
    },
  },
  {
    id: 'dt_stoneskin',
    name: 'Stoneskin',
    source: 'Dreamtime',
    categoryLabel: 'Natural Gift',
    refPage: 'Dreamtime p. 15',
    bookSp: 10,
    powerType: 'armor',
    attrSource: 'POW',
    summary: 'Constant independent stone-hard hide (AV = POW Aptitude, Visible, Inherent, Immutable).',
    categories: { ranged: false, others: false, invisible: false, constant: true, conscious: false, inherent: true },
    modifiers: { aptitudeOnly: true, immutable: true },
  },
  {
    id: 'dt_seagift',
    name: 'Seagift',
    source: 'Dreamtime',
    categoryLabel: 'Natural Gift',
    refPage: 'Dreamtime p. 15',
    bookSp: 12,
    powerType: 'protect',
    attrSource: 'POW',
    summary: 'Breathe & endure rivers/seas safely (Invisible, Conscious, Inherent, Psych Lim: respect water shakt).',
    categories: { ranged: false, others: false, invisible: true, constant: false, conscious: true, inherent: true },
    modifiers: {
      psychLimRequired: true,
      limitedEffectSp: 1,
      limitedEffectNote: 'Rivers & seas only',
      immutable: true,
    },
  },
  {
    id: 'dt_tk_wind',
    name: 'Telekinesis (Wind)',
    source: 'Dreamtime',
    categoryLabel: 'Natural Gift',
    refPage: 'Dreamtime p. 15',
    bookSp: 9,
    powerType: 'telekinesis',
    attrSource: 'POW',
    summary: 'Invisible wind-borne telekinesis (only where winds blow, Aptitude only, Immutable).',
    categories: { ranged: false, others: false, invisible: true, constant: false, conscious: true, inherent: false },
    modifiers: {
      limitedEffectSp: 1,
      limitedEffectNote: 'Only where winds blow',
      aptitudeOnly: true,
      immutable: true,
    },
  },
  {
    id: 'dt_rockshaper',
    name: 'Rockshaper',
    source: 'Dreamtime',
    categoryLabel: 'Natural Gift',
    refPage: 'Dreamtime p. 16',
    bookSp: 5,
    powerType: 'create',
    attrSource: 'HLT',
    summary: 'Shapes stone/earth with moisture infusion (Min POW 6, 10s, Prepared, Whole object only, Stone/earth only).',
    categories: { ranged: false, others: false, invisible: false, constant: false, conscious: true, inherent: false },
    modifiers: {
      minAttrRequired: true,
      minAttrThreshold: 6,
      concTime: '10s',
      concEachUse: true,
      gesturesOrVocal: 'one',
      preparedTripwire: true,
      causesSpecialEffects: ['Moisture shaping'],
      aptitudeOnly: true,
      limitedEffectSp: 4,
      limitedEffectNote: 'Stone/earth only',
      customLimitations: [{ id: 'dt_whole_obj', label: 'Whole object only', spReduction: 3 }],
      immutable: true,
    },
  },
  {
    id: 'dt_beastgift',
    name: 'Beastgift',
    source: 'Dreamtime',
    categoryLabel: 'Natural Gift',
    refPage: 'Dreamtime p. 16',
    bookSp: 7,
    powerType: 'clairsentience',
    attrSource: 'POW',
    summary: 'Share senses with one animal species (Ranged, Invisible, 10s, beast won’t harm caster, Backfires).',
    categories: { ranged: true, others: false, invisible: true, constant: false, conscious: true, inherent: true },
    modifiers: {
      concTime: '10s',
      gesturesOrVocal: 'one',
      causesSpecialEffects: ['Beast will not harm user'],
      backfiresOnFail: true,
      psychLimRequired: true,
      limitedEffectSp: 3,
      limitedEffectNote: 'Single beast type only',
      customLimitations: [{ id: 'dt_beast_res', label: 'POW vs POW+4 (target beast resists)', spReduction: 3 }],
      immutable: true,
    },
  },

  // ── DREAMTIME SHAMANIC RITUALS (pp. 17–19) ──────────────────────────────────
  {
    id: 'dt_banish_unwholesome',
    name: 'Banishing the Unwholesome',
    source: 'Dreamtime',
    categoryLabel: 'Shamanic Ritual',
    refPage: 'Dreamtime p. 17',
    bookSp: 10,
    powerType: 'block',
    attrSource: 'HLT',
    summary: '1-hr ritual with spirit rattle to annihilate a taboo/curse (includes +1 Time Multiple).',
    categories: { ranged: false, others: true, invisible: false, constant: false, conscious: true, inherent: false },
    modifiers: {
      minAttrRequired: true,
      minAttrThreshold: 3,
      concTime: '1h',
      concEachUse: true,
      gesturesOrVocal: 'both',
      castingRollDiff: 6,
      castingSkillName: 'Spirit knowledge',
      causesSpecialEffects: ['Permanent annihilation of curse/taboo'],
      backfiresOnFail: true,
      aptitudeOnly: true,
      limitedEffectSp: 3,
      limitedEffectNote: 'Taboos & curses only',
    },
    multiples: [{ type: 'time', count: 1, label: 'Ritual Duration (Time Mult)' }],
  },
  {
    id: 'dt_speak_ancestors',
    name: 'Speak with Ancestors',
    source: 'Dreamtime',
    categoryLabel: 'Shamanic Ritual',
    refPage: 'Dreamtime p. 18',
    bookSp: 10,
    powerType: 'detect',
    attrSource: 'HLT',
    summary: '1-hr ritual using remains for two-way truthful communion with ancestral spirits.',
    categories: { ranged: false, others: true, invisible: false, constant: false, conscious: true, inherent: false },
    modifiers: {
      minAttrRequired: true,
      minAttrThreshold: 3,
      concTime: '1h',
      gesturesOrVocal: 'both',
      castingRollDiff: 6,
      castingSkillName: 'Spirit knowledge',
      targetResistLevel: 2,
      targetResistStat: 'POW',
      causesSpecialEffects: ['Two-way communication', 'Compels truth'],
      sideEffect: true,
      sideEffectNote: 'Headache',
      backfiresOnFail: true,
      limitedEffectSp: 1,
      limitedEffectNote: 'Spirits only',
    },
  },
  {
    id: 'dt_blessing_earth',
    name: 'Blessing of the Earth Mother',
    source: 'Dreamtime',
    categoryLabel: 'Shamanic Ritual',
    refPage: 'Dreamtime p. 18',
    bookSp: 16,
    powerType: 'add',
    attrSource: 'POW',
    summary: '1-hr prepared ritual blessing others for up to 1 week (+1 Time Multiple).',
    categories: { ranged: false, others: true, invisible: false, constant: false, conscious: true, inherent: true },
    modifiers: {
      minAttrRequired: true,
      minAttrThreshold: 3,
      concTime: '1h',
      concEachUse: true,
      gesturesOrVocal: 'both',
      castingRollDiff: 6,
      castingSkillName: 'Spirit knowledge',
      targetResistLevel: 3,
      targetResistStat: 'POW',
      backfiresOnFail: true,
      preparedTripwire: true,
    },
    multiples: [{ type: 'time', count: 1, label: 'Blessing Duration (up to 1 wk)' }],
  },
  {
    id: 'dt_endless_dream',
    name: 'Journey to the Endless Dream',
    source: 'Dreamtime',
    categoryLabel: 'Shamanic Ritual',
    refPage: 'Dreamtime p. 19',
    bookSp: 10,
    powerType: 'block',
    attrSource: 'POW',
    summary: '1-hr funerary ritual using remains to permanently lay the dead to rest (+1 Time Multiple).',
    categories: { ranged: false, others: true, invisible: false, constant: false, conscious: true, inherent: false },
    modifiers: {
      minAttrRequired: true,
      minAttrThreshold: 3,
      concTime: '1h',
      concEachUse: true,
      gesturesOrVocal: 'both',
      castingRollDiff: 6,
      castingSkillName: 'Spirit knowledge',
      targetResistLevel: 1,
      targetResistStat: 'POW',
      causesSpecialEffects: ['Permanent banishment to Endless Dream'],
      backfiresOnFail: true,
      limitedEffectSp: 4,
      limitedEffectNote: 'The dead only',
    },
    multiples: [{ type: 'time', count: 1, label: 'Permanent Rest (Time Mult)' }],
  },
  {
    id: 'dt_bind_angry_spirit',
    name: 'Bind the Angry Spirit',
    source: 'Dreamtime',
    categoryLabel: 'Shamanic Ritual',
    refPage: 'Dreamtime p. 19',
    bookSp: 10,
    powerType: 'block',
    attrSource: 'POW',
    summary: '1-hr inherent shamanic exorcism that breaks possession and binds angry spirits.',
    categories: { ranged: false, others: true, invisible: false, constant: false, conscious: true, inherent: true },
    modifiers: {
      minAttrRequired: true,
      minAttrThreshold: 3,
      concTime: '1h',
      concEachUse: true,
      gesturesOrVocal: 'both',
      castingRollDiff: 6,
      castingSkillName: 'Spirit knowledge',
      targetResistLevel: 1,
      targetResistStat: 'POW',
      backfiresOnFail: true,
      causesSpecialEffects: ['Breaks possession'],
      limitedEffectSp: 4,
      limitedEffectNote: 'Angry spirits only',
    },
  },

  // ── APOCALYPSE PSIONICS (pp. 33–37) ─────────────────────────────────────────
  {
    id: 'ap_psi_leech',
    name: 'Psychic Leech',
    source: 'Apocalypse',
    categoryLabel: 'Psionics',
    refPage: 'Apocalypse p. 33',
    bookSp: 6,
    powerType: 'absorb',
    attrSource: 'POW',
    summary: 'Absorbs incoming psionic energy only (Min POW 3, Gestures, Backfire KO, Headache side effect).',
    categories: { ranged: false, others: false, invisible: false, constant: false, conscious: true, inherent: true },
    modifiers: {
      gesturesOrVocal: 'one',
      minAttrRequired: true,
      minAttrThreshold: 3,
      backfiresOnFail: true,
      sideEffect: true,
      sideEffectNote: 'Headache; Backfire causes KO',
      limitedEffectSp: 5,
      limitedEffectNote: 'Psionics only',
      customLimitations: [{ id: 'ap_leech_res', label: 'POW vs POW+0', spReduction: 1 }],
    },
  },
  {
    id: 'ap_psi_armor',
    name: 'Psychic Armor',
    source: 'Apocalypse',
    categoryLabel: 'Psionics',
    refPage: 'Apocalypse p. 33',
    bookSp: 8,
    powerType: 'armor',
    attrSource: 'HLT',
    summary: 'Mental shield preventing one specific mental psionic attack (Drains HLT, Headache, Immutable).',
    categories: { ranged: false, others: false, invisible: false, constant: false, conscious: true, inherent: true },
    modifiers: {
      preventsSpecialEffects: ['Mental psionic attack'],
      limitedEffectSp: 5,
      limitedEffectNote: 'Specific mental attack only',
      sideEffect: true,
      sideEffectNote: 'Headache',
      immutable: true,
    },
  },
  {
    id: 'ap_pyrokinesis',
    name: 'Pyrokinesis',
    source: 'Apocalypse',
    categoryLabel: 'Psionics',
    refPage: 'Apocalypse p. 34',
    bookSp: 7,
    powerType: 'blast',
    attrSource: 'HLT',
    summary: 'Ranged fire shaping & blast from existing fire focus (5s conc, Aptitude only, Pyromania Psych Lim).',
    categories: { ranged: true, others: false, invisible: false, constant: false, conscious: true, inherent: false },
    modifiers: {
      concTime: '5s',
      concEachUse: true,
      causesSpecialEffects: ['Shape & manipulate fire'],
      aptitudeOnly: true,
      psychLimRequired: true,
      immutable: true,
    },
  },
  {
    id: 'ap_echolocation',
    name: 'Echolocation',
    source: 'Apocalypse',
    categoryLabel: 'Psionics',
    refPage: 'Apocalypse p. 34',
    bookSp: 20,
    powerType: 'detect',
    attrSource: 'POW',
    summary: 'Ranged invisible sonar allowing full combat targeting (weak vs ultrasonics, Immutable).',
    categories: { ranged: true, others: false, invisible: true, constant: false, conscious: true, inherent: true },
    modifiers: {
      sideEffect: true,
      sideEffectNote: 'Headache',
      causesSpecialEffects: ['Usable for combat targeting'],
      weaknessRoll: 'uncommon_5',
      weaknessNote: 'Ultrasonics disrupt sense',
      immutable: true,
    },
  },
  {
    id: 'ap_coercion',
    name: 'Coercion',
    source: 'Apocalypse',
    categoryLabel: 'Psionics',
    refPage: 'Apocalypse p. 35',
    bookSp: 5,
    powerType: 'dominate',
    attrSource: 'POW',
    summary: 'Ranged invisible mental domination requiring visual contact (Min POW 6, 10s, POW vs POW+4, Immutable).',
    categories: { ranged: true, others: true, invisible: true, constant: false, conscious: true, inherent: true },
    modifiers: {
      minAttrRequired: true,
      minAttrThreshold: 6,
      concTime: '10s',
      targetResistLevel: 3,
      targetResistStat: 'POW',
      weaknessRoll: 'common_3',
      weaknessNote: 'Requires visual contact',
      backfiresOnFail: true,
      sideEffect: true,
      sideEffectNote: '1-pt headache (3-pt headache on backfire)',
      immutable: true,
    },
  },
  {
    id: 'ap_psi_strike',
    name: 'Psychic Strike',
    source: 'Apocalypse',
    categoryLabel: 'Psionics',
    refPage: 'Apocalypse p. 35',
    bookSp: 12,
    powerType: 'mental_blast',
    attrSource: 'POW',
    summary: 'Ranged mental blast bypassing armor (Min POW 3, 2s conc, POW vs POW+4, Backfires on self).',
    categories: { ranged: true, others: true, invisible: false, constant: false, conscious: true, inherent: true },
    modifiers: {
      minAttrRequired: true,
      minAttrThreshold: 3,
      concTime: '2s',
      concEachUse: true,
      targetResistLevel: 3,
      targetResistStat: 'POW',
      backfiresOnFail: true,
      sideEffect: true,
      sideEffectNote: 'Headache',
    },
  },
  {
    id: 'ap_psi_damping',
    name: 'Psychic Damping',
    source: 'Apocalypse',
    categoryLabel: 'Psionics',
    refPage: 'Apocalypse p. 36',
    bookSp: 12,
    powerType: 'block',
    attrSource: 'POW',
    summary: 'Invisible anti-psionic blocking field (Min POW 6, 5s conc, Psionics only, Headache).',
    categories: { ranged: false, others: false, invisible: true, constant: false, conscious: true, inherent: true },
    modifiers: {
      minAttrRequired: true,
      minAttrThreshold: 6,
      concTime: '5s',
      sideEffect: true,
      sideEffectNote: 'Headache',
      limitedEffectSp: 4,
      limitedEffectNote: 'Psionics only',
    },
  },
  {
    id: 'ap_pain_inducement',
    name: 'Pain Inducement',
    source: 'Apocalypse',
    categoryLabel: 'Psionics',
    refPage: 'Apocalypse p. 36',
    bookSp: 9,
    powerType: 'subtract',
    attrSource: 'HLT',
    summary: 'Touch-delivered agony subtracting target AGL (Min POW 3, 1s, Melee combat roll, weak vs Pain Tolerance).',
    categories: { ranged: false, others: false, invisible: false, constant: false, conscious: false, inherent: true },
    modifiers: {
      minAttrRequired: true,
      minAttrThreshold: 3,
      concTime: '1s',
      combatRollEnabled: true,
      combatRollType: 'melee',
      causesSpecialEffects: ['Debilitating agony (subtracts AGL)'],
      weaknessRoll: 'very_uncommon_7',
      weaknessNote: 'Resisted/blunted by Pain Tolerance',
      immutable: true,
    },
  },
  {
    id: 'ap_psyche_sight',
    name: 'Psyche Sight',
    source: 'Apocalypse',
    categoryLabel: 'Psionics',
    refPage: 'Apocalypse p. 37',
    bookSp: 5,
    powerType: 'precognition',
    attrSource: 'POW',
    summary: 'Independent danger-sense precognition for immediate self-defense (Aptitude only, Unreliable 7−, Immutable).',
    categories: { ranged: false, others: false, invisible: true, constant: false, conscious: false, inherent: true },
    modifiers: {
      sideEffect: true,
      sideEffectNote: 'Breaks concentration',
      aptitudeOnly: true,
      limitedEffectSp: 3,
      limitedEffectNote: 'Immediate self-defense only',
      weaknessRoll: 'very_uncommon_7',
      weaknessNote: 'Unreliable (fails on 7−)',
      immutable: true,
    },
  },
  {
    id: 'ap_schreck',
    name: 'Schreck (Banshee Wail)',
    source: 'Apocalypse',
    categoryLabel: 'Psionics',
    refPage: 'Apocalypse p. 37',
    bookSp: 8,
    powerType: 'blast',
    attrSource: 'HLT',
    damageMode: 'nonlethal',
    summary: 'Ranged non-lethal sonic shriek (1s, whisper-only side effect, affects hearing targets only, Immutable).',
    categories: { ranged: true, others: false, invisible: false, constant: false, conscious: true, inherent: true },
    modifiers: {
      concTime: '1s',
      sideEffect: true,
      sideEffectNote: 'Voice reduced to whisper afterward',
      weaknessRoll: 'common_3',
      weaknessNote: 'Hearing targets only',
      immutable: true,
    },
  },

  // ── APOCALYPSE SORCERY / RITUAL / DEVOTIONAL (pp. 38–43) ────────────────────
  {
    id: 'ap_fang_spray',
    name: 'Fang Spray',
    source: 'Apocalypse',
    categoryLabel: 'Sorcery / Ritual',
    refPage: 'Apocalypse p. 38',
    bookSp: 11,
    powerType: 'blast',
    attrSource: 'HLT',
    summary: 'Hurls projectile focus as single lethal blast OR POW× DV1 spray (2s, Vocal+Gestures, RM0 combat roll).',
    categories: { ranged: true, others: false, invisible: false, constant: false, conscious: false, inherent: false },
    modifiers: {
      concTime: '2s',
      concEachUse: true,
      gesturesOrVocal: 'both',
      combatRollEnabled: true,
      combatRollType: 'ranged',
      combatRollExtraRm: 0,
      causesSpecialEffects: ['Single target OR POW × DV1 spray'],
    },
  },
  {
    id: 'ap_inescapable_devourer',
    name: 'Inescapable Devourer',
    source: 'Apocalypse',
    categoryLabel: 'Sorcery / Ritual',
    refPage: 'Apocalypse p. 38',
    bookSp: 11,
    powerType: 'shapeshift',
    attrSource: 'HLT',
    summary: 'Terrifying predatory transformation inducing Fear checks (Min POW 6, 1s, Diff 6 Sorcery, One purpose).',
    categories: { ranged: false, others: false, invisible: false, constant: false, conscious: true, inherent: false },
    modifiers: {
      minAttrRequired: true,
      minAttrThreshold: 6,
      concTime: '1s',
      castingRollDiff: 6,
      castingSkillName: 'Sorcery',
      gesturesOrVocal: 'both',
      causesSpecialEffects: ['Forces Fear checks'],
      limitedEffectSp: 4,
      limitedEffectNote: 'Single horrific devourer form/purpose',
    },
  },
  {
    id: 'ap_spirit_aid',
    name: 'Spirit Aid',
    source: 'Apocalypse',
    categoryLabel: 'Sorcery / Ritual',
    refPage: 'Apocalypse p. 39',
    bookSp: 10,
    powerType: 'create',
    attrSource: 'POW',
    summary: '10-min summoning ritual for one spirit type (+1 Power Multiple; Backfire: spirit attacks caster).',
    categories: { ranged: false, others: false, invisible: false, constant: false, conscious: true, inherent: false },
    modifiers: {
      minAttrRequired: true,
      minAttrThreshold: 6,
      concTime: '10m',
      castingRollDiff: 8,
      castingSkillName: 'Sorcery',
      backfiresOnFail: true,
      limitedEffectSp: 5,
      limitedEffectNote: 'One spirit type only',
    },
    multiples: [{ type: 'power', count: 1, label: 'Summoned Spirit Strength (Power Mult)' }],
  },
  {
    id: 'ap_spirit_bane',
    name: 'Spirit Bane',
    source: 'Apocalypse',
    categoryLabel: 'Sorcery / Ritual',
    refPage: 'Apocalypse p. 39',
    bookSp: 8,
    powerType: 'block',
    attrSource: 'POW',
    summary: '10-min prepared ward/banishment against spirits & conjured entities (+1 Power Multiple).',
    categories: { ranged: true, others: false, invisible: false, constant: false, conscious: false, inherent: false },
    modifiers: {
      minAttrRequired: true,
      minAttrThreshold: 6,
      concTime: '10m',
      concEachUse: true,
      gesturesOrVocal: 'both',
      preparedTripwire: true,
      castingRollDiff: 6,
      castingSkillName: 'Sorcery',
      limitedEffectSp: 5,
      limitedEffectNote: 'Spirits & created entities only',
    },
    multiples: [{ type: 'power', count: 1, label: 'Banishing Force (Power Mult)' }],
  },
  {
    id: 'ap_medusaemania',
    name: 'Medusaemania',
    source: 'Apocalypse',
    categoryLabel: 'Sorcery / Ritual',
    refPage: 'Apocalypse p. 40',
    bookSp: 9,
    powerType: 'shapeshift',
    attrSource: 'POW',
    summary: 'Transforms target toward stone (Touch, Others, Min POW 4, 2s, Vocal+Gestures, POW vs POW+0).',
    categories: { ranged: false, others: true, invisible: false, constant: false, conscious: false, inherent: false },
    modifiers: {
      minAttrRequired: true,
      minAttrThreshold: 4,
      concTime: '2s',
      gesturesOrVocal: 'both',
      targetResistLevel: 1,
      targetResistStat: 'POW',
    },
  },
  {
    id: 'ap_sword_dervish',
    name: 'Sword Dervish',
    source: 'Apocalypse',
    categoryLabel: 'Sorcery / Ritual',
    refPage: 'Apocalypse p. 40',
    bookSp: 13,
    powerType: 'create',
    attrSource: 'HLT',
    summary: '10-min ritual animating 10 kg of blades into an independent whirling construct (+1 Power & +1 Time Mult).',
    categories: { ranged: false, others: false, invisible: false, constant: false, conscious: true, inherent: false },
    modifiers: {
      minAttrRequired: true,
      minAttrThreshold: 4,
      concTime: '10m',
      gesturesOrVocal: 'both',
      causesSpecialEffects: ['Independent animated construct'],
      backfiresOnFail: true,
      limitedEffectSp: 5,
      limitedEffectNote: 'Sword dervish construct only (focus: 10 kg blades)',
    },
    multiples: [
      { type: 'power', count: 1, label: 'Construct Strength (Power Mult)' },
      { type: 'time', count: 1, label: 'Animation Duration (Time Mult)' },
    ],
  },
  {
    id: 'ap_death_sight',
    name: 'Death Sight',
    source: 'Apocalypse',
    categoryLabel: 'Sorcery / Ritual',
    refPage: 'Apocalypse p. 41',
    bookSp: 5,
    powerType: 'clairsentience',
    attrSource: 'POW',
    summary: 'See through an undead creature’s eyes (Ranged, Invisible, 10s, blind to own senses, Immutable).',
    categories: { ranged: true, others: true, invisible: true, constant: false, conscious: true, inherent: false },
    modifiers: {
      concTime: '10s',
      gesturesOrVocal: 'one',
      targetResistLevel: 1,
      targetResistStat: 'POW',
      backfiresOnFail: true,
      limitedEffectSp: 3,
      limitedEffectNote: 'Undead only; caster blind to own senses while linked',
      immutable: true,
    },
  },
  {
    id: 'ap_control_elements',
    name: 'Control Elements (Weather Control)',
    source: 'Apocalypse',
    categoryLabel: 'Sorcery / Ritual',
    refPage: 'Apocalypse p. 41',
    bookSp: 10,
    powerType: 'telekinesis',
    attrSource: 'HLT',
    summary: '10-min weather-shaping ritual (+1 Area Multiple; see Supplements Reference for Weather Area table).',
    categories: { ranged: false, others: false, invisible: false, constant: false, conscious: true, inherent: true },
    modifiers: {
      concTime: '10m',
      gesturesOrVocal: 'both',
      castingRollDiff: 8,
      castingSkillName: 'Sorcery',
      backfiresOnFail: true,
      causesSpecialEffects: ['Atmospheric & weather manipulation'],
      limitedEffectSp: 5,
      limitedEffectNote: 'Weather only',
    },
    multiples: [{ type: 'area', count: 1, label: 'Weather Radius (Area Mult)' }],
  },
  {
    id: 'ap_melt',
    name: 'Melt',
    source: 'Apocalypse',
    categoryLabel: 'Sorcery / Ritual',
    refPage: 'Apocalypse p. 42',
    bookSp: 18,
    powerType: 'shapeshift',
    attrSource: 'POW',
    summary: 'Liquefies living tissue on touch (Min POW 5, 1s, POW vs POW+6, +2 Time Multiples; Backfire: 3pt arm).',
    categories: { ranged: false, others: true, invisible: false, constant: false, conscious: true, inherent: false },
    modifiers: {
      concTime: '1s',
      minAttrRequired: true,
      minAttrThreshold: 5,
      targetResistLevel: 4,
      targetResistStat: 'POW',
      backfiresOnFail: true,
      limitedEffectSp: 3,
      limitedEffectNote: 'Living targets / single liquefied form only',
    },
    multiples: [{ type: 'time', count: 2, label: 'Sustained Melt (2× Time Mult)' }],
  },
  {
    id: 'ap_dominate_dead',
    name: 'Dominate Dead',
    source: 'Apocalypse',
    categoryLabel: 'Sorcery / Ritual',
    refPage: 'Apocalypse p. 42',
    bookSp: 10,
    powerType: 'dominate',
    attrSource: 'HLT',
    summary: 'Seizes control of Living Dead at range (Min POW 4, 1s, Diff 6 Sorcery, POW vs POW+0, gaunt side effect).',
    categories: { ranged: true, others: true, invisible: false, constant: false, conscious: true, inherent: false },
    modifiers: {
      concTime: '1s',
      minAttrRequired: true,
      minAttrThreshold: 4,
      targetResistLevel: 1,
      targetResistStat: 'POW',
      castingRollDiff: 6,
      castingSkillName: 'Sorcery',
      backfiresOnFail: true,
      limitedEffectSp: 3,
      limitedEffectNote: 'Living Dead only',
      sideEffect: true,
      sideEffectNote: 'Gaunt, pale appearance',
    },
  },
  {
    id: 'ap_repel_dead',
    name: 'Repel Dead',
    source: 'Apocalypse',
    categoryLabel: 'Sorcery / Ritual',
    refPage: 'Apocalypse p. 43',
    bookSp: 11,
    powerType: 'armor',
    attrSource: 'HLT',
    summary: 'Protective ward repelling undead & spirits (Min POW 4, 1s, Diff 6 Sorcery, Inherent).',
    categories: { ranged: false, others: false, invisible: false, constant: false, conscious: true, inherent: true },
    modifiers: {
      concTime: '1s',
      minAttrRequired: true,
      minAttrThreshold: 4,
      castingRollDiff: 6,
      castingSkillName: 'Sorcery',
      limitedEffectSp: 4,
      limitedEffectNote: 'Undead & spirits only',
    },
  },
  {
    id: 'ap_elemental_form',
    name: 'Elemental Form',
    source: 'Apocalypse',
    categoryLabel: 'Sorcery / Ritual',
    refPage: 'Apocalypse p. 43',
    bookSp: 10,
    powerType: 'shapeshift',
    attrSource: 'HLT',
    summary: 'Transform self into a single element (Min POW 6, 5s, Diff 10 Sorcery, +1 Time Multiple).',
    categories: { ranged: false, others: false, invisible: false, constant: false, conscious: true, inherent: true },
    modifiers: {
      concTime: '5s',
      minAttrRequired: true,
      minAttrThreshold: 6,
      castingRollDiff: 10,
      castingSkillName: 'Sorcery',
      limitedEffectSp: 5,
      limitedEffectNote: 'Single element only',
      sideEffect: true,
      sideEffectNote: 'Leaves elemental traces',
    },
    multiples: [{ type: 'time', count: 1, label: 'Elemental Duration (Time Mult)' }],
  },
];

export const CORPS_SAMPLE_POWER_PRESETS: CorpsSamplePowerPreset[] = SAMPLE_POWER_SPECS.map(makeSamplePreset);

function normalizeSixCategories(raw: Partial<SixCategories> | undefined, legacy?: Partial<PowerBuilderInput>): SixCategories {
  return {
    ranged: raw?.ranged ?? legacy?.ranged ?? DEFAULT_SIX_CATEGORIES.ranged,
    others: raw?.others ?? legacy?.others ?? DEFAULT_SIX_CATEGORIES.others,
    invisible: raw?.invisible ?? legacy?.invisible ?? DEFAULT_SIX_CATEGORIES.invisible,
    constant: raw?.constant ?? legacy?.constant ?? DEFAULT_SIX_CATEGORIES.constant,
    conscious: raw?.conscious ?? legacy?.conscious ?? DEFAULT_SIX_CATEGORIES.conscious,
    inherent: raw?.inherent ?? legacy?.inherent ?? DEFAULT_SIX_CATEGORIES.inherent,
  };
}

function normalizeModifierBlock(raw: Partial<PowerModifierBlock> | undefined): PowerModifierBlock {
  if (!raw || typeof raw !== 'object') return cloneModifierBlock(DEFAULT_MODIFIER_BLOCK);
  const customEnhancements: CustomPowerEnhancement[] = Array.isArray(raw.customEnhancements)
    ? raw.customEnhancements
        .filter((c) => c && typeof c === 'object')
        .map((c, idx) => ({
          id: typeof c.id === 'string' && c.id ? c.id : `cenh_${idx}_${Date.now().toString(36)}`,
          label: typeof c.label === 'string' ? c.label : '',
          spAddition: Math.round(Number(c.spAddition) || 0),
          valueText: typeof c.valueText === 'string' ? c.valueText : undefined,
          note: typeof c.note === 'string' ? c.note : undefined,
        }))
    : [];

  const customLimitations: CustomPowerLimitation[] = Array.isArray(raw.customLimitations)
    ? raw.customLimitations
        .filter((c) => c && typeof c === 'object')
        .map((c, idx) => ({
          id: typeof c.id === 'string' && c.id ? c.id : `clim_${idx}_${Date.now().toString(36)}`,
          label: typeof c.label === 'string' ? c.label : '',
          spReduction: Math.round(Number(c.spReduction) || 0),
          valueText: typeof c.valueText === 'string' ? c.valueText : undefined,
          note: typeof c.note === 'string' ? c.note : undefined,
        }))
    : [];

  return {
    ...cloneModifierBlock(DEFAULT_MODIFIER_BLOCK),
    ...raw,
    minAttrThreshold: Math.max(1, Math.round(Number(raw.minAttrThreshold) || 4)),
    combatRollExtraRm: Math.max(0, Math.round(Number(raw.combatRollExtraRm) || 0)),
    limitedEffectSp: Math.max(0, Math.min(5, Math.round(Number(raw.limitedEffectSp) || 0))),
    similarPowerSp: Math.max(0, Math.min(5, Math.round(Number(raw.similarPowerSp) || 0))),
    similarSchoolPenaltySp: Math.max(
      0,
      Math.min(10, Math.round(Number(raw.similarSchoolPenaltySp) || 0))
    ),
    causesSpecialEffects: Array.isArray(raw.causesSpecialEffects)
      ? raw.causesSpecialEffects.filter((s): s is string => typeof s === 'string')
      : [],
    preventsSpecialEffects: Array.isArray(raw.preventsSpecialEffects)
      ? raw.preventsSpecialEffects.filter((s): s is string => typeof s === 'string')
      : [],
    customEnhancements,
    customLimitations,
  };
}

export function normalizePowerInput(raw: Partial<PowerBuilderInput> | null | undefined): PowerBuilderInput {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_POWER_INPUT,
      categories: { ...DEFAULT_SIX_CATEGORIES },
      modifiers: cloneModifierBlock(DEFAULT_MODIFIER_BLOCK),
      multiples: [],
    };
  }

  // Migrate attrSource from legacy fundingMode / lowercase 'pow' / 'hlt'
  let attrSource: PowerAttrSource = normalizePowerAttrSource(raw.attrSource);
  if (!raw.attrSource && raw.fundingMode) {
    if (raw.fundingMode === 'dedicated_pow') attrSource = 'item_pow';
    else attrSource = 'POW';
  }

  let powerType: CorpsPowerType = raw.powerType || 'blast';
  let showReligiousDifficulty = Boolean(raw.showReligiousDifficulty);
  if (powerType === 'divine_miracle') {
    powerType = 'custom';
    showReligiousDifficulty = true;
  }

  const categories = normalizeSixCategories(raw.categories, raw);
  const modifiers = normalizeModifierBlock(raw.modifiers);

  // Migrate legacy customLimitations / legacy limitations array if no new modifiers block was saved
  if (!raw.modifiers) {
    const legacyCustom: CustomPowerLimitation[] = [];
    if (Array.isArray(raw.customLimitations)) {
      for (const c of raw.customLimitations) {
        if (c && typeof c === 'object') {
          legacyCustom.push({
            id: c.id || `clim_mig_${Math.random().toString(36).slice(2, 6)}`,
            label: c.label || '',
            spReduction: Math.max(0, Math.round(Number(c.spReduction) || 0)),
            note: c.note,
          });
        }
      }
    } else if (raw.customLimitationLabel || raw.customLimitationSp) {
      legacyCustom.push({
        id: 'clim_legacy',
        label: raw.customLimitationLabel || 'Custom Limitation',
        spReduction: Math.max(0, Math.round(Number(raw.customLimitationSp) || 0)),
      });
    }
    if (Array.isArray(raw.limitations)) {
      if (raw.limitations.includes('gesture')) modifiers.gesturesOrVocal = 'both';
      else if (raw.limitations.includes('gesture_only') || raw.limitations.includes('incantation_only')) {
        modifiers.gesturesOrVocal = 'one';
      }
      if (raw.limitations.includes('prep_1_phase')) modifiers.concTime = '1s';
      else if (raw.limitations.includes('prep_1_turn')) modifiers.concTime = '5s';
      else if (raw.limitations.includes('prep_1_min')) modifiers.concTime = '1m';
      else if (raw.limitations.includes('prep_10_min')) modifiers.concTime = '10m';
      else if (raw.limitations.includes('prep_1_hour')) modifiers.concTime = '1h';
      if (raw.limitations.includes('focus_bulky')) modifiers.bulkyOver5kg = true;
      if (raw.limitations.includes('focus_immobile')) modifiers.immovableOver100kg = true;
      if (raw.limitations.includes('uses_single')) modifiers.limitedUses = '1';
      else if (raw.limitations.includes('uses_1_day')) modifiers.limitedUses = '1';
      else if (raw.limitations.includes('limited_uses')) modifiers.limitedUses = '2_3';
      else if (raw.limitations.includes('uses_4_day')) modifiers.limitedUses = '4_8';
      else if (raw.limitations.includes('uses_8_day')) modifiers.limitedUses = '9_15';
      else if (raw.limitations.includes('uses_16_day')) modifiers.limitedUses = '16_24';
      if (raw.limitations.includes('side_effect') || raw.limitations.includes('side_effect_minor')) {
        modifiers.sideEffect = true;
      }
    }
    if (Array.isArray(raw.enhancements) && raw.enhancements.includes('armor_piercing')) {
      modifiers.causesSpecialEffects.push('Armor-Piercing (½ AV)');
    }
    if (legacyCustom.length > 0) modifiers.customLimitations = legacyCustom;
  }

  // Migrate legacy multiples counts into PowerMultipleEntry[] if multiples array is absent
  let multiples: PowerMultipleEntry[] = [];
  if (Array.isArray(raw.multiples)) {
    multiples = raw.multiples
      .filter((m) => m && typeof m === 'object')
      .map((m, i) => {
        const mType: PowerMultipleType =
          m.type === 'power' || m.type === 'area' || m.type === 'time' || m.type === 'target'
            ? m.type
            : 'power';
        const maxF = mType === 'time' ? 4.0 : 2.0;
        const factor = Math.max(1.05, Math.min(maxF, Number(m.factor) || maxF));
        const count = Math.max(1, Math.round(Number(m.count) || 1));
        return {
          id: typeof m.id === 'string' && m.id ? m.id : `mult_${i}_${Date.now().toString(36)}`,
          label: typeof m.label === 'string' && m.label.trim() ? m.label : `${mType[0].toUpperCase()}${mType.slice(1)} Multiple #${i + 1}`,
          type: mType,
          dependencyMode: m.dependencyMode === 'independent' ? 'independent' : 'stacked',
          count,
          factor,
          areaMode: m.areaMode || (mType === 'area' ? 'radius' : undefined),
          areaCustomNote: typeof m.areaCustomNote === 'string' ? m.areaCustomNote : '',
          inheritCategories: m.inheritCategories !== false,
          categories: normalizeSixCategories(m.categories, raw),
          inheritModifiers: m.inheritModifiers !== false,
          modifiers: normalizeModifierBlock(m.modifiers),
          conditionNote: typeof m.conditionNote === 'string' ? m.conditionNote : '',
        };
      });
  } else {
    let idx = 1;
    for (let i = 0; i < Math.min(4, Number(raw.powerMultiple) || 0); i++) {
      multiples.push(createDefaultMultiple('power', categories, modifiers, idx++));
    }
    for (let i = 0; i < Math.min(4, Number(raw.areaMultiple) || 0); i++) {
      multiples.push(createDefaultMultiple('area', categories, modifiers, idx++));
    }
    for (let i = 0; i < Math.min(6, Number(raw.timeMultiple) || 0); i++) {
      multiples.push(createDefaultMultiple('time', categories, modifiers, idx++));
    }
  }

  const multNum = Number(raw.campaignCostMultiplier);
  const campaignCostMultiplier = Number.isFinite(multNum) && multNum > 0 ? multNum : 1.0;

  return {
    name: typeof raw.name === 'string' ? raw.name : DEFAULT_POWER_INPUT.name,
    rulesMode: raw.rulesMode === 'expansion' ? 'expansion' : 'core',
    powerType,
    customPowerLabel: typeof raw.customPowerLabel === 'string' ? raw.customPowerLabel : '',
    attrSource,
    powLevel: Math.max(1, Math.round(Number(raw.powLevel) || DEFAULT_POWER_INPUT.powLevel)),
    campaignCostMultiplier,
    minCostOrder: raw.minCostOrder === 'after_multiplier' ? 'after_multiplier' : 'before_multiplier',
    allowFractionalBelow5Sp: Boolean(raw.allowFractionalBelow5Sp),
    timeFractionalFormula: raw.timeFractionalFormula === 'log4' ? 'log4' : 'linear',
    showReligiousDifficulty,
    frameworkPresetId: typeof raw.frameworkPresetId === 'string' ? raw.frameworkPresetId : '',
    categories,
    modifiers,
    multiples,
    damageMode: raw.damageMode === 'nonlethal' ? 'nonlethal' : 'lethal',
    baseDifficulty: Math.max(1, Math.round(Number(raw.baseDifficulty) || 4)),
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    statModifiers: Array.isArray(raw.statModifiers) ? raw.statModifiers : [],
    highlightColor: typeof raw.highlightColor === 'string' ? raw.highlightColor : undefined,
  };
}

export interface EvaluatedBlockCost {
  effectiveCategories: SixCategories;
  categorySpBreakdown: Array<{ id: keyof SixCategories; label: string; choice: string; sp: number }>;
  baseCategorySp: number;
  positiveModSp: number;
  negativeModSp: number;
  modifierLines: Array<{ label: string; delta: number; note?: string }>;
  rawBuiltSp: number;
  omniCapApplied: boolean;
  warnings: string[];
  canFailRoll: boolean;
}

export function evaluatePowerBlock(
  categories: SixCategories,
  mods: PowerModifierBlock,
  isBasePower: boolean,
  rulesMode: PowerRulesMode = 'core'
): EvaluatedBlockCost {
  const warnings: string[] = [];

  // Omni-Power (+10 SP) locks base 6 categories to 30 SP max (all 6 set to 5 SP)
  const effectiveCategories: SixCategories = mods.omniPower
    ? { ranged: true, others: true, invisible: true, constant: true, conscious: true, inherent: true }
    : { ...categories };

  const categorySpBreakdown: EvaluatedBlockCost['categorySpBreakdown'] = [
    {
      id: 'ranged',
      label: 'Range',
      choice: effectiveCategories.ranged
        ? mods.combatRollEnabled
          ? mods.combatRollType === 'ranged'
            ? `Ranged (RM ${Math.max(0, Math.round(Number(mods.combatRollExtraRm) || 0))})`
            : 'Melee (Combat Roll)'
          : 'Ranged (LOS)'
        : mods.combatRollEnabled && mods.combatRollType === 'melee'
          ? 'Melee / Touch (Combat Roll)'
          : 'Non-Ranged (Touch/Same Hex)',
      sp: effectiveCategories.ranged ? 5 : 2,
    },
    {
      id: 'others',
      label: 'Target',
      choice: effectiveCategories.others ? 'Usable on Others' : 'Self Only',
      sp: effectiveCategories.others ? 5 : 2,
    },
    {
      id: 'invisible',
      label: 'Visibility',
      choice: effectiveCategories.invisible ? 'Invisible' : 'Visible',
      sp: effectiveCategories.invisible ? 5 : 2,
    },
    {
      id: 'constant',
      label: 'Drain',
      choice: effectiveCategories.constant ? 'Constant (No Drain)' : 'Drains POW/HLT',
      sp: effectiveCategories.constant ? 5 : 2,
    },
    {
      id: 'conscious',
      label: 'Control',
      choice: effectiveCategories.conscious ? 'Conscious' : 'Automatic / Independent',
      sp: effectiveCategories.conscious ? 5 : 2,
    },
    {
      id: 'inherent',
      label: 'Source',
      choice: effectiveCategories.inherent ? 'Inherent' : 'Requires Focus',
      sp: effectiveCategories.inherent ? 5 : 2,
    },
  ];

  const baseCategorySp = categorySpBreakdown.reduce((s, c) => s + c.sp, 0);
  const modifierLines: Array<{ label: string; delta: number; note?: string }> = [];

  // Threshold & Prep
  if (mods.minAttrRequired) {
    modifierLines.push({
      label: `Min Rating ≥ ${mods.minAttrThreshold}`,
      delta: -1,
      note: `Must have at least ${mods.minAttrThreshold} to activate`,
    });
  }

  const concDef = CONC_TIME_OPTIONS.find((o) => o.id === mods.concTime) || CONC_TIME_OPTIONS[0];
  if (concDef.discount > 0) {
    modifierLines.push({
      label: `Concentration: ${concDef.label.split(' (')[0]}`,
      delta: -concDef.discount,
      note: 'Triggers Init 0 on last second, AWR Init after',
    });
    if (mods.delayedRelease === 'fixed') {
      const add = Math.ceil(concDef.discount / 2);
      modifierLines.push({ label: 'Delayed Release (Fixed)', delta: add, note: 'Basic p. 97' });
    } else if (mods.delayedRelease === 'variable') {
      modifierLines.push({ label: 'Delayed Release (Variable)', delta: concDef.discount, note: 'Basic p. 97' });
    }
  }
  if (mods.concEachUse) {
    modifierLines.push({ label: 'Concentration Each Use', delta: -2 });
  }
  if (mods.gesturesOrVocal === 'one') {
    modifierLines.push({ label: 'Gestures OR Vocalization', delta: -1 });
  } else if (mods.gesturesOrVocal === 'both') {
    const bothDelta = rulesMode === 'expansion' ? -2 : -1;
    modifierLines.push({
      label: 'Gestures AND Vocalization',
      delta: bothDelta,
      note:
        rulesMode === 'expansion'
          ? 'Expanded Rules (Exp. p. 25)'
          : 'Core v1.0 caps at −1 SP (Basic p. 96)',
    });
  }

  // Target Resistance
  if (mods.targetResistLevel > 0) {
    if (!effectiveCategories.others) {
      warnings.push('Target Resistance only applies to powers Usable on Others.');
    } else {
      const rDef = TARGET_RESIST_OPTIONS.find((o) => o.level === mods.targetResistLevel);
      if (rDef) {
        modifierLines.push({
          label: `Target Resists (POW vs ${mods.targetResistStat}${rDef.bonusText})`,
          delta: -rDef.discount,
        });
      }
    }
  }

  // Skill / Combat Roll Requirements
  const castDef = CASTING_ROLL_OPTIONS.find((o) => o.diff === mods.castingRollDiff);
  if (castDef && castDef.discount > 0) {
    const skLabel = mods.castingSkillName?.trim() ? ` (${mods.castingSkillName.trim()})` : '';
    modifierLines.push({
      label: `Casting / Knowledge Roll Diff ${castDef.diff}${skLabel}`,
      delta: -castDef.discount,
    });
  }
  if (mods.combatRollEnabled) {
    const extraRm = mods.combatRollType === 'ranged' ? Math.max(0, Math.round(Number(mods.combatRollExtraRm) || 0)) : 0;
    const netDelta = -3 + extraRm;
    modifierLines.push({
      label:
        mods.combatRollType === 'ranged'
          ? `Ranged Combat Roll (RM ${extraRm})`
          : 'Melee Combat Roll',
      delta: netDelta,
      note: extraRm > 0 ? `−3 base + ${extraRm} extra RM` : 'Range Mod 0',
    });
  }

  const canFailRoll =
    Boolean(castDef && castDef.discount > 0) ||
    mods.combatRollEnabled ||
    mods.weaknessRoll !== 'none' ||
    mods.concTime !== 'none' ||
    (mods.targetResistLevel > 0 && effectiveCategories.others) ||
    effectiveCategories.ranged;

  // General Modifiers
  if (mods.omniPower) {
    modifierLines.push({
      label: 'Omni-Power',
      delta: 10,
      note: 'Locks base 6 categories to 30 SP; final base cost capped at 30 SP unless offset',
    });
  }
  if (mods.preparedTripwire) {
    if (!effectiveCategories.conscious) {
      warnings.push('Prepared / Tripwire only works for powers under Conscious control (Basic p. 97).');
    }
    modifierLines.push({
      label: 'Prepared / Tripwire',
      delta: 5,
      note: '−1 current POW per active trap until triggered/released',
    });
  }
  for (const eff of mods.causesSpecialEffects) {
    const txt = eff.trim() || 'Special Effect';
    modifierLines.push({ label: `Causes: ${txt}`, delta: 5 });
  }
  for (const eff of mods.preventsSpecialEffects) {
    const txt = eff.trim() || 'Prevented Effect';
    modifierLines.push({ label: `Prevents: ${txt}`, delta: 1 });
  }
  if (mods.backfiresOnFail) {
    if (!canFailRoll) {
      warnings.push('Backfires on failure requires a roll or condition that can fail (Casting Roll, Combat Roll, Concentration, Target Resistance, Ranged AWR, or Weakness roll).');
    } else {
      modifierLines.push({ label: 'Backfires on Failure', delta: -3 });
    }
  }
  if (mods.sideEffect) {
    modifierLines.push({
      label: `Side Effect${mods.sideEffectNote.trim() ? `: ${mods.sideEffectNote.trim()}` : ''}`,
      delta: -1,
      note: '1 POW per 5 POW used diverted to detrimental effect',
    });
  }
  if (mods.aptitudeOnly) {
    modifierLines.push({
      label: 'Aptitude Only',
      delta: -3,
      note: 'Usable only at POW/HLT Aptitude; disallows Power Multiples',
    });
  }
  if (mods.psychLimRequired) {
    modifierLines.push({
      label: 'Requires Psych Lim (= Max Base POW)',
      delta: -3,
    });
  }
  if (mods.limitedEffectSp > 0) {
    const sp = Math.min(5, Math.max(1, Math.round(mods.limitedEffectSp)));
    modifierLines.push({
      label: `Limited Effect${mods.limitedEffectNote.trim() ? `: ${mods.limitedEffectNote.trim()}` : ''}`,
      delta: -sp,
    });
  }
  const weakDef = WEAKNESS_OPTIONS.find((w) => w.id === mods.weaknessRoll);
  if (weakDef && weakDef.discount > 0) {
    modifierLines.push({
      label: `Weakness (${weakDef.label.split(' (')[0]})${mods.weaknessNote.trim() ? `: ${mods.weaknessNote.trim()}` : ''}`,
      delta: -weakDef.discount,
    });
  }
  if (mods.immutable) {
    modifierLines.push({ label: 'Immutable Power', delta: -5, note: 'Modifiers cannot be changed later' });
  }
  if (mods.similarPowerSp > 0) {
    const sp = Math.min(5, Math.max(1, Math.round(mods.similarPowerSp)));
    modifierLines.push({
      label: `Similar Power School Bonus (${mods.similarPowerSphere.trim() || 'Chosen School/Element'})`,
      delta: -sp,
      note: 'Discount for powers fitting chosen school/element',
    });
  }
  if (mods.similarSchoolPenaltySp > 0) {
    const sp = Math.min(10, Math.max(1, Math.round(mods.similarSchoolPenaltySp)));
    modifierLines.push({
      label: `Similar School Penalty (${mods.similarSchoolPenaltySphere.trim() || mods.similarPowerSphere.trim() || 'Outside Chosen School/Element'})`,
      delta: sp,
      note: 'Penalty for powers that do not fit chosen school/element',
    });
  }

  // Focus / Object Modifiers
  if (mods.inObject) {
    modifierLines.push({
      label: 'Power in an Object',
      delta: 0,
      note: 'If stolen/destroyed SP is lost; see Enchanting Diff/AV/Cr',
    });
  }
  if (mods.bulkyOver5kg) {
    modifierLines.push({ label: 'Bulky / Not Concealable (>5 kg)', delta: -2 });
  }
  if (mods.immovableOver100kg) {
    modifierLines.push({ label: 'Not Movable (>100 kg)', delta: -5 });
  }
  const limUsesDef = LIMITED_USES_OPTIONS.find((u) => u.id === mods.limitedUses);
  if (limUsesDef && limUsesDef.discount > 0) {
    modifierLines.push({
      label: `Limited Uses: ${limUsesDef.label.split(' (')[0]}${mods.rechargeable ? ' (Rechargeable)' : ''}`,
      delta: -limUsesDef.discount,
      note: mods.rechargeable ? '1 hr per SP per charge' : undefined,
    });
  } else if (mods.rechargeable && mods.limitedUses !== 'unlimited') {
    modifierLines.push({
      label: `Limited Uses: ${limUsesDef?.label.split(' (')[0] || '25+'} (Rechargeable)`,
      delta: 0,
      note: '1 hr per SP per charge',
    });
  }

  // Custom Enhancements (+SP)
  for (const cenh of mods.customEnhancements || []) {
    const val = Math.round(Number(cenh.spAddition) || 0);
    const valSuffix = cenh.valueText?.trim() ? ` [${cenh.valueText.trim()}]` : '';
    if (val !== 0 || cenh.label.trim() || valSuffix) {
      modifierLines.push({
        label: `${cenh.label.trim() || 'Custom Enhancement'}${valSuffix}`,
        delta: val,
        note: cenh.note?.trim() || undefined,
      });
    }
  }

  // Custom Limitations (−SP)
  for (const clim of mods.customLimitations || []) {
    const val = Math.round(Number(clim.spReduction) || 0);
    const valSuffix = clim.valueText?.trim() ? ` [${clim.valueText.trim()}]` : '';
    if (val !== 0 || clim.label.trim() || valSuffix) {
      modifierLines.push({
        label: `${clim.label.trim() || 'Custom Limitation'}${valSuffix}`,
        delta: -val,
        note: clim.note?.trim() || undefined,
      });
    }
  }

  let positiveModSp = 0;
  let negativeModSp = 0;
  for (const line of modifierLines) {
    if (line.delta > 0) positiveModSp += line.delta;
    else if (line.delta < 0) negativeModSp += Math.abs(line.delta);
  }

  const rawBuiltSp = baseCategorySp + positiveModSp - negativeModSp;
  // CORPS Basic pp. 96–97: Omni-Power (+10 SP) requires buying the full 30 SP base (30 + 10 = 40 SP total before extra mods).
  // In play, any shifted configuration of the power must total <= 30 SP (not counting the +10 Omni-Power surcharge itself).
  const nonOmniConfigSp = mods.omniPower ? rawBuiltSp - 10 : rawBuiltSp;
  const omniCapApplied = Boolean(mods.omniPower && nonOmniConfigSp > 30);
  if (omniCapApplied) {
    warnings.push(
      `Omni-Power active config totals ${nonOmniConfigSp} SP (exceeds 30 SP in-play shift cap, Basic p. 97 — add ${nonOmniConfigSp - 30} SP of limitations when shifting to this config).`
    );
  }
  void isBasePower;

  return {
    effectiveCategories,
    categorySpBreakdown,
    baseCategorySp,
    positiveModSp,
    negativeModSp,
    modifierLines,
    rawBuiltSp,
    omniCapApplied,
    warnings,
    canFailRoll,
  };
}

export interface EvaluatedMultipleResult {
  entry: PowerMultipleEntry;
  effectiveCategories: SixCategories;
  effectiveModifiers: PowerModifierBlock;
  blockEval: EvaluatedBlockCost;
  /** Number of multiples in this entry (1 = +1× base, 3 = +3× base) */
  count: number;
  /** Total effect multiplier for this entry (e.g. 2^count for power/area/target, 4^count for time) */
  totalEffectFactor: number;
  /** Equivalent multiple units (e.g. 1, 2, 3, or 0.5 for a ×1.5 fractional multiple) */
  multipleUnits: number;
  fullStepBuiltSp: number;
  singleUnitFinalSp: number;
  isFractional: boolean;
  fractionalRawSp: number;
  finalMultipleSp: number;
  minFloorApplied: boolean;
  contextDiffs: string[];
  disallowedByAptitudeOnly: boolean;
}

export interface ObjectEnchantmentStats {
  enabled: boolean;
  totalApSp: number;
  enchantDiff: number | null; // ceil(sqrt(AP+SP)) if <= 36 else null (>36 impossible/beyond chart)
  itemAvBonus: number;        // +ceil(sqrt(AP+SP))
  creationHours: number;      // 25 hrs per SP
  creationCostCr: number;     // 1,000 Cr per SP
  rechargeHoursPerCharge: number | null; // 1 hr per SP per charge if rechargeable
}

export interface PowerBuilderResult {
  typeDef: CorpsPowerTypeDef;
  attrLabel: string;
  visibleLabel: 'Visible' | 'Invisible';
  categoryBreakdown: string;
  baseEval: EvaluatedBlockCost;
  baseRawSp: number;
  baseFinalSp: number;
  baseMinFloorApplied: boolean;
  multiplesEval: EvaluatedMultipleResult[];
  /** Sum of multiple units across all entries (1 = 2× Base, 3 = 4× Base) */
  totalMultipleUnits: number;
  multiplesTotalSp: number;
  totalSpBeforeCampaign: number;
  finalSpCost: number;
  finalApCost: number;
  campaignCostMultiplier: number;
  religiousMagicDiff: number | null;
  objectEnchantment: ObjectEnchantmentStats;
  sourcePow: number;
  aptitudeOnly: boolean;
  aptitudePow: number;
  basePow: number;
  maxEffectivePow: number;
  effectivePow: number;
  rangeLabel: string;
  areaLabel: string;
  durationLabel: string;
  targetsLabel: string;
  activationLabel: string;
  drainRuleText: string;
  exertionCost: number;
  difficulty: number;
  rollAttr: CharAttrKey;
  rollHint: string;
  effectSummary: string;
  limitationsSummary: string;
  conditionalStates: CharPowerConditionalState[];
  warnings: string[];
}

function describeCategoryDiffs(base: SixCategories, sub: SixCategories, mods: PowerModifierBlock, baseMods: PowerModifierBlock): string[] {
  const diffs: string[] = [];
  if (sub.ranged !== base.ranged) {
    const rangedTxt = mods.combatRollEnabled
      ? mods.combatRollType === 'ranged'
        ? `Ranged (RM ${Math.max(0, Math.round(Number(mods.combatRollExtraRm) || 0))})`
        : 'Melee (Combat Roll)'
      : 'Ranged (LOS)';
    diffs.push(sub.ranged ? rangedTxt : 'Touch / Same Hex');
  }
  if (sub.others !== base.others) diffs.push(sub.others ? 'Usable on Others' : 'Self Only');
  if (sub.invisible !== base.invisible) diffs.push(sub.invisible ? 'Invisible' : 'Visible');
  if (sub.constant !== base.constant) diffs.push(sub.constant ? 'No Drain' : 'Drains POW/HLT');
  if (sub.conscious !== base.conscious) diffs.push(sub.conscious ? 'Conscious' : 'Automatic');
  if (sub.inherent !== base.inherent) diffs.push(sub.inherent ? 'Inherent' : 'Requires Focus');

  if (mods.concTime !== baseMods.concTime) {
    const c = CONC_TIME_OPTIONS.find((x) => x.id === mods.concTime);
    diffs.push(`Conc: ${c ? c.label.split(' (')[0] : mods.concTime}`);
  }
  if (mods.gesturesOrVocal !== baseMods.gesturesOrVocal) {
    diffs.push(mods.gesturesOrVocal === 'both' ? 'Gestures+Vocal' : mods.gesturesOrVocal === 'one' ? 'Gesture/Vocal' : 'No Gestures');
  }
  if (mods.castingRollDiff !== baseMods.castingRollDiff && mods.castingRollDiff > 0) {
    diffs.push(`Casting Diff ${mods.castingRollDiff}`);
  }
  if (mods.combatRollEnabled !== baseMods.combatRollEnabled && mods.combatRollEnabled) {
    diffs.push(mods.combatRollType === 'ranged' ? `Ranged Combat (RM ${mods.combatRollExtraRm})` : 'Melee Combat Roll');
  }
  if (mods.limitedUses !== baseMods.limitedUses && mods.limitedUses !== 'unlimited') {
    const lu = LIMITED_USES_OPTIONS.find((x) => x.id === mods.limitedUses);
    if (lu) diffs.push(`Uses: ${lu.label.split(' (')[0]}`);
  }
  return diffs;
}

function formatEffectForPower(
  input: PowerBuilderInput,
  effPow: number,
  durationLabel: string
): string {
  const dmgMode = input.damageMode === 'nonlethal' ? 'Non-Lethal' : 'Lethal';
  const apNote = input.modifiers.causesSpecialEffects.some((s) => /armor[- ]?piercing|\bap\b/i.test(s))
    ? ' (AP)'
    : '';
  const attrTag = formatPowerAttrLabel(input.attrSource);
  const levelTag = input.modifiers.aptitudeOnly
    ? `${attrTag} Apt`
    : `Eff. ${attrTag}`;
  switch (input.powerType) {
    case 'blast':
      return `DV ${effPow} ${dmgMode}${apNote}`;
    case 'mental_blast':
      return `Psychic DV ${effPow} (ignores physical AV)`;
    case 'armor':
      return `Paranormal AV ${effPow}`;
    case 'telekinesis':
      return `Remote STR ${effPow} (Max Lift ${effPow * effPow * 5} kg; excess = m/s)`;
    case 'add':
      return `+${effPow} Attribute/Stat boost`;
    case 'subtract':
      return `−${effPow} Target Attribute/Stat penalty`;
    case 'absorb':
      return `Absorb/substitute up to ${effPow} (Attr/Skill/AV/Power)`;
    case 'block':
      return `Negate powers/effects up to ${effPow}`;
    case 'dominate':
      return `Dominate (${levelTag} ${effPow} vs WIL/POW)`;
    case 'telepathy':
      return `Telepathy (${levelTag} ${effPow})`;
    case 'teleport':
      return `Teleport (${levelTag} ${effPow}, AWR vs Range Diff)`;
    case 'clairsentience':
      return `Clairsentience (${levelTag} ${effPow}, AWR vs Range Diff)`;
    case 'detect':
      return `Detect (${levelTag} ${effPow}, AWR vs Range Diff)`;
    case 'precognition':
      return `Precognition (${levelTag} ${effPow})`;
    case 'protect':
      return `Protect Rating ${effPow}`;
    case 'create':
      return input.rulesMode === 'expansion'
        ? `Create up to ${effPow * effPow * 5} kg normal / ${effPow * effPow} AP+SP paranormal (${durationLabel}; −5 POW w/ formula)`
        : `Create up to ${effPow * effPow * 5} kg (STR ${effPow} lift) or ${effPow} AP/SP (${durationLabel})`;
    case 'shapeshift':
      return input.rulesMode === 'expansion'
        ? `Shapeshift (${effPow} POW: ±1/Size, +5 species/stats/power, +1 AV or Attr)`
        : `Shapeshift (${effPow} POW: 1/Attr or minor, 5/major; size ×2 = 5/10/20… POW)`;
    case 'alter_probability':
      return `Alter Probability (±${effPow} to any die roll in area before rolling)`;
    case 'thermokinesis':
      return `Thermokinesis (±${effPow * effPow}°C/sec · Living: HLT vs Diff ${effPow + 3} → WB dmg = fail · Object: DV ${Math.max(0, effPow - 3)})`;
    default:
      return `${input.customPowerLabel?.trim() || 'Custom Power'} (${levelTag} ${effPow})`;
  }
}

function formatDurationFromProduct(timeProduct: number, fullTimeCount: number): string {
  if (timeProduct <= 1.0001) return 'Instant / 1 sec';
  if (Math.abs(timeProduct - Math.pow(4, fullTimeCount)) < 0.01 && fullTimeCount < CORPS_TIME_STEPS.length) {
    return CORPS_TIME_STEPS[fullTimeCount].label;
  }
  const secs = roundHalfUp(timeProduct);
  if (secs < 60) return `${secs} sec`;
  if (secs < 3600) return `${Number((secs / 60).toFixed(1))} min`;
  if (secs < 86400) return `${Number((secs / 3600).toFixed(1))} hr`;
  return `${Number((secs / 86400).toFixed(1))} days`;
}

function formatAreaFromProduct(areaProduct: number, areaModes: PowerAreaMode[], customNotes: string[]): string {
  if (areaProduct <= 1.0001) return 'Single Target / 1 Hex';
  const hexes = roundHalfUp(areaProduct);
  const modeTag = areaModes.includes('explosion')
    ? ' (Explosion 2×/1×/0.5×)'
    : areaModes.includes('surround_to_fill')
      ? ' (Surround → Fill)'
      : areaModes.includes('custom') && customNotes.length > 0
        ? ` (${customNotes[0]})`
        : '';
  return `${hexes} hexes / ×${Number(areaProduct.toFixed(2))} area${modeTag}`;
}

function formatTargetsFromProduct(targetProduct: number, powerType: CorpsPowerType): string {
  if (targetProduct <= 1.0001) return powerType === 'teleport' ? '1 Target (Base Mass)' : '1 Target';
  const count = roundHalfUp(targetProduct);
  return powerType === 'teleport'
    ? `×${Number(targetProduct.toFixed(2))} Mass / ${count} Targets (or Planar)`
    : `Up to ${count} Targets (×${Number(targetProduct.toFixed(2))})`;
}

function applyMinAndCampaign(
  rawSp: number,
  campaignMult: number,
  minOrder: 'before_multiplier' | 'after_multiplier',
  enforceFloor: boolean
): { finalSp: number; minFloorApplied: boolean } {
  if (minOrder === 'before_multiplier') {
    const floored = enforceFloor ? Math.max(5, rawSp) : Math.max(1, rawSp);
    const minFloorApplied = enforceFloor && rawSp < 5;
    const scaled = Math.max(1, roundHalfUp(floored * campaignMult));
    return { finalSp: scaled, minFloorApplied };
  } else {
    const scaled = roundHalfUp(rawSp * campaignMult);
    const floored = enforceFloor ? Math.max(5, scaled) : Math.max(1, scaled);
    const minFloorApplied = enforceFloor && scaled < 5;
    return { finalSp: floored, minFloorApplied };
  }
}

export function calcCorpsPower(rawInput: PowerBuilderInput): PowerBuilderResult {
  const input = normalizePowerInput(rawInput);
  const typeDef = CORPS_POWER_TYPES.find((t) => t.id === input.powerType) || CORPS_POWER_TYPES[0];
  const sourcePow = Math.max(1, Math.round(Number(input.powLevel) || 5));
  const aptitudeOnly = Boolean(input.modifiers.aptitudeOnly);
  // CORPS p. 6 / p. 98: Aptitude = round_half_up(Attr / 4); Aptitude-Only powers only operate at Aptitude level
  const aptitudePow = roundHalfUp(sourcePow / 4);
  const basePow = aptitudeOnly ? aptitudePow : sourcePow;
  const warnings: string[] = [];
  const rulesMode: PowerRulesMode = input.rulesMode === 'expansion' ? 'expansion' : 'core';

  // 1. Base Power
  const baseEval = evaluatePowerBlock(input.categories, input.modifiers, true, rulesMode);
  warnings.push(...baseEval.warnings);

  if (input.modifiers.sideEffect && basePow < 5) {
    warnings.push('Side Effect (−1 SP) requires at least 5 POW in the effect to generate 1 point of side effect (Basic p. 98).');
  }

  const baseCostCalc = applyMinAndCampaign(
    baseEval.rawBuiltSp,
    input.campaignCostMultiplier,
    input.minCostOrder,
    true
  );
  const baseFinalSp = baseCostCalc.finalSp;
  const baseMinFloorApplied = baseCostCalc.minFloorApplied;

  // 2. Multiples (CORPS Basic pp. 106–108: each multiple adds +1× Base Cost; 1× = 2× Base, 3× = 4× Base)
  const multiplesEval: EvaluatedMultipleResult[] = input.multiples.map((m) => {
    const effCats = m.inheritCategories ? baseEval.effectiveCategories : m.categories;
    const effMods = m.inheritModifiers ? input.modifiers : m.modifiers;
    const blockEval = evaluatePowerBlock(effCats, effMods, false, rulesMode);
    const disallowedByAptitudeOnly = m.type === 'power' && input.modifiers.aptitudeOnly;
    if (disallowedByAptitudeOnly) {
      warnings.push(`"${m.label}": Power Multiples are disallowed when "Aptitude Only (−3 SP)" is checked (Basic p. 98).`);
    }

    const count = Math.max(1, Math.round(Number(m.count) || 1));
    const fullStep = m.type === 'time' ? 4.0 : 2.0;
    const factor = Math.max(1.05, Math.min(fullStep, Number(m.factor) || fullStep));
    const isFractional = factor < fullStep - 0.0001;
    const totalEffectFactor = Math.pow(fullStep, count - 1) * factor;

    // Single full multiple unit cost (= exact 1× Base Cost when inheriting categories & modifiers)
    const unitCalc = applyMinAndCampaign(
      blockEval.rawBuiltSp,
      input.campaignCostMultiplier,
      input.minCostOrder,
      true
    );
    const singleUnitFinalSp = unitCalc.finalSp;

    let fracRatio = 1.0;
    let fractionalRawSp = blockEval.rawBuiltSp;
    let finalMultipleSp: number;
    let minFloorApplied = unitCalc.minFloorApplied;

    if (!isFractional) {
      // Exact CORPS rule: N full multiples add N × (1× sub-power cost) -> Base + N×Base = (N+1)×Base
      finalMultipleSp = count * singleUnitFinalSp;
    } else {
      fracRatio =
        m.type === 'time'
          ? input.timeFractionalFormula === 'log4'
            ? Math.log(factor) / Math.log(4)
            : (factor - 1.0) / 3.0
          : factor - 1.0;
      fractionalRawSp = roundHalfUp(blockEval.rawBuiltSp * fracRatio);
      const enforce5SpFloor = !input.allowFractionalBelow5Sp;
      const fracCalc = applyMinAndCampaign(
        fractionalRawSp,
        input.campaignCostMultiplier,
        input.minCostOrder,
        enforce5SpFloor
      );
      finalMultipleSp = (count - 1) * singleUnitFinalSp + fracCalc.finalSp;
      minFloorApplied = (count > 1 && unitCalc.minFloorApplied) || fracCalc.minFloorApplied;
    }

    const multipleUnits = isFractional ? count - 1 + fracRatio : count;
    const contextDiffs = describeCategoryDiffs(baseEval.effectiveCategories, effCats, effMods, input.modifiers);
    if (m.conditionNote?.trim()) contextDiffs.push(m.conditionNote.trim());

    return {
      entry: { ...m, count, factor },
      effectiveCategories: effCats,
      effectiveModifiers: effMods,
      blockEval,
      count,
      totalEffectFactor,
      multipleUnits,
      fullStepBuiltSp: blockEval.rawBuiltSp,
      singleUnitFinalSp,
      isFractional,
      fractionalRawSp,
      finalMultipleSp,
      minFloorApplied,
      contextDiffs,
      disallowedByAptitudeOnly,
    };
  });

  const totalMultipleUnits = multiplesEval.reduce((s, m) => s + m.multipleUnits, 0);
  const multiplesTotalSp = multiplesEval.reduce((s, m) => s + m.finalMultipleSp, 0);
  const finalSpCost = baseFinalSp + multiplesTotalSp;
  const totalSpBeforeCampaign =
    Math.max(5, baseEval.rawBuiltSp) +
    multiplesEval.reduce((s, m) => {
      const fullUnitPre = Math.max(5, m.fullStepBuiltSp);
      if (!m.isFractional) return s + m.count * fullUnitPre;
      const fracPre = !input.allowFractionalBelow5Sp ? Math.max(5, m.fractionalRawSp) : Math.max(1, m.fractionalRawSp);
      return s + (m.count - 1) * fullUnitPre + fracPre;
    }, 0);

  // Attribute Source AP Cost
  // Item / Cyber-Battery POW (p. 112): POW² AP (based on item's full POW rating)
  const finalApCost = input.attrSource === 'item_pow' ? sourcePow * sourcePow : 0;

  // Religious Magic Difficulty (Expansion p. 23 table & Delabar example): ceil(sqrt(ceil((AP + SP) / 2)))
  // Includes POW AP (= POW²) when the power is not already an item/cyber-battery focus
  const religiousAp = finalApCost > 0 ? finalApCost : sourcePow * sourcePow;
  const religiousMagicDiff = input.showReligiousDifficulty
    ? Math.ceil(Math.sqrt(Math.max(1, Math.ceil((religiousAp + finalSpCost) / 2))))
    : null;

  // Focus / Object Enchantment stats (Basic pp. 100–101):
  // 25 hrs & 1,000 Cr per SP; 50 hrs & 2,000 Cr per AP; Difficulty & AV bonus = ceil(sqrt(AP + SP))
  const totalApSp = finalApCost + finalSpCost;
  const rawSqrt = Math.ceil(Math.sqrt(Math.max(1, totalApSp)));
  const objectEnchantment: ObjectEnchantmentStats = {
    enabled: input.modifiers.inObject,
    totalApSp,
    enchantDiff: rawSqrt,
    itemAvBonus: rawSqrt,
    creationHours: 25 * finalSpCost + 50 * finalApCost,
    creationCostCr: 1000 * finalSpCost + 2000 * finalApCost,
    rechargeHoursPerCharge: input.modifiers.rechargeable ? finalSpCost : null,
  };

  const formatStateRange = (ranged: boolean, others: boolean, mods: PowerModifierBlock): string => {
    if (mods.combatRollEnabled) {
      if (mods.combatRollType === 'ranged') {
        const rm = Math.max(0, Math.round(Number(mods.combatRollExtraRm) || 0));
        return ranged ? `Ranged (RM ${rm})` : `Touch / Same Hex (RM ${rm})`;
      }
      return ranged ? 'Melee (Combat Roll)' : others ? 'Melee / Touch' : 'Self Only';
    }
    return ranged ? 'Ranged (LOS)' : others ? 'Touch / Same Hex' : 'Self Only';
  };

  // Build Live Conditional States Summary Table
  const baseRangeLabel = formatStateRange(
    baseEval.effectiveCategories.ranged,
    baseEval.effectiveCategories.others,
    input.modifiers
  );

  const makeState = (label: string, activeMults: EvaluatedMultipleResult[], contextDiffs: string): CharPowerConditionalState => {
    const powerFactor = activeMults
      .filter((m) => m.entry.type === 'power' && !m.disallowedByAptitudeOnly)
      .reduce((acc, m) => acc * m.totalEffectFactor, 1);
    const areaMults = activeMults.filter((m) => m.entry.type === 'area');
    const areaFactor = areaMults.reduce((acc, m) => acc * m.totalEffectFactor, 1);
    const timeMults = activeMults.filter((m) => m.entry.type === 'time');
    const timeFactor = timeMults.reduce((acc, m) => acc * m.totalEffectFactor, 1);
    const fullTimeCount = timeMults.reduce((acc, m) => acc + (m.isFractional ? m.count - 1 : m.count), 0);
    const targetFactor = activeMults
      .filter((m) => m.entry.type === 'target')
      .reduce((acc, m) => acc * m.totalEffectFactor, 1);

    const effPow = roundHalfUp(basePow * powerFactor);
    const durLabel = formatDurationFromProduct(timeFactor, fullTimeCount);
    const arLabel = formatAreaFromProduct(
      areaFactor,
      areaMults.map((m) => m.entry.areaMode || 'radius'),
      areaMults.map((m) => m.entry.areaCustomNote || '').filter(Boolean)
    );
    const tgtLabel = formatTargetsFromProduct(targetFactor, input.powerType);
    const effText = formatEffectForPower(input, effPow, durLabel);

    // Determine effective range label for this state (most restrictive active multiple range)
    const anyNonRanged =
      !baseEval.effectiveCategories.ranged ||
      activeMults.some((m) => !m.effectiveCategories.ranged);
    const combatRollMult = activeMults.find((m) => m.effectiveModifiers.combatRollEnabled);
    const effectiveModsForState = input.modifiers.combatRollEnabled
      ? input.modifiers
      : combatRollMult
        ? combatRollMult.effectiveModifiers
        : input.modifiers;
    const stateRange = formatStateRange(
      !anyNonRanged,
      baseEval.effectiveCategories.others,
      effectiveModsForState
    );

    const parts = [effText];
    if (areaFactor > 1.0001) parts.push(arLabel);
    if (timeFactor > 1.0001) parts.push(durLabel);
    if (targetFactor > 1.0001) parts.push(tgtLabel);

    const stateCastDiff = Math.max(
      input.modifiers.castingRollDiff,
      ...activeMults.map((m) => m.effectiveModifiers.castingRollDiff)
    );
    const rollHint = stateCastDiff > 0
      ? `Cast Diff ${stateCastDiff}`
      : effectiveModsForState.combatRollEnabled
        ? effectiveModsForState.combatRollType === 'ranged'
          ? `Ranged Combat (RM ${Math.max(0, Math.round(Number(effectiveModsForState.combatRollExtraRm) || 0))})`
          : 'Melee Combat Roll'
        : stateRange === 'Ranged (LOS)'
          ? 'AWR vs Range Diff'
          : 'Touch / Auto';

    return {
      label,
      contextDiffs,
      effectivePow: effPow,
      effectSummary: parts.join(' · '),
      rangeLabel: stateRange,
      areaLabel: arLabel,
      durationLabel: durLabel,
      rollHint,
    };
  };

  const conditionalStates: CharPowerConditionalState[] = [];
  const unconditionalMults = multiplesEval.filter((m) => m.contextDiffs.length === 0);
  const conditionalMults = multiplesEval.filter((m) => m.contextDiffs.length > 0);

  if (multiplesEval.length === 0) {
    conditionalStates.push(makeState('Base Power', [], baseRangeLabel));
  } else if (conditionalMults.length === 0) {
    // All multiples share exact same context as base power — show Base + Full Stacked
    conditionalStates.push(makeState('Base Only (1×)', [], baseRangeLabel));
    conditionalStates.push(makeState(`Full Power (+${multiplesEval.length} Mult.)`, multiplesEval, baseRangeLabel));
  } else {
    // Show Base (+ any unconditional multiples) first
    const baseLabel =
      unconditionalMults.length > 0
        ? `At ${baseRangeLabel} (Base + ${unconditionalMults.length} Uncond.)`
        : `At ${baseRangeLabel} (Base Only)`;
    conditionalStates.push(makeState(baseLabel, unconditionalMults, baseRangeLabel));

    // Add each conditional multiple's activation state (respecting Stacked vs Independent dependency)
    for (let i = 0; i < conditionalMults.length; i++) {
      const cm = conditionalMults[i];
      const activeSet = [...unconditionalMults];
      if (cm.entry.dependencyMode === 'stacked') {
        // RAW ordered chain: requires all prior multiples of the same type
        const origIdx = multiplesEval.indexOf(cm);
        for (let j = 0; j <= origIdx; j++) {
          const prevM = multiplesEval[j];
          if (prevM.entry.type === cm.entry.type && !activeSet.includes(prevM)) {
            activeSet.push(prevM);
          }
        }
      } else {
        activeSet.push(cm);
      }
      const condText = cm.contextDiffs.join(', ');
      conditionalStates.push(
        makeState(`${condText} (+${cm.entry.label})`, activeSet, condText)
      );
    }

    // If more than 1 conditional multiple exists, also show All Active combined state
    if (conditionalMults.length > 1) {
      const allDiffs = Array.from(new Set(conditionalMults.flatMap((m) => m.contextDiffs))).join(', ');
      conditionalStates.push(
        makeState(`All Multiples Active (${multiplesEval.length})`, multiplesEval, allDiffs)
      );
    }
  }

  // Overall "max active" readout
  const maxState = conditionalStates[conditionalStates.length - 1];
  const allPowerFactor = multiplesEval
    .filter((m) => m.entry.type === 'power' && !m.disallowedByAptitudeOnly)
    .reduce((acc, m) => acc * m.totalEffectFactor, 1);
  const maxEffectivePow = roundHalfUp(basePow * allPowerFactor);

  // Target & area & duration summary across all attached multiples
  const allAreaMults = multiplesEval.filter((m) => m.entry.type === 'area');
  const allTimeMults = multiplesEval.filter((m) => m.entry.type === 'time');
  const allTargetMults = multiplesEval.filter((m) => m.entry.type === 'target');
  const areaLabel = formatAreaFromProduct(
    allAreaMults.reduce((a, m) => a * m.totalEffectFactor, 1),
    allAreaMults.map((m) => m.entry.areaMode || 'radius'),
    allAreaMults.map((m) => m.entry.areaCustomNote || '').filter(Boolean)
  );
  const durationLabel = formatDurationFromProduct(
    allTimeMults.reduce((a, m) => a * m.totalEffectFactor, 1),
    allTimeMults.reduce((a, m) => a + (m.isFractional ? m.count - 1 : m.count), 0)
  );
  const targetsLabel = formatTargetsFromProduct(
    allTargetMults.reduce((a, m) => a * m.totalEffectFactor, 1),
    input.powerType
  );

  const normalizedAttr = normalizePowerAttrSource(input.attrSource);
  const attrLabel = formatPowerAttrLabel(normalizedAttr);

  const visibleLabel: 'Visible' | 'Invisible' = baseEval.effectiveCategories.invisible ? 'Invisible' : 'Visible';
  const categoryBreakdown = [
    `${baseEval.effectiveCategories.ranged ? 'Ranged' : 'Non-Ranged'} (+${baseEval.effectiveCategories.ranged ? 5 : 2})`,
    `${baseEval.effectiveCategories.others ? 'Others' : 'Self'} (+${baseEval.effectiveCategories.others ? 5 : 2})`,
    `${baseEval.effectiveCategories.invisible ? 'Invisible' : 'Visible'} (+${baseEval.effectiveCategories.invisible ? 5 : 2})`,
    `${baseEval.effectiveCategories.constant ? 'No Drain' : `Drains ${attrLabel}`} (+${baseEval.effectiveCategories.constant ? 5 : 2})`,
    `${baseEval.effectiveCategories.conscious ? 'Conscious' : 'Automatic'} (+${baseEval.effectiveCategories.conscious ? 5 : 2})`,
    `${baseEval.effectiveCategories.inherent ? 'Inherent' : 'Focused'} (+${baseEval.effectiveCategories.inherent ? 5 : 2})`,
  ].join(' · ');

  const drainRuleText = baseEval.effectiveCategories.constant
    ? 'Constant — No attribute drain'
    : aptitudeOnly
      ? `Aptitude Only (${attrLabel} Apt ${aptitudePow}) — At or below Aptitude, no ${attrLabel} drain roll required`
      : `Drains ${attrLabel}: Apt task vs ${attrLabel} used each second or lose 1 pt (no roll ≤ Apt)${
          !baseEval.effectiveCategories.conscious ? '; Auto won’t KO/kill via drain' : ''
        }`;

  const exertionCost = baseEval.effectiveCategories.constant ? 0 : 1;

  const activationLabel = `${visibleLabel} · ${baseEval.effectiveCategories.conscious ? 'Conscious' : 'Automatic'} · ${
    baseEval.effectiveCategories.constant ? 'No Drain' : `Drains ${attrLabel}`
  } · ${baseEval.effectiveCategories.inherent ? 'Inherent' : 'Focused'}`;

  // Effective Roll Difficulty & Attr
  const difficulty =
    input.modifiers.castingRollDiff > 0
      ? input.modifiers.castingRollDiff
      : religiousMagicDiff !== null
        ? religiousMagicDiff
        : Math.max(1, Math.round(Number(input.baseDifficulty) || 4));

  const rollAttr: CharAttrKey = input.modifiers.combatRollEnabled
    ? input.modifiers.combatRollType === 'ranged'
      ? 'AWR'
      : 'AGL'
    : normalizedAttr !== 'item_pow' && normalizedAttr !== 'POW'
      ? normalizedAttr
      : baseEval.effectiveCategories.ranged
        ? 'AWR'
        : typeDef.defaultAttr;

  const rollHint = input.modifiers.castingRollDiff > 0
    ? `Casting Roll Diff ${input.modifiers.castingRollDiff}${input.modifiers.castingSkillName ? ` (${input.modifiers.castingSkillName})` : ''}`
    : input.modifiers.combatRollEnabled
      ? input.modifiers.combatRollType === 'ranged'
        ? `Ranged Combat (RM ${input.modifiers.combatRollExtraRm})${input.modifiers.combatSkillName ? ` · ${input.modifiers.combatSkillName}` : ''}`
        : `Melee Combat Roll${input.modifiers.combatSkillName ? ` · ${input.modifiers.combatSkillName}` : ''}`
      : baseEval.effectiveCategories.ranged
        ? 'AWR vs CORPS Range Diff'
        : 'Touch / Same Hex';

  const limitationsSummary =
    baseEval.modifierLines.length > 0
      ? baseEval.modifierLines.map((l) => `${l.label} (${l.delta >= 0 ? `+${l.delta}` : l.delta})`).join(', ')
      : 'None';

  return {
    typeDef,
    attrLabel,
    visibleLabel,
    categoryBreakdown,
    baseEval,
    baseRawSp: baseEval.rawBuiltSp,
    baseFinalSp,
    baseMinFloorApplied,
    multiplesEval,
    totalMultipleUnits,
    multiplesTotalSp,
    totalSpBeforeCampaign,
    finalSpCost,
    finalApCost,
    campaignCostMultiplier: input.campaignCostMultiplier,
    religiousMagicDiff,
    objectEnchantment,
    sourcePow,
    aptitudeOnly,
    aptitudePow,
    basePow,
    maxEffectivePow,
    effectivePow: maxEffectivePow,
    rangeLabel: baseRangeLabel,
    areaLabel,
    durationLabel,
    targetsLabel,
    activationLabel,
    drainRuleText,
    exertionCost,
    difficulty,
    rollAttr,
    rollHint,
    effectSummary: maxState.effectSummary,
    limitationsSummary,
    conditionalStates,
    warnings,
  };
}

export function powerToCharEntry(
  rawInput: PowerBuilderInput,
  result: PowerBuilderResult,
  existingId?: string,
  sourceMeta?: { sourceBuildId?: string; sourceBuildName?: string },
  options?: { showOnMainSheet?: boolean; modsActive?: boolean }
): CharPowerEntry {
  const input = normalizePowerInput(rawInput);
  const cleanStatMods: TraitStatModifier[] = Array.isArray(input.statModifiers) ? input.statModifiers : [];
  const syncedInput: PowerBuilderInput = { ...input, statModifiers: cleanStatMods };
  return {
    id: existingId || `pwr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: input.name.trim() || result.typeDef.shortLabel,
    category: result.typeDef.shortLabel,
    powerLevel: result.effectivePow,
    attrSource: normalizePowerAttrSource(input.attrSource),
    baseEffect: result.effectSummary,
    rangeLabel: result.rangeLabel,
    areaLabel: result.areaLabel,
    durationLabel: result.durationLabel,
    activationLabel: result.activationLabel,
    visibleLabel: result.visibleLabel,
    categoryBreakdown: result.categoryBreakdown,
    castingSkillKey: input.modifiers.castingSkillKey || undefined,
    combatSkillKey: input.modifiers.combatSkillKey || undefined,
    combatSkillName: input.modifiers.combatSkillName || undefined,
    limitationsText: result.limitationsSummary,
    apCost: result.finalApCost,
    spCost: result.finalSpCost,
    focusCostCr: result.objectEnchantment.enabled ? result.objectEnchantment.creationCostCr : undefined,
    religiousMagicDiff: result.religiousMagicDiff ?? undefined,
    exertionCost: result.exertionCost,
    difficulty: result.difficulty,
    rollAttr: result.rollAttr,
    rollHint: result.rollHint,
    conditionalStates: result.conditionalStates,
    statModifiers: cleanStatMods,
    highlightColor: input.highlightColor || undefined,
    modsActive: options?.modsActive !== undefined ? options.modsActive : (cleanStatMods.length > 0 ? true : undefined),
    showOnMainSheet: options?.showOnMainSheet !== undefined ? options.showOnMainSheet : true,
    summary: `${result.typeDef.shortLabel} · ${result.effectSummary} · ${result.rangeLabel} · ${result.areaLabel} · ${result.durationLabel}`,
    notes: input.notes.trim() || undefined,
    payloadJson: JSON.stringify(syncedInput),
    sourceBuildId: sourceMeta?.sourceBuildId,
    sourceBuildName: sourceMeta?.sourceBuildName,
  };
}

/**
 * Compact in-play readout for Main Sheet and Viewer cards (e.g.
 * "Paranormal AV 3 · 1 day · Self Only · Single Target / 1 Hex · 1 Exert")
 * without exposing raw (+2)/(+5) power construct tags.
 */
export function formatPowerPlaySummary(pwr: CharPowerEntry): string {
  const rawParts: Array<string | null | undefined> = [
    pwr.baseEffect,
    pwr.durationLabel,
    pwr.rangeLabel,
    pwr.areaLabel,
    pwr.activationLabel && pwr.activationLabel !== 'Instant (AWR Init)' ? pwr.activationLabel : null,
    pwr.exertionCost > 0 ? `${pwr.exertionCost} Exert` : null,
  ];
  const seen = new Set<string>();
  const parts: string[] = [];
  for (const raw of rawParts) {
    const trimmed = (raw ?? '').trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    parts.push(trimmed);
  }
  return parts.join(' · ');
}

/**
 * Ensures saved CharPowerEntry items always display up-to-date metadata
 * (Aptitude-Only level cap, Visible/Invisible badge, 6-category SP breakdown,
 * and linked sheet skills), even for entries saved prior to this update.
 */
export function resolveCharPowerEntry(pwr: CharPowerEntry): CharPowerEntry {
  if (!pwr.payloadJson) return pwr;
  try {
    const parsed = normalizePowerInput(JSON.parse(pwr.payloadJson) as Partial<PowerBuilderInput>);
    const needsAptFix = Boolean(parsed.modifiers.aptitudeOnly);
    const needsMeta = !pwr.visibleLabel || !pwr.categoryBreakdown;
    if (!needsAptFix && !needsMeta) return pwr;
    const calc = calcCorpsPower(parsed);
    return {
      ...pwr,
      attrSource: normalizePowerAttrSource(parsed.attrSource),
      visibleLabel: pwr.visibleLabel || calc.visibleLabel,
      categoryBreakdown: pwr.categoryBreakdown || calc.categoryBreakdown,
      castingSkillKey: pwr.castingSkillKey ?? (parsed.modifiers.castingSkillKey || undefined),
      combatSkillKey: pwr.combatSkillKey ?? (parsed.modifiers.combatSkillKey || undefined),
      combatSkillName: pwr.combatSkillName ?? (parsed.modifiers.combatSkillName || undefined),
      ...(needsAptFix
        ? {
            powerLevel: calc.effectivePow,
            baseEffect: calc.effectSummary,
            conditionalStates: calc.conditionalStates,
          }
        : {}),
    };
  } catch {
    return pwr;
  }
}

export function charEntryToPowerInput(entry: CharPowerEntry): PowerBuilderInput | null {
  if (!entry.payloadJson) return null;
  try {
    const parsed = JSON.parse(entry.payloadJson);
    if (parsed && typeof parsed === 'object') {
      const normalized = normalizePowerInput(parsed);
      return {
        ...normalized,
        statModifiers: Array.isArray(entry.statModifiers) ? entry.statModifiers : normalized.statModifiers,
        highlightColor: entry.highlightColor ?? normalized.highlightColor,
      };
    }
  } catch {
    // ignore malformed payload
  }
  return null;
}

// ═════════════════════════════════════════════════════════════════════════════
// PARANORMAL EXPANSION: COVENS, CULTS & SACRIFICE (Expansion pp. 22–24)
// ═════════════════════════════════════════════════════════════════════════════

export interface CovenCultSacrificeInput {
  /** Primary / High Priest POW rating */
  highPriestPow: number;
  /** Number of Coven members present who know the exact same Power + modifiers (incl. High Priest) */
  covenMembers: number;
  /** Average POW contributed per extra coven member (capped at highPriestPow each) */
  covenAvgMemberPow: number;
  /** Number of Cult believers present and praying */
  cultBelievers: number;
  /** Number of unbelievers present (subtracted before sqrt) */
  cultUnbelievers: number;
  /** POW of sacrificial victim killed by the power user (0 = none) */
  sacrificeVictimPow: number;
}

export interface CovenCultSacrificeResult {
  covenExtraPowerMultiples: number;
  covenPowerFactor: number;
  covenExtraPooledPow: number;
  covenTotalPow: number;
  cultNetBelievers: number;
  cultExtraPow: number;
  sacrificeSpareEnergy: number;
  combinedTotalPow: number;
  summary: string;
}

export function calcCovenCultSacrifice(input: CovenCultSacrificeInput): CovenCultSacrificeResult {
  const hpPow = Math.max(0, Math.round(Number(input.highPriestPow) || 0));
  const members = Math.max(0, Math.round(Number(input.covenMembers) || 0));
  const avgContrib = Math.max(0, Math.min(hpPow, Math.round(Number(input.covenAvgMemberPow) || 0)));
  const extraMembers = Math.max(0, members - 1);
  // Expansion p. 22: automatic Power Multiple per member beyond the first; each member contributes up to High Priest's POW
  const covenExtraPowerMultiples = extraMembers;
  const covenPowerFactor = Math.pow(2, Math.min(20, covenExtraPowerMultiples));
  const covenExtraPooledPow = extraMembers * avgContrib;
  const covenTotalPow = hpPow + covenExtraPooledPow;

  // Expansion pp. 22–23: Cult extra POW = floor(sqrt(max(0, believers - unbelievers)))
  const believers = Math.max(0, Math.round(Number(input.cultBelievers) || 0));
  const unbelievers = Math.max(0, Math.round(Number(input.cultUnbelievers) || 0));
  const cultNetBelievers = Math.max(0, believers - unbelievers);
  const cultExtraPow = Math.floor(Math.sqrt(cultNetBelievers));

  // Expansion p. 24: Sacrifice releases victim's POW × 2 spare energy at point of death
  const victimPow = Math.max(0, Math.round(Number(input.sacrificeVictimPow) || 0));
  const sacrificeSpareEnergy = victimPow * 2;

  const combinedTotalPow = covenTotalPow + cultExtraPow + sacrificeSpareEnergy;
  const parts: string[] = [];
  if (extraMembers > 0) parts.push(`Coven: +${extraMembers} Power Mult (×${covenPowerFactor.toLocaleString()}) & +${covenExtraPooledPow} POW`);
  if (cultExtraPow > 0) parts.push(`Cult: +${cultExtraPow} POW (${cultNetBelievers} net believers)`);
  if (sacrificeSpareEnergy > 0) parts.push(`Sacrifice: +${sacrificeSpareEnergy} spare POW`);

  return {
    covenExtraPowerMultiples,
    covenPowerFactor,
    covenExtraPooledPow,
    covenTotalPow,
    cultNetBelievers,
    cultExtraPow,
    sacrificeSpareEnergy,
    combinedTotalPow,
    summary: parts.length > 0 ? parts.join(' · ') : 'Solo caster (no Coven/Cult/Sacrifice bonus)',
  };
}

// ── DUPLICATE POWER DETECTION & CLEANUP HELPERS ──────────────────────────────

function normalizeStatModsForSig(mods?: {
  target: string;
  delta: number;
  customLabel?: string;
  allowForSkills?: boolean;
  valueMode?: string;
  attrRef?: string;
  sign?: number;
  offset?: number;
  damageType?: string;
  customUnit?: string;
}[]): string {
  if (!Array.isArray(mods) || mods.length === 0) return '';
  return mods
    .map((m) => ({
      t: m.target || '',
      d: Number(m.delta) || 0,
      c: (m.customLabel || '').trim().toLowerCase(),
      s: m.allowForSkills !== false,
      vm: m.valueMode || 'fixed',
      ar: m.attrRef || '',
      sg: m.sign === -1 ? -1 : 1,
      of: Number(m.offset) || 0,
      dt: m.damageType || '',
      cu: (m.customUnit || '').trim().toLowerCase(),
    }))
    .sort((a, b) => `${a.t}:${a.c}:${a.vm}:${a.ar}:${a.d}:${a.of}`.localeCompare(`${b.t}:${b.c}:${b.vm}:${b.ar}:${b.d}:${b.of}`))
    .map((m) => `${m.t}|${m.d}|${m.c}|${m.s ? 1 : 0}|${m.vm}|${m.ar}|${m.sg}|${m.of}|${m.dt}|${m.cu}`)
    .join(';');
}

function powerInputCanonicalSig(raw: Partial<PowerBuilderInput> | undefined): string {
  const n = normalizePowerInput(raw || {});
  const stripLim = (list?: { label: string; spReduction: number }[]) =>
    (list || []).map((cl) => ({
      l: (cl.label || '').trim().toLowerCase(),
      s: Number(cl.spReduction) || 0,
    }));
  const stripped = {
    ...n,
    name: n.name.trim().toLowerCase(),
    notes: (n.notes || '').trim(),
    statModifiers: normalizeStatModsForSig(n.statModifiers),
    customLimitations: stripLim(n.customLimitations),
    modifiers: {
      ...n.modifiers,
      customLimitations: stripLim(n.modifiers?.customLimitations),
    },
    multiples: (n.multiples || []).map((m) => ({
      t: m.type,
      c: Number(m.count) || 0,
      l: (m.label || '').trim().toLowerCase(),
      n: (m.conditionNote || '').trim().toLowerCase(),
    })),
  };
  return JSON.stringify(stripped);
}

export interface DuplicatePowerBuildLike {
  id: string;
  name: string;
  category: string;
  subTab: string;
  storage: 'local' | 'cloud';
  updatedAtMs: number;
  payload: Record<string, unknown>;
}

/**
 * Detects duplicate saved power builds (same normalized name, category, type, and
 * identical stats/modifiers). Always prefers keeping Cloud-synced first, then newest updatedAtMs.
 */
export function findDuplicatePowerBuilds<T extends DuplicatePowerBuildLike>(builds: T[]): {
  keepers: T[];
  duplicates: T[];
  groupCount: number;
} {
  const powerOnly = builds.filter((b) => b.category === 'power');
  const groups = new Map<string, T[]>();
  for (const b of powerOnly) {
    const rawPayload = (b.payload || {}) as Partial<PowerBuilderInput>;
    const sig = [
      (b.name || '').trim().toLowerCase(),
      b.category,
      b.subTab || '',
      powerInputCanonicalSig({ ...rawPayload, name: rawPayload.name || b.name }),
    ].join('||');
    const arr = groups.get(sig) || [];
    arr.push(b);
    groups.set(sig, arr);
  }
  const keepers: T[] = [];
  const duplicates: T[] = [];
  let groupCount = 0;
  for (const list of groups.values()) {
    if (list.length <= 1) continue;
    groupCount++;
    const sorted = [...list].sort((a, b) => {
      if (a.storage !== b.storage) return a.storage === 'cloud' ? -1 : 1;
      return (b.updatedAtMs || 0) - (a.updatedAtMs || 0);
    });
    keepers.push(sorted[0]);
    duplicates.push(...sorted.slice(1));
  }
  return { keepers, duplicates, groupCount };
}

/**
 * Detects duplicate powers on a character sheet (same name, category, stats & modifiers).
 */
export function findDuplicateCharPowers(powers: CharPowerEntry[]): {
  kept: CharPowerEntry[];
  removedCount: number;
} {
  if (!Array.isArray(powers) || powers.length <= 1) {
    return { kept: powers || [], removedCount: 0 };
  }
  const seen = new Set<string>();
  const kept: CharPowerEntry[] = [];
  let removedCount = 0;
  for (const p of powers) {
    const sig = [
      (p.name || '').trim().toLowerCase(),
      (p.category || '').trim().toLowerCase(),
      p.attrSource || '',
      Number(p.powerLevel) || 0,
      Number(p.difficulty) || 4,
      Number(p.spCost) || 0,
      Number(p.apCost) || 0,
      (p.baseEffect || '').trim(),
      (p.rangeLabel || '').trim(),
      (p.areaLabel || '').trim(),
      (p.durationLabel || '').trim(),
      (p.limitationsText || '').trim(),
      normalizeStatModsForSig(p.statModifiers),
    ].join('||');
    if (seen.has(sig)) {
      removedCount++;
    } else {
      seen.add(sig);
      kept.push(p);
    }
  }
  return { kept, removedCount };
}


