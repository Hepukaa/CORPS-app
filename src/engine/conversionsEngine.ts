import {
  CharAttrKey,
  CharEquipmentItem,
  CharSkill,
  CorpsCharacter,
  calcCharacter,
  makeDefaultCharacter,
} from './characterMath';
import {
  CORPS_TO_EABA_TABLE,
  EABA_ATTR_KEYS,
  EABA_ATTR_LABELS,
  EabaAttrKey,
  EabaCharacter,
  EabaConversionPreview,
  EabaConvertedAttributeRow,
  EabaConvertedSkill,
  EabaConvertedTrait,
  TIMELORDS_TO_EABA_TABLE,
  convertCorpsToEaba,
  convertSpaceTimeTimeLordsMode,
  convertSpaceTimeToEaba,
  eabaLevelToDice,
  formatEabaDiceRoll,
  isLanguageSkillName,
} from './eabaConverter';
import {
  STArmorItem,
  STAttrKey,
  STDamageClass,
  STHthWeapon,
  STRangedWeapon,
  STSkill,
  STTrait,
  SpaceTimeCharacter,
  calcSpaceTimeCharacter,
  convertCorpsEquipToSpaceTime,
  convertCorpsToSpaceTime,
  convertSpaceTimeToCorps,
  createBlankSpaceTimeCharacter,
  makeStId,
  parseFirstNum,
} from './spacetimeMath';
import {
  CORPS_CORE_ITEMS,
  CorpsCoreItem,
  coreItemToEquipment,
} from '../data/corpsCoreItems';

// ── TYPES ─────────────────────────────────────────────────────────────────────

export type ConversionSourceSystem =
  | 'spacetime'
  | 'timelords'
  | 'corps'
  | 'eaba'
  | 'd20'
  | 'gurps3'
  | 'gurps4';

export type ConversionTargetSystem = 'spacetime' | 'timelords' | 'corps' | 'eaba';

export type D20AttrKey = 'STR' | 'DEX' | 'CON' | 'INT' | 'WIS' | 'CHA';
export type GurpsAttrKey = 'ST' | 'DX' | 'IQ' | 'HT' | 'WIL';

export interface D20SkillInput {
  id: string;
  name: string;
  attr: D20AttrKey;
  /** PF1 / d20 skill ranks (NOT counting ability modifiers, 0..20+) */
  value: number;
  isLanguage?: boolean;
}

export interface ManualConversionTraitInput {
  id: string;
  name: string;
  value: number;
  note?: string;
}

export type Pf1AttackDamageType =
  | 'nonlethal_blunt'
  | 'slashing'
  | 'piercing'
  | 'energy'
  | 'area_blast';

export type Pf1DvScaleMode = 'standard_sqrt' | 'anchor_2_5';

export interface Pf1ConvertedGearEntry {
  id: string;
  mode: 'standard' | 'formula';
  corpsItem: CharEquipmentItem;
  stKind: 'ranged' | 'hth' | 'armor';
  stRanged?: STRangedWeapon;
  stHth?: STHthWeapon;
  stArmor?: STArmorItem;
  eabaSummary: { name: string; notes: string; massKg?: number; costCr?: number };
}

export interface D20ManualInput {
  name: string;
  level: number;
  isCreature: boolean;
  hasSpellcasting: boolean;
  fateFeatBonus: number;
  /** Base Attack Bonus (0..30) & optional Weapon Feat bonus (e.g. Weapon Focus +1) */
  bab: number;
  weaponFeatBonus: number;
  babAttr: 'STR' | 'DEX';
  weaponAttackName?: string;
  /** Raw d20 / PF1 ability scores (1..28+) */
  attrs: Record<D20AttrKey, number>;
  /** Feat-based save bonuses only (ignore class/level base Fort/Ref/Will saves) */
  saveFeatBonuses: { fort: number; ref: number; will: number };
  magicArmorBonus: number;
  magicWeaponBonus: number;
  skills: D20SkillInput[];
  traits: ManualConversionTraitInput[];
  convertedGear?: Pf1ConvertedGearEntry[];
  notes: string;
}

export interface GurpsSkillInput {
  id: string;
  name: string;
  attr: GurpsAttrKey;
  level: number;
  isLanguage?: boolean;
  isSubSkill?: boolean;
}

export interface GurpsManualInput {
  name: string;
  edition: '3e' | '4e';
  attrs: {
    ST: number;
    DX: number;
    IQ: number;
    HT: number;
    WIL: number;
  };
  willFormula: 'avg' | 'strong_weak' | 'compendia_wil';
  strongWeakWillMod: number;
  mageryLevel: 0 | 1 | 2 | 3;
  magicalFatigueBonus: number;
  tradeAdvPlus4Attr: { STR: number; AGL: number; AWR: number; HLT: number; WIL: number };
  skills: GurpsSkillInput[];
  traits: ManualConversionTraitInput[];
  notes: string;
}

export interface EabaManualSkillInput {
  id: string;
  name: string;
  attr: EabaAttrKey;
  bonusDice: number; // -1 for unskilled, >= 0 for trained
  isLanguage?: boolean;
}

export interface EabaManualInput {
  name: string;
  attrs: Record<EabaAttrKey, number>;
  hasSupernaturalFate: boolean;
  skills: EabaManualSkillInput[];
  traits: ManualConversionTraitInput[];
  notes: string;
}

export interface ConversionOptions {
  preferredHighKeys?: EabaAttrKey[];
  targetSkillMode?: 'spacetime_raw' | 'timelords_2e';
}

export interface ConversionStepHop {
  from: string;
  to: string;
  summary: string;
  notes: string[];
}

export interface UnifiedConversionResult {
  sourceSystem: ConversionSourceSystem;
  targetSystem: ConversionTargetSystem;
  chainPath: string[];
  hops: ConversionStepHop[];
  eabaPreview: EabaConversionPreview | null;
  corpsCharacter: CorpsCharacter | null;
  spaceTimeCharacter: SpaceTimeCharacter | null;
  attrRows: {
    targetAttr: string;
    sourceFormula: string;
    intermediate: string;
    targetValue: string;
    note?: string;
  }[];
  skillRows: {
    name: string;
    sourceVal: string;
    intermediate: string;
    targetVal: string;
    note?: string;
  }[];
  traitRows: {
    name: string;
    sourceVal: string;
    targetVal: string;
    note?: string;
  }[];
  specialNotes: string[];
  damageArmorTable: {
    sourceSystem: string;
    sourceMetric: string;
    eabaMetric: string;
    corpsMetric: string;
    spacetimeMetric: string;
  }[];
  reportText: string;
}

// ── OFFICIAL CONVERSIONS 1 INVERSE HELPERS (EABA <-> CORPS / SPACETIME) ─────

/** Inverse of CORPS_TO_EABA_TABLE (p. 1.1) — rounds down to next lowest entry */
export function lookupEabaToCorpsAttr(eabaVal: number): number {
  const e = Math.floor(Number(eabaVal) || 0);
  if (e <= -5) return 1;
  if (e > 22) return 31 + (e - 22) * 3;
  // Walk CORPS_TO_EABA_TABLE finding highest CORPS whose lowest mapped EABA value <= e
  let bestCorps = 1;
  for (const row of CORPS_TO_EABA_TABLE) {
    if (e >= row.values[0]) {
      bestCorps = row.corps;
    } else {
      break;
    }
  }
  return bestCorps;
}

/** Inverse of TIMELORDS_TO_EABA_TABLE (p. 1.1) — rounds down to next lowest entry */
export function lookupEabaToTimeLordsAttr(eabaVal: number): number {
  const e = Math.floor(Number(eabaVal) || 0);
  if (e <= -10) return 1;
  if (e > 22) return 63 + (e - 22) * 7;
  let bestTl = 1;
  for (const [tl, eaba] of TIMELORDS_TO_EABA_TABLE) {
    if (e >= eaba) {
      bestTl = tl;
    } else {
      break;
    }
  }
  return bestTl;
}

/** Inverse of CORPS skill table (Conversions 1, p. 1.1): EABA total dice -> CORPS level */
export function eabaDiceToCorpsSkill(totalDice: number): number {
  const d = Math.round(Number(totalDice) || 0);
  if (d <= 0) return 0;
  if (d === 1) return 1;
  if (d === 2) return 2;
  if (d === 3) return 4;
  if (d === 4) return 5;
  if (d === 5) return 7;
  if (d === 6) return 8;
  if (d === 7) return 10;
  if (d === 8) return 11;
  return 11 + Math.floor(((d - 8) * 3) / 2);
}

/** Inverse of TimeLords skill table (Conversions 1, p. 1.1): EABA total dice -> TimeLords/SpaceTime level */
export function eabaDiceToTimeLordsSkill(totalDice: number): number {
  const d = Math.round(Number(totalDice) || 0);
  if (d <= 0) return 0;
  // Bracket centers: 1d+ -> 2 (1-3), 2d+ -> 5 (4-6), 3d+ -> 8 (7-9), etc.
  return Math.max(1, d * 3 - 1);
}

function mapEabaAttrToCorps(k: EabaAttrKey): CharAttrKey {
  switch (k) {
    case 'STR':
      return 'STR';
    case 'AGL':
      return 'AGL';
    case 'AWR':
      return 'AWR';
    case 'HLT':
      return 'HLT';
    case 'WIL':
      return 'WIL';
    case 'FATE':
      return 'POW';
  }
}

function mapEabaAttrToST(k: EabaAttrKey): STAttrKey {
  switch (k) {
    case 'STR':
      return 'STR';
    case 'AGL':
      return 'DEX';
    case 'AWR':
      return 'INT';
    case 'HLT':
      return 'CON';
    case 'WIL':
      return 'WIL';
    case 'FATE':
      return 'POW';
  }
}

/** Convert EABA character -> CORPS Character (Conversions 1 inverse) */
export function convertEabaToCorps(
  eaba: EabaCharacter,
  opts?: { keepFateAsPow?: boolean }
): { character: CorpsCharacter; report: string[] } {
  const a = eaba.attributes;
  const str = lookupEabaToCorpsAttr(a.STR);
  const agl = lookupEabaToCorpsAttr(a.AGL);
  const awr = lookupEabaToCorpsAttr(a.AWR);
  const hlt = lookupEabaToCorpsAttr(a.HLT);
  const wil = lookupEabaToCorpsAttr(a.WIL);
  // Fate >= 3 floor in Conversions 1 means baseline human has Fate 3 -> POW 0 unless higher or explicit
  const pow = a.FATE > 3 || opts?.keepFateAsPow ? lookupEabaToCorpsAttr(a.FATE) : 0;

  const corpsAttrs: Record<CharAttrKey, number> = {
    STR: str,
    AGL: agl,
    AWR: awr,
    HLT: hlt,
    WIL: wil,
    POW: pow,
  };

  const report: string[] = [
    `Attributes (EABA → CORPS, Conversions 1 inverse): STR ${a.STR}→${str}, AGL ${a.AGL}→${agl}, AWR ${a.AWR}→${awr}, HLT ${a.HLT}→${hlt}, WIL ${a.WIL}→${wil}, Fate ${a.FATE}→POW ${pow}.`,
  ];

  const skills: CharSkill[] = [];
  for (const sk of eaba.skills || []) {
    const attrDice = Math.max(0, Math.floor((a[sk.eabaAttr] ?? 6) / 3));
    const effTotalDice = sk.unskilled
      ? Math.max(1, attrDice - 1)
      : Math.max(1, sk.targetTotalDice || attrDice + Math.max(0, sk.rawSkillBonus));
    const corpsRawLvl = Math.max(1, eabaDiceToCorpsSkill(effTotalDice));
    const cAttr = mapEabaAttrToCorps(sk.eabaAttr);
    const cap = Math.max(1, corpsAttrs[cAttr] || 1);
    const clamped = Math.min(cap, corpsRawLvl);
    const excess = Math.max(0, corpsRawLvl - cap);
    skills.push({
      id: makeStId('sk'),
      name: sk.name,
      attr: cAttr,
      level: clamped,
      costShift: 0,
      misc: 0,
      exp: 0,
      isFree: Boolean(sk.isLanguage && sk.languageExceptionApplied),
      secondary:
        excess > 0
          ? [
              {
                id: makeStId('sub'),
                name: `${sk.name} Specialty`,
                level: Math.min(clamped, excess),
                costShift: 0,
                misc: 0,
                exp: 0,
                tertiary: [],
              },
            ]
          : [],
    });
  }

  const advDisads = (eaba.traits || []).map((tr) => {
    const pts = Math.round(tr.eabaModifierDice || 0);
    return {
      id: makeStId('ad'),
      name: tr.name,
      ap: 0,
      sp: pts,
      note: tr.note || 'Converted from EABA trait (1d ≈ 1 CORPS pt)',
    };
  });

  const equipment: CharEquipmentItem[] = (eaba.equipmentSummary || []).map((eq) => ({
    id: makeStId('eq'),
    name: eq.name,
    summaryText: eq.notes || 'Converted from EABA gear',
    size: 1,
    costCr: eq.costCr || 0,
    massKg: eq.massKg || 0,
    equipped: true,
    slot: 'carried',
    av: 0,
    avPer10mm: 0,
    avPer1mm: 0,
    armorMm: 0,
    volMult: 1,
    dvSummary: '',
    rmM: 0,
    rof: '',
    initMod: 0,
    imageData: '',
    notes: eq.notes || '',
  }));

  const ch: CorpsCharacter = {
    ...makeDefaultCharacter(),
    id: makeStId('char'),
    name: eaba.name.replace(/\s*\(EABA\)$/i, '') + ' (CORPS)',
    occupation: eaba.background || 'EABA Convert',
    background: eaba.background || '',
    age: Math.max(1, parseInt(eaba.age, 10) || 24),
    attrs: corpsAttrs,
    skills,
    advDisads,
    equipment,
    notes: [eaba.notes || '', `--- EABA → CORPS ---`, ...report].filter(Boolean).join('\n'),
  };

  return { character: ch, report };
}

/** Convert EABA character -> SpaceTime / TimeLords Character (Conversions 1 inverse) */
export function convertEabaToSpaceTime(
  eaba: EabaCharacter,
  mode: 'spacetime_raw' | 'timelords_2e' = 'spacetime_raw',
  opts?: { keepFateAsPow?: boolean }
): { character: SpaceTimeCharacter; report: string[] } {
  const a = eaba.attributes;
  const str = lookupEabaToTimeLordsAttr(a.STR);
  const dex = lookupEabaToTimeLordsAttr(a.AGL);
  const intVal = lookupEabaToTimeLordsAttr(a.AWR);
  const per = intVal;
  const con = lookupEabaToTimeLordsAttr(a.HLT);
  const sta = con;
  const wil = lookupEabaToTimeLordsAttr(a.WIL);
  const brv = wil;
  const pow = a.FATE > 3 || opts?.keepFateAsPow ? lookupEabaToTimeLordsAttr(a.FATE) : 0;
  let app = 11;
  if (eaba.appearanceSpecial?.sourceApp) {
    app = eaba.appearanceSpecial.sourceApp;
  } else {
    const hasSocialForte = (eaba.traits || []).some(
      (t) => t.kind === 'forte' && /social|appear/i.test(t.name)
    );
    const hasSocialWeak = (eaba.traits || []).some(
      (t) => t.kind === 'weakness' && /social|appear/i.test(t.name)
    );
    if (hasSocialForte) app = 16;
    else if (hasSocialWeak) app = 7;
  }

  const report: string[] = [
    `Attributes (EABA → ${mode === 'timelords_2e' ? 'TimeLords' : 'SpaceTime'}): STR ${a.STR}→${str}, AGL ${a.AGL}→DEX ${dex}, AWR ${a.AWR}→INT/PER ${intVal}, HLT ${a.HLT}→CON/STA ${con}, WIL ${a.WIL}→WIL/BRV ${wil}, Fate ${a.FATE}→POW ${pow}.`,
  ];

  const skills: STSkill[] = (eaba.skills || []).map((sk) => {
    const attrDice = Math.max(0, Math.floor((a[sk.eabaAttr] ?? 6) / 3));
    const totalDice = sk.unskilled
      ? Math.max(1, attrDice - 1)
      : Math.max(1, sk.targetTotalDice || attrDice + Math.max(0, sk.rawSkillBonus));
    const tlLvl = eabaDiceToTimeLordsSkill(totalDice);
    const stAttr = mapEabaAttrToST(sk.eabaAttr);
    return {
      id: makeStId('sk'),
      name: `${sk.name} (${stAttr})(+0)`,
      attr: stAttr,
      attrs: [stAttr],
      level: tlLvl,
      skillDiff: 0,
      bank: 0,
      isFreeNative: Boolean(sk.isLanguage && sk.languageExceptionApplied),
    };
  });

  const traits: STTrait[] = (eaba.traits || [])
    .filter((t) => !/Social Will (Weakness|Forte)/i.test(t.name))
    .map((tr) => ({
      id: makeStId('tr'),
      name: tr.name,
      value: Math.round((tr.eabaModifierDice || 0) * 2),
      pool: 'A',
      note: tr.note || 'Converted from EABA trait (1d → 2 TL/ST)',
    }));

  const draft = createBlankSpaceTimeCharacter({
    name: `${eaba.name.replace(/\s*\(EABA\)$/i, '')} (${mode === 'timelords_2e' ? 'TimeLords' : 'SpaceTime'})`,
    background: eaba.background || '',
    age: eaba.age || '24',
    skillCostMode: mode,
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
    skills,
    traits,
  });

  const calc = calcSpaceTimeCharacter(draft);
  draft.startingAp = Math.max(300, Math.ceil(calc.apSpentTotal / 50) * 50);
  draft.startingSp = Math.max(600, Math.ceil(calc.spSpentTotal / 50) * 50);
  draft.notes = [eaba.notes || '', `--- EABA → ${mode} ---`, ...report].filter(Boolean).join('\n');

  return { character: draft, report };
}

// ── CONVERSIONS 2: d20 / PATHFINDER 2E -> EABA (pp. 1.1-1.2) ─────────────────

/** Exact [d20Score, corpsVal, eabaVal] table from Conversions 2, p. 1.1 */
export const D20_CORPS_EABA_TABLE: readonly [number, number, number][] = [
  [1, 1, -10],
  [2, 1, -5],
  [3, 2, -2],
  [4, 2, 0],
  [5, 3, 1],
  [6, 3, 3],
  [7, 4, 4],
  [8, 4, 5],
  [9, 5, 6],
  [11, 6, 7],
  [13, 6, 8],
  [15, 7, 9],
  [16, 8, 10],
  [17, 9, 11],
  [18, 10, 12],
  [19, 11, 13],
  [20, 12, 14],
  [21, 14, 15],
  [22, 16, 16],
  [23, 18, 17],
  [24, 20, 18],
  [25, 22, 19],
  [26, 25, 20],
  [27, 28, 21],
  [28, 31, 22],
] as const;

export function lookupD20ToEabaCorps(score: number): {
  matchedScore: number;
  corpsVal: number;
  eabaVal: number;
} {
  const s = Math.floor(Number(score) || 0);
  if (s <= 1) return { matchedScore: 1, corpsVal: 1, eabaVal: -10 };
  if (s > 28) {
    const extraEaba = 22 + Math.floor((s - 28) / 2);
    return {
      matchedScore: s,
      corpsVal: lookupEabaToCorpsAttr(extraEaba),
      eabaVal: extraEaba,
    };
  }
  let matched = D20_CORPS_EABA_TABLE[0];
  for (const row of D20_CORPS_EABA_TABLE) {
    if (s >= row[0]) matched = row;
    else break;
  }
  return { matchedScore: matched[0], corpsVal: matched[1], eabaVal: matched[2] };
}

/** Conversions 2 (p. 1.1) Skill / BAB / Proficiency Ranks -> EABA Total Skill + Attribute Dice */
export function d20RanksToEabaDice(ranks: number): number {
  const r = Math.max(0, Math.round(Number(ranks) || 0));
  if (r <= 0) return 1;
  if (r <= 2) return 2;
  if (r <= 4) return 3;
  if (r <= 7) return 4;
  if (r <= 10) return 5;
  if (r <= 14) return 6;
  if (r <= 18) return 7;
  if (r <= 22) return 8;
  return 8 + Math.floor((r - 19) / 4);
}

function mapD20AttrToEaba(attr: D20AttrKey): EabaAttrKey {
  switch (attr) {
    case 'STR':
      return 'STR';
    case 'DEX':
      return 'AGL';
    case 'CON':
      return 'HLT';
    case 'INT':
    case 'WIS':
      return 'AWR';
    case 'CHA':
      return 'WIL';
  }
}

export function createDefaultD20ManualInput(): D20ManualInput {
  return {
    name: 'Pathfinder 1e Hero',
    level: 5,
    isCreature: false,
    hasSpellcasting: false,
    fateFeatBonus: 0,
    bab: 5,
    weaponFeatBonus: 1,
    babAttr: 'DEX',
    weaponAttackName: 'Weapon Attack (BAB + Focus)',
    attrs: { STR: 16, DEX: 14, CON: 14, INT: 12, WIS: 13, CHA: 10 },
    saveFeatBonuses: { fort: 2, ref: 0, will: 0 },
    magicArmorBonus: 1,
    magicWeaponBonus: 1,
    skills: [
      { id: 'd20sk_1', name: 'Climb / Swim (Athletics)', attr: 'STR', value: 5 },
      { id: 'd20sk_2', name: 'Acrobatics / Stealth', attr: 'DEX', value: 5 },
      { id: 'd20sk_3', name: 'Perception', attr: 'WIS', value: 5 },
      { id: 'd20sk_4', name: 'Elven (Linguistics)', attr: 'INT', value: 2, isLanguage: true },
    ],
    traits: [
      { id: 'd20tr_1', name: 'Toughness / Hardy', value: 3, note: '3:1 level/dice trait' },
    ],
    convertedGear: [],
    notes: '',
  };
}

export function convertD20ToEaba(input: D20ManualInput): EabaConversionPreview {
  const toScore = (val: number) => Math.max(1, Math.round(Number(val) || 10));

  const rawStr = toScore(input.attrs.STR);
  const rawDex = toScore(input.attrs.DEX);
  const rawCon = toScore(input.attrs.CON);
  const rawInt = toScore(input.attrs.INT);
  const rawWis = toScore(input.attrs.WIS);
  const rawCha = toScore(input.attrs.CHA);

  const effStrScore = input.isCreature ? Math.ceil((rawStr * 4) / 3) : rawStr;
  const effConScore = input.isCreature ? Math.ceil((rawCon * 4) / 3) : rawCon;
  const avgIntWis = Math.ceil((rawInt + rawWis) / 2);

  const strRes = lookupD20ToEabaCorps(effStrScore);
  const aglRes = lookupD20ToEabaCorps(rawDex);
  const awrRes = lookupD20ToEabaCorps(avgIntWis);
  const hltRes = lookupD20ToEabaCorps(effConScore);
  const wilRes = lookupD20ToEabaCorps(rawCha);
  // Conversions 2 pp. 1.1-1.2: d20 (Level + 4) converts through the same d20->EABA Attribute table (min Fate 3)
  const rawFateScore = Math.max(1, Math.round(input.level || 1) + 4 + Math.round(input.fateFeatBonus || 0));
  const fateRes = lookupD20ToEabaCorps(rawFateScore);
  const fateVal = Math.max(3, fateRes.eabaVal);

  const attributes: Record<EabaAttrKey, number> = {
    STR: strRes.eabaVal,
    AGL: aglRes.eabaVal,
    AWR: awrRes.eabaVal,
    HLT: hltRes.eabaVal,
    WIL: wilRes.eabaVal,
    FATE: fateVal,
  };

  const makeRow = (
    eabaKey: EabaAttrKey,
    sourceLabel: string,
    sourceRawFormula: string,
    averagedValue: number,
    eabaLevel: number,
    specialNote?: string
  ): EabaConvertedAttributeRow => {
    const d = eabaLevelToDice(eabaLevel);
    return {
      eabaKey,
      eabaLabel: EABA_ATTR_LABELS[eabaKey],
      sourceLabel,
      sourceRawFormula,
      averagedValue,
      eabaLevel,
      diceLabel: d.label,
      dice: d.dice,
      pip: d.pip,
      specialNote,
    };
  };

  const attributeRows: EabaConvertedAttributeRow[] = [
    makeRow(
      'STR',
      'STR',
      `STR ${rawStr}${input.isCreature ? ` ×4/3 = ${effStrScore}` : ''}`,
      effStrScore,
      attributes.STR,
      input.isCreature ? 'Creature +1/3 Str applied (Conversions 2, p. 1.1)' : undefined
    ),
    makeRow('AGL', 'DEX', `DEX ${rawDex}`, rawDex, attributes.AGL),
    makeRow(
      'AWR',
      'ceil((INT+WIS)/2)',
      `⌈(${rawInt}+${rawWis})/2⌉ = ${avgIntWis}`,
      avgIntWis,
      attributes.AWR
    ),
    makeRow(
      'HLT',
      'CON',
      `CON ${rawCon}${input.isCreature ? ` ×4/3 = ${effConScore}` : ''}`,
      effConScore,
      attributes.HLT,
      input.isCreature ? 'Creature +1/3 Con applied (Conversions 2, p. 1.1)' : undefined
    ),
    makeRow('WIL', 'CHA', `CHA ${rawCha}`, rawCha, attributes.WIL),
    makeRow(
      'FATE',
      'd20 Table(Level + 4)',
      `Lvl ${input.level} + 4${input.fateFeatBonus ? ` + ${input.fateFeatBonus} feats` : ''} = ${rawFateScore} → EABA ${fateVal}`,
      rawFateScore,
      attributes.FATE,
      'Uses Attribute table (min 3); double Fate dice on class-associated feats, keep best 3 (Conversions 2, p. 1.1)'
    ),
  ];

  const convertD20SkillEntry = (
    id: string,
    name: string,
    attr: D20AttrKey,
    ranks: number,
    isLanguage: boolean,
    customNote?: string
  ): EabaConvertedSkill => {
    const eabaAttr: EabaAttrKey = isLanguage ? 'AWR' : mapD20AttrToEaba(attr);
    const attrVal = attributes[eabaAttr];
    const attrDiceInfo = eabaLevelToDice(attrVal);
    const attrDice = Math.max(0, attrDiceInfo.dice);
    const targetTotalDice = d20RanksToEabaDice(ranks);
    const rawSkillBonus = targetTotalDice - attrDice;

    let unskilled = false;
    let languageExceptionApplied = false;
    let skillBonusLabel = '';
    let finalRollLabel = '';
    let note = customNote || '';

    if (rawSkillBonus >= 0) {
      skillBonusLabel = `+${rawSkillBonus}d`;
      finalRollLabel = formatEabaDiceRoll(targetTotalDice, attrDiceInfo.pip);
    } else if (isLanguage && rawSkillBonus === -1) {
      languageExceptionApplied = true;
      skillBonusLabel = '+0d';
      finalRollLabel = formatEabaDiceRoll(attrDice, attrDiceInfo.pip);
      note = note ? `${note} · Language within 1d of Awareness → +0d` : 'Language within 1d of Awareness → +0d';
    } else {
      unskilled = true;
      skillBonusLabel = 'Unskilled (-1d)';
      finalRollLabel = formatEabaDiceRoll(Math.max(0, attrDice - 1), attrDiceInfo.pip);
      const unskText = `Ranks ${ranks} (${targetTotalDice}d+) < ${EABA_ATTR_LABELS[eabaAttr]} (${attrDiceInfo.label}) → Unskilled -1d`;
      note = note ? `${note} · ${unskText}` : unskText;
    }

    return {
      id,
      name,
      sourceLevel: ranks,
      sourceAttrLabel: attr,
      eabaAttr,
      eabaAttrLevel: attrVal,
      eabaAttrDice: attrDice,
      eabaAttrPip: attrDiceInfo.pip,
      targetTotalDice,
      rawSkillBonus,
      skillBonusLabel,
      finalRollLabel,
      unskilled,
      isLanguage,
      languageExceptionApplied,
      note,
    };
  };

  // BAB + Weapon Feat Bonus -> Primary Combat Skill, plus PF1 Skill Ranks (excl. ability mods)
  const babTotal = Math.max(0, Math.round(Number(input.bab) || 0) + Math.round(Number(input.weaponFeatBonus) || 0));
  const babAttr: D20AttrKey = input.babAttr === 'DEX' ? 'DEX' : 'STR';
  const skills: EabaConvertedSkill[] = [
    convertD20SkillEntry(
      'd20_bab_attack',
      (input.weaponAttackName || '').trim() || `Combat Attack (BAB ${input.bab}${input.weaponFeatBonus ? ` + ${input.weaponFeatBonus} Feat` : ''})`,
      babAttr,
      babTotal,
      false,
      `BAB ${input.bab}${input.weaponFeatBonus ? ` + Weapon Feat +${input.weaponFeatBonus}` : ''} = ${babTotal} effective ranks`
    ),
    ...(input.skills || []).map((sk) =>
      convertD20SkillEntry(
        sk.id || makeStId('esk'),
        sk.name,
        sk.attr,
        sk.value,
        Boolean(sk.isLanguage || isLanguageSkillName(sk.name))
      )
    ),
  ];

  // Feat-only Save Bonuses (>= +2 -> Forte, <= -2 -> Weakness; ignore class/level base saves) & 3:1 Traits
  const traits: EabaConvertedTrait[] = [];
  const saveFeats = input.saveFeatBonuses || { fort: 0, ref: 0, will: 0 };
  const savePairs: [string, number][] = [
    ['Fortitude Feat Bonus', saveFeats.fort],
    ['Reflex Feat Bonus', saveFeats.ref],
    ['Will Feat Bonus', saveFeats.will],
  ];
  for (const [sName, sVal] of savePairs) {
    if (sVal >= 2) {
      const dice = Math.max(1, Math.floor(sVal / 3) || 1);
      traits.push({
        id: makeStId('etr'),
        name: `${sName} Forte (${sVal >= 0 ? `+${sVal}` : sVal})`,
        sourceValue: sVal,
        sourceSystem: 'corps',
        eabaModifierDice: dice,
        eabaModifierLabel: `Forte (+${dice}d)`,
        kind: 'forte',
        note: 'Conversions 2: Feat save bonus ≥ +2 becomes an EABA Forte (base class saves ignored)',
      });
    } else if (sVal <= -2) {
      const dice = -Math.max(1, Math.floor(Math.abs(sVal) / 3) || 1);
      traits.push({
        id: makeStId('etr'),
        name: `${sName} Weakness (${sVal})`,
        sourceValue: sVal,
        sourceSystem: 'corps',
        eabaModifierDice: dice,
        eabaModifierLabel: `Weakness (${dice}d)`,
        kind: 'weakness',
        note: 'Conversions 2: Feat save penalty ≤ -2 becomes an EABA Weakness',
      });
    }
  }

  for (const tr of input.traits || []) {
    if (!tr.name.trim()) continue;
    // Conversions 2 p. 1.2: Zero-based d20 scores convert like Fate (|score| + 4 -> d20->EABA table -> EABA level), then divide 3:1
    const absScore = Math.abs(Math.round(Number(tr.value) || 0));
    const sign = tr.value < 0 ? -1 : tr.value > 0 ? 1 : 0;
    const eabaTraitLvl = absScore > 0 ? Math.max(0, lookupD20ToEabaCorps(absScore + 4).eabaVal) : 0;
    const modMag = Math.floor(eabaTraitLvl / 3);
    const modDice = sign * modMag;
    const label =
      modDice > 0
        ? `+${modDice}d (or +${modDice} lvl)`
        : modDice < 0
          ? `${modDice}d (or ${modDice} lvl)`
          : absScore > 0
            ? `${sign < 0 ? '-' : '+'}0d (EABA ${eabaTraitLvl} < 3)`
            : '0d';
    traits.push({
      id: tr.id || makeStId('etr'),
      name: tr.name,
      sourceValue: tr.value,
      sourceSystem: 'corps',
      eabaModifierDice: modDice,
      eabaModifierLabel: label,
      kind: tr.value < 0 ? 'weakness' : tr.value > 0 ? 'forte' : 'note',
      note:
        absScore > 0
          ? `Conversions 2 p. 1.2: ${absScore}+4=${absScore + 4} → EABA ${eabaTraitLvl} → ÷3 (3:1) = ${modDice >= 0 ? `+${modDice}` : modDice}${tr.note ? ` · ${tr.note}` : ''}`
          : tr.note || 'Zero-based d20 trait (3:1)',
    });
  }

  const equipmentSummary: { name: string; notes: string; massKg?: number; costCr?: number }[] = [];
  if ((input.magicArmorBonus || 0) > 0) {
    const b = Math.round(input.magicArmorBonus);
    equipmentSummary.push({
      name: `Magic Armor (+${b})`,
      notes: `+${b} Armor & +${b} Hits bonus (Conversions 2, p. 1.2)`,
    });
  }
  if ((input.magicWeaponBonus || 0) > 0) {
    const b = Math.round(input.magicWeaponBonus);
    const eabaDmgPips = Math.ceil(b / 2);
    equipmentSummary.push({
      name: `Magic Weapon (+${b})`,
      notes: `+${eabaDmgPips} pip${eabaDmgPips === 1 ? '' : 's'} EABA damage (⌈${b}/2⌉), +${b} Armor & +${b} Hits (Conversions 2, p. 1.2)`,
    });
  }
  for (const g of input.convertedGear || []) {
    equipmentSummary.push(g.eabaSummary);
  }

  const fateDiceInfo = eabaLevelToDice(fateVal);
  const dailyTotalPips = fateVal * 4;
  const dailyPoolInfo = eabaLevelToDice(dailyTotalPips);

  const specialBadges: string[] = [
    'Pathfinder 1e (PF1 / d20) · Raw Ability Scores & Skill Ranks (Conversions 2, pp. 1.1–1.2)',
    `Fate = d20Table(Lvl ${input.level} + 4 = ${rawFateScore}) → EABA ${fateVal} (${fateDiceInfo.label}; double Fate dice on class feats, keep best 3)`,
    `BAB (${input.bab}) + Weapon Feat (${input.weaponFeatBonus}) = ${babTotal} ranks → ${d20RanksToEabaDice(babTotal)}d+ total (${babAttr})`,
  ];
  if (input.isCreature) {
    specialBadges.push('Creature Rule Active: STR & CON multiplied by 4/3 (round up)');
  }
  if (input.hasSpellcasting) {
    specialBadges.push(
      `Powers / Magic: Daily Limit = 4× Fate roll (${dailyPoolInfo.label}/day, −10 cost); Max Power Ceiling = ${fateDiceInfo.label} (−10 cost); Pushing = half-lethal (−20 cost)`
    );
  }

  const eabaCharacter: EabaCharacter = {
    system: 'eaba',
    id: makeStId('eaba'),
    name: `${input.name || 'Pathfinder 1e Character'} (EABA)`,
    sourceSystem: 'corps',
    sourceCharacterId: 'manual_d20',
    sourceCharacterName: input.name || 'Pathfinder 1e Character',
    background: `Level ${input.level} Pathfinder 1e (PF1 / d20) Convert`,
    age: '',
    convertedAt: new Date().toISOString(),
    attributes,
    attributeRows,
    appearanceSpecial: null,
    skills,
    traits,
    equipmentSummary,
    combatConversionReminder:
      'Conversions 2 Magic Gear & Powers (p. 1.2): +N Magic Armor grants +N Armor & +N Hits; +N Magic Weapon grants +⌈N/2⌉ pips EABA damage, +N Armor & +N Hits; Powers: 4× Fate die roll/day (-10), power ceiling = Fate roll (-10), pushing = half-lethal (-20).',
    notes: input.notes || '',
  };

  return { eabaCharacter, specialBadges, corpsTieGroups: [] };
}

// ── CONVERSIONS 3: GURPS 3E & 4E -> EABA / CORPS (pp. 1.1-1.3) ────────────────

/** Exact GURPS 3e -> EABA lookup table (Conversions 3, p. 1.1, round down) */
export const GURPS3_TO_EABA_TABLE: readonly [number, number][] = [
  [1, -7],
  [2, -5],
  [3, -3],
  [4, -1],
  [5, 1],
  [6, 3],
  [7, 5],
  [9, 6],
  [10, 7],
  [12, 8],
  [13, 9],
  [15, 10],
  [16, 11],
  [18, 12],
  [23, 13],
  [28, 14],
  [33, 15],
  [38, 16],
  [43, 17],
  [48, 18],
  [53, 19],
  [58, 20],
  [63, 21],
] as const;

export function lookupGurps3ToEaba(val: number): number {
  const n = Math.floor(Number(val) || 0);
  if (n <= 1) return -7;
  if (n > 63) return 21 + Math.floor((n - 63) / 5);
  let res = -7;
  for (const [g, e] of GURPS3_TO_EABA_TABLE) {
    if (n >= g) res = e;
    else break;
  }
  return res;
}

/** Conversions 3 GURPS 3e Skill -> EABA total dice */
export function gurps3SkillToEabaDice(skillLvl: number): number {
  const s = Math.round(Number(skillLvl) || 0);
  if (s <= 7) return 0;
  if (s <= 9) return 1;
  if (s <= 11) return 2;
  if (s <= 13) return 3;
  if (s <= 15) return 4;
  if (s <= 17) return 5;
  if (s <= 19) return 6;
  if (s <= 21) return 7;
  return 8;
}

function mapGurpsAttrToEaba(attr: GurpsAttrKey): EabaAttrKey {
  switch (attr) {
    case 'ST':
      return 'STR';
    case 'DX':
      return 'AGL';
    case 'IQ':
      return 'AWR';
    case 'HT':
      return 'HLT';
    case 'WIL':
      return 'WIL';
  }
}

export function createDefaultGurpsManualInput(edition: '3e' | '4e' = '3e'): GurpsManualInput {
  return {
    name: edition === '4e' ? 'GURPS 4e Operative' : 'GURPS 3e Adventurer',
    edition,
    attrs: { ST: 12, DX: 13, IQ: 11, HT: 11, WIL: 12 },
    willFormula: 'avg',
    strongWeakWillMod: 0,
    mageryLevel: 0,
    magicalFatigueBonus: 0,
    tradeAdvPlus4Attr: { STR: 0, AGL: 0, AWR: 0, HLT: 0, WIL: 0 },
    skills: [
      { id: 'gsk_1', name: 'Guns (Pistol)', attr: 'DX', level: 14 },
      { id: 'gsk_2', name: 'Brawling', attr: 'DX', level: 12 },
      { id: 'gsk_3', name: 'Stealth', attr: 'DX', level: 13 },
      { id: 'gsk_4', name: 'French', attr: 'IQ', level: 9, isLanguage: true },
    ],
    traits: [
      { id: 'gtr_1', name: 'Combat Reflexes / Acute Vision', value: 2, note: '2:1 trait conversion' },
    ],
    notes: '',
  };
}

/** GURPS 4e -> CORPS direct rule: round(gurps4e / 2) */
export function convertGurps4eToCorps(input: GurpsManualInput): {
  character: CorpsCharacter;
  report: string[];
} {
  const str = Math.max(1, Math.round(input.attrs.ST / 2));
  const agl = Math.max(1, Math.round(input.attrs.DX / 2));
  const awr = Math.max(1, Math.round(input.attrs.IQ / 2));
  const hlt = Math.max(1, Math.round(input.attrs.HT / 2));
  const wil = Math.max(1, Math.round((input.attrs.WIL || input.attrs.IQ) / 2));
  const pow = input.mageryLevel > 0 ? Math.max(3, input.mageryLevel * 2 + 2) : 0;

  const corpsAttrs: Record<CharAttrKey, number> = {
    STR: str,
    AGL: agl,
    AWR: awr,
    HLT: hlt,
    WIL: wil,
    POW: pow,
  };

  const report: string[] = [
    `GURPS 4e → CORPS (round(GURPS / 2)): ST ${input.attrs.ST}→STR ${str}, DX ${input.attrs.DX}→AGL ${agl}, IQ ${input.attrs.IQ}→AWR ${awr}, HT ${input.attrs.HT}→HLT ${hlt}, Will ${input.attrs.WIL}→WIL ${wil}${pow > 0 ? `, Magery ${input.mageryLevel}→POW ${pow}` : ''}.`,
  ];

  const skills: CharSkill[] = (input.skills || []).map((sk) => {
    const cAttr: CharAttrKey =
      sk.attr === 'ST' ? 'STR' : sk.attr === 'DX' ? 'AGL' : sk.attr === 'HT' ? 'HLT' : sk.attr === 'WIL' ? 'WIL' : 'AWR';
    const rawLvl = Math.max(1, Math.round(sk.level / 2));
    const cap = Math.max(1, corpsAttrs[cAttr]);
    const clamped = Math.min(cap, rawLvl);
    const excess = Math.max(0, rawLvl - cap);
    return {
      id: sk.id || makeStId('sk'),
      name: sk.name,
      attr: cAttr,
      level: clamped,
      costShift: sk.isSubSkill ? -1 : 0,
      misc: 0,
      exp: 0,
      secondary:
        excess > 0
          ? [
              {
                id: makeStId('sub'),
                name: `${sk.name} Specialty`,
                level: Math.min(clamped, excess),
                costShift: 0,
                misc: 0,
                exp: 0,
                tertiary: [],
              },
            ]
          : [],
    };
  });

  const advDisads = (input.traits || []).map((tr) => ({
    id: tr.id || makeStId('ad'),
    name: tr.name,
    ap: 0,
    sp: Math.trunc(tr.value / 2),
    note: tr.note || 'GURPS 4e trait (2:1)',
  }));

  const ch: CorpsCharacter = {
    ...makeDefaultCharacter(),
    id: makeStId('char'),
    name: `${input.name || 'GURPS 4e'} (CORPS)`,
    occupation: 'GURPS 4e Convert',
    attrs: corpsAttrs,
    skills,
    advDisads,
    notes: [input.notes || '', '--- GURPS 4e → CORPS ---', ...report].filter(Boolean).join('\n'),
  };
  return { character: ch, report };
}

/** GURPS 3e -> EABA (Conversions 3, pp. 1.1-1.3) */
export function convertGurps3eToEaba(input: GurpsManualInput): EabaConversionPreview {
  const st = input.attrs.ST;
  const dx = input.attrs.DX;
  const iq = input.attrs.IQ;
  const ht = input.attrs.HT;

  const wilAttr = Number(input.attrs.WIL) || iq;
  const wilSource =
    input.willFormula === 'compendia_wil'
      ? Math.max(1, wilAttr)
      : input.willFormula === 'strong_weak'
        ? Math.max(1, iq + (Number(input.strongWeakWillMod) || 0))
        : Math.ceil((iq + ht) / 2);

  // Conversions 3 p. 1.1: Extra levels of magical fatigue count on GURPS ST before averaging with DX
  const magicFatigue = Math.max(0, Math.round(Number(input.magicalFatigueBonus) || 0));
  const baseFatigueSource = Math.ceil((st + magicFatigue + dx) / 2);
  const baseFateFromTable = lookupGurps3ToEaba(baseFatigueSource);
  const mageryMinFate =
    input.mageryLevel === 3 ? 11 : input.mageryLevel === 2 ? 8 : input.mageryLevel === 1 ? 5 : 3;
  const finalFate = Math.max(3, mageryMinFate, baseFateFromTable);

  const trade = input.tradeAdvPlus4Attr || { STR: 0, AGL: 0, AWR: 0, HLT: 0, WIL: 0 };
  // Conversions 3 p. 1.1: Each 2 levels of Strong/Weak Will can add +/-1 to the converted EABA Will level
  const strongWillPostConvMod =
    input.willFormula !== 'strong_weak' ? Math.trunc((Number(input.strongWeakWillMod) || 0) / 2) : 0;
  const eabaStr = lookupGurps3ToEaba(st) + (trade.STR || 0);
  const eabaAgl = lookupGurps3ToEaba(dx) + (trade.AGL || 0);
  const eabaAwr = lookupGurps3ToEaba(iq) + (trade.AWR || 0);
  const eabaHlt = lookupGurps3ToEaba(ht) + (trade.HLT || 0);
  const eabaWil = lookupGurps3ToEaba(wilSource) + (trade.WIL || 0) + strongWillPostConvMod;

  const attributes: Record<EabaAttrKey, number> = {
    STR: eabaStr,
    AGL: eabaAgl,
    AWR: eabaAwr,
    HLT: eabaHlt,
    WIL: eabaWil,
    FATE: finalFate,
  };

  const makeRow = (
    eabaKey: EabaAttrKey,
    sourceLabel: string,
    sourceRawFormula: string,
    averagedValue: number,
    eabaLevel: number,
    specialNote?: string
  ): EabaConvertedAttributeRow => {
    const d = eabaLevelToDice(eabaLevel);
    return {
      eabaKey,
      eabaLabel: EABA_ATTR_LABELS[eabaKey],
      sourceLabel,
      sourceRawFormula,
      averagedValue,
      eabaLevel,
      diceLabel: d.label,
      dice: d.dice,
      pip: d.pip,
      specialNote,
    };
  };

  const attributeRows: EabaConvertedAttributeRow[] = [
    makeRow('STR', 'ST', `ST ${st}${trade.STR ? ` (+${trade.STR} from +4 adv trade)` : ''}`, st, eabaStr),
    makeRow('AGL', 'DX', `DX ${dx}${trade.AGL ? ` (+${trade.AGL} from +4 adv trade)` : ''}`, dx, eabaAgl),
    makeRow('AWR', 'IQ', `IQ ${iq}${trade.AWR ? ` (+${trade.AWR} from +4 adv trade)` : ''}`, iq, eabaAwr),
    makeRow('HLT', 'HT', `HT ${ht}${trade.HLT ? ` (+${trade.HLT} from +4 adv trade)` : ''}`, ht, eabaHlt),
    makeRow(
      'WIL',
      input.willFormula === 'compendia_wil'
        ? 'GURPS Compendia Will'
        : input.willFormula === 'strong_weak'
          ? 'IQ + Strong/Weak Will'
          : 'ceil((IQ+HT)/2)',
      input.willFormula === 'compendia_wil'
        ? `Compendia WIL ${wilAttr}${trade.WIL ? ` (+${trade.WIL} from +4 adv trade)` : ''}${strongWillPostConvMod ? ` (${strongWillPostConvMod > 0 ? `+${strongWillPostConvMod}` : strongWillPostConvMod} from Strong/Weak Will 2:1)` : ''}`
        : input.willFormula === 'strong_weak'
          ? `IQ ${iq} ${input.strongWeakWillMod >= 0 ? `+${input.strongWeakWillMod}` : input.strongWeakWillMod} = ${wilSource}`
          : `⌈(${iq}+${ht})/2⌉ = ${wilSource}${strongWillPostConvMod ? ` (${strongWillPostConvMod > 0 ? `+${strongWillPostConvMod}` : strongWillPostConvMod} from Strong/Weak Will 2:1)` : ''}`,
      wilSource,
      eabaWil
    ),
    makeRow(
      'FATE',
      'ceil((ST+MagFatigue+DX)/2) + Magery',
      `⌈(${st}${magicFatigue ? `+${magicFatigue}` : ''}+${dx})/2⌉ = ${baseFatigueSource} → ${baseFateFromTable}${input.mageryLevel > 0 ? ` (Magery ${input.mageryLevel} min ${mageryMinFate})` : ''}`,
      baseFatigueSource,
      finalFate,
      input.mageryLevel > 0
        ? `Magery ${input.mageryLevel} sets Minimum Fate ${mageryMinFate} (Conversions 3)`
        : baseFateFromTable < 3
          ? 'Minimum Fate 3 applied'
          : undefined
    ),
  ];

  // Skills
  const skills: EabaConvertedSkill[] = (input.skills || []).map((sk) => {
    const isLang = Boolean(sk.isLanguage || isLanguageSkillName(sk.name));
    const eabaAttr: EabaAttrKey = isLang ? 'AWR' : mapGurpsAttrToEaba(sk.attr);
    const attrVal = attributes[eabaAttr];
    const attrDiceInfo = eabaLevelToDice(attrVal);
    const attrDice = Math.max(0, attrDiceInfo.dice);
    const baseTargetDice = gurps3SkillToEabaDice(sk.level);
    const subSkillMod = sk.isSubSkill ? 1 : 0;
    const targetTotalDice = baseTargetDice + subSkillMod;
    const rawSkillBonus = targetTotalDice - attrDice;

    let unskilled = false;
    let languageExceptionApplied = false;
    let skillBonusLabel = '';
    let finalRollLabel = '';
    let note = sk.isSubSkill ? 'Sub-skill +1d applied (Conversions 3)' : '';

    if (rawSkillBonus >= 0) {
      skillBonusLabel = `+${rawSkillBonus}d`;
      finalRollLabel = formatEabaDiceRoll(targetTotalDice, attrDiceInfo.pip);
    } else if (isLang && rawSkillBonus === -1) {
      languageExceptionApplied = true;
      skillBonusLabel = '+0d';
      finalRollLabel = formatEabaDiceRoll(attrDice, attrDiceInfo.pip);
      note = 'Language exception: within 1d of Awareness → +0d';
    } else {
      unskilled = true;
      skillBonusLabel = 'Unskilled (-1d)';
      finalRollLabel = formatEabaDiceRoll(Math.max(0, attrDice - 1), attrDiceInfo.pip);
      note = `Target ${targetTotalDice}d+ < ${EABA_ATTR_LABELS[eabaAttr]} (${attrDiceInfo.label}) → Unskilled -1d`;
    }

    return {
      id: sk.id || makeStId('esk'),
      name: sk.name,
      sourceLevel: sk.level,
      sourceAttrLabel: sk.attr,
      eabaAttr,
      eabaAttrLevel: attrVal,
      eabaAttrDice: attrDice,
      eabaAttrPip: attrDiceInfo.pip,
      targetTotalDice,
      rawSkillBonus,
      skillBonusLabel,
      finalRollLabel,
      unskilled,
      isLanguage: isLang,
      languageExceptionApplied,
      note,
    };
  });

  // Traits 2:1 + Magery/Luck notes
  const traits: EabaConvertedTrait[] = [];
  if (input.mageryLevel > 0) {
    traits.push({
      id: makeStId('etr'),
      name: `Magery ${input.mageryLevel}`,
      sourceValue: input.mageryLevel,
      sourceSystem: 'corps',
      eabaModifierDice: input.mageryLevel,
      eabaModifierLabel: `Min Fate ${mageryMinFate} / +${input.mageryLevel}d Magic`,
      kind: 'forte',
      note: `Conversions 3 Bidirectional Magery rule: Magery 1/2/3 ↔ Min Fate 5/8/11`,
    });
  }
  for (const tr of input.traits || []) {
    if (!tr.name.trim()) continue;
    const modDice = Math.trunc(tr.value / 2);
    const label = modDice > 0 ? `+${modDice}d` : modDice < 0 ? `${modDice}d` : '0d (minor)';
    traits.push({
      id: tr.id || makeStId('etr'),
      name: tr.name,
      sourceValue: tr.value,
      sourceSystem: 'corps',
      eabaModifierDice: modDice,
      eabaModifierLabel: label,
      kind: tr.value < 0 ? 'disadvantage' : tr.value > 0 ? 'advantage' : 'note',
      note: `2:1 GURPS trait conversion${tr.note ? ` · ${tr.note}` : ''}`,
    });
  }

  const specialBadges: string[] = [
    `GURPS 3e → EABA Table (ST ${st}→${attributes.STR}, DX ${dx}→${attributes.AGL}, IQ ${iq}→${attributes.AWR}, HT ${ht}→${attributes.HLT})`,
    `Fate = ceil((ST+DX)/2) = ${baseFatigueSource} → ${finalFate}`,
  ];
  if (input.mageryLevel > 0) {
    specialBadges.push(`Magery ${input.mageryLevel} enforces Minimum Fate ${mageryMinFate}`);
  }

  const eabaCharacter: EabaCharacter = {
    system: 'eaba',
    id: makeStId('eaba'),
    name: `${input.name || 'GURPS 3e'} (EABA)`,
    sourceSystem: 'corps',
    sourceCharacterId: 'manual_gurps3',
    sourceCharacterName: input.name || 'GURPS 3e',
    background: 'GURPS 3e Convert',
    age: '',
    convertedAt: new Date().toISOString(),
    attributes,
    attributeRows,
    appearanceSpecial: null,
    skills,
    traits,
    equipmentSummary: [],
    combatConversionReminder:
      'GURPS ↔ EABA Combat Scale (Conversions 3, p. 1.3, round GURPS down): 1d→1d+0, 2d→2d+0, 3d→3d+0, 6d-1→4d+1, 7d→4d+2, 14d→6d+1. Armor: count (DR+PD) as GURPS pips (6 pips = 1d, 2 pips = +1; remainder 1 pushes "+2" up to next die "-1", e.g. 17 pips → 3d-1 → 2d+2; 37 pips → 6d+0 → 4d+1).',
    notes: input.notes || '',
  };

  return { eabaCharacter, specialBadges, corpsTieGroups: [] };
}

/** Exact Conversions 3 p. 1.3 GURPS Damage/Armor pip scale (6 pips = 1d, 2 pips = +1; 1 pip rem pushes +2 to next die -1, so Nd-1 = 6N-1 pips) */
const GURPS_COMBAT_SCALE_P13: { gurpsPips: number; gurpsLabel: string; eabaLabel: string; example: string; corpsApprox: string; stApprox: string }[] = [
  { gurpsPips: 6, gurpsLabel: '1d', eabaLabel: '1d+0', example: 'Light pistol / blade', corpsApprox: '2 DV', stApprox: '4–6 DV' },
  { gurpsPips: 8, gurpsLabel: '1d+1', eabaLabel: '1d+1', example: 'Medium blade / light pistol', corpsApprox: '2–3 DV', stApprox: '6–7 DV' },
  { gurpsPips: 11, gurpsLabel: '2d-1', eabaLabel: '1d+2', example: '.22 pistol', corpsApprox: '3 DV', stApprox: '8 DV' },
  { gurpsPips: 12, gurpsLabel: '2d', eabaLabel: '2d+0', example: 'Heavy knife / .380', corpsApprox: '3–4 DV', stApprox: '9–10 DV' },
  { gurpsPips: 14, gurpsLabel: '2d+1', eabaLabel: '2d+1', example: '9mm pistol', corpsApprox: '4 DV', stApprox: '11–12 DV' },
  { gurpsPips: 17, gurpsLabel: '3d-1', eabaLabel: '2d+2', example: '.357 / 17-pip armor', corpsApprox: '5 DV', stApprox: '13–14 DV' },
  { gurpsPips: 18, gurpsLabel: '3d', eabaLabel: '3d+0', example: '.44 Magnum', corpsApprox: '6 DV', stApprox: '16–18 DV' },
  { gurpsPips: 22, gurpsLabel: '3d+2', eabaLabel: '3d+1', example: 'Heavy handgun / light carbine', corpsApprox: '7 DV', stApprox: '20 DV' },
  { gurpsPips: 26, gurpsLabel: '4d+1', eabaLabel: '3d+2', example: '.30 carbine', corpsApprox: '8 DV', stApprox: '23 DV' },
  { gurpsPips: 29, gurpsLabel: '5d-1', eabaLabel: '4d+0', example: 'Intermediate rifle', corpsApprox: '9 DV', stApprox: '26 DV' },
  { gurpsPips: 35, gurpsLabel: '6d-1', eabaLabel: '4d+1', example: '5.56mm assault rifle', corpsApprox: '10 DV', stApprox: '30 DV' },
  { gurpsPips: 40, gurpsLabel: '6d+2', eabaLabel: '4d+2', example: '7.62mm assault rifle', corpsApprox: '12 DV', stApprox: '36 DV' },
  { gurpsPips: 44, gurpsLabel: '7d+1', eabaLabel: '5d+0', example: 'Heavy rifle', corpsApprox: '14 DV', stApprox: '42 DV' },
  { gurpsPips: 54, gurpsLabel: '9d', eabaLabel: '5d+1', example: 'Magnum sniper', corpsApprox: '16 DV', stApprox: '48 DV' },
  { gurpsPips: 62, gurpsLabel: '10d+1', eabaLabel: '5d+2', example: '.460 Magnum', corpsApprox: '18 DV', stApprox: '54 DV' },
  { gurpsPips: 71, gurpsLabel: '12d-1', eabaLabel: '6d+0', example: 'Anti-materiel', corpsApprox: '20 DV', stApprox: '60 DV' },
  { gurpsPips: 84, gurpsLabel: '14d', eabaLabel: '6d+1', example: '12.7mm machine gun', corpsApprox: '24 DV', stApprox: '72 DV' },
];

/** Convert GURPS armor (DR + PD) total pips to GURPS die equivalent & EABA Armor per Conversions 3 p. 1.3 */
export function gurpsArmorPipsToEaba(drPlusPd: number): { gurpsDiceLabel: string; eabaArmor: string } {
  const pips = Math.max(0, Math.floor(Number(drPlusPd) || 0));
  const fullDice = Math.floor(pips / 6);
  const rem = pips % 6;
  let dispDice = fullDice;
  let dispMod = Math.floor(rem / 2);
  let effectivePips = fullDice * 6 + dispMod * 2;
  // Conversions 3 p. 1.3: remainder of 1 pushes "+2" up to next highest die type with "-1" (e.g. 17 pips -> 3d-1, whereas 16 pips stays 2d+2)
  if (rem === 5) {
    dispDice = fullDice + 1;
    dispMod = -1;
    effectivePips = dispDice * 6 - 1;
  }
  const gurpsDiceLabel =
    dispMod === 0 ? `${dispDice}d` : dispMod > 0 ? `${dispDice}d+${dispMod}` : `${dispDice}d${dispMod}`;
  let matched = GURPS_COMBAT_SCALE_P13[0];
  for (const row of GURPS_COMBAT_SCALE_P13) {
    if (effectivePips >= row.gurpsPips) matched = row;
    else break;
  }
  return {
    gurpsDiceLabel,
    eabaArmor: effectivePips < GURPS_COMBAT_SCALE_P13[0].gurpsPips ? '0d+2 or less' : matched.eabaLabel,
  };
}

export const GURPS_EABA_DAMAGE_ARMOR_TABLE = [
  ...GURPS_COMBAT_SCALE_P13.map((row) => ({
    sourceSystem: 'GURPS (Conversions 3 p. 1.3)',
    sourceMetric: `${row.gurpsLabel} (${row.example})`,
    eabaMetric: row.eabaLabel,
    corpsMetric: row.corpsApprox,
    spacetimeMetric: row.stApprox,
  })),
  {
    sourceSystem: 'GURPS Armor (Conversions 3 p. 1.3)',
    sourceMetric: 'Armor (DR + PD) pips: 6=1d, 2=+1, rem 1 pushes +2→next d-1 (e.g. 17→3d-1, 37→6d)',
    eabaMetric: '17 pips→2d+2 · 37 pips→4d+1',
    corpsMetric: 'Round GURPS down',
    spacetimeMetric: '3G3 scale',
  },
];

export const D20_DAMAGE_ARMOR_TABLE = [
  { sourceSystem: 'PF1 / d20 (Conversions 2)', sourceMetric: '1d4–1d6 weapon', eabaMetric: '1d+0 to 1d+1', corpsMetric: '2–3 DV (sqrt)', spacetimeMetric: '6–9 DV (×3)' },
  { sourceSystem: 'PF1 / d20 (Conversions 2)', sourceMetric: '1d8+3 to 2d6+7', eabaMetric: '2d+0 to 2d+2', corpsMetric: '3–4 DV (sqrt)', spacetimeMetric: '9–12 DV (×3)' },
  { sourceSystem: 'PF1 / d20 (Conversions 2)', sourceMetric: '6d10 to 40d6 spell/breath', eabaMetric: '3d+1 to 5d+0', corpsMetric: '6–12 DV (sqrt)', spacetimeMetric: '18–36 DV (×3)' },
  { sourceSystem: 'PF1 / d20 (Conversions 2)', sourceMetric: 'Magic Weapon +N', eabaMetric: '+⌈N/2⌉ pips dmg, +N Armor & +N Hits', corpsMetric: '+⌈N/2⌉ DV', spacetimeMetric: '+⌈N/2⌉×3 DV' },
  { sourceSystem: 'PF1 / d20 (Conversions 2)', sourceMetric: 'Magic Armor +N', eabaMetric: '+N Armor & +N Hits', corpsMetric: '+N AV (Soak)', spacetimeMetric: '+N×1.5–2 AV' },
];

// ── PF1E DAMAGE & ATTACKS CONVERTER (CONVERSIONS 2 + CORPS P.45-46/70) ────────

export interface Pf1DamageTypeInfo {
  id: Pf1AttackDamageType;
  label: string;
  examples: string;
  corpsCategory: string;
  corpsDamageTypeStr: string;
  armorRule: string;
  spacetimeClass: STDamageClass;
  spacetimeClassNote: string;
}

export const PF1_DAMAGE_TYPE_META: Record<Pf1AttackDamageType, Pf1DamageTypeInfo> = {
  nonlethal_blunt: {
    id: 'nonlethal_blunt',
    label: 'Non-lethal / Bludgeoning',
    examples: 'Unarmed strike, Club, Sap, Slam, Crushing',
    corpsCategory: 'Non-lethal / Combination (blunt)',
    corpsDamageTypeStr: 'Non-Lethal (b)',
    armorRule:
      'Resisted by armor Soak (AV first number) + Blunt Protection (BT); excess blunt applies Stun/Non-lethal damage (CORPS v1.0 p. 45).',
    spacetimeClass: 'IV',
    spacetimeClassNote: 'Class IV (3/4 BR, 1/4 BP) blunt or Class V (All BR) pure non-lethal',
  },
  slashing: {
    id: 'slashing',
    label: 'Slashing (Claws / Blades)',
    examples: 'Claws, Longsword, Greatsword, Axe',
    corpsCategory: 'Lethal (cutting)',
    corpsDamageTypeStr: 'Lethal (c)',
    armorRule:
      'Lethal cutting attack: full armor Soak (AV) resists normally (CORPS v1.0 p. 45).',
    spacetimeClass: 'II',
    spacetimeClassNote: 'Class II (1/4 BR, 3/4 BP) heavy cutting trauma',
  },
  piercing: {
    id: 'piercing',
    label: 'Piercing (Bite / Thrust / Arrows)',
    examples: 'Bite, Spear, Rapier, Arrow, Horn',
    corpsCategory: 'Lethal (puncturing · AP vs fabric)',
    corpsDamageTypeStr: 'Lethal (p)',
    armorRule:
      'Puncturing attack: counts as Armor-Piercing (halve AV, round down) against soft/fabric armor (CORPS v1.0 p. 46).',
    spacetimeClass: 'I',
    spacetimeClassNote: 'Class I (All BP) thrusting/puncturing trauma',
  },
  energy: {
    id: 'energy',
    label: 'Energy / Elemental (Fire, Acid, Cold, Elec)',
    examples: 'Scorching Ray, Acid Arrow, Shocking Grasp',
    corpsCategory: 'Energy Attack (Full AV = Soak + BT)',
    corpsDamageTypeStr: 'Energy (Lethal)',
    armorRule:
      'Energy attack: armor applies FULL AV (Soak + Blunt Protection added together, CORPS v1.0 p. 46).',
    spacetimeClass: 'II',
    spacetimeClassNote: 'Class II (1/4 BR, 3/4 BP) thermal/energy burn',
  },
  area_blast: {
    id: 'area_blast',
    label: 'Area / Breath / Explosion',
    examples: 'Fireball, Dragon Fire Breath, Cone of Cold',
    corpsCategory: 'Whole-Body Blast (E)',
    corpsDamageTypeStr: 'Blast / Whole-Body (E)',
    armorRule:
      'Whole-body blast (CORPS v1.0 p. 70): hits all body locations at once; torso-only armor gets 1/4 Soak (round down), full-body armor gets 1/2 Soak, and blast DV halves per range step from ground zero.',
    spacetimeClass: 'III',
    spacetimeClassNote: 'Class III (1/2 BR, 1/2 BP) explosive/area blast',
  },
};

export interface ParsedPf1DiceExpression {
  raw: string;
  valid: boolean;
  normalized: string;
  terms: { count: number; sides: number; sign: 1 | -1 }[];
  flatBonus: number;
  avgDamage: number;
  minDamage: number;
  maxDamage: number;
}

export function parsePf1DiceExpression(expr: string): ParsedPf1DiceExpression {
  const raw = String(expr || '').trim();
  const compact = raw.replace(/\s+/g, '').replace(/−/g, '-');
  if (!compact) {
    return { raw, valid: false, normalized: '', terms: [], flatBonus: 0, avgDamage: 0, minDamage: 0, maxDamage: 0 };
  }

  // Tokenize signed terms (+ or - prefixed)
  const tokenRegex = /([+-]?)([^+-]+)/g;
  const terms: { count: number; sides: number; sign: 1 | -1 }[] = [];
  let flatBonus = 0;
  let consumed = 0;
  let m: RegExpExecArray | null;

  while ((m = tokenRegex.exec(compact)) !== null) {
    const [full, signStr, body] = m;
    consumed += full.length;
    const sign: 1 | -1 = signStr === '-' ? -1 : 1;
    const diceMatch = body.match(/^(\d*)[dD](%|\d+)$/);
    if (diceMatch) {
      const count = diceMatch[1] ? Math.max(1, parseInt(diceMatch[1], 10)) : 1;
      const sides = diceMatch[2] === '%' ? 100 : Math.max(1, parseInt(diceMatch[2], 10));
      terms.push({ count, sides, sign });
    } else if (/^\d+(?:\.\d+)?$/.test(body)) {
      flatBonus += sign * parseFloat(body);
    } else {
      return { raw, valid: false, normalized: '', terms: [], flatBonus: 0, avgDamage: 0, minDamage: 0, maxDamage: 0 };
    }
  }

  if (consumed !== compact.length || (terms.length === 0 && flatBonus === 0)) {
    return { raw, valid: false, normalized: '', terms: [], flatBonus: 0, avgDamage: 0, minDamage: 0, maxDamage: 0 };
  }

  let avg = flatBonus;
  let min = flatBonus;
  let max = flatBonus;
  const normParts: string[] = [];

  terms.forEach((t, idx) => {
    const termAvg = t.count * ((t.sides + 1) / 2);
    const termMin = t.count * 1;
    const termMax = t.count * t.sides;
    avg += t.sign * termAvg;
    min += t.sign * (t.sign === 1 ? termMin : termMax);
    max += t.sign * (t.sign === 1 ? termMax : termMin);
    const prefix = idx === 0 ? (t.sign === -1 ? '-' : '') : t.sign === -1 ? ' - ' : ' + ';
    normParts.push(`${prefix}${t.count}d${t.sides}`);
  });

  if (flatBonus !== 0) {
    const absB = Math.round(Math.abs(flatBonus) * 100) / 100;
    if (normParts.length === 0) normParts.push(String(Math.round(flatBonus * 100) / 100));
    else normParts.push(flatBonus > 0 ? ` + ${absB}` : ` - ${absB}`);
  }

  return {
    raw,
    valid: true,
    normalized: normParts.join(''),
    terms,
    flatBonus: Math.round(flatBonus * 100) / 100,
    avgDamage: Math.round(Math.max(0, avg) * 100) / 100,
    minDamage: Math.round(Math.max(0, min) * 100) / 100,
    maxDamage: Math.round(Math.max(0, max) * 100) / 100,
  };
}

export interface Pf1FormulaConversionResult {
  name: string;
  inputMode: 'dice' | 'average';
  parsedDice: ParsedPf1DiceExpression | null;
  avgDamage: number;
  scaleMode: Pf1DvScaleMode;
  damageType: Pf1AttackDamageType;
  typeMeta: Pf1DamageTypeInfo;
  enhancementBonus: number;
  baseCorpsDv: number;
  magicDvBonus: number;
  corpsDv: number;
  corpsDvLabel: string;
  spacetimeDv: number;
  spacetimeClass: STDamageClass;
  eabaApproxLabel: string;
  formulaSummary: string;
  entry: Pf1ConvertedGearEntry;
}

export function corpsDvToApproxEabaDice(dv: number): string {
  const n = Math.max(0, Math.round(dv));
  if (n <= 0) return '0d';
  if (n === 1) return '1d-1';
  if (n === 2) return '1d+0';
  if (n === 3) return '1d+2';
  if (n === 4) return '2d+0';
  if (n === 5) return '2d+1';
  if (n === 6) return '2d+2';
  if (n <= 8) return '3d+0';
  if (n <= 10) return '3d+2';
  if (n <= 13) return '4d+1';
  if (n <= 18) return '5d+0';
  return `${Math.round(3 + Math.sqrt(n))}d+0`;
}

export function convertPf1DamageFormula(params: {
  name?: string;
  inputMode: 'dice' | 'average';
  diceExpression: string;
  manualAverage: number;
  scaleMode: Pf1DvScaleMode;
  damageType: Pf1AttackDamageType;
  enhancementBonus?: number;
  rangeMeters?: number;
}): Pf1FormulaConversionResult {
  const name = (params.name || '').trim() || (params.inputMode === 'dice' ? `PF1 Attack (${params.diceExpression || 'Custom'})` : 'PF1 Attack');
  const parsedDice = params.inputMode === 'dice' ? parsePf1DiceExpression(params.diceExpression) : null;
  const avgDamage =
    params.inputMode === 'dice'
      ? parsedDice?.valid
        ? parsedDice.avgDamage
        : 0
      : Math.max(0, Math.round((Number(params.manualAverage) || 0) * 100) / 100);

  const bonus = Math.max(0, Math.round(Number(params.enhancementBonus) || 0));
  const baseCorpsDv =
    avgDamage <= 0
      ? 0
      : params.scaleMode === 'anchor_2_5'
        ? Math.max(1, Math.round(Math.sqrt(avgDamage / 2.5)))
        : Math.max(1, Math.round(Math.sqrt(avgDamage)));
  const magicDvBonus = bonus > 0 ? Math.ceil(bonus / 2) : 0;
  const corpsDv = baseCorpsDv + magicDvBonus;
  const typeMeta = PF1_DAMAGE_TYPE_META[params.damageType];
  const spacetimeDv = corpsDv * 3;
  const corpsDvLabel =
    params.damageType === 'area_blast'
      ? `${corpsDv}E (whole-body)`
      : params.damageType === 'nonlethal_blunt'
        ? `${corpsDv} NL/b`
        : `${corpsDv}`;

  const rangeM = Math.max(0, Number(params.rangeMeters) || 0);
  const rmVal = rangeM > 0 ? Math.max(0, Math.round(Math.sqrt(rangeM) - 8)) : undefined;
  const isRangedOrArea = params.damageType === 'area_blast' || params.damageType === 'energy' || rangeM > 0;
  const aimRc = rangeM > 0 ? (rangeM <= 10 ? 1 : rangeM <= 30 ? 2 : rangeM <= 90 ? 3 : 4) : params.damageType === 'area_blast' ? 3 : 2;
  const scaleDesc =
    params.scaleMode === 'anchor_2_5'
      ? `round(sqrt(${avgDamage} / 2.5)) = ${baseCorpsDv}`
      : `round(sqrt(${avgDamage})) = ${baseCorpsDv}`;
  const formulaSummary =
    bonus > 0
      ? `${scaleDesc} + ceil(${bonus}/2) magic (+${magicDvBonus}) = ${corpsDv} CORPS DV → ${spacetimeDv} ST/TL DV (×3)`
      : `${scaleDesc} = ${corpsDv} CORPS DV → ${spacetimeDv} ST/TL DV (×3)`;

  const itemId = makeStId('pf1atk');
  const corpsItem: CharEquipmentItem = {
    id: itemId,
    sourceCategory: params.damageType === 'energy' || params.damageType === 'area_blast' ? 'special' : 'melee',
    name: bonus > 0 && !name.includes(`+${bonus}`) ? `${name} (+${bonus})` : name,
    tl: 3,
    summaryText: `DV ${corpsDvLabel} · ${typeMeta.corpsCategory} · ${parsedDice?.valid ? parsedDice.normalized : `Avg ${avgDamage}`} (ST DV ${spacetimeDv}${typeMeta.spacetimeClass})`,
    size: 1,
    massKg: 0,
    costCr: 0,
    equipped: true,
    slot: 'weapon_hand',
    av: 0,
    weaponAv: bonus,
    avPer10mm: 0,
    avPer1mm: 0,
    armorMm: 0,
    volMult: 1,
    dvSummary: params.damageType === 'area_blast' ? `DV ${corpsDv}E` : `DV ${corpsDv}`,
    rm: rmVal,
    rmM: rangeM,
    rof: '1',
    clip: params.damageType === 'area_blast' || params.damageType === 'energy' ? 'Spell/Ability' : '',
    initMod: 0,
    damageType: typeMeta.corpsDamageTypeStr,
    imageData: '',
    notes: `PF1e Formula Convert (${parsedDice?.valid ? parsedDice.normalized : `Avg ${avgDamage}`}, ${scaleDesc}). ${typeMeta.armorRule}`,
  };

  const stKind: 'ranged' | 'hth' = isRangedOrArea ? 'ranged' : 'hth';
  const stRanged: STRangedWeapon | undefined =
    stKind === 'ranged'
      ? {
          id: makeStId('rng'),
          name: corpsItem.name,
          caliber: params.damageType === 'area_blast' ? 'Area/Blast' : 'Spell/Energy',
          aimRc,
          dmgRc: aimRc,
          dv: spacetimeDv,
          dmgClass: typeMeta.spacetimeClass,
          ia: 0,
          init: 0,
          skill: params.damageType === 'area_blast' || params.damageType === 'energy' ? 'Powers / Magic' : 'Ranged',
          massKg: 0,
          size: 'VS',
          tl: 3,
          costCr: 0,
          shots: 1,
          loaded: 1,
          act: 'SA',
          maxShots: '1',
          hands: '1H',
          clipMassKg: 0,
          av: 1,
          bp: 1,
          equipped: true,
          notes: `${formulaSummary}. ${typeMeta.armorRule}`,
        }
      : undefined;

  const stHth: STHthWeapon | undefined =
    stKind === 'hth'
      ? {
          id: makeStId('hth'),
          name: corpsItem.name,
          dv: spacetimeDv,
          dmgClass: typeMeta.spacetimeClass,
          ia: 0,
          init: 0,
          skill: 'Natural / Melee',
          massKg: 0,
          size: 'VS',
          lengthM: 0.4,
          tl: 3,
          costCr: 0,
          hands: '1H',
          av: 1 + bonus,
          bp: 2,
          equipped: true,
          notes: `${formulaSummary}. ${typeMeta.armorRule}`,
        }
      : undefined;

  return {
    name: corpsItem.name,
    inputMode: params.inputMode,
    parsedDice,
    avgDamage,
    scaleMode: params.scaleMode,
    damageType: params.damageType,
    typeMeta,
    enhancementBonus: bonus,
    baseCorpsDv,
    magicDvBonus,
    corpsDv,
    corpsDvLabel,
    spacetimeDv,
    spacetimeClass: typeMeta.spacetimeClass,
    eabaApproxLabel: corpsDvToApproxEabaDice(corpsDv),
    formulaSummary,
    entry: {
      id: itemId,
      mode: 'formula',
      corpsItem,
      stKind,
      stRanged,
      stHth,
      eabaSummary: {
        name: corpsItem.name,
        notes: `${corpsDvToApproxEabaDice(corpsDv)} EABA · CORPS DV ${corpsDvLabel} · ST DV ${spacetimeDv}${typeMeta.spacetimeClass}`,
      },
    },
  };
}

export interface Pf1EquipmentPreset {
  id: string;
  pf1Name: string;
  kind: 'weapon' | 'armor' | 'shield';
  coreItemId: string;
  pf1DamageNote: string;
}

export const PF1_STANDARD_EQUIPMENT_PRESETS: Pf1EquipmentPreset[] = [
  // Weapons
  { id: 'pf_dagger', pf1Name: 'Dagger / Punching Dagger', kind: 'weapon', coreItemId: 'cr_ml_01', pf1DamageNote: '1d4 (19–20/×2) P/S' },
  { id: 'pf_knife', pf1Name: 'Kukri / Heavy Hunting Knife', kind: 'weapon', coreItemId: 'cr_ml_02', pf1DamageNote: '1d4 (18–20/×2) S' },
  { id: 'pf_shortsword', pf1Name: 'Shortsword', kind: 'weapon', coreItemId: 'cr_ml_03', pf1DamageNote: '1d6 (19–20/×2) P' },
  { id: 'pf_longsword', pf1Name: 'Longsword / Scimitar', kind: 'weapon', coreItemId: 'cr_ml_04', pf1DamageNote: '1d8 (19–20/×2) S' },
  { id: 'pf_katana', pf1Name: 'Katana / Bastard Sword', kind: 'weapon', coreItemId: 'cr_ml_05', pf1DamageNote: '1d8–1d10 (18–20/×2) S' },
  { id: 'pf_greatsword', pf1Name: 'Greatsword / Falchion', kind: 'weapon', coreItemId: 'cr_ml_06', pf1DamageNote: '2d6 (19–20/×2) S' },
  { id: 'pf_rapier', pf1Name: 'Rapier', kind: 'weapon', coreItemId: 'cr_ml_07', pf1DamageNote: '1d6 (18–20/×2) P' },
  { id: 'pf_handaxe', pf1Name: 'Handaxe / Throwing Axe', kind: 'weapon', coreItemId: 'cr_ml_08', pf1DamageNote: '1d6 (×3) S' },
  { id: 'pf_battleaxe', pf1Name: 'Battleaxe / Greataxe', kind: 'weapon', coreItemId: 'cr_ml_09', pf1DamageNote: '1d8–1d12 (×3) S' },
  { id: 'pf_mace', pf1Name: 'Heavy Mace / Morningstar', kind: 'weapon', coreItemId: 'cr_ml_10', pf1DamageNote: '1d8 (×2) B / B&P' },
  { id: 'pf_warhammer', pf1Name: 'Warhammer', kind: 'weapon', coreItemId: 'cr_ml_11', pf1DamageNote: '1d8 (×3) B' },
  { id: 'pf_club', pf1Name: 'Club / Light Mace / Quarterstaff', kind: 'weapon', coreItemId: 'cr_ml_12', pf1DamageNote: '1d6 (×2) B' },
  { id: 'pf_sap', pf1Name: 'Sap (Non-Lethal)', kind: 'weapon', coreItemId: 'cr_ml_15', pf1DamageNote: '1d6 NL (×2) B' },
  { id: 'pf_shortbow', pf1Name: 'Shortbow (STR 4)', kind: 'weapon', coreItemId: 'cr_ar_01', pf1DamageNote: '1d6 (×3) P' },
  { id: 'pf_longbow', pf1Name: 'Longbow (STR 5)', kind: 'weapon', coreItemId: 'cr_ar_02', pf1DamageNote: '1d8 (×3) P' },
  { id: 'pf_complongbow', pf1Name: 'Composite Longbow (STR 6+)', kind: 'weapon', coreItemId: 'cr_ar_03', pf1DamageNote: '1d8+STR (×3) P' },
  { id: 'pf_ltxbow', pf1Name: 'Light Crossbow', kind: 'weapon', coreItemId: 'cr_ar_04', pf1DamageNote: '1d8 (19–20/×2) P' },
  { id: 'pf_hvxbow', pf1Name: 'Heavy Crossbow (TL10 Comp.)', kind: 'weapon', coreItemId: 'cr_ar_05', pf1DamageNote: '1d10 (19–20/×2) P' },
  // Armor & Shields
  { id: 'pf_padded', pf1Name: 'Padded Armor', kind: 'armor', coreItemId: 'cr_ar_002', pf1DamageNote: 'AC +1 Light' },
  { id: 'pf_leather', pf1Name: 'Leather / Studded Leather', kind: 'armor', coreItemId: 'cr_ar_003', pf1DamageNote: 'AC +2 to +3 Light' },
  { id: 'pf_chainshirt', pf1Name: 'Chain Shirt (Torso)', kind: 'armor', coreItemId: 'cr_ar_004t', pf1DamageNote: 'AC +4 Light' },
  { id: 'pf_chainmail', pf1Name: 'Chainmail / Scale Mail (Full)', kind: 'armor', coreItemId: 'cr_ar_004', pf1DamageNote: 'AC +5 to +6 Medium' },
  { id: 'pf_breastplate', pf1Name: 'Breastplate (Torso Plate)', kind: 'armor', coreItemId: 'cr_ar_005t', pf1DamageNote: 'AC +6 Medium' },
  { id: 'pf_plate', pf1Name: 'Full Plate / Half-Plate', kind: 'armor', coreItemId: 'cr_ar_005', pf1DamageNote: 'AC +8 to +9 Heavy' },
  { id: 'pf_buckler', pf1Name: 'Buckler / Light Shield', kind: 'shield', coreItemId: 'cr_sh_01', pf1DamageNote: 'Shield AC +1' },
  { id: 'pf_heavyshield', pf1Name: 'Heavy Wooden / Steel Shield', kind: 'shield', coreItemId: 'cr_sh_02', pf1DamageNote: 'Shield AC +2' },
  { id: 'pf_towershield', pf1Name: 'Tower Shield', kind: 'shield', coreItemId: 'cr_sh_03', pf1DamageNote: 'Shield AC +4' },
];

export interface Pf1StandardEquipResult {
  preset?: Pf1EquipmentPreset;
  coreItem: CorpsCoreItem;
  enhancementBonus: number;
  dvMagicBonus: number;
  corpsItem: CharEquipmentItem;
  stKind: 'ranged' | 'hth' | 'armor';
  stRanged?: STRangedWeapon;
  stHth?: STHthWeapon;
  stArmor?: STArmorItem;
  corpsDvDisplay: string;
  spacetimeDvDisplay: string;
  corpsAvDisplay: string;
  spacetimeAvDisplay: string;
  entry: Pf1ConvertedGearEntry;
}

function addBonusToDvString(dvStr: string, bonus: number): string {
  if (!bonus) return dvStr;
  return dvStr.replace(/([+-]?\d+)/g, (match) => {
    const n = parseInt(match, 10);
    const next = n + bonus;
    if (dvStr.includes('+') || dvStr.includes('-')) {
      return next >= 0 ? `+${next}` : `${next}`;
    }
    return String(next);
  });
}

export function convertPf1StandardEquipment(params: {
  presetId?: string;
  coreItemId?: string;
  enhancementBonus: number;
  customName?: string;
}): Pf1StandardEquipResult {
  const preset = params.presetId
    ? PF1_STANDARD_EQUIPMENT_PRESETS.find((p) => p.id === params.presetId)
    : undefined;
  const resolvedCoreId = params.coreItemId || preset?.coreItemId || 'cr_ml_04';
  const coreItem =
    CORPS_CORE_ITEMS.find((c) => c.id === resolvedCoreId) ||
    CORPS_CORE_ITEMS.find((c) => c.id === 'cr_ml_04')!;

  const bonus = Math.max(0, Math.round(Number(params.enhancementBonus) || 0));
  const dvMagicBonus = bonus > 0 ? Math.ceil(bonus / 2) : 0;
  const baseItem = coreItemToEquipment(coreItem, true);

  const isArmorOrShield = coreItem.category === 'armor';
  const isShield = coreItem.id.startsWith('cr_sh_');
  const displayName =
    (params.customName || '').trim() ||
    (bonus > 0 ? `${coreItem.name} +${bonus}` : coreItem.name);

  const corpsItem: CharEquipmentItem = {
    ...baseItem,
    id: makeStId('pf1eq'),
    name: displayName,
  };

  if (isArmorOrShield) {
    const newSoak = (baseItem.soak ?? 0) + bonus;
    const bt = baseItem.bt ?? 0;
    corpsItem.soak = newSoak;
    corpsItem.av = newSoak + bt;
    if (corpsItem.locArmor) {
      const nextLoc: CharEquipmentItem['locArmor'] = {};
      for (const [k, v] of Object.entries(corpsItem.locArmor)) {
        if (v) {
          nextLoc[k as keyof typeof nextLoc] = { soak: v.soak + bonus, bt: v.bt };
        }
      }
      corpsItem.locArmor = nextLoc;
    }
    if (bonus > 0) {
      corpsItem.summaryText = `AV ${newSoak}/${bt}${corpsItem.hardened ? 'H' : ''} (+${bonus} Magic AV) · ${baseItem.summaryText}`;
      corpsItem.notes = `PF1 +${bonus} enhancement: +${bonus} AV${isShield ? ` (Shield)` : ''} & +${bonus} Hits. ${baseItem.notes}`;
    }
  } else {
    const rawDv = coreItem.dv || '+0';
    const nextDv = dvMagicBonus > 0 ? addBonusToDvString(rawDv, dvMagicBonus) : rawDv;
    corpsItem.dvSummary = `DV ${nextDv}`;
    corpsItem.weaponAv = (baseItem.weaponAv ?? 0) + bonus;
    if (bonus > 0) {
      corpsItem.summaryText = `DV ${nextDv} (+${dvMagicBonus} from +${bonus} magic) · Item AV ${corpsItem.weaponAv} · ${baseItem.summaryText}`;
      corpsItem.notes = `PF1 +${bonus} magic weapon: +ceil(${bonus}/2) = +${dvMagicBonus} CORPS DV & +${bonus} Item AV/Hits. ${baseItem.notes}`;
    }
  }

  // Convert to SpaceTime / TimeLords using existing CORPS -> SpaceTime mapping
  const stConv = convertCorpsEquipToSpaceTime({
    ...corpsItem,
    isShield,
  });

  // For melee weapons, also expose explicit effective DV note; for armor add clear AV readout
  let stKind: 'ranged' | 'hth' | 'armor' = 'hth';
  let stRanged = stConv.ranged;
  let stHth = stConv.hth;
  let stArmor = stConv.armor;

  if (stConv.kind === 'armor' && stArmor && !isShield) {
    stKind = 'armor';
  } else if (stConv.kind === 'ranged' && stRanged) {
    stKind = 'ranged';
  } else {
    stKind = 'hth';
    const shieldDef = coreItem.id === 'cr_sh_01' ? 1 : coreItem.id === 'cr_sh_02' ? 2 : coreItem.id === 'cr_sh_03' ? 3 : 0;
    if (!stHth) {
      const baseNum = parseFirstNum(corpsItem.dvSummary, isShield ? 1 : 0);
      stHth = {
        id: makeStId('hth'),
        name: corpsItem.name,
        dv: Math.max(1, (baseNum + 1) * 4),
        dmgClass: isShield ? 'IV' : 'II',
        ia: isShield ? shieldDef * 2 : Math.round((corpsItem.meleeSkillMod || 0) * 2),
        init: Math.round((corpsItem.initMod || 0) * 2),
        skill: isShield ? 'Shield' : 'Melee Weapon',
        massKg: corpsItem.massKg,
        size: 'S',
        lengthM: Math.max(0.2, Math.round((corpsItem.meleeLength || 1) * 0.45 * 10) / 10),
        tl: Number(coreItem.tl) || 3,
        costCr: corpsItem.costCr,
        hands: corpsItem.meleeHands || '1H',
        av: isShield
          ? Math.max(1, Math.round((corpsItem.soak ?? 3) * 1.5))
          : Math.max(1, Math.round((corpsItem.weaponAv || 4) * 1.5)),
        bp: Math.max(1, Math.round(Math.sqrt(Math.max(0.1, corpsItem.massKg)) * 6)),
        equipped: true,
        notes: corpsItem.notes,
      };
    } else if (isShield) {
      stHth = {
        ...stHth,
        ia: shieldDef * 2,
        av: Math.max(1, Math.round((corpsItem.soak ?? 3) * 1.5)),
      };
    }
  }

  const corpsDvDisplay = isArmorOrShield
    ? '—'
    : corpsItem.dvSummary || 'STR+0';
  const spacetimeDvDisplay =
    stKind === 'armor'
      ? '—'
      : stKind === 'ranged' && stRanged
        ? `${stRanged.dv} (Class ${stRanged.dmgClass}, ×3)`
        : stHth
          ? isShield
            ? `Bash ${stHth.dv} (Class IV, IA +${stHth.ia})`
            : `${stHth.dv} base + (STR-10)×2 (Class ${stHth.dmgClass})`
          : '—';
  const corpsAvDisplay = isArmorOrShield
    ? `${corpsItem.soak ?? 0}/${corpsItem.bt ?? 0}${corpsItem.hardened ? 'H' : ''} (Total ${(corpsItem.soak ?? 0) + (corpsItem.bt ?? 0)})`
    : `Item AV ${corpsItem.weaponAv ?? 0}`;
  const spacetimeAvDisplay =
    stKind === 'armor' && stArmor
      ? `${stArmor.avTotal}/${stArmor.avBlunt} (${stArmor.locations})`
      : stRanged
        ? `Item AV ${stRanged.av}`
        : stHth
          ? `Item AV ${stHth.av}`
          : '—';

  return {
    preset,
    coreItem,
    enhancementBonus: bonus,
    dvMagicBonus,
    corpsItem,
    stKind,
    stRanged,
    stHth,
    stArmor,
    corpsDvDisplay,
    spacetimeDvDisplay,
    corpsAvDisplay,
    spacetimeAvDisplay,
    entry: {
      id: corpsItem.id,
      mode: 'standard',
      corpsItem,
      stKind,
      stRanged,
      stHth,
      stArmor,
      eabaSummary: {
        name: corpsItem.name,
        notes: isArmorOrShield
          ? `CORPS AV ${corpsAvDisplay} · ST ${spacetimeAvDisplay}`
          : `CORPS ${corpsDvDisplay} · ST ${spacetimeDvDisplay}`,
        massKg: corpsItem.massKg,
        costCr: corpsItem.costCr,
      },
    },
  };
}

// ── CHAINED MULTI-SYSTEM RUNNER ───────────────────────────────────────────────

export type ChainedConversionSource =
  | { kind: 'spacetime'; character: SpaceTimeCharacter }
  | { kind: 'timelords'; character: SpaceTimeCharacter }
  | { kind: 'corps'; character: CorpsCharacter }
  | { kind: 'eaba_char'; character: EabaCharacter; keepFateAsPow?: boolean }
  | { kind: 'eaba_manual'; manual: EabaManualInput }
  | { kind: 'd20'; manual: D20ManualInput }
  | { kind: 'gurps3'; manual: GurpsManualInput }
  | { kind: 'gurps4'; manual: GurpsManualInput };

export function manualEabaToCharacter(m: EabaManualInput): EabaCharacter {
  const attributeRows: EabaConvertedAttributeRow[] = EABA_ATTR_KEYS.map((k) => {
    const val = Math.round(Number(m.attrs[k]) || 0);
    const d = eabaLevelToDice(val);
    return {
      eabaKey: k,
      eabaLabel: EABA_ATTR_LABELS[k],
      sourceLabel: 'EABA Input',
      sourceRawFormula: `${k} ${val}`,
      averagedValue: val,
      eabaLevel: val,
      diceLabel: d.label,
      dice: d.dice,
      pip: d.pip,
    };
  });
  const skills: EabaConvertedSkill[] = (m.skills || []).map((sk) => {
    const attrVal = m.attrs[sk.attr] ?? 6;
    const attrDiceInfo = eabaLevelToDice(attrVal);
    const attrDice = Math.max(0, attrDiceInfo.dice);
    const attrPip = attrDiceInfo.pip;
    const isLang = Boolean(sk.isLanguage || isLanguageSkillName(sk.name));
    const bonus = Math.round(sk.bonusDice);
    const unskilled = bonus < 0;
    const totalDice = unskilled ? Math.max(0, attrDice - 1) : attrDice + bonus;
    return {
      id: sk.id || makeStId('esk'),
      name: sk.name,
      sourceLevel: bonus,
      sourceAttrLabel: sk.attr,
      eabaAttr: isLang ? 'AWR' : sk.attr,
      eabaAttrLevel: attrVal,
      eabaAttrDice: attrDice,
      eabaAttrPip: attrPip,
      targetTotalDice: totalDice,
      rawSkillBonus: bonus,
      skillBonusLabel: unskilled ? 'Unskilled (-1d)' : `+${bonus}d`,
      finalRollLabel: formatEabaDiceRoll(totalDice, attrPip),
      unskilled,
      isLanguage: isLang,
      languageExceptionApplied: false,
    };
  });
  const traits: EabaConvertedTrait[] = (m.traits || []).map((tr) => ({
    id: tr.id || makeStId('etr'),
    name: tr.name,
    sourceValue: tr.value,
    sourceSystem: 'corps',
    eabaModifierDice: tr.value,
    eabaModifierLabel: tr.value >= 0 ? `+${tr.value}d` : `${tr.value}d`,
    kind: tr.value < 0 ? 'disadvantage' : tr.value > 0 ? 'advantage' : 'note',
    note: tr.note || 'Manual EABA trait',
  }));
  return {
    system: 'eaba',
    id: makeStId('eaba'),
    name: `${m.name || 'EABA Operative'} (EABA)`,
    sourceSystem: 'corps',
    sourceCharacterId: 'manual_eaba',
    sourceCharacterName: m.name || 'EABA Operative',
    background: 'EABA Input',
    age: '',
    convertedAt: new Date().toISOString(),
    attributes: { ...m.attrs },
    attributeRows,
    appearanceSpecial: null,
    skills,
    traits,
    equipmentSummary: [],
    combatConversionReminder: 'Manual EABA stats ready for CORPS / SpaceTime / TimeLords conversion.',
    notes: m.notes || '',
  };
}

export function runChainedConversion(
  source: ChainedConversionSource,
  targetSystem: ConversionTargetSystem,
  options: ConversionOptions = {}
): UnifiedConversionResult {
  const hops: ConversionStepHop[] = [];
  const chainPath: string[] = [];
  let eabaPreview: EabaConversionPreview | null = null;
  let corpsCharacter: CorpsCharacter | null = null;
  let spaceTimeCharacter: SpaceTimeCharacter | null = null;
  const specialNotes: string[] = [];

  const targetStMode: 'spacetime_raw' | 'timelords_2e' =
    targetSystem === 'timelords' ? 'timelords_2e' : 'spacetime_raw';

  // Helper to materialize final SpaceTime or TimeLords from a SpaceTimeCharacter
  const finalizeSpaceTime = (st: SpaceTimeCharacter, fromLabel: string) => {
    if (st.skillCostMode !== targetStMode) {
      const { converted, changes } = convertSpaceTimeTimeLordsMode(st, targetStMode);
      spaceTimeCharacter = converted;
      hops.push({
        from: fromLabel,
        to: targetStMode === 'timelords_2e' ? 'TimeLords 2E' : 'SpaceTime (1988)',
        summary: 'Adapted ruleset mode & Martial Arts defaults',
        notes: changes,
      });
    } else {
      spaceTimeCharacter = st;
    }
  };

  if (source.kind === 'spacetime' || source.kind === 'timelords') {
    const srcLabel = source.kind === 'timelords' ? 'TimeLords 2E' : 'SpaceTime (1988)';
    chainPath.push(srcLabel);
    if (targetSystem === 'spacetime' || targetSystem === 'timelords') {
      const { converted, changes } = convertSpaceTimeTimeLordsMode(source.character, targetStMode);
      spaceTimeCharacter = converted;
      const tgtLabel = targetSystem === 'timelords' ? 'TimeLords 2E' : 'SpaceTime (1988)';
      chainPath.push(tgtLabel);
      hops.push({ from: srcLabel, to: tgtLabel, summary: 'SpaceTime ↔ TimeLords adaptation', notes: changes });
    } else if (targetSystem === 'corps') {
      const { character, report } = convertSpaceTimeToCorps(source.character);
      corpsCharacter = character;
      chainPath.push('CORPS');
      hops.push({ from: srcLabel, to: 'CORPS', summary: 'Direct TimeLords/SpaceTime → CORPS', notes: report });
    } else {
      eabaPreview = convertSpaceTimeToEaba(source.character);
      chainPath.push('EABA');
      hops.push({
        from: srcLabel,
        to: 'EABA',
        summary: 'Conversions 1 (p. 1.1) SpaceTime/TimeLords → EABA',
        notes: eabaPreview.specialBadges,
      });
    }
  } else if (source.kind === 'corps') {
    chainPath.push('CORPS');
    if (targetSystem === 'corps') {
      corpsCharacter = { ...source.character };
      chainPath.push('CORPS');
      hops.push({ from: 'CORPS', to: 'CORPS', summary: 'Identity copy', notes: [] });
    } else if (targetSystem === 'eaba') {
      eabaPreview = convertCorpsToEaba(source.character, options.preferredHighKeys);
      chainPath.push('EABA');
      hops.push({
        from: 'CORPS',
        to: 'EABA',
        summary: 'Conversions 1 (p. 1.1) CORPS → EABA with repeated-level tie-breaker',
        notes: eabaPreview.specialBadges,
      });
    } else {
      const { character, report } = convertCorpsToSpaceTime(source.character);
      chainPath.push(targetSystem === 'timelords' ? 'TimeLords 2E' : 'SpaceTime (1988)');
      hops.push({ from: 'CORPS', to: 'SpaceTime / TimeLords', summary: 'CORPS ×2 direct conversion', notes: report });
      finalizeSpaceTime(character, 'SpaceTime (1988)');
    }
  } else if (source.kind === 'eaba_char' || source.kind === 'eaba_manual') {
    const eabaChar =
      source.kind === 'eaba_char' ? source.character : manualEabaToCharacter(source.manual);
    const keepPow =
      source.kind === 'eaba_char' ? source.keepFateAsPow : source.manual.hasSupernaturalFate;
    eabaPreview = { eabaCharacter: eabaChar, specialBadges: [], corpsTieGroups: [] };
    chainPath.push('EABA');
    if (targetSystem === 'eaba') {
      chainPath.push('EABA');
      hops.push({ from: 'EABA', to: 'EABA', summary: 'Normalized EABA sheet', notes: [] });
    } else if (targetSystem === 'corps') {
      const res = convertEabaToCorps(eabaChar, { keepFateAsPow: keepPow });
      corpsCharacter = res.character;
      chainPath.push('CORPS');
      hops.push({ from: 'EABA', to: 'CORPS', summary: 'Conversions 1 Inverse (EABA → CORPS)', notes: res.report });
    } else {
      const res = convertEabaToSpaceTime(eabaChar, targetStMode, { keepFateAsPow: keepPow });
      spaceTimeCharacter = res.character;
      chainPath.push(targetSystem === 'timelords' ? 'TimeLords 2E' : 'SpaceTime (1988)');
      hops.push({
        from: 'EABA',
        to: targetSystem === 'timelords' ? 'TimeLords 2E' : 'SpaceTime (1988)',
        summary: 'Conversions 1 Inverse (EABA → TimeLords/SpaceTime)',
        notes: res.report,
      });
    }
  } else if (source.kind === 'd20') {
    chainPath.push('Pathfinder 1e (PF1 / d20)');
    eabaPreview = convertD20ToEaba(source.manual);
    chainPath.push('EABA');
    hops.push({
      from: 'Pathfinder 1e (PF1 / d20)',
      to: 'EABA',
      summary: 'Conversions 2 (pp. 1.1–1.2) Pathfinder 1e (PF1 / d20) → EABA',
      notes: eabaPreview.specialBadges,
    });
    const attachedGear = source.manual.convertedGear || [];
    if (targetSystem === 'corps' || targetSystem === 'spacetime' || targetSystem === 'timelords') {
      const keepPow = source.manual.hasSpellcasting || eabaPreview.eabaCharacter.attributes.FATE > 3;
      const toCorps = convertEabaToCorps(eabaPreview.eabaCharacter, { keepFateAsPow: keepPow });
      corpsCharacter = toCorps.character;
      if (attachedGear.length > 0) {
        corpsCharacter = {
          ...corpsCharacter,
          equipment: [
            ...attachedGear.map((g) => ({ ...g.corpsItem })),
            ...corpsCharacter.equipment.filter(
              (eq) => !attachedGear.some((g) => g.corpsItem.name === eq.name)
            ),
          ],
        };
      }
      chainPath.push('CORPS');
      hops.push({
        from: 'EABA',
        to: 'CORPS',
        summary: 'Chained Conversions 1 (EABA → CORPS)',
        notes: toCorps.report,
      });
      if (targetSystem === 'spacetime' || targetSystem === 'timelords') {
        const toSt = convertCorpsToSpaceTime(corpsCharacter);
        let stBuilt = toSt.character;
        if (attachedGear.length > 0) {
          const attachedNames = new Set(attachedGear.map((g) => g.corpsItem.name));
          const rng = stBuilt.rangedWeapons.filter((w) => !attachedNames.has(w.name));
          const hth = stBuilt.hthWeapons.filter((w) => !attachedNames.has(w.name));
          const arm = stBuilt.armors.filter((a) => !attachedNames.has(a.name));
          for (const g of attachedGear) {
            if (g.stKind === 'ranged' && g.stRanged) rng.push({ ...g.stRanged });
            else if (g.stKind === 'hth' && g.stHth) hth.push({ ...g.stHth });
            else if (g.stKind === 'armor' && g.stArmor) arm.push({ ...g.stArmor });
          }
          stBuilt = { ...stBuilt, rangedWeapons: rng, hthWeapons: hth, armors: arm };
        }
        chainPath.push(targetSystem === 'timelords' ? 'TimeLords 2E' : 'SpaceTime (1988)');
        hops.push({
          from: 'CORPS',
          to: targetSystem === 'timelords' ? 'TimeLords 2E' : 'SpaceTime (1988)',
          summary: 'Chained CORPS → SpaceTime/TimeLords (×2)',
          notes: toSt.report,
        });
        finalizeSpaceTime(stBuilt, 'SpaceTime (1988)');
      }
    }
  } else if (source.kind === 'gurps3') {
    chainPath.push('GURPS 3e');
    eabaPreview = convertGurps3eToEaba(source.manual);
    chainPath.push('EABA');
    hops.push({
      from: 'GURPS 3e',
      to: 'EABA',
      summary: 'Conversions 3 (pp. 1.1–1.3) GURPS 3e → EABA',
      notes: eabaPreview.specialBadges,
    });
    if (targetSystem === 'corps' || targetSystem === 'spacetime' || targetSystem === 'timelords') {
      const keepPow = source.manual.mageryLevel > 0 || eabaPreview.eabaCharacter.attributes.FATE > 3;
      const toCorps = convertEabaToCorps(eabaPreview.eabaCharacter, { keepFateAsPow: keepPow });
      corpsCharacter = toCorps.character;
      chainPath.push('CORPS');
      hops.push({
        from: 'EABA',
        to: 'CORPS',
        summary: 'Chained Conversions 1 (EABA → CORPS)',
        notes: toCorps.report,
      });
      if (targetSystem === 'spacetime' || targetSystem === 'timelords') {
        const toSt = convertCorpsToSpaceTime(corpsCharacter);
        chainPath.push(targetSystem === 'timelords' ? 'TimeLords 2E' : 'SpaceTime (1988)');
        hops.push({
          from: 'CORPS',
          to: targetSystem === 'timelords' ? 'TimeLords 2E' : 'SpaceTime (1988)',
          summary: 'Chained CORPS → SpaceTime/TimeLords (×2)',
          notes: toSt.report,
        });
        finalizeSpaceTime(toSt.character, 'SpaceTime (1988)');
      }
    }
  } else if (source.kind === 'gurps4') {
    chainPath.push('GURPS 4e');
    const toCorps = convertGurps4eToCorps(source.manual);
    corpsCharacter = toCorps.character;
    chainPath.push('CORPS');
    hops.push({
      from: 'GURPS 4e',
      to: 'CORPS',
      summary: 'Conversions 3 GURPS 4e → CORPS (round(GURPS/2))',
      notes: toCorps.report,
    });
    if (targetSystem === 'eaba') {
      eabaPreview = convertCorpsToEaba(corpsCharacter, options.preferredHighKeys);
      chainPath.push('EABA');
      hops.push({
        from: 'CORPS',
        to: 'EABA',
        summary: 'Chained Conversions 1 (CORPS → EABA)',
        notes: eabaPreview.specialBadges,
      });
    } else if (targetSystem === 'spacetime' || targetSystem === 'timelords') {
      const toSt = convertCorpsToSpaceTime(corpsCharacter);
      chainPath.push(targetSystem === 'timelords' ? 'TimeLords 2E' : 'SpaceTime (1988)');
      hops.push({
        from: 'CORPS',
        to: targetSystem === 'timelords' ? 'TimeLords 2E' : 'SpaceTime (1988)',
        summary: 'Chained CORPS → SpaceTime/TimeLords (×2)',
        notes: toSt.report,
      });
      finalizeSpaceTime(toSt.character, 'SpaceTime (1988)');
    }
  }

  // Build unified presentation rows for ConversionsView
  const attrRows: UnifiedConversionResult['attrRows'] = [];
  const skillRows: UnifiedConversionResult['skillRows'] = [];
  const traitRows: UnifiedConversionResult['traitRows'] = [];

  if (targetSystem === 'eaba' && eabaPreview) {
    for (const r of eabaPreview.eabaCharacter.attributeRows) {
      attrRows.push({
        targetAttr: `${r.eabaKey} (${r.eabaLabel})`,
        sourceFormula: r.sourceRawFormula,
        intermediate: `Table/Avg ${r.averagedValue}`,
        targetValue: `${r.eabaLevel} (${r.diceLabel})`,
        note: r.specialNote,
      });
    }
    for (const sk of eabaPreview.eabaCharacter.skills) {
      skillRows.push({
        name: sk.name,
        sourceVal: `${sk.sourceAttrLabel} ${sk.sourceLevel}`,
        intermediate: `Target ${sk.targetTotalDice}d+ vs ${sk.eabaAttr} (${sk.eabaAttrDice}d)`,
        targetVal: `${sk.skillBonusLabel} → ${sk.finalRollLabel}`,
        note: sk.note,
      });
    }
    for (const tr of eabaPreview.eabaCharacter.traits) {
      traitRows.push({
        name: tr.name,
        sourceVal: String(tr.sourceValue),
        targetVal: tr.eabaModifierLabel,
        note: tr.note,
      });
    }
    specialNotes.push(...eabaPreview.specialBadges);
    if (eabaPreview.eabaCharacter.combatConversionReminder) {
      specialNotes.push(eabaPreview.eabaCharacter.combatConversionReminder);
    }
  } else if (targetSystem === 'corps' && corpsCharacter) {
    const cDerived = calcCharacter(corpsCharacter);
    for (const k of ['STR', 'AGL', 'AWR', 'HLT', 'WIL', 'POW'] as CharAttrKey[]) {
      const eabaMatch = eabaPreview?.eabaCharacter.attributeRows.find(
        (r) => mapEabaAttrToCorps(r.eabaKey) === k
      );
      attrRows.push({
        targetAttr: k,
        sourceFormula: eabaMatch ? eabaMatch.sourceRawFormula : `${k}`,
        intermediate: eabaMatch ? `EABA ${eabaMatch.eabaLevel} (${eabaMatch.diceLabel})` : 'Direct CORPS scale',
        targetValue: String(cDerived.effectiveAttrs[k]),
        note: eabaMatch?.specialNote,
      });
    }
    for (const sk of corpsCharacter.skills) {
      const secCount = (sk.secondary || []).length;
      skillRows.push({
        name: sk.name,
        sourceVal: `${sk.attr}`,
        intermediate: eabaPreview ? 'Via EABA dice' : 'Direct CORPS scale',
        targetVal: `Lv ${sk.level}${secCount > 0 ? ` (+${secCount} spec)` : ''}`,
      });
    }
    for (const ad of corpsCharacter.advDisads) {
      traitRows.push({
        name: ad.name,
        sourceVal: `${ad.ap} AP / ${ad.sp} SP`,
        targetVal: `${ad.ap + ad.sp >= 0 ? '+' : ''}${ad.ap + ad.sp} pts`,
        note: ad.note,
      });
    }
    if (eabaPreview) specialNotes.push(...eabaPreview.specialBadges);
  } else if ((targetSystem === 'spacetime' || targetSystem === 'timelords') && spaceTimeCharacter) {
    const sDerived = calcSpaceTimeCharacter(spaceTimeCharacter);
    for (const k of ['STR', 'DEX', 'INT', 'PER', 'CON', 'STA', 'WIL', 'BRV', 'APP', 'POW'] as STAttrKey[]) {
      const eabaMatch = eabaPreview?.eabaCharacter.attributeRows.find(
        (r) =>
          (k === 'STR' && r.eabaKey === 'STR') ||
          (k === 'DEX' && r.eabaKey === 'AGL') ||
          ((k === 'INT' || k === 'PER') && r.eabaKey === 'AWR') ||
          ((k === 'CON' || k === 'STA') && r.eabaKey === 'HLT') ||
          ((k === 'WIL' || k === 'BRV') && r.eabaKey === 'WIL') ||
          (k === 'POW' && r.eabaKey === 'FATE')
      );
      attrRows.push({
        targetAttr: `${k} (Apt ${sDerived.aptitudes[k]})`,
        sourceFormula: eabaMatch ? eabaMatch.sourceRawFormula : `${k}`,
        intermediate: eabaMatch ? `EABA ${eabaMatch.eabaLevel} (${eabaMatch.diceLabel})` : 'Direct scale',
        targetValue: String(sDerived.effectiveAttrs[k]),
        note: eabaMatch?.specialNote,
      });
    }
    for (const sk of spaceTimeCharacter.skills) {
      skillRows.push({
        name: sk.isSpecific ? `↳ ${sk.name}` : sk.name,
        sourceVal: sk.attr,
        intermediate: sk.isSpecific ? 'Specific Skill' : eabaPreview ? 'Via EABA/CORPS chain' : 'Direct scale',
        targetVal: `Lv ${sk.level}`,
        note: sk.note,
      });
    }
    for (const tr of spaceTimeCharacter.traits) {
      traitRows.push({
        name: tr.name,
        sourceVal: `${tr.value} (${tr.pool})`,
        targetVal: `${tr.value >= 0 ? '+' : ''}${tr.value} ${tr.pool}`,
        note: tr.note,
      });
    }
    specialNotes.push(
      `Derived SpaceTime Stats: ${sDerived.weightKg} kg · ${sDerived.bodyPoints} BP / ${sDerived.bruisePoints} BR · Phys Spd ${sDerived.physicalSpeedEff} · Mental Spd ${sDerived.mentalSpeed}`
    );
    if (eabaPreview) specialNotes.push(...eabaPreview.specialBadges);
  }

  const damageArmorTable =
    source.kind === 'd20'
      ? D20_DAMAGE_ARMOR_TABLE
      : GURPS_EABA_DAMAGE_ARMOR_TABLE;

  const reportLines = [
    `=== System Conversion: ${chainPath.join(' → ')} ===`,
    ...hops.flatMap((h) => [`[${h.from} → ${h.to}] ${h.summary}`, ...h.notes.map((n) => `  • ${n}`)]),
    '',
    'Attributes:',
    ...attrRows.map((r) => `  - ${r.targetAttr}: ${r.sourceFormula} → ${r.intermediate} → ${r.targetValue}${r.note ? ` (${r.note})` : ''}`),
    '',
    'Skills:',
    ...skillRows.map((s) => `  - ${s.name}: ${s.sourceVal} → ${s.intermediate} → ${s.targetVal}${s.note ? ` (${s.note})` : ''}`),
  ];

  return {
    sourceSystem:
      source.kind === 'eaba_char' || source.kind === 'eaba_manual'
        ? 'eaba'
        : source.kind,
    targetSystem,
    chainPath,
    hops,
    eabaPreview,
    corpsCharacter,
    spaceTimeCharacter,
    attrRows,
    skillRows,
    traitRows,
    specialNotes,
    damageArmorTable,
    reportText: reportLines.join('\n'),
  };
}
