import { STPsionicAbility, makeStId, stAptitude } from './spacetimeMath';

// ── SPACETIME PSIONICS (pp. 96–98) & TIMELORDS PSIONICS/MAGIC (pp. 99–101) ──

/**
 * SpaceTime p. 96 Power Level (PL) formula:
 * 0–9 -> PL 0
 * 10–20 -> PL 1  (upper bound: 5*(2)*(3)/2 + 5 = 20)
 * 21–35 -> PL 2  (upper bound: 5*(3)*(4)/2 + 5 = 35)
 * 36–55 -> PL 3  (upper bound: 5*(4)*(5)/2 + 5 = 55)
 * 56–80 -> PL 4  (upper bound: 5*(5)*(6)/2 + 5 = 80)
 * General upper bound for PL n >= 1: 5*(n+1)*(n+2)/2 + 5.
 */
export function stPowerLevelUpperBound(pl: number): number {
  const n = Math.max(0, Math.round(pl));
  if (n === 0) return 9;
  return (5 * (n + 1) * (n + 2)) / 2 + 5;
}

export function stPowerLevelFromPow(pow: number): {
  powerLevel: number;
  rangeMin: number;
  rangeMax: number;
  nextPlAt: number;
  maxSpendPerPhase: number;
  recoveryNote: string;
} {
  const p = Math.max(0, Math.round(Number(pow) || 0));
  if (p <= 9) {
    return {
      powerLevel: 0,
      rangeMin: 0,
      rangeMax: 9,
      nextPlAt: 10,
      maxSpendPerPhase: 0,
      recoveryNote: 'No active Power spend (POW < 10)',
    };
  }
  let pl = 1;
  while (p > stPowerLevelUpperBound(pl) && pl < 50) {
    pl++;
  }
  const rangeMin = stPowerLevelUpperBound(pl - 1) + 1;
  const rangeMax = stPowerLevelUpperBound(pl);
  return {
    powerLevel: pl,
    rangeMin,
    rangeMax,
    nextPlAt: rangeMax + 1,
    maxSpendPerPhase: pl,
    recoveryNote: `Spend up to ${pl} Power/phase; recovers 1 Power/hr; active use requires Stamina roll at -Power_spent.`,
  };
}

// ── SPACETIME 1d% NUMBER OF ABILITIES TABLE (p. 96) ─────────────────────────

export interface STAbilitiesRollEntry {
  min: number;
  max: number;
  activeCount: number;
  passiveCount: number;
  label: string;
}

export const ST_NUM_ABILITIES_TABLE: STAbilitiesRollEntry[] = [
  { min: 1, max: 35, activeCount: 1, passiveCount: 0, label: '1 Active, 0 Passive' },
  { min: 36, max: 55, activeCount: 0, passiveCount: 1, label: '0 Active, 1 Passive' },
  { min: 56, max: 72, activeCount: 1, passiveCount: 1, label: '1 Active, 1 Passive' },
  { min: 73, max: 85, activeCount: 2, passiveCount: 0, label: '2 Active, 0 Passive' },
  { min: 86, max: 93, activeCount: 2, passiveCount: 1, label: '2 Active, 1 Passive' },
  { min: 94, max: 97, activeCount: 2, passiveCount: 2, label: '2 Active, 2 Passive' },
  { min: 98, max: 99, activeCount: 3, passiveCount: 1, label: '3 Active, 1 Passive' },
  { min: 100, max: 100, activeCount: 3, passiveCount: 2, label: '3 Active, 2 Passive' },
];

export function lookupSTAbilityCount(roll1d100: number): STAbilitiesRollEntry {
  const r = Math.max(1, Math.min(100, Math.round(roll1d100)));
  return ST_NUM_ABILITIES_TABLE.find((e) => r >= e.min && r <= e.max) || ST_NUM_ABILITIES_TABLE[0];
}

// ── SPACETIME ACTIVE & PASSIVE PSIONIC ABILITIES CATALOG (pp. 96–98) ────────

export interface STPsionicDef {
  id: string;
  name: string;
  kind: 'active' | 'passive';
  rollMin: number;
  rollMax: number;
  pageRef: string;
  rangeNote: string;
  effectRule: string;
  notes: string;
}

export const ST_ACTIVE_PSIONICS: STPsionicDef[] = [
  { id: 'st_psi_tk', name: 'Telekinesis', kind: 'active', rollMin: 1, rollMax: 12, pageRef: 'p. 97', rangeNote: 'RC4 (Skill 10)', effectRule: 'Moves (ModEffect × 0.5) kg or exerts ModEffect/2 STR at range; thrown objects use RC4', notes: 'Fine manipulation requires WIL/DEX check; continuous hold costs Power/turn' },
  { id: 'st_psi_prob', name: 'ProbMod (Probability Modification)', kind: 'active', rollMin: 13, rollMax: 21, pageRef: 'p. 97', rangeNote: 'RC4 / Line of Sight', effectRule: 'Modifies a single die roll by ±floor(ModEffect / 4) (max ±5 per use)', notes: 'Declared before or immediately on roll; affects jam/luck/critical outcomes' },
  { id: 'st_psi_pyro', name: 'Pyrokinesis', kind: 'active', rollMin: 22, rollMax: 30, pageRef: 'p. 97', rangeNote: 'RC4 (Skill 10)', effectRule: 'Raises temp or inflicts floor(ModEffect / 3) Type I Burn DV; ignites flammables at Effect ≥ 10', notes: 'Uses Flame armor rules (4× 1st phase, 2× 2nd, 1× 3rd)' },
  { id: 'st_psi_calc', name: 'Lightning Calc', kind: 'active', rollMin: 31, rollMax: 38, pageRef: 'p. 97', rangeNote: 'Self', effectRule: 'Performs complex math, ballistics, orbital or code analysis in 1 phase (+floor(ModEffect/5) INT/Math)', notes: 'Grants +2 to +4 on Astrogation, Computers, Artillery or Gambling' },
  { id: 'st_psi_emp_a', name: 'Empathy (Active)', kind: 'active', rollMin: 39, rollMax: 47, pageRef: 'p. 97', rangeNote: 'RC4', effectRule: 'Reads emotional state (Effect ≥ 5) or projects strong emotion/calm (Effect ≥ 15 vs Target POW)', notes: 'Can inflict -2 to -6 morale/concentration penalty on hostile targets' },
  { id: 'st_psi_telep', name: 'Telepathy', kind: 'active', rollMin: 48, rollMax: 57, pageRef: 'p. 97', rangeNote: 'RC4 (or familiar link)', effectRule: 'Surface thoughts (Effect ≥ 8), active two-way mindlink (≥ 12), deep memory probe (≥ 25 vs Target POW)', notes: 'Unwilling targets divide Base Effect by max(1, Target POW)' },
  { id: 'st_psi_fore', name: 'Foresight', kind: 'active', rollMin: 58, rollMax: 65, pageRef: 'p. 97', rangeNote: 'Self (Temporal)', effectRule: 'Glimpses likely events up to ModEffect minutes ahead (+2 to +4 Initiative / ambush avoidance)', notes: 'Accuracy degrades past 1 hour; changing actions alters timeline' },
  { id: 'st_psi_claud', name: 'Clairaudience', kind: 'active', rollMin: 66, rollMax: 73, pageRef: 'p. 98', rangeNote: 'RC4 + Clairsentience mods', effectRule: 'Hears remotely at target point for ModEffect turns; applies Distance/Familiarity/Barrier mods', notes: 'Requires clear mental anchor or known location' },
  { id: 'st_psi_clvoy', name: 'Clairvoyance', kind: 'active', rollMin: 74, rollMax: 81, pageRef: 'p. 98', rangeNote: 'RC4 + Clairsentience mods', effectRule: 'Sees remotely at target point for ModEffect turns; applies Distance/Familiarity/Barrier mods', notes: 'Pair with Clairaudience for full remote audiovisual scouting' },
  { id: 'st_psi_astral', name: 'Astral Projection', kind: 'active', rollMin: 82, rollMax: 87, pageRef: 'p. 98', rangeNote: 'Unlimited (body comatose)', effectRule: 'Separates consciousness for ModEffect minutes; travels silently through solid barriers', notes: 'Physical body appears unconscious; severing silver tether risks shock' },
  { id: 'st_psi_regen', name: 'Cell Regeneration', kind: 'active', rollMin: 88, rollMax: 94, pageRef: 'p. 98', rangeNote: 'Self (or Touch)', effectRule: 'Heals floor(ModEffect / 6) Bruise or floor(ModEffect / 12) Lethal impairment points; stabilizes bleeding', notes: 'Costs extra Stamina / calories; accelerates broken bone knitting' },
  { id: 'st_psi_telept', name: 'Teleportation', kind: 'active', rollMin: 95, rollMax: 100, pageRef: 'p. 98', rangeNote: 'ModEffect × 2 meters', effectRule: 'Instantly blinks self + carried gear up to (ModEffect × 2) m; blind jump risks -6 WIL/solid intersection', notes: 'Heavy mass (>100 kg) halves jump range per doubling' },
];

export const ST_PASSIVE_PSIONICS: STPsionicDef[] = [
  { id: 'st_pas_right', name: 'Rightness', kind: 'passive', rollMin: 1, rollMax: 20, pageRef: 'p. 98', rangeNote: 'Self', effectRule: 'Subconscious compass & moral/logical intuition; GM roll vs POW reveals the "right" path or choice', notes: 'Never costs Power or Stamina; always active' },
  { id: 'st_pas_emp', name: 'Empathy (Passive)', kind: 'passive', rollMin: 21, rollMax: 45, pageRef: 'p. 98', rangeNote: 'Close (5 m)', effectRule: 'Automatically senses hostility, deceit, fear, or calm in nearby people (+2 Social/PER vs lies)', notes: 'Crowds of distressed people can be overwhelming' },
  { id: 'st_pas_invis', name: 'Invisibility (Notice-Me-Not)', kind: 'passive', rollMin: 46, rollMax: 60, pageRef: 'p. 98', rangeNote: 'Line of Sight', effectRule: 'Clouding of observer attention; viewers fail to notice user unless beating POW vs PER check', notes: 'Does not fool cameras/sensors; broken by sudden violent action' },
  { id: 'st_pas_luck', name: 'Luck', kind: 'passive', rollMin: 61, rollMax: 80, pageRef: 'p. 98', rangeNote: 'Self', effectRule: 'Once per session per PL, force a reroll or downgrade a lethal/critical mishap by 1 severity step', notes: 'Subtle probability aura protecting the character' },
  { id: 'st_pas_danger', name: 'Danger Sense', kind: 'passive', rollMin: 81, rollMax: 100, pageRef: 'p. 98', rangeNote: 'Self (1–3 phases warning)', effectRule: 'Automatic PER/POW check warns of imminent ambush, traps, or sniper fire (+4 vs surprise)', notes: 'Triggers a sharp gut feeling moments before impact' },
];

export function rollRandomSTPsionics(): {
  countRoll: number;
  countEntry: STAbilitiesRollEntry;
  rolledAbilities: { roll: number; ability: STPsionicDef }[];
} {
  const countRoll = Math.floor(Math.random() * 100) + 1;
  const countEntry = lookupSTAbilityCount(countRoll);
  const rolledAbilities: { roll: number; ability: STPsionicDef }[] = [];
  const picked = new Set<string>();

  for (let i = 0; i < countEntry.activeCount; i++) {
    let attempts = 0;
    while (attempts < 20) {
      attempts++;
      const r = Math.floor(Math.random() * 100) + 1;
      const found = ST_ACTIVE_PSIONICS.find((a) => r >= a.rollMin && r <= a.rollMax);
      if (found && !picked.has(found.id)) {
        picked.add(found.id);
        rolledAbilities.push({ roll: r, ability: found });
        break;
      }
    }
  }
  for (let i = 0; i < countEntry.passiveCount; i++) {
    let attempts = 0;
    while (attempts < 20) {
      attempts++;
      const r = Math.floor(Math.random() * 100) + 1;
      const found = ST_PASSIVE_PSIONICS.find((a) => r >= a.rollMin && r <= a.rollMax);
      if (found && !picked.has(found.id)) {
        picked.add(found.id);
        rolledAbilities.push({ roll: r, ability: found });
        break;
      }
    }
  }
  return { countRoll, countEntry, rolledAbilities };
}

// ── SPACETIME ACTIVE POWER USE CALCULATOR (pp. 96–98) ───────────────────────

export type STDistractionState =
  | 'lying_sitting'
  | 'standing_eating'
  | 'small_talk_walk_even'
  | 'walk_uneven_run_even'
  | 'run_uneven'
  | 'using_skill';

export const ST_DISTRACTION_INFO: Record<STDistractionState, { label: string; baseCost: number | null }> = {
  lying_sitting: { label: 'Lying down / Sitting still (0)', baseCost: 0 },
  standing_eating: { label: 'Standing / Eating (1)', baseCost: 1 },
  small_talk_walk_even: { label: 'Small talk / Walking even ground (2)', baseCost: 2 },
  walk_uneven_run_even: { label: 'Walking uneven / Running even (3)', baseCost: 3 },
  run_uneven: { label: 'Running uneven / Combat dodge (4)', baseCost: 4 },
  using_skill: { label: 'Using a Skill simultaneously (⌈Skill / 2⌉)', baseCost: null },
};

export type STAreaScope = 'single_target' | 'one_hex' | 'four_hexes';

export const ST_CLAIR_MODIFIERS = [
  { id: 'clair_vis', label: 'Unfamiliar / Never visited (-4 WIL)', mod: -4 },
  { id: 'clair_photo', label: 'Photo / Map reference only (-2 WIL)', mod: -2 },
  { id: 'clair_barrier', label: 'Thick metal / Lead / Faraday barrier (-4 WIL)', mod: -4 },
  { id: 'clair_km', label: 'Long distance (> 1 km, -2 per ×10 dist)', mod: -2 },
  { id: 'clair_fam', label: 'Intimately familiar location (+2 WIL)', mod: 2 },
];

export interface STActivePowerCalcInput {
  currentWil: number;
  currentPow: number;
  currentSta: number;
  distraction: STDistractionState;
  simultaneousSkillLevel: number;
  powerSpent: number;
  areaScope: STAreaScope;
  targetPow: number;
  rangeMeters: number;
  clairModTotal: number;
  wilRoll1d20: number;
}

export interface STActivePowerCalcResult {
  powerLevel: number;
  distractionCost: number;
  spareWil: number;
  effectiveSpareWil: number; // after Clairsentience/situational mods
  wilSuccess: boolean;
  wilMargin: number; // spareWil - roll (used as WIL_used when positive, or full spareWil)
  wilUsed: number;
  baseEffectRaw: number;
  areaDivisor: number;
  baseEffectAfterArea: number;
  modifiedEffect: number;
  rc4RangeMod: number;
  rc4TargetNumber: number; // Skill 10 + rc4RangeMod
  staminaCheckTarget: number; // currentSta - powerSpent
  exceedsPlCap: boolean;
}

export function calcRC4RangeMod(rangeMeters: number): number {
  const m = Math.max(0, Number(rangeMeters) || 0);
  if (m <= 5) return 0;
  if (m <= 40) return 0; // RC4 Short
  if (m <= 100) return -2; // RC4 Med
  if (m <= 250) return -4; // RC4 Long
  if (m <= 500) return -8; // RC4 Extreme
  return -12;
}

export function calcSTActivePower(inp: STActivePowerCalcInput): STActivePowerCalcResult {
  const plInfo = stPowerLevelFromPow(inp.currentPow);
  const distractionCost =
    inp.distraction === 'using_skill'
      ? Math.ceil(Math.max(0, Number(inp.simultaneousSkillLevel) || 0) / 2)
      : (ST_DISTRACTION_INFO[inp.distraction]?.baseCost ?? 0);

  const spareWil = Math.max(0, Math.round(inp.currentWil) - distractionCost);
  const effectiveSpareWil = Math.max(0, spareWil + Math.round(inp.clairModTotal || 0));
  const roll = Math.max(1, Math.min(20, Math.round(inp.wilRoll1d20 || 10)));
  const wilSuccess = roll <= effectiveSpareWil && effectiveSpareWil > 0;
  const wilMargin = wilSuccess ? Math.max(1, effectiveSpareWil - roll + 1) : 0;
  const wilUsed = wilSuccess ? effectiveSpareWil : 0;

  const pwrSpent = Math.max(1, Math.round(inp.powerSpent || 1));
  const exceedsPlCap = pwrSpent > plInfo.powerLevel;

  // Base Effect = WIL_used * Power_spent; halved for 1 hex, halved again for 4 touching hexes
  const baseEffectRaw = wilUsed * pwrSpent;
  const areaDivisor = inp.areaScope === 'four_hexes' ? 4 : inp.areaScope === 'one_hex' ? 2 : 1;
  const baseEffectAfterArea = Math.round((baseEffectRaw / areaDivisor) * 10) / 10;
  const targetPow = Math.max(1, Math.round(inp.targetPow || 1));
  const modifiedEffect = Math.round((baseEffectAfterArea / targetPow) * 10) / 10;

  const rc4RangeMod = calcRC4RangeMod(inp.rangeMeters);
  const rc4TargetNumber = 10 + rc4RangeMod; // RC4 targeting uses Skill 10
  const staminaCheckTarget = Math.round(inp.currentSta) - pwrSpent;

  return {
    powerLevel: plInfo.powerLevel,
    distractionCost,
    spareWil,
    effectiveSpareWil,
    wilSuccess,
    wilMargin,
    wilUsed,
    baseEffectRaw,
    areaDivisor,
    baseEffectAfterArea,
    modifiedEffect,
    rc4RangeMod,
    rc4TargetNumber,
    staminaCheckTarget,
    exceedsPlCap,
  };
}

// ── TIMELORDS PSIONICS & MAGIC MODE (TimeLords 2e pp. 99–101) ───────────────

export interface TLPowerDef {
  id: string;
  num: number;
  name: string;
  pageRef: string;
  effectRule: string;
  notes: string;
}

export const TIMELORDS_POWERS: TLPowerDef[] = [
  { id: 'tl_pwr_1', num: 1, name: 'Power Manipulation', pageRef: 'p. 100', effectRule: 'Sense, transfer, shield, or disrupt raw Power fields at ModEffect intensity', notes: 'Foundation metamagic/psionic control; shields against hostile Power Tap' },
  { id: 'tl_pwr_2', num: 2, name: 'Energy Manipulation', pageRef: 'p. 100', effectRule: 'Generate or redirect heat, light, electricity, or kinetic bolts (DV = floor(ModEffect / 2))', notes: 'Covers fireballs, lightning arcs, force shields, and kinetic blasts' },
  { id: 'tl_pwr_3', num: 3, name: 'Teleport', pageRef: 'p. 100', effectRule: 'Spatial jump up to (ModEffect × 5) m for 100 kg mass (double mass halves range)', notes: 'Requires clear mental coordinates or line of sight' },
  { id: 'tl_pwr_4', num: 4, name: 'Mind Attack', pageRef: 'p. 100', effectRule: 'Psychic assault inflicting floor(ModEffect / 2) Type V stun or Type III neural trauma vs Target POW', notes: 'Bypasses physical armor; resisted by Mind Defense & POW' },
  { id: 'tl_pwr_5', num: 5, name: 'Mind Defense', pageRef: 'p. 100', effectRule: 'Adds +ModEffect to effective POW vs Mind Attack, Telepathy, Illusions & Mind Control', notes: 'Can be maintained passively via Power Aptitude free spend' },
  { id: 'tl_pwr_6', num: 6, name: 'Mind Illusions', pageRef: 'p. 100', effectRule: 'Creates sensory phantoms affecting up to floor(ModEffect / 5) targets for ModEffect turns', notes: 'Multi-sensory illusions divide Base Effect by # of senses simulated' },
  { id: 'tl_pwr_7', num: 7, name: 'Telepathy', pageRef: 'p. 100', effectRule: 'Surface thought reading, silent communication, or deep interrogation (vs Target POW)', notes: 'Range follows RC4 or familiar mental resonance' },
  { id: 'tl_pwr_8', num: 8, name: 'Mind Control', pageRef: 'p. 100', effectRule: 'Compels target actions for ModEffect turns (self-harm requires ModEffect ≥ 2× target WIL)', notes: 'Resisted by Target POW & WIL' },
  { id: 'tl_pwr_9', num: 9, name: 'Alter Probability', pageRef: 'p. 100', effectRule: 'Shifts luck, malfunctions, or die rolls by ±floor(ModEffect / 4)', notes: 'Applies to combat rolls, jam checks, or environmental hazards' },
  { id: 'tl_pwr_10', num: 10, name: 'Negate Entropy', pageRef: 'p. 101', effectRule: 'Accelerated healing (heals floor(ModEffect / 5) BR or /10 BP), repair, or decay reversal', notes: 'Can mend broken items or stabilize mortal wounds' },
  { id: 'tl_pwr_11', num: 11, name: 'Clairsentience', pageRef: 'p. 101', effectRule: 'Remote sight, sound, precognition, or postcognition scaled by ModEffect', notes: 'Combines Clairaudience, Clairvoyance, and Psychometry' },
  { id: 'tl_pwr_12', num: 12, name: 'Transform', pageRef: 'p. 101', effectRule: 'Transmutes matter or reshapes biological forms (mass kg ≈ ModEffect × 2)', notes: 'Living unwilling targets resist with Target POW' },
  { id: 'tl_pwr_13', num: 13, name: 'Time Alter', pageRef: 'p. 101', effectRule: 'Haste/slow local time (+1 to +4 extra phases or temporal freeze) for ModEffect turns', notes: 'Signature TimeLords chronomancy; heavy Power burn' },
  { id: 'tl_pwr_14', num: 14, name: 'Power Tap', pageRef: 'p. 101', effectRule: 'Drains floor(ModEffect / 4) Power from ley lines, matrices, or unwilling psis', notes: 'Hostile targets resist with Target POW' },
  { id: 'tl_pwr_15', num: 15, name: 'Enchant', pageRef: 'p. 101', effectRule: 'Imbues an item with stored Power or a persistent triggerable effect (Permanent costs Power burn)', notes: 'Creates talismans, warded armor, and focus artifacts' },
];

export interface TLPowerCalcInput {
  baseWil: number;
  concentrationLevel: number; // Concentration (INT)(+0) adds to Willpower
  totalPow: number;
  currentPowAvailable: number;
  powerUsed: number;
  targetPow: number;
  wilRoll1d20: number;
}

export interface TLPowerCalcResult {
  effectiveWil: number; // baseWil + concentrationBonus
  concentrationBonus: number;
  powerApt: number; // Free usage per turn without burning Power pool
  freeUsageCovered: boolean;
  powerBurned: number;
  recoveryHoursPerPoint: number; // 1 per half(total) hours
  wilSuccess: boolean;
  wilMargin: number; // effectiveWil - roll
  baseEffect: number; // WIL_margin * Power_used
  modifiedEffect: number; // Base Effect / max(1, Target_POW)
}

export function calcTLPowerUse(inp: TLPowerCalcInput): TLPowerCalcResult {
  const totalPow = Math.max(0, Math.round(inp.totalPow || 0));
  const powerApt = stAptitude(totalPow);
  const concentrationBonus = Math.max(0, Math.round(inp.concentrationLevel || 0));
  const effectiveWil = Math.max(1, Math.round(inp.baseWil || 10) + concentrationBonus);

  const roll = Math.max(1, Math.min(20, Math.round(inp.wilRoll1d20 || 10)));
  const wilSuccess = roll <= effectiveWil;
  const wilMargin = wilSuccess ? Math.max(1, effectiveWil - roll) : 0;

  const powerUsed = Math.max(1, Math.round(inp.powerUsed || 1));
  const freeUsageCovered = powerUsed <= powerApt;
  const powerBurned = freeUsageCovered ? 0 : Math.min(Math.max(0, Math.round(inp.currentPowAvailable)), powerUsed - powerApt);

  // TimeLords 2e pp. 99-100: Recovery is 1 pt per (30 min × amount burned) = powerBurned / 2 hours (0 if covered by Power Aptitude)
  const recoveryHoursPerPoint =
    powerBurned <= 0 ? 0 : Math.max(0.5, Math.round((powerBurned * 0.5) * 10) / 10);

  // Base Effect = WIL_margin * Power_used; Modified Effect = Base Effect / max(1, Target_POW)
  const baseEffect = wilMargin * powerUsed;
  const targetPow = Math.max(1, Math.round(inp.targetPow || 1));
  const modifiedEffect = Math.round((baseEffect / targetPow) * 10) / 10;

  return {
    effectiveWil,
    concentrationBonus,
    powerApt,
    freeUsageCovered,
    powerBurned,
    recoveryHoursPerPoint,
    wilSuccess,
    wilMargin,
    baseEffect,
    modifiedEffect,
  };
}

export function stPsionicDefToSheetItem(def: STPsionicDef, level = 10, powerCost = 1): STPsionicAbility {
  return {
    id: makeStId('psi'),
    name: def.name,
    kind: def.kind,
    level,
    powerCost: def.kind === 'passive' ? 0 : Math.max(1, Math.round(powerCost)),
    notes: `SpaceTime ${def.pageRef} · ${def.effectRule}`,
  };
}

export function tlPowerDefToSheetItem(def: TLPowerDef, level = 10, powerCost = 1): STPsionicAbility {
  return {
    id: makeStId('psi'),
    name: `${def.name} [TL]`,
    kind: 'active',
    level,
    powerCost: Math.max(1, Math.round(powerCost)),
    notes: `TimeLords ${def.pageRef} · ${def.effectRule}`,
  };
}
