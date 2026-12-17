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
export type STSkillCostMode = 'spacetime_raw' | 'timelords_2e';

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

export interface STAttrEntry {
  base: number;
  adj: number;
  bank: number;
}

export interface STTrait {
  id: string;
  name: string;
  /** Negative values grant bonus points (Disadvantages); positive values spend points (Advantages) */
  value: number;
  pool: STPoolType;
  note?: string;
}

export interface STSkill {
  id: string;
  name: string;
  attr: STAttrKey;
  level: number;
  /** Skill-inherent difficulty rating from SpaceTime p. 30 (e.g. +0, +2, +4, +6, -5) */
  skillDiff: number;
  /** Optional override for Apt column (e.g. Closely Related skill starting higher, or 0 for Specific Skills) */
  customApt?: number | null;
  /** Unspent banked skill points invested toward next level */
  bank: number;
  /** SpaceTime p. 21: Native language starts at 14 for free (0 SP) */
  isFreeNative?: boolean;
  /** Specific skills start at level 0 rather than Apt */
  isSpecific?: boolean;
  note?: string;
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
  notes?: string;
  sourceBuildId?: string;
}

export interface STHthWeapon {
  id: string;
  name: string;
  dv: number;
  dmgClass: STDamageClass;
  ia: number;
  init: number;
  skill: string;
  massKg: number;
  size: string;
  lengthM: number;
  tl: number;
  costCr: number;
  hands: string;
  useTwoHanded?: boolean;
  av: number;
  bp: number;
  equipped: boolean;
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

export interface SpaceTimeCharacter {
  system: 'spacetime';
  id: string;
  name: string;
  background: string;
  age: string;
  folder?: string;
  locked?: boolean;
  /** 1..10 corresponding to SpaceTime p. 21 Height table (<2 = 150cm .. >9 = 200cm, 5 = 175cm) */
  heightRoll: number;
  heightMod: number;
  heightPool: STPoolType;
  /** Direct kg adjustment or roll mod from p. 21 Weight table */
  weightMod: number;
  weightPool: STPoolType;
  /** Optional custom height/weight override if user wants non-table physique */
  customHeightCm?: number | null;
  customWeightKg?: number | null;
  startingAp: number;
  startingSp: number;
  skillCostMode: STSkillCostMode;
  useOptionalDiff: boolean;
  attrs: Record<STAttrKey, STAttrEntry>;
  /** Manual bonus/mod in the wireframe Initiative cell */
  initiativeMod: number;
  /** Optional skill ID used for the Combat quick-box "Init 19 MA" display */
  initSkillId?: string | null;
  /** Current Body Point & Bruise Point damage sustained */
  bpDamage: number;
  brDamage: number;
  /** SpaceTime p. 122 7x6 Impairments Matrix */
  impairments: Record<STImpairLocKey, Record<STImpairStatKey, number>>;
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
  notes: string;
  photos: CharPhoto[];
  activePhotoIdx: number;
  photoViewMode: 'single' | 'grid';
}

export interface STDerivedSkill {
  id: string;
  apt: number;
  attrCostMod: number;
  totalDiff: number;
  spCost: number;
}

export interface STDerived {
  effectiveAttrs: Record<STAttrKey, number>;
  aptitudes: Record<STAttrKey, number>;
  impairmentTotals: Record<STImpairStatKey, number>;
  heightCm: number;
  weightKg: number;
  bodyPoints: number;
  bruisePoints: number;
  currentBp: number;
  currentBr: number;
  physicalSpeedBase: number;
  physicalSpeedEff: number;
  mentalSpeed: number;
  activePhases: number[];
  offPhaseMod: number;
  maxLiftKg: number;
  freeCarryKg: number;
  carriedMassKg: number;
  encumbranceSteps: number;
  encumbranceSpeedPenalty: number;
  runningSpeedMs: number;
  punchDv: number;
  punchClass: STDamageClass;
  kickDv: number;
  kickClass: STDamageClass;
  martialArtsLevel: number;
  quickInitValue: number;
  quickInitLabel: string;
  apSpentAttrs: number;
  apSpentHeightWeight: number;
  apSpentTraits: number;
  apSpentTotal: number;
  apAvailable: number;
  spSpentSkills: number;
  spSpentHeightWeight: number;
  spSpentTraits: number;
  spSpentTotal: number;
  spAvailable: number;
  skillBreakdown: Record<string, STDerivedSkill>;
  powerLevel: number;
  totalCreditsCr: number;
  totalEquipmentCostCr: number;
  remainingCreditsCr: number;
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

/** SpaceTime p. 31 Universal Modifier Chart (UMC): each ±1 modifier = ±5% */
export function stApplyUmc(baseVal: number, mod: number): number {
  const mult = Math.max(0.05, 1 + (Number(mod) || 0) * 0.05);
  return Math.round(baseVal * mult);
}

/** SpaceTime p. 21 Height & Weight Table (rows 1..10 = <2..>9, cols STR 6..15) */
const ST_HEIGHT_BY_ROLL: number[] = [150, 160, 165, 170, 175, 180, 185, 190, 195, 200];

const ST_WEIGHT_TABLE: number[][] = [
  // STR: 6   7   8   9  10  11  12  13  14  15
  [44, 46, 48, 50, 52, 54, 57, 60, 63, 66], // 1: 150cm (<2)
  [48, 50, 52, 54, 56, 59, 62, 65, 68, 72], // 2: 160cm
  [51, 53, 56, 58, 61, 64, 67, 70, 74, 78], // 3: 165cm
  [54, 57, 59, 62, 65, 68, 71, 75, 79, 83], // 4: 170cm
  [58, 61, 64, 67, 70, 73, 77, 81, 85, 89], // 5: 175cm  (STR 11 = 73kg!)
  [61, 64, 67, 71, 74, 78, 82, 86, 90, 95], // 6: 180cm
  [65, 68, 71, 75, 79, 83, 87, 91, 96, 101], // 7: 185cm
  [69, 72, 76, 79, 83, 88, 92, 97, 102, 107], // 8: 190cm
  [73, 76, 80, 84, 88, 93, 97, 102, 107, 113], // 9: 195cm
  [77, 81, 85, 89, 93, 98, 103, 108, 114, 120], // 10: 200cm (>9)
];

export function stHeightWeightFromTable(
  heightRoll: number,
  heightMod: number,
  strVal: number,
  weightMod: number
): { heightCm: number; weightKg: number } {
  const effHeightIdx = Math.max(1, Math.min(10, Math.round(heightRoll + heightMod))) - 1;
  const heightCm = ST_HEIGHT_BY_ROLL[effHeightIdx];

  const effStrCol = Math.max(6, Math.min(15, Math.round(strVal + weightMod)));
  let weightKg = ST_WEIGHT_TABLE[effHeightIdx][effStrCol - 6];
  // Extrapolate smoothly outside STR 6..15
  if (strVal + weightMod > 15) {
    const extra = Math.round(strVal + weightMod - 15);
    weightKg = Math.round(weightKg * Math.pow(1.05, extra));
  } else if (strVal + weightMod < 6) {
    const under = Math.round(6 - (strVal + weightMod));
    weightKg = Math.max(20, Math.round(weightKg * Math.pow(0.95, under)));
  }
  return { heightCm, weightKg };
}

/** SpaceTime pp. 21-22: Body Points & Bruise Points = round(sqrt(massKg) * 3.3) */
export function stBodyPoints(massKg: number): number {
  return Math.max(1, Math.round(Math.sqrt(Math.max(1, massKg)) * 3.3));
}

/** SpaceTime p. 42: 10-Phase Action Sequence & Off-Phase Penalty */
export function stActionsForSpeed(physSpeed: number): { phases: number[]; offPhaseMod: number } {
  const s = Math.max(1, Math.round(physSpeed));
  if (s <= 2) return { phases: [5], offPhaseMod: -9 };
  if (s <= 4) return { phases: [3, 8], offPhaseMod: -8 };
  if (s <= 6) return { phases: [2, 5, 8], offPhaseMod: -7 };
  if (s <= 8) return { phases: [1, 4, 7, 9], offPhaseMod: -6 };
  if (s <= 10) return { phases: [1, 3, 5, 7, 10], offPhaseMod: -5 };
  if (s <= 12) return { phases: [1, 3, 5, 7, 9, 10], offPhaseMod: -4 };
  if (s <= 14) return { phases: [1, 2, 3, 5, 7, 9, 10], offPhaseMod: -3 };
  if (s <= 16) return { phases: [1, 2, 3, 5, 7, 8, 9, 10], offPhaseMod: -2 };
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

/** SpaceTime p. 55 Melee Weapon DV with Strength: baseDV + (STR - 10)*2 + (+10 if 2H bonus, -6 if 2H used 1H) */
export function stMeleeWeaponWithStr(
  baseDv: number,
  strVal: number,
  hands: string,
  useTwoHanded?: boolean
): number {
  const strBonus = (Math.round(strVal) - 10) * 2;
  const h = (hands || '1H').toUpperCase();
  let gripMod = 0;
  if (h.includes('1/2') && useTwoHanded) gripMod = 10;
  else if (h === '2H' && useTwoHanded === false) gripMod = -6;
  return Math.max(1, Math.round(baseDv + strBonus + gripMod));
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

/** SpaceTime p. 60 Damage Level (ratio of damage to BP) */
export function stDamageLevel(damage: number, maxBp: number): { level: number; label: string } {
  const pct = maxBp > 0 ? (damage / maxBp) * 100 : 100;
  if (pct <= 10) return { level: 1, label: 'Level 1 (Minor — ≤10% BP)' };
  if (pct <= 25) return { level: 2, label: 'Level 2 (Light — 11–25% BP)' };
  if (pct <= 40) return { level: 3, label: 'Level 3 (Moderate — 26–40% BP)' };
  if (pct <= 60) return { level: 4, label: 'Level 4 (Serious — 41–60% BP)' };
  if (pct <= 80) return { level: 5, label: 'Level 5 (Critical — 61–80% BP)' };
  return { level: 6, label: 'Level 6 (Mortal — >80% BP)' };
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
    folder: 'General',
    locked: false,
    heightRoll: 5,
    heightMod: 0,
    heightPool: 'A',
    weightMod: 0,
    weightPool: 'A',
    customHeightCm: null,
    customWeightKg: null,
    startingAp: 300,
    startingSp: 600,
    skillCostMode: 'spacetime_raw',
    useOptionalDiff: true,
    attrs: baseAttrs,
    initiativeMod: 0,
    initSkillId: null,
    bpDamage: 0,
    brDamage: 0,
    impairments: createEmptyImpairments(),
    traits: [],
    skills: [
      {
        id: makeStId('sk'),
        name: 'English (INT)(-5)',
        attr: 'INT',
        level: 14,
        skillDiff: -5,
        bank: 0,
        isFreeNative: true,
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
    notes: '',
    photos: [],
    activePhotoIdx: 0,
    photoViewMode: 'single',
    ...overrides,
  };
}

/** Normalize loaded JSON safely so older or partial SpaceTime records never crash */
export function normalizeSpaceTimeCharacter(raw: Partial<SpaceTimeCharacter> | null | undefined): SpaceTimeCharacter {
  const blank = createBlankSpaceTimeCharacter();
  if (!raw || typeof raw !== 'object') return blank;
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
  const impairments = createEmptyImpairments();
  if (raw.impairments && typeof raw.impairments === 'object') {
    for (const loc of ST_IMPAIR_LOCS) {
      const row = raw.impairments[loc.key];
      if (row && typeof row === 'object') {
        for (const stat of ST_IMPAIR_STATS) {
          impairments[loc.key][stat] = Math.round(Number(row[stat]) || 0);
        }
      }
    }
  }
  return {
    ...blank,
    ...raw,
    system: 'spacetime',
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id : blank.id,
    name: typeof raw.name === 'string' ? raw.name : blank.name,
    background: typeof raw.background === 'string' ? raw.background : '',
    age: raw.age !== undefined ? String(raw.age) : '24',
    folder: typeof raw.folder === 'string' && raw.folder.trim() ? raw.folder : 'General',
    locked: Boolean(raw.locked),
    heightRoll: Math.max(1, Math.min(10, Math.round(Number(raw.heightRoll) || 5))),
    heightMod: Math.round(Number(raw.heightMod) || 0),
    heightPool: raw.heightPool === 'S' ? 'S' : 'A',
    weightMod: Math.round(Number(raw.weightMod) || 0),
    weightPool: raw.weightPool === 'S' ? 'S' : 'A',
    startingAp: Math.max(0, Math.round(Number(raw.startingAp ?? 300))),
    startingSp: Math.max(0, Math.round(Number(raw.startingSp ?? 600))),
    skillCostMode: raw.skillCostMode === 'timelords_2e' ? 'timelords_2e' : 'spacetime_raw',
    useOptionalDiff: raw.useOptionalDiff !== false,
    attrs,
    impairments,
    traits: Array.isArray(raw.traits) ? raw.traits : [],
    skills: Array.isArray(raw.skills) ? raw.skills : [],
    rangedWeapons: Array.isArray(raw.rangedWeapons) ? raw.rangedWeapons : [],
    hthWeapons: Array.isArray(raw.hthWeapons) ? raw.hthWeapons : [],
    armors: Array.isArray(raw.armors) ? raw.armors : [],
    equipment: Array.isArray(raw.equipment) ? raw.equipment : [],
    enhancements: Array.isArray(raw.enhancements) ? raw.enhancements : [],
    psionics: Array.isArray(raw.psionics) ? raw.psionics : [],
    photos: Array.isArray(raw.photos) ? raw.photos : [],
    activePhotoIdx: Math.max(0, Math.round(Number(raw.activePhotoIdx) || 0)),
    photoViewMode: raw.photoViewMode === 'grid' ? 'grid' : 'single',
  };
}

/** Calculate SP cost of a single SpaceTime/TimeLords skill */
export function calcSpaceTimeSkillCost(
  skill: STSkill,
  govAttrVal: number,
  mode: STSkillCostMode,
  useOptionalDiff: boolean
): STDerivedSkill {
  const baseApt = skill.isSpecific ? 0 : stAptitude(govAttrVal);
  const apt =
    skill.customApt !== undefined && skill.customApt !== null
      ? Math.max(0, Math.round(skill.customApt))
      : baseApt;
  const attrCostMod = useOptionalDiff ? stAttrCostMod(govAttrVal) : 0;
  const totalDiff = useOptionalDiff ? Math.round((Number(skill.skillDiff) || 0) + attrCostMod) : 0;
  const bank = Math.max(0, Math.round(Number(skill.bank) || 0));
  const lvl = Math.max(0, Math.round(Number(skill.level) || 0));

  if (skill.isFreeNative || lvl <= 0) {
    return { id: skill.id, apt, attrCostMod, totalDiff, spCost: bank };
  }

  const mult = useOptionalDiff ? Math.max(0.1, 1 + totalDiff * 0.05) : 1;
  let spCost = 0;
  if (mode === 'timelords_2e') {
    // Matches the TimeLords 2E / Karissa spreadsheet: ceil(floor(L^2 / 2) * (1 + Diff*0.05)) + bank
    const raw = Math.floor((lvl * lvl) / 2);
    spCost = Math.ceil(raw * mult) + bank;
  } else {
    // SpaceTime (1988) pp. 21 & 30 RAW: (L^2 - Apt^2) modified by UMC Diff + bank
    if (lvl <= apt) {
      spCost = bank;
    } else {
      const raw = lvl * lvl - apt * apt;
      spCost = Math.round(raw * mult) + bank;
    }
  }
  return { id: skill.id, apt, attrCostMod, totalDiff, spCost: Math.max(0, spCost) };
}

/** Full SpaceTime / TimeLords Character Derived Calculation Engine */
export function calcSpaceTimeCharacter(ch: SpaceTimeCharacter): STDerived {
  // 1. Sum impairment columns
  const impairmentTotals: Record<STImpairStatKey, number> = {
    INT: 0,
    DEX: 0,
    STR: 0,
    STA: 0,
    RUN: 0,
    SKILL: 0,
  };
  for (const loc of ST_IMPAIR_LOCS) {
    const row = ch.impairments?.[loc.key];
    if (!row) continue;
    for (const st of ST_IMPAIR_STATS) {
      impairmentTotals[st] += Number(row[st]) || 0;
    }
  }

  // 2. Effective attributes & aptitudes
  const effectiveAttrs = {} as Record<STAttrKey, number>;
  const aptitudes = {} as Record<STAttrKey, number>;
  let apSpentAttrs = 0;

  for (const k of ST_ATTR_KEYS) {
    const entry = ch.attrs[k] || { base: 0, adj: 0, bank: 0 };
    const impMod =
      k === 'INT' || k === 'DEX' || k === 'STR' || k === 'STA'
        ? impairmentTotals[k]
        : 0;
    const eff = Math.max(0, Math.round(entry.base + entry.adj + impMod));
    effectiveAttrs[k] = eff;
    aptitudes[k] = stAptitude(eff);
    apSpentAttrs += stAttrCost(entry.base) + Math.max(0, Math.round(entry.bank || 0));
  }

  // 3. Height & Weight (SpaceTime p. 21)
  const tableHw = stHeightWeightFromTable(
    ch.heightRoll,
    ch.heightMod,
    ch.attrs.STR?.base ?? 10,
    ch.weightMod
  );
  const heightCm =
    ch.customHeightCm && ch.customHeightCm > 0 ? Math.round(ch.customHeightCm) : tableHw.heightCm;
  const weightKg =
    ch.customWeightKg && ch.customWeightKg > 0 ? Math.round(ch.customWeightKg) : tableHw.weightKg;

  // Height/Weight mod costs 1 point per step into chosen pool (A or S)
  const hCost = Math.abs(Math.round(ch.heightMod || 0));
  const wCost = Math.abs(Math.round(ch.weightMod || 0));
  const apSpentHeightWeight =
    (ch.heightPool === 'A' ? hCost : 0) + (ch.weightPool === 'A' ? wCost : 0);
  const spSpentHeightWeight =
    (ch.heightPool === 'S' ? hCost : 0) + (ch.weightPool === 'S' ? wCost : 0);

  // 4. Body Points & Bruise Points
  const bodyPoints = stBodyPoints(weightKg);
  const bruisePoints = bodyPoints;
  const currentBp = bodyPoints - Math.max(0, Math.round(ch.bpDamage || 0));
  const currentBr = bruisePoints - Math.max(0, Math.round(ch.brDamage || 0));

  // 5. Carried Mass & Encumbrance (SpaceTime pp. 24, 74)
  const maxLiftKg = Math.max(1, effectiveAttrs.STR * effectiveAttrs.STR);
  const freeCarryKg = Math.round(maxLiftKg * 0.1 * 10) / 10;
  let carriedMassKg = 0;
  let totalEquipmentCostCr = 0;

  for (const w of ch.rangedWeapons || []) {
    totalEquipmentCostCr += Number(w.costCr) || 0;
    if (w.equipped) carriedMassKg += Number(w.massKg) || 0;
  }
  for (const w of ch.hthWeapons || []) {
    totalEquipmentCostCr += Number(w.costCr) || 0;
    if (w.equipped) carriedMassKg += Number(w.massKg) || 0;
  }
  for (const a of ch.armors || []) {
    totalEquipmentCostCr += Number(a.costCr) || 0;
    if (a.equipped) carriedMassKg += Number(a.massKg) || 0;
  }
  for (const g of ch.equipment || []) {
    totalEquipmentCostCr += Number(g.costCr) || 0;
    if (g.equipped) carriedMassKg += Number(g.massKg) || 0;
  }
  for (const e of ch.enhancements || []) {
    totalEquipmentCostCr += Number(e.costCr) || 0;
  }
  carriedMassKg = Math.round(carriedMassKg * 100) / 100;

  const excessMass = Math.max(0, carriedMassKg - freeCarryKg);
  const stepKg = Math.max(0.1, maxLiftKg * 0.1);
  const encumbranceSteps = excessMass > 0 ? Math.ceil(excessMass / stepKg) : 0;
  const encumbranceSpeedPenalty = encumbranceSteps * 2;

  // 6. Speed & Actions (SpaceTime pp. 22, 42)
  const physicalSpeedBase = Math.max(
    1,
    Math.floor((effectiveAttrs.STR + effectiveAttrs.DEX) / 2)
  );
  const physicalSpeedEff = Math.max(1, physicalSpeedBase - encumbranceSpeedPenalty);
  const mentalSpeed = Math.max(1, effectiveAttrs.INT);
  const { phases: activePhases, offPhaseMod } = stActionsForSpeed(physicalSpeedEff);
  const runningSpeedMs = Math.max(
    1,
    Math.round(physicalSpeedBase / 2) - encumbranceSpeedPenalty + impairmentTotals.RUN
  );

  // 7. Traits (Value < 0 reduces spent points, Value > 0 spends points)
  let apSpentTraits = 0;
  let spSpentTraits = 0;
  for (const tr of ch.traits || []) {
    const v = Math.round(Number(tr.value) || 0);
    if (tr.pool === 'S') spSpentTraits += v;
    else apSpentTraits += v;
  }
  for (const enh of ch.enhancements || []) {
    apSpentTraits += Math.round(Number(enh.apCost) || 0);
    spSpentTraits += Math.round(Number(enh.spCost) || 0);
  }

  // 8. Skills & Martial Arts / Quick Init
  const skillBreakdown: Record<string, STDerivedSkill> = {};
  let spSpentSkills = 0;
  let martialArtsLevel = 0;
  let bestCombatSkill: STSkill | null = null;

  for (const sk of ch.skills || []) {
    const govVal = effectiveAttrs[sk.attr] ?? 10;
    const res = calcSpaceTimeSkillCost(sk, govVal, ch.skillCostMode, ch.useOptionalDiff);
    skillBreakdown[sk.id] = res;
    spSpentSkills += res.spCost;

    const lower = (sk.name || '').toLowerCase();
    if (lower.includes('martial art')) {
      martialArtsLevel = Math.max(martialArtsLevel, sk.level);
    }
    if (
      !bestCombatSkill ||
      (sk.id === ch.initSkillId) ||
      (ch.initSkillId == null && sk.level > bestCombatSkill.level &&
        /martial|pistol|rifle|knife|sword|melee|brawl|hth|boxing|smg|shotgun|bow/i.test(sk.name))
    ) {
      if (ch.initSkillId == null || sk.id === ch.initSkillId) {
        bestCombatSkill = sk;
      }
    }
  }

  // Exact match for wireframe: if initSkillId is set, find it; else pick best combat skill
  const initSkill =
    (ch.initSkillId ? ch.skills.find((s) => s.id === ch.initSkillId) : null) || bestCombatSkill;
  const quickInitValue = initSkill
    ? Math.round((physicalSpeedEff + initSkill.level) / 2) + (ch.initiativeMod || 0)
    : Math.round((physicalSpeedEff + aptitudes.DEX) / 2) + (ch.initiativeMod || 0);
  const quickInitLabel = initSkill
    ? initSkill.name
        .replace(/\([^)]*\)/g, '')
        .trim()
        .split(/\s+/)
        .map((w) => w[0]?.toUpperCase() || '')
        .join('')
        .slice(0, 4) || 'SKL'
    : 'BASE';

  // 9. Unarmed HTH (SpaceTime pp. 24, 33)
  // Base Punch = floor(STR / 2) IV, Base Kick = STR IV (wireframe Karissa STR 11 -> Punch 5IV, Kick 11IV)
  const punchDv = Math.max(1, Math.floor(effectiveAttrs.STR / 2));
  const kickDv = Math.max(1, effectiveAttrs.STR);

  // 10. Point Totals
  const apTraded = Math.max(0, Math.round(ch.apTradedForCr || 0));
  const spTraded = Math.max(0, Math.round(ch.spTradedForCr || 0));
  const apSpentTotal = apSpentAttrs + apSpentHeightWeight + apSpentTraits + apTraded;
  const spSpentTotal = spSpentSkills + spSpentHeightWeight + spSpentTraits + spTraded;
  const apAvailable = (ch.startingAp || 0) - apSpentTotal;
  const spAvailable = (ch.startingSp || 0) - spSpentTotal;

  // 11. Money (SpaceTime p. 22)
  const totalCreditsCr = (ch.baseCreditsCr ?? 1000) + (apTraded + spTraded) * 50;
  const remainingCreditsCr = totalCreditsCr - totalEquipmentCostCr - (ch.spentCr || 0);

  return {
    effectiveAttrs,
    aptitudes,
    impairmentTotals,
    heightCm,
    weightKg,
    bodyPoints,
    bruisePoints,
    currentBp,
    currentBr,
    physicalSpeedBase,
    physicalSpeedEff,
    mentalSpeed,
    activePhases,
    offPhaseMod,
    maxLiftKg,
    freeCarryKg,
    carriedMassKg,
    encumbranceSteps,
    encumbranceSpeedPenalty,
    runningSpeedMs,
    punchDv,
    punchClass: 'IV',
    kickDv,
    kickClass: 'IV',
    martialArtsLevel,
    quickInitValue,
    quickInitLabel,
    apSpentAttrs,
    apSpentHeightWeight,
    apSpentTraits,
    apSpentTotal,
    apAvailable,
    spSpentSkills,
    spSpentHeightWeight,
    spSpentTraits,
    spSpentTotal,
    spAvailable,
    skillBreakdown,
    powerLevel: stPowerLevel(effectiveAttrs.POW),
    totalCreditsCr,
    totalEquipmentCostCr,
    remainingCreditsCr,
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
  if (s.includes('lethal')) return s.includes('cut') || s.includes('pierc') || s.includes('punc') ? 'I' : 'II';
  return isBlunt ? 'III' : 'II';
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
    const corpsDv = Math.round(w.dv / 4 - 1);
    const corpsInit = Math.floor(w.init / 2);
    const corpsSkillMod = Math.floor(w.ia / 2);
    const corpsAv = Math.max(1, Math.ceil((w.av * 2) / 3));
    const dmgType = dmgClassToCorpsType(w.dmgClass);
    const len = Math.max(1, Math.min(6, Math.round((w.lengthM || 0.5) / 0.45)));
    return {
      id: makeStId('eq'),
      sourceBuildId: w.sourceBuildId,
      sourceCategory: 'melee',
      name: w.name,
      tl: w.tl,
      summaryText: `STR${corpsDv >= 0 ? `+${corpsDv}` : corpsDv} (${dmgType}) · Len ${len} · Init ${corpsInit} (from TL DV ${w.dv}${w.dmgClass})`,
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
      dvSummary: `${corpsDv >= 0 ? `+${corpsDv}` : corpsDv}DV`,
      rmM: 0,
      rof: '1',
      initMod: corpsInit,
      meleeLength: len,
      meleeHands: w.hands || '1H',
      meleeSkillMod: corpsSkillMod,
      damageType: dmgType,
      imageData: '',
      notes: w.notes || `Converted from TimeLords/SpaceTime Melee (DV ${w.dv}${w.dmgClass})`,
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
    const dmgClass: STDamageClass =
      category === 'energy' ? 'I' : subTab === 'explosion' ? 'II' : 'II';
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
    const corpsDv = num(derived.corpsDv, parseFirstNum(summary?.dvSummary, 2));
    const dv3g3 = Math.max(1, Math.round(num(derived.dv3g3 ?? derived.dv, (corpsDv + 1) * 4)));
    const ia = Math.round(num(derived.ia, num(summary?.meleeSkillMod, 0) * 2));
    const init3g3 = Math.round(num(derived.init3g3, num(derived.corpsInit ?? summary?.initMod, 0) * 2));
    const av3g3 = Math.max(1, Math.round(num(derived.av3g3 ?? derived.av, Math.round(num(summary?.weaponAv, 5) * 1.5))));
    const bp = Math.max(1, Math.round(num(derived.bp, Math.sqrt(Math.max(0.1, massKg)) * 8)));
    const lengthM = Math.round(num(derived.lengthM ?? input.lengthM, (summary?.meleeLength || 2) * 0.45) * 100) / 100;
    const hands = String(summary?.meleeHands || (lengthM >= 1.1 ? '2H' : '1H'));
    const dmgClass = corpsTypeToDmgClass(summary?.damageType, /blunt|club|mace|hammer|staff/i.test(name));
    const sizeStr = lengthM < 0.35 ? 'VS' : lengthM < 0.8 ? 'S' : lengthM < 1.5 ? 'M' : 'L';

    const hth: STHthWeapon = {
      id: makeStId('hth'),
      name,
      dv: dv3g3,
      dmgClass,
      ia,
      init: init3g3,
      skill: 'Melee Weapon',
      massKg,
      size: sizeStr,
      lengthM,
      tl,
      costCr,
      hands,
      av: av3g3,
      bp,
      equipped: true,
      notes: `3G3 Native TimeLords/SpaceTime Melee (CORPS STR${corpsDv >= 0 ? `+${corpsDv}` : corpsDv})`,
      sourceBuildId,
    };

    const stats: [string, string][] = [
      ['Damage Value (TimeLords / SpaceTime)', `${dv3g3} (Class ${dmgClass})`],
      ['STR Damage Modifier', '(STR − 10) × 2 added to DV (+10 if 1/2H used 2H)'],
      ['Inherent Accuracy (IA)', `${ia >= 0 ? `+${ia}` : ia}`],
      ['Initiative (TimeLords / SpaceTime)', `${init3g3 >= 0 ? `+${init3g3}` : init3g3}`],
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
  const eff = d.effectiveAttrs;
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

  // Skills: level * 2 (and secondary skills imported as distinct SpaceTime skills!)
  const skills: STSkill[] = [];
  for (const sk of corps.skills || []) {
    if (!sk.name.trim()) continue;
    const stAttr = corpsAttrToStAttr(sk.attr);
    const diff = sk.costShift > 0 ? sk.costShift * 4 : sk.costShift < 0 ? sk.costShift * 4 : 0;
    skills.push({
      id: makeStId('sk'),
      name: `${sk.name} (${stAttr})(${diff >= 0 ? `+${diff}` : diff})`,
      attr: stAttr,
      level: Math.max(1, Math.round(sk.level * 2)),
      skillDiff: diff,
      bank: Math.max(0, Math.round((sk.exp || 0) * 2)),
      isFreeNative: Boolean(sk.isFree),
    });
    for (const sub of sk.secondary || []) {
      if (!sub.name.trim()) continue;
      skills.push({
        id: makeStId('sk'),
        name: `${sub.name} (${stAttr})(${diff >= 0 ? `+${diff}` : diff})`,
        attr: stAttr,
        level: Math.max(1, Math.round(sub.level * 2)),
        skillDiff: diff,
        bank: 0,
      });
    }
  }
  report.push(`Converted ${skills.length} skills (CORPS level × 2).`);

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
    customHeightCm: corps.heightCm || null,
    customWeightKg: corps.weightKg || null,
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
    notes: [
      corps.notes?.trim() || '',
      `--- Converted from CORPS (${corps.name}) ---`,
      ...report,
    ]
      .filter(Boolean)
      .join('\n'),
    photos: (corps.photos || []).map((p) => ({ ...p })),
    activePhotoIdx: corps.activePhotoIdx || 0,
    photoViewMode: corps.photoViewMode || 'single',
  });

  const calc = calcSpaceTimeCharacter(draft);
  draft.startingAp = Math.max(300, Math.ceil(calc.apSpentTotal / 50) * 50);
  draft.startingSp = Math.max(600, Math.ceil(calc.spSpentTotal / 50) * 50);

  return { character: draft, report };
}
