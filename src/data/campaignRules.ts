// CORPS v1.0 Cultural Limitations on Skills (pp. 13–15) & Duty Packages (p. 20)

import type {
  CharAttrKey as AttrKey,
  CharAdvDisad,
  CharDerived as DerivedCharacter,
  CorpsCharacter,
} from '../engine/characterMath';

export type CulturalLegalRestriction =
  | 'totally_banned'
  | 'heavily_restricted'
  | 'somewhat_restricted'
  | 'slightly_restricted'
  | 'not_restricted'
  | 'custom';

export type CulturalSocialRestriction = 'frowned_upon' | 'neutral' | 'approved';

export type CulturalRiskRestriction = 'severe_risk' | 'personal_risk' | 'none';

export type CulturalExemptionKind = 'attribute' | 'skill' | 'trait' | 'custom';

export type CulturalTraitKind = 'contact' | 'enemy' | 'psych_lim' | 'duty';

export interface CulturalExemptionItem {
  id: string;
  kind: CulturalExemptionKind;
  /** Used when kind === 'attribute' */
  attr?: AttrKey;
  /** Minimum Attribute level (5+) or Skill level (3+) */
  minLevel?: number;
  /** Used when kind === 'skill' */
  skillName?: string;
  /** Used when kind === 'trait' */
  traitKind?: CulturalTraitKind;
  /** Optional specific label/keyword for trait or custom item (e.g. "Military", "Police") */
  label?: string;
  /** Minimum levels for Contact/Enemy/Psych Lim/Duty (1 pt per level) */
  traitLevels?: number;
  /** Explicit point value for kind === 'custom' */
  customPoints?: number;
}

export interface CulturalOptionPackage {
  id: string;
  name: string;
  items: CulturalExemptionItem[];
}

export interface CulturalSkillLimitRule {
  id: string;
  /** Target skill name (Primary skill name, or specific Secondary/Tertiary name if scope === 'subskill') */
  skillName: string;
  /** 'primary' applies to the Primary skill and all its Secondary/Tertiary sub-skills (except excludedSubSkills); 'subskill' targets a specific 2°/3° skill */
  scope: 'primary' | 'subskill';
  /** Optional parent Primary skill name when scope === 'subskill' (helps disambiguate) */
  parentSkillName?: string;
  legalRestriction: CulturalLegalRestriction;
  /** Used when legalRestriction === 'custom' (0–10, e.g. p. 15 country table values like 5, 3, 2, 7) */
  customBaseLimit?: number;
  socialRestriction: CulturalSocialRestriction;
  riskRestriction: CulturalRiskRestriction;
  /** Secondary/Tertiary sub-skills exempt from this cultural limit (each negates 1 required exemption per CORPS p. 14) */
  excludedSubSkills: string[];
  /**
   * When true ("All-or-Nothing"): character can ONLY raise the skill past baseLimit if ALL items in an Option Package are met.
   * When false ("Gradual / Per-Point"): each earned exemption point raises the skill cap by +1 (including partial Attribute/Skill progress).
   */
  allOrNothing: boolean;
  /** Optional override for governing attribute (defaults to the skill's own attribute on the sheet) */
  governingAttr?: AttrKey;
  /** Optional note shown to players in warnings */
  note?: string;
  /** One or more Option Packages (character uses whichever package grants the highest cap) */
  options: CulturalOptionPackage[];
}

export interface CulturalLimitPack {
  id: string;
  name: string;
  folder: string;
  description: string;
  rules: CulturalSkillLimitRule[];
  updatedAt?: string;
  ownerId?: string;
  ownerName?: string;
  partyId?: string;
}

export interface CulturalExemptionEval {
  item: CulturalExemptionItem;
  maxPoints: number;
  earnedPoints: number;
  met: boolean;
  summary: string;
  missingText: string;
}

export interface CulturalOptionEval {
  option: CulturalOptionPackage;
  itemEvals: CulturalExemptionEval[];
  totalMaxPoints: number;
  earnedPoints: number;
  allMet: boolean;
  unlockedBonus: number;
  effectiveCap: number;
  fullyUnlocked: boolean;
}

export interface CulturalLimitViolation {
  packId: string;
  packName: string;
  ruleId: string;
  skillId: string;
  subSkillId?: string;
  tertiaryId?: string;
  skillLabel: string;
  currentLevel: number;
  governingAttr: AttrKey;
  aptitudeFloor: number;
  baseLimit: number;
  effectiveCap: number;
  requiredExemptions: number;
  allOrNothing: boolean;
  bestOption: CulturalOptionEval | null;
  missingDetails: string[];
  note?: string;
}

export const CULTURAL_LEGAL_OPTIONS: {
  value: CulturalLegalRestriction;
  label: string;
  baseMax: number | null;
  short: string;
}[] = [
  { value: 'totally_banned', label: 'Totally Banned (Aptitude max)', baseMax: null, short: 'Banned (Apt)' },
  { value: 'heavily_restricted', label: 'Heavily Restricted (Max 4)', baseMax: 4, short: 'Heavy (4)' },
  { value: 'somewhat_restricted', label: 'Somewhat Restricted (Max 6)', baseMax: 6, short: 'Somewhat (6)' },
  { value: 'slightly_restricted', label: 'Slightly Restricted (Max 8)', baseMax: 8, short: 'Slightly (8)' },
  { value: 'not_restricted', label: 'Not Restricted (Max 10)', baseMax: 10, short: 'Unrestricted (10)' },
  { value: 'custom', label: 'Custom Legal Max (p. 15 table)', baseMax: null, short: 'Custom' },
];

export const CULTURAL_SOCIAL_OPTIONS: {
  value: CulturalSocialRestriction;
  label: string;
  mod: number;
}[] = [
  { value: 'frowned_upon', label: 'Culturally Frowned Upon (−1)', mod: -1 },
  { value: 'neutral', label: 'Neutral (+0)', mod: 0 },
  { value: 'approved', label: 'Culturally Approved (+1)', mod: 1 },
];

export const CULTURAL_RISK_OPTIONS: {
  value: CulturalRiskRestriction;
  label: string;
  mod: number;
}[] = [
  { value: 'severe_risk', label: 'Severe Personal Risk (−2)', mod: -2 },
  { value: 'personal_risk', label: 'Personal Risk (−1)', mod: -1 },
  { value: 'none', label: 'No Personal Risk (+0)', mod: 0 },
];

export const CULTURAL_TRAIT_KIND_LABELS: Record<CulturalTraitKind, string> = {
  contact: 'Contact',
  enemy: 'Enemy',
  psych_lim: 'Psych Lim',
  duty: 'Duty',
};

export function sanitizeRuleFolder(raw?: string | null): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 48);
  return cleaned || 'General';
}

function normName(s?: string | null): string {
  return String(s || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function skillNamesMatch(a?: string | null, b?: string | null): boolean {
  const na = normName(a);
  const nb = normName(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  // Also match base name before parentheses, e.g. "Projectile (AGL)" vs "Projectile"
  const sa = na.replace(/\s*\([^)]*\)\s*/g, '').trim();
  const sb = nb.replace(/\s*\([^)]*\)\s*/g, '').trim();
  return Boolean(sa && sb && sa === sb);
}

/**
 * CORPS v1.0 p. 13: Base culturally limited skill cap (never below governing attribute's Aptitude).
 */
export function calcCulturalBaseLimit(
  rule: Pick<
    CulturalSkillLimitRule,
    'legalRestriction' | 'customBaseLimit' | 'socialRestriction' | 'riskRestriction'
  >,
  governingAttrApt: number
): number {
  const aptFloor = Math.max(0, Math.round(Number(governingAttrApt) || 0));
  const socialMod =
    rule.socialRestriction === 'frowned_upon'
      ? -1
      : rule.socialRestriction === 'approved'
        ? 1
        : 0;
  const riskMod =
    rule.riskRestriction === 'severe_risk'
      ? -2
      : rule.riskRestriction === 'personal_risk'
        ? -1
        : 0;

  let legalBase: number;
  if (rule.legalRestriction === 'totally_banned') {
    legalBase = aptFloor;
  } else if (rule.legalRestriction === 'custom') {
    legalBase = Math.max(0, Math.min(10, Math.round(Number(rule.customBaseLimit ?? 6))));
  } else {
    const found = CULTURAL_LEGAL_OPTIONS.find((o) => o.value === rule.legalRestriction);
    legalBase = found?.baseMax ?? 10;
  }

  const combined = legalBase + socialMod + riskMod;
  return Math.max(aptFloor, Math.min(10, combined));
}

/**
 * CORPS v1.0 p. 14: Number of exemptions required to lift the cultural limit to normal (10).
 * Each unrestricted/excluded Secondary or Tertiary sub-skill reduces required exemptions by 1.
 */
export function calcCulturalRequiredExemptions(
  rule: Pick<CulturalSkillLimitRule, 'excludedSubSkills'>,
  baseLimit: number
): number {
  const excludedCount = Array.isArray(rule.excludedSubSkills)
    ? rule.excludedSubSkills.filter((s) => s.trim().length > 0).length
    : 0;
  return Math.max(0, 10 - baseLimit - excludedCount);
}

/**
 * CORPS v1.0 p. 14 exemption point value:
 * - Minimum Attribute 5+: 1 pt at 5, +1 per point over 5 (minLevel - 4)
 * - Minimum Skill 3+: 1 pt at 3, +1 per point over 3 (minLevel - 2)
 * - Contact / Enemy / Psych Lim / Duty: 1 pt per level
 * - Custom: explicit point value
 */
export function calcExemptionItemPoints(item: CulturalExemptionItem): number {
  if (item.kind === 'attribute') {
    const lvl = Math.max(5, Math.round(Number(item.minLevel) || 5));
    return Math.max(1, lvl - 4);
  }
  if (item.kind === 'skill') {
    const lvl = Math.max(3, Math.round(Number(item.minLevel) || 3));
    return Math.max(1, lvl - 2);
  }
  if (item.kind === 'trait') {
    return Math.max(1, Math.round(Number(item.traitLevels) || 1));
  }
  return Math.max(1, Math.round(Number(item.customPoints) || 1));
}

export function formatExemptionItemLabel(item: CulturalExemptionItem): string {
  const pts = calcExemptionItemPoints(item);
  if (item.kind === 'attribute') {
    const attr = item.attr || 'AWR';
    const lvl = Math.max(5, Math.round(Number(item.minLevel) || 5));
    return `${attr} ${lvl}+ (${pts} pt${pts === 1 ? '' : 's'})`;
  }
  if (item.kind === 'skill') {
    const sk = item.skillName?.trim() || 'Skill';
    const lvl = Math.max(3, Math.round(Number(item.minLevel) || 3));
    return `${sk} ${lvl}+ (${pts} pt${pts === 1 ? '' : 's'})`;
  }
  if (item.kind === 'trait') {
    const kindLabel = CULTURAL_TRAIT_KIND_LABELS[item.traitKind || 'contact'];
    const lvls = Math.max(1, Math.round(Number(item.traitLevels) || 1));
    const extra = item.label?.trim() ? `: ${item.label.trim()}` : '';
    return `${kindLabel} Lvl ${lvls}${extra} (${pts} pt${pts === 1 ? '' : 's'})`;
  }
  return `${item.label?.trim() || 'Exemption'} (${pts} pt${pts === 1 ? '' : 's'})`;
}

function getCharacterHighestSkillLevel(derived: DerivedCharacter, targetSkillName: string): number {
  let best = 0;
  for (const sk of derived.skillsComputed) {
    if (skillNamesMatch(sk.name, targetSkillName)) {
      best = Math.max(best, sk.effectiveLevel);
    }
    for (const sec of sk.secondaryComputed) {
      if (skillNamesMatch(sec.name, targetSkillName)) {
        best = Math.max(best, sec.totalLevel);
      }
      for (const ter of sec.tertiaryComputed) {
        if (skillNamesMatch(ter.name, targetSkillName)) {
          best = Math.max(best, ter.totalLevel);
        }
      }
    }
  }
  return best;
}

function extractTraitLevelFromRow(row: CharAdvDisad, kind: CulturalTraitKind): number {
  const combined = `${row.name || ''} ${row.note || ''}`;
  // Explicit level patterns: "Level 2", "Lvl 3", "Lv. 2", "L2", "(2)"
  const explicitMatch =
    combined.match(/\b(?:level|lvl\.?|lv\.?)\s*(\d+)/i) ||
    combined.match(/\bL(\d+)\b/) ||
    (row.name || '').match(/\((\d+)\)/);
  if (explicitMatch) {
    const n = Number(explicitMatch[1]);
    if (Number.isFinite(n) && n >= 1) return Math.min(10, Math.round(n));
  }
  // Infer from standard CORPS SP/AP rates if present
  const absSp = Math.abs(Number(row.sp) || 0);
  const absAp = Math.abs(Number(row.ap) || 0);
  if ((kind === 'contact' || kind === 'enemy') && absSp >= 5) {
    return Math.max(1, Math.round(absSp / 5));
  }
  if (kind === 'psych_lim' && absAp >= 2) {
    return Math.max(1, Math.round(absAp / 2));
  }
  return 1;
}

function countCharacterTraitLevels(
  ch: CorpsCharacter,
  kind: CulturalTraitKind,
  keyword?: string
): number {
  const kw = normName(keyword);
  const kindKeywords: Record<CulturalTraitKind, string[]> = {
    contact: ['contact', 'contacts'],
    enemy: ['enemy', 'enemies'],
    psych_lim: ['psych', 'psychological', 'phobia', 'code', 'compulsion', 'obsession', 'lim'],
    duty: ['duty', 'service', 'military', 'police', 'federal', 'guild', 'agent'],
  };
  let total = 0;
  for (const row of ch.advDisads || []) {
    const hay = normName(`${row.name || ''} ${row.note || ''}`);
    if (!hay) continue;
    const matchesKind = kindKeywords[kind].some((k) => hay.includes(k));
    const matchesKw = !kw || hay.includes(kw);
    if (kind === 'duty') {
      // Duty rows either mention 'duty' or match the explicit duty keyword
      if ((hay.includes('duty') && matchesKw) || (kw && hay.includes(kw))) {
        total += extractTraitLevelFromRow(row, kind);
      }
    } else if (matchesKind && matchesKw) {
      total += extractTraitLevelFromRow(row, kind);
    }
  }
  return total;
}

function evaluateExemptionItem(
  item: CulturalExemptionItem,
  ch: CorpsCharacter,
  derived: DerivedCharacter
): CulturalExemptionEval {
  const maxPoints = calcExemptionItemPoints(item);

  if (item.kind === 'attribute') {
    const attr: AttrKey = item.attr || 'AWR';
    const reqLvl = Math.max(5, Math.round(Number(item.minLevel) || 5));
    const curLvl = derived.effectiveAttrs[attr] ?? 0;
    const earnedPoints = Math.min(maxPoints, Math.max(0, curLvl - 4));
    const met = curLvl >= reqLvl;
    return {
      item,
      maxPoints,
      earnedPoints,
      met,
      summary: `${attr} ${curLvl}/${reqLvl} (${earnedPoints}/${maxPoints} pts)`,
      missingText: met ? '' : `Need ${attr} ${reqLvl}+ (have ${curLvl})`,
    };
  }

  if (item.kind === 'skill') {
    const skName = item.skillName?.trim() || 'Skill';
    const reqLvl = Math.max(3, Math.round(Number(item.minLevel) || 3));
    const curLvl = getCharacterHighestSkillLevel(derived, skName);
    const earnedPoints = Math.min(maxPoints, Math.max(0, curLvl - 2));
    const met = curLvl >= reqLvl;
    return {
      item,
      maxPoints,
      earnedPoints,
      met,
      summary: `${skName} ${curLvl}/${reqLvl} (${earnedPoints}/${maxPoints} pts)`,
      missingText: met ? '' : `Need ${skName} ${reqLvl}+ (have ${curLvl})`,
    };
  }

  if (item.kind === 'trait') {
    const kind: CulturalTraitKind = item.traitKind || 'contact';
    const reqLvls = Math.max(1, Math.round(Number(item.traitLevels) || 1));
    const curLvls = countCharacterTraitLevels(ch, kind, item.label);
    const earnedPoints = Math.min(maxPoints, Math.max(0, curLvls));
    const met = curLvls >= reqLvls;
    const labelStr = `${CULTURAL_TRAIT_KIND_LABELS[kind]}${item.label?.trim() ? ` (${item.label.trim()})` : ''}`;
    return {
      item,
      maxPoints,
      earnedPoints,
      met,
      summary: `${labelStr} Lvl ${curLvls}/${reqLvls} (${earnedPoints}/${maxPoints} pts)`,
      missingText: met ? '' : `Need ${labelStr} Lvl ${reqLvls}+ (have ${curLvls})`,
    };
  }

  // Custom / Background rationale
  const kw = normName(item.label);
  const haystack = normName(
    [
      ch.background,
      ch.occupation,
      ch.notes,
      ...(ch.advDisads || []).map((a) => `${a.name} ${a.note}`),
    ].join(' ')
  );
  const met = Boolean(kw && haystack.includes(kw));
  const earnedPoints = met ? maxPoints : 0;
  return {
    item,
    maxPoints,
    earnedPoints,
    met,
    summary: `${item.label?.trim() || 'Custom'} (${earnedPoints}/${maxPoints} pts)`,
    missingText: met ? '' : `Need "${item.label?.trim() || 'Custom requirement'}" in Traits/Background`,
  };
}

export function evaluateOptionPackage(
  option: CulturalOptionPackage,
  rule: CulturalSkillLimitRule,
  baseLimit: number,
  requiredExemptions: number,
  ch: CorpsCharacter,
  derived: DerivedCharacter
): CulturalOptionEval {
  const itemEvals = (option.items || []).map((it) => evaluateExemptionItem(it, ch, derived));
  const totalMaxPoints = itemEvals.reduce((s, e) => s + e.maxPoints, 0);
  const earnedPoints = itemEvals.reduce((s, e) => s + e.earnedPoints, 0);
  const allMet = itemEvals.length > 0 && itemEvals.every((e) => e.met);

  let unlockedBonus = 0;
  if (rule.allOrNothing) {
    // All-or-Nothing: ONLY unlocks past baseLimit when ALL items in the package are satisfied
    unlockedBonus = allMet ? totalMaxPoints : 0;
  } else {
    // Non-All-or-Nothing (Gradual): raises cap by +1 per earned exemption point
    unlockedBonus = earnedPoints;
  }

  // If the earned/unlocked bonus meets or exceeds requiredExemptions (or raises cap to 10+),
  // the cultural restriction is fully lifted (subject only to normal CORPS skill/attribute caps).
  const fullyUnlocked =
    requiredExemptions === 0 ||
    unlockedBonus >= requiredExemptions ||
    baseLimit + unlockedBonus >= 10;

  const effectiveCap = fullyUnlocked ? 99 : baseLimit + unlockedBonus;

  return {
    option,
    itemEvals,
    totalMaxPoints,
    earnedPoints,
    allMet,
    unlockedBonus,
    effectiveCap,
    fullyUnlocked,
  };
}

/**
 * Evaluates all active Cultural Limit Packs against a CORPS character sheet.
 * Checks Primary skill totals, Secondary skill totals (1° + 2°), and Tertiary totals (1° + 2° + 3°).
 */
export function evaluateCharacterCulturalLimits(
  ch: CorpsCharacter,
  derived: DerivedCharacter,
  activePacks: CulturalLimitPack[]
): {
  violations: CulturalLimitViolation[];
  byKey: Record<string, CulturalLimitViolation[]>;
} {
  const violations: CulturalLimitViolation[] = [];
  const byKey: Record<string, CulturalLimitViolation[]> = {};

  if (!activePacks || activePacks.length === 0) {
    return { violations, byKey };
  }

  const addViolation = (key: string, v: CulturalLimitViolation) => {
    violations.push(v);
    if (!byKey[key]) byKey[key] = [];
    byKey[key].push(v);
  };

  const checkTarget = (
    pack: CulturalLimitPack,
    rule: CulturalSkillLimitRule,
    target: {
      key: string;
      skillId: string;
      subSkillId?: string;
      tertiaryId?: string;
      label: string;
      currentLevel: number;
      attr: AttrKey;
    }
  ) => {
    const govAttr: AttrKey = rule.governingAttr || target.attr || 'AGL';
    const aptFloor = derived.attrApt[govAttr] ?? 0;
    const baseLimit = calcCulturalBaseLimit(rule, aptFloor);
    const requiredExemptions = calcCulturalRequiredExemptions(rule, baseLimit);

    // If current skill total is already within baseLimit, no violation
    if (target.currentLevel <= baseLimit) return;

    const optionEvals = (rule.options || []).map((opt) =>
      evaluateOptionPackage(opt, rule, baseLimit, requiredExemptions, ch, derived)
    );

    // Pick the option granting the highest effective cap (tie-break by highest earnedPoints)
    let bestOption: CulturalOptionEval | null = null;
    for (const ev of optionEvals) {
      if (
        !bestOption ||
        ev.effectiveCap > bestOption.effectiveCap ||
        (ev.effectiveCap === bestOption.effectiveCap && ev.earnedPoints > bestOption.earnedPoints)
      ) {
        bestOption = ev;
      }
    }

    const effectiveCap = bestOption ? bestOption.effectiveCap : baseLimit;
    if (target.currentLevel <= effectiveCap) return;

    const missingDetails: string[] = [];
    if (bestOption) {
      for (const ie of bestOption.itemEvals) {
        if (!ie.met && ie.missingText) missingDetails.push(ie.missingText);
      }
      if (missingDetails.length === 0 && !bestOption.fullyUnlocked) {
        missingDetails.push(
          `Need ${requiredExemptions} total exemption pts (package provides ${bestOption.unlockedBonus})`
        );
      }
    } else {
      missingDetails.push(
        requiredExemptions > 0
          ? `Requires ${requiredExemptions} exemption pt${requiredExemptions === 1 ? '' : 's'} (no exemption package defined)`
          : 'Culturally restricted skill'
      );
    }

    addViolation(target.key, {
      packId: pack.id,
      packName: pack.name,
      ruleId: rule.id,
      skillId: target.skillId,
      subSkillId: target.subSkillId,
      tertiaryId: target.tertiaryId,
      skillLabel: target.label,
      currentLevel: target.currentLevel,
      governingAttr: govAttr,
      aptitudeFloor: aptFloor,
      baseLimit,
      effectiveCap,
      requiredExemptions,
      allOrNothing: rule.allOrNothing,
      bestOption,
      missingDetails,
      note: rule.note,
    });
  };

  for (const pack of activePacks) {
    for (const rule of pack.rules || []) {
      if (!rule.skillName?.trim()) continue;
      const excluded = (rule.excludedSubSkills || []).filter((s) => s.trim().length > 0);
      const isExcludedName = (name: string) => excluded.some((ex) => skillNamesMatch(ex, name));

      for (const sk of derived.skillsComputed) {
        if (rule.scope === 'primary') {
          if (!skillNamesMatch(sk.name, rule.skillName)) continue;

          // Check Primary total
          checkTarget(pack, rule, {
            key: `p:${sk.id}`,
            skillId: sk.id,
            label: sk.name,
            currentLevel: sk.effectiveLevel,
            attr: sk.attr,
          });

          // Check all Secondary & Tertiary totals under this Primary (skipping excluded sub-skills!)
          for (const sec of sk.secondaryComputed) {
            const secExcluded = isExcludedName(sec.name);
            if (!secExcluded) {
              checkTarget(pack, rule, {
                key: `s:${sk.id}:${sec.id}`,
                skillId: sk.id,
                subSkillId: sec.id,
                label: `${sk.name} → ${sec.name}`,
                currentLevel: sec.totalLevel,
                attr: sk.attr,
              });
            }
            for (const ter of sec.tertiaryComputed) {
              if (secExcluded || isExcludedName(ter.name)) continue;
              checkTarget(pack, rule, {
                key: `t:${sk.id}:${sec.id}:${ter.id}`,
                skillId: sk.id,
                subSkillId: sec.id,
                tertiaryId: ter.id,
                label: `${sk.name} → ${sec.name} → ${ter.name}`,
                currentLevel: ter.totalLevel,
                attr: sk.attr,
              });
            }
          }
        } else {
          // scope === 'subskill' — targets a specific Secondary or Tertiary skill (optionally under parentSkillName)
          if (rule.parentSkillName?.trim() && !skillNamesMatch(sk.name, rule.parentSkillName)) {
            continue;
          }
          for (const sec of sk.secondaryComputed) {
            if (skillNamesMatch(sec.name, rule.skillName)) {
              checkTarget(pack, rule, {
                key: `s:${sk.id}:${sec.id}`,
                skillId: sk.id,
                subSkillId: sec.id,
                label: `${sk.name} → ${sec.name}`,
                currentLevel: sec.totalLevel,
                attr: sk.attr,
              });
              // Also check its tertiaries unless excluded
              for (const ter of sec.tertiaryComputed) {
                if (isExcludedName(ter.name)) continue;
                checkTarget(pack, rule, {
                  key: `t:${sk.id}:${sec.id}:${ter.id}`,
                  skillId: sk.id,
                  subSkillId: sec.id,
                  tertiaryId: ter.id,
                  label: `${sk.name} → ${sec.name} → ${ter.name}`,
                  currentLevel: ter.totalLevel,
                  attr: sk.attr,
                });
              }
            } else {
              for (const ter of sec.tertiaryComputed) {
                if (!skillNamesMatch(ter.name, rule.skillName)) continue;
                checkTarget(pack, rule, {
                  key: `t:${sk.id}:${sec.id}:${ter.id}`,
                  skillId: sk.id,
                  subSkillId: sec.id,
                  tertiaryId: ter.id,
                  label: `${sk.name} → ${sec.name} → ${ter.name}`,
                  currentLevel: ter.totalLevel,
                  attr: sk.attr,
                });
              }
            }
          }
        }
      }
    }
  }

  return { violations, byKey };
}

// ──────────────────────────────────────────────────────────────────────────────
// Built-in Cultural Limit Presets (CORPS v1.0 pp. 13–15)
// ──────────────────────────────────────────────────────────────────────────────

export const CULTURAL_LIMIT_PRESETS: CulturalLimitPack[] = [
  {
    id: 'preset_martial_arts_awr',
    name: 'Martial Arts Discipline (AWR 6+)',
    folder: 'Combat & Martial',
    description:
      'Slightly restricted Martial Arts (base max 8) with AWR 6+ (2 pts) exemption. In Gradual mode, AWR 5 raises the cap from 8 → 9 and AWR 6+ lifts it to 10; toggle All-or-Nothing to require full AWR 6+.',
    rules: [
      {
        id: 'rule_ma_awr',
        skillName: 'Martial Arts',
        scope: 'primary',
        legalRestriction: 'slightly_restricted',
        socialRestriction: 'neutral',
        riskRestriction: 'none',
        excludedSubSkills: [],
        allOrNothing: false,
        governingAttr: 'AGL',
        note: 'Non-all-or-nothing: AWR 5 raises limit 8→9; AWR 6+ lifts limit to 10.',
        options: [
          {
            id: 'opt_ma_1',
            name: 'Heightened Awareness',
            items: [
              { id: 'ex_ma_awr', kind: 'attribute', attr: 'AWR', minLevel: 6 },
            ],
          },
          {
            id: 'opt_ma_2',
            name: 'Dojo / Master Lineage',
            items: [
              { id: 'ex_ma_con', kind: 'trait', traitKind: 'contact', label: 'Dojo / Master', traitLevels: 1 },
              { id: 'ex_ma_psy', kind: 'trait', traitKind: 'psych_lim', label: 'Code of Discipline', traitLevels: 1 },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'preset_late20c_usa',
    name: 'Late 20th C. USA Firearms (p. 15)',
    folder: 'Modern Earth (p. 15)',
    description:
      'CORPS v1.0 p. 15 Earth country table for the USA: Projectile (5), Autoweapons (2), Launchers (2), Bows (7). Includes Military / Police / Competitive Shooter exemption options.',
    rules: [
      {
        id: 'rule_usa_proj',
        skillName: 'Projectile',
        scope: 'primary',
        legalRestriction: 'custom',
        customBaseLimit: 5,
        socialRestriction: 'neutral',
        riskRestriction: 'none',
        excludedSubSkills: ['Bows', 'Crossbows'],
        allOrNothing: false,
        governingAttr: 'AGL',
        note: 'CORPS p. 15 USA Firearms limit (5). Bows/Crossbows excluded (−2 exemptions).',
        options: [
          {
            id: 'opt_usa_proj_1',
            name: 'Law Enforcement / Military Duty',
            items: [
              { id: 'ex_usa_p1', kind: 'trait', traitKind: 'duty', label: 'Police / Military', traitLevels: 2 },
              { id: 'ex_usa_p2', kind: 'trait', traitKind: 'contact', label: 'Range / Armory', traitLevels: 1 },
            ],
          },
          {
            id: 'opt_usa_proj_2',
            name: 'Dedicated Marksman',
            items: [
              { id: 'ex_usa_p3', kind: 'attribute', attr: 'AGL', minLevel: 6 },
              { id: 'ex_usa_p4', kind: 'attribute', attr: 'AWR', minLevel: 5 },
            ],
          },
        ],
      },
      {
        id: 'rule_usa_auto',
        skillName: 'Autoweapons',
        scope: 'subskill',
        parentSkillName: 'Projectile',
        legalRestriction: 'custom',
        customBaseLimit: 2,
        socialRestriction: 'frowned_upon',
        riskRestriction: 'none',
        excludedSubSkills: [],
        allOrNothing: true,
        governingAttr: 'AGL',
        note: 'CORPS p. 15 USA Autoweapons heavily restricted (2).',
        options: [
          {
            id: 'opt_usa_auto_1',
            name: 'Military Special Operations (p. 14)',
            items: [
              { id: 'ex_usa_a1', kind: 'trait', traitKind: 'duty', label: 'Military', traitLevels: 2 },
              { id: 'ex_usa_a2', kind: 'attribute', attr: 'STR', minLevel: 6 },
              { id: 'ex_usa_a3', kind: 'attribute', attr: 'HLT', minLevel: 6 },
              { id: 'ex_usa_a4', kind: 'skill', skillName: 'Tactics', minLevel: 4 },
            ],
          },
        ],
      },
      {
        id: 'rule_usa_launch',
        skillName: 'Launchers',
        scope: 'subskill',
        parentSkillName: 'Projectile',
        legalRestriction: 'custom',
        customBaseLimit: 2,
        socialRestriction: 'neutral',
        riskRestriction: 'personal_risk',
        excludedSubSkills: [],
        allOrNothing: true,
        governingAttr: 'AGL',
        note: 'CORPS p. 15 USA Launchers / Heavy Ordnance (2).',
        options: [
          {
            id: 'opt_usa_l_1',
            name: 'Heavy Weapons Specialist',
            items: [
              { id: 'ex_usa_l1', kind: 'trait', traitKind: 'duty', label: 'Military', traitLevels: 3 },
              { id: 'ex_usa_l2', kind: 'skill', skillName: 'Demolitions', minLevel: 4 },
              { id: 'ex_usa_l3', kind: 'attribute', attr: 'HLT', minLevel: 6 },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'preset_late20c_uk_eu',
    name: 'Strict Gun Control — UK / Australia / Germany (p. 15)',
    folder: 'Modern Earth (p. 15)',
    description:
      'CORPS v1.0 p. 15 table for UK, Australia, Germany & Netherlands: Firearms max 3, Launchers/Autoweapons max 1 (Aptitude), Bows max 6.',
    rules: [
      {
        id: 'rule_uk_proj',
        skillName: 'Projectile',
        scope: 'primary',
        legalRestriction: 'custom',
        customBaseLimit: 3,
        socialRestriction: 'frowned_upon',
        riskRestriction: 'none',
        excludedSubSkills: ['Bows', 'Slings', 'Thrown'],
        allOrNothing: false,
        governingAttr: 'AGL',
        note: 'Strict firearms jurisdiction (CORPS p. 15).',
        options: [
          {
            id: 'opt_uk_1',
            name: 'Authorized Armed Unit',
            items: [
              { id: 'ex_uk_1', kind: 'trait', traitKind: 'duty', label: 'Armed Police / Military', traitLevels: 2 },
              { id: 'ex_uk_2', kind: 'trait', traitKind: 'contact', label: 'Licensing Authority', traitLevels: 1 },
              { id: 'ex_uk_3', kind: 'attribute', attr: 'WIL', minLevel: 6 },
            ],
          },
          {
            id: 'opt_uk_2',
            name: 'Underground Connections',
            items: [
              { id: 'ex_uk_4', kind: 'trait', traitKind: 'enemy', label: 'Police / Authorities', traitLevels: 2 },
              { id: 'ex_uk_5', kind: 'trait', traitKind: 'contact', label: 'Black Market', traitLevels: 2 },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'preset_censored_art',
    name: 'Authoritarian State — Sculpting Example (p. 14)',
    folder: 'CORPS Book Examples',
    description:
      'Direct CORPS v1.0 p. 14 example: Sculpting is Heavily Restricted (4) and Culturally Frowned Upon (−1) → Base Limit 3 (7 exemptions needed; Political Figures is the main target).',
    rules: [
      {
        id: 'rule_sculpt_p14',
        skillName: 'Sculpting',
        scope: 'subskill',
        parentSkillName: 'Fine Art',
        legalRestriction: 'heavily_restricted',
        socialRestriction: 'frowned_upon',
        riskRestriction: 'none',
        excludedSubSkills: ['State Monuments'],
        allOrNothing: false,
        governingAttr: 'AGL',
        note: 'CORPS p. 14 Sculpting example: Underground Artist OR Devoted Master.',
        options: [
          {
            id: 'opt_sc_1',
            name: 'Underground Artist (p. 14)',
            items: [
              { id: 'ex_sc_1', kind: 'trait', traitKind: 'enemy', label: 'State Police', traitLevels: 2 },
              { id: 'ex_sc_2', kind: 'trait', traitKind: 'contact', label: 'Underground', traitLevels: 2 },
              { id: 'ex_sc_3', kind: 'trait', traitKind: 'psych_lim', label: 'Must Sculpt', traitLevels: 2 },
            ],
          },
          {
            id: 'opt_sc_2',
            name: 'Master Artisan (p. 14)',
            items: [
              { id: 'ex_sc_4', kind: 'skill', skillName: 'Fine Art', minLevel: 5 },
              { id: 'ex_sc_5', kind: 'attribute', attr: 'WIL', minLevel: 6 },
              { id: 'ex_sc_6', kind: 'trait', traitKind: 'psych_lim', label: 'Artistic Obsession', traitLevels: 1 },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'preset_high_risk_demo',
    name: 'Demolitions & Covert Ops (High Risk)',
    folder: 'Espionage & SpecOps',
    description:
      'Heavily Restricted (4) + Severe Personal Risk (−2) → Base Limit 2 (Aptitude floor). All-or-Nothing by default for explosives/bomb-making.',
    rules: [
      {
        id: 'rule_demo_risk',
        skillName: 'Demolitions',
        scope: 'primary',
        legalRestriction: 'heavily_restricted',
        socialRestriction: 'neutral',
        riskRestriction: 'severe_risk',
        excludedSubSkills: [],
        allOrNothing: true,
        governingAttr: 'AWR',
        note: 'All-or-Nothing: Must satisfy full EOD/Engineering training or underground background to exceed limit.',
        options: [
          {
            id: 'opt_demo_1',
            name: 'EOD / Combat Engineer',
            items: [
              { id: 'ex_demo_1', kind: 'trait', traitKind: 'duty', label: 'Military / EOD', traitLevels: 2 },
              { id: 'ex_demo_2', kind: 'skill', skillName: 'Chemistry', minLevel: 4 },
              { id: 'ex_demo_3', kind: 'attribute', attr: 'AWR', minLevel: 6 },
              { id: 'ex_demo_4', kind: 'attribute', attr: 'WIL', minLevel: 6 },
            ],
          },
        ],
      },
    ],
  },
];

// ──────────────────────────────────────────────────────────────────────────────
// Duty Packages (CORPS v1.0 p. 20)
// ──────────────────────────────────────────────────────────────────────────────

export type DutyEntryKind = 'benefit' | 'detriment';

export interface DutyPackageEntry {
  id: string;
  kind: DutyEntryKind;
  label: string;
  /**
   * CORPS p. 20 Equalization Points:
   * - Detriments / Requirements are POSITIVE (+1, +2, +5, ...)
   * - Benefits / Authorities / Contacts / Papers / Wealth are NEGATIVE (-1, -3, -5, ...)
   */
  points: number;
}

export interface DutyPackage {
  id: string;
  name: string;
  organization: string;
  folder: string;
  description: string;
  /** Final trait AP cost (CORPS p. 20: usually 0 when equalized) */
  apCost: number;
  /** Final trait SP cost (CORPS p. 20: usually 0 when equalized) */
  spCost: number;
  entries: DutyPackageEntry[];
  extraNotes?: string;
  updatedAt?: string;
  ownerId?: string;
  ownerName?: string;
  partyId?: string;
}

/**
 * CORPS v1.0 p. 20 Duty Point Equalization Reference Table
 */
export const DUTY_EQUALIZATION_TEMPLATES: {
  kind: DutyEntryKind;
  label: string;
  points: number;
  hint: string;
}[] = [
  // Negatives (Requirements / Detriments → positive points)
  { kind: 'detriment', label: 'Minimum/maximum age requirement', points: 2, hint: '+2 pts (p. 20)' },
  { kind: 'detriment', label: 'Attribute minimum of 4 (+1 per pt over 4)', points: 1, hint: '+1 at 4, +1/pt over' },
  { kind: 'detriment', label: 'Skill minimum of 3 (+1 per pt over 3)', points: 1, hint: '+1 at 3, +1/pt over' },
  { kind: 'detriment', label: 'Level 1 Enemy (Internal Oversight / Rival)', points: 5, hint: '+value (5 SP/lvl)' },
  { kind: 'detriment', label: "Can't have category of ads/disads", points: 2, hint: '+2 per category' },
  { kind: 'detriment', label: 'Must have category of ads/disads', points: 2, hint: '+2 per category' },
  { kind: 'detriment', label: 'May have restricted category (capped)', points: 1, hint: '+1 per category' },
  // Positives (Benefits / Authorities → negative points)
  { kind: 'benefit', label: 'Level 1 Contact (Organizational Support)', points: -5, hint: '−value (5 SP/lvl)' },
  { kind: 'benefit', label: 'Legitimate Papers / Permit / License', points: -3, hint: '−value (p. 24)' },
  { kind: 'benefit', label: 'Concealed Weapon / Restricted Permit', points: -5, hint: '−5 pts (p. 20/24)' },
  { kind: 'benefit', label: 'Special Authority (Arrest / Search / Lethal Force)', points: -1, hint: '−1, −2 or more each' },
  { kind: 'benefit', label: 'Wealth / Equipment Stipend', points: -2, hint: '−value in SP' },
];

export function calcDutyPackageBalance(pkg: Pick<DutyPackage, 'entries'>): {
  detrimentPoints: number;
  benefitPoints: number;
  netBalance: number;
} {
  let detrimentPoints = 0;
  let benefitPoints = 0;
  for (const e of pkg.entries || []) {
    const pts = Math.round(Number(e.points) || 0);
    if (e.kind === 'detriment') {
      detrimentPoints += Math.abs(pts);
    } else {
      benefitPoints -= Math.abs(pts);
    }
  }
  return {
    detrimentPoints,
    benefitPoints,
    netBalance: detrimentPoints + benefitPoints,
  };
}

/**
 * Formats a DutyPackage into the clean multi-section note stored on a normal CORPS Trait (`CharAdvDisad`).
 */
export function formatDutyPackageTraitNote(pkg: DutyPackage): string {
  const benefits = (pkg.entries || []).filter((e) => e.kind === 'benefit');
  const detriments = (pkg.entries || []).filter((e) => e.kind === 'detriment');
  const lines: string[] = [];

  if (pkg.organization?.trim()) {
    lines.push(`Org: ${pkg.organization.trim()}`);
  }
  if (pkg.description?.trim()) {
    lines.push(pkg.description.trim());
  }
  if (benefits.length > 0) {
    lines.push(
      `Benefits: ${benefits.map((b) => `${b.label} (${b.points >= 0 ? -Math.abs(b.points) : b.points})`).join('; ')}`
    );
  }
  if (detriments.length > 0) {
    lines.push(
      `Requirements/Detriments: ${detriments.map((d) => `${d.label} (+${Math.abs(d.points)})`).join('; ')}`
    );
  }
  if (pkg.extraNotes?.trim()) {
    lines.push(`Notes: ${pkg.extraNotes.trim()}`);
  }

  return lines.join(' | ');
}

/**
 * Converts a DutyPackage into a normal CORPS Advantage/Disadvantage trait row (`CharAdvDisad`)
 * with the Duty name, AP/SP cost, and full benefits/detriments inside `note`.
 */
export function dutyPackageToAdvDisad(pkg: DutyPackage, id: string): CharAdvDisad {
  const rawName = pkg.name.trim() || 'Duty Package';
  const displayName = /^duty\b/i.test(rawName) ? rawName : `Duty: ${rawName}`;
  return {
    id,
    name: displayName,
    ap: Math.round(Number(pkg.apCost) || 0),
    sp: Math.round(Number(pkg.spCost) || 0),
    note: formatDutyPackageTraitNote(pkg),
  };
}

// ──────────────────────────────────────────────────────────────────────────────
// Built-in Duty Package Presets (CORPS v1.0 p. 20)
// ──────────────────────────────────────────────────────────────────────────────

export const DUTY_PACKAGE_PRESETS: DutyPackage[] = [
  {
    id: 'preset_duty_police_p20',
    name: 'Duty: Police Officer (Low-Level)',
    organization: 'Municipal Police Department',
    folder: 'Law Enforcement',
    description: 'Exact CORPS v1.0 p. 20 low-level police duty package (balanced +16 / −16 = 0 AP, 0 SP).',
    apCost: 0,
    spCost: 0,
    entries: [
      { id: 'dp_pol_1', kind: 'detriment', label: 'Minimum age of 20+', points: 2 },
      { id: 'dp_pol_2', kind: 'detriment', label: 'Minimum STR and HLT of 4', points: 2 },
      { id: 'dp_pol_3', kind: 'detriment', label: 'Pistol skill of 3+', points: 1 },
      { id: 'dp_pol_4', kind: 'detriment', label: 'Investigative Research skill of 3+', points: 1 },
      { id: 'dp_pol_5', kind: 'detriment', label: 'Criminal Law skill of 3+', points: 1 },
      { id: 'dp_pol_6', kind: 'detriment', label: 'Level 1 Enemy (Internal Affairs is watching you)', points: 5 },
      { id: 'dp_pol_7', kind: 'detriment', label: "Can't have any physical limitations", points: 2 },
      { id: 'dp_pol_8', kind: 'detriment', label: "Can't be outside normal height/weight range", points: 2 },
      { id: 'dp_pol_9', kind: 'benefit', label: 'Level 1 Contact (Mutual police support)', points: -5 },
      { id: 'dp_pol_10', kind: 'benefit', label: 'Local/state concealed weapon permit', points: -5 },
      { id: 'dp_pol_11', kind: 'benefit', label: "Driver's license (or equivalent authority)", points: -3 },
      { id: 'dp_pol_12', kind: 'benefit', label: 'Authority to arrest within jurisdiction', points: -1 },
      { id: 'dp_pol_13', kind: 'benefit', label: 'Authority to use lethal force to stop violent crime', points: -1 },
      { id: 'dp_pol_14', kind: 'benefit', label: 'Authority to search persons or premises with cause', points: -1 },
    ],
  },
  {
    id: 'preset_duty_military',
    name: 'Duty: Active Military Enlisted',
    organization: 'Armed Forces',
    folder: 'Military',
    description: 'Standard enlisted combat service package with restricted weapons clearance, barracks/supply access, and strict chain of command.',
    apCost: 0,
    spCost: 0,
    entries: [
      { id: 'dp_mil_1', kind: 'detriment', label: 'Age requirement (18–35)', points: 2 },
      { id: 'dp_mil_2', kind: 'detriment', label: 'Minimum STR 5 & HLT 5', points: 4 },
      { id: 'dp_mil_3', kind: 'detriment', label: 'Rifle / Projectile skill 3+', points: 1 },
      { id: 'dp_mil_4', kind: 'detriment', label: 'Tactics or Survival skill 3+', points: 1 },
      { id: 'dp_mil_5', kind: 'detriment', label: "Can't have physical limitations or severe Psych Lims", points: 4 },
      { id: 'dp_mil_6', kind: 'detriment', label: 'Subject to military orders & court-martial (Level 1 Enemy: Military Police)', points: 5 },
      { id: 'dp_mil_7', kind: 'benefit', label: 'Level 1 Contact (Military Unit & Logistics)', points: -5 },
      { id: 'dp_mil_8', kind: 'benefit', label: 'Military ID & Security Clearance papers', points: -5 },
      { id: 'dp_mil_9', kind: 'benefit', label: 'Issue combat gear & military weapons authorization', points: -4 },
      { id: 'dp_mil_10', kind: 'benefit', label: 'Authority to operate military vehicles & restricted zones', points: -3 },
    ],
  },
  {
    id: 'preset_duty_federal',
    name: 'Duty: Federal Investigator / Agent',
    organization: 'Federal Bureau / National Agency',
    folder: 'Law Enforcement',
    description: 'National-jurisdiction investigative agent with broad federal warrants, concealed carry, and heavy bureaucratic oversight.',
    apCost: 0,
    spCost: 0,
    entries: [
      { id: 'dp_fed_1', kind: 'detriment', label: 'Minimum age 23+', points: 2 },
      { id: 'dp_fed_2', kind: 'detriment', label: 'Minimum AWR 5 & WIL 5', points: 4 },
      { id: 'dp_fed_3', kind: 'detriment', label: 'Investigative Research 4+ & Law 3+', points: 3 },
      { id: 'dp_fed_4', kind: 'detriment', label: 'Pistol skill 3+', points: 1 },
      { id: 'dp_fed_5', kind: 'detriment', label: 'Level 1 Enemy (Inspector General / Oversight)', points: 5 },
      { id: 'dp_fed_6', kind: 'detriment', label: "Can't have criminal record or disloyalty disads", points: 2 },
      { id: 'dp_fed_7', kind: 'benefit', label: 'Level 2 Contact (Federal Agency & Forensics)', points: -10 },
      { id: 'dp_fed_8', kind: 'benefit', label: 'Federal badge & nationwide concealed carry permit', points: -5 },
      { id: 'dp_fed_9', kind: 'benefit', label: 'Federal arrest, subpoena & search warrant authority', points: -2 },
    ],
  },
  {
    id: 'preset_duty_corp_sec',
    name: 'Duty: Corporate Security Contractor',
    organization: 'Private Security Corporation',
    folder: 'Corporate & Private',
    description: 'Licensed private security operative with corporate backing, weapons license on company grounds, and NDA/loyalty obligations.',
    apCost: 0,
    spCost: 0,
    entries: [
      { id: 'dp_cs_1', kind: 'detriment', label: 'Minimum STR 4 & AWR 4', points: 2 },
      { id: 'dp_cs_2', kind: 'detriment', label: 'Security Systems or Observation 3+', points: 1 },
      { id: 'dp_cs_3', kind: 'detriment', label: 'Unarmed Combat or Pistol 3+', points: 1 },
      { id: 'dp_cs_4', kind: 'detriment', label: 'Must honor Corporate NDA & Employer Directives', points: 2 },
      { id: 'dp_cs_5', kind: 'detriment', label: 'Level 1 Enemy (Corporate Compliance / Rival Contractors)', points: 5 },
      { id: 'dp_cs_6', kind: 'benefit', label: 'Level 1 Contact (Corporate Dispatch & Legal)', points: -5 },
      { id: 'dp_cs_7', kind: 'benefit', label: 'Licensed guard credentials & sidearm permit on duty', points: -3 },
      { id: 'dp_cs_8', kind: 'benefit', label: 'Authority to detain trespassers on client property', points: -1 },
      { id: 'dp_cs_9', kind: 'benefit', label: 'Corporate equipment & stipend allowance', points: -2 },
    ],
  },
];
