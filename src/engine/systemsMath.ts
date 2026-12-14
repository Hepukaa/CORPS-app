import { CalcResult, OutputRow, r, signed, massFmt } from './weaponMath';
import {
  PLANT_TIERS,
  FUEL_TYPES,
  SPECIAL_PLANT_OPTS,
  MATERIAL_CLASSES,
  PlantTierKey,
  FuelTypeKey,
  SpecialPlantKey,
  MaterialClassKey,
  vdsArmorAv10mm,
  vdsStructAv10mm,
} from './vehicleMath';

import {
  TIME_MOD_OPTS,
  TOOLS_QUALITY_OPTS,
  WORK_ENV_OPTS,
  SOURCING_OPTS,
  PRECISION_OPTS,
  QA_OPTS,
  BUG_SEV_OPTS,
  TimeModKey,
  ToolsQualityKey,
  WorkEnvKey,
  SourcingModeKey,
  CraftPrecisionKey,
  TestingRigorKey,
  BugSeverityKey,
  sizeToDiffDays,
  diffToBaseDays,
  teamTimeMult,
  fmtDurationDays,
  buildCraftingBugRows,
} from './craftingSummary';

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
  | 'building';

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
  const sfDvCorps = Math.round(sfDv3 / 3);

  // Fragmentation (3G3 p. 25: 60mm sphere = 113cc scaled by (vol/113)^0.67)
  const baseFragCount = FRAG_BASE_60MM[v.fragSizeMm] || 700;
  const fragCount = Math.max(1, Math.round(baseFragCount * Math.pow(volCc / 113, 0.67)));
  const fragEnergyEach = energyJ / fragCount;
  const fragDv3 = Math.sqrt((fragEnergyEach * 0.735) / (v.fragSizeMm / 10));
  const fragDvCorps = Math.max(1, Math.floor(Math.round(fragDv3 / 3) / 2));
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
        { type: 'data', label: '3G3 Shaped Charge DV (AP)', value: `${r(g3ShapedDv, 0)} 3G3 DV → ${Math.round(g3ShapedDv / 3)} CORPS DV (AP, cap ${r(g3ShapedCap, 0)})`, accent: true },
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
};

export const VEH_WEAPON_PRESETS: { name: string; input: VehicleWeaponInput }[] = [
  { name: 'TL10 20mm Autocannon', input: { ...DEFAULT_VEH_WEAPON, tl: 10, kind: 'conv', dv: 17, rm: 4, rof: 4, reloadTurns: 1, ammoShots: 200, mountType: 'turret', stabilized: true } },
  { name: 'TL11 120mm Tank Gun', input: { ...DEFAULT_VEH_WEAPON, tl: 11, kind: 'conv', dv: 315, rm: 38, rof: 0.2, reloadTurns: 5, ammoShots: 40, mountType: 'turret', stabilized: true, autoloader: true } },
  { name: 'TL13 Starship Pulse Laser', input: { ...DEFAULT_VEH_WEAPON, tl: 13, kind: 'laser', dv: 500, rm: 1000, rof: 1, reloadTurns: 1, ammoShots: 100, mountType: 'turret', highDensityBank: true } },
  { name: 'TL15 Railgun', input: { ...DEFAULT_VEH_WEAPON, tl: 15, kind: 'railgun', dv: 250, rm: 150, rof: 2, reloadTurns: 1, ammoShots: 100, mountType: 'fixed', highDensityBank: true } },
  { name: 'TL11 Rocket Pod (20×)', input: { ...DEFAULT_VEH_WEAPON, tl: 11, kind: 'rocket_salvo', dv: 45, rm: 10, rof: 4, reloadTurns: 5, ammoShots: 20, mountType: 'hardpoint', hardpoint: true } },
  { name: 'TL11 Guided ATGM (4×)', input: { ...DEFAULT_VEH_WEAPON, tl: 11, kind: 'rocket', dv: 180, rm: 12, rof: 0.5, reloadTurns: 2, ammoShots: 4, mountType: 'hardpoint', hardpoint: true, guidedMissile: true } },
  { name: 'TL14 Particle Cannon', input: { ...DEFAULT_VEH_WEAPON, tl: 14, kind: 'pb', dv: 400, rm: 500, rof: 2, reloadTurns: 1, ammoShots: 50, mountType: 'turret', highDensityBank: true } },
];

export function calcVehicleWeapon(v: VehicleWeaponInput): CalcResult {
  const tl = Math.max(1, Math.min(19, Math.round(v.tl || 10)));
  const dv = Math.max(1, v.dv || 10);
  const rm = Math.max(0, v.rm || 4);
  const rof = Math.max(0.05, v.rof || 1);
  const rel = Math.max(0.1, v.reloadTurns || 1);
  const shots = Math.max(0, Math.round(v.ammoShots || 0));
  const count = Math.max(1, Math.round(v.count || 1));
  const mount = v.mountType || (v.hardpoint ? 'hardpoint' : 'fixed');
  const isHardpoint = mount === 'hardpoint' || v.hardpoint;
  const warnings: string[] = [];
  const outliers: string[] = [];
  const rows: OutputRow[] = [];

  if (v.kind === 'laser' && tl < 8) warnings.push('Lasers normally require TL 8+.');
  if (v.kind === 'railgun' && tl < 8) warnings.push('Railguns normally require TL 8+.');
  if (v.kind === 'pb' && tl < 12) warnings.push('Particle Beams normally require TL 12+.');
  if (v.highDensityBank && tl < 13 && (v.kind === 'laser' || v.kind === 'railgun' || v.kind === 'pb')) {
    warnings.push('High-density energy storage banks require TL 13+ (VDS p. 16); falling back to low-density capacitors.');
  }
  if (v.guidedMissile && tl < 9) warnings.push('Guided missiles / seekers normally require TL 9+.');

  // VDS p. 89 exact direct-fire weapon mass formula
  const baseMassKg =
    (Math.pow(9 / tl, 4) * Math.pow(dv, 1.8) * Math.pow(rm + 1, 0.9) * Math.pow(rof, 0.4) * Math.pow(1 / rel, 0.1)) /
      (Math.pow(tl, 0.4) * 100) +
    dv / tl;

  const isRocket = v.kind === 'rocket' || v.kind === 'rocket_salvo';
  const isEnergy = v.kind === 'laser' || v.kind === 'railgun' || v.kind === 'pb';

  // Volume multipliers (VDS p. 90)
  const wVolMult =
    v.kind === 'conv' || v.kind === 'railgun' ? 1 :
    v.kind === 'siege' || v.kind === 'laser' || v.kind === 'pb' ? 2 :
    v.kind === 'rocket' ? 4 : 8;
  const aVolMult =
    v.kind === 'conv' ? 1 :
    v.kind === 'siege' || v.kind === 'laser' || v.kind === 'railgun' ? 2 :
    v.kind === 'pb' ? 3 : 4;

  // Rockets: 20 rockets for mass of 1 direct-fire weapon; rocket RM = floor(RM * (RM/10 + 0.1))
  const effRm = isRocket ? Math.floor(rm * (rm / 10 + 0.1)) : rm;
  const effRangeM = Math.pow(effRm + 8, 2);
  const ammoMassEachKg = isRocket
    ? (baseMassKg / 20) * (v.guidedMissile ? 1.2 : 1)
    : Math.pow(dv, 1.8) * Math.pow(9 / tl, 4) * Math.pow(rm + 1, 0.5) * 0.00015;

  const weaponMassEachKg = baseMassKg * (v.autoloader ? 1.1 : 1);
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

  // Mount hardware (Turret machinery, Pintle, Stabilizer, Hardpoint)
  const totalCoreMassKg = totalWeaponMassKg + physicalAmmoMassKg + totalBankMassKg;
  const mountMassKg =
    isHardpoint ? totalCoreMassKg * 0.14 :
    mount === 'turret' ? totalWeaponMassKg * 0.15 :
    mount === 'pintle' ? Math.max(5, totalWeaponMassKg * 0.05) : 0;
  const stabMassKg = v.stabilized ? Math.max(10, totalWeaponMassKg * 0.05) : 0;
  const stabCostCr = v.stabilized ? 5000 : 0;
  const turretTraverseSec = mount === 'turret' ? Math.cbrt(Math.max(1, totalWeaponMassKg + mountMassKg)) : 0;
  const minCarrierMassKg = isEnergy && v.kind !== 'railgun' ? totalCoreMassKg * 2 : Math.max(totalCoreMassKg * 4, dv * 12);

  const totalSystemMassKg = totalCoreMassKg + mountMassKg + stabMassKg;
  const totalCostCr =
    totalWeaponMassKg * 100 +
    totalBankMassKg * 100 +
    mountMassKg * (mount === 'turret' ? 50 : 20) +
    stabCostCr;
  const ammoCostEach = Math.max(0.5, (dv * dv * 9) / 10000 + 0.1) * (isRocket ? 4 : 1) * (v.guidedMissile ? 5 : 1);

  for (const w of warnings) rows.push({ type: 'error', message: w });

  rows.push(
    { type: 'section', label: 'VDS Vehicle Weapon Profile (VDS pp. 89–90)' },
    { type: 'data', label: 'Weapon Mass (each / total)', value: `${r(weaponMassEachKg, 2)} kg / ${r(totalWeaponMassKg, 1)} kg (${count}× ${mount}${v.autoloader ? ', autoloader' : ''})`, accent: true },
    { type: 'data', label: 'Weapon Volume (×' + wVolMult + ' mult)', value: `${r(weaponVolEachM3, 3)} m³ each / ${r(totalWeaponVolM3, 3)} m³ total`, accent: true },
    { type: 'data', label: 'CORPS DV / Range Mod / Eff. Range', value: `DV ${dv} · RM ${effRm}${isRocket ? ` (base ${rm})` : ''} · ${effRangeM >= 10000 ? `${r(effRangeM / 1000, 1)} km` : `${r(effRangeM, 0)} m`}`, accent: true },
    { type: 'data', label: 'ROF / Reload / Mount Notes', value: `${rof}/sec · Reload ${rel} turn(s)${mount === 'turret' ? ` · 360° Traverse ~${r(turretTraverseSec, 1)} s` : ''}${v.stabilized ? ' · Stabilized' : ''}` },
    { type: 'data', label: 'Min Carrier Mass & Hardware Cost', value: `Rec. carrier ≥ ${r(minCarrierMassKg, 0)} kg · ${Math.round(totalCostCr).toLocaleString()} Cr` }
  );

  if (!isEnergy || v.kind === 'railgun') {
    rows.push(
      { type: 'section', label: isRocket ? (v.guidedMissile ? 'Guided Missiles Payload' : 'Rockets Payload') : 'Ammunition Load' },
      { type: 'data', label: isRocket ? 'Per-Rocket Mass (1/20 gun)' : 'Per-Round Mass', value: `${ammoMassEachKg < 1 ? `${r(ammoMassEachKg * 1000, 1)} g` : `${r(ammoMassEachKg, 2)} kg`} · est. ${r(ammoCostEach, 1)} Cr/rd${v.guidedMissile ? ' (Guided Seeker)' : ''}` },
      { type: 'data', label: `Total Ammo (${shots}×${count} = ${shots * count} rds)`, value: `${r(physicalAmmoMassKg, 1)} kg · ${r(physicalAmmoVolM3, 3)} m³ (×${aVolMult} vol)` }
    );
  }
  if (isEnergy) {
    rows.push(
      { type: 'section', label: 'Energy Weapon Power, Cooling & Storage (VDS pp. 16, 23, 90)' },
      { type: 'data', label: 'Energy Draw per Shot', value: `${kwPerShot >= 1000 ? `${r(kwPerShot / 1000, 2)} MW` : `${r(kwPerShot, 2)} kW`} (${wattsPerShot.toLocaleString()} W = DV²×10)`, accent: true },
      { type: 'data', label: 'Sustained Power & Cooling Area', value: `${sustainedKw >= 1000 ? `${r(sustainedKw / 1000, 2)} MW` : `${r(sustainedKw, 1)} kW`} · Air radiators ~${r(wasteHeatRadM2, 2)} m²` },
      { type: 'data', label: `Pulse Bank (${useHighDens ? 'High-Dens' : 'Low-Dens'} @ ${bankWsPerKg.toLocaleString()} Ws/kg)`, value: `${r(bankMassPerShotKg, 2)} kg/shot · ${r(totalBankMassKg, 1)} kg (${r(totalBankVolM3, 2)} m³) for ${shots} stored shots` }
    );
  }
  rows.push(
    { type: 'section', label: 'Integration Totals for Vehicle VDS Tab' },
    { type: 'data', label: 'Total Mounted Mass (incl. mount/ammo/banks)', value: `${r(totalSystemMassKg, 1)} kg${mountMassKg > 0 ? ` (incl. ${r(mountMassKg + stabMassKg, 1)} kg mount/stab)` : ''}`, accent: true },
    { type: 'data', label: 'Total Internal Volume Required', value: `${isHardpoint ? '0.00 m³ (external hardpoint)' : `${r(totalWeaponVolM3 + physicalAmmoVolM3 + totalBankVolM3, 3)} m³`}` },
    { type: 'data', label: 'Space Engagement RM Guide (VDS p. 90)', value: 'RM 1,000 ≈ 1,000 km · RM 3,000 ≈ 10,000 km · RM 10,000 ≈ 100,000 km' },
    ...buildCraftingBugRows({
      massKg: totalSystemMassKg,
      tl,
      costCr: totalCostCr,
      complexity: isEnergy || v.autoloader || v.stabilized || v.guidedMissile ? 'complex' : 'normal',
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
      derived: { weaponMassEachKg: r(weaponMassEachKg, 2), ammoMassEachKg: r(ammoMassEachKg, 4), totalSystemMassKg: r(totalSystemMassKg, 1), kwPerShot: r(kwPerShot, 2), totalCostCr: Math.round(totalCostCr) },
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

export const VDS_BUG_TABLES: Record<string, string[]> = {
  'Power Plant (p. 109)': [
    '1: Overheats easily — requires 2× normal radiator area or suffers heat checks.',
    '2: High fuel draw — consumes +25% more fuel per hour than rated.',
    '3: Difficult cold start — cold startup time is doubled.',
    '4: Heavy maintenance — maintenance interval is halved (×0.5).',
    '5: Underpowered — actual output is −10% below rated kW.',
    '6: Fragile plant — Power Plant AV is reduced by 20% (min −1).',
    '7: Loud / hot exhaust — thermal & acoustic detection −1 Difficulty (easier to spot).',
    '8: Temperamental idling — stalls if run below Cruise without +1 skill check.',
    '9: Expensive parts — maintenance & replacement parts cost ×2.',
    '10: Catastrophic flaw — critical breakdown roll causes fire/explosion unless repaired.',
  ],
  'Power Train (p. 109)': [
    '1: Sluggish acceleration — base acceleration reduced by 10%.',
    '2: Rough handling — Turn Mode reduced by 1 (min 1).',
    '3: Weak brakes — deceleration reduced by 20%.',
    '4: Suspension wear — terrain/suspension rating −1 off-road.',
    '5: High friction — top speed reduced by 10%.',
    '6: Frequent servicing — power train maintenance interval halved.',
    '7: Control lag — Pilot/Drive skill checks suffer +1 Difficulty during hard maneuvers.',
    '8: Fragile linkages — Power Train AV reduced by 20%.',
    '9: Noisy transmission — easier to detect acoustically (−1 Difficulty).',
    '10: Lock-up risk — on breakdown, drive seizes completely until workshop repair.',
  ],
  'Structure & Surface (p. 110)': [
    '1: Weak seams — Structure AV reduced by 10% (min −1).',
    '2: Poor streamlining — drop effective streamlining by 1 tier (increases drag).',
    '3: Seal leaks — watertight/pressurized hull leaks slowly after any structural hit.',
    '4: Spalling armor — penetrating hits inflict +1 extra damage inside crew space.',
    '5: Vibration — −1 to firing/sensor rolls when moving above 50% top speed.',
    '6: Corrosion / fatigue — structural maintenance interval halved.',
    '7: Cramped access panels — +1 Difficulty on all repair checks.',
    '8: Flawed stealth coating — reduce Stealth rating by 1 (if any).',
    '9: Brittle joints — hard landings/ramming apply +1 Difficulty to frame stress.',
    '10: Stress fracture — pulling max Turn Mode triggers a structural check.',
  ],
  'Weaponry (p. 110)': [
    '1: Jam-prone feed — worsen reliability / malfunction class by 1 row.',
    '2: Poor bore alignment — −1 CORPS Range Mod (min 0).',
    '3: Slow reload / cycle — reload time increased by +50% (min +1 turn).',
    '4: Barrel overheating — firing max ROF for >3 consecutive turns causes malfunction check.',
    '5: Power surge / recoil spike — +1 Recoil (or +20% energy draw per shot).',
    '6: Limited traverse — turret/mount traverse speed halved.',
    '7: Fragile targeting linkage — +1 Difficulty to aimed/called shots.',
    '8: Ammo cook-off hazard — penetrating weapon-bay hit detonates stored ammo on 1–3/10.',
    '9: Expensive munitions — specialized ammo costs ×1.5.',
    '10: Dangerous breach — critical malfunction injures gunner / damages mount.',
  ],
  'Accessories & Electronics (p. 111)': [
    '1: High power draw — subsystem consumes ×2 normal kW.',
    '2: Sensor ghosting — +1 Difficulty to distinguish false contacts.',
    '3: Comms interference — transmitting disrupts sensors (or vice versa).',
    '4: Climate glitch — cabin temperature drifts uncomfortable (±10°C).',
    '5: Software crash — computer requires reboot (10 sec) on failed critical roll.',
    '6: Reduced range — sensor/comms effective range halved.',
    '7: Delicate wiring — any shock/EMP/combat hit knocks system offline on 1–2/10.',
    '8: Slow response — stabilizers/ECM activate 1 turn late.',
    '9: High maintenance — requires calibration after every mission.',
    '10: Cascade fault — failure trips main breaker, dropping aux systems for 1 turn.',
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
  'Field Breakdown Table (p. 113)': [
    '1–3: Minor glitch — −10% performance until field adjustment (Diff 4 base).',
    '4–5: Moderate fault — −25% performance; requires tools & spare part (Diff 5 base).',
    '6–7: Major failure — subsystem drops to 25% output (Diff 6 base).',
    '8–9: Complete shutdown — subsystem offline until major overhaul (Diff 7 base).',
    '10: Catastrophic breakdown — component destroyed / internal fire; full replacement needed.',
  ],
};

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
  const techSkill = Math.max(1, Math.min(20, Math.round(v.techSkill ?? 6)));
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
  throttle: 'full' | 'cruise' | 'trolling' | 'maint'; // VDS p. 25 operating regimes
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
};

export const POWER_PLANT_PRESETS: { name: string; input: PowerPlantInput }[] = [
  { name: 'TL10 100MW Nuclear Station', input: { ...DEFAULT_POWER_PLANT, tl: 10, plantTier: 'ext_dangerous', specialPlant: 'fission', fuelType: 'ext_dangerous', outputKw: 100000, plantCount: 1, radShielded: true, enduranceH: 8760, addGenerator: true, exportedPower: true, coolingEnv: 'air' } },
  { name: 'TL10 Diesel Backup Gen (50kW)', input: { ...DEFAULT_POWER_PLANT, tl: 10, plantTier: 'durable', specialPlant: 'none', fuelType: 'normal', outputKw: 50, plantCount: 2, enduranceH: 48, addGenerator: true, exportedPower: true } },
  { name: 'TL13 Fusion Colony Plant (10MW)', input: { ...DEFAULT_POWER_PLANT, tl: 13, plantTier: 'ext_dangerous', specialPlant: 'fusion', fuelType: 'exotic', outputKw: 10000, plantCount: 2, radShielded: true, enduranceH: 4380, addGenerator: true, exportedPower: true, coolingEnv: 'water' } },
  { name: 'TL15 Space Fighter Core (10MW)', input: { ...DEFAULT_POWER_PLANT, tl: 15, plantTier: 'ext_dangerous', specialPlant: 'fusion', fuelType: 'exotic', outputKw: 10000, plantCount: 1, radShielded: true, enduranceH: 100, addGenerator: false, exportedPower: false, coolingEnv: 'vacuum', heatSinkKg: 500, ejectedMassCool: true, storagePulseKj: 10000, highDensityBank: true } },
];

export function calcPowerPlant(v: PowerPlantInput): CalcResult {
  const tl = Math.max(1, Math.min(19, Math.round(v.tl || 10)));
  const perPlantKw = Math.max(0.1, v.outputKw || 10);
  const count = Math.max(1, Math.min(12, Math.round(v.plantCount || 1)));
  const totalRatedKw = perPlantKw * count;
  const endH = Math.max(0, v.enduranceH || 0);
  const throttle = v.throttle || 'full';
  const throttlePowerMult = throttle === 'cruise' ? 0.5 : throttle === 'trolling' ? 0.1 : throttle === 'maint' ? 0 : 1.0;
  const throttleFuelMult = throttle === 'cruise' ? 0.4 : throttle === 'trolling' ? 0.1 : throttle === 'maint' ? 0 : 1.0;
  const throttleMaintMult = throttle === 'cruise' ? 2.0 : throttle === 'trolling' ? 4.0 : 1.0;
  const warnings: string[] = [];
  const outliers: string[] = [];
  const rows: OutputRow[] = [];

  const tierIdx = Math.max(0, PLANT_TIERS.findIndex((p) => p.id === v.plantTier));
  const baseTier = PLANT_TIERS[tierIdx];
  const effTier = PLANT_TIERS[Math.min(PLANT_TIERS.length - 1, tierIdx + (v.boost ? 1 : 0))];
  const sp = SPECIAL_PLANT_OPTS.find((s) => s.id === v.specialPlant) || SPECIAL_PLANT_OPTS[0];
  const fuel = FUEL_TYPES.find((f) => f.id === v.fuelType) || FUEL_TYPES[2];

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
  } else {
    singlePlantMassKg = (perPlantKw * 1000) / Math.max(1, wPerKg);
    singlePlantVolM3 = singlePlantMassKg / (v.cramped ? 2000 : 1000);
    singlePlantCost =
      singlePlantMassKg *
      baseTier.costPerKg *
      (v.boost ? 1.5 : 1) *
      (v.tweak ? 1.5 : 1) *
      Math.pow(2, v.durabilityShift || 0);
    if (sp.id === 'battery') {
      batteryWhKg = (0.004 * Math.pow(tl, 4)) / Math.max(0.01, fuel.consMult);
      singleFuelPerHrKg = (perPlantKw * 1000) / Math.max(0.001, batteryWhKg);
    } else {
      singleFuelPerHrKg = singlePlantMassKg * effTier.fuelPerKgHr * fuel.consMult * sp.consMult;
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
  const fuelCost = (fuelMassKg / 1000) * fuel.costPerTon * sp.costMult;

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
  const startSec = sp.id === 'solar' || sp.id === 'sails' || sp.id === 'battery' ? 1 : (Math.sqrt(Math.max(1, singlePlantMassKg)) / effTier.mult) * (startK / tl);

  for (const w of warnings) rows.push({ type: 'error', message: w });

  const fmtKw = (k: number) => (k >= 1000 ? `${r(k / 1000, 2)} MW` : `${r(k, 1)} kW`);
  const throttleLabels: Record<PowerPlantInput['throttle'], string> = {
    full: 'Full (100% power / 100% fuel)',
    cruise: 'Cruise (50% power / 40% fuel / ×2 maint)',
    trolling: 'Trolling (10% power / 10% fuel / ×4 maint)',
    maint: 'Standby / Maintenance (0% output)',
  };

  rows.push(
    { type: 'section', label: 'Power Plant Core & Redundancy (VDS pp. 13–19, 25)' },
    { type: 'data', label: 'Mechanical / Electrical Output', value: `${count > 1 ? `${count}× ${fmtKw(perPlantKw)} = ` : ''}${fmtKw(activeMechKw)} mech${v.addGenerator ? ` → ${fmtKw(elecOutKw)} elec (×0.8)` : ''}${throttle !== 'full' ? ` [${throttle}]` : ''}`, accent: true },
    { type: 'data', label: 'Power Plant Mass & Volume', value: `${r(plantMassKg, 1)} kg (${r(plantVolM3, 2)} m³) @ ${r(wPerKg, 0)} W/kg${v.radShielded ? ` (incl. ${r(radShieldMassKg, 1)} kg rad shield)` : ''}${sailOrSolarM2 > 0 ? ` · Area ${r(sailOrSolarM2, 1)} m²` : ''}`, accent: true },
    { type: 'data', label: 'Plant Cost & AV', value: `${Math.round(plantCost).toLocaleString()} Cr · Armor Value ${plantAv} per core${count > 1 ? ` (${count}× redundant)` : ''}`, accent: true },
    { type: 'data', label: 'Throttle Regime & Operations', value: `${throttleLabels[throttle]} · Crew ${engCrew} · Maint ${r(maintHr, 0)} hr · Cold Start ${r(startSec, 1)} s` }
  );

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
    { type: 'data', label: sp.id === 'battery' ? 'Battery Bank Sizing' : 'Fuel Burn & Supply', value: sp.id === 'solar' || sp.id === 'sails' ? 'Zero fuel (ambient renewable)' : `${r(activeFuelPerHrKg, 2)} kg/hr${throttle !== 'full' ? ` (full ${r(fullFuelPerHrKg, 2)} kg/hr)` : ''} · ${r(fuelMassKg, 1)} kg (${r(fuelVolM3, 2)} m³) for ${r(endH, 1)} h${batteryWhKg > 0 ? ` @ ${r(batteryWhKg, 1)} Wh/kg` : ''} · ${Math.round(fuelCost).toLocaleString()} Cr` }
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
  aglPenalty: number;
  coverageNote: string;
}

export const SHIELD_TYPES: ShieldTypeDef[] = [
  { id: 'buckler', label: 'Buckler (Small Fist Shield · +1 Block/Parry)', defaultAreaM2: 0.12, defaultAv: 4, blockBonus: 1, sizeMod: 3, aglPenalty: 0, coverageNote: 'Weapon hand & forearm parrying' },
  { id: 'targe_round', label: 'Round Shield / Targe (Medium · +2 Block/Parry)', defaultAreaM2: 0.38, defaultAv: 5, blockBonus: 2, sizeMod: 6, aglPenalty: 0, coverageNote: 'Torso & off-hand arm' },
  { id: 'heater', label: 'Medieval Heater Shield (Knightly · +2 Block/Parry)', defaultAreaM2: 0.46, defaultAv: 6, blockBonus: 2, sizeMod: 7, aglPenalty: 0, coverageNote: 'Torso, abdomen & upper arm' },
  { id: 'kite', label: 'Norman Kite / Viking Shield (Large · +3 Block/Parry)', defaultAreaM2: 0.68, defaultAv: 6, blockBonus: 3, sizeMod: 9, aglPenalty: 0, coverageNote: 'Torso, abdomen & upper legs' },
  { id: 'tower_pavise', label: 'Tower / Pavise Shield (Full Cover · +4 Block/Parry)', defaultAreaM2: 1.05, defaultAv: 8, blockBonus: 4, sizeMod: 12, aglPenalty: -1, coverageNote: 'Full body front arc cover (can prop as mobile wall)' },
  { id: 'riot_ballistic', label: 'Riot / Ballistic Shield (Modern · +3 Block/Parry)', defaultAreaM2: 0.65, defaultAv: 14, blockBonus: 3, sizeMod: 9, aglPenalty: 0, coverageNote: 'Head (viewport), torso & upper legs' },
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
  // Common / Winter insulated clothing properties (CORPS p. 83)
  winterClothing?: boolean;
  thermalBonusC?: number; // optional manual thermal shift override (°C), 0 = auto from winterClothing/TL
  // Optional granular individual-limb inclusion map (default true for all limbs if omitted)
  coveredLimbs?: Partial<Record<ArmorLimbKey, boolean>>;
  // Shield-specific fields (when mode === 'shield')
  shieldType?: ShieldTypeKey;
  shieldBlockBonus?: number; // 1..4 CORPS Block/Parry bonus (0/undefined = auto from shieldType)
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
}

export const DEFAULT_ARMOR: ArmorInput = {
  tl: 11,
  mode: 'personal',
  material: 'kevlar',
  tlOffset: 0,
  construction: 'soft',
  protectionMode: 'av',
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
      panelAv: 4,
      slopeDeg: 10,
    },
  },
  {
    name: 'Oak Round Shield (TL4, +2 Block)',
    input: {
      ...DEFAULT_ARMOR,
      tl: 4,
      mode: 'shield',
      shieldType: 'targe_round',
      shieldBlockBonus: 2,
      shieldRimReinforced: true,
      shieldStrapMode: 'center_grip',
      material: 'hardwood',
      construction: 'rigid',
      panelAreaM2: 0.38,
      panelAv: 4,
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
      panelAv: 5,
      slopeDeg: 10,
    },
  },
  {
    name: 'Norman Kite Shield (TL5, +3 Block)',
    input: {
      ...DEFAULT_ARMOR,
      tl: 5,
      mode: 'shield',
      shieldType: 'kite',
      shieldBlockBonus: 3,
      shieldRimReinforced: true,
      shieldStrapMode: 'strapped',
      material: 'hardwood',
      construction: 'rigid',
      panelAreaM2: 0.68,
      panelAv: 5,
      slopeDeg: 10,
    },
  },
  {
    name: 'Tower / Pavise Shield (TL5, +4 Block)',
    input: {
      ...DEFAULT_ARMOR,
      tl: 5,
      mode: 'shield',
      shieldType: 'tower_pavise',
      shieldBlockBonus: 4,
      shieldRimReinforced: true,
      shieldStrapMode: 'pavise_prop',
      material: 'hardwood',
      construction: 'rigid',
      panelAreaM2: 1.05,
      panelAv: 6,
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
  const specialCostMult = specialType !== 'none' ? 2 : 1;
  const spMult = v.superPlastic ? 3 : 1;
  const stealthMult = Math.pow(2, Math.max(0, Math.min(4, Math.round(v.stealthLevel || 0))));
  const sealMassMult = v.sealed ? 1.1 : 1.0;
  const sealCostMult = v.sealed ? 2.0 : 1.0;

  const energyAvMult = v.hardened === 2 ? 2.0 : v.hardened === 1 ? 1.5 : 1.0;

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
    const slope = Math.max(0, Math.min(80, v.slopeDeg || 0));
    const slopeMult = 1 / Math.cos((slope * Math.PI) / 180);
    const effAv = Math.round(baseAv * slopeMult);
    const splitVals = isSplitMode
      ? { soak: Math.round((panelSoakRaw + rimBonusAv) * slopeMult), bt: Math.round(panelBtRaw * slopeMult) }
      : defaultSoakBtForAv(effAv, v.construction);
    const effEnergyAv = Math.round(effAv * energyAvMult);
    const specialAv = specialType !== 'none' ? effAv * 3 : 0;

    // Weight B.T.-only padding lighter than full ballistic soak plates
    const structuralAv = isSplitMode ? panelSoakRaw + panelBtRaw * 0.55 : Math.max(1, baseAv - rimBonusAv);
    const units10mm = Math.max(0.05, structuralAv / Math.max(1, av10mm));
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
    // Scale medieval wood/steel shield mass realistically with area & TL
    const massKg =
      units10mm * 50 * mat.massMult * consMassMult * areaM2 * sealMassMult * rimMassMult * (v.transparentVisor ? 2 : 1) +
      strapMassKg;
    const arealKgM2 = massKg / areaM2;
    const costCr =
      Math.max(0.5, units10mm) *
        500 *
        mat.costMult *
        consCostMult *
        outdatedDisc *
        areaM2 *
        hardenedMult *
        specialCostMult *
        spMult *
        stealthMult *
        sealCostMult *
        rimCostMult *
        (v.transparentVisor ? 2 : 1) +
      (isShield ? (v.shieldStrapMode === 'pavise_prop' ? 25 : 10) : 0);

    const shieldBlockBonus = isShield
      ? Math.max(1, Math.min(4, Math.round(Number(v.shieldBlockBonus) || shieldDef.blockBonus)))
      : 0;
    const corpsSize = isShield
      ? Math.max(2, Math.round(shieldDef.sizeMod * Math.sqrt(areaM2 / Math.max(0.05, shieldDef.defaultAreaM2))))
      : Math.max(1, Math.round(Math.sqrt(Math.max(0.25, massKg)) * 3));
    const shieldBashDv = isShield ? Math.max(1, Math.round(Math.sqrt(Math.max(0.5, massKg)) * 1.4)) : 0;
    const shieldInitMod = isShield ? (corpsSize >= 10 ? -2 : corpsSize >= 7 ? -1 : 0) : 0;

    for (const w of warnings) rows.push({ type: 'error', message: w });

    if (isShield) {
      const strapLabel =
        v.shieldStrapMode === 'pavise_prop'
          ? 'Pavise Prop Stake + Arm Straps (deployable mobile cover)'
          : v.shieldStrapMode === 'strapped'
            ? 'Forearm Enarmes & Guige Sling (secure, frees hand slightly)'
            : 'Center Boss Grip (fast active parry/block)';
      rows.push(
        { type: 'section', label: `Shield Combat Profile · ${shieldDef.label.split(' (')[0]} (CORPS)` },
        { type: 'data', label: 'Block / Parry Skill Bonus', value: `+${shieldBlockBonus} to Block / Parry skill (CORPS Size ${corpsSize}${shieldInitMod ? `, Init ${shieldInitMod}` : ''})`, accent: true },
        { type: 'data', label: 'Shield Protection (AV · Soak / B.T.)', value: `AV ${effAv} (${splitVals.soak} Soak / ${splitVals.bt} B.T.)${v.shieldRimReinforced ? ' · Steel Boss/Rim (+1 AV)' : ''}${slope > 0 ? ` @ ${slope}°` : ''}${v.hardened > 0 ? ` · vs Energy: AV ${effEnergyAv}` : ''}`, accent: true },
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
        { type: 'data', label: 'Effective Protection (AV · Soak / B.T.)', value: `AV ${effAv} (${splitVals.soak} Soak / ${splitVals.bt} B.T.)${slope > 0 ? ` @ ${slope}° slope (×${r(slopeMult, 2)})` : ''}${v.hardened > 0 ? ` · vs Energy: AV ${effEnergyAv}` : ''}${specialAv > 0 ? ` · ${specialType === 'ablative' ? 'Ablative vs Laser' : 'Special-Purpose'}: AV ${specialAv}` : ''}`, accent: true },
        { type: 'data', label: 'Plate Thickness (Actual / LOS)', value: `${r(thickMm, 2)} mm (${r(losThickMm, 2)} mm line-of-sight) · ${mat.label} (TL ${effTl})${v.transparentVisor ? ' · Transparent Armor (×2 mass/Cr)' : ''}`, accent: true },
        { type: 'data', label: 'Surface Area & Mass', value: `${r(areaM2, 2)} m² · ${r(massKg, 2)} kg (${r(massKg * 2.20462, 1)} lb) · ${r(arealKgM2, 1)} kg/m²`, accent: true },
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
  const heightM = Math.max(0.8, Math.min(3.5, v.wearerHeightM || 1.75));
  const bodyAreaM2 = 1.8 * Math.pow(heightM / 1.75, 2);
  const str = Math.max(1, Math.min(20, Math.round(v.wearerStr || 4)));

  let coveredAreaM2 = 0;
  let coveredFrac = 0;
  let enabledLimbFrac = 0;
  let armorMassKg = 0;
  let armorCostCr = 0;
  let maxThickMm = 0;
  let maxAv = 0;
  let maxSoak = 0;
  let maxBt = 0;

  const zoneDetails: { label: string; limb: ArmorLimbKey; av: number; soak: number; bt: number; energyAv: number; thickMm: number; massKg: number; areaM2: number }[] = [];
  const limbProtection: Record<ArmorLimbKey, { av: number; soak: number; bt: number; enabled: boolean }> = {} as Record<ArmorLimbKey, { av: number; soak: number; bt: number; enabled: boolean }>;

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

    const area = bodyAreaM2 * lm.frac;
    const structuralAv = isSplitMode ? soak + bt * 0.55 : av;
    const units10mm = structuralAv / Math.max(1, av10mm);
    const thickMm = units10mm * 10 * mat.thickMult;
    const visorMult = lm.key === 'head' && v.transparentVisor ? 1.25 : 1.0;
    const mass = units10mm * 50 * mat.massMult * consMassMult * area * visorMult;
    const costUnits = Math.max(0.15, units10mm);
    const cost = costUnits * 500 * mat.costMult * consCostMult * outdatedDisc * area * hardenedMult * specialCostMult * spMult * stealthMult * visorMult;

    coveredAreaM2 += area;
    coveredFrac += lm.frac;
    armorMassKg += mass;
    armorCostCr += cost;
    if (thickMm > maxThickMm) maxThickMm = thickMm;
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
  const autoThermalShiftC = isWinter
    ? Math.round(((4 * Math.max(1, tl)) / 2) * clothingCoverageFrac)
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
    v.construction === 'soft' ? 'Soft weave: ½ AV vs blunt impact & stabbing/puncture (CORPS p. 65)' :
    v.construction === 'archaic_soft' ? 'Padded/Leather: ½ AV vs piercing & gunfire' :
    v.construction === 'scale_lamellar' ? 'Scale / Lamellar / Brigandine: Full AV vs slash/blunt; −1 AV vs narrow thrust' :
    v.construction === 'chain' ? 'Chainmail: ½ AV vs blunt & gunfire' :
    'Rigid plate: Full AV vs ballistic, cutting, piercing & blunt';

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

  const thermalNote =
    isWinter
      ? `Winter Insulated (+${thermalShiftC}°C cold shift @ ${Math.round(clothingCoverageFrac * 100)}% limbs, TL ${tl})`
      : isClothing
        ? `Civilian Clothing (+${thermalShiftC}°C ambient warmth @ ${Math.round(clothingCoverageFrac * 100)}% limbs)`
        : thermalShiftC !== 0
          ? `Custom Thermal Shift (${thermalShiftC > 0 ? '+' : ''}${thermalShiftC}°C)`
          : `Standard armor heat retention (${Math.round(effectiveCoverageFrac * 100)}% body coverage)`;

  rows.push(
    { type: 'section', label: 'Personal Armor & Clothing Combat Profile (CORPS pp. 64–66, 70, 83)' },
    { type: 'data', label: isSplitMode ? 'Covered Limbs (Soak/B.T.)' : 'Covered Limbs (AV)', value: `${locStr}${v.hardened > 0 ? ` (×${energyAvMult} vs energy)` : ''}${specialType !== 'none' ? ` · ${specialType === 'ablative' ? 'Ablative ×3 vs laser' : 'Special-Purpose ×3'}` : ''}`, accent: true },
    { type: 'data', label: 'Peak Torso / Max Protection', value: `Torso ${torsoZone.soak} Soak / ${torsoZone.bt} B.T. (AV ${torsoZone.av}) · Peak ${maxSoak}S / ${maxBt}BT`, accent: true },
    { type: 'data', label: 'Thermal Insulation & Climate', value: `${thermalNote}${climLvl > 0 ? ` · Active Climate ±${climLvl * 20}°C` : ''}`, accent: isWinter || climLvl > 0 },
    { type: 'data', label: 'Worn Mass & Coverage', value: `${r(totalMassKg, 2)} kg (${r(totalMassKg * 2.20462, 1)} lb) · ${Math.round(effectiveCoverageFrac * 100)}% body (${r(effCoveredArea, 2)} m²)`, accent: true },
    { type: 'data', label: 'Encumbrance & Mobility', value: v.powered ? `Powered (+${strBonus} STR → Eff. STR ${str + strBonus}, 0 encumbrance penalty)` : `${aglPenalty === 0 ? 'Unencumbered (0 penalty)' : `${aglPenalty} AGL/Movement penalty`} (STR ${str} wearer)`, accent: true },
    { type: 'data', label: 'Damage Type Interaction', value: weaknessNote },
    { type: 'data', label: 'Explosion Blast Soak & Donning Time', value: `${blastSoak} · Don/Doff ~${donLabel}` },
    { type: 'data', label: 'Concealability', value: concealLabel },
    { type: 'section', label: 'Physical Plate, Textiles & Cost (VDS pp. 48–54)' },
    { type: 'data', label: 'Armor Material & Max Thickness', value: `${mat.label} (TL ${effTl}) · up to ${r(maxThickMm, 2)} mm thick · avg ${r(arealKgM2, 1)} kg/m²${v.transparentVisor ? ' · Transparent Visor' : ''}` },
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

