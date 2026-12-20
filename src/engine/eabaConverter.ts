import {
  CharAttrKey,
  CorpsCharacter,
  calcCharacter,
} from './characterMath';
import {
  STAttrKey,
  SpaceTimeCharacter,
  calcSpaceTimeCharacter,
  getSkillGovAttrs,
  makeStId,
} from './spacetimeMath';
import { findSkillCatalogEntry, resolveSkillForSystem } from '../data/spacetimeCatalog';

// ── EABA CONVERSION ENGINE (Conversions 1, p. 1.1) ───────────────────────────

export type EabaAttrKey = 'STR' | 'AGL' | 'AWR' | 'HLT' | 'WIL' | 'FATE';

export const EABA_ATTR_KEYS: EabaAttrKey[] = ['STR', 'AGL', 'AWR', 'HLT', 'WIL', 'FATE'];

export const EABA_ATTR_LABELS: Record<EabaAttrKey, string> = {
  STR: 'Strength',
  AGL: 'Agility',
  AWR: 'Awareness',
  HLT: 'Health',
  WIL: 'Will',
  FATE: 'Fate',
};

/** Exact Conversions 1 (p. 1.1) TimeLords -> EABA lookup table (round DOWN to next lowest entry) */
export const TIMELORDS_TO_EABA_TABLE: readonly [number, number][] = [
  [1, -10],
  [2, -8],
  [3, -5],
  [4, -2],
  [5, 0],
  [6, 1],
  [7, 3],
  [8, 4],
  [9, 5],
  [10, 6],
  [11, 7],
  [13, 8],
  [14, 9],
  [16, 10],
  [18, 11],
  [20, 12],
  [22, 13],
  [23, 14],
  [28, 15],
  [32, 16],
  [36, 17],
  [40, 18],
  [45, 19],
  [51, 20],
  [57, 21],
  [63, 22],
] as const;

/** Exact Conversions 1 (p. 1.1) CORPS -> EABA lookup table (levels with 2+ EABA values use tie-breaker rule) */
export const CORPS_TO_EABA_TABLE: readonly { corps: number; values: number[] }[] = [
  { corps: 1, values: [-10, -8, -5] },
  { corps: 2, values: [-2, 0] },
  { corps: 3, values: [1, 3] },
  { corps: 4, values: [4, 5] },
  { corps: 5, values: [6] },
  { corps: 6, values: [7, 8] },
  { corps: 7, values: [9] },
  { corps: 8, values: [10] },
  { corps: 9, values: [11] },
  { corps: 10, values: [12] },
  { corps: 11, values: [13] },
  { corps: 12, values: [14] },
  { corps: 14, values: [15] },
  { corps: 16, values: [16] },
  { corps: 18, values: [17] },
  { corps: 20, values: [18] },
  { corps: 22, values: [19] },
  { corps: 25, values: [20] },
  { corps: 28, values: [21] },
  { corps: 31, values: [22] },
] as const;

export function lookupTimeLordsToEaba(val: number): number {
  const n = Math.floor(Number(val) || 0);
  if (n <= 1) return -10;
  let result = -10;
  for (const [tl, eaba] of TIMELORDS_TO_EABA_TABLE) {
    if (n >= tl) {
      result = eaba;
    } else {
      break;
    }
  }
  if (n > 63) {
    return 22 + Math.floor((n - 63) / 7);
  }
  return result;
}

export function lookupCorpsToEabaOptions(corpsVal: number): {
  matchedCorps: number;
  low: number;
  high: number;
  values: number[];
  isAmbiguous: boolean;
} {
  const n = Math.floor(Number(corpsVal) || 0);
  if (n <= 1) {
    return { matchedCorps: 1, low: -10, high: -5, values: [-10, -8, -5], isAmbiguous: true };
  }
  let matched = CORPS_TO_EABA_TABLE[0];
  for (const entry of CORPS_TO_EABA_TABLE) {
    if (n >= entry.corps) {
      matched = entry;
    } else {
      break;
    }
  }
  if (n > 31) {
    const extra = 22 + Math.floor((n - 31) / 3);
    return { matchedCorps: n, low: extra, high: extra, values: [extra], isAmbiguous: false };
  }
  const low = matched.values[0];
  const high = matched.values[matched.values.length - 1];
  return {
    matchedCorps: matched.corps,
    low,
    high,
    values: matched.values,
    isAmbiguous: matched.values.length > 1,
  };
}

/** Format an EABA dice roll cleanly (handles negative pips without producing "2d+-2") */
export function formatEabaDiceRoll(dice: number, pip: number): string {
  const d = Math.max(0, Math.round(Number(dice) || 0));
  const p = Math.round(Number(pip) || 0);
  return p >= 0 ? `${d}d+${p}` : `${d}d${p}`;
}

/** EABA Attribute Dice & Modifier from EABA level (e.g., 8 -> 2d+2, 12 -> 4d+0, 7 -> 2d+1) */
export function eabaLevelToDice(level: number): { dice: number; pip: number; label: string } {
  const n = Math.round(Number(level) || 0);
  if (n >= 0) {
    const dice = Math.floor(n / 3);
    const pip = n % 3;
    return { dice, pip, label: formatEabaDiceRoll(dice, pip) };
  }
  // Negative EABA attribute levels (sub-human)
  return { dice: 0, pip: n, label: formatEabaDiceRoll(0, n) };
}

/** TimeLords / SpaceTime skill level -> EABA total Skill + Attribute dice (p. 1.1: ceil(level / 3)) */
export function timeLordsSkillToEabaDice(tlLevel: number): number {
  const lvl = Math.max(0, Math.round(Number(tlLevel) || 0));
  if (lvl <= 0) return 0;
  return Math.ceil(lvl / 3);
}

/** CORPS skill level -> EABA total Skill + Attribute dice (p. 1.1 table) */
export function corpsSkillToEabaDice(corpsLevel: number): number {
  const lvl = Math.max(0, Math.round(Number(corpsLevel) || 0));
  if (lvl <= 0) return 0;
  if (lvl === 1) return 1;
  if (lvl <= 3) return 2;
  if (lvl === 4) return 3;
  if (lvl <= 6) return 4;
  if (lvl === 7) return 5;
  if (lvl <= 9) return 6;
  if (lvl === 10) return 7;
  if (lvl <= 12) return 8;
  return 8 + Math.ceil(((lvl - 12) * 2) / 3);
}

const LANGUAGE_SKILL_RE =
  /anglic|english|korean|japanese|mandarin|chinese|russian|spanish|french|german|arabic|uman|latin|greek|italian|portuguese|language|cant|slang|jargon|dialect|lingua|tongue/i;

export function isLanguageSkillName(name: string): boolean {
  return LANGUAGE_SKILL_RE.test(name || '');
}

export function mapSTAttrToEaba(attr: STAttrKey): EabaAttrKey {
  switch (attr) {
    case 'STR':
      return 'STR';
    case 'DEX':
      return 'AGL';
    case 'INT':
    case 'PER':
      return 'AWR';
    case 'CON':
    case 'STA':
      return 'HLT';
    case 'WIL':
    case 'BRV':
    case 'APP':
      return 'WIL';
    case 'POW':
      return 'FATE';
  }
}

export function mapCorpsAttrToEaba(attr: CharAttrKey): EabaAttrKey {
  switch (attr) {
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
    case 'POW':
      return 'FATE';
  }
}

export interface EabaConvertedAttributeRow {
  eabaKey: EabaAttrKey;
  eabaLabel: string;
  sourceLabel: string;
  sourceRawFormula: string;
  averagedValue: number;
  eabaLevel: number;
  diceLabel: string;
  dice: number;
  pip: number;
  specialNote?: string;
  /** For CORPS tie-breaker UI */
  corpsTieGroup?: number;
  corpsOptions?: [number, number];
  isUsingHigherSlot?: boolean;
}

export interface EabaAppearanceSpecial {
  sourceApp: number;
  eabaAppLevel: number;
  status: 'weakness' | 'normal' | 'forte';
  generatedTrait: {
    name: string;
    effect: string;
    kind: 'weakness' | 'forte';
  } | null;
}

export interface EabaConvertedSkill {
  id: string;
  name: string;
  sourceLevel: number;
  sourceAttrLabel: string;
  eabaAttr: EabaAttrKey;
  eabaAttrLevel: number;
  eabaAttrDice: number;
  eabaAttrPip: number;
  targetTotalDice: number;
  rawSkillBonus: number;
  skillBonusLabel: string;
  finalRollLabel: string;
  unskilled: boolean;
  isLanguage: boolean;
  languageExceptionApplied: boolean;
  note?: string;
}

export interface EabaConvertedTrait {
  id: string;
  name: string;
  sourceValue: number;
  sourceSystem: 'spacetime' | 'corps';
  eabaModifierDice: number;
  eabaModifierLabel: string;
  kind: 'advantage' | 'disadvantage' | 'forte' | 'weakness' | 'note';
  note: string;
}

export interface EabaCharacter {
  system: 'eaba';
  id: string;
  name: string;
  sourceSystem: 'spacetime' | 'timelords' | 'corps';
  sourceCharacterId: string;
  sourceCharacterName: string;
  background: string;
  age: string;
  convertedAt: string;
  attributes: Record<EabaAttrKey, number>;
  attributeRows: EabaConvertedAttributeRow[];
  appearanceSpecial: EabaAppearanceSpecial | null;
  skills: EabaConvertedSkill[];
  traits: EabaConvertedTrait[];
  equipmentSummary: { name: string; notes: string; massKg?: number; costCr?: number }[];
  combatConversionReminder: string;
  notes: string;
}

export interface CorpsTieBreakerGroup {
  corpsLevel: number;
  lowVal: number;
  highVal: number;
  attrKeys: EabaAttrKey[];
  highQuota: number;
  lowQuota: number;
}

export interface EabaConversionPreview {
  eabaCharacter: EabaCharacter;
  specialBadges: string[];
  corpsTieGroups: CorpsTieBreakerGroup[];
}

/** Convert a SpaceTime / TimeLords character to EABA using Conversions 1 (p. 1.1) */
export function convertSpaceTimeToEaba(ch: SpaceTimeCharacter): EabaConversionPreview {
  const derived = calcSpaceTimeCharacter(ch);
  const a = derived.effectiveAttrs;

  const avgAwr = Math.ceil((a.INT + a.PER) / 2);
  const avgHlt = Math.ceil((a.CON + a.STA) / 2);
  const avgWil = Math.ceil((a.WIL + a.BRV) / 2);

  const eabaStr = lookupTimeLordsToEaba(a.STR);
  const eabaAgl = lookupTimeLordsToEaba(a.DEX);
  const eabaAwr = lookupTimeLordsToEaba(avgAwr);
  const eabaHlt = lookupTimeLordsToEaba(avgHlt);
  const eabaWil = lookupTimeLordsToEaba(avgWil);
  const rawPowEaba = a.POW > 0 ? lookupTimeLordsToEaba(a.POW) : -10;
  const eabaFate = Math.max(3, rawPowEaba);

  const eabaAppLevel = lookupTimeLordsToEaba(a.APP);
  let appearanceSpecial: EabaAppearanceSpecial = {
    sourceApp: a.APP,
    eabaAppLevel,
    status: 'normal',
    generatedTrait: null,
  };
  if (eabaAppLevel < 6) {
    appearanceSpecial = {
      sourceApp: a.APP,
      eabaAppLevel,
      status: 'weakness',
      generatedTrait: {
        name: `Social Will Weakness (Appearance ${a.APP} → EABA ${eabaAppLevel})`,
        effect: 'Weakness on Will for influencing people in social situations (p. 1.1)',
        kind: 'weakness',
      },
    };
  } else if (eabaAppLevel > 9) {
    appearanceSpecial = {
      sourceApp: a.APP,
      eabaAppLevel,
      status: 'forte',
      generatedTrait: {
        name: `Social Will Forte (Appearance ${a.APP} → EABA ${eabaAppLevel})`,
        effect: 'Forte on Will for influencing people in social situations (p. 1.1)',
        kind: 'forte',
      },
    };
  }

  const attributes: Record<EabaAttrKey, number> = {
    STR: eabaStr,
    AGL: eabaAgl,
    AWR: eabaAwr,
    HLT: eabaHlt,
    WIL: eabaWil,
    FATE: eabaFate,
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
    makeRow('STR', 'STR', `STR ${a.STR}`, a.STR, eabaStr),
    makeRow('AGL', 'DEX', `DEX ${a.DEX}`, a.DEX, eabaAgl),
    makeRow('AWR', '(INT+PER)/2(u)', `⌈(${a.INT}+${a.PER})/2⌉ = ${avgAwr}`, avgAwr, eabaAwr),
    makeRow('HLT', '(CON+STA)/2(u)', `⌈(${a.CON}+${a.STA})/2⌉ = ${avgHlt}`, avgHlt, eabaHlt),
    makeRow('WIL', '(WIL+BRV)/2(u)', `⌈(${a.WIL}+${a.BRV})/2⌉ = ${avgWil}`, avgWil, eabaWil),
    makeRow(
      'FATE',
      'POW (min 3)',
      `POW ${a.POW} → max(3, ${a.POW > 0 ? rawPowEaba : '—'})`,
      a.POW,
      eabaFate,
      rawPowEaba < 3 ? 'Minimum Fate 3 applied (Conversions 1, p. 1.1)' : undefined
    ),
  ];

  // Skills conversion
  const skills: EabaConvertedSkill[] = (ch.skills || [])
    .filter((s) => !s.isSpecific && (Number(s.level) || 0) > 0)
    .map((sk) => {
      const govAttrs = getSkillGovAttrs(sk);
      // Pick the governing EABA attribute with the highest EABA level (matches SpaceTime highest-aptitude philosophy)
      let bestEabaAttr: EabaAttrKey = mapSTAttrToEaba(govAttrs[0]);
      for (const ga of govAttrs) {
        const mapped = mapSTAttrToEaba(ga);
        if (attributes[mapped] > attributes[bestEabaAttr]) {
          bestEabaAttr = mapped;
        }
      }
      const isLang = Boolean(sk.isFreeNative || isLanguageSkillName(sk.name));
      if (isLang) {
        bestEabaAttr = 'AWR';
      }
      const attrVal = attributes[bestEabaAttr];
      const attrDiceInfo = eabaLevelToDice(attrVal);
      const attrDice = Math.max(0, attrDiceInfo.dice);
      const targetTotalDice = timeLordsSkillToEabaDice(sk.level);
      const rawSkillBonus = targetTotalDice - attrDice;

      let unskilled = false;
      let languageExceptionApplied = false;
      let skillBonusLabel = '';
      let finalRollLabel = '';
      let note = '';

      if (rawSkillBonus >= 0) {
        skillBonusLabel = `+${rawSkillBonus}d`;
        finalRollLabel = formatEabaDiceRoll(targetTotalDice, attrDiceInfo.pip);
      } else if (isLang && rawSkillBonus === -1) {
        languageExceptionApplied = true;
        skillBonusLabel = '+0d';
        finalRollLabel = formatEabaDiceRoll(attrDice, attrDiceInfo.pip);
        note = 'Language exception: within 1d of Awareness → +0d (p. 1.1)';
      } else {
        unskilled = true;
        skillBonusLabel = 'Unskilled (-1d)';
        const defDice = Math.max(0, attrDice - 1);
        finalRollLabel = formatEabaDiceRoll(defDice, attrDiceInfo.pip);
        note = `Target ${targetTotalDice}d+ is below ${EABA_ATTR_LABELS[bestEabaAttr]} (${attrDiceInfo.label}) → Unskilled default -1d`;
      }

      const cleanName = sk.name.replace(/\([^)]*\)/g, '').trim() || sk.name;
      return {
        id: makeStId('esk'),
        name: cleanName,
        sourceLevel: sk.level,
        sourceAttrLabel: govAttrs.join('/'),
        eabaAttr: bestEabaAttr,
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

  // Traits conversion (2:1) + Appearance Forte/Weakness
  const traits: EabaConvertedTrait[] = [];
  if (appearanceSpecial.generatedTrait) {
    traits.push({
      id: makeStId('etr'),
      name: appearanceSpecial.generatedTrait.name,
      sourceValue: a.APP,
      sourceSystem: 'spacetime',
      eabaModifierDice: appearanceSpecial.status === 'forte' ? 1 : -1,
      eabaModifierLabel: appearanceSpecial.status === 'forte' ? 'Forte (Social Will)' : 'Weakness (Social Will)',
      kind: appearanceSpecial.generatedTrait.kind,
      note: appearanceSpecial.generatedTrait.effect,
    });
  }
  for (const tr of ch.traits || []) {
    const v = Math.round(Number(tr.value) || 0);
    const modDice = Math.trunc(v / 2);
    const absDice = Math.abs(modDice);
    const sign = v < 0 ? '-' : v > 0 ? '+' : '';
    const modLabel =
      v === 0
        ? '0d'
        : absDice === 0
          ? `${sign}0d (minor, from ${v > 0 ? `+${v}` : v})`
          : `${sign}${absDice}d${Math.abs(v) % 2 === 1 ? ` (from ${v > 0 ? `+${v}` : v})` : ''}`;
    traits.push({
      id: makeStId('etr'),
      name: tr.name,
      sourceValue: v,
      sourceSystem: 'spacetime',
      eabaModifierDice: modDice,
      eabaModifierLabel: modLabel,
      kind: v < 0 ? 'disadvantage' : v > 0 ? 'advantage' : 'note',
      note: `2:1 TimeLords/SpaceTime trait conversion (p. 1.1)${tr.note ? ` · ${tr.note}` : ''}`,
    });
  }

  const equipmentSummary = [
    ...(ch.rangedWeapons || []).map((w) => ({
      name: w.name,
      notes: `Ranged DV ${w.dv}${w.dmgClass} · Convert via 3G3 → EABA conversion notes`,
      massKg: w.massKg,
      costCr: w.costCr,
    })),
    ...(ch.hthWeapons || []).map((w) => ({
      name: w.name,
      notes: `HTH DV ${w.dv}${w.dmgClass} · Convert via 3G3 → EABA conversion notes`,
      massKg: w.massKg,
      costCr: w.costCr,
    })),
    ...(ch.armors || []).map((ar) => ({
      name: ar.name,
      notes: `Armor AV ${ar.avTotal}/${ar.avBlunt} (${ar.locations}) · Convert via 3G3 → EABA`,
      massKg: ar.massKg,
      costCr: ar.costCr,
    })),
    ...(ch.equipment || []).map((g) => ({
      name: g.name,
      notes: g.notes || `TL${g.tl} Gear`,
      massKg: g.massKg,
      costCr: g.costCr,
    })),
  ];

  const specialBadges: string[] = [];
  if (rawPowEaba < 3) {
    specialBadges.push('Fate Floor: Minimum Fate 3 applied (Conversions 1, p. 1.1)');
  }
  if (appearanceSpecial.status === 'weakness') {
    specialBadges.push(`Appearance ${a.APP} → EABA ${eabaAppLevel} (<6): Social Will Weakness`);
  } else if (appearanceSpecial.status === 'forte') {
    specialBadges.push(`Appearance ${a.APP} → EABA ${eabaAppLevel} (>9): Social Will Forte`);
  } else {
    specialBadges.push(`Appearance ${a.APP} → EABA ${eabaAppLevel} (6–9): Normal (no Will trait)`);
  }
  const langExceptions = skills.filter((s) => s.languageExceptionApplied).length;
  if (langExceptions > 0) {
    specialBadges.push(`${langExceptions} language skill${langExceptions > 1 ? 's' : ''} promoted to +0d (within 1d of Awareness)`);
  }

  const eabaCharacter: EabaCharacter = {
    system: 'eaba',
    id: makeStId('eaba'),
    name: `${ch.name} (EABA)`,
    sourceSystem: ch.skillCostMode === 'timelords_2e' ? 'timelords' : 'spacetime',
    sourceCharacterId: ch.id,
    sourceCharacterName: ch.name,
    background: ch.background || '',
    age: ch.age || '',
    convertedAt: new Date().toISOString(),
    attributes,
    attributeRows,
    appearanceSpecial,
    skills,
    traits,
    equipmentSummary,
    combatConversionReminder:
      'Combat & Weapons (Conversions 1, p. 1.1): All weapons, armor, and combat damages convert to EABA equivalents using the official 3G3-to-EABA conversion notes (www.btrc.net).',
    notes: ch.notes || '',
  };

  return {
    eabaCharacter,
    specialBadges,
    corpsTieGroups: [],
  };
}

/**
 * Convert a CORPS character to EABA using Conversions 1 (p. 1.1) including the repeated-level tie-breaker rule:
 * When k attributes share an ambiguous CORPS level (e.g. 2, 3, 4, 6, or 1), floor(k/2) use the higher EABA value
 * and ceil(k/2) use the lower EABA value. `preferredHighKeys` lets the user choose which attributes take the higher slots.
 */
export function convertCorpsToEaba(
  ch: CorpsCharacter,
  preferredHighKeys?: EabaAttrKey[]
): EabaConversionPreview {
  const derived = calcCharacter(ch);
  const eff = derived.effectiveAttrs;

  // Gather the 6 CORPS attributes mapped to EABA
  const sourceEntries: { corpsKey: CharAttrKey; eabaKey: EabaAttrKey; corpsVal: number }[] = [
    { corpsKey: 'STR', eabaKey: 'STR', corpsVal: eff.STR },
    { corpsKey: 'AGL', eabaKey: 'AGL', corpsVal: eff.AGL },
    { corpsKey: 'AWR', eabaKey: 'AWR', corpsVal: eff.AWR },
    { corpsKey: 'HLT', eabaKey: 'HLT', corpsVal: eff.HLT },
    { corpsKey: 'WIL', eabaKey: 'WIL', corpsVal: eff.WIL },
    { corpsKey: 'POW', eabaKey: 'FATE', corpsVal: eff.POW },
  ];

  // Group attributes that share an ambiguous CORPS level (matchedCorps with 2+ EABA values).
  // Mundane CORPS characters have POW = 0, which floors directly to Fate 3 (not a CORPS level-1 tie).
  const byMatchedCorps = new Map<number, { eabaKey: EabaAttrKey; low: number; high: number }[]>();
  for (const item of sourceEntries) {
    if (item.eabaKey === 'FATE' && item.corpsVal <= 0) continue;
    const opt = lookupCorpsToEabaOptions(item.corpsVal);
    if (opt.isAmbiguous) {
      const list = byMatchedCorps.get(opt.matchedCorps) || [];
      list.push({ eabaKey: item.eabaKey, low: opt.low, high: opt.high });
      byMatchedCorps.set(opt.matchedCorps, list);
    }
  }

  const corpsTieGroups: CorpsTieBreakerGroup[] = [];
  const chosenHighSet = new Set<EabaAttrKey>();

  byMatchedCorps.forEach((items, corpsLevel) => {
    const k = items.length;
    const highQuota = Math.floor(k / 2);
    const lowQuota = Math.ceil(k / 2);
    const attrKeys = items.map((i) => i.eabaKey);
    corpsTieGroups.push({
      corpsLevel,
      lowVal: items[0].low,
      highVal: items[0].high,
      attrKeys,
      highQuota,
      lowQuota,
    });

    if (highQuota > 0) {
      // Honor user preferredHighKeys within this group first, then fill deterministically
      const preferredInGroup = (preferredHighKeys || []).filter((pk) => attrKeys.includes(pk));
      let assigned = 0;
      for (const pk of preferredInGroup) {
        if (assigned >= highQuota) break;
        chosenHighSet.add(pk);
        assigned++;
      }
      for (const ak of attrKeys) {
        if (assigned >= highQuota) break;
        if (!chosenHighSet.has(ak)) {
          chosenHighSet.add(ak);
          assigned++;
        }
      }
    }
  });

  const attributes: Record<EabaAttrKey, number> = {
    STR: 6,
    AGL: 6,
    AWR: 6,
    HLT: 6,
    WIL: 6,
    FATE: 3,
  };
  const attributeRows: EabaConvertedAttributeRow[] = [];

  for (const item of sourceEntries) {
    const isMundanePowZero = item.eabaKey === 'FATE' && item.corpsVal <= 0;
    const opt = lookupCorpsToEabaOptions(item.corpsVal);
    const isAmbig = !isMundanePowZero && opt.isAmbiguous;
    const useHigh = isAmbig && chosenHighSet.has(item.eabaKey);
    const rawConverted = isMundanePowZero ? 0 : useHigh ? opt.high : opt.low;
    const finalLevel = item.eabaKey === 'FATE' ? Math.max(3, rawConverted) : rawConverted;
    attributes[item.eabaKey] = finalLevel;
    const d = eabaLevelToDice(finalLevel);

    let specialNote: string | undefined;
    if (item.eabaKey === 'FATE' && rawConverted < 3) {
      specialNote = 'Minimum Fate 3 applied (Conversions 1, p. 1.1)';
    } else if (isAmbig) {
      specialNote = useHigh
        ? `Tie-breaker: higher EABA slot (${opt.high}) of [${opt.low}/${opt.high}]`
        : `Tie-breaker: lower EABA slot (${opt.low}) of [${opt.low}/${opt.high}]`;
    }

    attributeRows.push({
      eabaKey: item.eabaKey,
      eabaLabel: EABA_ATTR_LABELS[item.eabaKey],
      sourceLabel: item.corpsKey,
      sourceRawFormula: `CORPS ${item.corpsKey} ${item.corpsVal}`,
      averagedValue: item.corpsVal,
      eabaLevel: finalLevel,
      diceLabel: d.label,
      dice: d.dice,
      pip: d.pip,
      specialNote,
      corpsTieGroup: isAmbig ? opt.matchedCorps : undefined,
      corpsOptions: isAmbig ? [opt.low, opt.high] : undefined,
      isUsingHigherSlot: useHigh,
    });
  }

  // Skills conversion from CORPS computed primary skills (respecting Power Aptitude boosts/reductions)
  const skills: EabaConvertedSkill[] = (derived.skillsComputed || [])
    .filter((sk) => sk.effectiveLevel > 0)
    .map((sk) => {
      const isLang = isLanguageSkillName(sk.name);
      const eabaAttr: EabaAttrKey = isLang ? 'AWR' : mapCorpsAttrToEaba(sk.attr);
      const attrVal = attributes[eabaAttr];
      const attrDiceInfo = eabaLevelToDice(attrVal);
      const attrDice = Math.max(0, attrDiceInfo.dice);
      const targetTotalDice = corpsSkillToEabaDice(sk.effectiveLevel);
      const rawSkillBonus = targetTotalDice - attrDice;

      let unskilled = false;
      let languageExceptionApplied = false;
      let skillBonusLabel = '';
      let finalRollLabel = '';
      let note = '';

      if (rawSkillBonus >= 0) {
        skillBonusLabel = `+${rawSkillBonus}d`;
        finalRollLabel = formatEabaDiceRoll(targetTotalDice, attrDiceInfo.pip);
      } else if (isLang && rawSkillBonus === -1) {
        languageExceptionApplied = true;
        skillBonusLabel = '+0d';
        finalRollLabel = formatEabaDiceRoll(attrDice, attrDiceInfo.pip);
        note = 'Language exception: within 1d of Awareness → +0d (p. 1.1)';
      } else {
        unskilled = true;
        skillBonusLabel = 'Unskilled (-1d)';
        finalRollLabel = formatEabaDiceRoll(Math.max(0, attrDice - 1), attrDiceInfo.pip);
        note = `Target ${targetTotalDice}d+ is below ${EABA_ATTR_LABELS[eabaAttr]} (${attrDiceInfo.label}) → Unskilled default -1d`;
      }

      return {
        id: makeStId('esk'),
        name: sk.name,
        sourceLevel: sk.effectiveLevel,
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

  // CORPS Advantages & Disadvantages (Conversions 1 p. 1.1: level-based traits convert 2:1, NOT raw AP/SP points)
  const traits: EabaConvertedTrait[] = (ch.advDisads || []).map((t) => {
    const pts = Math.round((Number(t.ap) || 0) + (Number(t.sp) || 0));
    const isDisad = pts < 0;
    const absPts = Math.abs(pts);
    // Extract explicit level from trait name (e.g., "Toughness-3", "Phobia 2"), else estimate 5 pts/level
    const explicitLvlMatch = (t.name || '').match(/(?:[-–—\s]|lvl\.?\s*|level\s*)(\d+)(?:\s*\)|\s*$)/i);
    const parsedAbsLvl = explicitLvlMatch ? Math.max(1, parseInt(explicitLvlMatch[1], 10)) : 0;
    const estAbsLvl = parsedAbsLvl > 0 ? parsedAbsLvl : absPts > 0 ? Math.max(1, Math.round(absPts / 5)) : 0;
    const signedLvl = pts === 0 ? 0 : isDisad ? -estAbsLvl : estAbsLvl;
    const modDice = Math.trunc(signedLvl / 2);
    const absDice = Math.abs(modDice);
    const sign = signedLvl < 0 ? '-' : signedLvl > 0 ? '+' : '';
    const modLabel =
      signedLvl === 0
        ? '0d (narrative)'
        : absDice === 0
          ? `${sign}0d (minor, Lvl ${estAbsLvl})`
          : `${sign}${absDice}d${estAbsLvl % 2 === 1 ? ` (from Lvl ${estAbsLvl})` : ''}`;
    const kind: EabaConvertedTrait['kind'] = isDisad ? 'disadvantage' : pts > 0 ? 'advantage' : 'note';
    const costParts: string[] = [];
    if (t.ap) costParts.push(`${t.ap > 0 ? '+' : ''}${t.ap} AP`);
    if (t.sp) costParts.push(`${t.sp > 0 ? '+' : ''}${t.sp} SP`);
    const costLabel = costParts.length > 0 ? costParts.join(', ') : '0 pts';
    const lvlSourceNote = parsedAbsLvl > 0 ? `Lvl ${estAbsLvl}` : `est. Lvl ${estAbsLvl} from ${costLabel}`;
    return {
      id: makeStId('etr'),
      name: t.name,
      sourceValue: signedLvl,
      sourceSystem: 'corps' as const,
      eabaModifierDice: modDice,
      eabaModifierLabel: modLabel,
      kind,
      note: `2:1 level-based CORPS ${isDisad ? 'Disadvantage' : 'Advantage'} (${lvlSourceNote})${t.note ? ` · ${t.note}` : ''}`,
    };
  });

  const equipmentSummary = (ch.equipment || []).map((eq) => ({
    name: eq.name,
    notes: `${eq.summaryText || 'Gear'} · Convert via 3G3 → EABA conversion notes`,
    massKg: eq.massKg,
    costCr: eq.costCr,
  }));

  const specialBadges: string[] = [];
  if (lookupCorpsToEabaOptions(eff.POW).low < 3) {
    specialBadges.push('Fate Floor: Minimum Fate 3 applied (Conversions 1, p. 1.1)');
  }
  const activeTieGroups = corpsTieGroups.filter((g) => g.attrKeys.length >= 2);
  if (activeTieGroups.length > 0) {
    specialBadges.push(
      `CORPS Tie-Breaker active on ${activeTieGroups.map((g) => `Lvl ${g.corpsLevel} (${g.highQuota} high / ${g.lowQuota} low)`).join(', ')}`
    );
  } else if (corpsTieGroups.length > 0) {
    specialBadges.push('Single ambiguous CORPS attributes default to lower EABA value (p. 1.1)');
  }

  const eabaCharacter: EabaCharacter = {
    system: 'eaba',
    id: makeStId('eaba'),
    name: `${ch.name} (EABA)`,
    sourceSystem: 'corps',
    sourceCharacterId: ch.id,
    sourceCharacterName: ch.name,
    background: ch.occupation || '',
    age: String(ch.age || ''),
    convertedAt: new Date().toISOString(),
    attributes,
    attributeRows,
    appearanceSpecial: null,
    skills,
    traits,
    equipmentSummary,
    combatConversionReminder:
      'Combat & Weapons (Conversions 1, p. 1.1): All weapons, armor, and combat damages convert to EABA equivalents using the official 3G3-to-EABA conversion notes (www.btrc.net).',
    notes: ch.notes || '',
  };

  return {
    eabaCharacter,
    specialBadges,
    corpsTieGroups,
  };
}

/** Convert between SpaceTime (1988) and TimeLords 2E conventions across all catalog skills & skillCostMode */
export function convertSpaceTimeTimeLordsMode(
  ch: SpaceTimeCharacter,
  targetMode: 'spacetime_raw' | 'timelords_2e'
): { converted: SpaceTimeCharacter; changes: string[] } {
  const changes: string[] = [];
  const targetSystem: 'spacetime' | 'timelords' =
    targetMode === 'timelords_2e' ? 'timelords' : 'spacetime';
  if (ch.skillCostMode !== targetMode) {
    changes.push(
      `Skill ruleset switched: ${ch.skillCostMode} → ${targetMode}`
    );
  }
  const nextSkills = (ch.skills || []).map((sk) => {
    if (sk.isSpecific) return sk;
    const cat = findSkillCatalogEntry(sk.name, sk.abbr);
    if (!cat) return sk;

    const res = resolveSkillForSystem(cat, targetSystem);
    const nextAttr: STAttrKey = res.attrs[0] || sk.attr || 'INT';
    const nextAttrs: STAttrKey[] | undefined = cat.noGovAttr
      ? []
      : res.attrs.length > 1
        ? res.attrs
        : undefined;
    const prevAttrs = getSkillGovAttrs(sk).join('/');
    const nextAttrsStr = cat.noGovAttr ? 'No Attr' : res.attrs.join('/');
    const nextName = sk.isFreeNative ? sk.name : res.formattedName;

    const changed =
      prevAttrs !== nextAttrsStr ||
      sk.skillDiff !== res.diff ||
      (sk.abbr || '') !== (res.abbr || '') ||
      Boolean(sk.noAptitude) !== Boolean(cat.noAptitude) ||
      Boolean(sk.noGovAttr) !== Boolean(cat.noGovAttr) ||
      (sk.isCatalog && sk.name !== nextName);

    if (changed) {
      const sign = res.diff >= 0 ? `+${res.diff}` : `${res.diff}`;
      changes.push(
        `${cat.name}${res.abbr ? ` [${res.abbr}]` : ''} → ${
          targetSystem === 'timelords' ? 'TL 2E' : 'ST 1988'
        }: (${nextAttrsStr})(${cat.noGovAttr ? '—' : sign})`
      );
      return {
        ...sk,
        name: nextName,
        abbr: res.abbr || undefined,
        attr: nextAttr,
        attrs: nextAttrs,
        skillDiff: res.diff,
        noAptitude: Boolean(cat.noAptitude),
        noGovAttr: Boolean(cat.noGovAttr),
        customApt: undefined,
      };
    }
    return sk;
  });

  if (changes.length === 0) {
    changes.push(`Character already uses ${targetMode === 'timelords_2e' ? 'TimeLords 2E' : 'SpaceTime (1988)'} settings.`);
  }

  return {
    converted: {
      ...ch,
      skillCostMode: targetMode,
      skills: nextSkills,
    },
    changes,
  };
}
