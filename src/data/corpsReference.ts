/**
 * CORPS 2nd Edition & Rules Expansion — Player Quick-Reference Compendium Data
 * Covers: Task Difficulty Chart, Melee Maneuvers (Core + Expansion), Called Shots & Blowthrough,
 * Cover AVs, Concealment & Spotting, Law/Crime/False ID/Travel Fares, Fear World Mods,
 * Mount Riding Rules, and Optional Paranormal Powers & Cyberware Quick-Reference.
 */

export const TASK_DIFFICULTY_CHART = [
  { delta: '≤ 0', roll: 'Auto (No Roll)', pct: '100%', note: 'Automatic success; no roll needed unless opposed.' },
  { delta: '+1', roll: '9 or less', pct: '90%', note: 'Routine under pressure.' },
  { delta: '+2', roll: '7 or less', pct: '70%', note: 'Moderate challenge.' },
  { delta: '+3', roll: '5 or less', pct: '50%', note: 'Difficult (50/50).' },
  { delta: '+4', roll: '3 or less', pct: '30%', note: 'Hard.' },
  { delta: '+5', roll: '1 only', pct: '10%', note: 'Very Hard.' },
  { delta: '+6', roll: 'Long Shot: 1, then 9−', pct: '9%', note: 'CORPS p. 34 Long Shot (roll 1, then re-roll).' },
  { delta: '+7', roll: 'Long Shot: 1, then 7−', pct: '7%', note: 'Near-miraculous.' },
  { delta: '+8', roll: 'Long Shot: 1, then 5−', pct: '5%', note: 'Heroic.' },
  { delta: '+9', roll: 'Long Shot: 1, then 3−', pct: '3%', note: 'Desperate.' },
  { delta: '+10', roll: 'Long Shot: 1, then 1', pct: '1%', note: 'One in a hundred.' },
];

export const TIME_MULTIPLIERS = [
  { mult: '0.25× time', diff: '+2 Diff', note: 'Extreme rush (CORPS p. 38)' },
  { mult: '0.5× time', diff: '+1 Diff', note: 'Hurried (CORPS p. 38)' },
  { mult: '1× time', diff: '+0 Diff', note: 'Standard' },
  { mult: '2× time', diff: '−1 Diff', note: 'Careful' },
  { mult: '5× time', diff: '−2 Diff', note: 'Thorough' },
  { mult: '10× time', diff: '−3 Diff', note: 'Meticulous' },
  { mult: '25× time', diff: '−4 Diff', note: 'Exhaustive' },
  { mult: 'Out of Combat', diff: '−2 Diff', note: 'No stress / calm conditions (CORPS p. 38)' },
];

export const SAMPLE_TASK_DIFFICULTIES = [
  { diff: 2, label: 'Trivial / Easy', ex: 'Drive calmly, climb ladder, notice loud noise' },
  { diff: 4, label: 'Average', ex: 'Pick simple padlock, field-dress minor cut, spot hidden door' },
  { diff: 6, label: 'Challenging', ex: 'Drive in storm, hotwire modern car, treat gunshot bleed' },
  { diff: 8, label: 'Hard', ex: 'Pick high-security lock, perform field surgery, crack encrypted node' },
  { diff: 10, label: 'Formidable', ex: 'Emergency plane landing, defuse unfamiliar smart-bomb' },
  { diff: 12, label: 'Legendary', ex: 'One-handed micro-surgery during turbulence' },
];

export const COMBAT_ACTION_PENALTIES = [
  { actions: '1st Action', pen: '+0 Diff', note: 'Normal single action in 1-second turn' },
  { actions: '2nd Action', pen: '+2 Diff', note: 'Cumulative multi-action penalty' },
  { actions: '3rd Action', pen: '+4 Diff', note: 'Cumulative multi-action penalty' },
  { actions: '4th Action', pen: '+6 Diff', note: 'Cumulative multi-action penalty' },
];

export const COMBAT_ACTION_NOTE =
  'Firing the same gun multiple times at the same target does NOT take consecutive action penalties (only Recoil applies).';

export const FACING_MODIFIERS = [
  { arc: 'Front Arc', defMod: '+0 Diff / +0 Init', note: 'Full awareness and normal attacks/defenses.' },
  {
    arc: 'Side Arc',
    defMod: '+1 Diff / −1 Init',
    note: 'Two-handed longarms firing into strong-hand side arc take an extra +1 Diff (−2 Init total).',
  },
  {
    arc: 'Rear Arc',
    defMod: '+3 Diff / −3 Init',
    note: 'Applies to Initiative, attacks, blocks, and dodges into rear hexes.',
  },
];

export const FOOT_TURN_MODE = [
  { speed: '0–1 m/s', turn: '0 m (free)', note: 'Any facing, kneel, go prone, get up' },
  { speed: '2–3 m/s', turn: '1 m / 60°', note: '1 m per 60° turn' },
  { speed: '4 m/s', turn: '2 m / 60°', note: '2 m per 60° turn' },
  { speed: '5 m/s', turn: '3 m / 60°', note: '3 m per 60° turn' },
  { speed: '6 m/s', turn: '4 m / 60°', note: '4 m per 60° turn' },
  { speed: '7 m/s', turn: '5 m / 60°', note: '5 m per 60° turn' },
  { speed: '8 m/s', turn: '7 m / 60°', note: '7 m per 60° turn' },
  { speed: '9 m/s', turn: '9 m / 60°', note: '9 m per 60° turn' },
];

export const FOOT_TURN_MODE_NOTE =
  'Formula: ceil(speed² / 10) m per 60° turn. Tighter turn: AGL or Running task at Difficulty = velocity + hexes below normal turn mode (failure = fall flat on face).';

export const MELEE_MANEUVERS: { name: string; source: string; diff: string; effect: string }[] = [
  {
    name: 'Punch',
    source: 'Core p. 55',
    diff: '+0 Diff',
    effect: 'NL DV = round(STR/4) [or round((STR + Martial Arts)/4)]. Length 2. Elbows/head = Combination, Length 1.',
  },
  {
    name: 'Kick',
    source: 'Core p. 55',
    diff: '+1 Diff',
    effect: 'NL DV = round(STR/3) [or round((STR + Martial Arts)/3)]. Length 3. Knees = Combination, Length 1.',
  },
  {
    name: 'Grab / Hold',
    source: 'Core pp. 54–56',
    diff: '+0 (or Called Shot)',
    effect:
      'Reduces BOTH combatants’ Base Defense & physical skills by each other’s STR Apt; held limb unusable until breaking free (exceed STR on move Init). Hold damage adds +2 Diff per pt.',
  },
  {
    name: 'Throw',
    source: 'Core p. 56 & Exp p. 12',
    diff: '+0 Diff',
    effect:
      'Martial Arts throw does 0 direct damage; target knocked prone/off-balance (−2 Base Def until Diff 5 AGL recovery). Exp p. 12: max throw distance = STR Apt (m); impact DV from Falling chart.',
  },
  {
    name: 'Block / Parry',
    source: 'Core pp. 54, 57',
    diff: 'Active Def',
    effect:
      'Block adds +Skill to Modified Defense (blocked hit still strikes blocking arm/shield). Parry adds +(Skill − |wpn Init mod|, min −1 penalty) to Modified Defense and deflects blow.',
  },
  {
    name: 'Dodge / Martial Dodge',
    source: 'Core pp. 54, 56',
    diff: 'Active Def',
    effect:
      'Adds +AGL Apt (normal) or +Skill (Martial Arts) to Base Defense, but adds an equal penalty to your own attacks that turn. ONLY AGL Apt applies vs ranged weapons.',
  },
  {
    name: 'Retreat',
    source: 'Core pp. 54, 56',
    diff: 'Active Def',
    effect:
      'Use full AGL instead of AGL Apt as Base Defense; must step back 1 rear hex; −AGL Apt penalty to own attacks.',
  },
  {
    name: 'Lethal Blow',
    source: 'Core p. 55',
    diff: '+0 (+Called Shot/extra dmg)',
    effect:
      'Martial Arts maneuver: extra damage from Called Shot is applied as a SEPARATE lethal attack on top of the normal NL blow.',
  },
  {
    name: 'Disarm',
    source: 'Core p. 56',
    diff: 'Grab + Inc. Dmg Called Shot',
    effect:
      'No damage dealt; defender must pass STR task vs (Attacker STR + extra called shot bonus) or drop item.',
  },
  {
    name: 'Bite',
    source: 'Exp p. 10',
    diff: '+0 Diff',
    effect: 'Length 1; STR/5 (round nearest) Combination damage. Can use Increased Damage attack.',
  },
  {
    name: 'Flying Tackle',
    source: 'Exp p. 10',
    diff: '+1 (Abdomen Grab)',
    effect:
      'Beat target’s STR using your STR + Falling Base DV for your speed (m/s). Success knocks both prone; both take Falling Combination damage for half attacker’s speed.',
  },
  {
    name: 'Scare',
    source: 'Exp p. 10',
    diff: 'Special (1st turn)',
    effect:
      'Charge/leap out aggressively when target is unaware; target rolls WIL vs your Fear Rating + 1 (1st turn only).',
  },
  {
    name: 'Shove',
    source: 'Exp p. 11',
    diff: '−2 Diff',
    effect:
      '0 damage (Falling chart if hitting an obstacle). Distance = (Your STR − Target STR Apt) m (+1 Diff per m past your STR Apt). Target rolls AGL Apt vs distance shoved or falls (miss = you roll AGL Apt or fall).',
  },
  {
    name: 'Slam',
    source: 'Exp p. 11',
    diff: 'Target’s STR (after Grab)',
    effect:
      'Must follow a successful Grab; −2 to your Base Defense. Inflicts (STR + 2)/2 damage to target AND object (0 soft, NL padded, Comb wall/table, Lethal spiked).',
  },
  {
    name: 'Slap / Nail Gouge & Rake',
    source: 'Exp p. 11',
    diff: '+0 Diff',
    effect: 'Length 1; STR/5 (round nearest) Combination damage. Can use Increased Damage attack.',
  },
  {
    name: 'Sweep / Trip',
    source: 'Exp pp. 11–12',
    diff: '+2 (Leg Called Shot)',
    effect:
      'Stationary: target rolls AGL Apt vs attacker STR (fail = 1m fall). Moving: target rolls AGL Apt vs own speed in m/s (fail = fall of half speed). +1 AGL per extra leg/leg-group past 2.',
  },
];

export const CALLED_SHOTS_TABLE: {
  id: string;
  tier: string;
  toHitMod: number;
  locations: string;
}[] = [
  {
    id: 'cs_big',
    tier: 'Big Locations',
    toHitMod: 1,
    locations: 'Chest (3–4), Mid Chest, Abdomen (6), Stomach.',
  },
  {
    id: 'cs_small',
    tier: 'Small Locations',
    toHitMod: 2,
    locations:
      'Head (1), Face, Arm (2,5), Upper Arm, Lower Arm, Ribs, Abdomen (sub-loc), Upper Leg (7,8), Thigh, Lower Leg (9,10), Shin/Calf.',
  },
  {
    id: 'cs_vsmall',
    tier: 'Very Small Locations',
    toHitMod: 3,
    locations: 'Skull, Jaw/Mouth, Throat/Neck, Shoulder, Elbow, Hand, Collar, Groin, Hip/Buttock, Foot.',
  },
  {
    id: 'cs_tiny',
    tier: 'Tiny Locations',
    toHitMod: 4,
    locations: 'Ear, Eye, Fingers, Knee, Toes.',
  },
];

export const CALLED_SHOT_SPECIAL_EFFECTS: { location: string; mod: string; effect: string }[] = [
  {
    location: 'Throat / Neck',
    mod: '+3 Diff',
    effect:
      'Frontal Broken Bone = crushed trachea (treat as "Too Thick" atmosphere; First Aid Diff 7 + med kit/straw, failure adds +1 DV). Rear Broken Bone = paralysis from neck down until healed.',
  },
  {
    location: 'Eye',
    mod: '+4 Diff',
    effect: 'Broken Bone = blind in that eye (+5 visual AWR difficulties, usually permanent).',
  },
  {
    location: 'Groin',
    mod: '+3 Diff',
    effect: 'Calculate Knockout Difficulty as a Head hit (2 × (damage + 1)) instead of Abdomen.',
  },
  {
    location: 'Rear Chest',
    mod: '+1 Diff',
    effect: 'Broken Bone = paralysis from chest down on a 1–2 on 1d10 (2− chance).',
  },
  {
    location: 'Rear Stomach',
    mod: '+1 Diff',
    effect: 'Broken Bone = paralysis from abdomen down until healed.',
  },
];

export const BLOWTHROUGH_BLOWOFF_RULES = [
  {
    type: 'Head / Skull',
    threshold: 'DV 10 (Face 8, Jaw/Mouth 6, Throat/Neck 4, Ear 2, Eye 2)',
    effect: 'Head Blowthrough/Blowoff = Autokill EXCEPT Ear, Eye, Jaw/Mouth.',
  },
  {
    type: 'Chest / Mid Chest',
    threshold: 'DV 5 (Ribs 4, Collar 3)',
    effect: 'Chest Blowthrough/Blowoff = Autokill.',
  },
  {
    type: 'Abdomen / Stomach',
    threshold: 'DV 5 (Abdomen 4, Groin 3)',
    effect: 'Automatically an Eventually Fatal Injury.',
  },
  {
    type: 'Arm / Shoulder',
    threshold: 'DV 5 (Upper/Lower Arm 4, Elbow/Hand 3, Fingers 2)',
    effect: 'Automatically an Eventually Fatal Injury.',
  },
  {
    type: 'Upper & Lower Leg',
    threshold: 'Upper Leg / Hip 5 (Thigh 4, Knee 3) · Lower Leg / Shin 5 (Foot 4, Toes 3)',
    effect: 'Automatically an Eventually Fatal Injury.',
  },
];

export const BLOWTHROUGH_BLOWOFF_NOTE =
  'Any Blowthrough/Blowoff that is NOT an Autokill is automatically an Eventually Fatal Injury (Exp p. 9). Core p. 48: 5+ cutting through armor may amputate; beam/projectile > 10 × STR in one hit = blowoff.';

export const COVER_AV_TABLE = [
  { cover: 'Light interior wall or door', av: 'AV 2', note: 'Subtracted directly from incoming DV' },
  { cover: 'Heavy interior wall or door', av: 'AV 3', note: 'Subtracted directly from incoming DV' },
  { cover: 'Heavy exterior door / Light exterior wall (wood) / Vehicle door', av: 'AV 4', note: 'Standard residential wood / car door' },
  { cover: 'Reinforced door', av: 'AV 6+', note: 'Steel-core or security door' },
  { cover: 'Medium exterior wall (brick)', av: 'AV 8', note: 'Brick or standard masonry' },
  { cover: 'Car Engine Block (p. 72)', av: 'AV 10', note: 'Windows AV 1 · Controls AV 2 · Body AV 4' },
  { cover: 'Heavy exterior wall (stone)', av: 'AV 12', note: 'Solid stone or heavy masonry' },
  { cover: 'Reinforced exterior wall', av: 'AV 16+', note: 'Reinforced concrete / bunker wall' },
];

export const COVER_MATERIAL_THICKNESS = [
  { material: 'Water (100 mm)', av: 'AV 1' },
  { material: 'Pine (25 mm)', av: 'AV 2' },
  { material: 'Earth (25 mm)', av: 'AV 2' },
  { material: 'Oak (25 mm)', av: 'AV 3' },
  { material: 'Granite (25 mm)', av: 'AV 5' },
  { material: 'Aluminum alloy (5 mm, TL10–12)', av: 'AV 6' },
  { material: 'Steel (5 mm)', av: 'AV 8 (TL4–7) / AV 10 (TL8–9) / AV 12 (TL10–12)' },
];

export const CONCEALMENT_LEVELS = [
  { attire: 'Baseball cap', maxSize: 5, note: 'Max item Size 5. Spot Diff = Range Diff + (Max − Item Size).' },
  { attire: 'Pocket', maxSize: 5, note: 'Max item Size 5 (small pistol, folding knife, keys).' },
  { attire: 'Shoe', maxSize: 5, note: 'Max item Size 5 (tiny holdout blade or lockpicks).' },
  { attire: 'Boot', maxSize: 9, note: 'Max item Size 9 (boot knife or small handgun).' },
  { attire: 'Ankle holster', maxSize: 9, note: 'Max item Size 9 (compact backup pistol).' },
  { attire: 'Oversized shirt', maxSize: 10, note: 'Max item Size 10 (untucked concealment).' },
  { attire: 'Hip holster under jacket', maxSize: 10, note: 'Max item Size 10 (service handgun at waist).' },
  { attire: 'Jacket w/shoulder holster', maxSize: 12, note: 'Max item Size 12 (e.g. Size 3 pistol → 9 surplus + Range Diff).' },
  { attire: 'Suit w/shoulder holster', maxSize: 13, note: 'Max item Size 13 (tailored jacket drape).' },
  { attire: 'Custom suit w/shoulder holster', maxSize: 14, note: 'Max item Size 14 (cut specifically for concealed carry).' },
  { attire: 'Trench coat', maxSize: 16, note: 'Max item Size 16 visually, but only Max Size 12 vs a frisk (CORPS p. 89).' },
];

export const SPOTTING_MODIFIERS = [
  { factor: 'Plain sight / base range', diff: '⌊(Band+2)/2⌋', note: 'Base AWR check (Band = ⌈√dist⌉; −2 if Out of Combat)' },
  { factor: 'Partially obscured / dim light', diff: '+2', note: 'Twilight or light foliage' },
  { factor: 'Camouflaged / motionless', diff: '+3 to +5', note: 'Or opposed by target Stealth skill' },
  { factor: 'Sound: Whisper / Careful step', diff: '6–8', note: 'Hearing AWR check; +1 Diff per doubling of distance' },
  { factor: 'Sound: Normal speech / Gunshot', diff: '3 / 0', note: 'Gunshots auto-heard for hundreds of meters' },
];

export const LAW_CRIME_REF = [
  {
    offense: 'Misdemeanor: Reckless driving, DWI, Assault, Concealed weapon',
    bail: 'Inf 3 (1,000 Cr)',
    sentence: 'Fine = Crime Inf Cr, or 1 day jail per 10 Cr',
    influence: 'Inf 3',
  },
  {
    offense: 'Misdemeanor: Minor drug possession, Breaking & entering, Manslaughter',
    bail: 'Inf 4 (10 KCr)',
    sentence: 'Fine = Crime Inf Cr, or 1 day jail per 10 Cr',
    influence: 'Inf 4',
  },
  {
    offense: 'Felony: Auto theft, Rape, Assault w/ deadly weapon, Assault w/ intent to kill',
    bail: 'Inf 4 (10 KCr)',
    sentence: 'Trial; +1 favor if innocent, −1 if guilty',
    influence: 'Inf 4',
  },
  {
    offense: 'Felony: Kidnapping, Armed robbery, Drug distribution',
    bail: 'Inf 5 (100 KCr)',
    sentence: 'Local/public figure −1, prior felony +1, related +2',
    influence: 'Inf 5',
  },
  {
    offense: 'Felony: Murder',
    bail: 'Inf 6 (1 MCr)',
    sentence: 'Severe prison / capital; bail by Crime Inf',
    influence: 'Inf 6',
  },
  {
    offense: 'Federal: Trespass on gov’t property, Lying to gov’t agents',
    bail: 'Inf 3 (1,000 Cr)',
    sentence: 'Federal prosecution (Core p. 85–86)',
    influence: 'Inf 3',
  },
  {
    offense: 'Federal: Assault on gov’t agents, Bank robbery, Grand theft gov’t prop., Interstate kidnapping, Air/Sea piracy',
    bail: 'Inf 5 (100 KCr)',
    sentence: 'Federal felony prosecution',
    influence: 'Inf 5',
  },
  {
    offense: 'Federal: Drug smuggling / Treason',
    bail: 'Inf 6 / Inf 7',
    sentence: 'Drug smuggling Inf 6 (1 MCr) · Treason Inf 7 (10 MCr)',
    influence: 'Inf 6–7',
  },
];

export const FALSE_ID_COSTS = [
  { quality: 'Poor (fake driver’s license)', cost: '100 Cr', sp: 'Inf 2', spotDiff: 'Research Diff 4 (visual checks only)' },
  { quality: 'Moderate (real credit card)', cost: '1,000 Cr', sp: 'Inf 3', spotDiff: 'Research Diff 6 (basic computer/visual)' },
  { quality: 'Good (valid passport & federal ID)', cost: '10 KCr', sp: 'Inf 4', spotDiff: 'Research Diff 8 (detailed computer checks)' },
  { quality: 'Excellent (birth, school & medical records)', cost: '100 KCr', sp: 'Inf 5', spotDiff: 'Research Diff 10 (almost any paper trail)' },
  { quality: 'Perfect (complete identity + plastic surgery)', cost: '1 MCr', sp: 'Inf 6', spotDiff: 'Research Diff 12 (incl. bogus acquaintances)' },
];

export const TRAVEL_FARES_REF = [
  { mode: 'On foot / Horse', cost: '—', speed: '3 kph / 6 kph', note: 'Boarding: none (CORPS p. 92)' },
  { mode: 'Stagecoach', cost: '20 Cr / 100km', speed: '12 kph', note: 'Boarding: 1 day' },
  { mode: 'Sailing ship (TL7)', cost: '20 Cr / 100km', speed: '12 kph', note: 'Boarding: 2 days' },
  { mode: 'Steamship (TL7 / TL8+)', cost: '25 / 50 Cr / 100km', speed: '10 / 30 kph', note: 'Boarding: 2 days' },
  { mode: 'Hydrofoil / Hovercraft', cost: '50 Cr / 100km', speed: '100 kph', note: 'Boarding: 60 min' },
  { mode: 'Personal car (city / town / hwy / autobahn)', cost: '10 Cr / 100km', speed: '20 / 50 / 100 / 200 kph', note: 'Boarding: none (fuel & wear)' },
  { mode: 'Taxi / Limousine', cost: '50 / 100 Cr / 100km', speed: 'As road', note: 'Boarding: 5 min / 30 min' },
  { mode: 'City bus / Long distance bus', cost: '5 Cr / 100km', speed: '20 / 100 kph', note: 'Boarding: 10 min / 30 min' },
  { mode: 'Train (TL8 / TL9+) / Bullet train (TL11+)', cost: '5 / 10 Cr / 100km', speed: '50 / 100 / 200 kph', note: 'Boarding: 30 min' },
  { mode: 'Light air charter (for 6)', cost: '100 Cr / 100km', speed: '600 kph', note: 'Boarding: 30 min' },
  { mode: 'Passenger jet (TL10+)', cost: '25 Cr / 100km', speed: '1,000 kph', note: 'Boarding: 60 min · Mods: Cheap ×0.5–0.75, Luxury/Hazard ×2, ≤7d ×1.5, >14d ×0.5' },
];

export const CREATURE_FEAR_WORLD_MODS = [
  { id: 'real_world', label: 'Real World / Gritty (+2 Fear)', mod: 2, note: 'Supernatural or monstrous sights are shocking.' },
  { id: 'standard', label: 'Standard Campaign (+0 Fear)', mod: 0, note: 'Default CORPS baseline.' },
  { id: 'high_magic', label: 'High Magic / Sci-Fi Veteran (−2 Fear)', mod: -2, note: 'Monsters & aliens are known hazards.' },
] as const;

export const MOUNT_RIDING_RULES = [
  'Standard riding skill rolls assume a proper saddle & reins (CORPS Exp p. 109).',
  'Riding without reins: +2 Difficulty (0 penalty if horse is trained to foot/knee pressure commands).',
  'Riding bareback (no saddle): +2 Difficulty (+1 if using a marginal bareback rig).',
  'Boarding, feed, shoeing & grooming cost ~10–15% of average monthly income at any TL.',
  'Mount carrying capacity uses the mount’s STR² (e.g. Arabian STR 12 = 144 kg Full, Belgian STR 14 = 196 kg Full).',
];

export const PARANORMAL_POWERS_REF = [
  {
    name: 'Power Construction (Core pp. 95–98)',
    range: 'Line of Sight (AWR Range Diff)',
    cost: '12–30 SP base (min 5 SP)',
    note: '6 mandatory categories (5 SP / 2 SP each): Ranged/Non-ranged, Others/Self, Invisible/Visible, Constant/Drain, Conscious/Automatic, Inherent/Focused.',
  },
  {
    name: 'Absorb & Block',
    range: 'Self / CORPS Range Diff',
    cost: 'SP (min 5 SP)',
    note: 'Absorb converts incoming energy/damage into POW; Block negates paranormal or physical effects up to POW.',
  },
  {
    name: 'Add & Subtract (incl. Healing)',
    range: 'Touch / CORPS Range Diff',
    cost: 'SP (min 5 SP)',
    note: 'Raises or lowers attributes, skills, or stats by up to POW; Add w/ Time Multiple accelerates healing.',
  },
  {
    name: 'Armor & Blast',
    range: 'Self / CORPS Range Diff',
    cost: 'SP (min 5 SP)',
    note: 'Armor grants paranormal AV based on POW; Blast inflicts Lethal DV = POW (AWR targeting at CORPS range Difficulty).',
  },
  {
    name: 'Clairsentience & Detect',
    range: 'AWR vs CORPS Range Diff',
    cost: 'SP (min 5 SP)',
    note: 'Remote sensing or detecting hidden substances, minds, magic, or hazards across distance.',
  },
  {
    name: 'Create & Shapeshift',
    range: 'Touch / Self',
    cost: 'SP (min 5 SP)',
    note: 'Manifest matter/energy temporarily or permanently; Shapeshift alters form/mass using POW.',
  },
  {
    name: 'Dominate (Mind Control / Illusions)',
    range: 'AWR vs CORPS Range Diff',
    cost: 'SP (min 5 SP)',
    note: 'Control thoughts, project illusions, or command targets (resisted by target WIL).',
  },
  {
    name: 'Teleport & Multiples (Area / Power / Time)',
    range: 'AWR vs CORPS Range Diff',
    cost: 'SP (min 5 SP + Multiples)',
    note: 'Instant spatial jump to visible/known point; Multiples scale area, effective POW, or duration.',
  },
  {
    name: 'Divine Miracles (Exp p. 23)',
    range: 'Variable (AWR Range Diff)',
    cost: 'Religion Secondary Skill (WIL)',
    note: 'Miracles bought as Religion secondary skill with tertiary specialties (Blast, Teleport, Ward, Healing).',
  },
];

export const CYBERWARE_REF = [
  {
    name: 'POW Cyber-Battery (Core p. 112)',
    cost: '1–36 AP / 0 SP (2KCr–72KCr)',
    effect: 'Provides POW 1 to POW 6 dedicated power supply for implanted paranormal-style cyberware.',
  },
  {
    name: 'Attribute Enhancement (Core p. 112)',
    cost: '4–49 AP / 18–15 SP (8KCr–98KCr / 18–15KCr)',
    effect: '+1/+2 (invisible, 4 AP / 18 SP) up to +2/+7 (visible, 49 AP / 15 SP) attribute augmentation.',
  },
  {
    name: 'Implant Armor — Core / IMA / BOP (Core p. 112, Exp p. 43)',
    cost: '1–324 AP / 18–15 SP (2KCr–648KCr)',
    effect: 'Core: +1/0 inv (1 AP/18 SP) to +3/2 vis (25 AP/15 SP). Exp IMA 1–5: AV 0/1 to 0/5 (4–324 AP/18 SP); BOP 1–10 visible plating (1–100 AP/15 SP).',
  },
  {
    name: 'Boosted Reflexes — BOR 1–3 (Exp p. 38)',
    cost: '4 / 36 / 100 AP · 18 SP (8 / 72 / 200 KCr / 18 KCr)',
    effect: 'Grants AGL +1/+2 (BOR 1), +2/+6 (BOR 2), or +3/+10 (BOR 3) for Initiative, defense, and speed.',
  },
  {
    name: 'Implant Blast Weapon (Core p. 113)',
    cost: '4–36 AP / 21 SP (8KCr–72KCr / 21KCr)',
    effect: 'Concealed cyber-weapon dealing DV 1/2 up to DV 2/6 at RM 1.',
  },
  {
    name: 'Computer Interface Jack (Core p. 113)',
    cost: '1 AP / 17 SP (2KCr / 17KCr)',
    effect: 'AWR 1 direct neural link to computers, vehicles, and smart-systems.',
  },
  {
    name: 'Telescopic / Night / Thermal Optics (Core p. 113, Exp p. 48)',
    cost: '1–100 AP / 16–29 SP (2KCr–200KCr)',
    effect: 'TEV 1–5 (+1..+5 AWR, ×5–×20 mag): 1–25 AP/16 SP. Night/Thermal targeting: 4 AP/29 SP (16K/29K). TUV 2–10: 4–100 AP/21 SP.',
  },
  {
    name: 'Stress Analyzer / Lie Detector — SAN 2–10 (Exp p. 48)',
    cost: '4–100 AP / 21 SP (8KCr–200KCr / 21KCr)',
    effect: 'AWR 2–10 micro-tremor/pupil deception analyzer.',
  },
  {
    name: 'Protect — Gases / Breathing / Vacuum / Rad (Core p. 112)',
    cost: '9–16 AP / 18–15 SP (18KCr–32KCr)',
    effect: 'Gases or Self-Contained Breathing: 9 AP / 18 SP (18K/18K). Vacuum or Radiation sealing: 16 AP / 15 SP (32K/15K).',
  },
];

// ═════════════════════════════════════════════════════════════════════════════
// OFFICIAL BTRC SUPPLEMENTS REFERENCE (TimeLords / Dreamtime / Apocalypse)
// ═════════════════════════════════════════════════════════════════════════════

export const TIMELORDS_JUMP_STABILITY = [
  { rating: 'JS 1', status: 'Destroyed / Ignites', effect: 'Destroyed on Jump; volatile fuels, explosives, and batteries ignite or rupture.' },
  { rating: 'JS 2', status: 'Minor Mech Damage', effect: 'Minor spring/mechanical/electronic damage + volatiles ignite (repairable).' },
  { rating: 'JS 3', status: 'Safe if Unloaded', effect: 'Survives Jump intact if unloaded and energy/power cells are removed.' },
  { rating: 'JS 4', status: 'Unaffected', effect: 'Completely unaffected by Jump stress (minor cosmetic surface pitting at worst).' },
];

export const TIMELORDS_MATRIX_MODS = [
  { mod: 'Base Jump Difficulty', value: 'Diff 12', note: '10 sec activation, WIL Matrix skill (TimeLords p.38).' },
  { mod: 'Extra Passenger', value: '+1 Diff each', note: 'Per additional person carried in the Jump field.' },
  { mod: 'Skilled Helper', value: '−2 Diff each', note: 'Helper with ≥ half operator’s Matrix skill (max −6 total).' },
  { mod: 'Poor Destination Description', value: '+3 Diff', note: 'Incomplete, secondhand, or vague coordinates/era.' },
  { mod: 'AWR Impairment', value: '+1 Diff / pt', note: 'Any AWR impairment or sensory interference adds directly.' },
  { mod: 'Phantom Timeline', value: '+3 Diff', note: 'Jumping to or from an unstable/phantom timeline branch.' },
  { mod: 'Space-Only Jump (same time)', value: '−3 Diff', note: 'Spatial relocation within the same instant/timeline.' },
  { mod: 'Extra Leg / Multi-Hop', value: '+1 Diff / leg', note: 'Chained waypoints or relay hops.' },
  { mod: 'Combat / Distractions', value: '+3 to +6 Diff', note: 'Under fire, turbulence, or extreme mental stress.' },
];

export const TIMELORDS_MATRIX_SCATTER = [
  { miss: 0, time: 'On target', space: 'On target', timeline: '0 TL' },
  { miss: 1, time: '1 week', space: '10 km', timeline: '0 TL' },
  { miss: 2, time: '2 weeks', space: '20 km', timeline: '0 TL' },
  { miss: 3, time: '1 month', space: '40 km', timeline: '0 TL' },
  { miss: 4, time: '2 months', space: '80 km', timeline: '1 TL' },
  { miss: 5, time: '4 months', space: '160 km', timeline: '1 TL' },
  { miss: 6, time: '8 months', space: '320 km', timeline: '1 TL' },
  { miss: 7, time: '15 months', space: '640 km', timeline: '2 TL' },
  { miss: 8, time: '2.5 years', space: '1,250 km', timeline: '2 TL' },
  { miss: 9, time: '5 years', space: '2,500 km', timeline: '2 TL' },
  { miss: 10, time: '10 years', space: '5,000 km', timeline: '3 TL' },
  { miss: 11, time: '20 years', space: '10,000 km', timeline: '3 TL' },
  { miss: 12, time: '40 years', space: 'Wrong planet', timeline: '4 TL' },
  { miss: 13, time: '80 years', space: 'Wrong planet', timeline: '4 TL' },
];

export const TIMELORDS_DIVERGENCE = [
  { effect: '0', points: '1 pt', timeframe: '1,000 yr', note: 'Negligible ripple absorbed by history.' },
  { effect: '2', points: '4 pts', timeframe: '250 yr', note: 'Minor personal/local alteration.' },
  { effect: '4', points: '16 pts', timeframe: '60 yr', note: 'Noticeable local historical change.' },
  { effect: '6', points: '64 pts', timeframe: '15 yr', note: 'Regional divergence pressure.' },
  { effect: '8', points: '250 pts', timeframe: '4 yr', note: 'Major historical pivot approaching split.' },
  { effect: '10', points: '1,000 pts', timeframe: '1 yr', note: 'Threshold: spawns a new parallel timeline branch.' },
  { effect: '14', points: '16,000 pts', timeframe: '2 weeks', note: 'Rapid geopolitical / technological split.' },
  { effect: '18', points: '250,000 pts', timeframe: '1 day', note: 'Catastrophic divergence wave.' },
  { effect: '20', points: '1,000,000 pts', timeframe: '6 hours', note: 'Instantaneous macro-historical rupture.' },
];

export const TIMELORDS_BUYING_POWER = [
  { year: '2000 CE', mult: '1.0 Cr', wage: '5.00 Cr/hr' },
  { year: '1990 CE', mult: '1.6 Cr', wage: '3.13 Cr/hr' },
  { year: '1980 CE', mult: '2.5 Cr', wage: '2.00 Cr/hr' },
  { year: '1970 CE', mult: '3.3 Cr', wage: '1.52 Cr/hr' },
  { year: '1950 CE', mult: '5.0 Cr', wage: '1.00 Cr/hr' },
  { year: '1925 CE', mult: '10 Cr', wage: '0.50 Cr/hr' },
  { year: '1900 CE', mult: '12 Cr', wage: '0.42 Cr/hr' },
  { year: '1850 CE', mult: '14 Cr', wage: '0.36 Cr/hr' },
  { year: '1800 CE', mult: '17 Cr', wage: '0.29 Cr/hr' },
  { year: '1600 CE', mult: '20 Cr', wage: '0.25 Cr/hr' },
  { year: '1300 CE', mult: '25 Cr', wage: '0.20 Cr/hr' },
  { year: '1000 CE', mult: '35 Cr', wage: '0.14 Cr/hr' },
  { year: '0 CE', mult: '50 Cr', wage: '0.10 Cr/hr' },
];

export const TIMELORDS_SELF_STR_CALIBRATION = [
  { test: 'Carry (full load)', formula: '(STR + 0)² kg', note: 'Standard CORPS lift baseline.' },
  { test: 'Push (1-arm)', formula: '(STR + 1)² kg', note: 'Single-arm press / shove calibration.' },
  { test: 'Push (2-arm)', formula: '(STR + 2)² kg', note: 'Bench press / pushup (~70% bodyweight).' },
  { test: 'Pull (1-arm)', formula: '(STR + 2)² kg', note: 'Single-arm dead-pull / row.' },
  { test: 'Push (1-leg)', formula: '(STR + 3)² kg', note: 'Single-leg press.' },
  { test: 'Pull (2-arm)', formula: '(STR + 4)² kg', note: 'Two-hand deadlift / heavy haul.' },
  { test: 'Push (2-leg)', formula: '(STR + 5)² kg', note: 'Two-leg squat / leg press.' },
];

export const DREAMTIME_POETIC_DIFF = [
  { duration: '1 sec', diff: 1 },
  { duration: '2–4 sec', diff: 2 },
  { duration: '5–9 sec', diff: 3 },
  { duration: '10–16 sec', diff: 4 },
  { duration: '1 min', diff: 7 },
  { duration: '10 min', diff: 11 },
  { duration: '1 hour', diff: 14 },
];

export const DREAMTIME_HERBS_REF = [
  { name: 'Stip grass', diff: 'Diff 4', time: '1 hr', effect: 'Crushed stems slow bleeding; −1 Diff to First Aid.' },
  { name: 'Bac grass', diff: 'Diff 5', time: '1 hr', effect: 'Bound on wound adds +1 HLT for natural healing (reapply daily).' },
  { name: 'Marion berries', diff: 'Diff 7', time: '4 hr', effect: 'Fresh: +1 AGL briefly; dried tea: awake all night. Crash: −1 AWR until next sunrise/sunset.' },
  { name: 'Shaktbane', diff: 'Diff 9', time: '4 hr', effect: 'Fresh fern: +2 Diff to all magic by/against carrier; −2 Diff coercing unwholesome shakt.' },
  { name: 'Fire eyes', diff: 'Diff 9', time: '4 hr', effect: 'Tossed in fire: reveals events within sight of any fire <1 day’s walk away, OR ignites 1 touched object before sunset.' },
  { name: 'Gonzoroot', diff: 'Diff 8', time: '4 hr', effect: 'Grants Pain Tolerance (or upgrades vs lethal), +2 Initiative (+1 action/turn), all skills +2 Diff, spirit visions; overuse risks permanent possession.' },
  { name: 'Visionroot', diff: 'Diff 8', time: '4 hr', effect: 'Astral spirit walk; AWR task (Diff 10+) for vision info, then Diff 8 HLT task or +1 lethal impairment per pt failed.' },
];

export const DREAMTIME_TALISMANS_REF = [
  { name: 'Sunstone', effect: 'Radiates solar warmth/light and bolsters fire & daytime shakt rituals; wards cold/darkness.' },
  { name: 'Black Tear', effect: 'Dark volcanic charm aiding stealth, spirit wards, and resistance against hostile shakt.' },
  { name: 'Pointed Rock', effect: 'Carved hunter’s talisman focusing strikes, tracking, and wind/stone gifts.' },
  { name: 'Motherstone', effect: 'Sacred Earth Mother focus blessing healing, fertility, hearth protection, and Shamanic rituals.' },
];

export const DREAMTIME_CLAN_RULES = [
  { title: 'Poetic Magic & Aspecting (pp.20–21)', note: '10 SP base framework; every non-Afflicted PC receives 10 free SP. Repeating the same effect permanently subtracts −1 SP outside positively aspected sites (±1 to ±5 SP); max duration 1 week.' },
  { title: 'Clan Far Traveller (p.35)', note: 'Female PCs take −10 AP/SP Physical Lim: +10 Diff to call female-aspected or animal shakt (except Clan shakt, Earth Mother, Moon shakt).' },
  { title: 'Clan Ugrik (p.35)', note: '0-pt Limitation: may never have a great Destiny and cannot start with any Attribute or Skill higher than another Clan’s best PC.' },
  { title: 'Clan Sem (p.36)', note: 'Mandatory Level 2 Psych Lim (−4 AP/SP): deep distrust of outsiders.' },
  { title: 'Taboo Backlash (p.25)', note: 'Breaking spiritual taboos incurs a −1 permanent attribute curse until lifted by Banishing the Unwholesome. Afflicted (POW 1) are immune to spiritual taboo backlashes.' },
];

export const APOCALYPSE_RACES_REF = [
  { race: 'Human', budget: '120 AP / 80 SP', lifespan: 'Normal', magic: 'Any framework (with background)', notes: 'Over age 50 gains Natural Debility in POW.' },
  { race: 'Solarri (Gold Alferi)', budget: '150 AP / 150 SP', lifespan: '~1,200 yr', magic: 'Ritual magic only', notes: 'Sun-aligned high Alferi aristocracy.' },
  { race: 'Lunarri (Silver Alferi)', budget: '150 AP / 150 SP', lifespan: '~1,200 yr', magic: 'Psionics only', notes: 'Lunarri Syndrome: mental block caps tech at late TL9 (25%+ researcher insanity).' },
  { race: 'Obscurarri (Dark Alferi)', budget: '150 AP / 150 SP', lifespan: '~1,200 yr', magic: 'Necromancy only', notes: 'Symbiotic pact with the Living Dead.' },
  { race: 'Indomitarri (Wild Alferi)', budget: '180 AP / 120 SP', lifespan: '~1,200 yr', magic: 'Totemic / Elemental only', notes: 'Annual Dance of the Dead (Diff 15 AGL+HLT) unlocks up to 10 SP totemic power +1 Fame.' },
  { race: 'Half-Alferi', budget: '135 AP / 115 SP', lifespan: '~300 yr', magic: 'Parent-dependent', notes: 'Average of Human + Alferi parent budgets; susceptible to The Rot.' },
  { race: 'Rotted One (Affliction)', budget: '−5 Fame', lifespan: 'Wasting', magic: 'As base race', notes: 'Humans/half-Alferi only. Every 1d10×1d10 days −1 AP (random STR/AGL/HLT); no AP training; undead ignore; turns Zombie on organ failure.' },
];

export const APOCALYPSE_WEATHER_AREA = [
  { mult: 1, radius: '1 m' },
  { mult: 2, radius: '2 m' },
  { mult: 3, radius: '4 m' },
  { mult: 4, radius: '8 m' },
  { mult: 5, radius: '12 m' },
  { mult: 6, radius: '18 m' },
  { mult: 7, radius: '25 m' },
  { mult: 8, radius: '35 m' },
  { mult: 9, radius: '50 m' },
  { mult: 10, radius: '70 m' },
  { mult: 11, radius: '100 m' },
  { mult: 12, radius: '140 m' },
  { mult: 13, radius: '200 m' },
  { mult: 14, radius: '280 m' },
  { mult: 15, radius: '400 m' },
  { mult: 16, radius: '500 m' },
  { mult: 17, radius: '650 m' },
  { mult: 18, radius: '800 m' },
  { mult: 19, radius: '950 m' },
  { mult: 20, radius: '1,100 m' },
];

export const APOCALYPSE_RULES_SUMMARY = [
  { title: 'Power Frameworks (p.32)', note: 'Psionics: max 1 Multiple, headache side effect. Sorcery: prepable combat/utility spells. Ritual: 10m+ casting, >1 Multiple allowed. Devotional: requires Eternal Psych Lim.' },
  { title: 'Aspecting Zones (p.44)', note: 'Damping zones penalize POW/casting; Enhancing zones boost POW or waive limits; Flux zones distort/randomize outcomes and imprint storm-grown Mana roots.' },
  { title: 'Necrology Called Shots (p.30)', note: 'Succeeding on a Necrology check at the called-shot Difficulty adds +1 DV against Living Dead.' },
  { title: 'Dead PC → Ghul Conversion (p.16)', note: 'Fallen PC rising as a Ghul: −1 STR, −1 AGL, AWR = ceil(AWR/2), WIL = ceil(WIL/2), HLT = 0 (—), POW = ceil(WIL/2); retains partial memory and officer authority.' },
  { title: 'Foci & Boosters (pp.45–46)', note: 'Runestones store/focus spells; Mana root grants +5 POW for 1 hr (−1 POW cap crash ~1 day); Alfar Psi-Booster Cyberware augments psionic output; Cacao beans act as addictive power stimulants.' },
];

