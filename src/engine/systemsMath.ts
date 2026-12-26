import { type CalcResult, type OutputRow, r, signed, massFmt } from './weaponMath.ts';
import { calcArmorClothingSize, calcShieldDualSize } from './itemSizeMath.ts';
import {
  PLANT_TIERS,
  FUEL_TYPES,
  SPECIAL_PLANT_OPTS,
  MATERIAL_CLASSES,
  type PlantTierKey,
  type FuelTypeKey,
  type SpecialPlantKey,
  type MaterialClassKey,
  vdsArmorAv10mm,
  vdsStructAv10mm,
} from './vehicleMath.ts';

import {
  TIME_MOD_OPTS,
  TOOLS_QUALITY_OPTS,
  WORK_ENV_OPTS,
  SOURCING_OPTS,
  PRECISION_OPTS,
  QA_OPTS,
  BUG_SEV_OPTS,
  type TimeModKey,
  type ToolsQualityKey,
  type WorkEnvKey,
  type SourcingModeKey,
  type CraftPrecisionKey,
  type TestingRigorKey,
  type BugSeverityKey,
  sizeToDiffDays,
  diffToBaseDays,
  teamTimeMult,
  fmtDurationDays,
  buildCraftingBugRows,
} from './craftingSummary.ts';

export type {
  TimeModKey,
  ToolsQualityKey,
  WorkEnvKey,
  SourcingModeKey,
  CraftPrecisionKey,
  TestingRigorKey,
  BugSeverityKey,
};

export {
  TIME_MOD_OPTS,
  TOOLS_QUALITY_OPTS,
  WORK_ENV_OPTS,
  SOURCING_OPTS,
  PRECISION_OPTS,
  QA_OPTS,
  BUG_SEV_OPTS,
};

export type SystemSubTab =
  | 'explosion'
  | 'armor'
  | 'veh_weapon'
  | 'crafting'
  | 'power_plant'
  | 'train'
  | 'ai_comp'
  | 'building'
  | 'veh_combat';

export type BugSeverity = 'minor' | 'moderate' | 'major' | 'catastrophic';

export interface AttachedBug {
  id: string;
  table: string;
  severity: BugSeverity;
  text: string;
  fixed?: boolean;
}

// ============================================================================
// 1. EXPLOSIONS, BLAST AREAS, FRAGMENTATION & SHAPED CHARGES
//    Official CORPS v1.0 p. 70 & 3G3 v1.1 pp. 24–25
// ============================================================================
export interface ExplosionInput {
  tl: number;
  explosiveType: 'black_powder' | 'tnt' | 'pulverite' | 'custom_3g3';
  massKg: number;
  warheadDiaMm: number;
  environment: 'air' | 'underwater' | 'vacuum';
  fuseType: 'impact' | 'timed' | 'proximity' | 'remote';
  tamped: boolean;
  enclosedWalls: number; // 0 = open, 1 = 1 wall, 2+ = enclosed (+1 DV/step bouncing)
  shapedCharge: boolean;
  selfForging: boolean;
  fragEnabled: boolean;
  fragSizeMm: 2 | 4 | 6 | 8 | 10;
  smokeGasMode: boolean;
  targetArmor: 'none' | 'torso' | 'full';
}

export const DEFAULT_EXPLOSION: ExplosionInput = {
  tl: 10,
  explosiveType: 'tnt',
  massKg: 1.0,
  warheadDiaMm: 60,
  environment: 'air',
  fuseType: 'timed',
  tamped: false,
  enclosedWalls: 0,
  shapedCharge: false,
  selfForging: false,
  fragEnabled: false,
  fragSizeMm: 4,
  smokeGasMode: false,
  targetArmor: 'none',
};

export const EXPLOSION_PRESETS: { name: string; input: ExplosionInput }[] = [
  { name: 'Frag Grenade (0.15 kg)', input: { ...DEFAULT_EXPLOSION, tl: 10, massKg: 0.15, warheadDiaMm: 60, fragEnabled: true, fragSizeMm: 4, fuseType: 'timed' } },
  { name: '1 kg TNT Satchel', input: { ...DEFAULT_EXPLOSION, tl: 9, massKg: 1.0, warheadDiaMm: 100, fuseType: 'remote' } },
  { name: 'RPG-7 HEAT (85mm)', input: { ...DEFAULT_EXPLOSION, tl: 10, massKg: 0.75, warheadDiaMm: 85, shapedCharge: true, fuseType: 'impact' } },
  { name: '155mm Artillery HE', input: { ...DEFAULT_EXPLOSION, tl: 10, massKg: 6.8, warheadDiaMm: 155, fragEnabled: true, fragSizeMm: 8, fuseType: 'proximity' } },
  { name: 'Depth Charge (100 kg Water)', input: { ...DEFAULT_EXPLOSION, tl: 9, massKg: 100, warheadDiaMm: 450, environment: 'underwater', fuseType: 'proximity' } },
  { name: 'TL13 Pulverite Charge', input: { ...DEFAULT_EXPLOSION, tl: 13, explosiveType: 'pulverite', massKg: 2.0, warheadDiaMm: 120, tamped: true, fuseType: 'remote' } },
  { name: 'Smoke Grenade (150cc)', input: { ...DEFAULT_EXPLOSION, tl: 10, massKg: 0.15, warheadDiaMm: 60, smokeGasMode: true, fuseType: 'timed' } },
];

const CORPS_STEPS = [
  { step: 0, label: '0 m (Contact)', distM: 0.5 },
  { step: 1, label: '1 m', distM: 1 },
  { step: 2, label: '2–4 m', distM: 3 },
  { step: 3, label: '5–9 m', distM: 7 },
  { step: 4, label: '10–16 m', distM: 13 },
  { step: 5, label: '17–25 m', distM: 21 },
  { step: 6, label: '26–36 m', distM: 31 },
  { step: 7, label: '37–49 m', distM: 43 },
  { step: 8, label: '50–64 m', distM: 57 },
  { step: 9, label: '65–81 m', distM: 73 },
  { step: 10, label: '82–100 m', distM: 91 },
  { step: 11, label: '101–121 m', distM: 111 },
  { step: 12, label: '122–144 m', distM: 133 },
  { step: 13, label: '145–169 m', distM: 157 },
];

const FRAG_BASE_60MM: Record<number, number> = { 2: 2500, 4: 700, 6: 300, 8: 150, 10: 100 };

export function calcExplosion(v: ExplosionInput): CalcResult {
  const tl = Math.max(1, Math.min(19, Math.round(v.tl || 10)));
  const massKg = Math.max(0.001, v.massKg || 0.25);
  const volCc = massKg * 1000; // sg ~1.0 standard explosive filler (3G3 p. 24)
  const warnings: string[] = [];
  const outliers: string[] = [];
  const rows: OutputRow[] = [];

  // CORPS v1.0 p. 70 base DV per 0.25 kg
  const corpsUnitDv =
    v.explosiveType === 'black_powder' ? 2 :
    v.explosiveType === 'tnt' ? 5 :
    v.explosiveType === 'pulverite' ? 7 :
    Math.max(1, Math.round(Math.sqrt((250 * tl * 135) / 40) / 15));

  if (v.explosiveType === 'tnt' && tl < 9) warnings.push('TNT / high explosives normally require TL 9+ (CORPS p. 70).');
  if (v.explosiveType === 'pulverite' && tl < 13) warnings.push('Pulverite normally requires TL 13+ (CORPS p. 70).');
  if (v.selfForging && tl < 11) warnings.push('Self-Forging Warheads require TL 11+ (3G3 p. 25).');

  // CORPS v1.0 p. 70: quadrupling mass doubles DV => DV = unitDV * sqrt(massKg / 0.25)
  const corpsContactRaw = corpsUnitDv * Math.sqrt(massKg / 0.25);
  const corpsContact = Math.floor(corpsContactRaw);
  const tampedTargetDv = v.tamped ? Math.floor(corpsContactRaw * 2) : corpsContact;
  const tampedOtherDv = v.tamped ? Math.floor(corpsContactRaw * 0.5) : corpsContact;
  const armorSoakMult = v.targetArmor === 'full' ? 0.5 : v.targetArmor === 'torso' ? 0.25 : 1.0;

  // 3G3 pp. 24–25 exact physics
  const jPerG =
    v.explosiveType === 'black_powder' ? 5 * 135 :
    v.explosiveType === 'tnt' ? 9 * 135 :
    v.explosiveType === 'pulverite' ? 13 * 135 :
    tl * 135;
  const energyJ = volCc * jPerG;
  const dv3g3Contact = Math.sqrt(energyJ / 40);
  const minReliableDiaMm = (20 - tl) * (10 / tl) * 2;
  if (v.warheadDiaMm > 0 && v.warheadDiaMm < minReliableDiaMm && !v.smokeGasMode) {
    warnings.push(`Warhead diameter (${v.warheadDiaMm} mm) is below TL ${tl} reliable HE minimum (${r(minReliableDiaMm, 1)} mm): 10% dud chance (3G3 p. 24).`);
  }

  // Environment physics (CORPS p. 70): Underwater ×2 blast reach (+1 step); Vacuum has NO air-blast shockwave beyond contact!
  const env = v.environment || 'air';
  const fuse = v.fuseType || 'timed';
  if (fuse === 'proximity' && tl < 9) warnings.push('Proximity / airburst radar fuses normally require TL 9+.');
  if (fuse === 'remote' && tl < 9) warnings.push('Radio / remote detonators normally require TL 9+.');

  // Blast radius & falloff table (CORPS p. 70: halve DV per range step, +1 DV per step if >=2 enclosing walls)
  const falloffSteps: { label: string; dv: number; distM: number }[] = [];
  let maxBlastDistM = 0;
  let curDv = v.tamped ? tampedOtherDv : corpsContact;
  const enclosedBonus = v.enclosedWalls >= 2 ? 1 : 0;
  if (env === 'vacuum') {
    falloffSteps.push({ label: '0 m (Contact)', dv: curDv, distM: 0.5 });
    maxBlastDistM = 0.5;
  } else {
    const waterStepBonus = env === 'underwater' ? 1 : 0;
    for (const st of CORPS_STEPS) {
      const effStep = Math.max(0, st.step - waterStepBonus);
      const baseStepDv = st.step === 0 ? curDv : Math.floor(curDv / Math.pow(2, effStep));
      const stepDv = st.step === 0 ? curDv : baseStepDv + (baseStepDv > 0 ? enclosedBonus * st.step : 0);
      if (stepDv > 0) {
        falloffSteps.push({ label: st.label, dv: stepDv, distM: st.distM });
        maxBlastDistM = st.distM;
      } else if (st.step > 0) {
        break;
      }
    }
  }

  // Shaped charge (CORPS p. 70 & 3G3 p. 24)
  const corpsShapedDv = corpsContact * 100;
  const g3ShapedRaw = Math.sqrt(energyJ * 5 * 0.735);
  const g3ShapedCap = v.warheadDiaMm > 0 ? tl * v.warheadDiaMm * Math.max(1, tl - 7) : g3ShapedRaw;
  const g3ShapedDv = Math.min(g3ShapedRaw, g3ShapedCap);

  // Self-forging warhead (3G3 p. 25: TL11+, 25% blast energy to sg7 slug of 25% charge diameter)
  const sfDiaMm = Math.max(2, v.warheadDiaMm * 0.25);
  const sfEnergyJ = energyJ * 0.25;
  const sfDv3 = Math.sqrt((sfEnergyJ * 0.735) / (sfDiaMm / 10));
  const sfDvCorps = Math.floor(sfDv3 / 3);

  // Fragmentation (3G3 p. 25: 60mm sphere = 113cc scaled by (vol/113)^0.67)
  const baseFragCount = FRAG_BASE_60MM[v.fragSizeMm] || 700;
  const fragCount = Math.max(1, Math.round(baseFragCount * Math.pow(volCc / 113, 0.67)));
  const fragEnergyEach = energyJ / fragCount;
  const fragDv3 = Math.sqrt((fragEnergyEach * 0.735) / (v.fragSizeMm / 10));
  const fragDvCorps = Math.max(1, Math.floor(Math.floor(fragDv3 / 3) / 2));
  const fragHitsAt = (d: number) => r(fragCount / (25 * d * d), 1);

  // Complete munition weight, fuse & estimated Cr cost
  const casingMassKg = v.fragEnabled ? massKg * 1.6 : v.shapedCharge || v.selfForging ? massKg * 0.9 : massKg * 0.25;
  const fuseMassKg = fuse === 'impact' ? 0.04 : fuse === 'timed' ? 0.06 : fuse === 'proximity' ? 0.12 : 0.1;
  const totalMunitionMassKg = massKg + casingMassKg + fuseMassKg;
  const explosiveCostPerKg = v.explosiveType === 'black_powder' ? 15 : v.explosiveType === 'tnt' ? 40 : v.explosiveType === 'pulverite' ? 180 : tl * 8;
  const fuseCostCr = fuse === 'impact' ? 5 : fuse === 'timed' ? 10 : fuse === 'proximity' ? 80 : 50;
  const warheadCostCr = massKg * explosiveCostPerKg + casingMassKg * 12 + fuseCostCr + (v.shapedCharge ? 40 : 0) + (v.selfForging ? 120 : 0);

  // Crater diameter & cover breaching summary
  const tntEquivKg = energyJ / 4.184e6;
  const soilCraterM = env === 'vacuum' ? 0.3 * Math.cbrt(tntEquivKg) : 0.85 * Math.cbrt(tntEquivKg);
  const breachDv = v.tamped ? tampedTargetDv : corpsContact;
  const breaches =
    breachDv >= 16 ? 'Reinforced Concrete (AV 16+)' :
    breachDv >= 12 ? 'Heavy Stone Wall (AV 12)' :
    breachDv >= 8 ? 'Brick Masonry Wall (AV 8)' :
    breachDv >= 4 ? 'Wood Frame Wall (AV 4)' :
    breachDv >= 2 ? 'Interior Drywall (AV 2)' : 'Light glazing / unarmored only';

  // Smoke / Gas radius (3G3 p. 25)
  const smokeRadiusM = Math.cbrt(volCc);

  for (const w of warnings) rows.push({ type: 'error', message: w });

  if (v.smokeGasMode) {
    rows.push(
      { type: 'section', label: 'Smoke / Chemical Gas Cloud (3G3 p. 25)' },
      { type: 'data', label: 'Payload Volume / Complete Mass', value: `${r(volCc, 0)} cc filler (${r(massKg, 2)} kg) · Total canister ${r(totalMunitionMassKg, 2)} kg · ~${Math.round(warheadCostCr)} Cr`, accent: true },
      { type: 'data', label: 'Primary Radius (×1.0 effect)', value: `${r(smokeRadiusM, 1)} m (area ${r(Math.PI * smokeRadiusM * smokeRadiusM, 0)} m²)`, accent: true },
      { type: 'data', label: 'Concentrated Core (×2.0 effect)', value: `Within ${r(smokeRadiusM / 2, 1)} m` },
      { type: 'data', label: 'Dispersed Outer Fringe (×0.5 effect)', value: `Out to ${r(smokeRadiusM * 2, 1)} m` },
      { type: 'data', label: 'Dispersion Rate', value: 'Burst charge: instantaneous · Burning canister: ~1 m/s expansion' }
    );
  } else {
    rows.push(
      { type: 'section', label: 'CORPS Blast Profile (CORPS v1.0 p. 70)' },
      { type: 'data', label: 'Contact Blast DV (CORPS)', value: `${corpsContact} DV (${r(corpsContactRaw, 1)} exact · base ${corpsUnitDv}/0.25kg)`, accent: true },
      { type: 'data', label: 'Tamped / Directional DV', value: v.tamped ? `×2 Target: ${tampedTargetDv} DV · ×0.5 Elsewhere: ${tampedOtherDv} DV` : 'Untamped (spherical blast)' },
      { type: 'data', label: `Max Blast Radius (${env === 'underwater' ? 'Underwater ×2' : env === 'vacuum' ? 'Vacuum: Contact Only' : 'Air'})`, value: env === 'vacuum' ? '0.5 m contact only (no air shockwave; frags travel indefinitely!)' : `~${maxBlastDistM} m (${falloffSteps.length - 1} CORPS steps)${enclosedBonus ? ' · +1 DV/step enclosed' : ''}`, accent: true },
      { type: 'data', label: 'Blast Falloff by Range Step', value: falloffSteps.map((s) => `${s.label}: ${s.dv}`).join(' | ') },
      { type: 'data', label: 'Complete Munition Mass & Cost', value: `${r(totalMunitionMassKg, 2)} kg total (${r(massKg, 2)} kg filler + ${r(casingMassKg, 2)} kg casing + ${fuse} fuse) · ~${Math.round(warheadCostCr).toLocaleString()} Cr` },
      { type: 'data', label: 'Cover Breaching & Crater', value: `Breaches up to ${breaches} · Est. soil crater ~${r(soilCraterM, 1)} m dia` }
    );
    if (v.targetArmor !== 'none') {
      rows.push({
        type: 'data',
        label: `After Body Armor Soak (${v.targetArmor === 'full' ? 'Full Body ×0.5' : 'Torso Only ×0.25'})`,
        value: `Armor AV applies at ${v.targetArmor === 'full' ? '50%' : '25%'} vs blast (CORPS p. 70); subtract reduced AV from blast DV.`,
      });
    }
    rows.push(
      { type: 'section', label: '3G3 Explosive Physics (3G3 pp. 24–25)' },
      { type: 'data', label: 'Chemical Energy & 3G3 Contact DV', value: `${r(energyJ / 1000, 1)} kJ (${jPerG} J/g) · 3G3 DV ${r(dv3g3Contact, 1)} (÷15 ≈ ${Math.floor(dv3g3Contact / 15)} CORPS)` },
      { type: 'data', label: 'Min Reliable Warhead Diameter', value: `${r(minReliableDiaMm, 1)} mm at TL ${tl}` }
    );
    if (v.shapedCharge) {
      rows.push(
        { type: 'section', label: 'Shaped Charge / HEAT Jet (CORPS p. 70 & 3G3 p. 24)' },
        { type: 'data', label: '3G3 Shaped Charge DV (AP)', value: `${r(g3ShapedDv, 0)} 3G3 DV → ${Math.floor(g3ShapedDv / 3)} CORPS DV (AP, cap ${r(g3ShapedCap, 0)})`, accent: true },
        { type: 'data', label: 'CORPS Rule-of-Thumb Shaped Charge', value: `${corpsShapedDv} DV (×100 contact DV, AP vs single contact point)` }
      );
    }
    if (v.selfForging) {
      rows.push(
        { type: 'section', label: 'Self-Forging Warhead / EFP (3G3 p. 25, TL11+)' },
        { type: 'data', label: 'EFP Slug Diameter & Energy', value: `${r(sfDiaMm, 1)} mm (sg 7) · ${r(sfEnergyJ / 1000, 1)} kJ (25% blast energy)` },
        { type: 'data', label: 'EFP Damage Value', value: `${r(sfDv3, 0)} 3G3 DV → ${sfDvCorps} CORPS DV (stand-off kinetic penetrator)`, accent: true }
      );
    }
    if (v.fragEnabled) {
      rows.push(
        { type: 'section', label: `Fragmentation Casing (${v.fragSizeMm}mm frags, 3G3 p. 25)` },
        { type: 'data', label: 'Estimated Fragment Count', value: `${fragCount.toLocaleString()} fragments (scaled from 60mm sphere)` },
        { type: 'data', label: 'Per-Fragment DV', value: `${r(fragDv3, 1)} 3G3 DV → ${fragDvCorps} CORPS DV (${env === 'vacuum' ? 'vacuum: zero drag!' : 'irregular: 5× range loss'})`, accent: true },
        { type: 'data', label: 'Avg Hits on Standing Human (0.5 m²)', value: `1m: ${fragHitsAt(1)} · 2m: ${fragHitsAt(2)} · 5m: ${fragHitsAt(5)} · 10m: ${fragHitsAt(10)} · 20m: ${fragHitsAt(20)}` }
      );
    }
  }

  rows.push(
    ...buildCraftingBugRows({
      massKg: totalMunitionMassKg,
      tl,
      costCr: warheadCostCr,
      complexity: v.selfForging || fuse === 'proximity' || fuse === 'remote' ? 'complex' : 'normal',
    })
  );

  if (!v.smokeGasMode && corpsContact >= 100) {
    outliers.push(`Massive blast (CORPS DV ${corpsContact}, ${r(massKg, 1)} kg): Aerial bomb / building-leveling demolition charge class.`);
  }
  if (v.shapedCharge && Math.round(g3ShapedDv / 3) >= 200) {
    outliers.push(`Heavy anti-tank HEAT warhead (${Math.round(g3ShapedDv / 3)} CORPS AP DV): Modern ATGM / tank-killer penetration class.`);
  }

  return {
    title: v.smokeGasMode
      ? `Smoke/Gas Payload · ${r(volCc, 0)} cc (TL${tl})`
      : `Explosion · ${r(massKg, 2)} kg ${v.explosiveType.toUpperCase()} (TL${tl})`,
    rows,
    warnings,
    outliers,
    debug: {
      mode: 'explosion',
      input: v,
      derived: { corpsContact, dv3g3Contact: r(dv3g3Contact, 1), energyJ: r(energyJ, 0), maxBlastDistM, g3ShapedDv: r(g3ShapedDv, 1), fragCount, armorSoakMult, totalMunitionMassKg: r(totalMunitionMassKg, 2), warheadCostCr: Math.round(warheadCostCr) },
    },
  };
}

// ============================================================================
// 2. VEHICLE WEAPONS BUILDER (VDS pp. 89–90)
// ============================================================================
export interface VehicleWeaponInput {
  tl: number;
  kind: 'conv' | 'siege' | 'laser' | 'railgun' | 'pb' | 'rocket' | 'rocket_salvo';
  dv: number; // CORPS DV
  rm: number; // CORPS RM (base RM for rockets)
  rof: number;
  reloadTurns: number;
  ammoShots: number;
  count: number;
  mountType: 'fixed' | 'pintle' | 'turret' | 'hardpoint';
  stabilized: boolean;
  autoloader: boolean;
  guidedMissile: boolean;
  hardpoint: boolean; // kept for legacy saved builds
  highDensityBank: boolean;
  turretSpeedDoublings?: number; // 0..4 (VDS p. 52 powered turret traverse speed doublings)
  indirectFire?: boolean; // VDS p. 93 indirect fire / barrage dispersion guide
}

export const DEFAULT_VEH_WEAPON: VehicleWeaponInput = {
  tl: 11,
  kind: 'conv',
  dv: 65,
  rm: 18,
  rof: 4,
  reloadTurns: 1,
  ammoShots: 200,
  count: 1,
  mountType: 'turret',
  stabilized: false,
  autoloader: false,
  guidedMissile: false,
  hardpoint: false,
  highDensityBank: true,
  turretSpeedDoublings: 0,
  indirectFire: false,
};

export const VEH_WEAPON_PRESETS: { name: string; input: VehicleWeaponInput }[] = [
  { name: 'TL10 20mm Autocannon', input: { ...DEFAULT_VEH_WEAPON, tl: 10, kind: 'conv', dv: 17, rm: 4, rof: 4, reloadTurns: 1, ammoShots: 200, mountType: 'turret', stabilized: true } },
  { name: 'TL11 120mm Tank Gun', input: { ...DEFAULT_VEH_WEAPON, tl: 11, kind: 'conv', dv: 315, rm: 38, rof: 0.2, reloadTurns: 5, ammoShots: 40, mountType: 'turret', stabilized: true, autoloader: true } },
  { name: 'TL13 Starship Pulse Laser', input: { ...DEFAULT_VEH_WEAPON, tl: 13, kind: 'laser', dv: 500, rm: 1000, rof: 1, reloadTurns: 1, ammoShots: 100, mountType: 'turret', highDensityBank: true } },
  { name: 'TL15 Railgun', input: { ...DEFAULT_VEH_WEAPON, tl: 15, kind: 'railgun', dv: 250, rm: 150, rof: 2, reloadTurns: 1, ammoShots: 100, mountType: 'fixed', highDensityBank: true } },
  { name: 'TL11 Rocket Pod (20×)', input: { ...DEFAULT_VEH_WEAPON, tl: 11, kind: 'rocket_salvo', dv: 45, rm: 10, rof: 4, reloadTurns: 5, ammoShots: 20, mountType: 'hardpoint', hardpoint: true, indirectFire: true } },
  { name: 'TL11 Guided ATGM (4×)', input: { ...DEFAULT_VEH_WEAPON, tl: 11, kind: 'rocket', dv: 180, rm: 12, rof: 0.5, reloadTurns: 2, ammoShots: 4, mountType: 'hardpoint', hardpoint: true, guidedMissile: true } },
  { name: 'TL14 Particle Cannon', input: { ...DEFAULT_VEH_WEAPON, tl: 14, kind: 'pb', dv: 400, rm: 500, rof: 2, reloadTurns: 1, ammoShots: 50, mountType: 'turret', highDensityBank: true } },
];

export function calcVehicleWeapon(v: VehicleWeaponInput): CalcResult {
  const tl = Math.max(1, Math.min(19, Math.round(v.tl || 10)));
  const dv = Math.max(1, v.dv || 10);
  const rm = Math.max(0, v.rm || 4);
  const rof = Math.max(0.05, v.rof || 1);
  const rawRel = Math.max(0.1, v.reloadTurns || 1);
  const shots = Math.max(0, Math.round(v.ammoShots || 0));
  const count = Math.max(1, Math.round(v.count || 1));
  const mount = v.mountType || (v.hardpoint ? 'hardpoint' : 'fixed');
  const isHardpoint = mount === 'hardpoint' || v.hardpoint;
  const turretDoublings = Math.max(0, Math.min(4, Math.round(v.turretSpeedDoublings || 0)));
  const warnings: string[] = [];
  const outliers: string[] = [];
  const rows: OutputRow[] = [];

  const isRocket = v.kind === 'rocket' || v.kind === 'rocket_salvo';
  const isEnergy = v.kind === 'laser' || v.kind === 'railgun' || v.kind === 'pb';
  const hasAutoloader = Boolean(v.autoloader) && !isEnergy;
  const effRel = hasAutoloader ? rawRel * 0.5 : rawRel;

  if (v.kind === 'laser' && tl < 8) warnings.push('Lasers normally require TL 8+.');
  if (v.kind === 'railgun' && tl < 8) warnings.push('Railguns normally require TL 8+.');
  if (v.kind === 'pb' && tl < 12) warnings.push('Particle Beams normally require TL 12+.');
  if (v.highDensityBank && tl < 13 && isEnergy) {
    warnings.push('High-density energy storage banks require TL 13+ (VDS p. 16); falling back to low-density capacitors.');
  }
  if (v.guidedMissile && tl < 9) warnings.push('Guided missiles / seekers normally require TL 9+.');

  // VDS p. 89 exact direct-fire weapon mass formula (uses base reload time; autoloader adds +20% mass & halves effective reload)
  const baseMassKg =
    (Math.pow(9 / tl, 4) * Math.pow(dv, 1.8) * Math.pow(rm + 1, 0.9) * Math.pow(rof, 0.4) * Math.pow(1 / rawRel, 0.1)) /
      (Math.pow(tl, 0.4) * 100) +
    dv / tl;

  // Volume multipliers (VDS pp. 89–90):
  // Conv ×1/×1, Siege ×2/×2, Laser ×2/×2, Railgun ×1/×2, PB ×2/×3, Rocket ×4/×4, Rocket Salvo / Volley Rack ×8/×4
  const wVolMult =
    v.kind === 'conv' || v.kind === 'railgun' ? 1 :
    v.kind === 'siege' || v.kind === 'laser' || v.kind === 'pb' ? 2 :
    v.kind === 'rocket' ? 4 : 8;
  const aVolMult =
    v.kind === 'conv' ? 1 :
    v.kind === 'siege' || v.kind === 'laser' || v.kind === 'railgun' ? 2 :
    v.kind === 'pb' ? 3 : 4;

  // Rockets (VDS p. 89): 20 rockets for mass of 1 direct-fire weapon; rocket RM = floor(RM * (RM/10 + 0.1))
  // Guided missile adds +25% effective RM and ×3 ammo cost
  const rocketBaseRm = isRocket ? Math.floor(rm * (rm / 10 + 0.1)) : rm;
  const effRm = isRocket && v.guidedMissile ? Math.round(rocketBaseRm * 1.25) : rocketBaseRm;
  const effRangeM = Math.pow(effRm + 8, 2);
  const ammoMassEachKg = isRocket
    ? (baseMassKg / 20) * (v.guidedMissile ? 1.2 : 1)
    : Math.pow(dv, 1.8) * Math.pow(9 / tl, 4) * Math.pow(rm + 1, 0.5) * 0.00015;

  const weaponMassEachKg = baseMassKg * (hasAutoloader ? 1.2 : 1);
  const weaponVolEachM3 = (weaponMassEachKg / 1000) * wVolMult;
  const totalWeaponMassKg = weaponMassEachKg * count;
  const totalWeaponVolM3 = weaponVolEachM3 * count;

  const physicalAmmoMassKg = v.kind === 'laser' || v.kind === 'pb' ? 0 : ammoMassEachKg * shots * count;
  const physicalAmmoVolM3 = (physicalAmmoMassKg / 1000) * aVolMult;

  // Energy weapon power per shot = DV^2 * 10 W (VDS p. 90) + waste heat radiator sizing
  const wattsPerShot = isEnergy ? dv * dv * 10 : 0;
  const kwPerShot = wattsPerShot / 1000;
  const sustainedKw = kwPerShot * rof * count;
  const wasteHeatRadM2 = isEnergy ? ((sustainedKw * 10) / Math.pow(tl, 3)) * 0.5 : 0;
  const useHighDens = v.highDensityBank && tl >= 13;
  const bankWsPerKg = useHighDens ? (tl - 12) * 125000 : Math.max(400, (tl - 7) * 400);
  const bankMassPerShotKg = isEnergy ? wattsPerShot / bankWsPerKg : 0;
  const totalBankMassKg = isEnergy ? bankMassPerShotKg * Math.max(1, shots) * count : 0;
  const totalBankVolM3 = totalBankMassKg / 1000;

  // Mount hardware (aligned with UI & VDS p. 52):
  // Fixed 0%, Pintle +10%, Turret +25% (+ VDS p. 52 turret volume 1.0 m³/t & powered/manual traverse), Hardpoint +14%, Stabilizer +15%
  const totalCoreMassKg = totalWeaponMassKg + physicalAmmoMassKg + totalBankMassKg;
  const mountMassKg =
    isHardpoint ? totalCoreMassKg * 0.14 :
    mount === 'turret' ? totalWeaponMassKg * 0.25 :
    mount === 'pintle' ? totalWeaponMassKg * 0.10 : 0;
  const stabMassKg = v.stabilized ? totalWeaponMassKg * 0.15 : 0;
  const stabCostCr = v.stabilized ? 5000 : 0;

  // VDS p. 52 Turret engineering: 1.0 m³/ton turret shell (+ 1000 Cr/m³), powered traverse = m^0.33 / 2^n turns, manual = m^0.5 turns
  const turretTotalMassKg = mount === 'turret' ? totalWeaponMassKg + mountMassKg : 0;
  const turretVolM3 = mount === 'turret' ? (turretTotalMassKg / 1000) * 1.0 : 0;
  const turretPoweredTurns = mount === 'turret' ? Math.cbrt(Math.max(1, turretTotalMassKg)) / Math.pow(2, turretDoublings) : 0;
  const turretManualTurns = mount === 'turret' ? Math.sqrt(Math.max(1, turretTotalMassKg)) : 0;
  const turretSpeedCostMult = mount === 'turret' ? Math.pow(2, turretDoublings) : 1;
  const turretShellCostCr = mount === 'turret' ? turretVolM3 * 1000 * turretSpeedCostMult : 0;

  const minCarrierMassKg = isEnergy && v.kind !== 'railgun' ? totalCoreMassKg * 2 : Math.max(totalCoreMassKg * 4, dv * 12);

  const totalSystemMassKg = totalCoreMassKg + mountMassKg + stabMassKg;
  const baseWeaponCostCr = totalWeaponMassKg * 100 * (mount === 'turret' ? 1.5 : 1);
  const totalCostCr =
    baseWeaponCostCr +
    totalBankMassKg * 100 +
    mountMassKg * (mount === 'turret' ? 50 : 20) +
    turretShellCostCr +
    stabCostCr;
  const ammoCostEach = Math.max(0.5, (dv * dv * 9) / 10000 + 0.1) * (isRocket ? 4 : 1) * (v.guidedMissile ? 3 : 1);

  for (const w of warnings) rows.push({ type: 'error', message: w });

  rows.push(
    { type: 'section', label: 'VDS Vehicle Weapon Profile (VDS pp. 52, 89–90)' },
    { type: 'data', label: 'Weapon Mass (each / total)', value: `${r(weaponMassEachKg, 2)} kg / ${r(totalWeaponMassKg, 1)} kg (${count}× ${mount}${hasAutoloader ? ', +20% autoloader' : ''})`, accent: true },
    { type: 'data', label: 'Weapon Volume (×' + wVolMult + ' mult)', value: `${r(weaponVolEachM3, 3)} m³ each / ${r(totalWeaponVolM3, 3)} m³ total${mount === 'turret' ? ` (+${r(turretVolM3, 3)} m³ turret ring)` : ''}`, accent: true },
    { type: 'data', label: 'CORPS DV / Range Mod / Eff. Range', value: `DV ${dv} · RM ${effRm}${isRocket ? ` (base ${rm}${v.guidedMissile ? ', +25% guided' : ''})` : ''} · ${effRangeM >= 10000 ? `${r(effRangeM / 1000, 1)} km` : `${r(effRangeM, 0)} m`}`, accent: true },
    { type: 'data', label: 'ROF / Reload / Mount Notes', value: `${rof}/sec · Reload ${r(effRel, 2)} turn(s)${hasAutoloader ? ` (½ of ${rawRel})` : ''}${v.stabilized ? ' · Gyro-Stabilized' : ''}` },
    ...(mount === 'turret'
      ? [{
          type: 'data' as const,
          label: `Turret Traverse (VDS p. 52${turretDoublings > 0 ? `, ×${Math.pow(2, turretDoublings)} speed` : ''})`,
          value: `Powered 360°: ${r(turretPoweredTurns, 1)} turns · Hand-crank: ${r(turretManualTurns, 1)} turns · Ring vol ${r(turretVolM3, 2)} m³ (±0.2 m³ arc)`,
        }]
      : []),
    { type: 'data', label: 'Min Carrier Mass & Hardware Cost', value: `Rec. carrier ≥ ${r(minCarrierMassKg, 0)} kg · ${Math.round(totalCostCr).toLocaleString()} Cr` }
  );

  if (!isEnergy || v.kind === 'railgun') {
    rows.push(
      { type: 'section', label: isRocket ? (v.guidedMissile ? 'Guided Missiles Payload' : 'Rockets / Volley Brace (VDS p. 89)') : 'Ammunition Load' },
      { type: 'data', label: isRocket ? 'Per-Rocket Mass (1/20 gun)' : 'Per-Round Mass', value: `${ammoMassEachKg < 1 ? `${r(ammoMassEachKg * 1000, 1)} g` : `${r(ammoMassEachKg, 2)} kg`} · est. ${r(ammoCostEach, 1)} Cr/rd${v.guidedMissile ? ' (Guided ×3 Cr)' : ''}` },
      { type: 'data', label: `Total Ammo (${shots}×${count} = ${shots * count} rds)`, value: `${r(physicalAmmoMassKg, 1)} kg · ${r(physicalAmmoVolM3, 3)} m³ (×${aVolMult} vol)` }
    );
  }
  if (v.indirectFire || v.kind === 'siege' || isRocket) {
    rows.push(
      { type: 'section', label: 'Indirect Fire & Artillery Dispersion (VDS p. 93)' },
      { type: 'data', label: 'Max Miss Radius = (Diff / 5)²', value: 'Diff 40: 64m · Diff 60: 144m · Diff 80: 256m · Diff 100: 400m · Diff 120: 576m' },
      { type: 'data', label: 'Forward Observer Spotting Correction', value: `1st report: −${tl} Diff (max ½) · 2nd: −${Math.floor(tl / 2)} · 3rd: −${Math.floor(tl / 4)} (VDS p. 93)` }
    );
  }
  if (isEnergy) {
    rows.push(
      { type: 'section', label: 'Energy / Starship Weapon Power, Cooling & Storage (VDS pp. 16, 23, 90)' },
      { type: 'data', label: 'Energy Draw per Shot', value: `${kwPerShot >= 1000 ? `${r(kwPerShot / 1000, 2)} MW` : `${r(kwPerShot, 2)} kW`} (${wattsPerShot.toLocaleString()} W = DV²×10)`, accent: true },
      { type: 'data', label: 'Sustained Power & Cooling Area', value: `${sustainedKw >= 1000 ? `${r(sustainedKw / 1000, 2)} MW` : `${r(sustainedKw, 1)} kW`} · Air radiators ~${r(wasteHeatRadM2, 2)} m² (Vac ~${r(wasteHeatRadM2 * 10, 2)} m²)` },
      { type: 'data', label: `Pulse Bank (${useHighDens ? 'High-Dens' : 'Low-Dens'} @ ${bankWsPerKg.toLocaleString()} Ws/kg)`, value: `${r(bankMassPerShotKg, 2)} kg/shot · ${r(totalBankMassKg, 1)} kg (${r(totalBankVolM3, 2)} m³) for ${shots} stored shots` },
      { type: 'data', label: 'Starship Engagement Range Guide', value: 'RM 1,000 ≈ 1,000 km · RM 3,000 ≈ 10,000 km · RM 10,000 ≈ 100,000 km (use Accel/10 for movement mods)' }
    );
  }
  rows.push(
    { type: 'section', label: 'Integration Totals for Vehicle VDS Tab' },
    { type: 'data', label: 'Total Mounted Mass (incl. mount/ammo/banks)', value: `${r(totalSystemMassKg, 1)} kg${mountMassKg + stabMassKg > 0 ? ` (incl. ${r(mountMassKg + stabMassKg, 1)} kg mount/stab)` : ''}`, accent: true },
    { type: 'data', label: 'Total Internal Volume Required', value: `${isHardpoint ? '0.00 m³ (external hardpoint)' : `${r(totalWeaponVolM3 + physicalAmmoVolM3 + totalBankVolM3 + turretVolM3, 3)} m³`}` },
    ...buildCraftingBugRows({
      massKg: totalSystemMassKg,
      tl,
      costCr: totalCostCr,
      complexity: isEnergy || hasAutoloader || v.stabilized || v.guidedMissile ? 'complex' : 'normal',
      cuttingEdge: v.highDensityBank && tl >= 13,
    })
  );

  if (dv >= 100 && tl <= 12) {
    outliers.push(`Heavy vehicle cannon (CORPS DV ${dv} at TL${tl}): Tank main gun / heavy anti-armor artillery tier.`);
  }
  if (rm >= 1000) {
    outliers.push(`Orbital / space-combat range (RM ${rm}): Interplanetary / anti-satellite engagement bracket.`);
  }
  if (totalSystemMassKg >= 50000) {
    outliers.push(`Capital ship turret mass (${r(totalSystemMassKg / 1000, 1)} t): Naval battleship / starship spinal weapon scale.`);
  }

  return {
    title: `Vehicle Weapon · ${v.kind.toUpperCase()} DV ${dv} / RM ${effRm} (TL${tl})`,
    rows,
    warnings,
    outliers,
    debug: {
      mode: 'veh_weapon',
      input: v,
      derived: { weaponMassEachKg: r(weaponMassEachKg, 2), ammoMassEachKg: r(ammoMassEachKg, 4), totalSystemMassKg: r(totalSystemMassKg, 1), kwPerShot: r(kwPerShot, 2), effRm, effRel: r(effRel, 2), totalCostCr: Math.round(totalCostCr) },
    },
  };
}

// ============================================================================
// 3. CRAFTING, DESIGN, MANUFACTURING & BUGS (VDS pp. 107–114)
// ============================================================================
export interface CraftingInput {
  itemTl: number;
  techTl: number;
  massKg: number;
  baseCostCr: number;
  maintCostCr: number;
  maintIntervalHr: number;
  phase: 'blueprint' | 'build' | 'both' | 'repair';
  complexity: 'non_mech' | 'normal' | 'complex';
  cuttingEdge: boolean;
  partiallyPrepared: boolean;
  sourcingMode: SourcingModeKey;
  craftPrecision: CraftPrecisionKey;
  testingRigor: TestingRigorKey;
  teamSize: number;
  complementarySkills: boolean;
  staffQuality: 'high' | 'avg' | 'marginal' | 'incompetent';
  budgetLevel: 'quarter' | 'half' | 'normal' | '2x4x' | '5x9x';
  // Official CORPS / VDS Time, Tools, Environment & Blueprint modifiers
  timeMod: TimeModKey;
  toolsQuality: ToolsQualityKey;
  workEnv: WorkEnvKey;
  blueprintStatus: 'verified' | 'copy_existing' | 'none';
  // Technician Skill & Bug Tracking (VDS pp. 109–113)
  techSkill: number;
  bugCount: number;
  bugSeverity: BugSeverityKey;
  // Production, batching, warranty & retrofit
  prototype: boolean;
  modular: boolean;
  batchSize: number;
  salesSteps: number; // 0..10 (each +30% markup)
  warrantyIntervals: number; // 0.5 default, >0.5 extended = 2 * maintCost
  retrofitPowerDoublings: number; // 0..5
}

export const DEFAULT_CRAFTING: CraftingInput = {
  itemTl: 11,
  techTl: 11,
  massKg: 1000,
  baseCostCr: 25000,
  maintCostCr: 500,
  maintIntervalHr: 250,
  phase: 'both',
  complexity: 'normal',
  cuttingEdge: false,
  partiallyPrepared: false,
  sourcingMode: 'cots',
  craftPrecision: 'standard',
  testingRigor: 'basic',
  teamSize: 4,
  complementarySkills: true,
  staffQuality: 'avg',
  budgetLevel: 'normal',
  timeMod: 'normal',
  toolsQuality: 'standard',
  workEnv: 'normal',
  blueprintStatus: 'verified',
  techSkill: 6,
  bugCount: 1,
  bugSeverity: 'moderate',
  prototype: false,
  modular: false,
  batchSize: 1,
  salesSteps: 2,
  warrantyIntervals: 0.5,
  retrofitPowerDoublings: 0,
};

export const CRAFTING_PRESETS: { name: string; input: CraftingInput }[] = [
  { name: 'Rifle Prototype (4 kg)', input: { ...DEFAULT_CRAFTING, itemTl: 11, techTl: 11, massKg: 4, baseCostCr: 1200, teamSize: 1, prototype: true, complexity: 'normal', testingRigor: 'full_qa' } },
  { name: 'Rifle from Raw Scrap (Scratch)', input: { ...DEFAULT_CRAFTING, itemTl: 10, techTl: 10, massKg: 4, baseCostCr: 800, teamSize: 1, sourcingMode: 'scratch', blueprintStatus: 'none', toolsQuality: 'minimal', techSkill: 5, bugCount: 3, bugSeverity: 'moderate', testingRigor: 'basic' } },
  { name: 'TL5 Sword from Raw Ore (Scratch)', input: { ...DEFAULT_CRAFTING, itemTl: 5, techTl: 5, massKg: 1.5, baseCostCr: 300, teamSize: 1, complexity: 'non_mech', sourcingMode: 'raw_ore', blueprintStatus: 'none', craftPrecision: 'precision', toolsQuality: 'standard', techSkill: 5, bugCount: 1, bugSeverity: 'minor', testingRigor: 'none' } },
  { name: 'Field Emergency Repair', input: { ...DEFAULT_CRAFTING, itemTl: 11, techTl: 11, massKg: 1500, baseCostCr: 25000, teamSize: 2, phase: 'repair', timeMod: 'half', toolsQuality: 'minimal', workEnv: 'adverse', sourcingMode: 'machined', bugCount: 2, bugSeverity: 'major' } },
  { name: 'Sports Car (1.4 t)', input: { ...DEFAULT_CRAFTING, itemTl: 10, techTl: 10, massKg: 1400, baseCostCr: 28000, teamSize: 12, batchSize: 500, salesSteps: 3, toolsQuality: 'good', bugCount: 0 } },
  { name: 'Jet Fighter Program (18 t)', input: { ...DEFAULT_CRAFTING, itemTl: 11, techTl: 11, massKg: 18000, baseCostCr: 4500000, teamSize: 40, complexity: 'complex', cuttingEdge: true, budgetLevel: '2x4x', toolsQuality: 'superior', timeMod: 'double', craftPrecision: 'masterwork', testingRigor: 'full_qa', bugCount: 2, bugSeverity: 'major' } },
  { name: 'Starship Refit (100 t)', input: { ...DEFAULT_CRAFTING, itemTl: 13, techTl: 12, massKg: 100000, baseCostCr: 12000000, teamSize: 80, phase: 'build', partiallyPrepared: true, sourcingMode: 'kit', retrofitPowerDoublings: 1, bugCount: 2, bugSeverity: 'major' } },
];

// Official verbatim VDS pp. 109–114 Bug & Breakdown Tables
export const VDS_BUG_TABLES: Record<string, string[]> = {
  'Power Plant (p. 109)': [
    '1: Power plant needs maintenance twice as often.',
    '2: Power plant has ×1.2 fuel consumption.',
    '3: Power plant has minimum output of 20% of maximum, otherwise it shuts down.',
    '4: Power plant is temperature sensitive, has 20°C smaller total operating range than normal.',
    '5: Power plant leaks internal fluids, maintenance cost is 2× normal.',
    '6: Power plant is bulkier than normal, takes ×1.2 normal volume inside vehicle.',
    '7: Power plant is overly complex, maintenance takes twice as long.',
    '8: Power plant is louder/brighter/hotter/etc. than normal, −1 Difficulty to be spotted.',
    '9: Power plant is fragile, ×0.8 normal AV (round up).',
    '10: Roll twice more.',
  ],
  'Power Train (p. 110)': [
    '1: Power train needs maintenance twice as often.',
    '2: Power train is flawed, Turn Mode is ×0.9 (round nearest).',
    '3: Power train is flawed, Acceleration is ×0.9 (round nearest).',
    '4: Power train is flawed, Deceleration is ×0.9 (round nearest).',
    '5: Power train is flawed, Top Speed is ×0.9 (round nearest).',
    '6: Power train is subtly flawed, add +1 Difficulty to any handling action with adjusted Difficulty ≥ 5.',
    '7: Power train is overstressed, simultaneous full use of any two of Turn, Acc, or Dec counts as a maintenance interval.',
    '8: Power train is bulky, takes up ×1.2 normal volume.',
    '9: Power train is balky, +1 Difficulty to any delicate maneuvering tasks.',
    '10: Roll twice more.',
  ],
  'Structure (p. 110)': [
    '1: Structure is inefficient, multiply effective internal volume by ×0.9 (roll randomly for which area is shorted).',
    '2: Structure is noisy, −1 Difficulty to spot vehicle when moving (includes electrical emissions).',
    '3: Structure is obtrusive, +1 Difficulty to any action involving moving inside the vehicle (including maintenance).',
    '4: Structure is obtrusive, +1 Difficulty to spot things outside the vehicle (also applies to sensors).',
    '5: Structure is poorly built, requires maintenance twice as often (including corrosion prevention).',
    '6: Structure is ugly, +1 Difficulty to sell or promote vehicle on esthetic grounds.',
    '7: Structure is vulnerable, ×0.5 AV vs. a particular type of attack, or any attack vs. a specific other subsystem.',
    '8: Structure is non-standard, all collision damage or armor repairs cost ×2 normal.',
    '9: Structure is fragile, ×0.9 to base AV for that Tech Level (round nearest).',
    '10: Roll twice more.',
  ],
  'Surface Treatment (p. 110)': [
    '1: Surface treatment is not 100% effective, or has 1% chance of complete failure each time exposed to adverse conditions.',
    '2: Surface treatment is inefficient, has ×1.2 normal mass (adjust performance figures accordingly).',
    '3: Surface treatment is flawed, requires maintenance twice as often.',
    '4: Surface treatment is expensive, costs ×2.0 normal.',
    '5: Surface treatment interacts detrimentally with another vehicle system (e.g., streamlining chokes intakes, accel breaks seals).',
    '6: Surface treatment has a hidden vulnerability; invisibly weakens or fails in certain uncommon conditions.',
    '7: Surface treatment places visual limitations on the vehicle (e.g., heat-resistant tiles only available in hot pink).',
    '8: Surface treatment breaks inconveniently: any penetrating damage reduces a random performance stat by 1 until repaired.',
    '9: Surface treatment (or part) is flammable; double the rate at which fire damage against this system increases.',
    '10: Roll twice more.',
  ],
  'Weaponry (p. 111)': [
    '1: Partially blocked weapon arc; all attacks with this weapon are at +1 Difficulty if it suffers a random disaster (in addition to +2).',
    '2: Weapon system is touchy and fails in certain environmental conditions (humidity shorts, cold clogs); repairs only shift the failure condition.',
    '3: Weapon design and vehicle space clash; any repair, unjamming, or maintenance is at +2 Difficulty.',
    '4: Hidden flaw: 1% chance any weapon malfunction is catastrophic, doing normal weapon damage to surrounding vehicle components.',
    '5: Inconveniently mounted; requires double the time to perform normal maintenance.',
    '6: Difficult to learn as integrated; operator takes +1 Difficulty on all weapon tasks unless spending 2 SP on this vehicle type.',
    '7: Special requirements make using the weapon twice as expensive; practice to improve weapon skills on this vehicle costs ×2.',
    '8: Special weapon mounts and installation headaches make the weapon system cost ×2.0 normal.',
    '9: Weapon is unwieldy and requires 1 more crew member to operate than planned, or crew with special talents.',
    '10: Roll twice more.',
  ],
  'Accessories (p. 111)': [
    '1: An accessory has twice the expected power consumption.',
    '2: An accessory requires twice the maintenance expected.',
    '3: An accessory system has a subtle flaw that occasionally causes headaches.',
    '4: Two accessories interfere with each other; one must be deactivated for the other to work properly.',
    '5: Vehicle-based sensors require special training: spend 2 SP for this vehicle type or take +1 Difficulty.',
    '6: An accessory is unreliable and will automatically fail maintenance checks.',
    '7: An accessory has a 10% chance of not working any time it is used; no cause can be found, repairs not possible.',
    '8: An accessory is obtrusive and will either break or cause repeated bruises from people bumping into it.',
    '9: An accessory has a 10% chance of self-activating anytime a performance limit is reached (Acc, Dec, Max, Turn).',
    '10: Roll twice more.',
  ],
  'AI & Software (VDS pp. 74–76, 111)': [
    '1: Memory drift — loses 1d10% of recently logged session data unless backed up daily.',
    '2: Sensor hallucination — +1 Difficulty distinguishing subtle decoys or ambiguous patterns.',
    '3: Logic loop freeze — freezes for 1d10 seconds on contradictory priority commands.',
    '4: Personality quirk — develops obsessive vocal tic, over-cautiousness, or dark humor.',
    '5: Thermal throttle — drops −1 Effective Rating under sustained heavy multitasking.',
    '6: Slow skill swap — loading offline skills from storage takes 10× normal time.',
    '7: Literalism glitch — interprets ambiguous orders hyper-literally unless phrased cleanly.',
    '8: Power hungry — core draws +50% electrical power and generates +50% waste heat.',
    '9: Security vulnerability — −1 Difficulty for hostile hackers attempting intrusion.',
    '10: Core instability — critical failure triggers runaway reboot or ethics-lock fault.',
  ],
  'Power Plant Breakdowns (p. 113)': [
    '1–2: Minor engine failure, repairable by catching up on lost maintenance.',
    '3–4: Moderate engine failure, requires 2× normal maintenance time and cost to repair.',
    '5–6: Moderate engine failure, requires 3× normal maintenance time and cost to repair.',
    '7: Major engine failure, requires 4× normal maintenance time and cost to repair.',
    '8: Engine catastrophically fails; not repairable without full facilities and replacement parts.',
    '9: Catastrophic failure beyond repair; marginal containment, internal fluids/parts/fuel leak around power plant.',
    '10+: Catastrophic failure sending parts & fuel flying; containment fails; explodes with DV = output(kW)^0.5 (living plants die).',
  ],
  'Maintenance: Structure & Surface (p. 114)': [
    '1–3: Cosmetic damage only.',
    '4: Intermittent surface treatment failure; may result in minor internal damage in extreme cases.',
    '5–6: Structure showing age, −1 effective AV (if surface AV hits 0: corrosion/rust; if structure AV hits 0: vehicle falls apart).',
    '7: General wear & tear; +1 to all future rolls on this table until complete overhaul (4× maint time & cost).',
    '8: Some structure or surface treatment function takes a permanent +1 Difficulty to use.',
    '9: Structure degrades visibly, with partial failure of some surface treatment function, if any.',
    '10+: Structure fails next time placed under greater stress than when this roll is made.',
  ],
  'Maintenance: Controls (p. 114)': [
    '1–3: Cosmetic damage only.',
    '4: Controls make annoying noises at maximum limits.',
    '5: Random worrisome noise somewhere in control system; does not go away after maintenance.',
    '6: Controls are worn; all but frequent users operate vehicle at +1 Difficulty.',
    '7: General wear & tear; +1 to all future rolls until complete overhaul (4× maint time & cost).',
    '8: Some control function takes a permanent +1 Difficulty (fixable at 4× maint time & cost).',
    '9: Turn Mode reduced by 1 until system overhaul (4× maint time & cost).',
    '10+: Controls fail next time max Turn is used; vehicle uncontrollable & controls lock; needs major replacement.',
  ],
  'Maintenance: Accessories (p. 114)': [
    '1–3: Cosmetic damage only.',
    '4–5: Very minor parts failure with little real effect (e.g., broken radio knob or indicator light).',
    '6: One accessory develops a minor problem that somewhat alters operation.',
    '7: Random malfunctioning accessory starts working again until next maintenance interval.',
    '8: One accessory develops an annoying flaw (+1 Difficulty permanently until unit replaced).',
    '9: One accessory has a 1-in-10 chance of failing to work for unknown reasons each time turned on.',
    '10+: One accessory inexplicably fails next time used; requires complete replacement.',
  ],
};

export const VDS_BREAKDOWN_PLANT_MODS: Record<string, number> = {
  biologic: -2,
  durable: -2,
  normal: -1,
  enhanced: 0,
  exotic: 1,
  dangerous: 2,
  ext_dangerous: 3,
  suicidal: 4,
};

export const VDS_BREAKDOWN_FUEL_MODS: Record<string, number> = {
  crude: -2,
  normal: -1,
  enhanced: 0,
  exotic: 1,
  dangerous: 2,
  ext_dangerous: 3,
  suicidal: 4,
};

export function resolveVdsBreakdown(roll: number, outputKw: number): { severity: string; text: string; explosionDv: number } {
  const clamped = Math.max(1, Math.round(roll));
  if (clamped <= 2) return { severity: 'Minor', text: 'Minor engine failure, repairable by catching up on lost maintenance.', explosionDv: 0 };
  if (clamped <= 4) return { severity: 'Moderate (2×)', text: 'Moderate engine failure, requires 2× normal maintenance time and cost to repair.', explosionDv: 0 };
  if (clamped <= 6) return { severity: 'Moderate (3×)', text: 'Moderate engine failure, requires 3× normal maintenance time and cost to repair.', explosionDv: 0 };
  if (clamped === 7) return { severity: 'Major (4×)', text: 'Major engine failure, requires 4× normal maintenance time and cost to repair.', explosionDv: 0 };
  if (clamped === 8) return { severity: 'Catastrophic', text: 'Engine catastrophically fails; not repairable without full facilities and replacement parts.', explosionDv: 0 };
  if (clamped === 9) return { severity: 'Catastrophic (Leak)', text: 'Catastrophic failure beyond repair; containment marginal, fluids & fuel leak into surrounding area.', explosionDv: 0 };
  const explosionDv = Math.round(Math.sqrt(Math.max(1, outputKw)));
  return {
    severity: 'Catastrophic Explosion',
    text: `Containment fails! Engine explodes with DV ${explosionDv} (= √${r(outputKw, 1)} kW) and scatters parts & fuel (living plants die).`,
    explosionDv,
  };
}

export function calcCrafting(v: CraftingInput, attachedBugs: AttachedBug[] = []): CalcResult {
  const massKg = Math.max(0.1, v.massKg || 10);
  const rawSize = Math.max(1, massKg / 10); // 1 m^3 = 1000 kg = Size 100 (VDS p. 107)
  const warnings: string[] = [];
  const outliers: string[] = [];
  const rows: OutputRow[] = [];

  const compMult = v.complexity === 'non_mech' ? 0.5 : v.complexity === 'complex' ? 2.0 : 1.0;
  const edgeMult = v.cuttingEdge ? 2.0 : 1.0;

  // Parts & Materials Sourcing ("From Scratch" vs Kit / COTS)
  const effectiveSourceKey: SourcingModeKey = v.sourcingMode || (v.partiallyPrepared ? 'kit' : 'cots');
  const sourceOpt = SOURCING_OPTS.find((s) => s.id === effectiveSourceKey) || SOURCING_OPTS[1];
  const precOpt = PRECISION_OPTS.find((p) => p.id === (v.craftPrecision || 'standard')) || PRECISION_OPTS[1];
  const qaOpt = QA_OPTS.find((q) => q.id === (v.testingRigor || 'basic')) || QA_OPTS[1];

  const effBuildSize = rawSize * compMult * edgeMult * sourceOpt.sizeMult;
  const effDesignSize = rawSize * 0.5 * compMult * edgeMult;

  const buildBase = sizeToDiffDays(effBuildSize);
  const designBase = sizeToDiffDays(effDesignSize);

  const maxSpecialists = Math.max(1, Math.ceil(Math.sqrt(rawSize / 10)));
  const effTeam = Math.max(1, Math.min(Math.round(v.teamSize || 1), maxSpecialists));
  if (v.teamSize > maxSpecialists) {
    warnings.push(`Team size (${v.teamSize}) exceeds max effective specialists (${maxSpecialists} = ceil(√(Size/10)), VDS p. 108); extra workers do not speed up work.`);
  }
  const tMult = teamTimeMult(effTeam);

  // Official Time, Tools, Environment, Blueprint, Staff, Budget, Complementary & TL Modifiers
  const timeOpt = TIME_MOD_OPTS.find((o) => o.id === (v.timeMod || 'normal')) || TIME_MOD_OPTS[2];
  const toolsOpt = TOOLS_QUALITY_OPTS.find((o) => o.id === (v.toolsQuality || 'standard')) || TOOLS_QUALITY_OPTS[3];
  const envOpt = WORK_ENV_OPTS.find((o) => o.id === (v.workEnv || 'normal')) || WORK_ENV_OPTS[1];

  // Fixed Blueprint / Schematic Modifiers (aligned cleanly with UI & VDS pp. 107–109)
  const bpDesignMod = v.blueprintStatus === 'copy_existing' ? 1 : v.blueprintStatus === 'none' ? 2 : 0;
  const bpBuildMod = v.blueprintStatus === 'copy_existing' ? 1 : v.blueprintStatus === 'none' ? 3 : 0;
  const bpDesignTimeMult = v.blueprintStatus === 'copy_existing' ? 1.5 : v.blueprintStatus === 'none' ? 2.0 : 1.0;
  const bpBuildTimeMult = v.blueprintStatus === 'copy_existing' ? 1.25 : v.blueprintStatus === 'none' ? 1.75 : 1.0;

  const staffMod = v.staffQuality === 'high' ? -1 : v.staffQuality === 'marginal' ? 1 : v.staffQuality === 'incompetent' ? 2 : 0;
  const staffTimeMult = v.staffQuality === 'high' ? 0.85 : v.staffQuality === 'marginal' ? 1.35 : v.staffQuality === 'incompetent' ? 2.0 : 1.0;
  const budgetMod = v.budgetLevel === 'quarter' ? 2 : v.budgetLevel === 'half' ? 1 : v.budgetLevel === '2x4x' ? -1 : v.budgetLevel === '5x9x' ? -2 : 0;
  const budgetTimeMult = v.budgetLevel === 'quarter' ? 1.5 : v.budgetLevel === 'half' ? 1.2 : 1.0;
  const compSkillMod = v.complementarySkills ? -1 : 0;
  const tlDiff = Math.max(0, (v.itemTl || 10) - (v.techTl || 10));
  const tlRepairPenalty = tlDiff > 0 ? Math.ceil(tlDiff / 2) : 0;
  const tlTimeMult = 1 + tlDiff * 0.25;

  // Inherent Difficulty (all physical, blueprint, sourcing, tools, env, staff, budget, TL mods EXCEPT intentional rush/careful timeMod)
  const inherentSharedMod =
    staffMod +
    budgetMod +
    compSkillMod +
    tlRepairPenalty +
    toolsOpt.diffMod +
    envOpt.diffMod;

  const inherentDesignDiff = Math.max(1, designBase.diff + inherentSharedMod + bpDesignMod);
  const inherentBuildDiff = Math.max(1, buildBase.diff + inherentSharedMod + bpBuildMod + sourceOpt.buildDiffMod + precOpt.diffMod);

  // Final roll Difficulty includes intentional rush / careful timeMod
  const sharedDiffMod = inherentSharedMod + timeOpt.diffMod;
  const designDiff = Math.max(1, inherentDesignDiff + timeOpt.diffMod);
  const buildDiff = Math.max(1, inherentBuildDiff + timeOpt.diffMod);

  // Base days scale directly from Inherent Difficulty (so harder Difficulty => longer crafting time!)
  const designDiffDaysBase = diffToBaseDays(inherentDesignDiff);
  const buildDiffDaysBase = diffToBaseDays(inherentBuildDiff);

  const sharedWorkMult = tMult * timeOpt.timeMult * toolsOpt.timeMult * envOpt.timeMult * staffTimeMult * budgetTimeMult * tlTimeMult;
  const designDays = Math.max(0.125, designDiffDaysBase * sharedWorkMult * bpDesignTimeMult);
  const buildDays = Math.max(0.125, buildDiffDaysBase * sharedWorkMult * bpBuildTimeMult * sourceOpt.timeMult * precOpt.timeMult);

  // QA / Shakedown Burn-in Time also scales with build Difficulty
  const qaDays = qaOpt.timeFrac > 0 ? buildDays * qaOpt.timeFrac * (1 + Math.max(0, buildDiff - 4) * 0.08) : 0;

  // Expected Margin-of-Failure Bugs & Bug-Fixing Time (VDS pp. 109–113)
  const techSkill = Math.max(1, Math.round(v.techSkill ?? 6));
  const designMoF = Math.max(0, designDiff - techSkill);
  const buildMoF = Math.max(0, buildDiff - techSkill);
  const latentBugBias = Math.max(0, (v.prototype ? 1 : 0) + (v.cuttingEdge ? 1 : 0) + precOpt.bugBias);
  const expectedTotalBugs = Math.max(
    0,
    (v.phase === 'blueprint' ? designMoF : v.phase === 'build' ? buildMoF : designMoF + buildMoF) + latentBugBias
  );
  const bugsCaughtQa = Math.round(expectedTotalBugs * qaOpt.catchRate);
  const bugsFieldRemaining = Math.max(0, expectedTotalBugs - bugsCaughtQa);

  // Cost, Markup, Prototype, Modular, Batch Run, Warranty & Retrofit (VDS pp. 112–113)
  const baseCost = Math.max(0, v.baseCostCr || 0);
  const batch = Math.max(1, Math.round(v.batchSize || 1));
  const protoMult = v.prototype ? 100 : 1;
  const modMult = v.modular ? 1.5 : 1;
  // Economies of scale for non-prototype production batches (VDS p. 112)
  const batchScaleMult = v.prototype ? 1 : batch >= 1000 ? 0.7 : batch >= 100 ? 0.8 : batch >= 10 ? 0.9 : 1.0;
  const markupMult = 1 + 0.3 * Math.max(0, v.salesSteps || 0);
  const unitProdCost = baseCost * protoMult * modMult * batchScaleMult * sourceOpt.costMult * precOpt.costMult * qaOpt.costMult;
  const retailPrice = unitProdCost * markupMult;
  const totalBatchCost = unitProdCost * batch;

  // Debug / Bug-Fix Schedule (scales directly with Difficulty, Severity, Scratch Sourcing & Modularity)
  const sevOpt = BUG_SEV_OPTS.find((s) => s.id === (v.bugSeverity || 'moderate')) || BUG_SEV_OPTS[1];
  const calcBugFix = (sev: BugSeverityKey) => {
    const sOpt = BUG_SEV_OPTS.find((s) => s.id === sev) || sevOpt;
    const diff = Math.max(2, buildDiff + sOpt.diffOffset + (v.modular ? -1 : 0));
    const diffPenaltyScale = 1 + Math.max(0, diff - 4) * 0.04;
    const scratchDiagMult = 1 + (sourceOpt.debugFixMult - 1) * 0.25;
    const rawDays = buildDays * sOpt.baseFrac * diffPenaltyScale * scratchDiagMult * (v.modular ? 0.5 : 1.0);
    const days = Math.max(0.08, Math.min(buildDays * (sev === 'catastrophic' ? 1.0 : 0.85), rawDays));
    const reworkCr = unitProdCost * sOpt.reworkFrac;
    return { diff, days, reworkCr };
  };

  const singleBugFix = calcBugFix(sevOpt.id);
  const debugFixDiff = singleBugFix.diff;
  const debugFixDays = singleBugFix.days;

  const activeAttached = attachedBugs.filter((b) => !b.fixed);
  const manualBugs = Math.max(0, Math.round(v.bugCount ?? 1));
  let totalBugDays = 0;
  let totalBugReworkCr = 0;
  let trackedBugCount = 0;
  if (activeAttached.length > 0) {
    trackedBugCount = activeAttached.length;
    for (const b of activeAttached) {
      const bf = calcBugFix(b.severity || 'moderate');
      totalBugDays += bf.days;
      totalBugReworkCr += bf.reworkCr;
    }
  } else {
    trackedBugCount = manualBugs;
    totalBugDays = manualBugs * singleBugFix.days;
    totalBugReworkCr = manualBugs * singleBugFix.reworkCr;
  }

  // Field Breakdown Repair Difficulties & Times (VDS p. 113 — scales with Difficulty & Scratch Sourcing!)
  const repairMod = timeOpt.diffMod + toolsOpt.diffMod + envOpt.diffMod + tlRepairPenalty + (v.modular ? -1 : 0) + bpBuildMod + sourceOpt.buildDiffMod;
  const swapMod = repairMod + (v.modular ? -1 : 0);
  const repairTimeScale = Math.pow(1.25, Math.max(-2, repairMod)) * sourceOpt.debugFixMult * (v.modular ? 0.5 : 1.0) * timeOpt.timeMult * toolsOpt.timeMult * envOpt.timeMult * staffTimeMult * tlTimeMult;
  const fmtHrsMin = (baseMin: number) => {
    const mins = Math.max(2, baseMin * repairTimeScale);
    if (mins < 60) return `${Math.round(mins)}m`;
    if (mins < 24 * 60) return `${r(mins / 60, 1)}h`;
    return `${r(mins / (24 * 60), 1)}d`;
  };

  const warrantyInt = Math.max(0.5, v.warrantyIntervals || 0.5);
  const extWarrantyCost = warrantyInt > 0.5 ? (v.maintCostCr || 0) * 2 * (warrantyInt - 0.5) : 0;
  const effMaintIntervalHr = (v.maintIntervalHr || 100) * precOpt.maintMult / Math.pow(4, Math.max(0, v.retrofitPowerDoublings || 0));

  const totalProgramDays =
    (v.phase === 'blueprint' ? designDays : v.phase === 'build' ? buildDays + qaDays : v.phase === 'repair' ? totalBugDays : designDays + buildDays + qaDays) +
    (v.phase !== 'repair' ? totalBugDays : 0);

  for (const w of warnings) rows.push({ type: 'error', message: w });

  rows.push(
    { type: 'section', label: 'Component Sizing, Sourcing & Difficulty Mods (VDS pp. 107–108 · CORPS p. 25)' },
    { type: 'data', label: 'Actual Size / Effective Size', value: `Size ${r(rawSize, 1)} (${massFmt(massKg * 1000)}) · Design eff. ${r(effDesignSize, 1)} · Build eff. ${r(effBuildSize, 1)}` },
    { type: 'data', label: 'Parts Sourcing & Precision', value: `${effectiveSourceKey.replace('_', ' ').toUpperCase()} (${signed(sourceOpt.buildDiffMod)} Diff, ×${sourceOpt.timeMult} time) · ${precOpt.id.toUpperCase()} (${signed(precOpt.diffMod)} Diff, ×${precOpt.timeMult} time)`, accent: true },
    { type: 'data', label: 'Effective Team & Work Multipliers', value: `${effTeam} / ${maxSpecialists} max specialists (Team ×${tMult}) · Time ×${timeOpt.timeMult} · Tools ×${toolsOpt.timeMult} · Env ×${envOpt.timeMult} · Staff ×${staffTimeMult}${tlDiff > 0 ? ` · TL ×${r(tlTimeMult, 2)}` : ''}` },
    { type: 'data', label: 'Difficulty Modifiers Breakdown', value: `Time ${signed(timeOpt.diffMod)} · Tools ${signed(toolsOpt.diffMod)} · Env ${signed(envOpt.diffMod)} · Blueprint (${signed(bpDesignMod)} des / ${signed(bpBuildMod)} bld) · Staff ${signed(staffMod)} · Budget ${signed(budgetMod)} · Compl. ${signed(compSkillMod)}${tlRepairPenalty ? ` · TL +${tlRepairPenalty}` : ''}` }
  );

  if (v.phase === 'blueprint' || v.phase === 'both') {
    rows.push(
      { type: 'section', label: 'Blueprint / Engineering Design Phase' },
      { type: 'data', label: 'Design Difficulty & Time', value: `Difficulty ${designDiff} (base ${designBase.diff} → inherent ${inherentDesignDiff}) · ${fmtDurationDays(designDays)} (incl. Diff & blueprint mods)`, accent: true }
    );
  }
  if (v.phase === 'build' || v.phase === 'both') {
    rows.push(
      { type: 'section', label: 'Construction / Fabrication Phase' },
      { type: 'data', label: 'Build Difficulty & Time', value: `Difficulty ${buildDiff} (base ${buildBase.diff} → inherent ${inherentBuildDiff}) · ${fmtDurationDays(buildDays)}${qaDays > 0 ? ` + ${fmtDurationDays(qaDays)} QA` : ''}`, accent: true }
    );
  }
  if (v.phase === 'both' || v.phase === 'build' || v.phase === 'blueprint') {
    rows.push({
      type: 'data',
      label: 'Total Program Schedule (incl. QA & Bugs)',
      value: `${fmtDurationDays(totalProgramDays)} (${r(totalProgramDays / 365, 2)} yr)${trackedBugCount > 0 ? ` · incl. ${fmtDurationDays(totalBugDays)} to debug ${trackedBugCount} bug(s)` : ''}`,
      accent: true,
    });
  }

  rows.push(
    { type: 'section', label: 'Expected Bugs, Debugging & Field Repairs (VDS pp. 109–113)' },
    {
      type: 'data',
      label: `Expected MoF Bugs (Tech Skill ${techSkill})`,
      value: `${expectedTotalBugs} avg bug(s) (${designMoF} design + ${buildMoF} build${latentBugBias > 0 ? ` + ${latentBugBias} tolerance/proto` : ''}) · QA (${qaOpt.id}) catches ${bugsCaughtQa} → ${bugsFieldRemaining} field risk`,
      accent: expectedTotalBugs > 0,
    },
    {
      type: 'data',
      label: `Debug / Fix Per Bug (${sevOpt.id})`,
      value: `Diff ${debugFixDiff} · ${fmtDurationDays(debugFixDays)} / bug (scales w/ Diff & ${effectiveSourceKey} ×${sourceOpt.debugFixMult}) · ~${Math.round(singleBugFix.reworkCr).toLocaleString()} Cr rework`,
      accent: true,
    },
    {
      type: 'data',
      label: activeAttached.length > 0 ? `Fix Attached Active Bugs (${activeAttached.length})` : `Total Debug Schedule (${trackedBugCount} Bug${trackedBugCount === 1 ? '' : 's'})`,
      value: `${fmtDurationDays(totalBugDays)} total · ~${Math.round(totalBugReworkCr).toLocaleString()} Cr total rework`,
      accent: trackedBugCount > 0,
    },
    {
      type: 'data',
      label: 'Field Breakdown Repair Checks (scaled)',
      value: `Minor ${Math.max(1, 4 + repairMod)} (${fmtHrsMin(10)}) · Mod ${Math.max(1, 5 + repairMod)} (${fmtHrsMin(60)}) · Major ${Math.max(1, 6 + repairMod)} (${fmtHrsMin(240)}) · Shutdown ${Math.max(1, 7 + repairMod)} (${fmtHrsMin(1440)})${v.modular ? ` · Module Swap ${signed(swapMod)}` : ''}`,
      accent: v.phase === 'repair',
    }
  );

  rows.push(
    { type: 'section', label: 'Manufacturing Cost, Batching & Warranties (VDS pp. 112–113)' },
    { type: 'data', label: 'Manufacturing Unit Cost', value: `${Math.round(unitProdCost).toLocaleString()} Cr${v.prototype ? ' (Proto ×100)' : ''}${v.modular ? ' (Mod ×1.5)' : ''}${sourceOpt.costMult !== 1 ? ` (${effectiveSourceKey} ×${sourceOpt.costMult})` : ''}${precOpt.costMult !== 1 ? ` (${precOpt.id} ×${precOpt.costMult})` : ''}${batchScaleMult < 1 ? ` (Batch ×${batchScaleMult})` : ''}`, accent: true },
    { type: 'data', label: `Retail Price (${v.salesSteps} distribution steps @ +30%/step)`, value: `${Math.round(retailPrice).toLocaleString()} Cr (×${r(markupMult, 2)})${batch > 1 ? ` · Batch (${batch}×): ${Math.round(totalBatchCost).toLocaleString()} Cr` : ''}`, accent: true },
    { type: 'data', label: 'Warranty & Extended Service', value: warrantyInt <= 0.5 ? `Standard warranty (0.5× first maint interval = ${r(effMaintIntervalHr * 0.5, 0)} hr)` : `Extended (${warrantyInt} intervals): +${Math.round(extWarrantyCost).toLocaleString()} Cr (2× maint cost)` }
  );

  if (v.retrofitPowerDoublings > 0 || tlRepairPenalty > 0 || precOpt.maintMult !== 1) {
    rows.push(
      { type: 'section', label: 'Retrofitting & Cross-TL Maintenance (VDS p. 113)' },
      { type: 'data', label: 'Effective Maintenance Interval', value: `${r(effMaintIntervalHr, 1)} hr${precOpt.maintMult !== 1 ? ` (${precOpt.id} ×${precOpt.maintMult})` : ''}${v.retrofitPowerDoublings > 0 ? ` (retrofit ÷${Math.pow(4, v.retrofitPowerDoublings)})` : ''}` },
      { type: 'data', label: 'TL Mismatch Repair Penalty', value: tlRepairPenalty > 0 ? `+${tlRepairPenalty} Difficulty, ×${r(tlTimeMult, 2)} time (TL ${v.techTl} shop servicing TL ${v.itemTl} gear)` : 'None (matching TL)' }
    );
  }

  if (designDiff >= 14 || buildDiff >= 14) {
    outliers.push(`Extreme engineering difficulty (Diff ${Math.max(designDiff, buildDiff)}): National megaproject / bleeding-edge aerospace program tier.`);
  }

  return {
    title: `Crafting & Bugs · Size ${r(rawSize, 0)} (TL${v.itemTl})`,
    rows,
    warnings,
    outliers,
    debug: {
      mode: 'crafting',
      input: v,
      derived: {
        rawSize: r(rawSize, 2),
        effDesignSize: r(effDesignSize, 2),
        effBuildSize: r(effBuildSize, 2),
        designDiff,
        buildDiff,
        designDays: r(designDays, 2),
        buildDays: r(buildDays, 2),
        qaDays: r(qaDays, 2),
        debugFixDiff,
        debugFixDays: r(debugFixDays, 2),
        totalBugDays: r(totalBugDays, 2),
        totalProgramDays: r(totalProgramDays, 2),
        expectedTotalBugs,
        bugsFieldRemaining,
        retailPrice: Math.round(retailPrice),
      },
    },
  };
}

// ============================================================================
// 4. STANDALONE POWER PLANT, GENERATOR & STORAGE BUILDER (VDS pp. 13–28)
// ============================================================================
export interface PowerPlantInput {
  tl: number;
  plantTier: PlantTierKey;
  specialPlant: SpecialPlantKey;
  fuelType: FuelTypeKey;
  outputKw: number;
  plantCount: number; // 1..12 redundant/parallel power plants
  throttle: 'full' | 'cruise' | 'trolling' | 'maint'; // VDS p. 14/25 operating regimes
  enduranceH: number;
  boost: boolean;
  tweak: boolean;
  durabilityShift: number;
  cramped: boolean;
  radShielded: boolean; // nuclear/fusion/antimatter biological shielding (+20% mass, +25% Cr)
  addGenerator: boolean;
  exportedPower: boolean; // stationary power plant sends power off-site => 0.2x waste heat (VDS p. 23)
  coolingEnv: 'air' | 'water' | 'vacuum';
  coolingVel: 'stationary' | 'low' | 'med' | 'high';
  heatSinkKg: number;
  ejectedMassCool: boolean;
  storagePulseKj: number;
  highDensityBank: boolean;
  storedOxygen?: boolean; // VDS p. 15: vacuum/underwater combustion LOX (×2 fuel mass, half priced 9000 Cr/t)
  multiFuel?: boolean; // VDS p. 15: 25% lower-grade fuel / 75% selected
  magicPow?: number; // VDS p. 22: Magic power plant POW (POW² × 1000 W)
}

export const DEFAULT_POWER_PLANT: PowerPlantInput = {
  tl: 10,
  plantTier: 'durable',
  specialPlant: 'none',
  fuelType: 'normal',
  outputKw: 500,
  plantCount: 1,
  throttle: 'full',
  enduranceH: 24,
  boost: false,
  tweak: false,
  durabilityShift: 0,
  cramped: false,
  radShielded: false,
  addGenerator: true,
  exportedPower: true,
  coolingEnv: 'air',
  coolingVel: 'stationary',
  heatSinkKg: 0,
  ejectedMassCool: false,
  storagePulseKj: 0,
  highDensityBank: false,
  storedOxygen: false,
  multiFuel: false,
  magicPow: 10,
};

export const POWER_PLANT_PRESETS: { name: string; input: PowerPlantInput }[] = [
  { name: 'TL10 100MW Nuclear Station', input: { ...DEFAULT_POWER_PLANT, tl: 10, plantTier: 'ext_dangerous', specialPlant: 'fission', fuelType: 'ext_dangerous', outputKw: 100000, plantCount: 1, radShielded: true, enduranceH: 8760, addGenerator: true, exportedPower: true, coolingEnv: 'air' } },
  { name: 'TL10 Diesel Backup Gen (50kW)', input: { ...DEFAULT_POWER_PLANT, tl: 10, plantTier: 'durable', specialPlant: 'none', fuelType: 'normal', outputKw: 50, plantCount: 2, enduranceH: 48, addGenerator: true, exportedPower: true } },
  { name: 'TL13 Fusion Colony Plant (10MW)', input: { ...DEFAULT_POWER_PLANT, tl: 13, plantTier: 'ext_dangerous', specialPlant: 'fusion', fuelType: 'exotic', outputKw: 10000, plantCount: 2, radShielded: true, enduranceH: 4380, addGenerator: true, exportedPower: true, coolingEnv: 'water' } },
  { name: 'TL15 Space Fighter Core (10MW)', input: { ...DEFAULT_POWER_PLANT, tl: 15, plantTier: 'ext_dangerous', specialPlant: 'fusion', fuelType: 'exotic', outputKw: 10000, plantCount: 1, radShielded: true, enduranceH: 100, addGenerator: false, exportedPower: false, coolingEnv: 'vacuum', heatSinkKg: 500, ejectedMassCool: true, storagePulseKj: 10000, highDensityBank: true } },
];

export function calcPowerPlant(v: PowerPlantInput): CalcResult {
  const tl = Math.max(1, Math.min(19, Math.round(v.tl || 10)));
  const isMagicPlant = v.specialPlant === 'magic';
  const magicPow = Math.max(1, Math.round(v.magicPow || 10));
  const perPlantKw = isMagicPlant && magicPow > 0 ? magicPow * magicPow : Math.max(0.1, v.outputKw || 10);
  const count = Math.max(1, Math.min(12, Math.round(v.plantCount || 1)));
  const totalRatedKw = perPlantKw * count;
  const endH = Math.max(0, v.enduranceH || 0);
  const throttle = v.throttle || 'full';
  // Exact VDS p. 14 Throttle Table: Full 100%/100%, Cruise 80%/70%, Trolling 40%/30%, Maint/Idle 10%/5%
  const throttlePowerMult = throttle === 'cruise' ? 0.8 : throttle === 'trolling' ? 0.4 : throttle === 'maint' ? 0.1 : 1.0;
  const throttleFuelMult = throttle === 'cruise' ? 0.7 : throttle === 'trolling' ? 0.3 : throttle === 'maint' ? 0.05 : 1.0;
  const throttleMaintMult = throttle === 'cruise' ? 2.0 : throttle === 'trolling' ? 4.0 : throttle === 'maint' ? 10.0 : 1.0;
  const warnings: string[] = [];
  const outliers: string[] = [];
  const rows: OutputRow[] = [];

  const tierIdx = Math.max(0, PLANT_TIERS.findIndex((p) => p.id === v.plantTier));
  const baseTier = PLANT_TIERS[tierIdx];
  const effTier = PLANT_TIERS[Math.min(PLANT_TIERS.length - 1, tierIdx + (v.boost ? 1 : 0))];
  const sp = SPECIAL_PLANT_OPTS.find((s) => s.id === v.specialPlant) || SPECIAL_PLANT_OPTS[0];
  const fuelIdx = Math.max(0, FUEL_TYPES.findIndex((f) => f.id === v.fuelType));
  const fuel = FUEL_TYPES[fuelIdx] || FUEL_TYPES[2];
  const lowerFuel = FUEL_TYPES[Math.max(0, fuelIdx - 1)] || fuel;

  if (tl < sp.minTl) warnings.push(`${sp.label} requires TL ${sp.minTl}+.`);
  if ((sp.id === 'fission' || sp.id === 'fusion' || sp.id === 'antimatter') && baseTier.id === 'biologic') {
    warnings.push('Fission, Fusion, and Antimatter plants cannot use the Biologic tier; choose Durable, Normal, or higher.');
  }
  if ((sp.id === 'fission' || sp.id === 'fusion' || sp.id === 'antimatter') && !v.radShielded) {
    warnings.push('Unshielded nuclear/fusion/antimatter core! Enable Radiation Shielding (+20% mass, +25% Cr) for crewed installations.');
  }

  const effTl = (baseTier.fixedTl1 ? 1 : tl) + (v.tweak ? 1 : 0);
  const wPerKg = effTl * effTl * effTier.mult;
  let singlePlantMassKg = 0;
  let singlePlantVolM3 = 0;
  let singlePlantCost = 0;
  let singleFuelPerHrKg = 0;
  let batteryWhKg = 0;
  let singleSailOrSolarM2 = 0;
  let magicOutputNote = '';

  const isAmbientNoFuel =
    sp.id === 'solar' || sp.id === 'sails' || sp.id === 'windmill' || sp.id === 'solar_sail' || sp.id === 'undead' || sp.id === 'magic';

  if (sp.id === 'solar') {
    singleSailOrSolarM2 = (perPlantKw * 1000) / Math.max(1, 2 * tl * tl);
    singlePlantMassKg = singleSailOrSolarM2 * 10;
    singlePlantVolM3 = singlePlantMassKg / 2000;
    singlePlantCost = singleSailOrSolarM2 * 500;
  } else if (sp.id === 'sails') {
    const sailMult = baseTier.mult <= 2 ? 2 : baseTier.mult <= 4 ? 4 : 6;
    singlePlantMassKg = (perPlantKw * 1000) / Math.max(1, tl * tl * sailMult);
    singleSailOrSolarM2 = singlePlantMassKg * 0.5;
    singlePlantVolM3 = 0;
    singlePlantCost = singlePlantMassKg * baseTier.costPerKg;
  } else if (sp.id === 'windmill') {
    // VDS p. 22: Windmill ~0.2 kW/m² swept rotor area @ ~10 m/s wind, 25 kg/m²
    singleSailOrSolarM2 = perPlantKw / Math.max(0.05, 0.02 * tl);
    singlePlantMassKg = singleSailOrSolarM2 * 25;
    singlePlantVolM3 = singlePlantMassKg / 1000;
    singlePlantCost = singlePlantMassKg * 15;
  } else if (sp.id === 'solar_sail') {
    // VDS p. 22: Solar sail ~1 km² per ~9 N thrust (~1000 m² per kW equivalent at 1 AU, 0.01 kg/m² ultrathin foil)
    singleSailOrSolarM2 = perPlantKw * 1000;
    singlePlantMassKg = Math.max(1, singleSailOrSolarM2 * (0.05 / Math.max(1, tl - 9)));
    singlePlantVolM3 = singlePlantMassKg / 1000;
    singlePlantCost = singlePlantMassKg * 200;
  } else if (sp.id === 'magic') {
    // VDS p. 22: Magic plant output = POW² kW, uses standard tier power-to-weight at ×10 cost (matches vehicleMath.ts)
    const magicKw = magicPow * magicPow;
    magicOutputNote = `POW ${magicPow} → ${magicKw.toLocaleString()} kW (${r(magicKw / 1000, 2)} MW) arcane core`;
    singlePlantMassKg = (perPlantKw * 1000) / Math.max(1, wPerKg);
    singlePlantVolM3 = singlePlantMassKg / (v.cramped ? 2000 : 1000);
    singlePlantCost =
      singlePlantMassKg *
      baseTier.costPerKg *
      10 *
      (v.boost ? 1.5 : 1) *
      (v.tweak ? 1.5 : 1) *
      Math.pow(2, v.durabilityShift || 0);
  } else {
    // VDS p. 22: Bio-bred living engines use fixed 13 w/kg multiplier (TL1-equivalent biologic baseline ×13, matches vehicleMath.ts)
    const effWPerKg = sp.id === 'bio_bred' ? effTl * effTl * 13 : wPerKg;
    singlePlantMassKg = (perPlantKw * 1000) / Math.max(1, effWPerKg);
    singlePlantVolM3 = singlePlantMassKg / (v.cramped ? 2000 : 1000);
    singlePlantCost =
      singlePlantMassKg *
      baseTier.costPerKg *
      (sp.id === 'bio_bred' ? 2 : sp.id === 'undead' ? 2 : 1) *
      (v.boost ? 1.5 : 1) *
      (v.tweak ? 1.5 : 1) *
      Math.pow(2, v.durabilityShift || 0);
    if (sp.id === 'battery') {
      batteryWhKg = (0.004 * Math.pow(tl, 4)) / Math.max(0.01, fuel.consMult);
      singleFuelPerHrKg = (perPlantKw * 1000) / Math.max(0.001, batteryWhKg);
    } else if (sp.id === 'undead') {
      singleFuelPerHrKg = 0;
    } else {
      const effFuelConsMult = v.multiFuel ? fuel.consMult * 0.75 + lowerFuel.consMult * 0.25 : fuel.consMult;
      singleFuelPerHrKg = singlePlantMassKg * effTier.fuelPerKgHr * effFuelConsMult * sp.consMult * (v.storedOxygen ? 2 : 1);
    }
  }

  const radShieldMassKg = v.radShielded ? singlePlantMassKg * 0.2 * count : 0;
  const radShieldCost = v.radShielded ? singlePlantCost * 0.25 * count : 0;

  const plantMassKg = singlePlantMassKg * count + radShieldMassKg;
  const plantVolM3 = singlePlantVolM3 * count + radShieldMassKg / 4000;
  const plantCost = singlePlantCost * count + radShieldCost;
  const sailOrSolarM2 = singleSailOrSolarM2 * count;

  const fullFuelPerHrKg = singleFuelPerHrKg * count;
  const activeFuelPerHrKg = fullFuelPerHrKg * throttleFuelMult;
  const fuelMassKg = activeFuelPerHrKg * endH;
  const fuelVolM3 = fuelMassKg / (sp.id === 'battery' ? 1000 : fuel.densityKgM3);
  const blendedFuelCostPerTon = v.multiFuel ? fuel.costPerTon * 0.75 + lowerFuel.costPerTon * 0.25 : fuel.costPerTon;
  const fuelCost = v.storedOxygen && !isAmbientNoFuel && sp.id !== 'battery'
    ? (fuelMassKg / 2000) * blendedFuelCostPerTon * sp.costMult + (fuelMassKg / 2000) * 9000
    : (fuelMassKg / 1000) * blendedFuelCostPerTon * sp.costMult;

  // Generator (VDS p. 18: x0.8 output, 25/TL kg/kW, 5 Cr/kg)
  const genMassKg = v.addGenerator ? (totalRatedKw * 25) / tl : 0;
  const genVolM3 = genMassKg / 1000;
  const genCost = genMassKg * 5;
  const activeMechKw = totalRatedKw * throttlePowerMult;
  const elecOutKw = v.addGenerator ? activeMechKw * 0.8 : activeMechKw;

  // Pony engine starter (VDS p. 19: >= 1% of main plant; manual crank if <=75 kW)
  const ponyKw = perPlantKw > 75 && sp.id === 'none' ? perPlantKw * 0.01 * count : 0;
  const ponyMassKg = ponyKw > 0 ? (ponyKw * 1000) / Math.max(1, tl * tl * 2) : 0;
  const ponyCost = ponyMassKg * 10;

  // Cooling & Radiators (VDS pp. 23–24) — sized for full rated power, IR signature at current throttle
  const ratedWasteHeatKw = v.exportedPower ? totalRatedKw * 0.2 : totalRatedKw;
  const activeWasteHeatKw = ratedWasteHeatKw * throttlePowerMult;
  const envMult = v.coolingEnv === 'water' ? 0.2 : v.coolingEnv === 'vacuum' ? 5.0 : 0.5;
  const velMult = v.coolingVel === 'low' ? 0.6 : v.coolingVel === 'med' ? 0.4 : v.coolingVel === 'high' ? 0.2 : 1.0;
  const radAreaM2 = ((ratedWasteHeatKw * 10) / Math.pow(tl, 3)) * envMult * velMult;
  const heatStoreWs = Math.max(0, v.heatSinkKg || 0) * (tl * 10000) * (v.ejectedMassCool ? 5 : 1);
  const heatSinkDurationSec = activeWasteHeatKw > 0 ? heatStoreWs / (activeWasteHeatKw * 1000) : 0;

  // Thermal signature (VDS p. 24)
  const wPerM2 = radAreaM2 > 0 ? (activeWasteHeatKw * 1000) / radAreaM2 : activeWasteHeatKw * 1000;
  const thermDiff = wPerM2 < 100 ? 0 : wPerM2 < 1000 ? -1 : wPerM2 < 10000 ? -2 : wPerM2 < 100000 ? -3 : wPerM2 < 1000000 ? -4 : -5;

  // Pulse storage bank (VDS p. 16)
  const pulseWs = Math.max(0, v.storagePulseKj || 0) * 1000;
  const useHigh = v.highDensityBank && tl >= 13;
  const wsPerKg = useHigh ? (tl - 12) * 125000 : Math.max(400, (tl - 7) * 400);
  const bankMassKg = pulseWs > 0 ? pulseWs / wsPerKg : 0;
  const bankCost = bankMassKg * 100;

  // AV, Crew, Maintenance, Cold Startup (VDS pp. 16–17, 25)
  const plantAv = Math.ceil(Math.cbrt(Math.max(0.001, perPlantKw)) / (effTier.mult * 0.25)) + 1;
  const crewBase = singlePlantMassKg < 100 ? 1 : 2 + Math.floor(Math.log2(singlePlantMassKg / 100));
  const engCrew = Math.max(0, crewBase - Math.floor((baseTier.fixedTl1 ? 1 : tl) / 2) + baseTier.crewMod) * count;
  const maintHr = effTier.baseMaintHr * (sp.id === 'battery' ? 1 : fuel.maintMult * sp.maintMult) * Math.pow(2, v.durabilityShift || 0) * throttleMaintMult;
  const startK = sp.id === 'fission' ? 1000 : sp.id === 'fusion' || sp.id === 'antimatter' ? 100 : 10;
  const startSec = isAmbientNoFuel || sp.id === 'battery' ? 1 : (Math.sqrt(Math.max(1, singlePlantMassKg)) / effTier.mult) * (startK / tl);

  for (const w of warnings) rows.push({ type: 'error', message: w });

  const fmtKw = (k: number) => (k >= 1000 ? `${r(k / 1000, 2)} MW` : `${r(k, 1)} kW`);
  const throttleLabels: Record<PowerPlantInput['throttle'], string> = {
    full: 'Full (100% power / 100% fuel)',
    cruise: 'Cruise (80% power / 70% fuel / ×2 maint)',
    trolling: 'Trolling (40% power / 30% fuel / ×4 maint)',
    maint: 'Maintenance / Idle (10% power / 5% fuel)',
  };

  rows.push(
    { type: 'section', label: 'Power Plant Core & Redundancy (VDS pp. 13–19, 25)' },
    { type: 'data', label: 'Mechanical / Electrical Output', value: `${count > 1 ? `${count}× ${fmtKw(perPlantKw)} = ` : ''}${fmtKw(activeMechKw)} mech${v.addGenerator ? ` → ${fmtKw(elecOutKw)} elec (×0.8)` : ''}${throttle !== 'full' ? ` [${throttle}]` : ''}`, accent: true },
    { type: 'data', label: 'Power Plant Mass & Volume', value: `${r(plantMassKg, 1)} kg (${r(plantVolM3, 2)} m³) @ ${r(wPerKg, 0)} W/kg${v.radShielded ? ` (incl. ${r(radShieldMassKg, 1)} kg rad shield)` : ''}${sailOrSolarM2 > 0 ? ` · Area ${r(sailOrSolarM2, 1)} m²` : ''}`, accent: true },
    { type: 'data', label: 'Plant Cost & AV', value: `${Math.round(plantCost).toLocaleString()} Cr · Armor Value ${plantAv} per core${count > 1 ? ` (${count}× redundant)` : ''}`, accent: true },
    { type: 'data', label: 'Throttle Regime & Operations', value: `${throttleLabels[throttle]} · Crew ${engCrew} · Maint ${r(maintHr, 0)} hr · Cold Start ${r(startSec, 1)} s` }
  );

  if (magicOutputNote) {
    rows.push({ type: 'data', label: 'Magic Power Plant Reference (VDS p. 22)', value: magicOutputNote, accent: true });
  }

  if (ponyKw > 0) {
    rows.push({
      type: 'data',
      label: 'Pony Starter Engine (VDS p. 19)',
      value: `${r(ponyKw, 1)} kW starter · ${r(ponyMassKg, 1)} kg · ${Math.round(ponyCost).toLocaleString()} Cr`,
    });
  }

  if (v.addGenerator) {
    rows.push({
      type: 'data',
      label: 'Electrical Generator (25/TL kg/kW)',
      value: `${r(genMassKg, 1)} kg (${r(genVolM3, 2)} m³) · ${Math.round(genCost).toLocaleString()} Cr`,
    });
  }

  rows.push(
    { type: 'section', label: 'Fuel / Energy Storage (VDS pp. 14–16)' },
    {
      type: 'data',
      label: sp.id === 'battery' ? 'Battery Bank Sizing' : 'Fuel Burn & Supply',
      value: isAmbientNoFuel
        ? 'Zero fuel (ambient / magical / undead)'
        : `${r(activeFuelPerHrKg, 2)} kg/hr${throttle !== 'full' ? ` (full ${r(fullFuelPerHrKg, 2)} kg/hr)` : ''}${v.storedOxygen ? ' [incl. ×2 LOX]' : ''}${v.multiFuel ? ' [25/75 multi-fuel]' : ''} · ${r(fuelMassKg, 1)} kg (${r(fuelVolM3, 2)} m³) for ${r(endH, 1)} h${batteryWhKg > 0 ? ` @ ${r(batteryWhKg, 1)} Wh/kg` : ''} · ${Math.round(fuelCost).toLocaleString()} Cr`,
    }
  );
  if (pulseWs > 0) {
    rows.push({
      type: 'data',
      label: `Fast-Discharge Storage Bank (${useHigh ? 'High-Dens' : 'Low-Dens'})`,
      value: `${r(v.storagePulseKj, 0)} kJ pulse → ${r(bankMassKg, 2)} kg (${r(bankMassKg / 1000, 3)} m³) · ${Math.round(bankCost).toLocaleString()} Cr @ ${wsPerKg.toLocaleString()} Ws/kg`,
    });
  }

  const totalDryMass = plantMassKg + genMassKg + bankMassKg + ponyMassKg + (v.heatSinkKg || 0);
  const totalDryCost = plantCost + genCost + bankCost + ponyCost;

  rows.push(
    { type: 'section', label: 'Cooling, Radiators & Thermal Signature (VDS pp. 23–24)' },
    { type: 'data', label: 'Waste Heat & Radiator Area', value: `${fmtKw(activeWasteHeatKw)} active heat (${fmtKw(ratedWasteHeatKw)} peak) → ${r(radAreaM2, 2)} m² radiators (IR ${signed(thermDiff)} Diff to spot)`, accent: true },
    { type: 'data', label: 'Thermal Mass / Heat Bunker', value: v.heatSinkKg > 0 ? `${v.heatSinkKg} kg (${v.ejectedMassCool ? 'ejected ×5' : 'internal'}) absorbs ${r(heatStoreWs / 1e6, 1)} MJ → ${r(heatSinkDurationSec, 1)} s buffer` : 'None (continuous radiator cooling)' },
    { type: 'data', label: 'Total Installation Mass & Cost', value: `${r(totalDryMass, 1)} kg dry (+${r(fuelMassKg, 1)} kg fuel) · ${Math.round(totalDryCost).toLocaleString()} Cr`, accent: true },
    ...buildCraftingBugRows({
      massKg: totalDryMass,
      tl,
      costCr: totalDryCost,
      complexity: sp.id === 'fission' || sp.id === 'fusion' || sp.id === 'antimatter' || v.addGenerator ? 'complex' : 'normal',
      cuttingEdge: sp.id === 'antimatter' || (sp.id === 'fusion' && tl <= 13),
    })
  );

  if (totalRatedKw >= 100000) {
    outliers.push(`Utility-scale power plant (${r(totalRatedKw / 1000, 0)} MW): City electrical grid / starship reactor class.`);
  }

  return {
    title: `Power Plant · ${count > 1 ? `${count}× ` : ''}${fmtKw(perPlantKw)} ${baseTier.id} (TL${tl})`,
    rows,
    warnings,
    outliers,
    debug: {
      mode: 'power_plant',
      input: v,
      derived: { plantMassKg: r(plantMassKg, 1), genMassKg: r(genMassKg, 1), fuelMassKg: r(fuelMassKg, 1), radAreaM2: r(radAreaM2, 2), plantAv, engCrew, totalCost: Math.round(totalDryCost) },
    },
  };
}

// ============================================================================
// 5. TRAINS, RAILROADS & MONORAILS (VDS p. 34)
// ============================================================================
export interface TrainInput {
  tl: number;
  locoPowerKw: number;
  locoMassTons: number;
  locoLengthM: number;
  carCount: number;
  carMassTons: number;
  carLengthM: number;
  maxDesignSpeedMs: number; // for track rail calculation (0 = use train top speed)
  streamline: number; // 0..4
  gradePct: number; // 0..10% hill climb grade
  magBrakes: boolean; // electromagnetic / regenerative track brakes (+1.5 m/s² decel)
  electrifiedRail: boolean;
  monorail: boolean;
  terrainClass: 'flat' | 'hills' | 'mountain' | 'tunnel'; // civil engineering track cost mult
  routeKm: number;
  towedCarsHavePt: boolean; // VDS p. 34: cars need PT rated for loco kW or risk overstress
}

export const DEFAULT_TRAIN: TrainInput = {
  tl: 9,
  locoPowerKw: 1500,
  locoMassTons: 100,
  locoLengthM: 15,
  carCount: 10,
  carMassTons: 60,
  carLengthM: 15,
  maxDesignSpeedMs: 0,
  streamline: 2,
  gradePct: 0,
  magBrakes: false,
  electrifiedRail: false,
  monorail: false,
  terrainClass: 'flat',
  routeKm: 50,
  towedCarsHavePt: true,
};

export const TRAIN_PRESETS: { name: string; input: TrainInput }[] = [
  { name: 'VDS p.34 Example (TL9 100t)', input: { ...DEFAULT_TRAIN, tl: 9, locoPowerKw: 1000, locoMassTons: 100, locoLengthM: 15, carCount: 0, maxDesignSpeedMs: 20 } },
  { name: 'TL10 Diesel Freight Train', input: { ...DEFAULT_TRAIN, tl: 10, locoPowerKw: 3000, locoMassTons: 180, locoLengthM: 21, carCount: 40, carMassTons: 90, carLengthM: 16, streamline: 1, gradePct: 1.5, terrainClass: 'hills' } },
  { name: 'TL11 High-Speed Bullet Train', input: { ...DEFAULT_TRAIN, tl: 11, locoPowerKw: 12000, locoMassTons: 60, locoLengthM: 25, carCount: 10, carMassTons: 45, carLengthM: 25, streamline: 4, electrifiedRail: true, magBrakes: true } },
  { name: 'TL13 Maglev Monorail', input: { ...DEFAULT_TRAIN, tl: 13, locoPowerKw: 18000, locoMassTons: 50, locoLengthM: 25, carCount: 8, carMassTons: 40, carLengthM: 25, streamline: 4, electrifiedRail: true, monorail: true, magBrakes: true } },
];

export function calcTrain(v: TrainInput): CalcResult {
  const tl = Math.max(1, Math.min(19, Math.round(v.tl || 9)));
  const locoKw = Math.max(10, v.locoPowerKw || 1000);
  const locoMassKg = Math.max(500, (v.locoMassTons || 100) * 1000);
  const locoLenM = Math.max(2, v.locoLengthM || 15);
  const cars = Math.max(0, Math.round(v.carCount || 0));
  const carMassKg = Math.max(500, (v.carMassTons || 50) * 1000);
  const carLenM = Math.max(2, v.carLengthM || 15);
  const gradePct = Math.max(0, Math.min(12, v.gradePct || 0));
  const terrainClass = v.terrainClass || 'flat';
  const terrainMult = terrainClass === 'tunnel' ? 6.0 : terrainClass === 'mountain' ? 3.0 : terrainClass === 'hills' ? 1.5 : 1.0;
  const warnings: string[] = [];
  const outliers: string[] = [];
  const rows: OutputRow[] = [];

  const totalTrainMassKg = locoMassKg + cars * carMassKg;
  const totalTrainLenM = locoLenM + cars * carLenM;

  // VDS p. 34: Rail vehicles use wheeled PT (50/TL kg/kW), top speed x2.0, Turn Mode N/A, minimal ground contact (-2)
  const tlSpdM = tl <= 2 ? 0.5 : tl <= 4 ? 0.6 : tl <= 6 ? 0.7 : tl <= 8 ? 0.8 : tl <= 10 ? 0.9 : tl <= 12 ? 1.0 : tl <= 14 ? 1.1 : 1.2;
  const dragDivs = [6, 8, 11, 16, 23];
  const strm = Math.max(0, Math.min(4, Math.round(v.streamline || 2)));
  const powerW = locoKw * 1000;
  // Wheels x0.8 * Rail x2.0 = x1.6 combined top speed multiplier
  const rawTopMs = (Math.pow(powerW * totalTrainMassKg, 0.61) / totalTrainMassKg) * 0.8 * 2.0 * tlSpdM;
  const dragLoss = Math.floor(rawTopMs / dragDivs[strm]);
  const topMs = Math.max(1, rawTopMs - dragLoss);
  const topKph = topMs * 3.6;
  const accelMs2 = Math.sqrt(powerW * totalTrainMassKg * 0.1) / (totalTrainMassKg * 0.5);
  // Minimal ground contact (-2 on decel) — steel wheels on steel rail; electromagnetic track brakes add +1.5 m/s²
  const baseDecel = Math.max(0.2, 20 / Math.pow(totalTrainMassKg, 0.2) - 2 * 0.5);
  const decelMs2 = baseDecel + (v.magBrakes ? 1.5 : 0);
  const brakeDistM = (topMs * topMs) / (2 * decelMs2);

  // Hill climb / gradient physics (gravity pull = m * g * grade/100; steel adhesion ~0.25 of loco weight or maglev x2)
  const adhesionN = locoMassKg * 9.81 * (v.monorail ? 0.6 : 0.25);
  const maxClimbGradePct = (adhesionN / (totalTrainMassKg * 9.81)) * 100;
  const gradeDragN = totalTrainMassKg * 9.81 * (gradePct / 100);
  const hillClimbMs = gradePct > 0 ? Math.min(topMs, powerW / Math.max(1, gradeDragN + totalTrainMassKg * 0.02)) : topMs;
  if (gradePct > maxClimbGradePct) {
    warnings.push(`Grade ${gradePct}% exceeds tractive adhesion limit (~${r(maxClimbGradePct, 1)}%) — add helper locomotives or reduce consist mass.`);
  }

  // Locomotive fuel or overhead grid energy draw
  const locoFuelKgHr = v.electrifiedRail ? 0 : (locoKw * 1000 / Math.max(1, tl * tl * 2)) * 0.2;
  const gridSubstationMw = v.electrifiedRail ? (locoKw * 1.25) / 1000 : 0;

  // Locomotive & Towed Car Power Train (VDS p. 34)
  const locoPtMassKg = (locoKw * 50) / tl;
  const locoPtCost = locoPtMassKg * 5 * 0.5; // None/rail controls x0.5 PT cost
  if (cars > 0 && !v.towedCarsHavePt) {
    warnings.push('Towed railcars without suspension/power-train rated for locomotive kW suffer overstress/derailment checks (VDS p. 34).');
  }
  if (topMs >= 300 && strm < 4) {
    warnings.push(`Supersonic rail speed (${r(topMs, 0)} m/s) requires Optimal streamlining (VDS p. 54).`);
  }

  // Exact VDS p. 34 Track Formula: railMass/m = ((heaviestCarMass/Length) * maxSafeSpeed) / (40 * TL)
  const heaviestDensity = Math.max(locoMassKg / locoLenM, cars > 0 ? carMassKg / carLenM : 0);
  const designSpdMs = v.maxDesignSpeedMs > 0 ? v.maxDesignSpeedMs : topMs;
  const railMassPerM = (heaviestDensity * designSpdMs) / (40 * tl);
  const railCostPerM = railMassPerM * 0.5 * (v.electrifiedRail ? 5 : 1) * (v.monorail ? 1.5 : 1) * terrainMult;
  const routeM = Math.max(0.1, v.routeKm || 1) * 1000;
  const totalTrackMassTons = (railMassPerM * routeM) / 1000;
  const totalTrackCost = railCostPerM * routeM;

  for (const w of warnings) rows.push({ type: 'error', message: w });

  rows.push(
    { type: 'section', label: 'Train Consist Performance (VDS p. 34)' },
    { type: 'data', label: 'Consist Mass & Total Length', value: `${r(totalTrainMassKg / 1000, 1)} t (${cars} cars + loco) · ${r(totalTrainLenM, 1)} m long`, accent: true },
    { type: 'data', label: 'Top Speed (×2.0 Rail Mult)', value: `${r(topKph, 1)} km/h (${r(topMs, 1)} m/s) · Turn Mode: N/A (track-guided)`, accent: true },
    { type: 'data', label: 'Accel / Braking Decel / Stop Dist', value: `+${r(accelMs2, 2)} m/s² / −${r(decelMs2, 2)} m/s²${v.magBrakes ? ' (Mag-Brake)' : ''} · Emergency stop ${r(brakeDistM, 0)} m`, accent: true },
    { type: 'data', label: 'Hill Climb & Adhesion Limit', value: `${gradePct > 0 ? `@ ${gradePct}% grade: ${r(hillClimbMs * 3.6, 1)} km/h (${r(hillClimbMs, 1)} m/s) · ` : ''}Max climbable grade ~${r(maxClimbGradePct, 1)}%` },
    { type: 'data', label: 'Locomotive Power Train & Energy', value: `PT ${r(locoPtMassKg, 0)} kg (${Math.round(locoPtCost).toLocaleString()} Cr) · ${v.electrifiedRail ? `Grid draw ${r(gridSubstationMw, 2)} MW` : `Est. fuel burn ~${r(locoFuelKgHr, 0)} kg/hr`}` },
    { type: 'section', label: `${v.monorail ? 'Monorail Beam' : 'Railroad Track'} Engineering (VDS p. 34)` },
    { type: 'data', label: 'Design Axle Load & Safe Speed', value: `${r(heaviestDensity, 0)} kg/m car density @ ${r(designSpdMs, 1)} m/s (${r(designSpdMs * 3.6, 0)} km/h)` },
    { type: 'data', label: 'Track Steel Mass per Meter', value: `${r(railMassPerM, 1)} kg/m (${r(railMassPerM, 1)} t/km)`, accent: true },
    { type: 'data', label: 'Track Cost per Meter / per km', value: `${r(railCostPerM, 1)} Cr/m · ${Math.round(railCostPerM * 1000).toLocaleString()} Cr/km${v.electrifiedRail ? ' (Elec ×5)' : ''}${terrainMult > 1 ? ` (${terrainClass} ×${terrainMult})` : ''}`, accent: true },
    { type: 'data', label: `Total Route (${r(v.routeKm, 1)} km)`, value: `${r(totalTrackMassTons, 0)} tons rail · ${Math.round(totalTrackCost).toLocaleString()} Cr` },
    ...buildCraftingBugRows({
      massKg: totalTrainMassKg,
      tl,
      costCr: locoPtCost,
      complexity: 'complex',
      cuttingEdge: v.monorail || topKph >= 400,
    })
  );

  if (topKph >= 500) {
    outliers.push(`Ultra-high-speed rail (${r(topKph, 0)} km/h): Maglev / evacuated-tube hyperloop speed regime.`);
  }

  return {
    title: `${v.monorail ? 'Monorail' : 'Train'} · ${r(totalTrainMassKg / 1000, 0)}t Consist (TL${tl})`,
    rows,
    warnings,
    outliers,
    debug: {
      mode: 'train',
      input: v,
      derived: { totalTrainMassKg, topMs: r(topMs, 2), topKph: r(topKph, 1), railMassPerM: r(railMassPerM, 2), railCostPerM: r(railCostPerM, 2), totalTrackCost: Math.round(totalTrackCost) },
    },
  };
}

// ============================================================================
// 6. COMPUTERS, LINKED CLUSTERS & MAKING AIs (VDS pp. 74–76, 107–111)
// ============================================================================
export interface ComputerAiInput {
  tl: number;
  baseRating: number; // 0..10 (max TL - 8)
  portable: boolean; // x0.5 mass, x4 cost
  specialized: boolean; // +1 effective rating for dedicated task
  linkedCluster: 1 | 10 | 100; // 10 => +1 rating, 100 => +2 rating
  isAi: boolean; // AI AWR = effRating - 2, max active SP = AWR^3, software x10
  softwareMode: 'utility' | 'expert' | 'ai_core' | 'emulated';
  storedSkillSp: number; // offline skill library (SP)
  ethicsLocks: 'unrestricted' | 'ethical_locks' | 'hardwired_obedient';
  radHardened: boolean; // EMP & radiation shielding (+20% mass, x2 hardware Cr)
  redundantCores: 1 | 2 | 3; // 1=Simplex, 2=Dual Hot-Standby, 3=Triple Voting Fault-Tolerant
  coolingEnv: 'air' | 'water' | 'vacuum';
  upsBackupHr: number; // internal battery pack duration (hr)
  manipulatorKg: number; // optional robotic arms (10 Cr/kg, VDS p. 74)
  // Full Software & AI Development Schedule (CORPS / VDS Time, Tools & Team Modifiers)
  devTeamSize: number;
  complementarySkills: boolean;
  staffQuality: 'high' | 'avg' | 'marginal' | 'incompetent';
  budgetLevel: 'quarter' | 'half' | 'normal' | '2x4x' | '5x9x';
  timeMod: TimeModKey;
  toolsQuality: ToolsQualityKey;
  workEnv: WorkEnvKey;
}

export const DEFAULT_AI_COMP: ComputerAiInput = {
  tl: 14,
  baseRating: 5,
  portable: false,
  specialized: true,
  linkedCluster: 1,
  isAi: true,
  softwareMode: 'ai_core',
  storedSkillSp: 120,
  ethicsLocks: 'ethical_locks',
  radHardened: false,
  redundantCores: 1,
  coolingEnv: 'air',
  upsBackupHr: 2,
  manipulatorKg: 0,
  devTeamSize: 6,
  complementarySkills: true,
  staffQuality: 'avg',
  budgetLevel: 'normal',
  timeMod: 'normal',
  toolsQuality: 'standard',
  workEnv: 'normal',
};

export const AI_COMP_PRESETS: { name: string; input: ComputerAiInput }[] = [
  { name: 'TL11 Desktop / Tactical (R2)', input: { ...DEFAULT_AI_COMP, tl: 11, baseRating: 2, portable: false, specialized: false, linkedCluster: 1, isAi: false, softwareMode: 'utility', storedSkillSp: 0, upsBackupHr: 1, devTeamSize: 2 } },
  { name: 'TL12 Military Fire-Control (Hardened)', input: { ...DEFAULT_AI_COMP, tl: 12, baseRating: 4, portable: false, specialized: true, linkedCluster: 1, isAi: false, softwareMode: 'expert', storedSkillSp: 40, radHardened: true, redundantCores: 2, upsBackupHr: 4, devTeamSize: 5, toolsQuality: 'good' } },
  { name: 'TL14 Humanoid AI Core (AWR 4)', input: { ...DEFAULT_AI_COMP, tl: 14, baseRating: 5, portable: true, specialized: true, linkedCluster: 1, isAi: true, softwareMode: 'ai_core', storedSkillSp: 150, ethicsLocks: 'ethical_locks', upsBackupHr: 4, devTeamSize: 10, toolsQuality: 'good' } },
  { name: 'VDS p.74 100× Linked TL15 AI', input: { ...DEFAULT_AI_COMP, tl: 15, baseRating: 5, portable: false, specialized: true, linkedCluster: 100, isAi: true, softwareMode: 'ai_core', storedSkillSp: 1000, redundantCores: 3, coolingEnv: 'water', upsBackupHr: 8, devTeamSize: 25, toolsQuality: 'superior', timeMod: 'double' } },
  { name: 'TL17 Android Brain (AWR 5)', input: { ...DEFAULT_AI_COMP, tl: 17, baseRating: 6, portable: true, specialized: true, linkedCluster: 1, isAi: true, softwareMode: 'ai_core', storedSkillSp: 500, radHardened: true, upsBackupHr: 24, manipulatorKg: 31.3, devTeamSize: 12, toolsQuality: 'superior' } },
];

export function calcComputerAi(v: ComputerAiInput): CalcResult {
  const tl = Math.max(1, Math.min(19, Math.round(v.tl || 12)));
  const baseR = Math.max(0, Math.round(v.baseRating || 0));
  const maxR = Math.max(0, tl - 8);
  const warnings: string[] = [];
  const outliers: string[] = [];
  const rows: OutputRow[] = [];

  if (tl < 9) warnings.push('Electronic computers require TL 9+ (VDS p. 74).');
  if (baseR > maxR && tl >= 9) warnings.push(`Base Rating ${baseR} exceeds TL ${tl} maximum single-computer Rating (${maxR} = TL − 8).`);

  // Exact VDS p. 74 formula: 1000 * 8^R / 10^(TL - 9) kg
  const rawSingleMassKg = tl >= 9 ? (1000 * Math.pow(8, baseR)) / Math.pow(10, tl - 9) : 0;
  const singleMassKg = rawSingleMassKg * (v.portable ? 0.5 : 1.0);
  const singleCost = rawSingleMassKg * 100 * (v.portable ? 4.0 : 1.0);

  const count = v.linkedCluster;
  const linkBonus = count === 100 ? 2 : count === 10 ? 1 : 0;
  const specBonus = v.specialized ? 1 : 0;
  const effRating = baseR + linkBonus + specBonus;

  const cores = v.redundantCores || 1;
  const radMassMult = v.radHardened ? 1.2 : 1.0;
  const radCostMult = v.radHardened ? 2.0 : 1.0;

  const coreMassKg = singleMassKg * count * cores * radMassMult;
  const coreVolM3 = coreMassKg / 1000;
  const coreHwCost = singleCost * count * cores * radCostMult;
  const powerKw = coreMassKg * 0.01; // 10 W/kg (VDS p. 74)

  // Cooling & UPS Battery Pack (VDS pp. 15, 23–24)
  const coolEnv = v.coolingEnv || 'air';
  const envMult = coolEnv === 'water' ? 0.2 : coolEnv === 'vacuum' ? 5.0 : 0.5;
  const radAreaM2 = ((powerKw * 10) / Math.pow(tl, 3)) * envMult;
  const upsHr = Math.max(0, v.upsBackupHr || 0);
  const battWhKg = 0.004 * Math.pow(tl, 4);
  const upsMassKg = upsHr > 0 ? (powerKw * 1000 * upsHr) / Math.max(1, battWhKg) : 0;
  const upsCostCr = upsMassKg * 50;

  // AI & Software Rules (VDS pp. 74–76)
  const swMode = v.isAi ? (v.softwareMode === 'emulated' ? 'emulated' : 'ai_core') : (v.softwareMode === 'expert' ? 'expert' : 'utility');
  const aiAwr = v.isAi ? effRating - 2 : 0;
  const aiActiveSp = v.isAi && aiAwr > 0 ? Math.pow(aiAwr, 3) : 0;
  const storedSp = Math.max(0, Math.round(v.storedSkillSp || 0));
  // Skill library storage & commercial licensing (~500 Cr per stored SP at TL14, halved per TL above 14)
  const storedSpCost = storedSp * 500 * Math.pow(0.85, Math.max(0, tl - 12));
  const aiSelfTrainDays = storedSp > 0 ? Math.max(0.1, (storedSp * 30) / 100) : 0; // ×100 human training rate

  const ethics = v.ethicsLocks || 'ethical_locks';
  const ethicsCostMult = !v.isAi ? 1.0 : ethics === 'hardwired_obedient' ? 1.5 : ethics === 'ethical_locks' ? 1.2 : 1.0;
  const ethicsOverrideDiff = ethics === 'hardwired_obedient' ? effRating + 6 : ethics === 'ethical_locks' ? effRating + 3 : 0;

  const baseProgCost = Math.pow(effRating + 1, 2) * 10000;
  const swMult = swMode === 'emulated' ? 25 : swMode === 'ai_core' ? 10 : swMode === 'expert' ? 3 : 1;
  const rawProgCost = baseProgCost * swMult * ethicsCostMult;

  if (v.isAi && aiAwr < 3) {
    warnings.push(`AI AWR is ${aiAwr} (< 3): Sub-human intelligence (animal/expert-system level). Humanoid-equivalent AI (AWR 3+) normally needs Effective Rating 5+ (TL 14+ or linked/specialized cluster, VDS p. 74).`);
  }
  if (swMode === 'emulated' && tl < 15) {
    warnings.push('Uploaded / Emulated Human Mind software normally requires TL 15+ neural mapping.');
  }

  // Full CORPS / VDS Software & AI Development Schedule (Time, Tools, Work Env, Staff, Budget, Team)
  const devTeam = Math.max(1, Math.round(v.devTeamSize || 1));
  const staffOpt = v.staffQuality || 'avg';
  const budgetOpt = v.budgetLevel || 'normal';
  const timeOpt = TIME_MOD_OPTS.find((t) => t.id === (v.timeMod || 'normal')) || TIME_MOD_OPTS[2];
  const toolOpt = TOOLS_QUALITY_OPTS.find((t) => t.id === (v.toolsQuality || 'standard')) || TOOLS_QUALITY_OPTS[3];
  const envOpt = WORK_ENV_OPTS.find((e) => e.id === (v.workEnv || 'normal')) || WORK_ENV_OPTS[1];

  const staffMod = staffOpt === 'high' ? -1 : staffOpt === 'marginal' ? 1 : staffOpt === 'incompetent' ? 2 : 0;
  const budgetMod = budgetOpt === 'quarter' ? 2 : budgetOpt === 'half' ? 1 : budgetOpt === '2x4x' ? -1 : budgetOpt === '5x9x' ? -2 : 0;
  const budgetCostMult = budgetOpt === 'quarter' ? 0.25 : budgetOpt === 'half' ? 0.5 : budgetOpt === '2x4x' ? 2.5 : budgetOpt === '5x9x' ? 6.0 : 1.0;

  // Software project Size scales logarithmically from cost / rating (comparable to VDS p. 107 complexity Size)
  const rawSwSize = Math.max(1, effRating * 1.5 + (v.isAi ? 4 : swMode === 'expert' ? 2 : 0) + (swMode === 'emulated' ? 3 : 0));
  const teamDiv = Math.max(1, Math.sqrt(devTeam) * (v.complementarySkills ? 1.25 : 1.0));
  const swInherentPenalty = Math.max(0, staffMod + budgetMod + envOpt.diffMod + toolOpt.diffMod);
  const devDiff = Math.max(
    1,
    Math.round(
      rawSwSize / 2 +
      (v.isAi ? 2 : 0) +
      staffMod +
      budgetMod +
      timeOpt.diffMod +
      toolOpt.diffMod +
      envOpt.diffMod -
      Math.floor(Math.log2(devTeam) * 0.5)
    )
  );
  const devDiffScale = Math.pow(1.22, Math.max(0, swInherentPenalty)) * (staffOpt === 'marginal' ? 1.3 : staffOpt === 'incompetent' ? 1.8 : 1.0);
  const baseDevDays = Math.pow(2, rawSwSize * 0.65) * 3 * devDiffScale;
  const devDays = Math.max(1, (baseDevDays / teamDiv) * timeOpt.timeMult * toolOpt.timeMult * envOpt.timeMult);
  const totalProgCost = rawProgCost * budgetCostMult + storedSpCost;

  // Intrusion / Cybersecurity Defense Rating (CORPS / VDS p. 75)
  const securityDiff = Math.max(2, effRating + (v.radHardened ? 2 : 0) + (cores >= 3 ? 2 : cores === 2 ? 1 : 0) + (v.isAi ? 2 : 0));

  // Optional Manipulator Arms (VDS p. 74: 10 Cr/kg, 1m^3/1000kg)
  const manipKg = Math.max(0, v.manipulatorKg || 0);
  const manipCost = manipKg * 10;

  const totalMassKg = coreMassKg + upsMassKg + manipKg;
  const totalCostCr = coreHwCost + upsCostCr + totalProgCost + manipCost;

  for (const w of warnings) rows.push({ type: 'error', message: w });

  const redLabels: Record<number, string> = { 1: 'Simplex (1× core)', 2: 'Dual Hot-Standby (2× cores)', 3: 'Triple Voting Fail-Safe (3× cores)' };
  const ethicsLabels: Record<ComputerAiInput['ethicsLocks'], string> = {
    unrestricted: 'Unrestricted (Full autonomy, no locks)',
    ethical_locks: `Asimov / Ethical Locks (Override Diff ${ethicsOverrideDiff}, ×1.2 software Cr)`,
    hardwired_obedient: `Hardwired Obedience Firmware (Override Diff ${ethicsOverrideDiff}, ×1.5 software Cr)`,
  };

  rows.push(
    { type: 'section', label: 'Computer & AI Hardware (VDS pp. 74–76)' },
    { type: 'data', label: 'Base → Effective Rating', value: `R${baseR}${linkBonus ? ` +${linkBonus} (${count}× linked)` : ''}${specBonus ? ' +1 (specialized)' : ''} = Effective R${effRating} (TL${tl} max base R${maxR})`, accent: true },
    { type: 'data', label: 'Hardware Mass & Volume', value: `${coreMassKg < 1 ? `${r(coreMassKg * 1000, 1)} g` : `${r(coreMassKg, 2)} kg`} · ${coreVolM3 < 0.01 ? `${r(coreVolM3 * 1e6, 0)} cc` : `${r(coreVolM3, 3)} m³`}${v.portable ? ' (Portable ×0.5)' : ''}${v.radHardened ? ' · EMP/Rad Hardened' : ''}`, accent: true },
    { type: 'data', label: 'Redundancy & Intrusion Security', value: `${redLabels[cores]} · Cyber Intrusion Diff ${securityDiff}`, accent: true },
    { type: 'data', label: 'Power, Cooling & UPS Backup', value: `${powerKw < 1 ? `${r(powerKw * 1000, 1)} W` : `${r(powerKw, 2)} kW`} · ${r(radAreaM2, 3)} m² (${coolEnv})${upsHr > 0 ? ` · ${upsHr}h UPS (${r(upsMassKg, 2)} kg, ${Math.round(upsCostCr).toLocaleString()} Cr)` : ''}` },
    { type: 'data', label: 'Hardware Cost', value: `${Math.round(coreHwCost + upsCostCr).toLocaleString()} Cr${v.portable ? ' (×4 portable)' : ''}${v.radHardened ? ' (×2 EMP/Rad)' : ''}` }
  );

  if (v.isAi) {
    rows.push(
      { type: 'section', label: 'Artificial Intelligence Profile (VDS pp. 74–76)' },
      { type: 'data', label: 'AI Awareness (AWR = Eff. Rating − 2)', value: `AWR ${aiAwr}${aiAwr >= 6 ? ' (Superhuman genius)' : aiAwr >= 4 ? ' (Human-grade sentient AI)' : aiAwr === 3 ? ' (Minimum humanoid AI)' : ' (Non-sentient / narrow AI)'}`, accent: true },
      { type: 'data', label: 'Active & Stored Skill Pools', value: `${aiActiveSp.toLocaleString()} active SP (AWR³) · ${storedSp.toLocaleString()} offline SP library${storedSp > 0 ? ` (~${r(aiSelfTrainDays, 1)} days @ ×100 self-training)` : ''}`, accent: true },
      { type: 'data', label: 'Behavioral / Ethics Architecture', value: ethicsLabels[ethics] }
    );
  }

  const aiDebugDiff = Math.max(1, devDiff - 1);
  const aiDebugDaysPerBug = Math.max(0.5, devDays * 0.12 * (1 + Math.max(0, aiDebugDiff - 4) * 0.12));

  rows.push(
    { type: 'section', label: 'Software / AI Development & Time/Tools Modifiers (VDS pp. 74, 107–111)' },
    { type: 'data', label: 'Coding / Training Difficulty', value: `Difficulty ${devDiff} (${swMode.replace('_', ' ').toUpperCase()}, Time ${signed(timeOpt.diffMod)}, Tools ${signed(toolOpt.diffMod)}, Env ${signed(envOpt.diffMod)}, Staff ${signed(staffMod)}, Budget ${signed(budgetMod)})`, accent: true },
    { type: 'data', label: 'Development Schedule', value: `${r(devDays, 1)} days (${r(devDays / 30, 1)} mo) · Team of ${devTeam}${v.complementarySkills ? ' (complementary)' : ''}`, accent: true },
    { type: 'data', label: 'Software / AI Dev Cost', value: `${Math.round(totalProgCost).toLocaleString()} Cr (Core ${Math.round(rawProgCost * budgetCostMult).toLocaleString()} Cr${storedSp > 0 ? ` + ${Math.round(storedSpCost).toLocaleString()} Cr skills` : ''})` },
    { type: 'data', label: 'Debugging / Patching Check', value: `Diff ${aiDebugDiff} · ~${fmtDurationDays(aiDebugDaysPerBug)}/bug (scales w/ Diff & tools · attach bugs below)` }
  );

  if (manipKg > 0) {
    rows.push(
      { type: 'section', label: 'Robotic Manipulator Arms (VDS p. 74)' },
      { type: 'data', label: 'Manipulator Mass / Vol / Cost', value: `${r(manipKg, 1)} kg (${r(manipKg / 1000, 3)} m³) · ${Math.round(manipCost).toLocaleString()} Cr` }
    );
  }

  rows.push(
    { type: 'section', label: 'Complete System Totals' },
    { type: 'data', label: 'Total Mass & Turnkey Cost', value: `${totalMassKg < 1 ? `${r(totalMassKg * 1000, 1)} g` : `${r(totalMassKg, 2)} kg`} · ${Math.round(totalCostCr).toLocaleString()} Cr (HW + UPS + Software${manipKg > 0 ? ' + Arms' : ''})`, accent: true }
  );

  if (v.isAi && aiAwr >= 7) {
    outliers.push(`Transcendent AI (AWR ${aiAwr}, ${aiActiveSp.toLocaleString()} SP): Planetary/strategic superintelligence tier.`);
  }

  return {
    title: v.isAi ? `AI Core · AWR ${aiAwr} (Eff. R${effRating}, TL${tl})` : `Computer · Eff. R${effRating} (TL${tl})`,
    rows,
    warnings,
    outliers,
    debug: {
      mode: 'ai_comp',
      input: v,
      derived: { effRating, coreMassKg: r(coreMassKg, 3), powerKw: r(powerKw, 4), totalMassKg: r(totalMassKg, 3), totalHwCost: Math.round(coreHwCost + upsCostCr), aiAwr, aiActiveSp, aiCoreProgCost: Math.round(totalProgCost), devDiff, devDays: r(devDays, 1), securityDiff },
    },
  };
}

// ============================================================================
// 7. BUILDINGS / STATIC STRUCTURES WITH AV (VDS pp. 94, 101 & CORPS v1.0 p. 47)
// ============================================================================
export type BuildingWallKey =
  | 'light_int'
  | 'heavy_int'
  | 'wood'
  | 'brick'
  | 'stone'
  | 'concrete'
  | 'vds_armor';

export const BUILDING_WALLS: { id: BuildingWallKey; label: string; av: number; kgPerM2: number; costPerM2: number }[] = [
  { id: 'light_int', label: 'Light Interior / Drywall (AV 2, CORPS p.47)',  av: 2,  kgPerM2: 30,  costPerM2: 40 },
  { id: 'heavy_int', label: 'Heavy Interior / Plaster (AV 3, CORPS p.47)',  av: 3,  kgPerM2: 60,  costPerM2: 75 },
  { id: 'wood',      label: 'Wood Exterior Frame (AV 4, CORPS p.47)',       av: 4,  kgPerM2: 90,  costPerM2: 120 },
  { id: 'brick',     label: 'Brick Masonry Wall (AV 8, CORPS p.47)',        av: 8,  kgPerM2: 240, costPerM2: 220 },
  { id: 'stone',     label: 'Heavy Stone Wall (AV 12, CORPS p.47)',         av: 12, kgPerM2: 450, costPerM2: 350 },
  { id: 'concrete',  label: 'Reinforced Concrete (AV 16, CORPS p.47)',      av: 16, kgPerM2: 600, costPerM2: 500 },
  { id: 'vds_armor', label: 'Custom VDS Fortified Armor Wall (set AV)',     av: 50, kgPerM2: 0,   costPerM2: 0 },
];

export interface BuildingInput {
  tl: number;
  lengthM: number;
  widthM: number;
  heightM: number;
  floors: number;
  wallType: BuildingWallKey;
  customWallAv: number;
  roofAv: number; // 0 = same as wall
  wallMat: MaterialClassKey;
  foundation: 'surface' | 'bermed' | 'underground';
  doorType: 'standard' | 'reinforced' | 'blast_door';
  sealedHabitat: boolean; // pressurized / CBRN / bunker sealing
  climateLvl: number; // 0..3 HVAC / orbital thermal control
  lifeSupportPeople: number;
  backupGenKw: number;
  // Construction Schedule (Time & Tools modifiers)
  crewSize: number;
  timeMod: TimeModKey;
  toolsQuality: ToolsQualityKey;
}

export const DEFAULT_BUILDING: BuildingInput = {
  tl: 10,
  lengthM: 20,
  widthM: 12,
  heightM: 8,
  floors: 2,
  wallType: 'brick',
  customWallAv: 60,
  roofAv: 0,
  wallMat: 'composite',
  foundation: 'surface',
  doorType: 'standard',
  sealedHabitat: false,
  climateLvl: 1,
  lifeSupportPeople: 0,
  backupGenKw: 0,
  crewSize: 12,
  timeMod: 'normal',
  toolsQuality: 'standard',
};

export const BUILDING_PRESETS: { name: string; input: BuildingInput }[] = [
  { name: '2-Story Brick House', input: DEFAULT_BUILDING },
  { name: 'VDS p.101 Skyscraper (50×50×100m)', input: { ...DEFAULT_BUILDING, tl: 10, lengthM: 50, widthM: 50, heightM: 100, floors: 30, wallType: 'concrete', doorType: 'reinforced', backupGenKw: 200, crewSize: 120, toolsQuality: 'good' } },
  { name: 'TL11 Underground Bunker', input: { ...DEFAULT_BUILDING, tl: 11, lengthM: 10, widthM: 8, heightM: 3.5, floors: 1, wallType: 'vds_armor', customWallAv: 150, roofAv: 120, wallMat: 'composite', foundation: 'underground', doorType: 'blast_door', sealedHabitat: true, climateLvl: 2, lifeSupportPeople: 8, backupGenKw: 25, crewSize: 20 } },
  { name: 'TL13 Lunar Dome Habitat', input: { ...DEFAULT_BUILDING, tl: 13, lengthM: 30, widthM: 30, heightM: 12, floors: 3, wallType: 'vds_armor', customWallAv: 40, roofAv: 40, wallMat: 'light', foundation: 'bermed', doorType: 'blast_door', sealedHabitat: true, climateLvl: 3, lifeSupportPeople: 40, backupGenKw: 150, crewSize: 30, toolsQuality: 'superior' } },
];

export function calcBuilding(v: BuildingInput): CalcResult {
  const tl = Math.max(1, Math.min(19, Math.round(v.tl || 10)));
  const L = Math.max(1, v.lengthM || 10);
  const W = Math.max(1, v.widthM || 10);
  const H = Math.max(2, v.heightM || 4);
  const floors = Math.max(1, Math.round(v.floors || 1));
  const foundation = v.foundation || 'surface';
  const doorType = v.doorType || 'standard';
  const climLvl = Math.max(0, Math.min(3, Math.round(v.climateLvl ?? 1)));
  const warnings: string[] = [];
  const outliers: string[] = [];
  const rows: OutputRow[] = [];

  const wallDef = BUILDING_WALLS.find((w) => w.id === v.wallType) || BUILDING_WALLS[3];
  const mat = MATERIAL_CLASSES.find((m) => m.id === v.wallMat) || MATERIAL_CLASSES[2];

  const footprintM2 = L * W;
  const totalFloorAreaM2 = footprintM2 * floors;
  const volumeM3 = L * W * H;
  const wallAreaM2 = 2 * (L + W) * H;
  const roofAreaM2 = footprintM2;

  const baseWallAv = v.wallType === 'vds_armor' ? Math.max(1, v.customWallAv || 20) : wallDef.av;
  const baseRoofAv = v.roofAv > 0 ? v.roofAv : baseWallAv;
  const earthWallBonus = foundation === 'underground' ? 40 : foundation === 'bermed' ? 10 : 0;
  const earthRoofBonus = foundation === 'underground' ? 40 : 0;
  const wallAv = baseWallAv + earthWallBonus;
  const roofAv = baseRoofAv + earthRoofBonus;
  const foundCostMult = foundation === 'underground' ? 2.0 : foundation === 'bermed' ? 1.35 : 1.0;

  const doorAv = doorType === 'blast_door' ? wallAv : doorType === 'reinforced' ? Math.max(12, Math.round(baseWallAv * 0.6)) : 3;
  const doorCost = doorType === 'blast_door' ? wallAv * 500 : doorType === 'reinforced' ? 2500 : 400;

  // Compute wall & roof mass/cost
  let wallMassKg = 0;
  let wallCost = 0;
  let wallThickMm = 0;
  if (v.wallType === 'vds_armor') {
    const avPer10 = Math.max(1, vdsArmorAv10mm(tl));
    const uWall = baseWallAv / avPer10;
    const uRoof = baseRoofAv / avPer10;
    wallThickMm = uWall * 10 * mat.thickMult;
    wallMassKg = (uWall * wallAreaM2 + uRoof * roofAreaM2) * 50 * mat.massMult;
    wallCost = (Math.max(0.5, uWall) * wallAreaM2 + Math.max(0.5, uRoof) * roofAreaM2) * 500 * mat.costMult;
  } else {
    wallMassKg = (wallAreaM2 + roofAreaM2) * wallDef.kgPerM2;
    wallCost = (wallAreaM2 + roofAreaM2) * wallDef.costPerM2 + totalFloorAreaM2 * 80;
  }

  // Static internal structure AV (VDS p. 38 stressed to 1G gravity = 10 m/s^2)
  const reqStructAv = Math.max(2, Math.ceil(Math.sqrt(((wallMassKg / 1000) * 10) / 10)));
  const combatStructAv = reqStructAv * 5;
  const structUnits = reqStructAv / Math.max(1, vdsStructAv10mm(tl));
  const structCost = structUnits * 500 * (wallAreaM2 + roofAreaM2) * 0.25;

  // Optional pressurized/CBRN sealing, HVAC, life support & backup generator
  const sealCost = v.sealedHabitat ? structCost * 1.0 + (wallAreaM2 + roofAreaM2) * 100 : 0;
  const hvacMassKg = climLvl > 0 ? volumeM3 * (3 / tl) * climLvl : 0;
  const hvacCost = hvacMassKg * 120;
  const lsVol = Math.max(0, v.lifeSupportPeople || 0) * 10;
  const lsMassKg = lsVol > 0 ? lsVol * (40 / tl) : 0;
  const lsCost = lsMassKg * 1000;
  const genKw = Math.max(0, v.backupGenKw || 0);
  const genMassKg = genKw > 0 ? (genKw * 1000) / (tl * tl * 2) + (genKw * 25) / tl : 0;
  const genCost = genMassKg * 6;

  // Construction Schedule with Time & Tools modifiers (VDS p. 107)
  const crew = Math.max(1, Math.round(v.crewSize || 10));
  const timeOpt = TIME_MOD_OPTS.find((t) => t.id === (v.timeMod || 'normal')) || TIME_MOD_OPTS[2];
  const toolOpt = TOOLS_QUALITY_OPTS.find((t) => t.id === (v.toolsQuality || 'standard')) || TOOLS_QUALITY_OPTS[3];
  const bldgSize = Math.max(2, Math.round(Math.log2(Math.max(1, wallMassKg / 1000)) + 4));
  const inherentBldgMod = (v.sealedHabitat ? 2 : 0) + (foundation === 'underground' ? 2 : 0) + toolOpt.diffMod;
  const buildDiff = Math.max(1, Math.round(bldgSize / 3 + inherentBldgMod + timeOpt.diffMod));
  const bldgDiffScale = 1 + Math.max(0, buildDiff - 4) * 0.1;
  const buildDays = Math.max(2, ((Math.sqrt(Math.max(1, wallMassKg / 100)) * (v.sealedHabitat ? 1.5 : 1.0) * foundCostMult * bldgDiffScale) / Math.sqrt(crew)) * timeOpt.timeMult * toolOpt.timeMult);

  // Official VDS p. 101 Structural Collapse & Demolition Rules ("Blowing things up")
  const collapseThresholdHits = Math.max(1, volumeM3 / 250);
  const demoThresholdHits = Math.max(1, (L * W * 1) / 250);
  const guaranteedDemoHits = demoThresholdHits * 6; // Skill 5 vs Diff 5 = automatic collapse
  const minTampedTntPerPointKg = Math.pow(Math.max(1, wallAv + 1) / 10, 2) * 0.25;

  // CORPS Size Mod & Toughness (VDS p. 92 & p. 96)
  const volIdx =
    volumeM3 < 4 ? 0 : volumeM3 < 32 ? 1 : volumeM3 < 250 ? 2 : volumeM3 < 2000 ? 3 :
    volumeM3 < 16000 ? 4 : volumeM3 < 125000 ? 5 : volumeM3 < 1000000 ? 6 : 7;
  const sizeMod = [-1, -2, -3, -4, -5, -6, -7, -8][volIdx];
  const toughMult = [1.0, 0.5, 0.25, 0.13, 0.06, 0.03, 0.02, 0.01][volIdx];

  const totalCost = (wallCost + structCost) * foundCostMult + doorCost + sealCost + hvacCost + lsCost + genCost;

  if (v.sealedHabitat && v.lifeSupportPeople <= 0) {
    warnings.push('Sealed / pressurized bunker or habitat has 0 people assigned to Life Support — add Life Support capacity if occupied.');
  }

  for (const w of warnings) rows.push({ type: 'error', message: w });

  const climNames = ['None', 'Standard (±20°C)', 'Harsh (±40°C)', 'Orbital/Extreme (±60°C)'];

  rows.push(
    { type: 'section', label: 'Static Building Combat Profile (CORPS p. 47 & VDS p. 94)' },
    { type: 'data', label: 'Wall AV / Roof AV / Entry Doors', value: `Walls AV ${wallAv}${earthWallBonus > 0 ? ` (${baseWallAv}+${earthWallBonus} earth)` : ''}${wallThickMm > 0 ? ` · ${r(wallThickMm, 1)} mm` : ''} · Roof AV ${roofAv} · Door AV ${doorAv}`, accent: true },
    { type: 'data', label: 'Internal Frame / Structure AV', value: `Combat Struct AV ${combatStructAv} (Frame ${reqStructAv}×5 @ 1G static load) · ${foundation.toUpperCase()}`, accent: true },
    { type: 'data', label: 'CORPS Size Mod & Toughness', value: `Size Mod ${signed(sizeMod)} · Toughness ×${toughMult} (${r(volumeM3, 0)} m³ enclosed)`, accent: true },
    { type: 'data', label: 'Dimensions & Floor Space', value: `${L}m L × ${W}m W × ${H}m H · ${floors} floor(s) · ${r(totalFloorAreaM2, 0)} m² total floor area` },
    { type: 'section', label: 'Structural Collapse & Demolition (VDS p. 101)' },
    { type: 'data', label: 'Random-Fire Collapse Threshold (Vol ÷ 250)', value: `${r(collapseThresholdHits, 1)} penetrating structural hits per +1 Collapse Skill (rolls vs Diff 5)`, accent: true },
    { type: 'data', label: 'Collapse Severity (Margin of Success)', value: 'Margin 0: ≥10% cave-in · +1: ~50% collapse · +2+: Total collapse (rubble 1d10 lethal DV)' },
    { type: 'data', label: 'Deliberate Demolition Threshold (L×W ÷ 250)', value: `${r(demoThresholdHits, 1)} placed charges per +1 Collapse Skill`, accent: true },
    { type: 'data', label: 'Guaranteed Controlled Demolition (6×)', value: `${Math.ceil(guaranteedDemoHits)} placed charges (Skill 5 vs Diff 5) · ~${r(minTampedTntPerPointKg, 2)} kg tamped TNT/charge to breach AV ${wallAv}`, accent: true },
    { type: 'section', label: 'Construction Schedule, Cost & Facility Systems' },
    { type: 'data', label: 'Construction Difficulty & Timeline', value: `Diff ${buildDiff} (Time ${signed(timeOpt.diffMod)}, Tools ${signed(toolOpt.diffMod)}) · ~${r(buildDays, 0)} days (${r(buildDays / 30, 1)} mo) w/ ${crew} crew · Bug-fix ~${fmtDurationDays(Math.max(0.5, buildDays * 0.12))}/bug (Diff ${Math.max(2, buildDiff - 2)})`, accent: true },
    { type: 'data', label: 'Estimated Shell Mass & Total Cost', value: `~${r(wallMassKg / 1000, 1)} t shell · ${Math.round(totalCost).toLocaleString()} Cr total${v.sealedHabitat ? ' (CBRN/Vacuum Sealed)' : ''}` },
    { type: 'data', label: 'HVAC, Life Support & Backup Power', value: `HVAC: ${climNames[climLvl]}${v.lifeSupportPeople > 0 ? ` · LS ${v.lifeSupportPeople} ppl (${r(lsMassKg, 0)} kg)` : ''}${genKw > 0 ? ` · ${genKw} kW Gen (${r(genMassKg, 0)} kg)` : ''}` }
  );

  if (wallAv >= 200) {
    outliers.push(`Hardened fortress / nuclear bunker (Wall AV ${wallAv}): Resists tank main guns and heavy artillery.`);
  }

  return {
    title: `Building · ${L}×${W}×${H}m AV ${wallAv} (TL${tl})`,
    rows,
    warnings,
    outliers,
    debug: {
      mode: 'building',
      input: v,
      derived: { volumeM3, totalFloorAreaM2, wallAv, roofAv, doorAv, combatStructAv, buildDiff, buildDays: r(buildDays, 1), collapseThresholdHits: r(collapseThresholdHits, 2), demoThresholdHits: r(demoThresholdHits, 2), guaranteedDemoHits: Math.ceil(guaranteedDemoHits), totalCost: Math.round(totalCost) },
    },
  };
}

// ============================================================================
// 8. PERSONAL BODY ARMOR, RIGID PLATES, SHIELDS & POWERED BATTLESUITS
//    Official CORPS v1.0 pp. 64–66, 70 & CORPS VDS 1.0 pp. 48–54, 60, 71–72
// ============================================================================
export type ArmorConstruction =
  | 'soft'
  | 'rigid'
  | 'archaic_soft'
  | 'chain'
  | 'scale_lamellar'
  | 'common_clothing';

export type ArmorLimbKey =
  | 'head'
  | 'torso'
  | 'abdomen'
  | 'lArm'
  | 'rArm'
  | 'lHand'
  | 'rHand'
  | 'lLeg'
  | 'rLeg'
  | 'lFoot'
  | 'rFoot';

export type ShieldTypeKey =
  | 'buckler'
  | 'targe_round'
  | 'heater'
  | 'kite'
  | 'tower_pavise'
  | 'riot_ballistic';

export type ArmorMaterialKey =
  | MaterialClassKey
  | 'cloth'
  | 'gambeson'
  | 'soft_leather'
  | 'boiled_leather'
  | 'rawhide'
  | 'softwood'
  | 'hardwood'
  | 'plywood'
  | 'bronze'
  | 'iron'
  | 'mild_steel'
  | 'hardened_steel'
  | 'aluminum'
  | 'kevlar'
  | 'titanium'
  | 'ceramic_comp'
  | 'heavy_alloy'
  | 'transparent_poly';

export interface ArmorMaterialDef {
  id: ArmorMaterialKey;
  label: string;
  minTl: number;
  thickMult: number;
  massMult: number;
  costMult: number;
  category: 'textile' | 'wood' | 'metal' | 'modern';
}

export const ARMOR_MATERIALS: ArmorMaterialDef[] = [
  // Textiles & Hides
  { id: 'cloth', label: 'Woven Cloth / Linen / Wool (TL1+)', minTl: 1, thickMult: 6.5, massMult: 0.55, costMult: 0.25, category: 'textile' },
  { id: 'gambeson', label: 'Quilted Gambeson / Padded Cloth (TL2+)', minTl: 2, thickMult: 5.5, massMult: 0.60, costMult: 0.35, category: 'textile' },
  { id: 'soft_leather', label: 'Soft Leather / Hide (TL1+)', minTl: 1, thickMult: 5.2, massMult: 0.65, costMult: 0.40, category: 'textile' },
  { id: 'boiled_leather', label: 'Boiled / Hardened Leather (Cuir Bouilli, TL2+)', minTl: 2, thickMult: 4.5, massMult: 0.70, costMult: 0.55, category: 'textile' },
  { id: 'rawhide', label: 'Layered Rawhide (TL1+)', minTl: 1, thickMult: 4.8, massMult: 0.75, costMult: 0.45, category: 'textile' },
  // Woods (Shields & Archaic)
  { id: 'softwood', label: 'Softwood / Plank Pine / Limewood (TL1+)', minTl: 1, thickMult: 5.5, massMult: 0.65, costMult: 0.35, category: 'wood' },
  { id: 'hardwood', label: 'Oak / Ash Hardwood (TL1+)', minTl: 1, thickMult: 4.5, massMult: 0.75, costMult: 0.50, category: 'wood' },
  { id: 'plywood', label: 'Laminated Wood / Plywood / Wicker (TL2+)', minTl: 2, thickMult: 4.2, massMult: 0.70, costMult: 0.65, category: 'wood' },
  // Metals (Medieval & Industrial)
  { id: 'bronze', label: 'Cast / Hammered Bronze (TL3+)', minTl: 3, thickMult: 1.35, massMult: 1.25, costMult: 1.40, category: 'metal' },
  { id: 'iron', label: 'Wrought Iron (TL4+)', minTl: 4, thickMult: 1.25, massMult: 1.15, costMult: 0.85, category: 'metal' },
  { id: 'mild_steel', label: 'Medieval / Mild Steel (TL5+)', minTl: 5, thickMult: 1.05, massMult: 1.00, costMult: 1.00, category: 'metal' },
  { id: 'hardened_steel', label: 'Hardened / Tempered Plate Steel (TL6+)', minTl: 6, thickMult: 0.92, massMult: 0.95, costMult: 1.45, category: 'metal' },
  // Modern & Sci-Fi
  { id: 'aluminum', label: 'Light Alloy / Aluminum (TL9+)', minTl: 9, thickMult: 1.50, massMult: 0.70, costMult: 1.80, category: 'modern' },
  { id: 'kevlar', label: 'Aramid / Kevlar / Ballistic Weave (TL9+)', minTl: 9, thickMult: 1.60, massMult: 0.58, costMult: 2.10, category: 'modern' },
  { id: 'titanium', label: 'Titanium Alloy (TL10+)', minTl: 10, thickMult: 0.95, massMult: 0.72, costMult: 3.20, category: 'modern' },
  { id: 'ceramic_comp', label: 'Ceramic / Composite Ballistic Plate (TL10+)', minTl: 10, thickMult: 1.00, massMult: 0.78, costMult: 2.40, category: 'modern' },
  { id: 'heavy_alloy', label: 'Heavy / Tungsten / DU Alloy (TL10+)', minTl: 10, thickMult: 0.80, massMult: 1.20, costMult: 2.50, category: 'modern' },
  { id: 'transparent_poly', label: 'Transparent Polycarbonate / Armored Glass (TL9+)', minTl: 9, thickMult: 3.00, massMult: 1.40, costMult: 4.00, category: 'modern' },
];

export interface ShieldTypeDef {
  id: ShieldTypeKey;
  label: string;
  defaultAreaM2: number;
  defaultAv: number;
  blockBonus: number;
  sizeMod: number;
  defaultLengthCm: number;
  defaultWidthCm: number;
  defaultDepthCm: number;
  aglPenalty: number;
  coverageNote: string;
}

export const SHIELD_TYPES: ShieldTypeDef[] = [
  { id: 'buckler', label: 'Buckler (Small Fist Shield · +1 Block/Parry, CORPS p. 62)', defaultAreaM2: 0.12, defaultAv: 3, blockBonus: 1, sizeMod: 3, defaultLengthCm: 39, defaultWidthCm: 39, defaultDepthCm: 7, aglPenalty: 0, coverageNote: 'Weapon hand & forearm parrying' },
  { id: 'targe_round', label: 'Round / Viking Shield (Medium · +2 Block/Parry, CORPS p. 62)', defaultAreaM2: 0.50, defaultAv: 4, blockBonus: 2, sizeMod: 7, defaultLengthCm: 80, defaultWidthCm: 80, defaultDepthCm: 8, aglPenalty: 0, coverageNote: 'Torso, off-hand arm & upper thighs' },
  { id: 'heater', label: 'Medieval Heater Shield (Medium · +2 Block/Parry, CORPS p. 62)', defaultAreaM2: 0.46, defaultAv: 4, blockBonus: 2, sizeMod: 7, defaultLengthCm: 78, defaultWidthCm: 62, defaultDepthCm: 8, aglPenalty: 0, coverageNote: 'Torso, abdomen & upper arm' },
  { id: 'kite', label: 'Norman Kite Shield (Medium-Large · +2 Block/Parry, CORPS p. 62)', defaultAreaM2: 0.68, defaultAv: 4, blockBonus: 2, sizeMod: 9, defaultLengthCm: 120, defaultWidthCm: 62, defaultDepthCm: 9, aglPenalty: 0, coverageNote: 'Torso, abdomen & upper legs' },
  { id: 'tower_pavise', label: 'Tower / Pavise Shield (Large · +3 Block/Parry, CORPS p. 62)', defaultAreaM2: 1.05, defaultAv: 5, blockBonus: 3, sizeMod: 12, defaultLengthCm: 130, defaultWidthCm: 82, defaultDepthCm: 12, aglPenalty: -1, coverageNote: 'Full body front arc cover (can prop as mobile wall)' },
  { id: 'riot_ballistic', label: 'Riot / Ballistic Shield (Modern · +3 Block/Parry)', defaultAreaM2: 0.65, defaultAv: 14, blockBonus: 3, sizeMod: 9, defaultLengthCm: 95, defaultWidthCm: 68, defaultDepthCm: 8, aglPenalty: 0, coverageNote: 'Head (viewport), torso & upper legs' },
];

export const ARMOR_LIMB_META: {
  key: ArmorLimbKey;
  label: string;
  short: string;
  zone: 'avHead' | 'avTorso' | 'avArms' | 'avHands' | 'avLegs' | 'avFeet';
  soakKey: 'soakHead' | 'soakTorso' | 'soakArms' | 'soakHands' | 'soakLegs' | 'soakFeet';
  btKey: 'btHead' | 'btTorso' | 'btArms' | 'btHands' | 'btLegs' | 'btFeet';
  frac: number;
}[] = [
  { key: 'head', label: 'Head', short: 'Head', zone: 'avHead', soakKey: 'soakHead', btKey: 'btHead', frac: 0.08 },
  { key: 'torso', label: 'Torso / Chest', short: 'Torso', zone: 'avTorso', soakKey: 'soakTorso', btKey: 'btTorso', frac: 0.24 },
  { key: 'abdomen', label: 'Abdomen', short: 'Abd', zone: 'avTorso', soakKey: 'soakTorso', btKey: 'btTorso', frac: 0.12 },
  { key: 'lArm', label: 'Left Arm', short: 'L.Arm', zone: 'avArms', soakKey: 'soakArms', btKey: 'btArms', frac: 0.09 },
  { key: 'rArm', label: 'Right Arm', short: 'R.Arm', zone: 'avArms', soakKey: 'soakArms', btKey: 'btArms', frac: 0.09 },
  { key: 'lHand', label: 'Left Hand', short: 'L.Hand', zone: 'avHands', soakKey: 'soakHands', btKey: 'btHands', frac: 0.025 },
  { key: 'rHand', label: 'Right Hand', short: 'R.Hand', zone: 'avHands', soakKey: 'soakHands', btKey: 'btHands', frac: 0.025 },
  { key: 'lLeg', label: 'Left Leg', short: 'L.Leg', zone: 'avLegs', soakKey: 'soakLegs', btKey: 'btLegs', frac: 0.135 },
  { key: 'rLeg', label: 'Right Leg', short: 'R.Leg', zone: 'avLegs', soakKey: 'soakLegs', btKey: 'btLegs', frac: 0.135 },
  { key: 'lFoot', label: 'Left Foot', short: 'L.Foot', zone: 'avFeet', soakKey: 'soakFeet', btKey: 'btFeet', frac: 0.03 },
  { key: 'rFoot', label: 'Right Foot', short: 'R.Foot', zone: 'avFeet', soakKey: 'soakFeet', btKey: 'btFeet', frac: 0.03 },
];

export function resolveArmorMaterialDef(key: ArmorMaterialKey | string | undefined): ArmorMaterialDef {
  const exact = ARMOR_MATERIALS.find((m) => m.id === key);
  if (exact) return exact;
  // Backwards compatibility with legacy VDS MaterialClassKey saved builds
  if (key === 'organic') return ARMOR_MATERIALS.find((m) => m.id === 'hardwood')!;
  if (key === 'light') return ARMOR_MATERIALS.find((m) => m.id === 'kevlar')!;
  if (key === 'composite') return ARMOR_MATERIALS.find((m) => m.id === 'ceramic_comp')!;
  if (key === 'heavy' || key === 'ex_heavy') return ARMOR_MATERIALS.find((m) => m.id === 'heavy_alloy')!;
  if (key === 'transparent') return ARMOR_MATERIALS.find((m) => m.id === 'transparent_poly')!;
  const legacy = MATERIAL_CLASSES.find((m) => m.id === key);
  if (legacy) {
    return {
      id: legacy.id,
      label: legacy.label,
      minTl: 1,
      thickMult: legacy.thickMult,
      massMult: legacy.massMult,
      costMult: legacy.costMult,
      category: 'modern',
    };
  }
  return ARMOR_MATERIALS.find((m) => m.id === 'mild_steel')!;
}

export interface ArmorInput {
  tl: number;
  mode: 'personal' | 'panel' | 'shield';
  material: ArmorMaterialKey;
  tlOffset: number; // 0 to -5 (outdated armor discount, VDS p. 50)
  construction: ArmorConstruction;
  // Protection input mode: unified AV (standard) or independent Soak & Blunt Trauma (B.T.)
  protectionMode?: 'av' | 'split';
  // Ballistic vs Archaic/Non-Ballistic rating (CORPS p. 46 & p. 130: organic/pre-firearm armors & riot shields are ½ AV vs bullets)
  ballisticRating?: 'auto' | 'archaic' | 'ballistic';
  // Common / Winter insulated clothing properties (CORPS p. 83)
  winterClothing?: boolean;
  thermalBonusC?: number; // optional manual thermal shift override (°C), 0 = auto from winterClothing/TL
  // Optional granular individual-limb inclusion map (default true for all limbs if omitted)
  coveredLimbs?: Partial<Record<ArmorLimbKey, boolean>>;
  // Shield-specific fields (when mode === 'shield')
  shieldType?: ShieldTypeKey;
  shieldBlockBonus?: number; // CORPS Modified Defense bonus (0/undefined = auto from shieldType; Core p. 62: +1/+2/+3)
  shieldRimReinforced?: boolean; // Iron/steel boss & rim (+1 AV, +15% mass, +20% cost)
  shieldStrapMode?: 'center_grip' | 'strapped' | 'pavise_prop';
  // Personal body armor coverage (AV per hit location; 0 = uncovered)
  wearerHeightM: number; // default 1.75 m -> 1.80 m² standard human body area
  wearerStr: number;     // CORPS STR (default 4) for encumbrance check
  avHead: number;
  avTorso: number;
  avArms: number;
  avHands: number;
  avLegs: number;
  avFeet: number;
  // Independent Soak / Blunt Trauma (B.T.) per hit location (used when protectionMode === 'split')
  soakHead?: number;
  btHead?: number;
  soakTorso?: number;
  btTorso?: number;
  soakArms?: number;
  btArms?: number;
  soakHands?: number;
  btHands?: number;
  soakLegs?: number;
  btLegs?: number;
  soakFeet?: number;
  btFeet?: number;
  // Standalone panel / shield mode
  panelAreaM2: number;
  panelAv: number;
  panelSoak?: number;
  panelBt?: number;
  slopeDeg: number; // 0..80° (rigid/panel/shield, VDS p. 51)
  // Enhancements (VDS pp. 52–54, 60–72)
  hardened: number; // 0 = none, 1 = +50% vs energy (×2 Cr), 2 = ×2 vs energy (×4 Cr)
  specialArmor: 'none' | 'sp' | 'ablative'; // VDS pp. 52–53: ×3 AV vs one threat (SP) or laser/heat (Ablative)
  superPlastic: boolean; // ×3 cost anti-spall/layered (VDS p. 52)
  stealthLevel: number; // 0..4 (×2^lvl cost, thermal/sensor camo)
  sealed: boolean; // Pressurized / NBC / Vacuum (+10% mass, ×2 cost, VDS p. 60)
  transparentVisor: boolean; // VDS p. 53 transparent armored faceplate on head (×2 mass/Cr on faceplate)
  tacticalHud: boolean; // integrated helmet comms, HUD & NVG/thermal optics
  climateLvl: number; // 0..3 (±0 / ±20 / ±40 / ±60°C)
  lifeSupportHr: number; // 0..48 hr O2/scrubber pack
  // Powered Armor / Assisted Exoskeleton (TL11+)
  powered: boolean;
  strBonus: number; // +1 to +8 CORPS STR
  powerSource: 'battery' | 'fusion';
  powerEnduranceH: number; // operating hours
  // Official VDS pp. 50–51 & Errata additions
  radAbatement?: boolean; // VDS p. 51: 2×AV rads/hr (×2 Cr) vs normal floor(AV/2) rads/hr
  vdsBodyArmorStd?: boolean; // VDS p. 50–51: 2.0 m² articulated body armor standard & Soak/BT shift
}

export const DEFAULT_ARMOR: ArmorInput = {
  tl: 11,
  mode: 'personal',
  material: 'kevlar',
  tlOffset: 0,
  construction: 'soft',
  protectionMode: 'av',
  ballisticRating: 'auto',
  winterClothing: false,
  thermalBonusC: 0,
  shieldType: 'heater',
  shieldBlockBonus: 2,
  shieldRimReinforced: false,
  shieldStrapMode: 'strapped',
  wearerHeightM: 1.75,
  wearerStr: 4,
  avHead: 0,
  avTorso: 6,
  avArms: 0,
  avHands: 0,
  avLegs: 0,
  avFeet: 0,
  soakHead: 0,
  btHead: 0,
  soakTorso: 3,
  btTorso: 3,
  soakArms: 0,
  btArms: 0,
  soakHands: 0,
  btHands: 0,
  soakLegs: 0,
  btLegs: 0,
  soakFeet: 0,
  btFeet: 0,
  panelAreaM2: 0.46,
  panelAv: 6,
  panelSoak: 5,
  panelBt: 1,
  slopeDeg: 0,
  hardened: 0,
  specialArmor: 'none',
  superPlastic: false,
  stealthLevel: 0,
  sealed: false,
  transparentVisor: false,
  tacticalHud: false,
  climateLvl: 0,
  lifeSupportHr: 0,
  powered: false,
  strBonus: 2,
  powerSource: 'battery',
  powerEnduranceH: 8,
};

export const ARMOR_PRESETS: { name: string; input: ArmorInput }[] = [
  {
    name: 'Kevlar Vest (TL11)',
    input: { ...DEFAULT_ARMOR },
  },
  {
    name: 'Common Civilian Clothing (TL11)',
    input: {
      ...DEFAULT_ARMOR,
      tl: 11,
      material: 'cloth',
      construction: 'common_clothing',
      protectionMode: 'split',
      winterClothing: false,
      thermalBonusC: 2,
      coveredLimbs: { head: false, torso: true, abdomen: true, lArm: true, rArm: true, lHand: false, rHand: false, lLeg: true, rLeg: true, lFoot: true, rFoot: true },
      avHead: 0,
      avTorso: 0,
      avArms: 0,
      avHands: 0,
      avLegs: 0,
      avFeet: 0,
      soakHead: 0,
      btHead: 0,
      soakTorso: 0,
      btTorso: 1,
      soakArms: 0,
      btArms: 0,
      soakHands: 0,
      btHands: 0,
      soakLegs: 0,
      btLegs: 1,
      soakFeet: 0,
      btFeet: 1,
    },
  },
  {
    name: 'Heavy Winter / Arctic Clothing (TL11)',
    input: {
      ...DEFAULT_ARMOR,
      tl: 11,
      material: 'cloth',
      construction: 'common_clothing',
      protectionMode: 'split',
      winterClothing: true,
      thermalBonusC: 0,
      avHead: 0,
      avTorso: 0,
      avArms: 0,
      avHands: 0,
      avLegs: 0,
      avFeet: 0,
      soakHead: 0,
      btHead: 1,
      soakTorso: 0,
      btTorso: 2,
      soakArms: 0,
      btArms: 2,
      soakHands: 0,
      btHands: 1,
      soakLegs: 0,
      btLegs: 2,
      soakFeet: 0,
      btFeet: 2,
    },
  },
  {
    name: 'Padded Gambeson (TL4)',
    input: {
      ...DEFAULT_ARMOR,
      tl: 4,
      material: 'gambeson',
      construction: 'archaic_soft',
      protectionMode: 'split',
      coveredLimbs: { head: false, torso: true, abdomen: true, lArm: true, rArm: true, lHand: false, rHand: false, lLeg: false, rLeg: false, lFoot: false, rFoot: false },
      soakHead: 0,
      btHead: 0,
      soakTorso: 1,
      btTorso: 2,
      soakArms: 1,
      btArms: 2,
      soakHands: 0,
      btHands: 0,
      soakLegs: 0,
      btLegs: 0,
      soakFeet: 0,
      btFeet: 0,
    },
  },
  {
    name: 'Boiled Leather Cuirass (TL4)',
    input: {
      ...DEFAULT_ARMOR,
      tl: 4,
      material: 'boiled_leather',
      construction: 'archaic_soft',
      coveredLimbs: { head: false, torso: true, abdomen: true, lArm: true, rArm: true, lHand: false, rHand: false, lLeg: false, rLeg: false, lFoot: false, rFoot: false },
      avHead: 0,
      avTorso: 3,
      avArms: 2,
      avHands: 0,
      avLegs: 0,
      avFeet: 0,
    },
  },
  {
    name: 'Chainmail Hauberk (TL5)',
    input: {
      ...DEFAULT_ARMOR,
      tl: 5,
      material: 'iron',
      construction: 'chain',
      coveredLimbs: { head: false, torso: true, abdomen: true, lArm: true, rArm: true, lHand: false, rHand: false, lLeg: true, rLeg: true, lFoot: false, rFoot: false },
      avHead: 0,
      avTorso: 4,
      avArms: 3,
      avHands: 0,
      avLegs: 3,
      avFeet: 0,
    },
  },
  {
    name: 'Medieval Plate Harness (TL5)',
    input: {
      ...DEFAULT_ARMOR,
      tl: 5,
      material: 'mild_steel',
      construction: 'rigid',
      avHead: 5,
      avTorso: 6,
      avArms: 4,
      avHands: 3,
      avLegs: 4,
      avFeet: 3,
    },
  },
  {
    name: 'Medieval Buckler (TL4, +1 Block)',
    input: {
      ...DEFAULT_ARMOR,
      tl: 4,
      mode: 'shield',
      shieldType: 'buckler',
      shieldBlockBonus: 1,
      shieldRimReinforced: true,
      shieldStrapMode: 'center_grip',
      material: 'iron',
      construction: 'rigid',
      panelAreaM2: 0.12,
      panelAv: 2,
      panelSoak: 2,
      panelBt: 0,
      slopeDeg: 10,
    },
  },
  {
    name: 'Viking Round Shield (TL4, +2 Block)',
    input: {
      ...DEFAULT_ARMOR,
      tl: 4,
      mode: 'shield',
      shieldType: 'targe_round',
      shieldBlockBonus: 2,
      shieldRimReinforced: true,
      shieldStrapMode: 'center_grip',
      material: 'plywood',
      construction: 'rigid',
      panelAreaM2: 0.50,
      panelAv: 3,
      panelSoak: 3,
      panelBt: 0,
      slopeDeg: 0,
    },
  },
  {
    name: 'Medieval Heater Shield (TL5, +2 Block)',
    input: {
      ...DEFAULT_ARMOR,
      tl: 5,
      mode: 'shield',
      shieldType: 'heater',
      shieldBlockBonus: 2,
      shieldRimReinforced: true,
      shieldStrapMode: 'strapped',
      material: 'plywood',
      construction: 'rigid',
      panelAreaM2: 0.46,
      panelAv: 3,
      panelSoak: 3,
      panelBt: 0,
      slopeDeg: 10,
    },
  },
  {
    name: 'Norman Kite Shield (TL5, +2 Block)',
    input: {
      ...DEFAULT_ARMOR,
      tl: 5,
      mode: 'shield',
      shieldType: 'kite',
      shieldBlockBonus: 2,
      shieldRimReinforced: true,
      shieldStrapMode: 'strapped',
      material: 'hardwood',
      construction: 'rigid',
      panelAreaM2: 0.68,
      panelAv: 3,
      panelSoak: 3,
      panelBt: 0,
      slopeDeg: 10,
    },
  },
  {
    name: 'Tower / Pavise Shield (TL5, +3 Block)',
    input: {
      ...DEFAULT_ARMOR,
      tl: 5,
      mode: 'shield',
      shieldType: 'tower_pavise',
      shieldBlockBonus: 3,
      shieldRimReinforced: true,
      shieldStrapMode: 'pavise_prop',
      material: 'hardwood',
      construction: 'rigid',
      panelAreaM2: 1.05,
      panelAv: 4,
      panelSoak: 4,
      panelBt: 0,
      slopeDeg: 15,
    },
  },
  {
    name: 'Tactical Plate + Helmet (TL11)',
    input: {
      ...DEFAULT_ARMOR,
      tl: 11,
      material: 'ceramic_comp',
      construction: 'rigid',
      avHead: 8,
      avTorso: 14,
      avArms: 4,
      avHands: 0,
      avLegs: 4,
      avFeet: 4,
      tacticalHud: true,
    },
  },
  {
    name: 'Powered Battlesuit (TL13)',
    input: {
      ...DEFAULT_ARMOR,
      tl: 13,
      material: 'titanium',
      construction: 'rigid',
      avHead: 22,
      avTorso: 28,
      avArms: 20,
      avHands: 14,
      avLegs: 22,
      avFeet: 18,
      hardened: 1,
      sealed: true,
      transparentVisor: true,
      tacticalHud: true,
      climateLvl: 3,
      lifeSupportHr: 12,
      powered: true,
      strBonus: 4,
      powerSource: 'fusion',
      powerEnduranceH: 24,
    },
  },
  {
    name: 'Riot / Ballistic Shield (TL11, +3 Block)',
    input: {
      ...DEFAULT_ARMOR,
      tl: 11,
      mode: 'shield',
      shieldType: 'riot_ballistic',
      shieldBlockBonus: 3,
      shieldRimReinforced: false,
      shieldStrapMode: 'strapped',
      material: 'ceramic_comp',
      construction: 'rigid',
      panelAreaM2: 0.65,
      panelAv: 14,
      slopeDeg: 15,
    },
  },
];

function defaultSoakBtForAv(av: number, construction: ArmorConstruction): { soak: number; bt: number } {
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

export function isArmorLimbEnabled(v: ArmorInput, limb: ArmorLimbKey): boolean {
  if (!v.coveredLimbs) return true;
  return v.coveredLimbs[limb] !== false;
}

export function calcArmor(v: ArmorInput): CalcResult {
  const tl = Math.max(1, Math.min(19, Math.round(v.tl || 11)));
  const effTl = Math.max(1, tl + Math.min(0, Math.round(v.tlOffset || 0)));
  const outdatedDisc = Math.max(0.1, 1 - 0.2 * Math.max(0, tl - effTl));
  const mat = resolveArmorMaterialDef(v.material);
  const av10mm = vdsArmorAv10mm(effTl);
  const isSplitMode = v.protectionMode === 'split';
  const isClothing = v.construction === 'common_clothing';
  const isWinter = Boolean(v.winterClothing);

  const warnings: string[] = [];
  const outliers: string[] = [];
  const rows: OutputRow[] = [];

  if (effTl < mat.minTl) {
    warnings.push(`${mat.label} normally requires TL ${mat.minTl}+ (current effective TL ${effTl}).`);
  }
  if (v.construction === 'soft' && effTl < 9) {
    warnings.push('Flexible ballistic weaves (Kevlar / aramid) normally require TL 9+. Use Leather/Padded, Clothing, Scale, or Chainmail for earlier eras.');
  }
  if (v.construction === 'chain' && effTl < 4) {
    warnings.push('Chainmail / linked metal armor normally requires TL 4+.');
  }
  if (v.powered && tl < 11) {
    warnings.push('Powered exoskeletons / battlesuits normally require TL 11+ (VDS p. 128).');
  }
  if (v.powered && v.powerSource === 'fusion' && tl < 13) {
    warnings.push('Micro-fusion power packs normally require TL 13+ (VDS p. 15).');
  }
  if (v.sealed && tl < 9) {
    warnings.push('Pressurized / NBC / Vacuum environmental suits normally require TL 9+.');
  }

  const consCostMult =
    v.construction === 'soft' ? 1.5 :
    v.construction === 'archaic_soft' ? 0.5 :
    v.construction === 'common_clothing' ? 0.16 :
    v.construction === 'scale_lamellar' ? 0.9 :
    v.construction === 'chain' ? 0.8 : 1.0;
  const consMassMult =
    v.construction === 'common_clothing' ? 0.35 :
    v.construction === 'archaic_soft' ? 0.7 :
    v.construction === 'scale_lamellar' ? 0.92 : 1.0;

  const hardenedMult = v.hardened === 2 ? 4 : v.hardened === 1 ? 2 : 1;
  const specialType = v.specialArmor || 'none';
  // Official VDS pp. 52–53 & Errata p. 62 Q2: Reusable Special-Purpose = ×3 Cr, Single-Use Ablative = ×1 Cr!
  const specialCostMult = specialType === 'sp' ? 3 : 1;
  const radCostMult = v.radAbatement ? 2 : 1;
  const spMult = v.superPlastic ? 3 : 1;
  const stealthMult = Math.pow(2, Math.max(0, Math.min(4, Math.round(v.stealthLevel || 0))));
  const sealMassMult = v.sealed ? 1.1 : 1.0;
  const sealCostMult = v.sealed ? 2.0 : 1.0;

  const energyAvMult = v.hardened === 2 ? 2.0 : v.hardened === 1 ? 1.5 : 1.0;

  // CORPS Core p. 46 & p. 130: organic materials (wood/leather/cloth), archaic constructions, and pre-firearm TL <= 5
  // armors/shields treat gunfire as Armor-Piercing (½ AV vs bullets), so their bullet-rated VDS equivalent AV is halved.
  const resolveArchaicNonBallistic = (refBaseAv?: number): boolean => {
    if (v.ballisticRating === 'archaic') return true;
    if (v.ballisticRating === 'ballistic') return false;
    if (v.mode === 'panel') return false;
    if (mat.category === 'textile' || mat.category === 'wood') return true;
    if (v.construction === 'common_clothing' || v.construction === 'archaic_soft' || v.construction === 'chain' || v.construction === 'scale_lamellar') return true;
    if (effTl <= 5) return true;
    if (v.mode === 'shield' && mat.id === 'transparent_poly' && (refBaseAv ?? 4) <= 6) return true;
    return false;
  };

  // ── PANEL / MEDIEVAL & BALLISTIC SHIELD MODE ───────────────────────────────
  if (v.mode === 'panel' || v.mode === 'shield') {
    const isShield = v.mode === 'shield';
    const shieldDef = SHIELD_TYPES.find((s) => s.id === v.shieldType) || SHIELD_TYPES[2];
    const areaM2 = Math.max(0.05, v.panelAreaM2 || (isShield ? shieldDef.defaultAreaM2 : 0.65));
    const panelSoakRaw = Math.max(0, Math.round(v.panelSoak ?? 0));
    const panelBtRaw = Math.max(0, Math.round(v.panelBt ?? 0));
    const rimBonusAv = isShield && v.shieldRimReinforced ? 1 : 0;
    const baseAv =
      (isSplitMode
        ? Math.max(0, panelSoakRaw + panelBtRaw)
        : Math.max(1, v.panelAv || (isShield ? shieldDef.defaultAv : 1))) + rimBonusAv;
    const isArchaicNonBallistic = resolveArchaicNonBallistic(baseAv);
    const slope = Math.max(0, Math.min(80, v.slopeDeg || 0));
    const slopeMult = 1 / Math.cos((slope * Math.PI) / 180);
    const effAv = Math.round(baseAv * slopeMult);
    // Per CORPS Core p. 62 (Buckler 3/0, Kite 4/0, Tower 5/0), rigid handheld shields provide pure Soak/0 by default.
    const splitVals = isSplitMode
      ? { soak: Math.round((panelSoakRaw + rimBonusAv) * slopeMult), bt: Math.round(panelBtRaw * slopeMult) }
      : isShield && v.construction === 'rigid'
        ? { soak: effAv, bt: 0 }
        : defaultSoakBtForAv(effAv, v.construction);
    const effEnergyAv = Math.round(effAv * energyAvMult);
    const specialAv = specialType !== 'none' ? effAv * 3 : 0;

    // Official VDS p. 51 conversion: Personal CORPS armor (Soak + B.T.) = 2 × VDS vehicle AV,
    // so converting personal shield AV back to VDS thickness/mass uses ×0.5 (vehicle panels stay ×1.0).
    // CORPS Core p. 46 / p. 130: Archaic / non-ballistic armors & shields are halved vs firearms (×0.5 VDS equivalent).
    const structuralAv = isSplitMode ? panelSoakRaw + panelBtRaw * 0.75 : Math.max(1, baseAv - rimBonusAv);
    const personalVdsFactor = isShield ? 0.5 : 1.0;
    const archaicVdsFactor = isArchaicNonBallistic ? 0.5 : 1.0;
    const vdsEqAv = structuralAv * personalVdsFactor * archaicVdsFactor;
    const units10mm = Math.max(0.02, vdsEqAv / Math.max(1, av10mm));
    const thickMm = units10mm * 10 * mat.thickMult;
    const losThickMm = thickMm * slopeMult;
    const rimMassMult = isShield && v.shieldRimReinforced ? 1.15 : 1.0;
    const rimCostMult = isShield && v.shieldRimReinforced ? 1.2 : 1.0;
    const strapMassKg = isShield
      ? v.shieldStrapMode === 'pavise_prop'
        ? 0.9
        : v.shieldStrapMode === 'strapped'
          ? 0.35
          : 0.2
      : 0;
    const massKg =
      units10mm * 50 * mat.massMult * consMassMult * areaM2 * sealMassMult * rimMassMult * (v.transparentVisor ? 2 : 1) +
      strapMassKg;
    const arealKgM2 = massKg / areaM2;
    const costUnits = isShield ? Math.max(0.25, units10mm) : Math.max(0.5, units10mm);
    const costCr =
      costUnits *
        500 *
        mat.costMult *
        consCostMult *
        outdatedDisc *
        areaM2 *
        hardenedMult *
        specialCostMult *
        radCostMult *
        spMult *
        stealthMult *
        sealCostMult *
        rimCostMult *
        (v.transparentVisor ? 2 : 1) +
      (isShield ? (v.shieldStrapMode === 'pavise_prop' ? 25 : 10) : 0);
    const radRadsHr = v.radAbatement ? effAv * 2 : Math.floor(effAv / 2);

    const shieldBlockBonus = isShield
      ? Math.max(1, Math.round(Number(v.shieldBlockBonus) || shieldDef.blockBonus))
      : 0;
    // Exact CORPS Item Size via itemSizeMath.ts (1 Size = 1 L):
    // Shields use Dual Size (Packing/Cargo bounding box vs Material/Breaking Things volume = areaM2 × thickMm).
    // Flat panels use area × thicknessMm.
    const areaScale = Math.sqrt(areaM2 / Math.max(0.05, shieldDef.defaultAreaM2));
    const boundLengthCm = Math.max(5, Math.round(shieldDef.defaultLengthCm * areaScale));
    const boundWidthCm = Math.max(5, Math.round(shieldDef.defaultWidthCm * areaScale));
    const curveExtraCm = (v.shieldStrapMode === 'pavise_prop' ? 2 : 0) + (slope >= 20 ? 2 : 0);
    const boundDepthCm = Math.max(shieldDef.defaultDepthCm + curveExtraCm, Math.ceil(thickMm / 10 + 5));
    const shieldDualSize = isShield
      ? calcShieldDualSize({
          areaM2,
          thicknessMm: thickMm,
          lengthCm: boundLengthCm,
          widthCm: boundWidthCm,
          depthCm: boundDepthCm,
        })
      : null;
    const panelSizeRes = !isShield
      ? calcArmorClothingSize({
          mode: 'area_thickness',
          areaM2,
          thicknessMm: thickMm,
          massKg,
          packingDensityKgPerL: 0.175,
        })
      : null;
    const corpsSize = isShield ? shieldDualSize!.packingSize : panelSizeRes!.size;
    const materialSize = isShield ? shieldDualSize!.materialSize : panelSizeRes!.size;
    const shieldBashDv = isShield ? Math.max(1, Math.round(Math.sqrt(Math.max(0.5, massKg)) * 1.4)) : 0;
    const shieldInitMod = isShield ? (areaM2 >= 0.85 ? -2 : areaM2 >= 0.55 ? -1 : 0) : 0;
    const vsBulletsSoak = isArchaicNonBallistic ? Math.floor(splitVals.soak / 2) : splitVals.soak;
    const vsBulletsBt = isArchaicNonBallistic ? Math.floor(splitVals.bt / 2) : splitVals.bt;

    for (const w of warnings) rows.push({ type: 'error', message: w });

    if (isShield) {
      const strapLabel =
        v.shieldStrapMode === 'pavise_prop'
          ? 'Pavise Prop Stake + Arm Straps (deployable mobile cover)'
          : v.shieldStrapMode === 'strapped'
            ? 'Forearm Enarmes & Guige Sling (secure, frees hand slightly)'
            : 'Center Boss Grip (fast active parry/block)';
      rows.push(
        { type: 'section', label: `Shield Combat Profile · ${shieldDef.label.split(' (')[0]} (CORPS p. 62)` },
        { type: 'data', label: 'Block / Parry Skill Bonus', value: `+${shieldBlockBonus} to Modified Defense / Block${shieldInitMod ? ` (Init ${shieldInitMod})` : ''}`, accent: true },
        { type: 'data', label: 'CORPS Dual Size (Packing / Breaking)', value: `Packing Size ${corpsSize} (${boundLengthCm}×${boundWidthCm}×${boundDepthCm} cm, ${r(shieldDualSize!.packingLiters, 1)} L) · Material Size ${materialSize} (${r(shieldDualSize!.materialLiters, 1)} L, Breaking Things)`, accent: true },
        { type: 'data', label: 'Shield Protection (AV · Soak / B.T.)', value: `AV ${effAv} (${splitVals.soak} Soak / ${splitVals.bt} B.T.)${v.shieldRimReinforced ? ' · Iron/Steel Boss & Rim (+1 AV)' : ''}${slope > 0 ? ` @ ${slope}°` : ''}${v.hardened > 0 ? ` · vs Energy: AV ${effEnergyAv}` : ''}`, accent: true },
        { type: 'data', label: 'Ballistic / Firearm Rating', value: isArchaicNonBallistic ? `Archaic / Non-Ballistic — bullets count as AP (${vsBulletsSoak}/${vsBulletsBt} vs gunfire · CORPS p. 46)` : `Full Ballistic / Firearm-Rated (${splitVals.soak}/${splitVals.bt} vs normal gunfire)` },
        { type: 'data', label: 'Shield Bash & Coverage', value: `Bash ${shieldBashDv}DV (Blunt, Len 1) · Covers: ${shieldDef.coverageNote}${shieldDef.aglPenalty ? ` · ${shieldDef.aglPenalty} AGL/Move` : ''}` },
        { type: 'data', label: 'Grip / Carry Mounting', value: strapLabel },
        { type: 'section', label: 'Physical Construction & Cost (VDS pp. 48–54)' },
        { type: 'data', label: 'Material & Thickness', value: `${mat.label} (TL ${effTl}) · ${r(thickMm, 1)} mm (${r(losThickMm, 1)} mm LOS)` },
        { type: 'data', label: 'Shield Area & Mass', value: `${r(areaM2, 2)} m² · ${r(massKg, 2)} kg (${r(massKg * 2.20462, 1)} lb) · ${r(arealKgM2, 1)} kg/m²`, accent: true },
        { type: 'data', label: 'Estimated Cost', value: `${Math.round(costCr).toLocaleString()} Cr`, accent: true },
        ...buildCraftingBugRows({
          massKg,
          tl,
          costCr,
          complexity: 'non_mech',
          cuttingEdge: v.stealthLevel >= 3 || v.superPlastic,
        })
      );
    } else {
      rows.push(
        { type: 'section', label: 'Armor Plate / Panel Profile (VDS pp. 48–54)' },
        { type: 'data', label: 'Effective Protection (AV · Soak / B.T.)', value: `AV ${effAv} (${splitVals.soak} Soak / ${splitVals.bt} B.T.)${slope > 0 ? ` @ ${slope}° slope (×${r(slopeMult, 2)})` : ''}${v.hardened > 0 ? ` · vs Energy: AV ${effEnergyAv}` : ''}${specialAv > 0 ? ` · ${specialType === 'ablative' ? 'Ablative vs Laser (×1 Cr)' : 'Special-Purpose (×3 Cr)'}: AV ${specialAv}` : ''}`, accent: true },
        { type: 'data', label: 'Plate Thickness & Radiation Shielding', value: `${r(thickMm, 2)} mm (${r(losThickMm, 2)} mm LOS) · ${mat.label} (TL ${effTl}) · Blocks ${radRadsHr} rads/hr${v.radAbatement ? ' (Rad-Abatement ×2 Cr)' : ''}${v.transparentVisor ? ' · Transparent (×2 mass/Cr)' : ''}`, accent: true },
        { type: 'data', label: 'Surface Area, Mass & CORPS Size', value: `${r(areaM2, 2)} m² · ${r(massKg, 2)} kg (${r(massKg * 2.20462, 1)} lb) · ${r(arealKgM2, 1)} kg/m² · CORPS Size ${corpsSize} (${r(panelSizeRes!.rawLiters, 1)} L)`, accent: true },
        { type: 'data', label: 'Estimated Cost', value: `${Math.round(costCr).toLocaleString()} Cr` },
        ...buildCraftingBugRows({
          massKg,
          tl,
          costCr,
          complexity: 'non_mech',
          cuttingEdge: v.stealthLevel >= 3 || v.superPlastic,
        })
      );
    }

    return {
      title: isShield
        ? `${shieldDef.label.split(' (')[0]} · +${shieldBlockBonus} Block · AV ${effAv} (${r(massKg, 1)} kg, TL${tl})`
        : `Armor Plate · ${splitVals.soak}S/${splitVals.bt}BT (${r(areaM2, 2)} m², TL${tl})`,
      rows,
      warnings,
      outliers,
      debug: {
        mode: 'armor',
        input: v,
        derived: {
          mode: v.mode,
          isShield,
          shieldType: isShield ? shieldDef.id : undefined,
          shieldBlockBonus,
          shieldBashDv,
          shieldInitMod,
          corpsSize,
          materialSize,
          packingLiters: isShield ? shieldDualSize!.packingLiters : panelSizeRes!.rawLiters,
          materialLiters: isShield ? shieldDualSize!.materialLiters : panelSizeRes!.rawLiters,
          boundDimsCm: isShield ? `${boundLengthCm}×${boundWidthCm}×${boundDepthCm}` : undefined,
          isArchaicNonBallistic,
          vdsEqAv: r(vdsEqAv, 2),
          areaM2: r(areaM2, 3),
          baseAv,
          effAv,
          soak: splitVals.soak,
          bt: splitVals.bt,
          effEnergyAv,
          thickMm: r(thickMm, 2),
          losThickMm: r(losThickMm, 2),
          totalMassKg: r(massKg, 2),
          arealKgM2: r(arealKgM2, 2),
          totalCostCr: Math.round(costCr),
        },
      },
    };
  }

  // ── PERSONAL BODY ARMOR / CLOTHING / BATTLESUIT MODE ───────────────────────
  const heightM = Math.max(0.05, Number(v.wearerHeightM) || 1.75);
  // VDS p. 50–51 Articulated Body Armor Standard uses 2.0 m² reference (Full Suit ×2.5 = 2.5 m² articulated) vs standard 1.8 m² CORPS skin area
  const baseBodyArea = v.vdsBodyArmorStd ? 2.0 : 1.8;
  const bodyAreaM2 = baseBodyArea * Math.pow(heightM / 1.75, 2);
  const str = Math.max(1, Math.round(v.wearerStr || 4));

  let coveredAreaM2 = 0;
  let coveredFrac = 0;
  let enabledLimbFrac = 0;
  let armorMassKg = 0;
  let armorCostCr = 0;
  let armorMaterialLiters = 0;
  let maxThickMm = 0;
  let maxLimbThickMm = 0;
  let maxTorsoThickMm = 0;
  let maxAv = 0;
  let maxSoak = 0;
  let maxBt = 0;

  const zoneDetails: { label: string; limb: ArmorLimbKey; av: number; soak: number; bt: number; energyAv: number; thickMm: number; massKg: number; areaM2: number }[] = [];
  const limbProtection: Record<ArmorLimbKey, { av: number; soak: number; bt: number; enabled: boolean }> = {} as Record<ArmorLimbKey, { av: number; soak: number; bt: number; enabled: boolean }>;

  // VDS p. 50 articulated zone area multipliers when vdsBodyArmorStd is enabled
  const vdsZoneArticMult = (limb: ArmorLimbKey): number => {
    if (!v.vdsBodyArmorStd) return 1.0;
    if (limb === 'head') return 1.2;
    if (limb === 'torso' || limb === 'abdomen') return 1.23;
    if (limb === 'lArm' || limb === 'rArm' || limb === 'lHand' || limb === 'rHand') return 1.8;
    return 1.4; // legs/feet
  };

  const isPersonalArchaic = resolveArchaicNonBallistic();
  const personalArchaicFactor = isPersonalArchaic ? 0.5 : 1.0;

  for (const lm of ARMOR_LIMB_META) {
    const enabled = isArmorLimbEnabled(v, lm.key);
    let soak = 0;
    let bt = 0;
    let av = 0;
    if (enabled) {
      enabledLimbFrac += lm.frac;
      if (isSplitMode) {
        soak = Math.max(0, Math.round(Number(v[lm.soakKey]) || 0));
        bt = Math.max(0, Math.round(Number(v[lm.btKey]) || 0));
        av = soak + bt;
      } else {
        av = Math.max(0, Math.round(v[lm.zone] || 0));
        const sp = defaultSoakBtForAv(av, v.construction);
        soak = sp.soak;
        bt = sp.bt;
      }
    }
    limbProtection[lm.key] = { av, soak, bt, enabled };
    if (!enabled || av <= 0) continue;

    const area = bodyAreaM2 * lm.frac * vdsZoneArticMult(lm.key);
    // VDS p. 51: Personal Soak + B.T. = 2 × VDS vehicle AV -> VDS_AV = (Soak + BT) × 0.5
    // CORPS Core p. 46 / p. 130: Archaic / organic / pre-firearm armors are halved vs firearms (×0.5 VDS equivalent)
    const structuralAv = isSplitMode ? soak + bt * 0.75 : av;
    const vdsEqAv = structuralAv * 0.5 * personalArchaicFactor;
    const units10mm = vdsEqAv / Math.max(1, av10mm);
    const thickMm = units10mm * 10 * mat.thickMult;
    const visorMult = lm.key === 'head' && v.transparentVisor ? 1.25 : 1.0;
    const mass = units10mm * 50 * mat.massMult * consMassMult * area * visorMult;
    const costUnits = Math.max(0.15, units10mm);
    const cost = costUnits * 500 * mat.costMult * consCostMult * outdatedDisc * area * hardenedMult * specialCostMult * radCostMult * spMult * stealthMult * visorMult;

    coveredAreaM2 += area;
    coveredFrac += lm.frac;
    armorMassKg += mass;
    armorCostCr += cost;
    armorMaterialLiters += area * thickMm;
    if (thickMm > maxThickMm) maxThickMm = thickMm;
    if (lm.key === 'torso' || lm.key === 'abdomen') {
      if (thickMm > maxTorsoThickMm) maxTorsoThickMm = thickMm;
    } else if (lm.key !== 'head') {
      if (thickMm > maxLimbThickMm) maxLimbThickMm = thickMm;
    }
    if (av > maxAv) maxAv = av;
    if (soak > maxSoak) maxSoak = soak;
    if (bt > maxBt) maxBt = bt;
    zoneDetails.push({
      label: lm.label,
      limb: lm.key,
      av,
      soak,
      bt,
      energyAv: Math.round(av * energyAvMult),
      thickMm: r(thickMm, 2),
      massKg: r(mass, 2),
      areaM2: r(area, 3),
    });
  }

  // Build legacy-compatible zoneProtection summary too
  const zoneProtection: Record<string, { av: number; soak: number; bt: number }> = {
    head: { av: limbProtection.head.av, soak: limbProtection.head.soak, bt: limbProtection.head.bt },
    torso: { av: limbProtection.torso.av, soak: limbProtection.torso.soak, bt: limbProtection.torso.bt },
    abdomen: { av: limbProtection.abdomen.av, soak: limbProtection.abdomen.soak, bt: limbProtection.abdomen.bt },
    arms: {
      av: Math.max(limbProtection.lArm.av, limbProtection.rArm.av),
      soak: Math.max(limbProtection.lArm.soak, limbProtection.rArm.soak),
      bt: Math.max(limbProtection.lArm.bt, limbProtection.rArm.bt),
    },
    lArm: { av: limbProtection.lArm.av, soak: limbProtection.lArm.soak, bt: limbProtection.lArm.bt },
    rArm: { av: limbProtection.rArm.av, soak: limbProtection.rArm.soak, bt: limbProtection.rArm.bt },
    hands: {
      av: Math.max(limbProtection.lHand.av, limbProtection.rHand.av),
      soak: Math.max(limbProtection.lHand.soak, limbProtection.rHand.soak),
      bt: Math.max(limbProtection.lHand.bt, limbProtection.rHand.bt),
    },
    legs: {
      av: Math.max(limbProtection.lLeg.av, limbProtection.rLeg.av),
      soak: Math.max(limbProtection.lLeg.soak, limbProtection.rLeg.soak),
      bt: Math.max(limbProtection.lLeg.bt, limbProtection.rLeg.bt),
    },
    lLeg: { av: limbProtection.lLeg.av, soak: limbProtection.lLeg.soak, bt: limbProtection.lLeg.bt },
    rLeg: { av: limbProtection.rLeg.av, soak: limbProtection.rLeg.soak, bt: limbProtection.rLeg.bt },
    feet: {
      av: Math.max(limbProtection.lFoot.av, limbProtection.rFoot.av),
      soak: Math.max(limbProtection.lFoot.soak, limbProtection.rFoot.soak),
      bt: Math.max(limbProtection.lFoot.bt, limbProtection.rFoot.bt),
    },
  };

  // Base textile shell mass & cost for Common Clothing & Insulated Winter Gear (scaled by enabled limbs!)
  const clothingCoverageFrac = Math.max(0.08, Math.min(1, enabledLimbFrac));
  const baseClothingMassKg = isClothing ? Math.max(0.15, 0.9 * clothingCoverageFrac * (bodyAreaM2 / 1.8)) : 0;
  const baseClothingCostCr = isClothing ? Math.round(45 * clothingCoverageFrac * Math.max(0.5, tl / 10)) : 0;
  const winterExtraMassKg = isWinter ? Math.max(0.25, 1.9 * clothingCoverageFrac * Math.max(0.5, 11 / Math.max(5, tl)) * (bodyAreaM2 / 1.8)) : 0;
  const winterExtraCostCr = isWinter ? Math.round(180 * clothingCoverageFrac * Math.max(0.6, tl / 10)) : 0;
  const winterHasHead = limbProtection.head.enabled;
  const winterHasTorso = limbProtection.torso.enabled || limbProtection.abdomen.enabled;
  const winterHasArms = limbProtection.lArm.enabled || limbProtection.rArm.enabled;
  const winterHasLegs = limbProtection.lLeg.enabled || limbProtection.rLeg.enabled;
  const winterCovMult =
    winterHasHead && winterHasTorso && winterHasArms && winterHasLegs
      ? 3
      : (winterHasTorso && (winterHasHead || (winterHasArms && winterHasLegs))) ||
          (winterHasHead && winterHasArms && winterHasLegs)
        ? 2
        : winterHasHead || winterHasTorso || winterHasArms || winterHasLegs
          ? 1
          : 0;
  const winterBaseBt = Math.max(1, zoneProtection.torso.bt || zoneProtection.arms.bt || zoneProtection.legs.bt || zoneProtection.head.bt || 0);
  const autoThermalShiftC = isWinter
    ? r(winterBaseBt * winterCovMult * Math.max(1, tl / 2), 1)
    : isClothing
      ? Math.max(1, Math.round(2 * clothingCoverageFrac))
      : 0;
  const thermalShiftC =
    typeof v.thermalBonusC === 'number' && Number.isFinite(v.thermalBonusC) && v.thermalBonusC !== 0
      ? v.thermalBonusC
      : autoThermalShiftC;

  if (coveredAreaM2 <= 0 && !isClothing && !isWinter) {
    warnings.push('No enabled body locations have protection > 0. Set AV (or Soak / B.T.) and enable limbs to size your armor.');
  }

  if (v.sealed && coveredFrac < 0.99) {
    warnings.push('Sealed / NBC / Vacuum suits require full-body coverage (Head, Torso, Abdomen, both Arms/Hands, both Legs/Feet all enabled & > 0).');
  }

  // Sealing adds +10% to armor shell mass and ×2 to armor shell cost (VDS p. 60)
  const sealedArmorMassKg = armorMassKg * sealMassMult + baseClothingMassKg + winterExtraMassKg;
  const sealedArmorCostCr = armorCostCr * sealCostMult + baseClothingCostCr + winterExtraCostCr;

  // Tactical Helmet HUD / Comms / NVG Optics
  const hudMassKg = v.tacticalHud ? Math.max(0.25, 0.8 * (10 / tl)) : 0;
  const hudCostCr = v.tacticalHud ? Math.round(2500 * (10 / Math.max(9, tl))) : 0;

  // Personal Climate Control & Life Support (scaled from VDS pp. 71–72 to personal suit volume ~0.12 m³)
  const climLvl = Math.max(0, Math.min(3, Math.round(v.climateLvl || 0)));
  const climateMassKg = climLvl > 0 ? (0.36 * (10 / tl) * climLvl) : 0;
  const climateCostCr = climateMassKg * 200;
  const lsHr = Math.max(0, Math.min(72, v.lifeSupportHr || 0));
  const lsMassKg = lsHr > 0 ? lsHr * 0.15 * (10 / tl) : 0;
  const lsCostCr = lsHr * 50;

  // Optional Powered Armor / Exoskeleton (VDS p. 128 leg actuators + p. 15 battery / micro-fusion)
  let exoMassKg = 0;
  let exoCostCr = 0;
  let exoPowerKw = 0;
  let powerPackMassKg = 0;
  let powerPackCostCr = 0;
  const strBonus = v.powered ? Math.max(1, Math.min(8, Math.round(v.strBonus || 2))) : 0;
  const endH = v.powered ? Math.max(0.5, v.powerEnduranceH || 8) : 0;

  if (v.powered) {
    const baseLoadKg = sealedArmorMassKg + hudMassKg + climateMassKg + lsMassKg;
    exoPowerKw = Math.max(0.4, strBonus * 0.4 + baseLoadKg * 0.015);
    exoMassKg = (exoPowerKw * 55) / tl + Math.max(2, strBonus * 1.2);
    exoCostCr = exoMassKg * 250 + strBonus * 2500;
    if (v.powerSource === 'fusion') {
      powerPackMassKg = Math.max(2.5, (exoPowerKw * 1000) / (16 * tl * tl));
      powerPackCostCr = powerPackMassKg * 500;
    } else {
      const whPerKg = 0.004 * Math.pow(tl, 4);
      powerPackMassKg = (exoPowerKw * 1000 * endH) / Math.max(1, whPerKg);
      powerPackCostCr = powerPackMassKg * 50;
    }
  }

  const totalMassKg = sealedArmorMassKg + hudMassKg + climateMassKg + lsMassKg + exoMassKg + powerPackMassKg;
  const totalCostCr = sealedArmorCostCr + hudCostCr + climateCostCr + lsCostCr + exoCostCr + powerPackCostCr;
  const effectiveCoverageFrac = Math.max(coveredFrac, isClothing || isWinter ? clothingCoverageFrac : 0);
  const effCoveredArea = Math.max(coveredAreaM2, isClothing || isWinter ? bodyAreaM2 * clothingCoverageFrac : 0);
  const arealKgM2 = effCoveredArea > 0 ? sealedArmorMassKg / effCoveredArea : 0;

  // Donning / Doffing time (practical CORPS table reference)
  const donSec = v.powered ? 180 : v.sealed ? 120 : v.construction === 'rigid' && coveredFrac >= 0.7 ? 90 : isWinter ? 60 : coveredFrac >= 0.5 ? 45 : 15;
  const donLabel = donSec >= 60 ? `${r(donSec / 60, 1)} min (${donSec} s)` : `${donSec} sec`;

  const torsoZone = zoneProtection.torso || { av: 0, soak: 0, bt: 0 };
  const blastSoak =
    coveredFrac >= 0.85 && maxAv >= 2 ? '×0.50 (Full-body suit, CORPS p. 70)' :
    torsoZone.av >= 2 ? '×0.25 (Torso vest, CORPS p. 70)' : '×1.00 (No ballistic torso blast soak)';

  const weaknessNote =
    v.construction === 'common_clothing' ? 'Common/Winter Clothing: Comfort & thermal insulation; ½ AV vs piercing/gunfire' :
    v.construction === 'soft' ? 'Soft weave: ½ AV vs blunt impact & stabbing/puncture (CORPS p. 46, 65)' :
    v.construction === 'archaic_soft' ? 'Padded/Leather: ½ AV vs piercing & gunfire (CORPS p. 46, 130)' :
    v.construction === 'scale_lamellar' ? 'Scale / Lamellar / Brigandine: Full AV vs slash/blunt; ½ AV vs gunfire, −1 AV vs narrow thrust' :
    v.construction === 'chain' ? 'Chainmail: ½ AV vs thrust/puncture & gunfire (CORPS p. 130)' :
    isPersonalArchaic ? 'Archaic Rigid Plate: Full AV vs melee/arrows; bullets count as AP (½ AV vs gunfire · CORPS p. 46, 130)' :
    'Ballistic Rigid Plate: Full AV vs gunfire, cutting, piercing & blunt';

  const concealLabel =
    v.powered || v.sealed || (coveredFrac > 0.65 && maxThickMm > 8) || maxThickMm > 12 ? 'Not concealable (obvious armor / suit)' :
    v.construction === 'common_clothing' ? (isWinter ? 'Bulky winter outerwear (normal civilian appearance)' : 'Everyday civilian clothing (blends in)') :
    v.construction === 'soft' && maxThickMm <= 4 && coveredFrac <= 0.4 ? 'Concealable under normal shirt/clothing' :
    maxThickMm <= 8 && coveredFrac <= 0.45 ? 'Concealable under heavy jacket / coat' :
    'Visible tactical wear';

  // Encumbrance penalty (unpowered mass vs CORPS STR carrying comfort threshold: ~STR * 3 kg free)
  const freeCarryKg = str * 3;
  const unpoweredPen = totalMassKg <= freeCarryKg ? 0 : Math.floor((totalMassKg - freeCarryKg) / Math.max(4, str * 2.5));
  const bulkPen = !v.powered && v.construction === 'rigid' && maxThickMm > 12 && (zoneProtection.arms.av > 0 || zoneProtection.legs.av > 0) ? 1 : 0;
  const aglPenalty = v.powered ? 0 : -(unpoweredPen + bulkPen);

  if (!v.powered && maxThickMm > 10 && !isClothing) {
    warnings.push(`Armor thickness (${r(maxThickMm, 1)} mm) exceeds 10 mm unpowered muscle-articulation comfort limit (VDS p. 51).`);
  }
  if (v.powered && maxThickMm > 40) {
    warnings.push(`Armor thickness (${r(maxThickMm, 1)} mm) exceeds 40 mm powered battlesuit joint limit (VDS p. 51).`);
  }
  if (!v.powered && totalMassKg > str * 12) {
    warnings.push(`Very heavy unpowered armor (${r(totalMassKg, 1)} kg for STR ${str}). Consider Lighter material, lower AV, or a Powered Exoskeleton.`);
  }

  for (const w of warnings) rows.push({ type: 'error', message: w });

  const coveredLimbNames = ARMOR_LIMB_META.filter((lm) => {
    const lp = limbProtection[lm.key];
    return lp.enabled && (lp.av > 0 || isClothing || isWinter);
  }).map((lm) => {
    const lp = limbProtection[lm.key];
    if (lp.av <= 0) return lm.short;
    return isSplitMode ? `${lm.short}:${lp.soak}S/${lp.bt}B` : `${lm.short}:${lp.av}`;
  });
  const locStr = coveredLimbNames.length > 0 ? coveredLimbNames.join(' · ') : 'None';

  // VDS p. 51: Personal total AV = 2 × VDS vehicle AV -> Rigid Padded 1.6×V / 0.4×V, Flex V / V
  const vdsTorsoV = torsoZone.av * 0.5;
  const vdsRigidSoak = Math.round(vdsTorsoV * 1.6);
  const vdsRigidBt = Math.max(0, torsoZone.av - vdsRigidSoak);
  const vdsFlexSoak = Math.floor(vdsTorsoV);
  const vdsFlexBt = Math.max(0, torsoZone.av - vdsFlexSoak);
  const vdsConcealOk = v.construction === 'soft' && maxTorsoThickMm <= 5 && maxLimbThickMm <= 2 && !v.powered && !v.sealed;
  const radRadsHr = v.radAbatement ? maxAv * 2 : Math.floor(maxAv / 2);

  const thermalNote =
    isWinter
      ? `Winter Insulated (+${thermalShiftC}°C cold shift @ ${Math.round(clothingCoverageFrac * 100)}% limbs, TL ${tl})`
      : isClothing
        ? `Civilian Clothing (+${thermalShiftC}°C ambient warmth @ ${Math.round(clothingCoverageFrac * 100)}% limbs)`
        : thermalShiftC !== 0
          ? `Custom Thermal Shift (${thermalShiftC > 0 ? '+' : ''}${thermalShiftC}°C)`
          : `Standard armor heat retention (${Math.round(effectiveCoverageFrac * 100)}% body coverage)`;

  const personalSizeRes =
    isClothing || armorMaterialLiters <= 0
      ? calcArmorClothingSize({
          mode: 'folded_density',
          areaM2: effCoveredArea,
          thicknessMm: 0,
          massKg: sealedArmorMassKg,
          packingDensityKgPerL: 0.175,
        })
      : calcArmorClothingSize({
          mode: 'area_thickness',
          areaM2: effCoveredArea,
          thicknessMm: (armorMaterialLiters + (baseClothingMassKg + winterExtraMassKg) / 0.175) / Math.max(0.01, effCoveredArea),
          massKg: sealedArmorMassKg,
          packingDensityKgPerL: 0.175,
        });
  const personalCorpsSize = Math.max(
    personalSizeRes.size,
    v.powered ? Math.round(personalSizeRes.size + (exoMassKg + powerPackMassKg) * 0.6) : personalSizeRes.size
  );

  rows.push(
    { type: 'section', label: 'Personal Armor & Clothing Combat Profile (CORPS pp. 64–66, 70, 83)' },
    { type: 'data', label: isSplitMode ? 'Covered Limbs (Soak/B.T.)' : 'Covered Limbs (AV)', value: `${locStr}${v.hardened > 0 ? ` (×${energyAvMult} vs energy)` : ''}${specialType !== 'none' ? ` · ${specialType === 'ablative' ? 'Ablative ×3 vs laser (×1 Cr)' : 'Special-Purpose ×3 (×3 Cr)'}` : ''}`, accent: true },
    { type: 'data', label: 'Peak Torso / Max Protection', value: `Torso ${torsoZone.soak} Soak / ${torsoZone.bt} B.T. (AV ${torsoZone.av}) · Peak ${maxSoak}S / ${maxBt}BT${torsoZone.av > 0 ? ` · VDS ${v.construction === 'rigid' ? `Rigid Padded ${vdsRigidSoak}/${vdsRigidBt}` : `Flex ${vdsFlexSoak}/${vdsFlexBt}`}` : ''}`, accent: true },
    { type: 'data', label: 'Thermal Insulation & Climate', value: `${thermalNote}${climLvl > 0 ? ` · Active Climate ±${climLvl * 20}°C` : ''}`, accent: isWinter || climLvl > 0 },
    { type: 'data', label: 'Worn Mass, Coverage & CORPS Size', value: `${r(totalMassKg, 2)} kg (${r(totalMassKg * 2.20462, 1)} lb) · ${Math.round(effectiveCoverageFrac * 100)}% body (${r(effCoveredArea, 2)} m²${v.vdsBodyArmorStd ? ', VDS 2.0m² articulated' : ''}) · Packed Size ${personalCorpsSize}`, accent: true },
    { type: 'data', label: 'Encumbrance & Mobility', value: v.powered ? `Powered (+${strBonus} STR → Eff. STR ${str + strBonus}, 0 encumbrance penalty)` : `${aglPenalty === 0 ? 'Unencumbered (0 penalty)' : `${aglPenalty} AGL/Movement penalty`} (STR ${str} wearer)`, accent: true },
    { type: 'data', label: 'Damage Type Interaction', value: weaknessNote },
    { type: 'data', label: 'Explosion Blast Soak & Donning Time', value: `${blastSoak} · Don/Doff ~${donLabel}` },
    { type: 'data', label: 'Concealability (VDS p. 51)', value: `${concealLabel}${vdsConcealOk ? ' · Passes VDS flex conceal (≤5mm torso, ≤2mm limbs)' : ''}` },
    { type: 'section', label: 'Physical Plate, Textiles & Cost (VDS pp. 48–54)' },
    { type: 'data', label: 'Armor Material, Thickness & Rad Shield', value: `${mat.label} (TL ${effTl}) · up to ${r(maxThickMm, 2)} mm · avg ${r(arealKgM2, 1)} kg/m² · Blocks ${radRadsHr} rads/hr${v.radAbatement ? ' (Rad-Abatement ×2 Cr)' : ''}${v.transparentVisor ? ' · Transparent Visor' : ''}` },
    { type: 'data', label: 'Armor / Clothing Shell Mass & Cost', value: `${r(sealedArmorMassKg, 2)} kg · ${Math.round(sealedArmorCostCr).toLocaleString()} Cr${v.sealed ? ' (Sealed/NBC/Vacuum)' : ''}` },
    { type: 'data', label: 'Total Suit Cost', value: `${Math.round(totalCostCr).toLocaleString()} Cr`, accent: true }
  );

  if (v.tacticalHud) {
    rows.push({
      type: 'data',
      label: 'Tactical Helmet HUD / Comms / Optics',
      value: `Integrated NVG/Thermal HUD + Encrypted Radio · ${r(hudMassKg, 2)} kg · ${hudCostCr.toLocaleString()} Cr`,
    });
  }

  if (v.sealed || climLvl > 0 || lsHr > 0) {
    const climRanges = ['None', '±20°C', '±40°C', '±60°C (Orbital)'];
    rows.push({
      type: 'data',
      label: 'Environmental & Life Support',
      value: `${v.sealed ? 'Pressurized / Vacuum Sealed' : 'Unsealed'} · Climate ${climRanges[climLvl]} (${r(climateMassKg, 2)} kg) · O₂ ${lsHr} hr (${r(lsMassKg, 2)} kg)`,
    });
  }

  if (v.powered) {
    rows.push(
      { type: 'section', label: 'Powered Exoskeleton & Energy Supply (VDS pp. 15, 128)' },
      { type: 'data', label: 'Actuator Output & Frame Mass', value: `${r(exoPowerKw, 2)} kW servo draw · Frame/Actuators ${r(exoMassKg, 1)} kg (${Math.round(exoCostCr).toLocaleString()} Cr)` },
      { type: 'data', label: 'Power Pack & Endurance', value: `${v.powerSource === 'fusion' ? 'Micro-Fusion Cell (continuous)' : `Battery (${endH} hr)`} · ${r(powerPackMassKg, 2)} kg (${Math.round(powerPackCostCr).toLocaleString()} Cr)` }
    );
  }

  rows.push(
    ...buildCraftingBugRows({
      massKg: totalMassKg,
      tl,
      costCr: totalCostCr,
      complexity: v.powered ? 'complex' : v.sealed || v.tacticalHud ? 'normal' : 'non_mech',
      cuttingEdge: v.powered && v.powerSource === 'fusion' && tl <= 13,
    })
  );

  if (maxAv >= 20 && v.powered) {
    outliers.push(`Heavy powered infantry battlesuit (Torso AV ${torsoZone.av}, +${strBonus} STR): Resists anti-materiel rifles and light autocannons.`);
  }

  const titlePrefix = v.powered
    ? 'Powered Battlesuit'
    : isWinter
      ? 'Winter Clothing / Gear'
      : isClothing
        ? 'Common Clothing'
        : 'Personal Armor';

  const peakLabel =
    torsoZone.soak > 0 || torsoZone.bt > 0
      ? `Torso ${torsoZone.soak}S/${torsoZone.bt}BT`
      : `Max ${maxSoak}S/${maxBt}BT`;

  return {
    title: `${titlePrefix} · ${peakLabel} (${r(totalMassKg, 1)} kg, TL${tl})`,
    rows,
    warnings,
    outliers,
    debug: {
      mode: 'armor',
      input: v,
      derived: {
        mode: 'personal',
        corpsSize: personalCorpsSize,
        bodyAreaM2: r(bodyAreaM2, 2),
        coveredAreaM2: r(effCoveredArea, 2),
        coveredPct: Math.round(effectiveCoverageFrac * 100),
        coveredFrac: r(effectiveCoverageFrac, 3),
        maxThickMm: r(maxThickMm, 2),
        arealKgM2: r(arealKgM2, 2),
        armorShellMassKg: r(sealedArmorMassKg, 2),
        exoMassKg: r(exoMassKg, 2),
        powerPackMassKg: r(powerPackMassKg, 2),
        exoPowerKw: r(exoPowerKw, 2),
        totalMassKg: r(totalMassKg, 2),
        totalCostCr: Math.round(totalCostCr),
        maxAv,
        maxSoak,
        maxBt,
        soak: torsoZone.soak,
        bt: torsoZone.bt,
        winterClothing: isWinter,
        clothingLayer: isClothing || isWinter,
        thermalShiftC,
        climateLvl: climLvl,
        sealed: Boolean(v.sealed),
        aglPenalty,
        zones: zoneDetails,
        zoneProtection,
        limbProtection,
      },
    },
  };
}

// ============================================================================
// 9. VDS VEHICLE COMBAT, BREACHES, RAMMING & CAMPAIGNING (VDS pp. 95–106, 113)
// ============================================================================
export type VehMediumKey = 'land' | 'water' | 'air';
export type VehFacingKey = 'front' | 'rear' | 'side' | 'top';
export type HoleSizeKey = '1cm' | '2cm' | '5cm' | '10cm' | '20cm' | '50cm' | '1m' | '2m' | '5m' | '10m' | '20m';

export interface VehicleCombatInput {
  // 1. Hit Location & Damage Progression (VDS pp. 95–96)
  medium: VehMediumKey;
  facing: VehFacingKey;
  hitRoll: number; // 1..10
  subRoll: number; // 1..10
  incomingDv: number;
  targetSizeMod: number; // -1..-8
  targetArmorAv: number;
  targetStructAv: number;
  bulkheads: number; // 0..10 (1 per 10% hull)
  isLta: boolean; // Balloon/blimp: only 1 hits gondola, 2–10 hits gas bag
  // 2. Hull Breach / Flooding / Decompression (VDS p. 97)
  holeSize: HoleSizeKey;
  pressureDiffAtm: number; // 1 = vacuum or 10m depth
  nearWaterline: boolean; // ×0.1 flow near waterline
  hullVolumeM3: number;
  // 3. Ramming Resolver (VDS p. 99)
  ramSpeedMs: number;
  rammerSizeMod: number; // -1..-8
  rammerStructAv: number;
  rammerFrontAv: number;
  hasBuiltInRam: boolean;
  // 4. Vehicle Stability & Targeting (VDS pp. 100–101)
  terrainDiff: number; // 0, 2, 4, 6, 8, 10
  firerSizeMod: number; // -1..-8
  waterLwRatio: number; // e.g. 8 for 8:1 ship
  rangeM: number;
  weaponRm: number;
  targetSpeedMs: number;
  starshipAccelMs2: number; // if > 0 uses Accel/10 movement penalty
  sensorRating: number;
  // 5. Space Travel, Ramp Jump, Charter/Depreciation & Breakdowns (VDS pp. 104–106, 113)
  spaceDistKm: number;
  spaceAccelMs2: number;
  vehicleCostCr: number;
  vehicleAgeYr: number;
  breakdownRoll: number; // 1..10
  breakdownPlantTier: PlantTierKey;
  breakdownFuelType: FuelTypeKey;
  breakdownPlantKw: number;
  breakdownTl: number;
  breakdownSafety: boolean; // -floor(TL/2)
}

export const DEFAULT_VEH_COMBAT: VehicleCombatInput = {
  medium: 'land',
  facing: 'front',
  hitRoll: 5,
  subRoll: 5,
  incomingDv: 40,
  targetSizeMod: -3,
  targetArmorAv: 12,
  targetStructAv: 6,
  bulkheads: 0,
  isLta: false,
  holeSize: '10cm',
  pressureDiffAtm: 1,
  nearWaterline: false,
  hullVolumeM3: 100,
  ramSpeedMs: 20,
  rammerSizeMod: -2,
  rammerStructAv: 4,
  rammerFrontAv: 10,
  hasBuiltInRam: false,
  terrainDiff: 4,
  firerSizeMod: -3,
  waterLwRatio: 4,
  rangeM: 1000,
  weaponRm: 25,
  targetSpeedMs: 15,
  starshipAccelMs2: 0,
  sensorRating: 2,
  spaceDistKm: 384400,
  spaceAccelMs2: 10,
  vehicleCostCr: 50000,
  vehicleAgeYr: 2,
  breakdownRoll: 6,
  breakdownPlantTier: 'normal',
  breakdownFuelType: 'normal',
  breakdownPlantKw: 200,
  breakdownTl: 10,
  breakdownSafety: true,
};

export const VEH_COMBAT_PRESETS: { name: string; input: VehicleCombatInput }[] = [
  { name: 'Tank Duel (1km Off-Road)', input: { ...DEFAULT_VEH_COMBAT, medium: 'land', facing: 'front', incomingDv: 120, targetSizeMod: -3, targetArmorAv: 60, targetStructAv: 10, terrainDiff: 6, firerSizeMod: -3, rangeM: 1000, weaponRm: 40, targetSpeedMs: 15, sensorRating: 2 } },
  { name: 'Submarine Breach (100m Depth)', input: { ...DEFAULT_VEH_COMBAT, medium: 'water', facing: 'side', hitRoll: 7, incomingDv: 80, targetSizeMod: -5, targetArmorAv: 15, targetStructAv: 8, bulkheads: 5, holeSize: '20cm', pressureDiffAtm: 10, hullVolumeM3: 1200 } },
  { name: 'Space Habitat Meteor Hole (10m)', input: { ...DEFAULT_VEH_COMBAT, medium: 'air', facing: 'top', holeSize: '10m', pressureDiffAtm: 1, hullVolumeM3: 3930000000, spaceDistKm: 78000000, spaceAccelMs2: 10 } },
  { name: 'Ironclad Ship Ramming (TL7)', input: { ...DEFAULT_VEH_COMBAT, medium: 'water', facing: 'side', ramSpeedMs: 8, rammerSizeMod: -5, rammerStructAv: 10, rammerFrontAv: 30, hasBuiltInRam: true, targetSizeMod: -5, targetArmorAv: 20, targetStructAv: 10, bulkheads: 4 } },
];

const VEH_TOUGHNESS_BY_SIZE: Record<number, { mult: number; example: string }> = {
  [-1]: { mult: 1.0, example: 'Motorcycle' },
  [-2]: { mult: 0.5, example: 'Automobile' },
  [-3]: { mult: 0.25, example: 'Large truck / jet fighter / tank' },
  [-4]: { mult: 0.13, example: 'Patrol boat' },
  [-5]: { mult: 0.06, example: 'Airliner / frigate' },
  [-6]: { mult: 0.03, example: 'Destroyer' },
  [-7]: { mult: 0.02, example: 'Cruiser' },
  [-8]: { mult: 0.01, example: 'Battleship / capital ship' },
};

const HIT_LOC_TABLES: Record<VehMediumKey, Record<VehFacingKey, string[]>> = {
  land: {
    front: ['Body', 'Controls', 'Controls*', 'Engine', 'Engine*', 'Engine*', 'Window', 'Body', 'Window', 'Accessory'],
    rear:  ['Body', 'Body', 'Fuel*', 'Cargo*', 'Controls', 'Window', 'Body', 'Window', 'Accessory', 'Body'],
    side:  ['Body', 'Controls', 'Engine*', 'Window', 'Body', 'Accessory', 'Fuel*', 'Cargo*', 'Controls', 'Body'],
    top:   ['Body', 'Controls', 'Engine*', 'Body', 'Window', 'Accessory', 'Cargo*', 'Fuel*', 'Controls', 'Body'],
  },
  water: {
    front: ['Body', 'Body', 'Cargo*', 'Accessory', 'Window', 'Body(w)', 'Fuel', 'Body', 'Engine*', 'Controls'],
    rear:  ['Controls', 'Engine*', 'Body', 'Fuel', 'Body(w)', 'Window', 'Accessory', 'Cargo*', 'Body', 'Body'],
    side:  ['Body', 'Body', 'Cargo*', 'Body', 'Window', 'Accessory', 'Body(w)', 'Engine*', 'Body', 'Controls'],
    top:   ['Body', 'Body', 'Cargo*', 'Window', 'Body(w)', 'Accessory', 'Fuel*', 'Engine*', 'Controls', 'Body'],
  },
  air: {
    front: ['Engine*', 'Accessory', 'Controls', 'Body', 'Window', 'Body', 'Fuel*', 'Cargo*', 'Body', 'Controls'],
    rear:  ['Controls', 'Body', 'Cargo*', 'Fuel', 'Window', 'Controls', 'Body', 'Controls', 'Accessory', 'Engine*'],
    side:  ['Accessory', 'Body', 'Window', 'Engine*', 'Controls', 'Cargo*', 'Body', 'Fuel*', 'Controls', 'Body'],
    top:   ['Body', 'Accessory', 'Window', 'Engine*', 'Controls', 'Fuel*', 'Cargo*', 'Body', 'Controls', 'Body'],
  },
};

const SUB_LOC_TABLES: Record<string, string[]> = {
  Controls: [
    '1: Acc — Throttle or accelerator',
    '2: Max — Transmission',
    '3: Turn — Steering',
    '4: Dec — Brakes / air brakes',
    '5: Acc, Max — Throttle or accelerator',
    '6: Max, Turn — Tires / tracks',
    '7: Turn, Dec — Rudder / variable pitch prop',
    '8: Max, Turn, Dec — Control surfaces + brakes',
    '9: Acc, Max, Dec — Streamlining + brakes',
    '10: Acc, Max, Turn, Dec — Central control console',
  ],
  Engine: [
    '1: Acc — Fuel delivery problems',
    '2: Acc — Intermittent power delivery',
    '3: Acc — Throttle sticky',
    '4: Max — Excess engine vibration',
    '5: Max — Engine parts grinding on body',
    '6: Max — Cooling system damage',
    '7: Acc, Max — Exhaust system blockage',
    '8: Acc, Max — Damaged ignition system',
    '9: Acc, Max — Drive train damage',
    '10: Acc, Max — Damaged power coupling',
  ],
  Fuel: [
    '1: Max range — Fuel pump leak',
    '2: Max range — Fuel line break',
    '3: Max range — Fuel line break',
    '4–10: Max range — Fuel tank puncture (−10% fuel per impairment; fatal = leak/explosion)',
  ],
  Body: [
    '1: Crew — Control station',
    '2: Crew — Engine crew station',
    '3: Crew — Crew quarters',
    '4: Crew — Weapon station',
    '5: Passenger — Public area / corridors',
    '6: Passenger — Specialty lab area',
    '7: Passenger — Toilets / showers',
    '8: Passenger — Kitchen / food storage',
    '9: Passenger — Staterooms',
    '10: Passenger — Other passenger quarters',
  ],
  Accessory: [
    '1: Communication — Radio, phone, signal lantern',
    '2: Environmental — Air conditioning, life support',
    '3: Comfort — Galley, autopilot, quarters gear',
    '4: Targeting — Radar, headlights, weapon mount',
    '5: Information — Maps, computer',
    '6: Overall safety — Flares, liferafts',
    '7: Individual safety — Escape bubble, life vests',
    '8: Spares & tools — Spare tire, jack, toolkit',
    '9: External fittings — Cargo rack, mirrors, sensors',
    '10: Personal — Fuzzy dice, good luck charm',
  ],
};

export const HOLE_FLOW_RATES: Record<HoleSizeKey, { label: string; m3Sec: number; m3Min: number; m3Hr: number }> = {
  '1cm':  { label: '1 cm (bullet / shrapnel)', m3Sec: 0.0008, m3Min: 0.046, m3Hr: 2.8 },
  '2cm':  { label: '2 cm (heavy MG / 20mm)', m3Sec: 0.003, m3Min: 0.18, m3Hr: 11 },
  '5cm':  { label: '5 cm (autocannon)', m3Sec: 0.02, m3Min: 1.2, m3Hr: 69 },
  '10cm': { label: '10 cm (tank shell)', m3Sec: 0.08, m3Min: 4.6, m3Hr: 280 },
  '20cm': { label: '20 cm (naval shell)', m3Sec: 0.3, m3Min: 18, m3Hr: 1110 },
  '50cm': { label: '50 cm (torpedo / mine)', m3Sec: 1.9, m3Min: 115, m3Hr: 6930 },
  '1m':   { label: '1 m (heavy breach)', m3Sec: 7.7, m3Min: 460, m3Hr: 27700 },
  '2m':   { label: '2 m (massive breach)', m3Sec: 31, m3Min: 1850, m3Hr: 111000 },
  '5m':   { label: '5 m (hull tear)', m3Sec: 190, m3Min: 11500, m3Hr: 693000 },
  '10m':  { label: '10 m (meteor / capital hit)', m3Sec: 770, m3Min: 46200, m3Hr: 2770000 },
  '20m':  { label: '20 m (catastrophic rip)', m3Sec: 3100, m3Min: 185000, m3Hr: 11100000 },
};

export function calcVehicleCombat(v: VehicleCombatInput): CalcResult {
  const rows: OutputRow[] = [];
  const warnings: string[] = [];
  const outliers: string[] = [];

  // 1. Hit Location & Damage Progression (VDS pp. 95–96)
  const hitIdx = Math.max(0, Math.min(9, Math.round(v.hitRoll || 1) - 1));
  const subIdx = Math.max(0, Math.min(9, Math.round(v.subRoll || 1) - 1));
  const targetSize = Math.max(-8, Math.min(-1, Math.round(v.targetSizeMod || -2)));
  const targetTough = VEH_TOUGHNESS_BY_SIZE[targetSize] || VEH_TOUGHNESS_BY_SIZE[-2];
  const rawLoc = HIT_LOC_TABLES[v.medium]?.[v.facing]?.[hitIdx] || 'Body';
  const locClean = rawLoc.replace('*', '').replace('(w)', '');
  const subTable = SUB_LOC_TABLES[locClean];
  const subEffect = subTable ? subTable[Math.min(subTable.length - 1, subIdx)] : `${locClean} hit (Cargo: roll 0 vs Diff 8 − 1 per 20% full; Window: occupant hit check)`;
  const penDv = Math.max(0, (v.incomingDv || 0) - (v.targetArmorAv || 0));
  const rawSysImp = Math.floor(penDv * targetTough.mult);
  const bh = Math.max(0, Math.min(10, Math.round(v.bulkheads || 0)));
  const bhCap = bh > 0 ? Math.floor(10 / bh) : 10;
  const finalImp = Math.min(rawSysImp, bhCap);
  const adjNextLoc = HIT_LOC_TABLES[v.medium]?.[v.facing]?.[(hitIdx + 1) % 10] || 'Body';
  const remainAfterSys = Math.max(0, penDv - (v.targetStructAv || 0));

  rows.push(
    { type: 'section', label: '1. Advanced Hit Location & Toughness (VDS pp. 95–96)' },
    {
      type: 'data',
      label: `Hit Location (${v.medium.toUpperCase()} / ${v.facing.toUpperCase()}, Roll ${hitIdx + 1})`,
      value: v.isLta && hitIdx + 1 > 1
        ? `LTA Gas Bag (rolls 2–10 hit envelope; roll 1 hits gondola)`
        : `${rawLoc}${rawLoc.includes('*') ? ' (only if armor penetrated)' : ''}${rawLoc.includes('(w)') ? ' (Waterline breach!)' : ''}`,
      accent: true,
    },
    { type: 'data', label: `Sub-Location Effect (Roll ${subIdx + 1})`, value: subEffect },
    {
      type: 'data',
      label: `Target Toughness (Size ${targetSize}: ${targetTough.example})`,
      value: `×${targetTough.mult.toFixed(2)} · Penetrating DV ${penDv} (${v.incomingDv} − AV ${v.targetArmorAv}) → +${finalImp} System Impairment${bh > 0 ? ` (capped at +${bhCap} by ${bh} bulkheads)` : ''}`,
      accent: true,
    },
    {
      type: 'data',
      label: 'Damage Progression (up to 4 adjacent locations)',
      value: remainAfterSys > 0
        ? `${remainAfterSys} DV continues after Struct AV ${v.targetStructAv} → next location: ${adjNextLoc}`
        : `Stopped inside primary location (0 DV remaining after Struct AV ${v.targetStructAv})`,
    }
  );

  // 2. Hull Breach / Flooding / Decompression (VDS p. 97)
  const hole = HOLE_FLOW_RATES[v.holeSize] || HOLE_FLOW_RATES['10cm'];
  const pDiff = Math.max(0, v.pressureDiffAtm || 1);
  // VDS p. 97: 1 atm = base table; each atm of difference multiplies by (pressureDiff + 1) for >1 atm (100m sub = 9 atm diff + 1 = ×10)
  const pMult = pDiff <= 1 ? Math.max(0.1, pDiff) : pDiff;
  const wlMult = v.nearWaterline ? 0.1 : 1.0;
  const flowSec = hole.m3Sec * pMult * wlMult;
  const flowMin = hole.m3Min * pMult * wlMult;
  const flowHr = hole.m3Hr * pMult * wlMult;
  const hullVol = Math.max(0.1, v.hullVolumeM3 || 100);
  const fullDrainSec = flowSec > 0 ? hullVol / flowSec : 0;
  const pct20Sec = fullDrainSec * 0.2;
  const fmtSec = (s: number) =>
    s < 120 ? `${r(s, 1)} sec` : s < 7200 ? `${r(s / 60, 1)} min` : s < 172800 ? `${r(s / 3600, 1)} hr` : `${r(s / 86400, 1)} days`;

  rows.push(
    { type: 'section', label: '2. Hull Breach, Flooding & Decompression (VDS p. 97)' },
    { type: 'data', label: `Flow Rate (${hole.label} @ ${pDiff} atm${v.nearWaterline ? ', waterline ×0.1' : ''})`, value: `${r(flowSec, 4)} m³/s · ${r(flowMin, 2)} m³/min · ${r(flowHr, 1)} m³/hr`, accent: true },
    { type: 'data', label: `Time to Flood / Vent ${hullVol.toLocaleString()} m³`, value: `100% loss: ${fmtSec(fullDrainSec)} · 20% pressure drop: ${fmtSec(pct20Sec)} (ships sink if water tons > hull m³)`, accent: true }
  );

  // 3. Ramming Resolver (VDS p. 99)
  const ramSpd = Math.max(0, v.ramSpeedMs || 0);
  // CORPS p. 93 / VDS p. 99: falling/collision impact DV = ceil(v / sqrt(20)) (matches vehicleMath.ts)
  const baseImpactDv = ramSpd > 0 ? Math.max(1, Math.ceil(ramSpd / Math.sqrt(20))) : 0;
  const rammerSize = Math.max(-8, Math.min(-1, Math.round(v.rammerSizeMod || -2)));
  const rammerTough = VEH_TOUGHNESS_BY_SIZE[rammerSize] || VEH_TOUGHNESS_BY_SIZE[-2];
  const ramDvOnTarget = Math.round(baseImpactDv / rammerTough.mult);
  const targetNetPen = Math.max(0, ramDvOnTarget - (v.targetStructAv || 0));
  const targetRamImp = Math.floor(targetNetPen * targetTough.mult);
  const majorPuncture = ramDvOnTarget > (v.targetArmorAv || 0);

  const recoilDvOnRammer = Math.round(baseImpactDv / targetTough.mult);
  const rammerProtAv = v.hasBuiltInRam ? (v.rammerFrontAv || 0) : (v.rammerStructAv || 0);
  const rammerNetPen = Math.max(0, recoilDvOnRammer - rammerProtAv);
  const rammerImp = Math.floor(rammerNetPen * rammerTough.mult);

  rows.push(
    { type: 'section', label: '3. Vehicle Ramming Resolver (VDS p. 99)' },
    { type: 'data', label: `Ram Impact (${ramSpd} m/s → Base Impact DV ${baseImpactDv})`, value: `Target takes ${ramDvOnTarget} DV (÷ ${rammerTough.mult} rammer Toughness) vs Struct AV ${v.targetStructAv} → +${targetRamImp} Imp · ${majorPuncture ? 'MAJOR PUNCTURE (DV > Armor AV)' : 'Crumpling/denting (×0.1 puncture)'}`, accent: true },
    { type: 'data', label: `Recoil to Rammer (${v.hasBuiltInRam ? `Built-in Ram Front AV ${v.rammerFrontAv}` : `Struct AV ${v.rammerStructAv}`})`, value: `Rammer takes ${recoilDvOnRammer} DV (÷ ${targetTough.mult} target Toughness) vs AV ${rammerProtAv} → +${rammerImp} Imp` }
  );

  // 4. Vehicle Stability & Targeting (VDS pp. 100–101)
  const firerSize = Math.max(-8, Math.min(-1, Math.round(v.firerSizeMod || -3)));
  const terrainD = Math.max(0, Math.round(v.terrainDiff || 0));
  const lwPen = v.medium === 'water' ? Math.min(terrainD, Math.floor((v.waterLwRatio || 0) / 2)) : 0;
  const stabilityPen = Math.max(0, terrainD + firerSize + lwPen); // never better than +0
  const rangeDiff = v.rangeM <= 1 ? 0 : Math.ceil(Math.sqrt(Math.max(1, v.rangeM))) - 1;
  const effRangeDiff = Math.max(0, rangeDiff - (v.weaponRm || 0));
  const effTargetSpd = v.starshipAccelMs2 > 0 ? v.starshipAccelMs2 / 10 : Math.max(0, v.targetSpeedMs || 0);
  const speedPen = effTargetSpd <= 2 ? 0 : Math.floor(Math.log2(effTargetSpd));
  const totalShotDiff = effRangeDiff + targetSize + speedPen + stabilityPen - (v.sensorRating || 0);

  rows.push(
    { type: 'section', label: '4. Stability & Vehicle Targeting (VDS pp. 100–101)' },
    { type: 'data', label: 'Platform Stability Penalty', value: `+${stabilityPen} Diff (Terrain +${terrainD}, Firer Size ${firerSize}${lwPen > 0 ? `, Water L:W +${lwPen}` : ''}; min +0)` },
    { type: 'data', label: `Targeting Difficulty @ ${v.rangeM.toLocaleString()} m`, value: `Final Diff ${totalShotDiff} (Range ${rangeDiff} − RM ${v.weaponRm} = ${effRangeDiff}, Target Size ${targetSize}, Target Move +${speedPen}${v.starshipAccelMs2 > 0 ? ' [Starship Acc/10]' : ''}, Stability +${stabilityPen}, Sensor −${v.sensorRating || 0})`, accent: true }
  );

  // 5. Space Travel, Ramp Jump, Charter/Depreciation & Breakdowns (VDS pp. 104–106, 113)
  const distM = Math.max(0, (v.spaceDistKm || 0) * 1000);
  const sAcc = Math.max(0.01, v.spaceAccelMs2 || 10);
  // Flip-and-burn: t = 2 * sqrt(d / a), peak v = sqrt(d * a)
  const tripSec = distM > 0 ? 2 * Math.sqrt(distM / sAcc) : 0;
  const peakVelKms = distM > 0 ? Math.sqrt(distM * sAcc) / 1000 : 0;
  const sand2mmDv = Math.round(peakVelKms * 1.75); // VDS p. 105: 2mm sand @ 100 km/s ≈ 175 DV
  const rampJumpM = (ramSpd * ramSpd) / 10; // VDS p. 104: 45° ramp jump = v²/10

  const basePrice = Math.max(0, v.vehicleCostCr || 0);
  const ageYr = Math.max(0, v.vehicleAgeYr || 0);
  const resaleVal = basePrice * Math.pow(0.8, ageYr);
  const charterDay = basePrice * 0.002;
  const insMonth = basePrice * 0.001;
  const taxYear = basePrice * 0.02;

  const pMod = VDS_BREAKDOWN_PLANT_MODS[v.breakdownPlantTier] ?? -1;
  const fMod = VDS_BREAKDOWN_FUEL_MODS[v.breakdownFuelType] ?? -1;
  const safetyMod = v.breakdownSafety ? -Math.floor((v.breakdownTl || 10) / 2) : 0;
  const finalBdRoll = (v.breakdownRoll || 5) + pMod + fMod + safetyMod;
  const bdRes = resolveVdsBreakdown(finalBdRoll, v.breakdownPlantKw || 100);

  rows.push(
    { type: 'section', label: '5. Space Transit, Ramp Jump & Campaign Costs (VDS pp. 104–106)' },
    { type: 'data', label: `Flip-and-Burn (${(v.spaceDistKm || 0).toLocaleString()} km @ ${sAcc} m/s²)`, value: `Trip: ${fmtSec(tripSec)} · Midpoint Peak: ${r(peakVelKms, 1)} km/s · 2mm sand debris ≈ ${sand2mmDv} DV`, accent: true },
    { type: 'data', label: `45° Ramp Jump @ ${ramSpd} m/s`, value: `Horizontal leap ≈ ${r(rampJumpM, 1)} m (v² / 10)` },
    { type: 'data', label: `Charter / Insurance / Tax / Resale (${ageYr} yr)`, value: `Charter ${Math.round(charterDay).toLocaleString()} Cr/day (0.2%) · Ins ${Math.round(insMonth).toLocaleString()} Cr/mo (0.1%) · Tax ${Math.round(taxYear).toLocaleString()} Cr/yr (2%) · Resale ${Math.round(resaleVal).toLocaleString()} Cr` },
    { type: 'section', label: '6. Power Plant Breakdown Table (VDS p. 113)' },
    { type: 'data', label: `Breakdown Result (Roll ${v.breakdownRoll} ${signed(pMod)} plant ${signed(fMod)} fuel ${safetyMod ? `${signed(safetyMod)} safety` : ''} = ${finalBdRoll})`, value: `[${bdRes.severity}] ${bdRes.text}`, accent: true }
  );

  return {
    title: `VDS Combat · ${v.medium.toUpperCase()} ${rawLoc} / Breach ${v.holeSize} / Diff ${totalShotDiff}`,
    rows,
    warnings,
    outliers,
    debug: {
      mode: 'veh_combat',
      input: v,
      derived: { rawLoc, finalImp, flowSec: r(flowSec, 4), fullDrainSec: r(fullDrainSec, 1), ramDvOnTarget, targetRamImp, totalShotDiff, tripSec: r(tripSec, 1), finalBdRoll },
    },
  };
}


