import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  HelpCircle,
  MapPin,
  Save,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  ACT_OPTS,
  CalcResult,
  ConventionalInput,
  DEFAULT_CONV,
  DEFAULT_ENERGY,
  DEFAULT_MELEE,
  EnergyInput,
  ILV,
  KO_OPTS,
  LW_OPTS,
  MLV,
  MNT,
  MeleeInput,
  OutputRow,
  SPEC,
  SZ_OPTS,
  calcConventional,
  calcEnergy,
  calcMelee,
} from '../engine/weaponMath';
import {
  CONTROL_QUAL_OPTS,
  ControlQualKey,
  DEFAULT_VEHICLE,
  DRIVE_TYPES,
  DriveTypeKey,
  FUEL_TYPES,
  FuelTypeKey,
  MATERIAL_CLASSES,
  MEDIUM_OPTS,
  MaterialClassKey,
  MediumKey,
  PLANT_TIERS,
  PlantTierKey,
  SEAL_OPTS,
  SEAT_LAYOUT_OPTS,
  SLOPE_OPTS,
  SPECIAL_PLANT_OPTS,
  STREAMLINE_OPTS,
  SUSP_SHIFT_OPTS,
  SealKey,
  SpecialPlantKey,
  VDS_SHAPES,
  VehicleInput,
  VehicleResult,
  VdsShapeKey,
  calcVehicle,
  reactionMaxFuelMult,
} from '../engine/vehicleMath';
import {
  ArmorConstruction,
  ArmorInput,
  DEFAULT_ARMOR,
  DEFAULT_EXPLOSION,
  ExplosionInput,
  SystemSubTab,
  calcArmor,
  calcExplosion,
} from '../engine/systemsMath';
import { BUILD_TEMPLATES, BuildTemplate } from '../data/templates';
import { BuildCategory } from '../lib/storage';
import { CheckField, MiniNumField, NumField, SelField } from './FormFields';
import { WeaponVisual } from './WeaponVisual';
import { VehicleVisual } from './VehicleVisual';
import { ForgeCopyModal, ForgeCopyOption } from './ForgeCopyModal';
import { formatDebugSnapshot, formatExportText, formatRealisticPlainText } from '../utils/formatters';

export type WizardTrack = 'conventional' | 'energy' | 'vehicle' | 'armor' | 'melee' | 'explosion';

export interface WizardCompletePayload {
  category: BuildCategory;
  subTab?: SystemSubTab;
  input: ConventionalInput | EnergyInput | VehicleInput | ArmorInput | MeleeInput | ExplosionInput;
}

interface BuildWizardProps {
  initialTemplate?: BuildTemplate | null;
  initialTrack?: WizardTrack;
  onExit: () => void;
  onSaveBuiltItem: (data: WizardCompletePayload) => void;
  onOpenInCalculator: (data: WizardCompletePayload) => void;
  onSendToMap: (data: WizardCompletePayload) => void;
  onNotify: (msg: string) => void;
}

const TRACK_CARDS: {
  id: WizardTrack;
  title: string;
  subtitle: string;
  example: string;
}[] = [
  {
    id: 'conventional',
    title: 'Conventional Firearm',
    subtitle: 'Design a pistol, rifle, SMG, sniper, shotgun, or cannon from bore & powder up.',
    example: '9mm Pistol · 5.56 Rifle · .50 Sniper',
  },
  {
    id: 'vehicle',
    title: 'Vehicle, Aircraft or Spacecraft',
    subtitle: 'Build a car, racing coupe, truck, tank, helicopter, fighter jet, boat, or starship.',
    example: 'Racing Car · 4×4 Truck · Tank · Spaceship',
  },
  {
    id: 'armor',
    title: 'Armor & Personal Battlesuit',
    subtitle: 'Create concealable vests, tactical plates, medieval plate, shields, or powered battlesuits.',
    example: 'Kevlar Vest · Plate Carrier · Powered Suit',
  },
  {
    id: 'energy',
    title: 'Energy Weapon or Railgun',
    subtitle: 'Build a sci-fi laser, particle beam, maser, plasma projector, or electromagnetic railgun.',
    example: 'Laser Pistol · Rail Rifle · Plasma Cannon',
  },
  {
    id: 'melee',
    title: 'Melee Weapon',
    subtitle: 'Craft a combat knife, sword, spear, axe, or warhammer from length and balance.',
    example: 'Combat Knife · Longsword · Warhammer',
  },
  {
    id: 'explosion',
    title: 'Explosive, Grenade or Warhead',
    subtitle: 'Size a frag grenade, breaching satchel, shaped-charge HEAT warhead, or smoke charge.',
    example: 'Frag Grenade · Breach Satchel · HEAT',
  },
];

const TRACK_STEPS: Record<WizardTrack, string[]> = {
  conventional: [
    'Choose What to Build',
    'Tech Era & Role',
    'Caliber & Bullet',
    'Powder & Power',
    'Action, Barrel & Mag',
    'Ammo & Accessories',
    'Review & Save',
  ],
  energy: [
    'Choose What to Build',
    'Beam Type & Era',
    'Pulse Energy & Optics',
    'Magazine & Handling',
    'Review & Save',
  ],
  vehicle: [
    'Choose What to Build',
    'Environment & Hull',
    'Drive & Controls',
    'Engine & Fuel',
    'Armor & Sealing',
    'Crew & Cargo',
    'Review & Save',
  ],
  armor: [
    'Choose What to Build',
    'Suit vs Shield & Era',
    'Material & Weave',
    'Coverage & Protection',
    'Sealing & Powered Exo',
    'Review & Save',
  ],
  melee: [
    'Choose What to Build',
    'Era & Strike Style',
    'Length, Mass & Craft',
    'Review & Save',
  ],
  explosion: [
    'Choose What to Build',
    'Compound & Charge Mass',
    'Tamping & Warhead Type',
    'Review & Save',
  ],
};

function templateToTrack(tpl: BuildTemplate | null | undefined): WizardTrack {
  if (!tpl) return 'conventional';
  if (tpl.category === 'conventional') return 'conventional';
  if (tpl.category === 'energy') return 'energy';
  if (tpl.category === 'vehicle') return 'vehicle';
  if (tpl.category === 'melee') return 'melee';
  if (tpl.category === 'systems' && tpl.subTab === 'armor') return 'armor';
  if (tpl.category === 'systems' && tpl.subTab === 'explosion') return 'explosion';
  return 'conventional';
}

const GuideBlock: React.FC<{
  explain: string;
  children: React.ReactNode;
}> = ({ explain, children }) => (
  <div className="border-b border-[var(--border-line)] pb-3 mb-3 last:border-b-0 last:pb-0 last:mb-0">
    {children}
    <p className="text-xs text-[var(--ink-muted)] mt-1.5 leading-relaxed">
      <span className="font-semibold text-[var(--ink-main)]">What this changes: </span>
      {explain}
    </p>
  </div>
);

export const BuildWizard: React.FC<BuildWizardProps> = ({
  initialTemplate,
  initialTrack,
  onExit,
  onSaveBuiltItem,
  onOpenInCalculator,
  onSendToMap,
  onNotify,
}) => {
  const startTrack: WizardTrack = initialTemplate
    ? templateToTrack(initialTemplate)
    : initialTrack || 'conventional';

  const [track, setTrack] = useState<WizardTrack>(startTrack);
  const [step, setStep] = useState<number>(initialTemplate ? 1 : 0);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(initialTemplate?.id || '');
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState<boolean>(false);
  const [copyModalOpen, setCopyModalOpen] = useState(false);

  // Isolated wizard draft state for each track
  const [conv, setConv] = useState<ConventionalInput>(() =>
    initialTemplate && templateToTrack(initialTemplate) === 'conventional'
      ? ({ ...DEFAULT_CONV, ...(initialTemplate.input as ConventionalInput) })
      : { ...DEFAULT_CONV }
  );
  const [en, setEn] = useState<EnergyInput>(() =>
    initialTemplate && templateToTrack(initialTemplate) === 'energy'
      ? ({ ...DEFAULT_ENERGY, ...(initialTemplate.input as EnergyInput) })
      : { ...DEFAULT_ENERGY }
  );
  const [veh, setVeh] = useState<VehicleInput>(() =>
    initialTemplate && templateToTrack(initialTemplate) === 'vehicle'
      ? ({ ...DEFAULT_VEHICLE, ...(initialTemplate.input as VehicleInput) })
      : { ...DEFAULT_VEHICLE }
  );
  const [arm, setArm] = useState<ArmorInput>(() =>
    initialTemplate && templateToTrack(initialTemplate) === 'armor'
      ? ({ ...DEFAULT_ARMOR, ...(initialTemplate.input as ArmorInput) })
      : { ...DEFAULT_ARMOR }
  );
  const [mel, setMel] = useState<MeleeInput>(() =>
    initialTemplate && templateToTrack(initialTemplate) === 'melee'
      ? ({ ...DEFAULT_MELEE, ...(initialTemplate.input as MeleeInput) })
      : { ...DEFAULT_MELEE }
  );
  const [exp, setExp] = useState<ExplosionInput>(() =>
    initialTemplate && templateToTrack(initialTemplate) === 'explosion'
      ? ({ ...DEFAULT_EXPLOSION, ...(initialTemplate.input as ExplosionInput) })
      : { ...DEFAULT_EXPLOSION }
  );

  const steps = TRACK_STEPS[track];
  const lastStep = steps.length - 1;
  const isFinalStep = step === lastStep;

  // Always jump cleanly to top when switching steps (prevents mobile scroll glitches)
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [step, track]);

  const matchingTemplates = useMemo(
    () => BUILD_TEMPLATES.filter((t) => templateToTrack(t) === track),
    [track]
  );

  const applyTemplateToDraft = (tpl: BuildTemplate | null) => {
    if (!tpl) {
      setSelectedTemplateId('');
      if (track === 'conventional') setConv({ ...DEFAULT_CONV });
      else if (track === 'energy') setEn({ ...DEFAULT_ENERGY });
      else if (track === 'vehicle') setVeh({ ...DEFAULT_VEHICLE });
      else if (track === 'armor') setArm({ ...DEFAULT_ARMOR });
      else if (track === 'melee') setMel({ ...DEFAULT_MELEE });
      else if (track === 'explosion') setExp({ ...DEFAULT_EXPLOSION });
      return;
    }
    setSelectedTemplateId(tpl.id);
    const t = templateToTrack(tpl);
    setTrack(t);
    if (t === 'conventional') setConv({ ...DEFAULT_CONV, ...(tpl.input as ConventionalInput) });
    else if (t === 'energy') setEn({ ...DEFAULT_ENERGY, ...(tpl.input as EnergyInput) });
    else if (t === 'vehicle') setVeh({ ...DEFAULT_VEHICLE, ...(tpl.input as VehicleInput) });
    else if (t === 'armor') setArm({ ...DEFAULT_ARMOR, ...(tpl.input as ArmorInput) });
    else if (t === 'melee') setMel({ ...DEFAULT_MELEE, ...(tpl.input as MeleeInput) });
    else if (t === 'explosion') setExp({ ...DEFAULT_EXPLOSION, ...(tpl.input as ExplosionInput) });
  };

  // Live calculation for the active track
  const liveCalc = useMemo<{
    weaponRes?: CalcResult;
    vehicleRes?: VehicleResult;
    genericRes?: CalcResult;
  }>(() => {
    if (track === 'conventional') return { weaponRes: calcConventional(conv) };
    if (track === 'energy') return { weaponRes: calcEnergy(en) };
    if (track === 'melee') return { weaponRes: calcMelee(mel) };
    if (track === 'vehicle') return { vehicleRes: calcVehicle(veh) };
    if (track === 'armor') return { genericRes: calcArmor(arm) };
    return { genericRes: calcExplosion(exp) };
  }, [track, conv, en, mel, veh, arm, exp]);

  const activeResult = liveCalc.vehicleRes || liveCalc.weaponRes || liveCalc.genericRes || null;
  const rows: OutputRow[] = activeResult?.rows || [];
  const warnings: string[] = activeResult?.warnings || [];

  // Key metrics summary for the Live Preview panel & mobile summary bar
  const liveMetrics = useMemo<{ label: string; value: string }[]>(() => {
    if (track === 'vehicle' && liveCalc.vehicleRes?.visual) {
      const vis = liveCalc.vehicleRes.visual;
      return [
        {
          label: vis.driveId === 'reaction' ? 'Delta-v' : 'Top Speed',
          value: vis.driveId === 'reaction' ? `${(vis.topMs / 1000).toFixed(2)} km/s` : `${Math.round(vis.topKph)} km/h`,
        },
        { label: 'Loaded Mass', value: vis.totalMassKg >= 1000 ? `${(vis.totalMassKg / 1000).toFixed(2)} t` : `${Math.round(vis.totalMassKg)} kg` },
        { label: 'Hull Fill', value: `${vis.volTotal > 0 ? Math.round((vis.volUsed / vis.volTotal) * 100) : 0}%` },
        { label: 'Armor (F/S/R)', value: `${vis.effAv.F}/${vis.effAv.S}/${vis.effAv.R}` },
      ];
    }
    if ((track === 'conventional' || track === 'energy' || track === 'melee') && liveCalc.weaponRes?.hud) {
      const h = liveCalc.weaponRes.hud;
      return [
        { label: 'CORPS DV', value: h.dvc },
        { label: '3G3 DV', value: h.dv3 },
        { label: 'Mass', value: h.mass },
        { label: 'Range / Cost', value: `${h.rm} · ${h.cost}` },
      ];
    }
    const accents = rows.filter((r): r is Extract<OutputRow, { type: 'data' }> => r.type === 'data' && Boolean(r.accent));
    return accents.slice(0, 4).map((a) => ({
      label: a.label,
      value: a.value.split('·')[0].trim(),
    }));
  }, [track, liveCalc, rows]);

  const buildPayload = (): WizardCompletePayload => {
    if (track === 'conventional') return { category: 'conventional', input: conv };
    if (track === 'energy') return { category: 'energy', input: en };
    if (track === 'vehicle') return { category: 'vehicle', input: veh };
    if (track === 'melee') return { category: 'melee', input: mel };
    if (track === 'armor') return { category: 'systems', subTab: 'armor', input: arm };
    return { category: 'systems', subTab: 'explosion', input: exp };
  };

  const wizardCopyOptions = useMemo<ForgeCopyOption[]>(
    () => [
      {
        id: 'code_full',
        label: 'Full Spec (Code)',
        desc: 'Complete technical & game specification inside a Discord monospace code block.',
        getText: () => formatExportText(activeResult, 'code_full'),
      },
      {
        id: 'corps_only',
        label: 'CORPS Stats',
        desc: 'CORPS 2nd Ed combat and game stats only.',
        getText: () => formatExportText(activeResult, 'corps_only'),
      },
      {
        id: 'g3_only',
        label: '3G3 / Technical',
        desc: 'Guns! Guns! Guns! / VDS technical engineering specs only.',
        getText: () => formatExportText(activeResult, 'g3_only'),
      },
      {
        id: 'realistic_plain',
        label: 'Base / Real Specs',
        desc: 'Plain physical dimensions, mass, ballistics & real-world performance (no RPG stats).',
        getText: () => formatRealisticPlainText(activeResult),
      },
      {
        id: 'timelords',
        label: 'TimeLords / ST',
        desc: 'Converted TimeLords / SpaceTime 3G3 stat block.',
        getText: () => formatExportText(activeResult, 'timelords'),
      },
      {
        id: 'fancy_md',
        label: 'Fancy Markdown',
        desc: 'Rich Discord markdown headers and bulleted sections.',
        getText: () => formatExportText(activeResult, 'fancy_md'),
      },
      {
        id: 'compact',
        label: 'Compact Card',
        desc: 'Short summary card for quick chat pasting.',
        getText: () => formatExportText(activeResult, 'compact'),
      },
      {
        id: 'debug_json',
        label: 'Debug JSON',
        desc: 'Full JSON snapshot of inputs, intermediate formulas, and outputs.',
        getText: () => formatDebugSnapshot({ tab: track, result: activeResult }),
      },
    ],
    [activeResult, track]
  );

  const goBack = () => setStep((s) => Math.max(0, s - 1));
  const goNext = () => setStep((s) => Math.min(lastStep, s + 1));

  // Step-specific intro text
  const stepIntro = useMemo(() => {
    if (step === 0) {
      return {
        title: 'Step 0 · Choose what you want to create',
        desc: 'Pick any item type below. You can start completely blank from zero, or pick an optional starter template if you want a head start.',
      };
    }
    if (isFinalStep) {
      return {
        title: `Final Step · Your completed ${TRACK_CARDS.find((c) => c.id === track)?.title}`,
        desc: 'Review your full physical and game specifications below. You can save it to your Local or Cloud Library (with an optional image), open it in the full calculator, drop it on the Hex Map, or copy the specs.',
      };
    }
    if (track === 'conventional') {
      const intros = [
        null,
        { title: 'Step 1 · Tech Era & Weapon Role', desc: 'First, pick the technology era and whether this gun is held in one hand (pistol), braced on the shoulder (rifle/SMG), or mounted on a tripod/vehicle.' },
        { title: 'Step 2 · Caliber & Bullet Shape', desc: 'Now design the bullet itself: how wide the barrel is (caliber), how long the bullet is compared to its width, and what metal core it uses.' },
        { title: 'Step 3 · Propellant Charge & Power', desc: 'Propellant powder is the engine of a firearm. More powder gives higher velocity and damage, up to the safe chamber pressure limit.' },
        { title: 'Step 4 · Action, Barrel Length & Magazine', desc: 'Choose how the gun cycles shots (single-shot, bolt, revolver, semi-auto, full-auto), how long the barrel is, and how ammunition feeds in.' },
        { title: 'Step 5 · Ammo Type & Accessories', desc: 'Finish your firearm with specialized ammo (like hollow point or armor-piercing) and optional optics, muzzle brake, suppressor, or bullpup stock.' },
      ];
      return intros[step] || { title: steps[step], desc: '' };
    }
    if (track === 'energy') {
      const intros = [
        null,
        { title: 'Step 1 · Beam / Electromagnetic Type & Era', desc: 'Pick the energy weapon architecture and Tech Level. Lasers and railguns arrive earliest (TL 11+), while particle beams and plasma come later.' },
        { title: 'Step 2 · Pulse Energy & Focusing Aperture', desc: 'Set how much energy each shot delivers in Joules. More energy boosts damage, while aperture width trades compact length against penetration.' },
        { title: 'Step 3 · Power Pack, Folding & Form Factor', desc: 'Decide how many shots the battery/capacitor holds, how fast it fires, and whether optical beam folds shorten the gun into a pistol or carbine.' },
      ];
      return intros[step] || { title: steps[step], desc: '' };
    }
    if (track === 'vehicle') {
      const intros = [
        null,
        { title: 'Step 1 · Operating Environment, Hull Shape & Size', desc: 'Every VDS vehicle begins with where it travels (road, water, air, or space), its basic 3D hull shape, and overall length. Length scales interior space cubically!' },
        { title: 'Step 2 · Drive System & Handling Controls', desc: 'Choose what pushes the vehicle forward (wheels, tracks, props, jets, rotors, or rockets) and how responsive the steering and suspension are.' },
        { title: 'Step 3 · Power Plant, Fuel & Endurance', desc: 'Pick the engine type, horsepower/kilowatts, and how many hours of fuel to carry. Watch Hull Fill % in the preview—engines and fuel take interior room.' },
        { title: 'Step 4 · Armor Plating, Slope & Sealing', desc: 'Add armor to each side of the hull (Front, Side, Rear, Top, Bottom), angle the front plate for free extra protection, and seal the hull for water or space.' },
        { title: 'Step 5 · Crew, Life Support & Cargo', desc: 'Add seats for crew and passengers, thermal/oxygen systems if needed for space or harsh climates, and cargo space for gear or weapons.' },
      ];
      return intros[step] || { title: steps[step], desc: '' };
    }
    if (track === 'armor') {
      const intros = [
        null,
        { title: 'Step 1 · Wearable Suit vs Shield & Tech Era', desc: 'Choose whether you are building wearable body armor across 6 hit locations, or a single armor plate / handheld ballistic shield.' },
        { title: 'Step 2 · Material Class & Construction', desc: 'Pick the armor material and how it is built. Soft weaves hide under clothes; rigid plates stop all damage types evenly; archaic leather and mail fit low-tech eras.' },
        { title: 'Step 3 · Coverage & Protection Values', desc: arm.mode === 'personal' ? 'Assign an Armor Value (AV) to each body zone you want protected. Leave a zone at 0 to save weight and keep mobility high.' : 'Set the surface area of the shield or plate, its base Armor Value, and any angling/slope.' },
        { title: 'Step 4 · Sealing, Life Support & Powered Exoskeleton', desc: 'Optionally seal the suit for hazardous environments or vacuum, add anti-energy hardening, or mount a TL 11+ powered exoskeleton to carry heavy plate with zero penalty.' },
      ];
      return intros[step] || { title: steps[step], desc: '' };
    }
    if (track === 'melee') {
      const intros = [
        null,
        { title: 'Step 1 · Tech Era & Strike Style', desc: 'Choose the era and primary striking geometry—whether this weapon slashes cleanly, thrusts through gaps, or hits like a heavy warhammer.' },
        { title: 'Step 2 · Length, Weight & Craftsmanship', desc: 'Length sets reach and leverage; weight drives impact damage and determines whether the weapon can be swung comfortably in one hand or requires two.' },
      ];
      return intros[step] || { title: steps[step], desc: '' };
    }
    const intros = [
      null,
      { title: 'Step 1 · Explosive Compound & Charge Mass', desc: 'Choose the explosive chemical (from black powder to TNT or futuristic Pulverite) and how heavy the charge is. Quadrupling weight doubles blast power.' },
      { title: 'Step 2 · Tamping, Confinement & Warhead Type', desc: 'Decide whether the blast is directed (tamped), enclosed by walls, or fitted with a fragmentation shell, shaped-charge anti-armor cone, or smoke cloud.' },
    ];
    return intros[step] || { title: steps[step], desc: '' };
  }, [step, isFinalStep, track, steps, arm.mode]);

  return (
    <div className="pb-20 lg:pb-8">
      {/* Tutorial Top Header Strip */}
      <div className="border border-[var(--border-line)] bg-[var(--bg-well)] px-3 sm:px-4 py-3 mb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <h1 className="text-sm sm:text-base font-bold font-display text-[var(--ink-main)] truncate">
              Build from Scratch · Guided Tutorial
            </h1>
            <span className="hidden sm:inline text-xs font-mono-num text-[var(--ink-muted)]">
              · Step {step} of {lastStep}
            </span>
          </div>
          <button
            type="button"
            onClick={onExit}
            className="min-h-[38px] sm:min-h-0 px-2.5 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] text-[var(--ink-main)] flex items-center gap-1.5 cursor-pointer touch-manipulation"
          >
            <X className="w-3.5 h-3.5" />
            Exit Tutorial
          </button>
        </div>

        {/* Interactive Stepper Bar */}
        <div className="mt-3 flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
          {steps.map((label, idx) => {
            const active = idx === step;
            const done = idx < step;
            return (
              <button
                key={label}
                type="button"
                onClick={() => setStep(idx)}
                className={`min-h-[34px] sm:min-h-0 px-2.5 py-1 text-xs border whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors cursor-pointer touch-manipulation ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                    : done
                      ? 'border-[var(--ok)] bg-[var(--bg-surface)] text-[var(--ok)]'
                      : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:border-[var(--accent)]'
                }`}
              >
                <span className="font-mono-num text-[11px]">{idx}</span>
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Mobile Collapsible Live Preview Strip (Steps 1..N-1 only; Final Step already shows full stats) */}
      {step > 0 && !isFinalStep && (
        <div className="lg:hidden mb-4 border border-[var(--border-line)] bg-[var(--bg-well)]">
          <button
            type="button"
            onClick={() => setMobilePreviewOpen((o) => !o)}
            className="w-full min-h-[44px] px-3 py-2 flex items-center justify-between gap-2 text-left cursor-pointer touch-manipulation"
          >
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-[var(--accent)]">
                Live Build Preview{warnings.length > 0 ? ` · ${warnings.length} tip(s)` : ''}
              </div>
              <div className="text-xs font-mono-num text-[var(--ink-main)] truncate">
                {liveMetrics.slice(0, 3).map((m) => `${m.label}: ${m.value}`).join(' · ')}
              </div>
            </div>
            {mobilePreviewOpen ? <ChevronUp className="w-4 h-4 shrink-0" /> : <ChevronDown className="w-4 h-4 shrink-0" />}
          </button>
          {mobilePreviewOpen && (
            <div className="px-3 pb-3 pt-1 border-t border-[var(--border-line)] space-y-2.5">
              {track === 'vehicle' && liveCalc.vehicleRes?.visual && <VehicleVisual vis={liveCalc.vehicleRes.visual} />}
              {(track === 'conventional' || track === 'energy') && liveCalc.weaponRes?.hud && (
                <WeaponVisual hud={liveCalc.weaponRes.hud} />
              )}
              <div className="grid grid-cols-2 gap-2">
                {liveMetrics.map((m) => (
                  <div key={m.label} className="border border-[var(--border-line)] p-2 bg-[var(--bg-surface)]">
                    <div className="text-[10px] text-[var(--ink-muted)]">{m.label}</div>
                    <div className="text-xs font-mono-num font-semibold text-[var(--ink-main)] break-words">{m.value}</div>
                  </div>
                ))}
              </div>
              {warnings.length > 0 && (
                <div className="border border-[var(--warn)] bg-[var(--bg-surface)] p-2.5 text-xs text-[var(--warn)] space-y-1">
                  <div className="font-semibold">Design Coach Tip</div>
                  {warnings.map((w, i) => (
                    <p key={i} className="leading-snug">• {w}</p>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Main Layout: Full width on Step 0 & Final Step; Split 2-column on Steps 1..N-1 */}
      <div className={step === 0 || isFinalStep ? 'space-y-4' : 'grid grid-cols-1 lg:grid-cols-[1fr_420px] gap-6 items-start'}>
        {/* Primary Step Card */}
        <section className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-4 sm:p-5">
          <div className="pb-3 mb-4 border-b border-[var(--border-line)]">
            <h2 className="text-base sm:text-lg font-bold font-display text-[var(--ink-main)]">
              {stepIntro.title}
            </h2>
            <p className="text-xs sm:text-sm text-[var(--ink-muted)] mt-1 leading-relaxed">
              {stepIntro.desc}
            </p>
          </div>

          {/* ── STEP 0: TRACK & OPTIONAL TEMPLATE ───────────────────────────── */}
          {step === 0 && (
            <div className="space-y-5">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-2.5">
                  1. Pick what you want to build
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {TRACK_CARDS.map((card) => {
                    const selected = track === card.id;
                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => {
                          setTrack(card.id);
                          setSelectedTemplateId('');
                        }}
                        className={`text-left p-3.5 border transition-colors cursor-pointer touch-manipulation ${
                          selected
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                            : 'border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[var(--ink-main)]">
                            {card.title}
                          </span>
                          {selected && <Check className="w-4 h-4 text-[var(--accent)] shrink-0" />}
                        </div>
                        <p className="text-xs text-[var(--ink-muted)] mt-1 leading-relaxed">
                          {card.subtitle}
                        </p>
                        <p className="text-[11px] font-mono-num text-[var(--accent)] mt-2">
                          {card.example}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-4 border-t border-[var(--border-line)]">
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                    2. Optional: Start from a Template (or keep Blank)
                  </h3>
                  <span className="text-xs text-[var(--ink-muted)]">
                    Completely optional — you can customize every number in the next steps
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => applyTemplateToDraft(null)}
                    className={`text-left p-3 border transition-colors cursor-pointer touch-manipulation ${
                      selectedTemplateId === ''
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--ink-main)]">
                        Start Blank (Standard Baseline)
                      </span>
                      {selectedTemplateId === '' && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                    </div>
                    <p className="text-[11px] text-[var(--ink-muted)] mt-1 leading-snug">
                      Build completely from scratch using default baseline numbers and learn each option yourself.
                    </p>
                  </button>

                  {matchingTemplates.map((tpl) => {
                    const picked = selectedTemplateId === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => applyTemplateToDraft(tpl)}
                        className={`text-left p-3 border transition-colors cursor-pointer touch-manipulation ${
                          picked
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                            : 'border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[var(--ink-main)]">
                            {tpl.name}
                          </span>
                          {picked && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                        </div>
                        <p className="text-[11px] text-[var(--ink-muted)] mt-1 leading-snug">
                          {tpl.tagline}
                        </p>
                        <p className="text-[10px] font-mono-num text-[var(--accent)] mt-1.5">
                          {tpl.highlights}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ── CONVENTIONAL FIREARM STEPS 1–5 ──────────────────────────────── */}
          {track === 'conventional' && step === 1 && (
            <div>
              <GuideBlock explain="Sets your civilization's metallurgy and propellant chemistry. TL 6 = flintlock era, TL 9 = WWII, TL 11 = modern day, TL 13+ = sci-fi. Higher TL packs more energy per gram of powder and makes guns lighter.">
                <NumField label="Tech Level (1–19)" value={conv.tl} onChange={(x) => setConv((p) => ({ ...p, tl: x }))} min={1} max={19} />
              </GuideBlock>
              <GuideBlock explain="Pistols are compact one-handed guns (lower recoil control, shorter range cap). Longarms add a 30 cm shoulder stock for stability and accuracy. Heavy mounts are designed for tripods or vehicles.">
                <SelField label="Size / configuration" value={conv.sz} options={SZ_OPTS} onChange={(x) => setConv((p) => ({ ...p, sz: +x }))} />
              </GuideBlock>
              <GuideBlock explain="How the weapon is supported while firing. Hand-held is portable; a Tripod/Semi-fixed or Fixed mount adds support hardware weight but drastically improves long-range accuracy and cuts recoil.">
                <SelField label="Mount" value={conv.mt} options={MNT.map((m, i) => [i, m[1]])} onChange={(x) => setConv((p) => ({ ...p, mt: +x }))} />
              </GuideBlock>
              <GuideBlock explain="Used only to calculate how hard the gun kicks in your character's hands (average adult CORPS Strength is 4). Changing STR does not alter the gun itself.">
                <NumField label="User STR" value={conv.str} onChange={(x) => setConv((p) => ({ ...p, str: x }))} min={1} />
              </GuideBlock>
            </div>
          )}

          {track === 'conventional' && step === 2 && (
            <div>
              <GuideBlock explain="The internal width of the barrel in millimeters (e.g., 5.56 mm for assault rifles, 9 mm for pistols, 12.7 mm for .50 heavy rifles). Wider bullets hold more powder and make larger wounds, while narrower bullets penetrate armor better at the same energy.">
                <NumField label="Bore diameter (mm)" value={conv.d} onChange={(x) => setConv((p) => ({ ...p, d: x }))} step={0.1} min={2} />
              </GuideBlock>
              <GuideBlock explain="How long the bullet is compared to its width. Stubby 2:1 bullets fit compact pistols; sleek 3:1 bullets fly straighter and hit harder at long range for rifles.">
                <SelField label="Projectile L:W ratio" value={conv.lw} options={LW_OPTS} onChange={(x) => setConv((p) => ({ ...p, lw: +x }))} />
              </GuideBlock>
              <GuideBlock explain="Specific gravity (g/cc) of the bullet core. Lead is 11 (standard), Steel is 7 (lighter/faster), Tungsten or DU is 19 (very heavy, carries momentum further downrange).">
                <NumField label="Projectile density (sg)" value={conv.sg} onChange={(x) => setConv((p) => ({ ...p, sg: x }))} step={0.5} min={1} max={25} />
              </GuideBlock>
              <GuideBlock explain="How the cartridge holds its powder. Metallic Cased is standard modern ammo; Caseless (TL 10+) saves ammo weight; Loose powder fits historical muzzleloaders.">
                <SelField
                  label="Propellant / casing"
                  value={conv.ammo}
                  options={[
                    ['cased', 'Cased Cartridge (Standard modern)'],
                    ['caseless', 'Caseless Propellant (TL 10+, lighter ammo)'],
                    ['disp', 'Disposable / Combustible Case'],
                    ['binary', 'Binary Liquid Propellant (TL 11+)'],
                    ['loose', 'Loose Powder (Muzzleloader / archaic)'],
                    ['air', 'Compressed Air / Gas'],
                  ]}
                  onChange={(x) => setConv((p) => ({ ...p, ammo: x as ConventionalInput['ammo'] }))}
                />
              </GuideBlock>
            </div>
          )}

          {track === 'conventional' && step === 3 && (
            <div>
              <GuideBlock explain="Grams of gunpowder burned per shot. Typical loads: ~0.4 g for a 9mm pistol, ~1.7 g for a 5.56mm rifle, ~15 g for a .50 BMG sniper. More powder directly increases muzzle velocity, damage, gun weight, and recoil.">
                <NumField label="Propellant mass (g)" value={conv.pm} onChange={(x) => setConv((p) => ({ ...p, pm: x, tdv: 0 }))} step={0.1} min={0.01} />
              </GuideBlock>
              <GuideBlock explain="Shortcut: if you already have a specific 3G3 Damage Value in mind, type it here (leave at 0 to use your Propellant Mass above). The calculator will automatically compute the exact powder weight needed.">
                <NumField label="Target 3G3 DV (0 = use powder)" value={conv.tdv} onChange={(x) => setConv((p) => ({ ...p, tdv: x }))} step={1} min={0} />
              </GuideBlock>
              <GuideBlock explain="Optional futuristic electrothermal-chemical boost (TL 11+) that zaps the propellant with electricity to add up to +50% muzzle energy at double gun cost. Leave at 0 for normal firearms.">
                <NumField label="Energy-enhanced (J)" value={conv.ee} onChange={(x) => setConv((p) => ({ ...p, ee: x }))} step={50} min={0} />
              </GuideBlock>
            </div>
          )}

          {track === 'conventional' && step === 4 && (
            <div>
              <GuideBlock explain="How the gun reloads each shot. Bolt-action is accurate and strong; Semi-Auto fires once per trigger pull; Select-Fire (AT+SA) lets you switch between single shots and full-auto bursts.">
                <SelField label="Action type" value={conv.act} options={ACT_OPTS} onChange={(x) => setConv((p) => ({ ...p, act: x as ConventionalInput['act'] }))} />
              </GuideBlock>
              <GuideBlock explain="Enter an exact barrel length in centimeters (e.g., 11 cm for a pistol, 45 cm for a rifle), or leave at 0 to let the physics engine calculate the ideal standard barrel length automatically.">
                <NumField label="Custom barrel cm (0 = auto)" value={conv.bl} onChange={(x) => setConv((p) => ({ ...p, bl: x }))} step={1} min={0} />
              </GuideBlock>
              <GuideBlock explain="If Custom Barrel is 0, you can stretch or shorten the standard barrel by a percentage. Longer barrels add up to +21% muzzle energy and better accuracy at the cost of length and weight.">
                <NumField label="Barrel length mod (%)" value={conv.blPct} onChange={(x) => setConv((p) => ({ ...p, blPct: x }))} step={5} min={-80} max={200} />
              </GuideBlock>
              <GuideBlock explain="How rounds are stored: Detachable Clip/Magazine (C) is standard for pistols/rifles, Cylinder (R) for revolvers, External Belt (E) for machine guns, or None for single-shot.">
                <SelField
                  label="Magazine type"
                  value={conv.mag}
                  options={[
                    ['C', 'Detachable Box Magazine / Clip (C)'],
                    ['I', 'Integral Internal Magazine (I)'],
                    ['R', 'Revolving Cylinder (R)'],
                    ['E', 'External Belt / Drum Feed (E)'],
                    ['none', 'None — Single-Loaded'],
                  ]}
                  onChange={(x) => setConv((p) => ({ ...p, mag: x as ConventionalInput['mag'] }))}
                />
              </GuideBlock>
              <GuideBlock explain="Number of cartridges carried ready to fire. More rounds increase loaded gun weight (which slightly slows drawing/Initiative) and raise clip cost.">
                <NumField label="Rounds in mag" value={conv.rds} onChange={(x) => setConv((p) => ({ ...p, rds: x }))} min={1} max={500} />
              </GuideBlock>
            </div>
          )}

          {track === 'conventional' && step === 5 && (
            <div>
              <GuideBlock explain="Special bullets alter how damage works on impact: Hollow Points deal more damage to unarmored targets but struggle against armor; Armor-Piercing (AP) halves target armor at the cost of less flesh damage.">
                <SelField label="Special ammo" value={conv.sp} options={Object.entries(SPEC).map(([k, val]) => [k, val[3]])} onChange={(x) => setConv((p) => ({ ...p, sp: x as ConventionalInput['sp'] }))} />
              </GuideBlock>
              <GuideBlock explain="Trade manufacturing cost for lighter weight or vice versa. Paying more shaves up to 50% off the firearm's mass using advanced alloys.">
                <SelField label="Mass tuning" value={conv.ml} options={MLV.map((m, i) => [i, m[2]])} onChange={(x) => setConv((p) => ({ ...p, ml: +x }))} />
              </GuideBlock>
              <GuideBlock explain="Match-grade machining improves Inherent Accuracy (IA) and CORPS Range Modifier at higher cost; crude construction lowers cost and reliability.">
                <SelField label="IA tuning" value={conv.il} options={ILV.map((m, i) => [i, m[2]])} onChange={(x) => setConv((p) => ({ ...p, il: +x }))} />
              </GuideBlock>
              <GuideBlock explain="Optional hardware upgrades: Bullpup trims 30 cm off a rifle's length, Muzzle Brake cuts recoil, Bipod stabilizes prone shooting, and Optical Scope extends aimed range.">
                <div className="space-y-1">
                  {conv.sz === 0 && (
                    <CheckField label="Bullpup layout (−30 cm overall length)" checked={conv.bpup} onChange={(x) => setConv((p) => ({ ...p, bpup: x }))} />
                  )}
                  <CheckField label="Muzzle brake (reduces recoil)" checked={conv.mbrake} onChange={(x) => setConv((p) => ({ ...p, mbrake: x }))} />
                  <CheckField label="Bipod (improved braced stability)" checked={conv.bipod} onChange={(x) => setConv((p) => ({ ...p, bipod: x }))} />
                  <SelField
                    label="Optical scope"
                    value={conv.sc}
                    options={[
                      [0, 'Iron sights only'],
                      [50, 'Red dot / 2× optic (50m)'],
                      [100, 'Tactical 4× scope (100m)'],
                      [200, 'Long-range sniper scope (200m)'],
                    ]}
                    onChange={(x) => setConv((p) => ({ ...p, sc: +x }))}
                  />
                </div>
              </GuideBlock>
            </div>
          )}

          {/* ── ENERGY / RAILGUN STEPS 1–3 ──────────────────────────────────── */}
          {track === 'energy' && step === 1 && (
            <div>
              <GuideBlock explain="Lasers fire light-speed beams with zero recoil (TL 11+); Railguns launch hypervelocity metal slugs using magnets (TL 11+); Particle Beams & Plasma arrive at higher sci-fi Tech Levels (TL 12+).">
                <SelField
                  label="Energy type"
                  value={en.kind}
                  options={[
                    ['laser', 'Laser (Light-speed beam, 0 recoil, TL 11+)'],
                    ['rail', 'Railgun / Coilgun (Electromagnetic slug, TL 11+)'],
                    ['pb', 'Particle Beam (Charged particle bolt, TL 12+)'],
                    ['maser', 'Maser (Microwave thermal beam, TL 12+)'],
                    ['plasma', 'Plasma Projector (Superheated bolt, TL 12+)'],
                  ]}
                  onChange={(x) => setEn((p) => ({ ...p, kind: x as EnergyInput['kind'] }))}
                />
              </GuideBlock>
              <GuideBlock explain="Higher Tech Level dramatically boosts energy conversion efficiency—meaning smaller batteries, shorter emitter barrels, and lighter weapons for the exact same damage.">
                <NumField label="Tech Level (10–19)" value={en.tl} onChange={(x) => setEn((p) => ({ ...p, tl: x }))} min={10} max={19} />
              </GuideBlock>
            </div>
          )}

          {track === 'energy' && step === 2 && (
            <div>
              <GuideBlock explain="Energy delivered per shot in Joules. Roughly: 500–800 J is pistol-class, 1,200–2,500 J is rifle-class, and 10,000+ J is heavy anti-armor cannon class.">
                <NumField label="Beam / projectile energy (J)" value={en.e} onChange={(x) => setEn((p) => ({ ...p, e: x }))} step={100} min={50} />
              </GuideBlock>
              <GuideBlock explain="Width of the focusing lens or rail bore in mm. Leaving this at 0 automatically picks the tightest safe diameter for maximum penetration; widening it shortens the barrel slightly.">
                <NumField label="Aperture / bore mm (0 = min)" value={en.bd} onChange={(x) => setEn((p) => ({ ...p, bd: x }))} step={1} min={0} />
              </GuideBlock>
              {en.kind === 'rail' && (
                <GuideBlock explain="Railguns fire needle-like solid penetrators. Higher L:W (up to 10:1) and denser core metals (Tungsten = 19 g/cc) boost armor penetration and range.">
                  <NumField label="Projectile density (sg)" value={en.sg} onChange={(x) => setEn((p) => ({ ...p, sg: x }))} step={1} min={2} max={22} />
                </GuideBlock>
              )}
            </div>
          )}

          {track === 'energy' && step === 3 && (
            <div>
              <GuideBlock explain="How many full-power pulses the power cell holds before recharging or swapping packs. More shots add battery mass.">
                <NumField label="Shots per mag" value={en.shots} onChange={(x) => setEn((p) => ({ ...p, shots: x }))} step={5} min={1} />
              </GuideBlock>
              <GuideBlock explain="Choose Pistol (compact 1-handed), Longarm (shoulder stock for better range), or Vehicle/Heavy mount.">
                <SelField label="Size / configuration" value={en.sz} options={SZ_OPTS} onChange={(x) => setEn((p) => ({ ...p, sz: +x }))} />
              </GuideBlock>
              <GuideBlock explain="Mirrors or takedown folds let a long laser/emitter pack into a much shorter housing (+10% tube mass & cost per fold).">
                <NumField label="Beam folds / takedown" value={en.fold} onChange={(x) => setEn((p) => ({ ...p, fold: x }))} min={0} max={3} />
              </GuideBlock>
            </div>
          )}

          {/* ── VEHICLE / SPACECRAFT STEPS 1–5 ──────────────────────────────── */}
          {track === 'vehicle' && step === 1 && (
            <div>
              <GuideBlock explain="Sets engine power density, armor lightness, and radiator size. TL 10 = Cold War, TL 11 = modern day, TL 12 = near-future, TL 13–15 = interplanetary sci-fi.">
                <NumField label="Tech Level (1–19)" value={veh.tl} onChange={(x) => setVeh((p) => ({ ...p, tl: x }))} min={1} max={19} />
              </GuideBlock>
              <GuideBlock explain="Where the vehicle operates. Air is for cars/planes, Water for boats, Submerged for submarines, and Vacuum for spacecraft (which require Pressurized sealing & Life Support).">
                <SelField label="Operating Medium" value={veh.medium} options={MEDIUM_OPTS.map((m) => [m.id, m.label])} onChange={(x) => setVeh((p) => ({ ...p, medium: x as MediumKey }))} />
              </GuideBlock>
              <GuideBlock explain="Basic 3D geometry of the hull. Boxes maximize interior cargo room; Slabs fit low-slung sports cars and tanks; Cylinders suit jets and rockets; Wedge is a sharp pointed delta-dart (very low internal volume, best for stealth drones or lifting bodies).">
                <SelField label="VDS Hull Shape (13 std)" value={veh.shape} options={Object.values(VDS_SHAPES).map((s) => [s.key, s.name])} onChange={(x) => setVeh((p) => ({ ...p, shape: x as VdsShapeKey }))} />
              </GuideBlock>
              <GuideBlock explain="Base longitudinal hull length in meters before front armor slope overhang (e.g., 4.5 m for a car, 8 m for a tank, 15 m for a fighter jet, 40+ m for a spaceship). Doubling length multiplies interior volume by 8×!">
                <NumField label="Base hull length (m)" value={veh.lengthM} onChange={(x) => setVeh((p) => ({ ...p, lengthM: x }))} step={0.5} min={1} />
              </GuideBlock>
              <GuideBlock explain="Aerodynamic or hydrodynamic shaping. Higher streamlining cuts drag and boosts top speed—Optimal streamlining is required to fly supersonic (≥300 m/s).">
                <SelField label="Streamlining" value={veh.streamline} options={STREAMLINE_OPTS.map((s) => [s.id, s.label])} onChange={(x) => setVeh((p) => ({ ...p, streamline: +x }))} />
              </GuideBlock>
            </div>
          )}

          {track === 'vehicle' && step === 2 && (
            <div>
              <GuideBlock explain="What turns engine power into movement. Wheels are fast on roads; Tracks carry heavy tank armor off-road; Jets/Props/Helis fly; Reaction Rockets travel in space.">
                <SelField
                  label="Primary drivetrain / power train"
                  value={veh.drive}
                  options={DRIVE_TYPES.map((d) => [d.id, d.label])}
                  onChange={(x) => {
                    const drv = DRIVE_TYPES.find((d) => d.id === x);
                    setVeh((prev) => ({
                      ...prev,
                      drive: x as DriveTypeKey,
                      medium: drv ? drv.defaultMedium : prev.medium,
                      reactThrottlePct:
                        x === 'reaction' && prev.drive !== 'reaction' && prev.reactThrottlePct >= 100 && prev.tl >= 12
                          ? Math.max(0.0001, Math.min(100, Number(((1000 / reactionMaxFuelMult(prev.tl)) * 100).toFixed(4))))
                          : prev.reactThrottlePct,
                    }));
                  }}
                />
              </GuideBlock>
              <GuideBlock explain="Better steering/flight controls improve cornering and Turn Mode while raising drivetrain cost. Helicopters and agile fighters need Advanced or Best controls.">
                <SelField label="Controls quality" value={veh.controlQual} options={CONTROL_QUAL_OPTS.map((c) => [c.id, c.label])} onChange={(x) => setVeh((p) => ({ ...p, controlQual: x as ControlQualKey }))} />
              </GuideBlock>
              {(veh.drive === 'wheels' || veh.drive === 'tracks' || veh.drive === 'legs_sm' || veh.drive === 'legs_avg' || veh.drive === 'legs_lg') && (
                <GuideBlock explain="Suspension stiffness and travel. Negative values suit flat race tracks; positive values (+1 to +3) build rugged off-road trucks and tanks.">
                  <SelField label="Suspension rating shift" value={veh.suspShift} options={SUSP_SHIFT_OPTS.map((s) => [s.id, s.label])} onChange={(x) => setVeh((p) => ({ ...p, suspShift: +x }))} />
                </GuideBlock>
              )}
              {(veh.drive === 'wheels' || veh.drive === 'tracks') && (
                <GuideBlock explain="Tire/track traction from −3 (hover/slick) up to +3 (wide mud tracks). Higher grip improves braking and cornering at a tiny top-speed trade-off.">
                  <NumField label="Ground contact mod (−3 to +3)" value={veh.groundContact} onChange={(x) => setVeh((p) => ({ ...p, groundContact: x }))} min={-3} max={3} />
                </GuideBlock>
              )}
            </div>
          )}

          {track === 'vehicle' && step === 3 && (
            <div>
              <GuideBlock explain="Engine stress/compactness tier (Durable, Normal, Enhanced, Exotic, Dangerous, Ext. Dangerous, Suicidal). Any non-biologic tier works with Chemical, Fission, Fusion, or Antimatter plants—trading weight for durability and maintenance.">
                <SelField label="Power plant tier" value={veh.plantTier} options={PLANT_TIERS.map((p) => [p.id, p.label])} onChange={(x) => setVeh((p) => ({ ...p, plantTier: x as PlantTierKey }))} />
              </GuideBlock>
              <GuideBlock explain="Optional nuclear, fusion, antimatter, battery, or solar energy source. Pairs the matching VDS fuel grade while keeping your chosen power plant tier.">
                <SelField
                  label="Special plant / energy"
                  value={veh.specialPlant}
                  options={SPECIAL_PLANT_OPTS.map((s) => [s.id, s.label])}
                  onChange={(x) => {
                    const sp = x as SpecialPlantKey;
                    setVeh((prev) => ({
                      ...prev,
                      specialPlant: sp,
                      plantTier: (sp === 'fission' || sp === 'fusion' || sp === 'antimatter') && prev.plantTier === 'biologic' ? 'normal' : prev.plantTier,
                      fuelType: sp === 'fission' ? 'ext_dangerous' : sp === 'fusion' ? 'exotic' : sp === 'antimatter' ? 'suicidal' : prev.fuelType,
                    }));
                  }}
                />
              </GuideBlock>
              <GuideBlock explain="Higher-grade fuels pack more energy per kilogram (shrinking fuel tanks and boosting rocket Isp) at higher cost per ton.">
                <SelField label="Fuel grade" value={veh.fuelType} options={FUEL_TYPES.map((f) => [f.id, f.label])} onChange={(x) => setVeh((p) => ({ ...p, fuelType: x as FuelTypeKey }))} />
              </GuideBlock>
              <GuideBlock explain="Total engine output in kilowatts (1 kW ≈ 1.34 horsepower). Typical values: 100 kW family car, 420 kW sports car, 1,100 kW tank. Set 0 to auto-size!">
                <NumField label="Engine output kW (0 = auto)" value={veh.powerKw} onChange={(x) => setVeh((p) => ({ ...p, powerKw: x }))} step={25} min={0} />
              </GuideBlock>
              <GuideBlock explain="How many hours of operation the fuel tank holds. More hours increase range (or spacecraft Δv) while consuming internal hull volume.">
                <NumField label="Fuel endurance (hours)" value={veh.enduranceH} onChange={(x) => setVeh((p) => ({ ...p, enduranceH: x }))} step={1} min={0} />
              </GuideBlock>
              {veh.drive === 'reaction' && (
                <GuideBlock explain="For rockets & spaceships: controls what fraction of max rocket fuel flow you burn (lower % = gentler acceleration & longer burns, higher % = high-G thrust).">
                  <NumField label="Rocket fuel mult % (0.01–100)" value={veh.reactThrottlePct} onChange={(x) => setVeh((p) => ({ ...p, reactThrottlePct: x }))} step={0.1} min={0.0001} max={100} />
                </GuideBlock>
              )}
            </div>
          )}

          {track === 'vehicle' && step === 4 && (
            <div>
              <GuideBlock explain="Material used for the vehicle's outer armor skin. Light materials cut weight at 2× cost (great for cars & aircraft); Composite is balanced; Heavy shrinks thickness at extra weight.">
                <SelField label="Armor material" value={veh.armorMat} options={MATERIAL_CLASSES.map((m) => [m.id, m.label])} onChange={(x) => setVeh((p) => ({ ...p, armorMat: x as MaterialClassKey }))} />
              </GuideBlock>
              <GuideBlock explain="Armor Value (AV) on each facing of the hull. Civilian cars usually have AV 2–3 (reusing structure as armor); armored cars have AV 10–25; tanks pack AV 80–250+ on the front.">
                <div className="space-y-2">
                  <CheckField label="Structure used as armor (great for light civilian vehicles, ×0.25 Cr)" checked={veh.structAsArmor} onChange={(x) => setVeh((p) => ({ ...p, structAsArmor: x }))} />
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <MiniNumField label="Front AV" value={veh.avF} onChange={(x) => setVeh((p) => ({ ...p, avF: x }))} />
                    <MiniNumField label="Side AV" value={veh.avS} onChange={(x) => setVeh((p) => ({ ...p, avS: x }))} />
                    <MiniNumField label="Rear AV" value={veh.avR} onChange={(x) => setVeh((p) => ({ ...p, avR: x }))} />
                    <MiniNumField label="Top AV" value={veh.avT} onChange={(x) => setVeh((p) => ({ ...p, avT: x }))} />
                    <MiniNumField label="Bottom AV" value={veh.avB} onChange={(x) => setVeh((p) => ({ ...p, avB: x }))} />
                  </div>
                </div>
              </GuideBlock>
              <GuideBlock explain="Angling the frontal armor increases effective protection with ZERO extra weight (e.g., 60° doubles effective front AV!) at the cost of a slightly longer nose.">
                <SelField label="Armor slope angle" value={veh.slope} options={SLOPE_OPTS.map((s) => [s.id, s.label])} onChange={(x) => setVeh((p) => ({ ...p, slope: +x }))} />
              </GuideBlock>
              <GuideBlock explain="Watertight keeps boats afloat; Pressurized is mandatory for spacecraft and NBC-sealed tanks; Submersible resists crushing deep-ocean pressure.">
                <SelField label="Hull sealing" value={veh.sealing} options={SEAL_OPTS.map((s) => [s.id, s.label])} onChange={(x) => setVeh((p) => ({ ...p, sealing: x as SealKey }))} />
              </GuideBlock>
            </div>
          )}

          {track === 'vehicle' && step === 5 && (
            <div>
              <GuideBlock explain="Each operator or passenger adds 80 kg plus seating volume. Pick External / Saddle (0 m³) for motorcycles, ATVs, or jet skis where riders sit outside the hull, or watch Hull Fill % for enclosed cabins.">
                <div className="space-y-1">
                  <NumField label="Crew" value={veh.crew} onChange={(x) => setVeh((p) => ({ ...p, crew: x }))} min={0} />
                  <NumField label="Passengers" value={veh.passengers} onChange={(x) => setVeh((p) => ({ ...p, passengers: x }))} min={0} />
                  <SelField
                    label="Seating density"
                    value={veh.seatLayout}
                    options={SEAT_LAYOUT_OPTS.map((s) => [s.id, s.label])}
                    onChange={(x) => setVeh((p) => ({ ...p, seatLayout: x as VehicleInput['seatLayout'] }))}
                  />
                </div>
              </GuideBlock>
              <GuideBlock explain="Climate control regulates cabin temperature (each level handles ±20°C; space needs Level 3+). Life support supplies breathable air for sealed submarines and spacecraft.">
                <div className="space-y-1">
                  <NumField label="Climate control (±20°C/lvl)" value={veh.climateLvl} onChange={(x) => setVeh((p) => ({ ...p, climateLvl: x }))} min={0} max={4} />
                  <SelField
                    label="Life support"
                    value={veh.lifeSupport}
                    options={[
                      ['none', 'None (open atmosphere)'],
                      ['normal', 'Normal (open-loop air tanks)'],
                      ['regen', 'Regenerative (closed-loop long-range)'],
                    ]}
                    onChange={(x) => setVeh((p) => ({ ...p, lifeSupport: x as VehicleInput['lifeSupport'] }))}
                  />
                </div>
              </GuideBlock>
              <GuideBlock explain="Reserve payload capacity for luggage, trade goods, or gear. Cargo adds both weight (slowing acceleration) and internal volume.">
                <div className="space-y-1">
                  <NumField label="Cargo mass (kg)" value={veh.cargoKg} onChange={(x) => setVeh((p) => ({ ...p, cargoKg: x }))} step={50} min={0} />
                  <NumField label="Cargo volume (m³)" value={veh.cargoM3} onChange={(x) => setVeh((p) => ({ ...p, cargoM3: x }))} step={0.1} min={0} />
                </div>
              </GuideBlock>
            </div>
          )}

          {/* ── ARMOR & PERSONAL ARMOR STEPS 1–4 ────────────────────────────── */}
          {track === 'armor' && step === 1 && (
            <div>
              <GuideBlock explain="Personal Body Armor protects specific human hit locations (Head, Torso, Arms, Hands, Legs, Feet) and tracks encumbrance & optional powered exoskeletons. Armor Plate / Shield sizes a single flat or sloped panel.">
                <SelField
                  label="Armor mode"
                  value={arm.mode}
                  options={[
                    ['personal', 'Personal Body Armor / Suit (6 hit locations)'],
                    ['panel', 'Armor Plate / Ballistic Shield (single panel)'],
                  ]}
                  onChange={(x) => setArm((p) => ({ ...p, mode: x as ArmorInput['mode'] }))}
                />
              </GuideBlock>
              <GuideBlock explain="Higher Tech Level packs far more Armor Value into each millimeter of material—a TL 11 vest is thin and light, whereas TL 5 medieval steel needs more thickness and weight for the same AV.">
                <NumField label="Tech Level (1–19)" value={arm.tl} onChange={(x) => setArm((p) => ({ ...p, tl: x }))} min={1} max={19} />
              </GuideBlock>
              {arm.mode === 'personal' && (
                <GuideBlock explain="Used to calculate total body surface area (1.75 m = 1.80 m² adult human) and how much unpowered armor weight your wearer can carry without Agility penalties (average STR is 4).">
                  <div className="space-y-1">
                    <NumField label="Wearer height (m)" value={arm.wearerHeightM} onChange={(x) => setArm((p) => ({ ...p, wearerHeightM: x }))} step={0.05} min={0.05} />
                    <NumField label="Wearer STR (encumbrance)" value={arm.wearerStr} onChange={(x) => setArm((p) => ({ ...p, wearerStr: x }))} min={1} />
                  </div>
                </GuideBlock>
              )}
            </div>
          )}

          {track === 'armor' && step === 2 && (
            <div>
              <GuideBlock explain="Material class trades mass, thickness, and cost. Light (aramid/titanium) saves 30% weight at 2× cost; Composite is the balanced standard; Heavy is thinner but heavier.">
                <SelField label="Armor material" value={arm.material} options={MATERIAL_CLASSES.map((m) => [m.id, m.label])} onChange={(x) => setArm((p) => ({ ...p, material: x as MaterialClassKey }))} />
              </GuideBlock>
              <GuideBlock explain="How the armor is built determines damage weaknesses (CORPS p. 65): Soft weaves hide under clothes but give ½ AV vs clubs/knives; Rigid plates give full AV against everything; Chainmail & Leather fit medieval eras.">
                <SelField
                  label="Armor construction"
                  value={arm.construction}
                  options={[
                    ['soft', 'Flexible Ballistic Weave (Kevlar / Aramid, TL 9+)'],
                    ['rigid', 'Rigid Plate / Composite Shell (Full AV vs all damage)'],
                    ['chain', 'Chainmail / Linked Metal (TL 4+)'],
                    ['archaic_soft', 'Padded / Heavy Leather (Lightweight archaic)'],
                  ]}
                  onChange={(x) => setArm((p) => ({ ...p, construction: x as ArmorConstruction }))}
                />
              </GuideBlock>
            </div>
          )}

          {track === 'armor' && step === 3 && (
            <div>
              {arm.mode === 'personal' ? (
                <GuideBlock explain="Assign Armor Value (AV) per body zone (0 = uncovered). Quick guide: AV 4–6 stops light handguns, AV 12–16 stops rifle rounds, AV 20+ stops heavy armor-piercing fire. Covering Torso gives ×0.25 blast soak; full-body gives ×0.50.">
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="text-[var(--ink-muted)]">Quick layout:</span>
                      <button
                        type="button"
                        onClick={() => setArm((p) => ({ ...p, avHead: 0, avTorso: Math.max(6, p.avTorso || 6), avArms: 0, avHands: 0, avLegs: 0, avFeet: 0 }))}
                        className="px-2.5 py-1 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                      >
                        Torso Vest Only
                      </button>
                      <button
                        type="button"
                        onClick={() => setArm((p) => ({ ...p, avHead: 8, avTorso: 14, avArms: 4, avHands: 0, avLegs: 4, avFeet: 4 }))}
                        className="px-2.5 py-1 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                      >
                        Tactical Kit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const v = Math.max(6, arm.avTorso || 8);
                          setArm((p) => ({ ...p, avHead: v, avTorso: v, avArms: v, avHands: v, avLegs: v, avFeet: v }));
                        }}
                        className="px-2.5 py-1 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                      >
                        Full Suit (= Torso)
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      <MiniNumField label="Head AV (8%)" value={arm.avHead} onChange={(x) => setArm((p) => ({ ...p, avHead: x }))} />
                      <MiniNumField label="Torso AV (36%)" value={arm.avTorso} onChange={(x) => setArm((p) => ({ ...p, avTorso: x }))} />
                      <MiniNumField label="Arms AV (18%)" value={arm.avArms} onChange={(x) => setArm((p) => ({ ...p, avArms: x }))} />
                      <MiniNumField label="Hands AV (5%)" value={arm.avHands} onChange={(x) => setArm((p) => ({ ...p, avHands: x }))} />
                      <MiniNumField label="Legs AV (27%)" value={arm.avLegs} onChange={(x) => setArm((p) => ({ ...p, avLegs: x }))} />
                      <MiniNumField label="Feet AV (6%)" value={arm.avFeet} onChange={(x) => setArm((p) => ({ ...p, avFeet: x }))} />
                    </div>
                  </div>
                </GuideBlock>
              ) : (
                <>
                  <GuideBlock explain="Total front area of the plate or handheld shield in square meters (a standard police riot shield is ~0.65 m²; a small chest insert plate is ~0.10 m²).">
                    <NumField label="Plate / shield area (m²)" value={arm.panelAreaM2} onChange={(x) => setArm((p) => ({ ...p, panelAreaM2: x }))} step={0.05} min={0.05} />
                  </GuideBlock>
                  <GuideBlock explain="Base Armor Value before sloping. Higher AV linearly increases plate thickness, weight, and cost.">
                    <NumField label="Base Armor Value (AV)" value={arm.panelAv} onChange={(x) => setArm((p) => ({ ...p, panelAv: x }))} min={1} />
                  </GuideBlock>
                  <GuideBlock explain="Tilting a rigid shield or plate increases effective line-of-sight thickness and AV without adding weight.">
                    <SelField label="Armor slope angle" value={arm.slopeDeg} options={SLOPE_OPTS.map((s) => [s.id, s.label])} onChange={(x) => setArm((p) => ({ ...p, slopeDeg: +x }))} />
                  </GuideBlock>
                </>
              )}
            </div>
          )}

          {track === 'armor' && step === 4 && (
            <div>
              <GuideBlock explain="Reflective or ablative surface treatments that boost AV by +50% or ×2 against lasers, plasma, and thermal attacks without adding weight.">
                <SelField
                  label="Energy-hardened armor"
                  value={arm.hardened}
                  options={[
                    [0, 'Standard (×1 vs energy)'],
                    [1, 'Hardened ×1 (+50% vs energy, ×2 Cr)'],
                    [2, 'Hardened ×2 (×2 vs energy, ×4 Cr)'],
                  ]}
                  onChange={(x) => setArm((p) => ({ ...p, hardened: +x }))}
                />
              </GuideBlock>
              {arm.mode === 'personal' && (
                <>
                  <GuideBlock explain="Hermetically seals a full-body suit against toxic gas, radiation, or outer-space vacuum (+10% shell mass, ×2 shell cost). Remember every body zone needs AV > 0 to seal completely!">
                    <div className="space-y-1">
                      <CheckField label="Sealed / Pressurized NBC / Vacuum suit" checked={arm.sealed} onChange={(x) => setArm((p) => ({ ...p, sealed: x }))} />
                      <SelField
                        label="Suit climate control"
                        value={arm.climateLvl}
                        options={[
                          [0, 'None'],
                          [1, 'Level 1 (±20°C)'],
                          [2, 'Level 2 (±40°C)'],
                          [3, 'Level 3 (±60°C orbital / extreme)'],
                        ]}
                        onChange={(x) => setArm((p) => ({ ...p, climateLvl: +x }))}
                      />
                      <NumField label="O₂ / Life support supply (hours)" value={arm.lifeSupportHr} onChange={(x) => setArm((p) => ({ ...p, lifeSupportHr: x }))} step={2} min={0} max={72} />
                    </div>
                  </GuideBlock>
                  <GuideBlock explain="Turns heavy armor into a TL 11+ servo-assisted powered battlesuit! Eliminates all encumbrance penalties and adds +1 to +8 CORPS Strength, powered by a battery pack or TL 13+ micro-fusion cell.">
                    <div className="space-y-1">
                      <CheckField label="Powered servo-assisted exoskeleton (TL 11+)" checked={arm.powered} onChange={(x) => setArm((p) => ({ ...p, powered: x }))} />
                      {arm.powered && (
                        <>
                          <NumField label="Assisted STR bonus (+1 to +8)" value={arm.strBonus} onChange={(x) => setArm((p) => ({ ...p, strBonus: x }))} min={1} max={8} />
                          <SelField
                            label="Suit power pack"
                            value={arm.powerSource}
                            options={[
                              ['battery', 'High-Density Battery Pack (TL 11+)'],
                              ['fusion', 'Micro-Fusion Cell (TL 13+)'],
                            ]}
                            onChange={(x) => setArm((p) => ({ ...p, powerSource: x as ArmorInput['powerSource'] }))}
                          />
                          {arm.powerSource === 'battery' && (
                            <NumField label="Battery operating endurance (hours)" value={arm.powerEnduranceH} onChange={(x) => setArm((p) => ({ ...p, powerEnduranceH: x }))} step={1} min={0.5} />
                          )}
                        </>
                      )}
                    </div>
                  </GuideBlock>
                </>
              )}
            </div>
          )}

          {/* ── MELEE STEPS 1–2 ─────────────────────────────────────────────── */}
          {track === 'melee' && step === 1 && (
            <div>
              <GuideBlock explain="Higher Tech Level represents stronger metallurgy and composites, raising the weapon's own durability (Armor Value) and cost efficiency.">
                <NumField label="Tech Level (1–19)" value={mel.tl} onChange={(x) => setMel((p) => ({ ...p, tl: x }))} min={1} max={19} />
              </GuideBlock>
              <GuideBlock explain="Determines how efficiently weapon leverage converts into damage: Thrust (K7) for daggers/spears, Balanced Cut (K8) for swords, Unbalanced Cut/Impact (K9) for heavy axes and warhammers.">
                <SelField label="Primary strike type" value={mel.k1} options={KO_OPTS} onChange={(x) => setMel((p) => ({ ...p, k1: +x }))} />
              </GuideBlock>
            </div>
          )}

          {track === 'melee' && step === 2 && (
            <div>
              <GuideBlock explain="Total length in centimeters (e.g., 28 cm knife, 110 cm longsword, 210 cm spear). Longer weapons gain extra reach and leverage damage, at the cost of Initiative and concealment.">
                <NumField label="Length (cm)" value={mel.len} onChange={(x) => setMel((p) => ({ ...p, len: x }))} step={5} min={10} />
              </GuideBlock>
              <GuideBlock explain="Weight in kilograms (e.g., 0.35 kg knife, 1.4 kg sword, 2.5 kg greatsword). Heavier weapons hit harder and resist breaking, and eventually require two hands to wield.">
                <NumField label="Mass (kg)" value={mel.m} onChange={(x) => setMel((p) => ({ ...p, m: x }))} step={0.1} min={0.1} />
              </GuideBlock>
              <GuideBlock explain="Check Wooden shaft if building a spear, polearm, or hammer with a wood haft (lowers haft AV and cost compared to solid steel).">
                <CheckField label="Wooden shaft / body" checked={mel.wood} onChange={(x) => setMel((p) => ({ ...p, wood: x }))} />
              </GuideBlock>
            </div>
          )}

          {/* ── EXPLOSIVE STEPS 1–2 ─────────────────────────────────────────── */}
          {track === 'explosion' && step === 1 && (
            <div>
              <GuideBlock explain="Tech Level unlocks higher-energy explosives (TNT at TL 9+, futuristic Pulverite at TL 13+) and governs custom chemical energy density.">
                <NumField label="Tech Level (1–19)" value={exp.tl} onChange={(x) => setExp((p) => ({ ...p, tl: x }))} min={1} max={19} />
              </GuideBlock>
              <GuideBlock explain="Base chemical potency per 0.25 kg: Black Powder (2 DV), TNT / High Explosive (5 DV, modern standard), or Pulverite (7 DV, sci-fi).">
                <SelField
                  label="Explosive compound"
                  value={exp.explosiveType}
                  options={[
                    ['black_powder', 'Black Powder (2 DV / 0.25kg)'],
                    ['tnt', 'TNT / High Explosive (5 DV / 0.25kg, TL 9+)'],
                    ['pulverite', 'Pulverite (7 DV / 0.25kg, TL 13+)'],
                    ['custom_3g3', 'Custom TL Chemical (TL×135 J/g)'],
                  ]}
                  onChange={(x) => setExp((p) => ({ ...p, explosiveType: x as ExplosionInput['explosiveType'] }))}
                />
              </GuideBlock>
              <GuideBlock explain="Weight of the explosive filler in kilograms (0.15 kg for a hand grenade, 1.0 kg for a breaching satchel, 10+ kg for an artillery shell). Quadrupling weight doubles blast DV.">
                <NumField label="Explosive mass (kg)" value={exp.massKg} onChange={(x) => setExp((p) => ({ ...p, massKg: x }))} step={0.05} min={0.01} />
              </GuideBlock>
            </div>
          )}

          {track === 'explosion' && step === 2 && (
            <div>
              <GuideBlock explain="Backing a charge with dirt or sandbags directs ×2 blast power into a wall or door while halving blast backwards. Enclosing walls bounce the shockwave inside rooms.">
                <div className="space-y-1">
                  <CheckField label="Tamped / directional charge (×2 into target)" checked={exp.tamped} onChange={(x) => setExp((p) => ({ ...p, tamped: x }))} />
                  <SelField
                    label="Enclosing walls (blast reflection)"
                    value={exp.enclosedWalls}
                    options={[
                      [0, '0 — Open air'],
                      [1, '1 — Single wall / ground'],
                      [2, '2+ — Enclosed room / trench (+1 DV/step)'],
                    ]}
                    onChange={(x) => setExp((p) => ({ ...p, enclosedWalls: +x }))}
                  />
                </div>
              </GuideBlock>
              <GuideBlock explain="Wrap the charge in a Fragmentation casing (grenades/shells), focus it with a Shaped Charge HEAT cone (anti-tank), or switch to a Smoke/Gas cloud.">
                <div className="space-y-1">
                  <NumField label="Warhead diameter (mm)" value={exp.warheadDiaMm} onChange={(x) => setExp((p) => ({ ...p, warheadDiaMm: x }))} step={5} min={0} />
                  <CheckField label="Fragmentation casing (shrapnel hits by distance)" checked={exp.fragEnabled} onChange={(x) => setExp((p) => ({ ...p, fragEnabled: x }))} />
                  {exp.fragEnabled && (
                    <SelField
                      label="Fragment size (mm)"
                      value={exp.fragSizeMm}
                      options={[
                        [2, '2 mm (high density, light splinters)'],
                        [4, '4 mm (standard hand grenade)'],
                        [6, '6 mm (heavy frag)'],
                        [8, '8 mm (mortar / shell)'],
                      ]}
                      onChange={(x) => setExp((p) => ({ ...p, fragSizeMm: +x as ExplosionInput['fragSizeMm'] }))}
                    />
                  )}
                  <CheckField label="Shaped charge / HEAT anti-armor jet" checked={exp.shapedCharge} onChange={(x) => setExp((p) => ({ ...p, shapedCharge: x }))} />
                  <CheckField label="Smoke / chemical gas cloud mode" checked={exp.smokeGasMode} onChange={(x) => setExp((p) => ({ ...p, smokeGasMode: x }))} />
                </div>
              </GuideBlock>
            </div>
          )}

          {/* ── FINAL STEP: FULL STATS & SAVE ACTIONS ───────────────────────── */}
          {isFinalStep && (
            <div className="space-y-4">
              {/* Primary Action Bar */}
              <div className="flex flex-wrap items-center gap-2 p-3 border border-[var(--border-line)] bg-[var(--bg-well)]">
                <button
                  type="button"
                  onClick={() => onSaveBuiltItem(buildPayload())}
                  className="min-h-[42px] sm:min-h-0 px-4 py-2 text-xs font-semibold bg-[var(--ok)] text-white hover:opacity-90 flex items-center gap-1.5 cursor-pointer touch-manipulation"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save Build (Local / Cloud + Image)
                </button>
                <button
                  type="button"
                  onClick={() => onOpenInCalculator(buildPayload())}
                  className="min-h-[42px] sm:min-h-0 px-3 py-2 text-xs font-semibold border border-[var(--accent)] text-[var(--accent)] bg-[var(--bg-surface)] hover:bg-[var(--accent-soft)] flex items-center gap-1.5 cursor-pointer touch-manipulation"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Open in Full Calculator
                </button>
                <button
                  type="button"
                  onClick={() => onSendToMap(buildPayload())}
                  className="min-h-[42px] sm:min-h-0 px-3 py-2 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] flex items-center gap-1.5 cursor-pointer touch-manipulation"
                >
                  <MapPin className="w-3.5 h-3.5 text-[var(--accent-sec)]" />
                  Send to Hex Map
                </button>
                <button
                  type="button"
                  onClick={() => setCopyModalOpen(true)}
                  className="min-h-[42px] sm:min-h-0 px-3 py-2 text-xs font-semibold border border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 flex items-center gap-1.5 cursor-pointer touch-manipulation"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy / Export
                </button>
              </div>

              {/* Full Live Schematic */}
              {track === 'vehicle' && liveCalc.vehicleRes?.visual && <VehicleVisual vis={liveCalc.vehicleRes.visual} />}
              {(track === 'conventional' || track === 'energy' || track === 'melee') && liveCalc.weaponRes?.hud && (
                <WeaponVisual hud={liveCalc.weaponRes.hud} />
              )}

              {/* Full Specification Table */}
              <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <tbody>
                    {rows.map((row, i) => {
                      if (row.type === 'section') {
                        return (
                          <tr key={i} className="block sm:table-row bg-[var(--bg-well)]">
                            <td
                              colSpan={2}
                              className="block sm:table-cell px-3 py-2 text-xs font-semibold uppercase tracking-wider border-b border-[var(--border-line)] text-[var(--accent)]"
                            >
                              {row.label}
                            </td>
                          </tr>
                        );
                      }
                      if (row.type === 'error') {
                        return (
                          <tr key={i} className="block sm:table-row">
                            <td
                              colSpan={2}
                              className="block sm:table-cell px-3 py-2 text-xs font-medium text-[var(--warn)] bg-[var(--bg-well)] border-b border-[var(--border-line)] break-words"
                            >
                              Design Note: {row.message}
                            </td>
                          </tr>
                        );
                      }
                      return (
                        <tr
                          key={i}
                          className="block sm:table-row border-b border-[var(--border-line)] last:border-b-0"
                        >
                          <td className="block sm:table-cell px-3 pt-2 pb-0.5 sm:py-1.5 text-xs sm:text-sm text-[var(--ink-muted)] sm:w-[44%] align-top break-words">
                            {row.label}
                          </td>
                          <td
                            className={`block sm:table-cell px-3 pt-0 pb-2 sm:py-1.5 font-mono-num text-xs sm:text-sm align-top break-words ${
                              row.accent
                                ? 'font-semibold text-[var(--accent)]'
                                : 'text-[var(--ink-main)]'
                            }`}
                          >
                            {row.value}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Desktop Footer Navigation */}
          <div className="hidden lg:flex items-center justify-between gap-3 pt-4 mt-5 border-t border-[var(--border-line)]">
            <button
              type="button"
              onClick={step === 0 ? onExit : goBack}
              className="px-3.5 py-2 text-xs font-medium border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {step === 0 ? 'Cancel' : `Back · ${steps[step - 1]}`}
            </button>

            <span className="text-xs font-mono-num text-[var(--ink-muted)]">
              Step {step} of {lastStep}
            </span>

            {isFinalStep ? (
              <button
                type="button"
                onClick={() => onSaveBuiltItem(buildPayload())}
                className="px-4 py-2 text-xs font-semibold bg-[var(--ok)] text-white hover:opacity-90 flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Save Build
              </button>
            ) : (
              <button
                type="button"
                onClick={goNext}
                className="px-4 py-2 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 flex items-center gap-1.5 cursor-pointer"
              >
                {step === 0 ? 'Start Building' : `Next · ${steps[step + 1]}`}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </section>

        {/* Desktop Sticky Live Preview Rail (Steps 1..N-1) */}
        {step > 0 && !isFinalStep && (
          <aside className="hidden lg:block sticky top-4 space-y-3">
            <div className="border border-[var(--border-line)] bg-[var(--bg-well)] p-3.5 space-y-3">
              <div className="flex items-baseline justify-between gap-2 pb-2 border-b border-[var(--border-line)]">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ink-main)]">
                  Live Build Preview
                </h3>
                <span className="text-[11px] font-mono-num text-[var(--accent)] truncate max-w-[230px]">
                  {activeResult?.title}
                </span>
              </div>

              {track === 'vehicle' && liveCalc.vehicleRes?.visual && <VehicleVisual vis={liveCalc.vehicleRes.visual} />}
              {(track === 'conventional' || track === 'energy' || track === 'melee') && liveCalc.weaponRes?.hud && (
                <WeaponVisual hud={liveCalc.weaponRes.hud} />
              )}

              <div className="grid grid-cols-2 gap-2">
                {liveMetrics.map((m) => (
                  <div key={m.label} className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2">
                    <div className="text-[10px] text-[var(--ink-muted)]">{m.label}</div>
                    <div className="text-xs font-mono-num font-semibold text-[var(--ink-main)] mt-0.5 break-words">
                      {m.value}
                    </div>
                  </div>
                ))}
              </div>

              {warnings.length > 0 ? (
                <div className="border border-[var(--warn)] bg-[var(--bg-surface)] p-2.5 text-xs text-[var(--warn)] space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                    Design Coach ({warnings.length})
                  </div>
                  {warnings.map((w, i) => (
                    <p key={i} className="leading-snug text-[11px]">• {w}</p>
                  ))}
                </div>
              ) : (
                <div className="border border-[var(--ok)] bg-[var(--bg-surface)] px-2.5 py-2 text-[11px] text-[var(--ok)]">
                  Everything looks physically balanced — no design warnings.
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Single Clean Mobile Sticky Step Bar (standard app mobile bar is hidden during tutorial) */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[var(--border-line)] bg-[var(--bg-surface)] pb-safe">
        <div className="grid grid-cols-[1fr_auto_1fr] items-stretch h-14">
          <button
            type="button"
            onClick={step === 0 ? onExit : goBack}
            className="flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-[var(--ink-main)] border-r border-[var(--border-line)] cursor-pointer touch-manipulation"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>{step === 0 ? 'Exit' : 'Back'}</span>
          </button>

          <div className="flex flex-col items-center justify-center px-3 text-center">
            <span className="text-[11px] font-mono-num font-bold text-[var(--ink-main)]">
              Step {step}/{lastStep}
            </span>
            <span className="text-[10px] text-[var(--ink-muted)] truncate max-w-[120px]">
              {steps[step]}
            </span>
          </div>

          {isFinalStep ? (
            <button
              type="button"
              onClick={() => onSaveBuiltItem(buildPayload())}
              className="flex items-center justify-center gap-1.5 px-3 text-xs font-semibold bg-[var(--ok)] text-white border-l border-[var(--border-line)] cursor-pointer touch-manipulation"
            >
              <Save className="w-4 h-4 shrink-0" />
              <span>Save Build</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={goNext}
              className="flex items-center justify-center gap-1.5 px-3 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] border-l border-[var(--border-line)] cursor-pointer touch-manipulation"
            >
              <span>{step === 0 ? 'Start' : 'Next'}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          )}
        </div>
      </div>
      <ForgeCopyModal
        open={copyModalOpen}
        onClose={() => setCopyModalOpen(false)}
        title={activeResult?.title || TRACK_CARDS.find((c) => c.id === track)?.title || 'Forge Build'}
        options={wizardCopyOptions}
        onNotify={onNotify}
      />
    </div>
  );
};
