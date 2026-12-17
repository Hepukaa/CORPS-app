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
  isLanguageSkillName,
} from './eabaConverter';
import {
  STAttrKey,
  STSkill,
  STTrait,
  SpaceTimeCharacter,
  calcSpaceTimeCharacter,
  convertCorpsToSpaceTime,
  convertSpaceTimeToCorps,
  createBlankSpaceTimeCharacter,
  makeStId,
} from './spacetimeMath';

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
  willFormula: 'avg' | 'strong_weak';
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
    babAttr: 'STR',
    weaponAttackName: 'Melee Weapon Attack (BAB + Focus)',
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
  const fateVal = Math.max(3, Math.round(input.level || 1) + 4 + Math.round(input.fateFeatBonus || 0));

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
      'Level + 4',
      `Lvl ${input.level} + 4${input.fateFeatBonus ? ` + ${input.fateFeatBonus} feats` : ''} = ${fateVal}`,
      fateVal,
      attributes.FATE,
      'Double Fate dice on class-associated feats, keep best 3 (Conversions 2, p. 1.1)'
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
      finalRollLabel = `${targetTotalDice}d+${attrDiceInfo.pip}`;
    } else if (isLanguage && rawSkillBonus === -1) {
      languageExceptionApplied = true;
      skillBonusLabel = '+0d';
      finalRollLabel = `${attrDice}d+${attrDiceInfo.pip}`;
      note = note ? `${note} · Language within 1d of Awareness → +0d` : 'Language within 1d of Awareness → +0d';
    } else {
      unskilled = true;
      skillBonusLabel = 'Unskilled (-1d)';
      finalRollLabel = `${Math.max(0, attrDice - 1)}d+${attrDiceInfo.pip}`;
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
    const modDice = tr.value === 0 ? 0 : Math.trunc(tr.value / 3);
    const label =
      tr.value >= 2 && modDice === 0
        ? 'Forte (+1d minor)'
        : tr.value <= -2 && modDice === 0
          ? 'Weakness (-1d minor)'
          : modDice > 0
            ? `+${modDice}d`
            : `${modDice}d`;
    traits.push({
      id: tr.id || makeStId('etr'),
      name: tr.name,
      sourceValue: tr.value,
      sourceSystem: 'corps',
      eabaModifierDice: modDice !== 0 ? modDice : tr.value >= 2 ? 1 : tr.value <= -2 ? -1 : 0,
      eabaModifierLabel: label,
      kind: tr.value < 0 ? 'weakness' : tr.value > 0 ? 'forte' : 'note',
      note: `3:1 level/dice trait (zero-based score +4 = ${tr.value + 4})${tr.note ? ` · ${tr.note}` : ''}`,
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
    const eabaDmg = Math.ceil(b / 2);
    equipmentSummary.push({
      name: `Magic Weapon (+${b})`,
      notes: `+${eabaDmg}d/+${eabaDmg} EABA damage (ceil(${b}/2)) & +${b} Hits bonus`,
    });
  }

  const specialBadges: string[] = [
    'Pathfinder 1e (PF1 / d20) · Raw Ability Scores & Skill Ranks (Conversions 2, pp. 1.1–1.2)',
    `Fate = Level ${input.level} + 4 = ${fateVal} (double Fate dice on class-associated feats, keep best 3)`,
    `BAB (${input.bab}) + Weapon Feat (${input.weaponFeatBonus}) = ${babTotal} ranks → ${d20RanksToEabaDice(babTotal)}d+ total (${babAttr})`,
  ];
  if (input.isCreature) {
    specialBadges.push('Creature Rule Active: STR & CON multiplied by 4/3 (round up)');
  }
  if (input.hasSpellcasting) {
    specialBadges.push(
      `Powers / Magic: Pool = 4×Fate/day (${fateVal * 4}, −10 mod); Max Power = Fate (${fateVal}) − 10; Pushing = half-lethal (−20)`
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
      'Conversions 2 Magic Gear & Powers: +N Magic Armor grants +N Armor & Hits; +N Weapon grants ceil(N/2) EABA dmg; Powers cost 4×Fate/day (-10), max = Fate (-10), Pushing half-lethal (-20).',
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

  const wilSource =
    input.willFormula === 'strong_weak'
      ? Math.max(1, iq + (Number(input.strongWeakWillMod) || 0))
      : Math.ceil((iq + ht) / 2);

  const baseFatigueSource = Math.ceil((st + dx) / 2) + (Number(input.magicalFatigueBonus) || 0);
  const baseFateFromTable = lookupGurps3ToEaba(baseFatigueSource);
  const mageryMinFate =
    input.mageryLevel === 3 ? 11 : input.mageryLevel === 2 ? 8 : input.mageryLevel === 1 ? 5 : 3;
  const finalFate = Math.max(3, mageryMinFate, baseFateFromTable);

  const trade = input.tradeAdvPlus4Attr || { STR: 0, AGL: 0, AWR: 0, HLT: 0, WIL: 0 };
  const eabaStr = lookupGurps3ToEaba(st) + (trade.STR || 0);
  const eabaAgl = lookupGurps3ToEaba(dx) + (trade.AGL || 0);
  const eabaAwr = lookupGurps3ToEaba(iq) + (trade.AWR || 0);
  const eabaHlt = lookupGurps3ToEaba(ht) + (trade.HLT || 0);
  const eabaWil = lookupGurps3ToEaba(wilSource) + (trade.WIL || 0);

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
      input.willFormula === 'strong_weak' ? 'IQ + Strong/Weak Will' : 'ceil((IQ+HT)/2)',
      input.willFormula === 'strong_weak'
        ? `IQ ${iq} ${input.strongWeakWillMod >= 0 ? `+${input.strongWeakWillMod}` : input.strongWeakWillMod} = ${wilSource}`
        : `⌈(${iq}+${ht})/2⌉ = ${wilSource}`,
      wilSource,
      eabaWil
    ),
    makeRow(
      'FATE',
      'ceil((ST+DX)/2) + Magery',
      `⌈(${st}+${dx})/2⌉${input.magicalFatigueBonus ? `+${input.magicalFatigueBonus}` : ''} → ${baseFateFromTable}${input.mageryLevel > 0 ? ` (Magery ${input.mageryLevel} min ${mageryMinFate})` : ''}`,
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
      finalRollLabel = `${targetTotalDice}d+${attrDiceInfo.pip}`;
    } else if (isLang && rawSkillBonus === -1) {
      languageExceptionApplied = true;
      skillBonusLabel = '+0d';
      finalRollLabel = `${attrDice}d+${attrDiceInfo.pip}`;
      note = 'Language exception: within 1d of Awareness → +0d';
    } else {
      unskilled = true;
      skillBonusLabel = 'Unskilled (-1d)';
      finalRollLabel = `${Math.max(0, attrDice - 1)}d+${attrDiceInfo.pip}`;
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
      'GURPS ↔ EABA Combat Scale (Conversions 3): 1d GURPS dmg ≈ 1d EABA (2d GURPS ≈ 2d+1 EABA, 6d ≈ 4d EABA); GURPS PD/DR scales directly into EABA Armor dice/rating.',
    notes: input.notes || '',
  };

  return { eabaCharacter, specialBadges, corpsTieGroups: [] };
}

export const GURPS_EABA_DAMAGE_ARMOR_TABLE = [
  { sourceSystem: 'GURPS / Conversions 3', sourceMetric: '1d-2 cr / imp (light)', eabaMetric: '1d-1', corpsMetric: '1–2 DV', spacetimeMetric: '2–3 DV' },
  { sourceSystem: 'GURPS / Conversions 3', sourceMetric: '1d dmg (pistol / sword)', eabaMetric: '1d+1', corpsMetric: '3 DV', spacetimeMetric: '4–5 DV' },
  { sourceSystem: 'GURPS / Conversions 3', sourceMetric: '2d dmg (heavy pistol / bow)', eabaMetric: '2d+1', corpsMetric: '5 DV', spacetimeMetric: '8–10 DV' },
  { sourceSystem: 'GURPS / Conversions 3', sourceMetric: '3d dmg (carbine / rifle)', eabaMetric: '3d+0', corpsMetric: '7 DV', spacetimeMetric: '12–14 DV' },
  { sourceSystem: 'GURPS / Conversions 3', sourceMetric: '5d dmg (battle rifle)', eabaMetric: '3d+2', corpsMetric: '9 DV', spacetimeMetric: '18–20 DV' },
  { sourceSystem: 'GURPS / Conversions 3', sourceMetric: 'DR 2–4 (Leather / Kevlar vest)', eabaMetric: 'Armor 1d–1d+2', corpsMetric: 'AV 3–5', spacetimeMetric: 'AV 5–8' },
  { sourceSystem: 'GURPS / Conversions 3', sourceMetric: 'DR 12–18 (Tac Vest / Plate)', eabaMetric: 'Armor 2d+2–3d', corpsMetric: 'AV 8–11', spacetimeMetric: 'AV 14–18' },
];

export const D20_DAMAGE_ARMOR_TABLE = [
  { sourceSystem: 'PF1 / d20 (Conversions 2)', sourceMetric: '1d4–1d6 weapon', eabaMetric: '1d+0 to 1d+1', corpsMetric: '3 DV', spacetimeMetric: '4–6 DV' },
  { sourceSystem: 'PF1 / d20 (Conversions 2)', sourceMetric: '1d8–2d6 weapon', eabaMetric: '2d+0 to 2d+2', corpsMetric: '5–6 DV', spacetimeMetric: '9–12 DV' },
  { sourceSystem: 'PF1 / d20 (Conversions 2)', sourceMetric: 'Magic Weapon +N', eabaMetric: '+ceil(N/2) dmg & +N Hits', corpsMetric: '+ceil(N/2) DV', spacetimeMetric: '+N DV' },
  { sourceSystem: 'PF1 / d20 (Conversions 2)', sourceMetric: 'Magic Armor +N', eabaMetric: '+N Armor & +N Hits', corpsMetric: '+N AV', spacetimeMetric: '+N×2 AV' },
];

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
    const attrDice = Math.max(0, Math.floor(attrVal / 3));
    const attrPip = attrVal >= 0 ? attrVal % 3 : 0;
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
      finalRollLabel: `${totalDice}d+${attrPip}`,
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
    if (targetSystem === 'corps' || targetSystem === 'spacetime' || targetSystem === 'timelords') {
      const keepPow = source.manual.hasSpellcasting || eabaPreview.eabaCharacter.attributes.FATE > 3;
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
