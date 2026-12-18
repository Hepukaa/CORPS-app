import type { STDamageClass, STHthWeapon, STRangedWeapon } from './spacetimeMath';
import { makeStId } from './spacetimeMath';

// ── 3G3 v1.1 CUSTOM WEAPON BUILDER ENGINE (Guns! Guns! Guns! pp. 78-79) ─────
// Outputs exact 3G3 intermediate physics + ready-to-equip SpaceTime / TimeLords stats.

export type G3WeaponTab = 'conventional' | 'energy' | 'railgun' | 'melee';

export type G3ActionType = 'SS' | 'B' | 'LA' | 'PA' | 'RV_SA' | 'RV_DA' | 'SA' | 'AT' | 'AT+SA' | 'AB+SA';

export interface G3ActionSpec {
  code: G3ActionType;
  label: string;
  efficiency: number; // ActionEfficiency for muzzle energy
  massMult: number; // ActionMult for receiver mass
  costMult: number; // ActionCost multiplier
  defaultRof: string;
  initMod: number;
  malfClass: string;
}

export const G3_ACTION_SPECS: Record<G3ActionType, G3ActionSpec> = {
  SS: { code: 'SS', label: 'Single Shot (SS)', efficiency: 1.0, massMult: 0.3, costMult: 0.5, defaultRof: '1/3', initMod: 0, malfClass: 'A (Very Reliable)' },
  B: { code: 'B', label: 'Bolt Action (B)', efficiency: 1.0, massMult: 0.6, costMult: 0.7, defaultRof: '1/2', initMod: 0, malfClass: 'A (Very Reliable)' },
  LA: { code: 'LA', label: 'Lever Action (LA)', efficiency: 1.0, massMult: 0.75, costMult: 1.0, defaultRof: '1/2', initMod: 0, malfClass: 'B (Reliable)' },
  PA: { code: 'PA', label: 'Pump Action (PA)', efficiency: 1.0, massMult: 0.7, costMult: 0.9, defaultRof: '1', initMod: 0, malfClass: 'B (Reliable)' },
  RV_SA: { code: 'RV_SA', label: 'Single-Action Revolver (RV)', efficiency: 0.9, massMult: 0.3, costMult: 0.5, defaultRof: '1', initMod: 1, malfClass: 'A (Very Reliable)' },
  RV_DA: { code: 'RV_DA', label: 'Double-Action Revolver (RV)', efficiency: 0.9, massMult: 0.35, costMult: 0.65, defaultRof: '3', initMod: 1, malfClass: 'A (Very Reliable)' },
  SA: { code: 'SA', label: 'Semi-Automatic (SA)', efficiency: 0.95, massMult: 0.9, costMult: 1.0, defaultRof: '4', initMod: 0, malfClass: 'B (Reliable)' },
  AT: { code: 'AT', label: 'Full-Automatic (AT)', efficiency: 0.95, massMult: 1.5, costMult: 1.0, defaultRof: 'Max', initMod: -1, malfClass: 'C (Standard Auto)' },
  'AT+SA': { code: 'AT+SA', label: 'Select-Fire (AT+SA)', efficiency: 0.95, massMult: 1.5, costMult: 1.3, defaultRof: 'Max', initMod: -1, malfClass: 'C (Standard Auto)' },
  'AB+SA': { code: 'AB+SA', label: 'Burst Select-Fire (AB+SA)', efficiency: 0.95, massMult: 1.5, costMult: 1.7, defaultRof: '3 / Max', initMod: -1, malfClass: 'C (Standard Auto)' },
};

export type G3FirearmForm = 'pistol' | 'smg' | 'rifle' | 'heavy';

export interface G3ConvInput {
  name: string;
  tl: number; // 5..15
  diamMm: number; // bore diameter in mm
  projMassG: number; // projectile mass in grams
  powderMassG: number; // propellant mass in grams
  barrelLenCm: number; // actual barrel length in cm (0 = auto base barrel)
  action: G3ActionType;
  form: G3FirearmForm;
  rounds: number;
  caseless: boolean;
  dmgClass: STDamageClass;
}

export interface G3ConvResult {
  propEnergyPerG: number;
  basePropEnergyJ: number;
  baseBarrelCm: number;
  actualBarrelCm: number;
  barrelPctDiff: number;
  muzzleEnergyJ: number;
  velocityMs: number;
  dv: number;
  receiverMassG: number;
  barrelMassG: number;
  roundMassG: number;
  clipMassKg: number;
  unloadedMassKg: number;
  loadedMassKg: number;
  totalLenCm: number;
  aimRc: number;
  dmgRc: number;
  ia: number;
  init: number;
  bulkLocs: number;
  bulkLabel: string;
  av: number;
  bp: number;
  costCr: number;
  maxRof: number;
  practicalRof: string;
  malfClass: string;
  skill: string;
  hands: string;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

function roundHalf(n: number): number {
  return Math.round(n * 2) / 2;
}

function calcRcFromVelocityAndLen(velocityMs: number, barrelCm: number, form: G3FirearmForm): { aimRc: number; dmgRc: number } {
  const dmgRc =
    velocityMs < 240 ? 1 :
    velocityMs < 380 ? 2 :
    velocityMs < 550 ? 3 :
    velocityMs < 780 ? 4 :
    velocityMs < 1050 ? 5 :
    velocityMs < 1500 ? 6 : 7;

  let aimRc =
    barrelCm < 12 ? 1 :
    barrelCm < 24 ? 2 :
    barrelCm < 40 ? 3 :
    barrelCm < 60 ? 4 :
    barrelCm < 85 ? 5 :
    barrelCm < 120 ? 6 : 7;

  if (form === 'pistol') aimRc = Math.min(3, aimRc);
  if (form === 'smg') aimRc = Math.min(4, Math.max(2, aimRc));
  return { aimRc, dmgRc };
}

function bulkLabelFromLocs(locs: number, twoHanded: boolean): string {
  if (twoHanded && locs < 3) return `S (${Math.max(2, locs)} locs, min S/loc)`;
  if (locs <= 1) return `VS (${locs} loc)`;
  if (locs <= 2) return `S (${locs} locs)`;
  if (locs <= 4) return `M (${locs} locs)`;
  if (locs <= 6) return `L (${locs} locs)`;
  return `XL (${locs} locs)`;
}

export function calcG3Conventional(inp: G3ConvInput): G3ConvResult {
  const tl = clamp(Math.round(inp.tl || 10), 5, 16);
  const diamMm = Math.max(2, Number(inp.diamMm) || 9);
  const diamCm = diamMm / 10;
  const projMassG = Math.max(0.5, Number(inp.projMassG) || 8);
  const powderMassG = Math.max(0.05, Number(inp.powderMassG) || 0.4);
  const act = G3_ACTION_SPECS[inp.action] || G3_ACTION_SPECS.SA;

  // Exact 3G3 v1.1 formulas:
  const propEnergyPerG = tl * 135; // TL * 135 J/g
  const basePropEnergyJ = powderMassG * propEnergyPerG;
  const tlActionEff =
    inp.action === 'SS' || inp.action === 'B' || inp.action === 'LA' || inp.action === 'PA'
      ? Math.min(1, 0.12 * tl)
      : Math.min(act.efficiency, 0.4 + 0.1 * Math.max(0, tl - 4));
  const baseBarrelCm = Math.max(4, (400 / tl) * Math.sqrt(powderMassG / 2) / diamCm);
  const actualBarrelCm = inp.barrelLenCm > 0 ? Math.max(3, inp.barrelLenCm) : Math.round(baseBarrelCm * 10) / 10;
  const barrelPctDiff = clamp((actualBarrelCm - baseBarrelCm) / Math.max(1, baseBarrelCm), -0.6, 1.0);

  const muzzleEnergyJ = Math.max(1, basePropEnergyJ * tlActionEff * (1 + clamp(barrelPctDiff / 2, -0.5, 0.21)));
  const dv = Math.max(1, Math.round(Math.sqrt((muzzleEnergyJ * 0.735) / diamCm)));
  const velocityMs = Math.sqrt(muzzleEnergyJ / projMassG) * 44.84;

  // Receiver & Barrel Mass
  const tlFactor = Math.max(2, 20 - tl);
  const receiverMassG = Math.pow(basePropEnergyJ, 0.63) * tlFactor * act.massMult;
  const barrelMassG = actualBarrelCm * Math.sqrt(muzzleEnergyJ) * tlFactor * 0.1;

  // Complete cartridge & magazine mass
  const caseMult = inp.caseless ? 1.08 : 1.55;
  const roundMassG = (projMassG + powderMassG) * caseMult;
  const rounds = Math.max(1, Math.round(inp.rounds || 1));
  const clipMassG = rounds * roundMassG * 1.18;
  const clipMassKg = Math.round((clipMassG / 1000) * 100) / 100;

  const stockMassG = inp.form === 'pistol' ? 120 : inp.form === 'smg' ? 450 : inp.form === 'rifle' ? 750 : 1600;
  const unloadedMassKg = Math.max(0.15, Math.round(((receiverMassG + barrelMassG + stockMassG) / 1000) * 100) / 100);
  const loadedMassKg = Math.round((unloadedMassKg + clipMassKg) * 100) / 100;

  const extraLenCm = inp.form === 'pistol' ? 8 : inp.form === 'smg' ? 28 : inp.form === 'rifle' ? 40 : 52;
  const totalLenCm = Math.round((actualBarrelCm + extraLenCm) * 10) / 10;
  const bulkLocs = Math.max(1, Math.ceil(totalLenCm / 15));
  const twoHanded = inp.form !== 'pistol';

  const { aimRc, dmgRc } = calcRcFromVelocityAndLen(velocityMs, actualBarrelCm, inp.form);
  const av = Math.max(3, Math.round(Math.pow(muzzleEnergyJ, 0.15) * (tlFactor / 3)));
  const bp = Math.max(4, Math.round(unloadedMassKg * 4 + 3));

  const ia =
    (barrelPctDiff >= 0.25 ? 1 : barrelPctDiff <= -0.35 ? -1 : 0) +
    (tl >= 13 ? 1 : 0);
  const init =
    (inp.form === 'pistol' ? 2 : inp.form === 'smg' ? 0 : inp.form === 'rifle' ? -1 : -3) +
    act.initMod -
    (totalLenCm > 105 ? 1 : 0);

  const typeCostMult =
    inp.form === 'pistol' ? 1.0 :
    inp.form === 'smg' ? 1.15 :
    inp.form === 'rifle' ? 1.1 : 1.5;
  const costCr = Math.max(25, Math.round(((dv * dv) / 5 + 100) * act.costMult * typeCostMult * (inp.caseless ? 1.15 : 1)));

  const maxRof = Math.max(1, Math.round(10 / Math.pow(Math.max(0.001, roundMassG / 1000), 0.2)));
  const practicalRof =
    act.code === 'AT' || act.code === 'AT+SA'
      ? `${maxRof}`
      : act.code === 'AB+SA'
        ? `3 / ${maxRof}`
        : act.defaultRof;

  const skill =
    inp.form === 'pistol' ? 'Pistol' :
    inp.form === 'smg' ? 'Submachinegun' :
    inp.form === 'rifle' ? 'Rifle' : 'Heavy Weapons';

  return {
    propEnergyPerG,
    basePropEnergyJ: Math.round(basePropEnergyJ),
    baseBarrelCm: Math.round(baseBarrelCm * 10) / 10,
    actualBarrelCm: Math.round(actualBarrelCm * 10) / 10,
    barrelPctDiff: Math.round(barrelPctDiff * 1000) / 10,
    muzzleEnergyJ: Math.round(muzzleEnergyJ),
    velocityMs: Math.round(velocityMs),
    dv,
    receiverMassG: Math.round(receiverMassG),
    barrelMassG: Math.round(barrelMassG),
    roundMassG: Math.round(roundMassG * 10) / 10,
    clipMassKg,
    unloadedMassKg,
    loadedMassKg,
    totalLenCm,
    aimRc,
    dmgRc,
    ia,
    init,
    bulkLocs,
    bulkLabel: bulkLabelFromLocs(bulkLocs, twoHanded),
    av,
    bp,
    costCr,
    maxRof,
    practicalRof,
    malfClass: act.malfClass,
    skill,
    hands: twoHanded ? '2H' : '1H',
  };
}

// ── LASERS & PARTICLE BEAMS (3G3 v1.1) ──────────────────────────────────────

export type G3EnergyKind = 'laser' | 'pbeam';
export type G3PowerStorage = 'capacitor' | 'superconductor' | 'battery';

export interface G3EnergyInput {
  name: string;
  kind: G3EnergyKind;
  tl: number; // laser >= 9, pbeam >= 12
  beamEnergyJ: number; // delivered beam energy in Joules
  apertureMm: number; // 0 = auto minimum
  shots: number;
  storage: G3PowerStorage;
  folds: number; // 0..3 optical/beam folds
  stunMode: boolean;
  form: 'pistol' | 'rifle' | 'heavy';
}

export interface G3EnergyResult {
  minDiamMm: number;
  actualDiamMm: number;
  efficiencyPct: number;
  storagePerShotJ: number;
  storageDensityJg: number;
  storageMassPerShotG: number;
  cellMassKg: number;
  emitterMassKg: number;
  loadedMassKg: number;
  totalLenCm: number;
  dv: number;
  stunDv: number;
  aimRc: number;
  dmgRc: number;
  ia: number;
  init: number;
  bulkLocs: number;
  bulkLabel: string;
  av: number;
  bp: number;
  costCr: number;
  warnings: string[];
}

export function calcG3Energy(inp: G3EnergyInput): G3EnergyResult {
  const warnings: string[] = [];
  const tl = clamp(Math.round(inp.tl || 13), 8, 16);
  const E = Math.max(50, Number(inp.beamEnergyJ) || 1000);
  const folds = clamp(Math.round(inp.folds || 0), 0, 3);
  const shots = Math.max(1, Math.round(inp.shots || 20));

  const effPct =
    inp.kind === 'laser'
      ? Math.max(5, (tl - 7) * 5)
      : Math.max(5, (tl - 10) * 5);

  if (inp.kind === 'pbeam' && tl < 11) {
    warnings.push('Particle Beams require TL 11+ for viable conversion efficiency.');
  }

  const rawMinDiam =
    inp.kind === 'laser'
      ? Math.max(5, roundHalf(Math.sqrt(Math.pow(E, 0.9) / 31416) * 20))
      : Math.max(5, roundHalf(Math.sqrt(Math.pow(E, 0.9) / 314160) * 10));

  const actualDiamMm = inp.apertureMm > 0 ? Math.max(rawMinDiam, Number(inp.apertureMm)) : rawMinDiam;
  const dv = Math.max(1, Math.round(Math.sqrt((E * 0.735) / (actualDiamMm / 10))));
  const stunDv = Math.max(1, Math.round(Math.sqrt(E * 0.735)));

  const storagePerShotJ = E / (effPct / 100);
  let storageDensityJg = 100;
  if (inp.storage === 'capacitor') {
    storageDensityJg = Math.max(0.4, (tl - 7) * 0.4);
  } else if (inp.storage === 'superconductor') {
    if (tl < 13) {
      warnings.push('Superconductor loops require TL 13+ (falling back to minimum density).');
    }
    storageDensityJg = tl >= 13 ? (tl - 12) * 125 : 25;
  } else {
    // Batteries: ((TL-7)/2)*(TL-8)*100 + 100 J/g
    storageDensityJg = Math.max(100, ((tl - 7) / 2) * Math.max(0, tl - 8) * 100 + 100);
  }

  const storageMassPerShotG = storagePerShotJ / storageDensityJg;
  const cellMassKg = Math.round(((storageMassPerShotG * shots * 1.15) / 1000) * 100) / 100;

  const foldMult = Math.pow(1.1, folds);
  const baseEmitterG =
    (inp.kind === 'laser' ? Math.pow(E, 0.6) * (20 - tl) * 1.4 : Math.pow(E, 0.62) * (22 - tl) * 2.1);
  const emitterMassKg = Math.max(0.4, Math.round(((baseEmitterG * foldMult) / 1000) * 100) / 100);
  const loadedMassKg = Math.round((emitterMassKg + cellMassKg) * 100) / 100;

  const unfoldedLenCm = Math.max(20, (inp.kind === 'laser' ? 35 : 55) + Math.pow(E, 0.35) * 2.2);
  const totalLenCm = Math.round((unfoldedLenCm / Math.pow(1.4, folds)) * 10) / 10;
  const bulkLocs = Math.max(1, Math.ceil(totalLenCm / 15));
  const twoHanded = inp.form !== 'pistol';

  const aimRc = inp.form === 'pistol' ? 3 : inp.form === 'rifle' ? 5 : 6;
  const dmgRc = inp.kind === 'laser' ? Math.min(7, aimRc + 1) : aimRc;
  const ia = inp.kind === 'laser' ? 2 : 1;
  const init = inp.form === 'pistol' ? 2 : inp.form === 'rifle' ? -1 : -3;
  const av = Math.max(4, Math.round(Math.pow(E, 0.14) * ((20 - tl) / 3) + 2));
  const bp = Math.max(5, Math.round(emitterMassKg * 4 + 3));

  const baseCost = inp.kind === 'laser' ? (dv * dv) / 3 + 300 : (dv * dv) / 2 + 1000;
  const costCr = Math.round(baseCost * foldMult);

  return {
    minDiamMm: rawMinDiam,
    actualDiamMm,
    efficiencyPct: effPct,
    storagePerShotJ: Math.round(storagePerShotJ),
    storageDensityJg: Math.round(storageDensityJg * 10) / 10,
    storageMassPerShotG: Math.round(storageMassPerShotG * 10) / 10,
    cellMassKg,
    emitterMassKg,
    loadedMassKg,
    totalLenCm,
    dv,
    stunDv,
    aimRc,
    dmgRc,
    ia,
    init,
    bulkLocs,
    bulkLabel: bulkLabelFromLocs(bulkLocs, twoHanded),
    av,
    bp,
    costCr,
    warnings,
  };
}

// ── RAILGUNS (3G3 v1.1) ─────────────────────────────────────────────────────

export interface G3RailgunInput {
  name: string;
  tl: number; // >= 11
  muzzleEnergyJ: number;
  diamMm: number; // 0 = auto min
  projMassG: number;
  shots: number;
  form: 'rifle' | 'heavy';
}

export interface G3RailgunResult {
  minDiamMm: number;
  actualDiamMm: number;
  efficiencyPct: number;
  velocityMs: number;
  dv: number;
  accelMassKg: number;
  powerCellMassKg: number;
  ammoMassKg: number;
  loadedMassKg: number;
  totalLenCm: number;
  aimRc: number;
  dmgRc: number;
  ia: number;
  init: number;
  bulkLocs: number;
  bulkLabel: string;
  av: number;
  bp: number;
  costCr: number;
}

export function calcG3Railgun(inp: G3RailgunInput): G3RailgunResult {
  const tl = clamp(Math.round(inp.tl || 13), 9, 16);
  const E = Math.max(200, Number(inp.muzzleEnergyJ) || 4000);
  const projMassG = Math.max(0.5, Number(inp.projMassG) || 6);
  const shots = Math.max(1, Math.round(inp.shots || 20));

  const minDiamMm = Math.max(2, Math.round((Math.pow(E, 0.4) / 50) * 10) / 10);
  const actualDiamMm = inp.diamMm > 0 ? Math.max(minDiamMm, Number(inp.diamMm)) : minDiamMm;
  const dv = Math.max(1, Math.round(Math.sqrt((E * 0.735) / (actualDiamMm / 10))));
  const velocityMs = Math.round(Math.sqrt(E / projMassG) * 44.84);

  const effPct = Math.max(5, (tl - 7) * 5);
  const accelMassG = (Math.sqrt(E) * 300) / Math.max(1, tl - 7);
  const accelMassKg = Math.max(0.8, Math.round((accelMassG / 1000) * 100) / 100);

  const battDensityJg = Math.max(100, ((tl - 7) / 2) * Math.max(0, tl - 8) * 100 + 100);
  const powerCellMassKg = Math.round((((E / (effPct / 100)) * shots) / battDensityJg / 1000) * 100) / 100;
  const ammoMassKg = Math.round(((projMassG * shots * 1.15) / 1000) * 100) / 100;
  const loadedMassKg = Math.round((accelMassKg + powerCellMassKg + ammoMassKg) * 100) / 100;

  const totalLenCm = Math.round((75 + Math.sqrt(E) * 0.65) * 10) / 10;
  const bulkLocs = Math.max(3, Math.ceil(totalLenCm / 15));
  const aimRc = inp.form === 'rifle' ? 6 : 7;
  const dmgRc = velocityMs >= 1500 ? 7 : 6;
  const ia = 2;
  const init = inp.form === 'rifle' ? -2 : -4;
  const av = Math.max(6, Math.round(Math.pow(E, 0.15) * ((20 - tl) / 3) + 2));
  const bp = Math.max(8, Math.round(accelMassKg * 4 + 4));
  const costCr = Math.round((dv * dv) / 4 + 300);

  return {
    minDiamMm,
    actualDiamMm,
    efficiencyPct: effPct,
    velocityMs,
    dv,
    accelMassKg,
    powerCellMassKg,
    ammoMassKg,
    loadedMassKg,
    totalLenCm,
    aimRc,
    dmgRc,
    ia,
    init,
    bulkLocs,
    bulkLabel: bulkLabelFromLocs(bulkLocs, true),
    av,
    bp,
    costCr,
  };
}

// ── MELEE WEAPONS (3G3 v1.1) ────────────────────────────────────────────────

export type G3MeleeKind = 'lash' | 'improvised' | 'thrust' | 'balanced_cut' | 'unbalanced_cut';
export type G3MeleeDamageModeType = 'auto' | 'cut' | 'puncture' | 'blunt' | 'entangle';

export const G3_MELEE_K: Record<
  G3MeleeKind,
  {
    label: string;
    k: number;
    defaultClass: STDamageClass;
    defaultSkill: string;
    defaultDmgType: 'cut' | 'puncture' | 'blunt' | 'entangle';
    baseLimit: number;
  }
> = {
  lash: { label: 'Lash / Whip (K=3)', k: 3, defaultClass: 'III', defaultSkill: 'Melee Weapon', defaultDmgType: 'entangle', baseLimit: 8 },
  improvised: { label: 'Improvised / Club (K=5)', k: 5, defaultClass: 'IV', defaultSkill: 'Melee Weapon', defaultDmgType: 'blunt', baseLimit: 10 },
  thrust: { label: 'Thrusting / Spear / Dagger (K=7)', k: 7, defaultClass: 'I', defaultSkill: 'Knife', defaultDmgType: 'puncture', baseLimit: 12 },
  balanced_cut: { label: 'Balanced Cut / Sword (K=8)', k: 8, defaultClass: 'I', defaultSkill: 'Sword', defaultDmgType: 'cut', baseLimit: 10 },
  unbalanced_cut: { label: 'Unbalanced Cut / Axe / Mace (K=9)', k: 9, defaultClass: 'II', defaultSkill: 'Melee Weapon', defaultDmgType: 'cut', baseLimit: 8 },
};

export interface G3MeleeInput {
  name: string;
  tl: number; // 1..15 (typical <= 7)
  lenCm: number;
  massKg: number;
  kind: G3MeleeKind;
  dmgClass: STDamageClass;
  hands: '1H' | '1/2H' | '2H';
  skill?: string;
  balance?: number; // 0..3 (-Init mass concentration)
  primaryDmgType?: G3MeleeDamageModeType;
  secondaryEnabled?: boolean;
  secondaryKind?: G3MeleeKind;
  secondaryDmgClass?: STDamageClass;
  secondaryDmgType?: G3MeleeDamageModeType;
  strSystem?: 'corps' | 'spacetime';
  charStr?: number;
  useOneHanded?: boolean;
  useTwoHandedBonus?: boolean;
}

export interface G3MeleeResult {
  kFactor: number;
  kFactorSecondary?: number;
  dv: number;
  dvSecondary?: number;
  corpsDv1: number;
  corpsDv2?: number;
  av: number;
  bp: number;
  costCr: number;
  ia: number;
  init: number;
  initSecondary?: number;
  corpsInit1: number;
  corpsInit2?: number;
  bulkLocs: number;
  massXLocs: number;
  baseLimit: number;
  baseHandedness: '1H (Normal)' | '2H (Normal)';
  strSystem: 'corps' | 'spacetime';
  checkStr: number;
  strLimit: number;
  reqStr1H: number;
  oneHUnlocked: boolean;
  weakRequires2H: boolean;
  effectiveHands: '1H' | '1/2H' | '2H';
  combinedDmgType: string;
  corpsDmgType: string;
  modeLabels: string;
  bulkLabel: string;
  skill: string;
  lengthM: number;
}

function g3MeleeInitOf(m: number): number {
  const t = [0.5, 1, 3, 10, 20, 40, 80, 160];
  for (let i = 0; i < 8; i++) if (m <= t[i]) return 4 - i;
  return -4 - Math.floor(Math.log2(m / 160));
}

function g3MeleeDmgLabel(t: 'cut' | 'puncture' | 'blunt' | 'entangle'): string {
  switch (t) {
    case 'cut':
      return 'Cut';
    case 'puncture':
      return 'Puncture';
    case 'blunt':
      return 'Blunt';
    case 'entangle':
      return 'Entangle';
  }
}

export function calcG3Melee(inp: G3MeleeInput): G3MeleeResult {
  const tl = clamp(Math.round(inp.tl || 5), 1, 15);
  const lenCm = Math.max(10, Number(inp.lenCm) || 85);
  const massKg = Math.max(0.1, Number(inp.massKg) || 1.2);
  const meta = G3_MELEE_K[inp.kind] || G3_MELEE_K.balanced_cut;
  const balance = clamp(Math.round(inp.balance ?? 1), 0, 3);

  // Exact 3G3 p. 67 Locations & Mass×Locations
  const bulkLocs = Math.max(1, Math.ceil(lenCm / 15));
  const rawMassXLocs = massKg * bulkLocs;
  const massXLocs = Math.round(rawMassXLocs * 10) / 10;

  // Base normal-human handedness (3G3 p. 67)
  const baseLimit = meta.baseLimit;
  const isBaseOneH = rawMassXLocs < baseLimit;
  const baseHandedness: '1H (Normal)' | '2H (Normal)' = isBaseOneH ? '1H (Normal)' : '2H (Normal)';

  // Character STR handedness check
  const strSystem: 'corps' | 'spacetime' = inp.strSystem === 'corps' ? 'corps' : 'spacetime';
  const normStr = strSystem === 'corps' ? 5 : 10;
  const checkStr = Math.max(1, Math.round(inp.charStr ?? normStr));
  const rawStrLimit = baseLimit * Math.pow(checkStr / normStr, 2);
  const strLimit = Math.round(rawStrLimit * 10) / 10;
  const reqStr1H = Math.max(1, Math.ceil(normStr * Math.sqrt(Math.max(0.01, rawMassXLocs) / baseLimit)));
  const oneHUnlocked = !isBaseOneH && checkStr > normStr && rawMassXLocs < rawStrLimit;
  const weakRequires2H = isBaseOneH && rawMassXLocs >= rawStrLimit;
  const using1HOverride = oneHUnlocked && Boolean(inp.useOneHanded);
  const using2HBonus = isBaseOneH && !weakRequires2H && Boolean(inp.useTwoHandedBonus);

  const effectiveHands: '1H' | '1/2H' | '2H' = !isBaseOneH
    ? using1HOverride
      ? '1H'
      : '2H'
    : weakRequires2H
      ? '2H'
      : using2HBonus
        ? '2H'
        : inp.hands === '2H'
          ? '1/2H'
          : inp.hands;

  // Primary attack mode
  const dmgType1 =
    inp.primaryDmgType && inp.primaryDmgType !== 'auto'
      ? inp.primaryDmgType
      : meta.defaultDmgType;
  const baseDv1 = Math.max(1, Math.round(Math.pow(rawMassXLocs, 0.25) * meta.k));
  const dv = using2HBonus ? Math.max(1, Math.round(baseDv1 * 1.5)) : baseDv1;
  const initMult1 = dmgType1 === 'puncture' ? 10 : 20;
  const baseInit1 = g3MeleeInitOf(rawMassXLocs * initMult1) - balance;
  const init = using2HBonus ? baseInit1 + 1 : baseInit1;
  const corpsDv1 = Math.round(dv / 4) - 1;
  const corpsInit1 = Math.ceil(init / 2);

  // Optional secondary attack mode
  const hasSecondary = Boolean(inp.secondaryEnabled);
  const secMeta = hasSecondary ? G3_MELEE_K[inp.secondaryKind || 'thrust'] || G3_MELEE_K.thrust : null;
  const dmgType2 =
    hasSecondary && secMeta
      ? inp.secondaryDmgType && inp.secondaryDmgType !== 'auto'
        ? inp.secondaryDmgType
        : secMeta.defaultDmgType
      : null;
  const baseDv2 = hasSecondary && secMeta ? Math.max(1, Math.round(Math.pow(rawMassXLocs, 0.25) * secMeta.k)) : undefined;
  const dvSecondary = baseDv2 !== undefined ? (using2HBonus ? Math.max(1, Math.round(baseDv2 * 1.5)) : baseDv2) : undefined;
  const initMult2 = dmgType2 ? (dmgType2 === 'puncture' ? 10 : 20) : null;
  const baseInit2 = initMult2 !== null ? g3MeleeInitOf(rawMassXLocs * initMult2) - balance : undefined;
  const initSecondary = baseInit2 !== undefined ? (using2HBonus ? baseInit2 + 1 : baseInit2) : undefined;
  const corpsDv2 = dvSecondary !== undefined ? Math.round(dvSecondary / 4) - 1 : undefined;
  const corpsInit2 = initSecondary !== undefined ? Math.ceil(initSecondary / 2) : undefined;

  const av = Math.max(2, Math.ceil((massKg / Math.max(0.3, lenCm / 100)) * 3 * Math.sqrt(tl)));
  const bp = Math.max(2, Math.round(massKg * 5));
  const maxBaseDv = Math.max(baseDv1, baseDv2 || 0);
  const costCr = Math.max(2, maxBaseDv * maxBaseDv);
  const ia = inp.kind === 'balanced_cut' ? 1 : inp.kind === 'improvised' ? -1 : 0;

  const lbl1 = g3MeleeDmgLabel(dmgType1);
  const lbl2 = dmgType2 ? g3MeleeDmgLabel(dmgType2) : null;
  const modeLabels = lbl2 ? `${lbl1} / ${lbl2}` : lbl1;
  const combinedDmgType = modeLabels;
  const corpsDmgType =
    dmgType1 === 'blunt' && (!dmgType2 || dmgType2 === 'blunt')
      ? `Combination (${modeLabels})`
      : `Lethal (${modeLabels})`;

  return {
    kFactor: meta.k,
    kFactorSecondary: secMeta?.k,
    dv,
    dvSecondary,
    corpsDv1,
    corpsDv2,
    av,
    bp,
    costCr,
    ia,
    init,
    initSecondary,
    corpsInit1,
    corpsInit2,
    bulkLocs,
    massXLocs,
    baseLimit,
    baseHandedness,
    strSystem,
    checkStr,
    strLimit,
    reqStr1H,
    oneHUnlocked,
    weakRequires2H,
    effectiveHands,
    combinedDmgType,
    corpsDmgType,
    modeLabels,
    bulkLabel: bulkLabelFromLocs(bulkLocs, effectiveHands === '2H'),
    skill: inp.skill || meta.defaultSkill,
    lengthM: Math.round((lenCm / 100) * 100) / 100,
  };
}

// ── READY-TO-EQUIP SPACETIME / TIMELORDS CONVERTERS ─────────────────────────

export function g3ConvToSTRanged(inp: G3ConvInput, res: G3ConvResult): STRangedWeapon {
  return {
    id: makeStId('g3r'),
    name: inp.name.trim() || `${inp.diamMm}mm Custom ${inp.form.toUpperCase()}`,
    caliber: `${inp.diamMm}mm (${inp.projMassG}g${inp.caseless ? ' CL' : ''})`,
    aimRc: res.aimRc,
    dmgRc: res.dmgRc,
    dv: res.dv,
    dmgClass: inp.dmgClass,
    ia: res.ia,
    init: res.init,
    skill: res.skill,
    massKg: res.loadedMassKg,
    size: res.bulkLabel,
    tl: inp.tl,
    costCr: res.costCr,
    shots: inp.rounds,
    loaded: inp.rounds,
    act: inp.action.replace('_SA', '').replace('_DA', ''),
    maxShots: res.practicalRof,
    hands: res.hands,
    clipMassKg: res.clipMassKg,
    av: res.av,
    bp: res.bp,
    equipped: true,
    carryState: 'equipped',
    notes: `3G3 Custom · ${res.muzzleEnergyJ} J · ${res.velocityMs} m/s · Bbl ${res.actualBarrelCm}cm · ${res.malfClass}`,
  };
}

export function g3EnergyToSTRanged(inp: G3EnergyInput, res: G3EnergyResult): STRangedWeapon {
  const kindLbl = inp.kind === 'laser' ? 'Laser' : 'Particle Beam';
  return {
    id: makeStId('g3e'),
    name: inp.name.trim() || `${res.actualDiamMm}mm Custom ${kindLbl}`,
    caliber: `${res.actualDiamMm}mm ${kindLbl}`,
    aimRc: res.aimRc,
    dmgRc: res.dmgRc,
    dv: inp.stunMode ? res.stunDv : res.dv,
    dmgClass: inp.stunMode ? 'V' : 'I',
    ia: res.ia,
    init: res.init,
    skill: 'Energy Weapons',
    massKg: res.loadedMassKg,
    size: res.bulkLabel,
    tl: inp.tl,
    costCr: res.costCr,
    shots: inp.shots,
    loaded: inp.shots,
    act: 'SA',
    maxShots: '4',
    hands: inp.form === 'pistol' ? '1H' : '2H',
    clipMassKg: res.cellMassKg,
    av: res.av,
    bp: res.bp,
    equipped: true,
    carryState: 'equipped',
    notes: `3G3 ${kindLbl} · ${inp.beamEnergyJ} J · Eff ${res.efficiencyPct}% · ${inp.storage} · Stun ${res.stunDv}V`,
  };
}

export function g3RailgunToSTRanged(inp: G3RailgunInput, res: G3RailgunResult): STRangedWeapon {
  return {
    id: makeStId('g3g'),
    name: inp.name.trim() || `${res.actualDiamMm}mm Custom Railgun`,
    caliber: `${res.actualDiamMm}mm Rail (${inp.projMassG}g)`,
    aimRc: res.aimRc,
    dmgRc: res.dmgRc,
    dv: res.dv,
    dmgClass: 'I',
    ia: res.ia,
    init: res.init,
    skill: inp.form === 'rifle' ? 'Rifle' : 'Heavy Weapons',
    massKg: res.loadedMassKg,
    size: res.bulkLabel,
    tl: inp.tl,
    costCr: res.costCr,
    shots: inp.shots,
    loaded: inp.shots,
    act: 'SA',
    maxShots: '2',
    hands: '2H',
    clipMassKg: Math.round((res.powerCellMassKg + res.ammoMassKg) * 100) / 100,
    av: res.av,
    bp: res.bp,
    equipped: true,
    carryState: 'equipped',
    notes: `3G3 Railgun · ${inp.muzzleEnergyJ} J · ${res.velocityMs} m/s · Eff ${res.efficiencyPct}%`,
  };
}

export function g3MeleeToSTHth(inp: G3MeleeInput, res: G3MeleeResult): STHthWeapon {
  return {
    id: makeStId('g3m'),
    name: inp.name.trim() || `Custom ${G3_MELEE_K[inp.kind].label.split(' (')[0]}`,
    dv: res.dv,
    dmgClass: inp.dmgClass,
    dvSecondary: res.dvSecondary,
    dmgClassSecondary: res.dvSecondary !== undefined ? inp.secondaryDmgClass || 'I' : undefined,
    ia: res.ia,
    init: res.init,
    initSecondary: res.initSecondary,
    modeLabels: res.dvSecondary !== undefined ? res.modeLabels : undefined,
    skill: res.skill,
    massKg: inp.massKg,
    size: res.bulkLabel,
    lengthM: res.lengthM,
    tl: inp.tl,
    costCr: res.costCr,
    hands: res.effectiveHands,
    av: res.av,
    bp: res.bp,
    equipped: true,
    carryState: 'equipped',
    notes: `3G3 Melee · ${res.modeLabels} · K=${res.kFactor}${res.kFactorSecondary ? `/${res.kFactorSecondary}` : ''} · ${inp.lenCm}cm · Base ${res.baseHandedness}${res.oneHUnlocked && inp.useOneHanded ? ` (1H Unlocked @ STR ${res.checkStr})` : ''}`,
  };
}
