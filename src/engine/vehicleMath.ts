import { type OutputRow, r, signed } from './weaponMath.ts';
import { buildCraftingBugRows } from './craftingSummary.ts';

export type VdsShapeKey =
  | 'sphere'
  | 'cube'
  | 'slab'
  | 'box1'
  | 'box2'
  | 'cyl1'
  | 'cyl2'
  | 'hcyl1'
  | 'hcyl2'
  | 'prism1'
  | 'prism2'
  | 'disk'
  | 'wedge';

export interface VdsShape {
  key: VdsShapeKey;
  name: string;
  w: number;
  d: number;
  areaK: number;
  volK: number;
  /** Facing area fractions (each side S is one side; F+R+2S+T+B = 1.00) */
  F: number;
  R: number;
  S: number;
  T: number;
  B: number;
}

/**
 * Official CORPS VDS 1.0 Hull Configurations (pp. 36, 138-148 + Errata)
 */
export const VDS_SHAPES: Record<VdsShapeKey, VdsShape> = {
  sphere: { key: 'sphere', name: 'Sphere (1 : 1 : 1)', w: 1.0, d: 1.0, areaK: 3.1, volK: 0.52, F: 0.17, R: 0.17, S: 0.16, T: 0.17, B: 0.17 },
  cube:   { key: 'cube',   name: 'Cube (1 : 1 : 1)',   w: 1.0, d: 1.0, areaK: 6.0, volK: 1.0,  F: 0.17, R: 0.17, S: 0.16, T: 0.17, B: 0.17 },
  slab:   { key: 'slab',   name: 'Slab (1 : .50 : .25)', w: 0.5, d: 0.25, areaK: 1.75, volK: 0.13, F: 0.07, R: 0.07, S: 0.15, T: 0.28, B: 0.28 },
  box1:   { key: 'box1',   name: 'Box I (1 : .50 : .40)', w: 0.5, d: 0.4, areaK: 2.2, volK: 0.2, F: 0.09, R: 0.09, S: 0.19, T: 0.22, B: 0.22 },
  box2:   { key: 'box2',   name: 'Box II (1 : .20 : .15)', w: 0.2, d: 0.15, areaK: 0.76, volK: 0.03, F: 0.04, R: 0.04, S: 0.2, T: 0.26, B: 0.26 },
  cyl1:   { key: 'cyl1',   name: 'Cylinder I (1 : .20 : .20)', w: 0.2, d: 0.2, areaK: 0.69, volK: 0.03, F: 0.05, R: 0.05, S: 0.23, T: 0.22, B: 0.22 },
  cyl2:   { key: 'cyl2',   name: 'Cylinder II (1 : .10 : .10)', w: 0.1, d: 0.1, areaK: 0.33, volK: 0.008, F: 0.03, R: 0.03, S: 0.24, T: 0.23, B: 0.23 },
  hcyl1:  { key: 'hcyl1',  name: 'Half-Cyl I (1 : .20 : .10)', w: 0.2, d: 0.1, areaK: 0.55, volK: 0.016, F: 0.02, R: 0.02, S: 0.2, T: 0.36, B: 0.2 },
  hcyl2:  { key: 'hcyl2',  name: 'Half-Cyl II (1 : .10 : .05)', w: 0.1, d: 0.05, areaK: 0.27, volK: 0.004, F: 0.01, R: 0.01, S: 0.2, T: 0.38, B: 0.2 },
  prism1: { key: 'prism1', name: 'Prism I (1 : .30 : .15)', w: 0.3, d: 0.15, areaK: 0.6, volK: 0.045, F: 0.08, R: 0.08, S: 0.11, T: 0.5, B: 0.12 },
  prism2: { key: 'prism2', name: 'Prism II (1 : .10 : .05)', w: 0.1, d: 0.05, areaK: 0.25, volK: 0.005, F: 0.02, R: 0.02, S: 0.18, T: 0.4, B: 0.2 },
  disk:   { key: 'disk',   name: 'Disk (1 : 1 : .25)', w: 1.0, d: 0.25, areaK: 2.4, volK: 0.2, F: 0.09, R: 0.09, S: 0.08, T: 0.33, B: 0.33 },
  wedge:  { key: 'wedge',  name: 'Wedge (1 : .60 : .30)', w: 0.6, d: 0.3, areaK: 0.75, volK: 0.03, F: 0.18, R: 0.12, S: 0.17, T: 0.18, B: 0.18 },
};

/** Official VDS p. 149 AV per 10mm of Composite material by TL (1–19) */
export const VDS_ARMOR_AV_10MM = [0, 1, 2, 3, 5, 7, 10, 13, 17, 21, 26, 31, 37, 43, 50, 57, 65, 73, 82, 91];
export const VDS_STRUCT_AV_10MM = [0, 1, 1, 2, 3, 4, 5, 7, 9, 11, 13, 16, 19, 22, 25, 29, 33, 37, 41, 46];

export function vdsArmorAv10mm(tl: number): number {
  const t = Math.max(1, Math.round(tl));
  if (t < VDS_ARMOR_AV_10MM.length) return VDS_ARMOR_AV_10MM[t];
  return Math.round(0.25 * t * t + 1);
}

export function vdsStructAv10mm(tl: number): number {
  const t = Math.max(1, Math.round(tl));
  if (t < VDS_STRUCT_AV_10MM.length) return VDS_STRUCT_AV_10MM[t];
  return Math.ceil(vdsArmorAv10mm(t) / 2);
}

export type MaterialClassKey = 'organic' | 'light' | 'composite' | 'heavy' | 'ex_heavy' | 'transparent';

export interface MaterialClassDef {
  id: MaterialClassKey;
  label: string;
  thickMult: number;
  massMult: number;
  costMult: number;
  costPerM3: number;
}

/** Official VDS pp. 48–50 Material Classes (10mm Composite baseline = 50 kg/m², 0.01 m³/m², 500 Cr/m²) */
export const MATERIAL_CLASSES: MaterialClassDef[] = [
  { id: 'organic',     label: 'Organic / Wood (×5 thk, ×0.7 mass, ×0.5 Cr)',    thickMult: 5.0, massMult: 0.7, costMult: 0.5, costPerM3: 5000 },
  { id: 'light',       label: 'Light / Aluminum (×1.5 thk, ×0.7 mass, ×2 Cr)',  thickMult: 1.5, massMult: 0.7, costMult: 2.0, costPerM3: 66670 },
  { id: 'composite',   label: 'Composite / Steel-Eq (×1.0 std)',                thickMult: 1.0, massMult: 1.0, costMult: 1.0, costPerM3: 50000 },
  { id: 'heavy',       label: 'Heavy / Alloy (×0.8 thk, ×1.2 mass, ×2 Cr)',     thickMult: 0.8, massMult: 1.2, costMult: 2.0, costPerM3: 125000 },
  { id: 'ex_heavy',    label: 'Ext. Heavy / DU (×0.7 thk, ×1.3 mass, ×2.5 Cr)', thickMult: 0.7, massMult: 1.3, costMult: 2.5, costPerM3: 178570 },
  { id: 'transparent', label: 'Transparent (×3.0 thk, ×1.4 mass, ×4 Cr)',       thickMult: 3.0, massMult: 1.4, costMult: 4.0, costPerM3: 66670 },
];

export type PlantTierKey =
  | 'biologic'
  | 'durable'
  | 'normal'
  | 'enhanced'
  | 'exotic'
  | 'dangerous'
  | 'ext_dangerous'
  | 'suicidal';

export interface PlantTierDef {
  id: PlantTierKey;
  label: string;
  mult: number;
  costPerKg: number;
  baseMaintHr: number;
  fuelPerKgHr: number;
  crewMod: number;
  fixedTl1?: boolean;
}

/** Official VDS pp. 13–18, 130 Power Plant Tiers */
export const PLANT_TIERS: PlantTierDef[] = [
  { id: 'biologic',      label: 'Biologic (9 w/kg @ TL1)',                mult: 9,  costPerKg: 2,   baseMaintHr: 1000, fuelPerKgHr: 0.002, crewMod: -5, fixedTl1: true },
  { id: 'durable',       label: 'Durable — Diesel / Steam (2×TL² w/kg)',  mult: 2,  costPerKg: 6,   baseMaintHr: 4000, fuelPerKgHr: 0.030, crewMod: -1 },
  { id: 'normal',        label: 'Normal — Gasoline IC (4×TL² w/kg)',      mult: 4,  costPerKg: 10,  baseMaintHr: 1000, fuelPerKgHr: 0.100, crewMod: 0 },
  { id: 'enhanced',      label: 'Enhanced — Turbine / Elec (6×TL² w/kg)', mult: 6,  costPerKg: 20,  baseMaintHr: 250,  fuelPerKgHr: 0.200, crewMod: 0 },
  { id: 'exotic',        label: 'Exotic — Jet / Race (9×TL² w/kg)',       mult: 9,  costPerKg: 40,  baseMaintHr: 60,   fuelPerKgHr: 0.400, crewMod: 1 },
  { id: 'dangerous',     label: 'Dangerous — Rocket (12×TL² w/kg)',       mult: 12, costPerKg: 80,  baseMaintHr: 15,   fuelPerKgHr: 0.650, crewMod: 1 },
  { id: 'ext_dangerous', label: 'Ext. Dangerous — High-Stress (16×TL² w/kg)', mult: 16, costPerKg: 160, baseMaintHr: 4,    fuelPerKgHr: 1.000, crewMod: 2 },
  { id: 'suicidal',      label: 'Suicidal — Extreme / Exp. (20×TL² w/kg)',     mult: 20, costPerKg: 320, baseMaintHr: 1,    fuelPerKgHr: 1.500, crewMod: 2 },
];

export type FuelTypeKey =
  | 'vcrude'
  | 'crude'
  | 'normal'
  | 'enhanced'
  | 'exotic'
  | 'dangerous'
  | 'ext_dangerous'
  | 'suicidal';

export interface FuelTypeDef {
  id: FuelTypeKey;
  label: string;
  consMult: number;
  costPerTon: number;
  maintMult: number;
  densityKgM3: number;
}

/** Official VDS pp. 19–22, 130 Fuel Types */
export const FUEL_TYPES: FuelTypeDef[] = [
  { id: 'vcrude',        label: 'Very Crude — Wood (×2.0 cons)',       consMult: 2.0,  costPerTon: 500,   maintMult: 4.0,  densityKgM3: 500 },
  { id: 'crude',         label: 'Crude — Coal / Alcohol (×1.4 cons)',  consMult: 1.4,  costPerTon: 700,   maintMult: 2.0,  densityKgM3: 850 },
  { id: 'normal',        label: 'Normal — Gas / Diesel (×1.0 cons)',   consMult: 1.0,  costPerTon: 1000,  maintMult: 1.0,  densityKgM3: 800 },
  { id: 'enhanced',      label: 'Enhanced — Jet Fuel (×0.5 cons)',     consMult: 0.5,  costPerTon: 2000,  maintMult: 0.5,  densityKgM3: 750 },
  { id: 'exotic',        label: 'Exotic — Deuterium (×0.25 cons)',     consMult: 0.25, costPerTon: 4000,  maintMult: 0.25, densityKgM3: 1000 },
  { id: 'dangerous',     label: 'Dangerous — LOX/LH2 (×0.10 cons)',    consMult: 0.10, costPerTon: 9000,  maintMult: 0.10, densityKgM3: 525 },
  { id: 'ext_dangerous', label: 'Ext. Dangerous (×0.06 cons)',         consMult: 0.06, costPerTon: 16000, maintMult: 0.06, densityKgM3: 1000 },
  { id: 'suicidal',      label: 'Suicidal — Antimatter (×0.04 cons)',  consMult: 0.04, costPerTon: 25000, maintMult: 0.04, densityKgM3: 1000 },
];

export type SpecialPlantKey =
  | 'none'
  | 'fission'
  | 'fusion'
  | 'antimatter'
  | 'battery'
  | 'sails'
  | 'solar'
  | 'bio_bred'
  | 'undead'
  | 'magic'
  | 'windmill'
  | 'solar_sail';

export const SPECIAL_PLANT_OPTS: { id: SpecialPlantKey; label: string; consMult: number; costMult: number; maintMult: number; minTl: number }[] = [
  { id: 'none',       label: 'Standard Chemical / Mechanical',                 consMult: 1.0,    costMult: 1,    maintMult: 1,   minTl: 1 },
  { id: 'fission',    label: 'Fission Reactor (TL9+, ×0.005 fuel)',            consMult: 0.005,  costMult: 1000, maintMult: 100, minTl: 9 },
  { id: 'fusion',     label: 'Fusion Reactor (TL12+, ×0.002 fuel)',            consMult: 0.002,  costMult: 10,   maintMult: 100, minTl: 12 },
  { id: 'antimatter', label: 'Antimatter Plant (TL14+, ×0.0005 fuel)',         consMult: 0.0005, costMult: 1000, maintMult: 100, minTl: 14 },
  { id: 'battery',    label: 'Battery / Energy Cell (0.004×TL⁴ Wh/kg)',        consMult: 1.0,    costMult: 0.4,  maintMult: 1,   minTl: 8 },
  { id: 'sails',      label: 'Wind Sails (2 kg/m², max wind 2×TL m/s)',        consMult: 0,      costMult: 0,    maintMult: 1,   minTl: 1 },
  { id: 'windmill',   label: 'Windmill Rotor (VDS p. 22, works into wind)',    consMult: 0,      costMult: 0,    maintMult: 1,   minTl: 3 },
  { id: 'solar',      label: 'Solar Array (TL9+, 2×TL² W/m², 10 kg/m²)',       consMult: 0,      costMult: 0,    maintMult: 1,   minTl: 9 },
  { id: 'solar_sail', label: 'Solar Sail (TL10+, 10 W/km², vacuum)',           consMult: 0,      costMult: 0,    maintMult: 1,   minTl: 10 },
  { id: 'bio_bred',   label: 'Selectively Bred Biologic (13 W/kg, ×2 Cr)',     consMult: 1.0,    costMult: 1,    maintMult: 1,   minTl: 1 },
  { id: 'undead',     label: 'Undead Biologic (×0.01 fuel, ×1000 Cr, ×10 dur)',consMult: 0.01,   costMult: 1000, maintMult: 10,  minTl: 1 },
  { id: 'magic',      label: 'Magical Power Plant (×10 Cr, POW²×1kW)',         consMult: 0,      costMult: 1,    maintMult: 10,  minTl: 1 },
];

export type ThrottleKey = 'full' | 'cruise' | 'trolling' | 'maint';

export const THROTTLE_OPTS: { id: ThrottleKey; label: string; powerFrac: number; fuelMult: number }[] = [
  { id: 'full',     label: 'Full (100% power, ×1.0 fuel)',     powerFrac: 1.0, fuelMult: 1.0 },
  { id: 'cruise',   label: 'Cruise (80% power, ×0.70 fuel)',   powerFrac: 0.8, fuelMult: 0.7 },
  { id: 'trolling', label: 'Trolling (40% power, ×0.30 fuel)', powerFrac: 0.4, fuelMult: 0.3 },
  { id: 'maint',    label: 'Maint. (10% power, ×0.05 fuel)',   powerFrac: 0.1, fuelMult: 0.05 },
];

export type DriveTypeKey =
  | 'wheels'
  | 'tracks'
  | 'legs_sm'
  | 'legs_avg'
  | 'legs_lg'
  | 'water_prop'
  | 'hover'
  | 'thin_wingless'
  | 'air_prop'
  | 'jet'
  | 'heli'
  | 'ornithopter'
  | 'earthborer'
  | 'reaction'
  | 'antigrav';

export type MediumKey = 'air' | 'thin' | 'dense' | 'liquid' | 'interface' | 'vacuum';

export interface DriveTypeDef {
  id: DriveTypeKey;
  label: string;
  cat: 'land' | 'marine' | 'air' | 'space';
  defRating: number;
  topSpdMult: number;
  kgPerKwAtTl: number; // mass = (outputKw * kgPerKwAtTl) / TL
  costPerKg: number;
  accelTransfer: number;
  decelContact: number;
  decelFric: number;
  defaultMedium: MediumKey;
  minTl: number;
}

/** Official VDS pp. 6–12, 29–35, 128–129 Power Train / Drivetrain Types */
export const DRIVE_TYPES: DriveTypeDef[] = [
  { id: 'wheels',        label: 'Direct — Wheeled (×0.8 spd, 50/TL kg/kW)',                    cat: 'land',   defRating: 1, topSpdMult: 0.8, kgPerKwAtTl: 50,  costPerKg: 5,  accelTransfer: 1.0, decelContact: 1.0, decelFric: 1.0, defaultMedium: 'air',       minTl: 1 },
  { id: 'tracks',        label: 'Direct — Tracked (×0.6 spd, 100/TL kg/kW)',                   cat: 'land',   defRating: 4, topSpdMult: 0.6, kgPerKwAtTl: 100, costPerKg: 5,  accelTransfer: 1.0, decelContact: 2.0, decelFric: 1.0, defaultMedium: 'air',       minTl: 8 },
  { id: 'legs_sm',       label: 'Direct — Walker, Small Legs (×0.5 spd, 80/TL)',               cat: 'land',   defRating: 3, topSpdMult: 0.5, kgPerKwAtTl: 80,  costPerKg: 5,  accelTransfer: 1.0, decelContact: 1.5, decelFric: 1.0, defaultMedium: 'air',       minTl: 10 },
  { id: 'legs_avg',      label: 'Direct — Walker, Avg Legs (×0.4 spd, 100/TL)',                cat: 'land',   defRating: 4, topSpdMult: 0.4, kgPerKwAtTl: 100, costPerKg: 5,  accelTransfer: 1.0, decelContact: 1.5, decelFric: 1.0, defaultMedium: 'air',       minTl: 10 },
  { id: 'legs_lg',       label: 'Direct — Walker, Heavy Legs (×0.3 spd, 120/TL)',              cat: 'land',   defRating: 5, topSpdMult: 0.3, kgPerKwAtTl: 120, costPerKg: 5,  accelTransfer: 1.0, decelContact: 1.5, decelFric: 1.0, defaultMedium: 'air',       minTl: 10 },
  { id: 'water_prop',    label: 'Indirect to Dense — Marine Screw / Water-Jet (×0.5, 10/TL)',  cat: 'marine', defRating: 0, topSpdMult: 0.5, kgPerKwAtTl: 10,  costPerKg: 5,  accelTransfer: 0.1, decelContact: 0.3, decelFric: 2.0, defaultMedium: 'interface', minTl: 6 },
  { id: 'hover',         label: 'Indirect to Thin — Hovercraft / Skirt (×1.0, 30/TL)',         cat: 'land',   defRating: 0, topSpdMult: 1.0, kgPerKwAtTl: 30,  costPerKg: 5,  accelTransfer: 0.7, decelContact: 1.0, decelFric: 0.5, defaultMedium: 'air',       minTl: 10 },
  { id: 'thin_wingless', label: 'Indirect to Thin — Wingless Air-Prop / Fan / Jet (×2.0)',     cat: 'air',    defRating: 0, topSpdMult: 2.0, kgPerKwAtTl: 30,  costPerKg: 5,  accelTransfer: 0.5, decelContact: 1.0, decelFric: 0.2, defaultMedium: 'air',       minTl: 8 },
  { id: 'air_prop',      label: 'Indirect to Thin — Propeller Aircraft, Winged (×2.0)',        cat: 'air',    defRating: 0, topSpdMult: 2.0, kgPerKwAtTl: 30,  costPerKg: 5,  accelTransfer: 0.5, decelContact: 1.0, decelFric: 0.2, defaultMedium: 'air',       minTl: 8 },
  { id: 'jet',           label: 'Indirect to Thin — Jet / Turbofan Aircraft, Winged (×2.0)',   cat: 'air',    defRating: 0, topSpdMult: 2.0, kgPerKwAtTl: 30,  costPerKg: 5,  accelTransfer: 0.5, decelContact: 1.0, decelFric: 0.2, defaultMedium: 'air',       minTl: 9 },
  { id: 'heli',          label: 'Indirect to Thin — Helicopter / Rotorcraft (×2.0)',           cat: 'air',    defRating: 0, topSpdMult: 2.0,  kgPerKwAtTl: 30,  costPerKg: 5,  accelTransfer: 0.5, decelContact: 1.0, decelFric: 0.2, defaultMedium: 'air',       minTl: 9 },
  { id: 'ornithopter',   label: 'Indirect to Thin — Ornithopter / Flapping Wing (×1.25, 55/TL)', cat: 'air',  defRating: 0, topSpdMult: 1.25, kgPerKwAtTl: 55,  costPerKg: 5,  accelTransfer: 0.7, decelContact: 1.0, decelFric: 0.4, defaultMedium: 'air',       minTl: 10 },
  { id: 'earthborer',    label: 'Direct — Earthborer / Tunneler (1 MW / 0.1 m/s / m²)',        cat: 'land',   defRating: 4, topSpdMult: 0.3,  kgPerKwAtTl: 100, costPerKg: 10, accelTransfer: 0.5, decelContact: 2.0, decelFric: 1.5, defaultMedium: 'air',       minTl: 10 },
  { id: 'reaction',      label: 'Indirect to Thin — Reaction / Rocket Drive (Space / Atmo)',   cat: 'space',  defRating: 0, topSpdMult: 2.0,  kgPerKwAtTl: 30,  costPerKg: 5,  accelTransfer: 1.0, decelContact: 1.0, decelFric: 0.0, defaultMedium: 'vacuum',    minTl: 9 },
  { id: 'antigrav',      label: 'Indirect to Thin — Antigrav / Contra-Grav (TL13+, ×1.0)',     cat: 'air',    defRating: 0, topSpdMult: 1.0,  kgPerKwAtTl: 30,  costPerKg: 10, accelTransfer: 1.0, decelContact: 1.0, decelFric: 0.2, defaultMedium: 'air',       minTl: 13 },
];

/** Official VDS p. 31 Antigrav Altitude Thrust Multiplier Table */
export const ANTIGRAV_ALT_OPTS: { id: number; label: string; mult: number }[] = [
  { id: 0, label: 'Auto (4× atmo / 1× space)', mult: 0 },
  { id: 1, label: '1 m / Ground Effect (×5.0)', mult: 5.0 },
  { id: 2, label: '10 m / Low Nap-of-Earth (×4.0)', mult: 4.0 },
  { id: 3, label: '100 m (×3.5)', mult: 3.5 },
  { id: 4, label: '1 km (×3.0)', mult: 3.0 },
  { id: 5, label: '10 km (×2.5)', mult: 2.5 },
  { id: 6, label: '100 km / Low Orbit (×2.0)', mult: 2.0 },
  { id: 7, label: '1,000 km (×1.5)', mult: 1.5 },
  { id: 8, label: '10,000 km (×1.0)', mult: 1.0 },
  { id: 9, label: '100,000 km (×0.75)', mult: 0.75 },
  { id: 10, label: '1,000,000+ km Deep Space (×0.5)', mult: 0.5 },
];

export const MEDIUM_OPTS: { id: MediumKey; label: string; radMult: number; wingAtmoMult: number; dragDiv: [number, number, number, number, number] }[] = [
  { id: 'air',       label: 'Normal Air (1 atm)',        radMult: 0.5, wingAtmoMult: 1.0, dragDiv: [6, 8, 11, 16, 23] },
  { id: 'thin',      label: 'Thin Air / High Altitude',  radMult: 0.8, wingAtmoMult: 2.0, dragDiv: [11, 16, 23, 32, 45] },
  { id: 'dense',     label: 'Dense Air / High Pressure', radMult: 0.3, wingAtmoMult: 0.5, dragDiv: [3, 4, 6, 8, 11] },
  { id: 'interface', label: 'Water Surface (Boat)',      radMult: 0.2, wingAtmoMult: 0.1, dragDiv: [1.2, 1.4, 2, 3, 4] },
  { id: 'liquid',    label: 'Submerged Liquid (Sub)',    radMult: 0.2, wingAtmoMult: 0.1, dragDiv: [1.4, 2, 3, 4, 6] },
  { id: 'vacuum',    label: 'Vacuum / Space',            radMult: 5.0, wingAtmoMult: 0.0, dragDiv: [999999, 999999, 999999, 999999, 999999] },
];

export const STREAMLINE_OPTS = [
  { id: 0, label: 'None (×1.0 armor cost)',          armorCostMult: 1.0 },
  { id: 1, label: 'Minimal (×1.0 armor cost)',       armorCostMult: 1.0 },
  { id: 2, label: 'Basic (×1.2 armor cost)',         armorCostMult: 1.2 },
  { id: 3, label: 'Partial Optimal (×1.5 cost)',     armorCostMult: 1.5 },
  { id: 4, label: 'Optimal (×2.0 armor cost)',       armorCostMult: 2.0 },
];

export const SUSP_SHIFT_OPTS = [
  { id: -2, label: '−2 Rating (×0.25 PT mass)', massMult: 0.25 },
  { id: -1, label: '−1 Rating (×0.50 PT mass)', massMult: 0.5 },
  { id: 0,  label: 'Standard Rating (×1.0)',    massMult: 1.0 },
  { id: 1,  label: '+1 Rating (×1.50 PT mass)', massMult: 1.5 },
  { id: 2,  label: '+2 Rating (×2.00 PT mass)', massMult: 2.0 },
  { id: 3,  label: '+3 Rating (×2.50 PT mass)', massMult: 2.5 },
];

export type ControlQualKey = 'none' | 'crude' | 'basic' | 'adv' | 'best';

export const CONTROL_QUAL_OPTS: { id: ControlQualKey; label: string; turnMult: number; costMult: number }[] = [
  { id: 'none',  label: 'None / Rail (×0.6 Turn, ×0.5 PT Cr)',  turnMult: 0.6, costMult: 0.5 },
  { id: 'crude', label: 'Crude (×0.8 Turn, ×0.7 PT Cr)',        turnMult: 0.8, costMult: 0.7 },
  { id: 'basic', label: 'Basic (×1.0 Turn, ×1.0 PT Cr)',        turnMult: 1.0, costMult: 1.0 },
  { id: 'adv',   label: 'Advanced (×1.1 Turn, ×2.0 PT Cr)',     turnMult: 1.1, costMult: 2.0 },
  { id: 'best',  label: 'Best / FBW (×1.2 Turn, ×5.0 PT Cr)',   turnMult: 1.2, costMult: 5.0 },
];

export const SLOPE_OPTS = [
  { id: 0,  label: '0° Vertical (×1.00 eff AV)', mult: 1.0,  extraPerH: 0.0 },
  { id: 20, label: '20° Slope (×1.06 eff AV)',   mult: 1.06, extraPerH: 0.2 },
  { id: 30, label: '30° Slope (×1.15 eff AV)',   mult: 1.15, extraPerH: 0.3 },
  { id: 40, label: '40° Slope (×1.30 eff AV)',   mult: 1.30, extraPerH: 0.4 },
  { id: 50, label: '50° Slope (×1.56 eff AV)',   mult: 1.56, extraPerH: 0.6 },
  { id: 60, label: '60° Slope (×2.00 eff AV)',   mult: 2.00, extraPerH: 0.9 },
  { id: 70, label: '70° Slope (×2.92 eff AV)',   mult: 2.92, extraPerH: 1.4 },
  { id: 80, label: '80° Slope (×5.76 eff AV)',   mult: 5.76, extraPerH: 2.8 },
];

export const TURRET_OPTS = [
  { id: 0, label: 'None',                          areaFrac: 0,    volFrac: 0 },
  { id: 1, label: 'Small Turret (12% hull)',       areaFrac: 0.12, volFrac: 0.08 },
  { id: 2, label: 'Medium Turret (22% hull)',      areaFrac: 0.22, volFrac: 0.16 },
  { id: 3, label: 'Large MBT Turret (32% hull)',   areaFrac: 0.32, volFrac: 0.24 },
  { id: 4, label: 'Superstructure / Bridge (38%)', areaFrac: 0.38, volFrac: 0.32 },
];

export type SealKey = 'none' | 'watertight' | 'pressurized' | 'sub';

export const SEAL_OPTS: { id: SealKey; label: string }[] = [
  { id: 'none',        label: 'Unsealed / Open' },
  { id: 'watertight',  label: 'Watertight (+5% struct mass, +10% cost)' },
  { id: 'pressurized', label: 'Pressurized / Vacuum (+10% mass, ×2 cost)' },
  { id: 'sub',         label: 'Submersible Pressure Hull (depth doublings)' },
];

export type SeatingGradeKey = 'none' | 'sub' | 'basic' | 'luxury';
export type SeatLayoutKey = 'external' | 'cocoon' | 'bench' | 'standard' | 'spacious';

export const SEATING_GRADE_OPTS: { id: SeatingGradeKey; label: string; kg: number; cost: number }[] = [
  { id: 'none',   label: 'None / Standing (0 kg, 0 Cr)',    kg: 0,  cost: 0 },
  { id: 'sub',    label: 'Substandard / Saddle (10 kg, 50 Cr)', kg: 10, cost: 50 },
  { id: 'basic',  label: 'Basic (20 kg, 200 Cr)',           kg: 20, cost: 200 },
  { id: 'luxury', label: 'Luxury / Armored (40 kg, 800 Cr)', kg: 40, cost: 800 },
];

export const SEAT_LAYOUT_OPTS: { id: SeatLayoutKey; label: string; m3: number }[] = [
  { id: 'external', label: 'External / Saddle — Motorcycle (0 m³ internal)', m3: 0 },
  { id: 'cocoon',   label: 'Cocoon / Fighter (0.5 m³/person)', m3: 0.5 },
  { id: 'bench',    label: 'Bench / Troop (0.75 m³/person)',   m3: 0.75 },
  { id: 'standard', label: 'Standard (1.0 m³/person)',         m3: 1.0 },
  { id: 'spacious', label: 'Spacious / Luxury (1.5 m³/person)', m3: 1.5 },
];

export type TowHitchKey = 'none' | 'standard' | 'rigid' | 'winch' | 'trailer_tongue';

/** Official CORPS VDS p. 66 Towing Hitch & Coupling Hardware */
export const TOW_HITCH_OPTS: {
  id: TowHitchKey;
  label: string;
  shortLabel: string;
  massMult: number;
  costPerKg: number;
  volPerKg: number;
  turnPen: number;
}[] = [
  { id: 'none',           label: 'None (no hitch installed)',                            shortLabel: 'None',                  massMult: 0,   costPerKg: 0,  volPerKg: 0,      turnPen: 2 },
  { id: 'standard',       label: 'Standard Tow Hitch / Pintle / Clamp (VDS p. 66)',      shortLabel: 'Standard Tow Hitch',    massMult: 1.0, costPerKg: 10, volPerKg: 0,      turnPen: 2 },
  { id: 'rigid',          label: 'Heavy Rigid / Fifth-Wheel / Space Docking (×1.5 kg)',  shortLabel: 'Heavy Rigid Coupling',  massMult: 1.5, costPerKg: 15, volPerKg: 0,      turnPen: 1 },
  { id: 'winch',          label: 'Powered Tow Winch & Cable Reel (×2.0 kg, 20 Cr/kg)',   shortLabel: 'Powered Tow Winch',     massMult: 2.0, costPerKg: 20, volPerKg: 0.0005, turnPen: 2 },
  { id: 'trailer_tongue', label: 'Trailer Tongue / Receiver Only (×0.5 kg, towed craft)', shortLabel: 'Trailer Tongue',        massMult: 0.5, costPerKg: 10, volPerKg: 0,      turnPen: 0 },
];

export interface CustomRoom {
  id: string;
  name: string;
  qty: number;
  m3: number;
  kg: number;
  cr: number;
  kw?: number;
  zone?: 'fwd' | 'mid' | 'aft' | 'top';
}

export interface RoomLayoutEntry {
  deck: 'upper' | 'main' | 'lower';
  order: number;
  split?: boolean;
}

export interface VehicleVisualConfig {
  enginePos: 'rear' | 'front' | 'bottom' | 'top' | 'wings';
  windowZone: 'front' | 'canopy' | 'sides' | 'all';
  loadedLabel?: string;
  roomLayout?: Record<string, RoomLayoutEntry>;
}

export const STANDARD_VDS_ROOMS: Omit<CustomRoom, 'id' | 'qty'>[] = [
  { name: 'Command Bridge / Control Deck', m3: 6, kg: 150, cr: 5000, kw: 1, zone: 'fwd' },
  { name: 'Luxury Stateroom / Suite', m3: 60, kg: 600, cr: 10000, kw: 0, zone: 'mid' },
  { name: 'Mess Hall / Lounge / Rec', m3: 12, kg: 120, cr: 1500, kw: 0.5, zone: 'mid' },
  { name: 'Workshop / Machine Shop', m3: 10, kg: 1000, cr: 10000, kw: 2, zone: 'aft' },
  { name: 'Science / Research Lab', m3: 12, kg: 400, cr: 15000, kw: 2, zone: 'mid' },
  { name: 'Cryo / Stasis Berth Pod', m3: 2, kg: 150, cr: 5000, kw: 0.5, zone: 'fwd' },
  { name: 'Brig / Security Cell', m3: 6, kg: 300, cr: 3000, kw: 0.2, zone: 'mid' },
  { name: 'Small Craft Bay / Garage', m3: 20, kg: 250, cr: 4000, kw: 0, zone: 'aft' },
];

export interface VehicleInput {
  tl: number;
  // 1. Hull & Geometry
  shape: VdsShapeKey;
  lengthM: number;
  transposeWD: boolean;
  wPct: number;
  dPct: number;
  streamline: number;
  medium: MediumKey;
  turret: number;

  // 2. Power Plant & Fuel
  plantCount: number; // 1+ identical primary power plants (VDS pp. 17, 125, 126)
  plantTier: PlantTierKey;
  plantBoost: boolean;
  plantTweak: boolean;
  durabilityShift: number; // -3..+3
  plantCramped: boolean;
  afterburner: boolean;
  fuelType: FuelTypeKey;
  specialPlant: SpecialPlantKey;
  sailOrSolarM2: number;
  powerKw: number; // 0 = auto (total across plantCount)
  enduranceH: number;
  throttle: ThrottleKey;
  extFuel: boolean;
  reactThrottlePct: number; // 0.0001..100 for rockets
  reactDilutionPct: number; // 0..99% cheap hydrogen/water reaction mass dilution (VDS p. 20)
  irBaffles: boolean; // VDS p. 24 IR exhaust baffling (+10% plant mass, ×1.5 plant Cr, +2 IR stealth)
  extRadiatorM2: number; // VDS p. 24 external radiator wings/panels (5 kg/m², 50 Cr/m²)
  heatSinkKg: number; // VDS p. 24 thermal heat-sink mass for silent running (TL*10,000 Ws/kg)
  fuelTankArmor: 'standard' | 'self_sealing' | 'armored'; // VDS p. 69 fuel tank protection

  // 2B. Auxiliary / Secondary Power Plant (VDS pp. 18, 125)
  auxPlantEnabled: boolean;
  auxPlantTier: PlantTierKey;
  auxSpecialPlant: SpecialPlantKey;
  auxFuelType: FuelTypeKey;
  auxPowerKw: number;
  auxEnduranceH: number;
  auxHasGenerator: boolean;

  // 3. Power Train & Controls
  drive: DriveTypeKey;
  suspShift: number; // -2..+3
  ptCramped: boolean;
  railDrive: boolean;
  muscleDrive: boolean;
  turnInPlace: boolean;
  wheelSkirts: boolean;
  secondaryDrive: 'none' | 'amphib' | 'wheels' | 'hover' | 'antigrav' | 'reaction_booster' | 'thin_wingless' | 'air_prop' | 'jet';
  secDriveKw: number; // 0 = uses main plant kW (for booster: kW tapped from plant)
  boosterFuelKg: number; // dedicated reaction booster fuel (VDS p. 126)
  controlQual: ControlQualKey;
  groundContact: number; // -3..+3
  wideTracks: boolean;
  jumpDrive: boolean;
  jumpSharesMainPower: boolean; // VDS p. 35: true = Jump Drive shares main plant offline from thrust (default); false = simultaneous drain
  marineHull: 'displacement' | 'planing' | 'hydrofoil'; // VDS p. 60 marine hull form
  landingGear: 'none' | 'fixed' | 'retractable' | 'floats'; // VDS p. 57 aircraft undercarriage
  ltaGas: 'none' | 'hot_air' | 'helium' | 'hydrogen'; // VDS p. 59 Lighter-Than-Air lifting gas
  ltaGasM3: number; // 0 = auto fill free hull volume

  // 4. Structure, Armor & Surface Treatments
  structMat: MaterialClassKey;
  structTlOffset: number; // 0 to -5 (outdated TL)
  armorAsStruct: boolean;
  structAvOverride: number; // 0 = auto required
  armorMat: MaterialClassKey;
  armorTlOffset: number; // 0 to -5
  structAsArmor: boolean;
  avF: number;
  avS: number;
  avR: number;
  avT: number;
  avB: number;
  avTurret: number;
  slope: number;
  hardened: 0 | 1 | 2;
  specialArmor: 'none' | 'sp' | 'ablative' | 'era';
  superPlastic: boolean; // VDS p. 52 anti-spall layered armor (×3 Cr)
  stealthLevel: number; // 0..4
  sealing: SealKey;
  subDepthDoublings: number; // 0..10 (10m * 2^n)
  bulkheads: number; // 0..10
  wingAreaM2: number; // 0 = auto for aircraft
  foldingWings: boolean; // legacy compat (mapped to wingConfig 'folding' if wingConfig === 'standard')
  wingConfig: 'standard' | 'folding' | 'swing' | 'vtol'; // VDS pp. 55–57 wing & VTOL configuration
  rotorBlades: number; // 2..8
  rotorTipVel: number; // m/s (default 200)
  windowAreaM2: number; // Transparent armor / viewport canopy area (m²)
  windowAv: number; // Transparent armor AV protecting windows/viewports

  // 5. Accommodations, Accessories, Sensors & Armament
  crew: number;
  passengers: number;
  seating: SeatingGradeKey;
  seatLayout: SeatLayoutKey;
  bunks: number;
  minQuarters: number;
  basicQuarters: number;
  fullQuarters: number;
  sanitary: number;
  galley: number;
  sickBay: number;
  airlocks: number;
  customRooms: CustomRoom[];
  loadedSpaceM3: number; // Designated "Loaded Space" / flexible mission bay m³
  loadedSpaceKg: number; // Payload mass inside Loaded Space kg
  climateLvl: number; // 0..4
  lifeSupport: 'none' | 'normal' | 'regen';
  stabilizers: number; // 0..5
  redundancy: number; // 0..3
  disasterSys: boolean;
  escapeSys: 'none' | 'min' | 'basic' | 'adv';
  gravCompG: number; // VDS p. 126 TL13+ Gravity Compensators (max G cancelled for crew)
  remoteControl: 'crewed' | 'remote_drone' | 'ai_autonomous'; // VDS p. 74 crewed vs remote drone vs AI autonomous
  computerRating: number; // 0..6
  forceFieldAv: number;
  maintTools: boolean;
  manipulatorKg: number;
  sensorRating: number; // 0..6
  sensorPassive: boolean;
  sensorArc: 15 | 60 | 360;
  commsRating: number; // 0..6
  ecmRating: number; // 0..4
  cargoKg: number;
  cargoM3: number;
  extCargoKg: number; // VDS p. 68 external cargo racks/pylons (0 internal vol, -1 streamlining if >0)
  weaponsKg: number;
  weaponsM3: number;
  weaponsCost: number;
  // Quick Vehicle Weapon Builder (VDS pp. 89–90)
  qwCount: number;
  qwKind: 'conv' | 'siege' | 'laser' | 'railgun' | 'pb' | 'rocket';
  qwDv: number;
  qwRm: number;
  qwRof: number;
  qwReload: number;
  qwAmmoShots: number;
  // 6B. Towing Hitch & Towed Load Simulation (VDS pp. 34, 66)
  towHitch: TowHitchKey;
  towRatingKg: number;      // 0 = auto (max of 1× vehicle mass or towed load)
  towedMassKg: number;      // 0 = solo; >0 simulates attached trailer / towed craft
  towedLengthM: number;     // 0 = auto estimate from towed mass
  towedHasBrakes: boolean;  // trailer/towed vehicle has its own brakes
  towedStreamline: number;  // 0..4 streamlining of towed load
  // Optional official VDS 1.0 extensions (all optional for full saved-build backwards compatibility)
  storedOxygen?: boolean; // VDS p. 15 LOX oxidizer for air-breathing engines in sealed/sub/space
  multiFuel?: boolean; // VDS pp. 14-15 25% lower-grade / 75% higher-grade split
  magicPow?: number; // VDS p. 22 Magical power plant caster POW (POW^2 * 1000 W)
  ltaHullType?: 'none' | 'balloon' | 'non_rigid' | 'rigid'; // VDS p. 40 LTA hull structure rules
  antigravAlt?: number; // 0..10 VDS p. 31 antigrav altitude multiplier index
  artGravM3?: number; // VDS p. 32 artificial gravity deck volume (m³)
  artGravG?: number; // VDS p. 32 artificial gravity G-level (default 1.0)
  leanIntoTurns?: boolean; // VDS p. 10 motorcycles/bicycles cap H/W turn penalty at 1:1
  articulated?: boolean; // VDS p. 32 articulated chassis (halves turning radius / +1 Turn)
  jumpPulse?: boolean; // VDS p. 34 1-second ×100 transition pulse storage bank
  radAbatementAv?: number; // VDS p. 50 radiation abatement armor (2×AV rads/hr, ×2 Cr)
  waterlineSplit?: boolean; // VDS p. 51 split marine armor above/below waterline
  avBelowWater?: number; // VDS p. 51 below-waterline armor AV
  ramAv?: number; // VDS p. 51 built-in battering ram AV over 0.5× front area
  ramRetrofit?: boolean; // VDS p. 51 retrofit ram adds +ramMass structure mass
  turretSpeedDoublings?: number; // VDS p. 52 TL10+ traverse doublings (max TL-9)
  spoilerAreaM2?: number; // VDS p. 59 spoilers (max 0.5× top area)
  commsEncrypted?: boolean; // VDS p. 87 encrypted comms (×2 comms Cr)
  headlights?: boolean; // VDS p. 70 headlights/searchlights
  smokeDischargers?: number; // VDS p. 70 smoke/chaff discharger tubes
  hardpointKg?: number; // VDS p. 68 external weapon/pod hardpoints
  hangarM3?: number; // VDS p. 69 internal hangar/craft bay (3× craft vol)
  craneKg?: number; // VDS p. 70 crane/derrick lift capacity (kg)
  snorkelOrProbe?: boolean; // VDS p. 70 snorkel or aerial refueling probe
  foodPersonDays?: number; // VDS p. 72 food/water rations (person-days)
  sparePartsKit?: boolean; // VDS p. 73 spare parts kit (2% empty mass/cost)
  securitySystem?: boolean; // VDS p. 75 anti-theft/security locks
  opulence?: 0 | 1 | 2 | 3; // VDS p. 65 interior opulence (×1 / ×2 / ×5 / ×10)
  visualCfg: VehicleVisualConfig;
}

export const DEFAULT_VEHICLE: VehicleInput = {
  tl: 10,
  shape: 'box1',
  lengthM: 4.6,
  transposeWD: false,
  wPct: -15,
  dPct: -20,
  streamline: 2,
  medium: 'air',
  turret: 0,

  plantCount: 1,
  plantTier: 'normal',
  plantBoost: false,
  plantTweak: false,
  durabilityShift: 0,
  plantCramped: false,
  afterburner: false,
  fuelType: 'normal',
  specialPlant: 'none',
  sailOrSolarM2: 0,
  powerKw: 100,
  enduranceH: 6,
  throttle: 'cruise',
  extFuel: false,
  reactThrottlePct: 100,
  reactDilutionPct: 0,
  irBaffles: false,
  extRadiatorM2: 0,
  heatSinkKg: 0,
  fuelTankArmor: 'standard',

  auxPlantEnabled: false,
  auxPlantTier: 'durable',
  auxSpecialPlant: 'none',
  auxFuelType: 'normal',
  auxPowerKw: 50,
  auxEnduranceH: 24,
  auxHasGenerator: true,

  drive: 'wheels',
  suspShift: 0,
  ptCramped: false,
  railDrive: false,
  muscleDrive: false,
  turnInPlace: false,
  wheelSkirts: false,
  secondaryDrive: 'none',
  secDriveKw: 0,
  boosterFuelKg: 0,
  controlQual: 'basic',
  groundContact: 1,
  wideTracks: false,
  jumpDrive: false,
  jumpSharesMainPower: true,
  marineHull: 'displacement',
  landingGear: 'none',
  ltaGas: 'none',
  ltaGasM3: 0,

  structMat: 'composite',
  structTlOffset: 0,
  armorAsStruct: false,
  structAvOverride: 0,
  armorMat: 'composite',
  armorTlOffset: 0,
  structAsArmor: true,
  avF: 2,
  avS: 2,
  avR: 2,
  avT: 2,
  avB: 2,
  avTurret: 0,
  slope: 20,
  hardened: 0,
  specialArmor: 'none',
  superPlastic: false,
  stealthLevel: 0,
  sealing: 'none',
  subDepthDoublings: 0,
  bulkheads: 0,
  wingAreaM2: 0,
  foldingWings: false,
  wingConfig: 'standard',
  rotorBlades: 4,
  rotorTipVel: 200,
  windowAreaM2: 0,
  windowAv: 0,

  crew: 1,
  passengers: 4,
  seating: 'basic',
  seatLayout: 'standard',
  bunks: 0,
  minQuarters: 0,
  basicQuarters: 0,
  fullQuarters: 0,
  sanitary: 0,
  galley: 0,
  sickBay: 0,
  airlocks: 0,
  customRooms: [],
  loadedSpaceM3: 0,
  loadedSpaceKg: 0,
  climateLvl: 1,
  lifeSupport: 'none',
  stabilizers: 0,
  redundancy: 0,
  disasterSys: false,
  escapeSys: 'none',
  gravCompG: 0,
  remoteControl: 'crewed',
  computerRating: 0,
  forceFieldAv: 0,
  maintTools: false,
  manipulatorKg: 0,
  sensorRating: 0,
  sensorPassive: false,
  sensorArc: 60,
  commsRating: 0,
  ecmRating: 0,
  cargoKg: 250,
  cargoM3: 0.5,
  extCargoKg: 0,
  weaponsKg: 0,
  weaponsM3: 0,
  weaponsCost: 0,
  qwCount: 0,
  qwKind: 'conv',
  qwDv: 10,
  qwRm: 4,
  qwRof: 1,
  qwReload: 1,
  qwAmmoShots: 50,
  towHitch: 'none',
  towRatingKg: 0,
  towedMassKg: 0,
  towedLengthM: 0,
  towedHasBrakes: true,
  towedStreamline: 0,
  visualCfg: { enginePos: 'rear', windowZone: 'front', loadedLabel: 'Loaded Space' },
};

export const VEHICLE_PRESETS: { name: string; input: VehicleInput }[] = [
  {
    name: 'Sedan (TL10)',
    input: DEFAULT_VEHICLE,
  },
  {
    name: 'Sport Motorcycle (TL10)',
    input: {
      ...DEFAULT_VEHICLE,
      tl: 10,
      shape: 'box2',
      lengthM: 2.1,
      wPct: 10,
      dPct: 110,
      streamline: 2,
      medium: 'air',
      turret: 0,
      plantTier: 'enhanced',
      plantCramped: true,
      fuelType: 'normal',
      powerKw: 75,
      enduranceH: 3,
      throttle: 'cruise',
      drive: 'wheels',
      suspShift: 0,
      ptCramped: true,
      controlQual: 'adv',
      groundContact: 2,
      structMat: 'light',
      armorMat: 'light',
      structAsArmor: true,
      avF: 2,
      avS: 1,
      avR: 1,
      avT: 1,
      avB: 1,
      avTurret: 0,
      slope: 30,
      sealing: 'none',
      crew: 1,
      passengers: 1,
      seating: 'sub',
      seatLayout: 'external',
      climateLvl: 0,
      lifeSupport: 'none',
      cargoKg: 15,
      cargoM3: 0.04,
    },
  },
  {
    name: 'M1A2 Abrams (TL11)',
    input: {
      ...DEFAULT_VEHICLE,
      tl: 11,
      shape: 'slab',
      lengthM: 7.0,
      wPct: 0,
      dPct: 10,
      streamline: 2,
      turret: 2,
      plantTier: 'enhanced',
      plantCramped: true,
      fuelType: 'normal',
      powerKw: 1125,
      enduranceH: 5,
      throttle: 'cruise',
      drive: 'tracks',
      suspShift: 0,
      ptCramped: true,
      turnInPlace: true,
      wheelSkirts: true,
      controlQual: 'adv',
      groundContact: 2,
      wideTracks: true,
      structMat: 'composite',
      armorMat: 'composite',
      structAsArmor: false,
      avF: 750,
      avS: 400,
      avR: 200,
      avT: 78,
      avB: 124,
      avTurret: 420,
      slope: 50,
      hardened: 1,
      sealing: 'pressurized',
      bulkheads: 4,
      crew: 4,
      passengers: 0,
      seating: 'basic',
      seatLayout: 'cocoon',
      climateLvl: 1,
      lifeSupport: 'normal',
      stabilizers: 1,
      redundancy: 1,
      disasterSys: true,
      maintTools: true,
      computerRating: 1,
      sensorRating: 2,
      sensorPassive: true,
      sensorArc: 60,
      commsRating: 2,
      ecmRating: 1,
      cargoKg: 300,
      cargoM3: 0.5,
      weaponsKg: 4500,
      weaponsM3: 4.5,
      weaponsCost: 450000,
    },
  },
  {
    name: '8×8 APC (TL11)',
    input: {
      ...DEFAULT_VEHICLE,
      tl: 11,
      shape: 'box1',
      lengthM: 7.6,
      wPct: -20,
      dPct: -18,
      streamline: 1,
      turret: 1,
      plantTier: 'durable',
      plantCramped: true,
      fuelType: 'normal',
      powerKw: 350,
      enduranceH: 10,
      throttle: 'cruise',
      drive: 'wheels',
      suspShift: 1,
      ptCramped: true,
      secondaryDrive: 'amphib',
      controlQual: 'basic',
      groundContact: 1,
      wideTracks: true,
      structMat: 'composite',
      armorMat: 'composite',
      structAsArmor: false,
      avF: 45,
      avS: 25,
      avR: 20,
      avT: 15,
      avB: 25,
      avTurret: 35,
      slope: 30,
      sealing: 'watertight',
      bulkheads: 2,
      crew: 2,
      passengers: 8,
      seating: 'sub',
      seatLayout: 'bench',
      climateLvl: 1,
      stabilizers: 1,
      sensorRating: 1,
      sensorArc: 360,
      commsRating: 2,
      cargoKg: 600,
      cargoM3: 1.0,
      weaponsKg: 450,
      weaponsM3: 0.4,
      weaponsCost: 65000,
    },
  },
  {
    name: 'Attack Heli (TL12)',
    input: {
      ...DEFAULT_VEHICLE,
      tl: 12,
      shape: 'box2',
      lengthM: 12.0,
      wPct: -20,
      dPct: -15,
      streamline: 3,
      medium: 'air',
      turret: 0,
      plantTier: 'exotic',
      plantBoost: true,
      plantTweak: true,
      plantCramped: true,
      fuelType: 'enhanced',
      powerKw: 3400,
      enduranceH: 2.0,
      throttle: 'cruise',
      drive: 'heli',
      ptCramped: true,
      controlQual: 'adv',
      rotorBlades: 4,
      rotorTipVel: 210,
      structMat: 'light',
      armorAsStruct: true,
      armorMat: 'light',
      structAsArmor: false,
      avF: 10,
      avS: 6,
      avR: 5,
      avT: 4,
      avB: 12,
      avTurret: 0,
      slope: 20,
      stealthLevel: 1,
      crew: 2,
      passengers: 0,
      seating: 'basic',
      seatLayout: 'cocoon',
      climateLvl: 1,
      stabilizers: 0,
      redundancy: 0,
      escapeSys: 'basic',
      computerRating: 1,
      sensorRating: 2,
      sensorPassive: true,
      sensorArc: 60,
      commsRating: 2,
      ecmRating: 1,
      cargoKg: 50,
      cargoM3: 0.2,
      weaponsKg: 750,
      weaponsM3: 0.7,
      weaponsCost: 350000,
    },
  },
  {
    name: 'Me-262 Fighter (TL9)',
    input: {
      ...DEFAULT_VEHICLE,
      tl: 9,
      shape: 'box2',
      lengthM: 10.0,
      wPct: -25,
      dPct: 33,
      streamline: 4,
      medium: 'air',
      plantTier: 'exotic',
      plantTweak: true,
      plantCramped: true,
      fuelType: 'enhanced',
      powerKw: 850,
      enduranceH: 2.0,
      throttle: 'cruise',
      drive: 'jet',
      ptCramped: true,
      controlQual: 'basic',
      structMat: 'light',
      armorAsStruct: true,
      armorMat: 'light',
      structAsArmor: false,
      avF: 4,
      avS: 3,
      avR: 3,
      avT: 3,
      avB: 3,
      avTurret: 0,
      slope: 0,
      wingAreaM2: 20,
      crew: 1,
      passengers: 0,
      seating: 'basic',
      seatLayout: 'cocoon',
      escapeSys: 'basic',
      commsRating: 1,
      cargoKg: 0,
      cargoM3: 0,
      weaponsKg: 1608,
      weaponsM3: 1.46,
      weaponsCost: 45000,
    },
  },
  {
    name: 'Jet Fighter (TL11)',
    input: {
      ...DEFAULT_VEHICLE,
      tl: 11,
      shape: 'cyl1',
      lengthM: 16.5,
      wPct: 0,
      dPct: -10,
      streamline: 4,
      medium: 'air',
      plantTier: 'exotic',
      plantBoost: true,
      plantTweak: true,
      plantCramped: true,
      afterburner: true,
      fuelType: 'enhanced',
      powerKw: 4000,
      enduranceH: 2.0,
      throttle: 'cruise',
      extFuel: true,
      drive: 'jet',
      ptCramped: true,
      controlQual: 'best',
      structMat: 'light',
      armorAsStruct: true,
      armorMat: 'light',
      structAsArmor: false,
      avF: 10,
      avS: 6,
      avR: 6,
      avT: 5,
      avB: 8,
      avTurret: 0,
      slope: 30,
      stealthLevel: 2,
      sealing: 'pressurized',
      wingAreaM2: 45,
      crew: 1,
      passengers: 0,
      seating: 'basic',
      seatLayout: 'cocoon',
      climateLvl: 1,
      lifeSupport: 'normal',
      redundancy: 0,
      escapeSys: 'adv',
      computerRating: 2,
      sensorRating: 2,
      sensorArc: 60,
      commsRating: 3,
      ecmRating: 2,
      cargoKg: 0,
      cargoM3: 0,
      weaponsKg: 1800,
      weaponsM3: 1.0,
      weaponsCost: 600000,
    },
  },
  {
    name: 'Patrol Gunboat (TL10)',
    input: {
      ...DEFAULT_VEHICLE,
      tl: 10,
      shape: 'hcyl1',
      lengthM: 24.0,
      wPct: 15,
      dPct: 25,
      streamline: 2,
      medium: 'interface',
      turret: 1,
      plantTier: 'durable',
      fuelType: 'normal',
      powerKw: 1800,
      enduranceH: 48,
      throttle: 'cruise',
      drive: 'water_prop',
      controlQual: 'basic',
      structMat: 'composite',
      armorMat: 'composite',
      structAsArmor: false,
      avF: 18,
      avS: 14,
      avR: 12,
      avT: 10,
      avB: 16,
      avTurret: 22,
      slope: 20,
      sealing: 'watertight',
      bulkheads: 5,
      crew: 6,
      passengers: 4,
      seating: 'basic',
      seatLayout: 'standard',
      bunks: 10,
      sanitary: 1,
      galley: 1,
      climateLvl: 1,
      disasterSys: true,
      maintTools: true,
      sensorRating: 2,
      sensorArc: 360,
      commsRating: 2,
      cargoKg: 2500,
      cargoM3: 8,
      weaponsKg: 1400,
      weaponsM3: 1.5,
      weaponsCost: 180000,
    },
  },
  {
    name: 'Grav Recon (TL15)',
    input: {
      ...DEFAULT_VEHICLE,
      tl: 15,
      shape: 'wedge',
      lengthM: 9.5,
      wPct: 0,
      dPct: -35,
      streamline: 4,
      medium: 'air',
      plantTier: 'ext_dangerous',
      plantCramped: true,
      fuelType: 'exotic',
      specialPlant: 'fusion',
      powerKw: 1800,
      enduranceH: 72,
      throttle: 'cruise',
      drive: 'antigrav',
      ptCramped: true,
      controlQual: 'best',
      structMat: 'light',
      armorAsStruct: true,
      armorMat: 'composite',
      structAsArmor: false,
      avF: 90,
      avS: 60,
      avR: 45,
      avT: 45,
      avB: 75,
      avTurret: 0,
      slope: 40,
      hardened: 1,
      stealthLevel: 3,
      sealing: 'pressurized',
      crew: 2,
      passengers: 2,
      seating: 'basic',
      seatLayout: 'cocoon',
      climateLvl: 2,
      lifeSupport: 'regen',
      stabilizers: 3,
      redundancy: 1,
      escapeSys: 'adv',
      computerRating: 4,
      sensorRating: 3,
      sensorPassive: true,
      sensorArc: 360,
      commsRating: 4,
      ecmRating: 2,
      cargoKg: 350,
      cargoM3: 0.8,
      weaponsKg: 400,
      weaponsM3: 0.4,
      weaponsCost: 220000,
    },
  },
  {
    name: 'Star Freighter (TL13)',
    input: {
      ...DEFAULT_VEHICLE,
      tl: 13,
      shape: 'cyl1',
      lengthM: 68.0,
      wPct: 20,
      dPct: 20,
      streamline: 2,
      medium: 'vacuum',
      plantTier: 'ext_dangerous',
      fuelType: 'exotic',
      specialPlant: 'fusion',
      powerKw: 12000,
      enduranceH: 6,
      throttle: 'cruise',
      reactThrottlePct: 10,
      drive: 'reaction',
      jumpDrive: true,
      controlQual: 'adv',
      structMat: 'composite',
      armorMat: 'composite',
      structAsArmor: false,
      avF: 200,
      avS: 45,
      avR: 45,
      avT: 45,
      avB: 45,
      avTurret: 0,
      slope: 0,
      sealing: 'pressurized',
      bulkheads: 6,
      crew: 6,
      passengers: 4,
      seating: 'basic',
      seatLayout: 'standard',
      minQuarters: 4,
      basicQuarters: 2,
      sanitary: 2,
      galley: 1,
      sickBay: 1,
      airlocks: 2,
      climateLvl: 3,
      lifeSupport: 'regen',
      redundancy: 1,
      disasterSys: true,
      escapeSys: 'basic',
      computerRating: 3,
      maintTools: true,
      sensorRating: 3,
      sensorArc: 360,
      commsRating: 3,
      cargoKg: 180000,
      cargoM3: 450,
      weaponsKg: 1500,
      weaponsM3: 2.0,
      weaponsCost: 300000,
    },
  },
  {
    name: 'Deep Submersible (TL11)',
    input: {
      ...DEFAULT_VEHICLE,
      tl: 11,
      shape: 'cyl1',
      lengthM: 12.0,
      wPct: 10,
      dPct: 10,
      streamline: 3,
      medium: 'liquid',
      plantTier: 'ext_dangerous',
      plantCramped: true,
      fuelType: 'ext_dangerous',
      specialPlant: 'fission',
      powerKw: 450,
      enduranceH: 168,
      throttle: 'cruise',
      drive: 'water_prop',
      ptCramped: true,
      controlQual: 'adv',
      structMat: 'heavy',
      armorMat: 'heavy',
      structAsArmor: false,
      avF: 35,
      avS: 35,
      avR: 30,
      avT: 35,
      avB: 35,
      avTurret: 0,
      slope: 0,
      sealing: 'sub',
      subDepthDoublings: 5, // 320 m crush depth
      bulkheads: 3,
      crew: 3,
      passengers: 2,
      seating: 'basic',
      seatLayout: 'standard',
      bunks: 5,
      sanitary: 1,
      climateLvl: 2,
      lifeSupport: 'regen',
      disasterSys: true,
      manipulatorKg: 150,
      computerRating: 2,
      sensorRating: 3,
      sensorPassive: true,
      sensorArc: 360,
      commsRating: 2,
      cargoKg: 400,
      cargoM3: 1.5,
      weaponsKg: 0,
      weaponsM3: 0,
      weaponsCost: 0,
    },
  },
];

export interface VehicleRoomVisualBlock {
  id: string;
  name: string;
  volM3: number;
  zone: 'fwd' | 'mid' | 'aft' | 'top';
  kind: 'seats' | 'quarters' | 'custom' | 'loaded';
}

export interface VehicleVisualData {
  shape: VdsShapeKey;
  lengthM: number;
  widthM: number;
  depthM: number;
  turret: number;
  slope: number;
  driveId: DriveTypeKey;
  driveCat: 'land' | 'marine' | 'air' | 'space';
  mediumId: MediumKey;
  hasWings: boolean;
  effAv: { F: number; S: number; R: number; T: number; B: number; turret: number };
  windowAreaM2: number;
  windowAv: number;
  windowThickMm: number;
  windowZone: 'front' | 'canopy' | 'sides' | 'all';
  enginePos: 'rear' | 'front' | 'bottom' | 'top' | 'wings';
  volTotal: number;
  volUsed: number;
  volBreakdown: { armorStruct: number; engineFuel: number; crew: number; loadedSpace: number; cargoWeap: number };
  roomsList: VehicleRoomVisualBlock[];
  roomLayout?: Record<string, RoomLayoutEntry>;
  topKph: number;
  topMs: number;
  deltaVMs: number;
  halfFuelTransitMs: number;
  agSpaceTransitKm: number;
  agOneGNetMs2: number;
  enduranceH: number;
  accelMs2: number;
  decelMs2: number;
  turnMode: number;
  corpsSizeMod: number;
  toughnessMult: number;
  structAv: number;
  totalMassKg: number;
  rangeKm: number;
  overVolume: boolean;
}

export interface VehicleResult {
  title: string;
  rows: OutputRow[];
  visual: VehicleVisualData;
  warnings: string[];
  outliers: string[];
  debug: Record<string, unknown>;
}

/** Official CORPS VDS p. 92 & p. 96 Size Modifier & Toughness Table */
function corpsSizeAndToughness(hexArea: number, volM3: number): { sizeMod: number; toughMult: number } {
  const hexIdx =
    hexArea <= 3 ? 0 :
    hexArea <= 15 ? 1 :
    hexArea <= 63 ? 2 :
    hexArea <= 250 ? 3 :
    hexArea <= 1000 ? 4 :
    hexArea <= 4000 ? 5 :
    hexArea <= 16000 ? 6 : 7;

  const volIdx =
    volM3 < 4 ? 0 :
    volM3 < 32 ? 1 :
    volM3 < 250 ? 2 :
    volM3 < 2000 ? 3 :
    volM3 < 16000 ? 4 :
    volM3 < 125000 ? 5 :
    volM3 < 1000000 ? 6 : 7;

  const idx = Math.max(hexIdx, volIdx);
  const sizeMods = [-1, -2, -3, -4, -5, -6, -7, -8];
  const toughs = [1.0, 0.5, 0.25, 0.13, 0.06, 0.03, 0.02, 0.01];
  return { sizeMod: sizeMods[idx], toughMult: toughs[idx] };
}

/** Official VDS p. 128 TL Top Speed Multiplier */
function tlSpeedMult(tl: number): number {
  if (tl <= 2) return 0.5;
  if (tl <= 4) return 0.6;
  if (tl <= 6) return 0.7;
  if (tl <= 8) return 0.8;
  if (tl <= 10) return 0.9;
  if (tl <= 12) return 1.0;
  if (tl <= 14) return 1.1;
  return 1.2;
}

/** Official VDS p. 129 TL Turn Mode Adjustment */
function tlTurnAdj(tl: number): number {
  if (tl <= 1) return -0.2;
  if (tl <= 4) return -0.1;
  if (tl <= 8) return 0;
  if (tl <= 12) return 0.1;
  return 0.2;
}

/** Official VDS p. 11 & p. 129 Ground Pressure (Soft-Terrain Suspension Modifier) */
function groundPressureInfo(
  L: number,
  W: number,
  massKg: number,
  driveId: DriveTypeKey,
  wide: boolean,
  rail: boolean,
  suspRating: number
): string {
  const footprint = Math.max(0.1, L * W);
  const kgPerM2 = massKg / footprint;
  const massMod =
    kgPerM2 <= 60 ? 1 :
    kgPerM2 <= 200 ? 0 :
    kgPerM2 <= 600 ? -1 :
    kgPerM2 <= 2000 ? -2 : -3;

  let gearMod = -1; // Average tires
  let gearLabel = 'Average tires';
  if (rail) {
    gearMod = -3;
    gearLabel = 'Rail / steel wheels';
  } else if (driveId === 'tracks') {
    gearMod = wide ? 2 : 1;
    gearLabel = wide ? 'Wide tracks' : 'Narrow tracks';
  } else if (driveId === 'legs_lg') {
    gearMod = 2;
    gearLabel = 'Huge feet';
  } else if (driveId === 'legs_avg') {
    gearMod = 0;
    gearLabel = 'Average feet';
  } else if (driveId === 'legs_sm') {
    gearMod = -2;
    gearLabel = 'Small feet';
  } else if (wide) {
    gearMod = 0;
    gearLabel = 'Wide / many tires';
  }

  const softMod = massMod + gearMod;
  const softSusp = Math.max(0, suspRating + softMod);
  return `Soft Terrain ${signed(softMod)} (Susp ${softSusp}) · ${r(kgPerM2, 0)} kg/m² [${signed(massMod)}] + ${gearLabel} [${signed(gearMod)}]`;
}

/** Official VDS p. 153 Active Sensor Base (Rating 1: mass kg, power kW) for TL 9–15 */
function sensorR1Base(tl: number): { kg: number; kw: number } {
  const tbl: Record<number, { kg: number; kw: number }> = {
    9:  { kg: 160,  kw: 2.1 },
    10: { kg: 20,   kw: 0.2 },
    11: { kg: 6.0,  kw: 0.044 },
    12: { kg: 2.5,  kw: 0.013 },
    13: { kg: 1.2,  kw: 0.0041 },
    14: { kg: 0.70, kw: 0.0015 },
    15: { kg: 0.50, kw: 0.00065 },
  };
  if (tl <= 9) return tbl[9];
  if (tl <= 15) return tbl[tl];
  const extra = tl - 15;
  return { kg: 0.5 * Math.pow(0.7, extra), kw: 0.00065 * Math.pow(0.45, extra) };
}

/** Official VDS p. 91 Active Sensor Resolution at 1 / 10 / 100 / 1,000 km by TL */
function sensorResolutionStr(tl: number): string {
  const baseAt1Km =
    tl <= 9 ? 50 :
    tl === 10 ? 20 :
    tl === 11 ? 5 :
    tl === 12 ? 1 :
    tl === 13 ? 0.25 :
    tl === 14 ? 0.05 : 0.01;
  const fmt = (m: number) => (m >= 1000 ? `${r(m / 1000, 1)} km` : m >= 1 ? `${r(m, 1)} m` : `${r(m * 100, 1)} cm`);
  return `1km: ${fmt(baseAt1Km)} · 10km: ${fmt(baseAt1Km * 10)} · 100km: ${fmt(baseAt1Km * 100)} · 1000km: ${fmt(baseAt1Km * 1000)}`;
}

/** Official VDS p. 20 & p. 131 Maximum Reaction Engine Fuel Multiple by TL */
export function reactionMaxFuelMult(tl: number): number {
  const tbl: Record<number, number> = {
    1: 60, 2: 125, 3: 250, 4: 500, 5: 1000,
    6: 2000, 7: 4000, 8: 8000, 9: 16000, 10: 32000,
    11: 64000, 12: 125000, 13: 250000, 14: 500000, 15: 1000000,
  };
  if (tl <= 1) return 60;
  if (tl <= 15) return tbl[tl];
  return 1000000 * Math.pow(2, tl - 15);
}

/** Official VDS p. 20 & p. 131 Reaction Engine Reliability Multiplier based on ACTUAL fuel multiple used */
function reactionReliabilityForMult(usedMult: number): number {
  if (usedMult <= 250) return 0.5;
  if (usedMult <= 4000) return 0.25;
  if (usedMult <= 32000) return 0.125;
  if (usedMult <= 250000) return 0.0625;
  return 0.03125;
}

export function calcVehicle(inp: VehicleInput): VehicleResult {
  const tl = Math.max(1, Math.round(inp.tl || 10));
  const L = Math.max(0.5, inp.lengthM || 4.5);
  const sh = VDS_SHAPES[inp.shape] || VDS_SHAPES.box1;
  const drive = DRIVE_TYPES.find((d) => d.id === inp.drive) || DRIVE_TYPES[0];
  const medium = MEDIUM_OPTS.find((m) => m.id === inp.medium) || MEDIUM_OPTS[0];
  const strm = STREAMLINE_OPTS[Math.min(4, Math.max(0, inp.streamline))] || STREAMLINE_OPTS[0];
  const tur = TURRET_OPTS[Math.min(4, Math.max(0, inp.turret))] || TURRET_OPTS[0];
  const slopeDef = SLOPE_OPTS.find((s) => s.id === inp.slope) || SLOPE_OPTS[0];
  const structMat = MATERIAL_CLASSES.find((m) => m.id === inp.structMat) || MATERIAL_CLASSES[2];
  const armorMat = MATERIAL_CLASSES.find((m) => m.id === inp.armorMat) || MATERIAL_CLASSES[2];
  const plantTierIdx = Math.max(0, PLANT_TIERS.findIndex((p) => p.id === inp.plantTier));
  const basePlant = PLANT_TIERS[plantTierIdx];
  const effPlant = PLANT_TIERS[Math.min(PLANT_TIERS.length - 1, plantTierIdx + (inp.plantBoost ? 1 : 0))];
  const fuelDef = FUEL_TYPES.find((f) => f.id === inp.fuelType) || FUEL_TYPES[2];
  const spPlant = SPECIAL_PLANT_OPTS.find((s) => s.id === inp.specialPlant) || SPECIAL_PLANT_OPTS[0];
  const throt = THROTTLE_OPTS.find((t) => t.id === inp.throttle) || THROTTLE_OPTS[1];
  const suspShiftDef = SUSP_SHIFT_OPTS.find((s) => s.id === inp.suspShift) || SUSP_SHIFT_OPTS[2];
  const ctrl = CONTROL_QUAL_OPTS.find((c) => c.id === inp.controlQual) || CONTROL_QUAL_OPTS[2];
  const seatGrade = SEATING_GRADE_OPTS.find((s) => s.id === inp.seating) || SEATING_GRADE_OPTS[2];
  const seatLayout = SEAT_LAYOUT_OPTS.find((s) => s.id === inp.seatLayout) || SEAT_LAYOUT_OPTS[3];
  const isExternalSeating = seatLayout.id === 'external';

  const warnings: string[] = [];
  if (tl < drive.minTl) warnings.push(`${drive.label} normally requires TL ${drive.minTl}+.`);
  if (tl < spPlant.minTl) warnings.push(`${spPlant.label} normally requires TL ${spPlant.minTl}+.`);
  if (inp.jumpDrive && tl < 13) warnings.push('Jump Drive normally requires TL 13+.');

  // 1. Hull Geometry (VDS pp. 36, 138–148)
  const baseWFrac = inp.transposeWD ? sh.d : sh.w;
  const baseDFrac = inp.transposeWD ? sh.w : sh.d;
  const wScale = Math.max(0.3, 1 + (inp.wPct || 0) / 100);
  const dScale = Math.max(0.3, 1 + (inp.dPct || 0) / 100);
  const W = L * baseWFrac * wScale;
  const D = L * baseDFrac * dScale;

  // Base facing fractions (transposed if W/D swapped)
  const fF = sh.F;
  const fR = sh.R;
  const fS = inp.transposeWD ? (sh.T + sh.B) / 2 : sh.S;
  const fT = inp.transposeWD ? sh.S : sh.T;
  const fB = inp.transposeWD ? sh.S : sh.B;

  const baseArea = L * L * sh.areaK;
  // Scale facing areas consistently with W% and D%
  const areaF = baseArea * fF * wScale * dScale;
  const areaR = baseArea * fR * wScale * dScale;
  const areaSOne = baseArea * fS * dScale;
  const areaT = baseArea * fT * wScale;
  const areaB = baseArea * fB * wScale;
  const hullAreaM2 = areaF + areaR + 2 * areaSOne + areaT + areaB;
  const hullVolM3 = L * L * L * sh.volK * wScale * dScale;

  const turAreaM2 = hullAreaM2 * tur.areaFrac;
  const turVolM3 = hullVolM3 * tur.volFrac;
  const totalSurfaceM2 = hullAreaM2 + turAreaM2;
  const totalGrossVolM3 = hullVolM3 + turVolM3;

  // External length added by front sloped armor (VDS p. 51 exact table — does not reduce internal volume)
  const slopeExtraLenM = inp.slope > 0 ? D * slopeDef.extraPerH : 0;
  const effLengthM = L + slopeExtraLenM;

  // 2. Fixed Payloads: Crew, Passengers, Facilities, Cargo, Weapons, Sensors, Accessories
  const people = Math.max(0, Math.round(inp.crew || 0)) + Math.max(0, Math.round(inp.passengers || 0));
  const peopleMassKg = people * 80;
  const seatsMassKg = people * seatGrade.kg;
  const seatsVolM3 = people * seatLayout.m3;
  const seatsCost = people * seatGrade.cost;

  const quartersMassKg =
    (inp.bunks || 0) * 20 +
    (inp.minQuarters || 0) * 100 +
    (inp.basicQuarters || 0) * 200 +
    (inp.fullQuarters || 0) * 400 +
    (inp.sanitary || 0) * 40 +
    (inp.galley || 0) * 40 +
    (inp.sickBay || 0) * 100 +
    (inp.airlocks || 0) * 1000;
  const quartersVolM3 =
    (inp.bunks || 0) * 2 +
    (inp.minQuarters || 0) * 10 +
    (inp.basicQuarters || 0) * 20 +
    (inp.fullQuarters || 0) * 40 +
    (inp.sanitary || 0) * 2 +
    (inp.galley || 0) * 2 +
    (inp.sickBay || 0) * 10 +
    (inp.airlocks || 0) * 2;
  const quartersCost =
    (inp.bunks || 0) * 100 +
    (inp.minQuarters || 0) * 1000 +
    (inp.basicQuarters || 0) * 2000 +
    (inp.fullQuarters || 0) * 4000 +
    (inp.sanitary || 0) * 200 +
    (inp.galley || 0) * 200 +
    (inp.sickBay || 0) * 5000 +
    (inp.airlocks || 0) * 10000;

  // Custom Rooms & Loaded Space (user-defined cabins, labs, bays, and flexible loaded space)
  const validCustomRooms = Array.isArray(inp.customRooms)
    ? inp.customRooms.filter((rm) => rm && (rm.qty || 0) > 0 && ((rm.m3 || 0) > 0 || (rm.kg || 0) > 0 || (rm.cr || 0) > 0))
    : [];
  let customRoomsMassKg = 0;
  let customRoomsVolM3 = 0;
  let customRoomsCost = 0;
  let customRoomsKw = 0;
  for (const rm of validCustomRooms) {
    const q = Math.max(0, Math.round(rm.qty || 0));
    customRoomsMassKg += q * Math.max(0, rm.kg || 0);
    customRoomsVolM3 += q * Math.max(0, rm.m3 || 0);
    customRoomsCost += q * Math.max(0, rm.cr || 0);
    customRoomsKw += q * Math.max(0, rm.kw || 0);
  }
  const loadedSpaceM3 = Math.max(0, inp.loadedSpaceM3 || 0);
  const loadedSpaceKg = Math.max(0, inp.loadedSpaceKg || 0);

  const inhabitedVolM3 = seatsVolM3 + quartersVolM3 + customRoomsVolM3;

  // Climate Control & Life Support (VDS pp. 71–72, 152)
  const climLvl = Math.max(0, Math.min(4, Math.round(inp.climateLvl || 0)));
  const climateMassKg = climLvl > 0 ? inhabitedVolM3 * (10 / tl) * climLvl : 0;
  const climateVolM3 = climateMassKg / 1000;
  const climateKw = climateMassKg * 0.1;
  const climateCost = climateMassKg * 10;

  const lsMassKg =
    inp.lifeSupport === 'normal'
      ? inhabitedVolM3 * (20 / tl)
      : inp.lifeSupport === 'regen'
        ? inhabitedVolM3 * (40 / tl)
        : 0;
  const lsVolM3 = lsMassKg / 1000;
  const lsKw = lsMassKg * 0.1;
  const lsCost = inp.lifeSupport === 'regen' ? lsMassKg * 1000 : lsMassKg * 100;

  // Escape & Disaster Systems (VDS p. 152)
  const escMassKg =
    inp.escapeSys === 'basic' ? people * 10 : inp.escapeSys === 'adv' ? people * 50 : 0;
  const escVolM3 =
    inp.escapeSys === 'basic' ? people * 0.1 : inp.escapeSys === 'adv' ? people * 0.5 : 0;
  const escCost =
    inp.escapeSys === 'min'
      ? people * 10
      : inp.escapeSys === 'basic'
        ? people * 1000
        : inp.escapeSys === 'adv'
          ? people * 100000
          : 0;

  const disasterVolM3 = inp.disasterSys ? totalGrossVolM3 * 0.001 : 0;
  const disasterMassKg = disasterVolM3 * 1000;
  const disasterCost = disasterVolM3 * 10000;
  const disasterSkill = inp.disasterSys ? Math.ceil(tl / 2) : 0;

  // Computers (VDS p. 74: TL9+, Rating 0 = 1000kg at TL9, /10 per TL past 9, ×8 per Rating, max Rating = TL - 8)
  const compR = Math.max(0, Math.round(inp.computerRating || 0));
  const compMassKg = compR > 0 ? Math.max(0.1, (1000 * Math.pow(8, compR)) / Math.pow(10, Math.max(0, tl - 9))) : 0;
  const compVolM3 = compMassKg / 1000;
  const compCost = compMassKg * 100;
  const compKw = compMassKg * 0.01;
  if (compR > 0 && tl < 9) warnings.push('Vehicle Computers require TL 9+.');
  else if (compR > 0 && compR > tl - 8) warnings.push(`Computer Rating ${compR} exceeds TL ${tl} max (Rating ${tl - 8}).`);

  // Sensors, Comms & ECM (VDS pp. 86–87, 153 exact tables)
  const s1 = sensorR1Base(tl);
  const sensR = Math.max(0, Math.round(inp.sensorRating || 0));
  const arcMult = inp.sensorArc === 360 ? 4 : inp.sensorArc === 60 ? 2 : 1;
  const sensScale = sensR > 0 ? Math.pow(16, sensR - 1) * arcMult : 0;
  const sensMassKg = s1.kg * sensScale;
  const sensVolM3 = sensMassKg / 1000;
  const sensKw = s1.kw * sensScale * (inp.sensorPassive ? 0.1 : 1.0);
  const sensCost = sensMassKg * 10 * (inp.sensorPassive ? 2.0 : 1.0);
  if (sensR > 0 && tl < 9) warnings.push('Active electronic sensors require TL 9+.');

  // Comms (VDS p. 87 & 153: ×0.10 mass/cost, ×0.01 power of active sensor table; ×2 Cr if encrypted)
  const commR = Math.max(0, Math.round(inp.commsRating || 0));
  const commScale = commR > 0 ? Math.pow(16, commR - 1) : 0;
  const commMassKg = s1.kg * commScale * 0.1;
  const commVolM3 = commMassKg / 1000;
  const commKw = s1.kw * commScale * 0.01;
  const commCost = commMassKg * 10 * (inp.commsEncrypted ? 2 : 1);

  // ECM (VDS p. 86 & 153: "target illumination only" sensor = ×0.20 mass/power/cost)
  const ecmR = Math.max(0, Math.round(inp.ecmRating || 0));
  const ecmScale = ecmR > 0 ? Math.pow(16, ecmR - 1) : 0;
  const ecmMassKg = s1.kg * ecmScale * 0.2;
  const ecmVolM3 = ecmMassKg / 1000;
  const ecmKw = s1.kw * ecmScale * 0.2;
  const ecmCost = ecmMassKg * 10;

  // Additional VDS pp. 32, 65-75 Accessories & Artificial Gravity
  const artGravM3 = Math.max(0, inp.artGravM3 || 0);
  const artGravG = artGravM3 > 0 ? Math.max(0.1, inp.artGravG || 1.0) : 0;
  if (artGravM3 > 0 && tl < 13) warnings.push('Artificial Gravity Decks normally require TL 13+ (VDS p. 32).');
  const artGravKw = artGravM3 > 0 ? 10 * (artGravM3 / 100) * artGravG * artGravG : 0;
  const artGravMassKg = artGravM3 > 0 ? Math.max(10, (artGravM3 / 100) * 100) : 0;
  const artGravVolM3 = artGravMassKg / 1000;
  const artGravCost = artGravMassKg * 100;

  const opulenceIdx = Math.max(0, Math.min(3, Math.round(inp.opulence || 0)));
  const opulenceMult = [1, 2, 5, 10][opulenceIdx];
  const opulenceExtraCost = (seatsCost + quartersCost + customRoomsCost) * (opulenceMult - 1);

  const headlightsMassKg = inp.headlights ? 20 : 0;
  const headlightsCost = inp.headlights ? 100 : 0;
  const headlightsKw = inp.headlights ? 0.5 : 0;

  const smokeCount = Math.max(0, Math.round(inp.smokeDischargers || 0));
  const smokeMassKg = smokeCount * 10;
  const smokeVolM3 = smokeCount * 0.02;
  const smokeCost = smokeCount * 250;

  const hardpointKg = Math.max(0, inp.hardpointKg || 0);
  const hardpointStructKg = hardpointKg * 0.1;
  const hardpointCost = hardpointStructKg * 10;

  const hangarM3 = Math.max(0, inp.hangarM3 || 0);
  const hangarMassKg = hangarM3 * 50;
  const hangarCost = hangarM3 * 200;

  const craneKg = Math.max(0, inp.craneKg || 0);
  const craneMassKg = craneKg * 0.05;
  const craneVolM3 = craneMassKg / 1000;
  const craneCost = craneMassKg * 20;

  const snorkelMassKg = inp.snorkelOrProbe ? 50 : 0;
  const snorkelCost = inp.snorkelOrProbe ? 500 : 0;

  const foodDays = Math.max(0, Math.round(inp.foodPersonDays || 0));
  const foodMassKg = foodDays * 1.0;
  const foodVolM3 = foodDays * 0.002;
  const foodCost = foodDays * 5;

  const secSysMassKg = inp.securitySystem ? 10 : 0;
  const secSysVolM3 = inp.securitySystem ? 0.01 : 0;
  const secSysCost = inp.securitySystem ? 1000 : 0;

  const extraAccMassKg =
    artGravMassKg +
    headlightsMassKg +
    smokeMassKg +
    hardpointStructKg +
    hangarMassKg +
    craneMassKg +
    snorkelMassKg +
    foodMassKg +
    secSysMassKg;
  const extraAccVolM3 = artGravVolM3 + smokeVolM3 + hangarM3 + craneVolM3 + foodVolM3 + secSysVolM3;
  const extraAccCost =
    artGravCost +
    opulenceExtraCost +
    headlightsCost +
    smokeCost +
    hardpointCost +
    hangarCost +
    craneCost +
    snorkelCost +
    foodCost +
    secSysCost;
  const extraAccKw = artGravKw + headlightsKw;

  // Force Fields (T-babble VDS p. 67 & p. 88 Q1: 100kg, 0.1m³, 10kCr, TL³/10 kW per 1m² at AV=TL²; max ×5 AV)
  const ffAv = Math.max(0, inp.forceFieldAv || 0);
  const ffBaseAv = tl * tl;
  const ffRatio = ffAv > 0 ? ffAv / ffBaseAv : 0;
  if (ffAv > ffBaseAv * 5) {
    warnings.push(`Force Field AV ${ffAv} exceeds TL ${tl} max (${ffBaseAv * 5} = 5×TL²).`);
  }
  const ffSizeFactor = ffAv > 0 ? totalSurfaceM2 * Math.min(1, ffRatio) : 0;
  const ffPowerFactor = ffAv > 0 ? totalSurfaceM2 * ffRatio : 0;
  const ffMassKg = ffSizeFactor * 100;
  const ffVolM3 = ffSizeFactor * 0.1;
  const ffCost = ffPowerFactor * 10000;
  const ffKw = ffPowerFactor * (Math.pow(tl, 3) / 10);

  // Manipulator Arms (VDS p. 74: 10 Cr/kg)
  const manipMassKg = Math.max(0, inp.manipulatorKg || 0);
  const manipVolM3 = manipMassKg / 1000;
  const manipCost = manipMassKg * 10;

  // Quick Vehicle Weapon Builder (VDS pp. 89–90 exact mass, volume multipliers, ammo & energy bank)
  const qwCount = Math.max(0, Math.round(inp.qwCount || 0));
  const qwKind = inp.qwKind || 'conv';
  let qwMassEach = 0;
  let qwAmmoEachKg = 0;
  let qwVolTotal = 0;
  let qwCostTotal = 0;
  let qwEnergyKwPerShot = 0;
  let qwBankMassKg = 0;
  let qwAmmoMassTotal = 0;
  let qwAmmoVolTotal = 0;
  if (qwCount > 0) {
    const qDv = Math.max(1, inp.qwDv || 10);
    const qRm = Math.max(0, inp.qwRm || 4);
    const qRof = Math.max(0.1, inp.qwRof || 1);
    const qRel = Math.max(0.1, inp.qwReload || 1);
    const qShots = Math.max(0, Math.round(inp.qwAmmoShots || 0));
    const kindMults: Record<string, { wVol: number; aVol: number; isEnergy: boolean }> = {
      conv:    { wVol: 1, aVol: 1, isEnergy: false },
      siege:   { wVol: 2, aVol: 2, isEnergy: false },
      laser:   { wVol: 2, aVol: 2, isEnergy: true },
      railgun: { wVol: 1, aVol: 2, isEnergy: true },
      pb:      { wVol: 2, aVol: 3, isEnergy: true },
      rocket:  { wVol: 4, aVol: 4, isEnergy: false },
    };
    const km = kindMults[qwKind] || kindMults.conv;
    const baseGunMass =
      (Math.pow(9 / tl, 4) * Math.pow(qDv, 1.8) * Math.pow(qRm + 1, 0.9) * Math.pow(qRof, 0.4) * Math.pow(1 / qRel, 0.1)) /
        (Math.pow(tl, 0.4) * 100) +
      qDv / tl;
    qwMassEach = baseGunMass;
    qwAmmoEachKg =
      qwKind === 'rocket'
        ? baseGunMass / 20
        : Math.pow(qDv, 1.8) * Math.pow(9 / tl, 4) * Math.pow(qRm + 1, 0.5) * 0.00015;
    if (km.isEnergy) {
      // VDS p. 90: energy weapon draws DV^2 * 10 W per shot; high-density bank TL13+ = (TL-12)*125k Ws/kg, else (TL-7)*400 Ws/kg
      qwEnergyKwPerShot = (qDv * qDv * 10) / 1000;
      const wsPerKg = tl >= 13 ? (tl - 12) * 125000 : Math.max(400, (tl - 7) * 400);
      qwBankMassKg = ((qwEnergyKwPerShot * 1000) / wsPerKg) * Math.max(1, qRof) * qwCount;
    }
    qwAmmoMassTotal = qwKind === 'laser' || qwKind === 'pb' ? 0 : qwAmmoEachKg * qShots * qwCount;
    qwAmmoVolTotal = (qwAmmoMassTotal / 1000) * km.aVol;
    qwVolTotal = ((qwMassEach * qwCount) / 1000) * km.wVol + qwAmmoVolTotal + qwBankMassKg / 1000;
    qwCostTotal = qwMassEach * qwCount * 100 + qwBankMassKg * 100;
  }

  const totalWeapMassKg = Math.max(0, inp.weaponsKg || 0) + qwMassEach * qwCount + qwAmmoMassTotal + qwBankMassKg;
  const totalWeapVolM3 = Math.max(0, inp.weaponsM3 || 0) + qwVolTotal;
  const totalWeapCost = Math.max(0, inp.weaponsCost || 0) + qwCostTotal;

  const cargoMassKg = Math.max(0, inp.cargoKg || 0);
  const cargoVolM3 = Math.max(0, inp.cargoM3 || 0);
  const extCargoKg = Math.max(0, inp.extCargoKg || 0);

  // Gravity Compensators (VDS p. 126 T-babble TL13+: 50 kg, 50,000 Cr, 5 kW per G per 10 m³ inhabited volume, min 1 unit)
  const gravCompG = Math.max(0, Math.round(inp.gravCompG || 0));
  if (gravCompG > 0 && tl < 13) warnings.push('Gravity Compensators normally require TL 13+ (VDS p. 126).');
  const gravCompUnits = gravCompG > 0 ? gravCompG * Math.max(1, inhabitedVolM3 / 10) : 0;
  const gravCompMassKg = gravCompUnits * 50;
  const gravCompVolM3 = gravCompMassKg / 1000;
  const gravCompCost = gravCompUnits * 50000;
  const gravCompKw = gravCompUnits * 5;

  // Remote Drone / AI Autonomy Link (VDS p. 74)
  const remoteMode = inp.remoteControl || 'crewed';
  let remoteLinkMassKg = 0;
  let remoteLinkVolM3 = 0;
  let remoteLinkCost = 0;
  let remoteLinkKw = 0;
  if (remoteMode === 'remote_drone') {
    remoteLinkMassKg = 10;
    remoteLinkVolM3 = 0.01;
    remoteLinkCost = 2000;
    remoteLinkKw = 0.2;
    if (commR < 1) warnings.push('Remote-Controlled Drone requires at least Comms Rating 1 (VDS p. 74).');
  } else if (remoteMode === 'ai_autonomous') {
    remoteLinkMassKg = 15;
    remoteLinkVolM3 = 0.015;
    remoteLinkCost = 5000;
    remoteLinkKw = 0.5;
    if (compR < 1) warnings.push('AI / Autonomous Drone requires at least Computer Rating 1 (VDS p. 74).');
  } else if (inp.crew <= 0 && inp.passengers <= 0) {
    warnings.push('Vehicle has 0 crew — switch Crew / Control Mode to Remote Drone or AI Autonomous, or add at least 1 crew.');
  }

  // External Radiator Panels & Thermal Heat Sinks (VDS p. 24)
  const extRadiatorM2 = Math.max(0, inp.extRadiatorM2 || 0);
  const extRadMassKg = extRadiatorM2 * 5;
  const extRadCost = extRadiatorM2 * 50;
  const heatSinkKg = Math.max(0, inp.heatSinkKg || 0);
  const heatSinkVolM3 = heatSinkKg / 2000;
  const heatSinkCost = heatSinkKg * 10;
  const heatSinkCapacityKws = heatSinkKg * tl * 10; // TL × 10,000 Ws/kg = TL × 10 kWs/kg

  // Auxiliary / Secondary Power Plant (VDS pp. 18, 125)
  let auxPlantKwOut = 0;
  let auxPlantElecKw = 0;
  let auxPlantMassKg = 0;
  let auxPlantVolM3 = 0;
  let auxPlantCost = 0;
  let auxFuelMassKg = 0;
  let auxFuelVolM3 = 0;
  let auxFuelCost = 0;
  let auxPlantRadM2 = 0;
  let auxPlantAv = 0;
  let auxGenMassKg = 0;
  if (inp.auxPlantEnabled && (inp.auxPowerKw || 0) > 0) {
    const apTier = PLANT_TIERS.find((p) => p.id === inp.auxPlantTier) || PLANT_TIERS[1];
    const apSp = SPECIAL_PLANT_OPTS.find((s) => s.id === inp.auxSpecialPlant) || SPECIAL_PLANT_OPTS[0];
    const apFuel = FUEL_TYPES.find((f) => f.id === inp.auxFuelType) || FUEL_TYPES[2];
    if (tl < apSp.minTl) warnings.push(`Auxiliary ${apSp.label} normally requires TL ${apSp.minTl}+.`);
    if ((apSp.id === 'fission' || apSp.id === 'fusion' || apSp.id === 'antimatter') && apTier.id === 'biologic') {
      warnings.push('Auxiliary Fission, Fusion, and Antimatter plants cannot use the Biologic power plant tier.');
    }
    auxPlantKwOut = Math.max(0.1, inp.auxPowerKw);
    const apEffTl = apTier.fixedTl1 ? 1 : tl;
    const apWkg = apEffTl * apEffTl * apTier.mult;
    if (apSp.id === 'solar') {
      const sa = (auxPlantKwOut * 1000) / Math.max(1, 2 * tl * tl);
      auxPlantMassKg = sa * 10;
      auxPlantVolM3 = auxPlantMassKg / 2000;
      auxPlantCost = sa * 500;
    } else {
      auxPlantMassKg = (auxPlantKwOut * 1000) / Math.max(1, apWkg);
      auxPlantVolM3 = auxPlantMassKg / (inp.plantCramped ? 2000 : 1000);
      auxPlantCost = auxPlantMassKg * apTier.costPerKg;
      const apEnd = Math.max(0, inp.auxEnduranceH || 0);
      if (apSp.id === 'battery') {
        const bWh = (0.004 * Math.pow(tl, 4)) / Math.max(0.01, apFuel.consMult);
        auxFuelMassKg = ((auxPlantKwOut * 1000) / Math.max(0.001, bWh)) * apEnd;
        auxFuelVolM3 = auxFuelMassKg / 1000;
      } else if (apSp.id !== 'sails') {
        const fHr = auxPlantMassKg * apTier.fuelPerKgHr * apFuel.consMult * apSp.consMult;
        auxFuelMassKg = fHr * apEnd;
        auxFuelVolM3 = auxFuelMassKg / apFuel.densityKgM3;
      }
      auxFuelCost = (auxFuelMassKg / 1000) * apFuel.costPerTon * apSp.costMult;
    }
    if (inp.auxHasGenerator) {
      // VDS p. 18: Electrical generator ×0.8 efficiency, 25/TL kg/kW, 5 Cr/kg
      auxGenMassKg = (auxPlantKwOut * 25) / tl;
      auxPlantElecKw = auxPlantKwOut * 0.8;
      auxPlantMassKg += auxGenMassKg;
      auxPlantVolM3 += auxGenMassKg / 1000;
      auxPlantCost += auxGenMassKg * 5;
    } else {
      auxPlantElecKw = auxPlantKwOut;
    }
    auxPlantRadM2 = ((auxPlantKwOut * 10) / Math.pow(tl, 3)) * medium.radMult;
    auxPlantAv = Math.ceil(Math.cbrt(Math.max(0.001, auxPlantKwOut)) / (apTier.mult * 0.25)) + 1;
  }

  const auxKw = climateKw + lsKw + compKw + sensKw + commKw + ecmKw + ffKw + gravCompKw + remoteLinkKw + customRoomsKw + extraAccKw;

  // 3. Armor & Transparent Windows/Viewports Calculations (VDS pp. 48–52, 150 + Errata p. 62 Q1 minimum 5mm cost)
  const armorEffTl = Math.max(1, tl + Math.min(0, Math.round(inp.armorTlOffset || 0)));
  const armorOutdatedDisc = Math.max(0.1, 1 - 0.2 * Math.max(0, tl - armorEffTl));
  const armorAvPer10mm = inp.structAsArmor ? vdsStructAv10mm(armorEffTl) : vdsArmorAv10mm(armorEffTl);
  const armorBaseCostMod = inp.structAsArmor ? 0.25 : 1.0;

  const avF = Math.max(0, inp.avF || 0);
  const avS = Math.max(0, inp.avS || 0);
  const avR = Math.max(0, inp.avR || 0);
  const avT = Math.max(0, inp.avT || 0);
  const avB = Math.max(0, inp.avB || 0);
  const avTur = inp.turret > 0 ? Math.max(0, inp.avTurret || 0) : 0;

  const faceArmorStats = (av: number, areaM2: number) => {
    if (av <= 0 || areaM2 <= 0) return { massKg: 0, volM3: 0, cost: 0, thickMm: 0 };
    const units10mm = av / Math.max(1, armorAvPer10mm);
    // Official VDS Errata p. 62 Q1: minimum armor panel cost is for 5mm composite equiv (0.5 units of 10mm)
    const costUnits10mm = Math.max(0.5, units10mm);
    const thickM = units10mm * 0.01 * armorMat.thickMult;
    const massKg = units10mm * 50 * armorMat.massMult * areaM2;
    const volM3 = thickM * areaM2;
    const cost = costUnits10mm * 500 * armorMat.costMult * armorBaseCostMod * armorOutdatedDisc * areaM2;
    return { massKg, volM3, cost, thickMm: thickM * 1000 };
  };

  const af = faceArmorStats(avF, areaF);
  const as = faceArmorStats(avS, 2 * areaSOne);
  const ar = faceArmorStats(avR, areaR);
  const at = faceArmorStats(avT, areaT);
  const ab = faceArmorStats(avB, areaB);
  const atur = faceArmorStats(avTur, turAreaM2);

  // Windows / Canopy / Viewports (Transparent Armor: ×3.0 thick, ×1.4 mass, ×4.0 Cr vs Composite, VDS pp. 48–50)
  const visCfg: VehicleVisualConfig = inp.visualCfg || { enginePos: 'rear', windowZone: 'front', loadedLabel: 'Loaded Space' };
  const windowZone = visCfg.windowZone || 'front';
  const reqWinArea = Math.max(0, inp.windowAreaM2 || 0);
  const windowAreaM2 = Math.min(reqWinArea, hullAreaM2 * 0.75);
  if (reqWinArea > hullAreaM2 * 0.75) {
    warnings.push(`Window area (${r(reqWinArea, 1)} m²) capped at 75% of hull surface (${r(windowAreaM2, 1)} m²).`);
  }
  const windowAv = windowAreaM2 > 0 ? Math.max(0, inp.windowAv || 0) : 0;
  let winMassKg = 0;
  let winVolM3 = 0;
  let winCost = 0;
  let winThickMm = 0;
  let displacedOpaqueMassKg = 0;
  let displacedOpaqueVolM3 = 0;
  let displacedOpaqueCost = 0;
  if (windowAreaM2 > 0) {
    // Unarmored glazing (windowAv === 0) defaults to ~6mm safety glass; Armored uses VDS Transparent Armor AV rate (armor-grade, never halved)
    const winAvPer10mm = vdsArmorAv10mm(armorEffTl);
    const winUnits10mm = windowAv > 0 ? windowAv / Math.max(1, winAvPer10mm) : 0.2;
    const winCostUnits10mm = windowAv > 0 ? Math.max(0.5, winUnits10mm) : 0.1;
    const winThickM = winUnits10mm * 0.01 * 3.0;
    winThickMm = winThickM * 1000;
    winMassKg = winUnits10mm * 50 * 1.4 * windowAreaM2;
    winVolM3 = winThickM * windowAreaM2;
    winCost = winCostUnits10mm * 500 * 4.0 * armorOutdatedDisc * windowAreaM2;

    // Subtract displaced opaque skin armor replaced by window cutout in the chosen placement zone
    const zoneArea =
      windowZone === 'front'
        ? areaF
        : windowZone === 'canopy'
          ? areaF + areaT
          : windowZone === 'sides'
            ? 2 * areaSOne
            : hullAreaM2;
    const zoneAvgAv =
      windowZone === 'front'
        ? avF
        : windowZone === 'canopy'
          ? (avF * areaF + avT * areaT) / Math.max(0.01, areaF + areaT)
          : windowZone === 'sides'
            ? avS
            : (avF * areaF + avS * 2 * areaSOne + avR * areaR + avT * areaT + avB * areaB) / Math.max(0.01, hullAreaM2);
    const dispArea = Math.min(windowAreaM2, zoneArea);
    if (zoneAvgAv > 0 && dispArea > 0) {
      const disp = faceArmorStats(zoneAvgAv, dispArea);
      displacedOpaqueMassKg = disp.massKg;
      displacedOpaqueVolM3 = disp.volM3;
      displacedOpaqueCost = disp.cost;
    }
  }

  const hardenedCostMult = inp.hardened === 2 ? 4 : inp.hardened === 1 ? 2 : 1;
  const specialArmorCostMult = inp.specialArmor === 'sp' ? 3 : inp.specialArmor === 'era' ? 1.5 : 1;
  const specialArmorMassMult = inp.specialArmor === 'era' ? 1.2 : 1.0;
  const superPlasticCostMult = inp.superPlastic ? 3 : 1;
  const stealthLvlClamped = Math.max(0, Math.min(4, Math.round(inp.stealthLevel || 0)));
  const maxTlStealth = Math.max(0, tl - 9);
  if (stealthLvlClamped > maxTlStealth) {
    warnings.push(`Stealth Level ${stealthLvlClamped} exceeds TL ${tl} max vs TL9 radar (max ${maxTlStealth} = TL − 9, VDS p. 59).`);
  }
  const stealthCostMult = Math.pow(2, stealthLvlClamped);

  // Radiation Abatement Armor (VDS p. 50: stops 2×AV rads/hr vs normal floor(AV/2); composite mass/vol, ×2 cost)
  const radAbateAv = Math.max(0, inp.radAbatementAv || 0);
  const radUnits10mm = radAbateAv > 0 ? radAbateAv / Math.max(1, vdsArmorAv10mm(armorEffTl)) : 0;
  const radMassKg = radUnits10mm * 50 * hullAreaM2;
  const radVolM3 = radUnits10mm * 0.01 * hullAreaM2;
  const radCost = radAbateAv > 0 ? Math.max(0.5, radUnits10mm) * 500 * 2.0 * armorOutdatedDisc * hullAreaM2 : 0;

  // Battering Ram (VDS p. 51: extra front armor over 0.5× front area; retrofit adds +ramMass structure mass)
  const ramAv = Math.max(0, inp.ramAv || 0);
  const ramAreaM2 = ramAv > 0 ? areaF * 0.5 : 0;
  const ramStats = faceArmorStats(ramAv, ramAreaM2);
  const ramExtraStructKg = ramAv > 0 && inp.ramRetrofit ? ramStats.massKg : 0;
  const ramPunctureAreaM2 = areaF * 0.1;

  // Rigid LTA Airship mandatory AV 1 envelope armor (VDS p. 40)
  const ltaHullType = inp.ltaHullType || 'none';
  const rigidEnvStats = ltaHullType === 'rigid' ? faceArmorStats(1, hullAreaM2) : { massKg: 0, volM3: 0, cost: 0, thickMm: 0 };

  // Spoilers (VDS p. 59: max 0.5× top area; mass/cost = top armor equiv)
  const spoilerAreaM2 = Math.min(areaT * 0.5, Math.max(0, inp.spoilerAreaM2 || 0));
  const spoilerStats = spoilerAreaM2 > 0 ? faceArmorStats(Math.max(1, avT), spoilerAreaM2) : { massKg: 0, volM3: 0, cost: 0, thickMm: 0 };

  const rawOpaqueMassKg =
    Math.max(0, af.massKg + as.massKg + ar.massKg + at.massKg + ab.massKg - displacedOpaqueMassKg) +
    atur.massKg +
    ramStats.massKg +
    rigidEnvStats.massKg +
    spoilerStats.massKg;
  const rawOpaqueVolM3 =
    Math.max(0, af.volM3 + as.volM3 + ar.volM3 + at.volM3 + ab.volM3 - displacedOpaqueVolM3) +
    atur.volM3 +
    ramStats.volM3 +
    rigidEnvStats.volM3;
  const rawOpaqueCost =
    Math.max(0, af.cost + as.cost + ar.cost + at.cost + ab.cost - displacedOpaqueCost) +
    atur.cost +
    ramStats.cost +
    rigidEnvStats.cost +
    spoilerStats.cost;

  const armorMassKg = (rawOpaqueMassKg + winMassKg) * specialArmorMassMult + radMassKg;
  const armorVolM3 = (rawOpaqueVolM3 + winVolM3) * specialArmorMassMult + radVolM3;
  const armorCost =
    (rawOpaqueCost + winCost) *
      strm.armorCostMult *
      hardenedCostMult *
      specialArmorCostMult *
      superPlasticCostMult *
      stealthCostMult +
    radCost;

  const effAv = {
    F: Math.round(avF * slopeDef.mult),
    S: Math.round(avS * (inp.slope >= 30 ? Math.min(1.3, slopeDef.mult) : 1)),
    R: Math.round(avR),
    T: Math.round(avT),
    B: Math.round(avB),
    turret: Math.round(avTur * slopeDef.mult),
  };

  // 4. Iterative Solve for Structure, Power Plant, Power Train, Wings & Total Mass (10 passes → exact convergence)
  const isBioBred = inp.specialPlant === 'bio_bred';
  const isUndead = inp.specialPlant === 'undead';
  const isMagicPlant = inp.specialPlant === 'magic';
  const plantEffTl = (basePlant.fixedTl1 || isBioBred || isUndead ? 1 : tl) + (inp.plantTweak ? 1 : 0);
  const effPlantMult = isBioBred ? 13 : effPlant.mult;
  const wattsPerKg = plantEffTl * plantEffTl * effPlantMult;

  const structEffTl = Math.max(1, tl + Math.min(0, Math.round(inp.structTlOffset || 0)));
  const structOutdatedDisc = Math.max(0.1, 1 - 0.2 * Math.max(0, tl - structEffTl));
  const structAvPer10mm = inp.armorAsStruct ? vdsArmorAv10mm(structEffTl) : vdsStructAv10mm(structEffTl);
  const structArmorModeCost = inp.armorAsStruct ? 4.0 : 1.0;

  const suspRating = Math.max(0, drive.defRating + (inp.suspShift || 0));

  let estTotalMassKg = Math.max(
    500,
    armorMassKg +
      peopleMassKg +
      seatsMassKg +
      quartersMassKg +
      customRoomsMassKg +
      loadedSpaceKg +
      cargoMassKg +
      totalWeapMassKg +
      totalGrossVolM3 * 180
  );

  let reqStructAv = 2;
  let actualStructAv = 2;
  let structWaived = false;
  let structMassKg = 0;
  let structVolM3 = 0;
  let structCost = 0;
  let wingAreaM2 = 0;
  let wingMassKg = 0;
  let wingCost = 0;
  let outputKw = 0;
  let plantMassKg = 0;
  let plantVolM3 = 0;
  let plantCost = 0;
  let fuelMassKg = 0;
  let fuelVolM3 = 0;
  let fuelCost = 0;
  let fuelKgPerHrFull = 0;
  let fuelKgPerHr = 0;
  let batteryWhPerKg = 0;
  let ptMassKg = 0;
  let ptVolM3 = 0;
  let ptCost = 0;
  let ptCostPerKg = 5;
  let jumpMassKg = 0;
  let jumpVolM3 = 0;
  let jumpCost = 0;
  let jumpKw = 0;
  let stabMassKg = 0;
  let stabVolM3 = 0;
  let stabCost = 0;
  let maintMassKg = 0;
  let maintVolM3 = 0;
  let maintCost = 0;
  let towHitchMassKg = 0;
  let towHitchVolM3 = 0;
  let towHitchCost = 0;
  let effTowRatingKg = 0;
  let hoverLiftKw = 0;
  let topMs = 0;
  let deltaVMs = 0;
  let halfFuelTransitMs = 0;
  let veMs = 0;
  let accelMs2 = 0;
  let decelMs2 = 0;
  let turnMode = 5;
  let secondaryTurnMode = 0;
  let isp = 0;
  let maxReactMult = 0;
  let usedReactMult = 0;
  let reactFuelKgSec = 0;
  let reactThrustKg = 0;
  let heliVertAccel = 0;
  let agOneGNetMs2 = 0;
  const G0 = 9.80665;

  const hitchDef = TOW_HITCH_OPTS.find((h) => h.id === inp.towHitch) || TOW_HITCH_OPTS[0];
  const towedMassKg = Math.max(0, inp.towedMassKg || 0);
  const effWingConfig =
    inp.wingConfig && inp.wingConfig !== 'standard'
      ? inp.wingConfig
      : inp.foldingWings
        ? 'folding'
        : 'standard';
  const marineHull = inp.marineHull || 'displacement';
  const landingGear = inp.landingGear || 'none';
  const fuelTankArmor = inp.fuelTankArmor || 'standard';
  const jumpSharesMain = inp.jumpSharesMainPower !== false; // VDS p. 35 default true
  const ltaGas = inp.ltaGas || 'none';
  // Effective streamlining step for aerodynamic/hydrodynamic drag (external cargo, fixed gear/floats, or exposed saddle riders)
  const extDragPenalty =
    (extCargoKg > 0 ? 1 : 0) +
    (landingGear === 'fixed' || landingGear === 'floats' ? 1 : 0);
  const rawEffStrmIdx = Math.max(0, strm.id - extDragPenalty);
  const effStrmIdx = isExternalSeating && people > 0 ? Math.min(rawEffStrmIdx, 2) : rawEffStrmIdx;

  let fuelTankExtraMassKg = 0;
  let fuelTankExtraCost = 0;
  let gearMassKg = 0;
  let gearVolM3 = 0;
  let gearCost = 0;
  let motiveKw = 0;

  let boosterAccelMs2 = 0;
  let boosterDeltaV = 0;
  let boosterBurnSec = 0;
  let secTopMs = 0;
  let secAccelMs2 = 0;
  const boosterFuelKg = inp.secondaryDrive === 'reaction_booster' ? Math.max(0, inp.boosterFuelKg || 0) : 0;
  const boosterFuelVolM3 = boosterFuelKg / Math.max(100, fuelDef.densityKgM3);

  const fixedMassKg =
    armorMassKg +
    peopleMassKg +
    seatsMassKg +
    quartersMassKg +
    customRoomsMassKg +
    loadedSpaceKg +
    climateMassKg +
    lsMassKg +
    escMassKg +
    disasterMassKg +
    gravCompMassKg +
    remoteLinkMassKg +
    extRadMassKg +
    heatSinkKg +
    compMassKg +
    sensMassKg +
    commMassKg +
    ecmMassKg +
    ffMassKg +
    manipMassKg +
    extraAccMassKg +
    ramExtraStructKg +
    totalWeapMassKg +
    cargoMassKg +
    extCargoKg +
    auxPlantMassKg +
    auxFuelMassKg +
    boosterFuelKg;

  const redLvl = Math.max(0, Math.min(3, Math.round(inp.redundancy || 0)));
  const plantCount = Math.max(1, Math.round(inp.plantCount || 1));
  let jumpPulseBankKg = 0;
  let spoilerPushKg = 0;
  let spoilerDragKw = 0;
  let earthborerMs = 0;
  let effDriveKw = 0;
  let waterlineBelowFrac = 0;
  let waterlineArmorDeltaKg = 0;
  let waterlineArmorDeltaVol = 0;
  let waterlineArmorDeltaCost = 0;

  for (let iter = 0; iter < 10; iter++) {
    // Power output (if 0 = auto, target clean VDS ratio by drive type)
    batteryWhPerKg = 0;
    if (inp.specialPlant === 'sails' || inp.specialPlant === 'windmill') {
      // Official VDS p. 22 & p. 132: 2 kg/m², Durable(2)/Normal(4)/Enhanced(6) × TL² W/kg at max wind 2×TL m/s
      const sa = Math.max(10, inp.sailOrSolarM2 || L * L * 1.2);
      const sailMult = basePlant.mult <= 2 ? 2 : basePlant.mult <= 4 ? 4 : 6;
      plantMassKg = sa * 2;
      outputKw = (plantMassKg * tl * tl * sailMult) / 1000;
      plantVolM3 = 0; // external sails / rotor
      plantCost = plantMassKg * basePlant.costPerKg * (inp.specialPlant === 'windmill' ? 2 : 1);
      fuelKgPerHrFull = 0;
      fuelKgPerHr = 0;
    } else if (inp.specialPlant === 'solar') {
      // Official VDS p. 21 & p. 133: 10 kg/m², 0.2×TL² W/kg = 2×TL² W/m² (Durable), 50 Cr/kg = 500 Cr/m²
      const sa = Math.max(2, inp.sailOrSolarM2 || areaT);
      plantMassKg = sa * 10;
      outputKw = (sa * 2 * tl * tl) / 1000;
      plantVolM3 = plantMassKg / 2000;
      plantCost = sa * 500;
      fuelKgPerHrFull = 0;
      fuelKgPerHr = 0;
    } else if (inp.specialPlant === 'solar_sail') {
      // Official VDS p. 22: Solar Sail 10 W/km², mass = 1000 / (TL² × 20) tons/km² = 50,000 / TL² kg/km²
      const sailKm2 = Math.max(0.01, inp.sailOrSolarM2 || 1);
      plantMassKg = (50000 / (tl * tl)) * sailKm2;
      outputKw = (10 * sailKm2) / 1000;
      plantVolM3 = plantMassKg / 500;
      plantCost = plantMassKg * 100;
      fuelKgPerHrFull = 0;
      fuelKgPerHr = 0;
    } else {
      const autoKwPerTon =
        drive.id === 'jet' ? 500 :
        drive.id === 'air_prop' || drive.id === 'ornithopter' ? 200 :
        drive.id === 'thin_wingless' ? 120 :
        drive.id === 'heli' ? 350 :
        drive.id === 'reaction' ? 200 :
        drive.id === 'antigrav' ? 120 :
        drive.id === 'hover' ? 120 :
        drive.id === 'earthborer' ? 400 :
        drive.id === 'water_prop' ? 35 :
        drive.id === 'tracks' ? 20 : 50;

      const magicPowKw = isMagicPlant && (inp.magicPow || 0) > 0 ? Math.pow(inp.magicPow || 0, 2) : 0;
      const desiredKw = magicPowKw > 0 ? magicPowKw : inp.powerKw > 0 ? inp.powerKw : Math.max(10, (estTotalMassKg / 1000) * autoKwPerTon);
      outputKw = desiredKw;

      const basePlantMass = (outputKw * 1000) / Math.max(1, wattsPerKg);
      const hasAfterburner = inp.afterburner && (drive.id === 'jet' || drive.id === 'thin_wingless' || inp.secondaryDrive === 'jet' || inp.secondaryDrive === 'thin_wingless');
      const irBaffleMassMult = inp.irBaffles ? 1.1 : 1.0;
      const irBaffleCostMult = inp.irBaffles ? 1.5 : 1.0;
      plantMassKg = basePlantMass * (hasAfterburner ? 1.2 : 1.0) * irBaffleMassMult;
      plantVolM3 = plantMassKg / (inp.plantCramped ? 2000 : 1000);
      const durMult = Math.pow(2, inp.durabilityShift || 0);
      const specialPlantPriceMult = isBioBred ? 2 : isMagicPlant ? 10 : 1;
      plantCost =
        plantMassKg *
        basePlant.costPerKg *
        specialPlantPriceMult *
        (inp.plantBoost ? 1.5 : 1) *
        (inp.plantTweak ? 1.5 : 1) *
        durMult *
        irBaffleCostMult;

      // Fuel consumption (VDS pp. 14–15, 19–25, 130–133)
      if (inp.specialPlant === 'battery') {
        // Official VDS p. 15 & p. 133: Normal battery = 0.004 * TL^4 Wh/kg, divided by fuelDef.consMult
        batteryWhPerKg = (0.004 * Math.pow(tl, 4)) / Math.max(0.01, fuelDef.consMult);
        fuelKgPerHrFull = (outputKw * 1000) / Math.max(0.001, batteryWhPerKg);
        fuelKgPerHr = fuelKgPerHrFull * throt.fuelMult;
        isp = 0;
        reactFuelKgSec = 0;
        reactThrustKg = 0;
      } else {
        // VDS pp. 14–15 Multi-Fuel (25% lower-grade / 75% selected) & Stored Oxygen (×2 fuel as LOX)
        const fuelIdx = FUEL_TYPES.findIndex((f) => f.id === fuelDef.id);
        const lowerFuelDef = FUEL_TYPES[Math.max(0, fuelIdx - 1)] || fuelDef;
        const effFuelConsMult = inp.multiFuel ? fuelDef.consMult * 0.75 + lowerFuelDef.consMult * 0.25 : fuelDef.consMult;
        const loxMult = inp.storedOxygen && !isMagicPlant && inp.specialPlant !== 'fission' && inp.specialPlant !== 'fusion' && inp.specialPlant !== 'antimatter' ? 2.0 : 1.0;
        const baseFuelPerKgHr = effPlant.fuelPerKgHr * effFuelConsMult * spPlant.consMult * loxMult;
        if (drive.id === 'reaction') {
          // Official VDS pp. 19–20 & p. 131 Reaction Engine equations (including Hybrid Reaction Mass Dilution, VDS p. 20)
          const dilFrac =
            inp.specialPlant === 'fission' || inp.specialPlant === 'fusion' || inp.specialPlant === 'antimatter'
              ? Math.max(0, Math.min(0.99, (inp.reactDilutionPct || 0) / 100))
              : 0;
          const primFrac = 1 - dilFrac;
          const primaryIsp = (wattsPerKg / Math.max(1e-9, baseFuelPerKgHr)) * 0.013;
          // Diluent is cheap liquid hydrogen ("dangerous" chemical fuel: consMult 0.10, no nuclear special mult, VDS p. 20)
          const diluentFuelPerKgHr = effPlant.fuelPerKgHr * 0.10;
          const diluentIsp = (wattsPerKg / Math.max(1e-9, diluentFuelPerKgHr)) * 0.013;
          isp = primaryIsp * primFrac + diluentIsp * dilFrac;
          maxReactMult = reactionMaxFuelMult(tl);
          const rThrot = Math.max(0.0001, Math.min(1, (inp.reactThrottlePct || 100) / 100));
          usedReactMult = Math.max(1, maxReactMult * rThrot);
          const blendedFuelPerKgHr = baseFuelPerKgHr * primFrac + diluentFuelPerKgHr * dilFrac;
          reactFuelKgSec = (basePlantMass * blendedFuelPerKgHr * usedReactMult) / 3600;
          reactThrustKg = isp * reactFuelKgSec;
          fuelKgPerHrFull = reactFuelKgSec * 3600;
          fuelKgPerHr = fuelKgPerHrFull * throt.fuelMult;
        } else {
          isp = 0;
          maxReactMult = 0;
          usedReactMult = 0;
          reactFuelKgSec = 0;
          reactThrustKg = 0;
          fuelKgPerHrFull = basePlantMass * baseFuelPerKgHr;
          fuelKgPerHr = fuelKgPerHrFull * throt.fuelMult;
        }
      }
    }

    const endH = Math.max(0, inp.enduranceH || 0);
    fuelMassKg = fuelKgPerHr * endH;
    const fuelDens = inp.specialPlant === 'battery' ? 1000 : fuelDef.densityKgM3;
    const rawFuelVol = fuelMassKg / fuelDens;
    fuelVolM3 = inp.extFuel ? 0 : rawFuelVol;
    // Fuel Tank Protection (VDS p. 69: Self-sealing +10% tank mass / +50 Cr/m³, Armored +25% tank mass / +500 Cr/m³)
    if (fuelMassKg > 0 && fuelTankArmor === 'self_sealing') {
      fuelTankExtraMassKg = fuelMassKg * 0.1;
      fuelTankExtraCost = rawFuelVol * 50;
    } else if (fuelMassKg > 0 && fuelTankArmor === 'armored') {
      fuelTankExtraMassKg = fuelMassKg * 0.25;
      fuelTankExtraCost = rawFuelVol * 500;
    } else {
      fuelTankExtraMassKg = 0;
      fuelTankExtraCost = 0;
    }

    if (
      drive.id === 'reaction' &&
      (inp.specialPlant === 'fission' || inp.specialPlant === 'fusion' || inp.specialPlant === 'antimatter') &&
      (inp.reactDilutionPct || 0) > 0
    ) {
      const dilFrac = Math.max(0, Math.min(0.99, (inp.reactDilutionPct || 0) / 100));
      const primFrac = 1 - dilFrac;
      const basePrimaryRate = effPlant.fuelPerKgHr * fuelDef.consMult * spPlant.consMult * primFrac;
      const baseDiluentRate = effPlant.fuelPerKgHr * 0.10 * dilFrac;
      const totalRate = Math.max(1e-9, basePrimaryRate + baseDiluentRate);
      const primMassShare = basePrimaryRate / totalRate;
      const dilMassShare = baseDiluentRate / totalRate;
      // Diluent (liquid hydrogen) = dangerous fuel cost 9,000 Cr/ton (VDS p. 14 & p. 20)
      fuelCost =
        ((fuelMassKg * primMassShare) / 1000) * fuelDef.costPerTon * spPlant.costMult +
        ((fuelMassKg * dilMassShare) / 1000) * 9000;
    } else {
      const loxExtraCost = inp.storedOxygen && fuelMassKg > 0 ? ((fuelMassKg * 0.5) / 1000) * 9000 : 0;
      fuelCost = ((inp.storedOxygen ? fuelMassKg * 0.5 : fuelMassKg) / 1000) * fuelDef.costPerTon * spPlant.costMult + loxExtraCost;
    }

    // Power Train (VDS pp. 11, 29–35, 126–128)
    // Auxiliary power plant offsets auxKw (and jumpKw if jumpSharesMainPower === false)
    const activeJumpDrainKw = jumpSharesMain ? 0 : jumpKw;
    const netAuxLoadKw = Math.max(0, auxKw + activeJumpDrainKw - auxPlantElecKw);
    motiveKw = Math.max(0, outputKw - netAuxLoadKw);
    let basePtMass = (outputKw * drive.kgPerKwAtTl) / tl;
    if (drive.cat === 'land' && drive.id !== 'hover') {
      basePtMass *= suspShiftDef.massMult;
    }
    if (inp.muscleDrive) basePtMass *= 3;
    if (inp.wheelSkirts && (drive.id === 'wheels' || drive.id === 'tracks')) basePtMass *= 1.2;
    if (effWingConfig === 'vtol') basePtMass *= 1.25;
    if (drive.id === 'water_prop' && medium.id === 'interface') {
      if (marineHull === 'planing') basePtMass *= 1.05;
      else if (marineHull === 'hydrofoil') basePtMass *= 1.1;
    }

    // Secondary / Booster Power Train (VDS pp. 31, 126–127)
    let secPtMass = 0;
    const secKw = inp.secDriveKw > 0 ? Math.min(outputKw + auxPlantKwOut, inp.secDriveKw) : outputKw;
    if (inp.secondaryDrive === 'amphib') secPtMass = (secKw * 10) / tl;
    else if (inp.secondaryDrive === 'wheels') secPtMass = (secKw * 50) / tl;
    else if (inp.secondaryDrive === 'hover') secPtMass = (secKw * 30) / tl;
    else if (inp.secondaryDrive === 'antigrav') secPtMass = (secKw * 30) / tl;
    else if (inp.secondaryDrive === 'air_prop' || inp.secondaryDrive === 'jet' || inp.secondaryDrive === 'thin_wingless') secPtMass = (secKw * 30) / tl;
    else if (inp.secondaryDrive === 'reaction_booster') secPtMass = (secKw * 30) / tl;

    ptMassKg = basePtMass + secPtMass;
    // Antigrav density = 2,000 kg/m³ (VDS p. 31); normal PT = 500 kg/m³ (1,000 kg/m³ if cramped)
    ptVolM3 =
      (drive.id === 'antigrav' ? basePtMass / 2000 : basePtMass / (inp.ptCramped ? 1000 : 500)) +
      (inp.secondaryDrive === 'antigrav' ? secPtMass / 2000 : secPtMass / (inp.ptCramped ? 1000 : 500));
    ptCostPerKg = (drive.costPerKg + (inp.turnInPlace ? 2 : 0)) * (inp.muscleDrive ? 2 : 1);
    const secPtCostRate = inp.secondaryDrive === 'antigrav' ? 10 : 5;
    // Official VDS p. 11: Control quality cost multiplier applies to ENTIRE power train cost
    const heliBladeMult = drive.id === 'heli' ? Math.max(1, 1 + Math.max(0, (inp.rotorBlades || 4) - 2) * 0.5) : 1;
    const vtolCostMult = effWingConfig === 'vtol' ? 1.25 : 1.0;
    const hydroCostMult = drive.id === 'water_prop' && medium.id === 'interface' && marineHull === 'hydrofoil' ? 1.1 : 1.0;
    ptCost = (basePtMass * ptCostPerKg + secPtMass * secPtCostRate) * ctrl.costMult * heliBladeMult * vtolCostMult * hydroCostMult;

    // Jump Drive (VDS pp. 34–35: shipMass / TL, 3.33 kW/ton, 10 Cr/kg; optional 1-sec ×100 pulse storage bank)
    if (inp.jumpDrive) {
      jumpMassKg = estTotalMassKg / tl;
      jumpKw = (estTotalMassKg / 1000) * 3.33;
      if (inp.jumpPulse) {
        const pulseWatts = jumpKw * 1000 * 100; // 1-second ×100 pulse energy (J)
        const wsPerKg = tl >= 13 ? (tl - 12) * 125000 : Math.max(400, (tl - 7) * 400);
        jumpPulseBankKg = pulseWatts / wsPerKg;
        jumpMassKg += jumpPulseBankKg;
      } else {
        jumpPulseBankKg = 0;
      }
      jumpVolM3 = jumpMassKg / 1000;
      jumpCost = jumpMassKg * 10;
    } else {
      jumpMassKg = 0;
      jumpPulseBankKg = 0;
      jumpVolM3 = 0;
      jumpCost = 0;
      jumpKw = 0;
    }

    // Hovercraft Lift Power (VDS p. 33: (mass² / bottomArea) * 0.0004 kW MUST be subtracted before horizontal speed/accel)
    const m = Math.max(50, estTotalMassKg);
    if (drive.id === 'hover' || inp.secondaryDrive === 'hover') {
      hoverLiftKw = (m * m * 0.0004) / Math.max(0.5, areaB);
    } else {
      hoverLiftKw = 0;
    }

    // Waterline Armor Split adjustment (VDS p. 51: % below waterline = clamp(massTons / volM3, 0, 1))
    if (inp.waterlineSplit && (drive.id === 'water_prop' || medium.id === 'interface') && (inp.avBelowWater ?? -1) >= 0) {
      waterlineBelowFrac = Math.max(0, Math.min(1, (m / 1000) / Math.max(0.1, totalGrossVolM3)));
      const belowAv = Math.max(0, inp.avBelowWater || 0);
      const belowF = faceArmorStats(belowAv, areaF * waterlineBelowFrac);
      const belowS = faceArmorStats(belowAv, 2 * areaSOne * waterlineBelowFrac);
      const belowR = faceArmorStats(belowAv, areaR * waterlineBelowFrac);
      const origBelowMass = (af.massKg + as.massKg + ar.massKg) * waterlineBelowFrac;
      const origBelowVol = (af.volM3 + as.volM3 + ar.volM3) * waterlineBelowFrac;
      const origBelowCost = (af.cost + as.cost + ar.cost) * waterlineBelowFrac;
      waterlineArmorDeltaKg = (belowF.massKg + belowS.massKg + belowR.massKg - origBelowMass) * specialArmorMassMult;
      waterlineArmorDeltaVol = (belowF.volM3 + belowS.volM3 + belowR.volM3 - origBelowVol) * specialArmorMassMult;
      waterlineArmorDeltaCost =
        (belowF.cost + belowS.cost + belowR.cost - origBelowCost) *
        strm.armorCostMult *
        hardenedCostMult *
        specialArmorCostMult *
        superPlasticCostMult *
        stealthCostMult;
    } else {
      waterlineBelowFrac = 0;
      waterlineArmorDeltaKg = 0;
      waterlineArmorDeltaVol = 0;
      waterlineArmorDeltaCost = 0;
    }

    // Wings (VDS pp. 55–57, 151)
    const isFixedWing = drive.id === 'air_prop' || drive.id === 'jet';
    const hasAirSecondary = inp.secondaryDrive === 'air_prop' || inp.secondaryDrive === 'jet';
    wingAreaM2 = inp.wingAreaM2 > 0 ? inp.wingAreaM2 : isFixedWing || hasAirSecondary ? Math.max(6, estTotalMassKg / 320) : 0;
    const wingDragKw = wingAreaM2 > 0 ? wingAreaM2 * 2 : 0;

    // Spoilers (VDS p. 59: maxPushKg = unstreamlinedTopMs × spoilerArea; 50 W/kg drag, 2× subtracted from top-speed power)
    const preSpoilerDriveKw = Math.max(0, motiveKw - wingDragKw - (drive.id === 'hover' ? hoverLiftKw : 0));
    const unstreamTopEst = (Math.pow(Math.max(1, preSpoilerDriveKw * 1000) * m, 0.61) / m) * drive.topSpdMult * tlSpeedMult(tl);
    spoilerPushKg = spoilerAreaM2 > 0 ? unstreamTopEst * spoilerAreaM2 : 0;
    spoilerDragKw = spoilerPushKg > 0 ? (spoilerPushKg * 50 * 2) / 1000 : 0;

    // Speed, Accel, Decel, Turn Mode (VDS pp. 6–12, 31–33, 58–60, 128–129)
    effDriveKw = Math.max(0, preSpoilerDriveKw - spoilerDragKw);
    const powerW = effDriveKw * 1000;
    const gContact = Math.max(-3, Math.min(3, inp.groundContact || 0));
    const marineSpeedMult =
      drive.id === 'water_prop' && medium.id === 'interface'
        ? marineHull === 'hydrofoil'
          ? 1.5
          : marineHull === 'planing'
            ? 1.25
            : 1.0
        : 1.0;

    // Earthborer rock boring speed (VDS p. 33: 1 MW per 0.1 m/s per m² front area)
    earthborerMs = drive.id === 'earthborer' ? ((effDriveKw / 1000) * 0.1) / Math.max(0.1, areaF) : 0;

    heliVertAccel = 0;
    deltaVMs = 0;
    halfFuelTransitMs = 0;
    veMs = 0;
    const agAltOpt = ANTIGRAV_ALT_OPTS.find((a) => a.id === (inp.antigravAlt || 0)) || ANTIGRAV_ALT_OPTS[0];
    if (drive.id === 'reaction') {
      accelMs2 = (reactThrustKg / m) * 10;
      decelMs2 = accelMs2;
      const mZeroFuel = Math.max(1, m - fuelMassKg);
      const mHalfFuel = Math.max(1, m - 0.5 * fuelMassKg);
      veMs = isp * G0;
      deltaVMs = fuelMassKg > 0 && veMs > 0 ? veMs * Math.log(m / mZeroFuel) : 0;
      halfFuelTransitMs = fuelMassKg > 0 && veMs > 0 ? veMs * Math.log(m / mHalfFuel) : 0;
      if (medium.id === 'vacuum') {
        topMs = deltaVMs;
      } else {
        // Official CORPS VDS p. 7 & p. 53: Reaction engines have constant accel reduced ONLY by atmospheric streamlining drag
        // (-1 m/s² per dragDiv m/s); terminal atmospheric top speed occurs where drag == accel: Accel_m_s2 * dragDiv
        topMs = Math.max(0, accelMs2 * medium.dragDiv[effStrmIdx]);
      }
    } else if (drive.id === 'antigrav') {
      const baseAgAccel = Math.sqrt(Math.max(0, powerW) * m * 0.1) / (m * 0.5);
      const proxMult = agAltOpt.mult > 0 ? agAltOpt.mult : medium.id === 'vacuum' ? 1.0 : 4.0;
      const hoverSub = medium.id === 'vacuum' ? 0 : 10;
      agOneGNetMs2 = baseAgAccel * (agAltOpt.mult > 0 ? agAltOpt.mult : 4.0) - 10;
      accelMs2 = Math.max(0, baseAgAccel * proxMult - hoverSub);
      decelMs2 = Math.max(1, accelMs2);
      if (medium.id === 'vacuum') {
        // In vacuum there is no medium friction cap: continuous reactionless thrust builds Δv over endurance
        const endSec = Math.max(0, inp.enduranceH || 0) * 3600;
        deltaVMs = accelMs2 * endSec;
        halfFuelTransitMs = deltaVMs * 0.5;
        topMs = deltaVMs;
      } else {
        const rawTop = (Math.pow(Math.max(1, powerW) * m, 0.61) / m) * drive.topSpdMult * tlSpeedMult(tl);
        const dragLoss = Math.floor(rawTop / medium.dragDiv[effStrmIdx]);
        topMs = Math.max(0, rawTop - dragLoss);
      }
    } else {
      const rawTop =
        (Math.pow(Math.max(1, powerW) * m, 0.61) / m) *
        drive.topSpdMult *
        marineSpeedMult *
        tlSpeedMult(tl) *
        (inp.railDrive ? 2.0 : 1.0);
      const effStrmOrni = drive.id === 'ornithopter' ? Math.min(3, effStrmIdx) : effStrmIdx;
      const dragDiv = medium.dragDiv[effStrmOrni];
      const dragLoss = medium.id === 'vacuum' ? 0 : Math.floor(rawTop / dragDiv);
      const gSpdMod = drive.cat === 'land' && drive.id !== 'hover' ? -gContact : 0;
      topMs = Math.max(0, rawTop - dragLoss + gSpdMod);
      if (drive.id === 'heli') {
        const heliCap = Math.max(30, 300 - (inp.rotorTipVel || 200));
        topMs = Math.min(topMs, heliCap);
      } else if (drive.id === 'ornithopter') {
        // VDS p. 32: Ornithopters are strictly subsonic (<300 m/s)
        topMs = Math.min(topMs, 299);
      }
      if (ltaHullType === 'non_rigid') {
        // VDS p. 40: Non-rigid blimps capped at 2 × TL m/s
        topMs = Math.min(topMs, tl * 2);
      }
      accelMs2 = (Math.sqrt(Math.max(0, powerW) * m * 0.1) / (m * 0.5)) * drive.accelTransfer;
      if (ltaHullType === 'balloon') {
        accelMs2 = 1;
      }
      if (drive.id === 'heli') {
        heliVertAccel = accelMs2 * 2;
      }
      decelMs2 = Math.max(
        0.5,
        (20 / Math.pow(m, 0.2)) * drive.decelContact * drive.decelFric + (drive.cat === 'land' && drive.id !== 'hover' ? gContact : 0)
      );
    }

    // Secondary Drive / Reaction Booster Performance (VDS pp. 126–127)
    boosterAccelMs2 = 0;
    boosterDeltaV = 0;
    boosterBurnSec = 0;
    secTopMs = 0;
    secAccelMs2 = 0;
    if (inp.secondaryDrive === 'reaction_booster' && secKw > 0) {
      const bPlantMass = (secKw * 1000) / Math.max(1, wattsPerKg);
      const bFuelRateBase = effPlant.fuelPerKgHr * fuelDef.consMult * spPlant.consMult;
      const bIsp = (wattsPerKg / Math.max(1e-9, bFuelRateBase)) * 0.013;
      const bMaxMult = reactionMaxFuelMult(tl);
      const bUsedMult = Math.max(1, bMaxMult * Math.max(0.0001, Math.min(1, (inp.reactThrottlePct || 100) / 100)));
      const bKgSec = (bPlantMass * bFuelRateBase * bUsedMult) / 3600;
      const bThrustKg = bIsp * bKgSec;
      boosterAccelMs2 = (bThrustKg / m) * 10;
      boosterBurnSec = bKgSec > 0 ? boosterFuelKg / bKgSec : 0;
      const bDry = Math.max(1, m - boosterFuelKg);
      boosterDeltaV = bIsp * G0 * Math.log(m / bDry);
    } else if (inp.secondaryDrive !== 'none' && secKw > 0) {
      const sPowerW = Math.max(0, secKw - (inp.secondaryDrive === 'hover' ? hoverLiftKw : 0)) * 1000;
      const sTopMult =
        inp.secondaryDrive === 'amphib' ? 0.5 :
        inp.secondaryDrive === 'wheels' ? 0.8 :
        inp.secondaryDrive === 'air_prop' || inp.secondaryDrive === 'jet' || inp.secondaryDrive === 'thin_wingless' ? 2.0 : 1.0;
      const interfaceMed = MEDIUM_OPTS.find((mDef) => mDef.id === 'interface') || MEDIUM_OPTS[0];
      const sDragDiv = inp.secondaryDrive === 'amphib' ? interfaceMed.dragDiv[effStrmIdx] : medium.dragDiv[effStrmIdx];
      const sRaw = (Math.pow(Math.max(1, sPowerW) * m, 0.61) / m) * sTopMult * tlSpeedMult(tl);
      secTopMs = Math.max(0, sRaw - (medium.id === 'vacuum' ? 0 : Math.floor(sRaw / sDragDiv)));
      const sBaseAcc = Math.sqrt(Math.max(0, sPowerW) * m * 0.1) / (m * 0.5);
      secAccelMs2 =
        inp.secondaryDrive === 'antigrav'
          ? Math.max(0, sBaseAcc * (medium.id === 'vacuum' ? 1 : 4) - (medium.id === 'vacuum' ? 0 : 10))
          : sBaseAcc * (inp.secondaryDrive === 'amphib' ? 0.1 : inp.secondaryDrive === 'hover' ? 0.7 : inp.secondaryDrive === 'wheels' ? 1.0 : 0.5);
    }

    // Turn Mode (VDS pp. 10–11, 32, 55, 58–60, 129 — strict <= L/W ratio table)
    const lwRatio = effLengthM / Math.max(0.1, W);
    const baseTurn = lwRatio <= 1 ? 7 : lwRatio <= 3 ? 6 : lwRatio <= 8 ? 5 : 4;
    const rawHwRound = Math.round(D / Math.max(0.1, W));
    // VDS p. 10: Motorcycles/bicycles leaning into turns cap H/W penalty at 1:1 (-1)
    const hwRound = inp.leanIntoTurns ? Math.min(1, rawHwRound) : rawHwRound;
    const hMod = hwRound >= 1 ? -hwRound : 0;
    const lMod = 3 - Math.ceil(Math.sqrt(Math.max(0.5, effLengthM)));
    const gMod = drive.cat === 'land' && drive.id !== 'hover' ? gContact : 0;
    const sMod = drive.cat === 'land' && drive.id !== 'hover' ? Math.max(-4, Math.min(1, 1 - suspRating)) : 0;
    const hydroTurnBonus = drive.id === 'water_prop' && medium.id === 'interface' && marineHull === 'hydrofoil' ? 1 : 0;
    const articBonus = inp.articulated && drive.cat === 'land' ? 1 : 0;
    const rawHullTurn = Math.max(1, baseTurn + hMod + lMod + gMod + sMod + hydroTurnBonus + articBonus);
    // VDS p. 59: Spoilers add +0.1 Turn multiplier per 10% of vehicle mass of downforce push
    const spoilerTurnAdd = spoilerPushKg > 0 ? Math.floor((spoilerPushKg / m) * 10) * 0.1 : 0;
    const hullTurn = Math.max(1, Math.round(rawHullTurn * (ctrl.turnMult + tlTurnAdj(tl) + spoilerTurnAdd)));

    if (ltaHullType === 'balloon') {
      turnMode = 1;
      secondaryTurnMode = 0;
    } else if (isFixedWing || drive.id === 'ornithopter') {
      const baseWingTurn = topMs >= 300 ? 45 : 30;
      turnMode = Math.max(topMs >= 300 ? 50 : 30, Math.round(baseWingTurn * (ctrl.turnMult + tlTurnAdj(tl))));
      secondaryTurnMode = Math.max(1, hullTurn - 4);
    } else if (drive.id === 'heli') {
      turnMode = Math.max(20, Math.round(Math.max(25, heliVertAccel * 2) * (ctrl.turnMult + tlTurnAdj(tl))));
      secondaryTurnMode = Math.max(1, hullTurn - 4);
    } else if (drive.id === 'reaction' || drive.id === 'antigrav') {
      const thrustTurn = Math.max(1, Math.round(accelMs2));
      if (wingAreaM2 > 0 && medium.wingAtmoMult > 0) {
        // Winged spaceplane / atmospheric aero control (VDS p. 55)
        const baseWingTurn = topMs >= 300 ? 45 : 30;
        const aeroTurn = Math.max(topMs >= 300 ? 50 : 30, Math.round(baseWingTurn * (ctrl.turnMult + tlTurnAdj(tl))));
        turnMode = Math.max(thrustTurn, aeroTurn);
        secondaryTurnMode = thrustTurn;
      } else {
        turnMode = thrustTurn;
        secondaryTurnMode = 0;
      }
    } else if (drive.id === 'thin_wingless' && wingAreaM2 > 0 && medium.wingAtmoMult > 0) {
      const baseWingTurn = topMs >= 300 ? 45 : 30;
      turnMode = Math.max(topMs >= 300 ? 50 : 30, Math.round(baseWingTurn * (ctrl.turnMult + tlTurnAdj(tl))));
      secondaryTurnMode = Math.max(1, hullTurn - 4);
    } else {
      turnMode = hullTurn;
      secondaryTurnMode = inp.secondaryDrive !== 'none' ? Math.max(1, Math.round(baseTurn + hMod + lMod) - 4) : 0;
    }

    // Required Structure AV (VDS p. 38 & p. 149)
    // Note: Fixed-wing aircraft Turn Mode for frame stress uses actual Turn Mode (e.g. Me 262 Turn 35 -> AV 5)
    const maxStressG = Math.max(accelMs2, decelMs2, turnMode);
    let calcReqStruct = Math.max(1, Math.ceil(Math.sqrt(((m / 1000) * maxStressG) / 10)));
    if (drive.cat === 'land' && drive.id !== 'hover') {
      calcReqStruct = Math.max(calcReqStruct, suspRating + 1);
    }
    // Official VDS p. 38: Waived completely if >= 3 of 6 facings have AV > 50× required structure AV (e.g., M1A2 Abrams)
    const highFacings = [effAv.F, effAv.S, effAv.S, effAv.R, effAv.T, effAv.B].filter((a) => a >= calcReqStruct * 50).length;
    structWaived = highFacings >= 3 && inp.structAvOverride <= 0;
    reqStructAv = calcReqStruct;
    actualStructAv = structWaived ? 0 : inp.structAvOverride > 0 ? inp.structAvOverride : reqStructAv;

    const sUnits10mm = actualStructAv / Math.max(1, structAvPer10mm);
    // Compute nominal frame basis (used for sealing/bulkhead reference even when frame is waived, like M1A2 p. 124)
    const nomUnits10mm = reqStructAv / Math.max(1, structAvPer10mm);
    const nomStructMass = nomUnits10mm * 50 * structMat.massMult * totalSurfaceM2;
    const nomStructVol = nomUnits10mm * 0.01 * structMat.thickMult * totalSurfaceM2;
    const nomStructCost =
      nomUnits10mm * 500 * structMat.costMult * structArmorModeCost * structOutdatedDisc * totalSurfaceM2;

    // LTA Hull Structure Multiplier (VDS p. 40: balloon ×0.50, non-rigid ×0.75, rigid ×0.25)
    const ltaStructMult =
      ltaHullType === 'balloon' ? 0.5 : ltaHullType === 'non_rigid' ? 0.75 : ltaHullType === 'rigid' ? 0.25 : 1.0;

    let baseStructMass = structWaived ? 0 : sUnits10mm * 50 * structMat.massMult * totalSurfaceM2 * ltaStructMult;
    let baseStructVol = structWaived ? 0 : sUnits10mm * 0.01 * structMat.thickMult * totalSurfaceM2 * ltaStructMult;
    let baseStructCost = structWaived
      ? 0
      : sUnits10mm * 500 * structMat.costMult * structArmorModeCost * structOutdatedDisc * totalSurfaceM2 * ltaStructMult;

    // Hull Sealing & Submersible Pressure Hull (VDS pp. 60–62 + Errata p. 62 Q4)
    let sealMass = 0;
    let sealVol = 0;
    let sealCost = 0;
    const sealRefMass = structWaived ? nomStructMass : baseStructMass;
    const sealRefVol = structWaived ? nomStructVol : baseStructVol;
    const sealRefCost = structWaived ? nomStructCost : baseStructCost;

    if (inp.sealing === 'watertight') {
      sealMass = sealRefMass * 0.05;
      sealVol = sealRefVol * 0.05;
      sealCost = sealRefCost * 0.1;
    } else if (inp.sealing === 'pressurized') {
      sealMass = sealRefMass * 0.1;
      sealVol = sealRefVol * 0.1;
      sealCost = sealRefCost * 1.0; // total ×2 cost when combined with base structure
    } else if (inp.sealing === 'sub') {
      // Official VDS Errata p. 62 Q4: +0.10 * 2^dSteps extra pressure hull mass (each depth doubling doubles pressure hull!)
      const dSteps = Math.max(0, Math.min(10, Math.round(inp.subDepthDoublings || 0)));
      const subExtraMult = 0.1 * Math.pow(2, dSteps);
      sealMass = sealRefMass * subExtraMult;
      sealVol = sealRefVol * subExtraMult;
      sealCost = sealRefCost * (1.0 + subExtraMult * 2.0);
    }

    // Bulkheads (0–10: each = +1% of structure mass/vol/cost, VDS p. 152)
    const bkh = Math.max(0, Math.min(10, Math.round(inp.bulkheads || 0)));
    const bkhMass = sealRefMass * 0.01 * bkh;
    const bkhVol = sealRefVol * 0.01 * bkh;
    const bkhCost = sealRefCost * 0.01 * bkh;

    structMassKg = baseStructMass + sealMass + bkhMass;
    structVolM3 = baseStructVol + sealVol + bkhVol;
    structCost = baseStructCost + sealCost + bkhCost;

    // Landing Gear / Undercarriage (VDS p. 57)
    if (landingGear === 'fixed') {
      gearMassKg = Math.max(15, m * 0.01);
      gearVolM3 = 0;
      gearCost = gearMassKg * 10;
    } else if (landingGear === 'retractable') {
      gearMassKg = Math.max(25, m * 0.02);
      gearVolM3 = gearMassKg / 1000;
      gearCost = 5000 + gearMassKg * 15;
    } else if (landingGear === 'floats') {
      gearMassKg = Math.max(40, m * 0.03);
      gearVolM3 = 0;
      gearCost = gearMassKg * 15;
    } else {
      gearMassKg = 0;
      gearVolM3 = 0;
      gearCost = 0;
    }

    // Wing Structure + Dual-Side Wing Skin Surfacing (VDS pp. 55–57 & Me 262 p. 123)
    if (wingAreaM2 > 0) {
      const wingCfgMult = effWingConfig === 'swing' ? 1.2 : effWingConfig === 'folding' ? 1.1 : 1.0;
      const wingStructM = (structWaived ? nomStructMass : baseStructMass) * (wingAreaM2 / Math.max(1, hullAreaM2)) * wingCfgMult;
      const wingStructC = (structWaived ? nomStructCost : baseStructCost) * (wingAreaM2 / Math.max(1, hullAreaM2)) * wingCfgMult;
      // Wing surface skin covers BOTH sides (2 × wingAreaM2) at top facing AV (VDS p. 55)
      const wingSkin = faceArmorStats(avT, wingAreaM2 * 2);
      wingMassKg = wingStructM + wingSkin.massKg * specialArmorMassMult;
      wingCost =
        wingStructC +
        wingSkin.cost * strm.armorCostMult * hardenedCostMult * specialArmorCostMult * superPlasticCostMult * stealthCostMult;
    } else {
      wingMassKg = 0;
      wingCost = 0;
    }

    // Stabilizers (VDS p. 71 & p. 88 Q3: max(0.1*ptMass, 0.001*vehMass) per pt, at power train vol & cost rates)
    const stabLvl = Math.max(0, Math.round(inp.stabilizers || 0));
    stabMassKg = stabLvl > 0 ? Math.max(0.1 * ptMassKg, 0.001 * m) * stabLvl : 0;
    stabVolM3 = ptMassKg > 0 ? stabMassKg * (ptVolM3 / ptMassKg) : stabMassKg / 500;
    stabCost = stabMassKg * ptCostPerKg;

    // Maintenance Tools (VDS p. 73 & p. 152: (pp + pt)/50 kg, 1m³/2000kg, 10 Cr/kg)
    maintMassKg = inp.maintTools ? (plantMassKg + ptMassKg) / 50 : 0;
    maintVolM3 = maintMassKg / 2000;
    maintCost = maintMassKg * 10;

    // Towing Hitch / Coupling Hardware (VDS p. 66: sqrt(ratedMass * 0.05 * maxStressAccel))
    effTowRatingKg =
      inp.towRatingKg > 0
        ? inp.towRatingKg
        : hitchDef.id === 'trailer_tongue'
          ? m
          : Math.max(m, towedMassKg);
    if (hitchDef.id !== 'none') {
      const hitchStress = Math.max(1, accelMs2, decelMs2);
      const baseHitchKg = Math.sqrt(Math.max(0, effTowRatingKg * 0.05 * hitchStress));
      towHitchMassKg = Math.max(1, baseHitchKg * hitchDef.massMult);
      towHitchVolM3 = towHitchMassKg * hitchDef.volPerKg;
      towHitchCost = towHitchMassKg * hitchDef.costPerKg;
    } else {
      towHitchMassKg = 0;
      towHitchVolM3 = 0;
      towHitchCost = 0;
    }

    // Redundancy (VDS p. 69 & M1A2 p. 124: +10% mass/vol, +20% cost per level on Power Plant & Power Train)
    const redMassKg = (plantMassKg + ptMassKg) * 0.1 * redLvl;

    estTotalMassKg =
      fixedMassKg +
      waterlineArmorDeltaKg +
      structMassKg +
      gearMassKg +
      wingMassKg +
      plantMassKg +
      fuelMassKg +
      fuelTankExtraMassKg +
      ptMassKg +
      jumpMassKg +
      stabMassKg +
      maintMassKg +
      towHitchMassKg +
      redMassKg;
  }

  // Final derived stats & checks
  const redMassKg = (plantMassKg + ptMassKg) * 0.1 * redLvl;
  const redVolM3 = (plantVolM3 + ptVolM3) * 0.1 * redLvl;
  const redCost = (plantCost + ptCost) * 0.2 * redLvl;

  const basePreSparesMassKg = estTotalMassKg;
  const preSparesEmptyKg = Math.max(
    1,
    basePreSparesMassKg - fuelMassKg - auxFuelMassKg - boosterFuelKg - cargoMassKg - extCargoKg - loadedSpaceKg - peopleMassKg
  );
  const sparePartsMassKg = inp.sparePartsKit ? preSparesEmptyKg * 0.02 : 0;
  const sparePartsVolM3 = sparePartsMassKg / 1000;
  const totalMassKg = basePreSparesMassKg + sparePartsMassKg;
  const emptyMassKg = preSparesEmptyKg + sparePartsMassKg;

  // Volume Breakdown
  const volArmorStruct = armorVolM3 + waterlineArmorDeltaVol + structVolM3 + gearVolM3;
  const volEngineFuel =
    plantVolM3 +
    fuelVolM3 +
    auxPlantVolM3 +
    auxFuelVolM3 +
    boosterFuelVolM3 +
    ptVolM3 +
    jumpVolM3 +
    heatSinkVolM3 +
    redVolM3;
  const volCrew = seatsVolM3 + quartersVolM3 + customRoomsVolM3 + climateVolM3 + lsVolM3 + escVolM3 + gravCompVolM3;
  const volLoadedSpace = loadedSpaceM3;
  const volCargoWeap =
    cargoVolM3 +
    totalWeapVolM3 +
    compVolM3 +
    remoteLinkVolM3 +
    sensVolM3 +
    commVolM3 +
    ecmVolM3 +
    ffVolM3 +
    stabVolM3 +
    disasterVolM3 +
    maintVolM3 +
    manipVolM3 +
    extraAccVolM3 +
    sparePartsVolM3 +
    towHitchVolM3;
  const volUsedM3 = volArmorStruct + volEngineFuel + volCrew + volLoadedSpace + volCargoWeap;
  const freeVolM3 = totalGrossVolM3 - volUsedM3;
  const overVolume = freeVolM3 < -0.01;

  // Build Interior Room Visual Map list
  const roomsList: VehicleRoomVisualBlock[] = [];
  if (seatsVolM3 > 0) {
    roomsList.push({ id: 'room_seats', name: `Flight Deck / Seats (${people})`, volM3: seatsVolM3, zone: 'fwd', kind: 'seats' });
  }
  if ((inp.bunks || 0) > 0) {
    roomsList.push({ id: 'room_bunks', name: `${inp.bunks}× Bunks`, volM3: inp.bunks * 2, zone: 'mid', kind: 'quarters' });
  }
  if ((inp.minQuarters || 0) > 0) {
    roomsList.push({ id: 'room_minQ', name: `${inp.minQuarters}× Min Quarters`, volM3: inp.minQuarters * 10, zone: 'mid', kind: 'quarters' });
  }
  if ((inp.basicQuarters || 0) > 0) {
    roomsList.push({ id: 'room_basicQ', name: `${inp.basicQuarters}× Basic Quarters`, volM3: inp.basicQuarters * 20, zone: 'mid', kind: 'quarters' });
  }
  if ((inp.fullQuarters || 0) > 0) {
    roomsList.push({ id: 'room_fullQ', name: `${inp.fullQuarters}× Full Quarters`, volM3: inp.fullQuarters * 40, zone: 'mid', kind: 'quarters' });
  }
  if ((inp.sanitary || 0) > 0) {
    roomsList.push({ id: 'room_sanitary', name: `${inp.sanitary}× Sanitary`, volM3: inp.sanitary * 2, zone: 'aft', kind: 'quarters' });
  }
  if ((inp.galley || 0) > 0) {
    roomsList.push({ id: 'room_galley', name: `${inp.galley}× Galley`, volM3: inp.galley * 2, zone: 'mid', kind: 'quarters' });
  }
  if ((inp.sickBay || 0) > 0) {
    roomsList.push({ id: 'room_sickBay', name: `${inp.sickBay}× Sick Bay`, volM3: inp.sickBay * 10, zone: 'mid', kind: 'quarters' });
  }
  if ((inp.airlocks || 0) > 0) {
    roomsList.push({ id: 'room_airlocks', name: `${inp.airlocks}× Airlock`, volM3: inp.airlocks * 2, zone: 'aft', kind: 'quarters' });
  }
  for (const rm of validCustomRooms) {
    const q = Math.max(0, Math.round(rm.qty || 0));
    const vSum = q * Math.max(0, rm.m3 || 0);
    if (vSum > 0) {
      roomsList.push({
        id: `room_custom_${rm.id}`,
        name: q > 1 ? `${q}× ${rm.name}` : rm.name,
        volM3: vSum,
        zone: rm.zone || 'mid',
        kind: 'custom',
      });
    }
  }
  if (loadedSpaceM3 > 0) {
    roomsList.push({
      id: 'room_loaded',
      name: `${visCfg.loadedLabel || 'Loaded Space'}`,
      volM3: loadedSpaceM3,
      zone: 'aft',
      kind: 'loaded',
    });
  }

  // Lighter-Than-Air (LTA) Lifting Gas Buoyancy (VDS p. 40: Hot Air 0.30, Helium 1.0, Hydrogen 1.1 kg/m³)
  const ltaLiftPerM3 = ltaGas === 'hot_air' ? 0.30 : ltaGas === 'helium' ? 1.0 : ltaGas === 'hydrogen' ? 1.1 : 0;
  const ltaEffVolM3 =
    ltaGas !== 'none'
      ? inp.ltaGasM3 > 0
        ? inp.ltaGasM3
        : Math.max(0, freeVolM3)
      : 0;
  const ltaExtBagM3 = ltaGas !== 'none' ? Math.max(0, ltaEffVolM3 - Math.max(0, freeVolM3)) : 0;
  const ltaLiftKg =
    ltaEffVolM3 *
    ltaLiftPerM3 *
    (medium.id === 'air' ? 1.0 : medium.id === 'thin' ? 0.5 : medium.id === 'dense' ? 2.0 : 0);
  const ltaNetBuoyancyKg = ltaLiftKg - totalMassKg;
  if (ltaGas !== 'none') {
    if (medium.id === 'vacuum' || medium.id === 'liquid' || medium.id === 'interface') {
      warnings.push('Lighter-Than-Air lifting gas only produces buoyancy in atmosphere (Normal Air or Thin Air, VDS p. 59).');
    } else if (ltaNetBuoyancyKg < 0) {
      warnings.push(
        `LTA lifting gas (${r(ltaEffVolM3, 0)} m³ ${ltaGas.replace('_', ' ')} = ${r(ltaLiftKg, 0)} kg lift) is ${r(Math.abs(ltaNetBuoyancyKg), 0)} kg short of loaded mass (${r(totalMassKg, 0)} kg).`
      );
    }
    if (ltaGas === 'hydrogen') {
      warnings.push('Hydrogen lifting gas is highly flammable/explosive on hull breach (VDS p. 59).');
    }
  }

  if (overVolume) {
    warnings.push(
      `Internal volume exceeded by ${r(Math.abs(freeVolM3), 2)} m³ (${r(volUsedM3, 2)} / ${r(totalGrossVolM3, 2)} m³). Increase length, width/height %, or select cramped engine/external fuel.`
    );
  }
  if (inp.stabilizers > Math.floor(tl / 3)) {
    warnings.push(`Stabilizer level ${inp.stabilizers} exceeds TL ${tl} max (${Math.floor(tl / 3)}).`);
  }
  if (auxKw + jumpKw > outputKw + auxPlantElecKw && outputKw + auxPlantElecKw > 0) {
    warnings.push(
      `Auxiliary + Jump power (${r(auxKw + jumpKw, 1)} kW) exceeds total plant output (${r(outputKw + auxPlantElecKw, 1)} kW).`
    );
  }

  // Streamlining geometry & supersonic checks (VDS p. 54)
  const minOtherDim = Math.min(W, D);
  if (strm.id === 3 && L < minOtherDim * 2.95) {
    warnings.push(`Partial Optimal streamlining requires length ≥ 3× shortest dimension (${r(minOtherDim * 3, 1)} m min, current ${r(L, 1)} m).`);
  }
  if (strm.id === 4 && L < minOtherDim * 4.95) {
    warnings.push(`Optimal streamlining requires length ≥ 5× shortest dimension (${r(minOtherDim * 5, 1)} m min, current ${r(L, 1)} m).`);
  }
  if (medium.id !== 'vacuum' && topMs >= 300 && effStrmIdx < 4) {
    warnings.push(`Supersonic speed (${r(topMs, 0)} m/s ≥ 300 m/s) requires Optimal effective streamlining (VDS p. 54 — check fixed gear or external cargo drag).`);
  }

  // Hovercraft minimum lift power check (VDS p. 33 — accounts for auxiliary plant offsetting auxKw)
  if (hoverLiftKw > 0 && motiveKw < hoverLiftKw) {
    warnings.push(`Hovercraft requires at least ${r(hoverLiftKw, 1)} kW lift power for ${r(areaB, 1)} m² bottom area (available motive power ${r(motiveKw, 1)} kW).`);
  }

  // Fixed-Wing Aerodynamics (VDS pp. 55–57 & Me 262 p. 123)
  let liftKw = 0;
  let stallMs = 0;
  let glideRatio = 0;
  let runwayM = 0;
  if (wingAreaM2 > 0 && medium.wingAtmoMult > 0) {
    liftKw = (totalMassKg / wingAreaM2) * medium.wingAtmoMult;
    const swingStallMult = effWingConfig === 'swing' ? 0.5 : 1.0;
    stallMs = Math.sqrt(Math.sqrt(totalMassKg) / wingAreaM2) * 50 * Math.sqrt(medium.wingAtmoMult) * swingStallMult;
    // Max straight-wing aspect ratio (VDS p. 57): 20 - floor(topMs/50) - floor(wingG/0.5), min 2:1
    const maxAspect = Math.max(2, 20 - Math.floor(topMs / 50) - Math.floor((turnMode / 10) / 0.5));
    glideRatio = Math.min(maxAspect, 300 / Math.pow(totalMassKg / wingAreaM2, 0.7));
    runwayM = effWingConfig === 'vtol' ? 0 : accelMs2 > 0.05 ? (stallMs * stallMs) / (2 * accelMs2) : 0;
    if (motiveKw < liftKw) {
      warnings.push(`Aircraft requires at least ${r(liftKw, 1)} kW motive power to sustain flight with ${r(wingAreaM2, 1)} m² wings (available ${r(motiveKw, 1)} kW).`);
    }
  }

  // Helicopter Hover & Rotor check (VDS p. 58)
  let minBladeLenM = 0;
  if (drive.id === 'heli') {
    const blades = Math.max(2, inp.rotorBlades || 4);
    const tipV = Math.max(100, inp.rotorTipVel || 200);
    minBladeLenM = tipV / (Math.sqrt(blades) * 20);
    if (heliVertAccel < 10) {
      warnings.push(`Helicopter vertical lift (${r(heliVertAccel, 1)} m/s²) is below 10 m/s² needed to hover (~${r(totalMassKg * 0.25, 0)} kW required).`);
    }
    if (ctrl.id !== 'adv' && ctrl.id !== 'best') {
      warnings.push('Helicopters require at least Advanced quality controls (VDS p. 58).');
    }
  }

  // Marine Buoyancy & Draft check (VDS p. 60)
  const submergedDensity = totalMassKg / Math.max(0.01, totalGrossVolM3);
  const draftPct = Math.min(100, (submergedDensity / 1000) * 100);
  const draftM = D * (draftPct / 100);
  if (drive.id === 'water_prop' && inp.sealing !== 'sub' && submergedDensity > 980) {
    warnings.push(`Hull density (${r(submergedDensity, 0)} kg/m³) approaches/exceeds water (1000 kg/m³); ship may sink.`);
  }

  // Nuclear / Fusion / Antimatter Power Plant Tier Rules (VDS pp. 13–18: allowed at Durable/Normal/Enhanced/Exotic/Dangerous/Ext. Dangerous/Suicidal, just not Biologic)
  if ((inp.specialPlant === 'fission' || inp.specialPlant === 'fusion' || inp.specialPlant === 'antimatter') && inp.plantTier === 'biologic') {
    warnings.push(
      `${inp.specialPlant === 'fission' ? 'Fission' : inp.specialPlant === 'fusion' ? 'Fusion' : 'Antimatter'} reactors cannot use the Biologic (TL1 muscle) power plant tier; choose Durable, Normal, or higher.`
    );
  }

  // External / Saddle Seating checks (VDS pp. 42, 54, 68)
  if (isExternalSeating && people > 0) {
    if (medium.id === 'vacuum' || medium.id === 'liquid' || inp.sealing === 'pressurized' || inp.sealing === 'sub') {
      warnings.push(
        'External / Saddle seating places riders outside the hull — incompatible with pressurized/submerged hulls or vacuum/underwater use without EVA/diving suits (VDS p. 42).'
      );
    }
    if (climLvl > 0 && quartersVolM3 === 0) {
      warnings.push('Climate Control only regulates internal cabins and does not protect exposed External / Saddle riders.');
    }
    if (strm.id > 2) {
      warnings.push(
        'External / Saddle riders expose crew to airflow, capping effective streamlining at Basic (step 2) without a full canopy (VDS p. 54).'
      );
    }
  }
  if (medium.id === 'vacuum') {
    if (inp.sealing !== 'pressurized' && inp.sealing !== 'sub') {
      warnings.push('Vacuum / Space operation requires Pressurized / Vacuum hull sealing (VDS p. 60).');
    }
    if (people > 0 && inp.lifeSupport === 'none') {
      warnings.push(`Crewed spacecraft (${people} aboard) requires Life Support in Vacuum (VDS p. 72).`);
    }
    if (people > 0 && (inp.climateLvl || 0) < 3) {
      warnings.push('Dedicated space vehicles require at least ±60°C (Level 3) thermal/climate control for orbital temperature extremes (VDS p. 107).');
    }
  }

  // Reaction Engine Practical / VDS p. 21 & p. 106 Checks
  const debrisSafeKps = ((effAv.F + ffAv) / 175) * 100; // VDS p. 106: 2mm sand grain = 175 DV per 100 km/s
  const fuelMassPct = totalMassKg > 0 ? (fuelMassKg / totalMassKg) * 100 : 0;
  const dryRocketMass = Math.max(1, totalMassKg - fuelMassKg);
  const burnoutAccelMs2 = drive.id === 'reaction' ? (reactThrustKg / dryRocketMass) * 10 : accelMs2;
  if (drive.id === 'reaction') {
    if (inp.specialPlant === 'battery') {
      warnings.push(
        'Reaction / Rocket drives require expelled propellant mass — Batteries are not consumed (VDS p. 15) and produce 0 rocket thrust. Use Chemical, Fission, Fusion, or Antimatter for rockets, or switch Primary drive to Antigrav (TL13+) for battery-electric spaceflight.'
      );
    } else if (inp.specialPlant === 'solar' || inp.specialPlant === 'sails') {
      warnings.push(
        'Reaction / Rocket drives require expelled propellant mass — Solar Arrays / Sails emit no propellant (0 rocket thrust). Switch Special plant to a consumable fuel or switch Primary drive to Antigrav.'
      );
    }
    if (fuelMassPct > 85) {
      warnings.push(
        `Reaction fuel is ${r(fuelMassPct, 1)}% of loaded mass (${r(totalMassKg / dryRocketMass, 1)}:1 mass ratio at ×${Math.round(usedReactMult).toLocaleString()} burn × ${r(inp.enduranceH, 1)} h). Lower Burn Endurance (rockets burn minutes to a few hours), reduce Rocket fuel mult % (e.g. Ion ≤×60), or use Antigrav (TL13+) for reactionless spaceflight.`
      );
    }
    if (inp.specialPlant === 'none' && isp > 540) {
      warnings.push(`Chemical reaction Isp (${r(isp, 0)} s) exceeds VDS p. 21 chemical energy limit (~540 s max).`);
    } else if (inp.specialPlant === 'fission') {
      const maxFissionIsp = Math.pow(Math.max(1, Math.min(14, tl) - 5), 4);
      if (isp > maxFissionIsp) {
        warnings.push(
          `Pure fission Isp (${r(isp, 0)} s) exceeds VDS p. 21 thermal containment limit of ${maxFissionIsp.toLocaleString()} s ((TL−5)⁴); use hybrid reaction mass or magnetic confinement.`
        );
      }
    }
    if (medium.id === 'vacuum' && halfFuelTransitMs / 1000 > debrisSafeKps) {
      warnings.push(
        `Half-fuel transit speed (${r(halfFuelTransitMs / 1000, 1)} km/s) exceeds front debris-safe speed (${r(debrisSafeKps, 0)} km/s for Front AV ${effAv.F + ffAv}, VDS p. 106).`
      );
    }
  }

  // Power Plant AV, Radiators, Thermal Signature, Maintenance, Engine Crew, Cold Startup Time (VDS pp. 14–17, 23–25, 131)
  const singlePlantKw = outputKw / plantCount;
  const singlePlantMassKg = plantMassKg / plantCount;
  const plantAv = Math.ceil(Math.cbrt(Math.max(0.001, singlePlantKw)) / (effPlant.mult * 0.25)) + 1;
  const ptAvBase = Math.ceil(Math.cbrt(Math.max(1, ptMassKg)));
  const ptAv = inp.wheelSkirts && (drive.id === 'wheels' || drive.id === 'tracks')
    ? Math.min(effAv.S || ptAvBase * 3, ptAvBase * 3)
    : ptAvBase;
  const radiatorM2 = ((outputKw * 10) / Math.pow(tl, 3)) * medium.radMult + auxPlantRadM2;
  const availCoolingSurfaceM2 = totalSurfaceM2 + extRadiatorM2;
  if (medium.id === 'vacuum' && radiatorM2 > availCoolingSurfaceM2) {
    warnings.push(
      `Space radiator area (${r(radiatorM2, 1)} m²) exceeds hull + external radiator surface (${r(availCoolingSurfaceM2, 1)} m²); add at least ${r(radiatorM2 - totalSurfaceM2, 1)} m² of External Radiator Panels in Section 2 (VDS p. 24).`
    );
  }
  const heatSinkSilentSec = heatSinkCapacityKws > 0 && outputKw + auxPlantKwOut > 0
    ? heatSinkCapacityKws / Math.max(0.1, outputKw + auxPlantKwOut)
    : 0;
  // Thermal Signature Difficulty (VDS p. 24): W per 1 m² of radiator (jet/reaction exhaust = 1 m² per engine); IR baffles +2 diff
  const thermArea = drive.id === 'jet' || drive.id === 'reaction' ? plantCount : Math.max(0.1, radiatorM2 + extRadiatorM2);
  const wPerM2Therm = ((outputKw + auxPlantKwOut) * 1000) / thermArea;
  const baseThermalSigDiff =
    wPerM2Therm < 100 ? 0 :
    wPerM2Therm < 1000 ? -1 :
    wPerM2Therm < 10000 ? -2 :
    wPerM2Therm < 100000 ? -3 :
    wPerM2Therm < 1000000 ? -4 : -5;
  const thermalSigDiff = Math.min(0, baseThermalSigDiff + (inp.irBaffles ? 2 : 0));

  const fuelMaintFactor = inp.specialPlant === 'battery' ? 1.0 : fuelDef.maintMult * spPlant.maintMult;
  const reactRelMult = drive.id === 'reaction' ? reactionReliabilityForMult(usedReactMult) : 1.0;
  const maintHr =
    effPlant.baseMaintHr * fuelMaintFactor * reactRelMult * Math.pow(2, inp.durabilityShift || 0);
  // Official VDS p. 17 Engine Crew per plant
  const engCrewBase = singlePlantMassKg < 100 ? 1 : 2 + Math.floor(Math.log2(singlePlantMassKg / 100));
  const engCrew =
    singlePlantMassKg <= 0
      ? 0
      : Math.max(0, engCrewBase - Math.floor((basePlant.fixedTl1 ? 1 : tl) / 2) + basePlant.crewMod) * plantCount;
  // Official VDS p. 25 Cold Startup Time
  const startupK =
    inp.specialPlant === 'fission' ? 1000 :
    inp.specialPlant === 'fusion' || inp.specialPlant === 'antimatter' ? 100 : 10;
  const startupSec =
    inp.specialPlant === 'sails' || inp.specialPlant === 'solar' || inp.specialPlant === 'battery'
      ? 1
      : (Math.sqrt(Math.max(1, singlePlantMassKg)) / effPlant.mult) * (startupK / tl);

  // Turret Rotation Time & Machinery Cost (VDS p. 52: cbrt(mass)/2^n powered, sqrt(mass) hand-crank, 1,000 Cr/m³ × 2^n)
  const maxTurDoublings = Math.max(0, tl - 9);
  const turDoublings = Math.max(0, Math.min(maxTurDoublings, Math.round(inp.turretSpeedDoublings || 0)));
  const turSpeedMult = Math.pow(2, turDoublings);
  const turretMassKg = atur.massKg + totalWeapMassKg * (inp.turret > 0 ? 0.6 : 0);
  const turretRotSec = inp.turret > 0 ? Math.cbrt(Math.max(1, turretMassKg)) / turSpeedMult : 0;
  const turretHandSec = inp.turret > 0 ? Math.sqrt(Math.max(1, turretMassKg)) : 0;
  const turretMachCost = inp.turret > 0 ? turVolM3 * 1000 * turSpeedMult : 0;

  const preSparesCost =
    structCost +
    gearCost +
    wingCost +
    armorCost +
    waterlineArmorDeltaCost +
    plantCost +
    fuelTankExtraCost +
    extRadCost +
    heatSinkCost +
    auxPlantCost +
    ptCost +
    jumpCost +
    turretMachCost +
    seatsCost +
    quartersCost +
    customRoomsCost +
    climateCost +
    lsCost +
    escCost +
    disasterCost +
    gravCompCost +
    remoteLinkCost +
    compCost +
    sensCost +
    commCost +
    ecmCost +
    ffCost +
    stabCost +
    maintCost +
    manipCost +
    extraAccCost +
    towHitchCost +
    totalWeapCost +
    redCost;
  const sparePartsCost = inp.sparePartsKit ? preSparesCost * 0.02 : 0;
  const totalCost = preSparesCost + sparePartsCost;

  // Towing Performance Simulation when pulling a trailer / towed craft (VDS pp. 34, 66)
  const towHitchAv = towHitchMassKg > 0 ? Math.max(2, Math.ceil(Math.cbrt(towHitchMassKg))) : 0;
  const refTowHitchMassKg = Math.sqrt(Math.max(0, totalMassKg * 0.05 * Math.max(1, accelMs2, decelMs2)));
  const combMassKg = totalMassKg + towedMassKg;
  const effTowedLenM =
    towedMassKg > 0
      ? inp.towedLengthM > 0
        ? inp.towedLengthM
        : Math.max(2, Math.cbrt(towedMassKg / 120) * 2.2)
      : 0;
  let towTopMs = 0;
  let towDeltaVMs = 0;
  let towCruiseMs = 0;
  let towAccelMs2 = 0;
  let towBurnoutAccelMs2 = 0;
  let towDecelMs2 = 0;
  let towTurnMode = 0;
  let towRangeKm = 0;

  if (towedMassKg > 0) {
    const activeJumpFinal = jumpSharesMain ? 0 : jumpKw;
    const netAuxFinal = Math.max(0, auxKw + activeJumpFinal - auxPlantElecKw);
    const motiveFinal = Math.max(0, outputKw - netAuxFinal);
    const wingDragFinal = wingAreaM2 > 0 ? wingAreaM2 * 2 : 0;
    const effDriveFinal = Math.max(0, motiveFinal - wingDragFinal - spoilerDragKw - (drive.id === 'hover' ? hoverLiftKw : 0));
    const towPowerW = effDriveFinal * 1000;
    const gContactFinal = Math.max(-3, Math.min(3, inp.groundContact || 0));
    const towStrmIdx = Math.min(effStrmIdx, Math.max(0, Math.min(4, Math.round(inp.towedStreamline || 0))));
    const marineSpeedMultFinal =
      drive.id === 'water_prop' && medium.id === 'interface'
        ? marineHull === 'hydrofoil'
          ? 1.5
          : marineHull === 'planing'
            ? 1.25
            : 1.0
        : 1.0;

    if (drive.id === 'reaction') {
      towAccelMs2 = (reactThrustKg / combMassKg) * 10;
      const combDry = Math.max(1, combMassKg - fuelMassKg);
      towBurnoutAccelMs2 = (reactThrustKg / combDry) * 10;
      towDeltaVMs = fuelMassKg > 0 && veMs > 0 ? veMs * Math.log(combMassKg / combDry) : 0;
      towDecelMs2 = towAccelMs2;
      if (medium.id === 'vacuum') {
        towTopMs = towDeltaVMs;
      } else {
        // Official CORPS VDS p. 7 & p. 53: reaction terminal atmospheric speed = towed Accel * combined streamlining drag step
        towTopMs = Math.max(0, towAccelMs2 * medium.dragDiv[towStrmIdx]);
      }
      towTurnMode = Math.max(1, Math.round(towAccelMs2));
    } else if (drive.id === 'antigrav') {
      const baseAg = Math.sqrt(Math.max(0, towPowerW) * combMassKg * 0.1) / (combMassKg * 0.5);
      const towAgAltOpt = ANTIGRAV_ALT_OPTS.find((a) => a.id === (inp.antigravAlt || 0)) || ANTIGRAV_ALT_OPTS[0];
      const proxMult = towAgAltOpt.mult > 0 ? towAgAltOpt.mult : medium.id === 'vacuum' ? 1.0 : 4.0;
      const hoverSub = medium.id === 'vacuum' ? 0 : 10;
      towAccelMs2 = Math.max(0, baseAg * proxMult - hoverSub);
      towDecelMs2 = Math.max(0.5, towAccelMs2);
      if (medium.id === 'vacuum') {
        const endSec = Math.max(0, inp.enduranceH || 0) * 3600;
        towDeltaVMs = towAccelMs2 * endSec;
        towTopMs = towDeltaVMs;
      } else {
        const rawTop = (Math.pow(Math.max(1, towPowerW) * combMassKg, 0.61) / combMassKg) * drive.topSpdMult * tlSpeedMult(tl);
        const drag = Math.floor(rawTop / medium.dragDiv[towStrmIdx]);
        towTopMs = towAccelMs2 <= 0 ? 0 : Math.max(0, rawTop - drag);
      }
      towTurnMode = Math.max(1, Math.round(towAccelMs2));
    } else {
      const rawTop =
        (Math.pow(Math.max(1, towPowerW) * combMassKg, 0.61) / combMassKg) *
        drive.topSpdMult *
        marineSpeedMultFinal *
        tlSpeedMult(tl) *
        (inp.railDrive ? 2.0 : 1.0);
      const drag = medium.id === 'vacuum' ? 0 : Math.floor(rawTop / medium.dragDiv[towStrmIdx]);
      const gSpdMod = drive.cat === 'land' && drive.id !== 'hover' ? -gContactFinal : 0;
      towTopMs = Math.max(0, rawTop - drag + gSpdMod);
      if (drive.id === 'heli') {
        towTopMs = Math.min(towTopMs, Math.max(30, 300 - (inp.rotorTipVel || 200)));
      }
      towAccelMs2 = (Math.sqrt(Math.max(0, towPowerW) * combMassKg * 0.1) / (combMassKg * 0.5)) * drive.accelTransfer;
      if (inp.towedHasBrakes) {
        towDecelMs2 = Math.max(
          0.5,
          (20 / Math.pow(combMassKg, 0.2)) * drive.decelContact * drive.decelFric +
            (drive.cat === 'land' && drive.id !== 'hover' ? gContactFinal : 0)
        );
      } else {
        towDecelMs2 = Math.max(0.3, decelMs2 * (totalMassKg / combMassKg));
      }

      const combLenM = effLengthM + effTowedLenM;
      const towLw = combLenM / Math.max(0.1, W);
      const towBaseTurn = towLw <= 1 ? 7 : towLw <= 3 ? 6 : towLw <= 8 ? 5 : 4;
      const hwRoundFinal = Math.round(D / Math.max(0.1, W));
      const hModFinal = hwRoundFinal >= 1 ? -hwRoundFinal : 0;
      const towLMod = 3 - Math.ceil(Math.sqrt(Math.max(0.5, combLenM)));
      const gModFinal = drive.cat === 'land' && drive.id !== 'hover' ? gContactFinal : 0;
      const sModFinal = drive.cat === 'land' && drive.id !== 'hover' ? Math.max(-4, Math.min(1, 1 - suspRating)) : 0;
      const rawTowTurn = Math.max(1, towBaseTurn + hModFinal + towLMod + gModFinal + sModFinal - hitchDef.turnPen);
      towTurnMode = Math.max(1, Math.min(turnMode, Math.round(rawTowTurn * (ctrl.turnMult + tlTurnAdj(tl)))));
    }

    towCruiseMs = towTopMs * Math.pow(throt.powerFrac, 0.61);
    const isTowSpaceDrive = drive.id === 'reaction' || (drive.id === 'antigrav' && medium.id === 'vacuum');
    towRangeKm = isTowSpaceDrive ? 0 : towCruiseMs * 3.6 * Math.max(0, inp.enduranceH || 0);

    // Towing safety warnings
    if (hitchDef.id === 'none') {
      warnings.push(
        `Simulating a ${r(towedMassKg, 0)} kg towed load with no Tow Hitch installed. Select a hitch or coupling in Section 6 (VDS p. 66).`
      );
    } else if (hitchDef.id === 'trailer_tongue') {
      warnings.push(
        'Trailer Tongue / Receiver is for unpowered trailers being towed — choose a Standard Hitch, Heavy Rigid Coupling, or Powered Winch to pull a load.'
      );
    } else if (towedMassKg > effTowRatingKg * 1.001) {
      warnings.push(
        `Towed load (${r(towedMassKg, 0)} kg) exceeds hitch rated capacity (${r(effTowRatingKg, 0)} kg) — risk of coupling shear under accel/braking.`
      );
    }
    if (drive.id === 'antigrav' && medium.id !== 'vacuum' && towAccelMs2 <= 0) {
      warnings.push(
        `Antigrav drive cannot lift combined loaded + towed mass (${r(combMassKg / 1000, 2)} t) in 1G gravity; raise power output or reduce towed mass.`
      );
    }
    if (drive.id === 'heli' && towAccelMs2 * 2 < 10) {
      warnings.push(
        `Helicopter vertical lift while sling-towing (${r(towAccelMs2 * 2, 1)} m/s²) is below 10 m/s² needed to hover with ${r(towedMassKg, 0)} kg load.`
      );
    }
  }

  // Range & Speeds
  const isVacuumSpaceDrive = (drive.id === 'reaction' || drive.id === 'antigrav') && medium.id === 'vacuum';
  const topKph = isVacuumSpaceDrive ? 0 : topMs * 3.6;
  const cruiseMs = isVacuumSpaceDrive ? 0 : topMs * Math.pow(throt.powerFrac, 0.61);
  const agSpaceTransitKm =
    drive.id === 'antigrav' && medium.id === 'vacuum'
      ? (0.25 * accelMs2 * Math.pow(Math.max(0, inp.enduranceH || 0) * 3600, 2)) / 1000
      : 0;
  const rangeKm = drive.id === 'reaction' || isVacuumSpaceDrive ? 0 : cruiseMs * 3.6 * Math.max(0, inp.enduranceH || 0);
  const fullEnduranceH = fuelKgPerHrFull > 0 ? fuelMassKg / fuelKgPerHrFull : inp.enduranceH;

  // Official CORPS Combat Stats (VDS pp. 92, 96)
  const hexArea = effLengthM * W + wingAreaM2;
  const { sizeMod, toughMult } = corpsSizeAndToughness(hexArea, totalGrossVolM3);
  const stealthDetectMod = -(Math.max(0, Math.min(4, Math.round(inp.stealthLevel || 0))));
  const subCrushDepthM = inp.sealing === 'sub' ? 10 * Math.pow(2, Math.max(0, inp.subDepthDoublings || 0)) : 0;
  const subBonusAv = inp.sealing === 'sub' ? 5 * Math.max(0, inp.subDepthDoublings || 0) : 0;
  const combatStructAv = (structWaived ? reqStructAv : actualStructAv) * 5;

  const hasAfterburner = inp.afterburner && (drive.id === 'jet' || drive.id === 'thin_wingless' || inp.secondaryDrive === 'jet' || inp.secondaryDrive === 'thin_wingless');
  const afterburnerTopMs = hasAfterburner ? topMs * Math.pow(1.5, 0.61) : 0;

  const rows: OutputRow[] = [];
  for (const w of warnings) rows.push({ type: 'error', message: w });

  rows.push({ type: 'section', label: 'CORPS Vehicle Combat Profile (Official VDS 1.0)' });
  rows.push({
    type: 'data',
    label: 'CORPS Size Modifier & Toughness',
    value: `Size Mod ${signed(sizeMod)} · Toughness ×${toughMult} (${r(hexArea, 1)} hexes, ${r(totalGrossVolM3, 1)} m³)`,
    accent: true,
  });
  const specialArmorTag =
    inp.specialArmor === 'sp'
      ? ' · Special Purpose (×3)'
      : inp.specialArmor === 'ablative'
        ? ' · Ablative (×3)'
        : inp.specialArmor === 'era'
          ? ' · ERA Reactive (×2 vs HEAT)'
          : '';
  rows.push({
    type: 'data',
    label: 'Armor Values (F / S / R / T / B)',
    value: `${effAv.F + subBonusAv} / ${effAv.S + subBonusAv} / ${effAv.R + subBonusAv} / ${effAv.T + subBonusAv} / ${effAv.B + subBonusAv}${inp.turret > 0 ? ` · Turret ${effAv.turret}` : ''}${windowAreaM2 > 0 ? ` · Window AV ${windowAv}` : ''}${inp.hardened ? ` · Hardened ×${inp.hardened}` : ''}${specialArmorTag}${inp.superPlastic ? ' · Super-Plastic (anti-spall)' : ''}`,
    accent: true,
  });
  if (windowAreaM2 > 0) {
    rows.push({
      type: 'data',
      label: 'Windows / Viewports (Transparent)',
      value: `Window AV ${windowAv} (${r(winThickMm, 1)} mm thick · ${r(windowAreaM2, 2)} m² on ${windowZone} · ${r(winMassKg, 0)} kg · ${Math.round(winCost).toLocaleString()} Cr)`,
    });
  }
  rows.push({
    type: 'data',
    label: 'Structure / Power Plant / PT AV',
    value: `${structWaived ? `Monocoque Armor (frame waived; eq AV ${combatStructAv})` : `Combat Struct AV ${combatStructAv} (Frame ${actualStructAv}×5, min ${reqStructAv})`} · Plant AV ${plantAv} · Drive AV ${ptAv}${ffAv > 0 ? ` · Force Field AV ${ffAv}` : ''}`,
    accent: true,
  });
  rows.push({
    type: 'data',
    label:
      isVacuumSpaceDrive
        ? 'Delta-v / Half-Burn Transit'
        : drive.id === 'reaction'
          ? 'Atmo Top Speed / Space Δv'
          : 'Top Speed / Cruise',
    value:
      drive.id === 'reaction' && medium.id === 'vacuum'
        ? `Δv ${r(deltaVMs / 1000, 2)} km/s (½-fuel transit ${r(halfFuelTransitMs / 1000, 2)} km/s) · Safe vs Debris ${r(debrisSafeKps, 0)} km/s`
        : drive.id === 'antigrav' && medium.id === 'vacuum'
          ? `Δv ${r(deltaVMs / 1000, 1)} km/s (½-burn ${r(halfFuelTransitMs / 1000, 1)} km/s · Flip-burn ${r(agSpaceTransitKm / 1e6, 2)}M km) · Safe vs Debris ${r(debrisSafeKps, 0)} km/s`
          : drive.id === 'reaction'
            ? `Atmo ${r(topKph, 0)} km/h (${r(topMs, 1)} m/s) · Space Δv ${r(deltaVMs / 1000, 2)} km/s (½-fuel ${r(halfFuelTransitMs / 1000, 2)} km/s)`
            : `${r(topKph, 0)} km/h (${r(topMs, 1)} m/s) · ${throt.id} ${r(cruiseMs * 3.6, 0)} km/h${hasAfterburner ? ` · AB ${r(afterburnerTopMs * 3.6, 0)} km/h` : ''}`,
    accent: true,
  });
  rows.push({
    type: 'data',
    label: 'Accel / Decel / Turn Mode',
    value:
      drive.id === 'reaction' && burnoutAccelMs2 > accelMs2 * 1.15
        ? `+${r(accelMs2, 1)} → +${r(burnoutAccelMs2, 1)} m/s² (wet→dry) / −${r(decelMs2, 1)} m/s² · Turn Mode ${turnMode}${secondaryTurnMode > 0 ? ` (vector ${secondaryTurnMode})` : ''}`
        : `+${r(accelMs2, 1)} m/s² / −${r(decelMs2, 1)} m/s² · Turn Mode ${turnMode}${drive.id === 'antigrav' && medium.id === 'vacuum' ? ` (1G Lift ${agOneGNetMs2 >= 0 ? `+${r(agOneGNetMs2, 1)} m/s² — Earth takeoff OK` : `${r(agOneGNetMs2, 1)} m/s² — needs <1G`})` : ''}${secondaryTurnMode > 0 ? ` (2nd ${secondaryTurnMode})` : ''}${drive.cat === 'land' && drive.id !== 'hover' ? ` · Susp ${suspRating}` : ''}`,
    accent: true,
  });
  // Official VDS p. 99 Ramming DV & VDS p. 66 Towing Hitch
  const ramVelMs = isVacuumSpaceDrive ? Math.min(halfFuelTransitMs, 1000) : topMs;
  const baseImpactTopDv = ramVelMs > 0 ? Math.ceil(ramVelMs / Math.sqrt(20)) : 0;
  const baseImpactCruiseDv = cruiseMs > 0 ? Math.ceil(cruiseMs / Math.sqrt(20)) : 0;
  const ramTopDv = Math.round(baseImpactTopDv / Math.max(0.01, toughMult));
  const ramCruiseDv = Math.round(baseImpactCruiseDv / Math.max(0.01, toughMult));
  const hitchSummaryText =
    hitchDef.id !== 'none'
      ? `${hitchDef.shortLabel}: ${r(towHitchMassKg, 1)} kg (${Math.round(towHitchCost).toLocaleString()} Cr, AV ${towHitchAv}, rated ${r(effTowRatingKg, 0)} kg${towHitchVolM3 > 0 ? `, ${r(towHitchVolM3, 2)} m³` : ''})`
      : `No hitch installed (ref 1× mass hitch: ${r(refTowHitchMassKg, 1)} kg, ${Math.round(refTowHitchMassKg * 10).toLocaleString()} Cr)`;

  rows.push({
    type: 'data',
    label: 'Loaded / Empty Mass & Cost',
    value: `${r(totalMassKg / 1000, 2)} t (${r(totalMassKg, 0)} kg) · Empty ${r(emptyMassKg / 1000, 2)} t · ${Math.round(totalCost).toLocaleString()} Cr (excl. fuel)`,
    accent: true,
  });
  rows.push({
    type: 'data',
    label: 'Ramming DV & Towing (VDS pp. 66, 99)',
    value: `Ram @ Top: DV ${ramTopDv} (vs Struct AV; cruise DV ${ramCruiseDv}) · ${hitchSummaryText}`,
  });
  if (towedMassKg > 0) {
    rows.push({
      type: 'data',
      label: `Towing Performance (+${r(towedMassKg / 1000, 2)} t load)`,
      value:
        drive.id === 'reaction' && medium.id === 'vacuum'
          ? `Comb. ${r(combMassKg / 1000, 2)} t · Δv ${r(towDeltaVMs / 1000, 2)} km/s · Accel +${r(towAccelMs2, 1)}→+${r(towBurnoutAccelMs2, 1)} m/s² · Turn ${towTurnMode}`
          : drive.id === 'antigrav' && medium.id === 'vacuum'
            ? `Comb. ${r(combMassKg / 1000, 2)} t · Δv ${r(towDeltaVMs / 1000, 1)} km/s · Accel +${r(towAccelMs2, 1)} m/s² · Turn ${towTurnMode}`
            : drive.id === 'reaction'
              ? `Comb. ${r(combMassKg / 1000, 2)} t · Atmo ${r(towTopMs * 3.6, 0)} km/h · Space Δv ${r(towDeltaVMs / 1000, 2)} km/s · Accel +${r(towAccelMs2, 1)} m/s² · Turn ${towTurnMode}`
              : `Comb. ${r(combMassKg / 1000, 2)} t (${r(effLengthM + effTowedLenM, 1)}m) · Top ${r(towTopMs * 3.6, 0)} km/h (${r(towTopMs, 1)} m/s) · +${r(towAccelMs2, 1)} / −${r(towDecelMs2, 1)} m/s²${inp.towedHasBrakes ? '' : ' (unbraked)'} · Turn ${towTurnMode}${towRangeKm > 0 ? ` · Range ${r(towRangeKm, 0)} km` : ''}`,
      accent: true,
    });
  }

  rows.push({ type: 'section', label: '1. Hull Geometry & Surface Treatments' });
  rows.push({
    type: 'data',
    label: 'Shape & Dimensions (L × W × H)',
    value: `${sh.name}${inp.transposeWD ? ' (W/D Swapped)' : ''} · ${r(effLengthM, 2)}m L${slopeExtraLenM > 0.005 ? ` (${r(L, 2)}m hull + ${r(slopeExtraLenM, 2)}m ${inp.slope}° slope)` : ''} × ${r(W, 2)}m W × ${r(D, 2)}m H`,
  });
  rows.push({
    type: 'data',
    label: 'Surface Area & Internal Volume',
    value: `${r(totalSurfaceM2, 2)} m² (F:${r(areaF, 1)} S:${r(areaSOne, 1)}×2 R:${r(areaR, 1)} T:${r(areaT, 1)} B:${r(areaB, 1)}${inp.turret > 0 ? ` Tur:${r(turAreaM2, 1)}` : ''}) · ${r(totalGrossVolM3, 2)} m³`,
  });
  const pctOfVol = (x: number) => r((x / Math.max(0.01, totalGrossVolM3)) * 100, 1);
  rows.push({
    type: 'data',
    label: 'Volume Allocation',
    value: `Used ${r(volUsedM3, 2)} m³ (${pctOfVol(volUsedM3)}%: Rooms/Crew ${pctOfVol(volCrew)}%${volLoadedSpace > 0 ? `, Loaded ${pctOfVol(volLoadedSpace)}%` : ''}, Cargo/Sys ${pctOfVol(volCargoWeap)}%, Power/PT ${pctOfVol(volEngineFuel)}%, Hull/Armor ${pctOfVol(volArmorStruct)}%) · Free ${r(freeVolM3, 2)} m³`,
  });
  rows.push({
    type: 'data',
    label: 'Structure & Armor Mass / Cost',
    value: `Struct ${r(structMassKg, 0)} kg (${Math.round(structCost).toLocaleString()} Cr) · Armor ${r(armorMassKg, 0)} kg (${Math.round(armorCost).toLocaleString()} Cr)${windowAreaM2 > 0 ? ` (incl. ${r(winMassKg, 0)} kg transparent windows)` : ''}`,
  });
  rows.push({
    type: 'data',
    label: 'Armor Thickness (F / S / R / T / B)',
    value: `${r(af.thickMm, 1)} / ${r(as.thickMm, 1)} / ${r(ar.thickMm, 1)} / ${r(at.thickMm, 1)} / ${r(ab.thickMm, 1)} mm (${armorMat.id}, TL ${armorEffTl}, slope ${inp.slope}°${inp.structAsArmor ? ', struct-grade ×2 thk/mass' : ''})${windowAreaM2 > 0 ? ` · Win ${r(winThickMm, 1)} mm` : ''}`,
  });
  if (inp.turret > 0) {
    rows.push({
      type: 'data',
      label: 'Turret Traverse & Machinery (VDS p. 52)',
      value: `Powered ${r(turretRotSec, 1)} turns/360°${turDoublings > 0 ? ` (×${turSpeedMult} speedup)` : ''} · Hand-crank ${r(turretHandSec, 1)} turns · Mass ~${r(turretMassKg, 0)} kg · ${Math.round(turretMachCost).toLocaleString()} Cr`,
    });
  }
  if (radAbateAv > 0) {
    const normRadStop = Math.floor(Math.min(avF, avS, avR, avT, avB) / 2);
    rows.push({
      type: 'data',
      label: 'Radiation Abatement (VDS p. 50)',
      value: `Stops ${radAbateAv * 2} rads/hr (abate AV ${radAbateAv} ×2) + ${normRadStop} normal hull · ${r(radMassKg, 0)} kg · ${Math.round(radCost).toLocaleString()} Cr (Ref: 2/20/100/200/500 rads/hr)`,
    });
  }
  if (inp.waterlineSplit && waterlineBelowFrac > 0) {
    rows.push({
      type: 'data',
      label: 'Waterline Armor Split (VDS p. 51)',
      value: `${r(waterlineBelowFrac * 100, 0)}% hull below waterline at AV ${inp.avBelowWater || 0} (Δ ${signed(r(waterlineArmorDeltaKg, 0))} kg, Δ ${signed(Math.round(waterlineArmorDeltaCost)).toLocaleString()} Cr)`,
    });
  }
  if (ramAv > 0) {
    rows.push({
      type: 'data',
      label: 'Battering Ram (VDS p. 51)',
      value: `AV ${ramAv} over ${r(ramAreaM2, 2)} m² (puncture ${r(ramPunctureAreaM2, 2)} m²) · ${r(ramStats.massKg + ramExtraStructKg, 0)} kg${inp.ramRetrofit ? ' (retrofit +struct)' : ''} · ${Math.round(ramStats.cost).toLocaleString()} Cr`,
    });
  }
  if (spoilerAreaM2 > 0) {
    rows.push({
      type: 'data',
      label: 'Aero Spoilers (VDS p. 59)',
      value: `${r(spoilerAreaM2, 2)} m² · Downforce ${r(spoilerPushKg, 0)} kg (+${r(Math.floor((spoilerPushKg / totalMassKg) * 10) * 0.1, 1)} Turn mult) · Drag ${r(spoilerDragKw, 1)} kW`,
    });
  }
  if (inp.sealing !== 'none' || inp.stealthLevel > 0 || inp.bulkheads > 0 || landingGear !== 'none') {
    rows.push({
      type: 'data',
      label: 'Sealing, Stealth, Gear & Bulkheads',
      value: `${SEAL_OPTS.find((s) => s.id === inp.sealing)?.label}${subCrushDepthM > 0 ? ` (${subCrushDepthM} m depth, +${subBonusAv} AV)` : ''}${inp.stealthLevel > 0 ? ` · Stealth ${stealthDetectMod} Size Mod vs sensors` : ''}${inp.bulkheads > 0 ? ` · ${inp.bulkheads} Bulkheads` : ''}${landingGear !== 'none' ? ` · Gear: ${landingGear} (${r(gearMassKg, 0)} kg, ${Math.round(gearCost).toLocaleString()} Cr)` : ''}`,
    });
  }

  rows.push({ type: 'section', label: '2. Power Plant, Fuel & Propulsion' });
  const effWattsPerKg = plantMassKg > 0 ? (outputKw * 1000) / plantMassKg : wattsPerKg;
  rows.push({
    type: 'data',
    label: 'Power Plant Output & Mass',
    value: `${plantCount > 1 ? `${plantCount}× ${r(singlePlantKw, 1)} kW = ` : ''}${r(outputKw, 1)} kW (${r(effWattsPerKg, effWattsPerKg < 100 ? 1 : 0)} w/kg) · ${r(plantMassKg, 0)} kg (${r(plantVolM3, 2)} m³) · ${Math.round(plantCost).toLocaleString()} Cr${inp.irBaffles ? ' · IR Baffles (+2 stealth)' : ''}`,
  });
  if (inp.auxPlantEnabled && auxPlantKwOut > 0) {
    rows.push({
      type: 'data',
      label: 'Auxiliary Power Plant',
      value: `${r(auxPlantKwOut, 1)} kW (${inp.auxHasGenerator ? `${r(auxPlantElecKw, 1)} kW elec w/ ${r(auxGenMassKg, 1)} kg gen` : 'mech'}) · AV ${auxPlantAv} · ${r(auxPlantMassKg, 0)} kg (${r(auxPlantVolM3, 2)} m³) · Fuel ${r(auxFuelMassKg, 0)} kg (${r(inp.auxEnduranceH, 0)} h) · ${Math.round(auxPlantCost).toLocaleString()} Cr`,
    });
  }
  const fuelVolLabel =
    fuelVolM3 > 0 && fuelVolM3 < 0.01 ? `${r(fuelVolM3, 3)} m³ / ${r(fuelVolM3 * 1000, 1)} L` : `${r(fuelVolM3, 2)} m³`;
  const fmtFuelRate = (rate: number) =>
    rate > 0 && rate < 0.1 ? `${r(rate, 4)} kg/hr (${r(rate * 1000, 1)} g/hr)` : `${r(rate, 2)} kg/hr`;
  const isFullThrottle = throt.id === 'full';
  const transitKmRounded = Math.round(agSpaceTransitKm);
  const transitStr =
    agSpaceTransitKm >= 1e7
      ? ` · Space Transit ${transitKmRounded.toLocaleString()} km (${r(agSpaceTransitKm / 149597870.7, 2)} AU)`
      : agSpaceTransitKm > 0
        ? ` · Space Transit ${transitKmRounded.toLocaleString()} km`
        : '';
  rows.push({
    type: 'data',
    label: 'Fuel Consumption & Endurance',
    value: `${fmtFuelRate(fuelKgPerHr)} @ ${throt.id}${!isFullThrottle ? ` (${fmtFuelRate(fuelKgPerHrFull)} full)` : ''} · ${r(fuelMassKg, fuelMassKg > 0 && fuelMassKg < 10 ? 1 : 0)} kg (${fuelVolLabel}${inp.extFuel ? ' ext.' : ''}${fuelTankArmor !== 'standard' ? `, ${fuelTankArmor.replace('_', '-')} +${r(fuelTankExtraMassKg, 0)} kg` : ''}) · ${r(inp.enduranceH, 1)} h${!isFullThrottle ? ` (${r(fullEnduranceH, 1)} h full)` : ''}${rangeKm > 0 ? ` · Range ${Math.round(rangeKm).toLocaleString()} km` : transitStr}${batteryWhPerKg > 0 ? ` · ${r(batteryWhPerKg, 1)} Wh/kg` : ''} · Fuel ${Math.round(fuelCost).toLocaleString()} Cr`,
  });
  rows.push({
    type: 'data',
    label: 'Maintenance, Radiators, Thermal & Crew',
    value: `Maint ${r(maintHr, 0)} hr · Radiators ${r(radiatorM2, 2)} m²${extRadiatorM2 > 0 ? ` (+${r(extRadiatorM2, 1)} m² ext, ${r(extRadMassKg, 0)} kg)` : ''} (IR ${signed(thermalSigDiff)} Diff to spot)${heatSinkKg > 0 ? ` · Heat Sink ${r(heatSinkKg, 0)} kg (${r(heatSinkSilentSec / 60, 1)} min silent)` : ''} · Cold Start ${r(startupSec, 0)} s · Engine Crew ${engCrew}`,
  });
  rows.push({
    type: 'data',
    label: 'Power Train & Controls',
    value: `${drive.label}${drive.id === 'water_prop' && marineHull !== 'displacement' ? ` [${marineHull}]` : ''}${effWingConfig === 'vtol' ? ' [VTOL]' : ''}${inp.secondaryDrive !== 'none' ? ` + ${inp.secondaryDrive}` : ''} · ${r(ptMassKg, 0)} kg (${r(ptVolM3, 2)} m³) · ${Math.round(ptCost).toLocaleString()} Cr · ${ctrl.label}`,
  });
  if (inp.secondaryDrive === 'reaction_booster' && boosterAccelMs2 > 0) {
    rows.push({
      type: 'data',
      label: 'Secondary Reaction Booster',
      value: `+${r(boosterAccelMs2, 1)} m/s² boost (combined +${r(accelMs2 + boosterAccelMs2, 1)} m/s², ${r((accelMs2 + boosterAccelMs2) / 9.81, 1)} G) · Burn ${r(boosterBurnSec, 1)} s · Booster Δv ${r(boosterDeltaV, 0)} m/s (${r(boosterFuelKg, 0)} kg fuel)`,
    });
  } else if (inp.secondaryDrive !== 'none' && secTopMs > 0) {
    rows.push({
      type: 'data',
      label: `Secondary Drive (${inp.secondaryDrive})`,
      value: `Top ${r(secTopMs * 3.6, 0)} km/h (${r(secTopMs, 1)} m/s) · Accel +${r(secAccelMs2, 1)} m/s² (${r(inp.secDriveKw > 0 ? inp.secDriveKw : outputKw, 1)} kW)`,
    });
  }
  if (drive.id === 'reaction') {
    const isIon = usedReactMult <= 60;
    const dilNote =
      (inp.specialPlant === 'fission' || inp.specialPlant === 'fusion' || inp.specialPlant === 'antimatter') &&
      (inp.reactDilutionPct || 0) > 0
        ? ` · Hybrid ${r(100 - (inp.reactDilutionPct || 0), 0)}%/${r(inp.reactDilutionPct || 0, 0)}% H₂`
        : '';
    rows.push({
      type: 'data',
      label: isIon ? 'Reaction Thruster (Ion ≤×60)' : 'Reaction Thruster Telemetry',
      value: `Isp ${r(isp, 0)} s (vₑ ${r(veMs / 1000, 2)} km/s${dilNote}) · Δv ${r(deltaVMs / 1000, 2)} km/s (½-fuel ${r(halfFuelTransitMs / 1000, 2)} km/s) · Mult ×${Math.round(usedReactMult).toLocaleString()} / ×${Math.round(maxReactMult).toLocaleString()} · Burn ${r(reactFuelKgSec, 3)} kg/s · Thrust ${r(reactThrustKg, 0)} kgf (${r(accelMs2 / G0, 2)} G) · Fuel ${r(fuelMassPct, 1)}% mass`,
    });
  }
  if (inp.jumpDrive) {
    const hyperPcPer100h = r(0.1 * tl * tl, 1);
    rows.push({
      type: 'data',
      label: 'FTL Jump Drive (VDS pp. 34–35)',
      value: `${r(jumpMassKg, 0)} kg (${r(jumpVolM3, 2)} m³) · Power ${r(jumpKw, 1)} kW (${jumpSharesMain ? 'shared w/ main plant' : 'dedicated continuous'})${jumpPulseBankKg > 0 ? ` · Pulse Bank ${r(jumpPulseBankKg, 0)} kg (×100 1s burst)` : ''} · Hyperspace ${hyperPcPer100h} pc / 100 hr · ${Math.round(jumpCost).toLocaleString()} Cr`,
    });
  }
  if (drive.id === 'earthborer') {
    rows.push({
      type: 'data',
      label: 'Earthborer Rock Tunnelling (VDS p. 33)',
      value: `${r(earthborerMs, 3)} m/s (${r(earthborerMs * 3600, 1)} m/hr) through solid rock (Front Area ${r(areaF, 2)} m² @ ${r(effDriveKw / 1000, 2)} MW)`,
    });
  }
  if (drive.id === 'ornithopter') {
    rows.push({
      type: 'data',
      label: 'Ornithopter Flight Profile (VDS p. 32)',
      value: 'VTOL / zero stall speed · Subsonic (<300 m/s) · Max Partial Optimal streamlining · 60 hr exotic structural maint',
    });
  }
  if (drive.cat === 'land' && drive.id !== 'hover') {
    const rampJumpM = topMs > 0 ? (topMs * topMs) / 10 : 0;
    rows.push({
      type: 'data',
      label: 'Ground Pressure & 45° Ramp Jump (VDS p. 11, 105)',
      value: `${groundPressureInfo(effLengthM, W, totalMassKg, drive.id, inp.wideTracks, inp.railDrive, suspRating)} · 45° Ramp Jump ${r(rampJumpM, 1)} m`,
    });
  }
  if (hoverLiftKw > 0) {
    rows.push({
      type: 'data',
      label: 'Hovercraft Lift Requirement',
      value: `${r(hoverLiftKw, 1)} kW cushion lift deducted (bottom ${r(areaB, 1)} m²)`,
    });
  }
  if (drive.id === 'water_prop' && inp.sealing !== 'sub') {
    rows.push({
      type: 'data',
      label: 'Marine Buoyancy & Draft',
      value: `Density ${r(submergedDensity, 0)} kg/m³ · ${r(draftPct, 0)}% submerged · Draft ${r(draftM, 2)} m · Hull: ${marineHull}`,
    });
  }
  if (ltaGas !== 'none' || ltaHullType !== 'none') {
    const stowedM3 = ltaHullType === 'balloon' || ltaHullType === 'non_rigid' ? (structMassKg + rigidEnvStats.massKg) / 100 : 0;
    rows.push({
      type: 'data',
      label: 'Lighter-Than-Air Buoyancy & Hull (VDS p. 40)',
      value: `${ltaGas !== 'none' ? `${ltaGas.replace('_', ' ')} (${ltaLiftPerM3} kg/m³) ${r(ltaEffVolM3, 0)} m³ · Lift ${r(ltaLiftKg, 0)} kg · Net ${signed(Math.round(ltaNetBuoyancyKg))} kg` : 'No gas selected'}${ltaHullType !== 'none' ? ` · Hull: ${ltaHullType}${ltaHullType === 'non_rigid' ? ` (max ${tl * 2} m/s)` : ltaHullType === 'rigid' ? ' (×0.25 struct + AV1 skin)' : ' (unpowered, Acc/Turn 1)'}${stowedM3 > 0 ? ` · Stowed ${r(stowedM3, 1)} m³` : ''}` : ''}`,
    });
  }
  if (wingAreaM2 > 0) {
    const wingCfgLabel =
      effWingConfig === 'swing'
        ? 'Swing-Wing'
        : effWingConfig === 'vtol'
          ? 'VTOL'
          : effWingConfig === 'folding'
            ? 'Folding'
            : 'Fixed';
    rows.push({
      type: 'data',
      label: 'Wings, Stall, Glide & Runway',
      value: `${wingCfgLabel} ${r(wingAreaM2, 1)} m² (${r(wingMassKg, 0)} kg incl. skin) · Min Lift ${r(liftKw, 1)} kW · Stall ${r(stallMs * 3.6, 0)} km/h (${r(stallMs, 1)} m/s) · Glide ${r(glideRatio, 1)}:1 · Runway ${effWingConfig === 'vtol' ? '0 m (VTOL)' : `${r(runwayM, 0)} m`}`,
    });
  }
  if (drive.id === 'heli') {
    rows.push({
      type: 'data',
      label: 'Helicopter Rotor System',
      value: `${inp.rotorBlades} blades · Vert Lift ${r(heliVertAccel, 1)} m/s² (≥10 hover) · Tip ${inp.rotorTipVel} m/s · Min Blade ${r(minBladeLenM, 2)} m · Vne ${r(Math.max(30, 300 - inp.rotorTipVel) * 3.6, 0)} km/h`,
    });
  }

  rows.push({ type: 'section', label: '3. Crew, Systems, Sensors & Payload' });
  const inhabSplit =
    quartersVolM3 > 0
      ? `Seats ${r(seatsVolM3, 1)} m³ + Rooms/Fac ${r(quartersVolM3, 1)} m³ = ${r(inhabitedVolM3, 2)} m³ (${pctOfVol(inhabitedVolM3)}% hull)`
      : `${r(inhabitedVolM3, 2)} m³`;
  const customRoomSummary =
    validCustomRooms.length > 0
      ? ` · Custom: ${validCustomRooms.map((rm) => `${rm.qty > 1 ? `${rm.qty}× ` : ''}${rm.name}`).join(', ')} (${r(customRoomsVolM3, 1)} m³, ${r(customRoomsMassKg, 0)} kg${customRoomsKw > 0 ? `, ${r(customRoomsKw, 1)} kW` : ''})`
      : '';
  rows.push({
    type: 'data',
    label: 'Crew, Passengers & Accommodations',
    value: `${inp.crew} crew + ${inp.passengers} pax${isExternalSeating ? ' [External / Saddle · 0 m³ internal · exposed]' : ''}${remoteMode !== 'crewed' ? ` [${remoteMode === 'remote_drone' ? 'Remote Drone' : 'AI Autonomous'}]` : ''} (${r(peopleMassKg + seatsMassKg + quartersMassKg + customRoomsMassKg, 0)} kg, ${inhabSplit})${quartersMassKg + customRoomsMassKg > 0 ? ` · Facilities ${Math.round(quartersCost + customRoomsCost).toLocaleString()} Cr` : ''}${customRoomSummary}`,
  });
  if (loadedSpaceM3 > 0 || loadedSpaceKg > 0) {
    rows.push({
      type: 'data',
      label: visCfg.loadedLabel || 'Loaded Space / Mission Bay',
      value: `${r(loadedSpaceM3, 2)} m³ (${pctOfVol(loadedSpaceM3)}% hull) · ${r(loadedSpaceKg, 0)} kg payload loaded`,
    });
  }
  if (climLvl > 0 || inp.lifeSupport !== 'none' || inp.disasterSys || inp.escapeSys !== 'none' || gravCompG > 0) {
    rows.push({
      type: 'data',
      label: 'Environmental & Safety Systems',
      value: `${climLvl > 0 ? `Climate ±${climLvl * 20}°C` : 'No Clim'}${inp.lifeSupport !== 'none' ? ` · Life Support (${inp.lifeSupport})` : ''}${inp.disasterSys ? ` · Disaster Skill ${disasterSkill}` : ''}${inp.escapeSys !== 'none' ? ` · Escape (${inp.escapeSys})` : ''}${gravCompG > 0 ? ` · Grav Comp −${gravCompG}G (${r(gravCompMassKg, 0)} kg, ${r(gravCompKw, 1)} kW)` : ''}`,
    });
  }
  if (sensR > 0 || commR > 0 || ecmR > 0 || compR > 0 || inp.stabilizers > 0) {
    rows.push({
      type: 'data',
      label: 'Sensors, Comms, ECM & Electronics',
      value: `${sensR > 0 ? `Sensor R${sensR} (${inp.sensorPassive ? 'Passive' : 'Active'} ${inp.sensorArc}°, ${r(sensMassKg, 1)} kg${!inp.sensorPassive ? `, Ant ${sensR * sensR} m²` : ''})` : 'No Sensors'}${commR > 0 ? ` · Comms R${commR}${inp.commsEncrypted ? ' [Enc]' : ''} (${r(commMassKg, 1)} kg)` : ''}${ecmR > 0 ? ` · ECM R${ecmR}` : ''}${compR > 0 ? ` · Comp R${compR} (${r(compMassKg, 1)} kg)` : ''}${inp.stabilizers > 0 ? ` · Stab +${inp.stabilizers} (${r(stabMassKg, 0)} kg)` : ''} · Aux ${r(auxKw, 1)} kW`,
    });
    if (sensR > 0 && !inp.sensorPassive) {
      rows.push({
        type: 'data',
        label: 'Active Sensor Resolution (VDS p. 91)',
        value: `Antenna ${sensR * sensR} m² · ${sensorResolutionStr(tl)}`,
      });
    }
  }
  if (extraAccMassKg > 0 || sparePartsMassKg > 0 || opulenceIdx > 0) {
    const extParts: string[] = [];
    if (artGravM3 > 0) extParts.push(`Art. Gravity ${r(artGravM3, 0)} m³ @ ${artGravG}G (${r(artGravKw, 1)} kW)`);
    if (opulenceIdx > 0) extParts.push(`Opulence ×${opulenceMult} (+${Math.round(opulenceExtraCost).toLocaleString()} Cr)`);
    if (inp.headlights) extParts.push('Headlights (20kg)');
    if (smokeCount > 0) extParts.push(`${smokeCount}× Smoke/Chaff`);
    if (hardpointKg > 0) extParts.push(`Hardpoints ${r(hardpointKg, 0)} kg cap`);
    if (hangarM3 > 0) extParts.push(`Hangar ${r(hangarM3, 1)} m³ (fits ${r(hangarM3 / 3, 1)} m³ craft)`);
    if (craneKg > 0) extParts.push(`Crane ${r(craneKg, 0)} kg lift`);
    if (inp.snorkelOrProbe) extParts.push('Snorkel/Refuel Probe');
    if (foodDays > 0) extParts.push(`Rations ${foodDays} person-days`);
    if (inp.sparePartsKit) extParts.push(`Spare Parts Kit (${r(sparePartsMassKg, 0)} kg, ${Math.round(sparePartsCost).toLocaleString()} Cr)`);
    if (inp.securitySystem) extParts.push(`Security Sys (Diff ${tl})`);
    rows.push({ type: 'data', label: 'Extra Accessories & Fit-Out', value: extParts.join(' · ') });
  }
  rows.push({
    type: 'data',
    label: 'Cargo & Mounted Weapons',
    value: `Cargo ${r(cargoMassKg, 0)} kg (${r(cargoVolM3, 2)} m³)${extCargoKg > 0 ? ` + Ext. ${r(extCargoKg, 0)} kg` : ''} · Weapons ${r(totalWeapMassKg, 0)} kg (${r(totalWeapVolM3, 2)} m³, ${Math.round(totalWeapCost).toLocaleString()} Cr)${qwCount > 0 ? ` [incl. ${qwCount}× ${qwKind} @ ${r(qwMassEach, 1)} kg${qwEnergyKwPerShot > 0 ? `, ${r(qwEnergyKwPerShot, 1)} kW/shot, bank ${r(qwBankMassKg, 1)} kg` : `, ammo ${r(qwAmmoEachKg, 2)} kg/rd`}]` : ''}`,
  });
  // Campaigning Economics & Space Flip-and-Burn (VDS pp. 105–106)
  rows.push({
    type: 'data',
    label: 'Charter, Insurance, Tax & Resale (VDS p. 105)',
    value: `Charter ~${Math.round(totalCost * 0.002).toLocaleString()} Cr/day (0.2%) · Ins. ~${Math.round(totalCost * 0.001).toLocaleString()} Cr/mo (0.1%) · Tax ${Math.round(totalCost * 0.02).toLocaleString()} Cr/yr (2%) · Yr1/Yr5 Resale ${Math.round(totalCost * 0.8).toLocaleString()} / ${Math.round(totalCost * Math.pow(0.8, 5)).toLocaleString()} Cr`,
  });
  if (isVacuumSpaceDrive && accelMs2 > 0.01) {
    const moonHrs = (2 * Math.sqrt(4e8 / accelMs2)) / 3600;
    const marsDays = (2 * Math.sqrt(1e11 / accelMs2)) / 86400;
    rows.push({
      type: 'data',
      label: 'Flip-and-Burn Space Transit (VDS p. 106)',
      value: `Moon (400k km): ${r(moonHrs, 1)} hr · Mars (100M km): ${r(marsDays, 1)} days @ ${r(accelMs2, 2)} m/s² · Front Micrometeoroid Safe ≤${r(debrisSafeKps, 0)} km/s (175 DV / 100 km/s)`,
    });
  }

  rows.push(
    ...buildCraftingBugRows({
      massKg: emptyMassKg,
      tl,
      costCr: totalCost,
      complexity:
        drive.cat === 'air' ||
        drive.cat === 'space' ||
        drive.id === 'antigrav' ||
        drive.id === 'heli' ||
        inp.specialPlant !== 'none' ||
        inp.secondaryDrive !== 'none' ||
        inp.sealing === 'sub'
          ? 'complex'
          : 'normal',
      cuttingEdge: tl >= 14 || inp.specialPlant === 'antimatter' || drive.id === 'antigrav',
    })
  );

  // Non-error Outlier / Benchmark Advisories
  const outliers: string[] = [];
  if (medium.id !== 'vacuum' && topMs >= 1700) {
    outliers.push(`Hypersonic atmospheric speed (${r(topMs / 340, 1)} Mach / ${r(topKph, 0)} km/h): Scramjet / re-entry vehicle regime — verify power & streamlining if unintended.`);
  } else if (medium.id !== 'vacuum' && drive.cat === 'air' && topMs >= 850) {
    outliers.push(`High supersonic speed (${r(topMs / 340, 1)} Mach / ${r(topKph, 0)} km/h): SR-71 / MiG-25 high-Mach interceptor class.`);
  } else if (drive.cat === 'land' && !inp.railDrive && topKph >= 350) {
    outliers.push(`Extreme land speed (${r(topKph, 0)} km/h): Supercar / land-speed-record class.`);
  } else if (drive.cat === 'marine' && topKph >= 120) {
    outliers.push(`Extreme marine speed (${r(topKph, 0)} km/h): Racing hydroplane / supercavitating craft class.`);
  }
  const netCrewGLoadMs2 = Math.max(0, Math.max(accelMs2 + boosterAccelMs2, turnMode) - gravCompG * 10);
  if (netCrewGLoadMs2 >= 100 && people > 0) {
    outliers.push(`Extreme G-load (${r(netCrewGLoadMs2 / 10, 1)} G net${gravCompG > 0 ? ` after −${gravCompG}G comp` : ''}): Exceeds sustained unassisted human tolerance — add Gravity Compensators or switch to Remote/AI Drone in Section 5 (VDS p. 126).`);
  }
  if (effAv.F + ffAv >= 500) {
    outliers.push(`Heavy armor class (Front eff. AV ${effAv.F + ffAv}): Main Battle Tank / armored warship protection tier.`);
  }
  if (drive.id === 'reaction' && deltaVMs / 1000 >= 1000) {
    outliers.push(`Torchship Δv (${r(deltaVMs / 1000, 0)} km/s): Interplanetary brachistochrone / high-Isp fusion-antimatter class.`);
  }
  if (totalMassKg >= 10000000) {
    outliers.push(`Megastructure / capital ship mass (${r(totalMassKg / 1000, 0)} t): Naval cruiser / starship scale.`);
  }
  if (qwCount > 0 && inp.qwDv >= 100) {
    outliers.push(`Heavy mounted weapon (CORPS DV ${inp.qwDv}): Light tank cannon / heavy autocannon class.`);
  }
  if (maintHr > 0 && inp.enduranceH > maintHr) {
    outliers.push(
      `Endurance (${r(inp.enduranceH, 1)} h) exceeds power plant service interval (${r(maintHr, 0)} h) — mid-trip maintenance required.`
    );
  }

  const title = `TL${tl} ${drive.label} (${sh.name.split(' ')[0]}, ${r(L, 1)}m)`;

  return {
    title,
    rows,
    warnings,
    outliers,
    debug: {
      mode: 'vehicle_vds',
      input: inp,
      derived: {
        L: r(effLengthM, 2),
        W: r(W, 2),
        D: r(D, 2),
        surfaceM2: r(totalSurfaceM2, 2),
        grossVolM3: r(totalGrossVolM3, 2),
        usedVolM3: r(volUsedM3, 2),
        totalMassKg: r(totalMassKg, 1),
        emptyMassKg: r(emptyMassKg, 1),
        outputKw: r(outputKw, 2),
        auxPlantKw: r(auxPlantKwOut, 2),
        auxKw: r(auxKw, 2),
        jumpKw: r(jumpKw, 2),
        plantMassKg: r(plantMassKg, 1),
        fuelMassKg: r(fuelMassKg, 1),
        ptMassKg: r(ptMassKg, 1),
        structMassKg: r(structMassKg, 1),
        armorMassKg: r(armorMassKg, 1),
        topMs: r(topMs, 2),
        deltaVMs: r(deltaVMs, 2),
        halfFuelTransitMs: r(halfFuelTransitMs, 2),
        veMs: r(veMs, 2),
        accelMs2: r(accelMs2, 2),
        decelMs2: r(decelMs2, 2),
        turnMode,
        isp: r(isp, 1),
        usedReactMult: Math.round(usedReactMult),
        thermalSigDiff,
        maintHr: r(maintHr, 0),
        agOneGNetMs2: r(agOneGNetMs2, 2),
        extRadiatorM2: r(extRadiatorM2, 1),
        heatSinkKg: r(heatSinkKg, 0),
        ltaLiftKg: r(ltaLiftKg, 0),
        gravCompG,
        wingConfig: effWingConfig,
        towHitchMassKg: r(towHitchMassKg, 1),
        towRatingKg: r(effTowRatingKg, 0),
        towedMassKg: r(towedMassKg, 0),
        towTopMs: r(towTopMs, 2),
        towDeltaVMs: r(towDeltaVMs, 2),
        towAccelMs2: r(towAccelMs2, 2),
        towDecelMs2: r(towDecelMs2, 2),
        towTurnMode,
        towRangeKm: r(towRangeKm, 0),
        windowAreaM2: r(windowAreaM2, 2),
        windowAv,
        windowThickMm: r(winThickMm, 1),
        windowZone,
        customRoomsVolM3: r(customRoomsVolM3, 2),
        customRoomsMassKg: r(customRoomsMassKg, 1),
        loadedSpaceM3: r(loadedSpaceM3, 2),
        loadedSpaceKg: r(loadedSpaceKg, 1),
        totalCostCr: Math.round(totalCost),
      },
      warnings,
      outliers,
    },
    visual: {
      shape: sh.key,
      lengthM: L + slopeExtraLenM,
      widthM: W,
      depthM: D,
      turret: inp.turret,
      slope: inp.slope,
      driveId: drive.id,
      driveCat: drive.cat,
      mediumId: medium.id,
      hasWings: wingAreaM2 > 0,
      effAv: {
        F: effAv.F + subBonusAv,
        S: effAv.S + subBonusAv,
        R: effAv.R + subBonusAv,
        T: effAv.T + subBonusAv,
        B: effAv.B + subBonusAv,
        turret: effAv.turret,
      },
      windowAreaM2,
      windowAv,
      windowThickMm: winThickMm,
      windowZone,
      enginePos: visCfg.enginePos || 'rear',
      volTotal: totalGrossVolM3,
      volUsed: volUsedM3,
      volBreakdown: {
        armorStruct: volArmorStruct,
        engineFuel: volEngineFuel,
        crew: volCrew,
        loadedSpace: volLoadedSpace,
        cargoWeap: volCargoWeap,
      },
      roomsList,
      roomLayout: visCfg.roomLayout,
      topKph,
      topMs,
      deltaVMs,
      halfFuelTransitMs,
      agSpaceTransitKm,
      agOneGNetMs2,
      enduranceH: Math.max(0, inp.enduranceH || 0),
      accelMs2,
      decelMs2,
      turnMode,
      corpsSizeMod: sizeMod,
      toughnessMult: toughMult,
      structAv: combatStructAv,
      totalMassKg,
      rangeKm,
      overVolume,
    },
  };
}

export function formatVehicleDiscord(res: VehicleResult): string {
  const lines = [`**${res.title}**`, '```'];
  for (const row of res.rows) {
    if (row.type === 'section') lines.push(`\n=== ${row.label} ===`);
    else if (row.type === 'error') lines.push(`! WARNING: ${row.message}`);
    else lines.push(`${row.label}: ${row.value}`);
  }
  lines.push('```');
  return lines.join('\n');
}
