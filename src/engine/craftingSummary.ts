export type TimeModKey = 'quarter' | 'half' | 'normal' | 'double' | 'quad' | 'tenx';
export type ToolsQualityKey = 'improvised' | 'minimal' | 'substandard' | 'standard' | 'good' | 'superior';
export type WorkEnvKey = 'ideal' | 'normal' | 'adverse' | 'hazardous';
export type SourcingModeKey = 'kit' | 'cots' | 'machined' | 'scratch' | 'raw_ore';
export type CraftPrecisionKey = 'rough' | 'standard' | 'precision' | 'masterwork';
export type TestingRigorKey = 'none' | 'basic' | 'full_qa';
export type BugSeverityKey = 'minor' | 'moderate' | 'major' | 'catastrophic';

export const TIME_MOD_OPTS: { id: TimeModKey; label: string; diffMod: number; timeMult: number }[] = [
  { id: 'quarter', label: '¼ Time — Extreme Rush (+2 Diff, ×0.25 days)', diffMod: 2, timeMult: 0.25 },
  { id: 'half',    label: '½ Time — Rushed (+1 Diff, ×0.5 days)',        diffMod: 1, timeMult: 0.5 },
  { id: 'normal',  label: '1× Standard Schedule (+0 Diff)',              diffMod: 0, timeMult: 1.0 },
  { id: 'double',  label: '2× Extra Careful (−1 Diff, ×2 days)',         diffMod: -1, timeMult: 2.0 },
  { id: 'quad',    label: '4× Methodical (−2 Diff, ×4 days)',            diffMod: -2, timeMult: 4.0 },
  { id: 'tenx',    label: '10× Exhaustive (−3 Diff, ×10 days)',          diffMod: -3, timeMult: 10.0 },
];

export const TOOLS_QUALITY_OPTS: { id: ToolsQualityKey; label: string; diffMod: number; timeMult: number }[] = [
  { id: 'improvised',  label: 'Improvised / No Proper Tools (+3 Diff, ×2 time)', diffMod: 3, timeMult: 2.0 },
  { id: 'minimal',     label: 'Minimal / Field Kit (+2 Diff, ×1.25 time)',       diffMod: 2, timeMult: 1.25 },
  { id: 'substandard', label: 'Substandard / Partial Shop (+1 Diff, ×1.1 time)', diffMod: 1, timeMult: 1.1 },
  { id: 'standard',    label: 'Standard Workshop / Tooling (+0 Diff)',           diffMod: 0, timeMult: 1.0 },
  { id: 'good',        label: 'Good / Dedicated Tooling (−1 Diff, ×0.9)',        diffMod: -1, timeMult: 0.9 },
  { id: 'superior',    label: 'Superior / Automated CAD-CAM (−2 Diff, ×0.8)',    diffMod: -2, timeMult: 0.8 },
];

export const WORK_ENV_OPTS: { id: WorkEnvKey; label: string; diffMod: number; timeMult: number }[] = [
  { id: 'ideal',     label: 'Ideal / Cleanroom Lab (−1 Diff, ×0.9 time)',       diffMod: -1, timeMult: 0.9 },
  { id: 'normal',    label: 'Normal Workshop (+0 Diff)',                         diffMod: 0,  timeMult: 1.0 },
  { id: 'adverse',   label: 'Adverse / Field / Cramped (+1 Diff, ×1.25 time)',   diffMod: 1,  timeMult: 1.25 },
  { id: 'hazardous', label: 'Hazardous / Under Fire / Zero-G (+2 Diff, ×1.6)',   diffMod: 2,  timeMult: 1.6 },
];

export const SOURCING_OPTS: {
  id: SourcingModeKey;
  label: string;
  sizeMult: number;
  buildDiffMod: number;
  timeMult: number;
  debugFixMult: number;
  costMult: number;
}[] = [
  { id: 'kit',      label: 'Pre-Fab Kit / Prepared Subassemblies (−1 Diff, ×0.3 size, ×0.75 time)', sizeMult: 0.3, buildDiffMod: -1, timeMult: 0.75, debugFixMult: 0.75, costMult: 1.05 },
  { id: 'cots',     label: 'Commercial / Ready Subassemblies (+0 Diff, ×1.0 time)',                 sizeMult: 1.0, buildDiffMod: 0,  timeMult: 1.0,  debugFixMult: 1.0,  costMult: 1.0 },
  { id: 'machined', label: 'Custom Parts Machined from Stock (+1 Diff, ×1.5 time)',                 sizeMult: 1.0, buildDiffMod: 1,  timeMult: 1.5,  debugFixMult: 1.35, costMult: 0.85 },
  { id: 'scratch',  label: 'Completely From Scratch (no pre-made parts, +2 Diff, ×2.5 time)',     sizeMult: 1.0, buildDiffMod: 2,  timeMult: 2.5,  debugFixMult: 1.8,  costMult: 0.65 },
  { id: 'raw_ore',  label: 'Refine Raw Ore / Salvage Scrap First (+3 Diff, ×4.0 time)',             sizeMult: 1.0, buildDiffMod: 3,  timeMult: 4.0,  debugFixMult: 2.5,  costMult: 0.35 },
];

export const PRECISION_OPTS: {
  id: CraftPrecisionKey;
  label: string;
  diffMod: number;
  timeMult: number;
  costMult: number;
  bugBias: number;
  maintMult: number;
}[] = [
  { id: 'rough',      label: 'Rough / Expedient Field Build (−1 Diff, ×0.65 time, +2 bugs)', diffMod: -1, timeMult: 0.65, costMult: 0.75, bugBias: 2,  maintMult: 0.75 },
  { id: 'standard',   label: 'Standard Production Tolerance (+0 Diff, ×1.0 time)',           diffMod: 0,  timeMult: 1.0,  costMult: 1.0,  bugBias: 0,  maintMult: 1.0 },
  { id: 'precision',  label: 'Precision / Match-Grade Fit (+1 Diff, ×1.5 time, −1 bug)',     diffMod: 1,  timeMult: 1.5,  costMult: 1.25, bugBias: -1, maintMult: 1.5 },
  { id: 'masterwork', label: 'Masterwork / Aerospace QA Spec (+2 Diff, ×2.5 time, −2 bugs)', diffMod: 2,  timeMult: 2.5,  costMult: 2.0,  bugBias: -2, maintMult: 2.0 },
];

export const QA_OPTS: {
  id: TestingRigorKey;
  label: string;
  timeFrac: number;
  catchRate: number;
  costMult: number;
}[] = [
  { id: 'none',    label: 'None — Ship Unproven (0 extra days, 0% bugs caught)', timeFrac: 0,    catchRate: 0,   costMult: 1.0 },
  { id: 'basic',   label: 'Standard Bench / Shakedown (+15% time, catches 50% bugs)', timeFrac: 0.15, catchRate: 0.5, costMult: 1.05 },
  { id: 'full_qa', label: 'Full Destructive & Env QA (+35% time, catches 90% bugs)',  timeFrac: 0.35, catchRate: 0.9, costMult: 1.25 },
];

export const BUG_SEV_OPTS: {
  id: BugSeverityKey;
  label: string;
  diffOffset: number;
  baseFrac: number;
  reworkFrac: number;
}[] = [
  { id: 'minor',        label: 'Minor Glitch (−3 Build Diff, quick tune)',     diffOffset: -3, baseFrac: 0.08, reworkFrac: 0.02 },
  { id: 'moderate',     label: 'Moderate Fault (−2 Build Diff, part rework)',  diffOffset: -2, baseFrac: 0.16, reworkFrac: 0.05 },
  { id: 'major',        label: 'Major Failure (−1 Build Diff, subsystem fix)', diffOffset: -1, baseFrac: 0.35, reworkFrac: 0.12 },
  { id: 'catastrophic', label: 'Catastrophic Flaw (+0 Build Diff, overhaul)',  diffOffset: 0,  baseFrac: 0.70, reworkFrac: 0.25 },
];

function roundTo(n: number, d = 1): number {
  const f = Math.pow(10, d);
  return Math.round(n * f) / f;
}

export function fmtDurationDays(days: number): string {
  if (days < 0.04) return `${Math.max(10, Math.round(days * 24 * 60))} min`;
  if (days < 1) return `${roundTo(days * 24, 1)} hr`;
  if (days < 60) return `${roundTo(days, 1)} d`;
  if (days < 730) return `${roundTo(days / 30, 1)} mo (${roundTo(days, 0)} d)`;
  return `${roundTo(days / 365, 2)} yr (${roundTo(days, 0)} d)`;
}

/** Official VDS pp. 107–108 Size -> Base Difficulty & Base Days */
export function sizeToDiffDays(effSize: number): { diff: number; days: number } {
  const s = Math.max(1, effSize);
  if (s <= 10) return { diff: 4, days: 1 };
  if (s <= 20) return { diff: 5, days: 2 };
  if (s <= 30) return { diff: 6, days: 5 };
  if (s <= 40) return { diff: 7, days: 10 };
  if (s <= 50) return { diff: 8, days: 20 };
  if (s <= 70) return { diff: 9, days: 50 };
  if (s <= 100) return { diff: 10, days: 100 };
  // Above 100: every x4 adds +1 Diff and +100 days (VDS p. 108)
  const steps = Math.ceil(Math.log(s / 100) / Math.log(4));
  return { diff: 10 + steps, days: 100 + steps * 100 };
}

/**
 * Official VDS pp. 107–108 Difficulty -> Base Days ladder.
 * Ensures that ANY inherent Difficulty increase (no blueprints, making from scratch,
 * cross-TL work, adverse/hazardous shop, poor tools, low skill/budget) increases
 * required crafting and debugging time proportionally!
 */
export function diffToBaseDays(diff: number): number {
  const d = Math.max(1, Math.round(diff));
  if (d === 1) return 0.125;
  if (d === 2) return 0.25;
  if (d === 3) return 0.5;
  if (d === 4) return 1;
  if (d === 5) return 2;
  if (d === 6) return 5;
  if (d === 7) return 10;
  if (d === 8) return 20;
  if (d === 9) return 50;
  if (d === 10) return 100;
  return 100 + (d - 10) * 100;
}

export function teamTimeMult(team: number): number {
  if (team <= 1) return 1.0;
  if (team === 2) return 0.7;
  if (team <= 4) return 0.5;
  if (team <= 8) return 0.4;
  if (team <= 16) return 0.3;
  if (team <= 32) return 0.2;
  if (team <= 64) return 0.1;
  if (team <= 125) return 0.08;
  if (team <= 250) return 0.06;
  if (team <= 500) return 0.04;
  if (team <= 1000) return 0.03;
  return 0.02;
}

export interface QuickCraftInput {
  massKg: number;
  tl: number;
  costCr: number;
  complexity?: 'non_mech' | 'normal' | 'complex';
  cuttingEdge?: boolean;
  label?: string;
}

export interface QuickCraftSummary {
  rawSize: number;
  maxTeam: number;
  designDiff: number;
  designDaysSolo: number;
  designDaysTeam: number;
  buildDiff: number;
  buildDaysSolo: number;
  buildDaysTeam: number;
  scratchDiff: number;
  scratchDaysSolo: number;
  scratchDaysTeam: number;
  debugDiff: number;
  debugDaysPerBug: number;
  scratchDebugDaysPerBug: number;
  prototypeCostCr: number;
}

export function calcQuickCraftSummary(p: QuickCraftInput): QuickCraftSummary {
  const massKg = Math.max(0.1, p.massKg || 1);
  const rawSize = Math.max(1, massKg / 10);
  const compMult = p.complexity === 'non_mech' ? 0.5 : p.complexity === 'complex' ? 2.0 : 1.0;
  const edgeMult = p.cuttingEdge ? 2.0 : 1.0;

  const effDesignSize = rawSize * 0.5 * compMult * edgeMult;
  const effBuildSize = rawSize * compMult * edgeMult;

  const des = sizeToDiffDays(effDesignSize);
  const bld = sizeToDiffDays(effBuildSize);
  const maxTeam = Math.max(1, Math.ceil(Math.sqrt(rawSize / 10)));
  const tMult = teamTimeMult(maxTeam);

  // Standard build (verified blueprints + ready subassemblies)
  const buildDaysSolo = bld.days;
  const buildDaysTeam = Math.max(0.125, buildDaysSolo * tMult);

  // From scratch (no blueprints +2 design/+3 build, custom parts from scratch +2 build -> ×2.5 × 1.75 time & higher Diff)
  const scratchDiff = bld.diff + 5;
  const scratchDaysSolo = diffToBaseDays(scratchDiff) * 2.5 * 1.75;
  const scratchDaysTeam = Math.max(0.5, scratchDaysSolo * tMult);

  // Debug / fix 1 moderate bug (scales with difficulty & team without exceeding full rebuild)
  const debugDiff = Math.max(3, bld.diff - 2);
  const debugDaysPerBug = Math.max(0.15, buildDaysTeam * 0.16 * (1 + Math.max(0, debugDiff - 4) * 0.04));
  const scratchDebugDaysPerBug = Math.max(0.35, scratchDaysTeam * 0.18 * (1 + Math.max(0, scratchDiff - 6) * 0.04));

  return {
    rawSize,
    maxTeam,
    designDiff: des.diff,
    designDaysSolo: des.days,
    designDaysTeam: Math.max(0.125, des.days * tMult),
    buildDiff: bld.diff,
    buildDaysSolo,
    buildDaysTeam,
    scratchDiff,
    scratchDaysSolo,
    scratchDaysTeam,
    debugDiff,
    debugDaysPerBug,
    scratchDebugDaysPerBug,
    prototypeCostCr: Math.round(Math.max(0, p.costCr || 0) * 100),
  };
}

export type GenericRow =
  | { type: 'section'; label: string }
  | { type: 'data'; label: string; value: string; accent?: boolean };

/** Build concise VDS Crafting, From-Scratch & Bug-Fix rows for any Vehicle, Weapon, Armor, or System */
export function buildCraftingBugRows(p: QuickCraftInput): GenericRow[] {
  const s = calcQuickCraftSummary(p);
  const compText =
    p.complexity === 'complex' ? 'Complex ×2' : p.complexity === 'non_mech' ? 'Static ×0.5' : 'Normal ×1';
  return [
    { type: 'section', label: 'Design, Crafting & Bug-Fix Schedule (VDS pp. 107–113)' },
    {
      type: 'data',
      label: 'VDS Craft Size & Max Specialists',
      value: `Size ${roundTo(s.rawSize, 1)} (${compText}${p.cuttingEdge ? ', Cutting-Edge ×2' : ''}) · Max ${s.maxTeam} specialist${s.maxTeam === 1 ? '' : 's'} (×${teamTimeMult(s.maxTeam)} time)`,
    },
    {
      type: 'data',
      label: 'Blueprint Design (Diff / Solo → Team)',
      value: `Diff ${s.designDiff} · ${fmtDurationDays(s.designDaysSolo)} solo${s.maxTeam > 1 ? ` → ${fmtDurationDays(s.designDaysTeam)} (${s.maxTeam}× team)` : ''}`,
    },
    {
      type: 'data',
      label: 'Standard Build (Blueprints + Parts)',
      value: `Diff ${s.buildDiff} · ${fmtDurationDays(s.buildDaysSolo)} solo${s.maxTeam > 1 ? ` → ${fmtDurationDays(s.buildDaysTeam)} (${s.maxTeam}× team)` : ''} · Proto ×100 (~${s.prototypeCostCr.toLocaleString()} Cr)`,
    },
    {
      type: 'data',
      label: 'From Scratch (No Blueprints / Raw Parts)',
      value: `Diff ${s.scratchDiff} (+5) · ${fmtDurationDays(s.scratchDaysSolo)} solo${s.maxTeam > 1 ? ` → ${fmtDurationDays(s.scratchDaysTeam)} (${s.maxTeam}× team)` : ''}`,
    },
    {
      type: 'data',
      label: 'Bug-Fix Time per Bug (VDS p. 109)',
      value: `Diff ${s.debugDiff} · ~${fmtDurationDays(s.debugDaysPerBug)}/bug (std) or ~${fmtDurationDays(s.scratchDebugDaysPerBug)}/bug (from scratch) · MoF = bugs`,
    },
  ];
}
