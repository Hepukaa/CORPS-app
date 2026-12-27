import type { SavedBuild } from '../lib/storage';
import {
  CHAR_ATTR_KEYS,
  CharAdvDisad,
  CharEquipmentItem,
  CharPhoto,
  CharSkill,
  CorpsCharacter,
  makeDefaultCharacter,
  HitLocKey,
  calcCharacter,
} from './characterMath';
import {
  CalcResult,
  ConventionalInput,
  DEFAULT_CONV,
  DEFAULT_ENERGY,
  DEFAULT_MELEE,
  DEFAULT_REVERSE,
  DEFAULT_SPECIAL,
  EnergyInput,
  MeleeInput,
  ReverseInput,
  SpecialInput,
  calcConventional,
  calcEnergy,
  calcMelee,
  calcReverse,
  calcSpecial,
} from './weaponMath';
import {
  ArmorInput,
  DEFAULT_ARMOR,
  DEFAULT_EXPLOSION,
  DEFAULT_VEH_WEAPON,
  ExplosionInput,
  VehicleWeaponInput,
  calcArmor,
  calcExplosion,
  calcVehicleWeapon,
} from './systemsMath';
import { DEFAULT_VEHICLE, VehicleInput, VehicleResult, calcVehicle } from './vehicleMath';

// ── CORE SPACETIME / TIMELORDS TYPES ─────────────────────────────────────────

export type STAttrKey =
  | 'STR'
  | 'DEX'
  | 'CON'
  | 'INT'
  | 'WIL'
  | 'BRV'
  | 'PER'
  | 'APP'
  | 'STA'
  | 'POW';

export const ST_ATTR_KEYS: STAttrKey[] = [
  'STR',
  'DEX',
  'CON',
  'INT',
  'WIL',
  'BRV',
  'PER',
  'APP',
  'STA',
  'POW',
];

export const ST_ATTR_LABELS: Record<STAttrKey, string> = {
  STR: 'Strength',
  DEX: 'Dexterity',
  CON: 'Constitution',
  INT: 'Intelligence',
  WIL: 'Willpower',
  BRV: 'Bravado',
  PER: 'Perception',
  APP: 'Appearance',
  STA: 'Stamina',
  POW: 'Power',
};

export type STPoolType = 'A' | 'S';
export type STDamageClass = 'I' | 'II' | 'III' | 'IV' | 'V';
export type STSkillCostMode = 'spacetime_raw' | 'timelords_2e' | 'house_half_umc';
export type STSex = 'male' | 'female' | 'unspecified';
export type STOrigin = 'earth' | 'mars' | 'moon' | 'uman';
export type STWalletAccount = 'credit_card' | 'debit_card' | 'last';

export type STImpairLocKey = 'head' | 'rArm' | 'lArm' | 'torso' | 'rLeg' | 'lLeg' | 'all';
export type STImpairStatKey = 'INT' | 'DEX' | 'STR' | 'STA' | 'RUN' | 'SKILL';

export const ST_IMPAIR_LOCS: { key: STImpairLocKey; label: string }[] = [
  { key: 'head', label: 'HEAD' },
  { key: 'rArm', label: 'R.ARM' },
  { key: 'lArm', label: 'L.ARM' },
  { key: 'torso', label: 'TORSO' },
  { key: 'rLeg', label: 'R.LEG' },
  { key: 'lLeg', label: 'L.LEG' },
  { key: 'all', label: 'ALL' },
];

export const ST_IMPAIR_STATS: STImpairStatKey[] = ['INT', 'DEX', 'STR', 'STA', 'RUN', 'SKILL'];

export const ST_ORIGIN_INFO: Record<STOrigin, { label: string; heightMod: number; note: string }> = {
  earth: { label: 'Earth', heightMod: 0, note: 'Standard 1G Terran gravity (+0 Height)' },
  mars: { label: 'Mars', heightMod: 1, note: 'Low-G Martian upbringing (+1 Height)' },
  moon: { label: 'Moon / Lunar', heightMod: 1, note: 'Lunar 1/6G upbringing (+1 Height)' },
  uman: { label: 'Uman / Heavy-G', heightMod: -1, note: 'High-G / Uman stock (-1 Height)' },
};

export const ST_SEX_INFO: Record<STSex, { label: string; heightMod: number; rollLabel: string }> = {
  male: { label: 'Male', heightMod: 1, rollLabel: '2d6 + 1' },
  female: { label: 'Female', heightMod: -1, rollLabel: '2d6 - 1' },
  unspecified: { label: 'Neutral / Table Row', heightMod: 0, rollLabel: 'Direct Row' },
};

export interface STAttrEntry {
  base: number;
  adj: number;
  bank: number;
}

export type STDisadCategory =
  | 'weight'
  | 'attr_max'
  | 'handicap'
  | 'psych'
  | 'enemy'
  | 'friends'
  | 'advantage'
  | 'other';

export const ST_DISAD_CATEGORY_INFO: Record<
  STDisadCategory,
  { label: string; cap: number | null; note: string }
> = {
  weight: {
    label: 'Weight',
    cap: 10,
    note: 'ST p. 22 / TL p. 39: +5 AP/SP per STR column shift (±1 or ±2 cols, max 10; synced with Weight box)',
  },
  attr_max: {
    label: 'Attribute Maximums',
    cap: 20,
    note: 'ST p. 22 / TL p. 39: +2 AP/SP per point below 20 (max 20 AP/SP in SpaceTime, max 10 AP/SP in TimeLords 2e); permanent cap',
  },
  handicap: {
    label: 'Handicap',
    cap: 20,
    note: 'ST p. 22: +10 AP/SP permanent physical impairment (missing eye, limp, partial deafness, etc.), max 20 AP/SP',
  },
  psych: {
    label: 'Phobias / Psychological',
    cap: 20,
    note: 'ST pp. 22–23 / TL p. 39: Variable +1 to +20 AP/SP (-points to WIL rolls, 20 always fails; TL Time Patrol max -5 & max 2 traits)',
  },
  enemy: {
    label: 'Enemies',
    cap: 20,
    note: 'ST p. 23 / TL pp. 39–40: +5 single, +10 small group, +20 large group/corp/police (max 20 AP/SP; TL Time Patrol org enemies = 0)',
  },
  friends: {
    label: 'Friends / Obligations',
    cap: 40,
    note: 'TL p. 40: +5 minor/local, +10 large/regional, +20 owe life/widespread; Permanent = 2× (+10 / +20 / +40 AP/SP)',
  },
  advantage: {
    label: 'Advantage (Cost)',
    cap: null,
    note: 'TL p. 38: Advantages are bought with AP ONLY',
  },
  other: {
    label: 'Other / Age / Vulnerability',
    cap: 20,
    note: 'ST p. 37 Illiterate (50% lvl-14 language refund) · TL pp. 38–39 Vulnerability (+5 AP/SP) & Age (+4 AP / +30 SP per yr >16)',
  },
};

export type STCarryState = 'equipped' | 'carried' | 'stowed';

export function getSTCarryState(item: { equipped?: boolean; carryState?: STCarryState }): STCarryState {
  if (item.carryState === 'equipped' || item.carryState === 'carried' || item.carryState === 'stowed') {
    return item.carryState;
  }
  return item.equipped ? 'equipped' : 'stowed';
}

export type STImpairmentMatrix = Record<STImpairLocKey, Record<STImpairStatKey, number>>;

export interface STActiveCondition {
  id: string;
  kind:
    | 'stun'
    | 'daze'
    | 'unconscious'
    | 'out_of_it'
    | 'eventually_fatal'
    | 'fatal'
    | 'permanent_damage'
    | 'possible_amputation';
  label: string;
  location: STImpairLocKey;
  wilPenalty?: number;
  durationNote?: string;
  /** For Eventually Fatal (p. 65) */
  efCol?: number;
  efRoll?: number;
  efCountdown?: string;
  efShaded?: boolean;
  efStabilized?: boolean;
  /** For Permanent Damage check (p. 60) */
  permRow?: number;
  createdAt?: string;
}

export interface STCyberProgram {
  id: string;
  name: string;
  kind: 'skill' | 'program';
  level: number;
  active: boolean;
  /** Cumulative -1d6 degradation penalty from repeat uses */
  degradation: number;
  uses: number;
  notes?: string;
}

export interface STCyberspaceState {
  hasBrainImplant: boolean;
  jackedIn: boolean;
  deckName: string;
  deckInt: number;
  programs: STCyberProgram[];
}

export function createDefaultCyberspaceState(): STCyberspaceState {
  return {
    hasBrainImplant: false,
    jackedIn: false,
    deckName: 'Standard Cyberdeck (INT 10)',
    deckInt: 10,
    programs: [
      { id: 'cyb_infil', name: 'Infiltration', kind: 'skill', level: 10, active: false, degradation: 0, uses: 0, notes: 'Bypass ICE & access nodes' },
      { id: 'cyb_def', name: 'Defense', kind: 'skill', level: 10, active: false, degradation: 0, uses: 0, notes: 'Shield against cyber-attacks' },
      { id: 'cyb_atk', name: 'Attack', kind: 'skill', level: 8, active: false, degradation: 0, uses: 0, notes: 'Disrupt enemy decks/ICE' },
    ],
  };
}

export interface STTraitStatModifier {
  id: string;
  target: string;
  delta: number;
  customLabel?: string;
  allowForSkills?: boolean;
}

export interface STAttrAspectOption {
  target: string;
  label: string;
  shortLabel: string;
  parentAttr: STAttrKey;
  isFull?: boolean;
  isCustom?: boolean;
}

export interface STAttrAspectGroup {
  attr: STAttrKey;
  title: string;
  options: STAttrAspectOption[];
}

export const ST_ATTR_ASPECT_GROUPS: STAttrAspectGroup[] = [
  {
    attr: 'STR',
    title: 'Strength (STR)',
    options: [
      { target: 'STR', label: 'Full Attribute (STR)', shortLabel: 'Full Attribute', parentAttr: 'STR', isFull: true },
      { target: 'STR_upper_body', label: 'Upper Body / Punches', shortLabel: 'Upper Body / Punches', parentAttr: 'STR' },
      { target: 'STR_grip', label: 'Grip / Holding', shortLabel: 'Grip / Holding', parentAttr: 'STR' },
      { target: 'STR_legs', label: 'Legs / Kicks & Jumping', shortLabel: 'Legs / Kicks & Jumping', parentAttr: 'STR' },
      { target: 'STR_lifting', label: 'Lifting / Carrying', shortLabel: 'Lifting / Carrying', parentAttr: 'STR' },
      { target: 'STR_throwing', label: 'Throwing', shortLabel: 'Throwing', parentAttr: 'STR' },
      { target: 'STR_damage', label: 'Damage Only (HTH / Melee)', shortLabel: 'Damage Only', parentAttr: 'STR' },
      { target: 'STR_custom', label: 'Custom Aspect...', shortLabel: 'Custom STR Aspect', parentAttr: 'STR', isCustom: true },
    ],
  },
  {
    attr: 'DEX',
    title: 'Dexterity (DEX)',
    options: [
      { target: 'DEX', label: 'Full Attribute (DEX)', shortLabel: 'Full Attribute', parentAttr: 'DEX', isFull: true },
      { target: 'DEX_fine', label: 'Manual Dexterity / Fine Motor', shortLabel: 'Manual Dexterity', parentAttr: 'DEX' },
      { target: 'DEX_combat', label: 'Melee / Aim Coordination', shortLabel: 'Combat Coordination', parentAttr: 'DEX' },
      { target: 'DEX_balance', label: 'Balance & Contortion', shortLabel: 'Balance & Contortion', parentAttr: 'DEX' },
      { target: 'DEX_offhand', label: 'Off-Hand (Ambidexterity)', shortLabel: 'Off-Hand', parentAttr: 'DEX' },
      { target: 'DEX_reflexes', label: 'Combat Reflexes / Footwork', shortLabel: 'Combat Reflexes', parentAttr: 'DEX' },
      { target: 'DEX_custom', label: 'Custom Aspect...', shortLabel: 'Custom DEX Aspect', parentAttr: 'DEX', isCustom: true },
    ],
  },
  {
    attr: 'CON',
    title: 'Constitution (CON)',
    options: [
      { target: 'CON', label: 'Full Attribute (CON)', shortLabel: 'Full Attribute', parentAttr: 'CON', isFull: true },
      { target: 'CON_disease', label: 'Disease & Toxin Resistance', shortLabel: 'Disease & Toxin Resist', parentAttr: 'CON' },
      { target: 'CON_shock', label: 'Physical Shock / Trauma', shortLabel: 'Physical Shock', parentAttr: 'CON' },
      { target: 'CON_temperature', label: 'Cold / Heat Tolerance', shortLabel: 'Cold / Heat Tolerance', parentAttr: 'CON' },
      { target: 'CON_healing', label: 'Healing / Recovery', shortLabel: 'Healing / Recovery', parentAttr: 'CON' },
      { target: 'CON_custom', label: 'Custom Aspect...', shortLabel: 'Custom CON Aspect', parentAttr: 'CON', isCustom: true },
    ],
  },
  {
    attr: 'INT',
    title: 'Intelligence (INT)',
    options: [
      { target: 'INT', label: 'Full Attribute (INT)', shortLabel: 'Full Attribute', parentAttr: 'INT', isFull: true },
      { target: 'INT_memory', label: 'Memory / Recall', shortLabel: 'Memory', parentAttr: 'INT' },
      { target: 'INT_logic', label: 'Cognitive / Deduction', shortLabel: 'Cognitive / Deduction', parentAttr: 'INT' },
      { target: 'INT_tech', label: 'Technical / Academic Aptitude', shortLabel: 'Technical / Academic', parentAttr: 'INT' },
      { target: 'INT_languages', label: 'Linguistics / Codes', shortLabel: 'Linguistics', parentAttr: 'INT' },
      { target: 'INT_custom', label: 'Custom Aspect...', shortLabel: 'Custom INT Aspect', parentAttr: 'INT', isCustom: true },
    ],
  },
  {
    attr: 'WIL',
    title: 'Willpower (WIL)',
    options: [
      { target: 'WIL', label: 'Full Attribute (WIL)', shortLabel: 'Full Attribute', parentAttr: 'WIL', isFull: true },
      { target: 'WIL_pain', label: 'Pain Resistance', shortLabel: 'Pain Resistance', parentAttr: 'WIL' },
      { target: 'WIL_fear', label: 'Fear / Phobia Resistance', shortLabel: 'Fear Resistance', parentAttr: 'WIL' },
      { target: 'WIL_mental', label: 'Mental / Psionic Defense', shortLabel: 'Mental Defense', parentAttr: 'WIL' },
      { target: 'WIL_concentration', label: 'Focus & Concentration', shortLabel: 'Concentration', parentAttr: 'WIL' },
      { target: 'WIL_custom', label: 'Custom Aspect...', shortLabel: 'Custom WIL Aspect', parentAttr: 'WIL', isCustom: true },
    ],
  },
  {
    attr: 'BRV',
    title: 'Bravado (BRV)',
    options: [
      { target: 'BRV', label: 'Full Attribute (BRV)', shortLabel: 'Full Attribute', parentAttr: 'BRV', isFull: true },
      { target: 'BRV_intimidation', label: 'Intimidation / Presence', shortLabel: 'Intimidation / Presence', parentAttr: 'BRV' },
      { target: 'BRV_leadership', label: 'Leadership / Cool Under Fire', shortLabel: 'Cool Under Fire', parentAttr: 'BRV' },
      { target: 'BRV_bluff', label: 'Audacity / Fast Talk', shortLabel: 'Audacity / Bluff', parentAttr: 'BRV' },
      { target: 'BRV_custom', label: 'Custom Aspect...', shortLabel: 'Custom BRV Aspect', parentAttr: 'BRV', isCustom: true },
    ],
  },
  {
    attr: 'PER',
    title: 'Perception (PER)',
    options: [
      { target: 'PER', label: 'Full Attribute (PER)', shortLabel: 'Full Attribute', parentAttr: 'PER', isFull: true },
      { target: 'PER_sight', label: 'Sight / Keen Eyesight', shortLabel: 'Sight', parentAttr: 'PER' },
      { target: 'PER_hearing', label: 'Hearing / Directional Hearing', shortLabel: 'Hearing', parentAttr: 'PER' },
      { target: 'PER_smell_taste', label: 'Smell & Taste', shortLabel: 'Smell & Taste', parentAttr: 'PER' },
      { target: 'PER_touch', label: 'Touch / Other Senses', shortLabel: 'Touch / Other', parentAttr: 'PER' },
      { target: 'PER_alertness', label: 'Light Sleeper / Alertness', shortLabel: 'Alertness', parentAttr: 'PER' },
      { target: 'PER_search', label: 'Observation / Tracking', shortLabel: 'Observation', parentAttr: 'PER' },
      { target: 'PER_custom', label: 'Custom Aspect...', shortLabel: 'Custom PER Aspect', parentAttr: 'PER', isCustom: true },
    ],
  },
  {
    attr: 'APP',
    title: 'Appearance (APP)',
    options: [
      { target: 'APP', label: 'Full Attribute (APP)', shortLabel: 'Full Attribute', parentAttr: 'APP', isFull: true },
      { target: 'APP_persuasion', label: 'Persuasion / Social Grace', shortLabel: 'Persuasion / Social', parentAttr: 'APP' },
      { target: 'APP_sex_appeal', label: 'Sex Appeal / Allure', shortLabel: 'Sex Appeal', parentAttr: 'APP' },
      { target: 'APP_disguise', label: 'First Impression / Poise', shortLabel: 'Poise / Impression', parentAttr: 'APP' },
      { target: 'APP_custom', label: 'Custom Aspect...', shortLabel: 'Custom APP Aspect', parentAttr: 'APP', isCustom: true },
    ],
  },
  {
    attr: 'STA',
    title: 'Stamina (STA)',
    options: [
      { target: 'STA', label: 'Full Attribute (STA)', shortLabel: 'Full Attribute', parentAttr: 'STA', isFull: true },
      { target: 'STA_exertion', label: 'Exertion / Endurance Pool', shortLabel: 'Exertion / Endurance', parentAttr: 'STA' },
      { target: 'STA_sprint', label: 'Running / Breath Control', shortLabel: 'Breath Control', parentAttr: 'STA' },
      { target: 'STA_recovery', label: 'Fatigue Recovery', shortLabel: 'Fatigue Recovery', parentAttr: 'STA' },
      { target: 'STA_custom', label: 'Custom Aspect...', shortLabel: 'Custom STA Aspect', parentAttr: 'STA', isCustom: true },
    ],
  },
  {
    attr: 'POW',
    title: 'Power (POW)',
    options: [
      { target: 'POW', label: 'Full Attribute (POW)', shortLabel: 'Full Attribute', parentAttr: 'POW', isFull: true },
      { target: 'POW_projection', label: 'Psionic / Magic Projection', shortLabel: 'Projection', parentAttr: 'POW' },
      { target: 'POW_defense', label: 'Resistance / Defense', shortLabel: 'Resistance / Defense', parentAttr: 'POW' },
      { target: 'POW_sensory', label: 'Sensory / Detection', shortLabel: 'Sensory / Detection', parentAttr: 'POW' },
      { target: 'POW_pool', label: 'Specialized Power Pool', shortLabel: 'Specialized Power Pool', parentAttr: 'POW' },
      { target: 'POW_custom', label: 'Custom Aspect...', shortLabel: 'Custom POW Aspect', parentAttr: 'POW', isCustom: true },
    ],
  },
];

export const ST_ATTR_ASPECT_FLAT: STAttrAspectOption[] = ST_ATTR_ASPECT_GROUPS.flatMap((g) => g.options);

export function getSTParentAttrForTarget(target: string): STAttrKey | null {
  const found = ST_ATTR_ASPECT_FLAT.find((o) => o.target === target && !o.isFull);
  if (found) return found.parentAttr;
  const prefix = target.split('_')[0] as STAttrKey;
  if (target.includes('_') && ST_ATTR_KEYS.includes(prefix)) return prefix;
  return null;
}

export function formatSTTraitModChip(m: STTraitStatModifier): string {
  const deltaNum = Number(m.delta) || 0;
  const signVal = deltaNum > 0 ? `+${deltaNum}` : `${deltaNum}`;
  const found = ST_ATTR_ASPECT_FLAT.find((o) => o.target === m.target);
  if (found && !found.isFull) {
    const aspectName = m.customLabel?.trim() || found.shortLabel;
    return `${signVal} ${found.parentAttr} (${aspectName})`;
  }
  const parent = getSTParentAttrForTarget(m.target);
  if (parent) {
    const aspectName = m.customLabel?.trim() || m.target.slice(parent.length + 1).replace(/_/g, ' ');
    return `${signVal} ${parent} (${aspectName})`;
  }
  if (ST_ATTR_KEYS.includes(m.target as STAttrKey)) {
    return `${signVal} ${m.target}${m.customLabel?.trim() ? ` (${m.customLabel.trim()})` : ''}`;
  }
  return `${signVal} ${m.customLabel?.trim() || m.target}`;
}

export interface STAttrAspectAttachment {
  id: string;
  sourceId: string;
  sourceName: string;
  parentAttr: STAttrKey;
  target: string;
  label: string;
  delta: number;
  effectiveValue: number;
  effectiveApt: number;
  color: string;
  allowForSkills: boolean;
}

export interface STTrait {
  id: string;
  name: string;
  /** Negative values grant bonus points (Disadvantages); positive values spend points (Advantages) */
  value: number;
  pool: STPoolType;
  category?: STDisadCategory;
  note?: string;
  modifiers?: STTraitStatModifier[];
  highlightColor?: string;
}

export interface STSkill {
  id: string;
  name: string;
  /** Official rulebook abbreviation (e.g., PIST, SWRD, WOUN) */
  abbr?: string;
  /** Primary governing attribute (always populated for backward compatibility; ignored when noGovAttr is true) */
  attr: STAttrKey;
  /** Optional list of governing attributes for multi-attribute skills (SpaceTime pp. 21, 30) */
  attrs?: STAttrKey[];
  level: number;
  /** Skill-inherent difficulty rating from SpaceTime p. 30 / TimeLords pp. 18–28 (e.g. +0, +2, +4, +6, -5) */
  skillDiff: number;
  /** Optional override for Apt column (e.g. Closely Related skill starting higher, or 0 for Specific Skills) */
  customApt?: number | null;
  /** Unspent banked skill points invested toward next level */
  bank: number;
  /** SpaceTime p. 21/37: Native language starts at 14 for free (0 SP) */
  isFreeNative?: boolean;
  /** Specific skills (ST p. 29 / TL p. 17) attach to a parent skill, start at 0 with 0 Apt subtraction */
  isSpecific?: boolean;
  /** Parent skill ID when isSpecific is true */
  parentSkillId?: string | null;
  /** Locked to official rulebook Name/Attrs/Diff when added from catalog */
  isCatalog?: boolean;
  /** Flagged when skill requires literacy (blocked/warned when character is Illiterate, p. 37) */
  requiresReading?: boolean;
  /** Wounding (WOUN) & Matrix Operation: NO Aptitude (always bought from 0) */
  noAptitude?: boolean;
  /** Matrix Operation (TL p. 11): NO Governing Attribute, NO Difficulty, and NO Aptitude */
  noGovAttr?: boolean;
  note?: string;
}

export interface STWalletTx {
  id: string;
  date: string;
  kind: 'income' | 'spend' | 'buy' | 'launder' | 'transfer';
  account: STWalletAccount;
  targetAccount?: STWalletAccount;
  /** Gross amount entered */
  amountCr: number;
  /** Net amount applied (e.g., 50% for laundering into Last) */
  netCr: number;
  /** Loss incurred (e.g., 50% laundering loss) */
  lossCr: number;
  note: string;
}

export interface STRangedWeapon {
  id: string;
  name: string;
  caliber: string;
  aimRc: number;
  dmgRc: number;
  dv: number;
  dmgClass: STDamageClass;
  ia: number;
  init: number;
  skill: string;
  massKg: number;
  size: string;
  tl: number;
  costCr: number;
  shots: number;
  loaded: number;
  act: string;
  maxShots: string;
  hands: string;
  clipMassKg: number;
  av: number;
  bp: number;
  equipped: boolean;
  carryState?: STCarryState;
  /** Optional Bow rated STR cap (SpaceTime p. 49 / TimeLords p. 60: DV = round(effSTR^2 / 10)) */
  ratedStr?: number;
  /** Optional 1H/2H grip override for Consecutive Shot Recoil (SpaceTime p. 48) */
  useTwoHanded?: boolean;
  /** Spare magazines carried (each adds clipMassKg when weapon is not stowed) */
  spareMags?: number;
  /** Loaded ammo type synced to Ranged Calc & Deal Damage */
  activeAmmo?: 'standard' | 'ap' | 'hp' | 'sub' | 'ex' | 'duplex' | 'rubber' | 'inc';
  /** 3G3 malfunction class label (e.g. I, II, III, IV, V) */
  malfClass?: string;
  /** Live weapon condition */
  weaponStatus?: 'ready' | 'jammed' | 'damaged' | 'broken';
  paidViaWallet?: boolean;
  notes?: string;
  sourceBuildId?: string;
}

export interface STHthWeapon {
  id: string;
  name: string;
  dv: number;
  dmgClass: STDamageClass;
  dvSecondary?: number;
  dmgClassSecondary?: STDamageClass;
  ia: number;
  init: number;
  initSecondary?: number;
  skill: string;
  massKg: number;
  size: string;
  lengthM: number;
  tl: number;
  costCr: number;
  hands: string;
  useTwoHanded?: boolean;
  modeLabels?: string;
  av: number;
  bp: number;
  equipped: boolean;
  carryState?: STCarryState;
  paidViaWallet?: boolean;
  notes?: string;
  sourceBuildId?: string;
}

export interface STArmorItem {
  id: string;
  name: string;
  locations: string;
  /** SpaceTime x/y format: avTotal = x (total AV), avBlunt = y (blunt-stopped AV) */
  avTotal: number;
  avBlunt: number;
  bpPerLoc: number;
  massKg: number;
  tl: number;
  costCr: number;
  equipped: boolean;
  carryState?: STCarryState;
  /** SpaceTime p. 68: Ballistic Cloth provides 1/4(u) AV vs sharp thrust/puncture */
  isBallisticCloth?: boolean;
  paidViaWallet?: boolean;
  notes?: string;
  sourceBuildId?: string;
}

export interface STGearItem {
  id: string;
  name: string;
  capacity?: string;
  range?: string;
  life?: string;
  av: number;
  bp: number;
  massKg: number;
  size: string;
  tl: number;
  costCr: number;
  location: string;
  equipped: boolean;
  carryState?: STCarryState;
  paidViaWallet?: boolean;
  notes?: string;
  sourceBuildId?: string;
}

export interface STEnhancementItem {
  id: string;
  name: string;
  type: string;
  costCr: number;
  apCost: number;
  spCost: number;
  paidViaWallet?: boolean;
  notes?: string;
}

export interface STPsionicAbility {
  id: string;
  name: string;
  kind: 'active' | 'passive';
  level: number;
  powerCost: number;
  notes?: string;
}

export interface STAgingConfig {
  /** When ON (TimeLords pp. 39, 134): +4 AP & +30 SP per yr over maturityAge up to maxBonusAge. When OFF (SpaceTime p. 20): 0 AP / 0 SP. */
  countAgeForPoints: boolean;
  maturityAge: number;
  /** Cap age for positive Age bonuses (30 in TimeLords = max +56 AP / +420 SP; 0 = uncapped). */
  maxBonusAge: number;
  apPerYearOver: number;
  spPerYearOver: number;
  apLossPerYearUnder: number;
  spLossPerYearUnder: number;
  /** Optional manual Apparent / Physical Age override (cryo, anti-aging tech, Matrix travel). */
  apparentAgeOverride: number | null;
  ageScaleStart: number;
  ageScaleNum: number;
  ageScaleDen: number;
  ageScaleRounding: 'round' | 'floor' | 'ceil' | 'exact';
}

export interface STAgingRollEntry {
  id: string;
  ageRolled: number;
  roll: number;
  passed: boolean;
  apLost: number;
  spLost: number;
  note?: string;
}

export const DEFAULT_ST_AGING_CONFIG: STAgingConfig = {
  countAgeForPoints: false,
  maturityAge: 16,
  maxBonusAge: 30,
  apPerYearOver: 4,
  spPerYearOver: 30,
  apLossPerYearUnder: 0,
  spLossPerYearUnder: 0,
  apparentAgeOverride: null,
  ageScaleStart: 16,
  ageScaleNum: 1,
  ageScaleDen: 1,
  ageScaleRounding: 'round',
};

export const ST_AGING_PRESETS: { id: string; label: string; desc: string; config: STAgingConfig }[] = [
  {
    id: 'st_raw_off',
    label: 'SpaceTime 1988 (Pts OFF)',
    desc: 'SpaceTime p. 20: Age grants 0 AP and 0 SP.',
    config: { ...DEFAULT_ST_AGING_CONFIG, countAgeForPoints: false },
  },
  {
    id: 'tl_raw_on',
    label: 'TimeLords 2e (+4 AP/+30 SP, cap 30)',
    desc: 'TimeLords pp. 39, 134: +4 AP & +30 SP per year over 16 up to 30 (max +56 AP / +420 SP); aging rolls past 30 (p. 107).',
    config: { ...DEFAULT_ST_AGING_CONFIG, countAgeForPoints: true },
  },
  {
    id: 'slow_2_3',
    label: 'Slow Aging (2/3 Physical Past 16)',
    desc: 'Tracks full mechanical/chronological age while physical/apparent age advances at 2/3 rate past 16.',
    config: {
      ...DEFAULT_ST_AGING_CONFIG,
      countAgeForPoints: true,
      ageScaleStart: 16,
      ageScaleNum: 2,
      ageScaleDen: 3,
      ageScaleRounding: 'round',
    },
  },
];

export function resolveSTAgingConfig(
  raw?: Partial<STAgingConfig> | null,
  skillCostMode: STSkillCostMode = 'spacetime_raw'
): STAgingConfig {
  const defaultOn = skillCostMode === 'timelords_2e';
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_ST_AGING_CONFIG, countAgeForPoints: defaultOn };
  }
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
  const rawOverride = raw.apparentAgeOverride;
  const apparentAgeOverride =
    rawOverride === null || rawOverride === undefined || String(rawOverride).trim() === ''
      ? null
      : Number.isFinite(Number(rawOverride))
        ? Math.max(0, Number(rawOverride))
        : null;
  return {
    countAgeForPoints:
      raw.countAgeForPoints !== undefined ? Boolean(raw.countAgeForPoints) : defaultOn,
    maturityAge: num(raw.maturityAge, DEFAULT_ST_AGING_CONFIG.maturityAge, 0),
    maxBonusAge: num(raw.maxBonusAge, DEFAULT_ST_AGING_CONFIG.maxBonusAge, 0),
    apPerYearOver: num(raw.apPerYearOver, DEFAULT_ST_AGING_CONFIG.apPerYearOver, 0),
    spPerYearOver: num(raw.spPerYearOver, DEFAULT_ST_AGING_CONFIG.spPerYearOver, 0),
    apLossPerYearUnder: num(raw.apLossPerYearUnder, DEFAULT_ST_AGING_CONFIG.apLossPerYearUnder, 0),
    spLossPerYearUnder: num(raw.spLossPerYearUnder, DEFAULT_ST_AGING_CONFIG.spLossPerYearUnder, 0),
    apparentAgeOverride,
    ageScaleStart: num(raw.ageScaleStart, DEFAULT_ST_AGING_CONFIG.ageScaleStart, 0),
    ageScaleNum: num(raw.ageScaleNum, DEFAULT_ST_AGING_CONFIG.ageScaleNum, 0),
    ageScaleDen: Math.max(1, num(raw.ageScaleDen, DEFAULT_ST_AGING_CONFIG.ageScaleDen, 1)),
    ageScaleRounding: rounding,
  };
}

export type STEnvHazard = 'none' | 'trace' | 'toxic' | 'corrosive' | 'vacuum';

export interface STEnvironmentState {
  gravityG: number;
  pressureAtm: number;
  o2Pct: number;
  altitudeM: number;
  tempC: number;
  windKph: number;
  hazard: STEnvHazard;
  /** When true, gravity scales carried mass for encumbrance & hypoxia/altitude scales live STA on the sheet */
  applyToSheet: boolean;
}

export const DEFAULT_ST_ENVIRONMENT: STEnvironmentState = {
  gravityG: 1.0,
  pressureAtm: 1.0,
  o2Pct: 21,
  altitudeM: 0,
  tempC: 20,
  windKph: 0,
  hazard: 'none',
  applyToSheet: false,
};

export interface STHitHistoryEntry {
  id: string;
  timestamp: string;
  turnPhase?: string;
  source: string;
  locationCode: string;
  locationName: string;
  sector?: string;
  rawDamage: number;
  damageType: STDamageClass;
  specialAmmo?: string;
  armorStopped: number;
  bluntedPoints: number;
  penetratedDamage: number;
  bpTaken: number;
  brTaken: number;
  lethalCode: string;
  bruiseCode: string;
  shockWilTarget?: number | null;
  notes?: string;
  isManual?: boolean;
  /** Revert metadata so misclicked hits can be rolled back cleanly */
  revertData?: {
    region: STImpairLocKey;
    stats: STImpairStatKey[];
    lethalDelta: number;
    bruiseDelta: number;
    newlyBroken: boolean;
    addedConditionIds: string[];
  };
}

export interface STCombatTrackerState {
  turn: number;
  phase: number;
  spentPhases: number[];
  heldPhases: number[];
  aimPhases: number;
  bracePhases: number;
  consecutiveShots: number;
  firingArc: 'I' | 'II_VI' | 'III_V' | 'IV';
}

export const DEFAULT_ST_COMBAT_TRACKER: STCombatTrackerState = {
  turn: 1,
  phase: 1,
  spentPhases: [],
  heldPhases: [],
  aimPhases: 0,
  bracePhases: 0,
  consecutiveShots: 1,
  firingArc: 'I',
};

export interface STToxinEntry {
  id: string;
  name: string;
  severity: number; // UMC/skill penalty (negative e.g. -4)
  interval: string;
  notes?: string;
}

export interface STSurvivalState {
  sleepHoursAwake: number;
  hungerHours: number;
  thirstHours: number;
  radiationRads: number;
  toxins: STToxinEntry[];
}

export const DEFAULT_ST_SURVIVAL: STSurvivalState = {
  sleepHoursAwake: 0,
  hungerHours: 0,
  thirstHours: 0,
  radiationRads: 0,
  toxins: [],
};

export interface STTimelineEvent {
  id: string;
  atMin: number;
  kind: 'hit' | 'time' | 'heal' | 'condition' | 'note' | 'reset';
  label: string;
  detail?: string;
}

export interface STTimeSnapshot {
  elapsedMin: number;
  label: string;
  staminaLoss: number;
  drugImpairment: number;
  powerBurned: number;
  lethalImpairments: STImpairmentMatrix;
  bruiseImpairments: STImpairmentMatrix;
  brokenLocations: Record<STImpairLocKey, boolean>;
  activeConditions: STActiveCondition[];
  survival: STSurvivalState;
  staminaCarryMin: number;
  bruiseCarryHr: number;
  lethalCarryDay: number;
  drugCarryHr: number;
  powerCarryHr: number;
  brokenCarryDay?: Record<STImpairLocKey, number>;
}

export interface STTimeClockState {
  elapsedMin: number;
  staminaCarryMin: number;
  bruiseCarryHr: number;
  lethalCarryDay: number;
  drugCarryHr: number;
  powerCarryHr: number;
  brokenCarryDay?: Record<STImpairLocKey, number>;
  timeline: STTimelineEvent[];
  snapshots: STTimeSnapshot[];
}

export const DEFAULT_ST_TIME_CLOCK: STTimeClockState = {
  elapsedMin: 0,
  staminaCarryMin: 0,
  bruiseCarryHr: 0,
  lethalCarryDay: 0,
  drugCarryHr: 0,
  powerCarryHr: 0,
  timeline: [],
  snapshots: [],
};

export function formatSTElapsedTime(minutes: number): string {
  const totalSec = Math.max(0, Math.round((Number(minutes) || 0) * 60));
  const days = Math.floor(totalSec / 86400);
  const remAfterDays = totalSec % 86400;
  const hrs = Math.floor(remAfterDays / 3600);
  const remAfterHrs = remAfterDays % 3600;
  const mins = Math.floor(remAfterHrs / 60);
  const secs = remAfterHrs % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hrs > 0 || days > 0) parts.push(`${hrs}h`);
  if (mins > 0 || secs === 0) parts.push(`${mins}m`);
  if (secs > 0) parts.push(`${secs}s`);
  return `T+${parts.join(' ')}`;
}

export interface STRollHistoryEntry {
  id: string;
  timestamp: string;
  label: string;
  roll: number;
  target: number;
  margin: number;
  success: boolean;
  umcMod: number;
  nonCombat: boolean;
  detail?: string;
}

export interface STLoadoutPreset {
  id: string;
  name: string;
  createdAt: string;
  carryMap: Record<string, STCarryState>;
}

export interface STCharSnapshot {
  id: string;
  name: string;
  createdAt: string;
  staminaLoss: number;
  drugImpairment: number;
  powerBurned: number;
  lethalImpairments: STImpairmentMatrix;
  bruiseImpairments: STImpairmentMatrix;
  brokenLocations: Record<STImpairLocKey, boolean>;
  activeConditions: STActiveCondition[];
  weaponAmmo: Record<string, { loaded: number; spareMags?: number; weaponStatus?: STRangedWeapon['weaponStatus'] }>;
  combatTracker: STCombatTrackerState;
  survival: STSurvivalState;
}

export interface STSessionLogEntry {
  id: string;
  timestamp: string;
  title: string;
  text: string;
}

export interface STContactEntry {
  id: string;
  name: string;
  role: string;
  eraTl: string;
  relation: string;
  notes: string;
}

export function calcEnvAndSurvivalPenalties(
  env?: STEnvironmentState | null,
  survival?: STSurvivalState | null
): {
  envStaPenalty: number;
  envSkillPenalty: number;
  ppO2Atm: number;
  effectivePressureAtm: number;
  survivalStaPenalty: number;
  survivalSkillPenalty: number;
  survivalWarnings: string[];
} {
  const e = env || DEFAULT_ST_ENVIRONMENT;
  const s = survival || DEFAULT_ST_SURVIVAL;

  // Barometric altitude pressure drop if altitudeM > 0 and pressureAtm is near sea-level default
  const altFactor = Math.exp(-Math.max(0, e.altitudeM || 0) / 8500);
  const rawAtm = Math.max(0, Number(e.pressureAtm ?? 1));
  const effectivePressureAtm =
    e.hazard === 'vacuum'
      ? 0
      : Math.round(rawAtm * (e.altitudeM > 0 ? altFactor : 1) * 1000) / 1000;
  const o2Frac = Math.max(0, Math.min(100, Number(e.o2Pct ?? 21))) / 100;
  const ppO2Atm = Math.round(effectivePressureAtm * o2Frac * 1000) / 1000;

  let envStaPenalty = 0;
  let envSkillPenalty = 0;
  if (e.applyToSheet) {
    if (e.hazard === 'vacuum' || effectivePressureAtm < 0.05 || ppO2Atm < 0.08) {
      envStaPenalty += 6;
    } else if (ppO2Atm < 0.12) {
      envStaPenalty += 4;
    } else if (ppO2Atm < 0.16 || e.altitudeM >= 3000) {
      envStaPenalty += 2;
    }
    if (e.gravityG < 0.2) {
      envSkillPenalty -= 4;
    }
  }

  let survivalStaPenalty = 0;
  let survivalSkillPenalty = 0;
  const survivalWarnings: string[] = [];

  if (s.sleepHoursAwake >= 24) {
    const steps = Math.floor((s.sleepHoursAwake - 16) / 8);
    const pen = Math.min(12, steps * 2);
    survivalSkillPenalty -= pen;
    survivalStaPenalty += Math.min(6, steps);
    survivalWarnings.push(`Sleep Deprived (${s.sleepHoursAwake}h awake): -${pen} skills, -${Math.min(6, steps)} STA`);
  }
  if (s.thirstHours >= 24) {
    const days = Math.floor(s.thirstHours / 24);
    const pen = Math.min(12, days * 3);
    survivalStaPenalty += pen;
    survivalSkillPenalty -= Math.min(10, days * 2);
    survivalWarnings.push(`Dehydrated (${s.thirstHours}h without water): -${pen} STA, -${Math.min(10, days * 2)} skills`);
  }
  if (s.hungerHours >= 48) {
    const days = Math.floor((s.hungerHours - 24) / 24);
    const pen = Math.min(8, days);
    survivalStaPenalty += pen;
    survivalWarnings.push(`Hungry (${s.hungerHours}h without food): -${pen} STA`);
  }
  if (s.radiationRads >= 100) {
    const radPen = s.radiationRads >= 600 ? 12 : s.radiationRads >= 300 ? 6 : 2;
    survivalStaPenalty += radPen;
    survivalSkillPenalty -= radPen;
    survivalWarnings.push(`Radiation Sickness (${s.radiationRads} rads): -${radPen} STA & skills`);
  }
  for (const t of s.toxins || []) {
    const sev = Math.abs(Math.round(Number(t.severity) || 0));
    if (sev > 0) {
      survivalSkillPenalty -= sev;
      survivalWarnings.push(`${t.name}: -${sev} (${t.interval || 'active'})`);
    }
  }

  return {
    envStaPenalty,
    envSkillPenalty,
    ppO2Atm,
    effectivePressureAtm,
    survivalStaPenalty,
    survivalSkillPenalty,
    survivalWarnings,
  };
}

export interface SpaceTimeCharacter {
  system: 'spacetime';
  id: string;
  name: string;
  background: string;
  age: string;
  /** Mechanical vs. Apparent Age & TimeLords/SpaceTime Age Points toggle config */
  agingConfig?: STAgingConfig;
  /** TimeLords pp. 39, 107 Aging Rolls past age 30 (1d% <= age -> -10 AP, -40 SP) */
  agingRolls?: STAgingRollEntry[];
  sex: STSex;
  origin: STOrigin;
  /** Character / Campaign Tech Level (BTRC TL scale: 0 Stone Age .. 10 Modern .. 12 SpaceTime .. 20+ Ultra-Tech) */
  techLevel: number;
  folder?: string;
  locked?: boolean;
  /** Base height roll (2d6 or table row 1..10; 5 = 175cm) */
  heightRoll: number;
  /** Manual roll shift (±1 costs 1 AP or SP) */
  heightMod: number;
  heightPool: STPoolType;
  /** Weight Disadvantage (p. 22): -2 to +2 STR column shift, grants +5 AP or SP per column */
  weightMod: number;
  weightPool: STPoolType;
  /** Optional custom height/weight override (Campaign/GM Settings) */
  customHeightCm?: number | null;
  customWeightKg?: number | null;
  /** SpaceTime p. 37: Illiterate refunds half native language SP cost into chosen pool */
  illiterate: boolean;
  illiteratePool: STPoolType;
  /** Campaign / GM overrides */
  startingAp: number;
  startingSp: number;
  skillCostMode: STSkillCostMode;
  useOptionalDiff: boolean;
  /** Optional BP/BR threshold modifiers from traits or cybernetic augments (GM Settings) */
  bpMod: number;
  brMod: number;
  attrs: Record<STAttrKey, STAttrEntry>;
  /** Manual bonus/mod for Initiative (GM Settings) */
  initiativeMod: number;
  /** Optional skill ID used for the Combat quick-box "Init" display */
  initSkillId?: string | null;
  /** In-play Stamina / Exertion loss (-1 to STA, STR, and all Skills per p. 27) */
  staminaLoss: number;
  /** Drug impairment tracker (recovers at 1/10th max effect per step, p. 67) */
  drugImpairment: number;
  /** Burned Power points (TimeLords recovers 1 pt per half(Burned POW) hrs; SpaceTime recovers 1/hr) */
  powerBurned?: number;
  /** Optional Armor vs. Speed rule (-4 per 10%(u) of worn armor mass, p. 69) */
  armorVsSpeedRule: boolean;
  /** SpaceTime p. 122 combined 7x6 Impairments Matrix (kept in sync with lethal + bruise) */
  impairments: STImpairmentMatrix;
  /** Separate Lethal (BP) Impairments Matrix (heals in days, p. 67) */
  lethalImpairments: STImpairmentMatrix;
  /** Separate Bruise (BR) Impairments Matrix (heals in hours, p. 67) */
  bruiseImpairments: STImpairmentMatrix;
  /** Broken bone flags per region (first 1 pt of lethal impairment takes 4x time to heal, p. 62) */
  brokenLocations: Record<STImpairLocKey, boolean>;
  /** Active combat trauma conditions (Stun, Daze, Unconscious, Out of It, Eventually Fatal, Fatal, Perm Check) */
  activeConditions: STActiveCondition[];
  /** Persistent Hit & Injury History Log */
  hitHistory?: STHitHistoryEntry[];
  /** Live numeric Environment (Gravity, Pressure, O2, Altitude, Temp, Wind, Hazard) */
  environment?: STEnvironmentState;
  /** Live 10-Phase Combat Action & Aiming Tracker */
  combatTracker?: STCombatTrackerState;
  /** Survival & Exposure Tracker (Sleep, Hunger, Thirst, Radiation, Toxins) */
  survival?: STSurvivalState;
  /** Compounding Elapsed Timer, Carry Remainders, Timeline Log & Undo Snapshots */
  timeClock?: STTimeClockState;
  /** Click-to-roll 1d20 Roll History Log */
  rollHistory?: STRollHistoryEntry[];
  /** Named Gear Loadout Presets */
  loadoutPresets?: STLoadoutPreset[];
  /** Pre-combat Restore Checkpoints */
  snapshots?: STCharSnapshot[];
  /** Timestamped Session Journal */
  sessionLog?: STSessionLogEntry[];
  /** Contacts & Allies Roster */
  contacts?: STContactEntry[];
  /** Renegade Dreams Cyberspace state (Brain Implant, Cyberdeck, Active Programs/Skills) */
  cyberspace: STCyberspaceState;
  traits: STTrait[];
  skills: STSkill[];
  rangedWeapons: STRangedWeapon[];
  hthWeapons: STHthWeapon[];
  armors: STArmorItem[];
  equipment: STGearItem[];
  enhancements: STEnhancementItem[];
  psionics: STPsionicAbility[];
  /** Base 1,000 Cr + 50 Cr per AP/SP traded in (p. 22) */
  baseCreditsCr: number;
  apTradedForCr: number;
  spTradedForCr: number;
  spentCr: number;
  /** Credit Card / Debit Card / Last (cash) transaction ledger */
  walletTxs: STWalletTx[];
  notes: string;
  photos: CharPhoto[];
  activePhotoIdx: number;
  photoViewMode: 'single' | 'grid';
}

export type STSkillRelationType = 'closely_related' | 'related' | 'none';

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
  mechanics_repair: 'Repair & Mechanics',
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

export interface STDerivedUnboughtSkill {
  catalogId: string;
  name: string;
  abbr: string;
  govAttrs: STAttrKey[];
  closeGroup: STCloseGroup;
  family: STRelatedFamily;
  apt: number;
  skillDiff: number;
  level: number;
  effectiveLevel: number;
  relationType: 'closely_related' | 'related';
  grantedBySkillId: string;
  grantedBySkillName: string;
  grantedBySkillLevel: number;
  spCost: 0;
  requiresReading?: boolean;
}

export interface STDerivedSkill {
  id: string;
  govAttrs: STAttrKey[];
  apt: number;
  startLevel: number;
  relationType: STSkillRelationType;
  grantedBySkillId?: string;
  grantedBySkillName?: string;
  closelyBase?: number;
  relatedBase?: number;
  attrCostMod: number;
  totalDiff: number;
  effLevel: number;
  spCost: number;
  specificError?: string;
  illiterateBlocked?: boolean;
}

export type STArmorLocKey = 'head' | 'torso' | 'rArm' | 'lArm' | 'rLeg' | 'lLeg';

export interface STArmorLocSummary {
  avTotal: number;
  avBlunt: number;
  items: string[];
}

export interface STCyberspaceLoad {
  hasDeck: boolean;
  hasDatajack: boolean;
  hasBrainImplant: boolean;
  jackedIn: boolean;
  deckName: string;
  deckInt: number;
  deckNames: string[];
  computerSkillLevel: number;
  effectiveCyberspaceInt: number;
  unencumberedLoad: number;
  maxLoad: number;
  computationalLoad: number;
  loadPct: number;
  mentalSpeedBase: number;
  mentalSpeedPenalty: number;
  mentalSpeed: number;
  cyberspaceInitiative: number;
  mentalPhases: number[];
  mentalOffPhaseMod: number;
  severeOverload: boolean;
  overloaded: boolean;
}

export interface STPsychWilReminder {
  traitId: string;
  name: string;
  penalty: number;
  umcDelta: number;
  wilValue: number;
  targetRoll: number;
  ruleNote: string;
}

export interface STLiveHthStats {
  id: string;
  baseDv: number;
  healthyDv: number;
  effectiveDv: number;
  baseDvSecondary?: number;
  healthyDvSecondary?: number;
  effectiveDvSecondary?: number;
  healthyStrBonus: number;
  strBonus: number;
  gripMod: number;
  matchedSkillName: string;
  specificSkillBonus: number;
  specificSkillName?: string;
  healthySkillLevel: number;
  matchedSkillLevel: number;
  skillMatched: boolean;
  healthyAttackSkill: number;
  effectiveAttackSkill: number;
  healthyInit: number;
  liveInit: number;
  healthyInitSecondary?: number;
  liveInitSecondary?: number;
  isImpaired: boolean;
}

export interface STLiveRangedStats {
  id: string;
  isBow: boolean;
  isArchaic: boolean;
  ratedStr?: number;
  healthyEffBowStr?: number;
  effBowStr?: number;
  baseDv: number;
  healthyDv: number;
  effectiveDv: number;
  matchedSkillName: string;
  specificSkillBonus: number;
  specificSkillName?: string;
  healthySkillLevel: number;
  matchedSkillLevel: number;
  skillMatched: boolean;
  healthyAttackSkill: number;
  effectiveAttackSkill: number;
  healthyInit: number;
  liveInit: number;
  isTwoHanded: boolean;
  healthyRecoilMod: number;
  recoilMod: number;
  isImpaired: boolean;
}

export interface STDerived {
  /** Unimpaired character attributes (base + adj + full-attribute traits + cyber implant) */
  healthyAttrs: Record<STAttrKey, number>;
  /** Live attributes after Stamina Loss (-1/pt to STA/STR) and Global Impairments (head/torso/all via UMC) */
  effectiveAttrs: Record<STAttrKey, number>;
  aptitudes: Record<STAttrKey, number>;
  combinedImpairments: STImpairmentMatrix;
  /** Column sum across all 7 rows (for Impairments Matrix footer display) */
  impairmentTotals: Record<STImpairStatKey, number>;
  /** Sum of GLOBAL rows only (head + torso + all) applied to whole-body attributes & skills */
  globalImpairments: Record<STImpairStatKey, number>;
  /** Localized limb impairments (apply only to actions using that specific limb; legs affect RUN) */
  limbImpairments: Record<'rArm' | 'lArm' | 'rLeg' | 'lLeg', Record<STImpairStatKey, number>>;
  unusableLocations: Record<STImpairLocKey, boolean>;
  staminaSkillPenalty: number;
  /** Combined UMC modifier for skills (global SKILL impairment - drugImpairment + env/survival UMC mods) */
  totalSkillUmcMod: number;
  totalSkillPenalty: number;
  disadCategoryTotals: Record<STDisadCategory, number>;
  disadCapViolations: string[];
  mechanicalAge: number;
  apparentAge: number;
  resolvedAgingConfig: STAgingConfig;
  ageBonusAp: number;
  ageBonusSp: number;
  agingRollApLoss: number;
  agingRollSpLoss: number;
  sexHeightMod: number;
  originHeightMod: number;
  effectiveHeightRoll: number;
  heightCm: number;
  baseWeightKg: number;
  weightKg: number;
  clampedWeightMod: number;
  permanentWeightEncumbranceKg: number;
  /** Static UMC Damage Level thresholds (never decrease on damage) */
  bodyPoints: number;
  bruisePoints: number;
  physicalSpeedUnimpaired: number;
  physicalSpeedBase: number;
  physicalSpeedEff: number;
  staminaSpeedPenalty: number;
  exhausted: boolean;
  mentalSpeed: number;
  activePhases: number[];
  offPhaseMod: number;
  healthyMaxLiftKg: number;
  healthyFreeCarryKg: number;
  maxLiftKg: number;
  freeCarryKg: number;
  wornArmorMassKg: number;
  gearCarriedMassKg: number;
  carriedMassKg: number;
  encumbranceSteps: number;
  armorSpeedExtraPenalty: number;
  encumbranceSpeedPenalty: number;
  runningSpeedMs: number;
  martialArtsLevel: number;
  healthyEffStrForHth: number;
  effStrForHth: number;
  healthyPunchDv: number;
  punchDv: number;
  punchClass: STDamageClass;
  healthyKickDv: number;
  kickDv: number;
  kickClass: STDamageClass;
  quickInitHealthy: number;
  quickInitValue: number;
  quickInitLabel: string;
  apSpentAttrs: number;
  apSpentHeight: number;
  apWeightBonus: number;
  apSpentHeightWeight: number;
  apSpentTraits: number;
  apIlliterateRefund: number;
  apSpentTotal: number;
  apAvailable: number;
  spSpentSkills: number;
  spSpentHeight: number;
  spWeightBonus: number;
  spSpentHeightWeight: number;
  spSpentTraits: number;
  spIlliterateRefund: number;
  spSpentTotal: number;
  spAvailable: number;
  skillBreakdown: Record<string, STDerivedSkill>;
  derivedSkills: STDerivedUnboughtSkill[];
  powerLevel: number;
  totalCreditsCr: number;
  totalEquipmentCostCr: number;
  unloggedEquipmentCostCr: number;
  walletBalances: Record<STWalletAccount, number>;
  remainingCreditsCr: number;
  armorByLocation: Record<STArmorLocKey, STArmorLocSummary>;
  cyberspaceLoad: STCyberspaceLoad;
  psychWilReminders: STPsychWilReminder[];
  traitAttrDeltas: Record<STAttrKey, number>;
  attrAspects: Record<STAttrKey, STAttrAspectAttachment[]>;
  hthWeaponStats: Record<string, STLiveHthStats>;
  rangedWeaponStats: Record<string, STLiveRangedStats>;
  /** Live environment & survival integration metrics */
  activeGravityG: number;
  effectiveCarriedMassKg: number;
  envStaPenalty: number;
  envSkillPenalty: number;
  survivalStaPenalty: number;
  survivalSkillPenalty: number;
  survivalWarnings: string[];
  powerBurned: number;
  availablePower: number;
}

// ── CORE RULEBOOK TABLES & MATH (SPACETIME 1988 / TIMELORDS 2E) ──────────────

/** SpaceTime p. 20 Attribute Cost: floor(level^2 / 4), 1 -> 0 */
export function stAttrCost(level: number): number {
  const n = Math.max(0, Math.round(Number(level) || 0));
  if (n <= 1) return 0;
  return Math.floor((n * n) / 4);
}

/** SpaceTime p. 20 Aptitude: round(attr / 4), 0.5 rounds up */
export function stAptitude(attrVal: number): number {
  const n = Math.max(0, Math.round(Number(attrVal) || 0));
  if (n <= 0) return 0;
  return Math.floor(n / 4 + 0.5);
}

/** SpaceTime p. 30 Governing Attribute Cost Modifier for Optional Skill Difficulty */
export function stAttrCostMod(attrVal: number): number {
  const n = Math.round(Number(attrVal) || 0);
  if (n <= 1) return 6;
  if (n === 2) return 5;
  if (n === 3) return 4;
  if (n === 4) return 3;
  if (n === 5) return 2;
  if (n === 6) return 1;
  if (n <= 13) return 0;
  if (n === 14) return -1;
  if (n === 15) return -2;
  if (n === 16) return -3;
  if (n === 17) return -4;
  if (n === 18) return -5;
  if (n === 19) return -6;
  if (n === 20) return -7;
  return -8;
}

/**
 * SpaceTime p. 31 / TimeLords p. 34 Universal Modifier Chart (UMC) delta:
 * Each modifier point = 5% of base value (rounded standard, 0.5 rounds up).
 * Example: WIL 15 with -6 (30%) -> delta = round(4.5) = 5 -> 15 - 5 = 10.
 * Example: WIL 15 with -4 (20%) -> delta = round(3.0) = 3 -> 15 - 3 = 12.
 */
export function stUmcDelta(baseVal: number, modSteps: number): number {
  const b = Math.max(0, Number(baseVal) || 0);
  const steps = Math.abs(Number(modSteps) || 0);
  if (b <= 0 || steps <= 0) return 0;
  return Math.floor(b * steps * 0.05 + 0.5);
}

/** SpaceTime p. 31 / TimeLords p. 34 Universal Modifier Chart (UMC): applies ±5% delta per mod point */
export function stApplyUmc(baseVal: number, mod: number): number {
  const b = Math.round(Number(baseVal) || 0);
  const m = Number(mod) || 0;
  if (m === 0) return b;
  const delta = stUmcDelta(b, m);
  return m < 0 ? Math.max(1, b - delta) : b + delta;
}

/**
 * SpaceTime pp. 61, 122 Impairment UMC reduction:
 * Impairments act as UMC modifiers (-1 = -5%, -10 = -50%, -20 or worse = -100% = unusable -> 0).
 */
export function stApplyImpairmentUmc(baseVal: number, impairMod: number): number {
  const b = Math.max(0, Math.round(Number(baseVal) || 0));
  const m = Number(impairMod) || 0;
  if (b <= 0 || m >= 0) return b;
  if (m <= -20) return 0;
  return Math.max(0, b - stUmcDelta(b, Math.abs(m)));
}

/**
 * Apply live skill penalties consistently across Main Sheet, Weapons, Initiative, and Play Helpers:
 * 1. Subtract Stamina Loss flat (-1 per point, SpaceTime p. 27)
 * 2. Apply combined UMC skill modifiers (Global SKILL + Drug + Environment/Survival) via UMC (-5%/pt, -20+ = 0)
 */
export function stApplyLiveSkillPenalties(
  baseSkillLevel: number,
  staminaLoss: number,
  umcSkillMod: number
): number {
  const afterSta = Math.max(
    0,
    Math.round(Number(baseSkillLevel) || 0) - Math.max(0, Math.round(Number(staminaLoss) || 0))
  );
  return stApplyImpairmentUmc(afterSta, umcSkillMod);
}

/** SpaceTime p. 21 Height Table (rows 1..10 = <2..>9) */
export const ST_HEIGHT_BY_ROLL: number[] = [150, 160, 165, 170, 175, 180, 185, 190, 195, 200];

/**
 * Exact SpaceTime (1988) p. 21 Height & Weight Table (STR 6..15, 150..200cm)
 * extended seamlessly with TimeLords p. 36 (STR 1..22, 100..300cm).
 * Key verified anchors:
 * - 175 cm / STR 11 = 73 kg (SpaceTime p. 21 & Karissa sheet)
 * - 175 cm / STR 15 = 86 kg (SpaceTime p. 21)
 * - 175 cm / STR 18 = 96 kg (TimeLords p. 36)
 * - 185 cm / STR 18 = 103 kg (TimeLords p. 36)
 */
const ST_EXTENDED_HEIGHTS: number[] = [
  100, 110, 120, 130, 140,
  150, 160, 165, 170, 175, 180, 185, 190, 195, 200,
  210, 220, 230, 240, 250, 260, 270, 280, 290, 300,
];

// Columns represent STR 1 through STR 22 (index = STR - 1)
const ST_EXTENDED_WEIGHT_TABLE: Record<number, number[]> = {
  //        STR: 1   2   3   4   5 |  6   7   8   9  10  11  12  13  14  15 | 16  17  18  19  20  21  22
  100:        [ 14, 15, 16, 17, 18,  19, 20, 21, 22, 23, 24, 25, 26, 27, 28,  29, 30, 31, 32, 33, 34, 35],
  110:        [ 17, 18, 19, 21, 22,  23, 24, 25, 27, 28, 29, 30, 31, 33, 34,  35, 36, 38, 39, 40, 41, 42],
  120:        [ 20, 22, 23, 24, 26,  27, 29, 30, 32, 33, 35, 36, 37, 39, 40,  42, 43, 45, 46, 48, 49, 50],
  130:        [ 24, 25, 27, 29, 30,  32, 34, 35, 37, 39, 41, 42, 44, 46, 47,  49, 51, 52, 54, 56, 57, 59],
  140:        [ 27, 29, 31, 33, 35,  37, 39, 41, 43, 45, 47, 49, 51, 53, 55,  57, 59, 61, 63, 65, 67, 69],
  // ── Verbatim SpaceTime (1988) p. 21 Core Block (STR 6..15) + TimeLords p. 36 wings ──
  150:        [ 32, 34, 36, 38, 41,  43, 45, 47, 49, 52, 54, 56, 58, 61, 63,  65, 68, 70, 72, 74, 77, 79],
  160:        [ 36, 38, 41, 44, 46,  49, 51, 54, 56, 59, 61, 64, 67, 69, 72,  74, 77, 79, 82, 84, 87, 90],
  165:        [ 38, 41, 44, 46, 49,  52, 54, 57, 60, 63, 65, 68, 71, 74, 76,  79, 82, 85, 87, 90, 93, 96],
  170:        [ 40, 43, 46, 49, 52,  55, 58, 61, 64, 66, 69, 72, 75, 78, 81,  84, 87, 90, 93, 96, 99, 102],
  175:        [ 43, 46, 49, 52, 55,  58, 61, 64, 67, 70, 73, 77, 80, 83, 86,  89, 93, 96, 99, 103, 106, 110],
  180:        [ 46, 49, 52, 55, 59,  62, 65, 68, 71, 75, 78, 81, 84, 87, 91,  94, 97, 100, 103, 106, 109, 113],
  185:        [ 48, 51, 55, 58, 62,  65, 68, 72, 75, 79, 82, 86, 89, 92, 96,  98, 101, 103, 106, 109, 112, 115],
  190:        [ 51, 54, 58, 61, 65,  69, 72, 76, 79, 83, 87, 90, 94, 97, 101, 104, 107, 110, 113, 116, 119, 122],
  195:        [ 53, 57, 61, 65, 68,  72, 76, 80, 84, 87, 91, 95, 99, 103, 106, 109, 112, 115, 118, 121, 125, 128],
  200:        [ 56, 60, 64, 68, 72,  76, 80, 84, 88, 92, 96, 100, 104, 108, 112, 115, 119, 122, 125, 129, 132, 136],
  // ── TimeLords p. 36 Tall Extension (210..300 cm) ──
  210:        [ 62, 66, 71, 75, 79,  84, 88, 93, 97, 101, 106, 110, 115, 119, 123, 128, 132, 137, 141, 145, 150, 154],
  220:        [ 68, 73, 77, 82, 87,  92, 97, 102, 106, 111, 116, 121, 126, 131, 136, 140, 145, 150, 155, 160, 165, 169],
  230:        [ 74, 79, 85, 90, 95, 101, 106, 111, 116, 122, 127, 132, 138, 143, 148, 153, 159, 164, 169, 175, 180, 185],
  240:        [ 81, 86, 92, 98, 104, 109, 115, 121, 127, 132, 138, 144, 150, 156, 161, 167, 173, 179, 184, 190, 196, 202],
  250:        [ 88, 94, 100, 106, 113, 119, 125, 131, 138, 144, 150, 156, 163, 169, 175, 181, 188, 194, 200, 206, 213, 219],
  260:        [ 95, 101, 108, 115, 122, 128, 135, 142, 149, 155, 162, 169, 176, 183, 189, 196, 203, 210, 216, 223, 230, 237],
  270:        [102, 109, 117, 124, 131, 139, 146, 153, 160, 168, 175, 182, 189, 197, 204, 211, 219, 226, 233, 241, 248, 255],
  280:        [110, 118, 125, 133, 141, 149, 157, 165, 172, 180, 188, 196, 204, 212, 220, 227, 235, 243, 251, 259, 267, 274],
  290:        [118, 126, 135, 143, 151, 160, 168, 177, 185, 193, 202, 210, 219, 227, 235, 244, 252, 261, 269, 278, 286, 294],
  300:        [126, 135, 144, 153, 162, 171, 180, 189, 198, 207, 216, 225, 234, 243, 252, 261, 270, 279, 288, 297, 306, 315],
};

/** Look up weight (kg) for any heightCm (100–300cm+) and STR (1–22+) from exact combined table */
export function stLookupWeightForHeightStr(heightCm: number, strCol: number): number {
  const h = Math.max(50, Number(heightCm) || 175);
  const s = Math.max(1, Math.round(Number(strCol) || 10));

  const rowWeightForStr = (row: number[], strVal: number): number => {
    if (strVal <= 22) return row[Math.max(0, strVal - 1)];
    const step = Math.max(1, row[21] - row[20]);
    return Math.round(row[21] + (strVal - 22) * step);
  };

  if (ST_EXTENDED_WEIGHT_TABLE[h]) {
    return rowWeightForStr(ST_EXTENDED_WEIGHT_TABLE[h], s);
  }
  if (h < ST_EXTENDED_HEIGHTS[0]) {
    const base = rowWeightForStr(ST_EXTENDED_WEIGHT_TABLE[100], s);
    return Math.max(5, Math.round(base * Math.pow(h / 100, 2)));
  }
  if (h > ST_EXTENDED_HEIGHTS[ST_EXTENDED_HEIGHTS.length - 1]) {
    const base = rowWeightForStr(ST_EXTENDED_WEIGHT_TABLE[300], s);
    return Math.round(base * Math.pow(h / 300, 2));
  }
  // Linear interpolation between nearest bounding height rows
  let lowH = ST_EXTENDED_HEIGHTS[0];
  let highH = ST_EXTENDED_HEIGHTS[ST_EXTENDED_HEIGHTS.length - 1];
  for (let i = 0; i < ST_EXTENDED_HEIGHTS.length - 1; i++) {
    if (h >= ST_EXTENDED_HEIGHTS[i] && h <= ST_EXTENDED_HEIGHTS[i + 1]) {
      lowH = ST_EXTENDED_HEIGHTS[i];
      highH = ST_EXTENDED_HEIGHTS[i + 1];
      break;
    }
  }
  const t = highH === lowH ? 0 : (h - lowH) / (highH - lowH);
  const wLow = rowWeightForStr(ST_EXTENDED_WEIGHT_TABLE[lowH], s);
  const wHigh = rowWeightForStr(ST_EXTENDED_WEIGHT_TABLE[highH], s);
  return Math.round(wLow + t * (wHigh - wLow));
}

export function stHeightWeightFromTable(
  heightRoll: number,
  heightMod: number,
  strVal: number,
  weightMod: number,
  sex: STSex = 'unspecified',
  origin: STOrigin = 'earth'
): {
  sexHeightMod: number;
  originHeightMod: number;
  effectiveHeightRoll: number;
  heightCm: number;
  baseWeightKg: number;
  weightKg: number;
  clampedWeightMod: number;
} {
  const sexHeightMod = ST_SEX_INFO[sex]?.heightMod ?? 0;
  const originHeightMod = ST_ORIGIN_INFO[origin]?.heightMod ?? 0;
  const effectiveHeightRoll = Math.round((Number(heightRoll) || 5) + sexHeightMod + originHeightMod + (Number(heightMod) || 0));
  const effHeightIdx = Math.max(1, Math.min(10, effectiveHeightRoll)) - 1;
  const heightCm = ST_HEIGHT_BY_ROLL[effHeightIdx];

  const clampedWeightMod = Math.max(-2, Math.min(2, Math.round(Number(weightMod) || 0)));
  const baseStr = Math.max(1, Math.round(Number(strVal) || 10));
  const baseWeightKg = stLookupWeightForHeightStr(heightCm, baseStr);
  const weightKg = stLookupWeightForHeightStr(heightCm, Math.max(1, baseStr + clampedWeightMod));

  return {
    sexHeightMod,
    originHeightMod,
    effectiveHeightRoll,
    heightCm,
    baseWeightKg,
    weightKg,
    clampedWeightMod,
  };
}

/**
 * SpaceTime pp. 21-22: Body Points & Bruise Points = ceil(sqrt(massKg) * 3.3) (round UP).
 * Matches p. 22 table: 95–100 kg = 33 BP, 101–106 kg = 34 BP.
 */
export function stBodyPoints(massKg: number): number {
  return Math.max(1, Math.ceil(Math.sqrt(Math.max(1, massKg)) * 3.3));
}

/** SpaceTime p. 42 / TimeLords 2e p. 44: 10-Phase Action Sequence & Off-Phase Penalty */
export function stActionsForSpeed(
  physSpeed: number,
  isTimeLords = false
): { phases: number[]; offPhaseMod: number } {
  const s = Math.max(1, Math.round(physSpeed));
  if (isTimeLords) {
    if (s <= 2) return { phases: [5], offPhaseMod: -9 };
    if (s <= 4) return { phases: [3, 7], offPhaseMod: -8 };
    if (s <= 6) return { phases: [2, 5, 8], offPhaseMod: -7 };
    if (s <= 8) return { phases: [1, 3, 7, 9], offPhaseMod: -6 };
    if (s <= 10) return { phases: [1, 2, 5, 8, 10], offPhaseMod: -5 };
    if (s <= 12) return { phases: [1, 2, 4, 6, 8, 10], offPhaseMod: -4 };
    if (s <= 14) return { phases: [1, 2, 3, 5, 7, 8, 10], offPhaseMod: -3 };
    if (s <= 16) return { phases: [1, 2, 3, 4, 6, 7, 9, 10], offPhaseMod: -2 };
    if (s <= 18) return { phases: [1, 2, 3, 4, 5, 7, 8, 9, 10], offPhaseMod: -1 };
    return { phases: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], offPhaseMod: 0 };
  }
  if (s <= 2) return { phases: [5], offPhaseMod: -9 };
  if (s <= 4) return { phases: [3, 8], offPhaseMod: -8 };
  if (s <= 6) return { phases: [2, 5, 8], offPhaseMod: -7 };
  if (s <= 8) return { phases: [1, 4, 7, 9], offPhaseMod: -6 };
  if (s <= 10) return { phases: [1, 3, 5, 7, 10], offPhaseMod: -5 };
  if (s <= 12) return { phases: [1, 3, 5, 7, 9, 10], offPhaseMod: -4 };
  if (s <= 14) return { phases: [1, 2, 3, 5, 7, 9, 10], offPhaseMod: -3 };
  if (s <= 16) return { phases: [1, 3, 4, 5, 7, 8, 9, 10], offPhaseMod: -2 };
  if (s <= 18) return { phases: [1, 2, 3, 4, 5, 7, 8, 9, 10], offPhaseMod: -1 };
  return { phases: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], offPhaseMod: 0 };
}

/** SpaceTime pp. 96-98 Psionics Power Level */
export function stPowerLevel(pow: number): number {
  const p = Math.max(0, Math.round(pow));
  if (p < 10) return 0;
  if (p <= 20) return 1;
  if (p <= 35) return 2;
  if (p <= 55) return 3;
  return 4;
}

/**
 * SpaceTime p. 55 / TimeLords 2e p. 70 / 3G3 p. 67 Melee Weapon DV with Strength & Grip:
 * Every point of STR above/below 10 is a ±2 UMC modifier (±10% per STR pt).
 * Using a 1H/2H weapon two-handed adds +10 UMC (+50% = ×1.5 DV); 2H used 1H is -6 UMC (-30%).
 */
export function stMeleeWeaponWithStr(
  baseDv: number,
  strVal: number,
  hands: string,
  useTwoHanded?: boolean
): number {
  const strUmcMod = (Math.round(strVal) - 10) * 2;
  const h = (hands || '1H').toUpperCase();
  let gripUmcMod = 0;
  if ((h.includes('1/2') || h.includes('1H/2H')) && useTwoHanded) gripUmcMod = 10;
  else if (h === '2H' && useTwoHanded === false) gripUmcMod = -6;
  return Math.max(1, stApplyUmc(baseDv, strUmcMod + gripUmcMod));
}

export const WEAPON_SKILL_ALIASES: Record<string, string[]> = {
  pist: ['pistol', 'handgun', 'revolver', 'pist'],
  rifl: ['rifle', 'shotgun', 'carbine', 'musket', 'rifl'],
  shot: ['shotgun', 'rifle', 'shot', 'rifl'],
  autw: ['automatic weapon', 'automatic', 'auto', 'smg', 'submachine', 'assault rifle', 'autw'],
  hmg: ['heavy machine gun', 'machine gun', 'lmg', 'hmg'],
  lrkt: ['light rocket', 'rocket', 'rpg', 'atgm', 'lrkt'],
  hrkt: ['heavy rocket', 'hrkt'],
  glch: ['grenade launcher', 'launcher', 'glch', 'lchr'],
  lchr: ['launcher', 'grenade launcher', 'lchr', 'glch'],
  fthr: ['flamethrower', 'fthr'],
  aart: ['archaic artillery', 'artillery', 'cannon', 'aart'],
  mart: ['modern artillery', 'artillery', 'mart'],
  lmrt: ['light mortar', 'mortar', 'lmrt'],
  hmrt: ['heavy mortar', 'mortar', 'hmrt'],
  bow: ['bow', 'archery', 'longbow', 'shortbow', 'recurve', 'compound'],
  cbow: ['crossbow', 'cbow'],
  slng: ['sling', 'slng'],
  slst: ['slingshot', 'slst'],
  shrk: ['shuriken', 'throwing star', 'shrk'],
  thkn: ['throwing knife', 'thrown knife', 'thkn'],
  thax: ['throwing axe', 'thrown axe', 'tomahawk', 'thax'],
  dart: ['dart', 'throwing dart', 'dart'],
  bola: ['bola', 'bolas', 'bola'],
  tspr: ['thrown spear', 'javelin', 'tspr'],
  bmrg: ['boomerang', 'bmrg'],
  blgn: ['blowgun', 'blgn'],
  swrd: ['sword', 'swrd', 'swd', 'blade', 'katana', 'broadsword', 'longsword', 'saber', 'sabre'],
  swd: ['sword', 'swrd', 'swd', 'blade'],
  rapr: ['rapier', 'foil', 'epee', 'fencing', 'rapr', 'sword'],
  knfe: ['knife', 'dagger', 'dirk', 'bayonet', 'knfe', 'knif'],
  ax: ['axe', 'ax', 'hatchet', 'tomahawk', 'battleaxe', 'halberd'],
  axe: ['axe', 'ax', 'hatchet', 'tomahawk', 'battleaxe'],
  club: ['club', 'mace', 'baton', 'stick', 'tonfa', 'billy', 'bludgeon', 'club'],
  mace: ['mace', 'club', 'baton', 'hammer', 'war hammer', 'whmr', 'mace'],
  whmr: ['war hammer', 'warhammer', 'hammer', 'maul', 'mace', 'whmr'],
  plrm: ['polearm', 'pole arm', 'spear', 'halberd', 'pike', 'glaive', 'lance', 'naginata', 'plrm', 'pole'],
  pole: ['polearm', 'spear', 'halberd', 'staff', 'quarterstaff', 'plrm', 'pole'],
  staf: ['staff', 'quarterstaff', 'bo staff', 'staf'],
  whip: ['whip', 'bullwhip', 'lasso', 'whip'],
  flal: ['flail', 'nunchaku', 'chain', 'morningstar', 'flal'],
  shld: ['shield', 'buckler', 'shld'],
  imhw: ['improvised hand weapons', 'improvised', 'imhw'],
  brwl: ['brawling', 'brawl', 'brawling / hth', 'unarmed', 'hth', 'hand-to-hand', 'brwl'],
  boxg: ['boxing', 'boxer', 'punching', 'boxg'],
  mrts: ['martial arts', 'martial art', 'martial', 'karate', 'judo', 'kung fu', 'taekwondo', 'mrts'],
  wrts: ['wrestling', 'wrestle', 'grappling', 'grapple', 'jujitsu', 'sambo', 'wrts'],
  mele: ['melee', 'melee weapon', 'sword', 'knife', 'club', 'mace', 'axe', 'ax', 'polearm', 'plrm', 'brawling'],
};

const COMBAT_SKILL_ABBRS = new Set([
  'awpl', 'autw', 'pist', 'rifl', 'shot', 'hmg', 'lrkt', 'glch', 'fthr', 'hrkt',
  'aart', 'mart', 'lmrt', 'hmrt', 'lchr',
  'bow', 'cbow', 'slng', 'slst', 'shrk', 'thkn', 'thax', 'dart', 'bola', 'tspr',
  'bmrg', 'blgn', 'ssgw', 'msgw', 'lsgw',
  'ax', 'axe', 'plrm', 'pole', 'knfe', 'swrd', 'swd', 'shld', 'rapr', 'club',
  'mace', 'whmr', 'staf', 'whip', 'flal', 'imhw',
  'brwl', 'boxg', 'mrts', 'wrts',
]);

const COMBAT_SKILL_NAME_RE =
  /martial|brawl|wrestl|boxin|hth|unarm|pistol|rifle|shotgun|automatic weapon|smg|machine gun|rocket|grenade|launcher|flamethrower|artillery|mortar|laser|beam|plasma|energy weapon|gauss|railgun|bow|crossbow|sling|shuriken|throw|dart|bola|boomerang|blowgun|siege|knife|dagger|sword|blade|rapier|fenc|axe|hatchet|polearm|spear|staff|club|mace|hammer|whip|flail|shield|improvised hand|melee/i;

export function isSTCombatSkill(sk: STSkill): boolean {
  if (!sk || sk.isSpecific) return false;
  const abbr = (sk.abbr || /\[([^\]]+)\]/.exec(sk.name || '')?.[1] || '').trim().toLowerCase();
  if (abbr && COMBAT_SKILL_ABBRS.has(abbr)) return true;
  const clean = (sk.name || '')
    .replace(/\([^)]*\)/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .trim();
  return COMBAT_SKILL_NAME_RE.test(clean);
}

export function isSTUnarmedSkill(sk: STSkill): boolean {
  if (!sk || sk.isSpecific) return false;
  const abbr = (sk.abbr || /\[([^\]]+)\]/.exec(sk.name || '')?.[1] || '').trim().toLowerCase();
  if (abbr === 'brwl' || abbr === 'boxg' || abbr === 'mrts' || abbr === 'wrts') return true;
  const clean = (sk.name || '')
    .replace(/\([^)]*\)/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .trim();
  return /martial art|brawl|wrestl|boxing|unarm|hand-to-hand|\bhth\b/i.test(clean);
}

interface STRelationSkillDef {
  catalogId: string;
  name: string;
  abbr: string;
  tlAbbr?: string;
  attrs: STAttrKey[];
  tlAttrs?: STAttrKey[];
  diff: number;
  tlDiff?: number;
  closeGroup: STCloseGroup;
  st?: boolean;
  tl?: boolean;
  isLanguage?: boolean;
  isLinguistics?: boolean;
  requiresReading?: boolean;
}

/**
 * Canonical SpaceTime p. 32 / TimeLords p. 18 Skill Relations chart definitions.
 * Excludes Trade skills like Electrician [ELEC] (DEX/INT), Wounding [WOUN] (no Apt), and Matrix Operation (no Apt).
 */
const ST_RELATION_SKILLS: STRelationSkillDef[] = [
  // Firearms (combat_ranged)
  { catalogId: 'sk_awpl', name: 'Archaic Weapon Loading', abbr: 'AWPL', attrs: ['DEX'], diff: 0, closeGroup: 'firearms', st: true, tl: true },
  { catalogId: 'sk_autw', name: 'Automatic Weapon', abbr: 'AUTW', attrs: ['DEX'], diff: 0, tlDiff: -1, closeGroup: 'firearms', st: true, tl: true },
  { catalogId: 'sk_pist', name: 'Pistol', abbr: 'PIST', attrs: ['DEX'], diff: 0, closeGroup: 'firearms', st: true, tl: true },
  { catalogId: 'sk_rifl', name: 'Rifle', abbr: 'RIFL', attrs: ['DEX'], diff: 0, closeGroup: 'firearms', st: true, tl: true },
  { catalogId: 'sk_shot', name: 'Shotgun', abbr: 'SHOT', attrs: ['DEX'], diff: 0, closeGroup: 'firearms', st: true, tl: false },

  // Heavy Weapons (combat_ranged)
  { catalogId: 'sk_hmg', name: 'Heavy Machine Gun', abbr: 'HMG', attrs: ['DEX'], diff: 0, closeGroup: 'heavy_weapons', st: true, tl: true },
  { catalogId: 'sk_lrkt', name: 'Light Rocket', abbr: 'LRKT', attrs: ['DEX'], diff: 0, closeGroup: 'heavy_weapons', st: true, tl: true },
  { catalogId: 'sk_glch', name: 'Grenade Launcher', abbr: 'GLCH', attrs: ['DEX'], diff: 0, closeGroup: 'heavy_weapons', st: true, tl: true },
  { catalogId: 'sk_fthr', name: 'Flamethrower', abbr: 'FTHR', attrs: ['DEX'], diff: -4, tlDiff: -2, closeGroup: 'heavy_weapons', st: true, tl: true },
  { catalogId: 'sk_hrkt', name: 'Heavy Rocket', abbr: 'HRKT', attrs: ['INT'], diff: 4, tlDiff: 2, closeGroup: 'heavy_weapons', st: true, tl: true },
  { catalogId: 'sk_aart', name: 'Archaic Artillery', abbr: 'AART', attrs: ['INT'], diff: 0, closeGroup: 'heavy_weapons', st: false, tl: true },
  { catalogId: 'sk_mart', name: 'Modern Artillery', abbr: 'MART', attrs: ['INT'], diff: 6, tlDiff: 2, closeGroup: 'heavy_weapons', st: true, tl: true, requiresReading: true },
  { catalogId: 'sk_lmrt', name: 'Light Mortar', abbr: 'LMRT', attrs: ['INT'], diff: 0, closeGroup: 'heavy_weapons', st: true, tl: true },
  { catalogId: 'sk_hmrt', name: 'Heavy Mortar', abbr: 'HMRT', attrs: ['INT'], diff: 2, tlDiff: 1, closeGroup: 'heavy_weapons', st: true, tl: true },
  { catalogId: 'sk_ssgw', name: 'Small Siege Weapon', abbr: 'SSGW', attrs: ['INT'], diff: 0, closeGroup: 'heavy_weapons', st: false, tl: true },
  { catalogId: 'sk_msgw', name: 'Medium Siege Weapon', abbr: 'MSGW', attrs: ['INT'], diff: 1, closeGroup: 'heavy_weapons', st: false, tl: true },
  { catalogId: 'sk_lsgw', name: 'Large Siege Weapon', abbr: 'LSGW', attrs: ['INT'], diff: 2, closeGroup: 'heavy_weapons', st: false, tl: true },

  // Archery & Thrown (combat_ranged)
  { catalogId: 'sk_bow', name: 'Bow', abbr: 'BOW', attrs: ['DEX'], diff: 4, tlDiff: 1, closeGroup: 'archery_thrown', st: true, tl: true },
  { catalogId: 'sk_cbow', name: 'Crossbow', abbr: 'CBOW', attrs: ['DEX'], diff: 0, closeGroup: 'archery_thrown', st: true, tl: true },
  { catalogId: 'sk_slng', name: 'Sling', abbr: 'SLNG', attrs: ['DEX'], diff: 2, closeGroup: 'archery_thrown', st: false, tl: true },
  { catalogId: 'sk_slst', name: 'Slingshot', abbr: 'SLST', attrs: ['DEX'], diff: 0, closeGroup: 'archery_thrown', st: false, tl: true },
  { catalogId: 'sk_shrk', name: 'Shuriken', abbr: 'SHRK', attrs: ['DEX'], diff: 0, closeGroup: 'archery_thrown', st: false, tl: true },
  { catalogId: 'sk_thkn', name: 'Throwing Knife', abbr: 'THKN', attrs: ['DEX'], diff: 6, tlDiff: 2, closeGroup: 'archery_thrown', st: true, tl: true },
  { catalogId: 'sk_thax', name: 'Throwing Axe', abbr: 'THAX', attrs: ['DEX'], diff: 1, closeGroup: 'archery_thrown', st: false, tl: true },
  { catalogId: 'sk_dart', name: 'Dart', abbr: 'DART', attrs: ['DEX'], diff: 0, closeGroup: 'archery_thrown', st: false, tl: true },
  { catalogId: 'sk_bola', name: 'Bola', abbr: 'BOLA', attrs: ['DEX'], diff: 1, closeGroup: 'archery_thrown', st: false, tl: true },
  { catalogId: 'sk_tspr', name: 'Thrown Spear', abbr: 'TSPR', attrs: ['DEX'], diff: 0, closeGroup: 'archery_thrown', st: true, tl: true },
  { catalogId: 'sk_bmrg', name: 'Boomerang', abbr: 'BMRG', attrs: ['DEX'], diff: 2, closeGroup: 'archery_thrown', st: false, tl: true },
  { catalogId: 'sk_blgn', name: 'Blowgun', abbr: 'BLGN', attrs: ['DEX'], diff: 0, closeGroup: 'archery_thrown', st: false, tl: true },

  // Melee Blades (combat_hth)
  { catalogId: 'sk_knfe', name: 'Knife', abbr: 'KNFE', attrs: ['DEX'], tlAttrs: ['STR', 'DEX'], diff: 0, closeGroup: 'melee_blades', st: true, tl: true },
  { catalogId: 'sk_swrd', name: 'Sword', abbr: 'SWD', tlAbbr: 'SWRD', attrs: ['DEX'], tlAttrs: ['STR', 'DEX'], diff: 0, closeGroup: 'melee_blades', st: true, tl: true },
  { catalogId: 'sk_rapr', name: 'Rapier', abbr: 'RAPR', attrs: ['DEX'], diff: 0, closeGroup: 'melee_blades', st: true, tl: true },

  // Melee Blunt & Polearm (combat_hth)
  { catalogId: 'sk_ax', name: 'Axe', abbr: 'AX', attrs: ['STR', 'DEX'], diff: 0, closeGroup: 'melee_blunt', st: false, tl: true },
  { catalogId: 'sk_plrm', name: 'Polearm', abbr: 'PLRM', attrs: ['STR', 'DEX'], diff: 0, closeGroup: 'melee_blunt', st: false, tl: true },
  { catalogId: 'sk_shld', name: 'Shield', abbr: 'SHLD', attrs: ['DEX'], tlAttrs: ['STR', 'DEX'], diff: 0, closeGroup: 'melee_blunt', st: true, tl: true },
  { catalogId: 'sk_club', name: 'Club', abbr: 'CLUB', attrs: ['DEX'], tlAttrs: ['STR', 'DEX'], diff: 0, closeGroup: 'melee_blunt', st: true, tl: true },
  { catalogId: 'sk_whmr', name: 'War Hammer', abbr: 'WHMR', attrs: ['STR', 'DEX'], diff: 0, closeGroup: 'melee_blunt', st: false, tl: true },
  { catalogId: 'sk_staf', name: 'Staff', abbr: 'STAF', attrs: ['DEX'], tlAttrs: ['STR', 'DEX'], diff: 0, closeGroup: 'melee_blunt', st: true, tl: true },
  { catalogId: 'sk_whip', name: 'Whip', abbr: 'WHIP', attrs: ['DEX'], diff: 2, tlDiff: 1, closeGroup: 'melee_blunt', st: true, tl: true },
  { catalogId: 'sk_flal', name: 'Flail', abbr: 'FLAL', attrs: ['STR', 'DEX'], diff: 1, closeGroup: 'melee_blunt', st: false, tl: true },
  { catalogId: 'sk_imhw', name: 'Improvised Hand Weapons', abbr: 'IMHW', attrs: ['DEX'], tlAttrs: ['STR', 'DEX'], diff: 0, closeGroup: 'melee_blunt', st: true, tl: true },

  // Unarmed (combat_hth)
  { catalogId: 'sk_brwl', name: 'Brawling', abbr: 'BRWL', attrs: ['DEX'], tlAttrs: ['STR', 'DEX'], diff: 0, closeGroup: 'unarmed', st: true, tl: true },
  { catalogId: 'sk_boxg', name: 'Boxing', abbr: 'BOXG', attrs: ['DEX'], tlAttrs: ['STR', 'DEX'], diff: 2, tlDiff: 1, closeGroup: 'unarmed', st: true, tl: true },
  { catalogId: 'sk_mrts', name: 'Martial Arts', abbr: 'MRTS', attrs: ['DEX'], tlAttrs: ['STR', 'DEX'], diff: 6, tlDiff: 2, closeGroup: 'unarmed', st: true, tl: true },
  { catalogId: 'sk_wrts', name: 'Wrestling', abbr: 'WRTS', attrs: ['DEX'], tlAttrs: ['STR', 'DEX'], diff: 0, closeGroup: 'unarmed', st: true, tl: true },

  // Athletics (combat_hth)
  { catalogId: 'sk_runn', name: 'Running', abbr: 'RUNN', attrs: ['STA'], tlAttrs: ['STR', 'STA'], diff: 0, closeGroup: 'athletics', st: true, tl: true },
  { catalogId: 'sk_swim', name: 'Swimming', abbr: 'SWIM', attrs: ['STA'], tlAttrs: ['STR', 'STA'], diff: 0, closeGroup: 'athletics', st: true, tl: true },
  { catalogId: 'sk_clmb', name: 'Climbing', abbr: 'CLMB', attrs: ['DEX', 'STR'], diff: 0, closeGroup: 'athletics', st: true, tl: true },
  { catalogId: 'sk_ctfl', name: 'Catfall', abbr: 'CTFL', attrs: ['STR', 'DEX'], diff: 0, closeGroup: 'athletics', st: true, tl: true },

  // Ground Vehicles (vehicles)
  { catalogId: 'sk_powa', name: 'Power Armor', abbr: 'POWA', attrs: ['DEX'], diff: 0, closeGroup: 'ground_vehicles', st: true, tl: false },
  { catalogId: 'sk_auto', name: 'Auto Driving', abbr: 'AUTO', attrs: ['DEX'], diff: 0, closeGroup: 'ground_vehicles', st: true, tl: true },
  { catalogId: 'sk_cycl', name: 'Motorcycle Driving', abbr: 'CYCL', attrs: ['DEX'], diff: 2, tlDiff: 1, closeGroup: 'ground_vehicles', st: true, tl: true },
  { catalogId: 'sk_lgtr', name: 'Large Truck', abbr: 'LGTR', attrs: ['DEX'], diff: 0, closeGroup: 'ground_vehicles', st: true, tl: true },
  { catalogId: 'sk_trtr', name: 'Tractor-Trailer', abbr: 'TRTR', attrs: ['DEX'], diff: 1, closeGroup: 'ground_vehicles', st: false, tl: true },
  { catalogId: 'sk_atv', name: 'All Terrain Vehicle', abbr: 'ATV', attrs: ['DEX'], diff: 0, closeGroup: 'ground_vehicles', st: true, tl: true },
  { catalogId: 'sk_trkv', name: 'Tracked Vehicle', abbr: 'TRKV', attrs: ['DEX'], diff: 0, closeGroup: 'ground_vehicles', st: true, tl: true },
  { catalogId: 'sk_rail', name: 'Rail Vehicle', abbr: 'RAIL', attrs: ['INT'], diff: 0, closeGroup: 'ground_vehicles', st: false, tl: true },
  { catalogId: 'sk_hvcr', name: 'Hovercraft', abbr: 'HVCR', attrs: ['DEX'], diff: 0, closeGroup: 'ground_vehicles', st: true, tl: true },
  { catalogId: 'sk_snmb', name: 'Snowmobile', abbr: 'SNMB', attrs: ['DEX'], diff: 0, closeGroup: 'ground_vehicles', st: false, tl: true },

  // Air Vehicles (vehicles)
  { catalogId: 'sk_ulta', name: 'Ultralight', abbr: 'ULTA', attrs: ['DEX'], diff: 0, closeGroup: 'air_vehicles', st: true, tl: true },
  { catalogId: 'sk_lgta', name: 'Light Aircraft', abbr: 'LGTA', attrs: ['DEX'], diff: 2, tlDiff: 0, closeGroup: 'air_vehicles', st: true, tl: true, requiresReading: true },
  { catalogId: 'sk_meda', name: 'Medium Aircraft', abbr: 'MEDA', attrs: ['DEX'], diff: 4, tlDiff: 2, closeGroup: 'air_vehicles', st: true, tl: true, requiresReading: true },
  { catalogId: 'sk_lara', name: 'Large Aircraft', abbr: 'LARA', attrs: ['DEX'], diff: 6, tlDiff: 2, closeGroup: 'air_vehicles', st: true, tl: true, requiresReading: true },
  { catalogId: 'sk_glid', name: 'Glider', abbr: 'GLID', attrs: ['DEX'], diff: 2, tlDiff: 1, closeGroup: 'air_vehicles', st: true, tl: true },
  { catalogId: 'sk_lhel', name: 'Light Helicopter', abbr: 'LHEL', attrs: ['DEX'], diff: 4, tlDiff: 2, closeGroup: 'air_vehicles', st: true, tl: true, requiresReading: true },
  { catalogId: 'sk_hhel', name: 'Heavy Helicopter', abbr: 'HHEL', attrs: ['DEX'], diff: 8, tlDiff: 3, closeGroup: 'air_vehicles', st: true, tl: true, requiresReading: true },
  { catalogId: 'sk_ball', name: 'Balloon', abbr: 'BALL', attrs: ['INT'], diff: 0, closeGroup: 'air_vehicles', st: true, tl: true },
  { catalogId: 'sk_blmp', name: 'Dirigible/Blimp', abbr: 'BLMP', attrs: ['INT'], diff: 4, tlDiff: 2, closeGroup: 'air_vehicles', st: true, tl: true },

  // Water Vehicles (vehicles)
  { catalogId: 'sk_smsb', name: 'Small Sailboat', abbr: 'SMSB', attrs: ['DEX'], diff: 0, closeGroup: 'water_vehicles', st: false, tl: true },
  { catalogId: 'sk_mdsb', name: 'Medium Sailboat', abbr: 'MDSB', attrs: ['DEX', 'INT'], diff: 1, closeGroup: 'water_vehicles', st: false, tl: true },
  { catalogId: 'sk_slsp', name: 'Sail Ship', abbr: 'SLSP', attrs: ['DEX', 'INT'], diff: 8, tlDiff: 2, closeGroup: 'water_vehicles', st: true, tl: true },
  { catalogId: 'sk_pwbt', name: 'Powerboat', abbr: 'PWBT', attrs: ['DEX'], diff: 0, closeGroup: 'water_vehicles', st: true, tl: true },
  { catalogId: 'sk_mtyt', name: 'Motor Yacht', abbr: 'MTYT', attrs: ['DEX', 'INT'], diff: 2, tlDiff: 1, closeGroup: 'water_vehicles', st: true, tl: true },
  { catalogId: 'sk_ship', name: 'Ship', abbr: 'SHIP', attrs: ['INT'], diff: 2, closeGroup: 'water_vehicles', st: false, tl: true, requiresReading: true },
  { catalogId: 'sk_mnsb', name: 'Mini Sub', abbr: 'MNSB', attrs: ['DEX'], diff: 0, closeGroup: 'water_vehicles', st: true, tl: true },
  { catalogId: 'sk_subm', name: 'Submarine', abbr: 'SUBM', attrs: ['INT'], diff: 2, closeGroup: 'water_vehicles', st: false, tl: true, requiresReading: true },
  { catalogId: 'sk_smpb', name: 'Small Man Powered Boat', abbr: 'SMPB', attrs: ['DEX'], tlAttrs: ['STR', 'DEX'], diff: 0, closeGroup: 'water_vehicles', st: true, tl: true },
  { catalogId: 'sk_lmpb', name: 'Large Man Powered Boat', abbr: 'LMPB', attrs: ['INT'], diff: 1, closeGroup: 'water_vehicles', st: false, tl: true },

  // Space Vehicles (vehicles)
  { catalogId: 'sk_shtl', name: 'Shuttle', abbr: 'SHTL', attrs: ['DEX'], diff: 6, closeGroup: 'space_vehicles', st: true, tl: false, requiresReading: true },
  { catalogId: 'sk_jump', name: 'Jump Pack', abbr: 'JUMP', attrs: ['DEX'], diff: 2, closeGroup: 'space_vehicles', st: true, tl: false },
  { catalogId: 'sk_zero', name: 'Zero-G', abbr: 'ZERO', attrs: ['DEX'], diff: 0, closeGroup: 'space_vehicles', st: true, tl: false },
  { catalogId: 'sk_hgee', name: 'High-G', abbr: 'HGEE', attrs: ['DEX'], diff: 0, closeGroup: 'space_vehicles', st: true, tl: false },
  { catalogId: 'sk_vacc', name: 'Vacc Suit', abbr: 'VACC', attrs: ['INT', 'DEX'], diff: 0, closeGroup: 'space_vehicles', st: true, tl: false },

  // Repair (mechanics_repair in technical) — ST pp. 32, 36
  { catalogId: 'sk_rmch', name: 'Mechanical Repair', abbr: 'RMCH', attrs: ['INT'], diff: 4, tlDiff: 1, closeGroup: 'mechanics_repair', st: true, tl: true, requiresReading: true },
  { catalogId: 'sk_relc', name: 'Electrical Repair', abbr: 'RELC', attrs: ['INT'], diff: 4, tlDiff: 1, closeGroup: 'mechanics_repair', st: true, tl: true, requiresReading: true },
  { catalogId: 'sk_relt', name: 'Electronic Repair', abbr: 'RELT', attrs: ['INT'], diff: 4, tlDiff: 2, closeGroup: 'mechanics_repair', st: true, tl: true, requiresReading: true },
  { catalogId: 'sk_ratm', name: 'Atomic Repair', abbr: 'RATM', attrs: ['INT'], diff: 4, closeGroup: 'mechanics_repair', st: true, tl: false, requiresReading: true },
  { catalogId: 'sk_rhyd', name: 'Hydraulic Repair', abbr: 'RHYD', attrs: ['INT'], diff: 1, closeGroup: 'mechanics_repair', st: false, tl: true, requiresReading: true },
  { catalogId: 'sk_mchs', name: 'Machinist', abbr: 'MCHS', attrs: ['DEX', 'INT'], diff: 0, closeGroup: 'mechanics_repair', st: true, tl: true, requiresReading: true },

  // Engineering (technical) — ST p. 32: [AERO, CHEM, CIVL, COMP, ELEC (INT), MATS, MECH, NUKE]
  // Note: Electrician [ELEC] (DEX/INT) is a Trade and MUST NOT be matched here!
  { catalogId: 'sk_aero', name: 'Aerospace Engineering', abbr: 'AERO', attrs: ['INT'], diff: 0, closeGroup: 'engineering', st: true, tl: true, requiresReading: true },
  { catalogId: 'sk_agri', name: 'Agriculture Engineering', abbr: 'AGRI', attrs: ['INT'], diff: 0, closeGroup: 'engineering', st: false, tl: true, requiresReading: true },
  { catalogId: 'sk_chem', name: 'Chemical Engineering', abbr: 'CHEM', attrs: ['INT'], diff: 0, closeGroup: 'engineering', st: true, tl: true, requiresReading: true },
  { catalogId: 'sk_civl', name: 'Civil Engineering', abbr: 'CIVL', attrs: ['INT'], diff: 0, closeGroup: 'engineering', st: true, tl: true, requiresReading: true },
  { catalogId: 'sk_comp', name: 'Computer Engineering', abbr: 'COMP', attrs: ['INT'], diff: 0, closeGroup: 'engineering', st: true, tl: true, requiresReading: true },
  { catalogId: 'sk_elec_eng', name: 'Electrical Engineering', abbr: 'ELEC', attrs: ['INT'], diff: 0, closeGroup: 'engineering', st: true, tl: true, requiresReading: true },
  { catalogId: 'sk_mats', name: 'Material Science', abbr: 'MATS', attrs: ['INT'], diff: 0, closeGroup: 'engineering', st: true, tl: true, requiresReading: true },
  { catalogId: 'sk_mech', name: 'Mechanical Engineering', abbr: 'MECH', attrs: ['INT'], diff: 0, closeGroup: 'engineering', st: true, tl: true, requiresReading: true },
  { catalogId: 'sk_mine', name: 'Mining Engineering', abbr: 'MINE', attrs: ['INT'], diff: 0, closeGroup: 'engineering', st: false, tl: true, requiresReading: true },
  { catalogId: 'sk_nuke', name: 'Nuclear Engineering', abbr: 'NUKE', attrs: ['INT'], diff: 0, closeGroup: 'engineering', st: true, tl: true, requiresReading: true },
  { catalogId: 'sk_ocen', name: 'Oceanics Engineering', abbr: 'OCEN', attrs: ['INT'], diff: 0, closeGroup: 'engineering', st: false, tl: true, requiresReading: true },

  // Computers / Electronics (technical)
  { catalogId: 'sk_cosc', name: 'Computer Science', abbr: 'COSC', attrs: ['INT'], diff: 0, closeGroup: 'electronics_comp', st: true, tl: true, requiresReading: true },

  // Medical (academic_med)
  { catalogId: 'sk_fsad', name: 'First Aid', abbr: 'FSAD', attrs: ['INT'], diff: 0, closeGroup: 'medical', st: true, tl: true },
  { catalogId: 'sk_mdic', name: 'Medicine', abbr: 'MDIC', attrs: ['INT'], diff: 10, tlDiff: 2, closeGroup: 'medical', st: true, tl: true, requiresReading: true },
  { catalogId: 'sk_vetr', name: 'Veterinary Medicine', abbr: 'VETR', attrs: ['INT'], diff: 2, closeGroup: 'medical', st: false, tl: true, requiresReading: true },
  { catalogId: 'sk_frsc', name: 'Forensics', abbr: 'FRSC', attrs: ['INT', 'PER'], diff: 0, closeGroup: 'medical', st: false, tl: true, requiresReading: true },

  // Sciences & Law (academic_med)
  { catalogId: 'sk_biol', name: 'Biology', abbr: 'BIOL', attrs: ['INT'], diff: 0, closeGroup: 'sciences', st: true, tl: true, requiresReading: true },
  { catalogId: 'sk_econ', name: 'Economics', abbr: 'ECON', attrs: ['INT'], diff: 0, closeGroup: 'sciences', st: true, tl: true, requiresReading: true },
  { catalogId: 'sk_geol', name: 'Geology', abbr: 'GEOL', attrs: ['INT'], diff: 0, closeGroup: 'sciences', st: false, tl: true, requiresReading: true },
  { catalogId: 'sk_hist', name: 'History', abbr: 'HIST', attrs: ['INT'], diff: 0, closeGroup: 'sciences', st: true, tl: true, requiresReading: true },
  { catalogId: 'sk_phil', name: 'Philosophy', abbr: 'PHIL', attrs: ['INT'], diff: 0, closeGroup: 'sciences', st: false, tl: true, requiresReading: true },
  { catalogId: 'sk_phys', name: 'Physics', abbr: 'PHYS', attrs: ['INT'], diff: 0, closeGroup: 'sciences', st: true, tl: true, requiresReading: true },
  { catalogId: 'sk_psyc', name: 'Psychology', abbr: 'PSYC', attrs: ['INT'], diff: 0, closeGroup: 'sciences', st: false, tl: true, requiresReading: true },
  { catalogId: 'sk_relg', name: 'Religion', abbr: 'RELG', attrs: ['INT'], diff: 0, closeGroup: 'sciences', st: false, tl: true, requiresReading: true },
  { catalogId: 'sk_socl', name: 'Sociology', abbr: 'SOCL', attrs: ['INT'], diff: 0, closeGroup: 'sciences', st: false, tl: true, requiresReading: true },
  { catalogId: 'sk_mlsc', name: 'Military Science', abbr: 'MLSC', attrs: ['INT'], diff: 4, tlDiff: 2, closeGroup: 'sciences', st: true, tl: true, requiresReading: true },
  { catalogId: 'sk_busl', name: 'Business Law', abbr: 'BUSL', attrs: ['INT'], diff: 0, closeGroup: 'sciences', st: false, tl: true, requiresReading: true },
  { catalogId: 'sk_cril', name: 'Criminal Law', abbr: 'CRIL', attrs: ['INT'], diff: 0, closeGroup: 'sciences', st: true, tl: true, requiresReading: true },
  { catalogId: 'sk_intl', name: 'International Law', abbr: 'INTL', attrs: ['INT'], diff: 0, closeGroup: 'sciences', st: true, tl: true, requiresReading: true },

  // Languages & Linguistics (one-way LING -> languages only!)
  { catalogId: 'sk_ling', name: 'Linguistics', abbr: 'LING', attrs: ['INT'], diff: 4, closeGroup: 'languages', st: true, tl: true, isLinguistics: true, requiresReading: true },
  { catalogId: 'sk_angl', name: 'Anglic / English', abbr: 'ANGL', tlAbbr: 'ENGL', attrs: ['INT'], diff: 0, closeGroup: 'languages', st: true, tl: true, isLanguage: true },
  { catalogId: 'sk_uman', name: 'Uman', abbr: 'UMAN', attrs: ['INT'], diff: 0, closeGroup: 'languages', st: true, tl: false, isLanguage: true },
  { catalogId: 'sk_spac', name: 'Space', abbr: 'SPAC', attrs: ['INT'], diff: -5, closeGroup: 'languages', st: true, tl: false, isLanguage: true },
  { catalogId: 'sk_strt', name: 'Street', abbr: 'STRT', attrs: ['INT'], diff: -5, closeGroup: 'languages', st: true, tl: false, isLanguage: true },

  // Outdoors & Survival (field_covert)
  { catalogId: 'sk_arkn', name: 'Area Knowledge', abbr: 'ARKN', attrs: ['INT'], diff: 0, closeGroup: 'outdoors_survival', st: true, tl: true },
  { catalogId: 'sk_bsrd', name: 'Beast Riding', abbr: 'BSRD', attrs: ['DEX'], diff: 0, closeGroup: 'outdoors_survival', st: true, tl: true },
  { catalogId: 'sk_dgsd', name: 'Dog Sled', abbr: 'DGSD', attrs: ['DEX'], diff: 0, closeGroup: 'outdoors_survival', st: false, tl: true },
  { catalogId: 'sk_tmhd', name: 'Team Handling', abbr: 'TMHD', attrs: ['DEX'], diff: 1, closeGroup: 'outdoors_survival', st: false, tl: true },
  { catalogId: 'sk_fish', name: 'Fishing', abbr: 'FISH', attrs: ['INT', 'PER'], diff: 0, closeGroup: 'outdoors_survival', st: false, tl: true },
  { catalogId: 'sk_hunt', name: 'Hunting', abbr: 'HUNT', attrs: ['INT', 'PER'], diff: 0, closeGroup: 'outdoors_survival', st: false, tl: true },
  { catalogId: 'sk_nvgr', name: 'Navigation', abbr: 'NVGR', attrs: ['INT'], diff: 0, closeGroup: 'outdoors_survival', st: false, tl: true, requiresReading: true },
  { catalogId: 'sk_trak', name: 'Tracking', abbr: 'TRAK', attrs: ['INT', 'PER'], diff: 2, closeGroup: 'outdoors_survival', st: false, tl: true },
  { catalogId: 'sk_trap', name: 'Trapping', abbr: 'TRAP', attrs: ['INT', 'PER'], diff: 0, closeGroup: 'outdoors_survival', st: false, tl: true },
  { catalogId: 'sk_sura', name: 'Survival — Arctic/Cold', abbr: 'SURA', tlAbbr: 'SURC', attrs: ['INT', 'PER'], diff: 0, closeGroup: 'outdoors_survival', st: true, tl: true },
  { catalogId: 'sk_surt', name: 'Survival — Temperate/Warm', abbr: 'SURT', tlAbbr: 'SURW', attrs: ['INT', 'PER'], diff: 0, closeGroup: 'outdoors_survival', st: true, tl: true },
  { catalogId: 'sk_sure', name: 'Survival — Equatorial/Desert', abbr: 'SURE', tlAbbr: 'SURD', attrs: ['INT', 'PER'], diff: 0, closeGroup: 'outdoors_survival', st: true, tl: true },
  { catalogId: 'sk_suru', name: 'Survival — Urban', abbr: 'SURU', attrs: ['INT', 'PER'], diff: 0, closeGroup: 'outdoors_survival', st: true, tl: true },
  { catalogId: 'sk_camp', name: 'Camping', abbr: 'CAMP', attrs: ['INT'], diff: 0, closeGroup: 'outdoors_survival', st: false, tl: true },

  // Stealth & Criminal (field_covert)
  { catalogId: 'sk_demo', name: 'Demolitions', abbr: 'DEMO', attrs: ['INT'], diff: 0, closeGroup: 'stealth_criminal', st: true, tl: true, requiresReading: true },
  { catalogId: 'sk_arcy', name: 'Anarchy', abbr: 'ARCY', attrs: ['INT'], diff: 10, tlDiff: 3, closeGroup: 'stealth_criminal', st: true, tl: true, requiresReading: true },
  { catalogId: 'sk_dsgs', name: 'Disguise', abbr: 'DSGS', attrs: ['INT'], diff: 0, closeGroup: 'stealth_criminal', st: true, tl: true },
  { catalogId: 'sk_tort', name: 'Torture', abbr: 'TORT', attrs: ['INT', 'PER'], diff: 0, closeGroup: 'stealth_criminal', st: true, tl: true },
  { catalogId: 'sk_forg', name: 'Forgery', abbr: 'FORG', attrs: ['DEX', 'INT'], diff: 0, closeGroup: 'stealth_criminal', st: true, tl: true, requiresReading: true },
  { catalogId: 'sk_sear', name: 'Searching', abbr: 'SEAR', attrs: ['INT', 'PER'], diff: 0, closeGroup: 'stealth_criminal', st: true, tl: true },
  { catalogId: 'sk_detc', name: 'Detective Work', abbr: 'DETC', attrs: ['INT'], diff: 0, closeGroup: 'stealth_criminal', st: true, tl: true },
  { catalogId: 'sk_lksm', name: 'Locksmithing', abbr: 'LKSM', attrs: ['DEX', 'INT'], diff: 0, closeGroup: 'stealth_criminal', st: true, tl: true },
  { catalogId: 'sk_hidg', name: 'Hiding', abbr: 'HIDG', attrs: ['INT', 'PER'], diff: 0, closeGroup: 'stealth_criminal', st: true, tl: false },
  { catalogId: 'sk_scsm', name: 'Security Systems', abbr: 'SCSM', attrs: ['INT', 'PER', 'DEX'], diff: 4, tlDiff: 2, closeGroup: 'stealth_criminal', st: true, tl: true, requiresReading: true },
  { catalogId: 'sk_pcpk', name: 'Pickpocketing', abbr: 'PCPK', attrs: ['DEX'], diff: 4, tlDiff: 2, closeGroup: 'stealth_criminal', st: true, tl: true },
  { catalogId: 'sk_stlh', name: 'Stealth', abbr: 'STLH', attrs: ['INT', 'DEX'], diff: 0, closeGroup: 'stealth_criminal', st: true, tl: true },

  // Social & Persuasion (social_arts)
  { catalogId: 'sk_gamb', name: 'Gambling', abbr: 'GAMB', attrs: ['INT', 'PER'], diff: 0, closeGroup: 'social_persuasion', st: true, tl: true },
  { catalogId: 'sk_drkn', name: 'Drinking', abbr: 'DRKN', attrs: ['CON'], diff: 0, closeGroup: 'social_persuasion', st: true, tl: true },
  { catalogId: 'sk_cman', name: 'Con Man', abbr: 'CMAN', attrs: ['INT', 'BRV', 'APP'], diff: 0, closeGroup: 'social_persuasion', st: true, tl: true },
  { catalogId: 'sk_brib', name: 'Bribery', abbr: 'BRIB', attrs: ['INT', 'BRV'], diff: 0, closeGroup: 'social_persuasion', st: true, tl: true },
  { catalogId: 'sk_pryg', name: 'Prying', abbr: 'PRYG', attrs: ['INT', 'PER', 'APP'], diff: 0, closeGroup: 'social_persuasion', st: true, tl: true },
  { catalogId: 'sk_decp', name: 'Deception', abbr: 'DECP', attrs: ['INT', 'PER'], diff: 0, closeGroup: 'social_persuasion', st: true, tl: false },

  // Arts & Performance (social_arts)
  { catalogId: 'sk_art', name: 'Art', abbr: 'ART', attrs: ['PER'], diff: 0, closeGroup: 'arts_performance', st: false, tl: true },
  { catalogId: 'sk_msic', name: 'Music', abbr: 'MSIC', attrs: ['INT'], tlAttrs: ['INT', 'PER', 'DEX'], diff: 0, closeGroup: 'arts_performance', st: true, tl: true },
  { catalogId: 'sk_actg', name: 'Acting', abbr: 'ACTG', attrs: ['INT', 'PER', 'APP'], diff: 0, closeGroup: 'arts_performance', st: true, tl: true },
  { catalogId: 'sk_writ', name: 'Writing', abbr: 'WRIT', attrs: ['INT'], diff: 0, closeGroup: 'arts_performance', st: false, tl: true, requiresReading: true },
];

export function isSpokenLanguageSkill(skillName: string, abbr?: string, isFreeNative?: boolean): boolean {
  if (isFreeNative) return true;
  const ab = (abbr || /\[([^\]]+)\]/.exec(skillName || '')?.[1] || '').trim().toUpperCase();
  if (ab === 'LING') return false;
  if (ab === 'ANGL' || ab === 'ENGL' || ab === 'UMAN' || ab === 'SPAC' || ab === 'STRT') return true;
  const clean = (skillName || '').replace(/\[[^\]]*\]/g, '').replace(/\([^)]*\)/g, '').trim().toLowerCase();
  if (!clean || clean.includes('linguistics')) return false;
  return /^(english|anglic|uman|space|street|mandarin|spanish|japanese|korean|russian|french|german|arabic|italian|portuguese|cantonese|hindi|latin|greek|other languages?)\b|\blanguage\b/.test(clean);
}

export function isLinguisticsSkill(skillName: string, abbr?: string): boolean {
  const ab = (abbr || /\[([^\]]+)\]/.exec(skillName || '')?.[1] || '').trim().toUpperCase();
  if (ab === 'LING') return true;
  const clean = (skillName || '').replace(/\[[^\]]*\]/g, '').replace(/\([^)]*\)/g, '').trim().toLowerCase();
  return clean === 'linguistics' || clean.startsWith('linguistics ');
}

export function isElectricianTradeSkill(skillName: string, abbr?: string, attrs?: STAttrKey[]): boolean {
  const clean = (skillName || '').replace(/\[[^\]]*\]/g, '').replace(/\([^)]*\)/g, '').trim().toLowerCase();
  if (clean.includes('electrician')) return true;
  if (clean.includes('electrical engineering') || clean.includes('electrical repair')) return false;
  const ab = (abbr || /\[([^\]]+)\]/.exec(skillName || '')?.[1] || '').trim().toUpperCase();
  if (ab === 'ELEC' && attrs && attrs.includes('DEX')) return true;
  return false;
}

export function findSkillRelationSpec(
  skillName: string,
  abbr?: string,
  attrs?: STAttrKey[],
  isFreeNative?: boolean
): STRelationSkillDef | undefined {
  // Never match Electrician [ELEC] (DEX/INT) into Engineering!
  if (isElectricianTradeSkill(skillName, abbr, attrs)) return undefined;
  const clean = (skillName || '').replace(/\[[^\]]*\]/g, '').replace(/\([^)]*\)/g, '').trim().toLowerCase();
  const ab = (abbr || /\[([^\]]+)\]/.exec(skillName || '')?.[1] || '').trim().toUpperCase();

  // 1. Exact cleaned name match (highest priority — avoids duplicate abbr collisions like ELEC)
  if (clean) {
    const exactName = ST_RELATION_SKILLS.find((s) => s.name.toLowerCase() === clean);
    if (exactName) return exactName;
    if (clean === 'english' || clean === 'anglic') {
      return ST_RELATION_SKILLS.find((s) => s.catalogId === 'sk_angl');
    }
    if (clean === 'electrical' && (!attrs || !attrs.includes('DEX'))) {
      return ST_RELATION_SKILLS.find((s) => s.catalogId === 'sk_elec_eng');
    }
  }

  // 2. Spoken language fallback
  if (isSpokenLanguageSkill(skillName, abbr, isFreeNative)) {
    return ST_RELATION_SKILLS.find((s) => s.catalogId === 'sk_angl');
  }

  // 3. Disambiguated abbreviation match
  if (ab) {
    if (ab === 'SWRD' || ab === 'SWD') {
      return ST_RELATION_SKILLS.find((s) => s.catalogId === 'sk_swrd');
    }
    if (ab === 'ELEC') {
      if (attrs && attrs.includes('DEX')) return undefined;
      return ST_RELATION_SKILLS.find((s) => s.catalogId === 'sk_elec_eng');
    }
    const byAbbr = ST_RELATION_SKILLS.find((s) => s.abbr === ab || s.tlAbbr === ab);
    if (byAbbr) return byAbbr;
  }

  // 4. Careful substring match on name (min 4 chars)
  if (clean.length >= 4) {
    return ST_RELATION_SKILLS.find((s) => {
      const sn = s.name.toLowerCase();
      return clean === sn.replace(/-/g, ' ') || (sn.length >= 4 && clean.includes(sn));
    });
  }
  return undefined;
}

export function findMatchingWeaponSkill(
  weaponSkillLabel: string,
  weaponName: string,
  skills: STSkill[],
  staminaLoss: number,
  globalSkillUmcImp: number,
  healthyAttrs: Record<STAttrKey, number>,
  effectiveAttrs: Record<STAttrKey, number>,
  defaultAttr: STAttrKey = 'DEX',
  derivedSkills?: STDerivedUnboughtSkill[]
): {
  skillName: string;
  specificBonus: number;
  specificName?: string;
  healthyLevel: number;
  effectiveSkill: number;
  matched: boolean;
  derivedBasis?: 'closely_related' | 'related';
} {
  const rawQuery = (weaponSkillLabel || '').trim();
  const cleanQuery = rawQuery
    .replace(/\([^)]*\)/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .trim()
    .toLowerCase();
  const bracketInQuery = /\[([^\]]+)\]/.exec(rawQuery)?.[1]?.trim().toLowerCase() || '';
  const queryTokens = new Set<string>(
    [cleanQuery, bracketInQuery].filter((s) => s.length > 0)
  );
  for (const key of Array.from(queryTokens)) {
    const aliases = WEAPON_SKILL_ALIASES[key];
    if (aliases) aliases.forEach((a) => queryTokens.add(a));
  }
  // If weaponSkillLabel was blank, infer hints from weaponName
  if (queryTokens.size === 0 && weaponName) {
    const lowName = weaponName.toLowerCase();
    for (const [abbr, aliases] of Object.entries(WEAPON_SKILL_ALIASES)) {
      if (aliases.some((a) => a.length >= 3 && lowName.includes(a))) {
        queryTokens.add(abbr);
        aliases.forEach((a) => queryTokens.add(a));
      }
    }
  }

  let best: STSkill | null = null;
  let bestScore = 0;

  for (const sk of skills || []) {
    if (sk.isSpecific) continue;
    const skAbbr = (sk.abbr || /\[([^\]]+)\]/.exec(sk.name || '')?.[1] || '').trim().toLowerCase();
    const skClean = (sk.name || '')
      .replace(/\([^)]*\)/g, '')
      .replace(/\[[^\]]*\]/g, '')
      .trim()
      .toLowerCase();
    let score = 0;
    if (skAbbr && queryTokens.has(skAbbr)) score = 100;
    else if (skClean && queryTokens.has(skClean)) score = 95;
    else {
      for (const tok of queryTokens) {
        if (tok.length >= 3 && (skClean.includes(tok) || (skClean.length >= 3 && tok.includes(skClean)))) {
          score = Math.max(score, 75);
        }
      }
    }
    if (score > bestScore || (score > 0 && score === bestScore && (!best || sk.level > best.level))) {
      bestScore = score;
      best = sk;
    }
  }

  const applyLiveSkillMods = (lvl: number): number => {
    const afterSta = Math.max(0, lvl - Math.max(0, staminaLoss));
    return stApplyImpairmentUmc(afterSta, globalSkillUmcImp);
  };

  if (best) {
    // Also check if character has a matching Specific skill (e.g. "Sword [SWRD]: Longsword" matching "Katana / Longsword")
    let specBonus = 0;
    let specLabel: string | undefined;
    if (weaponName) {
      const lowW = weaponName
        .replace(/\([^)]*\)/g, ' ')
        .replace(/\[[^\]]*\]/g, ' ')
        .toLowerCase()
        .trim();
      const weaponTokens = lowW
        .split(/[/,;()\-–—\s]+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 3);

      for (const sp of skills || []) {
        if (sp.isSpecific && sp.parentSkillId === best.id && sp.level > 0) {
          // Extract specialty suffix after ":", "—", "–", or " - " if present
          const delimMatch = /(?::|—|–|\s-\s)\s*(.+)$/.exec(sp.name || '');
          const rawSpecDisplay = (delimMatch ? delimMatch[1] : sp.name || '')
            .replace(/\([^)]*\)/g, '')
            .replace(/\[[^\]]*\]/g, '')
            .trim();
          const spClean = rawSpecDisplay.toLowerCase();
          if (spClean.length < 3) continue;
          const spTokens = spClean
            .split(/[/,;()\-–—\s]+/)
            .map((t) => t.trim())
            .filter((t) => t.length >= 3);

          const isMatch =
            lowW.includes(spClean) ||
            spClean.includes(lowW) ||
            spTokens.some((st) => weaponTokens.some((wt) => wt === st || wt.includes(st) || st.includes(wt)));

          if (isMatch && sp.level > specBonus) {
            specBonus = sp.level;
            specLabel = rawSpecDisplay;
          }
        }
      }
    }
    const healthyLevel = Math.min(40, best.level + specBonus);
    return {
      skillName: best.abbr || best.name.replace(/\([^)]*\)/g, '').replace(/\[[^\]]*\]/g, '').trim(),
      specificBonus: specBonus,
      specificName: specLabel,
      healthyLevel,
      effectiveSkill: applyLiveSkillMods(healthyLevel),
      matched: true,
    };
  }

  // Fallback to derived Closely Related / Related skills before raw Attribute Aptitude
  if (derivedSkills && derivedSkills.length > 0) {
    let bestDerived: STDerivedUnboughtSkill | null = null;
    let bestDerivedScore = 0;
    for (const ds of derivedSkills) {
      const dsAbbr = ds.abbr.trim().toLowerCase();
      const dsClean = ds.name.replace(/\([^)]*\)/g, '').replace(/\[[^\]]*\]/g, '').trim().toLowerCase();
      let score = 0;
      if (dsAbbr && queryTokens.has(dsAbbr)) score = 100;
      else if (dsClean && queryTokens.has(dsClean)) score = 95;
      else {
        for (const tok of queryTokens) {
          if (tok.length >= 3 && (dsClean.includes(tok) || (dsClean.length >= 3 && tok.includes(dsClean)))) {
            score = Math.max(score, 75);
          }
        }
      }
      if (
        score > bestDerivedScore ||
        (score > 0 && score === bestDerivedScore && (!bestDerived || ds.level > bestDerived.level))
      ) {
        bestDerivedScore = score;
        bestDerived = ds;
      }
    }
    if (bestDerived) {
      return {
        skillName: `${bestDerived.abbr || bestDerived.name} (${bestDerived.relationType === 'closely_related' ? 'CR' : 'REL'} ← ${bestDerived.grantedBySkillName})`,
        specificBonus: 0,
        healthyLevel: bestDerived.level,
        effectiveSkill: applyLiveSkillMods(bestDerived.level),
        matched: true,
        derivedBasis: bestDerived.relationType,
      };
    }
  }

  const healthyApt = stAptitude(healthyAttrs[defaultAttr] ?? 10);
  return {
    skillName: rawQuery || `${defaultAttr} Apt`,
    specificBonus: 0,
    healthyLevel: healthyApt,
    effectiveSkill: applyLiveSkillMods(healthyApt),
    matched: false,
  };
}

export function calcSpaceTimeHthLiveStats(
  w: STHthWeapon,
  healthyAttrs: Record<STAttrKey, number>,
  effectiveAttrs: Record<STAttrKey, number>,
  physicalSpeedUnimpaired: number,
  physicalSpeedEff: number,
  initiativeMod: number,
  skills: STSkill[],
  staminaLoss: number,
  globalSkillUmcImp: number,
  derivedSkills?: STDerivedUnboughtSkill[]
): STLiveHthStats {
  const healthyStrBonus = (Math.round(healthyAttrs.STR) - 10) * 2;
  const strBonus = (Math.round(effectiveAttrs.STR) - 10) * 2;
  const h = (w.hands || '1H').toUpperCase();
  let gripMod = 0;
  if ((h.includes('1/2') || h.includes('1H/2H')) && w.useTwoHanded) gripMod = 10;
  else if (h === '2H' && w.useTwoHanded === false) gripMod = -6;

  // SpaceTime p. 55 / TimeLords 2e p. 70 / 3G3 p. 67: STR ±2/pt & Grip (+10 2H / -6 1H) are UMC modifiers (±5%/pt), NOT flat additions!
  const healthyDv = Math.max(1, stApplyUmc(w.dv, healthyStrBonus + gripMod));
  const healthyDvSecondary =
    w.dvSecondary !== undefined
      ? Math.max(1, stApplyUmc(w.dvSecondary, healthyStrBonus + gripMod))
      : undefined;

  const effectiveDv = Math.max(1, stApplyUmc(w.dv, strBonus + gripMod));
  const effectiveDvSecondary =
    w.dvSecondary !== undefined
      ? Math.max(1, stApplyUmc(w.dvSecondary, strBonus + gripMod))
      : undefined;

  const skillInfo = findMatchingWeaponSkill(
    w.skill,
    w.name,
    skills,
    staminaLoss,
    globalSkillUmcImp,
    healthyAttrs,
    effectiveAttrs,
    'DEX',
    derivedSkills
  );
  const iaVal = Number(w.ia) || 0;
  const initVal = Number(w.init) || 0;
  const initModVal = Number(initiativeMod) || 0;

  const healthyAttackSkill = Math.max(0, skillInfo.healthyLevel + iaVal);
  const effectiveAttackSkill = Math.max(0, skillInfo.effectiveSkill + iaVal);

  const healthyBaseInit = Math.floor((skillInfo.healthyLevel + physicalSpeedUnimpaired) / 2);
  const healthyInit = healthyBaseInit + initVal + initModVal;
  const healthyInitSecondary =
    w.initSecondary !== undefined
      ? healthyBaseInit + (Number(w.initSecondary) || 0) + initModVal
      : undefined;

  const liveBaseInit = Math.floor((skillInfo.effectiveSkill + physicalSpeedEff) / 2);
  const liveInit = liveBaseInit + initVal + initModVal;
  const liveInitSecondary =
    w.initSecondary !== undefined
      ? liveBaseInit + (Number(w.initSecondary) || 0) + initModVal
      : undefined;

  const isImpaired =
    effectiveDv !== healthyDv ||
    effectiveAttackSkill !== healthyAttackSkill ||
    liveInit !== healthyInit;

  return {
    id: w.id,
    baseDv: w.dv,
    healthyDv,
    effectiveDv,
    baseDvSecondary: w.dvSecondary,
    healthyDvSecondary,
    effectiveDvSecondary,
    healthyStrBonus,
    strBonus,
    gripMod,
    matchedSkillName: skillInfo.skillName,
    specificSkillBonus: skillInfo.specificBonus,
    specificSkillName: skillInfo.specificName,
    healthySkillLevel: skillInfo.healthyLevel,
    matchedSkillLevel: skillInfo.effectiveSkill,
    skillMatched: skillInfo.matched,
    healthyAttackSkill,
    effectiveAttackSkill,
    healthyInit,
    liveInit,
    healthyInitSecondary,
    liveInitSecondary,
    isImpaired,
  };
}

export function calcSpaceTimeRangedLiveStats(
  w: STRangedWeapon,
  healthyAttrs: Record<STAttrKey, number>,
  effectiveAttrs: Record<STAttrKey, number>,
  physicalSpeedUnimpaired: number,
  physicalSpeedEff: number,
  initiativeMod: number,
  skills: STSkill[],
  staminaLoss: number,
  globalSkillUmcImp: number,
  isTimeLords = false,
  derivedSkills?: STDerivedUnboughtSkill[]
): STLiveRangedStats {
  const text = `${w.name || ''} ${w.skill || ''} ${w.caliber || ''} ${w.notes || ''}`;
  const isCrossbow = /\bcrossbow\b|\bcbow\b/i.test(text);
  const isBow = !isCrossbow && /\bbow\b|longbow|shortbow|recurve|compound/i.test(text);
  const isEnergy = /\blaser\b|\bplasma\b|\bbeam\b|\bparticle\b|\bblaster\b|\bmaser\b|\bphaser\b|\brecoilless\b|\benergy\b/i.test(text);
  const isArchaic =
    isBow ||
    isCrossbow ||
    /\bsling|throw|dart|shuriken|bola|spear|boomerang|blowgun|javelin|archaic\b/i.test(text);

  let ratedStr: number | undefined;
  let healthyEffBowStr: number | undefined;
  let effBowStr: number | undefined;
  let healthyDv = Math.max(0, Number(w.dv) || 0);
  let effectiveDv = Math.max(0, Number(w.dv) || 0);

  if (isBow) {
    // SpaceTime p. 49 / TimeLords p. 60: Bow DV = round(effSTR^2 / 10) capped by bow's rated STR
    ratedStr =
      w.ratedStr && w.ratedStr > 0
        ? Math.round(w.ratedStr)
        : Math.max(6, Math.round(Math.sqrt(Math.max(1, w.dv) * 10)));
    healthyEffBowStr = Math.max(1, Math.min(Math.round(healthyAttrs.STR), ratedStr));
    healthyDv = Math.max(1, Math.round((healthyEffBowStr * healthyEffBowStr) / 10));
    effBowStr = Math.max(1, Math.min(Math.round(effectiveAttrs.STR), ratedStr));
    effectiveDv = Math.max(1, Math.round((effBowStr * effBowStr) / 10));
  }

  const skillInfo = findMatchingWeaponSkill(
    w.skill,
    w.name,
    skills,
    staminaLoss,
    globalSkillUmcImp,
    healthyAttrs,
    effectiveAttrs,
    'DEX',
    derivedSkills
  );
  const iaVal = Number(w.ia) || 0;
  const initVal = Number(w.init) || 0;
  const initModVal = Number(initiativeMod) || 0;

  const healthyAttackSkill = Math.max(0, skillInfo.healthyLevel + iaVal);
  const effectiveAttackSkill = Math.max(0, skillInfo.effectiveSkill + iaVal);

  // Firearm minimum base initiative: 10 in TimeLords 2e (p. 44), 12 in SpaceTime 1988 (p. 47)
  const firearmMinInit = isTimeLords ? 10 : 12;
  const healthyRawInit = Math.floor((skillInfo.healthyLevel + physicalSpeedUnimpaired) / 2);
  const healthyBaseInit = isArchaic ? healthyRawInit : Math.max(firearmMinInit, healthyRawInit);
  const healthyInit = healthyBaseInit + initVal + initModVal;

  const liveRawInit = Math.floor((skillInfo.effectiveSkill + physicalSpeedEff) / 2);
  const liveBaseInit = isArchaic ? liveRawInit : Math.max(firearmMinInit, liveRawInit);
  const liveInit = liveBaseInit + initVal + initModVal;

  const handsUp = (w.hands || '').toUpperCase();
  const isTwoHanded =
    w.useTwoHanded !== undefined
      ? Boolean(w.useTwoHanded)
      : handsUp.includes('2H') && !handsUp.includes('1/2') && !handsUp.includes('1H/2H');
  const isTwoHandedWeaponFiredOneHanded =
    handsUp === '2H' && !isTwoHanded;

  // TimeLords 2e pp. 57, 136 & 3G3 p. 21 Consecutive Shot Recoil:
  // 1H: -round(DV / STR) · 2H grip: -round(DV / (STR * 1.5)) · 2H weapon used 1H: -round(DV / max(1, STR - 6))
  // Energy / recoilless weapons (3G3 pp. 44, 52): 0 recoil
  const recoilDenomFor = (s: number) => {
    const baseStr = Math.max(1, Math.round(s));
    if (isTwoHanded) return Math.max(1, baseStr * 1.5);
    if (isTwoHandedWeaponFiredOneHanded) return Math.max(1, baseStr - 6);
    return baseStr;
  };
  const healthyRecoilDenom = recoilDenomFor(healthyAttrs.STR);
  const healthyRecoilMod =
    isArchaic || isEnergy || healthyDv <= 0 ? 0 : -Math.round(healthyDv / healthyRecoilDenom);
  const recoilDenom = recoilDenomFor(effectiveAttrs.STR);
  const recoilMod =
    isArchaic || isEnergy || effectiveDv <= 0 ? 0 : -Math.round(effectiveDv / recoilDenom);

  const isImpaired =
    effectiveDv !== healthyDv ||
    effectiveAttackSkill !== healthyAttackSkill ||
    liveInit !== healthyInit ||
    recoilMod !== healthyRecoilMod;

  return {
    id: w.id,
    isBow,
    isArchaic,
    ratedStr,
    healthyEffBowStr,
    effBowStr,
    baseDv: w.dv,
    healthyDv,
    effectiveDv,
    matchedSkillName: skillInfo.skillName,
    specificSkillBonus: skillInfo.specificBonus,
    specificSkillName: skillInfo.specificName,
    healthySkillLevel: skillInfo.healthyLevel,
    matchedSkillLevel: skillInfo.effectiveSkill,
    skillMatched: skillInfo.matched,
    healthyAttackSkill,
    effectiveAttackSkill,
    healthyInit,
    liveInit,
    isTwoHanded,
    healthyRecoilMod,
    recoilMod,
    isImpaired,
  };
}

/** SpaceTime p. 60 Damage Type split into Body Points (BP) and Bruise Points (BR) */
export function stSplitDamage(
  rawDv: number,
  dmgClass: STDamageClass
): { bp: number; br: number } {
  const dv = Math.max(0, Math.round(rawDv));
  switch (dmgClass) {
    case 'I':
      return { bp: dv, br: 0 };
    case 'II':
      return { bp: Math.round(dv * 0.75), br: Math.round(dv * 0.25) };
    case 'III':
      return { bp: Math.round(dv * 0.5), br: Math.round(dv * 0.5) };
    case 'IV':
      return { bp: Math.round(dv * 0.25), br: Math.round(dv * 0.75) };
    case 'V':
      return { bp: 0, br: dv };
  }
}

/** SpaceTime p. 60 Damage Level (ratio of damage to static BP/BR threshold) */
export function stDamageLevel(damage: number, threshold: number): { level: number; label: string } {
  const pct = threshold > 0 ? (damage / threshold) * 100 : 100;
  if (pct <= 10) return { level: 1, label: 'Level 1 (Minor — ≤10%)' };
  if (pct <= 25) return { level: 2, label: 'Level 2 (Light — 11–25%)' };
  if (pct <= 40) return { level: 3, label: 'Level 3 (Moderate — 26–40%)' };
  if (pct <= 60) return { level: 4, label: 'Level 4 (Serious — 41–60%)' };
  if (pct <= 80) return { level: 5, label: 'Level 5 (Critical — 61–80%)' };
  return { level: 6, label: 'Level 6 (Mortal — >80%)' };
}

export function createEmptyImpairments(): Record<STImpairLocKey, Record<STImpairStatKey, number>> {
  const out = {} as Record<STImpairLocKey, Record<STImpairStatKey, number>>;
  for (const loc of ST_IMPAIR_LOCS) {
    out[loc.key] = { INT: 0, DEX: 0, STR: 0, STA: 0, RUN: 0, SKILL: 0 };
  }
  return out;
}

export function makeStId(prefix = 'st'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/** Parse governing attributes from skill.attrs or fallback to [skill.attr]; returns [] for noGovAttr skills (Matrix Operation) */
export function getSkillGovAttrs(skill: Pick<STSkill, 'attr' | 'attrs' | 'noGovAttr' | 'name'>): STAttrKey[] {
  if (skill.noGovAttr || /\bmatrix operation\b/i.test(skill.name || '')) {
    return [];
  }
  if (Array.isArray(skill.attrs) && skill.attrs.length > 0) {
    const valid = skill.attrs.filter((a): a is STAttrKey => ST_ATTR_KEYS.includes(a));
    if (valid.length > 0) return valid;
  }
  return [ST_ATTR_KEYS.includes(skill.attr) ? skill.attr : 'DEX'];
}

export function createBlankSpaceTimeCharacter(overrides?: Partial<SpaceTimeCharacter>): SpaceTimeCharacter {
  const baseAttrs: Record<STAttrKey, STAttrEntry> = {
    STR: { base: 10, adj: 0, bank: 0 },
    DEX: { base: 10, adj: 0, bank: 0 },
    CON: { base: 10, adj: 0, bank: 0 },
    INT: { base: 10, adj: 0, bank: 0 },
    WIL: { base: 10, adj: 0, bank: 0 },
    BRV: { base: 10, adj: 0, bank: 0 },
    PER: { base: 10, adj: 0, bank: 0 },
    APP: { base: 10, adj: 0, bank: 0 },
    STA: { base: 10, adj: 0, bank: 0 },
    POW: { base: 0, adj: 0, bank: 0 },
  };
  return {
    system: 'spacetime',
    id: makeStId('stchar'),
    name: 'New Operative',
    background: '',
    age: '24',
    agingConfig: { ...DEFAULT_ST_AGING_CONFIG, countAgeForPoints: false },
    agingRolls: [],
    sex: 'unspecified',
    origin: 'earth',
    techLevel: overrides?.skillCostMode === 'timelords_2e' ? 10 : 12,
    folder: 'General',
    locked: false,
    heightRoll: 5,
    heightMod: 0,
    heightPool: 'A',
    weightMod: 0,
    weightPool: 'A',
    customHeightCm: null,
    customWeightKg: null,
    illiterate: false,
    illiteratePool: 'S',
    startingAp: 300,
    startingSp: 600,
    skillCostMode: 'spacetime_raw',
    useOptionalDiff: true,
    bpMod: 0,
    brMod: 0,
    attrs: baseAttrs,
    initiativeMod: 0,
    initSkillId: null,
    staminaLoss: 0,
    drugImpairment: 0,
    powerBurned: 0,
    armorVsSpeedRule: false,
    impairments: createEmptyImpairments(),
    lethalImpairments: createEmptyImpairments(),
    bruiseImpairments: createEmptyImpairments(),
    brokenLocations: { head: false, rArm: false, lArm: false, torso: false, rLeg: false, lLeg: false, all: false },
    activeConditions: [],
    hitHistory: [],
    environment: { ...DEFAULT_ST_ENVIRONMENT },
    combatTracker: { ...DEFAULT_ST_COMBAT_TRACKER },
    survival: { ...DEFAULT_ST_SURVIVAL, toxins: [] },
    timeClock: { ...DEFAULT_ST_TIME_CLOCK, timeline: [], snapshots: [] },
    rollHistory: [],
    loadoutPresets: [],
    snapshots: [],
    sessionLog: [],
    contacts: [],
    cyberspace: createDefaultCyberspaceState(),
    traits: [],
    skills: [
      {
        id: makeStId('sk'),
        name: 'Anglic (INT)(+0)',
        attr: 'INT',
        attrs: ['INT'],
        level: 14,
        skillDiff: 0,
        bank: 0,
        isFreeNative: true,
        isCatalog: true,
      },
    ],
    rangedWeapons: [],
    hthWeapons: [],
    armors: [],
    equipment: [],
    enhancements: [],
    psionics: [],
    baseCreditsCr: 1000,
    apTradedForCr: 0,
    spTradedForCr: 0,
    spentCr: 0,
    walletTxs: [],
    notes: '',
    photos: [],
    activePhotoIdx: 0,
    photoViewMode: 'single',
    ...overrides,
  };
}

/** Normalize loaded JSON safely so older or partial SpaceTime records never crash (and strip deprecated bpDamage/brDamage) */
export function normalizeSpaceTimeCharacter(
  raw: (Partial<SpaceTimeCharacter> & Record<string, unknown>) | Partial<SpaceTimeCharacter> | null | undefined
): SpaceTimeCharacter {
  const blank = createBlankSpaceTimeCharacter();
  if (!raw || typeof raw !== 'object') return blank;
  const rawRec = raw as Record<string, unknown>;
  const attrs = { ...blank.attrs };
  if (raw.attrs && typeof raw.attrs === 'object') {
    for (const k of ST_ATTR_KEYS) {
      const entry = raw.attrs[k];
      if (entry && typeof entry === 'object') {
        attrs[k] = {
          base: Math.max(0, Math.round(Number(entry.base) || 0)),
          adj: Math.round(Number(entry.adj) || 0),
          bank: Math.max(0, Math.round(Number(entry.bank) || 0)),
        };
      }
    }
  }
  const readMatrix = (src: unknown): STImpairmentMatrix => {
    const m = createEmptyImpairments();
    if (src && typeof src === 'object') {
      const obj = src as Record<string, Record<string, unknown>>;
      for (const loc of ST_IMPAIR_LOCS) {
        const row = obj[loc.key];
        if (row && typeof row === 'object') {
          for (const stat of ST_IMPAIR_STATS) {
            m[loc.key][stat] = Math.round(Number(row[stat]) || 0);
          }
        }
      }
    }
    return m;
  };
  const legacyImpairments = readMatrix(raw.impairments);
  const hasSeparate =
    (raw.lethalImpairments && typeof raw.lethalImpairments === 'object') ||
    (raw.bruiseImpairments && typeof raw.bruiseImpairments === 'object');
  const lethalImpairments = hasSeparate ? readMatrix(raw.lethalImpairments) : legacyImpairments;
  const bruiseImpairments = hasSeparate ? readMatrix(raw.bruiseImpairments) : createEmptyImpairments();
  const impairments = createEmptyImpairments();
  for (const loc of ST_IMPAIR_LOCS) {
    for (const stat of ST_IMPAIR_STATS) {
      impairments[loc.key][stat] = lethalImpairments[loc.key][stat] + bruiseImpairments[loc.key][stat];
    }
  }
  const brokenLocations: Record<STImpairLocKey, boolean> = {
    head: Boolean(raw.brokenLocations?.head),
    rArm: Boolean(raw.brokenLocations?.rArm),
    lArm: Boolean(raw.brokenLocations?.lArm),
    torso: Boolean(raw.brokenLocations?.torso),
    rLeg: Boolean(raw.brokenLocations?.rLeg),
    lLeg: Boolean(raw.brokenLocations?.lLeg),
    all: Boolean(raw.brokenLocations?.all),
  };
  const activeConditions: STActiveCondition[] = Array.isArray(raw.activeConditions)
    ? raw.activeConditions.map((c) => {
        let label = typeof c.label === 'string' ? c.label : '';
        if (c.kind === 'eventually_fatal') {
          const locSuffix = /\(([^)]+)\)\s*$/.exec(label)?.[0] || '';
          if (c.efStabilized) {
            label = locSuffix
              ? `Eventually Fatal — STABILIZED ${locSuffix}`
              : 'Eventually Fatal — STABILIZED';
          } else if (typeof c.efCol === 'number' && c.efCol > 0) {
            label = locSuffix
              ? `Eventually Fatal E${c.efCol} ${locSuffix}`
              : label.replace(/\bE\d+\b/, `E${c.efCol}`);
          }
        }
        return {
          ...c,
          id: typeof c.id === 'string' && c.id ? c.id : makeStId('cond'),
          label,
        };
      })
    : [];
  const defaultCyb = createDefaultCyberspaceState();
  const rawCyb = raw.cyberspace && typeof raw.cyberspace === 'object' ? raw.cyberspace : null;
  const cyberspace: STCyberspaceState = rawCyb
    ? {
        hasBrainImplant: Boolean(rawCyb.hasBrainImplant),
        jackedIn: Boolean(rawCyb.jackedIn),
        deckName: typeof rawCyb.deckName === 'string' ? rawCyb.deckName : defaultCyb.deckName,
        deckInt: Math.max(0, Math.round(Number(rawCyb.deckInt) || 0)),
        programs: Array.isArray(rawCyb.programs) ? rawCyb.programs : defaultCyb.programs,
      }
    : defaultCyb;

  const rawSkills = Array.isArray(raw.skills) ? raw.skills : blank.skills;
  const normalizedSkills: STSkill[] = rawSkills.map((sk) => {
    const nameStr = typeof sk.name === 'string' ? sk.name : 'Unnamed Skill';
    const isMatrixOp = Boolean(sk.noGovAttr) || /\bmatrix operation\b/i.test(nameStr);
    const isWounding = Boolean(sk.noAptitude) || /\bwounding\b|\(woun\)|\[woun\]/i.test(nameStr);
    const primaryAttr: STAttrKey = ST_ATTR_KEYS.includes(sk.attr) ? sk.attr : 'DEX';
    const attrsList = isMatrixOp ? [] : getSkillGovAttrs({ attr: primaryAttr, attrs: sk.attrs, name: nameStr });
    const isCatalog = Boolean(sk.isCatalog);
    return {
      ...sk,
      id: typeof sk.id === 'string' && sk.id.trim() ? sk.id : makeStId('sk'),
      name: nameStr,
      abbr: typeof sk.abbr === 'string' ? sk.abbr : undefined,
      attr: attrsList[0] || primaryAttr,
      attrs: isMatrixOp ? [] : attrsList,
      level: Math.max(0, Math.round(Number(sk.level) || 0)),
      skillDiff: isMatrixOp ? 0 : Math.round(Number(sk.skillDiff) || 0),
      // Catalog skills always compute Apt from governing attributes (never stale customApt)
      customApt: isCatalog || isMatrixOp || isWounding ? undefined : sk.customApt,
      bank: Math.max(0, Math.round(Number(sk.bank) || 0)),
      isFreeNative: Boolean(sk.isFreeNative),
      isSpecific: Boolean(sk.isSpecific),
      parentSkillId: sk.parentSkillId || null,
      isCatalog,
      requiresReading: Boolean(sk.requiresReading),
      noAptitude: isMatrixOp || isWounding,
      noGovAttr: isMatrixOp,
    };
  });

  const validSex: STSex = raw.sex === 'male' || raw.sex === 'female' ? raw.sex : 'unspecified';
  const validOrigin: STOrigin =
    raw.origin === 'mars' || raw.origin === 'moon' || raw.origin === 'uman' ? raw.origin : 'earth';

  const walletTxs: STWalletTx[] = Array.isArray(raw.walletTxs)
    ? raw.walletTxs.map((tx) => ({
        id: typeof tx.id === 'string' && tx.id ? tx.id : makeStId('tx'),
        date: typeof tx.date === 'string' ? tx.date : new Date().toISOString().slice(0, 10),
        kind:
          tx.kind === 'income' || tx.kind === 'spend' || tx.kind === 'buy' || tx.kind === 'launder' || tx.kind === 'transfer'
            ? tx.kind
            : 'spend',
        account:
          tx.account === 'debit_card' || tx.account === 'last' ? tx.account : 'credit_card',
        targetAccount:
          tx.targetAccount === 'credit_card' || tx.targetAccount === 'debit_card' || tx.targetAccount === 'last'
            ? tx.targetAccount
            : undefined,
        amountCr: Math.max(0, Math.round(Number(tx.amountCr) || 0)),
        netCr: Math.max(0, Math.round(Number(tx.netCr) || 0)),
        lossCr: Math.max(0, Math.round(Number(tx.lossCr) || 0)),
        note: typeof tx.note === 'string' ? tx.note : '',
      }))
    : [];

  // Strip deprecated fields (bpDamage, brDamage, hthFootwearOrGauntlets) so saved JSON stays clean
  const rest: Record<string, unknown> = { ...rawRec };
  delete rest.bpDamage;
  delete rest.brDamage;
  delete rest.hthFootwearOrGauntlets;

  const skillCostMode: STSkillCostMode =
    raw.skillCostMode === 'timelords_2e' ? 'timelords_2e' : 'spacetime_raw';
  const rawTraits: STTrait[] = Array.isArray(raw.traits) ? raw.traits : [];
  const existingAgingRolls: STAgingRollEntry[] = Array.isArray(raw.agingRolls)
    ? raw.agingRolls.map((r) => ({
        id: typeof r.id === 'string' && r.id ? r.id : makeStId('ag'),
        ageRolled: Math.max(0, Math.round(Number(r.ageRolled) || 31)),
        roll: Math.max(1, Math.min(100, Math.round(Number(r.roll) || 1))),
        passed: Boolean(r.passed),
        apLost: Math.max(0, Math.round(Number(r.apLost) || 0)),
        spLost: Math.max(0, Math.round(Number(r.spLost) || 0)),
        note: typeof r.note === 'string' ? r.note : undefined,
      }))
    : [];

  // Migrate any legacy Age [AP]/[SP] or Age (Aging Roll Failure) trait rows cleanly into Age toggle + agingRolls
  const LEGACY_AGE_BONUS_RE = /^age\s*\(\s*(\+\d+\s*year|age\s*30\b)/i;
  const LEGACY_AGE_FAIL_RE = /^age\s*\(\s*aging\s*roll\s*fail/i;
  let migratedAgeBonusFound = false;
  let migratedFailApCount = 0;
  let migratedFailSpCount = 0;
  const cleanedTraits: STTrait[] = [];
  for (const tr of rawTraits) {
    const nm = (tr.name || '').trim();
    const isAgeBonusRow =
      LEGACY_AGE_BONUS_RE.test(nm) ||
      (/^age\b/i.test(nm) && /\[(ap|sp)\]/i.test(nm) && (Number(tr.value) || 0) < 0);
    const isAgeFailRow =
      LEGACY_AGE_FAIL_RE.test(nm) ||
      (/^age\b/i.test(nm) && /aging\s*roll/i.test(nm) && (Number(tr.value) || 0) > 0);
    if (isAgeBonusRow) {
      migratedAgeBonusFound = true;
      continue;
    }
    if (isAgeFailRow) {
      if (tr.pool === 'S') migratedFailSpCount += 1;
      else migratedFailApCount += 1;
      continue;
    }
    // Keep psych/phobia trait notes synced with actual trait penalty value & UMC wording
    let normalizedTr = tr;
    if ((tr.category === 'psych' || /phobia|psych\s*trait/i.test(nm)) && (Number(tr.value) || 0) < 0 && tr.note) {
      const pen = Math.abs(Math.round(Number(tr.value) || 0));
      const syncedNote = tr.note.replace(
        /(?:UMC\s*)?[−\-]\d+(?:\s*(?:UMC modifier)?(?:\s*\([−\-]\d+%\))?)?\s*to\s+(?:Willpower|WIL)(\s+rolls)?/gi,
        `UMC −${pen} (−${pen * 5}%) to Willpower rolls`
      );
      if (syncedNote !== tr.note) {
        normalizedTr = { ...tr, note: syncedNote };
      }
    }
    cleanedTraits.push(normalizedTr);
  }
  const migratedFailCount = Math.max(migratedFailApCount, migratedFailSpCount);
  const migratedRolls: STAgingRollEntry[] = [...existingAgingRolls];
  for (let i = 0; i < migratedFailCount; i++) {
    migratedRolls.push({
      id: makeStId('ag'),
      ageRolled: Math.max(31, Math.round(parseFloat(String(raw.age || '31')) || 31)),
      roll: 1,
      passed: false,
      apLost: 10,
      spLost: 40,
      note: 'Migrated from legacy Age (Aging Roll Failure) trait',
    });
  }

  const resolvedCfg = resolveSTAgingConfig(
    raw.agingConfig
      ? raw.agingConfig
      : migratedAgeBonusFound
        ? { countAgeForPoints: true }
        : undefined,
    skillCostMode
  );

  return {
    ...blank,
    ...(rest as Partial<SpaceTimeCharacter>),
    system: 'spacetime',
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id : blank.id,
    name: typeof raw.name === 'string' ? raw.name : blank.name,
    background: typeof raw.background === 'string' ? raw.background : '',
    age: raw.age !== undefined ? String(raw.age) : '24',
    agingConfig: resolvedCfg,
    agingRolls: migratedRolls,
    sex: validSex,
    origin: validOrigin,
    techLevel:
      raw.techLevel !== undefined && raw.techLevel !== null && Number.isFinite(Number(raw.techLevel))
        ? Math.max(0, Math.min(25, Math.round(Number(raw.techLevel))))
        : skillCostMode === 'timelords_2e'
          ? 10
          : 12,
    folder: typeof raw.folder === 'string' && raw.folder.trim() ? raw.folder : 'General',
    locked: Boolean(raw.locked),
    heightRoll: Math.max(1, Math.min(12, Math.round(Number(raw.heightRoll) || 5))),
    heightMod: Math.round(Number(raw.heightMod) || 0),
    heightPool: raw.heightPool === 'S' ? 'S' : 'A',
    weightMod: Math.max(-2, Math.min(2, Math.round(Number(raw.weightMod) || 0))),
    weightPool: raw.weightPool === 'S' ? 'S' : 'A',
    customHeightCm:
      raw.customHeightCm !== undefined && raw.customHeightCm !== null && Number(raw.customHeightCm) > 0
        ? Math.round(Number(raw.customHeightCm))
        : null,
    customWeightKg:
      raw.customWeightKg !== undefined && raw.customWeightKg !== null && Number(raw.customWeightKg) > 0
        ? Math.round(Number(raw.customWeightKg))
        : null,
    illiterate: Boolean(raw.illiterate),
    illiteratePool: raw.illiteratePool === 'A' ? 'A' : 'S',
    startingAp: Math.max(0, Math.round(Number(raw.startingAp ?? 300))),
    startingSp: Math.max(0, Math.round(Number(raw.startingSp ?? 600))),
    skillCostMode,
    useOptionalDiff: raw.useOptionalDiff !== false,
    bpMod: Math.round(Number(raw.bpMod) || 0),
    brMod: Math.round(Number(raw.brMod) || 0),
    initiativeMod: Math.round(Number(raw.initiativeMod) || 0),
    staminaLoss: Math.max(0, Math.round(Number(raw.staminaLoss) || 0)),
    drugImpairment: Math.max(0, Math.round(Number(raw.drugImpairment) || 0)),
    powerBurned: Math.max(0, Math.round(Number(raw.powerBurned) || 0)),
    armorVsSpeedRule: Boolean(raw.armorVsSpeedRule),
    attrs,
    impairments,
    lethalImpairments,
    bruiseImpairments,
    brokenLocations,
    activeConditions,
    hitHistory: Array.isArray(raw.hitHistory) ? raw.hitHistory : [],
    environment:
      raw.environment && typeof raw.environment === 'object'
        ? {
            gravityG: Math.max(0, Math.min(10, Number(raw.environment.gravityG ?? 1))),
            pressureAtm: Math.max(0, Math.min(20, Number(raw.environment.pressureAtm ?? 1))),
            o2Pct: Math.max(0, Math.min(100, Number(raw.environment.o2Pct ?? 21))),
            altitudeM: Math.max(0, Number(raw.environment.altitudeM ?? 0)),
            tempC: Number.isFinite(Number(raw.environment.tempC)) ? Number(raw.environment.tempC) : 20,
            windKph: Math.max(0, Number(raw.environment.windKph ?? 0)),
            hazard:
              raw.environment.hazard === 'trace' ||
              raw.environment.hazard === 'toxic' ||
              raw.environment.hazard === 'corrosive' ||
              raw.environment.hazard === 'vacuum'
                ? raw.environment.hazard
                : 'none',
            applyToSheet: Boolean(raw.environment.applyToSheet),
          }
        : { ...DEFAULT_ST_ENVIRONMENT },
    combatTracker:
      raw.combatTracker && typeof raw.combatTracker === 'object'
        ? {
            turn: Math.max(1, Math.round(Number(raw.combatTracker.turn) || 1)),
            phase: Math.max(1, Math.min(10, Math.round(Number(raw.combatTracker.phase) || 1))),
            spentPhases: Array.isArray(raw.combatTracker.spentPhases) ? raw.combatTracker.spentPhases : [],
            heldPhases: Array.isArray(raw.combatTracker.heldPhases) ? raw.combatTracker.heldPhases : [],
            aimPhases: Math.max(0, Math.round(Number(raw.combatTracker.aimPhases) || 0)),
            bracePhases: Math.max(0, Math.round(Number(raw.combatTracker.bracePhases) || 0)),
            consecutiveShots: Math.max(1, Math.round(Number(raw.combatTracker.consecutiveShots) || 1)),
            firingArc:
              raw.combatTracker.firingArc === 'II_VI' ||
              raw.combatTracker.firingArc === 'III_V' ||
              raw.combatTracker.firingArc === 'IV'
                ? raw.combatTracker.firingArc
                : 'I',
          }
        : { ...DEFAULT_ST_COMBAT_TRACKER },
    survival:
      raw.survival && typeof raw.survival === 'object'
        ? {
            sleepHoursAwake: Math.max(0, Number(raw.survival.sleepHoursAwake) || 0),
            hungerHours: Math.max(0, Number(raw.survival.hungerHours) || 0),
            thirstHours: Math.max(0, Number(raw.survival.thirstHours) || 0),
            radiationRads: Math.max(0, Number(raw.survival.radiationRads) || 0),
            toxins: Array.isArray(raw.survival.toxins) ? raw.survival.toxins : [],
          }
        : { ...DEFAULT_ST_SURVIVAL, toxins: [] },
    timeClock:
      raw.timeClock && typeof raw.timeClock === 'object'
        ? {
            elapsedMin: Math.max(0, Number(raw.timeClock.elapsedMin) || 0),
            staminaCarryMin: Math.max(0, Number(raw.timeClock.staminaCarryMin) || 0),
            bruiseCarryHr: Math.max(0, Number(raw.timeClock.bruiseCarryHr) || 0),
            lethalCarryDay: Math.max(0, Number(raw.timeClock.lethalCarryDay) || 0),
            drugCarryHr: Math.max(0, Number(raw.timeClock.drugCarryHr) || 0),
            powerCarryHr: Math.max(0, Number(raw.timeClock.powerCarryHr) || 0),
            brokenCarryDay:
              raw.timeClock.brokenCarryDay && typeof raw.timeClock.brokenCarryDay === 'object'
                ? (raw.timeClock.brokenCarryDay as Record<STImpairLocKey, number>)
                : undefined,
            timeline: Array.isArray(raw.timeClock.timeline) ? raw.timeClock.timeline.slice(0, 120) : [],
            snapshots: Array.isArray(raw.timeClock.snapshots) ? raw.timeClock.snapshots.slice(0, 20) : [],
          }
        : { ...DEFAULT_ST_TIME_CLOCK, timeline: [], snapshots: [] },
    rollHistory: Array.isArray(raw.rollHistory) ? raw.rollHistory.slice(0, 60) : [],
    loadoutPresets: Array.isArray(raw.loadoutPresets) ? raw.loadoutPresets : [],
    snapshots: Array.isArray(raw.snapshots) ? raw.snapshots.slice(0, 12) : [],
    sessionLog: Array.isArray(raw.sessionLog) ? raw.sessionLog : [],
    contacts: Array.isArray(raw.contacts) ? raw.contacts : [],
    cyberspace,
    traits: cleanedTraits,
    skills: normalizedSkills,
    rangedWeapons: Array.isArray(raw.rangedWeapons) ? raw.rangedWeapons : [],
    hthWeapons: Array.isArray(raw.hthWeapons) ? raw.hthWeapons : [],
    armors: Array.isArray(raw.armors) ? raw.armors : [],
    equipment: Array.isArray(raw.equipment) ? raw.equipment : [],
    enhancements: Array.isArray(raw.enhancements) ? raw.enhancements : [],
    psionics: Array.isArray(raw.psionics) ? raw.psionics : [],
    baseCreditsCr: Math.max(0, Math.round(Number(raw.baseCreditsCr ?? 1000))),
    apTradedForCr: Math.max(0, Math.round(Number(raw.apTradedForCr) || 0)),
    spTradedForCr: Math.max(0, Math.round(Number(raw.spTradedForCr) || 0)),
    spentCr: Math.max(0, Math.round(Number(raw.spentCr) || 0)),
    walletTxs,
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    photos: Array.isArray(raw.photos) ? raw.photos : [],
    activePhotoIdx: Math.max(0, Math.round(Number(raw.activePhotoIdx) || 0)),
    photoViewMode: raw.photoViewMode === 'grid' ? 'grid' : 'single',
  };
}

/**
 * Calculate SP cost of a single SpaceTime/TimeLords skill:
 * - Multi-attribute skills use the highest Aptitude among governing attributes (p. 21)
 * - Optional Difficulty (p. 30) sums stAttrCostMod across all listed governing attributes + skillDiff:
 *     effLevel = max(0, level + skillDiff + totalAttrCostMod)
 *     SP Cost = max(0, effLevel^2 - Apt^2) + bank (clamped >= 0; level <= Apt costs 0)
 * - Specific Skills (p. 29): start at 0 with 0 Aptitude subtraction (cost = level^2 + bank),
 *   cannot exceed parent.level and parent.level + specific.level <= 40.
 */
export interface STSkillRelationDiscountInput {
  relationType?: STSkillRelationType;
  grantedBySkillId?: string;
  grantedBySkillName?: string;
  closelyBase?: number;
  relatedBase?: number;
}

export function calcSpaceTimeSkillCost(
  skill: STSkill,
  effectiveAttrsOrVal: Record<STAttrKey, number> | number,
  mode: STSkillCostMode,
  useOptionalDiff: boolean,
  parentSkill?: STSkill | null,
  illiterate = false,
  relationInfo?: STSkillRelationDiscountInput
): STDerivedSkill {
  const isNoGovAttr = Boolean(skill.noGovAttr) || /\bmatrix operation\b/i.test(skill.name || '');
  const isNoAptitude =
    isNoGovAttr ||
    Boolean(skill.noAptitude) ||
    /\bwounding\b|\(woun\)|\[woun\]/i.test(skill.name || '');
  const govAttrs = isNoGovAttr ? [] : getSkillGovAttrs(skill);
  const getAttrVal = (a: STAttrKey): number =>
    typeof effectiveAttrsOrVal === 'number'
      ? effectiveAttrsOrVal
      : (effectiveAttrsOrVal[a] ?? 10);

  const bank = Math.max(0, Math.round(Number(skill.bank) || 0));
  const lvl = Math.max(0, Math.round(Number(skill.level) || 0));
  const illiterateBlocked = Boolean(illiterate && skill.requiresReading);

  // Matrix Operation (TimeLords p. 11): NO Governing Attribute, NO Difficulty, NO Aptitude.
  if (isNoGovAttr && !skill.isSpecific) {
    return {
      id: skill.id,
      govAttrs: [],
      apt: 0,
      startLevel: 0,
      relationType: 'none',
      attrCostMod: 0,
      totalDiff: 0,
      effLevel: lvl,
      spCost: lvl * lvl + bank,
      illiterateBlocked,
    };
  }

  // Highest Aptitude among governing attributes (SpaceTime p. 21).
  // Specific skills, Wounding (WOUN), and Matrix Operation have NO Aptitude (always bought from 0).
  const baseApt =
    skill.isSpecific || isNoAptitude || govAttrs.length === 0
      ? 0
      : Math.max(...govAttrs.map((a) => stAptitude(getAttrVal(a))));
  const apt =
    skill.isSpecific || isNoAptitude
      ? 0
      : !skill.isCatalog && skill.customApt !== undefined && skill.customApt !== null
        ? Math.max(0, Math.round(skill.customApt))
        : baseApt;

  // Sum governing attribute cost modifiers across ALL listed attributes (ST p. 30)
  const attrCostMod = useOptionalDiff
    ? govAttrs.reduce((sum, a) => sum + stAttrCostMod(getAttrVal(a)), 0)
    : 0;
  const totalDiff = useOptionalDiff
    ? Math.round((Number(skill.skillDiff) || 0) + attrCostMod)
    : 0;
  const effLevel = useOptionalDiff ? Math.max(0, lvl + totalDiff) : lvl;

  // Specific skill validation (ST p. 29 / TL p. 17)
  let specificError: string | undefined;
  if (skill.isSpecific && parentSkill) {
    if (lvl > parentSkill.level) {
      specificError = `Specific level (${lvl}) exceeds parent ${parentSkill.name} (${parentSkill.level})`;
    } else if (parentSkill.level + lvl > 40) {
      specificError = `Combined level (${parentSkill.level + lvl}) exceeds cap of 40`;
    }
  }

  // Specific skill cost: level^2 (0 Aptitude subtraction, no Optional Difficulty, no Relation discount)
  if (skill.isSpecific) {
    return {
      id: skill.id,
      govAttrs,
      apt: 0,
      startLevel: 0,
      relationType: 'none',
      attrCostMod: 0,
      totalDiff: 0,
      effLevel: lvl,
      spCost: lvl * lvl + bank,
      specificError,
      illiterateBlocked,
    };
  }

  const closelyBase = Math.max(0, Math.round(Number(relationInfo?.closelyBase) || 0));
  const relatedBase = Math.max(0, Math.round(Number(relationInfo?.relatedBase) || 0));
  const freeNativeBase = skill.isFreeNative ? 14 : 0;
  const startLevel = isNoAptitude
    ? 0
    : Math.max(apt, closelyBase, relatedBase, freeNativeBase);
  const relationType: STSkillRelationType =
    !isNoAptitude && (closelyBase > 0 || relatedBase > 0) && Math.max(closelyBase, relatedBase) > apt
      ? relationInfo?.relationType || (closelyBase >= relatedBase && closelyBase > 0 ? 'closely_related' : 'related')
      : 'none';
  const relMeta =
    relationType !== 'none'
      ? {
          grantedBySkillId: relationInfo?.grantedBySkillId,
          grantedBySkillName: relationInfo?.grantedBySkillName,
          ...(closelyBase > 0 ? { closelyBase } : {}),
          ...(relatedBase > 0 ? { relatedBase } : {}),
        }
      : {};

  if (lvl <= startLevel) {
    return {
      id: skill.id,
      govAttrs,
      apt,
      startLevel,
      relationType,
      ...relMeta,
      attrCostMod,
      totalDiff,
      effLevel,
      spCost: bank,
      illiterateBlocked,
    };
  }

  let spCost = 0;
  if (mode === 'house_half_umc') {
    const mult = useOptionalDiff ? Math.max(0.1, 1 + totalDiff * 0.05) : 1;
    const raw = Math.floor((lvl * lvl) / 2);
    spCost = Math.max(1, Math.ceil(raw * mult)) + bank;
  } else if (isNoAptitude) {
    // Wounding (ST p. 38 / TL p. 28): NO Aptitude; bought from 0 with its difficulty & INT modifier (min 1 SP)
    spCost = Math.max(1, effLevel * effLevel) + bank;
  } else {
    // Official SpaceTime pp. 21, 29-32, 37 & TimeLords 2e:
    // When startLevel > apt (Closely Related, Related, or free native 14), apply totalDiff to startLevel as well.
    // When startLevel === apt, baseline term is plain apt (do NOT shift apt by totalDiff).
    const baseTerm = startLevel > apt ? Math.max(apt, startLevel + totalDiff) : apt;
    const targetTerm = Math.max(apt, lvl + totalDiff);
    const rawCost = targetTerm * targetTerm - baseTerm * baseTerm;
    spCost = Math.max(1, rawCost) + bank;
  }
  return {
    id: skill.id,
    govAttrs,
    apt,
    startLevel,
    relationType,
    ...relMeta,
    attrCostMod,
    totalDiff,
    effLevel,
    spCost: Math.max(0, spCost),
    illiterateBlocked,
  };
}

/** Parse equipped STArmorItem location strings into per-location AV breakdown */
export function calcSpaceTimeArmorByLocation(armors: STArmorItem[]): Record<STArmorLocKey, STArmorLocSummary> {
  const out: Record<STArmorLocKey, STArmorLocSummary> = {
    head: { avTotal: 0, avBlunt: 0, items: [] },
    torso: { avTotal: 0, avBlunt: 0, items: [] },
    rArm: { avTotal: 0, avBlunt: 0, items: [] },
    lArm: { avTotal: 0, avBlunt: 0, items: [] },
    rLeg: { avTotal: 0, avBlunt: 0, items: [] },
    lLeg: { avTotal: 0, avBlunt: 0, items: [] },
  };
  for (const a of armors || []) {
    if (getSTCarryState(a) !== 'equipped') continue;
    const low = (a.locations || '').toLowerCase();
    const targets = new Set<STArmorLocKey>();
    if (low.includes('all') || low.includes('full')) {
      targets.add('head');
      targets.add('torso');
      targets.add('rArm');
      targets.add('lArm');
      targets.add('rLeg');
      targets.add('lLeg');
    } else {
      if (low.includes('head') || low.includes('helm') || low.includes('face')) targets.add('head');
      if (low.includes('torso') || low.includes('chest') || low.includes('body') || low.includes('abdomen') || low.includes('vest')) targets.add('torso');
      if (low.includes('arms') || low.includes('both arm') || (low.includes('arm') && !low.includes('l.arm') && !low.includes('r.arm'))) {
        targets.add('rArm');
        targets.add('lArm');
      } else {
        if (low.includes('r.arm') || low.includes('right arm')) targets.add('rArm');
        if (low.includes('l.arm') || low.includes('left arm')) targets.add('lArm');
      }
      if (low.includes('legs') || low.includes('both leg') || (low.includes('leg') && !low.includes('l.leg') && !low.includes('r.leg'))) {
        targets.add('rLeg');
        targets.add('lLeg');
      } else {
        if (low.includes('r.leg') || low.includes('right leg')) targets.add('rLeg');
        if (low.includes('l.leg') || low.includes('left leg')) targets.add('lLeg');
      }
      if (targets.size === 0) targets.add('torso');
    }
    for (const loc of targets) {
      out[loc].avTotal += Math.max(0, Math.round(Number(a.avTotal) || 0));
      out[loc].avBlunt += Math.max(0, Math.round(Number(a.avBlunt) || 0));
      out[loc].items.push(a.name);
    }
  }
  return out;
}

/**
 * TimeLords / SpaceTime Native Tech Level familiarity penalty:
 * Operating weapons, armor, or gear above a character's native TL incurs a
 * difficulty penalty (−2 per TL above native TL by default, capped at −12).
 */
export function calcSpaceTimeTlPenalty(
  charTechLevel: number | undefined,
  itemTechLevel: number | undefined
): {
  isHigherTl: boolean;
  tlDelta: number;
  rollPenalty: number;
  label: string;
} {
  const cTl = Number.isFinite(Number(charTechLevel)) ? Math.round(Number(charTechLevel)) : 10;
  const iTl = Number.isFinite(Number(itemTechLevel)) ? Math.round(Number(itemTechLevel)) : cTl;
  const delta = iTl - cTl;
  if (delta <= 0) {
    return { isHigherTl: false, tlDelta: 0, rollPenalty: 0, label: '' };
  }
  const rollPenalty = -Math.min(12, delta * 2);
  return {
    isHigherTl: true,
    tlDelta: delta,
    rollPenalty,
    label: `TL ${iTl} > Native TL ${cTl} (${rollPenalty} unfamiliar tech)`,
  };
}

/** Full SpaceTime / TimeLords Character Derived Calculation Engine */
export function calcSpaceTimeCharacter(
  ch: SpaceTimeCharacter,
  opts?: { extraCarriedMassKg?: number }
): STDerived {
  // 1. Combine Lethal + Bruise Impairment Matrices, separate Global (head/torso/all) vs Localized Limbs, & flag Unusable (<= -20, p. 61)
  const combinedImpairments = createEmptyImpairments();
  const impairmentTotals: Record<STImpairStatKey, number> = {
    INT: 0,
    DEX: 0,
    STR: 0,
    STA: 0,
    RUN: 0,
    SKILL: 0,
  };
  const globalImpairments: Record<STImpairStatKey, number> = {
    INT: 0,
    DEX: 0,
    STR: 0,
    STA: 0,
    RUN: 0,
    SKILL: 0,
  };
  const GLOBAL_IMPAIR_LOCS = new Set<STImpairLocKey>(['head', 'torso', 'all']);
  const unusableLocations: Record<STImpairLocKey, boolean> = {
    head: false,
    rArm: false,
    lArm: false,
    torso: false,
    rLeg: false,
    lLeg: false,
    all: false,
  };
  const hasSeparateMatrices = Boolean(ch.lethalImpairments || ch.bruiseImpairments);
  for (const loc of ST_IMPAIR_LOCS) {
    let worstInRow = 0;
    const isGlobalLoc = GLOBAL_IMPAIR_LOCS.has(loc.key);
    for (const st of ST_IMPAIR_STATS) {
      const val = hasSeparateMatrices
        ? (Number(ch.lethalImpairments?.[loc.key]?.[st]) || 0) +
          (Number(ch.bruiseImpairments?.[loc.key]?.[st]) || 0)
        : Number(ch.impairments?.[loc.key]?.[st]) || 0;
      combinedImpairments[loc.key][st] = val;
      impairmentTotals[st] += val;
      if (isGlobalLoc) globalImpairments[st] += val;
      if (val < worstInRow) worstInRow = val;
    }
    unusableLocations[loc.key] = worstInRow <= -20;
  }
  const limbImpairments: Record<'rArm' | 'lArm' | 'rLeg' | 'lLeg', Record<STImpairStatKey, number>> = {
    rArm: { ...combinedImpairments.rArm },
    lArm: { ...combinedImpairments.lArm },
    rLeg: { ...combinedImpairments.rLeg },
    lLeg: { ...combinedImpairments.lLeg },
  };
  // Running speed is impaired by global torso/all RUN wounds AND either leg's RUN wounds (SpaceTime p. 61)
  const runningImpairment =
    globalImpairments.RUN + combinedImpairments.rLeg.RUN + combinedImpairments.lLeg.RUN;

  // 2. Effective attributes & aptitudes (Global Impairments via UMC p. 61 + Stamina Loss p. 27 + Full-Attribute Trait modifiers)
  // NOTE: Specific Attribute Aspects (PER_sight, STR_custom, etc.) NEVER mutate effectiveAttrs or aptitudes.
  const healthyAttrs = {} as Record<STAttrKey, number>;
  const effectiveAttrs = {} as Record<STAttrKey, number>;
  const aptitudes = {} as Record<STAttrKey, number>;
  const basePlusAdjAttrs = {} as Record<STAttrKey, number>;
  const traitAttrDeltas: Record<STAttrKey, number> = {
    STR: 0, DEX: 0, CON: 0, INT: 0, WIL: 0, BRV: 0, PER: 0, APP: 0, STA: 0, POW: 0,
  };
  const rawAttrAspects: Omit<STAttrAspectAttachment, 'effectiveValue' | 'effectiveApt'>[] = [];
  for (const tr of ch.traits || []) {
    const tColor = tr.highlightColor || '#16a34a';
    for (const mod of tr.modifiers || []) {
      const delta = Math.round(Number(mod.delta) || 0);
      if (!mod.target || delta === 0) continue;
      if (ST_ATTR_KEYS.includes(mod.target as STAttrKey)) {
        const ak = mod.target as STAttrKey;
        traitAttrDeltas[ak] = (traitAttrDeltas[ak] || 0) + delta;
      } else {
        const parentAttr = getSTParentAttrForTarget(mod.target);
        if (parentAttr) {
          const meta = ST_ATTR_ASPECT_FLAT.find((o) => o.target === mod.target);
          rawAttrAspects.push({
            id: mod.id || `${tr.id}_${mod.target}`,
            sourceId: tr.id,
            sourceName: tr.name || 'Trait',
            parentAttr,
            target: mod.target,
            label: mod.customLabel?.trim() || meta?.shortLabel || mod.target,
            delta,
            color: tColor,
            allowForSkills: mod.allowForSkills !== false,
          });
        }
      }
    }
  }

  let apSpentAttrs = 0;
  const staminaLoss = Math.max(0, Math.round(Number(ch.staminaLoss) || 0));
  const drugImp = Math.max(0, Math.round(Number(ch.drugImpairment) || 0));
  const powerBurned = Math.max(0, Math.round(Number(ch.powerBurned) || 0));
  const brainImplantBonus = ch.cyberspace?.hasBrainImplant ? 2 : 0;
  const envSurv = calcEnvAndSurvivalPenalties(ch.environment, ch.survival);

  for (const k of ST_ATTR_KEYS) {
    const entry = ch.attrs[k] || { base: 0, adj: 0, bank: 0 };
    const basePlusAdj = Math.max(0, Math.round(entry.base + entry.adj));
    basePlusAdjAttrs[k] = basePlusAdj;
    const cyberBonus = k === 'INT' ? brainImplantBonus : 0;
    const healthy = Math.max(0, Math.round(basePlusAdj + (traitAttrDeltas[k] || 0) + cyberBonus));
    healthyAttrs[k] = healthy;
    // SpaceTime p. 27: Each point of Stamina loss gives -1 directly to STA, STR, and all Skills
    const extraStaPen = k === 'STA' ? envSurv.envStaPenalty + envSurv.survivalStaPenalty : 0;
    const afterStamina = Math.max(0, healthy - (k === 'STA' || k === 'STR' ? staminaLoss : 0) - extraStaPen);
    // SpaceTime pp. 61, 122: Global impairments (head/torso/all) apply as UMC modifiers (-20+ = unusable -> 0)
    const globalImpMod =
      k === 'INT' || k === 'DEX' || k === 'STR' || k === 'STA'
        ? globalImpairments[k]
        : 0;
    const eff = stApplyImpairmentUmc(afterStamina, globalImpMod);
    effectiveAttrs[k] = eff;
    aptitudes[k] = stAptitude(eff);
    apSpentAttrs += stAttrCost(entry.base) + Math.max(0, Math.round(entry.bank || 0));
  }
  const availablePower = Math.max(0, effectiveAttrs.POW - powerBurned);

  const attrAspects: Record<STAttrKey, STAttrAspectAttachment[]> = {
    STR: [], DEX: [], CON: [], INT: [], WIL: [], BRV: [], PER: [], APP: [], STA: [], POW: [],
  };
  for (const rawAtt of rawAttrAspects) {
    const effVal = Math.max(0, Math.round((effectiveAttrs[rawAtt.parentAttr] || 0) + rawAtt.delta));
    attrAspects[rawAtt.parentAttr].push({
      ...rawAtt,
      effectiveValue: effVal,
      effectiveApt: stAptitude(effVal),
    });
  }
  const staminaSkillPenalty = -staminaLoss;
  const globalSkillAndDrugImp = globalImpairments.SKILL - drugImp;
  const totalSkillUmcMod =
    globalSkillAndDrugImp + envSurv.envSkillPenalty + envSurv.survivalSkillPenalty;
  const totalSkillPenalty = totalSkillUmcMod - staminaLoss;

  // 3. Height & Weight (SpaceTime pp. 20-22 & TimeLords p. 36)
  const tableHw = stHeightWeightFromTable(
    ch.heightRoll,
    ch.heightMod,
    ch.attrs.STR?.base ?? 10,
    ch.weightMod,
    ch.sex || 'unspecified',
    ch.origin || 'earth'
  );
  const heightCm =
    ch.customHeightCm && ch.customHeightCm > 0 ? Math.round(ch.customHeightCm) : tableHw.heightCm;
  const baseWeightKg =
    ch.customHeightCm && ch.customHeightCm > 0
      ? stLookupWeightForHeightStr(heightCm, ch.attrs.STR?.base ?? 10)
      : tableHw.baseWeightKg;
  const weightKg =
    ch.customWeightKg && ch.customWeightKg > 0
      ? Math.round(ch.customWeightKg)
      : ch.customHeightCm && ch.customHeightCm > 0
        ? stLookupWeightForHeightStr(heightCm, Math.max(1, (ch.attrs.STR?.base ?? 10) + tableHw.clampedWeightMod))
        : tableHw.weightKg;

  // Height mod costs 1 AP or SP per ±1 (p. 21)
  const hCost = Math.abs(Math.round(ch.heightMod || 0));
  const apSpentHeight = ch.heightPool === 'A' ? hCost : 0;
  const spSpentHeight = ch.heightPool === 'S' ? hCost : 0;

  // Weight Disadvantage (p. 22): -2..+2 STR column shift GRANTS +5 AP or +5 SP per column
  const wBonus = Math.abs(tableHw.clampedWeightMod) * 5;
  const apWeightBonus = ch.weightPool === 'A' ? wBonus : 0;
  const spWeightBonus = ch.weightPool === 'S' ? wBonus : 0;

  const apSpentHeightWeight = apSpentHeight - apWeightBonus;
  const spSpentHeightWeight = spSpentHeight - spWeightBonus;

  // Heavier shifts (weightMod > 0) add permanent encumbrance equal to newWeight - baseWeight
  const permanentWeightEncumbranceKg =
    tableHw.clampedWeightMod > 0 ? Math.max(0, weightKg - baseWeightKg) : 0;

  // 4. Static Body Points & Bruise Points thresholds (never subtracted for damage)
  const baseBp = stBodyPoints(weightKg);
  const bodyPoints = Math.max(1, baseBp + Math.round(Number(ch.bpMod) || 0));
  const bruisePoints = Math.max(1, baseBp + Math.round(Number(ch.brMod) || 0));

  // 5. Carried Mass & Encumbrance (SpaceTime pp. 22, 24, 69, 74)
  const healthyMaxLiftKg = Math.max(1, healthyAttrs.STR * healthyAttrs.STR);
  const healthyFreeCarryKg = Math.round(healthyMaxLiftKg * 0.1 * 10) / 10;
  const maxLiftKg = effectiveAttrs.STR > 0 ? effectiveAttrs.STR * effectiveAttrs.STR : 0;
  const freeCarryKg = effectiveAttrs.STR > 0 ? Math.round(maxLiftKg * 0.1 * 10) / 10 : 0;
  let gearCarriedMassKg = 0;
  let wornArmorMassKg = 0;
  let totalEquipmentCostCr = 0;
  let unloggedEquipmentCostCr = 0;

  for (const w of ch.rangedWeapons || []) {
    const c = Number(w.costCr) || 0;
    totalEquipmentCostCr += c;
    if (!w.paidViaWallet) unloggedEquipmentCostCr += c;
    if (getSTCarryState(w) !== 'stowed') {
      const spareMags = Math.max(0, Math.round(Number(w.spareMags) || 0));
      gearCarriedMassKg += (Number(w.massKg) || 0) + spareMags * (Number(w.clipMassKg) || 0);
    }
  }
  for (const w of ch.hthWeapons || []) {
    const c = Number(w.costCr) || 0;
    totalEquipmentCostCr += c;
    if (!w.paidViaWallet) unloggedEquipmentCostCr += c;
    if (getSTCarryState(w) !== 'stowed') gearCarriedMassKg += Number(w.massKg) || 0;
  }
  for (const a of ch.armors || []) {
    const c = Number(a.costCr) || 0;
    totalEquipmentCostCr += c;
    if (!a.paidViaWallet) unloggedEquipmentCostCr += c;
    const st = getSTCarryState(a);
    if (st !== 'stowed') {
      const m = Number(a.massKg) || 0;
      gearCarriedMassKg += m;
      if (st === 'equipped') wornArmorMassKg += m;
    }
  }
  for (const g of ch.equipment || []) {
    const c = Number(g.costCr) || 0;
    totalEquipmentCostCr += c;
    if (!g.paidViaWallet) unloggedEquipmentCostCr += c;
    if (getSTCarryState(g) !== 'stowed') gearCarriedMassKg += Number(g.massKg) || 0;
  }
  for (const e of ch.enhancements || []) {
    const c = Number(e.costCr) || 0;
    totalEquipmentCostCr += c;
    if (!e.paidViaWallet) unloggedEquipmentCostCr += c;
  }
  const extraCarriedMassKg = Math.max(0, Number(opts?.extraCarriedMassKg) || 0);
  gearCarriedMassKg = Math.round((gearCarriedMassKg + extraCarriedMassKg) * 100) / 100;
  wornArmorMassKg = Math.round(wornArmorMassKg * 100) / 100;
  const carriedMassKg = Math.round((gearCarriedMassKg + permanentWeightEncumbranceKg) * 100) / 100;
  const activeGravityG = ch.environment?.applyToSheet
    ? Math.max(0, Number(ch.environment.gravityG ?? 1))
    : 1.0;
  const effectiveCarriedMassKg = Math.round(carriedMassKg * activeGravityG * 100) / 100;
  const effectiveWornArmorKg = Math.round(wornArmorMassKg * activeGravityG * 100) / 100;

  // When effective STR is 0 (globally incapacitated from torso/all -20+), avoid dividing by 0.1kg into fake -84 Speed penalties
  const excessMass = maxLiftKg > 0 ? Math.max(0, effectiveCarriedMassKg - freeCarryKg) : 0;
  const stepKg = maxLiftKg > 0 ? Math.max(0.1, maxLiftKg * 0.1) : 1;
  const encumbranceSteps = maxLiftKg > 0 && excessMass > 0 ? Math.ceil(excessMass / stepKg) : 0;
  // Optional Armor vs. Speed (p. 69): worn armor mass incurs -4 per 10%(u) instead of -2 (an extra -2 per 10%(u) of worn armor)
  const armorSteps =
    maxLiftKg > 0 && ch.armorVsSpeedRule && effectiveWornArmorKg > 0
      ? Math.ceil(effectiveWornArmorKg / stepKg)
      : 0;
  const armorSpeedExtraPenalty = ch.armorVsSpeedRule ? armorSteps * 2 : 0;
  const encumbranceSpeedPenalty = encumbranceSteps * 2 + armorSpeedExtraPenalty;

  // 6. Speed & Actions (SpaceTime pp. 22, 42 — dynamically reflects Impairments, Encumbrance, & Exhaustion)
  const physicalSpeedUnimpaired = Math.max(
    1,
    Math.floor((healthyAttrs.STR + healthyAttrs.DEX) / 2)
  );
  const physicalSpeedBase = Math.max(
    1,
    Math.floor((effectiveAttrs.STR + effectiveAttrs.DEX) / 2)
  );
  const exhausted = staminaLoss > 0 && effectiveAttrs.STA <= 0;
  // Stamina loss already drops STR by -staminaLoss (affecting physicalSpeedBase); add exhaustion flag penalty only at 0 STA
  const staminaSpeedPenalty = exhausted ? 2 : 0;
  const physicalSpeedEff = Math.max(
    1,
    physicalSpeedBase - encumbranceSpeedPenalty - staminaSpeedPenalty
  );
  const mentalSpeed = Math.max(1, effectiveAttrs.INT);
  const { phases: activePhases, offPhaseMod } = stActionsForSpeed(
    physicalSpeedEff,
    ch.skillCostMode === 'timelords_2e'
  );
  // SpaceTime pp. 35, 70 / TimeLords 2e pp. 23, 30, 82, 138:
  // Normal unencumbered human base running speed is 9 m/s, +1 m/s per 5 pts(d) of Running skill (cap 13 m/s),
  // reduced by -1 m/s per 10%(u) encumbrance step (and exhaustion / RUN UMC impairments).
  const runningSkillLevel = (ch.skills || []).reduce((mx, s) => {
    if (s.isSpecific) return mx;
    const abbr = (s.abbr || /\[([^\]]+)\]/.exec(s.name || '')?.[1] || '').trim().toUpperCase();
    const clean = (s.name || '').replace(/\([^)]*\)/g, '').replace(/\[[^\]]*\]/g, '').trim().toLowerCase();
    if (abbr === 'RUNN' || clean === 'running' || clean.startsWith('running ')) {
      return Math.max(mx, s.level || 0);
    }
    return mx;
  }, 0);
  const runningSkillBonusMs = Math.min(4, Math.floor(runningSkillLevel / 5));
  const encumbranceRunPenalty = encumbranceSteps + (ch.armorVsSpeedRule ? armorSteps : 0);
  const runningSpeedBase =
    effectiveAttrs.STR <= 0
      ? 0
      : Math.max(
          0,
          Math.min(13, 9 + runningSkillBonusMs) - encumbranceRunPenalty - staminaSpeedPenalty
        );
  const runningSpeedMs =
    effectiveAttrs.STR <= 0 || runningImpairment <= -20 || runningSpeedBase <= 0
      ? 0
      : Math.max(1, stApplyImpairmentUmc(runningSpeedBase, runningImpairment));

  // 7. Traits & Disadvantage Category Cap Tracking (ST pp. 22-23 / TL pp. 38-40)
  let apSpentTraits = 0;
  let spSpentTraits = 0;
  const disadCategoryTotals: Record<STDisadCategory, number> = {
    weight: Math.abs(tableHw.clampedWeightMod) * 5,
    attr_max: 0,
    handicap: 0,
    psych: 0,
    enemy: 0,
    friends: 0,
    advantage: 0,
    other: 0,
  };
  for (const tr of ch.traits || []) {
    const v = Math.round(Number(tr.value) || 0);
    if (tr.pool === 'S') spSpentTraits += v;
    else apSpentTraits += v;
    if (v < 0) {
      const cat: STDisadCategory = tr.category || 'other';
      disadCategoryTotals[cat] = (disadCategoryTotals[cat] || 0) + Math.abs(v);
    } else if (v > 0) {
      disadCategoryTotals.advantage += v;
    }
  }
  for (const enh of ch.enhancements || []) {
    apSpentTraits += Math.round(Number(enh.apCost) || 0);
    spSpentTraits += Math.round(Number(enh.spCost) || 0);
  }
  const PSYCH_TRAIT_RE =
    /impuls|overconfid|stubborn|phobia|fear|coward|fanatic|paranoi|compuls|honest|greed|venge|bloodlust|berserk|temper|arrogant|shy|guilt|delusion|addict|obsess|pacif|code of|oath|vow|jealous|bully|sadis|glutton|lecher|miser|klepto|pyro|agoraphob|claustrophob|acrophob/i;
  const psychWilReminders: STPsychWilReminder[] = [];
  for (const tr of ch.traits || []) {
    const v = Math.round(Number(tr.value) || 0);
    if (v < 0 && (tr.category === 'psych' || PSYCH_TRAIT_RE.test(tr.name || ''))) {
      const penalty = Math.abs(v);
      const umcDelta = stUmcDelta(effectiveAttrs.WIL, penalty);
      const targetRoll = Math.max(1, effectiveAttrs.WIL - umcDelta);
      psychWilReminders.push({
        traitId: tr.id,
        name: tr.name,
        penalty,
        umcDelta,
        wilValue: effectiveAttrs.WIL,
        targetRoll,
        ruleNote: `UMC −${penalty} (${penalty * 5}% → −${umcDelta} from WIL ${effectiveAttrs.WIL}): Roll 1d20 ≤ ${targetRoll} (20 always fails, ST pp. 22, 31 / TL pp. 34, 39)`,
      });
    }
  }
  const isTimeLords = ch.skillCostMode === 'timelords_2e';
  const disadCapViolations: string[] = [];
  const capForCat = (cat: STDisadCategory): number | null => {
    if (cat === 'advantage') return null;
    if (cat === 'weight') return 10; // ±2 cols × 5 (ST p. 22 / TL p. 39)
    if (cat === 'attr_max') return isTimeLords ? 10 : 20; // TL p. 39 max 10 AP/SP; ST p. 22 max 20 AP/SP
    if (cat === 'friends') return 40; // TL p. 40 Permanent 2× max 40 AP/SP
    if (cat === 'other') return null; // Age in TL can grant up to +56 AP / +420 SP
    return 20;
  };
  (['weight', 'attr_max', 'handicap', 'psych', 'enemy', 'friends', 'other'] as STDisadCategory[]).forEach((cat) => {
    const cap = capForCat(cat);
    if (cap !== null && disadCategoryTotals[cat] > cap) {
      disadCapViolations.push(
        `${ST_DISAD_CATEGORY_INFO[cat].label}: ${disadCategoryTotals[cat]} pts (exceeds ${
          isTimeLords ? 'TimeLords 2e' : 'SpaceTime'
        } ${cap} AP/SP cap)`
      );
    }
  });
  // TimeLords 2e p. 38: Advantages must be bought with AP ONLY
  if (isTimeLords) {
    for (const tr of ch.traits || []) {
      if (tr.value > 0 && tr.pool === 'S') {
        disadCapViolations.push(
          `"${tr.name || 'Advantage'}" uses SP — TimeLords 2e Advantages (p. 38) must be bought with AP ONLY`
        );
      }
    }
  }
  const ATTR_CAP_RE_A = /\b(STR|DEX|CON|INT|WIL|BRV|PER|APP|STA|POW)\b[^0-9]*max(?:imum)?\s*[:=]?\s*(\d+)/i;
  const ATTR_CAP_RE_B = /(\d+)\s*max(?:imum)?\s*(?:on|for)?\s*\b(STR|DEX|CON|INT|WIL|BRV|PER|APP|STA|POW)\b/i;
  for (const tr of ch.traits || []) {
    if ((tr.category || 'other') === 'attr_max' && tr.value < 0) {
      const mA = ATTR_CAP_RE_A.exec(tr.name || '');
      const mB = !mA ? ATTR_CAP_RE_B.exec(tr.name || '') : null;
      const ak = (mA ? mA[1] : mB ? mB[2] : '')?.toUpperCase() as STAttrKey;
      const capNum = Number(mA ? mA[2] : mB ? mB[1] : NaN);
      if (ak && ST_ATTR_KEYS.includes(ak) && Number.isFinite(capNum)) {
        const curBase = ch.attrs[ak]?.base ?? 0;
        const curAug = basePlusAdjAttrs[ak] ?? curBase;
        if (curBase > capNum) {
          disadCapViolations.push(
            `${ak} Base (${curBase}) exceeds Attribute Max cap (${capNum}) from "${tr.name}"`
          );
        } else if (curAug > capNum) {
          disadCapViolations.push(
            `${ak} Augmented (${curAug}) exceeds permanent Attribute Max cap (${capNum}) from "${tr.name}"`
          );
        }
      }
    }
  }

  // 8. Skills, Related & Closely Related Discounts, Derived Unbought Skills, Specific Skills, Illiterate refund, Martial Arts & Quick Init
  const skillsList = ch.skills || [];
  const skillById = new Map<string, STSkill>();
  for (const sk of skillsList) skillById.set(sk.id, sk);

  // Build deterministic metadata for every non-specific skill (using creation attrs base + adj so in-play impairments don't mutate SP!)
  type SkillMeta = {
    sk: STSkill;
    origIdx: number;
    govAttrs: STAttrKey[];
    isNoGovAttr: boolean;
    isNoAptitude: boolean;
    apt: number;
    relSpec?: STRelationSkillDef;
    closeGroup?: STCloseGroup;
    family?: STRelatedFamily;
    isLanguage: boolean;
    isLinguistics: boolean;
    boughtAboveStart: boolean;
    labelShort: string;
  };
  const metas: SkillMeta[] = skillsList.map((sk, origIdx) => {
    const isNoGovAttr = Boolean(sk.noGovAttr) || /\bmatrix operation\b/i.test(sk.name || '');
    const isNoAptitude =
      isNoGovAttr ||
      Boolean(sk.noAptitude) ||
      /\bwounding\b|\(woun\)|\[woun\]/i.test(sk.name || '');
    const govAttrs = isNoGovAttr ? [] : getSkillGovAttrs(sk);
    const baseApt =
      sk.isSpecific || isNoAptitude || govAttrs.length === 0
        ? 0
        : Math.max(...govAttrs.map((a) => stAptitude(basePlusAdjAttrs[a] ?? 10)));
    const apt =
      sk.isSpecific || isNoAptitude
        ? 0
        : !sk.isCatalog && sk.customApt !== undefined && sk.customApt !== null
          ? Math.max(0, Math.round(sk.customApt))
          : baseApt;
    const relSpec =
      sk.isSpecific || isNoGovAttr || isNoAptitude
        ? undefined
        : findSkillRelationSpec(sk.name, sk.abbr, govAttrs, sk.isFreeNative);
    const isLanguage = isSpokenLanguageSkill(sk.name, sk.abbr, sk.isFreeNative) || Boolean(relSpec?.isLanguage);
    const isLinguistics = isLinguisticsSkill(sk.name, sk.abbr) || Boolean(relSpec?.isLinguistics);
    const closeGroup = relSpec?.closeGroup;
    const family = closeGroup ? ST_CLOSE_TO_FAMILY[closeGroup] : undefined;
    const ab = (sk.abbr || /\[([^\]]+)\]/.exec(sk.name || '')?.[1] || '').trim().toUpperCase();
    const cleanNm = (sk.name || '').replace(/\[[^\]]*\]/g, '').replace(/\([^)]*\)/g, '').trim();
    return {
      sk,
      origIdx,
      govAttrs,
      isNoGovAttr,
      isNoAptitude,
      apt,
      relSpec,
      closeGroup,
      family,
      isLanguage,
      isLinguistics,
      boughtAboveStart: false,
      labelShort: ab ? `${ab} ${sk.level}` : `${cleanNm} ${sk.level}`,
    };
  });

  // Deterministic ordering: highest level descending, then sheet array order ascending, then id ascending.
  // A skill may ONLY receive Closely Related / Related bonuses from qualifying skills ranked strictly ahead of it,
  // preventing circular self-discounts (e.g., BRWL 12 vs WRTS 12) and preventing chaining from derived/0-SP skills.
  const orderedNonSpecMetas = metas
    .filter((m) => !m.sk.isSpecific)
    .sort(
      (a, b) =>
        b.sk.level - a.sk.level ||
        a.origIdx - b.origIdx ||
        a.sk.id.localeCompare(b.sk.id)
    );

  const skillBreakdown: Record<string, STDerivedSkill> = {};
  const qualifyingGranters: SkillMeta[] = [];
  const ownedCatalogIds = new Set<string>();

  for (const m of orderedNonSpecMetas) {
    if (m.relSpec && !m.isLanguage) ownedCatalogIds.add(m.relSpec.catalogId);
    if (m.isLanguage) {
      const exactLang = ST_RELATION_SKILLS.find(
        (s) =>
          s.isLanguage &&
          (s.name.toLowerCase() ===
            (m.sk.name || '').replace(/\[[^\]]*\]/g, '').replace(/\([^)]*\)/g, '').trim().toLowerCase() ||
            (m.sk.abbr && (s.abbr === m.sk.abbr.toUpperCase() || s.tlAbbr === m.sk.abbr.toUpperCase())))
      );
      if (exactLang) ownedCatalogIds.add(exactLang.catalogId);
    }

    let closelyBase = 0;
    let closelySrc: SkillMeta | null = null;
    let relatedBase = 0;
    let relatedSrc: SkillMeta | null = null;

    if (!m.isNoGovAttr && !m.isNoAptitude && m.closeGroup && m.family) {
      for (const src of qualifyingGranters) {
        // Languages rule: spoken languages never grant/receive discounts from other languages or other academic skills;
        // ONLY Linguistics [LING] grants a one-way Closely Related base of ceil(LING / 2) to languages!
        if (m.isLanguage) {
          if (src.isLinguistics) {
            const cb = Math.ceil(src.sk.level / 2);
            if (cb > closelyBase) {
              closelyBase = cb;
              closelySrc = src;
            }
          }
          continue;
        }
        // Spoken languages never grant to non-language skills (including LING)
        if (src.isLanguage) continue;
        // Avoid self-relation with duplicate entries of the same canonical catalog skill
        if (m.relSpec && src.relSpec && m.relSpec.catalogId === src.relSpec.catalogId) continue;

        if (src.closeGroup === m.closeGroup) {
          const cb = Math.max(m.apt + 1, Math.ceil(src.sk.level / 2));
          if (cb > closelyBase) {
            closelyBase = cb;
            closelySrc = src;
          }
        } else if (src.family === m.family && src.sk.level >= 2 * m.apt) {
          const rb = m.apt + 1;
          if (rb > relatedBase) {
            relatedBase = rb;
            relatedSrc = src;
          }
        }
      }
    }

    const useClosely = closelyBase > 0 && closelyBase >= relatedBase && closelyBase > m.apt;
    const useRelated = !useClosely && relatedBase > m.apt;
    const relInput: STSkillRelationDiscountInput | undefined = useClosely
      ? {
          relationType: 'closely_related',
          grantedBySkillId: closelySrc?.sk.id,
          grantedBySkillName: closelySrc?.labelShort,
          closelyBase,
          relatedBase: relatedBase > 0 ? relatedBase : undefined,
        }
      : useRelated
        ? {
            relationType: 'related',
            grantedBySkillId: relatedSrc?.sk.id,
            grantedBySkillName: relatedSrc?.labelShort,
            closelyBase: closelyBase > 0 ? closelyBase : undefined,
            relatedBase,
          }
        : undefined;

    const res = calcSpaceTimeSkillCost(
      m.sk,
      basePlusAdjAttrs,
      ch.skillCostMode,
      ch.useOptionalDiff,
      null,
      Boolean(ch.illiterate),
      relInput
    );
    skillBreakdown[m.sk.id] = res;

    // A skill qualifies to grant to strictly lower-ranked / unbought skills ONLY if actually bought above its starting baseline
    // (and not a spoken language; LING qualifies when bought above its startLevel).
    if (
      !m.isNoGovAttr &&
      !m.isNoAptitude &&
      m.closeGroup &&
      !m.isLanguage &&
      m.sk.level > res.startLevel &&
      m.sk.level > 0
    ) {
      m.boughtAboveStart = true;
      qualifyingGranters.push(m);
    }
  }

  // Compute SP costs for Specific skills + sum total SP + collect combat/MA/COSC stats
  let spSpentSkills = 0;
  let martialArtsLevel = 0;
  let ownedComputerSkillLevel = 0;
  let bestCombatSkill: STSkill | null = null;

  for (const sk of skillsList) {
    if (sk.isSpecific) {
      const parentSkill = sk.parentSkillId ? skillById.get(sk.parentSkillId) || null : null;
      const res = calcSpaceTimeSkillCost(
        sk,
        basePlusAdjAttrs,
        ch.skillCostMode,
        ch.useOptionalDiff,
        parentSkill,
        Boolean(ch.illiterate)
      );
      skillBreakdown[sk.id] = res;
    }
    spSpentSkills += skillBreakdown[sk.id]?.spCost ?? 0;

    const lower = (sk.name || '').toLowerCase();
    const skAbbrUp = (sk.abbr || /\[([^\]]+)\]/.exec(sk.name || '')?.[1] || '').trim().toUpperCase();
    if ((lower.includes('martial art') || skAbbrUp === 'MRTS') && !sk.isSpecific) {
      martialArtsLevel = Math.max(martialArtsLevel, sk.level);
    }
    if ((lower.includes('computer science') || skAbbrUp === 'COSC') && !sk.isSpecific) {
      ownedComputerSkillLevel = Math.max(ownedComputerSkillLevel, sk.level);
    }
    // Only consider actual combat skills unless the user explicitly pinned initSkillId
    if (sk.id === ch.initSkillId) {
      bestCombatSkill = sk;
    } else if (ch.initSkillId == null && isSTCombatSkill(sk)) {
      if (!bestCombatSkill || sk.level > bestCombatSkill.level) {
        bestCombatSkill = sk;
      }
    }
  }

  // Surface derived/unbought Closely Related & Related skills (0 SP) for active sheet & downstream lookups
  const derivedSkills: STDerivedUnboughtSkill[] = [];
  if (qualifyingGranters.length > 0) {
    for (const def of ST_RELATION_SKILLS) {
      const available = isTimeLords ? Boolean(def.tl) : Boolean(def.st);
      if (!available) continue;
      if (ownedCatalogIds.has(def.catalogId)) continue;
      // Also check if user has a matching custom-named language (e.g. English matching Anglic / English)
      if (def.isLanguage && metas.some((m) => m.isLanguage && def.catalogId === 'sk_angl' && /english|anglic/i.test(m.sk.name || ''))) {
        continue;
      }
      const attrs = isTimeLords && def.tlAttrs ? def.tlAttrs : def.attrs;
      const diff = isTimeLords && def.tlDiff !== undefined ? def.tlDiff : def.diff;
      const abbr = isTimeLords && def.tlAbbr ? def.tlAbbr : def.abbr;
      const apt = Math.max(...attrs.map((a) => stAptitude(basePlusAdjAttrs[a] ?? 10)));
      const family = ST_CLOSE_TO_FAMILY[def.closeGroup];

      let closelyBase = 0;
      let closelySrc: SkillMeta | null = null;
      let relatedBase = 0;
      let relatedSrc: SkillMeta | null = null;

      for (const src of qualifyingGranters) {
        if (def.isLanguage) {
          if (src.isLinguistics) {
            const cb = Math.ceil(src.sk.level / 2);
            if (cb > closelyBase) {
              closelyBase = cb;
              closelySrc = src;
            }
          }
          continue;
        }
        if (src.isLanguage) continue;
        if (src.closeGroup === def.closeGroup) {
          const cb = Math.max(apt + 1, Math.ceil(src.sk.level / 2));
          if (cb > closelyBase) {
            closelyBase = cb;
            closelySrc = src;
          }
        } else if (src.family === family && src.sk.level >= 2 * apt) {
          const rb = apt + 1;
          if (rb > relatedBase) {
            relatedBase = rb;
            relatedSrc = src;
          }
        }
      }

      const useClosely = closelyBase > apt && closelyBase >= relatedBase;
      const useRelated = !useClosely && relatedBase > apt;
      if (!useClosely && !useRelated) continue;
      const derivedLevel = useClosely ? closelyBase : relatedBase;
      const src = (useClosely ? closelySrc : relatedSrc)!;
      derivedSkills.push({
        catalogId: def.catalogId,
        name: def.name,
        abbr,
        govAttrs: attrs,
        closeGroup: def.closeGroup,
        family,
        apt,
        skillDiff: diff,
        level: derivedLevel,
        effectiveLevel: stApplyLiveSkillPenalties(derivedLevel, staminaLoss, totalSkillUmcMod),
        relationType: useClosely ? 'closely_related' : 'related',
        grantedBySkillId: src.sk.id,
        grantedBySkillName: src.labelShort,
        grantedBySkillLevel: src.sk.level,
        spCost: 0,
        requiresReading: def.requiresReading,
      });
    }
    derivedSkills.sort(
      (a, b) =>
        b.level - a.level ||
        (a.relationType === b.relationType ? 0 : a.relationType === 'closely_related' ? -1 : 1) ||
        a.name.localeCompare(b.name)
    );
  }
  const derivedCosc = derivedSkills.find((ds) => ds.catalogId === 'sk_cosc');
  const computerSkillLevel = Math.max(ownedComputerSkillLevel, derivedCosc?.level ?? 0);

  // SpaceTime p. 37 Illiterate refund: half the cost of buying level 14 native language (+0)
  let apIlliterateRefund = 0;
  let spIlliterateRefund = 0;
  if (ch.illiterate) {
    const intApt = stAptitude(basePlusAdjAttrs.INT);
    const intMod = ch.useOptionalDiff ? stAttrCostMod(basePlusAdjAttrs.INT) : 0;
    const eff14 = Math.max(0, 14 + intMod);
    const nativeCost14 = Math.max(0, eff14 * eff14 - intApt * intApt);
    const refund = Math.floor(nativeCost14 / 2);
    if (ch.illiteratePool === 'A') apIlliterateRefund = refund;
    else spIlliterateRefund = refund;
  }

  const initSkill =
    (ch.initSkillId ? ch.skills.find((s) => s.id === ch.initSkillId) : null) || bestCombatSkill;
  const initSkillHealthy = initSkill ? initSkill.level : stAptitude(healthyAttrs.DEX);
  const initSkillLive = stApplyLiveSkillPenalties(
    initSkillHealthy,
    staminaLoss,
    totalSkillUmcMod
  );
  // SpaceTime p. 47 / TimeLords p. 57: Initiative = avg(d) = floor((Phys Speed + Skill) / 2) + mod
  const quickInitHealthy =
    Math.floor((physicalSpeedUnimpaired + initSkillHealthy) / 2) + (ch.initiativeMod || 0);
  const quickInitValue =
    Math.floor((physicalSpeedEff + initSkillLive) / 2) + (ch.initiativeMod || 0);
  const quickInitLabel = (() => {
    if (!initSkill) return 'BASE';
    if (initSkill.abbr && initSkill.abbr.trim()) {
      return initSkill.abbr.trim().toUpperCase().slice(0, 5);
    }
    const bracketAbbr = /\[([A-Za-z0-9/+\-]{2,6})\]/.exec(initSkill.name || '');
    if (bracketAbbr && bracketAbbr[1]) {
      return bracketAbbr[1].toUpperCase().slice(0, 5);
    }
    const stripped = (initSkill.name || '')
      .replace(/\([^)]*\)/g, '')
      .replace(/\[[^\]]*\]/g, '')
      .trim();
    const words = stripped.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w));
    if (words.length === 1) {
      return words[0].replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 4) || 'SKL';
    }
    const initials = words
      .map((w) => w.replace(/[^A-Za-z0-9]/g, '')[0]?.toUpperCase() || '')
      .join('')
      .slice(0, 4);
    return initials || 'SKL';
  })();

  // 9. Unarmed HTH (SpaceTime pp. 24, 33)
  // Martial Arts adds +2 effective STR per level for unarmed Punch/Kick DV; standard unarmed is Class IV.
  const healthyEffStrForHth = healthyAttrs.STR + martialArtsLevel * 2;
  const healthyPunchDv = Math.max(1, Math.floor(healthyEffStrForHth / 2));
  const healthyKickDv = Math.max(1, healthyEffStrForHth);
  const effStrForHth = effectiveAttrs.STR + martialArtsLevel * 2;
  const punchDv = effectiveAttrs.STR > 0 || martialArtsLevel > 0 ? Math.max(1, Math.floor(effStrForHth / 2)) : 0;
  const kickDv = effectiveAttrs.STR > 0 || martialArtsLevel > 0 ? Math.max(1, effStrForHth) : 0;
  const punchClass: STDamageClass = 'IV';
  const kickClass: STDamageClass = 'IV';

  // 9b. Live Character-Modified Weapon Stats (Melee & Ranged — exposing both Healthy and Impaired stats)
  const hthWeaponStats: Record<string, STLiveHthStats> = {};
  for (const w of ch.hthWeapons || []) {
    hthWeaponStats[w.id] = calcSpaceTimeHthLiveStats(
      w,
      healthyAttrs,
      effectiveAttrs,
      physicalSpeedUnimpaired,
      physicalSpeedEff,
      ch.initiativeMod || 0,
      ch.skills || [],
      staminaLoss,
      totalSkillUmcMod,
      derivedSkills
    );
  }
  const rangedWeaponStats: Record<string, STLiveRangedStats> = {};
  for (const w of ch.rangedWeapons || []) {
    rangedWeaponStats[w.id] = calcSpaceTimeRangedLiveStats(
      w,
      healthyAttrs,
      effectiveAttrs,
      physicalSpeedUnimpaired,
      physicalSpeedEff,
      ch.initiativeMod || 0,
      ch.skills || [],
      staminaLoss,
      totalSkillUmcMod,
      isTimeLords,
      derivedSkills
    );
  }

  // 10. Age Integration (Mechanical vs Apparent Age & TimeLords/SpaceTime Points Toggle) & Point Totals
  const resolvedAgingConfig = resolveSTAgingConfig(ch.agingConfig, ch.skillCostMode);
  const parsedAge = parseFloat(String(ch.age ?? '24').replace(/[^0-9.]/g, ''));
  const mechanicalAge = Number.isFinite(parsedAge) && parsedAge >= 0 ? parsedAge : 24;
  let apparentAge: number;
  if (resolvedAgingConfig.apparentAgeOverride !== null) {
    apparentAge = resolvedAgingConfig.apparentAgeOverride;
  } else if (mechanicalAge <= resolvedAgingConfig.ageScaleStart) {
    apparentAge = mechanicalAge;
  } else {
    const rawApp =
      resolvedAgingConfig.ageScaleStart +
      (mechanicalAge - resolvedAgingConfig.ageScaleStart) *
        (resolvedAgingConfig.ageScaleNum / Math.max(1, resolvedAgingConfig.ageScaleDen));
    if (resolvedAgingConfig.ageScaleRounding === 'floor') apparentAge = Math.floor(rawApp);
    else if (resolvedAgingConfig.ageScaleRounding === 'ceil') apparentAge = Math.ceil(rawApp);
    else if (resolvedAgingConfig.ageScaleRounding === 'exact') apparentAge = Math.round(rawApp * 100) / 100;
    else apparentAge = Math.round(rawApp);
  }

  let ageBonusAp = 0;
  let ageBonusSp = 0;
  if (resolvedAgingConfig.countAgeForPoints) {
    const cappedAge =
      resolvedAgingConfig.maxBonusAge > 0 && mechanicalAge > resolvedAgingConfig.maturityAge
        ? Math.min(mechanicalAge, Math.max(resolvedAgingConfig.maturityAge, resolvedAgingConfig.maxBonusAge))
        : mechanicalAge;
    const ageDiff = cappedAge - resolvedAgingConfig.maturityAge;
    ageBonusAp =
      ageDiff >= 0
        ? Math.round(ageDiff * resolvedAgingConfig.apPerYearOver)
        : Math.round(ageDiff * resolvedAgingConfig.apLossPerYearUnder);
    ageBonusSp =
      ageDiff >= 0
        ? Math.round(ageDiff * resolvedAgingConfig.spPerYearOver)
        : Math.round(ageDiff * resolvedAgingConfig.spLossPerYearUnder);
  }
  const agingRollApLoss = (ch.agingRolls || []).reduce(
    (s, r) => s + (r.passed ? 0 : Math.max(0, Math.round(Number(r.apLost) || 0))),
    0
  );
  const agingRollSpLoss = (ch.agingRolls || []).reduce(
    (s, r) => s + (r.passed ? 0 : Math.max(0, Math.round(Number(r.spLost) || 0))),
    0
  );

  const apTraded = Math.max(0, Math.round(ch.apTradedForCr || 0));
  const spTraded = Math.max(0, Math.round(ch.spTradedForCr || 0));
  const apSpentTotal = apSpentAttrs + apSpentHeightWeight + apSpentTraits - apIlliterateRefund + apTraded;
  const spSpentTotal = spSpentSkills + spSpentHeightWeight + spSpentTraits - spIlliterateRefund + spTraded;
  const apAvailable = (ch.startingAp || 0) + ageBonusAp - agingRollApLoss - apSpentTotal;
  const spAvailable = (ch.startingSp || 0) + ageBonusSp - agingRollSpLoss - spSpentTotal;

  // 11. Money & Wallet Ledger (SpaceTime p. 22: Credit Card, Debit Card, Last)
  const totalCreditsCr = (ch.baseCreditsCr ?? 1000) + (apTraded + spTraded) * 50;
  const walletBalances: Record<STWalletAccount, number> = {
    credit_card: totalCreditsCr - unloggedEquipmentCostCr - (ch.spentCr || 0),
    debit_card: 0,
    last: 0,
  };
  for (const tx of ch.walletTxs || []) {
    if (tx.kind === 'income') {
      walletBalances[tx.account] += tx.netCr;
    } else if (tx.kind === 'spend' || tx.kind === 'buy') {
      walletBalances[tx.account] -= tx.amountCr;
    } else if (tx.kind === 'launder') {
      walletBalances[tx.account] -= tx.amountCr;
      walletBalances[tx.targetAccount || 'last'] += tx.netCr;
    } else if (tx.kind === 'transfer') {
      walletBalances[tx.account] -= tx.amountCr;
      if (tx.targetAccount) walletBalances[tx.targetAccount] += tx.netCr;
    }
  }
  const remainingCreditsCr =
    walletBalances.credit_card + walletBalances.debit_card + walletBalances.last;

  // 12. Armor by Location & Cyberspace Load (Renegade Dreams pp. 28, 34)
  const armorByLocation = calcSpaceTimeArmorByLocation(ch.armors || []);
  const cybState = ch.cyberspace || createDefaultCyberspaceState();
  const deckItems = (ch.equipment || []).filter(
    (g) => getSTCarryState(g) !== 'stowed' && /computer|deck|terminal|cyber/i.test(`${g.name} ${g.notes || ''}`)
  );
  const hasDatajack =
    Boolean(cybState.hasBrainImplant) ||
    (ch.enhancements || []).some((e) =>
      /datajack|neural|cyber|chip|deck|brain implant/i.test(`${e.name} ${e.type} ${e.notes || ''}`)
    );
  const jackedIn = Boolean(cybState.jackedIn);
  const deckInt = Math.max(0, Math.round(Number(cybState.deckInt) || 0));
  // Note: effectiveAttrs.INT already includes +2 if cybState.hasBrainImplant is true.
  const effectiveCyberspaceInt = Math.max(1, effectiveAttrs.INT + (jackedIn ? deckInt : 0));
  const maxLoad = effectiveCyberspaceInt * effectiveCyberspaceInt;
  const unencumberedLoad = Math.round(0.2 * maxLoad * 10) / 10;
  const activeProgs = (cybState.programs || []).filter((p) => p.active);
  const computationalLoad = activeProgs.reduce((sum, p) => {
    const lvl = Math.max(0, Math.round(Number(p.level) || 0));
    return sum + lvl * lvl;
  }, 0);
  const loadPct = maxLoad > 0 ? Math.round((computationalLoad / maxLoad) * 1000) / 10 : 0;
  const overloaded = jackedIn && loadPct > 100;
  const severeOverload = jackedIn && !overloaded && loadPct >= 90;

  const mentalSpeedBase = jackedIn ? effectiveCyberspaceInt : mentalSpeed;
  let mentalSpeedPenalty = 0;
  let effectiveCyberMentalSpeed = mentalSpeedBase;
  if (jackedIn) {
    if (overloaded) {
      effectiveCyberMentalSpeed = 0;
      mentalSpeedPenalty = mentalSpeedBase;
    } else if (severeOverload) {
      effectiveCyberMentalSpeed = Math.max(1, Math.round(mentalSpeedBase * 0.2));
      mentalSpeedPenalty = mentalSpeedBase - effectiveCyberMentalSpeed;
    } else if (computationalLoad > unencumberedLoad) {
      const excessSteps = Math.ceil(Math.max(0, loadPct - 20) / 10);
      mentalSpeedPenalty = excessSteps * 2;
      effectiveCyberMentalSpeed = Math.max(1, mentalSpeedBase - mentalSpeedPenalty);
    }
  }

  // Renegade Dreams p. 34: No Speed chart in cyberspace — full effectiveness on all 10 phases when jacked in
  const meatMentalActions = stActionsForSpeed(mentalSpeed);
  const isCustomDeck = Boolean(
    cybState.deckName && cybState.deckName.trim() !== '' && cybState.deckName !== 'Standard Cyberdeck (INT 10)'
  );
  const hasDeck =
    deckItems.length > 0 ||
    jackedIn ||
    Boolean(cybState.hasBrainImplant) ||
    activeProgs.length > 0 ||
    (isCustomDeck && deckInt > 0);
  const cyberspaceLoad: STCyberspaceLoad = {
    hasDeck,
    hasDatajack,
    hasBrainImplant: Boolean(cybState.hasBrainImplant),
    jackedIn,
    deckName: cybState.deckName || 'Cyberdeck',
    deckInt,
    deckNames: deckItems.map((d) => d.name),
    computerSkillLevel,
    effectiveCyberspaceInt,
    unencumberedLoad,
    maxLoad,
    computationalLoad,
    loadPct,
    mentalSpeedBase,
    mentalSpeedPenalty,
    mentalSpeed: effectiveCyberMentalSpeed,
    cyberspaceInitiative: effectiveCyberMentalSpeed,
    mentalPhases: jackedIn
      ? overloaded
        ? []
        : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
      : meatMentalActions.phases,
    mentalOffPhaseMod: jackedIn ? (overloaded ? -10 : 0) : meatMentalActions.offPhaseMod,
    severeOverload,
    overloaded,
  };

  return {
    healthyAttrs,
    effectiveAttrs,
    aptitudes,
    combinedImpairments,
    impairmentTotals,
    globalImpairments,
    limbImpairments,
    unusableLocations,
    staminaSkillPenalty,
    totalSkillUmcMod,
    totalSkillPenalty,
    disadCategoryTotals,
    disadCapViolations,
    mechanicalAge,
    apparentAge,
    resolvedAgingConfig,
    ageBonusAp,
    ageBonusSp,
    agingRollApLoss,
    agingRollSpLoss,
    sexHeightMod: tableHw.sexHeightMod,
    originHeightMod: tableHw.originHeightMod,
    effectiveHeightRoll: tableHw.effectiveHeightRoll,
    heightCm,
    baseWeightKg,
    weightKg,
    clampedWeightMod: tableHw.clampedWeightMod,
    permanentWeightEncumbranceKg,
    bodyPoints,
    bruisePoints,
    physicalSpeedUnimpaired,
    physicalSpeedBase,
    physicalSpeedEff,
    staminaSpeedPenalty,
    exhausted,
    mentalSpeed,
    activePhases,
    offPhaseMod,
    healthyMaxLiftKg,
    healthyFreeCarryKg,
    maxLiftKg,
    freeCarryKg,
    wornArmorMassKg,
    gearCarriedMassKg,
    carriedMassKg,
    encumbranceSteps,
    armorSpeedExtraPenalty,
    encumbranceSpeedPenalty,
    runningSpeedMs,
    martialArtsLevel,
    healthyEffStrForHth,
    effStrForHth,
    healthyPunchDv,
    punchDv,
    punchClass,
    healthyKickDv,
    kickDv,
    kickClass,
    quickInitHealthy,
    quickInitValue,
    quickInitLabel,
    apSpentAttrs,
    apSpentHeight,
    apWeightBonus,
    apSpentHeightWeight,
    apSpentTraits,
    apIlliterateRefund,
    apSpentTotal,
    apAvailable,
    spSpentSkills,
    spSpentHeight,
    spWeightBonus,
    spSpentHeightWeight,
    spSpentTraits,
    spIlliterateRefund,
    spSpentTotal,
    spAvailable,
    skillBreakdown,
    derivedSkills,
    powerLevel: stPowerLevel(effectiveAttrs.POW),
    totalCreditsCr,
    totalEquipmentCostCr,
    unloggedEquipmentCostCr,
    walletBalances,
    remainingCreditsCr,
    armorByLocation,
    cyberspaceLoad,
    psychWilReminders,
    traitAttrDeltas,
    attrAspects,
    hthWeaponStats,
    rangedWeaponStats,
    activeGravityG,
    effectiveCarriedMassKg,
    envStaPenalty: envSurv.envStaPenalty,
    envSkillPenalty: envSurv.envSkillPenalty,
    survivalStaPenalty: envSurv.survivalStaPenalty,
    survivalSkillPenalty: envSurv.survivalSkillPenalty,
    survivalWarnings: envSurv.survivalWarnings,
    powerBurned,
    availablePower,
  };
}

/** Build a comprehensive Debug Snapshot containing raw character JSON + all derived calculations */
export function buildSpaceTimeDebugSnapshot(ch: SpaceTimeCharacter): {
  schemaVersion: string;
  exportedAt: string;
  character: SpaceTimeCharacter;
  debugCalculated: Record<string, unknown>;
} {
  const d = calcSpaceTimeCharacter(ch);
  return {
    schemaVersion: 'spacetime-1988-v2',
    exportedAt: new Date().toISOString(),
    character: ch,
    debugCalculated: {
      healthyAttrs: d.healthyAttrs,
      effectiveAttrs: d.effectiveAttrs,
      aptitudes: d.aptitudes,
      globalImpairments: d.globalImpairments,
      limbImpairments: d.limbImpairments,
      unusableLocations: d.unusableLocations,
      impairmentTotals: d.impairmentTotals,
      age: {
        mechanicalAge: d.mechanicalAge,
        apparentAge: d.apparentAge,
        countAgeForPoints: d.resolvedAgingConfig.countAgeForPoints,
        ageBonusAp: d.ageBonusAp,
        ageBonusSp: d.ageBonusSp,
        agingRollApLoss: d.agingRollApLoss,
        agingRollSpLoss: d.agingRollSpLoss,
        agingRollsCount: (ch.agingRolls || []).length,
      },
      heightWeight: {
        sex: ch.sex,
        origin: ch.origin,
        heightRoll: ch.heightRoll,
        sexHeightMod: d.sexHeightMod,
        originHeightMod: d.originHeightMod,
        heightMod: ch.heightMod,
        effectiveHeightRoll: d.effectiveHeightRoll,
        heightCm: d.heightCm,
        baseWeightKg: d.baseWeightKg,
        weightMod: d.clampedWeightMod,
        weightKg: d.weightKg,
        permanentWeightEncumbranceKg: d.permanentWeightEncumbranceKg,
      },
      thresholds: {
        bodyPoints: d.bodyPoints,
        bruisePoints: d.bruisePoints,
        bpMod: ch.bpMod,
        brMod: ch.brMod,
        staminaLoss: ch.staminaLoss,
        exhausted: d.exhausted,
      },
      speedAndActions: {
        physicalSpeedUnimpaired: d.physicalSpeedUnimpaired,
        physicalSpeedBase: d.physicalSpeedBase,
        physicalSpeedEff: d.physicalSpeedEff,
        encumbranceSpeedPenalty: d.encumbranceSpeedPenalty,
        staminaSpeedPenalty: d.staminaSpeedPenalty,
        mentalSpeed: d.mentalSpeed,
        activePhases: d.activePhases,
        offPhaseMod: d.offPhaseMod,
        runningSpeedMs: d.runningSpeedMs,
      },
      encumbrance: {
        gearCarriedMassKg: d.gearCarriedMassKg,
        permanentWeightEncumbranceKg: d.permanentWeightEncumbranceKg,
        carriedMassKg: d.carriedMassKg,
        healthyFreeCarryKg: d.healthyFreeCarryKg,
        healthyMaxLiftKg: d.healthyMaxLiftKg,
        freeCarryKg: d.freeCarryKg,
        maxLiftKg: d.maxLiftKg,
        encumbranceSteps: d.encumbranceSteps,
        encumbranceSpeedPenalty: d.encumbranceSpeedPenalty,
      },
      hth: {
        martialArtsLevel: d.martialArtsLevel,
        healthyEffStrForHth: d.healthyEffStrForHth,
        effStrForHth: d.effStrForHth,
        healthyPunchDv: d.healthyPunchDv,
        punchDv: d.punchDv,
        punchClass: d.punchClass,
        healthyKickDv: d.healthyKickDv,
        kickDv: d.kickDv,
        kickClass: d.kickClass,
      },
      initiative: {
        quickInitHealthy: d.quickInitHealthy,
        quickInitValue: d.quickInitValue,
        quickInitLabel: d.quickInitLabel,
        initiativeMod: ch.initiativeMod,
      },
      points: {
        startingAp: ch.startingAp,
        ageBonusAp: d.ageBonusAp,
        agingRollApLoss: d.agingRollApLoss,
        apSpentAttrs: d.apSpentAttrs,
        apSpentHeight: d.apSpentHeight,
        apWeightBonus: d.apWeightBonus,
        apSpentTraits: d.apSpentTraits,
        apIlliterateRefund: d.apIlliterateRefund,
        apTradedForCr: ch.apTradedForCr,
        apSpentTotal: d.apSpentTotal,
        apAvailable: d.apAvailable,
        startingSp: ch.startingSp,
        ageBonusSp: d.ageBonusSp,
        agingRollSpLoss: d.agingRollSpLoss,
        spSpentSkills: d.spSpentSkills,
        spSpentHeight: d.spSpentHeight,
        spWeightBonus: d.spWeightBonus,
        spSpentTraits: d.spSpentTraits,
        spIlliterateRefund: d.spIlliterateRefund,
        spTradedForCr: ch.spTradedForCr,
        spSpentTotal: d.spSpentTotal,
        spAvailable: d.spAvailable,
      },
      wallet: {
        startingCreditsCr: d.totalCreditsCr,
        totalEquipmentCostCr: d.totalEquipmentCostCr,
        unloggedEquipmentCostCr: d.unloggedEquipmentCostCr,
        balances: d.walletBalances,
        remainingCreditsCr: d.remainingCreditsCr,
        transactionCount: (ch.walletTxs || []).length,
      },
      armorByLocation: d.armorByLocation,
      cyberspaceLoad: d.cyberspaceLoad,
      psychWilReminders: d.psychWilReminders,
      hthWeaponStats: d.hthWeaponStats,
      rangedWeaponStats: d.rangedWeaponStats,
      skillBreakdown: d.skillBreakdown,
      derivedSkills: d.derivedSkills,
    },
  };
}

// ── 3G3 / CORPS ↔ TIMELORDS / SPACETIME ITEM CONVERTERS ──────────────────────

export function dmgClassToCorpsType(dc: STDamageClass): string {
  if (dc === 'I' || dc === 'II') return 'Lethal';
  if (dc === 'III' || dc === 'IV') return 'Comb';
  return 'Non-Lethal';
}

export function corpsTypeToDmgClass(damageType?: string, isBlunt = false): STDamageClass {
  const s = (damageType || '').toLowerCase();
  if (s.includes('non-lethal') || s.includes('stun') || s.includes('nl')) return 'V';
  if (s.includes('comb')) return isBlunt ? 'IV' : 'III';
  if (s.includes('lethal')) return s.includes('blunt') || s.includes('crush') || s.includes('blast') ? 'II' : 'I';
  return isBlunt ? 'III' : 'I';
}

/** 3G3 p. 81 inverse Aiming RC lookup from CORPS Range Mod */
export function corpsRmToAimRc(rm: number): number {
  const n = Math.round(Number(rm) || 0);
  if (n <= 0) return 1;
  if (n === 1) return 2;
  if (n <= 3) return 3;
  if (n <= 6) return 4;
  if (n <= 10) return 5;
  if (n <= 14) return 6;
  if (n <= 19) return 7;
  return 8;
}

/** 3G3 p. 81 CORPS Range Mod from Aiming RC */
export function aimRcToCorpsRm(aimRc: number): number {
  const rc = Math.max(1, Math.round(aimRc));
  if (rc === 1) return 0;
  if (rc === 2) return 1;
  return Math.max(0, Math.round((rc * rc) / 3 - 1));
}

export function parseFirstNum(s?: string, fallback = 0): number {
  if (!s) return fallback;
  const m = String(s).match(/-?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : fallback;
}

/** Convert a single CORPS Character Equipment Item → SpaceTime/TimeLords Weapon/Armor/Gear */
export function convertCorpsEquipToSpaceTime(item: CharEquipmentItem): {
  kind: 'ranged' | 'hth' | 'armor' | 'gear';
  ranged?: STRangedWeapon;
  hth?: STHthWeapon;
  armor?: STArmorItem;
  gear?: STGearItem;
} {
  const tl = Math.max(1, Math.round(Number(item.tl) || 10));
  const massKg = Math.max(0, Number(item.massKg) || 0);
  const costCr = Math.max(0, Math.round(Number(item.costCr) || 0));
  const corpsAv = Math.max(0, Number(item.weaponAv ?? item.av ?? 0));
  const tlAv = Math.max(1, Math.round(corpsAv * 1.5));
  const bp = Math.max(1, Math.round(Math.sqrt(Math.max(0.1, massKg)) * 6));
  const sizeStr = item.size <= 1 ? 'VS' : item.size <= 4 ? 'S' : item.size <= 9 ? 'M' : item.size <= 14 ? 'L' : 'VL';

  // 1. Armor / Shield
  const isArmorSlot =
    item.slot === 'head' ||
    item.slot === 'torso' ||
    item.slot === 'arms' ||
    item.slot === 'hands' ||
    item.slot === 'legs' ||
    item.slot === 'feet' ||
    item.slot === 'full_suit' ||
    item.isShield ||
    (item.av > 0 && !item.dvSummary);

  if (isArmorSlot && !item.isShield) {
    const soak = Number(item.soak ?? item.av ?? 0);
    const bt = Number(item.bt ?? 0);
    const totalCorpsAv = Math.max(item.av || 0, soak + bt);
    const avTotal = Math.max(1, Math.round(totalCorpsAv * 1.5));
    const avBlunt =
      bt > 0 ? Math.min(avTotal, Math.round(bt * 1.5)) : Math.max(1, Math.round(avTotal * 0.5));
    const locStr =
      item.coveredLimbs && item.coveredLimbs.length > 0
        ? item.coveredLimbs.join(', ')
        : item.slot === 'full_suit'
          ? 'All'
          : item.slot;
    return {
      kind: 'armor',
      armor: {
        id: makeStId('arm'),
        name: item.name,
        locations: locStr,
        avTotal,
        avBlunt,
        bpPerLoc: Math.max(2, Math.round(avTotal * 1.5)),
        massKg,
        tl,
        costCr,
        equipped: item.equipped,
        notes: `Converted from CORPS (${item.summaryText || `AV ${totalCorpsAv}`})`,
        sourceBuildId: item.sourceBuildId,
      },
    };
  }

  // 2. Melee Weapon or Shield
  const isMelee =
    item.sourceCategory === 'melee' ||
    item.isShield ||
    (Boolean(item.meleeLength) && !item.clip && !item.rm);

  if (isMelee) {
    const corpsDv = parseFirstNum(item.dvSummary, 1);
    // CORPS TimeLords p. 106 & 3G3 p. 83 inverse: CORPS DV = round(TL_DV/4 - 1) => TL_DV = (CORPS_DV + 1) * 4
    const tlDv = Math.max(1, Math.round((corpsDv + 1) * 4));
    const ia = Math.round((item.meleeSkillMod || 0) * 2);
    const init = Math.round((item.initMod || 0) * 2);
    const isBlunt = /blunt|club|mace|hammer|staff|shield|bash/i.test(`${item.name} ${item.damageType || ''}`);
    return {
      kind: 'hth',
      hth: {
        id: makeStId('hth'),
        name: item.name,
        dv: tlDv,
        dmgClass: corpsTypeToDmgClass(item.damageType, isBlunt),
        ia,
        init,
        skill: item.isShield ? 'Shield' : 'Melee Weapon',
        massKg,
        size: sizeStr,
        lengthM: Math.max(0.2, Math.round((item.meleeLength || 1) * 0.45 * 10) / 10),
        tl,
        costCr,
        hands: item.meleeHands || '1H',
        av: tlAv,
        bp,
        equipped: item.equipped,
        notes: `Converted from CORPS Melee (${item.dvSummary || `+${corpsDv}DV`})`,
        sourceBuildId: item.sourceBuildId,
      },
    };
  }

  // 3. Ranged Weapon
  const isRanged =
    item.sourceCategory === 'conventional' ||
    item.sourceCategory === 'energy' ||
    item.sourceCategory === 'special' ||
    Boolean(item.clip) ||
    (item.rm !== undefined && item.rm >= 0 && Boolean(item.dvSummary));

  if (isRanged) {
    const corpsDv = parseFirstNum(item.dvSummary, 3);
    // 3G3 p. 81 & CORPS TimeLords p. 106 inverse: CORPS DV = floor(TL_DV / 3) => TL_DV = CORPS_DV * 3
    const tlDv = Math.max(1, Math.round(corpsDv * 3));
    const aimRc = corpsRmToAimRc(item.rm ?? 1);
    const shots = parseFirstNum(item.clip, 10);
    const init = Math.round((item.initMod || 0) * 2);
    const act = item.rof && parseFirstNum(item.rof, 1) >= 5 ? 'AT' : 'SA';
    return {
      kind: 'ranged',
      ranged: {
        id: makeStId('rng'),
        name: item.name,
        caliber: item.sourceCategory === 'energy' ? 'Energy' : 'Std',
        aimRc,
        dmgRc: aimRc,
        dv: tlDv,
        dmgClass: corpsTypeToDmgClass(item.damageType, false),
        ia: 0,
        init,
        skill: aimRc >= 4 ? 'Rifle' : 'Pistol',
        massKg,
        size: sizeStr,
        tl,
        costCr,
        shots,
        loaded: shots,
        act,
        maxShots: item.rof || '2',
        hands: aimRc >= 4 ? '2H' : '1H',
        clipMassKg: item.ammo?.extraClipMassKg || Math.round(massKg * 0.15 * 100) / 100,
        av: tlAv,
        bp,
        equipped: item.equipped,
        notes: `Converted from CORPS (${item.dvSummary || `DV ${corpsDv}`}, RM ${item.rm ?? 0})`,
        sourceBuildId: item.sourceBuildId,
      },
    };
  }

  // 4. General Gear
  return {
    kind: 'gear',
    gear: {
      id: makeStId('gear'),
      name: item.name,
      av: tlAv,
      bp,
      massKg,
      size: sizeStr,
      tl,
      costCr,
      location: item.slot === 'stowed' ? 'Stowed' : 'Carried',
      equipped: item.equipped,
      notes: item.notes || item.summaryText || '',
      sourceBuildId: item.sourceBuildId,
    },
  };
}

/** Convert any SpaceTime/TimeLords Weapon/Armor/Gear → CORPS CharEquipmentItem */
export function convertSpaceTimeItemToCorps(
  item: STRangedWeapon | STHthWeapon | STArmorItem | STGearItem,
  kind: 'ranged' | 'hth' | 'armor' | 'gear'
): CharEquipmentItem {
  const sizeFromBulk = (sz: string, massKg: number): number => {
    const u = (sz || 'S').toUpperCase();
    if (u.startsWith('VS')) return massKg < 0.25 ? 0 : 1;
    if (u === 'S') return massKg > 0.75 ? 3 : 2;
    if (u === 'M') return 6;
    if (u === 'L') return 10;
    if (u === 'VL' || u === 'EL') return 14;
    return Math.max(1, Math.round(Math.sqrt(Math.max(0.1, massKg)) * 3));
  };

  if (kind === 'ranged') {
    const w = item as STRangedWeapon;
    // 3G3 p. 81 + CORPS TimeLords p. 106
    const corpsDv = Math.max(1, Math.floor(w.dv / 3));
    const corpsInit = Math.floor(w.init / 2);
    const corpsRm = aimRcToCorpsRm(w.aimRc);
    const corpsAv = Math.max(1, Math.ceil((w.av * 2) / 3));
    const dmgType = dmgClassToCorpsType(w.dmgClass);
    return {
      id: makeStId('eq'),
      sourceBuildId: w.sourceBuildId,
      sourceCategory: w.caliber.toLowerCase().includes('energy') ? 'energy' : 'conventional',
      name: w.name,
      tl: w.tl,
      summaryText: `DV ${corpsDv} (${dmgType}) · RM ${corpsRm} · Init ${corpsInit} · ROF ${w.maxShots} · ${w.shots}c (from TL DV ${w.dv}${w.dmgClass})`,
      size: sizeFromBulk(w.size, w.massKg),
      massKg: w.massKg,
      costCr: w.costCr,
      equipped: w.equipped,
      readiness: w.equipped ? 'drawn' : 'stowed',
      slot: w.equipped ? 'weapon_hand' : 'stowed',
      av: 0,
      weaponAv: corpsAv,
      avPer10mm: 0,
      avPer1mm: 0,
      armorMm: 0,
      volMult: 1,
      dvSummary: `${corpsDv}DV`,
      rm: corpsRm,
      rmM: corpsRm > 0 ? Math.pow(corpsRm + 1, 2) : 1,
      rof: w.maxShots || '1',
      clip: `${w.shots}c`,
      initMod: corpsInit,
      damageType: dmgType,
      imageData: '',
      notes: w.notes || `Converted from TimeLords/SpaceTime (DV ${w.dv}${w.dmgClass}, RC ${w.aimRc}/${w.dmgRc})`,
    };
  }

  if (kind === 'hth') {
    const w = item as STHthWeapon;
    // 3G3 p. 83 + CORPS TimeLords p. 106: (DV / 4) - 1 (nearest)
    const fmtSigned = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
    const corpsDv = Math.round(w.dv / 4 - 1);
    const corpsDv2 = w.dvSecondary !== undefined ? Math.round(w.dvSecondary / 4 - 1) : undefined;
    const corpsInit = Math.ceil(w.init / 2);
    const corpsInit2 = w.initSecondary !== undefined ? Math.ceil(w.initSecondary / 2) : undefined;
    const initSummary = corpsInit2 !== undefined ? `${fmtSigned(corpsInit)}/${fmtSigned(corpsInit2)}` : undefined;
    const corpsSkillMod = Math.floor(w.ia / 2);
    const corpsAv = Math.max(1, Math.ceil((w.av * 2) / 3));
    const dmgType1 = dmgClassToCorpsType(w.dmgClass);
    const dmgType2 = w.dmgClassSecondary ? dmgClassToCorpsType(w.dmgClassSecondary) : undefined;
    const dmgType = w.modeLabels
      ? w.modeLabels
      : dmgType2 && dmgType2 !== dmgType1
        ? `${dmgType1} / ${dmgType2}`
        : dmgType1;
    const dvSummaryStr = corpsDv2 !== undefined ? `DV ${fmtSigned(corpsDv)}/${fmtSigned(corpsDv2)}` : `DV ${fmtSigned(corpsDv)}`;
    const len = Math.max(1, Math.min(6, Math.round((w.lengthM || 0.5) / 0.45)));
    return {
      id: makeStId('eq'),
      sourceBuildId: w.sourceBuildId,
      sourceCategory: 'melee',
      name: w.name,
      tl: w.tl,
      summaryText: `${dvSummaryStr} (${dmgType}) · Len ${len} · Init ${initSummary || corpsInit} (from TL DV ${w.dv}${w.dmgClass}${w.dvSecondary !== undefined ? `/${w.dvSecondary}${w.dmgClassSecondary || w.dmgClass}` : ''})`,
      size: sizeFromBulk(w.size, w.massKg),
      massKg: w.massKg,
      costCr: w.costCr,
      equipped: w.equipped,
      readiness: w.equipped ? 'drawn' : 'stowed',
      slot: w.equipped ? 'weapon_hand' : 'stowed',
      av: 0,
      weaponAv: corpsAv,
      avPer10mm: 0,
      avPer1mm: 0,
      armorMm: 0,
      volMult: 1,
      dvSummary: dvSummaryStr,
      rmM: 0,
      rof: '1',
      initMod: corpsInit,
      initSummary,
      meleeLength: len,
      meleeHands: w.hands || '1H',
      meleeSkillMod: corpsSkillMod,
      damageType: dmgType,
      imageData: '',
      notes: w.notes || `Converted from TimeLords/SpaceTime Melee (DV ${w.dv}${w.dmgClass}${w.dvSecondary !== undefined ? `/${w.dvSecondary}${w.dmgClassSecondary || w.dmgClass}` : ''})`,
    };
  }

  if (kind === 'armor') {
    const a = item as STArmorItem;
    const corpsTotalAv = Math.max(1, Math.ceil((a.avTotal * 2) / 3));
    const corpsBt = Math.min(corpsTotalAv, Math.floor((a.avBlunt * 2) / 3));
    const corpsSoak = Math.max(0, corpsTotalAv - corpsBt);
    const locLow = (a.locations || 'torso').toLowerCase();
    const slot = locLow.includes('all') || locLow.includes('full')
      ? 'full_suit'
      : locLow.includes('head')
        ? 'head'
        : locLow.includes('leg')
          ? 'legs'
          : locLow.includes('arm')
            ? 'arms'
            : 'torso';
    return {
      id: makeStId('eq'),
      sourceBuildId: a.sourceBuildId,
      sourceCategory: 'systems',
      name: a.name,
      tl: a.tl,
      summaryText: `AV ${corpsTotalAv} (${corpsSoak} Soak / ${corpsBt} B.T.) · Covers: ${a.locations} (from TL ${a.avTotal}/${a.avBlunt})`,
      size: Math.max(2, Math.round(a.massKg)),
      massKg: a.massKg,
      costCr: a.costCr,
      equipped: a.equipped,
      readiness: a.equipped ? 'carried' : 'stowed',
      slot: a.equipped ? slot : 'stowed',
      av: corpsTotalAv,
      soak: corpsSoak,
      bt: corpsBt,
      avPer10mm: 0,
      avPer1mm: 0,
      armorMm: 0,
      volMult: 1,
      dvSummary: '',
      rmM: 0,
      rof: '',
      initMod: 0,
      imageData: '',
      notes: a.notes || `Converted from TimeLords/SpaceTime Armor (AV ${a.avTotal}/${a.avBlunt})`,
    };
  }

  const g = item as STGearItem;
  return {
    id: makeStId('eq'),
    sourceBuildId: g.sourceBuildId,
    sourceCategory: 'systems',
    name: g.name,
    tl: g.tl,
    summaryText: `TL${g.tl} · ${g.massKg}kg · AV ${Math.ceil((g.av * 2) / 3)}`,
    size: sizeFromBulk(g.size, g.massKg),
    massKg: g.massKg,
    costCr: g.costCr,
    equipped: g.equipped,
    readiness: g.equipped ? 'carried' : 'stowed',
    slot: g.equipped ? 'carried' : 'stowed',
    av: 0,
    weaponAv: Math.ceil((g.av * 2) / 3),
    avPer10mm: 0,
    avPer1mm: 0,
    armorMm: 0,
    volMult: 1,
    dvSummary: '',
    rmM: 0,
    rof: '',
    initMod: 0,
    imageData: '',
    notes: g.notes || '',
  };
}

// ── FORGE BUILD / LIVE RESULT → TIMELORDS / SPACETIME CONVERTER ──────────────

export interface TimeLordsConversionCard {
  title: string;
  systemLabel: string;
  itemKind: 'ranged' | 'hth' | 'armor' | 'gear' | 'vehicle';
  stats: [string, string][];
  copyText: string;
  ranged?: STRangedWeapon;
  hth?: STHthWeapon;
  armor?: STArmorItem;
  gear?: STGearItem;
}

/** Extract native 3G3/TimeLords/SpaceTime stat block from ANY live Forge calculation or SavedBuild */
export function convertForgeBuildToTimeLords(opts: {
  name: string;
  category: string;
  subTab?: string;
  tl: number;
  summary?: Partial<SavedBuild['summary']>;
  weaponResult?: CalcResult | null;
  vehicleResult?: VehicleResult | null;
  systemsResult?: CalcResult | null;
  sourceBuildId?: string;
}): TimeLordsConversionCard {
  const { name, category, subTab, tl, summary, weaponResult, vehicleResult, systemsResult, sourceBuildId } = opts;
  const res = systemsResult || weaponResult;
  const dbg = (res?.debug || vehicleResult?.debug || {}) as Record<string, unknown>;
  const derived = (dbg.derived || {}) as Record<string, unknown>;
  const input = (dbg.input || {}) as Record<string, unknown>;

  const num = (v: unknown, fb = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
  const massKg = Math.round(num(derived.totalMassKg ?? derived.loadedMassKg ?? derived.massKg ?? summary?.massKg, 1) * 100) / 100;
  const costCr = Math.round(num(derived.totalCostCr ?? derived.costCr ?? summary?.costCr, 100));

  // 1. Conventional / Energy / Special / Reverse / Vehicle Weapon (3G3 IS NATIVE TIMELORDS!)
  if (
    category === 'conventional' ||
    category === 'energy' ||
    category === 'special' ||
    category === 'reverse' ||
    (category === 'systems' && (subTab === 'veh_weapon' || subTab === 'explosion'))
  ) {
    const corpsDv = num(derived.corpsDv, parseFirstNum(summary?.dvSummary, 4));
    const dv3g3 = Math.max(1, Math.round(num(derived.dv3g3 ?? derived.dv ?? derived.blastDv3g3, corpsDv * 3)));
    const aimRc = Math.max(1, Math.round(num(derived.aimRc, corpsRmToAimRc(num(derived.corpsRm ?? summary?.rm, 2)))));
    const dmgRc = Math.max(1, Math.round(num(derived.dmgRc, aimRc)));
    const ia = Math.round(num(derived.ia, 0));
    const init3g3 = Math.round(num(derived.init3g3, num(derived.corpsInit ?? summary?.initMod, 0) * 2));
    const av3g3 = Math.max(1, Math.round(num(derived.av3g3 ?? derived.av, Math.round(num(summary?.weaponAv, 4) * 1.5))));
    const bp = Math.max(1, Math.round(num(derived.bp, Math.sqrt(Math.max(0.1, massKg)) * 6)));
    const shots = Math.max(1, Math.round(num(input.clip ?? input.shots, parseFirstNum(summary?.clip, 10))));
    const act = String(input.action || derived.action || (category === 'energy' ? 'SA' : 'SA'));
    const rof = String(derived.rof ?? summary?.rof ?? '2');
    const caliber =
      category === 'energy'
        ? String(input.type || 'Laser').toUpperCase()
        : input.boreMm
          ? `${num(input.boreMm)}mm`
          : 'Std';
    const rawDmgClass =
      typeof input.dmgClass === 'string' && ['I', 'II', 'III', 'IV', 'V'].includes(input.dmgClass)
        ? (input.dmgClass as STDamageClass)
        : undefined;
    const dmgClass: STDamageClass =
      rawDmgClass || (subTab === 'explosion' ? 'III' : 'I');
    const hands = aimRc >= 4 || massKg >= 2.2 ? '2H' : '1H';
    const bulkStr = String(derived.bulkStr || (massKg < 0.8 ? 'VS' : massKg < 2.2 ? 'S' : massKg < 6 ? 'M' : 'L'));
    const clipMassKg = Math.round(num(derived.extraClipMassKg ?? summary?.extraClipMassKg, massKg * 0.15) * 100) / 100;

    const ranged: STRangedWeapon = {
      id: makeStId('rng'),
      name,
      caliber,
      aimRc,
      dmgRc,
      dv: dv3g3,
      dmgClass,
      ia,
      init: init3g3,
      skill: category === 'energy' ? 'Energy Weapons' : hands === '2H' ? 'Rifle' : 'Pistol',
      massKg,
      size: bulkStr,
      tl,
      costCr,
      shots,
      loaded: shots,
      act,
      maxShots: rof,
      hands,
      clipMassKg,
      av: av3g3,
      bp,
      equipped: true,
      notes: `3G3 Native TimeLords/SpaceTime (CORPS DV ${Math.floor(dv3g3 / 3)}, RM ${aimRcToCorpsRm(aimRc)})`,
      sourceBuildId,
    };

    const stats: [string, string][] = [
      ['Caliber / Type', caliber],
      ['Range Class (Aim / Dmg)', `RC ${aimRc} / RC ${dmgRc}`],
      ['Damage Value (3G3 / TimeLords)', `${dv3g3} (Class ${dmgClass})`],
      ['Inherent Accuracy (IA)', `${ia >= 0 ? `+${ia}` : ia}`],
      ['Initiative (TimeLords / SpaceTime)', `${init3g3 >= 0 ? `+${init3g3}` : init3g3}`],
      ['Action & Max Shots / Phase', `${act} · ROF ${rof} · ${shots} shots`],
      ['Hands & Bulk / Size', `${hands} · ${bulkStr}`],
      ['Loaded Mass / Extra Clip', `${massKg} kg / ${clipMassKg} kg`],
      ['Weapon AV / Body Points (BP)', `AV ${av3g3} / BP ${bp}`],
      ['Tech Level & Cost', `TL${tl} · ${costCr.toLocaleString()} Cr`],
    ];
    return {
      title: name,
      systemLabel: 'TimeLords / SpaceTime (3G3 Native)',
      itemKind: 'ranged',
      stats,
      copyText: formatTimeLordsItemCopy(name, 'Ranged Weapon', stats),
      ranged,
    };
  }

  // 2. Melee Weapon
  if (category === 'melee') {
    const corpsDv = num(derived.activeSb1 ?? derived.sb1 ?? derived.corpsDv, parseFirstNum(summary?.dvSummary, 2));
    const dv3g3 = Math.max(1, Math.round(num(derived.d1 ?? derived.dv3g3 ?? derived.dv, (corpsDv + 1) * 4)));
    const hasSec = Boolean(derived.hasSecondary) && Number.isFinite(Number(derived.d2));
    const dv3g3Sec = hasSec ? Math.max(1, Math.round(Number(derived.d2))) : undefined;
    const ia = Math.round(num(derived.ia, num(summary?.meleeSkillMod, 0) * 2));
    const init3g3 = Math.round(num(derived.effIni1 ?? derived.init3g3, num(derived.cIni1 ?? derived.corpsInit ?? summary?.initMod, 0) * 2));
    const init3g3Sec = Number.isFinite(Number(derived.effIni2)) ? Math.round(Number(derived.effIni2)) : undefined;
    const av3g3 = Math.max(1, Math.round(num(derived.av3g3 ?? derived.av, Math.round(num(summary?.weaponAv, 5) * 1.5))));
    const bp = Math.max(1, Math.round(num(derived.bp, Math.sqrt(Math.max(0.1, massKg)) * 8)));
    const lengthM = Math.round(num(derived.lengthM ?? input.lengthM, (summary?.meleeLength || 2) * 0.45) * 100) / 100;
    const hands = String(derived.meleeHands || summary?.meleeHands || (lengthM >= 1.1 ? '2H' : '1H'));
    const dmgPrimaryStr = typeof derived.dmgTypePrimary === 'string' ? derived.dmgTypePrimary : summary?.damageType;
    const dmgSecondaryStr = typeof derived.dmgTypeSecondary === 'string' ? derived.dmgTypeSecondary : undefined;
    const dmgClass = corpsTypeToDmgClass(dmgPrimaryStr, /blunt|club|mace|hammer|staff/i.test(dmgPrimaryStr || name));
    const dmgClassSecondary = hasSec
      ? corpsTypeToDmgClass(dmgSecondaryStr, /blunt|club|mace|hammer|staff/i.test(dmgSecondaryStr || ''))
      : undefined;
    const modeLabels =
      typeof derived.shortDamageType === 'string' && derived.shortDamageType
        ? derived.shortDamageType
        : undefined;
    const sizeStr = lengthM < 0.35 ? 'VS' : lengthM < 0.8 ? 'S' : lengthM < 1.5 ? 'M' : 'L';

    const hth: STHthWeapon = {
      id: makeStId('hth'),
      name,
      dv: dv3g3,
      dmgClass,
      dvSecondary: dv3g3Sec,
      dmgClassSecondary,
      ia,
      init: init3g3,
      initSecondary: init3g3Sec,
      skill: 'Melee Weapon',
      massKg,
      size: sizeStr,
      lengthM,
      tl,
      costCr,
      hands,
      useTwoHanded: Boolean(derived.using2HBonus) || undefined,
      modeLabels,
      av: av3g3,
      bp,
      equipped: true,
      notes: `3G3 Native TimeLords/SpaceTime Melee (${modeLabels ? `${modeLabels} · ` : ''}CORPS ${typeof derived.dualSbStr === 'string' ? derived.dualSbStr : `STR${corpsDv >= 0 ? `+${corpsDv}` : corpsDv}`})`,
      sourceBuildId,
    };

    const stats: [string, string][] = [
      [
        'Damage Value (TimeLords / SpaceTime)',
        dv3g3Sec !== undefined
          ? `${dv3g3} (Class ${dmgClass}) / ${dv3g3Sec} (Class ${dmgClassSecondary || dmgClass})${modeLabels ? ` · ${modeLabels}` : ''}`
          : `${dv3g3} (Class ${dmgClass})`,
      ],
      ['STR Damage Modifier', '(STR − 10) × 2 added to DV (+10 if 1/2H used 2H)'],
      ['Inherent Accuracy (IA)', `${ia >= 0 ? `+${ia}` : ia}`],
      [
        'Initiative (TimeLords / SpaceTime)',
        init3g3Sec !== undefined
          ? `${init3g3 >= 0 ? `+${init3g3}` : init3g3} / ${init3g3Sec >= 0 ? `+${init3g3Sec}` : init3g3Sec}`
          : `${init3g3 >= 0 ? `+${init3g3}` : init3g3}`,
      ],
      ['Hands, Length & Bulk', `${hands} · ${lengthM} m · Size ${sizeStr}`],
      ['Mass', `${massKg} kg`],
      ['Weapon AV / Body Points (BP)', `AV ${av3g3} / BP ${bp}`],
      ['Tech Level & Cost', `TL${tl} · ${costCr.toLocaleString()} Cr`],
    ];
    return {
      title: name,
      systemLabel: 'TimeLords / SpaceTime (3G3 Melee)',
      itemKind: 'hth',
      stats,
      copyText: formatTimeLordsItemCopy(name, 'HTH / Melee Weapon', stats),
      hth,
    };
  }

  // 3. Personal Armor or Shield (Systems -> Armor)
  if (category === 'systems' && subTab === 'armor') {
    const isShield = Boolean(derived.isShield || summary?.isShield);
    const corpsAv = Math.max(1, num(derived.effAv ?? derived.baseAv, parseFirstNum(summary?.avSummary, 4)));
    const avTotal = Math.max(1, Math.round(corpsAv * 1.5));
    const construction = String(input.construction || 'rigid');
    const avBlunt =
      construction === 'flexible'
        ? Math.max(1, Math.round(avTotal * 0.25))
        : construction === 'spaced'
          ? avTotal
          : Math.max(1, Math.round(avTotal * 0.5));

    if (isShield) {
      const bashCorps = num(derived.shieldBashDv, 4);
      const dv3g3 = Math.max(2, Math.round(bashCorps * 2));
      const blockBonus = num(derived.shieldBlockBonus ?? summary?.shieldBlockBonus, 2);
      const hth: STHthWeapon = {
        id: makeStId('hth'),
        name,
        dv: dv3g3,
        dmgClass: 'IV',
        ia: blockBonus * 2,
        init: Math.round(num(derived.shieldInitMod, -1) * 2),
        skill: 'Shield',
        massKg,
        size: massKg >= 5 ? 'L' : 'M',
        lengthM: 0.9,
        tl,
        costCr,
        hands: '1H',
        av: avTotal,
        bp: Math.max(6, Math.round(Math.sqrt(Math.max(0.5, massKg)) * 10)),
        equipped: true,
        notes: `Shield AV ${avTotal}/${avBlunt} · Block +${blockBonus * 2} UMC (from CORPS +${blockBonus} Block, AV ${corpsAv})`,
        sourceBuildId,
      };
      const stats: [string, string][] = [
        ['Shield AV (x/y)', `${avTotal}/${avBlunt} (${construction})`],
        ['Block / Parry Bonus', `+${blockBonus * 2} to Block (UMC)`],
        ['Shield Bash DV', `${dv3g3}IV`],
        ['Initiative', `${hth.init}`],
        ['Mass & Body Points', `${massKg} kg · BP ${hth.bp}`],
        ['Tech Level & Cost', `TL${tl} · ${costCr.toLocaleString()} Cr`],
      ];
      return {
        title: name,
        systemLabel: 'TimeLords / SpaceTime (Shield)',
        itemKind: 'hth',
        stats,
        copyText: formatTimeLordsItemCopy(name, 'Shield', stats),
        hth,
      };
    }

    const armor: STArmorItem = {
      id: makeStId('arm'),
      name,
      locations: 'Torso / Suit',
      avTotal,
      avBlunt,
      bpPerLoc: Math.max(4, Math.round(avTotal * 1.5)),
      massKg,
      tl,
      costCr,
      equipped: true,
      notes: `Converted from CORPS Armor (AV ${corpsAv}, ${construction})`,
      sourceBuildId,
    };
    const stats: [string, string][] = [
      ['Armor Value (SpaceTime x/y)', `${avTotal}/${avBlunt} (${construction})`],
      ['Body Points per Location', `${armor.bpPerLoc} BP`],
      ['Total Mass', `${massKg} kg`],
      ['Tech Level & Cost', `TL${tl} · ${costCr.toLocaleString()} Cr`],
    ];
    return {
      title: name,
      systemLabel: 'TimeLords / SpaceTime (Armor)',
      itemKind: 'armor',
      stats,
      copyText: formatTimeLordsItemCopy(name, 'Armor', stats),
      armor,
    };
  }

  // 4. Vehicle or General System
  const isVeh = category === 'vehicle';
  const corpsAv = parseFirstNum(summary?.avSummary, 5);
  const tlAv = Math.max(1, Math.round(corpsAv * 1.5));
  const bp = Math.max(5, Math.round(Math.sqrt(Math.max(1, massKg)) * 3.3));
  const speedMs = num(summary?.speedMs, 0);

  const gear: STGearItem = {
    id: makeStId('gear'),
    name,
    av: tlAv,
    bp,
    massKg,
    size: massKg < 1 ? 'S' : massKg < 15 ? 'M' : massKg < 100 ? 'L' : 'HG',
    tl,
    costCr,
    location: isVeh ? 'Vehicle' : 'Carried',
    equipped: !isVeh,
    notes: summary?.primaryStat || '',
    sourceBuildId,
  };

  const stats: [string, string][] = [
    ['Armor Value (TimeLords / SpaceTime)', `${tlAv}/${Math.round(tlAv * 0.5)}`],
    ['Body Points (BP)', `${bp}`],
    ...(isVeh && speedMs > 0
      ? ([['Top Speed (m/s · kph)', `${Math.round(speedMs)} m/s (${Math.round(speedMs * 3.6)} kph)`]] as [string, string][])
      : []),
    ['Mass & Size', `${massKg} kg · ${gear.size}`],
    ['Tech Level & Cost', `TL${tl} · ${costCr.toLocaleString()} Cr`],
  ];
  return {
    title: name,
    systemLabel: isVeh ? 'TimeLords / SpaceTime (Vehicle)' : 'TimeLords / SpaceTime (Equipment)',
    itemKind: isVeh ? 'vehicle' : 'gear',
    stats,
    copyText: formatTimeLordsItemCopy(name, isVeh ? 'Vehicle' : 'Equipment', stats),
    gear,
  };
}

/** Recalculate a SavedBuild through its Forge math engine for 100% accurate native 3G3 → TimeLords stats */
export function convertSavedBuildToTimeLords(build: SavedBuild): TimeLordsConversionCard {
  const payload = (build.payload || {}) as Record<string, unknown>;
  let weaponResult: CalcResult | null = null;
  let vehicleResult: VehicleResult | null = null;
  let systemsResult: CalcResult | null = null;

  try {
    if (build.category === 'conventional') {
      weaponResult = calcConventional({ ...DEFAULT_CONV, ...(payload as Partial<ConventionalInput>) });
    } else if (build.category === 'energy') {
      weaponResult = calcEnergy({ ...DEFAULT_ENERGY, ...(payload as Partial<EnergyInput>) });
    } else if (build.category === 'melee') {
      weaponResult = calcMelee({ ...DEFAULT_MELEE, ...(payload as Partial<MeleeInput>) });
    } else if (build.category === 'special') {
      weaponResult = calcSpecial({ ...DEFAULT_SPECIAL, ...(payload as Partial<SpecialInput>) });
    } else if (build.category === 'reverse') {
      weaponResult = calcReverse({ ...DEFAULT_REVERSE, ...(payload as Partial<ReverseInput>) });
    } else if (build.category === 'vehicle') {
      vehicleResult = calcVehicle({ ...DEFAULT_VEHICLE, ...(payload as Partial<VehicleInput>) });
    } else if (build.category === 'systems') {
      if (build.subTab === 'armor') {
        systemsResult = calcArmor({ ...DEFAULT_ARMOR, ...(payload as Partial<ArmorInput>) });
      } else if (build.subTab === 'explosion') {
        systemsResult = calcExplosion({ ...DEFAULT_EXPLOSION, ...(payload as Partial<ExplosionInput>) });
      } else if (build.subTab === 'veh_weapon') {
        systemsResult = calcVehicleWeapon({ ...DEFAULT_VEH_WEAPON, ...(payload as Partial<VehicleWeaponInput>) });
      }
    }
  } catch {
    // Fallback to summary conversion below
  }

  return convertForgeBuildToTimeLords({
    name: build.name,
    category: build.category,
    subTab: build.subTab,
    tl: build.tl,
    summary: build.summary,
    weaponResult,
    vehicleResult,
    systemsResult,
    sourceBuildId: build.id,
  });
}

function formatTimeLordsItemCopy(name: string, kind: string, stats: [string, string][]): string {
  const lines = [`**${name}** — *TimeLords / SpaceTime (${kind})*`, '```'];
  for (const [k, v] of stats) {
    lines.push(`${k.padEnd(32, ' ')} ${v}`);
  }
  lines.push('```');
  return lines.join('\n');
}

// ── OFFICIAL BIDIRECTIONAL CHARACTER CONVERTERS (CORPS TIMELORDS P. 106) ────

function stAttrToCorpsAttr(attr: STAttrKey): (typeof CHAR_ATTR_KEYS)[number] {
  if (attr === 'STR') return 'STR';
  if (attr === 'DEX') return 'AGL';
  if (attr === 'INT' || attr === 'PER') return 'AWR';
  if (attr === 'WIL' || attr === 'BRV' || attr === 'APP') return 'WIL';
  if (attr === 'CON' || attr === 'STA') return 'HLT';
  return 'POW';
}

function corpsAttrToStAttr(attr: (typeof CHAR_ATTR_KEYS)[number]): STAttrKey {
  if (attr === 'STR') return 'STR';
  if (attr === 'AGL') return 'DEX';
  if (attr === 'AWR') return 'INT';
  if (attr === 'WIL') return 'WIL';
  if (attr === 'HLT') return 'CON';
  return 'POW';
}

/**
 * Convert a SpaceTime / TimeLords Character -> CORPS Character
 * Follows CORPS TimeLords v1.0 p. 106 ("Converting from 2nd edition TimeLords")
 * and BTRC Conversions 1 (p. 1.1) verbatim.
 */
export function convertSpaceTimeToCorps(st: SpaceTimeCharacter): {
  character: CorpsCharacter;
  report: string[];
} {
  const d = calcSpaceTimeCharacter(st);
  const eff = d.healthyAttrs;
  const report: string[] = [];

  // Attributes (CORPS TimeLords p. 106 — fractions round down, min 1)
  const str = Math.max(1, Math.floor(eff.STR / 2));
  const agl = Math.max(1, Math.floor(eff.DEX / 2));
  const awr = Math.max(1, Math.floor((eff.INT + eff.PER) / 4));
  const wil = Math.max(1, Math.floor((eff.WIL + eff.BRV) / 4));
  const hlt = Math.max(1, Math.floor((eff.CON + eff.STA) / 4));
  const pow = eff.POW > 0 ? Math.max(1, Math.floor(eff.POW / 2)) : 0;

  report.push(
    `Attributes: STR ${eff.STR}→${str}, DEX ${eff.DEX}→AGL ${agl}, (INT ${eff.INT}+PER ${eff.PER})/4→AWR ${awr}, (WIL ${eff.WIL}+BRV ${eff.BRV})/4→WIL ${wil}, (CON ${eff.CON}+STA ${eff.STA})/4→HLT ${hlt}${pow > 0 ? `, POW ${eff.POW}→${pow}` : ''}.`
  );

  // Ads & Lims (CORPS TimeLords p. 106)
  const advDisads: CharAdvDisad[] = [];

  // 1. Appearance conversion
  if (eff.APP >= 14) {
    const bonus = Math.max(1, Math.floor((eff.APP - 12) / 2));
    advDisads.push({
      id: makeStId('ad'),
      name: `Attractive / High Appearance (+${bonus} Physical Ad on WIL reactions)`,
      ap: bonus * 2,
      sp: 0,
      note: `Converted from TimeLords Appearance ${eff.APP} (CORPS TimeLords p. 106)`,
    });
    report.push(`Appearance ${eff.APP} → +${bonus} Physical Ad on WIL reaction rolls.`);
  } else if (eff.APP <= 8) {
    const pen = 1 + (8 - eff.APP);
    advDisads.push({
      id: makeStId('lim'),
      name: `Unattractive / Low Appearance (+${pen} Physical Lim on interpersonal skills)`,
      ap: -(pen * 2),
      sp: 0,
      note: `Converted from TimeLords Appearance ${eff.APP} (CORPS TimeLords p. 106)`,
    });
    report.push(`Appearance ${eff.APP} → +${pen} Physical Lim on interpersonal skills.`);
  }

  // 2. Body Points → Toughness / Frailness (CORPS TimeLords p. 106)
  if (d.bodyPoints <= 19) {
    advDisads.push({
      id: makeStId('bp'),
      name: 'Frailness (×1.2)',
      ap: -10,
      sp: 0,
      note: `Converted from ${d.bodyPoints} BP (15–19 BP = Frailness ×1.2)`,
    });
    report.push(`Body Points ${d.bodyPoints} → Frailness ×1.2.`);
  } else if (d.bodyPoints <= 24) {
    advDisads.push({
      id: makeStId('bp'),
      name: 'Frailness (×1.1)',
      ap: -5,
      sp: 0,
      note: `Converted from ${d.bodyPoints} BP (20–24 BP = Frailness ×1.1)`,
    });
    report.push(`Body Points ${d.bodyPoints} → Frailness ×1.1.`);
  } else if (d.bodyPoints >= 30 && d.bodyPoints <= 34) {
    advDisads.push({
      id: makeStId('bp'),
      name: 'Toughness (×0.9)',
      ap: 0,
      sp: 6,
      note: `Converted from ${d.bodyPoints} BP (30–34 BP = Toughness ×0.9)`,
    });
    report.push(`Body Points ${d.bodyPoints} → Toughness ×0.9.`);
  } else if (d.bodyPoints >= 35 && d.bodyPoints <= 39) {
    advDisads.push({
      id: makeStId('bp'),
      name: 'Toughness (×0.8)',
      ap: 0,
      sp: 12,
      note: `Converted from ${d.bodyPoints} BP (35–39 BP = Toughness ×0.8)`,
    });
    report.push(`Body Points ${d.bodyPoints} → Toughness ×0.8.`);
  } else if (d.bodyPoints >= 40) {
    advDisads.push({
      id: makeStId('bp'),
      name: 'Toughness (×0.7)',
      ap: 0,
      sp: 18,
      note: `Converted from ${d.bodyPoints} BP (40+ BP = Toughness ×0.7)`,
    });
    report.push(`Body Points ${d.bodyPoints} → Toughness ×0.7.`);
  }

  // 3. Traits / Limitations (level / 2 round down per p. 106)
  for (const tr of st.traits || []) {
    if (!tr.name.trim()) continue;
    const rawVal = Math.round(Number(tr.value) || 0);
    const half = rawVal === 0 ? 0 : rawVal < 0 ? -Math.max(1, Math.floor(Math.abs(rawVal) / 2)) : Math.max(1, Math.floor(rawVal / 2));
    advDisads.push({
      id: makeStId('tr'),
      name: tr.name,
      ap: tr.pool === 'A' ? half : 0,
      sp: tr.pool === 'S' ? half : 0,
      note: `Converted from SpaceTime/TimeLords Trait (${rawVal >= 0 ? `+${rawVal}` : rawVal} ${tr.pool})`,
    });
  }

  // 4. Skills (Primary skill / 2 capped at governing CORPS attribute, excess noted)
  const corpsAttrs = { STR: str, AGL: agl, AWR: awr, WIL: wil, HLT: hlt, POW: pow };
  const skills: CharSkill[] = [];
  for (const sk of st.skills || []) {
    if (!sk.name.trim()) continue;
    const cAttr = stAttrToCorpsAttr(sk.attr);
    const rawLevel = Math.max(1, Math.floor(sk.level / 2));
    const cap = Math.max(1, corpsAttrs[cAttr] || 1);
    const clampedLevel = Math.min(cap, rawLevel);
    const excess = Math.max(0, rawLevel - cap);
    const cleanName = sk.name.replace(/\([^)]*\)/g, '').trim() || sk.name;
    skills.push({
      id: makeStId('sk'),
      name: cleanName,
      attr: cAttr,
      level: clampedLevel,
      costShift: sk.skillDiff >= 4 ? 1 : sk.skillDiff <= -4 ? -1 : 0,
      misc: 0,
      exp: Math.floor((sk.bank || 0) / 2),
      isFree: Boolean(sk.isFreeNative),
      secondary:
        excess > 0
          ? [
              {
                id: makeStId('sub'),
                name: `${cleanName} Specialty`,
                level: Math.min(clampedLevel + excess, clampedLevel + 4),
                costShift: 0,
                misc: 0,
                exp: 0,
                tertiary: [],
              },
            ]
          : [],
    });
  }
  report.push(`Converted ${skills.length} skills (TimeLords level ÷ 2, capped at governing CORPS attribute).`);

  // 5. Equipment (Ranged, HTH, Armor, Gear)
  const equipment: CharEquipmentItem[] = [
    ...(st.rangedWeapons || []).map((w) => convertSpaceTimeItemToCorps(w, 'ranged')),
    ...(st.hthWeapons || []).map((w) => convertSpaceTimeItemToCorps(w, 'hth')),
    ...(st.armors || []).map((a) => convertSpaceTimeItemToCorps(a, 'armor')),
    ...(st.equipment || []).map((g) => convertSpaceTimeItemToCorps(g, 'gear')),
  ];
  if (equipment.length > 0) {
    report.push(`Converted ${equipment.length} equipment/weapon/armor items using 3G3 → CORPS rules.`);
  }

  const parsedAge = Math.max(1, parseFirstNum(st.age, 24));
  const convNotes = [
    st.notes?.trim() || '',
    `--- Converted from SpaceTime / TimeLords (${st.name}) ---`,
    ...report,
  ]
    .filter(Boolean)
    .join('\n');

  const character: CorpsCharacter = {
    ...makeDefaultCharacter(),
    id: makeStId('char'),
    name: `${st.name || 'Operative'} (CORPS)`,
    occupation: st.background || 'TimeLords / SpaceTime Convert',
    folder: st.folder || 'General',
    campaignTl: Math.max(1, Math.min(19, Math.round(Number(st.techLevel ?? 10)))),
    background: st.background || '',
    age: parsedAge,
    heightCm: d.heightCm,
    weightKg: d.weightKg,
    weightDetachedFromStr: true,
    locked: false,
    attrs: corpsAttrs,
    advDisads,
    skills,
    equipment,
    notes: convNotes,
    photos: (st.photos || []).map((p) => ({ ...p })),
    activePhotoIdx: st.activePhotoIdx || 0,
    photoViewMode: st.photoViewMode || 'single',
    extraSavingsCr: Math.max(0, Math.round(d.remainingCreditsCr)),
  };

  return { character, report };
}

/**
 * Convert a CORPS Character -> SpaceTime / TimeLords Character
 * Clean inverse of CORPS TimeLords p. 106 & BTRC Conversions 1 (p. 1.1).
 */
export function convertCorpsToSpaceTime(corps: CorpsCharacter): {
  character: SpaceTimeCharacter;
  report: string[];
} {
  const cDerived = calcCharacter(corps);
  const eff = cDerived.effectiveAttrs;
  const report: string[] = [];

  const str = Math.max(1, Math.round(eff.STR * 2));
  const dex = Math.max(1, Math.round(eff.AGL * 2));
  const intVal = Math.max(1, Math.round(eff.AWR * 2));
  const per = Math.max(1, Math.round(eff.AWR * 2));
  const wil = Math.max(1, Math.round(eff.WIL * 2));
  const brv = Math.max(1, Math.round(eff.WIL * 2));
  const con = Math.max(1, Math.round(eff.HLT * 2));
  const sta = Math.max(1, Math.round(eff.HLT * 2));
  const pow = eff.POW > 0 ? Math.max(1, Math.round(eff.POW * 2)) : 0;
  let app = 11;

  const traits: STTrait[] = [];
  for (const ad of corps.advDisads || []) {
    if (!ad.name.trim()) continue;
    const low = ad.name.toLowerCase();
    if (low.includes('attractive') || low.includes('appearance')) {
      if (ad.ap > 0) app = Math.min(20, app + Math.max(2, ad.ap));
      else if (ad.ap < 0) app = Math.max(4, app - Math.max(2, Math.abs(ad.ap)));
    }
    const val = ad.ap !== 0 ? ad.ap * 2 : ad.sp * 2;
    traits.push({
      id: makeStId('tr'),
      name: ad.name,
      value: val,
      pool: ad.ap !== 0 ? 'A' : 'S',
      note: ad.note || 'Converted from CORPS Ad/Lim (×2)',
    });
  }

  report.push(
    `Attributes: STR ${eff.STR}→${str}, AGL ${eff.AGL}→DEX ${dex}, AWR ${eff.AWR}→INT/PER ${intVal}, WIL ${eff.WIL}→WIL/BRV ${wil}, HLT ${eff.HLT}→CON/STA ${con}${pow > 0 ? `, POW ${eff.POW}→${pow}` : ''}.`
  );

  // Skills: level * 2; CORPS Secondary & Tertiary sub-skills convert as nested SpaceTime Specific Skills
  const skills: STSkill[] = [];
  let specificCount = 0;
  for (const sk of corps.skills || []) {
    if (!sk.name.trim()) continue;
    const stAttr = corpsAttrToStAttr(sk.attr);
    const diff = sk.costShift !== 0 ? sk.costShift * 4 : 0;
    const parentId = makeStId('sk');
    const parentLevel = Math.max(1, Math.round(sk.level * 2));
    skills.push({
      id: parentId,
      name: `${sk.name} (${stAttr})(${diff >= 0 ? `+${diff}` : diff})`,
      attr: stAttr,
      attrs: [stAttr],
      level: parentLevel,
      skillDiff: diff,
      bank: Math.max(0, Math.round((sk.exp || 0) * 2)),
      isFreeNative: Boolean(sk.isFree),
    });
    const maxChildSpec = Math.max(0, Math.min(parentLevel, 40 - parentLevel));
    for (const sub of sk.secondary || []) {
      if (!sub.name.trim()) continue;
      const subLevel = sub.level > 0 ? Math.max(1, Math.min(maxChildSpec, Math.round(sub.level * 2))) : 0;
      skills.push({
        id: makeStId('sksp'),
        name: sub.name,
        attr: stAttr,
        attrs: [stAttr],
        level: subLevel,
        skillDiff: 0,
        bank: Math.max(0, Math.round((sub.exp || 0) * 2)),
        isSpecific: true,
        parentSkillId: parentId,
        isCatalog: false,
      });
      specificCount++;
      for (const ter of sub.tertiary || []) {
        if (!ter.name.trim()) continue;
        const terRaw = Math.round(((Number(sub.level) || 0) + (Number(ter.level) || 0)) * 2);
        const terLevel = terRaw > 0 ? Math.max(1, Math.min(maxChildSpec, terRaw)) : 0;
        skills.push({
          id: makeStId('sksp'),
          name: `${sub.name}: ${ter.name}`,
          attr: stAttr,
          attrs: [stAttr],
          level: terLevel,
          skillDiff: 0,
          bank: Math.max(0, Math.round((ter.exp || 0) * 2)),
          isSpecific: true,
          parentSkillId: parentId,
          isCatalog: false,
        });
        specificCount++;
      }
    }
  }
  report.push(
    `Converted ${skills.length - specificCount} primary skills and ${specificCount} nested Specific Skills (secondary/tertiary, CORPS × 2).`
  );

  // Height & Weight: derive weight from converted SpaceTime STR when CORPS weight tracks STR; preserve customWeightKg if detached
  const targetHeight = Math.max(50, Math.round(corps.heightCm || 175));
  let bestRoll = 5;
  let bestDiff = Infinity;
  for (let i = 0; i < ST_HEIGHT_BY_ROLL.length; i++) {
    const dH = Math.abs(ST_HEIGHT_BY_ROLL[i] - targetHeight);
    if (dH < bestDiff) {
      bestDiff = dH;
      bestRoll = i + 1;
    }
  }
  const hasDetachedWeight = Boolean(corps.weightDetachedFromStr);
  const customHeightCm = bestDiff > 2 ? targetHeight : null;
  const customWeightKg =
    hasDetachedWeight && corps.weightKg > 0 ? Math.round(corps.weightKg) : null;

  // Equipment
  const rangedWeapons: STRangedWeapon[] = [];
  const hthWeapons: STHthWeapon[] = [];
  const armors: STArmorItem[] = [];
  const equipment: STGearItem[] = [];

  for (const item of corps.equipment || []) {
    const conv = convertCorpsEquipToSpaceTime(item);
    if (conv.kind === 'ranged' && conv.ranged) rangedWeapons.push(conv.ranged);
    else if (conv.kind === 'hth' && conv.hth) hthWeapons.push(conv.hth);
    else if (conv.kind === 'armor' && conv.armor) armors.push(conv.armor);
    else if (conv.gear) equipment.push(conv.gear);
  }
  if ((corps.equipment || []).length > 0) {
    report.push(`Converted ${corps.equipment.length} CORPS equipment items into SpaceTime/TimeLords stats.`);
  }

  // Auto-size starting AP & SP budgets cleanly so the converted character starts balanced
  const draft = createBlankSpaceTimeCharacter({
    name: `${corps.name || 'Operative'} (SpaceTime)`,
    background: corps.occupation || corps.background || '',
    age: String(corps.age || 24),
    folder: corps.folder || 'General',
    sex: 'unspecified',
    origin: 'earth',
    techLevel: Math.max(0, Math.min(25, Math.round(Number(corps.campaignTl ?? 10)))),
    heightRoll: bestRoll,
    customHeightCm,
    customWeightKg,
    attrs: {
      STR: { base: str, adj: 0, bank: 0 },
      DEX: { base: dex, adj: 0, bank: 0 },
      CON: { base: con, adj: 0, bank: 0 },
      INT: { base: intVal, adj: 0, bank: 0 },
      WIL: { base: wil, adj: 0, bank: 0 },
      BRV: { base: brv, adj: 0, bank: 0 },
      PER: { base: per, adj: 0, bank: 0 },
      APP: { base: app, adj: 0, bank: 0 },
      STA: { base: sta, adj: 0, bank: 0 },
      POW: { base: pow, adj: 0, bank: 0 },
    },
    traits,
    skills,
    rangedWeapons,
    hthWeapons,
    armors,
    equipment,
    baseCreditsCr: Math.max(1000, Math.round(corps.extraSavingsCr || 1000)),
    notes: '',
    photos: (corps.photos || []).map((p) => ({ ...p })),
    activePhotoIdx: corps.activePhotoIdx || 0,
    photoViewMode: corps.photoViewMode || 'single',
  });

  const calc = calcSpaceTimeCharacter(draft);
  report.push(
    hasDetachedWeight && customWeightKg
      ? `Weight preserved at custom ${calc.weightKg} kg (${calc.bodyPoints} BP/BR).`
      : `Weight derived from ${calc.heightCm} cm & SpaceTime STR ${str} → ${calc.weightKg} kg (${calc.bodyPoints} BP/BR).`
  );
  draft.startingAp = Math.max(300, Math.ceil(calc.apSpentTotal / 50) * 50);
  draft.startingSp = Math.max(600, Math.ceil(calc.spSpentTotal / 50) * 50);
  draft.notes = [
    corps.notes?.trim() || '',
    `--- Converted from CORPS (${corps.name}) ---`,
    ...report,
  ]
    .filter(Boolean)
    .join('\n');

  return { character: draft, report };
}
