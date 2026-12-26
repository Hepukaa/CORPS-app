import { buildCraftingBugRows } from './craftingSummary.ts';

export type OutputRow =
  | { type: 'section'; label: string }
  | { type: 'error'; message: string }
  | { type: 'data'; label: string; value: string; accent?: boolean };

export interface WeaponHudData {
  dv3: string;
  dvc: string;
  rc: string;
  rm: string;
  mass: string;
  sz: string;
  ini: string;
  rof: string;
  cost: string;
  relRow?: number;
  effRangeM?: number;
  visual?: {
    kind: 'conventional' | 'energy' | 'melee';
    barrelCm: number;
    receiverCm: number;
    stockCm: number;
    magType?: string;
    hasScope?: boolean;
    hasLaser?: boolean;
    hasSuppressor?: boolean;
    hasMuzzleBrake?: boolean;
    hasBipod?: boolean;
    bullpup?: boolean;
    recoilless?: boolean;
    energyKind?: 'laser' | 'pb' | 'maser' | 'plasma' | 'rail';
    folds?: number;
    meleeType?: number;
    meleeBalance?: number;
    meleeLengthCm?: number;
  };
}

export interface CalcResult {
  title: string;
  hud?: WeaponHudData;
  rows: OutputRow[];
  warnings?: string[];
  outliers?: string[];
  debug?: Record<string, unknown>;
}

/** Non-error benchmark advisories to flag extreme / outlier weapon stats */
function weaponOutliers(opts: {
  tl: number;
  dvC: number;
  vel?: number;
  loadedKg?: number;
  sz?: number; // 0=longarm, 1=pistol, 2=vehicle
  cost?: number;
  rof?: number;
  kind?: string;
}): string[] {
  const out: string[] = [];
  const { tl, dvC, vel = 0, loadedKg = 0, sz = 0, cost = 0, rof = 0, kind = 'weapon' } = opts;

  if (dvC >= 500) {
    out.push(`Extreme firepower (CORPS DV ${dvC}): Main Battle Tank cannon / anti-ship ordnance class.`);
  } else if (dvC >= 100 && tl <= 12) {
    out.push(`Very high firepower for TL${tl} (CORPS DV ${dvC}): Heavy autocannon / light tank gun class — verify if intended for ${sz === 1 ? 'a pistol' : sz === 0 ? 'a shoulder-fired longarm' : 'this mount'}.`);
  } else if (dvC >= 100) {
    out.push(`Heavy anti-armor firepower (CORPS DV ${dvC}): Autocannon / anti-mech weapon class.`);
  } else if (dvC >= 30 && sz === 1) {
    out.push(`High pistol DV (CORPS DV ${dvC}): Exceeds .50-caliber handgun class — expect extreme hand-held recoil.`);
  } else if (dvC >= 50 && sz === 0 && tl <= 11) {
    out.push(`Anti-materiel rifle class (CORPS DV ${dvC} at TL${tl}): Comparable to 12.7mm–20mm heavy rifles.`);
  }

  if (vel > 4500) {
    out.push(`Hypervelocity (${r(vel, 0)} m/s > 4,500 m/s): Exceeds 3G3 atmospheric projectile ablation/melt threshold.`);
  } else if (vel > 2000 && kind === 'conventional') {
    out.push(`Hypervelocity conventional round (${r(vel, 0)} m/s): Approaches railgun / APFSDS tank sabot velocities.`);
  }

  if (sz === 1 && loadedKg > 3.5) {
    out.push(`Heavy pistol (${r(loadedKg, 2)} kg): Exceeds practical one-handed sidearm weight (typically 0.7–2 kg).`);
  } else if (sz === 0 && loadedKg > 18) {
    out.push(`Crew-served mass (${r(loadedKg, 1)} kg): Exceeds typical man-portable rifle/LMG weight — consider Vehicle/Tripod mount.`);
  }

  if (rof >= 30) {
    out.push(`Rotary / gatling ROF (${r(rof, 0)}/s): Very high cyclic rate; verify ammo capacity & barrel count.`);
  }
  if (cost >= 100000 && sz !== 2) {
    out.push(`Very high unit cost (${Math.round(cost).toLocaleString()} Cr): Prototype or heavy military system price bracket.`);
  }
  return out;
}

export const r = (x: number, n = 2): number => {
  const p = Math.pow(10, n);
  return Math.round(x * p) / p;
};

export const signed = (n: number): string => (n > 0 ? `+${n}` : `${n}`);

export const massFmt = (g: number): string =>
  g >= 1000 ? `${r(g / 1000, 2)} kg` : `${r(g, 0)} g`;

const log10 = Math.log10;
const sq = Math.sqrt;

export const MLV: [number, number, string][] = [
  [2, 0.25, 'Mass ×2.0 (cost ×.25)'],
  [1.5, 0.5, 'Mass ×1.5 (cost ×.5)'],
  [1, 1, 'Normal mass'],
  [0.75, 2, 'Mass ×.75 (cost ×2)'],
  [0.5, 4, 'Mass ×.5 (cost ×4)'],
];

export const ILV: [number, number, string][] = [
  [-1, 0.25, 'IA −100% (cost ×.25)'],
  [-0.5, 0.5, 'IA −50% (cost ×.5)'],
  [0, 1, 'Normal IA'],
  [0.5, 2, 'IA +50% (cost ×2)'],
  [1, 4, 'IA +100% (cost ×4)'],
];

export const MNT: [number, string][] = [
  [1.2, 'Hand-held ×1.2'],
  [1.1, 'Fixed ×1.1'],
  [1.3, 'Semi-fixed / Tripod ×1.3'],
  [1.0, 'Turret / Towed ×1.0'],
];

export const SZ_OPTS: [number, string][] = [
  [0, 'Longarm (cost ×1)'],
  [1, 'Pistol (cost ×2)'],
  [2, 'Vehicle mount (cost ×1)'],
];
const SZM = [1, 2, 1];

export const LW_OPTS: [number, string][] = [
  [1, '1:1 (Sphere)'],
  [1.5, '1.5:1 (Heavy Pellet)'],
  [2, '2:1 (Pistol)'],
  [3, '3:1 (Rifle)'],
  [5, '5:1 (Heavy Specialty)'],
  [10, '10:1 (Penetrator)'],
];

export const ACT_OPTS: [string, string][] = [
  ['SS', 'Single Shot (SS)'],
  ['B', 'Bolt Action (B)'],
  ['PA', 'Pump Action (PA)'],
  ['LA', 'Lever Action (LA)'],
  ['RV', 'Revolver (RV)'],
  ['SA', 'Semi-Auto (SA)'],
  ['AT', 'Full-Auto (AT)'],
  ['AT+SA', 'Auto + Semi (AT+SA)'],
  ['AB', 'Autoburst (AB)'],
  ['AB+SA', 'Autoburst + Semi (AB+SA)'],
  ['GAT', 'Gatling / Rotary (GAT)'],
];

export const KO_OPTS: [number, string][] = [
  [0, 'Lash (K3)'],
  [1, 'Improvised (K5)'],
  [2, 'Thrust (K7)'],
  [3, 'Balanced cut (K8)'],
  [4, 'Unbalanced cut (K9)'],
];

export const SPEC: Record<
  string,
  [number, number, number, string, string]
> = {
  ball: [1, 1, 1, 'Ball / normal', 'Normal'],
  hp: [0.7, 1.8, 1.5, 'Hollow point', 'Target AV ×1.5, +1 imp., +1 fatal'],
  ap: [1.5, 0.5, 2, 'Armor-piercing (steel)', 'Halves target AV, −2 imp., −1 fatal'],
  apt: [1.5, 0.5, 3, 'AP tungsten', 'Halves target AV, −2 imp., −1 fatal'],
  apdu: [1.5, 0.5, 4, 'AP depleted uranium (TL10+)', 'Halves target AV, −2 imp., −1 fatal'],
  ex: [0.5, 3, 3, 'Exploding', 'Target AV ×1.5, +1 imp., +1 fatal'],
  heap: [1.25, 1.5, 4, 'AP-Incendiary / HEAP (TL10+)', 'Halves target AV, +1 imp./burn, ignites flammables'],
  sub: [0.9, 1, 1.25, 'Subsonic (≤320 m/s)', 'Velocity capped ≤320 m/s; silent with suppressor (−1 Aim RC)'],
  inc: [1, 1.1, 1.5, 'Tracer / Incendiary', 'Visible trace (+1 autofire walk-in), ignites flammables'],
  frang: [0.5, 2.2, 2.5, 'Frangible / Safety (TL10+)', 'Target AV ×2, +2 imp., zero overpenetration'],
  rubber: [0.25, 0.5, 1.5, 'Rubber / Gel Baton (Non-Lethal)', 'Non-lethal blunt/stun damage; Target AV ×2'],
  duplex: [0.85, 1.5, 2, 'Duplex / Multi-Ball (TL10+)', '2 stacked projectiles per shot (−1 Aim RC, up to 2 hits)'],
  ratshot: [0.15, 0.5, 1.5, 'Pistol Shot / Ratshot (More Guns! p. 11)', 'Min lethal DV vs large targets; close-range spread hit bonus vs vermin (Target AV ×2)'],
};

/** Official More Guns! p. 10–11 Future Goodies & Extended Magazines */
export const FUTURE_GOODIE_OPTS: [string, string, number, number, number][] = [
  ['none', 'None', 0, 0, 1],
  ['cyberscan', 'Cyberscan Sensor (TL13+, +6 vs servos/PA, 700g, 450 Cr)', 700, 450, 13],
  ['edge_scanner', 'Edge Scanner Lidar (TL14+, +8 anti-camo, 1kg, 1k Cr)', 1000, 1000, 14],
  ['hunter_killer', 'Hunter-Killer Fire Control (TL15+, +8 auto-hold, 500g, 650 Cr)', 500, 650, 15],
];

export const EXT_CLIP_OPTS: [string, string][] = [
  ['none', 'Standard Magazine'],
  ['plus10', 'Extended +10% Factory Mag (+10% rds, round up)'],
  ['custom_plus10', 'Custom +10% Extended Mag (+10% rds, ×4 clip cost)'],
  ['oversized', 'Oversized >20cm Mag (+10% rds, +1 CORPS Size)'],
];

export const UNDERBARREL_OPTS: [string, string, number, number][] = [
  ['none', 'None', 0, 0],
  ['bayonet', 'Bayonet Lug + Knife (+350g, +50 Cr)', 350, 50],
  ['ub_gl', 'Underbarrel 40mm Grenade Launcher (+1.5kg, +600 Cr)', 1500, 600],
  ['ub_sg', 'Underbarrel Breaching Shotgun (+1.8kg, +500 Cr)', 1800, 500],
];

/** Official 3G3 p. 4 Ignition Systems */
export const IGNITION_OPTS: [string, string][] = [
  ['std', 'Standard / Mechanical'],
  ['M', 'Matchlock (-M, TL5, +1 rel)'],
  ['F', 'Flintlock (-F, TL6, +1 damp)'],
  ['P', 'Percussion (-P, TL7)'],
  ['E', 'Electric (-E, TL11+, +100 Cr)'],
];

/** Official More Guns! p. 5 & 99 Overpressure Loads */
export const OVERP_OPTS: [number, string][] = [
  [0, 'Standard pressure'],
  [1, '+P (+5% DV, +1 rel, ×1.25 ammo)'],
  [2, '+P+ (+10% DV, +2 rel, ×1.5 ammo)'],
];

/** Official 3G3 p. 29 Disposable Weapon Levels */
export const DISPOSABLE_OPTS: [number, string][] = [
  [0, 'Standard (permanent)'],
  [1, 'Disposable I (×.75 mass, ×2 Cr, ~50 rds)'],
  [2, 'Disposable II (×.50 mass, ×4 Cr, ~12 rds)'],
  [3, 'Disposable III (×.25 mass, ×8 Cr, ~3 rds)'],
];

/** Official More Guns! p. 9 Vision Enhancement / Night / Thermal Sights */
export const VISION_OPTS: [number, string, number, number, number][] = [
  [0, 'None', 0, 0, 1],
  [1, 'Active IR Scope (TL9+, 2.0 kg, 500 Cr)', 2000, 500, 9],
  [2, 'Passive Night Vision (TL10+, 1.7 kg, 3k Cr)', 1700, 3000, 10],
  [3, 'Passive NV Compact (TL11+, 0.9 kg, 2.5k Cr)', 900, 2500, 11],
  [4, 'Thermal Sight (TL11+, 4.0 kg, 10k Cr)', 4000, 10000, 11],
  [5, 'Passive NV Micro (TL12+, 0.7 kg, 3k Cr)', 700, 3000, 12],
  [6, 'Thermal Compact (TL12+, 1.5 kg, 5.5k Cr)', 1500, 5500, 12],
];

/** Official 3G3 p. 37 Archaic Projectile Types (+ Compound Bow & Sling/Atlatl) */
export const ARCHAIC_OPTS: [number, string, number][] = [
  [0, 'Bow (×0.6 mass)', 0.6],
  [1, 'Crossbow (×0.9 mass)', 0.9],
  [2, 'Torsion Engine / Ballista (×1.5 mass)', 1.5],
  [3, 'Counterweight / Trebuchet (×15 mass)', 15.0],
  [4, 'Compound Bow (TL10+, ×0.75 mass, +25% E)', 0.75],
  [5, 'Sling / Atlatl (TL1+, ×0.15 mass)', 0.15],
];

/** Official More Guns! p. 5 Historical TL Cost Scaling */
export const HIST_COST_MULT: Record<number, number> = {
  1: 0.02, 2: 0.025, 3: 0.03, 4: 0.035, 5: 0.04, 6: 0.05, 7: 0.065, 8: 0.08, 9: 0.2, 10: 0.4, 11: 0.6, 12: 1.0,
};

const rcLen = (l: number) =>
  l <= 10 ? 1 : l <= 20 ? 2 : l <= 40 ? 3 : l <= 80 ? 4 : l <= 150 ? 5 : l <= 300 ? 6 : l <= 600 ? 7 : 8;

const minL = [0, 0, 10, 20, 40, 80, 150, 300, 600];
const rcBarrel = (l: number) => {
  let k = 1;
  for (let i = 2; i <= 8; i++) if (l >= minL[i]) k = i;
  return k;
};

const VT: Record<number, number[]> = {
  1: [200, 400, 750, 1100, 1500, 2000, 2600],
  2: [150, 300, 600, 900, 1300, 1750, 2300],
  3: [100, 250, 400, 750, 1100, 1500, 2000],
  10: [50, 100, 250, 500, 800, 1150, 1600],
};

const rcVel = (v: number, lw: number) => {
  const key = lw <= 1 ? 1 : lw <= 2 ? 2 : lw <= 5 ? 3 : 10;
  const t = VT[key] || VT[10];
  for (let i = 0; i < 7; i++) if (v <= t[i]) return i + 1;
  return 8;
};

const rcDam = (x: number) =>
  x <= 0.05 ? 1 : x <= 0.1 ? 2 : x <= 0.15 ? 3 : x <= 0.3 ? 4 : x <= 0.5 ? 5 : x <= 0.75 ? 6 : x <= 1.05 ? 7 : 8;

const pvol = (d: number, lw: number) =>
  lw === 1
    ? (Math.PI / 6) * d * d * d
    : (Math.PI * d * d) / 4 * (d * lw - d) + (Math.PI / 6) * d * d * d;

export const initOf = (m: number): number => {
  const t = [0.5, 1, 3, 10, 20, 40, 80, 160];
  for (let i = 0; i < 8; i++) if (m <= t[i]) return 4 - i;
  return -4 - Math.floor(Math.log2(m / 160));
};

function bulk(unG: number, len: number, TL: number, bpd: number[]) {
  const L = Math.max(1, Math.ceil(len / 15));
  const m = unG / 1000 / L;
  const i = m <= 0.5 ? 0 : m <= 4 ? 1 : m <= 32 ? 2 : 3;
  const t = TL > 15 ? 30 - TL : TL;
  return {
    L,
    sz: ['VS', 'S', 'M', 'L'][i],
    bp: Math.max(1, Math.round((L * (20 - t)) / bpd[i])),
  };
}

function tlShiftOf(ml: number, il: number) {
  const ms = ml < 2 ? 2 - ml : 0;
  const is = il === 0 ? 2 : il === 1 ? 1 : il === 3 ? -1 : il === 4 ? -2 : 0;
  return ms + is;
}

function tneDmg(dv: number): string {
  const d =
    dv <= 200
      ? Math.round(Math.pow(dv / 10, 0.86))
      : Math.round(Math.pow(dv / 10, 0.86) - (dv - 200) / 26.6);
  return d <= 0 ? '-1 (1d6-1d6)' : `${d}`;
}

function convSummary(dv: number): string {
  return `TimeLords ${r(dv, 0)} · CORPS ${Math.floor(dv / 3)} · GURPS avg ${r(0.26 * Math.pow(dv, 1.12), 1)} · Hero avg ${r(8.37 * log10(Math.max(1, dv)) - 6.5, 1)} · MasterBook ${r(8.3 * Math.pow(dv, 0.25), 0)} · Trav. pen ${Math.max(0, Math.floor(Math.pow(dv, 0.43) - 1))} · TNE ${tneDmg(dv)}`;
}

function convRows(dv: number): OutputRow[] {
  const safeDv = Math.max(1, dv);
  const gurps = 0.26 * Math.pow(safeDv, 1.12);
  const hero = 8.37 * log10(safeDv) - 6.5;
  const cp = 19 * log10(safeDv) - 16.5;
  const fuz = safeDv <= 80 ? Math.round(safeDv / 8) : Math.round(log10(safeDv) * 5.25);
  return [
    { type: 'data', label: 'TimeLords DV', value: `${r(dv, 0)}` },
    { type: 'data', label: 'CORPS DV (÷3, down)', value: `${Math.floor(dv / 3)}`, accent: true },
    { type: 'data', label: 'GURPS avg dmg', value: `${r(gurps, 1)} (~${Math.max(1, Math.round(gurps / 3.5))}d6)` },
    { type: 'data', label: 'Hero System avg dmg', value: `${r(hero, 1)} (pts ~${Math.max(1, Math.round(hero * 4.3))})` },
    { type: 'data', label: 'Cyberpunk 2020 avg dmg', value: `${r(cp, 1)} (~${Math.max(0.5, r(cp / 3.5, 1))}d6)` },
    {
      type: 'data',
      label: 'Traveller 4th ed. Pen / Dmg',
      value: `${Math.max(0, Math.floor(Math.pow(safeDv, 0.43) - 1))} / ${Math.min(3, Math.max(1, Math.floor(Math.pow(safeDv, 0.43) - 1)))}d`,
    },
    { type: 'data', label: 'Traveller: New Era', value: tneDmg(safeDv) },
    { type: 'data', label: 'MasterBook DV', value: `${Math.round(8.3 * Math.pow(safeDv, 0.25))}` },
    { type: 'data', label: 'Battlelords 23c avg dmg', value: `${Math.floor(Math.pow(safeDv, 0.25) + safeDv / 10)}` },
    { type: 'data', label: 'Feng Shui DV', value: `${Math.round(log10(safeDv) * 8.5)}` },
    {
      type: 'data',
      label: 'Heavy Gear DM (pers / veh)',
      value: `${Math.floor(sq(safeDv) * 4)} / ${Math.max(1, Math.round(Math.floor(sq(safeDv) * 4) / 10))}`,
    },
    { type: 'data', label: 'Fuzion Damage Class', value: `${fuz} DC` },
  ];
}

function iaCalc(rc: number, i: number): [number, number] {
  const b = Math.ceil(rc / 2);
  const x = Math.max(-1, Math.min(3 * b, Math.round(b * (1 + ILV[i][0]))));
  return [b, x];
}

export const ROWS = [
  'I (0–19%)',
  'II (20–39%)',
  'III (40–59%)',
  'IV (60–79%)',
  'V (80–99%)',
  'VI (max)',
];
const MAL = [
  ['19', '20', '–'],
  ['19', '20', '–'],
  ['18', '19+', '–'],
  ['16', '17–19', '20'],
  ['11', '12–14', '15+'],
  ['1', '2–4', '5+'],
];

const eff = (a: string, TL: number) =>
  a === 'RV'
    ? Math.min(1, 0.08 * TL)
    : a === 'SS' || a === 'B' || a === 'LA' || a === 'PA'
      ? Math.min(1, 0.12 * TL)
      : TL < 4
        ? 0
        : Math.min(1, 0.4 + 0.1 * (TL - 4));

const CM: Record<number, number> = {
  4: 8.3, 5: 6.3, 6: 5.6, 7: 4.8, 8: 4.2, 9: 3.7, 10: 3.3, 11: 3, 12: 2.8, 13: 2.6, 14: 2.4, 15: 2.2,
};
const RM: Record<string, number> = { AT: 1.5, AB: 1.5, 'AB+SA': 1.5, GAT: 1.8, SA: 0.9, LA: 0.75, PA: 0.7, B: 0.6, RV: 0.3, SS: 0.3 };
const AC: Record<string, number> = { SS: 0.5, B: 0.7, PA: 0.9, LA: 1, RV: 0.5, SA: 1, 'AT+SA': 1.3, AT: 1, AB: 1.5, 'AB+SA': 1.7, GAT: 2.0 };
const ROFC: Record<string, number> = { SA: 4, RV: 3, PA: 1.5, B: 0.5, LA: 0.67 };
const RLO = [0, 0, 10.001, 20.001, 40.001, 80.001, 150.001, 300.001, 600.001];

function rcBarrelAdv(L: number, dc: number): number {
  let best = 1;
  for (let k = 2; k <= 8; k++) {
    const rq = RLO[k] * dc;
    let mn = minL[k];
    const df = rcBarrel(rq) - k;
    if (df >= 2) mn = minL[Math.min(8, k + Math.floor(df / 2))];
    const req = df >= 2 ? mn : Math.max(rq, mn);
    if (L >= req) best = k;
  }
  return best;
}

const LSM: Record<number, number> = { 8: 2.14, 9: 0.57, 10: 0.22, 11: 0.11, 12: 0.06, 13: 0.05, 14: 0.03, 15: 0.03 };
const SCM = (t: number) => (t < 7 ? 0 : t === 7 ? 1 : t <= 9 ? 0.6 : t === 10 ? 0.5 : t === 11 ? 0.4 : 0.3);
const RMOD = [0, 0, 1, 2, 4, 7, 11, 15, 20];
const TRI = [0, 0, 1, 3, 7, 11, 16, 23, 30];
const TUR = [0, 0, 3, 9, 16, 26, 38, 52, 68];
const FIX = [0, 1, 7, 16, 30, 47, 68, 93, 122];

export const csize = (sz: string, L: number, per: number, ext = 0): number => {
  let s =
    sz === 'VS'
      ? L
      : sz === 'S'
        ? 1 + 2 * (L - 1)
        : sz === 'M'
          ? 3 + 3 * (L - 1)
          : 4 + 4 * (L - 1);
  if (sz === 'VS' && per < 0.25) s -= 1;
  if (sz === 'S' && per > 0.75) s += 1;
  s += ext;
  return Math.max(0, s);
};

export function corpsRecoil(dv: number, str: number, mt: number, twoH: boolean): number {
  const safeStr = Math.max(1, str);
  if (mt === 1 || mt === 3) return Math.min(1, Math.floor(dv / safeStr));
  const mult = mt === 2 ? 3 : twoH ? 2 : 1;
  return Math.floor(dv / (safeStr * mult));
}

function corpsBlock(c: {
  dv: number;
  ini: number;
  aim: number;
  iaD: number;
  lg: boolean;
  smgNoStk?: boolean;
  en?: boolean;
  locs: number;
  size: string;
  un: number;
  kg: number;
  clipKg: number;
  rof: number;
  rofStr?: string | null;
  clip: string;
  av: number;
  cost: number;
  rel: string;
  tl: number;
  str: number;
  mt: number;
  noRec?: boolean;
  extSz?: number;
  rmBonus?: number;
  sizeMod?: number;
  recoilMod?: number;
  bipod?: boolean;
  ammoNote?: string;
  reloadStr?: string;
}): { rows: OutputRow[]; rm: number; effR: number; iniC: number; dvC: number; szC: number; avC: number } {
  const szC = Math.max(0, csize(c.size, c.locs, c.un / 1000 / c.locs, c.extSz || 0) + (c.sizeMod || 0));
  // 3G3 v1.1 p. 80 & More Guns! p. 96: Multiply Aiming RC by mount table BEFORE CORPS conversion, then apply mods
  const baseRm =
    c.mt === 1 ? FIX[c.aim] : c.mt === 2 ? TRI[c.aim] : c.mt === 3 ? TUR[c.aim] : RMOD[c.aim];
  const rm = Math.max(
    0,
    baseRm +
      (c.lg && c.aim <= 3 ? 1 : 0) +
      (c.smgNoStk ? -1 : 0) +
      (c.en ? 1 : 0) +
      Math.max(-2, Math.min(2, c.iaD)) +
      (c.rmBonus || 0)
  );
  // 3G3 v1.1 p. 80 & More Guns! pp. 6, 97, 99: CORPS DV = 3G3 DV / 3 rounded DOWN
  const dvC = Math.floor(c.dv / 3);
  const effR = Math.pow(rm + 8, 2);
  // 3G3 v1.1 p. 80 & More Guns! pp. 96, 101-102: Halve 3G3 Initiative, rounding towards BETTER (higher) Init
  const iniC = Math.ceil(c.ini / 2);
  const rawRecC = c.noRec ? 0 : corpsRecoil(dvC, c.str || 4, c.mt || 0, c.lg);
  const recC = c.noRec ? 0 : Math.max(0, rawRecC + (c.recoilMod || 0));
  const recBipod = c.bipod && !c.noRec ? Math.max(0, corpsRecoil(dvC, c.str || 4, 2, true) + (c.recoilMod || 0)) : null;
  const trackLag =
    c.mt === 2
      ? 'Tripod lag +1 (≤RM diff), +2 (≤½RM), +3 (≤¼RM)'
      : c.mt === 3
        ? 'Turret lag +2 (≤RM diff), +4 (≤½RM), +6 (≤¼RM)'
        : c.mt === 1
          ? 'Fixed lag +3 (≤RM diff), +6 (≤½RM), +9 (≤¼RM)'
          : `Track ≤${rm} spd diff`;

  const rows: OutputRow[] = [
    { type: 'section', label: 'CORPS Conversion (v1.0 & More Guns!)' },
    { type: 'data', label: 'Damage Value (3G3 DV ÷ 3, down)', value: `${dvC}`, accent: true },
    { type: 'data', label: 'Initiative (÷2, better)', value: signed(iniC), accent: true },
    {
      type: 'data',
      label: 'Range Mod / Effective Range',
      value: `${rm} / ${effR} m${c.rmBonus ? ` (adj ${signed(c.rmBonus)})` : ''} (base: hand ${RMOD[c.aim]}, tripod ${TRI[c.aim]}, turret ${TUR[c.aim]}, fixed ${FIX[c.aim]})`,
      accent: true,
    },
    {
      type: 'data',
      label: 'CORPS Range Bands (p. 60–61)',
      value: `Zero-Pen ≤${rm * rm}m (${Math.ceil((rm * rm) / 2)} hex) · −1 DV @ 36m · Eff Max ${effR}m (${Math.ceil(effR / 2)} hex) · Extreme >${effR}m (+1 Diff/band)`,
    },
    {
      type: 'data',
      label: 'Setting, Called-Shot & Tracking (3G3 p. 80)',
      value: `Max Set/Scope +${rm} (braced +${rm + 1}) · Min Called-Shot −4 out to step ${rm + 1} (+1 per ${rm + 1} steps) · ${trackLag}`,
    },
    {
      type: 'data',
      label: `Recoil (STR ${c.str || 4})`,
      value: c.noRec
        ? '0 (recoilless)'
        : `+${recC} per extra shot (1H +${Math.max(0, Math.floor(dvC / Math.max(1, c.str || 4)) + (c.recoilMod || 0))}${recBipod !== null ? `, bipod +${recBipod}` : ''})${c.rof >= 3 ? ` · Autofire: +${recC} diff per shot in burst` : ''}`,
    },
    {
      type: 'data',
      label: 'Size',
      value: `${szC}${c.sizeMod ? ` (manual ${signed(c.sizeMod)})` : ''}${szC > 10 ? ' (counts as 10 vs. damage)' : ''}`,
    },
    { type: 'data', label: 'Mass (loaded)', value: `${r(c.kg, 1)} kg` },
  ];
  if (c.clipKg > 0) {
    rows.push({ type: 'data', label: 'Extra clip mass', value: `${r(c.clipKg, 2)} kg` });
  }
  rows.push(
    { type: 'data', label: 'ROF', value: c.rofStr || `${c.rof >= 1 ? r(c.rof, 0) : r(c.rof, 2)}` },
    { type: 'data', label: 'Clip & Reload', value: c.reloadStr ? `${c.clip} (${c.reloadStr})` : c.clip },
    { type: 'data', label: 'Armor Value (⅔, round up)', value: `${Math.ceil((c.av * 2) / 3)}` },
    { type: 'data', label: 'Cost', value: `${r(c.cost, 0)} Cr` },
    { type: 'data', label: 'Reliability class', value: c.rel },
    { type: 'data', label: 'Tech Level', value: `${c.tl}` }
  );
  if (c.ammoNote) {
    rows.push({ type: 'data', label: 'Ammo / Armor effect', value: c.ammoNote });
  }
  const avC = Math.ceil((c.av * 2) / 3);
  return { rows, rm, effR, iniC, dvC, szC, avC };
}

export interface ConventionalInput {
  tl: number;
  d: number;
  lw: number;
  sg: number;
  ammo: string;
  act: string;
  pm: number;
  tdv: number;
  blPct: number;
  bl: number;
  mag: string;
  rds: number;
  sz: number;
  mt: number;
  bpup: boolean;
  noStk: boolean;
  smth: boolean;
  sp: string;
  ml: number;
  il: number;
  rofs: number;
  rs: number;
  ats: boolean;
  nb: number;
  feeds: number;
  ee: number;
  str: number;
  rl: boolean;
  gyro: boolean;
  dispLvl: number; // 0..3 (3G3 p. 29)
  lowTechRel: boolean; // optional 3G3 p. 27 floor
  ign: string; // 'std' | 'M' | 'F' | 'P' | 'E'
  overp: number; // 0=std, 1=+P, 2=+P+
  mcal: boolean;
  ls: boolean;
  sc: number;
  vision: number; // 0..6 (More Guns! p. 9)
  nightSights: boolean;
  aimLight: boolean;
  gunsmith: boolean;
  afterBullpup: boolean;
  supp: number;
  mbrake: boolean;
  bipod: boolean;
  foldStk?: boolean;
  heavyBbl?: boolean;
  smartgun?: boolean;
  underbarrel?: string; // 'none' | 'bayonet' | 'ub_gl' | 'ub_sg'
  heatSensor?: boolean; // More Guns! p. 10 (TL11+, +3 smart sensor, 500g, 100 Cr ruggedized)
  futureGoodie?: 'none' | 'hunter_killer' | 'cyberscan' | 'edge_scanner'; // More Guns! p. 10-11
  extClip?: 'none' | 'plus10' | 'custom_plus10' | 'oversized'; // More Guns! p. 10
  tracer?: boolean; // More Guns! p. 11 (TL8+, autofire walk-on bonus)
  rmBonus: number;
  sizeMod: number;
  costMult: number;
}

export const DEFAULT_CONV: ConventionalInput = {
  tl: 11,
  d: 9,
  lw: 2,
  sg: 11,
  ammo: 'cased',
  act: 'SA',
  pm: 0.4,
  tdv: 0,
  blPct: 0,
  bl: 0,
  mag: 'C',
  rds: 15,
  sz: 1,
  mt: 0,
  bpup: false,
  noStk: false,
  smth: false,
  sp: 'ball',
  ml: 2,
  il: 2,
  rofs: 0,
  rs: 0,
  ats: false,
  nb: 1,
  feeds: 1,
  ee: 0,
  str: 4,
  rl: false,
  gyro: false,
  dispLvl: 0,
  lowTechRel: false,
  ign: 'std',
  overp: 0,
  mcal: false,
  ls: false,
  sc: 0,
  vision: 0,
  nightSights: false,
  aimLight: false,
  gunsmith: false,
  afterBullpup: false,
  supp: 0,
  mbrake: false,
  bipod: false,
  foldStk: false,
  heavyBbl: false,
  smartgun: false,
  underbarrel: 'none',
  heatSensor: false,
  futureGoodie: 'none',
  extClip: 'none',
  tracer: false,
  rmBonus: 0,
  sizeMod: 0,
  costMult: 1,
};

export function calcConventional(v: ConventionalInput): CalcResult {
  const rows: OutputRow[] = [];
  const TL = v.tl;
  const dm = v.d;
  const dc = dm / 10;
  const dcEff = dm > 100 && v.sg >= 2 ? 10 : dc;

  if (TL < 1 || TL > 19 || dm < 2) {
    return { title: 'Conventional', rows: [{ type: 'error', message: 'TL must be 1–19 and bore ≥ 2 mm.' }] };
  }
  const a = v.act;
  const ef = eff(a === 'AT+SA' || a === 'AB+SA' || a === 'GAT' ? 'AT' : a, TL);
  if (!ef) {
    return { title: 'Conventional', rows: [{ type: 'error', message: 'Selected action is not available at this Tech Level.' }] };
  }
  const nb = Math.max(1, Math.round(v.nb));
  const feeds = Math.max(1, Math.round(v.feeds || 1));
  const pv = pvol(dm, v.lw) / 1000;
  const pmass = pv * v.sg;
  const ty = v.ammo;
  const pe = ty === 'air' ? TL * 13.5 : TL * 135;
  const maxR =
    ty === 'loose'
      ? 2 * TL
      : ty === 'binary'
        ? TL >= 11
          ? 2 * TL
          : 0
        : ty === 'air'
          ? TL >= 6
            ? 2 * TL
            : 0
          : ty === 'cased' || ty === 'disp'
            ? TL >= 4
              ? 2 * (TL - 3)
              : 0
            : TL >= 10
              ? 2 * (TL - 9)
              : 0;
  if (!maxR) {
    return { title: 'Conventional', rows: [{ type: 'error', message: 'Selected propellant / casing type is not available at this Tech Level.' }] };
  }
  const overpMult = v.overp === 2 ? 1.1 : v.overp === 1 ? 1.05 : 1.0;
  let pm = v.pm;
  if (v.tdv > 0) {
    pm = (v.tdv * v.tdv * dcEff) / 0.735 / (pe * ef * (v.rl ? 0.25 : 1) * overpMult * overpMult);
  }
  if (pm <= 0) {
    return { title: 'Conventional', rows: [{ type: 'error', message: 'Enter propellant mass (g) or a target DV.' }] };
  }

  const maxPm = pv * maxR;
  const pct = (pm / maxPm) * 100;
  const propE = pm * pe;
  const Ebf = propE * ef;
  const Eb = Ebf * (v.rl ? 0.25 : 1);
  const Lb = (400 / TL) * sq(pm / 2) / dc;
  const blPctSafe = Math.max(-90, Math.min(300, v.blPct || 0));
  let L = v.bl > 0 ? v.bl : Lb * (1 + blPctSafe / 100);
  const Lmin = 5 * dc;
  if (L < Lmin) L = Lmin;
  const actualBlPct = ((L / Lb) - 1) * 100;

  const em = Math.max(-0.5, Math.min(0.21, (L / Lb - 1) / 2));
  const E = Eb * (1 + em);
  const Ee = E + Math.min(v.ee, 0.5 * E);
  const rawVel = sq(Ee / pmass) * 44.84 * overpMult;
  const isSubsonicLoad = v.sp === 'sub';
  const vel = isSubsonicLoad ? Math.min(320, rawVel) : rawVel;
  const effEnergyForDv = isSubsonicLoad && rawVel > 320 ? Ee * Math.pow(320 / rawVel, 2) : Ee;
  const DV = sq((effEnergyForDv * 0.735) / dcEff) * overpMult;

  const casing = (ty === 'cased' ? 1 : ty === 'disp' ? 0.5 : 0) * pm * (CM[TL] || 0);
  const rm = pmass + pm + casing;
  const feedMult = 1 + 0.25 * (feeds - 1);
  const effNb = a === 'GAT' ? Math.max(3, nb) : nb;
  const rec =
    Math.pow(propE * (v.rl ? 0.25 : 1), 0.63) *
    (20 - TL) *
    (RM[a === 'AT+SA' ? 'AT' : a] || 1) *
    (2 - Math.pow(2, 1 - effNb)) *
    feedMult;
  const bar = L * sq(Ebf) * (20 - TL) * 0.1 * (v.rl ? 0.05 : 1) * effNb * (v.heavyBbl ? 1.3 : 1);

  const extClipMode = v.extClip || 'none';
  const baseN = Math.max(0, Math.round(v.rds));
  const n = extClipMode !== 'none' && baseN > 0 ? Math.ceil(baseN * 1.1) : baseN;
  const mg = v.mag;
  let intM = 0;
  let extM = 0;
  if (mg === 'I') intM = 0.1 * rm * n;
  if (mg === 'R') intM = 0.166 * rec * n;
  if (mg === 'C') extM = 0.2 * rm * n;
  if (mg === 'E') extM = 0.3 * rm * n;

  const ml = MLV[v.ml] || MLV[2];
  const il = ILV[v.il] || ILV[2];
  const mtM = (MNT[v.mt] || MNT[0])[0];
  const dispLvl = Math.max(0, Math.min(3, Math.round(v.dispLvl || 0)));
  const dispMassMult = 1 - 0.25 * dispLvl;

  let un = (rec + bar + intM) * mtM * ml[0] * dispMassMult;
  const gy = v.gyro && TL >= 9 ? Math.max((un * (20 - TL)) / 200, (20 - TL) * 50) : 0;
  // 3G3 p. 23: Laser sights are available from TL8+ (table LSM covers TL 8..15)
  const ls = v.ls && TL >= 8 ? (LSM[Math.min(15, TL)] || 0.03) * 1000 : 0;
  const sc = v.sc > 0 ? SCM(TL) * 1000 : 0;
  const visOpt = VISION_OPTS[v.vision] || VISION_OPTS[0];
  const visG = visOpt[2];
  const visCost = visOpt[3];
  const aimLightG = v.aimLight ? 200 : 0;
  const suppG = v.supp === 1 ? Math.max(200, bar * 0.25) : v.supp === 2 ? Math.max(150, bar * 0.2) : 0;
  const suppLen = v.supp === 1 ? Math.min(35, Math.max(10, dc * 12)) : v.supp === 2 ? Math.min(20, Math.max(6, dc * 6)) : 0;
  const mbrakeG = v.mbrake ? 100 : 0;
  const mbrakeLen = v.mbrake && v.supp === 0 ? 4 : 0;
  const bipodG = v.bipod ? 400 : 0;
  const foldStkG = v.foldStk && v.sz === 0 ? 100 : 0;
  const smartG = v.smartgun && TL >= 11 ? 250 : 0;
  const heatSensG = v.heatSensor && TL >= 11 ? 500 : 0;
  const fgOpt = FUTURE_GOODIE_OPTS.find((o) => o[0] === (v.futureGoodie || 'none')) || FUTURE_GOODIE_OPTS[0];
  const fgActive = fgOpt[0] !== 'none' && TL >= fgOpt[4];
  const fgG = fgActive ? fgOpt[2] : 0;
  const fgCost = fgActive ? fgOpt[3] : 0;
  const ubOpt = UNDERBARREL_OPTS.find((o) => o[0] === (v.underbarrel || 'none')) || UNDERBARREL_OPTS[0];
  const ubG = ubOpt[2];
  const ubCost = ubOpt[3];
  un += gy + ls + sc + visG + aimLightG + suppG + mbrakeG + bipodG + foldStkG + smartG + heatSensG + fgG + ubG;

  const clipG = mg === 'C' ? extM * ml[0] + rm * n : mg === 'R' ? rm * n : 0;
  const loaded = un + (mg === 'I' ? rm * n : 0) + clipG;

  const vRC = rcVel(vel, v.lw);
  const dRC = rcDam(pmass / (dm * dm));
  const bRC = rcBarrelAdv(L, dc);
  const tlcap = v.smth ? Math.floor(TL / 2) : Math.ceil(TL / 2);
  const handCap = v.sz === 2 || v.mt === 1 || v.mt === 3 ? 8 : v.sz === 1 ? 3 : v.mt === 2 ? 5 : 4;
  const aimRaw = Math.min(vRC, bRC);
  const ammoRcPen = v.sp === 'sub' || v.sp === 'duplex' ? -1 : 0;
  const aim = Math.max(1, Math.min(aimRaw, v.sz === 2 || v.mt === 1 || v.mt === 3 ? 8 : tlcap, handCap) + ammoRcPen);
  const dam = dRC;
  const [ib, iaRaw] = iaCalc(aim, v.il);
  // More Guns! p. 2 Errata: multi-barrel weapons suffer -1 IA
  const iaV = effNb > 1 ? iaRaw - 1 : iaRaw;

  const minBore = ty === 'loose' || ty === 'binary' || ty === 'air' ? 12 - TL : ty === 'cased' || ty === 'disp' ? 14 - TL : 16 - TL;
  const boreShift = dm < minBore ? Math.ceil(minBore - dm) : 0;
  const ignShift = v.ign === 'M' ? 1 : 0;
  const rofsEff = v.heavyBbl ? Math.max(0, (v.rofs || 0) - 1) : v.rofs || 0;
  const shift =
    (il[0] < 0 ? Math.max(0, ib - iaRaw) : 0) +
    v.rs +
    (v.ats ? 1 : 0) +
    dispLvl +
    (v.overp || 0) +
    ignShift +
    (v.gunsmith ? -1 : 0) +
    rofsEff +
    boreShift;
  const baseRelRow = pct >= 100 ? 5 : pct >= 80 ? 4 : pct >= 60 ? 3 : pct >= 40 ? 2 : pct >= 20 ? 1 : 0;
  const ltFloor = v.lowTechRel ? Math.max(0, 6 - TL) : 0;
  const row = Math.max(ltFloor, Math.min(5, baseRelRow + shift));

  const recL = Math.max((pm / pv) * dc * 2, (a === 'RV' || a === 'SS' ? 2 : 4) * v.lw * dc);
  const isBullpup = v.bpup || v.afterBullpup;
  const shoulderFired = v.sz === 0 && !v.noStk;
  const stockAdd = v.sz === 0 && !isBullpup && !v.noStk ? 30 : 0;
  const len = L + recL + stockAdd + suppLen + mbrakeLen;

  const tlEff = Math.max(1, TL + tlShiftOf(v.ml, v.il));
  const tlMat = tlEff > 15 ? 30 - tlEff : tlEff;
  const bk = bulk(un, len, tlEff, [5, 4, 3, 2]);
  const ini = initOf((loaded / 1000) * bk.L) - (gy ? 1 : 0);
  const av = Math.max(3, Math.round((Math.pow(propE * (v.rl ? 0.25 : 1), 0.15) * (20 - tlMat)) / 3));

  const sp = SPEC[v.sp] || SPEC.ball;
  const theo = 10 / Math.pow(rm / 1000, 0.2);
  const baseCap = a === 'SS' ? (effNb > 1 ? Math.min(2, effNb) : 1 / 3) : a === 'SA' ? (DV >= 60 ? 2 : 4) : ROFC[a] || theo;
  const rawRof = Math.min(theo, baseCap) * (effNb > 1 && a !== 'SS' ? effNb : 1);
  const rof = mg !== 'none' && n > 0 && rawRof >= 1 ? Math.min(rawRof, n) : rawRof;

  const cMult = v.costMult > 0 ? v.costMult : 1;
  const dispCostMult = Math.pow(2, dispLvl);
  const cost =
    ((DV * DV) / 5 + 100) *
      (a === 'SS' ? 0.5 + 0.2 * (effNb - 1) : AC[a] || 1) *
      SZM[v.sz] *
      ml[1] *
      il[1] *
      dispCostMult *
      (v.mcal ? 1.1 : 1) *
      (v.ee > 0 ? 2 : 1) *
      (ty === 'binary' ? 1.5 : 1) *
      (v.gunsmith ? 1.2 : 1) *
      (v.afterBullpup ? 1.4 : 1) *
      (v.heavyBbl ? 1.15 : 1) *
      cMult +
    (gy ? Math.max(500, gy * 2) : 0) +
    (ls ? 300 : 0) +
    (sc > 0 ? v.sc : 0) +
    visCost +
    (v.nightSights ? 75 : 0) +
    (v.aimLight ? 100 : 0) +
    (v.ign === 'E' ? 100 : 0) +
    (v.supp === 1 ? 250 : v.supp === 2 ? 500 : 0) +
    (v.mbrake ? 100 : 0) +
    (v.bipod ? 100 : 0) +
    (foldStkG > 0 ? 100 : 0) +
    (smartG > 0 ? 1500 : 0) +
    (heatSensG > 0 ? 100 : 0) +
    fgCost +
    ubCost;

  const overpAmmoMult = v.overp === 2 ? 1.5 : v.overp === 1 ? 1.25 : 1.0;
  const tracerMult = v.tracer && TL >= 8 ? 1.15 : 1.0;
  const acost =
    ((DV * DV) / 10000 + 0.1) *
    sp[2] *
    overpAmmoMult *
    tracerMult *
    (ty === 'caseless' ? 2 : ty === 'air' ? 0.2 : ty === 'disp' || ty === 'loose' || ty === 'binary' ? 0.5 : 1);
  const extClipCostMult = extClipMode === 'custom_plus10' ? 4 : 1;
  const clipHwCost =
    mg === 'none' || mg === 'I'
      ? 0
      : ((Math.pow(n, 0.5) * cost) / 100) * (mg === 'E' ? 0.5 : mg === 'R' ? 10 : 1) * extClipCostMult;
  const clipFullCost = clipHwCost + n * acost;

  const recFactor = (v.mbrake ? 0.85 : 1) * (smartG > 0 ? 0.9 : 1);
  // v.str is CORPS STR (default 4); convert to 3G3/TimeLords STR (×2, e.g. CORPS 4 -> 3G3 8, CORPS 5 -> 3G3 10) for 3G3 recoil %
  const g3Str = Math.max(1, Math.round((v.str || 4) * 2));
  const rec1 = 5 * Math.round((DV * recFactor) / g3Str);
  const two = 5 * Math.round((DV * recFactor) / (g3Str * 1.5));
  const extSz = (mg === 'E' ? 2 : mg === 'C' && n >= 30 ? 1 : 0) + (extClipMode === 'oversized' ? 1 : 0);
  const clipCode = `${mg === 'none' ? 0 : n}${{ I: 'i', C: 'c', E: 'e', R: 'i' }[mg] || ''}`;

  // Official 3G3 / CORPS Reload Time Estimate (turns/sec)
  const reloadStr =
    ty === 'loose'
      ? `${v.ign === 'P' ? '10' : '15'} turns/shot (muzzleloader)`
      : mg === 'none'
        ? `${a === 'SS' ? '2 turns/rd' : '1 turn/rd'} (single-load)`
        : mg === 'C'
          ? '1–2 turns (detachable mag)'
          : mg === 'E'
            ? '3–4 turns (belt / drum change)'
            : mg === 'R'
              ? `${Math.max(2, Math.ceil(n / 2))} turns hand / 2 turns speedloader`
              : `${Math.max(1, Math.ceil(n / 2))} turns (1–2 rds/turn internal)`;

  const cRes = corpsBlock({
    dv: DV,
    ini,
    aim,
    iaD: iaV - ib,
    lg: shoulderFired,
    smgNoStk: v.sz === 0 && v.noStk && (a === 'AT' || a === 'AT+SA' || a === 'AB' || a === 'AB+SA' || a === 'GAT'),
    locs: bk.L,
    size: bk.sz,
    un,
    kg: loaded / 1000,
    clipKg: mg === 'C' || mg === 'E' ? (rm * n + extM * ml[0]) / 1000 : 0,
    rof,
    clip: clipCode,
    reloadStr,
    av,
    cost,
    rel: ROWS[row].split(' ')[0],
    tl: TL,
    str: v.str,
    mt: v.mt,
    noRec: v.rl,
    extSz,
    rmBonus: (v.rmBonus || 0) + (smartG > 0 ? 1 : 0),
    sizeMod: v.sizeMod || 0,
    recoilMod: (v.mbrake ? -1 : 0) + (smartG > 0 ? -1 : 0),
    bipod: v.bipod,
    ammoNote: sp[4],
  });

  rows.push(
    { type: 'section', label: 'Round & Ballistics' },
    { type: 'data', label: 'Projectile mass / volume', value: `${r(pmass, 2)} g (${r(pv, 3)} cc)` },
    { type: 'data', label: 'Propellant', value: `${r(pm, 3)} g (${r(pct, 0)}% of max ${r(maxPm, 3)} g)` },
    { type: 'data', label: 'Complete round mass', value: `${r(rm, 1)} g` },
    {
      type: 'data',
      label: 'Muzzle velocity',
      value: `${r(vel, 0)} m/s${vel > 4500 ? ' (exceeds 4500 m/s limit)' : vel < 330 ? ' (subsonic)' : ''}`,
    },
    {
      type: 'data',
      label: 'Propellant / muzzle energy',
      value: `${r(propE, 0)} J / ${r(E, 0)} J (eff. ${r(ef, 2)}${Math.abs(em) > 0.001 ? `, barrel ${signed(r(em * 100, 1))}% E` : ''})`,
    },
    { type: 'section', label: 'Damage' },
    { type: 'data', label: '3G3 Damage Value', value: `${r(DV, 1)}` },
    { type: 'data', label: 'vs. armor / through armor', value: `${r(DV * sp[0], 1)} / ×${sp[1]} (${sp[3]})` },
    { type: 'data', label: 'RPG conversions', value: convSummary(DV) },
    {
      type: 'data',
      label: `3G3 Recoil (3G3 STR ${g3Str} / CORPS ${v.str || 4}, 1H / 2H)`,
      value: `−${rec1}% / −${two}%${v.mbrake ? ' (muzzle brake −15%)' : ''}`,
    },
    { type: 'section', label: 'Weapon Hardware' },
    {
      type: 'data',
      label: 'Receiver / barrel',
      value: `${massFmt(rec)} / ${massFmt(bar)} (${r(L, 1)} cm${Math.abs(actualBlPct) >= 0.5 ? `, ${signed(r(actualBlPct, 0))}% of ${r(Lb, 1)} cm base` : ', base'}${L <= Lmin ? ', min' : ''})`,
    },
    {
      type: 'data',
      label: 'Unloaded / loaded mass',
      value: `${massFmt(un)} / ${massFmt(loaded)}${mg === 'E' ? ` (ext. ammo ${massFmt(rm * n + extM * ml[0])} separate)` : ''}`,
    },
    {
      type: 'data',
      label: 'Total length / 3G3 bulk',
      value: `${r(len, 0)} cm / ${bk.sz}/${bk.L}${v.bpup ? ' (bullpup)' : v.noStk && v.sz === 0 ? ' (stockless)' : ''}`,
    },
    {
      type: 'data',
      label: 'Range Class (aim / damage)',
      value: `${aim}/${dam}${aimRaw > aim ? ` (raw ${aimRaw}, capped)` : ''}${v.smth ? ' (smoothbore)' : ''}`,
    },
    { type: 'data', label: 'Inherent Accuracy', value: `${iaV} (base ${ib}${nb > 1 ? ', −1 multi-barrel' : ''})` },
    { type: 'data', label: '3G3 Initiative', value: signed(ini) },
    { type: 'data', label: '3G3 AV / BP', value: `${av} / ${bk.bp}` },
    { type: 'section', label: 'Fire & Reliability' },
    {
      type: 'data',
      label: 'ROF (theoretical / actual)',
      value: `${r(theo, 1)} / ${r(rof, 2)} per sec${rawRof > rof ? ` (limited by ${n}-rd clip)` : ''}`,
    },
    {
      type: 'data',
      label: 'Malfunction class',
      value: `${ROWS[row]} — dud ${MAL[row][0]}, jam ${MAL[row][1]}, crit ${MAL[row][2]}${boreShift ? ` (bore < min ${minBore}mm: +${boreShift})` : ''}${dispLvl > 0 ? ` · Disp. Lv${dispLvl} (~${[0, 50, 12, 3][dispLvl]} safe shots)` : ''}`,
    },
    { type: 'section', label: 'Cost' },
    {
      type: 'data',
      label: 'Weapon cost (TL12 Cr / Historical)',
      value: `${r(cost, 0)} Cr${HIST_COST_MULT[TL] && TL < 12 ? ` (TL${TL} hist. ~${r(cost * HIST_COST_MULT[TL], 0)} Cr @ ×${HIST_COST_MULT[TL]})` : ''}`,
    },
    { type: 'data', label: 'Ammo per round', value: `${r(acost, 2)} Cr${v.overp === 1 ? ' (+P)' : v.overp === 2 ? ' (+P+)' : ''}` },
    {
      type: 'data',
      label: 'Extra clip (empty / loaded)',
      value: n && mg !== 'none' ? `${r(clipHwCost, 1)} Cr / ${r(clipFullCost, 1)} Cr (${n} rds)` : '–',
    }
  );

  if (v.ign && v.ign !== 'std') {
    rows.push({
      type: 'data',
      label: `Ignition system (-${v.ign})`,
      value: IGNITION_OPTS.find(([k]) => k === v.ign)?.[1] || v.ign,
    });
  }
  if (ty === 'binary') {
    rows.push({
      type: 'data',
      label: 'Binary liquid propellant',
      value: `Metered liquid charge (×1.5 base cost); blowtorch cutting mode ~${r(DV * 0.5, 1)} DV/s`,
    });
  }
  if (ty === 'air') {
    rows.push({
      type: 'data',
      label: 'Compressed air propellant',
      value: '10% propellant energy (13.5×TL J/g), near-silent report, zero muzzle flash',
    });
  }
  if (visG > 0) {
    rows.push({ type: 'data', label: 'Vision enhancement sight', value: `${visOpt[1]}` });
  }
  if (
    v.nightSights ||
    v.aimLight ||
    v.gunsmith ||
    v.afterBullpup ||
    foldStkG > 0 ||
    v.heavyBbl ||
    smartG > 0 ||
    heatSensG > 0 ||
    fgActive ||
    extClipMode !== 'none' ||
    (v.tracer && TL >= 8) ||
    ubG > 0
  ) {
    const parts: string[] = [];
    if (v.nightSights) parts.push('Tritium Night Sights (+75 Cr)');
    if (v.aimLight) parts.push('Aiming Light (200g, +100 Cr)');
    if (v.gunsmith) parts.push('Gunsmithing (+20% Cr, −1 rel row)');
    if (v.afterBullpup) parts.push('Aftermarket Bullpup (+40% Cr, −30cm)');
    if (foldStkG > 0) parts.push(`Folding/Collapsible Stock (+100g, +100 Cr; folded ${r(Math.max(10, len - 30), 0)} cm)`);
    if (v.heavyBbl) parts.push('Heavy / Quick-Change Barrel (+30% bbl mass, +15% Cr, −1 sustained ROF rel)');
    if (smartG > 0) parts.push('Smartgun / HUD Link (+250g, +1,500 Cr, +1 CORPS RM, −1 recoil)');
    if (heatSensG > 0) parts.push('Heat Sensor (TL11+, +3 smart sensor, 15° arc, 500g, 100 Cr rugged / 50 Cr basic)');
    if (fgActive) parts.push(`${fgOpt[1]}`);
    if (extClipMode !== 'none') parts.push(`${EXT_CLIP_OPTS.find(([k]) => k === extClipMode)?.[1] || extClipMode} (${baseN}→${n} rds)`);
    if (v.tracer && TL >= 8) parts.push('Tracer Mix (TL8+, autofire walk-on bonus, slight barrel wear)');
    if (ubG > 0) parts.push(`${ubOpt[1]}`);
    rows.push({ type: 'data', label: 'More Guns! enhancements', value: parts.join(' · ') });
  }
  if (v.rl) {
    rows.push({
      type: 'data',
      label: 'Backblast',
      value: `${r(Math.pow(Ebf * 0.75, 0.25), 1)} DV in 30° rear cone (2× range steps)`,
    });
  }
  if (gy) {
    rows.push({
      type: 'data',
      label: 'Gyrostabilizer',
      value: `${massFmt(gy)}, ≥${r(gy / 100, 1)} J/s, warm-up ${r(sq(gy), 0)} s, Init −1, ${r(Math.max(500, gy * 2), 0)} Cr`,
    });
  }
  if (ls) rows.push({ type: 'data', label: 'Laser sight', value: `${massFmt(ls)}, 300 Cr` });
  if (sc > 0) rows.push({ type: 'data', label: 'Telescopic sight', value: `${massFmt(sc)}, ${v.sc} Cr` });
  if (v.supp > 0) {
    rows.push({
      type: 'data',
      label: v.supp === 1 ? 'Suppressor (detachable)' : 'Suppressor (integral)',
      value: `+${r(suppLen, 0)} cm, ${massFmt(suppG)}, ${v.supp === 1 ? 250 : 500} Cr · ${vel < 330 ? 'Subsonic: near-silent' : 'Supersonic: halves report range (crack remains)'}`,
    });
  }
  if (v.mbrake) {
    rows.push({
      type: 'data',
      label: 'Muzzle brake / compensator',
      value: `${mbrakeLen ? `+${mbrakeLen} cm, ` : ''}${massFmt(mbrakeG)}, 100 Cr · 3G3 recoil −15%, CORPS −1 (loud side blast)`,
    });
  }
  if (v.bipod) {
    rows.push({
      type: 'data',
      label: 'Folding bipod',
      value: `${massFmt(bipodG)}, 100 Cr · Deployed: semi-fixed recoil (×3 STR) & aim RC cap up to 5`,
    });
  }
  if (v.ee > 0) {
    rows.push({
      type: 'data',
      label: 'Energy-enhanced',
      value: `+${r(Math.min(v.ee, 0.5 * E), 0)} J (max 50%), cost ×2`,
    });
  }
  if (effNb > 1 || feeds > 1) {
    rows.push({
      type: 'data',
      label: 'Barrels / feeds',
      value: `${effNb} barrel(s)${a === 'GAT' ? ' (rotary)' : ''} / ${feeds} feed(s) (receiver ×${r((2 - Math.pow(2, 1 - effNb)) * feedMult, 2)})`,
    });
  }
  if (cMult !== 1) {
    rows.push({ type: 'data', label: 'Custom cost multiplier', value: `×${r(cMult, 2)} applied to weapon base` });
  }

  rows.push(...cRes.rows);
  rows.push(
    ...buildCraftingBugRows({
      massKg: loaded / 1000,
      tl: TL,
      costCr: cost,
      complexity: v.act === 'GAT' || v.smartgun ? 'complex' : 'normal',
      cuttingEdge: TL >= 14,
    })
  );

  const ignSuffix = v.ign && v.ign !== 'std' ? `-${v.ign}` : '';
  const outliers = weaponOutliers({
    tl: TL,
    dvC: cRes.dvC,
    vel,
    loadedKg: loaded / 1000,
    sz: v.sz,
    cost,
    rof,
    kind: 'conventional',
  });
  return {
    title: `Conventional · ${dm}mm ${a}${ignSuffix}${v.overp === 1 ? ' +P' : v.overp === 2 ? ' +P+' : ''} (TL${TL})`,
    hud: {
      dv3: `${r(DV, 0)}`,
      dvc: `${cRes.dvC}`,
      rc: `${aim}/${dam}`,
      rm: `RM ${cRes.rm} · ${cRes.effR}m`,
      mass: massFmt(loaded),
      sz: `${bk.sz}/${bk.L} · CORPS ${cRes.szC}`,
      ini: `${signed(ini)} / ${signed(cRes.iniC)}`,
      rof: `${rof >= 1 ? r(rof, 0) : r(rof, 2)}/s · ${clipCode}`,
      cost: `${r(cost, 0)} Cr`,
      relRow: row,
      effRangeM: cRes.effR,
      visual: {
        kind: 'conventional',
        barrelCm: L + suppLen + mbrakeLen,
        receiverCm: recL,
        stockCm: stockAdd,
        magType: mg,
        hasScope: sc > 0 || visG > 0,
        hasLaser: ls > 0,
        hasSuppressor: v.supp > 0,
        hasMuzzleBrake: v.mbrake,
        hasBipod: v.bipod,
        bullpup: isBullpup,
        recoilless: v.rl,
      },
    },
    rows,
    outliers,
    debug: {
      mode: 'conventional',
      input: v,
      derived: {
        projVolCc: r(pv, 4),
        projMassG: r(pmass, 2),
        propMassG: r(pm, 3),
        maxPropG: r(maxPm, 3),
        propPct: r(pct, 1),
        propEnergyJ: r(propE, 1),
        muzzleEnergyJ: r(E, 1),
        velMs: r(vel, 1),
        dv3G3: r(DV, 2),
        dvCorps: cRes.dvC,
        baseBarrelCm: r(Lb, 1),
        barrelCm: r(L, 1),
        totalLenCm: r(len, 1),
        unloadedG: r(un, 1),
        loadedG: r(loaded, 1),
        roundMassG: r(rm, 2),
        extraClipMassKg: r(mg === 'C' || mg === 'E' ? (rm * n + extM * ml[0]) / 1000 : 0, 3),
        aimRc: aim,
        damRc: dam,
        corpsRm: cRes.rm,
        corpsSize: cRes.szC,
        corpsIni: cRes.iniC,
        corpsAv: cRes.avC,
        effRangeM: cRes.effR,
        rofStr: rof >= 1 ? `${r(rof, 0)}` : `${r(rof, 2)}`,
        clipCode,
        relClass: ROWS[row],
        costCr: r(cost, 0),
      },
    },
  };
}

export interface EnergyInput {
  kind: 'laser' | 'pb' | 'maser' | 'plasma' | 'rail';
  tl: number;
  e: number;
  bd: number;
  env: number;
  shots: number;
  mag: number;
  act: string;
  sz: number;
  mt: number;
  bpup: boolean;
  noStk: boolean;
  fold: number;
  nb: number;
  cont: boolean;
  chem: boolean;
  vfreq: number;
  stun: boolean;
  adj: boolean;
  gyro: boolean;
  solar: boolean;
  lw: number;
  sg: number;
  rsp: number;
  str: number;
  ml: number;
  il: number;
  lenPct: number;
  dispLvl?: number;
  rs?: number;
  sc?: number;
  vision?: number;
  ls?: boolean;
  nightSights?: boolean;
  aimLight?: boolean;
  bipod?: boolean;
  foldStk?: boolean;
  gunsmith?: boolean;
  smartgun?: boolean;
  heatSensor?: boolean;
  futureGoodie?: 'none' | 'hunter_killer' | 'cyberscan' | 'edge_scanner';
  focusing?: boolean; // 3G3 p. 42 Laser Focusing Tech (halves eff beam diam min 5mm, adj ×1.1 + smart sensor)
  semicond?: boolean; // 3G3 p. 43 Semiconductor Laser Array (TL11+, inherently adj ×1.1 cost)
  rechgBat?: boolean; // 3G3 p. 41 Rechargeable battery (1/4 cap = ×4 mass, ×2 bat cost)
  largeBore?: boolean; // 3G3 p. 64 Optional Large-Bore Railgun mass formula
  coilgun?: boolean; // 3G3 p. 64 Coilgun (×4 ammo cost, silent, no rail wear)
  rmBonus: number;
  sizeMod: number;
  costMult: number;
}

export const DEFAULT_ENERGY: EnergyInput = {
  kind: 'laser',
  tl: 13,
  e: 800,
  bd: 0,
  env: 0,
  shots: 40,
  mag: 1,
  act: 'SA',
  sz: 1,
  mt: 0,
  bpup: false,
  noStk: false,
  fold: 1,
  nb: 1,
  cont: false,
  chem: false,
  vfreq: 0,
  stun: false,
  adj: false,
  gyro: false,
  solar: false,
  lw: 10,
  sg: 7,
  rsp: 0,
  str: 4,
  ml: 2,
  il: 2,
  lenPct: 0,
  dispLvl: 0,
  rs: 0,
  sc: 0,
  vision: 0,
  ls: false,
  nightSights: false,
  aimLight: false,
  bipod: false,
  foldStk: false,
  gunsmith: false,
  smartgun: false,
  heatSensor: false,
  futureGoodie: 'none',
  focusing: false,
  semicond: false,
  rechgBat: false,
  largeBore: false,
  coilgun: false,
  rmBonus: 0,
  sizeMod: 0,
  costMult: 1,
};

export function calcEnergy(v: EnergyInput): CalcResult {
  const k = v.kind;
  const TL = v.tl;
  const E = v.e;
  const nb = Math.max(1, Math.round(v.nb || 1));
  const rows: OutputRow[] = [];
  const C = {
    laser:  { eo: 7,  minTl: 8,  cd: 3, ca: 300,  av: 5, bp: [7, 6, 5, 4], name: 'Lasing apparatus' },
    pb:     { eo: 10, minTl: 12, cd: 2, ca: 1000, av: 4, bp: [6, 5, 4, 3], name: 'Particle accelerator' },
    maser:  { eo: 10, minTl: 12, cd: 2, ca: 1000, av: 4, bp: [6, 5, 4, 3], name: 'Maser emitter' },
    plasma: { eo: 10, minTl: 13, cd: 2, ca: 1200, av: 4, bp: [6, 5, 4, 3], name: 'Plasma projector' },
    rail:   { eo: 7,  minTl: 8,  cd: 4, ca: 300,  av: 3, bp: [6, 5, 4, 3], name: 'Rail accelerator' },
  }[k];

  if (TL < C.minTl || E <= 0) {
    return {
      title: 'Energy',
      rows: [{ type: 'error', message: `Needs TL ${C.minTl}+ and energy > 0.` }],
    };
  }
  const ef = (TL - C.eo) * 0.05;
  if (ef <= 0) return { title: 'Energy', rows: [{ type: 'error', message: 'Efficiency is zero at this TL.' }] };

  const Ed = E * (v.cont && k !== 'rail' ? 100 : 1);
  let dmin: number;
  if (k === 'rail') {
    dmin = Math.max(2, Math.pow(E, 0.4) / 50);
  } else {
    const baseD = Math.max(
      5,
      Math.round(sq(Math.pow(Ed, 0.9) / (k === 'laser' ? 31416 : 314160)) * (k === 'laser' ? 20 : 10) * 2) / 2
    );
    dmin = k === 'plasma' ? baseD * 10 : baseD;
    if (v.env === 1 && k !== 'plasma') dmin = Math.max(5, dmin / 2);
  }

  const d = Math.max(dmin, v.bd);
  // 3G3 p. 42: Laser Focusing Technology halves effective beam diameter (min 5mm) for DV (+41% DV for >21.3 kJ beams)
  const focusActive = k === 'laser' && Boolean(v.focusing);
  const dEff = focusActive ? Math.max(5, d / 2) : d;
  const DV = sq((E * 0.735) / (dEff / 10));
  const railExp = k === 'rail' && v.largeBore ? Math.max(0.5, Math.pow(d / 10, 0.1) / 2) : 0.5;
  let tm =
    k === 'laser'
      ? (sq(Ed) * 200) / (TL - 7)
      : k === 'rail'
        ? (Math.pow(E, railExp) * 300) / (TL - 7)
        : (400 / (TL - 7)) * sq(Ed);
  if ((k === 'laser' || k === 'pb') && v.stun) tm *= 1.1;
  if (focusActive) tm *= 1.1;
  const vf = k === 'laser' && TL >= 12 ? v.vfreq : 0;
  if (vf === 1) tm *= 1.5;
  if (vf === 2) tm *= 2;

  const len0 = Math.pow(tm / (k === 'rail' ? 6 : 3), 0.8) / (sq(d / 5) * Math.PI);
  const f = Math.max(0, Math.min(3, Math.round(v.fold)));
  const lenScale = Math.max(0.5, Math.min(2.5, 1 + (v.lenPct || 0) / 100));
  tm *= (1 + 0.1 * f) * (lenScale > 1 ? 1 + (lenScale - 1) * 0.5 : 1 - (1 - lenScale) * 0.3) * (1 + 0.8 * (nb - 1));
  const len = Math.max(5, (len0 / (1 + f)) * lenScale);

  const sd = TL >= 13 ? (TL - 12) * 125 : (TL - 7) * 0.4;
  const bd = ((TL - 7) / 2) * (TL - 8) * 100 + 100;
  const stor = E / ef;
  const sm = stor / sd;
  const batSingle = E / ef / ef / bd;
  const bat = v.rechgBat ? batSingle * 4 : batSingle;
  const n = Math.max(1, Math.round(v.shots));
  const chemG = k === 'laser' && v.chem ? Ed / ef / ef / (TL * 135) : 0;

  let pmS = 0;
  let pm = 0;
  let vel = 0;
  if (k === 'rail') {
    pm = (pvol(d, v.lw) / 1000) * v.sg;
    pmS = pm;
    vel = sq(E / pm) * 44.84;
  }

  const mm = v.mag === 0 ? 1.1 : v.mag === 1 ? 1.2 : 1.3;
  const pw = (v.chem && k === 'laser' ? chemG : sm) * n * mm;
  const projT = pmS * n * mm;
  const rMult = ({ AT: 0.1, AB: 0.1, 'AT+SA': 0.1, 'AB+SA': 0.1, GAT: 0.12, SA: 0.06, LA: 0.05, PA: 0.05, B: 0.04, RV: 0.02, SS: 0.02 } as Record<string, number>)[v.act] || 0.1;
  const rec = k === 'rail' ? tm * rMult : 0;

  const ml = MLV[v.ml] || MLV[2];
  const il = ILV[v.il] || ILV[2];
  const mtM = (MNT[v.mt] || MNT[0])[0];
  const dispLvl = Math.max(0, Math.min(3, Math.round(v.dispLvl || 0)));
  const dispMassMult = 1 - 0.25 * dispLvl;
  const base = tm + rec;
  const intP = v.mag === 0 ? pw : 0;
  const un0 = (base + intP) * mtM * ml[0] * dispMassMult;
  const gy = v.gyro && TL >= 9 ? Math.max((un0 * (20 - TL)) / 200, (20 - TL) * 50) : 0;
  // 3G3 p. 23: Laser sights are available from TL8+
  const lsG = v.ls && TL >= 8 ? (LSM[Math.min(15, TL)] || 0.03) * 1000 : 0;
  const scG = (v.sc || 0) > 0 ? SCM(TL) * 1000 : 0;
  const visOpt = VISION_OPTS[v.vision || 0] || VISION_OPTS[0];
  const visG = visOpt[2];
  const visCost = visOpt[3];
  const aimLightG = v.aimLight ? 200 : 0;
  const bipodG = v.bipod ? 400 : 0;
  const foldStkG = v.foldStk && v.sz === 0 ? 100 : 0;
  const smartG = v.smartgun && TL >= 11 ? 250 : 0;
  const heatSensG = v.heatSensor && TL >= 11 ? 500 : 0;
  const fgOpt = FUTURE_GOODIE_OPTS.find((o) => o[0] === (v.futureGoodie || 'none')) || FUTURE_GOODIE_OPTS[0];
  const fgActive = fgOpt[0] !== 'none' && TL >= fgOpt[4];
  const fgG = fgActive ? fgOpt[2] : 0;
  const fgCost = fgActive ? fgOpt[3] : 0;

  const recL = k === 'rail' ? 2 * v.lw * (d / 10) : 0;
  const shoulderFired = v.sz === 0 && !v.noStk;
  const stockAdd = v.sz === 0 && !v.bpup && !v.noStk ? 30 : 0;
  const wl = len + recL + stockAdd;

  const aimRaw = k === 'rail' ? Math.min(rcBarrelAdv(len, d / 10), rcVel(vel, v.lw)) : rcLen(len);
  const handCap = v.sz === 2 || v.mt === 1 || v.mt === 3 ? 8 : v.sz === 1 ? 3 : v.mt === 2 ? 5 : 4;
  const aim = k === 'rail' ? Math.min(aimRaw, v.sz === 2 || v.mt === 1 || v.mt === 3 ? 8 : Math.ceil(TL / 2), handCap) : Math.min(aimRaw, handCap);
  // Focusing tech smart sensor mass (3G3 p. 42: smart sensor of 2 × Aiming RC)
  const focusSensorG = focusActive ? (10000 / Math.pow(Math.max(1, TL - 8), 3)) * Math.pow(4, (2 * aim - 2) / 2) * 0.25 : 0;
  const focusSensorCost = focusActive ? 2 * Math.pow(3, aim) * 4 : 0;
  const un = un0 + gy + lsG + scG + visG + aimLightG + bipodG + foldStkG + smartG + heatSensG + fgG + focusSensorG;
  const loaded = un + (v.mag === 0 ? projT : 0) + (v.mag === 1 ? pw * ml[0] + projT : 0);

  const dam = k === 'rail' ? rcDam(pm / (d * d)) : k === 'maser' ? 1 : k === 'plasma' ? Math.min(2, rcLen(len0)) : rcLen(len0);
  const [ib, iaRaw] = iaCalc(aim, v.il);
  const iaV = nb > 1 ? iaRaw - 1 : iaRaw;
  const tlEff = Math.max(1, TL + tlShiftOf(v.ml, v.il));
  const tlMat = tlEff > 15 ? 30 - tlEff : tlEff;
  const bk = bulk(un, wl, tlEff, C.bp);
  const av = Math.max(k === 'rail' ? 3 : 2, Math.round((Math.pow(Ed, 0.15) * (20 - tlMat)) / C.av));
  const am = AC[v.act] || 1;
  const cMult = v.costMult > 0 ? v.costMult : 1;
  const dispCostMult = Math.pow(2, dispLvl);
  const semiActive = k === 'laser' && Boolean(v.semicond) && TL >= 11;
  const adjActive = Boolean(v.adj) || focusActive || semiActive;
  const cost =
    ((DV * DV) / C.cd + C.ca) *
      am *
      SZM[v.sz] *
      (1 + 0.1 * f) *
      (1 + 0.8 * (nb - 1)) *
      ((k === 'laser' || k === 'pb') && v.stun ? 1.1 : 1) *
      (adjActive ? 1.1 : 1) *
      (v.cont && k !== 'rail' ? 1.1 : 1) *
      (vf === 1 ? 1.5 : vf === 2 ? 2 : 1) *
      ml[1] *
      il[1] *
      dispCostMult *
      (v.gunsmith ? 1.2 : 1) *
      cMult +
    (gy ? Math.max(500, gy * 2) : 0) +
    (lsG ? 300 : 0) +
    ((v.sc || 0) > 0 ? (v.sc || 0) : 0) +
    visCost +
    (v.nightSights ? 75 : 0) +
    (v.aimLight ? 100 : 0) +
    (v.bipod ? 100 : 0) +
    (foldStkG > 0 ? 100 : 0) +
    (smartG > 0 ? 1500 : 0) +
    (heatSensG > 0 ? 100 : 0) +
    fgCost +
    focusSensorCost;

  const rofCap =
    v.cont && k !== 'rail'
      ? 10
      : v.act === 'SS'
        ? 0.33
        : v.act === 'B'
          ? 0.5
          : v.act === 'LA'
            ? 0.67
            : v.act === 'PA'
              ? 1.5
              : v.act === 'RV'
                ? 3
                : v.act === 'SA'
                  ? 4
                  : 10;
  const rof = v.cont && k !== 'rail' ? 10 * nb : Math.min(rofCap * nb, n);
  const ini = initOf((loaded / 1000) * bk.L) - (gy ? 1 : 0);
  const relRow = Math.max(
    0,
    Math.min(5, 1 + (il[0] < 0 ? Math.max(0, ib - iaRaw) : 0) + (v.rs || 0) + dispLvl + (v.gunsmith ? -1 : 0))
  );
  const rSp = [1, 2, 3, 4][v.rsp] || 1;
  const coilMult = k === 'rail' && v.coilgun ? 4 : 1;
  const rAmmoCost = k === 'rail' ? (Math.pow(pm, 0.5) / 20 + 0.1) * rSp * coilMult : 0;

  const hasRecoil = k === 'rail' || k === 'plasma';
  const energyNote =
    k === 'maser'
      ? 'Thermal burn; ignores non-metallic armor; defeated by conductive foil/mesh; Damage RC 1'
      : k === 'plasma'
        ? 'Superheated plasma bolt (10× bore); full kinetic recoil; thermal + splash damage'
        : k === 'pb'
          ? `Ionizing beam; ${r(DV * 0.01, 2)} rads exposure adjacent to beam`
          : k === 'laser'
            ? 'Light-speed coherent beam (+4 d20 / +1 CORPS RM); zero recoil'
            : undefined;

  const reloadStr =
    v.mag === 0
      ? 'Recharge / swap internal cell'
      : v.mag === 1
        ? '1–2 turns (detachable power cell)'
        : '3 turns (external power cable / backpack)';

  const cRes = corpsBlock({
    dv: DV,
    ini,
    aim,
    iaD: iaV - ib,
    lg: shoulderFired,
    locs: bk.L,
    size: bk.sz,
    un,
    kg: loaded / 1000,
    clipKg: v.mag > 0 ? (pw * ml[0] + projT) / 1000 : 0,
    rof,
    rofStr: v.cont && k !== 'rail' ? `${10 * nb} (3 hits ea.)` : null,
    clip: `${n}${['i', 'c', 'e'][v.mag]}`,
    reloadStr,
    av,
    cost,
    rel: ROWS[relRow].split(' ')[0],
    tl: TL,
    en: k !== 'rail' && k !== 'plasma',
    str: v.str,
    mt: v.mt,
    noRec: !hasRecoil,
    rmBonus: (v.rmBonus || 0) + (smartG > 0 ? 1 : 0),
    sizeMod: v.sizeMod || 0,
    recoilMod: smartG > 0 ? -1 : 0,
    bipod: Boolean(v.bipod),
    ammoNote: energyNote,
  });

  rows.push(
    { type: 'section', label: 'Power & Output' },
    {
      type: 'data',
      label: 'Beam / bore diameter',
      value: `${r(d, 1)} mm (min ${r(dmin, 1)})${focusActive ? ` → focused ${r(dEff, 1)} mm` : ''}`,
    },
    { type: 'data', label: '3G3 Damage Value', value: `${r(DV, 1)}` },
    { type: 'data', label: 'RPG conversions', value: convSummary(DV) },
    { type: 'data', label: 'Efficiency / storage per shot', value: `${r(ef * 100, 0)}% / ${r(stor, 0)} J` },
    {
      type: 'data',
      label: v.chem && k === 'laser' ? 'Chemical propellant / shot' : 'Storage mass / shot',
      value:
        v.chem && k === 'laser'
          ? `${r(chemG, 2)} g`
          : `${r(sm, 2)} g (${TL >= 13 ? 'superconductor' : 'capacitor'})`,
    },
    {
      type: 'data',
      label: v.rechgBat ? 'Rechargeable battery / shot (3G3 p. 41)' : 'Disposable battery / shot',
      value: v.rechgBat
        ? `${r(bat, 2)} g (¼ cap = ×4 mass, ×2 bat cost; recharges in ${r(100 / Math.max(1, n), 1)} s/shot)`
        : `${r(bat, 2)} g (×4 mass & ×2 cost if rechargeable)`,
    },
    { type: 'data', label: 'Magazine power mass', value: `${massFmt(pw)} for ${n} shots` }
  );
  const g3Str = Math.max(1, Math.round((v.str || 4) * 2));
  if (k === 'rail') {
    const coolantG = Math.max(1, tm * 0.2);
    const wasteHeatJ = Math.max(0, stor - E);
    const tempRiseC = wasteHeatJ / (coolantG * 4.2);
    const shotsToBoil = tempRiseC > 0 ? Math.max(1, Math.floor(80 / tempRiseC)) : 999;
    const exactRec = sq(E * 0.735) / g3Str;
    rows.push(
      {
        type: 'data',
        label: 'Projectile',
        value: `mass ${r(pm, 2)} g, ${r(vel, 0)} m/s, ${vel > 4500 && v.env === 0 ? 'melts in air' : 'ok'}${v.largeBore ? ' (large-bore exp)' : ''}`,
      },
      {
        type: 'data',
        label: 'Railgun ammo cost',
        value: `${r(rAmmoCost, 2)} Cr/rd${v.coilgun ? ' (Coilgun ×4, silent / zero rail erosion)' : ''}`,
      },
      {
        type: 'data',
        label: `3G3 Exact Recoil (3G3 STR ${g3Str} / CORPS ${v.str || 4})`,
        value: `−${5 * Math.round(exactRec)}% (exact √(0.735E)/STR = ${r(exactRec, 2)}; DV/STR = ${r(DV / g3Str, 2)})`,
      },
      {
        type: 'data',
        label: 'Accelerator Cooling (3G3 p. 65)',
        value: `${massFmt(coolantG)} water coolant (20% accel) · +${r(tempRiseC, 2)}°C/shot (~${shotsToBoil >= 999 ? '∞' : shotsToBoil} shots to boil from 20°C)`,
      }
    );
  }
  if (k === 'plasma') {
    rows.push({
      type: 'data',
      label: `Plasma Bolt Recoil (3G3 STR ${g3Str} / CORPS ${v.str || 4})`,
      value: `−${5 * Math.round(DV / g3Str)}% (full kinetic recoil)`,
    });
  }
  if ((k === 'laser' || k === 'pb') && v.stun) {
    rows.push({ type: 'data', label: 'Stunner DV (RC 1)', value: `${r(sq(E * 0.735), 1)} non-lethal shock` });
  }
  if (k === 'pb') {
    rows.push({
      type: 'data',
      label: 'Radiation exposure',
      value: `${r(DV * 0.01, 2)} rads adjacent to beam`,
    });
  }
  if (k === 'maser') {
    rows.push({
      type: 'data',
      label: 'Maser properties',
      value: 'Damage RC always 1; penetrates non-metallic armor; blocked by conductive metal foil',
    });
  }

  rows.push(
    { type: 'section', label: 'Weapon Hardware' },
    {
      type: 'data',
      label: C.name,
      value: `${massFmt(tm)}, ${r(len, 1)} cm${nb > 1 ? ` (${nb} tubes)` : ''}${v.lenPct ? ` (${signed(v.lenPct)}%)` : ''}${f ? ` (${k === 'rail' ? 'take-down' : 'folded'} ${f}×)` : ''}`,
    },
    { type: 'data', label: 'Receiver', value: k === 'rail' ? `${massFmt(rec)} (${r(recL, 1)} cm)` : '–' },
    { type: 'data', label: 'Unloaded / loaded mass', value: `${massFmt(un)} / ${massFmt(loaded)}` },
    {
      type: 'data',
      label: 'Total length / 3G3 bulk',
      value: `${r(wl, 0)} cm / ${bk.sz}/${bk.L}${v.bpup ? ' (bullpup)' : ''}`,
    },
    {
      type: 'data',
      label: 'Range Class (aim / damage)',
      value: `${aim}/${dam}${aimRaw > aim ? ` (raw ${aimRaw}, capped)` : ''}${k === 'rail' || k === 'plasma' ? '' : ' (+4 to hit d20)'}`,
    },
    { type: 'data', label: 'Inherent Accuracy', value: `${iaV} (base ${ib}${nb > 1 ? ', −1 multi-barrel' : ''})` },
    { type: 'data', label: '3G3 Initiative', value: signed(ini) },
    { type: 'data', label: '3G3 AV / BP', value: `${av} / ${bk.bp}` },
    {
      type: 'data',
      label: 'ROF',
      value: v.cont && k !== 'rail' ? `${10 * nb}/s (continuous beam)` : `${r(rof, 2)} per sec`,
    },
    { type: 'data', label: 'Malfunction class', value: `${ROWS[relRow]} (electrical)` },
    { type: 'section', label: 'Cost' },
    { type: 'data', label: 'Weapon cost', value: `${r(cost, 0)} Cr` }
  );

  if (v.solar) {
    const area = 10 * wl * (d / 10);
    rows.push({
      type: 'data',
      label: 'Max solar panel',
      value: `${r(area, 0)} cm² (${massFmt(area)}, ${r(area * 0.01 * (TL >= 14 ? 4 : TL >= 12 ? 3 : TL >= 10 ? 2 : 1), 1)} J/s)`,
    });
  }
  if (gy) {
    rows.push({
      type: 'data',
      label: 'Gyrostabilizer',
      value: `${massFmt(gy)}, ≥${r(gy / 100, 1)} J/s, warm-up ${r(sq(gy), 0)} s, Init −1`,
    });
  }
  if (
    lsG > 0 ||
    scG > 0 ||
    visG > 0 ||
    v.nightSights ||
    v.aimLight ||
    v.bipod ||
    foldStkG > 0 ||
    v.gunsmith ||
    smartG > 0 ||
    heatSensG > 0 ||
    fgActive ||
    focusActive ||
    semiActive ||
    dispLvl > 0
  ) {
    const accParts: string[] = [];
    if (scG > 0) accParts.push(`Scope (${massFmt(scG)}, ${v.sc} Cr)`);
    if (visG > 0) accParts.push(visOpt[1]);
    if (lsG > 0) accParts.push(`Laser Sight (${massFmt(lsG)}, 300 Cr)`);
    if (v.nightSights) accParts.push('Tritium Sights (+75 Cr)');
    if (v.aimLight) accParts.push('Aiming Light (200g, +100 Cr)');
    if (v.bipod) accParts.push('Folding Bipod (400g, +100 Cr)');
    if (foldStkG > 0) accParts.push(`Folding Stock (folded ${r(Math.max(10, wl - 30), 0)} cm)`);
    if (v.gunsmith) accParts.push('Custom Tuning (+20% Cr, −1 rel)');
    if (smartG > 0) accParts.push('Smartgun HUD (+250g, +1 RM, −1 rec)');
    if (heatSensG > 0) accParts.push('Heat Sensor (+3 smart sensor, 500g, 100 Cr)');
    if (fgActive) accParts.push(`${fgOpt[1]}`);
    if (focusActive) accParts.push(`Focusing Optics (sensor ${massFmt(focusSensorG)}, +${r(focusSensorCost, 0)} Cr)`);
    if (semiActive) accParts.push('Semiconductor Array (TL11+, inherent adj output ×1.1)');
    if (dispLvl > 0) accParts.push(`Disposable Lv${dispLvl} (~${[0, 50, 12, 3][dispLvl]} safe shots)`);
    rows.push({ type: 'data', label: 'Sights & Enhancements', value: accParts.join(' · ') });
  }

  rows.push(...cRes.rows);
  rows.push(
    ...buildCraftingBugRows({
      massKg: loaded / 1000,
      tl: TL,
      costCr: cost,
      complexity: 'complex',
      cuttingEdge: TL >= 14 || k === 'plasma' || k === 'pb',
    })
  );

  const labelKind =
    k === 'laser'
      ? 'Laser'
      : k === 'pb'
        ? 'Particle Beam'
        : k === 'maser'
          ? 'Maser'
          : k === 'plasma'
            ? 'Plasma'
            : 'Railgun';
  const outliers = weaponOutliers({
    tl: TL,
    dvC: cRes.dvC,
    vel,
    loadedKg: loaded / 1000,
    sz: v.sz,
    cost,
    rof,
    kind: k,
  });
  return {
    title: `${labelKind} · ${r(d, 1)}mm (TL${TL})`,
    hud: {
      dv3: `${r(DV, 0)}`,
      dvc: `${cRes.dvC}`,
      rc: `${aim}/${dam}`,
      rm: `RM ${cRes.rm} · ${cRes.effR}m`,
      mass: massFmt(loaded),
      sz: `${bk.sz}/${bk.L} · CORPS ${cRes.szC}`,
      ini: `${signed(ini)} / ${signed(cRes.iniC)}`,
      rof: `${r(rof, 1)}/s · ${n}${['i', 'c', 'e'][v.mag]}`,
      cost: `${r(cost, 0)} Cr`,
      relRow,
      effRangeM: cRes.effR,
      visual: {
        kind: 'energy',
        energyKind: k,
        barrelCm: len,
        receiverCm: Math.max(12, recL || len * 0.35),
        stockCm: stockAdd,
        magType: ['I', 'C', 'E'][v.mag],
        hasScope: scG > 0 || visG > 0,
        hasLaser: lsG > 0,
        hasBipod: Boolean(v.bipod),
        folds: f,
        bullpup: v.bpup,
      },
    },
    rows,
    outliers,
    debug: {
      mode: 'energy',
      input: v,
      derived: {
        eff: r(ef, 3),
        minDiamMm: r(dmin, 2),
        diamMm: r(d, 2),
        dv3G3: r(DV, 2),
        dvCorps: cRes.dvC,
        storagePerShotJ: r(stor, 1),
        storageMassPerShotG: r(sm, 2),
        unloadedG: r(un, 1),
        loadedG: r(loaded, 1),
        extraClipMassKg: r(v.mag > 0 ? (pw * ml[0] + projT) / 1000 : 0, 3),
        roundMassG: r(n > 0 ? (pw + projT) / n : 0, 2),
        velMs: r(vel, 1),
        corpsRm: cRes.rm,
        corpsSize: cRes.szC,
        corpsIni: cRes.iniC,
        corpsAv: cRes.avC,
        effRangeM: cRes.effR,
        rofStr: `${r(rof, 1)}`,
        clipCode: `${n}${['i', 'c', 'e'][v.mag]}`,
        costCr: r(cost, 0),
      },
    },
  };
}

export type MeleeDamageModeType = 'auto' | 'cut' | 'puncture' | 'blunt' | 'entangle';

export interface MeleeInput {
  tl: number;
  len: number;
  m: number;
  k1: number;
  k2: number;
  dmgType1?: MeleeDamageModeType;
  dmgType2?: MeleeDamageModeType;
  conc: number;
  qual: number;
  tld: number;
  en: number; // 0=none, 1=stun, 2=vibroblade, 3=monofilament (TL13+), 4=thermal/plasma (TL14+)
  wood: boolean;
  str?: number; // User STR for total melee DV, throw range, and 1H/2H handedness check
  strSystem?: 'corps' | 'spacetime'; // Which system STR scale to evaluate (CORPS avg 5 vs SpaceTime/TL avg 10)
  thrown?: boolean; // Balanced for throwing
  parry?: boolean; // Optional custom / Defensive Guard (+1 Parry)
  useTwoHanded?: boolean; // Apply 3G3 p. 67 ×1.5 DV & +1 3G3 Init when using a 1H-capable weapon 2H
  useOneHanded?: boolean; // Apply 1H wield when a 2H (Normal) weapon is unlocked by high character STR
  allHaftAv?: boolean; // 3G3 pp. 67, 79, 82: All-haft / improvised ×0.25 AV (defaults on for K=5)
  avBpTrade?: number; // 3G3 p. 67: Trade AV ↔ BP 1-for-1 (positive = +AV / -BP, negative = -AV / +BP)
}

export const DEFAULT_MELEE: MeleeInput = {
  tl: 5,
  len: 90,
  m: 1.6,
  k1: 4,
  k2: -1,
  dmgType1: 'auto',
  dmgType2: 'auto',
  conc: 1,
  qual: 1,
  tld: 0,
  en: 0,
  wood: false,
  str: 5,
  strSystem: 'corps',
  thrown: false,
  parry: false,
  useTwoHanded: false,
  useOneHanded: false,
  allHaftAv: false,
  avBpTrade: 0,
};

function resolveMeleeModeDmgType(
  explicit: MeleeDamageModeType | undefined,
  kIdx: number
): 'cut' | 'puncture' | 'blunt' | 'entangle' {
  if (explicit && explicit !== 'auto') return explicit;
  if (kIdx === 0) return 'entangle';
  if (kIdx === 1) return 'blunt';
  if (kIdx === 2) return 'puncture';
  return 'cut';
}

function meleeDmgTypeLabel(t: 'cut' | 'puncture' | 'blunt' | 'entangle'): string {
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

function meleeInitMultiplier(t: 'cut' | 'puncture' | 'blunt' | 'entangle'): number {
  return t === 'puncture' ? 10 : 20;
}

function meleeConvSummary(dv: number): string {
  const ms = Math.round(dv / 4) - 1;
  const avgStrDv = Math.max(0, 1 + ms);
  return `TimeLords ${r(dv, 0)} · CORPS ${signed(ms)} (DV ${avgStrDv} @ avg STR) · GURPS avg ${r(0.26 * Math.pow(dv, 1.12), 1)} · Hero avg ${r(8.37 * log10(Math.max(1, dv)) - 6.5, 1)} · MasterBook ${r(8.3 * Math.pow(dv, 0.25), 0)} · Trav. pen ${Math.max(0, Math.floor(Math.pow(dv, 0.43) - 1))} · TNE ${tneDmg(dv)}`;
}

export function calcMelee(v: MeleeInput): CalcResult {
  const K = [3, 5, 7, 8, 9];
  const kv = K[v.k1] || 8;
  const rows: OutputRow[] = [];
  if (v.len <= 0 || v.m <= 0) {
    return { title: 'Melee', rows: [{ type: 'error', message: 'Enter length (cm) and mass (kg) > 0.' }] };
  }
  // 3G3 p. 67: Locations = ceil(lengthCm / 15), massXLocs = massKg * Locations
  const loc = Math.max(1, Math.ceil(v.len / 15));
  const mx = v.m * loc;
  const dvCalc = (a: number) => Math.round(Math.pow(mx, 0.25) * a);
  const monoBonus = v.en === 3 ? 6 : v.en === 4 ? 9 : 0;
  const d1 = dvCalc(kv) + monoBonus;
  const hasSecondary = v.k2 >= 0;
  const d2 = hasSecondary ? dvCalc(K[v.k2]) + monoBonus : null;

  const mode1Type = resolveMeleeModeDmgType(v.dmgType1, v.k1);
  const mode2Type = hasSecondary ? resolveMeleeModeDmgType(v.dmgType2, v.k2) : null;
  const mode1Label = meleeDmgTypeLabel(mode1Type);
  const mode2Label = mode2Type ? meleeDmgTypeLabel(mode2Type) : null;
  const modeLabels = mode2Label ? `${mode1Label} / ${mode2Label}` : mode1Label;

  // 3G3 pp. 67, 79, 82: Full AV vs All-haft / Improvised (×0.25, min 2 in 3G3; ceil(base_cAv * 0.25) in CORPS)
  // Plus 3G3 p. 67 1-for-1 AV ↔ BP trade (min AV 2, min BP 1)
  const isAllHaftAv = v.allHaftAv !== undefined ? Boolean(v.allHaftAv) : v.k1 === 1;
  const rawBaseAv = Math.max(2, Math.ceil((v.m / Math.max(0.3, v.len / 100)) * 3 * sq(v.tl)));
  const rawBp = v.m * 5;
  const requestedTrade = Math.round(v.avBpTrade || 0);
  const maxPosTrade = Math.max(0, Math.floor(rawBp - 1));
  const maxNegTrade = -Math.max(0, rawBaseAv - 2);
  const trade = Math.max(maxNegTrade, Math.min(maxPosTrade, requestedTrade));
  const baseAv = Math.max(2, rawBaseAv + trade);
  const av = isAllHaftAv ? Math.max(2, Math.ceil(baseAv * 0.25)) : baseAv;
  const bp = Math.max(1, rawBp - trade);

  // 3G3 pp. 67–68: Independent mode Initiative (×20 Cut/Blunt/Entangle, ×10 Thrust/Puncture, ×5 Thrown)
  const im1 = meleeInitMultiplier(mode1Type);
  const ini1 = initOf(v.m * loc * im1) - v.conc;
  const im2 = mode2Type ? meleeInitMultiplier(mode2Type) : null;
  const ini2 = im2 !== null ? initOf(v.m * loc * im2) - v.conc : null;
  const thrownIni3 = initOf(v.m * loc * 5) - v.conc;
  const thrownIniC = Math.ceil(thrownIni3 / 2);

  // 3G3 p. 67 Base human 1H thresholds: <8 unbalanced (K9)/lash (K3), <10 balanced (K8)/improvised (K5), <12 thrusting (K7)
  const baseLimit = [8, 10, 12, 10, 8][v.k1] || 8;
  const oneH = mx < baseLimit;
  const baseHandedness: '1H (Normal)' | '2H (Normal)' = oneH ? '1H (Normal)' : '2H (Normal)';
  const strSystem: 'corps' | 'spacetime' = v.strSystem === 'spacetime' ? 'spacetime' : 'corps';
  const normStr = strSystem === 'spacetime' ? 10 : 5;
  const checkStr = Math.max(1, Math.round(v.str ?? normStr));
  const corpsUserStr = strSystem === 'spacetime' ? Math.max(1, Math.round(checkStr / 2)) : checkStr;
  const strLimit = baseLimit * Math.pow(checkStr / normStr, 2);
  const reqStr1H = Math.max(1, Math.ceil(normStr * Math.sqrt(Math.max(0.01, mx) / baseLimit)));
  const oneHUnlocked = !oneH && checkStr > normStr && mx < strLimit;
  const weakRequires2H = oneH && mx >= strLimit;
  const using1HOverride = oneHUnlocked && Boolean(v.useOneHanded);
  const using2HBonus = oneH && !weakRequires2H && Boolean(v.useTwoHanded);

  const iaM = v.qual === 0 ? 0 : v.qual === 1 ? 1 : 2;
  const tlM = v.tld >= 0 ? Math.pow(v.tld + 1, 2) : 1 / Math.pow(Math.abs(v.tld) + 1, 2);
  const mx2 = Math.max(d1, d2 || 0);
  const enM = v.en === 4 ? 10 : v.en === 3 ? 8 : v.en > 0 ? 4 : 1;
  const cost = mx2 * mx2 * tlM * enM * (v.qual === 2 ? 4 : 1) * (v.parry ? 1.25 : 1) * (v.thrown ? 1.15 : 1);
  const bk = bulk(v.m * 1000, v.len, v.tl, [5, 4, 3, 2]);

  // CORPS p. 45 / 3G3 p. 82: Melee DV adds weapon modifier Math.round(3g3Dv / 4) - 1 to Punch/STR base damage floor((STR + 2) / 4)
  const basePunchDv = Math.floor((corpsUserStr + 2) / 4);
  const activeD1 = using2HBonus ? Math.round(d1 * 1.5) : d1;
  const activeD2 = d2 !== null ? (using2HBonus ? Math.round(d2 * 1.5) : d2) : null;
  const sb1Base = Math.round(d1 / 4) - 1;
  const sb1TwoH = oneH ? Math.round((d1 * 1.5) / 4) - 1 : sb1Base;
  const sb1 = Math.round(activeD1 / 4) - 1;
  const sb2 = activeD2 !== null ? Math.round(activeD2 / 4) - 1 : null;
  const dualSbStr = sb2 !== null ? `${signed(sb1)}/${signed(sb2)}` : signed(sb1);
  const sb = Math.round(mx2 / 4) - 1;
  const sb2H = oneH ? Math.round((mx2 * 1.5) / 4) - 1 : sb;
  const minStr = reqStr1H;
  const totalCorpsDv1H = Math.max(0, basePunchDv + sb1Base);
  const totalCorpsDv2H = oneH ? Math.max(0, basePunchDv + sb1TwoH) : totalCorpsDv1H;
  const activeTotalCorpsDv1 = Math.max(0, basePunchDv + sb1);
  const activeTotalCorpsDv2 = sb2 !== null ? Math.max(0, basePunchDv + sb2) : null;
  const activeSb = sb1;
  const activeTotalCorpsDv = activeTotalCorpsDv1;

  const cSize = csize(bk.sz, bk.L, v.m / bk.L) + (v.wood ? 2 : 0);
  const baseCAv = Math.ceil((baseAv * 2) / 3);
  const cAv = isAllHaftAv ? Math.max(1, Math.ceil(baseCAv * 0.25)) : baseCAv;
  const cLen = v.len <= 15 ? 1 : v.len <= 25 ? 2 : v.len <= 50 ? 3 : v.len <= 100 ? 4 : v.len <= 200 ? 5 : 6;
  const effIni1 = using2HBonus ? ini1 + 1 : ini1;
  const effIni2 = ini2 !== null ? (using2HBonus ? ini2 + 1 : ini2) : null;
  const effIni = effIni1;
  // 3G3 v1.1 p. 80: Halve Initiative rounding towards better (higher)
  const cIni1 = Math.ceil(effIni1 / 2);
  const cIni2 = effIni2 !== null ? Math.ceil(effIni2 / 2) : null;
  const cIni = cIni1;
  const effIniSummary = effIni2 !== null ? `${signed(effIni1)}/${signed(effIni2)}` : signed(effIni1);
  const cIniSummary = cIni2 !== null ? `${signed(cIni1)}/${signed(cIni2)}` : signed(cIni1);

  const av3g3Str = isAllHaftAv
    ? `${av} (all-haft / improvised ×0.25 of ${baseAv}, min 2${trade !== 0 ? `, AV↔BP ${signed(trade)}` : ''})`
    : v.k1 === 4
      ? `${av} (head ×1.5 / haft ×0.5${trade !== 0 ? `, AV↔BP ${signed(trade)}` : ''})`
      : v.qual === 0
        ? `${av} (tool: head ×1.5 / haft ×0.25${trade !== 0 ? `, AV↔BP ${signed(trade)}` : ''})`
        : `${av} (full reinforced blade/body${trade !== 0 ? `, AV↔BP ${signed(trade)}` : ''})`;

  const avStr = isAllHaftAv
    ? `${cAv} (all-haft / improvised ×0.25 of ${baseCAv})`
    : v.k1 === 4
      ? `${Math.ceil(baseCAv * 1.5)}/${Math.ceil(baseCAv * 0.5)} (head/haft)`
      : v.qual === 0
        ? `${Math.ceil(baseCAv * 1.5)}/${Math.ceil(baseCAv * 0.25)} (tool head/haft)`
        : `${cAv} (full reinforced blade/body)`;

  const throwMaxM = v.thrown ? Math.max(3, Math.round((corpsUserStr * 5) / Math.pow(Math.max(0.2, v.m), 0.6))) : 0;
  const throwRm = v.thrown ? (v.m <= 0.5 ? 1 : 0) + (v.qual === 2 ? 1 : 0) : 0;

  const fmtModOp = (n: number) => (n >= 0 ? `+ ${n}` : `− ${Math.abs(n)}`);
  const corpsDvDisplay =
    sb2 !== null && activeTotalCorpsDv2 !== null
      ? `Base ${basePunchDv} (CORPS STR ${corpsUserStr}) · ${mode1Label} ${fmtModOp(sb1)} = DV ${activeTotalCorpsDv1} / ${mode2Label} ${fmtModOp(sb2)} = DV ${activeTotalCorpsDv2}${using2HBonus ? ' (2H active)' : ''}`
      : !oneH
        ? `Base ${basePunchDv} (CORPS STR ${corpsUserStr}) ${fmtModOp(sb1)} = DV ${activeTotalCorpsDv1}`
        : using2HBonus
          ? `Base ${basePunchDv} (CORPS STR ${corpsUserStr}) ${fmtModOp(sb1TwoH)} = DV ${totalCorpsDv2H} (2H active; 1H: ${signed(sb1Base)} = DV ${totalCorpsDv1H})`
          : `Base ${basePunchDv} (CORPS STR ${corpsUserStr}) ${fmtModOp(sb1Base)} = DV ${totalCorpsDv1H} (1H) / ${signed(sb1TwoH)} = DV ${totalCorpsDv2H} (2H)`;

  const corpsDamageTypeStr =
    v.en === 4
      ? `Lethal (Thermal · ${modeLabels}, ½ non-hardened AV)`
      : v.en === 2 || v.en === 3
        ? `Lethal (AP · ${modeLabels}, ½ target AV)`
        : mode1Type === 'blunt' && (!mode2Type || mode2Type === 'blunt')
          ? `Combination (${modeLabels})`
          : `Lethal (${modeLabels})`;

  const meleeHandsStr = !oneH
    ? using1HOverride
      ? '1H (STR Unlocked · 2H Normal)'
      : '2H (Normal)'
    : weakRequires2H
      ? '2H (Req. for STR)'
      : using2HBonus
        ? '2H (1H-capable)'
        : '1H (Normal)';

  if (v.en === 3 && v.tl < 13) rows.push({ type: 'error', message: 'Monofilament / molecular blades normally require TL 13+.' });
  if (v.en === 4 && v.tl < 14) rows.push({ type: 'error', message: 'Thermal / plasma blades normally require TL 14+.' });
  if (weakRequires2H) {
    rows.push({
      type: 'error',
      message: `Requires 2H for ${strSystem === 'spacetime' ? 'SpaceTime' : 'CORPS'} STR ${checkStr} (M×Locs ${r(mx, 1)} ≥ limit ${r(strLimit, 1)}; needs STR ${reqStr1H} for 1H).`,
    });
  }

  rows.push(
    { type: 'section', label: '3G3 Melee Stats' },
    {
      type: 'data',
      label: `Primary DV (${mode1Label})`,
      value: using2HBonus
        ? `${activeD1} (1H: ${d1} ×1.5) → ${meleeConvSummary(activeD1)}`
        : `${d1} → ${meleeConvSummary(d1)}`,
    }
  );
  if (d2 !== null && activeD2 !== null && mode2Label) {
    rows.push({
      type: 'data',
      label: `Secondary DV (${mode2Label})`,
      value: using2HBonus
        ? `${activeD2} (1H: ${d2} ×1.5) → ${meleeConvSummary(activeD2)}`
        : `${d2} → ${meleeConvSummary(d2)}`,
    });
  }
  rows.push(
    {
      type: 'data',
      label: 'Base Handedness & STR Check (3G3 p. 67)',
      value: `${baseHandedness} · Locs ${loc}, M×L ${r(mx, 1)} (Normal lim ${baseLimit}) · ${
        !oneH
          ? oneHUnlocked
            ? `1H Unlocked at ${strSystem === 'spacetime' ? 'ST' : 'CORPS'} STR ${checkStr} (limit ${r(strLimit, 1)})${using1HOverride ? ' — Wielded 1H' : ' — Wielded 2H'}`
            : `2H Only — Requires ${strSystem === 'spacetime' ? 'SpaceTime' : 'CORPS'} STR ${reqStr1H} for 1-handed use`
          : weakRequires2H
            ? `Requires 2H for STR ${checkStr} (Needs STR ${reqStr1H} for 1H)`
            : using2HBonus
              ? 'Used 2H (×1.5 DV & +1 3G3 Init active)'
              : '1H Normal (×1.5 DV & +1 3G3 Init if used 2H)'
      }`,
    },
    { type: 'data', label: 'Inherent Accuracy', value: `+${iaM}${v.parry ? ' · Optional Defensive Guard (+1 Parry)' : ''}` },
    { type: 'data', label: '3G3 Armor Value', value: av3g3Str },
    { type: 'data', label: '3G3 Body Points', value: `${r(bp, 1)}` },
    {
      type: 'data',
      label: hasSecondary ? `3G3 Initiative (${modeLabels})` : '3G3 Initiative',
      value: using2HBonus ? `${effIniSummary} (base ${ini2 !== null ? `${signed(ini1)}/${signed(ini2)}` : signed(ini1)} + 1 for 2H)` : effIniSummary,
    }
  );
  if (v.en === 1) {
    rows.push({ type: 'data', label: 'Energy-enhanced: Stun', value: 'Separate 1.0 cm stun beam DV by battery charge (non-lethal)' });
  }
  if (v.en === 2) {
    rows.push({
      type: 'data',
      label: 'Energy-enhanced: Vibroblade',
      value: 'Continuous power; counts as AP (halves AV) without reduced tissue damage',
    });
  }
  if (v.en === 3) {
    rows.push({
      type: 'data',
      label: 'Energy-enhanced: Monofilament Edge (TL13+)',
      value: 'Molecular edge: +2 CORPS DV (included), halves target AV, ×8 cost',
    });
  }
  if (v.en === 4) {
    rows.push({
      type: 'data',
      label: 'Energy-enhanced: Thermal / Plasma Edge (TL14+)',
      value: 'Superheated cutting field: +3 CORPS DV (included), halves non-hardened AV, ignites flammables, ×10 cost',
    });
  }
  if (v.thrown) {
    rows.push({
      type: 'data',
      label: `Thrown Profile (CORPS STR ${corpsUserStr}, 3G3 p. 68)`,
      value: `Balanced throw · Thrown Init ${signed(thrownIni3)} (CORPS ${signed(thrownIniC)}, ×5 mass factor) · CORPS RM ${throwRm} · Max Throw ~${throwMaxM} m`,
    });
  }
  rows.push({
    type: 'data',
    label: '3G3 STR Scaling (p. 68)',
    value: `3G3 melee DV scales by √(user lift / avg lift) for non-human or superhuman STR`,
  });
  rows.push(
    { type: 'section', label: 'CORPS Conversion' },
    {
      type: 'data',
      label: 'Damage type',
      value: corpsDamageTypeStr,
    },
    {
      type: 'data',
      label: `CORPS DV (at CORPS STR ${corpsUserStr})`,
      value: corpsDvDisplay,
      accent: true,
    },
    {
      type: 'data',
      label: 'CORPS Melee Skill Mod (3G3 p. 82)',
      value: `${signed(iaM - 1)} (3G3 IA +${iaM}, +1 per 2 IA = ${signed(Math.floor(iaM / 2))})${v.parry ? ' · +1 optional Defensive Guard' : ''}`,
      accent: true,
    },
    {
      type: 'data',
      label: hasSecondary ? `CORPS Initiative (${modeLabels})` : 'CORPS Initiative',
      value: `${cIniSummary}${using2HBonus ? ' (2H grip)' : ''}`,
      accent: true,
    },
    { type: 'data', label: 'Reach / Length class', value: `${r(v.len / 100, 2)} m (Length ${cLen})` },
    { type: 'data', label: 'CORPS Size', value: `${cSize}${v.wood ? ' (wood +2)' : ''}` },
    { type: 'data', label: 'CORPS Armor Value', value: avStr },
    { type: 'data', label: 'Tech Level', value: `${v.tl}` },
    { type: 'data', label: 'Cost (highest DV²)', value: `${r(cost, 0)} Cr` }
  );
  rows.push(
    ...buildCraftingBugRows({
      massKg: v.m,
      tl: v.tl,
      costCr: cost,
      complexity: v.en > 0 ? 'normal' : 'non_mech',
      cuttingEdge: v.en >= 3,
    })
  );

  const meleeOutliers: string[] = [];
  if (v.m > 12) meleeOutliers.push(`Very heavy melee weapon (${r(v.m, 1)} kg): Exceeds typical human combat weapon mass (typically 0.5–4 kg).`);
  if (mx2 >= 30) meleeOutliers.push(`High melee DV (3G3 ${mx2}, CORPS Base${signed(sb)}): Superhuman / powered-armor melee weapon class.`);
  if (v.len > 400) meleeOutliers.push(`Extreme reach (${r(v.len / 100, 1)} m): Pike / lance / giant-scale weapon length.`);

  return {
    title: `Melee · ${KO_OPTS[v.k1][1]}${hasSecondary ? ` / ${KO_OPTS[v.k2][1]}` : ''} (TL${v.tl})`,
    hud: {
      dv3: activeD2 !== null ? `${activeD1}/${activeD2}` : `${activeD1}`,
      dvc:
        sb2 !== null && activeTotalCorpsDv2 !== null
          ? `${dualSbStr} (DV ${activeTotalCorpsDv1}/${activeTotalCorpsDv2})`
          : `${signed(sb1)} (DV ${activeTotalCorpsDv1})`,
      rc: `Len ${cLen}`,
      rm: `${!oneH ? (using1HOverride ? '2H→1H*' : '2H') : weakRequires2H ? '1H→2H!' : using2HBonus ? '1H→2H' : '1H'} · Skill ${signed(iaM - 1)}`,
      mass: `${r(v.m, 2)} kg`,
      sz: `CORPS Size ${cSize}`,
      ini: `${effIniSummary} / ${cIniSummary}`,
      rof: v.thrown ? `Melee / Thrown ${throwMaxM}m` : hasSecondary ? modeLabels : 'Melee',
      cost: `${r(cost, 0)} Cr`,
      visual: {
        kind: 'melee',
        barrelCm: v.len,
        receiverCm: 0,
        stockCm: 0,
        meleeType: v.k1,
        meleeBalance: v.conc,
        meleeLengthCm: v.len,
      },
    },
    rows,
    outliers: meleeOutliers,
    debug: {
      mode: 'melee',
      input: v,
      derived: {
        d1,
        d2,
        activeD1,
        activeD2,
        hasSecondary,
        modeLabels,
        basePunchDv,
        sb,
        sb1,
        sb2,
        dualSbStr,
        sb2H,
        activeSb,
        totalCorpsDv1H,
        totalCorpsDv2H,
        activeTotalCorpsDv,
        activeTotalCorpsDv1,
        activeTotalCorpsDv2,
        oneH,
        baseHandedness,
        oneHUnlocked,
        weakRequires2H,
        using1HOverride,
        using2HBonus,
        reqStr1H,
        strLimit,
        isAllHaftAv,
        baseAv,
        av,
        baseCAv,
        cAv,
        bp,
        ini: ini1,
        ini1,
        ini2,
        effIni,
        effIni1,
        effIni2,
        effIniSummary,
        cIni,
        cIni1,
        cIni2,
        cIniSummary,
        cSize,
        cLen,
        meleeHands: meleeHandsStr,
        meleeSkillMod: iaM - 1,
        damageType: corpsDamageTypeStr,
        throwMaxM,
        throwRm,
        costCr: r(cost, 0),
      },
    },
  };
}

export interface SpecialInput {
  mode: 'sg' | 'sb' | 'hp' | 'gd' | 'rk' | 'ar';
  tl: number;
  se: number;
  bo: number;
  slw: number;
  pd: number;
  pt: number;
  ps: number;
  pk: number;
  pv: number;
  pvd: number;
  nf: number;
  fd: number;
  gb: number;
  gt: number;
  gr: number;
  gdv: number;
  gc: boolean;
  gk: boolean;
  rd: number;
  rlw: number;
  rp: number;
  rw: number;
  rkTorp: boolean;
  rkTwoStage: boolean;
  rkFlare: boolean;
  sgChoke?: number; // 0=Cylinder, 1=Improved, 2=Modified, 3=Full
  arType: number; // 0=Bow, 1=Crossbow, 2=Torsion, 3=Counterweight, 4=Compound, 5=Sling/Atlatl
  arDrawKg: number;
  arAct: string;
  arHead?: number; // 0=Standard, 1=Bodkin AP, 2=Broadhead, 3=Blunt
  arMount?: 'none' | 'fixed' | 'moveable' | 'wheeled'; // 3G3 p. 37 accessory mount factor
  arCrew?: number; // 3G3 p. 37 crew count for reload time E / (crew * 150)
  gFuze?: 'contact' | 'proximity' | 'time'; // 3G3 p. 34 guided fuzes
}

export const DEFAULT_SPECIAL: SpecialInput = {
  mode: 'sg',
  tl: 11,
  se: 2000,
  bo: 18.5,
  slw: 2,
  pd: 5,
  pt: 0,
  ps: 7,
  pk: 0,
  pv: 50,
  pvd: 60,
  nf: 2500,
  fd: 2,
  gb: 4,
  gt: 0,
  gr: 500,
  gdv: 20,
  gc: false,
  gk: false,
  rd: 80,
  rlw: 3,
  rp: 400,
  rw: 200,
  rkTorp: false,
  rkTwoStage: false,
  rkFlare: false,
  sgChoke: 0,
  arType: 0,
  arDrawKg: 35,
  arAct: 'SS',
  arHead: 0,
  arMount: 'none',
  arCrew: 1,
  gFuze: 'contact',
};

const FR: [number, number][] = [
  [0, -2], [25, -1], [50, 0], [125, 1], [250, 2], [425, 3], [650, 4], [925, 5], [1250, 6], [1625, 7], [2050, 8], [2500, 9],
];
const fskill = (h: number) => {
  let s = -2;
  for (const [a, b] of FR) if (h >= a) s = b;
  return s;
};

export function calcSpecial(v: SpecialInput): CalcResult {
  const rows: OutputRow[] = [];
  const TL = v.tl;
  const pe = TL * 135;
  const m = v.mode;
  if (TL < 1 || TL > 19) return { title: 'Special', rows: [{ type: 'error', message: 'TL must be 1–19.' }] };

  if (m === 'sg' || m === 'sb') {
    const E = v.se;
    const bo = v.bo;
    if (E <= 0 || bo < 2) {
      return { title: 'Special', rows: [{ type: 'error', message: 'Enter slug energy > 0 and bore ≥ 2 mm.' }] };
    }
    const sv = pvol(bo, v.slw) / 1000;
    const sDV = sq((E * 0.735) / (bo / 10));
    const pd = v.pd;
    if (m === 'sg') {
      const fl = v.pt === 2;
      const pvv = pvol(pd, fl ? 10 : 1) / 1000;
      if (pd <= 0) return { title: 'Shotgun', rows: [{ type: 'error', message: 'Enter pellet diameter > 0.' }] };
      if (fl && pd * 10 > bo * v.slw) {
        return { title: 'Shotgun', rows: [{ type: 'error', message: 'Flechette is longer than the slug it replaces.' }] };
      }
      const cnt = Math.floor((sv * (pd > bo / 2 ? 0.5 : 0.75)) / pvv);
      if (cnt < 1) return { title: 'Shotgun', rows: [{ type: 'error', message: 'Pellets are too large for this bore.' }] };
      const pm = pvv * [11, 7, 7][v.pt];
      const Ep = E / cnt;
      const dv = sq((Ep * 0.735) / (pd / 10));
      const vel = sq(Ep / pm) * 44.84;
      const cb = cnt <= 4 ? -2 : cnt <= 9 ? -1 : cnt <= 16 ? 0 : cnt <= 25 ? 1 : cnt <= 36 ? 2 : cnt <= 49 ? 3 : cnt <= 64 ? 4 : cnt <= 81 ? 5 : 6;
      const chokeIdx = Math.max(0, Math.min(3, Math.round(v.sgChoke || 0)));
      const chokeMult = [1.0, 1.25, 1.5, 1.8][chokeIdx];
      const chokeLabel = ['Cylinder (×1.0)', 'Improved Cyl. (×1.25)', 'Modified (×1.5)', 'Full Choke (×1.8)'][chokeIdx];
      const rngStr = [13, 20, 30, 40, 50, 70, 100].map((dist, idx) => `${Math.round(dist * chokeMult)}m ${[100, 95, 85, 70, 55, 30, 15][idx]}%`).join(', ');
      rows.push(
        { type: 'section', label: 'Shotgun / Multi-Projectile' },
        { type: 'data', label: 'Pellets', value: `${cnt} × ${r(pm, 3)} g, ${r(Ep, 1)} J each, ${r(vel, 0)} m/s` },
        { type: 'data', label: 'Pellet DV', value: `${r(dv, 1)}` },
        { type: 'data', label: 'Pellet RC (aim / damage)', value: `${rcVel(vel, fl ? 10 : 1)}/${rcDam(pm / (pd * pd))}` },
        { type: 'data', label: 'Buckshot class & choke', value: `${pvv >= 0.3 ? '#00' : pvv >= 0.23 ? '#1' : pvv >= 0.1 ? '#4' : 'birdshot'} · ${chokeLabel}` },
        { type: 'data', label: 'Full slug DV', value: `${r(sDV, 1)}` },
        { type: 'data', label: 'Inside 4 m', value: 'Slug DV × 4/range (max slug DV)' },
        { type: 'data', label: 'Hits in 80 cm circle', value: rngStr },
        { type: 'section', label: 'CORPS Conversion' },
        { type: 'data', label: 'CORPS per-pellet DV', value: `${Math.floor(dv / 3)} (${signed(cb)} pellet roll bonus, ${cnt} pellets)`, accent: true }
      );
    } else {
      if (pd < bo / 4 || pd >= bo) {
        return { title: 'Sabot', rows: [{ type: 'error', message: 'Penetrator diameter must be 25%–99% of bore.' }] };
      }
      const sab = Math.max(0, sv - (2 * pvol(pd, v.slw)) / 1000);
      const pen = (pvol(pd, 10) / 1000) * v.ps;
      const fr = pen / (sab + pen);
      const Ep = E * fr;
      const dv = sq((Ep * 0.735) / (pd / 10));
      const vel = sq(Ep / pen) * 44.84;
      rows.push(
        { type: 'section', label: 'Discarding Sabot' },
        { type: 'data', label: 'Sabot / penetrator mass', value: `${r(sab, 1)} g / ${r(pen, 1)} g` },
        { type: 'data', label: 'Penetrator energy / velocity', value: `${r(Ep, 0)} J (${r(fr * 100, 1)}%), ${r(vel, 0)} m/s` },
        { type: 'data', label: 'Penetrator DV', value: `${r(dv, 1)} (full-bore ${r(sDV, 1)})` },
        { type: 'data', label: 'RC (aim / damage)', value: `${rcVel(vel, 10)}/${rcDam(pen / (pd * pd))}` },
        { type: 'data', label: 'Ammo cost multiple', value: '×3.0' },
        { type: 'section', label: 'CORPS Conversion' },
        { type: 'data', label: 'CORPS DV', value: `${Math.floor(dv / 3)}`, accent: true }
      );
    }
  } else if (m === 'hp') {
    const vol = v.pv;
    if (vol <= 0) return { title: 'Payload', rows: [{ type: 'error', message: 'Enter filler volume (cc) > 0.' }] };
    const E = vol * pe;
    const k = v.pk;
    const dmin = (20 - TL) * (10 / TL) * 2;
    rows.push(
      { type: 'section', label: 'Warhead / Payload' },
      { type: 'data', label: 'Filler energy', value: `${r(E, 0)} J (sg 1) · Min reliable fuze diam ${r(dmin, 1)} mm` }
    );
    if (v.pvd > 0 && v.pvd < dmin) {
      rows.push({ type: 'data', label: 'Detonation warning (3G3 p. 23)', value: `Under ${r(dmin, 1)} mm min fuze diameter: 10% dud chance` });
    }
    if (k === 0 || k === 2) {
      const dv = sq(E / 40);
      rows.push(
        { type: 'data', label: 'Explosion DV (contact)', value: `${r(dv, 1)}` },
        { type: 'data', label: 'CORPS blast damage (DV/15)', value: `${Math.floor(dv / 15)}`, accent: true }
      );
    }
    if (k === 1) {
      const dv = sq(E * 5 * 0.735);
      const mx = v.pvd > 0 ? TL * v.pvd * Math.max(1, TL - 7) : 0;
      const finalDv = mx > 0 ? Math.min(dv, mx) : dv;
      rows.push(
        {
          type: 'data',
          label: 'Shaped charge DV (AP)',
          value: `${r(finalDv, 0)}${mx > 0 ? ` (capped at TL×mm×(TL−7) = ${r(mx, 0)})` : ' (enter charge diam for cap)'}`,
        },
        { type: 'data', label: 'CORPS DV (÷3, down)', value: `${Math.floor(finalDv / 3)}`, accent: true }
      );
    }
    if (k === 2 && v.nf > 0 && v.fd > 0) {
      const fdv = sq(((E / v.nf) * 0.735) / (v.fd / 10));
      rows.push(
        { type: 'data', label: 'Fragment DV', value: `${r(fdv, 1)} (irregular: range loss ×5)` },
        { type: 'data', label: 'Avg hits at 1 / 2 / 3 / 5 / 10 m', value: [1, 2, 3, 5, 10].map((x) => r(v.nf / (25 * x * x), 1)).join(' / ') },
        {
          type: 'data',
          label: 'CORPS frag DV / skill at 0 m',
          value: `${Math.floor(Math.floor(fdv / 3) / 2)} / ${fskill(v.nf)} (−1 each per range step)`,
          accent: true,
        }
      );
    }
    if (k === 3) {
      const R = Math.pow(vol, 0.33);
      rows.push(
        { type: 'data', label: 'Radius (×1 effect)', value: `${r(R, 1)} m` },
        { type: 'data', label: 'Double effect within', value: `${r(R / 2, 1)} m` },
        { type: 'data', label: 'Half effect out to', value: `${r(R * 2, 1)} m` },
        { type: 'data', label: 'Spread', value: 'Burst charge: instant; burning: ~1 m/s' }
      );
    }
    if (k === 4) {
      const burnR = Math.max(0.5, Math.pow(vol, 0.33) * 0.65);
      const burnDur = Math.max(5, Math.round(Math.sqrt(vol) * 4));
      const burnDv = Math.max(1, Math.round(Math.pow(vol * TL, 0.28)));
      rows.push(
        { type: 'data', label: 'Incendiary / Thermite Radius', value: `${r(burnR, 1)} m fiery splash (burns ~${burnDur} s)` },
        { type: 'data', label: 'CORPS Thermal Burn DV / turn', value: `DV ${burnDv}/turn (ignores soft armor; melts steel if thermite)`, accent: true }
      );
    }
    if (k === 5) {
      if (TL < 11) rows.push({ type: 'error', message: 'EMP / E-Bomb warheads normally require TL 11+.' });
      const empR = Math.max(2, Math.pow(vol, 0.38) * Math.max(1, TL - 9) * 1.5);
      const empPower = Math.max(2, Math.round(Math.log2(Math.max(1, vol)) + Math.max(0, TL - 10)));
      rows.push(
        { type: 'data', label: 'EMP / E-Bomb Pulse Radius', value: `${r(empR, 1)} m (unshielded electronics fried; −1 Diff/range step)` },
        { type: 'data', label: 'CORPS Electronic Disruption', value: `Rating ${empPower} vs Computer/Sensor/Comms (EMP-hardened +4 resistance)`, accent: true }
      );
    }
    if (k === 6) {
      // Official 3G3 p. 24 Self-Forging Warhead (EFP)
      const chargeD = v.pvd > 0 ? v.pvd : Math.max(10, Math.pow(vol, 1 / 3) * 10);
      const penD = Math.max(2, chargeD * 0.25);
      const efpE = E * 0.25;
      const penMass = (pvol(penD, 3) / 1000) * 7;
      const efpVel = sq(efpE / Math.max(0.1, penMass)) * 44.84;
      const efpDv = sq((efpE * 0.735) / (penD / 10));
      const damRc = rcDam(penMass / (penD * penD));
      rows.push(
        { type: 'data', label: 'Self-Forging Warhead (EFP, 3G3 p. 24)', value: `25% blast energy (${r(efpE, 0)} J) into ${r(penD, 1)} mm sg7 slug (${r(penMass, 1)} g @ ${r(efpVel, 0)} m/s)` },
        { type: 'data', label: 'EFP 3G3 DV & Range Class', value: `${r(efpDv, 1)} DV · Aim RC 1 / Damage RC ${damRc} (fires from standoff)` },
        { type: 'data', label: 'CORPS EFP DV (÷3, down)', value: `${Math.floor(efpDv / 3)} (AP penetrator)`, accent: true }
      );
    }
  } else if (m === 'gd') {
    if (TL < 9) return { title: 'Guided', rows: [{ type: 'error', message: 'Guided weapons require TL 9+.' }] };
    const b = v.gb;
    const t = v.gt;
    const base = (10000 / Math.pow(TL - 8, 3)) * Math.pow(4, (b - 2) / 2);
    const unit = Math.max(2, (v.gdv * v.gdv) / 10000 + 0.1);
    const gc = unit * Math.pow(3, b / 2);
    const mxR = Math.pow(TL - 8, 4) * 500;
    let vol = base;
    let txt = 'all in projectile';
    let cost = gc;
    if (t === 0) {
      const dbl = v.gr > 500 ? Math.ceil(Math.log2(v.gr / 500)) : 0;
      const pp = 10 + dbl * (20 - TL);
      vol = base * (1 + pp / 100);
      txt = `firer ${r(base, 0)} cc + projectile ${r((base * pp) / 100, 0)} cc (${pp}%)`;
      cost = gc * 1.3;
      if (v.gr > mxR) rows.push({ type: 'data', label: 'Range warning', value: `Exceeds max guided range ${r(mxR, 0)} m at TL${TL}` });
    }
    if (t === 2) {
      vol = base * 0.25 * (v.gc ? 2 : 1) * (v.gk ? 2 : 1);
      cost = gc * 4 * (v.gc ? 2 : 1) * (v.gk ? 2 : 1);
      txt = 'on weapon (25% vol, console/tracking doubling)';
    }
    const fuzeMode = v.gFuze || 'contact';
    const timeErrSec = Math.max(0, 7 - TL);
    const fuzeDesc =
      fuzeMode === 'proximity'
        ? 'Proximity Fuze (free on guided; +2 smart sensor on unguided; airburst on miss within lethal radius)'
        : fuzeMode === 'time'
          ? `Time Fuze (3G3 p. 34: ±${timeErrSec} s precision at TL${TL}; reliable airburst at TL7+)`
          : 'Contact / Impact Fuze (standard)';
    const corpsGSkill = Math.floor(b / 4);
    rows.push(
      { type: 'section', label: 'Guidance Package' },
      { type: 'data', label: 'System volume', value: `${r(vol, 0)} cc (${txt})` },
      { type: 'data', label: 'System mass (sg 1)', value: massFmt(vol) },
      { type: 'data', label: 'Max user-guided range', value: `${r(mxR, 0)} m` },
      { type: 'data', label: 'Power draw', value: `${r((Math.pow(20 - TL, 3) * vol) / 100000, 1)} J/s` },
      { type: 'data', label: 'Warhead Fuze (3G3 p. 34)', value: fuzeDesc },
      { type: 'data', label: 'Cost (system + projectile)', value: `${r(cost, 1)} Cr (base ${unit.toFixed(2)} Cr)` },
      { type: 'data', label: '3G3 Hit bonus', value: `+${b * 5}% (+${b} on d20)` },
      { type: 'data', label: 'CORPS Guided Skill / Evasion', value: `Skill +${corpsGSkill} · Target Evade Diff ${corpsGSkill + 5} (missile penalty +⌈Turn/10⌉)`, accent: true }
    );
  } else if (m === 'rk') {
    const d = v.rd;
    const pm = v.rp;
    if (d <= 0 || pm <= 0) return { title: 'Rocket', rows: [{ type: 'error', message: 'Enter diameter and propellant > 0.' }] };
    const vol = pvol(d, v.rlw) / 1000;
    const use = vol * 0.75;
    const tm = pm + v.rw + (vol - use) * 2;
    const E = pm * pe * 0.02;
    const base = sq(E / tm) * 44.84;
    const adj = base * sq(d / 10) * (v.rlw / 10) * (v.rkTorp ? 0.02 : 1) * (v.rkTwoStage ? 1.4 : 1);
    const Lb = ((400 / TL) * sq(pm / 2)) / (d / 10);
    const imp = sq((E * 0.735) / (d / 10));
    rows.push({ type: 'section', label: v.rkTorp ? 'Torpedo / Underwater Rocket' : 'Rocket / Launcher' });
    if (pm + v.rw > use) {
      rows.push({ type: 'data', label: 'Volume warning', value: `Propellant + payload exceed 75% usable volume (${r(use, 0)} cc)` });
    }
    rows.push(
      { type: 'data', label: 'Total rocket mass', value: massFmt(tm) },
      { type: 'data', label: 'Effective / backblast energy', value: `${r(E, 0)} J / ${r(pm * pe * 0.1, 0)} J (backblast DV ${r(Math.pow(pm * pe * 0.1, 0.25), 1)})` },
      { type: 'data', label: 'Velocity (base → adjusted)', value: `${r(base, 0)} → ${r(adj, 1)} m/s${v.rkTorp ? ' (torpedo ÷50)' : ''}${v.rkTwoStage ? ' (2-stage +40%)' : ''}` },
      { type: 'data', label: 'Acceleration distance', value: `${r((Lb / 100) * v.rlw * 20, 1)} m` },
      { type: 'data', label: 'Impact DV', value: `${r(imp, 1)}` },
      { type: 'data', label: 'RC (aim / damage)', value: `${rcVel(adj, v.rlw)}/${rcDam(tm / (d * d))}` },
      {
        type: 'data',
        label: 'Launcher receiver / tube',
        value: `${massFmt(Math.pow(pm * pe * 0.02, 0.63) * (20 - TL) * 0.3)} / ${massFmt(Lb * sq(pm * pe) * (20 - TL) * 0.1 * 0.02)} (base tube ${r(Lb, 0)} cm)`,
      },
      { type: 'data', label: 'Round cost', value: `${r(Math.max(2, (imp * imp) / 10000 + 0.1) * (v.rkTwoStage ? 6 : 4), 1)} Cr` }
    );
    if (v.rkFlare) {
      rows.push({
        type: 'data',
        label: 'Illumination flare / parachute',
        value: `Burn duration ~${r(Math.max(10, v.rw * 0.3), 0)} s, illuminates ${r(Math.sqrt(Math.max(1, v.rw)) * 15, 0)} m radius`,
      });
    }
    rows.push(
      { type: 'section', label: 'CORPS Conversion' },
      { type: 'data', label: 'CORPS Impact DV (÷3, down)', value: `${Math.floor(imp / 3)}`, accent: true }
    );
  } else if (m === 'ar') {
    // Official 3G3 p. 37 Archaic Projectile Weapons (Bow, Crossbow, Torsion, Counterweight, Compound, Sling)
    const drawKg = v.arDrawKg;
    if (drawKg <= 0) return { title: 'Archaic', rows: [{ type: 'error', message: 'Enter draw / counterweight mass (kg) > 0.' }] };
    const arOpt = ARCHAIC_OPTS[v.arType] || ARCHAIC_OPTS[0];
    const typeMult = arOpt[2];
    const actMult = RM[v.arAct] || 0.3;
    const isCompound = v.arType === 4;
    if (isCompound && TL < 10) rows.push({ type: 'error', message: 'Compound pulley bows normally require TL 10+.' });
    const E = Math.pow(drawKg / 3, 2) * 1.36 * (isCompound ? 1.25 : 1.0);
    // 3G3 p. 37 exact projectile diameter: d(mm) = sqrt(E/5) * (4/TL), min 10mm (1cm)
    const dCm = Math.max(1, (sq(E / 5) * (4 / TL)) / 10);
    const DV = sq((E * 0.735) / dCm);
    const mountAdd = v.arMount === 'fixed' ? 0.1 : v.arMount === 'moveable' ? 0.2 : v.arMount === 'wheeled' ? 0.3 : 0;
    const baseMass = Math.pow(E, 0.63) * (20 - TL) * 5 * Math.max(typeMult, actMult);
    const recMass = baseMass * (1 + mountAdd);
    const projMassG = Math.max(15, dCm * dCm * 35);
    const vel = sq(E / projMassG) * 44.84;
    const cost = (DV * DV + 50) * (isCompound ? 2 : 1) * (1 + mountAdd);
    const dvC = Math.floor(DV / 3);
    const aim = Math.min(3, rcVel(vel, 10));
    const dam = rcDam(projMassG / ((dCm * 10) * (dCm * 10)));
    const reqStr = Math.max(1, Math.ceil(drawKg / 12));
    const arCrew = Math.max(1, Math.round(v.arCrew || 1));
    const reloadSec = Math.max(1, E / (arCrew * 150));
    const estLenCm = Math.max(60, Math.round(Math.pow(recMass / 1000, 0.35) * 100));
    const arBulk = bulk(recMass, estLenCm, TL, [5, 4, 3, 2]);
    const arAv = Math.max(2, Math.round((Math.pow(E, 0.15) * (20 - Math.min(15, TL))) / 3));
    const headIdx = Math.max(0, Math.min(3, Math.round(v.arHead || 0)));
    const headNote = [
      'Standard field point (normal AV & flesh)',
      'Bodkin / AP point (halves armor AV, −1 imp.)',
      'Broadhead (+1 imp./fatal, target AV ×1.5)',
      'Blunt / stunning head (combination blunt damage, AV ×1.5)',
    ][headIdx];

    rows.push(
      { type: 'section', label: `Archaic Projectile · ${arOpt[1]} (3G3 p. 37)` },
      { type: 'data', label: 'Draw / Counterweight', value: `${r(drawKg, 1)} kg (est. min CORPS STR ${reqStr}${isCompound ? ', let-off eases hold' : ''})` },
      { type: 'data', label: 'Stored Kinetic Energy', value: `${r(E, 1)} J` },
      { type: 'data', label: 'Projectile diameter & mass', value: `${r(dCm * 10, 1)} mm (×4/TL) · ${r(projMassG, 0)} g @ ${r(vel, 0)} m/s` },
      { type: 'data', label: 'Arrowhead / Point Type', value: headNote },
      { type: 'data', label: '3G3 Damage Value', value: `${r(DV, 1)} → ${convSummary(DV)}` },
      { type: 'data', label: 'Weapon Mass & Mount', value: `${massFmt(recMass)}${mountAdd > 0 ? ` (includes +${Math.round(mountAdd * 100)}% ${v.arMount} mount)` : ''}` },
      { type: 'data', label: '3G3 AV / BP / Bulk', value: `AV ${arAv} (CORPS ${Math.ceil((arAv * 2) / 3)}) / ${arBulk.bp} BP / ${arBulk.sz}/${arBulk.L}` },
      { type: 'data', label: `Reload Time (Crew ${arCrew})`, value: `${r(reloadSec, 1)} s (E ÷ (crew × 150))` },
      { type: 'data', label: 'Range Class (aim / damage)', value: `${aim}/${dam}` },
      { type: 'data', label: 'Base Cost (DV² + 50)', value: `${r(cost, 0)} Cr` },
      { type: 'section', label: 'CORPS Conversion' },
      { type: 'data', label: 'CORPS DV (÷3, down)', value: `${dvC}`, accent: true },
      { type: 'data', label: 'CORPS Range Mod / Eff. Range', value: `${RMOD[aim]} / ${Math.pow(RMOD[aim] + 8, 2)} m`, accent: true }
    );
    rows.push(
      ...buildCraftingBugRows({
        massKg: recMass / 1000,
        tl: TL,
        costCr: cost,
        complexity: v.arType === 0 || v.arType === 5 ? 'non_mech' : 'normal',
      })
    );
  }
  return {
    title: `Special · ${m.toUpperCase()} (TL${TL})`,
    rows,
    debug: { mode: `special_${m}`, input: v },
  };
}

export interface ReverseInput {
  rmode: 'real' | 'corps' | 'dv3';
  tl: number;
  rdia: number;
  re: number;
  rvel: number;
  rpm: number;
  rlw: number;
  rmass: number;
  rlen: number;
  rbar: number;
  rsz: number;
  ract: string;
  rrof: number;
  ril: number;
  rcost: number;
  cdv: number;
  crm: number;
  cini: number;
  csz: number;
  cmass: number;
  cav: number;
  cdia: number;
  cact: string;
  cstk: boolean;
  gdv3: number;
  gdia: number;
  gact: string;
  rstr: number;
}

export const DEFAULT_REVERSE: ReverseInput = {
  rmode: 'real',
  tl: 11,
  rdia: 9,
  re: 540,
  rvel: 360,
  rpm: 8,
  rlw: 2,
  rmass: 1.0,
  rlen: 21,
  rbar: 11,
  rsz: 1,
  ract: 'SA',
  rrof: 4,
  ril: 2,
  rcost: 0,
  cdv: 6,
  crm: 2,
  cini: 1,
  csz: 3,
  cmass: 1.2,
  cav: 4,
  cdia: 9,
  cact: 'SA',
  cstk: false,
  gdv3: 20,
  gdia: 9,
  gact: 'SA',
  rstr: 4,
};

export function calcReverse(v: ReverseInput): CalcResult {
  const rows: OutputRow[] = [];
  const TL = v.tl;
  const md = v.rmode;
  if (TL < 1 || TL > 19) return { title: 'Reverse / Convert', rows: [{ type: 'error', message: 'TL must be 1–19.' }] };

  if (md === 'real') {
    const dm = v.rdia;
    const dc = dm / 10;
    const dcEff = dm > 100 ? 10 : dc;
    const E = v.re > 0 ? v.re : v.rpm > 0 && v.rvel > 0 ? (v.rpm * v.rvel * v.rvel) / 2010.63 : 0;
    if (E <= 0 || dm < 2) {
      return {
        title: 'Reverse Engineering',
        rows: [{ type: 'error', message: 'Enter bore ≥ 2 mm and either Muzzle Energy (J) or Bullet Mass + Velocity.' }],
      };
    }
    const vel = v.rvel > 0 ? v.rvel : v.rpm > 0 ? sq(E / v.rpm) * 44.84 : 0;
    const DV = sq((E * 0.735) / dcEff);
    const dvC = Math.floor(DV / 3);
    const av = Math.max(3, Math.round((Math.pow(E, 0.15) * (20 - TL)) / 3));
    const L = Math.max(1, Math.ceil(v.rlen / 15));
    const bk = bulk(v.rmass * 1000, v.rlen, TL, [5, 4, 3, 2]);
    const bRC = v.rbar > 0 ? rcBarrelAdv(v.rbar, dc) : rcLen(v.rlen);
    const vRC = vel > 0 ? rcVel(vel, v.rlw) : bRC;
    const dRC = v.rpm > 0 ? rcDam(v.rpm / (dm * dm)) : 0;
    const tlcap = Math.ceil(TL / 2);
    const aim = Math.min(vRC, bRC, v.rsz === 2 ? 8 : tlcap, v.rsz === 2 ? 8 : v.rsz === 1 ? 3 : 4);
    const [ib, iaV] = iaCalc(aim, v.ril);
    const iaD = iaV - ib;
    const ini = initOf(v.rmass * L);
    const iniC = Math.ceil(ini / 2);
    const rm = Math.max(0, RMOD[aim] + (v.rsz === 0 && aim <= 3 ? 1 : 0) + Math.max(-2, Math.min(2, iaD)));
    const cSz = csize(bk.sz, bk.L, v.rmass / bk.L, 0);
    const effR = Math.pow(rm + 8, 2);
    const recC = corpsRecoil(dvC, v.rstr || 4, 0, v.rsz === 0);
    const pe = TL * 135;
    const ef = eff(v.ract, TL) || 1;
    const pmEst = E / (pe * ef);

    rows.push(
      { type: 'section', label: 'Derived 3G3 Stats' },
      { type: 'data', label: 'Muzzle energy / velocity', value: `${r(E, 0)} J / ${vel ? `${r(vel, 0)} m/s` : '–'}` },
      { type: 'data', label: 'Est. powder mass (cased)', value: `${r(pmEst, 2)} g` },
      { type: 'data', label: '3G3 Damage Value', value: `${r(DV, 1)}` },
      { type: 'data', label: 'Aiming / Damage RC', value: `${aim} / ${dRC || '–'}${v.rbar > 0 ? ` (barrel ${bRC})` : ''}` },
      { type: 'data', label: 'Inherent Accuracy', value: `${iaV} (base ${ib})` },
      { type: 'data', label: '3G3 Bulk / BP / AV', value: `${bk.sz}/${bk.L} / ${bk.bp} BP / AV ${av}` },
      { type: 'data', label: '3G3 Initiative', value: signed(ini) },
      { type: 'data', label: '3G3 Base Gun Cost', value: `${r((DV * DV) / 5 + 100, 0)} Cr (ammo ${r((DV * DV) / 10000 + 0.1, 2)} Cr/rd)` },
      { type: 'section', label: 'CORPS Stats' },
      { type: 'data', label: 'CORPS DV', value: `${dvC}`, accent: true },
      { type: 'data', label: 'CORPS Range Mod / Eff. Range', value: `${rm} / ${effR} m`, accent: true },
      { type: 'data', label: 'CORPS Initiative', value: signed(iniC), accent: true },
      { type: 'data', label: 'CORPS Size', value: `${cSz}${cSz > 10 ? ' (10 vs dmg)' : ''}` },
      { type: 'data', label: 'CORPS AV', value: `${Math.ceil((av * 2) / 3)}` },
      { type: 'data', label: `CORPS Recoil (STR ${v.rstr || 4})`, value: `+${recC} / extra shot` },
      { type: 'section', label: 'All RPG Conversions' },
      ...convRows(DV)
    );
    return {
      title: `Reverse Engineering · ${dm}mm (TL${TL})`,
      hud: {
        dv3: `${r(DV, 0)}`,
        dvc: `${dvC}`,
        rc: `${aim}/${dRC || '?'}`,
        rm: `RM ${rm} · ${effR}m`,
        mass: `${r(v.rmass, 2)} kg`,
        sz: `${bk.sz}/${bk.L} · CORPS ${cSz}`,
        ini: `${signed(ini)} / ${signed(iniC)}`,
        rof: `${v.rrof}/s`,
        cost: v.rcost > 0 ? `${v.rcost} Cr` : `${r((DV * DV) / 5 + 100, 0)} Cr`,
        effRangeM: effR,
      },
      rows,
      outliers: weaponOutliers({ tl: TL, dvC, vel, loadedKg: v.rmass, sz: v.rsz, rof: v.rrof, kind: 'conventional' }),
      debug: {
        mode: 'reverse_real',
        input: v,
        derived: {
          E: r(E, 1),
          vel: r(vel, 1),
          DV: r(DV, 2),
          dvC,
          aim,
          rm,
          cSz,
          corpsIni: iniC,
          corpsRm: rm,
          corpsSize: cSz,
          corpsAv: Math.ceil((av * 2) / 3),
          effRangeM: effR,
        },
      },
    };
  }

  if (md === 'corps') {
    const dvC = v.cdv;
    if (dvC <= 0) return { title: 'CORPS → 3G3', rows: [{ type: 'error', message: 'Enter CORPS DV > 0.' }] };
    const dvLow = dvC * 3;
    const dvMid = dvC * 3 + 1;
    const dvHi = dvC * 3 + 2;
    const dc = Math.max(0.2, v.cdia / 10);
    const dcEff = v.cdia > 100 ? 10 : dc;
    const Eest = (dvMid * dvMid * dcEff) / 0.735;
    const pe = TL * 135;
    const ef = eff(v.cact, TL) || 1;
    const pmEst = Eest / (pe * ef);
    const Lb = ((400 / TL) * sq(pmEst / 2)) / dc;
    let aim = 1;
    for (let k = 1; k <= 8; k++) {
      const tst = RMOD[k] + (v.cstk && k <= 3 ? 1 : 0);
      if (tst <= v.crm) aim = k;
    }
    const av3 = Math.ceil(v.cav * 1.5);
    // Exact inverse of corpsIni = Math.ceil(ini3g3 / 2): ini3g3 in [2*c - 1, 2*c]
    const iniRange = `${signed(v.cini * 2 - 1)} to ${signed(v.cini * 2)}`;
    const effR = Math.pow(v.crm + 8, 2);
    const recC = corpsRecoil(dvC, v.rstr || 4, 0, v.cstk);
    const locs = v.csz <= 1 ? 1 : Math.max(1, Math.round((v.csz - 1) / 2 + 1));
    const per = v.cmass / locs;

    rows.push(
      { type: 'section', label: 'Back-Converted 3G3 Estimates' },
      { type: 'data', label: '3G3 DV Range', value: `${dvLow}–${dvHi} (mid ${dvMid})` },
      { type: 'data', label: `Est. Muzzle Energy (@ ${v.cdia}mm)`, value: `${r(Eest, 0)} J` },
      { type: 'data', label: `Est. Propellant (@ TL${TL})`, value: `${r(pmEst, 2)} g (base barrel ${r(Lb, 1)} cm)` },
      { type: 'data', label: 'Est. 3G3 Aiming RC', value: `${aim} (CORPS RM ${v.crm})` },
      { type: 'data', label: 'Est. 3G3 Bulk / Length', value: `${locs} locs (~${locs * 15} cm, ${r(per, 2)} kg/loc)` },
      { type: 'data', label: 'Est. 3G3 Initiative', value: iniRange },
      { type: 'data', label: 'Est. 3G3 AV', value: `${av3}` },
      { type: 'data', label: '3G3 Base Gun Cost', value: `${r((dvMid * dvMid) / 5 + 100, 0)} Cr (ammo ${r((dvMid * dvMid) / 10000 + 0.1, 2)} Cr/rd)` },
      { type: 'section', label: 'CORPS Summary' },
      { type: 'data', label: 'CORPS Effective Range', value: `${effR} m`, accent: true },
      { type: 'data', label: `CORPS Recoil (STR ${v.rstr || 4})`, value: `+${recC} / extra shot`, accent: true },
      { type: 'section', label: `All RPG Conversions (at 3G3 DV ${dvMid})` },
      ...convRows(dvMid)
    );
    return {
      title: `CORPS → 3G3 Back-Conversion (DV ${dvC})`,
      hud: {
        dv3: `${dvLow}–${dvHi}`,
        dvc: `${dvC}`,
        rc: `RC ${aim}`,
        rm: `RM ${v.crm} · ${effR}m`,
        mass: `${r(v.cmass, 2)} kg`,
        sz: `CORPS Size ${v.csz}`,
        ini: `${iniRange} / ${signed(v.cini)}`,
        rof: '–',
        cost: `${r((dvMid * dvMid) / 5 + 100, 0)} Cr`,
        effRangeM: effR,
      },
      rows,
      outliers: weaponOutliers({ tl: TL, dvC, loadedKg: v.cmass, sz: v.cstk ? 0 : 1 }),
      debug: {
        mode: 'reverse_corps',
        input: v,
        derived: {
          dvMid,
          dvC,
          Eest: r(Eest, 1),
          pmEst: r(pmEst, 2),
          aim,
          effR,
          corpsIni: v.cini,
          corpsRm: v.crm,
          corpsSize: v.csz,
          corpsAv: v.cav,
          effRangeM: effR,
        },
      },
    };
  }

  const dv = v.gdv3;
  if (dv <= 0) return { title: '3G3 DV Convert', rows: [{ type: 'error', message: 'Enter 3G3 DV > 0.' }] };
  const dc = Math.max(0.2, v.gdia / 10);
  const dcEff = v.gdia > 100 ? 10 : dc;
  const E = (dv * dv * dcEff) / 0.735;
  const pe = TL * 135;
  const ef = eff(v.gact, TL) || 1;
  const pm = E / (pe * ef);
  const Lb = ((400 / TL) * sq(pm / 2)) / dc;
  const av = Math.max(3, Math.round((Math.pow(E, 0.15) * (20 - TL)) / 3));

  rows.push(
    { type: 'section', label: 'Reverse 3G3 Design Values' },
    { type: 'data', label: `Muzzle Energy (@ ${v.gdia}mm)`, value: `${r(E, 0)} J` },
    { type: 'data', label: `Est. Propellant (@ TL${TL})`, value: `${r(pm, 2)} g (base barrel ${r(Lb, 1)} cm)` },
    { type: 'data', label: '3G3 AV / Base Cost', value: `${av} / ${r((dv * dv) / 5 + 100, 0)} Cr (ammo ${r((dv * dv) / 10000 + 0.1, 2)} Cr/rd)` },
    { type: 'section', label: 'Universal RPG Conversion Chart' },
    ...convRows(dv)
  );
  return {
    title: `3G3 DV ${dv} → RPG Conversions`,
    hud: {
      dv3: `${r(dv, 0)}`,
      dvc: `${Math.floor(dv / 3)}`,
      rc: '–',
      rm: `CORPS DV ${Math.floor(dv / 3)}`,
      mass: '–',
      sz: '–',
      ini: '–',
      rof: '–',
      cost: `${r((dv * dv) / 5 + 100, 0)} Cr`,
    },
    rows,
    outliers: weaponOutliers({ tl: TL, dvC: Math.floor(dv / 3), sz: 2 }),
    debug: { mode: 'reverse_dv3', input: v, derived: { E: r(E, 1), pm: r(pm, 2), av } },
  };
}

export function formatDiscordExport(res: CalcResult | null): string {
  if (!res) return '';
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
      lines.push(`! ${row.message}`);
    } else {
      lines.push(`${row.label.padEnd(30, ' ')}: ${row.value}`);
    }
  }
  lines.push('```');
  return lines.join('\n');
}

/** Official CORPS v1.0 pp. 60–62 Range Difficulty, RMod cancellation, DV Dropoff & Called-Shot Cap */
export function corpsRangeCheck(distanceM: number, rmod: number, baseDv = 0): {
  rangeBand: number;
  baseDiff: number;
  netDiff: number;
  effMaxM: number;
  beyondEff: boolean;
  dvDrop: number;
  dvAtRange: number;
  maxCalledShot: number;
} {
  const d = Math.max(0, distanceM);
  const rm = Math.max(0, Math.round(rmod));
  const rangeBand = d <= 0 ? 0 : Math.ceil(Math.sqrt(d));
  const baseDiff = rangeBand + 2;
  const effMaxBand = rm + 8;
  const effMaxM = effMaxBand * effMaxBand;
  const beyondEff = rangeBand > effMaxBand;
  const extraBeyond = beyondEff ? rangeBand - effMaxBand : 0;
  // RMod cancels base range Difficulty down to 0 (CORPS pp. 61 & 65); beyond effMax adds +1 per band
  const netDiff = Math.max(0, baseDiff - rm) + extraBeyond;
  const dvDrop = Math.floor(rangeBand / 6);
  const dvAtRange = Math.max(0, Math.round(baseDv) - dvDrop);
  const maxCalledShot = Math.max(0, 4 - Math.floor(rangeBand / Math.max(1, rm + 1)));
  return { rangeBand, baseDiff, netDiff, effMaxM, beyondEff, dvDrop, dvAtRange, maxCalledShot };
}

