import { CharPowerEntry } from './characterMath';

export type CorpsPowerType =
  | 'absorb'
  | 'block'
  | 'add'
  | 'subtract'
  | 'armor'
  | 'blast'
  | 'clairsentience'
  | 'detect'
  | 'create'
  | 'shapeshift'
  | 'dominate'
  | 'teleport'
  | 'telekinesis'
  | 'divine_miracle';

export type PowerFundingMode = 'character_pow' | 'dedicated_pow' | 'divine_skill';

export interface CorpsPowerTypeDef {
  id: CorpsPowerType;
  label: string;
  shortLabel: string;
  refPage: string;
  defaultAttr: 'POW' | 'AWR' | 'WIL';
  summary: string;
  effectFormulaHint: string;
}

export const CORPS_POWER_TYPES: CorpsPowerTypeDef[] = [
  {
    id: 'blast',
    label: 'Blast (Offensive Projection)',
    shortLabel: 'Blast',
    refPage: 'Core p. 96',
    defaultAttr: 'AWR',
    summary: 'Projects lethal or non-lethal energy/kinetic damage at a target (targeted with AWR at CORPS Range Diff).',
    effectFormulaHint: 'DV = Effective POW (Lethal or Non-Lethal)',
  },
  {
    id: 'armor',
    label: 'Armor (Paranormal Shielding)',
    shortLabel: 'Armor',
    refPage: 'Core p. 96',
    defaultAttr: 'POW',
    summary: 'Surrounds self or target with a protective field granting paranormal Armor Value (AV).',
    effectFormulaHint: 'Paranormal AV = Effective POW (×2 vs specific energy if limited)',
  },
  {
    id: 'telekinesis',
    label: 'Telekinesis (Psychokinetic Force)',
    shortLabel: 'Telekinesis',
    refPage: 'Core p. 98',
    defaultAttr: 'POW',
    summary: 'Exert remote physical force, lift objects, push foes, or manipulate mechanisms at a distance.',
    effectFormulaHint: 'Remote STR = Effective POW (Lift = POW² kg)',
  },
  {
    id: 'add',
    label: 'Add (Buff / Healing)',
    shortLabel: 'Add / Heal',
    refPage: 'Core p. 96',
    defaultAttr: 'POW',
    summary: 'Temporarily raises an Attribute, Skill, or stat by up to Effective POW; with Time Multiple accelerates healing.',
    effectFormulaHint: '+1 to +Effective POW boost or accelerated healing rate',
  },
  {
    id: 'subtract',
    label: 'Subtract (Weaken / Drain)',
    shortLabel: 'Subtract',
    refPage: 'Core p. 96',
    defaultAttr: 'POW',
    summary: 'Reduces a target Attribute, Skill, or capability by up to Effective POW (resisted by WIL or HLT).',
    effectFormulaHint: '−1 to −Effective POW penalty on target stat',
  },
  {
    id: 'absorb',
    label: 'Absorb (Energy Conversion)',
    shortLabel: 'Absorb',
    refPage: 'Core p. 96',
    defaultAttr: 'POW',
    summary: 'Absorbs incoming energy or damage (up to Effective POW) and converts it into temporary POW or healing.',
    effectFormulaHint: 'Absorbs up to Effective POW DV into stored POW',
  },
  {
    id: 'block',
    label: 'Block (Negation / Counter)',
    shortLabel: 'Block',
    refPage: 'Core p. 96',
    defaultAttr: 'POW',
    summary: 'Negates, dispels, or dampens paranormal powers or physical effects up to Effective POW.',
    effectFormulaHint: 'Negates effects with Power/DV ≤ Effective POW',
  },
  {
    id: 'dominate',
    label: 'Dominate (Mind Control / Illusions)',
    shortLabel: 'Dominate',
    refPage: 'Core p. 97',
    defaultAttr: 'WIL',
    summary: 'Controls thoughts, plants commands, or projects sensory illusions (resisted by target WIL).',
    effectFormulaHint: 'Opposed POW/WIL vs Target WIL (Range Diff applies)',
  },
  {
    id: 'teleport',
    label: 'Teleport (Spatial Jump)',
    shortLabel: 'Teleport',
    refPage: 'Core p. 98',
    defaultAttr: 'AWR',
    summary: 'Instant spatial translocation to a visible or memorized point (AWR vs CORPS Range Diff).',
    effectFormulaHint: 'Safe jump range scales with Effective POW & Range Multiple',
  },
  {
    id: 'clairsentience',
    label: 'Clairsentience (Remote Sensing)',
    shortLabel: 'Clairsentience',
    refPage: 'Core p. 97',
    defaultAttr: 'AWR',
    summary: 'Perceive sights, sounds, or impressions across distance, barriers, or time (AWR vs Range Diff).',
    effectFormulaHint: 'Remote perception at CORPS Range Diff using Effective POW',
  },
  {
    id: 'detect',
    label: 'Detect (Paranormal Sense)',
    shortLabel: 'Detect',
    refPage: 'Core p. 97',
    defaultAttr: 'AWR',
    summary: 'Detects hidden minds, substances, magic, radiation, or hazards within range.',
    effectFormulaHint: 'Sense target signature at AWR vs CORPS Range Diff',
  },
  {
    id: 'create',
    label: 'Create (Manifest Matter / Energy)',
    shortLabel: 'Create',
    refPage: 'Core p. 97',
    defaultAttr: 'POW',
    summary: 'Conjures temporary or permanent matter, light, heat, or objects scaled by Effective POW.',
    effectFormulaHint: 'Creates up to Effective POW Size/Mass units',
  },
  {
    id: 'shapeshift',
    label: 'Shapeshift (Metamorphosis)',
    shortLabel: 'Shapeshift',
    refPage: 'Core p. 97',
    defaultAttr: 'POW',
    summary: 'Alters physical appearance, anatomy, or size/mass using Effective POW.',
    effectFormulaHint: 'Form change complexity / Size shift up to ±ceil(POW/2)',
  },
  {
    id: 'divine_miracle',
    label: 'Divine Miracle (Religion Specialty)',
    shortLabel: 'Divine Miracle',
    refPage: 'Exp p. 23',
    defaultAttr: 'WIL',
    summary: 'Bought as a Religion Secondary Skill (WIL) with Tertiary Miracle specialty (Blast, Ward, Healing, Teleport).',
    effectFormulaHint: 'Uses WIL + Religion / Miracle Specialty level',
  },
];

export interface PowerCategoryChoice {
  id: 'range' | 'target' | 'visibility' | 'energy' | 'control' | 'source';
  label: string;
  highLabel: string;
  highDesc: string;
  highSp: number;
  lowLabel: string;
  lowDesc: string;
  lowSp: number;
}

/**
 * CORPS 2nd Ed Core pp. 95–96: 6 Mandatory Power Construction Categories
 * Each category is either 5 SP (more flexible/potent) or 2 SP (more restricted).
 * Base SP = 12 SP (all 2s) to 30 SP (all 5s).
 */
export const CORPS_POWER_CATEGORIES: PowerCategoryChoice[] = [
  {
    id: 'range',
    label: '1. Range',
    highLabel: 'Ranged',
    highDesc: 'Line of Sight / CORPS Range Diff',
    highSp: 5,
    lowLabel: 'Non-Ranged',
    lowDesc: 'Touch or Self range only',
    lowSp: 2,
  },
  {
    id: 'target',
    label: '2. Target Scope',
    highLabel: 'Others',
    highDesc: 'Affects other targets (or self)',
    highSp: 5,
    lowLabel: 'Self Only',
    lowDesc: 'Affects only the user',
    lowSp: 2,
  },
  {
    id: 'visibility',
    label: '3. Signature',
    highLabel: 'Invisible',
    highDesc: 'Subtle / no obvious visual or audio signature',
    highSp: 5,
    lowLabel: 'Visible',
    lowDesc: 'Obvious glow, flash, beam, or sound',
    lowSp: 2,
  },
  {
    id: 'energy',
    label: '4. Energy Cost',
    highLabel: 'Constant',
    highDesc: 'No Exertion or POW drain per activation',
    highSp: 5,
    lowLabel: 'Drain',
    lowDesc: 'Drains Exertion / POW when used',
    lowSp: 2,
  },
  {
    id: 'control',
    label: '5. Activation',
    highLabel: 'Conscious',
    highDesc: 'Activated and turned off at will',
    highSp: 5,
    lowLabel: 'Automatic',
    lowDesc: 'Always-on or triggered involuntarily',
    lowSp: 2,
  },
  {
    id: 'source',
    label: '6. Origin / Focus',
    highLabel: 'Inherent',
    highDesc: 'Innate ability; cannot be taken away',
    highSp: 5,
    lowLabel: 'Focused',
    lowDesc: 'Requires focus item, device, or ritual medium',
    lowSp: 2,
  },
];

export type PowerLimitationGroup =
  | 'Activation & Prep Time'
  | 'Concentration & Gestures'
  | 'Limited Uses / Charges'
  | 'Focus & Device'
  | 'Target, Material & Conditions'
  | 'Range, Area & Effect'
  | 'Drain, Backlash & Control';

export const POWER_LIMITATION_GROUPS: PowerLimitationGroup[] = [
  'Activation & Prep Time',
  'Concentration & Gestures',
  'Limited Uses / Charges',
  'Focus & Device',
  'Target, Material & Conditions',
  'Range, Area & Effect',
  'Drain, Backlash & Control',
];

export interface PowerLimitationDef {
  id: string;
  group: PowerLimitationGroup;
  label: string;
  spReduction: number;
  note: string;
  extraExertion?: number;
  extraDifficulty?: number;
}

export interface CustomPowerLimitation {
  id: string;
  label: string;
  spReduction: number;
  note?: string;
}

/**
 * Full CORPS 2nd Edition Core Book Limitations (pp. 96–98)
 * Every tiered/list value from the core book tables is selectable individually.
 */
export const CORPS_POWER_LIMITATIONS: PowerLimitationDef[] = [
  // Activation & Prep Time
  { id: 'prep_1_phase', group: 'Activation & Prep Time', label: 'Extra Time: 1 Phase', spReduction: 1, note: 'Requires 1 full combat phase of preparation before activation.' },
  { id: 'prep_1_turn', group: 'Activation & Prep Time', label: 'Extra Time: 1 Turn (5 sec)', spReduction: 2, note: 'Requires 1 full turn (5 seconds) to charge or invoke.' },
  { id: 'prep_1_min', group: 'Activation & Prep Time', label: 'Extra Time: 1 Minute', spReduction: 3, note: 'Requires 1 full minute of uninterrupted preparation.' },
  { id: 'prep_10_min', group: 'Activation & Prep Time', label: 'Extra Time: 10 Minutes', spReduction: 4, note: 'Requires 10 minutes of setup or ritual preparation.' },
  { id: 'prep_1_hour', group: 'Activation & Prep Time', label: 'Extra Time: 1 Hour', spReduction: 5, note: 'Requires 1 hour of dedicated ritual/preparation.' },
  { id: 'prep_1_day', group: 'Activation & Prep Time', label: 'Extra Time: 1 Day', spReduction: 6, note: 'Requires a full day of preparation before triggering.' },
  { id: 'ritual_prep', group: 'Activation & Prep Time', label: 'Complex Ritual / Multi-Step Prep', spReduction: 3, note: 'Requires specific sequence, circle, or multi-step invocation.' },

  // Concentration & Gestures
  { id: 'gesture_only', group: 'Concentration & Gestures', label: 'Gestures Required', spReduction: 1, note: 'Must move hands/arms freely to activate.' },
  { id: 'incantation_only', group: 'Concentration & Gestures', label: 'Incantation / Speech Required', spReduction: 1, note: 'Must speak audibly and clearly to activate.' },
  { id: 'gesture', group: 'Concentration & Gestures', label: 'Gestures & Incantation Required', spReduction: 2, note: 'Must both speak aloud and gesture freely to activate.' },
  { id: 'stationary', group: 'Concentration & Gestures', label: 'Must Remain Stationary', spReduction: 2, note: 'Cannot move while activating or maintaining the power.' },
  { id: 'concentration', group: 'Concentration & Gestures', label: 'Requires Concentration', spReduction: 3, note: 'Taking damage or splitting attention interrupts or ends the effect.' },
  { id: 'full_concentration', group: 'Concentration & Gestures', label: 'Deep / Unbroken Concentration', spReduction: 4, note: 'User is effectively helpless to take other actions while maintaining.' },

  // Limited Uses / Charges
  { id: 'uses_16_day', group: 'Limited Uses / Charges', label: 'Limited Uses: 16 / Day', spReduction: 1, note: 'Maximum 16 activations per 24-hour cycle.' },
  { id: 'uses_8_day', group: 'Limited Uses / Charges', label: 'Limited Uses: 8 / Day', spReduction: 2, note: 'Maximum 8 activations per 24-hour cycle.' },
  { id: 'uses_4_day', group: 'Limited Uses / Charges', label: 'Limited Uses: 4 / Day', spReduction: 3, note: 'Maximum 4 activations per 24-hour cycle.' },
  { id: 'limited_uses', group: 'Limited Uses / Charges', label: 'Limited Uses: 2 / Day', spReduction: 4, note: 'Maximum 2 activations per 24-hour cycle.' },
  { id: 'uses_1_day', group: 'Limited Uses / Charges', label: 'Limited Uses: 1 / Day', spReduction: 5, note: 'Usable only once per day.' },
  { id: 'uses_1_week', group: 'Limited Uses / Charges', label: 'Limited Uses: 1 / Week', spReduction: 6, note: 'Usable only once per week.' },
  { id: 'uses_1_month', group: 'Limited Uses / Charges', label: 'Limited Uses: 1 / Month', spReduction: 7, note: 'Usable only once per month.' },
  { id: 'uses_single', group: 'Limited Uses / Charges', label: 'Single Use / Expendable', spReduction: 8, note: 'One-shot power or single-charge artifact; permanently expended on use.' },

  // Focus & Device
  { id: 'focus_inaccessible', group: 'Focus & Device', label: 'Focus: Inaccessible / Hard-to-Take', spReduction: 1, note: 'Worn/implanted or concealed focus; takes time or restraint to remove.' },
  { id: 'focus_accessible', group: 'Focus & Device', label: 'Focus: Accessible / Disarmable', spReduction: 2, note: 'Held or exposed item that can be grabbed or disarmed in combat.' },
  { id: 'focus_bulky', group: 'Focus & Device', label: 'Focus: Bulky / Obvious', spReduction: 2, note: 'Heavy, conspicuous, or two-handed device that cannot be easily hidden.' },
  { id: 'focus_consumable', group: 'Focus & Device', label: 'Focus: Consumable Material Component', spReduction: 2, note: 'Consumes a physical reagent, fuel, or charge on each activation.' },
  { id: 'breakable_focus', group: 'Focus & Device', label: 'Focus: Breakable / Fragile', spReduction: 3, note: 'Focus item has low AV/durability and stops working if damaged.' },
  { id: 'focus_unique', group: 'Focus & Device', label: 'Focus: Unique / Irreplaceable', spReduction: 3, note: 'Cannot be trivially replaced if lost or destroyed.' },
  { id: 'focus_immobile', group: 'Focus & Device', label: 'Focus: Immobile / Fixed Location', spReduction: 4, note: 'Power only works at a fixed shrine, lab, or heavy stationary rig.' },

  // Target, Material & Conditions
  { id: 'target_common', group: 'Target, Material & Conditions', label: 'Limited Target / Material: Common', spReduction: 1, note: 'Affects only a broad common class (e.g., solids, electronics, firearms).' },
  { id: 'target_uncommon', group: 'Target, Material & Conditions', label: 'Limited Target / Material: Uncommon', spReduction: 2, note: 'Affects only a specific subset (e.g., ferrous metal, fire, canines).' },
  { id: 'specific_target', group: 'Target, Material & Conditions', label: 'Limited Target / Material: Rare', spReduction: 4, note: 'Affects only a narrow/rare class (e.g., silver, ghosts, one bloodline).' },
  { id: 'target_very_rare', group: 'Target, Material & Conditions', label: 'Limited Target / Material: Very Rare / Single', spReduction: 6, note: 'Affects only a single rare substance, entity, or exact target type.' },
  { id: 'target_living_only', group: 'Target, Material & Conditions', label: 'Living Targets Only', spReduction: 2, note: 'Cannot affect machines, undead, constructs, or inanimate matter.' },
  { id: 'target_inanimate_only', group: 'Target, Material & Conditions', label: 'Inanimate Objects Only', spReduction: 2, note: 'Cannot directly target living creatures or biological tissue.' },
  { id: 'cond_common', group: 'Target, Material & Conditions', label: 'Condition / Environment: Common', spReduction: 2, note: 'Works only under a common condition (e.g., daylight, outdoors, dry air).' },
  { id: 'cond_uncommon', group: 'Target, Material & Conditions', label: 'Condition / Environment: Uncommon', spReduction: 3, note: 'Works only under an uncommon condition (e.g., total darkness, rain).' },
  { id: 'cond_rare', group: 'Target, Material & Conditions', label: 'Condition / Environment: Rare', spReduction: 4, note: 'Works only under a rare condition (e.g., full moon, submerged in water).' },
  { id: 'cond_very_rare', group: 'Target, Material & Conditions', label: 'Condition / Environment: Very Rare', spReduction: 6, note: 'Works only under an extreme or scarce condition (e.g., eclipse, consecrated ground).' },

  // Range, Area & Effect
  { id: 'reduced_range_half', group: 'Range, Area & Effect', label: 'Reduced Range: Half Range', spReduction: 1, note: 'Halves effective range (+1 Range Diff penalty).' },
  { id: 'reduced_range', group: 'Range, Area & Effect', label: 'Reduced Range: Short / Close Only', spReduction: 2, note: 'Capped at close/short range (max ~10 m or +2 Range Diff).' },
  { id: 'los_glass_blocked', group: 'Range, Area & Effect', label: 'Blocked by Glass / Transparent Barriers', spReduction: 1, note: 'Cannot pass through glass, force screens, or sealed windows despite LOS.' },
  { id: 'skin_contact', group: 'Range, Area & Effect', label: 'Skin-to-Skin Contact Required', spReduction: 2, note: 'Must make bare skin contact; clothing or armor blocks activation.' },
  { id: 'no_knockback', group: 'Range, Area & Effect', label: 'No Knockback / Physical Impulse', spReduction: 1, note: 'Deals energy/internal effect without physical push or knockback.' },
  { id: 'nonlethal_only', group: 'Range, Area & Effect', label: 'Non-Lethal Effect Only', spReduction: 2, note: 'Power can never inflict Lethal damage.' },
  { id: 'gradual_onset', group: 'Range, Area & Effect', label: 'Gradual / Delayed Onset', spReduction: 2, note: 'Effect builds up over turns/minutes rather than taking effect immediately.' },
  { id: 'reduced_effect_half', group: 'Range, Area & Effect', label: 'Reduced Effect / Half Potency', spReduction: 3, note: 'Output potency or damage is halved compared to full Effective POW.' },

  // Drain, Backlash & Control
  { id: 'extra_exert_1', group: 'Drain, Backlash & Control', label: 'Extra Exertion (+1 Exert)', spReduction: 1, note: 'Costs +1 additional Exertion per activation.', extraExertion: 1 },
  { id: 'heavy_drain', group: 'Drain, Backlash & Control', label: 'Heavy Exertion (+2 Exert)', spReduction: 3, note: 'Costs +2 additional Exertion per activation.', extraExertion: 2 },
  { id: 'extreme_exert_4', group: 'Drain, Backlash & Control', label: 'Extreme Exertion (+4 Exert)', spReduction: 5, note: 'Costs +4 additional Exertion per activation.', extraExertion: 4 },
  { id: 'attr_drain_temp', group: 'Drain, Backlash & Control', label: 'Temporary Attribute Drain', spReduction: 3, note: 'Temporarily drains HLT, WIL, or POW until user rests.' },
  { id: 'side_effect_minor', group: 'Drain, Backlash & Control', label: 'Side Effect: Minor Backlash', spReduction: 2, note: 'Minor sensory disruption, nosebleed, or 1–2 NL backlash on failure.' },
  { id: 'side_effect', group: 'Drain, Backlash & Control', label: 'Side Effect: Moderate Backlash', spReduction: 3, note: 'Failed rolls or overuse inflict moderate NL backlash or hazard.' },
  { id: 'side_effect_major', group: 'Drain, Backlash & Control', label: 'Side Effect: Major Backlash', spReduction: 4, note: 'Significant injury, environmental backlash, or loss of control on failure.' },
  { id: 'side_effect_severe', group: 'Drain, Backlash & Control', label: 'Side Effect: Severe / Lethal Backlash', spReduction: 6, note: 'Severe lethal backlash or catastrophic feedback when roll fails.' },
  { id: 'activation_pen_1', group: 'Drain, Backlash & Control', label: 'Activation Penalty: +1 Diff', spReduction: 1, note: 'Adds +1 Difficulty to every activation roll.', extraDifficulty: 1 },
  { id: 'activation_pen_2', group: 'Drain, Backlash & Control', label: 'Activation Penalty: +2 Diff', spReduction: 2, note: 'Adds +2 Difficulty to every activation roll.', extraDifficulty: 2 },
  { id: 'activation_pen_3', group: 'Drain, Backlash & Control', label: 'Activation Penalty: +3 Diff', spReduction: 3, note: 'Adds +3 Difficulty to every activation roll.', extraDifficulty: 3 },
  { id: 'linked_power', group: 'Drain, Backlash & Control', label: 'Linked to Another Power', spReduction: 2, note: 'Can only be activated simultaneously with another specific power.' },
  { id: 'always_on', group: 'Drain, Backlash & Control', label: 'Always On / Cannot Shut Off', spReduction: 3, note: 'Power stays continuously active and cannot be voluntarily suppressed.' },
  { id: 'uncontrollable', group: 'Drain, Backlash & Control', label: 'Uncontrollable / GM-Triggered', spReduction: 4, note: 'Activates under stress or GM discretion rather than reliable player control.' },
];

export interface PowerEnhancementDef {
  id: string;
  label: string;
  spAdd: number;
  note: string;
}

export const CORPS_POWER_ENHANCEMENTS: PowerEnhancementDef[] = [
  { id: 'armor_piercing', label: 'Armor-Piercing (×0.5 AV)', spAdd: 4, note: 'Halves target conventional AV against this power.' },
  { id: 'selective_area', label: 'Selective Area', spAdd: 3, note: 'Exclude chosen allies inside Area Multiple radius.' },
  { id: 'indirect', label: 'Indirect / Ignores Cover', spAdd: 3, note: 'Originates from another angle or bypasses standard line-of-fire cover.' },
  { id: 'persistent', label: 'Persistent / Maintains Unconscious', spAdd: 3, note: 'Remains active even if user is stunned or loses concentration.' },
  { id: 'nonlethal_toggle', label: 'Variable Lethal / Non-Lethal', spAdd: 2, note: 'User may choose Lethal or Non-Lethal impact on each use.' },
];

export interface PowerBuilderInput {
  name: string;
  powerType: CorpsPowerType;
  powLevel: number;
  fundingMode: PowerFundingMode;
  // 6 mandatory categories: true = high (5 SP), false = low (2 SP)
  ranged: boolean;
  others: boolean;
  invisible: boolean;
  constant: boolean;
  conscious: boolean;
  inherent: boolean;
  // Multiples (CORPS Core pp. 96–97)
  areaMultiple: number;  // 0 = single target, 1 = 2m, 2 = 4m, 3 = 8m, 4 = 16m...
  powerMultiple: number; // 0 = base POW, +1 = +2 effective POW (+3 SP each)
  timeMultiple: number;  // 0 = Instant/1 phase, 1 = 1 turn, 2 = 1 min, 3 = 10 min, 4 = 1 hr, 5 = 1 day, 6 = Perm
  rangeMultiple: number; // 0 = standard LOS/Touch, +1 = -1 Range Diff per step
  // Modifiers
  enhancements: string[];
  limitations: string[];
  /** Multiple custom limitations supported */
  customLimitations: CustomPowerLimitation[];
  /** Legacy single custom limitation fields (migrated automatically on load) */
  customLimitationLabel?: string;
  customLimitationSp?: number;
  // Damage / effect options
  damageMode: 'lethal' | 'nonlethal';
  baseDifficulty: number;
  notes: string;
}

export const DEFAULT_POWER_INPUT: PowerBuilderInput = {
  name: 'Kinetic Blast',
  powerType: 'blast',
  powLevel: 6,
  fundingMode: 'character_pow',
  ranged: true,
  others: true,
  invisible: false,
  constant: false,
  conscious: true,
  inherent: true,
  areaMultiple: 0,
  powerMultiple: 0,
  timeMultiple: 0,
  rangeMultiple: 0,
  enhancements: [],
  limitations: [],
  customLimitations: [],
  damageMode: 'lethal',
  baseDifficulty: 4,
  notes: '',
};

export function normalizePowerInput(raw: Partial<PowerBuilderInput> | null | undefined): PowerBuilderInput {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_POWER_INPUT, enhancements: [], limitations: [], customLimitations: [] };
  }
  let customLimitations: CustomPowerLimitation[] = Array.isArray(raw.customLimitations)
    ? raw.customLimitations
        .filter((c) => c && typeof c === 'object')
        .map((c, idx) => ({
          id: typeof c.id === 'string' && c.id ? c.id : `clim_${idx}_${Date.now().toString(36)}`,
          label: typeof c.label === 'string' ? c.label : '',
          spReduction: Math.max(0, Math.min(20, Math.round(Number(c.spReduction) || 0))),
          note: typeof c.note === 'string' ? c.note : undefined,
        }))
    : [];

  // Migrate legacy single custom limitation if present and customLimitations is empty
  if (
    customLimitations.length === 0 &&
    ((typeof raw.customLimitationLabel === 'string' && raw.customLimitationLabel.trim().length > 0) ||
      (typeof raw.customLimitationSp === 'number' && raw.customLimitationSp > 0))
  ) {
    customLimitations = [
      {
        id: 'clim_legacy',
        label: raw.customLimitationLabel?.trim() || 'Custom Limitation',
        spReduction: Math.max(0, Math.min(20, Math.round(Number(raw.customLimitationSp) || 0))),
      },
    ];
  }

  return {
    ...DEFAULT_POWER_INPUT,
    ...raw,
    enhancements: Array.isArray(raw.enhancements) ? raw.enhancements.filter((x): x is string => typeof x === 'string') : [],
    limitations: Array.isArray(raw.limitations) ? raw.limitations.filter((x): x is string => typeof x === 'string') : [],
    customLimitations,
    customLimitationLabel: undefined,
    customLimitationSp: undefined,
  };
}

export const CORPS_POWER_PRESETS: Array<{ label: string; input: PowerBuilderInput }> = [
  {
    label: 'Pyrokinetic Blast',
    input: {
      ...DEFAULT_POWER_INPUT,
      name: 'Pyrokinetic Blast',
      powerType: 'blast',
      powLevel: 7,
      ranged: true,
      others: true,
      invisible: false,
      constant: false,
      conscious: true,
      inherent: true,
      areaMultiple: 1,
      limitations: ['gesture'],
      customLimitations: [],
      notes: 'Fiery bolt detonating in a 2m radius; targets hit may ignite.',
    },
  },
  {
    label: 'Telekinetic Grasp',
    input: {
      ...DEFAULT_POWER_INPUT,
      name: 'Telekinetic Grasp',
      powerType: 'telekinesis',
      powLevel: 6,
      ranged: true,
      others: true,
      invisible: true,
      constant: false,
      conscious: true,
      inherent: true,
      timeMultiple: 1,
      limitations: ['concentration'],
      customLimitations: [],
      notes: 'Invisible psychokinetic force; remote STR equal to Effective POW.',
    },
  },
  {
    label: 'Force Field Armor',
    input: {
      ...DEFAULT_POWER_INPUT,
      name: 'Force Field Armor',
      powerType: 'armor',
      powLevel: 6,
      ranged: false,
      others: false,
      invisible: false,
      constant: true,
      conscious: true,
      inherent: true,
      timeMultiple: 2,
      customLimitations: [],
      notes: 'Visible shimmering barrier around self granting paranormal AV.',
    },
  },
  {
    label: 'Healing Touch (Add)',
    input: {
      ...DEFAULT_POWER_INPUT,
      name: 'Healing Touch',
      powerType: 'add',
      powLevel: 6,
      ranged: false,
      others: true,
      invisible: false,
      constant: false,
      conscious: true,
      inherent: true,
      timeMultiple: 2,
      limitations: ['gesture', 'heavy_drain'],
      customLimitations: [],
      notes: 'Accelerates natural healing or restores HLT / reduces shock by touch.',
    },
  },
  {
    label: 'Telepathic Dominate',
    input: {
      ...DEFAULT_POWER_INPUT,
      name: 'Telepathic Command',
      powerType: 'dominate',
      powLevel: 6,
      ranged: true,
      others: true,
      invisible: true,
      constant: false,
      conscious: true,
      inherent: true,
      timeMultiple: 1,
      limitations: ['concentration'],
      customLimitations: [],
      notes: 'Subtle mental compulsion; opposed against target WIL.',
    },
  },
  {
    label: 'Phase Teleport',
    input: {
      ...DEFAULT_POWER_INPUT,
      name: 'Phase Blink',
      powerType: 'teleport',
      powLevel: 6,
      ranged: true,
      others: false,
      invisible: false,
      constant: false,
      conscious: true,
      inherent: true,
      rangeMultiple: 1,
      customLimitations: [],
      notes: 'Instant line-of-sight translocation with audible air snap.',
    },
  },
  {
    label: 'Energy Absorb',
    input: {
      ...DEFAULT_POWER_INPUT,
      name: 'Kinetic / Energy Absorb',
      powerType: 'absorb',
      powLevel: 6,
      ranged: false,
      others: false,
      invisible: true,
      constant: true,
      conscious: false,
      inherent: true,
      limitations: ['specific_target'],
      customLimitations: [],
      notes: 'Automatically absorbs incoming energy damage up to POW into stored reserve.',
    },
  },
  {
    label: 'Cyber-Battery Blast (Core p.112)',
    input: {
      ...DEFAULT_POWER_INPUT,
      name: 'Cyber-Arc Emitter',
      powerType: 'blast',
      powLevel: 5,
      fundingMode: 'dedicated_pow',
      ranged: true,
      others: true,
      invisible: false,
      constant: false,
      conscious: true,
      inherent: false,
      enhancements: ['nonlethal_toggle'],
      limitations: ['breakable_focus'],
      customLimitations: [],
      notes: 'Implanted POW-5 cyber-battery (25 AP) powering wrist arc projector.',
    },
  },
];

export const AREA_MULTIPLE_LABELS = [
  'Single Target',
  '2 m radius (1 hex)',
  '4 m radius (2 hexes)',
  '8 m radius (4 hexes)',
  '16 m radius (8 hexes)',
  '32 m radius (16 hexes)',
  '64 m radius (32 hexes)',
];

export const TIME_MULTIPLE_LABELS = [
  'Instant / 1 Phase',
  '1 Turn (5 sec)',
  '1 Minute',
  '10 Minutes',
  '1 Hour',
  '1 Day',
  'Permanent / Indefinite',
];

export interface PowerBuilderResult {
  typeDef: CorpsPowerTypeDef;
  categorySpBreakdown: Array<{ label: string; choice: string; sp: number }>;
  baseCategorySp: number;
  multiplesSp: number;
  enhancementsSp: number;
  limitationsSp: number;
  rawSpCost: number;
  finalSpCost: number;
  finalApCost: number;
  effectivePow: number;
  rangeLabel: string;
  areaLabel: string;
  durationLabel: string;
  activationLabel: string;
  exertionCost: number;
  difficulty: number;
  effectSummary: string;
  limitationsSummary: string;
  enhancementsSummary: string;
  minFloorApplied: boolean;
}

export function calcCorpsPower(rawInput: PowerBuilderInput): PowerBuilderResult {
  const input = normalizePowerInput(rawInput);
  const typeDef = CORPS_POWER_TYPES.find((t) => t.id === input.powerType) || CORPS_POWER_TYPES[0];
  const powLevel = Math.max(1, Math.min(30, Math.round(Number(input.powLevel) || 1)));
  const areaMultiple = Math.max(0, Math.min(6, Math.round(Number(input.areaMultiple) || 0)));
  const powerMultiple = Math.max(0, Math.min(10, Math.round(Number(input.powerMultiple) || 0)));
  const timeMultiple = Math.max(0, Math.min(6, Math.round(Number(input.timeMultiple) || 0)));
  const rangeMultiple = Math.max(0, Math.min(6, Math.round(Number(input.rangeMultiple) || 0)));

  const categorySpBreakdown = [
    {
      label: 'Range',
      choice: input.ranged ? 'Ranged (LOS)' : 'Non-Ranged (Touch/Self)',
      sp: input.ranged ? 5 : 2,
    },
    {
      label: 'Target',
      choice: input.others ? 'Others' : 'Self Only',
      sp: input.others ? 5 : 2,
    },
    {
      label: 'Signature',
      choice: input.invisible ? 'Invisible' : 'Visible',
      sp: input.invisible ? 5 : 2,
    },
    {
      label: 'Energy',
      choice: input.constant ? 'Constant' : 'Drain',
      sp: input.constant ? 5 : 2,
    },
    {
      label: 'Control',
      choice: input.conscious ? 'Conscious' : 'Automatic',
      sp: input.conscious ? 5 : 2,
    },
    {
      label: 'Origin',
      choice: input.inherent ? 'Inherent' : 'Focused',
      sp: input.inherent ? 5 : 2,
    },
  ];

  const baseCategorySp = categorySpBreakdown.reduce((s, c) => s + c.sp, 0);

  // CORPS Core pp. 96–97 Multiples SP additions
  const multiplesSp = areaMultiple * 2 + powerMultiple * 3 + timeMultiple * 2 + rangeMultiple * 2;

  const activeEnhancements = CORPS_POWER_ENHANCEMENTS.filter((e) => input.enhancements.includes(e.id));
  const enhancementsSp = activeEnhancements.reduce((s, e) => s + e.spAdd, 0);

  const activeLimitations = CORPS_POWER_LIMITATIONS.filter((l) => input.limitations.includes(l.id));
  const activeCustomLims = input.customLimitations.filter(
    (c) => (c.spReduction || 0) > 0 || (c.label && c.label.trim().length > 0)
  );
  const customLimSp = activeCustomLims.reduce(
    (sum, c) => sum + Math.max(0, Math.min(20, Math.round(Number(c.spReduction) || 0))),
    0
  );
  const limitationsSp = activeLimitations.reduce((s, l) => s + l.spReduction, 0) + customLimSp;

  const rawSpCost = baseCategorySp + multiplesSp + enhancementsSp - limitationsSp;

  let finalSpCost = Math.max(5, rawSpCost);
  let minFloorApplied = rawSpCost < 5;
  let finalApCost = 0;

  if (input.fundingMode === 'dedicated_pow') {
    // Dedicated POW / Cyber-Battery: POW² AP (Core p. 112: POW 1 = 1 AP .. POW 6 = 36 AP)
    finalApCost = powLevel * powLevel;
  } else if (input.fundingMode === 'divine_skill' || input.powerType === 'divine_miracle') {
    // CORPS Exp p. 23: Religion Secondary Skill (2 SP/lvl) + Tertiary Miracle Specialty (1 SP/lvl)
    finalSpCost = Math.max(3, powLevel * 2 + multiplesSp);
    minFloorApplied = false;
    finalApCost = 0;
  }

  const effectivePow = powLevel + powerMultiple * 2;
  const extraExertFromLims = activeLimitations.reduce((s, l) => s + (l.extraExertion || 0), 0);
  const exertionCost = input.constant
    ? extraExertFromLims
    : Math.max(1, Math.ceil(effectivePow / 2)) + extraExertFromLims;

  const extraDiffFromLims = activeLimitations.reduce((s, l) => s + (l.extraDifficulty || 0), 0);

  const rangeLabel = !input.ranged
    ? input.others
      ? input.limitations.includes('skin_contact')
        ? 'Skin-to-Skin Touch'
        : 'Touch'
      : 'Self'
    : rangeMultiple > 0
      ? `LOS (−${rangeMultiple} Range Diff)`
      : input.limitations.includes('reduced_range')
        ? 'Short LOS (Close Range Only)'
        : input.limitations.includes('reduced_range_half')
          ? 'Half LOS (+1 Range Diff)'
          : 'Line of Sight (CORPS Range Diff)';

  const areaLabel = AREA_MULTIPLE_LABELS[areaMultiple] || `2^${areaMultiple} m radius`;
  const durationLabel = TIME_MULTIPLE_LABELS[timeMultiple] || 'Instant';
  const activationLabel = `${input.conscious ? 'Conscious' : 'Automatic'} · ${
    input.constant && exertionCost === 0 ? 'Constant' : `Drain (${exertionCost} Exert)`
  } · ${input.inherent ? 'Inherent' : 'Focused'}`;

  const halfPotencyNote = input.limitations.includes('reduced_effect_half') ? ' (½ Potency)' : '';

  let effectSummary = '';
  switch (input.powerType) {
    case 'blast': {
      const modeLabel = input.limitations.includes('nonlethal_only')
        ? 'Non-Lethal'
        : input.damageMode === 'lethal'
          ? 'Lethal'
          : 'Non-Lethal';
      effectSummary = `DV ${effectivePow} ${modeLabel}${input.enhancements.includes('armor_piercing') ? ' (AP ×0.5 AV)' : ''}${halfPotencyNote}`;
      break;
    }
    case 'armor':
      effectSummary = `Paranormal AV ${effectivePow}${
        input.limitations.includes('specific_target') || input.limitations.includes('target_uncommon')
          ? ` (AV ${effectivePow * 2} vs limited)`
          : ''
      }${halfPotencyNote}`;
      break;
    case 'telekinesis':
      effectSummary = `Remote STR ${effectivePow} (Lift ${effectivePow * effectivePow} kg)${halfPotencyNote}`;
      break;
    case 'add':
      effectSummary = `+${effectivePow} Attribute/Stat boost${timeMultiple > 0 ? ' / Accelerated Healing' : ''}${halfPotencyNote}`;
      break;
    case 'subtract':
      effectSummary = `−${effectivePow} Target Attribute/Stat penalty${halfPotencyNote}`;
      break;
    case 'absorb':
      effectSummary = `Absorb up to ${effectivePow} DV into temporary POW${halfPotencyNote}`;
      break;
    case 'block':
      effectSummary = `Negate effects up to Power/DV ${effectivePow}${halfPotencyNote}`;
      break;
    case 'dominate':
      effectSummary = `Mental Control / Illusion (POW ${effectivePow} vs Target WIL)${halfPotencyNote}`;
      break;
    case 'teleport': {
      const safeJumpM = Math.pow(2, Math.min(14, effectivePow + rangeMultiple));
      effectSummary = `Instant jump up to ~${safeJumpM >= 1000 ? `${(safeJumpM / 1000).toFixed(1)} km` : `${safeJumpM} m`} (AWR vs Range Diff)`;
      break;
    }
    case 'clairsentience':
      effectSummary = `Remote Sense (Effective POW ${effectivePow}, AWR vs Range Diff)`;
      break;
    case 'detect':
      effectSummary = `Paranormal Detect (Effective POW ${effectivePow}, AWR vs Range Diff)`;
      break;
    case 'create':
      effectSummary = `Manifest up to Size ${effectivePow} (${durationLabel})`;
      break;
    case 'shapeshift':
      effectSummary = `Alter form / ±${Math.ceil(effectivePow / 2)} Size shift`;
      break;
    case 'divine_miracle':
      effectSummary = `Religion / Miracle Specialty Lvl ${effectivePow} (WIL)`;
      break;
  }

  const limParts = activeLimitations.map((l) => `${l.label} (−${l.spReduction})`);
  for (const c of activeCustomLims) {
    limParts.push(`${c.label.trim() || 'Custom Limitation'} (−${Math.max(0, Math.round(Number(c.spReduction) || 0))})`);
  }
  const limitationsSummary = limParts.length > 0 ? limParts.join(', ') : 'None';
  const enhancementsSummary =
    activeEnhancements.length > 0
      ? activeEnhancements.map((e) => `${e.label} (+${e.spAdd})`).join(', ')
      : 'None';

  const difficulty = Math.max(1, Math.min(25, Math.round(Number(input.baseDifficulty) || 4) + extraDiffFromLims));

  return {
    typeDef,
    categorySpBreakdown,
    baseCategorySp,
    multiplesSp,
    enhancementsSp,
    limitationsSp,
    rawSpCost,
    finalSpCost,
    finalApCost,
    effectivePow,
    rangeLabel,
    areaLabel,
    durationLabel,
    activationLabel,
    exertionCost,
    difficulty,
    effectSummary,
    limitationsSummary,
    enhancementsSummary,
    minFloorApplied,
  };
}

export function powerToCharEntry(
  rawInput: PowerBuilderInput,
  result: PowerBuilderResult,
  existingId?: string,
  sourceMeta?: { sourceBuildId?: string; sourceBuildName?: string }
): CharPowerEntry {
  const input = normalizePowerInput(rawInput);
  return {
    id: existingId || `pwr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: input.name.trim() || result.typeDef.shortLabel,
    category: result.typeDef.shortLabel,
    powerLevel: result.effectivePow,
    baseEffect: result.effectSummary,
    rangeLabel: result.rangeLabel,
    areaLabel: result.areaLabel,
    durationLabel: result.durationLabel,
    activationLabel: result.activationLabel,
    limitationsText: result.limitationsSummary,
    apCost: result.finalApCost,
    spCost: result.finalSpCost,
    exertionCost: result.exertionCost,
    difficulty: result.difficulty,
    summary: `${result.typeDef.shortLabel} · ${result.effectSummary} · ${result.rangeLabel} · ${result.areaLabel} · ${result.durationLabel}`,
    notes: input.notes.trim() || undefined,
    payloadJson: JSON.stringify(input),
    sourceBuildId: sourceMeta?.sourceBuildId,
    sourceBuildName: sourceMeta?.sourceBuildName,
  };
}

export function charEntryToPowerInput(entry: CharPowerEntry): PowerBuilderInput | null {
  if (!entry.payloadJson) return null;
  try {
    const parsed = JSON.parse(entry.payloadJson);
    if (parsed && typeof parsed === 'object') {
      return normalizePowerInput(parsed);
    }
  } catch {
    // ignore malformed payload
  }
  return null;
}

