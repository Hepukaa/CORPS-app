/**
 * Exact CORPS Item Size Calculator (General Gear, Containers, Armor/Clothing, Shields, Weapons)
 * + Derived Breaking Things & Concealment Size Rules.
 */

export type BreakingConstructionType = 'delicate' | 'normal' | 'tough' | 'homogeneous';

export interface ArmorAreaPreset {
  id: string;
  label: string;
  areaM2: number;
}

export interface ArmorThicknessPreset {
  id: string;
  label: string;
  thicknessMm: number;
}

export const ARMOR_AREA_PRESETS: ArmorAreaPreset[] = [
  { id: 'vest', label: 'Vest (0.38 m²)', areaM2: 0.38 },
  { id: 'torso', label: 'Torso (0.60 m²)', areaM2: 0.6 },
  { id: 'arms', label: 'Arms (0.40 m²)', areaM2: 0.4 },
  { id: 'legs', label: 'Legs (0.40 m²)', areaM2: 0.4 },
  { id: 'whole_body', label: 'Whole Body (1.65 m²)', areaM2: 1.65 },
  { id: 'head', label: 'Head / Helmet (0.14 m²)', areaM2: 0.14 },
];

export const ARMOR_THICKNESS_PRESETS: ArmorThicknessPreset[] = [
  { id: 'kevlar_1', label: 'Kevlar I / Soft (8 mm)', thicknessMm: 8 },
  { id: 'leather_mail', label: 'Leather / Mail (10 mm)', thicknessMm: 10 },
  { id: 'kevlar_2', label: 'Kevlar II / IIIA (11 mm)', thicknessMm: 11 },
  { id: 'padded_quilted', label: 'Padded / Quilted (20 mm)', thicknessMm: 20 },
  { id: 'light_cloth', label: 'Common Cloth (2 mm)', thicknessMm: 2 },
  { id: 'heavy_coat', label: 'Heavy Coat / Winter (15 mm)', thicknessMm: 15 },
];

export interface GeneralGearSizeResult {
  volumeL: number;
  size: number;
  isTinySizeZero: boolean;
  packedSizeContribution: number;
  formulaNote: string;
}

export function calcBoxGearSize(lengthCm: number, widthCm: number, heightCm: number): GeneralGearSizeResult {
  const L = Math.max(0, Number(lengthCm) || 0);
  const W = Math.max(0, Number(widthCm) || 0);
  const H = Math.max(0, Number(heightCm) || 0);
  const volumeL = (L * W * H) / 1000;
  const size = volumeL < 0.5 ? 0 : Math.round(volumeL);
  return {
    volumeL: Math.round(volumeL * 1000) / 1000,
    size,
    isTinySizeZero: size === 0,
    packedSizeContribution: size === 0 ? 0.2 : size,
    formulaNote: `round((${L} × ${W} × ${H}) / 1000) = round(${(Math.round(volumeL * 100) / 100).toFixed(2)} L) = Size ${size}`,
  };
}

export function calcCylinderGearSize(radiusCm: number, heightCm: number): GeneralGearSizeResult {
  const r = Math.max(0, Number(radiusCm) || 0);
  const h = Math.max(0, Number(heightCm) || 0);
  const volumeL = (Math.PI * r * r * h) / 1000;
  const size = volumeL < 0.5 ? 0 : Math.round(volumeL);
  return {
    volumeL: Math.round(volumeL * 1000) / 1000,
    size,
    isTinySizeZero: size === 0,
    packedSizeContribution: size === 0 ? 0.2 : size,
    formulaNote: `round((π × ${r}² × ${h}) / 1000) = round(${(Math.round(volumeL * 100) / 100).toFixed(2)} L) = Size ${size}`,
  };
}

export function calcDirectVolumeSize(volumeL: number): GeneralGearSizeResult {
  const v = Math.max(0, Number(volumeL) || 0);
  const size = v < 0.5 ? 0 : Math.round(v);
  return {
    volumeL: Math.round(v * 1000) / 1000,
    size,
    isTinySizeZero: size === 0,
    packedSizeContribution: size === 0 ? 0.2 : size,
    formulaNote: `round(${(Math.round(v * 100) / 100).toFixed(2)} L) = Size ${size}`,
  };
}

export interface ContainerSizeResult {
  exteriorSize: number;
  internalCapacitySize: number;
  volumeL: number;
  formulaNote: string;
}

export function calcContainerSize(outerVolumeL: number): ContainerSizeResult {
  const v = Math.max(0, Number(outerVolumeL) || 0);
  const exteriorSize = v < 0.5 ? 0 : Math.round(v);
  const internalCapacitySize = Math.floor(0.9 * exteriorSize);
  return {
    exteriorSize,
    internalCapacitySize,
    volumeL: Math.round(v * 100) / 100,
    formulaNote: `Exterior Size ${exteriorSize} (${(Math.round(v * 10) / 10).toFixed(1)} L) → Internal Capacity floor(0.90 × ${exteriorSize}) = ${internalCapacitySize} Size`,
  };
}

export interface ArmorClothingSizeResult {
  size: number;
  rawLiters: number;
  mode: 'area_thickness' | 'folded_density';
  formulaNote: string;
}

export function calcArmorClothingSize(opts: {
  mode: 'area_thickness' | 'folded_density';
  areaM2: number;
  thicknessMm: number;
  massKg: number;
  packingDensityKgPerL: number;
}): ArmorClothingSizeResult {
  if (opts.mode === 'folded_density') {
    const m = Math.max(0, Number(opts.massKg) || 0);
    const d = Math.max(0.05, Number(opts.packingDensityKgPerL) || 0.175);
    const rawL = m / d;
    const size = rawL < 0.5 ? 0 : Math.round(rawL);
    return {
      size,
      rawLiters: Math.round(rawL * 100) / 100,
      mode: 'folded_density',
      formulaNote: `round(${m} kg / ${d} kg/L) = round(${(Math.round(rawL * 100) / 100).toFixed(2)} L) = Size ${size}`,
    };
  }
  const a = Math.max(0, Number(opts.areaM2) || 0);
  const t = Math.max(0, Number(opts.thicknessMm) || 0);
  const rawL = a * t; // 1 m² × 1 mm = 1 L
  const size = rawL < 0.5 ? 0 : Math.round(rawL);
  return {
    size,
    rawLiters: Math.round(rawL * 100) / 100,
    mode: 'area_thickness',
    formulaNote: `round(${a} m² × ${t} mm) = round(${(Math.round(rawL * 100) / 100).toFixed(2)} L) = Size ${size}`,
  };
}

export interface ShieldDualSizeResult {
  materialSize: number;
  packingSize: number;
  materialLiters: number;
  packingLiters: number;
  formulaNote: string;
}

export function calcShieldDualSize(opts: {
  areaM2: number;
  thicknessMm: number;
  lengthCm: number;
  widthCm: number;
  depthCm: number;
}): ShieldDualSizeResult {
  const a = Math.max(0, Number(opts.areaM2) || 0);
  const t = Math.max(0, Number(opts.thicknessMm) || 0);
  const matL = a * t;
  const materialSize = matL < 0.5 ? 0 : Math.round(matL);

  const L = Math.max(0, Number(opts.lengthCm) || 0);
  const W = Math.max(0, Number(opts.widthCm) || 0);
  const D = Math.max(0, Number(opts.depthCm) || 0);
  const packL = (L * W * D) / 1000;
  const packingSize = packL < 0.5 ? 0 : Math.round(packL);

  return {
    materialSize,
    packingSize,
    materialLiters: Math.round(matL * 100) / 100,
    packingLiters: Math.round(packL * 100) / 100,
    formulaNote: `Material (Breaking Things): Size ${materialSize} (${(Math.round(matL * 10) / 10).toFixed(1)} L) · Packing (Cargo/Storage): Size ${packingSize} (${(Math.round(packL * 10) / 10).toFixed(1)} L)`,
  };
}

export interface WeaponSizeInput {
  lengthCm: number;
  massKg: number;
  extendedMagOver20Cm?: boolean;
  drumOrBoxMag?: boolean;
  foldingStockFolded2H?: boolean;
  foldingStockUnfolded1H?: boolean;
}

export interface WeaponSizeResult {
  locations: number;
  massPerLocKg: number;
  tierLabel: string;
  baseSize: number;
  modifiersTotal: number;
  size: number;
  formulaNote: string;
}

/**
 * Route 2 — Exact BTRC 3G3 → CORPS Weapon Size Formula
 */
export function calcWeaponCorpsSize(inp: WeaponSizeInput): WeaponSizeResult {
  const lengthCm = Math.max(1, Number(inp.lengthCm) || 15);
  const massKg = Math.max(0.01, Number(inp.massKg) || 0.5);
  const locations = Math.max(1, Math.ceil(lengthCm / 15.0));
  const massPerLoc = massKg / locations;

  let baseSize = 0;
  let tierLabel = 'VS';

  if (massPerLoc <= 0.5) {
    tierLabel = 'VS (≤0.50 kg/loc)';
    baseSize = locations - (massPerLoc < 0.25 ? 1 : 0);
  } else if (massPerLoc <= 4.0) {
    tierLabel = 'S (≤4.00 kg/loc)';
    baseSize = 1 + 2 * (locations - 1) + (massPerLoc > 0.75 ? 1 : 0);
  } else if (massPerLoc <= 32.0) {
    tierLabel = 'M (≤32.00 kg/loc)';
    baseSize = 3 + 3 * (locations - 1);
  } else {
    let tier = 3;
    let threshold = 32.0;
    while (massPerLoc > threshold && tier < 20) {
      tier += 1;
      threshold *= 8;
    }
    tierLabel = `Large+ (Tier ${tier}, ≤${threshold} kg/loc)`;
    baseSize = tier + (tier + 1) * (locations - 1);
  }

  let modifiersTotal = 0;
  const modBits: string[] = [];
  if (inp.extendedMagOver20Cm) {
    modifiersTotal += 1;
    modBits.push('+1 ext mag >20cm');
  }
  if (inp.drumOrBoxMag) {
    modifiersTotal += 2;
    modBits.push('+2 drum/box mag');
  }
  if (inp.foldingStockFolded2H) {
    modifiersTotal -= 3;
    modBits.push('−3 folded stock (2H)');
  }
  if (inp.foldingStockUnfolded1H) {
    modifiersTotal += 3;
    modBits.push('+3 unfolded stock (1H)');
  }

  const size = Math.max(0, baseSize + modifiersTotal);
  const mplRounded = Math.round(massPerLoc * 1000) / 1000;
  return {
    locations,
    massPerLocKg: mplRounded,
    tierLabel,
    baseSize,
    modifiersTotal,
    size,
    formulaNote: `${locations} loc (${mplRounded} kg/loc, ${tierLabel}) → base ${baseSize}${modBits.length ? ` (${modBits.join(', ')})` : ''} = Size ${size}`,
  };
}

/**
 * Route 3A — Breaking Things Effective Size Cap
 */
export function calcBreakingEffectiveSize(
  size: number,
  construction: BreakingConstructionType
): { effectiveSize: number; capLabel: string } {
  const sz = Math.max(0, Math.round(Number(size) || 0));
  if (construction === 'delicate') {
    return { effectiveSize: Math.min(sz, 5), capLabel: 'Delicate (max 5)' };
  }
  if (construction === 'normal') {
    return { effectiveSize: Math.min(sz, 10), capLabel: 'Normal (max 10)' };
  }
  if (construction === 'tough') {
    return { effectiveSize: Math.min(sz, 20), capLabel: 'Tough (max 20)' };
  }
  return { effectiveSize: sz, capLabel: 'Homogeneous (uncapped)' };
}

/**
 * Route 3B — Concealment Size Rules Integration
 */
export function calcConcealmentSizeCheck(opts: {
  size: number;
  isPlasticFirearm: boolean;
  isRigidItem: boolean;
  itemLengthCm: number;
  maxGarmentDimCm: number;
}): {
  visualSize: number;
  metalDetectorSize: number;
  packedSizeContribution: number;
  rigidExceedsLimit: boolean;
  warningText: string;
} {
  const visualSize = Math.max(0, Math.round(Number(opts.size) || 0));
  const metalDetectorSize = opts.isPlasticFirearm ? Math.floor(visualSize * 0.5) : visualSize;
  const packedSizeContribution = visualSize === 0 ? 0.2 : visualSize;
  const itemLen = Math.max(0, Number(opts.itemLengthCm) || 0);
  const maxDim = Math.max(0, Number(opts.maxGarmentDimCm) || 0);
  const rigidExceedsLimit = Boolean(opts.isRigidItem && maxDim > 0 && itemLen > maxDim);
  const warningText = rigidExceedsLimit
    ? `Rigid item (${itemLen} cm) exceeds garment/container max concealable dimension (${maxDim} cm) — cannot be fully concealed without protruding!`
    : '';
  return {
    visualSize,
    metalDetectorSize,
    packedSizeContribution,
    rigidExceedsLimit,
    warningText,
  };
}
