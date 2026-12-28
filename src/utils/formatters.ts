import { CalcResult, OutputRow, signed } from '../engine/weaponMath';
import { VehicleResult } from '../engine/vehicleMath';
import {
  CHAR_ATTR_KEYS,
  CHARGE_SOURCE_LABELS,
  CharDerived,
  CorpsCharacter,
  EQUIP_SLOT_LABELS,
  TRAIT_MOD_TARGET_META,
  TraitCostModValue,
  TraitStatModifier,
  calcCharacter,
  calcItemFundingSplit,
  calcPhysicalLimits,
  computeItemTotalDv,
  evalAttackFormula,
  formatLimbCoverageLabel,
  formatTraitCostModLabel,
  getItemCoveredLimbs,
  normalizeTraitCostMod,
  resolveArmorSoak,
  resolveItemReadiness,
} from '../engine/characterMath';
import {
  formatPowerAttrLabel,
  resolveCharPowerEntry,
} from '../engine/powerMath';

import {
  ST_ATTR_KEYS,
  ST_ATTR_LABELS,
  STImpairLocKey,
  SpaceTimeCharacter,
  calcSpaceTimeCharacter,
  getSTCarryState,
  stMeleeWeaponWithStr,
} from '../engine/spacetimeMath';

export type DiscordFormatMode = 'code_full' | 'realistic_plain' | 'corps_only' | 'g3_only' | 'timelords' | 'fancy_md' | 'compact';

export const DISCORD_FORMAT_OPTS: { id: DiscordFormatMode; label: string }[] = [
  { id: 'code_full', label: 'Full Spec (Code Block)' },
  { id: 'realistic_plain', label: 'Realistic Specs (Plain Text)' },
  { id: 'fancy_md', label: 'Fancy Markdown (Headers)' },
  { id: 'corps_only', label: 'CORPS Stats Only' },
  { id: 'timelords', label: 'TimeLords / SpaceTime (3G3)' },
  { id: 'g3_only', label: '3G3 / Technical Only' },
  { id: 'compact', label: 'Compact Summary Card' },
];

type ExportableResult = {
  title: string;
  rows: OutputRow[];
  hud?: CalcResult['hud'];
  warnings?: string[];
  outliers?: string[];
  debug?: Record<string, unknown>;
};

function isCorpsSection(label: string): boolean {
  const l = label.toLowerCase();
  return l.includes('corps') || l.includes('combat profile') || l.includes('collapse') || l.includes('demolition');
}

function filterRows(rows: OutputRow[], mode: 'corps_only' | 'g3_only'): OutputRow[] {
  const out: OutputRow[] = [];
  let inCorps = false;
  for (const row of rows) {
    if (row.type === 'error') continue;
    if (row.type === 'section') {
      inCorps = isCorpsSection(row.label);
      if ((mode === 'corps_only' && inCorps) || (mode === 'g3_only' && !inCorps)) {
        out.push(row);
      }
      continue;
    }
    const labelLow = row.label.toLowerCase();
    const isCorpsRow = inCorps || labelLow.includes('corps') || row.accent;
    if (mode === 'corps_only' && isCorpsRow) out.push(row);
    if (mode === 'g3_only' && !inCorps && !labelLow.includes('corps')) out.push(row);
  }
  // Fallback if a calculator has no separate CORPS section (e.g. Crafting/Power Plant)
  if (out.filter((r) => r.type === 'data').length === 0) {
    return rows.filter((r) => r.type !== 'error');
  }
  return out;
}

// ── REALISTIC PHYSICAL SPECS FORMATTER (NO GAME STATS) ────────────────────────

function fmt(n: number, dec = 1): string {
  if (!Number.isFinite(n)) return '0';
  const p = Math.pow(10, dec);
  const rounded = Math.round(n * p) / p;
  return rounded.toLocaleString('en-US', { maximumFractionDigits: dec });
}

function fmtMassG(g: number): string {
  if (!Number.isFinite(g) || g <= 0) return '0 g';
  if (g >= 1000) {
    const kg = g / 1000;
    const lb = kg * 2.20462;
    return `${fmt(kg, 2)} kg (${fmt(g, 0)} g / ${fmt(lb, 2)} lb)`;
  }
  const gr = g * 15.4324;
  return `${fmt(g, 2)} g (${fmt(gr, 1)} gr)`;
}

function fmtMassKg(kg: number): string {
  if (!Number.isFinite(kg) || kg <= 0) return '0 kg';
  if (kg >= 1000) {
    const kgDisp = Math.round(kg);
    const lbDisp = Math.round(kgDisp * 2.20462);
    const tonnes = Math.round((kgDisp / 1000) * 100) / 100;
    return `${tonnes.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} metric tons (${kgDisp.toLocaleString('en-US')} kg / ${lbDisp.toLocaleString('en-US')} lb)`;
  }
  const lb = kg * 2.20462;
  return `${fmt(kg, 1)} kg (${fmt(lb, 1)} lb)`;
}

function fmtLenCm(cm: number): string {
  if (!Number.isFinite(cm) || cm <= 0) return '0 cm';
  const inches = cm / 2.54;
  return `${fmt(cm, 1)} cm (${fmt(inches, 2)} in)`;
}

function fmtLenM(m: number): string {
  if (!Number.isFinite(m) || m <= 0) return '0 m';
  const ft = m * 3.28084;
  return `${fmt(m, 2)} m (${fmt(ft, 1)} ft)`;
}

function fmtEnergyJ(j: number): string {
  if (!Number.isFinite(j) || j <= 0) return '0 J';
  const ftLb = j * 0.737562;
  if (j >= 1e6) {
    return `${fmt(j / 1e6, 2)} MJ (${fmt(j / 1000, 0)} kJ)`;
  }
  if (j >= 10000) {
    return `${fmt(j / 1000, 2)} kJ (${fmt(j, 0)} J / ${fmt(ftLb, 0)} ft-lb)`;
  }
  return `${fmt(j, 0)} J (${fmt(ftLb, 0)} ft-lb)`;
}

function fmtVelMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0 m/s';
  const fps = ms * 3.28084;
  const mach = ms / 343;
  const machStr = mach >= 0.5 ? ` / Mach ${fmt(mach, 2)}` : '';
  return `${fmt(ms, 1)} m/s (${fmt(fps, 0)} ft/s${machStr})`;
}

function fmtSpeedMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0 m/s';
  const kph = ms * 3.6;
  const mph = ms * 2.23694;
  const mach = ms / 343;
  const machStr = mach >= 0.7 ? ` / Mach ${fmt(mach, 2)}` : '';
  return `${fmt(kph, 1)} km/h (${fmt(mph, 1)} mph / ${fmt(ms, 1)} m/s${machStr})`;
}

function rowVal(rows: OutputRow[], pattern: RegExp): string {
  for (const r of rows) {
    if (r.type === 'data' && pattern.test(r.label)) return r.value;
  }
  return '';
}

function cleanTitle(raw: string): string {
  return raw
    .replace(/\s*\(TL\s*\d+\+?(?:,\s*[^)]*)?\)/gi, '')
    .replace(/\bTL\s*\d+\s*/gi, '')
    .replace(/\s*·\s*Size\s*\d+/gi, '')
    .replace(/\s*AV\s*\d+/gi, '')
    .replace(/\s*DV\s*\d+\s*\/\s*RM\s*\d+/gi, '')
    .replace(/\s*AWR\s*\d+\s*\(Eff\.\s*R\d+[^)]*\)/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function addSection(lines: string[], heading: string, entries: [string, string][]) {
  const valid = entries.filter(([, v]) => v && v.trim() !== '');
  if (valid.length === 0) return;
  lines.push('');
  lines.push(heading.toUpperCase());
  for (const [k, v] of valid) {
    lines.push(`  ${k}: ${v}`);
  }
}

const ACTION_NAMES: Record<string, string> = {
  SS: 'Single Shot',
  B: 'Bolt Action',
  LA: 'Lever Action',
  PA: 'Pump Action',
  RV: 'Revolver',
  SA: 'Semi-Automatic',
  AT: 'Full-Automatic',
  'AT+SA': 'Select-Fire (Semi / Full-Auto)',
  AB: 'Burst-Capable Automatic',
  'AB+SA': 'Select-Fire Burst (Semi / Burst)',
  GAT: 'Gatling / Rotary Multi-Barrel',
};

const AMMO_NAMES: Record<string, string> = {
  loose: 'Loose Powder / Muzzle-Loaded',
  cased: 'Metallic Cased Cartridge',
  disp: 'Disposable / Combustible Case',
  caseless: 'Caseless Propellant Block',
  binary: 'Binary Liquid Propellant',
  air: 'Compressed Gas / Air',
};

const SPEC_AMMO_NAMES: Record<string, string> = {
  ball: 'Full Metal Jacket / Ball',
  hp: 'Hollow Point / Expanding',
  ap: 'Armor-Piercing Steel Core',
  apt: 'Tungsten Armor-Piercing Core',
  apdu: 'Depleted Uranium Armor-Piercing Core',
  ex: 'High-Explosive Projectile',
  heap: 'High-Explosive Armor-Piercing (HEAP / API)',
  sub: 'Subsonic Quiet Load (≤320 m/s)',
  inc: 'Incendiary / Tracer Round',
  frang: 'Frangible / Low-Ricochet Safety Round',
  rubber: 'Non-Lethal Rubber / Gel Baton Round',
  duplex: 'Duplex / Multi-Ball Cartridge',
};

const MAG_NAMES: Record<string, string> = {
  none: 'None (Single-Loaded)',
  I: 'Integral Magazine',
  C: 'Detachable Box Magazine',
  R: 'Revolving Cylinder',
  E: 'External Belt / Drum Feed',
};

const DRIVE_NAMES: Record<string, string> = {
  wheels: 'Wheeled Drive',
  tracks: 'Tracked Drive',
  legs_sm: 'Legged Walker (Small Legs)',
  legs_avg: 'Legged Walker (Average Legs)',
  legs_lg: 'Legged Walker (Heavy Legs)',
  water_prop: 'Marine Propeller / Screw',
  hover: 'Air-Cushion Hovercraft (Indirect to Thin)',
  thin_wingless: 'Wingless Air-Prop / Ducted Fan / Jet Thruster (Indirect to Thin)',
  air_prop: 'Propeller Aircraft (Indirect to Thin)',
  jet: 'Jet Turbine',
  heli: 'Helicopter / Rotorcraft',
  reaction: 'Reaction / Rocket Propulsion',
  antigrav: 'Reactionless / Lift Field Drive',
  amphib: 'Amphibious Water Screw / Jet',
  reaction_booster: 'Reaction Rocket Booster',
};

const MEDIUM_NAMES: Record<string, string> = {
  air: 'Standard Atmosphere',
  thin: 'Thin / High-Altitude Atmosphere',
  dense: 'Dense Atmosphere',
  interface: 'Water Surface',
  liquid: 'Submerged / Underwater',
  vacuum: 'Space / Vacuum',
};

const SEALING_NAMES: Record<string, string> = {
  none: 'Unsealed',
  watertight: 'Watertight',
  pressurized: 'Pressurized / Vacuum-Sealed',
  sub: 'Deep-Submergence Pressure Hull',
};

const STREAMLINE_NAMES = ['None (Unstreamlined)', 'Minimal', 'Moderate', 'High', 'Optimal (Supersonic-Grade)'];

export function formatRealisticPlainText(res: ExportableResult | null): string {
  if (!res) return '';
  const dbg = (res.debug || {}) as Record<string, unknown>;
  const mode = String(dbg.mode || '');
  const inp = (dbg.input || {}) as Record<string, unknown>;
  const der = (dbg.derived || {}) as Record<string, unknown>;
  const lines: string[] = [];

  // ── 1. CONVENTIONAL FIREARM ────────────────────────────────────────────────
  if (mode === 'conventional') {
    const boreMm = Number(inp.d || 0);
    const lw = Number(inp.lw || 2);
    const sg = Number(inp.sg || 11);
    const projLenMm = boreMm * lw;
    const projMassG = Number(der.projMassG || 0);
    const projVolCc = Number(der.projVolCc || 0);
    const propMassG = Number(der.propMassG || 0);
    const maxPropG = Number(der.maxPropG || 0);
    const propPct = Number(der.propPct || 0);
    const propEnergyJ = Number(der.propEnergyJ || 0);
    const muzzleEnergyJ = Number(der.muzzleEnergyJ || 0);
    const velMs = Number(der.velMs || 0);
    const barrelCm = Number(der.barrelCm || 0);
    const baseBarrelCm = Number(der.baseBarrelCm || 0);
    const totalLenCm = Number(der.totalLenCm || 0);
    const unloadedG = Number(der.unloadedG || 0);
    const loadedG = Number(der.loadedG || 0);
    const magMassG = Math.max(0, loadedG - unloadedG);
    const act = String(inp.act || 'SA');
    const ammo = String(inp.ammo || 'cased');
    const sp = String(inp.sp || 'ball');
    const mag = String(inp.mag || 'C');
    const rds = Number(inp.rds || 0);
    const nb = Number(inp.nb || 1);
    const feeds = Number(inp.feeds || 1);
    const sz = Number(inp.sz ?? 0);
    const configLabel = sz === 1 ? 'Handgun / Pistol' : sz === 2 ? 'Heavy / Vehicle-Mounted' : 'Shoulder-Fired Longarm';

    // Derived physical ballistics (pure SI physics)
    const momentumNs = (projMassG / 1000) * velMs;
    const boreAreaCm2 = Math.PI * Math.pow(boreMm / 20, 2);
    const sectionalDensity = boreAreaCm2 > 0 ? projMassG / boreAreaCm2 : 0;
    const freeRecoilJ = loadedG > 0 && !inp.rl ? (momentumNs * momentumNs) / (2 * (loadedG / 1000)) : 0;
    const effPct = propEnergyJ > 0 ? (muzzleEnergyJ / propEnergyJ) * 100 : 0;
    const roundRow = rowVal(res.rows, /Complete round mass/i);
    const recBblRow = rowVal(res.rows, /Receiver \/ barrel/i);
    const rofRow = rowVal(res.rows, /ROF \(theoretical/i);

    const flags: string[] = [];
    if (inp.bpup) flags.push('Bullpup layout');
    if (inp.noStk) flags.push('Stockless');
    if (inp.foldStk) flags.push('Folding / collapsible stock');
    if (inp.heavyBbl) flags.push('Heavy / quick-change barrel');
    if (inp.smth) flags.push('Smoothbore');
    if (inp.rl) flags.push('Recoilless (vented rear gas)');
    if (Number(inp.ee || 0) > 0) flags.push(`Electrothermal-chemical boost (+${fmt(Number(inp.ee), 0)} J)`);
    if (Number(inp.overp || 0) === 1) flags.push('+P overpressure load');
    if (Number(inp.overp || 0) === 2) flags.push('+P+ high-overpressure load');

    const ubLabels: Record<string, string> = {
      bayonet: 'Mounted bayonet',
      ub_gl: 'Underbarrel 40mm grenade launcher',
      ub_sg: 'Underbarrel 12-gauge masterkey shotgun',
    };
    const accessories: string[] = [];
    if (Number(inp.supp || 0) > 0) accessories.push(`Suppressor (stage ${inp.supp})`);
    if (inp.mbrake) accessories.push('Muzzle brake');
    if (inp.bipod) accessories.push('Bipod');
    if (Number(inp.sc || 0) > 0) accessories.push(`Optical scope (${inp.sc} m zero/mag class)`);
    if (inp.ls) accessories.push('Laser sight');
    if (inp.nightSights) accessories.push('Tritium / night sights');
    if (inp.aimLight) accessories.push('Weapon light');
    if (inp.smartgun) accessories.push('Smartgun / HUD targeting link');
    if (inp.underbarrel && ubLabels[String(inp.underbarrel)]) accessories.push(ubLabels[String(inp.underbarrel)]);

    lines.push(`${cleanTitle(res.title)} — Physical Specifications`);
    addSection(lines, 'Configuration', [
      ['Role / Form Factor', configLabel],
      ['Caliber / Bore Diameter', `${fmt(boreMm, 2)} mm (${fmt(boreMm / 25.4, 3)} in)`],
      ['Action Mechanism', ACTION_NAMES[act] || act],
      ['Barrels / Feed Paths', `${nb} barrel${nb > 1 ? 's' : ''}, ${feeds} feed path${feeds > 1 ? 's' : ''}`],
      ['Cartridge Architecture', `${AMMO_NAMES[ammo] || ammo} · ${SPEC_AMMO_NAMES[sp] || sp}`],
      ['Feed & Capacity', `${MAG_NAMES[mag] || mag}${rds > 0 ? ` (${rds} rounds)` : ''}`],
      ['Design Features', flags.length > 0 ? flags.join(', ') : 'Standard rifled firearm'],
      ['Attachments', accessories.length > 0 ? accessories.join(', ') : ''],
    ]);
    addSection(lines, 'Dimensions & Proportions', [
      ['Overall Length', fmtLenCm(totalLenCm)],
      ['Barrel Length', `${fmtLenCm(barrelCm)}${baseBarrelCm > 0 ? ` (${fmt((barrelCm / baseBarrelCm) * 100, 0)}% of standard ${fmt(baseBarrelCm, 1)} cm)` : ''}`],
      ['Barrel-to-Overall Ratio', totalLenCm > 0 ? `${fmt((barrelCm / totalLenCm) * 100, 1)}% barrel` : ''],
      ['Barrel Length in Calibers', boreMm > 0 ? `${fmt((barrelCm * 10) / boreMm, 1)} calibers (L/${fmt((barrelCm * 10) / boreMm, 0)})` : ''],
      ['Projectile Geometry', `${fmt(boreMm, 2)} mm dia × ${fmt(projLenMm, 1)} mm long (${lw}:1 L:W ratio)`],
      ['Projectile Volume & Density', `${fmt(projVolCc, 3)} cc @ ${fmt(sg, 1)} g/cc specific gravity`],
    ]);
    addSection(lines, 'Weights & Mass Breakdown', [
      ['Unloaded Weight', fmtMassG(unloadedG)],
      ['Loaded Weight', fmtMassG(loadedG)],
      ['Loaded Magazine / Ammo Load', magMassG > 0 ? fmtMassG(magMassG) : ''],
      ['Receiver / Barrel Mass', recBblRow ? recBblRow.replace(/\s*\([^)]*base[^)]*\)/i, '') : ''],
      ['Projectile Mass', fmtMassG(projMassG)],
      ['Propellant Charge', `${fmtMassG(propMassG)} (${fmt(propPct, 1)}% of ${fmt(maxPropG, 2)} g max capacity)`],
      ['Complete Cartridge Mass', roundRow],
    ]);
    addSection(lines, 'Ballistics & Energy', [
      ['Muzzle Velocity', fmtVelMs(velMs)],
      ['Muzzle Kinetic Energy', fmtEnergyJ(muzzleEnergyJ)],
      ['Propellant Chemical Energy', `${fmtEnergyJ(propEnergyJ)} (ballistic efficiency ${fmt(effPct, 1)}%)`],
      ['Muzzle Momentum', `${fmt(momentumNs, 2)} N·s`],
      ['Sectional Density', `${fmt(sectionalDensity, 2)} g/cm²`],
      ['Estimated Free Recoil Energy', inp.rl ? 'Near-zero (recoilless rear gas vent)' : fmtEnergyJ(freeRecoilJ)],
      ['Rate of Fire', rofRow ? `${rofRow} (cyclic / practical)` : ''],
    ]);
    return lines.join('\n');
  }

  // ── 2. ENERGY & RAILGUN WEAPONS ────────────────────────────────────────────
  if (mode === 'energy') {
    const kind = String(inp.kind || 'laser');
    const kindName =
      kind === 'laser' ? 'Laser' :
      kind === 'pb' ? 'Particle Beam' :
      kind === 'maser' ? 'Maser (Microwave)' :
      kind === 'plasma' ? 'Plasma Projector' :
      kind === 'rail' ? 'Electromagnetic Railgun' : kind;
    const diamMm = Number(der.diamMm || 0);
    const eff = Number(der.eff || 0);
    const beamJ = Number(inp.e || 0);
    const storagePerShotJ = Number(der.storagePerShotJ || 0);
    const storageMassPerShotG = Number(der.storageMassPerShotG || 0);
    const unloadedG = Number(der.unloadedG || 0);
    const loadedG = Number(der.loadedG || 0);
    const shots = Number(inp.shots || 0);
    const velMs = Number(der.velMs || 0);
    const totalLenRow = rowVal(res.rows, /Total length/i).split('/')[0]?.trim() || '';
    const emitterRow = rowVal(res.rows, /Lasing apparatus|Rail accelerator|Emitter|Accelerator|Tube/i);
    const projRow = rowVal(res.rows, /^Projectile$/i);
    const rofRow = rowVal(res.rows, /^ROF$/i);

    const energyAcc: string[] = [];
    if (inp.foldStk) energyAcc.push('Folding stock');
    if (inp.bipod) energyAcc.push('Bipod');
    if (Number(inp.sc || 0) > 0) energyAcc.push(`Optical scope (${inp.sc} m class)`);
    if (inp.ls) energyAcc.push('Laser sight');
    if (inp.nightSights) energyAcc.push('Night sights');
    if (inp.aimLight) energyAcc.push('Weapon light');
    if (inp.smartgun) energyAcc.push('Smartgun / HUD link');

    lines.push(`${cleanTitle(res.title)} — Physical Specifications`);
    addSection(lines, 'Architecture', [
      ['Weapon Type', kindName],
      ['Aperture / Bore Diameter', `${fmt(diamMm, 2)} mm (${fmt(diamMm / 25.4, 3)} in)`],
      ['Firing Mode', ACTION_NAMES[String(inp.act || 'SA')] || String(inp.act || 'SA')],
      ['Barrels / Beam Folds', `${Number(inp.nb || 1)} emitter(s), ${Number(inp.fold || 0)} optical fold / takedown segment(s)`],
      ['Magazine Capacity', `${shots} full-power shots`],
      ['Rate of Fire', rofRow],
      ['Attachments', energyAcc.length > 0 ? energyAcc.join(', ') : ''],
    ]);
    addSection(lines, 'Dimensions & Weights', [
      ['Overall Length', totalLenRow],
      ['Emitter / Barrel Assembly', emitterRow],
      ['Unloaded Mass', fmtMassG(unloadedG)],
      ['Loaded Mass (with power cell)', fmtMassG(loadedG)],
      ['Power Cell / Magazine Mass', fmtMassG(Math.max(0, loadedG - unloadedG))],
      ['Energy Storage Mass per Shot', `${fmt(storageMassPerShotG, 2)} g/shot`],
    ]);
    addSection(lines, 'Energy, Power & Ballistics', [
      ['Delivered Energy per Shot', fmtEnergyJ(beamJ)],
      ['Conversion Efficiency', `${fmt(eff * 100, 1)}%`],
      ['Stored Energy Required per Shot', fmtEnergyJ(storagePerShotJ)],
      ['Total Magazine Stored Energy', fmtEnergyJ(storagePerShotJ * shots)],
      ['Projectile & Velocity', projRow ? projRow.replace(/,\s*ok$/i, '') : velMs > 0 ? fmtVelMs(velMs) : ''],
    ]);
    return lines.join('\n');
  }

  // ── 3. MELEE WEAPONS ───────────────────────────────────────────────────────
  if (mode === 'melee') {
    const lenCm = Number(inp.len || 0);
    const massKg = Number(inp.m || 0);
    const handsRow = rowVal(res.rows, /Hands required/i)
      .replace(/\s*\([^)]*\bDV\b[^)]*\)/gi, '')
      .replace(/;\s*2H\s*=\s*\+?\d+\s*DV/gi, '')
      .trim();
    const linearDensity = lenCm > 0 ? massKg / (lenCm / 100) : 0;

    lines.push(`${cleanTitle(res.title)} — Physical Specifications`);
    addSection(lines, 'Dimensions & Mass', [
      ['Overall Length', fmtLenCm(lenCm)],
      ['Total Mass', fmtMassKg(massKg)],
      ['Linear Mass Density', `${fmt(linearDensity, 2)} kg/m`],
      ['Ergonomics / Handling', handsRow],
      ['Primary Construction', inp.wood ? 'Wooden shaft / body' : 'Metallic / composite construction'],
    ]);
    return lines.join('\n');
  }

  // ── 4. SPECIAL MUNITIONS, ROCKETS & ARCHAIC ────────────────────────────────
  if (mode.startsWith('special_')) {
    const sub = mode.replace('special_', '');
    lines.push(`${cleanTitle(res.title)} — Physical Specifications`);
    if (sub === 'sg') {
      const pelletsRow = rowVal(res.rows, /^Pellets$/i);
      const classRow = rowVal(res.rows, /Buckshot class/i);
      const hitsRow = rowVal(res.rows, /Hits in 80 cm/i);
      addSection(lines, 'Shotgun / Multi-Projectile Payload', [
        ['Bore Diameter', `${fmt(Number(inp.bo || 0), 2)} mm (${fmt(Number(inp.bo || 0) / 25.4, 3)} in)`],
        ['Pellet Diameter', `${fmt(Number(inp.pd || 0), 2)} mm (${classRow || 'shot'})`],
        ['Total Payload Kinetic Energy', fmtEnergyJ(Number(inp.se || 0))],
        ['Pellet Breakdown', pelletsRow],
        ['Pattern Density (80 cm circle)', hitsRow],
      ]);
    } else if (sub === 'sb') {
      addSection(lines, 'Discarding Sabot Projectile', [
        ['Bore Diameter', `${fmt(Number(inp.bo || 0), 2)} mm`],
        ['Sub-Caliber Penetrator Diameter', `${fmt(Number(inp.pd || 0), 2)} mm (10:1 L:W long rod)`],
        ['Penetrator Specific Gravity', `${fmt(Number(inp.ps || 7), 1)} g/cc`],
        ['Full-Bore Muzzle Energy', fmtEnergyJ(Number(inp.se || 0))],
        ['Sabot / Penetrator Mass', rowVal(res.rows, /Sabot \/ penetrator mass/i)],
        ['Penetrator Energy & Velocity', rowVal(res.rows, /Penetrator energy/i)],
      ]);
    } else if (sub === 'hp') {
      const vol = Number(inp.pv || 0);
      addSection(lines, 'Warhead / Filler Payload', [
        ['Filler Volume & Mass (sg ~1)', `${fmt(vol, 1)} cc (~${fmtMassG(vol)})`],
        ['Warhead Diameter', Number(inp.pvd || 0) > 0 ? `${fmt(Number(inp.pvd), 1)} mm` : ''],
        ['Chemical Energy', rowVal(res.rows, /Filler energy/i)],
        ['Fragment Count & Size', Number(inp.pk) === 2 ? `${inp.nf} fragments @ ${inp.fd} mm` : ''],
        ['Fragment Hit Density (1/2/3/5/10 m)', rowVal(res.rows, /Avg hits at/i)],
        ['Gas / Smoke Radius (1×)', rowVal(res.rows, /Radius \(×1 effect\)/i)],
        ['Gas / Smoke Outer Reach (½×)', rowVal(res.rows, /Half effect out to/i)],
      ]);
    } else if (sub === 'gd') {
      addSection(lines, 'Guidance System Hardware', [
        ['System Volume', rowVal(res.rows, /System volume/i)],
        ['System Mass', rowVal(res.rows, /System mass/i)],
        ['Max Guided Range', rowVal(res.rows, /Max user-guided range/i)],
        ['Electrical Power Draw', rowVal(res.rows, /Power draw/i)],
      ]);
    } else if (sub === 'rk') {
      const d = Number(inp.rd || 0);
      const rlw = Number(inp.rlw || 3);
      addSection(lines, 'Rocket / Torpedo Specifications', [
        ['Rocket Diameter × Length', `${fmt(d, 1)} mm dia × ${fmt(d * rlw, 1)} mm long (${rlw}:1 L:W)`],
        ['Propellant Mass', fmtMassG(Number(inp.rp || 0))],
        ['Warhead / Payload Mass', fmtMassG(Number(inp.rw || 0))],
        ['Total Rocket Mass', rowVal(res.rows, /Total rocket mass/i)],
        ['Velocity (base → aerodynamic)', rowVal(res.rows, /Velocity/i)],
        ['Acceleration Burn Distance', rowVal(res.rows, /Acceleration distance/i)],
        ['Launcher Receiver / Tube', rowVal(res.rows, /Launcher receiver/i)],
        ['Illumination Flare', rowVal(res.rows, /Illumination flare/i)],
      ]);
    } else if (sub === 'ar') {
      const drawKg = Number(inp.arDrawKg || 0);
      addSection(lines, 'Archaic Mechanical Weapon', [
        ['Draw / Counterweight Force', `${fmt(drawKg, 1)} kgf (${fmt(drawKg * 2.20462, 1)} lbf / ${fmt(drawKg * 9.81, 0)} N)`],
        ['Stored Kinetic Energy', rowVal(res.rows, /Stored Kinetic Energy/i)],
        ['Projectile Diameter, Mass & Velocity', rowVal(res.rows, /Projectile diameter/i)],
        ['Weapon Mass', rowVal(res.rows, /Weapon Mass/i)],
      ]);
    }
    return lines.join('\n');
  }

  // ── 5. REVERSE ENGINEERING ─────────────────────────────────────────────────
  if (mode.startsWith('reverse_')) {
    const E = Number(der.E || inp.re || 0);
    const vel = Number(der.vel || inp.rvel || 0);
    const bore = Number(inp.rdia || inp.cdia || inp.gdia || 0);
    const projMassG = Number(inp.rpm || 0);
    const weaponMassKg = Number(inp.rmass || inp.cmass || 0);
    const totalLenCm = Number(inp.rlen || 0);
    const barrelCm = Number(inp.rbar || 0);
    const estPowder = rowVal(res.rows, /Est\. powder mass/i);

    lines.push(`${cleanTitle(res.title)} — Physical Specifications`);
    addSection(lines, 'Measured / Estimated Physical Profile', [
      ['Caliber / Bore Diameter', bore > 0 ? `${fmt(bore, 2)} mm (${fmt(bore / 25.4, 3)} in)` : ''],
      ['Projectile Mass', projMassG > 0 ? fmtMassG(projMassG) : ''],
      ['Muzzle Velocity', vel > 0 ? fmtVelMs(vel) : ''],
      ['Muzzle Kinetic Energy', E > 0 ? fmtEnergyJ(E) : ''],
      ['Estimated Propellant Charge', estPowder],
      ['Weapon Mass', weaponMassKg > 0 ? fmtMassKg(weaponMassKg) : ''],
      ['Overall Length', totalLenCm > 0 ? fmtLenCm(totalLenCm) : ''],
      ['Barrel Length', barrelCm > 0 ? fmtLenCm(barrelCm) : ''],
      ['Rate of Fire', Number(inp.rrof || 0) > 0 ? `${inp.rrof} rds/sec (${Number(inp.rrof) * 60} rpm)` : ''],
    ]);
    return lines.join('\n');
  }

  // ── 6. VEHICLES (CARS, TANKS, AIRCRAFT, SHIPS, SPACECRAFT) ─────────────────
  if (mode === 'vehicle_vds') {
    const L = Number(der.L || 0);
    const W = Number(der.W || 0);
    const D = Number(der.D || 0);
    const surfaceM2 = Number(der.surfaceM2 || 0);
    const grossVolM3 = Number(der.grossVolM3 || 0);
    const usedVolM3 = Number(der.usedVolM3 || 0);
    const freeVolM3 = grossVolM3 - usedVolM3;
    const totalMassKg = Number(der.totalMassKg || 0);
    const emptyMassKg = Number(der.emptyMassKg || 0);
    const outputKw = Number(der.outputKw || 0);
    const auxPlantKw = Number(der.auxPlantKw || 0);
    const auxKw = Number(der.auxKw || 0);
    const plantMassKg = Number(der.plantMassKg || 0);
    const fuelMassKg = Number(der.fuelMassKg || 0);
    const ptMassKg = Number(der.ptMassKg || 0);
    const structMassKg = Number(der.structMassKg || 0);
    const armorMassKg = Number(der.armorMassKg || 0);
    const topMs = Number(der.topMs || 0);
    const accelMs2 = Number(der.accelMs2 || 0);
    const decelMs2 = Number(der.decelMs2 || 0);
    const isp = Number(der.isp || 0);
    const drive = String(inp.drive || 'wheels');
    const isRocket = drive === 'reaction';
    const isVacuum = String(inp.medium || 'air') === 'vacuum';
    const G0 = 9.80665;
    const veMs = Number(der.veMs || isp * G0);
    const mZeroFuel = Math.max(1, totalMassKg - fuelMassKg);
    const deltaVMs = Number(der.deltaVMs ?? (isRocket && fuelMassKg > 0 && veMs > 0 ? veMs * Math.log(totalMassKg / mZeroFuel) : 0));
    const halfFuelTransitMs = Number(
      der.halfFuelTransitMs ??
        (isRocket && fuelMassKg > 0 && veMs > 0 ? veMs * Math.log(totalMassKg / Math.max(1, totalMassKg - 0.5 * fuelMassKg)) : 0)
    );
    const slopeDeg = Number(inp.slope || 0);

    const shapeRow = rowVal(res.rows, /Shape & Dimensions/i);
    const shapeLabel = shapeRow.split('·')[0]?.trim() || String(inp.shape || '');
    const slopeNote = shapeRow.match(/\(([^)]*slope[^)]*)\)/i)?.[1] || '';
    const wPct = Number(inp.wPct || 0);
    const dPct = Number(inp.dPct || 0);
    const dimAdjNote = [
      slopeNote,
      wPct !== 0 ? `W ${wPct > 0 ? '+' : ''}${wPct}%` : '',
      dPct !== 0 ? `H ${dPct > 0 ? '+' : ''}${dPct}%` : '',
    ]
      .filter(Boolean)
      .join(', ');
    const volAllocRow = rowVal(res.rows, /Volume Allocation/i);
    const volSplit = volAllocRow.match(/:\s*([^)]+\))/)?.[1]?.replace(/\)$/, '') || '';
    const surfFaces = rowVal(res.rows, /Surface Area/i).match(/\(([^)]+)\)/)?.[1] || '';
    const armorThickRow = rowVal(res.rows, /Armor Thickness/i);
    const thickParts5 = armorThickRow.match(/([\d.]+)\s*\/\s*([\d.]+)\s*\/\s*([\d.]+)\s*\/\s*([\d.]+)\s*\/\s*([\d.]+)\s*mm/i);
    const thickParts3 = armorThickRow.match(/([\d.]+)\s*mm\s*\/\s*([\d.]+)\s*mm\s*\/\s*([\d.]+)\s*mm/i);
    const frontMm = thickParts5 ? Number(thickParts5[1]) : thickParts3 ? Number(thickParts3[1]) : 0;
    const sideMm = thickParts5 ? Number(thickParts5[2]) : thickParts3 ? Number(thickParts3[2]) : 0;
    const rearMm = thickParts5 ? Number(thickParts5[3]) : thickParts3 ? Number(thickParts3[3]) : 0;
    const topMm = thickParts5 ? Number(thickParts5[4]) : rearMm;
    const botMm = thickParts5 ? Number(thickParts5[5]) : rearMm;
    const losFrontMm = frontMm > 0 && slopeDeg > 0 && slopeDeg < 89 ? frontMm / Math.cos((slopeDeg * Math.PI) / 180) : frontMm;

    const fuelRow = rowVal(res.rows, /Fuel Consumption & Endurance/i);
    const cleanFuelRow = fuelRow.replace(/\s*·\s*Fuel\s+[\d,]+\s*Cr.*/i, '');
    const maintRow = rowVal(res.rows, /Maintenance, Radiators/i);
    const radMatch = maintRow.match(/Radiators\s+([\d.,]+\s*m²(?:\s*\([^)]+\))?)/i)?.[1] || '';
    const irMatch = maintRow.match(/\((IR\s+[^)]+)\)/i)?.[1] || '';
    const maintMatch = maintRow.match(/Maint\s+([^·]+)/i)?.[1]?.trim() || '';
    const startMatch = maintRow.match(/Cold Start\s+([^·]+)/i)?.[1]?.trim() || '';
    const maintHrNum = Number(der.maintHr ?? (parseFloat(maintMatch) || 0));
    const rocketRow = rowVal(res.rows, /Reaction Thruster/i);
    const wingRow = rowVal(res.rows, /Wing Area|Wings, Stall|Rotor/i);
    const ltaRow = rowVal(res.rows, /Lighter-Than-Air Buoyancy/i);
    const cargoWeapRow = rowVal(res.rows, /Cargo & Mounted Weapons/i);
    const parsedWeapKg = Number(cargoWeapRow.match(/Weapons\s+([\d.,]+)\s*kg/i)?.[1]?.replace(/,/g, '') || 0);
    const weapKg = Math.max(Number(inp.weaponsKg || 0), parsedWeapKg);
    const cargoKg = Number(inp.cargoKg || 0);
    const extCargoKg = Number(inp.extCargoKg || 0);
    const winAreaM2 = Number(der.windowAreaM2 ?? inp.windowAreaM2 ?? 0);
    const winThickMm = Number(der.windowThickMm || 0);
    const winZone = String(der.windowZone || (inp.visualCfg as Record<string, unknown> | undefined)?.windowZone || 'front');
    const customRoomsList = Array.isArray(inp.customRooms)
      ? (inp.customRooms as Array<{ name?: string; qty?: number; m3?: number; kg?: number }>).filter((rm) => rm && (rm.qty || 0) > 0)
      : [];
    const customRoomsVolM3 = Number(der.customRoomsVolM3 || 0);
    const customRoomsMassKg = Number(der.customRoomsMassKg || 0);
    const loadedSpaceM3 = Number(der.loadedSpaceM3 ?? inp.loadedSpaceM3 ?? 0);
    const loadedSpaceKg = Number(der.loadedSpaceKg ?? inp.loadedSpaceKg ?? 0);
    const loadedLabel = String((inp.visualCfg as Record<string, unknown> | undefined)?.loadedLabel || 'Loaded Space / Mission Bay');
    const otherMassKg = Math.max(
      0,
      totalMassKg - structMassKg - armorMassKg - plantMassKg - fuelMassKg - ptMassKg - cargoKg - extCargoKg - weapKg - loadedSpaceKg
    );
    const towHitchMassKg = Number(der.towHitchMassKg || 0);
    const towRatingKg = Number(der.towRatingKg || 0);
    const towedMassKg = Number(der.towedMassKg || 0);
    const towTopMs = Number(der.towTopMs || 0);
    const towDeltaVMs = Number(der.towDeltaVMs ?? (isRocket && towedMassKg > 0 && fuelMassKg > 0 && veMs > 0 ? veMs * Math.log((totalMassKg + towedMassKg) / Math.max(1, totalMassKg + towedMassKg - fuelMassKg)) : 0));
    const towAccelMs2 = Number(der.towAccelMs2 || 0);
    const towDecelMs2 = Number(der.towDecelMs2 || 0);
    const towRangeKm = Number(der.towRangeKm || 0);
    const towHitchLabel =
      inp.towHitch && inp.towHitch !== 'none'
        ? `${String(inp.towHitch).replace('_', ' ')} (${fmtMassKg(towHitchMassKg)}, rated ${fmtMassKg(towRatingKg)})`
        : '';
    const envRow = rowVal(res.rows, /Environmental & Safety/i)
      .replace(/\s*·\s*Disaster Skill\s*\d+/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim();

    const pctMass = (mKg: number) => {
      if (totalMassKg <= 0 || mKg <= 0) return '0%';
      const p = (mKg / totalMassKg) * 100;
      return p < 0.1 ? '<0.1%' : `${fmt(p, 1)}%`;
    };
    const pwrToWeightKwT = totalMassKg > 0 ? outputKw / (totalMassKg / 1000) : 0;
    const availDriveKw = Math.max(0, outputKw - auxKw);
    const hp = outputKw * 1.34102;
    const fuelFracPct = totalMassKg > 0 ? (fuelMassKg / totalMassKg) * 100 : 0;
    const massRatio = totalMassKg > fuelMassKg && fuelMassKg > 0 ? totalMassKg / (totalMassKg - fuelMassKg) : 1;
    const lwRatio = W > 0 ? L / W : 0;
    const lhRatio = D > 0 ? L / D : 0;

    // Estimated range for non-rocket vehicles (matching VDS throttle powerFrac^0.61)
    const endH = Number(inp.enduranceH || 0);
    const throtFrac =
      inp.throttle === 'full' ? 1.0 :
      inp.throttle === 'trolling' ? 0.4 :
      inp.throttle === 'maint' ? 0.1 : 0.8;
    const estRangeKm = !isRocket && topMs > 0 && endH > 0 ? topMs * Math.pow(throtFrac, 0.61) * 3.6 * endH : 0;

    lines.push(`${DRIVE_NAMES[drive] || cleanTitle(res.title)} (${shapeLabel.split('(')[0].trim()}, ${fmt(L, 2)} m) — Physical Specifications`);

    addSection(lines, 'Hull Geometry & Proportions', [
      ['Hull Form', `${shapeLabel}${dimAdjNote ? ` (${dimAdjNote})` : ''}`],
      ['Dimensions (L × W × H)', `${fmtLenM(L)} × ${fmtLenM(W)} × ${fmtLenM(D)}`],
      ['Proportions (L:W / L:H)', `${fmt(lwRatio, 2)}:1 length-to-width · ${fmt(lhRatio, 2)}:1 length-to-height`],
      ['External Surface Area', `${fmt(surfaceM2, 2)} m²${surfFaces ? ` (${surfFaces})` : ''}`],
      ['Internal Volume', `${fmt(grossVolM3, 2)} m³ total · ${fmt(usedVolM3, 2)} m³ used (${grossVolM3 > 0 ? fmt((usedVolM3 / grossVolM3) * 100, 1) : 0}%${volSplit ? `: ${volSplit}` : ''}) · ${fmt(freeVolM3, 2)} m³ free`],
      ['Streamlining & Environment', `${STREAMLINE_NAMES[Number(inp.streamline || 0)] || 'Standard'} · ${MEDIUM_NAMES[String(inp.medium || 'air')] || String(inp.medium)}`],
      ['Hull Sealing & Compartments', `${SEALING_NAMES[String(inp.sealing || 'none')] || 'Unsealed'}${Number(inp.bulkheads || 0) > 0 ? ` · ${inp.bulkheads} internal bulkheads` : ''}${inp.landingGear && inp.landingGear !== 'none' ? ` · Undercarriage: ${String(inp.landingGear)}` : ''}`],
    ]);

    addSection(lines, 'Weights & Mass Breakdown', [
      ['Loaded Mass (Wet)', fmtMassKg(totalMassKg)],
      ['Empty Mass (Dry)', fmtMassKg(emptyMassKg)],
      ['Structure / Frame Mass', `${fmtMassKg(structMassKg)} (${pctMass(structMassKg)})`],
      ['Armor Plating Mass', armorMassKg > 0 ? `${fmtMassKg(armorMassKg)} (${pctMass(armorMassKg)})` : '0 kg (0%)'],
      ['Power Plant Mass', `${fmtMassKg(plantMassKg)} (${pctMass(plantMassKg)} · ${plantMassKg > 0 ? fmt((outputKw * 1000) / plantMassKg, 0) : 0} W/kg)`],
      ['Fuel / Energy Storage Mass', `${fmtMassKg(fuelMassKg)} (${pctMass(fuelMassKg)} of loaded mass)`],
      ['Drivetrain / Propulsion Mass', `${fmtMassKg(ptMassKg)} (${pctMass(ptMassKg)})`],
      ['Crew, Accommodations & Systems', otherMassKg > 0 ? `${fmtMassKg(otherMassKg)} (${pctMass(otherMassKg)})` : ''],
      [loadedLabel, loadedSpaceM3 > 0 || loadedSpaceKg > 0 ? `${fmtMassKg(loadedSpaceKg)} (${pctMass(loadedSpaceKg)} · ${fmt(loadedSpaceM3, 2)} m³)` : ''],
      ['Internal Cargo Payload', cargoKg > 0 ? `${fmtMassKg(cargoKg)} (${pctMass(cargoKg)} · ${fmt(Number(inp.cargoM3 || 0), 2)} m³)` : ''],
      ['External Cargo Hardpoints', extCargoKg > 0 ? `${fmtMassKg(extCargoKg)} (${pctMass(extCargoKg)})` : ''],
      ['Mounted Armament Mass', weapKg > 0 ? `${fmtMassKg(weapKg)} (${pctMass(weapKg)} · ${fmt(Number(inp.weaponsM3 || 0), 2)} m³)` : ''],
    ]);

    addSection(lines, 'Propulsion, Power & Thermal', [
      ['Primary Drive', `${DRIVE_NAMES[drive] || drive}${drive === 'water_prop' && inp.marineHull && inp.marineHull !== 'displacement' ? ` (${String(inp.marineHull)} hull)` : ''}${der.wingConfig === 'vtol' ? ' (VTOL vectored thrust)' : ''}`],
      ['Secondary Drive', inp.secondaryDrive && inp.secondaryDrive !== 'none' ? DRIVE_NAMES[String(inp.secondaryDrive)] || String(inp.secondaryDrive) : ''],
      ['Power Plant', `${Number(inp.plantCount || 1)}× unit(s) · ${fmt(outputKw, 1)} kW (${fmt(hp, 0)} hp)${inp.specialPlant && inp.specialPlant !== 'none' ? ` · ${String(inp.specialPlant).toUpperCase()}` : ''}${inp.irBaffles ? ' · IR exhaust baffles' : ''}`],
      ['Power-to-Weight Ratio', `${fmt(pwrToWeightKwT, 1)} kW/tonne (${fmt(pwrToWeightKwT * 1.34102, 1)} hp/tonne)`],
      ['Auxiliary Power Plant', auxPlantKw > 0 ? `${fmt(auxPlantKw, 1)} kW` : ''],
      ['Onboard Electrical Load', auxKw > 0 ? `${fmt(auxKw, 2)} kW (${fmt(availDriveKw, 1)} kW / ${fmt((availDriveKw / Math.max(0.01, outputKw)) * 100, 1)}% available for drive)` : ''],
      ['Fuel Consumption & Endurance', cleanFuelRow],
      ['Cooling / Radiators & Heat Sink', [radMatch ? (radMatch.includes('IR') || !irMatch ? radMatch : `${radMatch} (${irMatch})`) : '', Number(der.heatSinkKg || 0) > 0 ? `${fmtMassKg(Number(der.heatSinkKg))} heat sink` : ''].filter(Boolean).join(' · ')],
      ['Maintenance & Startup', [maintMatch ? `Service interval ${maintMatch}${maintHrNum > 0 && endH > maintHrNum ? ` (exceeded by ${fmt(endH, 1)} h endurance)` : ''}` : '', startMatch ? `Cold start ${startMatch}` : ''].filter(Boolean).join(' · ')],
    ]);

    const isAgSpace = drive === 'antigrav' && isVacuum;
    const agOneGNetMs2 = Number(der.agOneGNetMs2 ?? (accelMs2 * 4 - 10));
    const mobEntries: [string, string][] = isRocket
      ? [
          ['Total Delta-v (Δv)', `${fmt(deltaVMs / 1000, 2)} km/s (${fmt(deltaVMs, 0)} m/s)`],
          ['Half-Fuel Transit Speed', `${fmt(halfFuelTransitMs / 1000, 2)} km/s`],
          ['Atmospheric Top Speed', !isVacuum ? fmtSpeedMs(topMs) : ''],
          ['Specific Impulse (Isp) & Exhaust', `${fmt(isp, 0)} s (exhaust velocity vₑ ${fmt(veMs / 1000, 2)} km/s)`],
          ['Acceleration (Wet)', `${fmt(accelMs2, 2)} m/s² (${fmt(accelMs2 / G0, 2)} G)`],
          ['Wet-to-Dry Mass Ratio', `${fmt(massRatio, 2)}:1 (fuel fraction ${fmt(fuelFracPct, 1)}%)`],
          ['Reaction Mass Dilution', Number(inp.reactDilutionPct || 0) > 0 ? `${inp.reactDilutionPct}% liquid hydrogen diluent` : ''],
          ['Aerodynamics / Lift', wingRow],
          ['Lighter-Than-Air Buoyancy', ltaRow],
          ['Thruster Telemetry', rocketRow ? rocketRow.replace(/\s*·\s*Mult\s+[^·]+(?=\s*·|$)/i, '') : ''],
        ]
      : isAgSpace
        ? [
            ['Continuous Vacuum Delta-v (Δv)', `${fmt(deltaVMs / 1000, 1)} km/s (over ${fmt(endH, 1)} h)`],
            ['Half-Burn Transit Peak Speed', `${fmt(halfFuelTransitMs / 1000, 1)} km/s`],
            ['Acceleration (Deep Space)', `${fmt(accelMs2, 2)} m/s² (${fmt(accelMs2 / G0, 2)} G)`],
            ['1G Planetary Takeoff', agOneGNetMs2 >= 0 ? `Capable (+${fmt(agOneGNetMs2, 1)} m/s² net climb in 1G gravity-proximity lift)` : `Incapable (${fmt(agOneGNetMs2, 1)} m/s² net deficit in 1G)`],
          ]
        : [
            ['Top Speed', fmtSpeedMs(topMs)],
            ['Estimated Range', estRangeKm > 0 ? `${fmt(estRangeKm, 0)} km (${fmt(estRangeKm * 0.621371, 0)} mi)` : ''],
            ['Acceleration', `${fmt(accelMs2, 2)} m/s² (${fmt(accelMs2 / G0, 2)} G)`],
            ['Braking / Deceleration', `${fmt(decelMs2, 2)} m/s² (${fmt(decelMs2 / G0, 2)} G)`],
            ['Aerodynamics / Lift', wingRow],
            ['Lighter-Than-Air Buoyancy', ltaRow],
          ];
    addSection(lines, 'Mobility & Performance', mobEntries);

    const armorTreatments: string[] = [];
    if (inp.structAsArmor) armorTreatments.push('Structural-grade plating (uses frame thickness/mass scaling)');
    if (inp.specialArmor === 'era') armorTreatments.push('Explosive Reactive Armor (ERA)');
    else if (inp.specialArmor === 'ablative') armorTreatments.push('Ablative surface layer');
    else if (inp.specialArmor === 'sp') armorTreatments.push('Special-purpose composite');
    if (inp.superPlastic) armorTreatments.push('Super-plastic anti-spall backing');
    addSection(lines, 'Armor & Structural Materials', [
      ['Structure / Armor Material', `${String(inp.structMat || 'composite')} frame · ${String(inp.armorMat || 'composite')} outer skin`],
      ['Armor Thickness (F / S / R / T / B)', thickParts5 || thickParts3 ? `${fmt(frontMm, 1)} mm / ${fmt(sideMm, 1)} mm / ${fmt(rearMm, 1)} mm / ${fmt(topMm, 1)} mm / ${fmt(botMm, 1)} mm` : ''],
      ['Transparent Glazing / Viewports', winAreaM2 > 0 ? `${fmt(winAreaM2, 2)} m² armored canopy/windows (${fmt(winThickMm, 1)} mm thick, ${winZone} zone)` : ''],
      ['Frontal Armor Slope', slopeDeg > 0 ? `${slopeDeg}° (effective line-of-sight front thickness ${fmt(losFrontMm, 1)} mm)` : '0° (vertical)'],
      ['Armor Treatments', armorTreatments.length > 0 ? armorTreatments.join(', ') : ''],
    ]);

    const roomParts: string[] = [];
    if (Number(inp.bunks || 0) > 0) roomParts.push(`${inp.bunks} bunks`);
    if (Number(inp.minQuarters || 0) > 0) roomParts.push(`${inp.minQuarters} min quarters`);
    if (Number(inp.basicQuarters || 0) > 0) roomParts.push(`${inp.basicQuarters} basic quarters`);
    if (Number(inp.fullQuarters || 0) > 0) roomParts.push(`${inp.fullQuarters} full quarters`);
    if (Number(inp.sanitary || 0) > 0) roomParts.push(`${inp.sanitary} sanitary`);
    if (Number(inp.galley || 0) > 0) roomParts.push(`${inp.galley} galley`);
    if (Number(inp.sickBay || 0) > 0) roomParts.push(`${inp.sickBay} sick bay`);
    if (Number(inp.airlocks || 0) > 0) roomParts.push(`${inp.airlocks} airlocks`);
    for (const rm of customRoomsList) {
      roomParts.push(`${(rm.qty || 1) > 1 ? `${rm.qty}× ` : ''}${rm.name || 'Custom Room'} (${fmt((rm.m3 || 0) * (rm.qty || 1), 1)} m³)`);
    }

    addSection(lines, 'Crew & Support', [
      ['Complement', `${Number(inp.crew || 0)} crew + ${Number(inp.passengers || 0)} passengers (${Number(inp.crew || 0) + Number(inp.passengers || 0)} total aboard)${inp.seatLayout === 'external' ? ' · External / Saddle seating (0 m³ internal; riders exposed outside hull)' : ''}${inp.remoteControl && inp.remoteControl !== 'crewed' ? ` · ${String(inp.remoteControl).replace('_', ' ')}` : ''}`],
      ['Compartments & Rooms', roomParts.length > 0 ? `${roomParts.join(', ')}${customRoomsVolM3 > 0 ? ` (${fmt(customRoomsVolM3, 1)} m³ custom, ${fmtMassKg(customRoomsMassKg)})` : ''}` : ''],
      [loadedLabel, loadedSpaceM3 > 0 || loadedSpaceKg > 0 ? `${fmt(loadedSpaceM3, 2)} m³ · ${fmtMassKg(loadedSpaceKg)} payload` : ''],
      ['Environmental Systems', envRow],
      ['Towing Hitch Hardware', towHitchLabel],
      [
        'Towing Performance',
        towedMassKg > 0
          ? isRocket
            ? `Towing ${fmtMassKg(towedMassKg)} (comb. ${fmtMassKg(totalMassKg + towedMassKg)}) · Δv ${fmt(towDeltaVMs / 1000, 2)} km/s${!isVacuum ? ` · Atmo ${fmtSpeedMs(towTopMs)}` : ''} · Accel ${fmt(towAccelMs2, 2)} m/s² (${fmt(towAccelMs2 / G0, 2)} G)`
            : isAgSpace
              ? `Towing ${fmtMassKg(towedMassKg)} (comb. ${fmtMassKg(totalMassKg + towedMassKg)}) · Δv ${fmt(towDeltaVMs / 1000, 1)} km/s · Accel ${fmt(towAccelMs2, 2)} m/s² (${fmt(towAccelMs2 / G0, 2)} G)`
              : `Towing ${fmtMassKg(towedMassKg)} (comb. ${fmtMassKg(totalMassKg + towedMassKg)}) · Top ${fmtSpeedMs(towTopMs)} · Accel ${fmt(towAccelMs2, 2)} m/s² · Braking ${fmt(towDecelMs2, 2)} m/s²${towRangeKm > 0 ? ` · Range ${fmt(towRangeKm, 0)} km` : ''}`
          : '',
      ],
    ]);

    return lines.join('\n');
  }

  // ── 7. EXPLOSIONS & WARHEADS ───────────────────────────────────────────────
  if (mode === 'explosion') {
    const massKg = Number(inp.massKg || 0);
    const volCc = massKg * 1000;
    const energyJ = Number(der.energyJ || 0);
    const tntEquivKg = energyJ / 4.184e6; // Standard real-world 4.184 MJ/kg TNT
    const maxBlastDistM = Number(der.maxBlastDistM || 0);
    const fragCount = Number(der.fragCount || 0);
    const efpRow = rowVal(res.rows, /EFP Slug Diameter/i);
    const fragHitsRow = rowVal(res.rows, /Avg Hits on Standing Human/i);

    lines.push(`${cleanTitle(res.title)} — Physical Specifications`);
    addSection(lines, 'Charge & Energy', [
      ['Explosive Type', String(inp.explosiveType || 'tnt').replace('_', ' ').toUpperCase()],
      ['Explosive Mass', fmtMassKg(massKg)],
      ['Filler Volume (approx. sg 1.0)', `${fmt(volCc, 0)} cc (${fmt(volCc / 1000, 2)} L)`],
      ['Warhead Diameter', Number(inp.warheadDiaMm || 0) > 0 ? `${fmt(Number(inp.warheadDiaMm), 1)} mm (${fmt(Number(inp.warheadDiaMm) / 25.4, 2)} in)` : ''],
      ['Chemical Energy Release', `${fmtEnergyJ(energyJ)} (${massKg > 0 ? fmt(energyJ / (massKg * 1000), 0) : 0} J/g)`],
      ['Real-World TNT Equivalent', `${fmt(tntEquivKg, 3)} kg TNT (at 4.184 MJ/kg)`],
      ['Tamping & Confinement', `${inp.tamped ? 'Tamped / directed blast' : 'Untamped spherical blast'}${Number(inp.enclosedWalls || 0) > 0 ? ` · ${inp.enclosedWalls} reflecting wall(s)` : ' · Open air'}`],
      ['Estimated Overpressure Radius', maxBlastDistM > 0 ? `~${fmt(maxBlastDistM, 1)} m (${fmt(maxBlastDistM * 3.28084, 0)} ft)` : ''],
    ]);
    if (inp.fragEnabled || inp.shapedCharge || inp.selfForging || inp.smokeGasMode) {
      addSection(lines, 'Warhead Effects', [
        ['Shaped Charge Liner', inp.shapedCharge ? `Hollow-cone HEAT liner (${inp.warheadDiaMm} mm dia)` : ''],
        ['Explosively Formed Penetrator (EFP)', efpRow],
        ['Fragmentation Casing', inp.fragEnabled ? `~${fragCount.toLocaleString()} fragments @ ${inp.fragSizeMm} mm size` : ''],
        ['Fragment Hit Density (0.5 m² target)', fragHitsRow],
        ['Smoke / Gas Cloud', inp.smokeGasMode ? rowVal(res.rows, /Cloud|Radius/i) : ''],
      ]);
    }
    return lines.join('\n');
  }

  // ── 8. VEHICLE WEAPONS ─────────────────────────────────────────────────────
  if (mode === 'veh_weapon') {
    const eachKg = Number(der.weaponMassEachKg || 0);
    const ammoG = Number(der.ammoMassEachKg || 0) * 1000;
    const totalKg = Number(der.totalSystemMassKg || 0);
    const kwShot = Number(der.kwPerShot || 0);
    const count = Number(inp.count || 1);
    const rof = Number(inp.rof || 1);
    const volRow = rowVal(res.rows, /Total Internal Volume/i);

    lines.push(`${cleanTitle(res.title)} — Physical Specifications`);
    addSection(lines, 'Ordnance & Installation', [
      ['Weapon Class', String(inp.kind || 'conv').toUpperCase()],
      ['Mount Count', `${count} linked mount(s)${inp.hardpoint ? ' (external hardpoint)' : ' (internal mount)'}`],
      ['Weapon Mass (each / total)', `${fmtMassKg(eachKg)} each · ${fmtMassKg(eachKg * count)} total`],
      ['Rate of Fire', `${fmt(rof, 2)} rds/sec (${fmt(rof * 60, 0)} rpm)`],
      ['Reload Time', `${fmt(Number(inp.reloadTurns || 1), 1)} sec`],
      ['Per-Round Mass', ammoG > 0 ? fmtMassG(ammoG) : ''],
      ['Ammunition Supply', `${Number(inp.ammoShots || 0) * count} rounds (${fmtMassKg((ammoG / 1000) * Number(inp.ammoShots || 0) * count)})`],
      ['Electrical Power per Shot', kwShot > 0 ? `${fmt(kwShot, 2)} kW` : ''],
      ['Total Mounted System Mass', fmtMassKg(totalKg)],
      ['Total Internal Volume', volRow],
    ]);
    return lines.join('\n');
  }

  // ── 9. CRAFTING / MANUFACTURING ────────────────────────────────────────────
  if (mode === 'crafting') {
    const massKg = Number(inp.massKg || 0);
    lines.push(`${cleanTitle(res.title)} — Engineering & Production Schedule`);
    addSection(lines, 'Physical Scope & Timeline', [
      ['Component Mass', fmtMassKg(massKg)],
      ['Estimated Reference Volume', `${fmt(massKg / 1000, 2)} m³`],
      ['Engineering / Build Team', `${Number(inp.teamSize || 1)} specialist(s)`],
      ['Design Phase Duration', `${fmt(Number(der.designDays || 0), 1)} days (${fmt(Number(der.designDays || 0) / 30, 2)} months)`],
      ['Manufacturing Duration', `${fmt(Number(der.buildDays || 0), 1)} days (${fmt(Number(der.buildDays || 0) / 30, 2)} months)`],
      ['QA & Shakedown Duration', Number(der.qaDays || 0) > 0 ? `${fmt(Number(der.qaDays || 0), 1)} days` : ''],
      ['Troubleshooting / Rework', Number(der.totalBugDays || 0) > 0 ? `${fmt(Number(der.totalBugDays || 0), 1)} days` : ''],
      ['Total Program Duration', `${fmt(Number(der.totalProgramDays || (Number(der.designDays || 0) + Number(der.buildDays || 0))), 1)} days`],
      ['Scheduled Maintenance Interval', `${fmt(Number(inp.maintIntervalHr || 0), 0)} operating hours`],
    ]);
    return lines.join('\n');
  }

  // ── 10. STATIONARY POWER PLANT ─────────────────────────────────────────────
  if (mode === 'power_plant') {
    const outKw = Number(inp.outputKw || 0);
    const plantKg = Number(der.plantMassKg || 0);
    const genKg = Number(der.genMassKg || 0);
    const fuelKg = Number(der.fuelMassKg || 0);
    const radM2 = Number(der.radAreaM2 || 0);
    const mechElecRow = rowVal(res.rows, /Mechanical \/ Electrical/i);
    const fuelRow = rowVal(res.rows, /Fuel Burn & Supply/i).replace(/\s*·\s*[\d,]+\s*Cr.*/i, '');
    const opsRow = rowVal(res.rows, /Operations/i);

    lines.push(`${cleanTitle(res.title)} — Physical Specifications`);
    addSection(lines, 'Power, Mass & Thermal', [
      ['Output Power', `${mechElecRow || `${fmt(outKw, 1)} kW`} (${fmt(outKw * 1.34102, 0)} hp mechanical)`],
      ['Specific Power', plantKg > 0 ? `${fmt((outKw * 1000) / plantKg, 1)} W/kg` : ''],
      ['Prime Mover Mass & Volume', `${fmtMassKg(plantKg)} · ${fmt(plantKg / 1000, 2)} m³`],
      ['Generator Mass & Volume', genKg > 0 ? `${fmtMassKg(genKg)} · ${fmt(genKg / 1000, 2)} m³` : ''],
      ['Fuel Consumption & Supply', fuelRow],
      ['Required Radiator / Cooling Area', `${fmt(radM2, 2)} m²`],
      ['Total Dry / Loaded Mass', `${fmtMassKg(plantKg + genKg)} dry · ${fmtMassKg(plantKg + genKg + fuelKg)} loaded`],
      ['Operations', opsRow],
    ]);
    return lines.join('\n');
  }

  // ── 11. RAILROADS & TRAINS ─────────────────────────────────────────────────
  if (mode === 'train') {
    const totalKg = Number(der.totalTrainMassKg || 0);
    const topMs = Number(der.topMs || 0);
    const railKgM = Number(der.railMassPerM || 0);
    const locoKw = Number(inp.locoPowerKw || 0);
    const totalLenM = Number(inp.locoLengthM || 0) + Number(inp.carCount || 0) * Number(inp.carLengthM || 0);
    const accelRow = rowVal(res.rows, /Accel \/ Braking/i);
    const axleRow = rowVal(res.rows, /Design Axle Load/i);

    lines.push(`${cleanTitle(res.title)} — Physical Specifications`);
    addSection(lines, 'Consist & Performance', [
      ['Consist Makeup', `1 locomotive + ${Number(inp.carCount || 0)} railcar(s)`],
      ['Total Train Length', fmtLenM(totalLenM)],
      ['Total Consist Mass', fmtMassKg(totalKg)],
      ['Locomotive Power', `${fmt(locoKw, 0)} kW (${fmt(locoKw * 1.34102, 0)} hp · ${totalKg > 0 ? fmt(locoKw / (totalKg / 1000), 2) : 0} kW/tonne)`],
      ['Top Speed', fmtSpeedMs(topMs)],
      ['Acceleration / Braking / Stop', accelRow],
    ]);
    addSection(lines, 'Track Infrastructure', [
      ['Axle Load Density', axleRow],
      ['Required Rail Steel Mass', `${fmt(railKgM, 1)} kg/m (${fmt(railKgM, 1)} metric tons/km)`],
      ['Total Route Steel', `${fmt(Number(inp.routeKm || 0), 1)} km route → ${fmt((railKgM * Number(inp.routeKm || 0)), 0)} metric tons rail`],
    ]);
    return lines.join('\n');
  }

  // ── 12. COMPUTERS & AI ─────────────────────────────────────────────────────
  if (mode === 'ai_comp') {
    const totalMassKg = Number(der.totalMassKg || 0);
    const coreMassKg = Number(der.coreMassKg || totalMassKg);
    const powerKw = Number(der.powerKw ?? (coreMassKg * 10) / 1000);
    lines.push(`${cleanTitle(res.title)} — Hardware Specifications`);
    addSection(lines, 'Physical Hardware', [
      ['Compute Core Mass', fmtMassKg(coreMassKg)],
      ['Total Hardware Mass (incl. UPS/arms)', totalMassKg > coreMassKg * 1.01 ? fmtMassKg(totalMassKg) : ''],
      ['Estimated Core Volume', `${fmt(coreMassKg / 1000, 3)} m³ (${fmt(coreMassKg, 1)} L)`],
      ['Electrical Power Draw', `${fmt(powerKw, 3)} kW (${fmt(powerKw * 1000, 1)} W)`],
      ['Waste Heat Load', `${fmt(powerKw, 3)} kW`],
      ['Cluster Configuration', Number(inp.linkedCluster || 1) > 1 ? `${inp.linkedCluster} linked compute nodes` : 'Single standalone unit'],
    ]);
    return lines.join('\n');
  }

  // ── 13. BUILDINGS & ARCHITECTURE ───────────────────────────────────────────
  if (mode === 'building') {
    const L = Number(inp.lengthM || 0);
    const W = Number(inp.widthM || 0);
    const H = Number(inp.heightM || 0);
    const volM3 = Number(der.volumeM3 || 0);
    const floorM2 = Number(der.totalFloorAreaM2 || 0);
    const shellRow = rowVal(res.rows, /Estimated Shell Mass/i).split('·')[0]?.trim() || '';

    lines.push(`${cleanTitle(res.title)} — Architectural Specifications`);
    addSection(lines, 'Dimensions & Structure', [
      ['Exterior Dimensions (L × W × H)', `${fmtLenM(L)} × ${fmtLenM(W)} × ${fmtLenM(H)}`],
      ['Stories / Floors', `${Number(inp.floors || 1)} floor(s) (~${fmt(H / Math.max(1, Number(inp.floors || 1)), 2)} m/floor)`],
      ['Enclosed Volume', `${fmt(volM3, 1)} m³`],
      ['Total Floor Area', `${fmt(floorM2, 1)} m² (${fmt(floorM2 * 10.7639, 0)} sq ft)`],
      ['Wall Construction', String(inp.wallType || 'brick').replace('_', ' ')],
      ['Estimated Structural Shell Mass', shellRow],
      ['Life Support Capacity', Number(inp.lifeSupportPeople || 0) > 0 ? `${inp.lifeSupportPeople} occupants` : ''],
      ['Backup Power Generator', Number(inp.backupGenKw || 0) > 0 ? `${fmt(Number(inp.backupGenKw), 1)} kW` : ''],
    ]);
    return lines.join('\n');
  }

  // ── 14. ARMOR, PERSONAL BODY ARMOR & POWERED BATTLESUITS ───────────────────
  if (mode === 'armor') {
    const subMode = String(der.mode || inp.mode || 'personal');
    const consMap: Record<string, string> = {
      soft: 'Flexible woven aramid / ballistic textile',
      rigid: 'Rigid plate / molded composite shell',
      chain: 'Linked metallic mail',
      archaic_soft: 'Quilted padding / hardened leather',
    };
    const matName = String(inp.material || 'composite');
    const consName = consMap[String(inp.construction || 'rigid')] || String(inp.construction || 'rigid');

    if (subMode === 'panel') {
      const areaM2 = Number(der.areaM2 || 0);
      const thickMm = Number(der.thickMm || 0);
      const losThickMm = Number(der.losThickMm || 0);
      const massKg = Number(der.totalMassKg || 0);
      const arealKgM2 = Number(der.arealKgM2 || 0);
      const slopeDeg = Number(inp.slopeDeg || 0);

      lines.push('Armor Plate / Ballistic Shield — Physical Specifications');
      addSection(lines, 'Dimensions & Material', [
        ['Construction', `${consName} (${matName} class)`],
        ['Surface Area', `${fmt(areaM2, 2)} m² (${fmt(areaM2 * 10.7639, 2)} sq ft)`],
        ['Plate Thickness', `${fmt(thickMm, 2)} mm (${fmt(thickMm / 25.4, 3)} in)`],
        ['Slope & Line-of-Sight Thickness', slopeDeg > 0 ? `${slopeDeg}° incline → ${fmt(losThickMm, 2)} mm line-of-sight` : '0° (flat / vertical)'],
        ['Total Mass', fmtMassKg(massKg)],
        ['Areal Density', `${fmt(arealKgM2, 1)} kg/m² (${fmt(arealKgM2 * 0.204816, 2)} lb/sq ft)`],
      ]);
      return lines.join('\n');
    }

    const bodyAreaM2 = Number(der.bodyAreaM2 || 1.8);
    const coveredAreaM2 = Number(der.coveredAreaM2 || 0);
    const coveredPct = Number(der.coveredPct || 0);
    const maxThickMm = Number(der.maxThickMm || 0);
    const arealKgM2 = Number(der.arealKgM2 || 0);
    const armorShellMassKg = Number(der.armorShellMassKg || 0);
    const exoMassKg = Number(der.exoMassKg || 0);
    const powerPackMassKg = Number(der.powerPackMassKg || 0);
    const exoPowerKw = Number(der.exoPowerKw || 0);
    const totalMassKg = Number(der.totalMassKg || 0);
    const zones = Array.isArray(der.zones)
      ? (der.zones as { label: string; thickMm: number; massKg: number; areaM2: number }[])
      : [];

    lines.push(`${inp.powered ? 'Powered Exoskeleton Suit' : 'Personal Body Armor'} — Physical Specifications`);
    addSection(lines, 'Configuration & Fit', [
      ['Construction', `${consName} (${matName} class)`],
      ['Fitted Wearer Height', `${fmtLenM(Number(inp.wearerHeightM || 1.75))} (total body surface ${fmt(bodyAreaM2, 2)} m²)`],
      ['Protected Surface Area', `${fmt(coveredAreaM2, 2)} m² (${coveredPct}% of body surface)`],
      ['Maximum Plate / Layer Thickness', `${fmt(maxThickMm, 2)} mm (${fmt(maxThickMm / 25.4, 3)} in)`],
      ['Average Areal Density', `${fmt(arealKgM2, 1)} kg/m² (${fmt(arealKgM2 * 0.204816, 2)} lb/sq ft)`],
      ['Environmental Sealing', inp.sealed ? 'Hermetically sealed pressurized suit' : 'Unsealed garment / harness'],
    ]);
    addSection(lines, 'Weights & Mass Breakdown', [
      ['Total Worn Weight', fmtMassKg(totalMassKg)],
      ['Protective Shell / Panels', fmtMassKg(armorShellMassKg)],
      ['Servo Exoskeleton Frame', exoMassKg > 0 ? fmtMassKg(exoMassKg) : ''],
      ['Power Supply Pack', powerPackMassKg > 0 ? fmtMassKg(powerPackMassKg) : ''],
    ]);
    if (zones.length > 0) {
      addSection(
        lines,
        'Coverage Breakdown by Body Region',
        zones.map((z) => [
          z.label,
          `${fmt(z.thickMm, 2)} mm thick · ${fmtMassKg(z.massKg)} · ${fmt(z.areaM2, 2)} m²`,
        ])
      );
    }
    if (inp.powered || Number(inp.climateLvl || 0) > 0 || Number(inp.lifeSupportHr || 0) > 0) {
      const climLabels = ['None', '±20°C regulation', '±40°C regulation', '±60°C thermal regulation'];
      addSection(lines, 'Life Support & Power', [
        ['Thermal Climate Control', Number(inp.climateLvl || 0) > 0 ? climLabels[Number(inp.climateLvl)] || '' : ''],
        ['Breathing Air / O₂ Supply', Number(inp.lifeSupportHr || 0) > 0 ? `${inp.lifeSupportHr} hours` : ''],
        ['Actuator Power Draw', exoPowerKw > 0 ? `${fmt(exoPowerKw, 2)} kW (${fmt(exoPowerKw * 1000, 0)} W)` : ''],
        ['Power Source & Endurance', inp.powered ? (inp.powerSource === 'fusion' ? 'Micro-fusion power cell (continuous)' : `Battery pack (${inp.powerEnduranceH} hr endurance)`) : ''],
      ]);
    }
    return lines.join('\n');
  }

  // Generic safe fallback (strips obvious RPG stat rows)
  const gameStatPat = /\b(dv|av|rm|rc|ia|corps|3g3|timelords|gurps|hero|masterbook|traveller|tne|initiative|turn mode|size mod|toughness|credits|\bcr\b|skill|diff|bug|warranty|awr|sp)\b/i;
  lines.push(`${cleanTitle(res.title)} — Physical Specifications`);
  for (const r of res.rows) {
    if (r.type === 'data' && !gameStatPat.test(r.label) && !gameStatPat.test(r.value)) {
      lines.push(`  ${r.label}: ${r.value}`);
    }
  }
  return lines.join('\n');
}

export function formatExportText(res: ExportableResult | null, mode: DiscordFormatMode): string {
  if (!res) return '';

  if (mode === 'realistic_plain') {
    return formatRealisticPlainText(res);
  }

  if (mode === 'compact') {
    const lines: string[] = [`**${res.title}**`];
    if (res.hud) {
      const h = res.hud;
      lines.push(`> **3G3 DV:** ${h.dv3} · **CORPS DV:** ${h.dvc} · **RC:** ${h.rc} · **${h.rm}**`);
      lines.push(`> **Mass:** ${h.mass} · **Size:** ${h.sz} · **Init:** ${h.ini} · **ROF:** ${h.rof} · **Cost:** ${h.cost}`);
    } else {
      const highlights = res.rows.filter((r) => r.type === 'data' && r.accent).slice(0, 6);
      const list = highlights.length > 0 ? highlights : res.rows.filter((r) => r.type === 'data').slice(0, 6);
      for (const row of list) {
        if (row.type === 'data') lines.push(`> **${row.label}:** ${row.value}`);
      }
    }
    if (res.warnings && res.warnings.length > 0) {
      lines.push(`> ⚠️ ${res.warnings.length} warning(s): ${res.warnings[0]}`);
    }
    return lines.join('\n');
  }

  if (mode === 'fancy_md') {
    const lines: string[] = [`## ${res.title}`];
    if (res.hud) {
      const h = res.hud;
      lines.push(
        `> **3G3 DV:** \`${h.dv3}\`  •  **CORPS DV:** \`${h.dvc}\`  •  **Range:** \`${h.rm}\`  •  **Mass:** \`${h.mass}\`  •  **Cost:** \`${h.cost}\``
      );
      lines.push(
        `> **RC:** \`${h.rc}\`  •  **Size:** \`${h.sz}\`  •  **Init:** \`${h.ini}\`  •  **ROF:** \`${h.rof}\``
      );
    }
    if (res.warnings && res.warnings.length > 0) {
      lines.push('');
      for (const w of res.warnings) lines.push(`> ⚠️ **Warning:** ${w}`);
    }
    if (res.outliers && res.outliers.length > 0) {
      lines.push('');
      for (const o of res.outliers) lines.push(`> ℹ️ **Benchmark Note:** ${o}`);
    }
    for (const row of res.rows) {
      if (row.type === 'error') continue;
      if (row.type === 'section') {
        lines.push(`\n### ${row.label}`);
      } else if (row.accent) {
        lines.push(`- **${row.label}:** __${row.value}__`);
      } else {
        lines.push(`- **${row.label}:** ${row.value}`);
      }
    }
    return lines.join('\n');
  }

  if (mode === 'corps_only' || mode === 'g3_only' || mode === 'timelords') {
    const filterKey = mode === 'corps_only' ? 'corps_only' : 'g3_only';
    const filtered = filterRows(res.rows, filterKey);
    const tag =
      mode === 'corps_only'
        ? 'CORPS Stats'
        : mode === 'timelords'
          ? 'TimeLords / SpaceTime (3G3 Native)'
          : '3G3 / Technical Stats';
    const lines: string[] = [`### ${res.title} — ${tag}`];
    if (res.hud) {
      const h = res.hud;
      if (mode === 'corps_only') {
        lines.push(`> **DV:** ${h.dvc} | **${h.rm}** | **Mass:** ${h.mass} | **ROF:** ${h.rof} | **Cost:** ${h.cost}`);
      } else {
        lines.push(`> **TL/3G3 DV:** ${h.dv3} | **RC:** ${h.rc} | **Mass:** ${h.mass} | **Init:** ${h.ini} | **ROF:** ${h.rof} | **Cost:** ${h.cost}`);
      }
    }
    lines.push('```');
    for (const row of filtered) {
      if (row.type === 'section') lines.push(`\n[ ${row.label} ]`);
      else if (row.type === 'data') lines.push(`${row.label.padEnd(32, ' ')}: ${row.value}`);
    }
    lines.push('```');
    return lines.join('\n');
  }

  // Default: code_full (classic full code block)
  const lines: string[] = [`**${res.title}**`];
  if (res.hud) {
    const h = res.hud;
    lines.push(`\`3G3 DV:\` **${h.dv3}**  |  \`CORPS:\` **${h.dvc}**  |  \`RC:\` **${h.rc}**  |  \`Mass:\` **${h.mass}**`);
    lines.push(`\`Range:\` ${h.rm}  |  \`ROF:\` ${h.rof}  |  \`Init:\` ${h.ini}  |  \`Cost:\` **${h.cost}**`);
  }
  lines.push('```');
  for (const row of res.rows) {
    if (row.type === 'section') {
      lines.push(`\n[ ${row.label} ]`);
    } else if (row.type === 'error') {
      lines.push(`! WARNING: ${row.message}`);
    } else {
      lines.push(`${row.label.padEnd(32, ' ')}: ${row.value}`);
    }
  }
  lines.push('```');
  return lines.join('\n');
}

export function formatDebugSnapshot(opts: {
  tab: string;
  subTab?: string;
  result: ExportableResult | VehicleResult | null;
}): string {
  const { tab, subTab, result } = opts;
  const payload = {
    app: '3G3-CORPS-VDS-Calculator',
    tab,
    subTab: subTab || null,
    title: result?.title || null,
    warnings: result?.warnings || [],
    outliers: result?.outliers || [],
    debug: result?.debug || null,
    outputs: (result?.rows || [])
      .filter((row): row is Extract<OutputRow, { type: 'data' }> => row.type === 'data')
      .map((row) => [row.label, row.value]),
  };
  return '```json\n' + JSON.stringify(payload, null, 2) + '\n```';
}

// ── CHARACTER SHEET DISCORD EXPORT & SMART SPLITTER ────────────────────────

export type CharacterDiscordMode = 'full_pretty' | 'compact_combat' | 'plain_bio';

export const CHAR_DISCORD_MODES: { id: CharacterDiscordMode; label: string; desc: string }[] = [
  {
    id: 'full_pretty',
    label: 'Full Pretty Dossier',
    desc: 'Complete CORPS character sheet formatted for Discord with clean 44-char monospace tables.',
  },
  {
    id: 'compact_combat',
    label: 'Compact Combat Card',
    desc: 'Guaranteed <2,000 chars single-message battle card (Stats, Armor, Weapons, Ammo, Combat Skills).',
  },
  {
    id: 'plain_bio',
    label: 'Plain Text / Bio Sheet',
    desc: 'Clean non-Markdown plain text for forums, docs, or printing.',
  },
];

function padR(s: string, len: number): string {
  return s.length >= len ? s.slice(0, len) : s + ' '.repeat(len - s.length);
}

function padL(s: string, len: number): string {
  return s.length >= len ? s.slice(0, len) : ' '.repeat(len - s.length) + s;
}

function formatStatModList(mods?: TraitStatModifier[]): string {
  if (!mods || mods.length === 0) return '';
  return mods
    .filter((m) => m && m.target && (Number(m.delta) || 0) !== 0)
    .map((m) => {
      const target = (m.target as string) === 'HLT_movement' ? 'HLT_exertion' : m.target;
      const meta = TRAIT_MOD_TARGET_META.find((t) => t.target === target);
      const label = m.customLabel?.trim() || meta?.label || target;
      const unit = meta?.unit ? ` ${meta.unit}` : '';
      return `${signed(Number(m.delta) || 0)}${unit} ${label}`;
    })
    .join(', ');
}

function resolveSkillKeyLabel(derived: CharDerived, key?: string): string {
  if (!key) return '';
  for (const sk of derived.skillsComputed) {
    if (`prim:${sk.id}` === key) return `${sk.name} (Lv ${sk.effectiveLevel})`;
    for (const sec of sk.secondaryComputed) {
      if (`sec:${sk.id}:${sec.id}` === key) return `${sk.name} → ${sec.name} (Lv ${sec.totalLevel})`;
      for (const ter of sec.tertiaryComputed) {
        if (`ter:${sk.id}:${sec.id}:${ter.id}` === key) {
          return `${sk.name} → ${sec.name} → ${ter.name} (Lv ${ter.totalLevel})`;
        }
      }
    }
  }
  return '';
}

function buildWeaponLine(
  it: CorpsCharacter['equipment'][number],
  derived?: CharDerived,
  allEquip?: CorpsCharacter['equipment'],
  includeFunding = false
): string {
  const parts: string[] = [];
  const tlStr = it.tl !== undefined && it.tl !== null ? String(it.tl).trim() : '';
  if (tlStr && tlStr !== '0') parts.push(`TL ${tlStr}`);
  if (it.dvSummary || it.dvFormula) {
    const dvEval = derived ? computeItemTotalDv(it, derived) : null;
    const dvText = dvEval ? dvEval.totalText : it.dvSummary;
    if (dvText) {
      parts.push(it.attackDisplayName?.trim() ? `${it.attackDisplayName.trim()}: ${dvText}` : dvText);
    }
  }
  if (it.rm !== undefined) parts.push(`RM ${it.rm}`);
  if (it.initMod !== 0) parts.push(`Init ${signed(it.initMod)}`);
  if (it.rof) parts.push(`ROF ${it.rof}`);
  if (it.ammo?.enabled) {
    const spareTotal = it.ammo.extraMags.reduce((s, m) => s + m.loaded, 0);
    const spareStr = it.ammo.extraMags.length > 0 ? `+${it.ammo.extraMags.length}m(${spareTotal})` : '';
    const looseStr = it.ammo.looseRounds > 0 ? `+${it.ammo.looseRounds}L` : '';
    parts.push(`Ammo ${it.ammo.loaded}/${it.ammo.capacity}${it.ammo.ammoType ? ` ${it.ammo.ammoType}` : ''}${spareStr}${looseStr}`);
  } else if (it.clip) {
    parts.push(`Clip ${it.clip}`);
  }
  const soakVal = resolveArmorSoak(it);
  const btVal = it.bt ?? 0;
  if (soakVal > 0 || btVal > 0) parts.push(`AV ${soakVal}/${btVal}${it.hardened ? 'H' : ''}`);
  else if (it.weaponAv && it.weaponAv > 0) parts.push(`AV ${it.weaponAv}`);
  if (it.isShield && (it.shieldBlockBonus || 0) > 0) {
    parts.push(`Shield +${it.shieldBlockBonus} Blk`);
  }
  const limbs = getItemCoveredLimbs(it);
  if (limbs.length > 0 && (soakVal > 0 || btVal > 0 || it.winterClothing || it.clothingLayer || it.sealedSuit)) {
    parts.push(`Cov ${formatLimbCoverageLabel(limbs)}`);
  }
  if (it.winterClothing) parts.push(`Winter${it.winterTl ? ` TL${it.winterTl}` : ''}`);
  if (it.sealedSuit) parts.push('Sealed');
  if (it.climateLvl && it.climateLvl > 0) parts.push(`Climate L${it.climateLvl}`);
  if (it.meleeLength !== undefined) parts.push(`Len ${it.meleeLength}`);
  if (it.meleeHands) parts.push(it.meleeHands);
  if (it.isContainer) {
    const capBits = [
      it.containerCapacityKg ? `${it.containerCapacityKg}kg` : '',
      it.containerCapacitySize ? `${it.containerCapacitySize} Sz` : '',
    ].filter(Boolean);
    parts.push(`Container${capBits.length ? ` (${capBits.join('/')})` : ''}`);
  }
  if (it.containerId && allEquip) {
    const parent = allEquip.find((x) => x.id === it.containerId);
    if (parent) parts.push(`In ${parent.name}`);
  }
  if (includeFunding) {
    const src = it.chargeTo || 'free';
    if (src !== 'free' && (it.costCr || 0) > 0) {
      const split = calcItemFundingSplit(it);
      if (src === 'split') {
        const segs: string[] = [];
        if (split.goodsCr > 0) segs.push(`Goods ${split.goodsCr.toLocaleString()}`);
        if (split.bankCr > 0) segs.push(`Bank ${split.bankCr.toLocaleString()}`);
        if (split.loanCr > 0) segs.push(`Loan ${split.loanCr.toLocaleString()}`);
        parts.push(`Paid: ${segs.join(' + ') || '0'} Cr`);
      } else if (src === 'loan') {
        const downSegs: string[] = [];
        if (split.goodsCr > 0) downSegs.push(`${split.goodsCr.toLocaleString()} Goods`);
        if (split.bankCr > 0) downSegs.push(`${split.bankCr.toLocaleString()} Bank`);
        parts.push(
          `Loan ${split.loanCr.toLocaleString()} Cr${downSegs.length ? ` (Down ${downSegs.join(' + ')})` : ''}`
        );
      } else {
        parts.push(`${CHARGE_SOURCE_LABELS[src].replace(/^Charge:\s*/, '')}: ${(it.costCr || 0).toLocaleString()} Cr`);
      }
    }
    if ((it.monthlyCostCr || 0) > 0 && it.chargeMonthlyTo === 'income') {
      parts.push(`Upkeep ${(it.monthlyCostCr || 0).toLocaleString()} Cr/mo`);
    }
  }
  return parts.join(' · ');
}

function formatCustomStatsList(ch: CorpsCharacter, derived: CharDerived): string[] {
  const out: string[] = [];
  const raw = ch.customStats || [];
  const formulas = ch.customStatFormulas || [];
  const len = Math.max(raw.length, formulas.length);
  for (let i = 0; i < len; i++) {
    const label = (raw[i] || '').trim();
    const formula = formulas[i];
    if (formula) {
      const ev = evalAttackFormula(formula, derived.effectiveAttrs, 0, derived.punchDamage);
      out.push(label ? `${label}: ${ev.displayText}` : ev.displayText);
    } else if (label) {
      out.push(label);
    }
  }
  return out;
}

function buildSurvivalLine(ch: CorpsCharacter, derived: CharDerived): string {
  const sv = ch.survivalState;
  const sum = derived.survivalSummary;
  const bits: string[] = [];
  if (sv && sv.daysNoFood > 0) {
    bits.push(
      `No Food ${sv.daysNoFood}d${sv.halfRations ? ' (½ rat)' : ''}${sv.restingFood ? ' (rest)' : ''} → +${sum.hungerExertion} Ex`
    );
  }
  if (sv && sv.hoursNoWater > 0) {
    bits.push(
      `No Water ${sv.hoursNoWater}h${sv.hotHumidWater ? ' (hot)' : ''} → +${sum.thirstExertion} Ex`
    );
  }
  if (sum.daysSleepMissed > 0) {
    bits.push(
      `Sleep Missed ${sum.daysSleepMissed}d → −${sum.sleepPenalty} Attr/+${sum.sleepPenalty} Diff${sv?.poorSleepConditions ? ' (poor)' : ''}`
    );
  }
  if (sv?.secondWindActive) bits.push('Second Wind Active');
  if (sum.survivalDeathImminent) bits.push('STARVATION/DEHYDRATION CRITICAL');
  return bits.join(' · ');
}

export function formatCharacterDiscord(
  ch: CorpsCharacter,
  derived: CharDerived,
  mode: CharacterDiscordMode = 'full_pretty'
): string {
  const name = ch.name.trim() || 'Unnamed Operative';
  const occ = ch.occupation.trim() || 'Operative';
  const bleeders = Array.isArray(ch.bleedingWounds) ? ch.bleedingWounds : [];
  const companions = Array.isArray(ch.companions) ? ch.companions : [];
  const loans = Array.isArray(ch.loans) ? ch.loans : [];
  const permInjuries = Array.isArray(ch.permanentInjuries) ? ch.permanentInjuries : [];
  const journal = Array.isArray(ch.journal) ? ch.journal : [];
  const agingRolls = Array.isArray(ch.agingRolls) ? ch.agingRolls : [];
  const resolvedPowers = (ch.powers || []).map(resolveCharPowerEntry);
  const limits = calcPhysicalLimits(ch, derived);
  const allEquip = ch.equipment || [];
  const equipped = allEquip.filter((it) => resolveItemReadiness(it) !== 'stowed');
  const stowed = allEquip.filter((it) => resolveItemReadiness(it) === 'stowed');
  const costModTag = (m?: TraitCostModValue | null) => {
    const norm = normalizeTraitCostMod(m);
    if (norm.kind === 'normal') return '';
    return `[${formatTraitCostModLabel(norm)} ${norm.kind === 'divide' ? 'Apt' : 'Deb'}]`;
  };
  const nonNormalAttrMods = CHAR_ATTR_KEYS.filter((k) => {
    const norm = normalizeTraitCostMod(ch.attrCostMods?.[k]);
    return norm.kind !== 'normal';
  }).map((k) => `${k} ${costModTag(ch.attrCostMods?.[k])}`);

  const effAttrs = derived.effectiveAttrs;
  const modifiedAttrsList = CHAR_ATTR_KEYS.filter((k) => effAttrs[k] !== ch.attrs[k]).map(
    (k) => `${k} ${ch.attrs[k]}→${effAttrs[k]} (${signed(effAttrs[k] - ch.attrs[k])})`
  );
  const namedAspectsList = CHAR_ATTR_KEYS.flatMap((k) =>
    (derived.attrAttachments?.[k] || []).map(
      (att) => `${k} — ${att.label}: ${att.effectiveValue} (${signed(att.delta)}, Apt ${att.effectiveApt})`
    )
  );

  const ageBits: string[] = [];
  if (derived.mechanicalAge !== ch.age) ageBits.push(`Mech ${derived.mechanicalAge}`);
  if (derived.apparentAge !== ch.age && derived.apparentAge !== derived.mechanicalAge) {
    ageBits.push(`App ${derived.apparentAge}`);
  }
  const ageStr = ageBits.length > 0 ? `${ch.age} (${ageBits.join(', ')})` : String(ch.age);
  const weightTag = ch.weightDetachedFromStr
    ? ' (Free)'
    : ch.weightManualOverride
      ? ' (Custom)'
      : '';
  const sizeStr =
    derived.sizeLevel !== 0
      ? ` · **Size:** ${signed(derived.sizeLevel)} (Hit ${signed(derived.sizeToHitMod)}, Reach ${signed(derived.sizeReachMod)})`
      : '';
  const injuryMoveParts: string[] = [];
  if (limits.legInjuryMovePenalty > 0) injuryMoveParts.push(`Legs −${limits.legInjuryMovePenalty}`);
  if (limits.wholeBodyMovePenalty > 0) injuryMoveParts.push(`Full Body −${limits.wholeBodyMovePenalty}`);
  const injuryMoveNote =
    limits.injuryMovePenalty > 0 ? ` [Injury −${limits.injuryMovePenalty}: ${injuryMoveParts.join(', ')}]` : '';
  const exertionHltNote =
    derived.exertionBaseHlt !== effAttrs.HLT ? ` (Exert HLT ${derived.exertionBaseHlt})` : '';
  const punchName = ch.punchDisplayName?.trim() || 'Punch';
  const kickName = ch.kickDisplayName?.trim() || 'Kick';
  const punchVal = derived.punchDamageDisplay || String(derived.punchDamage);
  const kickVal = derived.kickDamageDisplay || String(derived.kickDamage);
  const survivalLine = buildSurvivalLine(ch, derived);
  const customStatsList = formatCustomStatsList(ch, derived);
  const hasCoverage =
    derived.wornCoverage.armorLimbs.length > 0 ||
    derived.wornCoverage.clothingLimbs.length > 0 ||
    derived.wornCoverage.winterLimbs.length > 0;
  const coverageLine = hasCoverage
    ? [
        derived.wornCoverage.armorLimbs.length > 0
          ? `Armor: ${derived.wornCoverage.armorCoverageLabel} (Avg BT ${derived.wornCoverage.weightedArmorBt})`
          : '',
        derived.wornCoverage.winterLimbs.length > 0
          ? `Winter: ${formatLimbCoverageLabel(derived.wornCoverage.winterLimbs)}`
          : derived.wornCoverage.clothingLimbs.length > 0
            ? `Clothing: ${formatLimbCoverageLabel(derived.wornCoverage.clothingLimbs)}`
            : '',
      ]
        .filter(Boolean)
        .join(' · ')
    : '';
  const hasLoans = loans.length > 0 || derived.chargedToLoanCr > 0 || derived.totalLoanRemainingCr > 0;
  const tlLabel = ch.campaignTl !== undefined ? `TL ${ch.campaignTl}` : '';

  // ── MODE 2: COMPACT COMBAT CARD (< 2,000 chars) ──
  if (mode === 'compact_combat') {
    const lines: string[] = [];
    lines.push(`## ${name} — ${occ}${tlLabel ? ` (${tlLabel})` : ''}`);
    lines.push(
      `> **Age:** ${ageStr} · **Ht/Wt:** ${derived.effectiveHeightCm}cm / ${derived.effectiveWeightKg}kg${weightTag}${sizeStr} · **HLT:** ${derived.currentHlt}/${effAttrs.HLT} · **Exertion:** ${derived.exertionRemaining}/${derived.exertionMax}${exertionHltNote} · **FR:** ${derived.ownFearRating}`
    );
    lines.push(
      `> **Move:** ${limits.maxRunMs} m/s (${limits.maxRunKph} km/h; Walk ${limits.walkMs}/Jog ${limits.jogMs})${injuryMoveNote} · **Jump:** Stand ${limits.standingHorizJumpM}m/${limits.standingVertJumpM}m · Run ${limits.runningHorizJumpM}m/${limits.runningVertJumpM}m`
    );
    if (survivalLine) {
      lines.push(`> **Survival:** ${survivalLine}`);
    }
    if (ch.disableAutoDamageEffects) {
      lines.push('> *Auto-Damage Penalties: DISABLED*');
    }

    // Narrow 42-char Attributes + Defense table
    const apt = derived.attrApt;
    const fmtEff = (k: (typeof CHAR_ATTR_KEYS)[number]) =>
      `${padL(String(effAttrs[k]), 2)}(${apt[k]})${effAttrs[k] !== ch.attrs[k] ? '*' : ' '}`;
    lines.push('```');
    lines.push('ATTR LV(AP)  ATTR LV(AP)  DEFENSE / MELEE');
    lines.push(`STR  ${fmtEff('STR')}  WIL  ${fmtEff('WIL')}  BaseDef : ${derived.baseDefense}`);
    lines.push(`AGL  ${fmtEff('AGL')}  HLT  ${fmtEff('HLT')}  +Dodge  : ${derived.plusDodge}`);
    lines.push(`AWR  ${fmtEff('AWR')}  POW  ${fmtEff('POW')}  +Block  : ${derived.plusBlock}`);
    lines.push(
      `${padR(punchName.slice(0, 5), 5)}: ${padR(punchVal, 6)} ${padR(kickName.slice(0, 4), 4)}: ${padR(kickVal, 6)} +Both   : ${derived.plusBoth}`
    );
    lines.push(
      `Load : ${padR(`${derived.carriedMassKg}kg`, 8)} Enc: ${padR(String(derived.encumbrancePenalty), 3)}  Fear FR : ${derived.ownFearRating}`
    );
    lines.push('```');
    if (namedAspectsList.length > 0) {
      lines.push(`**Aspects:** ${namedAspectsList.join(' · ')}`);
    }
    if (customStatsList.length > 0) {
      lines.push(`**Custom Stats:** ${customStatsList.join(' · ')}`);
    }

    // Compact Armor & Wounds
    const locLines: string[] = ['Loc        NL LT Im  Sk/BT'];
    for (const loc of derived.hitLocRows) {
      if (loc.key === 'wholeBody' && loc.nl === 0 && loc.lt === 0 && loc.imp === 0 && loc.soak === 0 && loc.bt === 0) {
        continue;
      }
      locLines.push(
        `${padR(loc.label, 10)} ${padL(String(loc.nl), 2)} ${padL(String(loc.lt), 2)} ${padL(String(loc.imp), 2)}  ${padL(String(loc.soak), 2)}/${padL(String(loc.bt), 2)}`
      );
    }
    lines.push('```');
    lines.push(...locLines);
    lines.push('```');

    if (bleeders.length > 0) {
      const bStr = bleeders
        .map(
          (b) =>
            `${b.location} (${b.status.toUpperCase()}, LT ${b.damage}, Diff ${b.evFatalTarget}, -${b.hltLost} HLT)`
        )
        .join('; ');
      lines.push(`**Bleeding:** ${bStr}`);
    }

    const weapons = equipped.filter((it) => it.dvSummary || it.dvFormula || it.slot === 'weapon_hand' || it.ammo?.enabled || it.isShield);
    if (weapons.length > 0) {
      lines.push('**Equipped Weapons & Shields**');
      for (const w of weapons.slice(0, 8)) {
        const rd = resolveItemReadiness(w) === 'drawn' ? '[DRAWN] ' : '';
        const stats = buildWeaponLine(w, derived, allEquip, false);
        lines.push(`• ${rd}**${w.name}**${stats ? ` — ${stats}` : ''}`);
      }
    }

    if (resolvedPowers.length > 0) {
      lines.push('**Paranormal Powers**');
      for (const p of resolvedPowers.slice(0, 6)) {
        const attrLbl = formatPowerAttrLabel(p.attrSource);
        const vis = p.visibleLabel ? ` [${p.visibleLabel}]` : '';
        const mods = formatStatModList(p.statModifiers);
        const modStr = mods ? ` · Mods${p.modsActive === false ? '(OFF)' : ''}: ${mods}` : '';
        lines.push(`• **${p.name}** (${attrLbl} ${p.powerLevel}${vis}) — ${p.baseEffect} · ${p.rangeLabel}${modStr}`);
      }
      if (resolvedPowers.length > 6) lines.push(`• *…+${resolvedPowers.length - 6} more powers*`);
    }

    if (nonNormalAttrMods.length > 0) {
      lines.push(`**Attr Mods:** ${nonNormalAttrMods.join(' · ')}`);
    }

    const topSkills = [...derived.skillsComputed]
      .filter((s) => s.effectiveLevel > 0)
      .sort((x, y) => y.effectiveLevel - x.effectiveLevel)
      .slice(0, 10);
    if (topSkills.length > 0) {
      const skStr = topSkills
        .map((s) => {
          const flags = [
            costModTag(s.costMultMode),
            s.checkDiffPenalty ? '+4 Diff' : '',
            s.powerSkillBoost !== 0 ? `${signed(s.powerSkillBoost)} Pwr` : '',
          ]
            .filter(Boolean)
            .join(' ');
          const subs = s.secondaryComputed
            .filter((sec) => sec.level > 0)
            .map((sec) => {
              const sFlags = [costModTag(sec.costMultMode), sec.checkDiffPenalty ? '+4 Diff' : '']
                .filter(Boolean)
                .join(' ');
              return `${sec.name} ${sec.totalLevel} (+${sec.level}${sFlags ? ` ${sFlags}` : ''})`;
            })
            .join(', ');
          return `${s.name} ${s.effectiveLevel}${flags ? ` ${flags}` : ''}${subs ? ` (${subs})` : ''}`;
        })
        .join(' · ');
      lines.push(`**Key Skills:** ${skStr}`);
    }

    let out = lines.join('\n');
    if (out.length > 1950) {
      out = out.slice(0, 1940).trimEnd() + '\n…(truncated)';
    }
    return out;
  }

  // ── MODE 3: PLAIN TEXT / BIO SHEET (Non-Markdown) ──
  if (mode === 'plain_bio') {
    const lines: string[] = [];
    lines.push(`CORPS OPERATIVE DOSSIER: ${name.toUpperCase()}`);
    lines.push('='.repeat(Math.min(54, 26 + name.length)));
    lines.push(`Occupation : ${occ}${tlLabel ? ` | Campaign ${tlLabel}` : ''}`);
    if (ch.background.trim()) lines.push(`Background : ${ch.background.trim()}`);
    lines.push(
      `Vitals     : Age ${ageStr} | Height ${derived.effectiveHeightCm} cm (${signed(derived.heightPctVsAvg)}%) | Weight ${derived.effectiveWeightKg} kg${weightTag} (${signed(derived.weightPctVsAvg)}%)${
        derived.sizeLevel !== 0
          ? ` | Size ${signed(derived.sizeLevel)} (Hit ${signed(derived.sizeToHitMod)}, Reach ${signed(derived.sizeReachMod)})`
          : ''
      }`
    );
    if (derived.overweightEncumbranceKg > 0) {
      lines.push(`Overweight : +${derived.overweightEncumbranceKg} kg counted toward encumbrance`);
    }
    lines.push(
      `Points     : AP ${derived.remainingAp}/${derived.totalApBudget} | SP ${derived.remainingSp}/${derived.totalSpBudget} | ASP ${derived.aspTotal}`
    );
    if (ch.disableAutoDamageEffects) {
      lines.push('Flags      : Auto-Damage Penalties DISABLED');
    }
    lines.push('');

    lines.push('ATTRIBUTES');
    for (const k of CHAR_ATTR_KEYS) {
      const modTag = costModTag(ch.attrCostMods?.[k]);
      const baseNote = effAttrs[k] !== ch.attrs[k] ? ` (base ${ch.attrs[k]}, ${signed(effAttrs[k] - ch.attrs[k])})` : '';
      lines.push(
        `  ${padR(k, 4)} Lv ${padL(String(effAttrs[k]), 2)}${baseNote} | Apt ${derived.attrApt[k]} | ${padL(String(derived.attrCost[k]), 3)} AP${modTag ? ` ${modTag}` : ''}`
      );
      for (const att of derived.attrAttachments?.[k] || []) {
        lines.push(`      ↳ ${att.label}: Lv ${att.effectiveValue} (${signed(att.delta)}, Apt ${att.effectiveApt}) [${att.sourceName}]`);
      }
    }
    lines.push('');

    lines.push('COMBAT, MOVEMENT & PHYSICAL LIMITS');
    lines.push(
      `  Base Def: ${derived.baseDefense} | +Dodge: ${derived.plusDodge} | +Block: ${derived.plusBlock}${derived.shieldBlockBonus > 0 ? ` (incl. +${derived.shieldBlockBonus} Shield)` : ''} | +Both (-2): ${derived.plusBoth}`
    );
    lines.push(
      `  ${punchName}: ${punchVal}${ch.punchFormula ? ` [${derived.punchFormulaText}]` : ''} | ${kickName}: ${kickVal}${ch.kickFormula ? ` [${derived.kickFormulaText}]` : ''} | Fear Rating: FR ${derived.ownFearRating}`
    );
    lines.push(
      `  Current HLT: ${derived.currentHlt}/${effAttrs.HLT} | Exertion: ${derived.exertionRemaining}/${derived.exertionMax}${exertionHltNote}${derived.exertionPenalty > 0 ? ` (Exert Pen −${derived.exertionPenalty})` : ''}${derived.sleepPenalty > 0 ? ` (Sleep Pen −${derived.sleepPenalty})` : ''}`
    );
    if (survivalLine) {
      lines.push(`  Survival: ${survivalLine}`);
    }
    lines.push(
      `  Movement: ${limits.maxRunMs} m/s (${limits.maxRunKph} km/h) | Walk ${limits.walkMs} / Jog ${limits.jogMs} m/s${injuryMoveNote}`
    );
    lines.push(
      `  Jump: Stand ${limits.standingHorizJumpM}m H / ${limits.standingVertJumpM}m V | Run ${limits.runningHorizJumpM}m H / ${limits.runningVertJumpM}m V`
    );
    lines.push(
      `  Carried Load: ${derived.carriedMassKg} kg (${derived.encumbranceLabel}, ${derived.encumbrancePenalty}) | Carry Full ${limits.fullLoadKg}kg / Max ${limits.maxCapKg}kg`
    );
    if (customStatsList.length > 0) {
      lines.push(`  Custom Stats: ${customStatsList.join(' | ')}`);
    }
    if (coverageLine) {
      lines.push(`  Worn Coverage: ${coverageLine}`);
    }
    lines.push('');

    lines.push('HIT LOCATIONS & ARMOR (NL / LT / Imp | Soak/BT)');
    for (const loc of derived.hitLocRows) {
      const extra = [
        loc.totalSkillPenalty > 0 ? `Pen -${loc.totalSkillPenalty}` : '',
        loc.turnShock > 0 ? `Shock ${loc.turnShock}` : '',
        loc.brokenBone ? 'BROKEN' : '',
        loc.ampFatal ? 'AMP/FATAL' : '',
        loc.traitModSoak !== 0 || loc.traitModBt !== 0 ? `Auto ${signed(loc.traitModSoak)}/${signed(loc.traitModBt)}` : '',
      ]
        .filter(Boolean)
        .join(', ');
      lines.push(
        `  ${padR(loc.label, 14)} ${padL(String(loc.nl), 2)} / ${padL(String(loc.lt), 2)} / ${padL(String(loc.imp), 2)}  |  ${loc.soak}/${loc.bt}${extra ? `  [${extra}]` : ''}`
      );
    }
    if (bleeders.length > 0) {
      lines.push('');
      lines.push('ACTIVE BLEEDING & TRAUMA');
      for (const b of bleeders) {
        lines.push(
          `  - ${b.location}: ${b.status.toUpperCase()} | LT ${b.damage} | Diff ${b.evFatalTarget} | Elapsed ${b.elapsedMin}m (Next @ ${b.nextTickMin}m) | -${b.hltLost} HLT${b.brokenBone ? ' [BROKEN BONE]' : ''}`
        );
      }
    }
    const legacyInj = (ch.injuries || []).filter((x) => x.trim());
    if (permInjuries.length > 0 || legacyInj.length > 0 || (ch.cumulativeLethalTaken || 0) > 0) {
      lines.push('');
      lines.push(
        `PERMANENT INJURIES${(ch.cumulativeLethalTaken || 0) > 0 ? ` (Cumulative Lethal Taken: ${ch.cumulativeLethalTaken})` : ''}`
      );
      for (const pi of permInjuries) {
        const status = pi.recovered ? 'RECOVERED' : pi.surgeryRecovered ? 'SURGERY RECOVERED' : `${pi.apLost} AP lost`;
        lines.push(
          `  - ${pi.description || 'Permanent Injury'} [${status}${pi.targetAttr ? `, ${pi.targetAttr}` : ''}]${pi.notes?.trim() ? ` — ${pi.notes.trim()}` : ''}`
        );
      }
      for (const inj of legacyInj) lines.push(`  - ${inj}`);
    }
    if (agingRolls.length > 0) {
      lines.push('');
      lines.push('AGING ROLLS');
      for (const ar of agingRolls) {
        const rollText = ar.roll === 0 && ar.note?.startsWith('Auto-Pass') ? 'Auto-Pass' : `Roll ${ar.roll}`;
        lines.push(
          `  - Age ${ar.blockYears === 5 ? `${ar.ageRolled - 4}–${ar.ageRolled}` : ar.ageRolled} (${ar.blockYears}yr block): HLT ${ar.hltUsed} vs Diff ${ar.diff}, ${rollText} → ${ar.passed ? 'PASSED' : `FAILED (-${ar.offsetWithFrailness ? 0 : ar.apSpLost} AP / -${ar.apSpLost} SP${ar.offsetWithFrailness ? ', AP offset w/ Frailness' : ''})`}${ar.note && !(ar.roll === 0 && ar.note.startsWith('Auto-Pass')) ? ` — ${ar.note}` : ''}`
        );
      }
    }

    lines.push('');
    lines.push('SKILLS');
    if (derived.skillsComputed.length === 0) {
      lines.push('  (None)');
    } else {
      for (const sk of derived.skillsComputed) {
        const attrDisplay = sk.activeAttrMod ? `${sk.attr} — ${sk.activeAttrMod.label}` : sk.attr;
        const lvlDisplay =
          sk.powerSkillBoost !== 0
            ? `${sk.effectiveLevel} (base ${sk.level}, ${signed(sk.powerSkillBoost)} Pwr)`
            : String(sk.effectiveLevel);
        const flags = [
          sk.costShift !== 0 ? `Diff ${signed(sk.costShift)}` : '',
          sk.isFree ? 'Free' : '',
          sk.familiarity ? 'Fam' : '',
          costModTag(sk.costMultMode),
          sk.checkDiffPenalty ? '+4 Check Diff' : '',
        ]
          .filter(Boolean)
          .join(', ');
        lines.push(
          `  - ${sk.name || 'Unnamed'} (${attrDisplay}) Lv ${lvlDisplay} [${sk.cost} SP${flags ? `; ${flags}` : ''}]`
        );
        for (const sec of sk.secondaryComputed) {
          const sFlags = [
            sec.costShift !== 0 ? `Diff ${signed(sec.costShift)}` : '',
            costModTag(sec.costMultMode),
            sec.checkDiffPenalty ? '+4 Check Diff' : '',
          ]
            .filter(Boolean)
            .join(', ');
          lines.push(
            `      > ${sec.name || 'Secondary'} Lv ${sec.totalLevel} (+${sec.level}) [${sec.cost} SP${sFlags ? `; ${sFlags}` : ''}]`
          );
          for (const ter of sec.tertiaryComputed) {
            const tFlags = [
              ter.costShift !== 0 ? `Diff ${signed(ter.costShift)}` : '',
              costModTag(ter.costMultMode),
              ter.checkDiffPenalty ? '+4 Check Diff' : '',
            ]
              .filter(Boolean)
              .join(', ');
            lines.push(
              `          >> ${ter.name || 'Tertiary'} Lv ${ter.totalLevel} (+${ter.level}) [${ter.cost} SP${tFlags ? `; ${tFlags}` : ''}]`
            );
          }
        }
      }
    }

    if (ch.advDisads.length > 0) {
      lines.push('');
      lines.push('ADVANTAGES & DISADVANTAGES');
      for (const a of ch.advDisads) {
        const costBits = [a.ap !== 0 ? `${signed(a.ap)} AP` : '', a.sp !== 0 ? `${signed(a.sp)} SP` : '']
          .filter(Boolean)
          .join(' / ');
        const mods = formatStatModList(a.modifiers);
        lines.push(
          `  - ${a.name || 'Trait'} (${costBits || '0 pts'})${mods ? ` [${mods}]` : ''}${a.note?.trim() ? ` — ${a.note.trim()}` : ''}`
        );
      }
    }

    if (resolvedPowers.length > 0) {
      lines.push('');
      lines.push(`PARANORMAL POWERS (${derived.powerApSum} AP / ${derived.powerSpSum} SP)`);
      for (const p of resolvedPowers) {
        const attrLbl = formatPowerAttrLabel(p.attrSource);
        const costBits = [p.apCost > 0 ? `${p.apCost} AP` : '', `${p.spCost} SP`].filter(Boolean).join(' / ');
        const vis = p.visibleLabel ? ` | ${p.visibleLabel}` : '';
        lines.push(`  - ${p.name} (${p.category} | ${attrLbl} Lv ${p.powerLevel}${vis} | ${costBits})`);
        lines.push(`      Effect: ${p.baseEffect} | Range: ${p.rangeLabel} | Area: ${p.areaLabel} | Dur: ${p.durationLabel} | Act: ${p.activationLabel}`);
        if (p.categoryBreakdown) lines.push(`      Categories: ${p.categoryBreakdown}`);
        const boundCast = resolveSkillKeyLabel(derived, p.castingSkillKey);
        const boundCombat = resolveSkillKeyLabel(derived, p.combatSkillKey) || p.combatSkillName || '';
        const rollBits = [
          boundCast ? `Skill Roll: ${boundCast}` : '',
          boundCombat ? `Combat Roll: ${boundCombat}` : '',
          p.religiousMagicDiff !== undefined ? `Rel. Magic Diff ${p.religiousMagicDiff}` : '',
          p.focusCostCr ? `Focus ${p.focusCostCr.toLocaleString()} Cr` : '',
        ].filter(Boolean);
        if (rollBits.length > 0) lines.push(`      ${rollBits.join(' | ')}`);
        const pMods = formatStatModList(p.statModifiers);
        if (pMods) lines.push(`      Stat Mods${p.modsActive === false ? ' [INACTIVE]' : ''}: ${pMods}`);
        if (p.conditionalStates && p.conditionalStates.length > 1) {
          for (const st of p.conditionalStates) {
            lines.push(`      * ${st.label}: ${st.effectSummary} [${st.rollHint || st.rangeLabel}]`);
          }
        }
        if (p.limitationsText && p.limitationsText !== 'None') lines.push(`      Modifiers: ${p.limitationsText}`);
        if (p.notes?.trim()) lines.push(`      Notes: ${p.notes.trim()}`);
      }
    }

    lines.push('');
    lines.push('EQUIPMENT');
    if (allEquip.length === 0) {
      lines.push('  (None)');
    } else {
      for (const it of equipped) {
        const rd = resolveItemReadiness(it) === 'drawn' ? 'DRAWN' : 'CARRIED';
        const stats = buildWeaponLine(it, derived, allEquip, true);
        lines.push(
          `  [${rd}] ${it.name} (${EQUIP_SLOT_LABELS[it.slot]}, ${it.massKg}kg, Sz ${it.size})${stats ? ` — ${stats}` : ''}${it.notes?.trim() ? ` | Note: ${it.notes.trim()}` : ''}`
        );
      }
      for (const it of stowed) {
        const stats = buildWeaponLine(it, derived, allEquip, true);
        lines.push(
          `  [STOW] ${it.name} (${it.massKg}kg, Sz ${it.size})${stats ? ` — ${stats}` : ''}${it.notes?.trim() ? ` | Note: ${it.notes.trim()}` : ''}`
        );
      }
    }

    if (companions.length > 0) {
      lines.push('');
      lines.push('COMPANIONS & MOUNTS');
      for (const c of companions) {
        lines.push(
          `  - ${c.name} (${c.species}): STR ${c.str} AGL ${c.agl} AWR ${c.awr} WIL ${c.wil} HLT ${c.hlt} | AV ${c.av} | Move ${c.movement} | Load ${c.carriedKg}/${c.str * c.str}kg`
        );
      }
    }

    lines.push('');
    lines.push('WEALTH, UPKEEP & LOANS');
    lines.push(
      `  Bank: ${derived.inTheBankCr.toLocaleString()} Cr | Monthly Income: ${derived.monthlyIncomeCr.toLocaleString()} Cr | Material Goods: ${derived.materialGoodsCr.toLocaleString()} Cr`
    );
    const multBits = [
      (ch.moneyMultiplier || 1) !== 1 ? `Social Mult ×${ch.moneyMultiplier}` : '',
      (ch.bankMultiplier || 1) !== 1 ? `Bank Mult ×${ch.bankMultiplier}` : '',
      ch.useWealthSeniority ? 'Seniority Rule ON' : '',
    ].filter(Boolean);
    if (multBits.length > 0) lines.push(`  Modifiers: ${multBits.join(' | ')}`);
    if (derived.totalMonthlyUpkeepCr > 0) {
      lines.push(`  Monthly Upkeep & Loan Payments: -${derived.totalMonthlyUpkeepCr.toLocaleString()} Cr/mo`);
    }
    if (hasLoans) {
      lines.push(
        `  Loans (CORPS pp. 28-29): Remaining ${derived.totalLoanRemainingCr.toLocaleString()} Cr | Monthly -${derived.totalLoanMonthlyCr.toLocaleString()} Cr/mo | Goods Loan Cap ${derived.chargedToLoanCr.toLocaleString()}/${derived.maxLoanedGoodsCr.toLocaleString()} Cr${derived.loanOverCap ? ' [OVER 10x CAP]' : ''}${derived.totalMissedLoanPayments > 0 ? ` | Missed: ${derived.totalMissedLoanPayments}` : ''}${derived.loanSpBonus > 0 ? ` | Debt SP +${derived.loanSpBonus}` : ''}`
      );
      for (const ln of loans) {
        const rem = Math.max(0, Math.round((ln.principalCr || 0) - (ln.paidPrincipalCr || 0)));
        const typeLbl = ln.loanType === 'cash' ? 'Cash' : ln.loanType === 'starting_debt' ? 'Starting Debt' : 'Goods';
        lines.push(
          `    - ${ln.name || 'Loan'} (${typeLbl}${ln.lender ? `, ${ln.lender}` : ''}): ${rem.toLocaleString()}/${(ln.principalCr || 0).toLocaleString()} Cr rem | ${(ln.monthlyPaymentCr || 0).toLocaleString()} Cr/mo${ln.missedPayments ? ` | Missed ${ln.missedPayments}` : ''}${ln.note ? ` — ${ln.note}` : ''}`
        );
      }
    }

    if (journal.length > 0) {
      lines.push('');
      lines.push('CAMPAIGN JOURNAL');
      for (const j of journal) {
        const deltas = [
          j.apDelta ? `${signed(j.apDelta)} AP` : '',
          j.spDelta ? `${signed(j.spDelta)} SP` : '',
          j.aspDelta ? `${signed(j.aspDelta)} ASP` : '',
          j.bankDelta ? `${signed(j.bankDelta)} Bank` : '',
          j.incomeDelta ? `${signed(j.incomeDelta)} Inc` : '',
          j.goodsDelta ? `${signed(j.goodsDelta)} Goods` : '',
        ].filter(Boolean);
        lines.push(
          `  - [${j.date || '—'}] ${j.title || 'Session'}${deltas.length ? ` (${deltas.join(', ')})` : ''}${j.notes?.trim() ? `: ${j.notes.trim()}` : ''}`
        );
      }
    }

    if (ch.notes.trim()) {
      lines.push('');
      lines.push('NOTES & HISTORY');
      lines.push(ch.notes.trim());
    }
    return lines.join('\n');
  }

  // ── MODE 1: FULL PRETTY DISCORD DOSSIER (Default) ──
  const sections: string[] = [];

  // Header & Identity
  const headerLines = [
    `## ${name} — ${occ}${tlLabel ? ` *(${tlLabel})*` : ''}`,
    `> **Age:** ${ageStr} · **Height:** ${derived.effectiveHeightCm} cm (${signed(derived.heightPctVsAvg)}%) · **Weight:** ${derived.effectiveWeightKg} kg${weightTag} (${signed(derived.weightPctVsAvg)}%)${sizeStr}`,
    `> **AP:** ${derived.remainingAp}/${derived.totalApBudget} · **SP:** ${derived.remainingSp}/${derived.totalSpBudget} · **ASP:** ${derived.aspTotal} · **Fear Rating:** FR ${derived.ownFearRating}${ch.background.trim() ? ` · **Background:** ${ch.background.trim()}` : ''}`,
  ];
  if (derived.overweightEncumbranceKg > 0) {
    headerLines.push(`> **Overweight Encumbrance:** +${derived.overweightEncumbranceKg} kg counted toward load`);
  }
  if (ch.disableAutoDamageEffects) {
    headerLines.push('> **Damage Rules:** *Automatic Damage Penalties Disabled*');
  }
  sections.push(headerLines.join('\n'));

  // Attributes & Combat Profile (narrow <=44 char monospace)
  const apt = derived.attrApt;
  const cost = derived.attrCost;
  const fmtAttrLvl = (k: (typeof CHAR_ATTR_KEYS)[number]) =>
    padL(`${effAttrs[k]}${effAttrs[k] !== ch.attrs[k] ? '*' : ''}`, 3);
  const attrTable = [
    '### Attributes & Combat Profile',
    '```',
    'ATTR LVL APT  PTS   ATTR LVL APT  PTS',
    `STR  ${fmtAttrLvl('STR')}  ${padL(String(apt.STR), 2)}  ${padL(String(cost.STR), 3)}   WIL  ${fmtAttrLvl('WIL')}  ${padL(String(apt.WIL), 2)}  ${padL(String(cost.WIL), 3)}`,
    `AGL  ${fmtAttrLvl('AGL')}  ${padL(String(apt.AGL), 2)}  ${padL(String(cost.AGL), 3)}   HLT  ${fmtAttrLvl('HLT')}  ${padL(String(apt.HLT), 2)}  ${padL(String(cost.HLT), 3)}`,
    `AWR  ${fmtAttrLvl('AWR')}  ${padL(String(apt.AWR), 2)}  ${padL(String(cost.AWR), 3)}   POW  ${fmtAttrLvl('POW')}  ${padL(String(apt.POW), 2)}  ${padL(String(cost.POW), 3)}`,
    '-----------------------------------------',
    `Base Def  : ${padR(String(derived.baseDefense), 9)} ${padR(punchName.slice(0, 9), 9)} : ${punchVal}`,
    `+Dodge    : ${padR(String(derived.plusDodge), 9)} ${padR(kickName.slice(0, 9), 9)} : ${kickVal}`,
    `+Block    : ${padR(derived.plusBlock, 9)} Exertion  : ${derived.exertionRemaining}/${derived.exertionMax}`,
    `+Both(-2) : ${padR(derived.plusBoth, 9)} Curr HLT  : ${derived.currentHlt}/${effAttrs.HLT}`,
    `Move Run  : ${padR(`${limits.maxRunMs} m/s`, 9)} Walk/Jog  : ${limits.walkMs}/${limits.jogMs}`,
    `Load      : ${padR(`${derived.carriedMassKg}kg`, 9)} Fear (FR) : ${derived.ownFearRating}`,
    '```',
  ];
  attrTable.push(
    `> **Movement:** ${limits.maxRunMs} m/s (${limits.maxRunKph} km/h)${injuryMoveNote} · **Jump:** Stand ${limits.standingHorizJumpM}m H / ${limits.standingVertJumpM}m V · Run ${limits.runningHorizJumpM}m H / ${limits.runningVertJumpM}m V · **Carry:** ${limits.fullLoadKg}kg Full / ${limits.maxCapKg}kg Max (${derived.encumbrancePenalty} ${derived.encumbranceLabel})${exertionHltNote ? ` · **Exertion:** HLT ${derived.exertionBaseHlt}` : ''}`
  );
  if (ch.punchFormula || ch.kickFormula || derived.shieldBlockBonus > 0) {
    const cBits = [
      ch.punchFormula ? `**${punchName}:** \`${derived.punchFormulaText}\`` : '',
      ch.kickFormula ? `**${kickName}:** \`${derived.kickFormulaText}\`` : '',
      derived.shieldBlockBonus > 0 ? `**Shield Block:** +${derived.shieldBlockBonus}` : '',
    ].filter(Boolean);
    if (cBits.length > 0) attrTable.push(`> ${cBits.join(' · ')}`);
  }
  if (survivalLine || derived.exertionPenalty > 0) {
    const sBits = [
      survivalLine,
      derived.exertionPenalty > 0 ? `Exertion Pen −${derived.exertionPenalty}` : '',
    ].filter(Boolean);
    attrTable.push(`> **Survival & Fatigue:** ${sBits.join(' · ')}`);
  }
  if (modifiedAttrsList.length > 0) {
    attrTable.push(`> **Active Stat Boosts (*):** ${modifiedAttrsList.join(' · ')}`);
  }
  if (namedAspectsList.length > 0) {
    attrTable.push(`> **Attribute Aspects:** ${namedAspectsList.join(' · ')}`);
  }
  if (nonNormalAttrMods.length > 0) {
    attrTable.push(`> **Attribute Cost Mods:** ${nonNormalAttrMods.join(' · ')}`);
  }
  if (customStatsList.length > 0) {
    attrTable.push(`> **Custom Stats:** ${customStatsList.join(' · ')}`);
  }
  sections.push(attrTable.join('\n'));

  // Hit Locations & Armor
  const locSection = [
    '### Hit Locations & Armor',
    '```',
    'Location      NL  LT  Imp  Pen  Soak/BT',
    ...derived.hitLocRows.map(
      (loc) =>
        `${padR(loc.label, 13)} ${padL(String(loc.nl), 2)}  ${padL(String(loc.lt), 2)}  ${padL(String(loc.imp), 3)}  ${padL(loc.totalSkillPenalty > 0 ? `-${loc.totalSkillPenalty}` : '0', 3)}  ${padL(String(loc.soak), 4)}/${padL(String(loc.bt), 2)}`
    ),
    '```',
  ];
  const locNotes = derived.hitLocRows
    .map((loc) => {
      const f = [
        loc.turnShock > 0 ? `Shock ${loc.turnShock}` : '',
        loc.brokenBone ? 'BROKEN' : '',
        loc.ampFatal ? 'AMP/FATAL' : '',
      ].filter(Boolean);
      return f.length > 0 ? `${loc.label}: ${f.join(', ')}` : '';
    })
    .filter(Boolean);
  if (coverageLine) {
    locSection.push(`> **Worn Coverage:** ${coverageLine}`);
  }
  if (locNotes.length > 0) {
    locSection.push(`> **Trauma Flags:** ${locNotes.join(' · ')}`);
  }
  sections.push(locSection.join('\n'));

  // Active Bleeding & Permanent Injuries
  const injuriesClean = (ch.injuries || []).filter((x) => x.trim());
  if (bleeders.length > 0 || permInjuries.length > 0 || injuriesClean.length > 0 || (ch.cumulativeLethalTaken || 0) > 0) {
    const medLines = ['### Trauma, Bleeding & Permanent Injuries'];
    if (bleeders.length > 0) {
      medLines.push(
        `> **Bleed HLT Lost:** −${derived.bleedHltLost} HLT · **Active Bleeders:** ${derived.activeBleedersCount}${derived.bleedUnconsciousMin !== null ? ` · **Unconscious:** ${derived.bleedUnconsciousMin}m` : ''}${derived.bleedDeathMin !== null ? ` · **Death:** ${derived.bleedDeathMin}m` : ''}`
      );
      for (const b of bleeders) {
        medLines.push(
          `• **${b.location}** [${b.status.toUpperCase()}] — LT ${b.damage}, Ev.Fatal/Diff ${b.evFatalTarget}, Elapsed ${b.elapsedMin}m (Next @ ${b.nextTickMin}m), −${b.hltLost} HLT${b.brokenBone ? ' · **Broken Bone**' : ''}`
        );
      }
    }
    if ((ch.cumulativeLethalTaken || 0) > 0) {
      medLines.push(`> **Cumulative Lethal Taken:** ${ch.cumulativeLethalTaken} (CORPS p. 52 threshold: every +10 = −1 AP / Phys Lim)`);
    }
    for (const pi of permInjuries) {
      const status = pi.recovered ? 'Recovered' : pi.surgeryRecovered ? 'Surgery Recovered' : `−${pi.apLost} AP`;
      medLines.push(
        `• **Permanent Injury:** ${pi.description || 'Injury'} *(${status}${pi.targetAttr ? `, ${pi.targetAttr}` : ''})*${pi.notes?.trim() ? ` — ${pi.notes.trim()}` : ''}`
      );
    }
    if (injuriesClean.length > 0) {
      for (const inj of injuriesClean) {
        medLines.push(`• *Permanent Injury:* ${inj}`);
      }
    }
    sections.push(medLines.join('\n'));
  }

  // Aging Rolls
  if (agingRolls.length > 0) {
    const arLines = ['### Aging Rolls'];
    for (const ar of agingRolls) {
      const rollText = ar.roll === 0 && ar.note?.startsWith('Auto-Pass') ? 'Auto-Pass' : `Roll ${ar.roll}`;
      arLines.push(
        `• **Age ${ar.blockYears === 5 ? `${ar.ageRolled - 4}–${ar.ageRolled}` : ar.ageRolled}** (${ar.blockYears}yr) — HLT ${ar.hltUsed} vs Diff ${ar.diff}, ${rollText}: **${ar.passed ? 'Passed' : `Failed (−${ar.offsetWithFrailness ? 0 : ar.apSpLost} AP / −${ar.apSpLost} SP${ar.offsetWithFrailness ? ', AP Frailness offset' : ''})`}**${ar.note && !(ar.roll === 0 && ar.note.startsWith('Auto-Pass')) ? ` · *${ar.note}*` : ''}`
      );
    }
    sections.push(arLines.join('\n'));
  }

  // Skills
  if (derived.skillsComputed.length > 0) {
    const skLines = [
      `### Skills (${derived.skillCostSum} SP${derived.skillMiscSum ? ` + ${derived.skillMiscSum} Misc` : ''})`,
    ];
    for (const sk of derived.skillsComputed) {
      const attrDisplay = sk.activeAttrMod ? `${sk.attr} — ${sk.activeAttrMod.label}` : sk.attr;
      const tags: string[] = [];
      if (sk.costShift !== 0) tags.push(`Diff ${signed(sk.costShift)}`);
      if (sk.isFree) tags.push('Free');
      if (sk.familiarity) tags.push('Fam');
      const skModTag = costModTag(sk.costMultMode);
      if (skModTag) tags.push(skModTag);
      if (sk.checkDiffPenalty) tags.push('+4 Check Diff');
      if (sk.powerSkillBoost !== 0) tags.push(`Base ${sk.level}, ${signed(sk.powerSkillBoost)} Pwr`);
      skLines.push(
        `• **${sk.name || 'Unnamed'}** (${attrDisplay}) **Lv ${sk.effectiveLevel}** · \`${sk.cost} SP\`${tags.length ? ` *(${tags.join(', ')})*` : ''}`
      );
      for (const sec of sk.secondaryComputed) {
        const sTags: string[] = [];
        if (sec.costShift !== 0) sTags.push(`Diff ${signed(sec.costShift)}`);
        const sModTag = costModTag(sec.costMultMode);
        if (sModTag) sTags.push(sModTag);
        if (sec.checkDiffPenalty) sTags.push('+4 Check Diff');
        skLines.push(
          `  ↳ ${sec.name || 'Secondary'} **Lv ${sec.totalLevel}** (+${sec.level}) \`${sec.cost} SP\`${sTags.length ? ` *(${sTags.join(', ')})*` : ''}`
        );
        for (const ter of sec.tertiaryComputed) {
          const tTags: string[] = [];
          if (ter.costShift !== 0) tTags.push(`Diff ${signed(ter.costShift)}`);
          const tModTag = costModTag(ter.costMultMode);
          if (tModTag) tTags.push(tModTag);
          if (ter.checkDiffPenalty) tTags.push('+4 Check Diff');
          skLines.push(
            `    ↳↳ ${ter.name || 'Tertiary'} **Lv ${ter.totalLevel}** (+${ter.level}) \`${ter.cost} SP\`${tTags.length ? ` *(${tTags.join(', ')})*` : ''}`
          );
        }
      }
    }
    sections.push(skLines.join('\n'));
  }

  // Advantages & Disadvantages
  if (ch.advDisads.length > 0) {
    const trLines = [
      `### Advantages & Disadvantages (Net ${signed(derived.advApSum)} AP / ${signed(derived.advSpSum)} SP)`,
    ];
    for (const t of ch.advDisads) {
      const pts = [t.ap !== 0 ? `${signed(t.ap)} AP` : '', t.sp !== 0 ? `${signed(t.sp)} SP` : '']
        .filter(Boolean)
        .join(', ');
      const mods = formatStatModList(t.modifiers);
      trLines.push(
        `• **${t.name || 'Trait'}** (${pts || '0 pts'})${mods ? ` · \`${mods}\`` : ''}${t.note?.trim() ? ` — *${t.note.trim()}*` : ''}`
      );
    }
    sections.push(trLines.join('\n'));
  }

  // Paranormal Powers
  if (resolvedPowers.length > 0) {
    const pLines = [
      `### Paranormal Powers (${derived.powerApSum} AP / ${derived.powerSpSum} SP)`,
    ];
    for (const p of resolvedPowers) {
      const attrLbl = formatPowerAttrLabel(p.attrSource);
      const pts = [p.apCost > 0 ? `${p.apCost} AP` : '', `${p.spCost} SP`].filter(Boolean).join(' / ');
      const vis = p.visibleLabel ? ` · **${p.visibleLabel}**` : '';
      pLines.push(
        `• **${p.name}** *(${p.category})* — **${attrLbl} Lv ${p.powerLevel}**${vis} · \`${pts}\``
      );
      pLines.push(
        `  ↳ **Effect:** ${p.baseEffect} · **Range:** ${p.rangeLabel} · **Area:** ${p.areaLabel} · **Duration:** ${p.durationLabel} · **Act:** ${p.activationLabel}`
      );
      if (p.categoryBreakdown) {
        pLines.push(`  ↳ **Categories:** \`${p.categoryBreakdown}\``);
      }
      const boundCast = resolveSkillKeyLabel(derived, p.castingSkillKey);
      const boundCombat = resolveSkillKeyLabel(derived, p.combatSkillKey) || p.combatSkillName || '';
      const extraBits = [
        boundCast ? `**Skill Roll:** ${boundCast}` : '',
        boundCombat ? `**Combat Roll:** ${boundCombat}` : '',
        p.religiousMagicDiff !== undefined ? `**Rel. Magic Diff:** ${p.religiousMagicDiff}` : '',
        p.focusCostCr ? `**Focus:** ${p.focusCostCr.toLocaleString()} Cr` : '',
      ].filter(Boolean);
      if (extraBits.length > 0) {
        pLines.push(`  ↳ ${extraBits.join(' · ')}`);
      }
      const pMods = formatStatModList(p.statModifiers);
      if (pMods) {
        pLines.push(`  ↳ **Stat Mods${p.modsActive === false ? ' (OFF)' : ''}:** \`${pMods}\``);
      }
      if (p.conditionalStates && p.conditionalStates.length > 1) {
        for (const st of p.conditionalStates) {
          pLines.push(`  ↳ *${st.label}:* ${st.effectSummary} (${st.rollHint || st.rangeLabel})`);
        }
      }
      if (p.limitationsText && p.limitationsText !== 'None') {
        pLines.push(`  ↳ *Modifiers:* ${p.limitationsText}`);
      }
      if (p.notes?.trim()) {
        pLines.push(`  ↳ *Notes:* ${p.notes.trim()}`);
      }
    }
    sections.push(pLines.join('\n'));
  }

  // Equipment
  if (allEquip.length > 0) {
    const eqLines = [
      `### Equipment & Loadout (${derived.carriedMassKg} kg Carried · ${derived.ownedMassKg} kg Owned)`,
    ];
    if (equipped.length > 0) {
      eqLines.push('**Equipped / Carried**');
      for (const it of equipped) {
        const rd = resolveItemReadiness(it) === 'drawn' ? '`[DRAWN]` ' : '';
        const stats = buildWeaponLine(it, derived, allEquip, true);
        eqLines.push(
          `• ${rd}**${it.name}** (${it.massKg}kg, Sz ${it.size})${stats ? ` — \`${stats}\`` : ''}${it.notes?.trim() ? ` · *${it.notes.trim()}*` : ''}`
        );
      }
    }
    if (stowed.length > 0) {
      eqLines.push('**Stowed / Owned Locker**');
      for (const it of stowed) {
        const stats = buildWeaponLine(it, derived, allEquip, true);
        eqLines.push(
          `• ${it.name} (${it.massKg}kg, Sz ${it.size})${stats ? ` — ${stats}` : ''}${it.notes?.trim() ? ` · *${it.notes.trim()}*` : ''}`
        );
      }
    }
    sections.push(eqLines.join('\n'));
  }

  // Companions & Mounts
  if (companions.length > 0) {
    const cLines = ['### Companions & Mounts'];
    for (const c of companions) {
      cLines.push(
        `• **${c.name}** (${c.species}) — STR ${c.str} · AGL ${c.agl} · AWR ${c.awr} · WIL ${c.wil} · HLT ${c.hlt} · AV ${c.av} · Move ${c.movement} · Load ${c.carriedKg}/${c.str * c.str}kg${c.nlDamage || c.ltDamage ? ` · Dmg NL ${c.nlDamage}/LT ${c.ltDamage}` : ''}`
      );
    }
    sections.push(cLines.join('\n'));
  }

  // Wealth & Loans
  const wLines = [
    '### Wealth, Finances & Loans',
    `> **Bank:** ${derived.inTheBankCr.toLocaleString()} Cr · **Monthly Income:** ${derived.monthlyIncomeCr.toLocaleString()} Cr · **Material Goods:** ${derived.materialGoodsCr.toLocaleString()} Cr${derived.totalMonthlyUpkeepCr > 0 ? ` · **Upkeep/Payments:** −${derived.totalMonthlyUpkeepCr.toLocaleString()} Cr/mo` : ''}`,
  ];
  const wModBits = [
    (ch.moneyMultiplier || 1) !== 1 ? `**Social Mult:** ×${ch.moneyMultiplier}` : '',
    (ch.bankMultiplier || 1) !== 1 ? `**Bank Mult:** ×${ch.bankMultiplier}` : '',
    ch.useWealthSeniority ? '**Seniority Rule:** Active' : '',
    derived.cashLoansBankCr > 0 ? `**Cash Loans to Bank:** +${derived.cashLoansBankCr.toLocaleString()} Cr` : '',
    derived.loanSpBonus > 0 ? `**Debt SP Bonus:** +${derived.loanSpBonus} SP` : '',
  ].filter(Boolean);
  if (wModBits.length > 0) {
    wLines.push(`> ${wModBits.join(' · ')}`);
  }
  if (hasLoans) {
    wLines.push(
      `> **Loans (CORPS pp. 28–29):** Remaining **${derived.totalLoanRemainingCr.toLocaleString()} Cr** · Monthly **−${derived.totalLoanMonthlyCr.toLocaleString()} Cr/mo** · Goods Loan Cap **${derived.chargedToLoanCr.toLocaleString()} / ${derived.maxLoanedGoodsCr.toLocaleString()} Cr**${derived.loanOverCap ? ' ⚠️ **OVER 10× CAP**' : ''}${derived.totalMissedLoanPayments > 0 ? ` · **Missed Payments:** ${derived.totalMissedLoanPayments}` : ''}`
    );
    for (const ln of loans) {
      const rem = Math.max(0, Math.round((ln.principalCr || 0) - (ln.paidPrincipalCr || 0)));
      const typeLbl = ln.loanType === 'cash' ? 'Cash Loan' : ln.loanType === 'starting_debt' ? 'Starting Debt' : 'Goods Loan';
      wLines.push(
        `• **${ln.name || 'Loan'}** *(${typeLbl}${ln.lender ? ` · ${ln.lender}` : ''})* — \`${rem.toLocaleString()} / ${(ln.principalCr || 0).toLocaleString()} Cr\` rem · \`${(ln.monthlyPaymentCr || 0).toLocaleString()} Cr/mo\`${ln.missedPayments ? ` · **${ln.missedPayments} missed**` : ''}${ln.note ? ` · *${ln.note}*` : ''}`
      );
    }
  }
  sections.push(wLines.join('\n'));

  // Campaign Journal
  if (journal.length > 0) {
    const jLines = [`### Campaign Journal (${journal.length})`];
    for (const j of journal) {
      const deltas = [
        j.apDelta ? `${signed(j.apDelta)} AP` : '',
        j.spDelta ? `${signed(j.spDelta)} SP` : '',
        j.aspDelta ? `${signed(j.aspDelta)} ASP` : '',
        j.bankDelta ? `${signed(j.bankDelta)} Bank` : '',
        j.incomeDelta ? `${signed(j.incomeDelta)} Inc` : '',
        j.goodsDelta ? `${signed(j.goodsDelta)} Goods` : '',
      ].filter(Boolean);
      jLines.push(
        `• **${j.title || 'Entry'}** *(${j.date || '—'})*${deltas.length ? ` · \`${deltas.join(', ')}\`` : ''}${j.notes?.trim() ? ` — ${j.notes.trim()}` : ''}`
      );
    }
    sections.push(jLines.join('\n'));
  }

  // Notes
  if (ch.notes.trim()) {
    sections.push(`### Character Notes\n${ch.notes.trim()}`);
  }

  return sections.join('\n\n');
}

/**
 * Splits a Discord message into parts <= maxLen characters (default 1,950).
 * Splits cleanly on section headers / blank lines and NEVER leaves an unclosed ``` code block.
 */
export function splitDiscordMessages(text: string, maxLen = 1950): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [''];
  if (trimmed.length <= maxLen) return [trimmed];

  const blocks = trimmed.split('\n\n');
  const parts: string[] = [];
  let current = '';

  const flush = () => {
    if (current.trim()) {
      parts.push(current.trim());
    }
    current = '';
  };

  for (const block of blocks) {
    // If block fits in current chunk
    const candidate = current ? `${current}\n\n${block}` : block;
    if (candidate.length <= maxLen) {
      current = candidate;
      continue;
    }

    // Flush existing chunk first if non-empty
    if (current) flush();

    // If the single block fits in a fresh chunk
    if (block.length <= maxLen) {
      current = block;
      continue;
    }

    // Single block itself exceeds maxLen: split line-by-line while preserving ``` code fences
    const rawLines = block.split('\n');
    const safeLineMax = Math.max(80, maxLen - 20);
    const lines: string[] = [];
    for (const rl of rawLines) {
      if (rl.length <= safeLineMax || rl.trimStart().startsWith('```')) {
        lines.push(rl);
        continue;
      }
      let rem = rl;
      while (rem.length > safeLineMax) {
        let cut = rem.lastIndexOf(' ', safeLineMax);
        if (cut < Math.floor(safeLineMax * 0.4)) cut = safeLineMax;
        lines.push(rem.slice(0, cut).trimEnd());
        rem = rem.slice(cut).trimStart();
      }
      if (rem) lines.push(rem);
    }

    let inFence = false;
    let fenceHeader = '```';
    let chunk = '';

    for (const line of lines) {
      const isFenceLine = line.trimStart().startsWith('```');
      const closingOverhead = inFence ? 4 : 0; // "\n```"

      if (chunk.length > 0 && chunk.length + 1 + line.length + closingOverhead > maxLen) {
        if (inFence) {
          parts.push((chunk + '\n```').trim());
          chunk = `${fenceHeader}\n${line}`;
        } else {
          parts.push(chunk.trim());
          chunk = line;
        }
      } else {
        chunk = chunk ? `${chunk}\n${line}` : line;
      }

      if (isFenceLine) {
        if (!inFence) {
          inFence = true;
          fenceHeader = line.trim();
        } else {
          inFence = false;
        }
      }
    }

    if (chunk.trim()) {
      if (inFence) {
        chunk += '\n```';
      }
      current = chunk.trim();
    }
  }

  flush();
  return parts.length > 0 ? parts : [''];
}

// ── FULL PARTY EXPORT FORMATTER (DISCORD / LEDGER / DEBUG JSON) ──────────────

export type PartyExportMode = 'overview' | 'ledger' | 'full_characters' | 'debug_json';

export const PARTY_EXPORT_OPTS: { id: PartyExportMode; label: string; desc: string }[] = [
  { id: 'overview', label: 'Party Overview (Discord)', desc: 'Roster vitals, attributes, top skills & combined wealth' },
  { id: 'ledger', label: 'Wealth, Stash & Gear Ledger', desc: 'Combined credits, party stash & every member’s equipment' },
  { id: 'full_characters', label: 'Full Party Characters (All Sheets)', desc: 'Complete Discord dossiers for every operative in the party' },
  { id: 'debug_json', label: 'Debug JSON Snapshot', desc: 'Structured JSON of party, members & stash (no base64 photos)' },
];

export interface PartyExportMemberInput {
  id: string;
  ownerName: string;
  ch: CorpsCharacter;
}

export interface PartyExportStashInput {
  name: string;
  qty: number;
  unitCostCr: number;
  unitMassKg: number;
  category: string;
  addedByName: string;
  notes: string;
}

export function formatPartyExport(opts: {
  partyName: string;
  partyCode: string;
  partyCreditsCr: number;
  members: PartyExportMemberInput[];
  stash: PartyExportStashInput[];
  mode: PartyExportMode;
}): string {
  const { partyName, partyCode, partyCreditsCr, members, stash, mode } = opts;

  let totalBank = 0;
  let totalGoods = 0;
  let totalIncome = 0;
  let totalMaxLoaned = 0;
  const computed = members.map((m) => {
    const derived = calcCharacter(m.ch);
    totalBank += derived.inTheBankCr;
    totalGoods += derived.materialGoodsCr;
    totalIncome += derived.monthlyIncomeCr;
    totalMaxLoaned += derived.maxLoanedGoodsCr;
    const locs = Object.values(m.ch.hitLocs || {});
    const nl = locs.reduce((s, l) => s + Math.max(0, Number(l?.nl) || 0), 0);
    const lt = locs.reduce((s, l) => s + Math.max(0, Number(l?.lt) || 0), 0);
    const maxImp = locs.reduce((mx, l) => Math.max(mx, Math.max(0, Number(l?.imp) || 0)), 0);
    const activeBleeders = (m.ch.bleedingWounds || []).filter((w) => w.status === 'bleeding').length;
    return { ...m, derived, nl, lt, maxImp, activeBleeders };
  });

  if (mode === 'debug_json') {
    const cleanPayload = {
      exportedAt: new Date().toISOString(),
      party: {
        name: partyName,
        code: partyCode,
        partyCreditsCr,
        combinedWealth: {
          memberBankCr: totalBank,
          partyPoolCr: partyCreditsCr,
          combinedBankAndPoolCr: totalBank + partyCreditsCr,
          materialGoodsCr: totalGoods,
          monthlyIncomeCr: totalIncome,
          maxLoanedGoodsCr: totalMaxLoaned,
          totalPurchasingPowerCr: totalBank + partyCreditsCr + totalGoods,
        },
      },
      members: computed.map((m) => ({
        id: m.id,
        ownerName: m.ownerName,
        character: {
          ...m.ch,
          photos: (m.ch.photos || []).map((p) => ({ id: p.id, caption: p.caption, hasImage: Boolean(p.imageData) })),
          equipment: (m.ch.equipment || []).map((e) => ({ ...e, imageData: e.imageData ? '[omitted]' : '' })),
        },
        summary: {
          effectiveAttrs: m.derived.effectiveAttrs,
          currentHlt: m.derived.currentHlt,
          baseHlt: m.derived.effectiveAttrs.HLT,
          exertionBaseHlt: m.derived.exertionBaseHlt,
          exertionMax: m.derived.exertionMax,
          exertionRemaining: m.derived.exertionRemaining,
          survivalExertion: m.derived.survivalExertion,
          sleepPenalty: m.derived.sleepPenalty,
          ownFearRating: m.derived.ownFearRating,
          punchDamageDisplay: m.derived.punchDamageDisplay,
          kickDamageDisplay: m.derived.kickDamageDisplay,
          maxRunMs: calcPhysicalLimits(m.ch, m.derived).maxRunMs,
          injuryMovePenalty: calcPhysicalLimits(m.ch, m.derived).injuryMovePenalty,
          powersCount: (m.ch.powers || []).length,
          nl: m.nl,
          lt: m.lt,
          maxImp: m.maxImp,
          activeBleeders: m.activeBleeders,
          carriedMassKg: m.derived.carriedMassKg,
          encumbrancePenalty: m.derived.encumbrancePenalty,
          bankCr: m.derived.inTheBankCr,
          goodsCr: m.derived.materialGoodsCr,
          monthlyIncomeCr: m.derived.monthlyIncomeCr,
          totalLoanRemainingCr: m.derived.totalLoanRemainingCr,
          totalLoanMonthlyCr: m.derived.totalLoanMonthlyCr,
        },
      })),
      stash,
    };
    return JSON.stringify(cleanPayload, null, 2);
  }

  if (mode === 'full_characters') {
    const header = [
      `# Party Dossiers — ${partyName} (\`${partyCode}\`)`,
      `> **Operatives:** ${computed.length} · **Party Pool:** ${partyCreditsCr.toLocaleString()} Cr · **Combined Bank + Pool:** ${(totalBank + partyCreditsCr).toLocaleString()} Cr · **Material Goods:** ${totalGoods.toLocaleString()} Cr · **Monthly Income:** ${totalIncome.toLocaleString()} Cr/mo`,
    ].join('\n');
    if (computed.length === 0) return `${header}\n\n*No characters linked to this Party yet.*`;
    const sheets = computed.map(
      (m) => `_Player: ${m.ownerName}_\n${formatCharacterDiscord(m.ch, m.derived, 'full_pretty')}`
    );
    return [header, ...sheets].join('\n\n────────────────────────\n\n');
  }

  if (mode === 'ledger') {
    const sections: string[] = [];
    sections.push(
      [
        `## ${partyName} (\`${partyCode}\`) — Wealth, Stash & Equipment Ledger`,
        `> **Party Pool:** ${partyCreditsCr.toLocaleString()} Cr · **Member Bank:** ${totalBank.toLocaleString()} Cr · **Combined Liquid:** ${(totalBank + partyCreditsCr).toLocaleString()} Cr`,
        `> **Material Goods:** ${totalGoods.toLocaleString()} Cr · **Combined Purchasing Power:** ${(totalBank + partyCreditsCr + totalGoods).toLocaleString()} Cr · **Monthly Income:** ${totalIncome.toLocaleString()} Cr/mo`,
      ].join('\n')
    );

    if (stash.length > 0) {
      const stLines = [`### Party Stash (${stash.length} entries)`];
      for (const st of stash) {
        stLines.push(
          `• **${st.name}** ×${st.qty} — ${st.unitMassKg} kg · ${st.unitCostCr.toLocaleString()} Cr ea (by ${st.addedByName})${st.notes ? ` · *${st.notes}*` : ''}`
        );
      }
      sections.push(stLines.join('\n'));
    } else {
      sections.push('### Party Stash\n*Empty*');
    }

    for (const m of computed) {
      const lines = [
        `### ${m.ch.name || 'Unnamed'} (${m.ownerName}) — Bank ${m.derived.inTheBankCr.toLocaleString()} Cr · Goods ${m.derived.materialGoodsCr.toLocaleString()} Cr · Load ${m.derived.carriedMassKg} kg`,
      ];
      if (!m.ch.equipment || m.ch.equipment.length === 0) {
        lines.push('*No equipment listed.*');
      } else {
        for (const it of m.ch.equipment) {
          const status = it.equipped && it.slot !== 'stowed' ? it.slot : 'stowed';
          const stats = buildWeaponLine(it, m.derived);
          lines.push(
            `• **${it.name}** [${status}] — ${it.massKg} kg · ${(it.costCr || 0).toLocaleString()} Cr${stats ? ` · ${stats}` : it.summaryText ? ` · ${it.summaryText}` : ''}`
          );
        }
      }
      sections.push(lines.join('\n'));
    }

    return sections.join('\n\n');
  }

  // Default: 'overview'
  const sections: string[] = [];
  sections.push(
    [
      `## Party Overview — ${partyName} (\`${partyCode}\`)`,
      `> **Operatives:** ${computed.length} · **Combined Bank + Pool:** ${(totalBank + partyCreditsCr).toLocaleString()} Cr (Pool ${partyCreditsCr.toLocaleString()} Cr) · **Goods:** ${totalGoods.toLocaleString()} Cr · **Income:** ${totalIncome.toLocaleString()} Cr/mo`,
    ].join('\n')
  );

  for (const m of computed) {
    const a = m.derived.effectiveAttrs;
    const mLimits = calcPhysicalLimits(m.ch, m.derived);
    const mPowers = (m.ch.powers || []).map(resolveCharPowerEntry);
    const topSkills = [...m.derived.skillsComputed]
      .sort((x, y) => y.effectiveLevel - x.effectiveLevel)
      .slice(0, 6)
      .map((s) => `${s.name} ${s.effectiveLevel}`)
      .join(', ');
    const lines = [
      `### ${m.ch.name || 'Unnamed'} — ${m.ch.occupation || 'Operative'} *(${m.ownerName})*`,
      `> **Attrs:** STR ${a.STR} · AGL ${a.AGL} · AWR ${a.AWR} · WIL ${a.WIL} · HLT ${a.HLT} · POW ${a.POW}`,
      `> **Vitals:** HLT ${m.derived.currentHlt}/${a.HLT} · Move ${mLimits.maxRunMs} m/s${mLimits.injuryMovePenalty > 0 ? ` (−${mLimits.injuryMovePenalty} Inj)` : ''} · Dmg NL ${m.nl}/LT ${m.lt} · Imp ${m.maxImp}${m.activeBleeders > 0 ? ` · **${m.activeBleeders} BLEEDING**` : ''} · Def ${m.derived.baseDefense}/Dodge ${m.derived.plusDodge} · Load ${m.derived.carriedMassKg} kg (${m.derived.encumbrancePenalty})`,
      `> **Finances:** Bank ${m.derived.inTheBankCr.toLocaleString()} Cr · Goods ${m.derived.materialGoodsCr.toLocaleString()} Cr · Income ${m.derived.monthlyIncomeCr.toLocaleString()} Cr/mo`,
    ];
    if (topSkills) {
      lines.push(`> **Top Skills:** ${topSkills}`);
    }
    if (mPowers.length > 0) {
      lines.push(
        `> **Powers (${mPowers.length}):** ${mPowers.map((p) => `${p.name} (${formatPowerAttrLabel(p.attrSource)} ${p.powerLevel})`).join(' · ')}`
      );
    }
    sections.push(lines.join('\n'));
  }

  if (stash.length > 0) {
    sections.push(
      `### Party Stash (${stash.length})\n` +
        stash.map((s) => `• **${s.name}** ×${s.qty} (${s.unitCostCr.toLocaleString()} Cr, ${s.unitMassKg} kg)`).join('\n')
    );
  }

  return sections.join('\n\n');
}

/** Export a SpaceTime / TimeLords character sheet in Markdown or Plain Text for Discord/sharing */
export function formatSpaceTimeCharacterExport(
  ch: SpaceTimeCharacter,
  format: 'markdown' | 'plain' = 'markdown'
): string {
  const d = calcSpaceTimeCharacter(ch);
  const phasesStr = Array.from({ length: 10 }, (_, i) => (d.activePhases.includes(i + 1) ? `${i + 1}` : '·')).join(' ');
  const isMd = format === 'markdown';

  const lines: string[] = [];
  if (isMd) {
    lines.push(`## ${ch.name || 'Unnamed Operative'} — *SpaceTime / TimeLords*`);
    lines.push(
      `> **Background:** ${ch.background || '—'} · **Sex/Origin:** ${ch.sex || 'male'}/${ch.origin || 'earth'} · **TL:** ${ch.techLevel ?? (ch.skillCostMode === 'timelords_2e' ? 10 : 12)} · **Age:** ${ch.age || '—'} · **Height:** ${d.heightCm} cm · **Weight:** ${d.weightKg} kg${ch.illiterate ? ' · **Illiterate**' : ''}`
    );
    lines.push(
      `> **Physical Speed:** ${d.physicalSpeedEff} (Unimpaired ${d.physicalSpeedUnimpaired}) · **Mental Speed:** ${d.mentalSpeed} · **BP (static):** ${d.bodyPoints} · **BR (static):** ${d.bruisePoints}${ch.staminaLoss > 0 ? ` · **Stamina Loss:** ${ch.staminaLoss}` : ''}`
    );
    lines.push(
      `> **HTH:** Punch ${d.punchDv}${d.punchClass} / Kick ${d.kickDv}${d.kickClass} (Eff STR ${d.effStrForHth}) · **Lift:** ${d.maxLiftKg} kg · **Free:** ${d.freeCarryKg} kg · **Run:** ${d.runningSpeedMs} m/s · **Init:** ${d.quickInitValue} (${d.quickInitLabel}) · **Phases:** \`${phasesStr}\` (Off-phase ${d.offPhaseMod})`
    );
    lines.push(
      `> **Points:** AP ${d.apSpentTotal}/${ch.startingAp} (${d.apAvailable} avail) · SP ${d.spSpentTotal}/${ch.startingSp} (${d.spAvailable} avail) · **Funds:** ${d.remainingCreditsCr.toLocaleString()} Cr (Credit ${d.walletBalances.credit_card.toLocaleString()} / Debit ${d.walletBalances.debit_card.toLocaleString()} / Last ${d.walletBalances.last.toLocaleString()})`
    );
  } else {
    lines.push(`SPACETIME / TIMELORDS CHARACTER SHEET — ${ch.name || 'Unnamed Operative'}`);
    lines.push(`Background: ${ch.background || '—'} | Sex/Origin: ${ch.sex || 'male'}/${ch.origin || 'earth'} | TL: ${ch.techLevel ?? (ch.skillCostMode === 'timelords_2e' ? 10 : 12)} | Age: ${ch.age || '—'} | Height: ${d.heightCm}cm | Weight: ${d.weightKg}kg${ch.illiterate ? ' | Illiterate' : ''}`);
    lines.push(`Physical Speed: ${d.physicalSpeedEff} | Mental Speed: ${d.mentalSpeed} | BP (static): ${d.bodyPoints} | BR (static): ${d.bruisePoints}${ch.staminaLoss > 0 ? ` | Stamina Loss: ${ch.staminaLoss}` : ''}`);
    lines.push(`HTH: ${d.punchDv}${d.punchClass} | Kick: ${d.kickDv}${d.kickClass} (Eff STR ${d.effStrForHth}) | Lift: ${d.maxLiftKg}kg | Free: ${d.freeCarryKg}kg | Run: ${d.runningSpeedMs}m/s | Init: ${d.quickInitValue} ${d.quickInitLabel}`);
    lines.push(`Actions (1-10): [${phasesStr}] Off-phase: ${d.offPhaseMod}`);
    lines.push(`AP: ${d.apSpentTotal}/${ch.startingAp} (${d.apAvailable} avail) | SP: ${d.spSpentTotal}/${ch.startingSp} (${d.spAvailable} avail) | Funds: ${d.remainingCreditsCr.toLocaleString()} Cr (Credit ${d.walletBalances.credit_card.toLocaleString()} / Debit ${d.walletBalances.debit_card.toLocaleString()} / Last ${d.walletBalances.last.toLocaleString()})`);
  }

  lines.push('');
  lines.push(isMd ? '### Primary Attributes' : 'PRIMARY ATTRIBUTES');
  lines.push(isMd ? '```' : '');
  lines.push(`${'Attribute'.padEnd(14)} ${'Base'.padStart(4)} ${'Adj'.padStart(4)} ${'Eff'.padStart(4)} ${'Apt'.padStart(4)} ${'Bank'.padStart(4)}`);
  for (const k of ST_ATTR_KEYS) {
    const a = ch.attrs[k];
    lines.push(
      `${ST_ATTR_LABELS[k].padEnd(14)} ${String(a.base).padStart(4)} ${String(a.adj).padStart(4)} ${String(d.effectiveAttrs[k]).padStart(4)} ${String(d.aptitudes[k]).padStart(4)} ${String(a.bank).padStart(4)}`
    );
  }
  if (isMd) lines.push('```');

  if (ch.traits.length > 0) {
    lines.push('');
    lines.push(isMd ? '### Traits' : 'TRAITS');
    for (const tr of ch.traits) {
      lines.push(`- ${tr.name}: ${tr.value >= 0 ? `+${tr.value}` : tr.value} (${tr.pool})`);
    }
  }

  if (ch.skills.length > 0) {
    lines.push('');
    lines.push(isMd ? '### Skills' : 'SKILLS');
    lines.push(isMd ? '```' : '');
    lines.push(`${'Skill'.padEnd(28)} ${'Lvl'.padStart(3)} ${'Apt'.padStart(3)} ${'Diff'.padStart(4)} ${'Bank'.padStart(4)} ${'SP'.padStart(4)}`);
    for (const sk of ch.skills) {
      const sb = d.skillBreakdown[sk.id];
      const displayName = sk.isSpecific ? `  -> ${sk.name}` : sk.name;
      lines.push(
        `${displayName.slice(0, 27).padEnd(28)} ${String(sk.level).padStart(3)} ${String(sb?.apt ?? 0).padStart(3)} ${String(sb?.totalDiff ?? 0).padStart(4)} ${String(sk.bank || 0).padStart(4)} ${String(sb?.spCost ?? 0).padStart(4)}`
      );
    }
    if (isMd) lines.push('```');
  }

  if (ch.rangedWeapons.length > 0 || ch.hthWeapons.length > 0 || ch.armors.length > 0 || ch.equipment.length > 0) {
    lines.push('');
    lines.push(isMd ? '### Equipment & Weapons' : 'EQUIPMENT & WEAPONS');
    for (const w of ch.rangedWeapons) {
      const cs = getSTCarryState(w);
      lines.push(
        `- [Ranged · ${cs}] ${w.name} (${w.caliber}) — DV ${w.dv}${w.dmgClass}, RC ${w.aimRc}/${w.dmgRc}, IA ${w.ia}, Init ${w.init}, ${w.loaded}/${w.shots} ${w.act}, ${w.massKg}kg, ${w.costCr} Cr`
      );
    }
    for (const w of ch.hthWeapons) {
      const cs = getSTCarryState(w);
      const withStr = stMeleeWeaponWithStr(w.dv, d.effectiveAttrs.STR, w.hands, w.useTwoHanded);
      lines.push(
        `- [HTH · ${cs}] ${w.name} — DV ${w.dv}${w.dmgClass} (w/STR ${withStr}${w.dmgClass}), IA ${w.ia}, Init ${w.init}, ${w.hands}, ${w.massKg}kg, ${w.costCr} Cr`
      );
    }
    for (const a of ch.armors) {
      const cs = getSTCarryState(a);
      lines.push(
        `- [Armor · ${cs}${a.isBallisticCloth ? ' · BC' : ''}] ${a.name} (${a.locations}) — AV ${a.avTotal}/${a.avBlunt}, BP ${a.bpPerLoc}, ${a.massKg}kg, ${a.costCr} Cr`
      );
    }
    for (const g of ch.equipment) {
      const cs = getSTCarryState(g);
      lines.push(`- [Gear · ${cs}] ${g.name} — ${g.massKg}kg, ${g.costCr} Cr${g.notes ? ` (${g.notes})` : ''}`);
    }
  }

  if ((ch.enhancements || []).length > 0) {
    lines.push('');
    lines.push(isMd ? '### Cybernetics & Enhancements' : 'CYBERNETICS & ENHANCEMENTS');
    for (const enh of ch.enhancements) {
      const pts = [
        enh.apCost ? `${enh.apCost} AP` : '',
        enh.spCost ? `${enh.spCost} SP` : '',
      ].filter(Boolean).join(', ');
      lines.push(
        `- ${enh.name}${enh.type ? ` (${enh.type})` : ''} — ${enh.costCr.toLocaleString()} Cr${pts ? `, ${pts}` : ''}${enh.notes ? ` (${enh.notes})` : ''}`
      );
    }
  }

  if (ch.cyberspace && (ch.cyberspace.hasBrainImplant || ch.cyberspace.jackedIn || ch.cyberspace.programs.some((p) => p.active))) {
    lines.push('');
    lines.push(isMd ? '### Cyberspace Rig' : 'CYBERSPACE RIG');
    lines.push(
      `- Implant: ${ch.cyberspace.hasBrainImplant ? 'Yes (+2 INT)' : 'No'} | Cyberdeck: ${ch.cyberspace.deckName || 'Deck'} (INT ${ch.cyberspace.deckInt}, ${ch.cyberspace.jackedIn ? 'JACKED IN' : 'Offline'})`
    );
    for (const p of ch.cyberspace.programs) {
      lines.push(
        `- [${p.active ? 'ACTIVE' : 'idle'}] ${p.name} (${p.kind}) — Lv ${p.level} (Load ${p.level * p.level})${p.uses ? ` · Uses ${p.uses}` : ''}${p.degradation ? ` · Deg -${p.degradation}` : ''}`
      );
    }
  }

  if ((ch.psionics || []).length > 0) {
    lines.push('');
    lines.push(isMd ? '### Psionics' : 'PSIONICS');
    for (const psi of ch.psionics) {
      lines.push(
        `- ${psi.name} (${psi.kind}) — Lv ${psi.level}${psi.powerCost ? `, Pwr ${psi.powerCost}` : ''}${psi.notes ? ` (${psi.notes})` : ''}`
      );
    }
  }

  const impairNonZero = Object.entries(d.impairmentTotals).filter(([, v]) => v !== 0);
  const brokenList = Object.entries(ch.brokenLocations || {}).filter(([, b]) => b).map(([k]) => k);
  const condList = ch.activeConditions || [];
  if (impairNonZero.length > 0 || brokenList.length > 0 || condList.length > 0 || (ch.drugImpairment || 0) > 0) {
    lines.push('');
    lines.push(isMd ? '### Active Impairments & Trauma' : 'ACTIVE IMPAIRMENTS & TRAUMA');
    if (impairNonZero.length > 0) {
      lines.push(`Impairments: ${impairNonZero.map(([k, v]) => `${k}: ${v}`).join(' · ')}`);
    }
    const unusableList = (Object.keys(d.unusableLocations) as STImpairLocKey[]).filter((k) => d.unusableLocations[k]);
    if (unusableList.length > 0) {
      lines.push(`Unusable (-20+): ${unusableList.join(', ')}`);
    }
    if (brokenList.length > 0) {
      lines.push(`Broken Bones: ${brokenList.join(', ')}`);
    }
    if ((ch.drugImpairment || 0) > 0) {
      lines.push(`Drug Impairment: -${ch.drugImpairment} (1/10th rule)`);
    }
    for (const c of condList) {
      lines.push(`- ${c.label} (${c.location})${c.durationNote ? ` · ${c.durationNote}` : ''}${c.efCountdown ? ` — ${c.efCountdown}${c.efStabilized ? ' [Stabilized]' : ''}` : ''}`);
    }
  }

  if (ch.notes.trim()) {
    lines.push('');
    lines.push(isMd ? '### Notes' : 'NOTES');
    lines.push(ch.notes.trim());
  }

  return lines.join('\n');
}

export type SpaceTimeDiscordMode = 'full_pretty' | 'compact_combat' | 'plain';

export const SPACETIME_DISCORD_MODES: { id: SpaceTimeDiscordMode; label: string; desc: string }[] = [
  { id: 'full_pretty', label: 'Full Sheet (Markdown)', desc: 'Complete stats, skills, weapons, armor, cybernetics & impairments' },
  { id: 'compact_combat', label: 'Compact Combat Card', desc: 'Speed, Init, Actions, HTH, armor & equipped weapons only' },
  { id: 'plain', label: 'Plain Text', desc: 'Clean unformatted text for notes or character sheet apps' },
];

export function formatSpaceTimeDiscord(
  ch: SpaceTimeCharacter,
  mode: SpaceTimeDiscordMode = 'full_pretty'
): string {
  if (mode === 'plain') {
    return formatSpaceTimeCharacterExport(ch, 'plain');
  }
  if (mode === 'full_pretty') {
    return formatSpaceTimeCharacterExport(ch, 'markdown');
  }
  const d = calcSpaceTimeCharacter(ch);
  const phasesStr = Array.from({ length: 10 }, (_, i) => (d.activePhases.includes(i + 1) ? `${i + 1}` : '·')).join(' ');
  const attrsShort = ST_ATTR_KEYS.map((k) => `${k}:${d.effectiveAttrs[k]}(${d.aptitudes[k]})`).join(' ');
  const lines: string[] = [
    `## ${ch.name || 'Unnamed Operative'} — *${ch.skillCostMode === 'timelords_2e' ? 'TimeLords 2E' : 'SpaceTime'} Combat Card*`,
    `> **PSpd** ${d.physicalSpeedEff} · **MSpd** ${d.mentalSpeed} · **BP** ${d.bodyPoints} · **BR** ${d.bruisePoints} · **Init** ${d.quickInitValue} (${d.quickInitLabel}) · **Phases** \`${phasesStr}\` (${d.offPhaseMod})`,
    `> **Punch** ${d.punchDv}${d.punchClass} · **Kick** ${d.kickDv}${d.kickClass} · **Run** ${d.runningSpeedMs} m/s · **Lift** ${d.maxLiftKg} kg · **Free** ${d.freeCarryKg} kg`,
    `\`${attrsShort}\``,
  ];
  const equippedRanged = ch.rangedWeapons.filter((w) => w.equipped);
  const equippedHth = ch.hthWeapons.filter((w) => w.equipped);
  const wornArmors = ch.armors.filter((a) => a.equipped);
  if (equippedRanged.length > 0 || equippedHth.length > 0) {
    lines.push('**Weapons:**');
    for (const w of equippedRanged.slice(0, 6)) {
      lines.push(`• ${w.name}: DV ${w.dv}${w.dmgClass}, RC ${w.aimRc}/${w.dmgRc}, IA ${w.ia}, Init ${w.init}, ${w.loaded}/${w.shots} (${w.act})`);
    }
    for (const w of equippedHth.slice(0, 4)) {
      const withStr = stMeleeWeaponWithStr(w.dv, d.effectiveAttrs.STR, w.hands, w.useTwoHanded);
      lines.push(`• ${w.name}: DV ${withStr}${w.dmgClass} w/STR, IA ${w.ia}, Init ${w.init}`);
    }
  }
  if (wornArmors.length > 0) {
    lines.push(`**Armor:** ${wornArmors.map((a) => `${a.name} (${a.locations} AV ${a.avTotal}/${a.avBlunt})`).join(' · ')}`);
  }
  const impairNonZero = Object.entries(d.impairmentTotals).filter(([, v]) => v !== 0);
  if (impairNonZero.length > 0) {
    lines.push(`**Impairments:** ${impairNonZero.map(([k, v]) => `${k} ${v}`).join(' · ')}`);
  }
  return lines.join('\n');
}



