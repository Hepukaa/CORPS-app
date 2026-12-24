import React, { useMemo, useState } from 'react';
import {
  Copy,
  Crosshair,
  Hammer,
  Plus,
  Sparkles,
  Sword,
  Zap,
} from 'lucide-react';
import {
  G3_ACTION_SPECS,
  G3_MELEE_K,
  G3ActionType,
  G3ConvInput,
  G3EnergyInput,
  G3EnergyKind,
  G3FirearmForm,
  G3MeleeDamageModeType,
  G3MeleeInput,
  G3MeleeKind,
  G3PowerStorage,
  G3RailgunInput,
  G3WeaponTab,
  calcG3Conventional,
  calcG3Energy,
  calcG3Melee,
  calcG3Railgun,
  g3ConvToSTRanged,
  g3EnergyToSTRanged,
  g3MeleeToSTHth,
  g3RailgunToSTRanged,
} from '../engine/g3WeaponForgeMath';
import { STDamageClass } from '../engine/spacetimeMath';
import { STSheetItemTarget } from '../data/stForgeCatalog';
import { CharEquipmentItem } from '../engine/characterMath';
import { CompactNumInput } from './FormFields';
import { ForgeCopyModal, ForgeCopyOption } from './ForgeCopyModal';

interface G3WeaponForgePanelProps {
  spaceTimeCharName: string;
  spaceTimeLocked: boolean;
  corpsCharName: string;
  corpsLocked: boolean;
  corpsStr?: number;
  spaceTimeStr?: number;
  onAddToSpaceTime: (target: STSheetItemTarget, label: string) => void;
  onAddToCorps: (item: CharEquipmentItem) => void;
  onNotify: (msg: string) => void;
}

const DEFAULT_G3_CONV: G3ConvInput = {
  name: '9mm Tactical Auto',
  tl: 10,
  diamMm: 9,
  projMassG: 8,
  powderMassG: 0.4,
  barrelLenCm: 12,
  action: 'SA',
  form: 'pistol',
  rounds: 15,
  caseless: false,
  dmgClass: 'I',
};

const DEFAULT_G3_ENERGY: G3EnergyInput = {
  name: 'TL13 Pulse Laser Rifle',
  kind: 'laser',
  tl: 13,
  beamEnergyJ: 2400,
  apertureMm: 0,
  shots: 25,
  storage: 'battery',
  folds: 1,
  stunMode: false,
  form: 'rifle',
};

const DEFAULT_G3_RAILGUN: G3RailgunInput = {
  name: '5.5mm Gauss Sniper',
  tl: 13,
  muzzleEnergyJ: 12000,
  diamMm: 5.5,
  projMassG: 6,
  shots: 15,
  form: 'rifle',
};

const DEFAULT_G3_MELEE: G3MeleeInput = {
  name: 'Carbon-Steel Longsword',
  tl: 7,
  lenCm: 95,
  massKg: 1.35,
  kind: 'balanced_cut',
  dmgClass: 'I',
  hands: '1/2H',
  skill: 'Sword',
  balance: 1,
  secondaryEnabled: true,
  secondaryKind: 'thrust',
  secondaryDmgClass: 'I',
  primaryDmgType: 'auto',
  secondaryDmgType: 'auto',
  strSystem: 'spacetime',
  useOneHanded: false,
  useTwoHandedBonus: false,
};

const DMG_CLASSES: STDamageClass[] = ['I', 'II', 'III', 'IV', 'V'];

export const G3WeaponForgePanel: React.FC<G3WeaponForgePanelProps> = ({
  spaceTimeCharName,
  spaceTimeLocked,
  corpsCharName,
  corpsLocked,
  corpsStr = 5,
  spaceTimeStr = 10,
  onAddToSpaceTime,
  onAddToCorps,
  onNotify,
}) => {
  const [builderTab, setBuilderTab] = useState<G3WeaponTab>('conventional');
  const [copyModalOpen, setCopyModalOpen] = useState(false);
  const [conv, setConv] = useState<G3ConvInput>(DEFAULT_G3_CONV);
  const [energy, setEnergy] = useState<G3EnergyInput>(DEFAULT_G3_ENERGY);
  const [rail, setRail] = useState<G3RailgunInput>(DEFAULT_G3_RAILGUN);
  const [melee, setMelee] = useState<G3MeleeInput>(DEFAULT_G3_MELEE);

  const effectiveMeleeInput = useMemo<G3MeleeInput>(
    () => ({
      ...melee,
      charStr:
        melee.charStr ??
        (melee.strSystem === 'corps' ? corpsStr : spaceTimeStr),
    }),
    [melee, corpsStr, spaceTimeStr]
  );

  const convRes = useMemo(() => calcG3Conventional(conv), [conv]);
  const energyRes = useMemo(() => calcG3Energy(energy), [energy]);
  const railRes = useMemo(() => calcG3Railgun(rail), [rail]);
  const meleeRes = useMemo(() => calcG3Melee(effectiveMeleeInput), [effectiveMeleeInput]);

  const handleEquipSpaceTime = () => {
    if (builderTab === 'conventional') {
      const item = g3ConvToSTRanged(conv, convRes);
      onAddToSpaceTime({ kind: 'ranged', item }, item.name);
    } else if (builderTab === 'energy') {
      const item = g3EnergyToSTRanged(energy, energyRes);
      onAddToSpaceTime({ kind: 'ranged', item }, item.name);
    } else if (builderTab === 'railgun') {
      const item = g3RailgunToSTRanged(rail, railRes);
      onAddToSpaceTime({ kind: 'ranged', item }, item.name);
    } else {
      const item = g3MeleeToSTHth(effectiveMeleeInput, meleeRes);
      onAddToSpaceTime({ kind: 'hth', item }, item.name);
    }
  };

  const handleConvertCorps = () => {
    const id = `g3c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    if (builderTab === 'conventional') {
      const st = g3ConvToSTRanged(conv, convRes);
      const rm = st.aimRc * 2;
      const corpsDv = Math.max(1, Math.floor(st.dv / 3));
      onAddToCorps({
        id,
        sourceCategory: 'conventional',
        name: `${st.name} [3G3]`,
        tl: st.tl,
        massKg: st.massKg,
        costCr: st.costCr,
        chargeTo: 'free',
        equipped: true,
        readiness: 'drawn',
        slot: 'weapon_hand',
        av: 0,
        avPer10mm: 0,
        avPer1mm: 0,
        armorMm: 0,
        volMult: 1,
        dvSummary: `DV ${corpsDv} (3G3 ${st.dv}${st.dmgClass})`,
        rm,
        rmM: Math.pow(rm + 8, 2),
        rof: st.maxShots,
        clip: `${st.shots}`,
        initMod: Math.ceil(st.init / 2),
        size: st.massKg < 1 ? 1 : st.massKg < 4 ? 2 : 3,
        summaryText: `3G3 Conventional→CORPS · TL DV ${st.dv}${st.dmgClass} · RC ${st.aimRc}/${st.dmgRc} · ${convRes.muzzleEnergyJ} J`,
        imageData: '',
        notes: st.notes || '',
      });
    } else if (builderTab === 'energy') {
      const st = g3EnergyToSTRanged(energy, energyRes);
      const rm = st.aimRc * 2;
      const corpsDv = Math.max(1, Math.floor(st.dv / 3));
      onAddToCorps({
        id,
        sourceCategory: 'energy',
        name: `${st.name} [3G3]`,
        tl: st.tl,
        massKg: st.massKg,
        costCr: st.costCr,
        chargeTo: 'free',
        equipped: true,
        readiness: 'drawn',
        slot: 'weapon_hand',
        av: 0,
        avPer10mm: 0,
        avPer1mm: 0,
        armorMm: 0,
        volMult: 1,
        dvSummary: `DV ${corpsDv} (3G3 ${st.dv}${st.dmgClass})`,
        rm,
        rmM: Math.pow(rm + 8, 2),
        rof: st.maxShots,
        clip: `${st.shots}`,
        initMod: Math.ceil(st.init / 2),
        size: st.massKg < 1.5 ? 1 : st.massKg < 5 ? 2 : 3,
        summaryText: `3G3 Energy→CORPS · TL DV ${st.dv}${st.dmgClass} · RC ${st.aimRc}/${st.dmgRc} · ${energy.beamEnergyJ} J`,
        imageData: '',
        notes: st.notes || '',
      });
    } else if (builderTab === 'railgun') {
      const st = g3RailgunToSTRanged(rail, railRes);
      const rm = st.aimRc * 2;
      const corpsDv = Math.max(1, Math.floor(st.dv / 3));
      onAddToCorps({
        id,
        sourceCategory: 'energy',
        name: `${st.name} [3G3]`,
        tl: st.tl,
        massKg: st.massKg,
        costCr: st.costCr,
        chargeTo: 'free',
        equipped: true,
        readiness: 'drawn',
        slot: 'weapon_hand',
        av: 0,
        avPer10mm: 0,
        avPer1mm: 0,
        armorMm: 0,
        volMult: 1,
        dvSummary: `DV ${corpsDv} (3G3 ${st.dv}I)`,
        rm,
        rmM: Math.pow(rm + 8, 2),
        rof: st.maxShots,
        clip: `${st.shots}`,
        initMod: Math.ceil(st.init / 2),
        size: 3,
        summaryText: `3G3 Railgun→CORPS · TL DV ${st.dv}I · RC ${st.aimRc}/${st.dmgRc} · ${rail.muzzleEnergyJ} J`,
        imageData: '',
        notes: st.notes || '',
      });
    } else {
      const st = g3MeleeToSTHth(effectiveMeleeInput, meleeRes);
      const signedN = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
      const corpsDvStr =
        meleeRes.corpsDv2 !== undefined
          ? `DV ${signedN(meleeRes.corpsDv1)}/${signedN(meleeRes.corpsDv2)}`
          : `DV ${signedN(meleeRes.corpsDv1)}`;
      const corpsInitStr =
        meleeRes.corpsInit2 !== undefined
          ? `${signedN(meleeRes.corpsInit1)}/${signedN(meleeRes.corpsInit2)}`
          : undefined;
      onAddToCorps({
        id,
        sourceCategory: 'melee',
        name: `${st.name} [3G3]`,
        tl: st.tl,
        massKg: st.massKg,
        costCr: st.costCr,
        chargeTo: 'free',
        equipped: true,
        readiness: 'drawn',
        slot: 'weapon_hand',
        av: 0,
        weaponAv: Math.max(1, Math.ceil((st.av * 2) / 3)),
        avPer10mm: 0,
        avPer1mm: 0,
        armorMm: 0,
        volMult: 1,
        dvSummary: corpsDvStr,
        rmM: 0,
        rof: '1',
        initMod: meleeRes.corpsInit1,
        initSummary: corpsInitStr,
        meleeLength: Math.max(1, Math.min(6, Math.round((st.lengthM || 0.5) / 0.45))),
        meleeHands: st.hands,
        meleeSkillMod: Math.floor(st.ia / 2),
        damageType: meleeRes.corpsDmgType,
        size: st.massKg < 1 ? 1 : 2,
        summaryText: `3G3 Melee→CORPS · ${corpsDvStr} (${meleeRes.combinedDmgType}) · TL DV ${st.dv}${st.dmgClass}${st.dvSecondary !== undefined ? `/${st.dvSecondary}${st.dmgClassSecondary || st.dmgClass}` : ''} · Init ${corpsInitStr || signedN(meleeRes.corpsInit1)}`,
        imageData: '',
        notes: st.notes || '',
      });
    }
  };

  const activeWeaponName =
    builderTab === 'conventional'
      ? conv.name
      : builderTab === 'energy'
        ? energy.name
        : builderTab === 'railgun'
          ? rail.name
          : melee.name;

  const copyOptions = useMemo<ForgeCopyOption[]>(() => {
    const signedN = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
    return [
      {
        id: 'g3_spacetime',
        label: '3G3 / SpaceTime Stats',
        desc: 'Full Guns! Guns! Guns! → SpaceTime / TimeLords stat block (DV, RC, IA, Init, Bulk, AV/BP, Cost, Physics).',
        getText: () => {
          if (builderTab === 'conventional') {
            const st = g3ConvToSTRanged(conv, convRes);
            return `**${st.name}** (3G3 Conventional · TL${st.tl})\nDV: ${st.dv}${st.dmgClass} · RC: ${st.aimRc}/${st.dmgRc} · IA: ${signedN(st.ia)} · Init: ${signedN(st.init)} · Skill: ${st.skill}\nAction: ${st.act} · Clip: ${st.shots} (${st.clipMassKg} kg) · ROF: ${st.maxShots} · Hands: ${st.hands}\nMass: ${st.massKg} kg · Bulk: ${st.size} · AV/BP: ${st.av}/${st.bp} · Cost: ${st.costCr.toLocaleString()} Cr\nPhysics: ${convRes.muzzleEnergyJ} J · ${convRes.velocityMs} m/s · Barrel ${convRes.actualBarrelCm} cm (Base ${convRes.baseBarrelCm} cm) · ${convRes.malfClass}`;
          }
          if (builderTab === 'energy') {
            const st = g3EnergyToSTRanged(energy, energyRes);
            return `**${st.name}** (3G3 ${energy.kind === 'laser' ? 'Laser' : 'Particle Beam'} · TL${st.tl})\nDV: ${energyRes.dv}I (Stun ${energyRes.stunDv}V) · RC: ${st.aimRc}/${st.dmgRc} · IA: ${signedN(st.ia)} · Init: ${signedN(st.init)}\nAperture: ${energyRes.actualDiamMm} mm (Min ${energyRes.minDiamMm} mm) · Eff: ${energyRes.efficiencyPct}% · Storage: ${energy.storage} (${energyRes.storageDensityJg} J/g) · Folds: ${energy.folds}\nShots: ${st.shots} (Cell ${energyRes.cellMassKg} kg) · Mass: ${st.massKg} kg · Bulk: ${st.size} · AV/BP: ${st.av}/${st.bp} · Cost: ${st.costCr.toLocaleString()} Cr`;
          }
          if (builderTab === 'railgun') {
            const st = g3RailgunToSTRanged(rail, railRes);
            return `**${st.name}** (3G3 Railgun · TL${st.tl})\nDV: ${st.dv}I · RC: ${st.aimRc}/${st.dmgRc} · IA: ${signedN(st.ia)} · Init: ${signedN(st.init)} · Velocity: ${railRes.velocityMs} m/s\nBore: ${railRes.actualDiamMm} mm (Min ${railRes.minDiamMm} mm) · Eff: ${railRes.efficiencyPct}% · Shots: ${st.shots}\nMass: ${st.massKg} kg (Accel ${railRes.accelMassKg} + Cell ${railRes.powerCellMassKg} + Ammo ${railRes.ammoMassKg}) · Bulk: ${st.size} · AV/BP: ${st.av}/${st.bp} · Cost: ${st.costCr.toLocaleString()} Cr`;
          }
          const st = g3MeleeToSTHth(effectiveMeleeInput, meleeRes);
          const dvTxt =
            st.dvSecondary !== undefined
              ? `${st.dv}${st.dmgClass} / ${st.dvSecondary}${st.dmgClassSecondary || st.dmgClass}`
              : `${st.dv}${st.dmgClass}`;
          const initTxt =
            st.initSecondary !== undefined
              ? `${signedN(st.init)} / ${signedN(st.initSecondary)}`
              : signedN(st.init);
          return `**${st.name}** (3G3 Melee · TL${st.tl} · ${meleeRes.modeLabels})\nDV: ${dvTxt} · IA: ${signedN(st.ia)} · Init: ${initTxt} · Skill: ${st.skill} · Hands: ${st.hands} (${meleeRes.baseHandedness})\nLength: ${st.lengthM} m · Mass: ${st.massKg} kg · Bulk: ${st.size} · AV/BP: ${st.av}/${st.bp} · Cost: ${st.costCr.toLocaleString()} Cr`;
        },
      },
      {
        id: 'corps',
        label: 'CORPS Stats',
        desc: 'Converted CORPS 2nd Ed combat profile (DV, RM, ROF, Clip, Init, Mass, Cost).',
        getText: () => {
          if (builderTab === 'conventional') {
            const st = g3ConvToSTRanged(conv, convRes);
            const rm = st.aimRc * 2;
            const rmM = Math.pow(rm + 8, 2);
            const corpsDv = Math.max(1, Math.floor(st.dv / 3));
            return `**${st.name}** [CORPS 2E · TL${st.tl}]\nDV: ${corpsDv} (3G3 ${st.dv}${st.dmgClass}) · RM: ${rm} (${rmM} m) · ROF: ${st.maxShots} · Clip: ${st.shots} (${st.act})\nInit Mod: ${signedN(Math.ceil(st.init / 2))} · Hands: ${st.hands} · Mass: ${st.massKg} kg · Cost: ${st.costCr.toLocaleString()} Cr`;
          }
          if (builderTab === 'energy') {
            const st = g3EnergyToSTRanged(energy, energyRes);
            const rm = st.aimRc * 2;
            const rmM = Math.pow(rm + 8, 2);
            const corpsDv = Math.max(1, Math.floor(st.dv / 3));
            return `**${st.name}** [CORPS 2E Energy · TL${st.tl}]\nDV: ${corpsDv} (3G3 ${st.dv}${st.dmgClass}) · RM: ${rm} (${rmM} m) · ROF: ${st.maxShots} · Shots: ${st.shots}\nInit Mod: ${signedN(Math.ceil(st.init / 2))} · Mass: ${st.massKg} kg · Cost: ${st.costCr.toLocaleString()} Cr`;
          }
          if (builderTab === 'railgun') {
            const st = g3RailgunToSTRanged(rail, railRes);
            const rm = st.aimRc * 2;
            const rmM = Math.pow(rm + 8, 2);
            const corpsDv = Math.max(1, Math.floor(st.dv / 3));
            return `**${st.name}** [CORPS 2E Railgun · TL${st.tl}]\nDV: ${corpsDv} (3G3 ${st.dv}I) · RM: ${rm} (${rmM} m) · ROF: ${st.maxShots} · Shots: ${st.shots}\nInit Mod: ${signedN(Math.ceil(st.init / 2))} · Mass: ${st.massKg} kg · Cost: ${st.costCr.toLocaleString()} Cr`;
          }
          const st = g3MeleeToSTHth(effectiveMeleeInput, meleeRes);
          const dvStr =
            meleeRes.corpsDv2 !== undefined
              ? `${signedN(meleeRes.corpsDv1)} / ${signedN(meleeRes.corpsDv2)}`
              : signedN(meleeRes.corpsDv1);
          const initStr =
            meleeRes.corpsInit2 !== undefined
              ? `${signedN(meleeRes.corpsInit1)} / ${signedN(meleeRes.corpsInit2)}`
              : signedN(meleeRes.corpsInit1);
          return `**${st.name}** [CORPS 2E Melee · TL${st.tl}]\nDV Bonus: ${dvStr} (${meleeRes.combinedDmgType}) · Init: ${initStr} · Skill Mod: ${signedN(Math.floor(st.ia / 2))} · Weapon AV: ${Math.max(1, Math.ceil((st.av * 2) / 3))}\nHands: ${st.hands} · Length: ${st.lengthM} m · Mass: ${st.massKg} kg · Cost: ${st.costCr.toLocaleString()} Cr`;
        },
      },
      {
        id: 'base_physical',
        label: 'Base / Physical Specs',
        desc: 'Plain physical measurements, mass, ballistics, and construction stats without RPG combat numbers.',
        getText: () => {
          if (builderTab === 'conventional') {
            return `${conv.name}\nType: Conventional Firearm (${conv.form}, ${conv.action})\nCaliber: ${conv.diamMm} mm · Projectile: ${conv.projMassG} g · Propellant: ${conv.powderMassG} g\nMuzzle Velocity: ${convRes.velocityMs} m/s · Muzzle Energy: ${convRes.muzzleEnergyJ} J\nBarrel Length: ${convRes.actualBarrelCm} cm · Total Length: ${convRes.totalLenCm} cm\nLoaded Mass: ${convRes.loadedMassKg} kg · Magazine: ${conv.rounds} rds (${convRes.clipMassKg} kg)\nReliability: ${convRes.malfClass}`;
          }
          if (builderTab === 'energy') {
            return `${energy.name}\nType: ${energy.kind === 'laser' ? 'Laser' : 'Particle Beam'} Weapon\nBeam Energy: ${energy.beamEnergyJ} J · Efficiency: ${energyRes.efficiencyPct}%\nAperture: ${energyRes.actualDiamMm} mm (Min ${energyRes.minDiamMm} mm) · Folds: ${energy.folds}\nStorage: ${energy.storage} (${energyRes.storageDensityJg} J/g) · Capacity: ${energy.shots} shots (Cell ${energyRes.cellMassKg} kg)\nTotal Length: ${energyRes.totalLenCm} cm · Loaded Mass: ${energyRes.loadedMassKg} kg`;
          }
          if (builderTab === 'railgun') {
            return `${rail.name}\nType: Electromagnetic Railgun\nMuzzle Energy: ${rail.muzzleEnergyJ} J · Projectile Velocity: ${railRes.velocityMs} m/s\nBore: ${railRes.actualDiamMm} mm (Min ${railRes.minDiamMm} mm) · Efficiency: ${railRes.efficiencyPct}%\nMass Breakdown: ${railRes.loadedMassKg} kg total (Accel ${railRes.accelMassKg} kg, Power Cell ${railRes.powerCellMassKg} kg, Ammo ${railRes.ammoMassKg} kg)\nTotal Length: ${railRes.totalLenCm} cm · Capacity: ${rail.shots} shots`;
          }
          return `${melee.name}\nType: Melee Weapon (${meleeRes.modeLabels})\nGrip: ${meleeRes.baseHandedness} (Active: ${meleeRes.effectiveHands})\nLength: ${meleeRes.lengthM} m · Mass: ${melee.massKg} kg`;
        },
      },
      {
        id: 'compact',
        label: 'Compact Line',
        desc: 'Single-line summary for quick inline chat or character notes.',
        getText: () => {
          if (builderTab === 'conventional') {
            const st = g3ConvToSTRanged(conv, convRes);
            return `${st.name} (TL${st.tl}) — 3G3 DV ${st.dv}${st.dmgClass} | RC ${st.aimRc}/${st.dmgRc} | IA ${signedN(st.ia)} | Init ${signedN(st.init)} | ${st.act} ${st.shots}rd | ${st.massKg}kg | ${st.costCr.toLocaleString()} Cr`;
          }
          if (builderTab === 'energy') {
            const st = g3EnergyToSTRanged(energy, energyRes);
            return `${st.name} (TL${st.tl}) — 3G3 DV ${energyRes.dv}I | RC ${st.aimRc}/${st.dmgRc} | IA ${signedN(st.ia)} | ${st.shots} shots | ${st.massKg}kg | ${st.costCr.toLocaleString()} Cr`;
          }
          if (builderTab === 'railgun') {
            const st = g3RailgunToSTRanged(rail, railRes);
            return `${st.name} (TL${st.tl}) — 3G3 DV ${st.dv}I | ${railRes.velocityMs} m/s | RC ${st.aimRc}/${st.dmgRc} | ${st.shots} shots | ${st.massKg}kg | ${st.costCr.toLocaleString()} Cr`;
          }
          const st = g3MeleeToSTHth(effectiveMeleeInput, meleeRes);
          return `${st.name} (TL${st.tl}) — 3G3 DV ${st.dv}${st.dmgClass} | CORPS ${signedN(meleeRes.corpsDv1)} | Init ${signedN(st.init)} | ${st.hands} | ${st.massKg}kg | ${st.costCr.toLocaleString()} Cr`;
        },
      },
      {
        id: 'debug_json',
        label: 'Debug JSON',
        desc: 'Raw JSON of inputs and computed 3G3 weapon results.',
        getText: () =>
          JSON.stringify(
            {
              builderTab,
              input:
                builderTab === 'conventional'
                  ? conv
                  : builderTab === 'energy'
                    ? energy
                    : builderTab === 'railgun'
                      ? rail
                      : effectiveMeleeInput,
              result:
                builderTab === 'conventional'
                  ? convRes
                  : builderTab === 'energy'
                    ? energyRes
                    : builderTab === 'railgun'
                      ? railRes
                      : meleeRes,
            },
            null,
            2
          ),
      },
    ];
  }, [builderTab, conv, convRes, energy, energyRes, rail, railRes, effectiveMeleeInput, melee, meleeRes]);

  return (
    <div className="space-y-4">
      {/* Header + 4 Builder Mode Tabs */}
      <div className="border border-[var(--border-line)] bg-[var(--bg-card)] p-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[var(--ink-main)] flex items-center gap-2">
              <Hammer className="w-4 h-4 text-[var(--accent)]" />
              3G3 v1.1 Custom Weapon Builder (SpaceTime / TimeLords Output)
            </h2>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">
              Exact <em>Guns! Guns! Guns!</em> physics &amp; conversion formulas outputting ready-to-equip SpaceTime / TimeLords stat blocks (DV, RC, IA, Init, Bulk, AV/BP, Cost, ROF, Malfunction).
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { key: 'conventional', label: 'Conventional Firearms', icon: Crosshair },
                { key: 'energy', label: 'Lasers & Particle Beams', icon: Zap },
                { key: 'railgun', label: 'Railguns', icon: Sparkles },
                { key: 'melee', label: 'Melee Weapons', icon: Sword },
              ] as { key: G3WeaponTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
            ).map((t) => {
              const Icon = t.icon;
              const active = builderTab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setBuilderTab(t.key)}
                  className={`px-3 py-1.5 text-xs font-medium border flex items-center gap-1.5 cursor-pointer transition-colors ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                      : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Asymmetric Split: Left Controls, Right Live Physics + Ready-to-Equip Stat Block */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start min-w-0 max-w-full">
        {/* LEFT: INPUT CONTROLS */}
        <div className="lg:col-span-5 min-w-0 max-w-full border border-[var(--border-line)] bg-[var(--bg-card)] p-3 sm:p-4 space-y-3">
          {builderTab === 'conventional' && (
            <>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  Conventional Parameters
                </h3>
                <div className="flex flex-wrap gap-1">
                  {[
                    { label: '9mm Pistol', v: DEFAULT_G3_CONV },
                    {
                      label: '5.56 AR',
                      v: {
                        name: '5.56mm Caseless Carbine',
                        tl: 13,
                        diamMm: 5.56,
                        projMassG: 4,
                        powderMassG: 1.8,
                        barrelLenCm: 42,
                        action: 'AT+SA' as G3ActionType,
                        form: 'rifle' as G3FirearmForm,
                        rounds: 30,
                        caseless: true,
                        dmgClass: 'I' as STDamageClass,
                      },
                    },
                    {
                      label: '.50 AMR',
                      v: {
                        name: '12.7mm Anti-Materiel Rifle',
                        tl: 12,
                        diamMm: 12.7,
                        projMassG: 43,
                        powderMassG: 15,
                        barrelLenCm: 75,
                        action: 'SA' as G3ActionType,
                        form: 'heavy' as G3FirearmForm,
                        rounds: 10,
                        caseless: false,
                        dmgClass: 'I' as STDamageClass,
                      },
                    },
                  ].map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setConv(p.v)}
                      className="px-2 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="col-span-2">
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Weapon Name</label>
                  <input
                    type="text"
                    value={conv.name}
                    onChange={(e) => setConv({ ...conv, name: e.target.value })}
                    className="w-full px-2 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Tech Level (5–16)</label>
                  <CompactNumInput
                    min={5}
                    max={16}
                    value={conv.tl}
                    onChange={(v) => setConv({ ...conv, tl: v })}
                    className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Form Factor</label>
                  <select
                    value={conv.form}
                    onChange={(e) => setConv({ ...conv, form: e.target.value as G3FirearmForm })}
                    className="w-full px-2 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  >
                    <option value="pistol">Pistol (1H)</option>
                    <option value="smg">Submachinegun (2H)</option>
                    <option value="rifle">Rifle / Carbine (2H)</option>
                    <option value="heavy">Heavy / AMR (2H)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Bore Diameter (mm)</label>
                  <CompactNumInput
                    allowFloat
                    step={0.1}
                    min={2}
                    value={conv.diamMm}
                    onChange={(v) => setConv({ ...conv, diamMm: v })}
                    className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Projectile Mass (g)</label>
                  <CompactNumInput
                    allowFloat
                    step={0.5}
                    min={0.5}
                    value={conv.projMassG}
                    onChange={(v) => setConv({ ...conv, projMassG: v })}
                    className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Propellant Mass (g)</label>
                  <CompactNumInput
                    allowFloat
                    step={0.1}
                    min={0.05}
                    value={conv.powderMassG}
                    onChange={(v) => setConv({ ...conv, powderMassG: v })}
                    className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">
                    Barrel Length (cm, 0=Auto)
                  </label>
                  <CompactNumInput
                    step={1}
                    min={0}
                    showZero
                    value={conv.barrelLenCm}
                    onChange={(v) => setConv({ ...conv, barrelLenCm: v })}
                    className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Action Type</label>
                  <select
                    value={conv.action}
                    onChange={(e) => setConv({ ...conv, action: e.target.value as G3ActionType })}
                    className="w-full px-2 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  >
                    {(Object.keys(G3_ACTION_SPECS) as G3ActionType[]).map((k) => (
                      <option key={k} value={k}>
                        {G3_ACTION_SPECS[k].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Magazine Rounds</label>
                  <CompactNumInput
                    min={1}
                    value={conv.rounds}
                    onChange={(v) => setConv({ ...conv, rounds: v })}
                    className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Damage Class</label>
                  <select
                    value={conv.dmgClass}
                    onChange={(e) => setConv({ ...conv, dmgClass: e.target.value as STDamageClass })}
                    className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  >
                    {DMG_CLASSES.map((c) => (
                      <option key={c} value={c}>
                        Type {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="inline-flex items-center gap-2 text-xs text-[var(--ink-main)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={conv.caseless}
                      onChange={(e) => setConv({ ...conv, caseless: e.target.checked })}
                    />
                    Caseless Ammunition (lighter rounds, +15% weapon cost)
                  </label>
                </div>
              </div>
            </>
          )}

          {builderTab === 'energy' && (
            <>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  Laser &amp; Particle Beam Parameters
                </h3>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setEnergy(DEFAULT_G3_ENERGY)}
                    className="px-2 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    TL13 Laser
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setEnergy({
                        name: 'TL14 Particle Carbine',
                        kind: 'pbeam',
                        tl: 14,
                        beamEnergyJ: 4500,
                        apertureMm: 0,
                        shots: 20,
                        storage: 'superconductor',
                        folds: 1,
                        stunMode: false,
                        form: 'rifle',
                      })
                    }
                    className="px-2 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    TL14 P-Beam
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="col-span-2">
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Weapon Name</label>
                  <input
                    type="text"
                    value={energy.name}
                    onChange={(e) => setEnergy({ ...energy, name: e.target.value })}
                    className="w-full px-2 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Beam Type</label>
                  <select
                    value={energy.kind}
                    onChange={(e) => setEnergy({ ...energy, kind: e.target.value as G3EnergyKind })}
                    className="w-full px-2 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  >
                    <option value="laser">Laser (Eff (TL-7)×5%)</option>
                    <option value="pbeam">Particle Beam (Eff (TL-10)×5%)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Tech Level (8–16)</label>
                  <CompactNumInput
                    min={8}
                    max={16}
                    value={energy.tl}
                    onChange={(v) => setEnergy({ ...energy, tl: v })}
                    className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Beam Energy (Joules)</label>
                  <CompactNumInput
                    step={100}
                    min={50}
                    value={energy.beamEnergyJ}
                    onChange={(v) => setEnergy({ ...energy, beamEnergyJ: v })}
                    className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">
                    Aperture (mm, 0=Auto Min)
                  </label>
                  <CompactNumInput
                    allowFloat
                    step={0.5}
                    min={0}
                    showZero
                    value={energy.apertureMm}
                    onChange={(v) => setEnergy({ ...energy, apertureMm: v })}
                    className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Power Storage</label>
                  <select
                    value={energy.storage}
                    onChange={(e) => setEnergy({ ...energy, storage: e.target.value as G3PowerStorage })}
                    className="w-full px-2 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  >
                    <option value="battery">Battery</option>
                    <option value="superconductor">Superconductor (TL13+)</option>
                    <option value="capacitor">Capacitor</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Shots / Cell</label>
                  <CompactNumInput
                    min={1}
                    value={energy.shots}
                    onChange={(v) => setEnergy({ ...energy, shots: v })}
                    className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Optical Folds (0–3, ×1.1)</label>
                  <CompactNumInput
                    min={0}
                    max={3}
                    showZero
                    value={energy.folds}
                    onChange={(v) => setEnergy({ ...energy, folds: v })}
                    className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Form Factor</label>
                  <select
                    value={energy.form}
                    onChange={(e) => setEnergy({ ...energy, form: e.target.value as 'pistol' | 'rifle' | 'heavy' })}
                    className="w-full px-2 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  >
                    <option value="pistol">Pistol (1H)</option>
                    <option value="rifle">Rifle (2H)</option>
                    <option value="heavy">Heavy (2H)</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="inline-flex items-center gap-2 text-xs text-[var(--ink-main)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={energy.stunMode}
                      onChange={(e) => setEnergy({ ...energy, stunMode: e.target.checked })}
                    />
                    Equip in Stun Mode (Type V · DV {energyRes.stunDv}V)
                  </label>
                </div>
              </div>
              {energyRes.warnings.length > 0 && (
                <div className="p-2 border border-[var(--warn)] bg-[var(--bg-surface)] text-[11px] text-[var(--warn)]">
                  {energyRes.warnings.join(' ')}
                </div>
              )}
            </>
          )}

          {builderTab === 'railgun' && (
            <>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  Railgun / Gauss Parameters
                </h3>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setRail(DEFAULT_G3_RAILGUN)}
                    className="px-2 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    Gauss Sniper
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setRail({
                        name: '10mm Heavy Railcannon',
                        tl: 15,
                        muzzleEnergyJ: 60000,
                        diamMm: 10,
                        projMassG: 20,
                        shots: 10,
                        form: 'heavy',
                      })
                    }
                    className="px-2 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    Heavy Rail
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="col-span-2">
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Weapon Name</label>
                  <input
                    type="text"
                    value={rail.name}
                    onChange={(e) => setRail({ ...rail, name: e.target.value })}
                    className="w-full px-2 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Tech Level (9–16)</label>
                  <CompactNumInput
                    min={9}
                    max={16}
                    value={rail.tl}
                    onChange={(v) => setRail({ ...rail, tl: v })}
                    className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Form Factor</label>
                  <select
                    value={rail.form}
                    onChange={(e) => setRail({ ...rail, form: e.target.value as 'rifle' | 'heavy' })}
                    className="w-full px-2 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  >
                    <option value="rifle">Gauss Rifle (2H)</option>
                    <option value="heavy">Heavy Railgun (2H)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Muzzle Energy (Joules)</label>
                  <CompactNumInput
                    step={500}
                    min={200}
                    value={rail.muzzleEnergyJ}
                    onChange={(v) => setRail({ ...rail, muzzleEnergyJ: v })}
                    className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">
                    Bore Diameter (mm, 0=Auto Min)
                  </label>
                  <CompactNumInput
                    allowFloat
                    step={0.5}
                    min={0}
                    showZero
                    value={rail.diamMm}
                    onChange={(v) => setRail({ ...rail, diamMm: v })}
                    className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Dart Mass (g)</label>
                  <CompactNumInput
                    allowFloat
                    step={0.5}
                    min={0.5}
                    value={rail.projMassG}
                    onChange={(v) => setRail({ ...rail, projMassG: v })}
                    className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Magazine Shots</label>
                  <CompactNumInput
                    min={1}
                    value={rail.shots}
                    onChange={(v) => setRail({ ...rail, shots: v })}
                    className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                </div>
              </div>
            </>
          )}

          {builderTab === 'melee' && (
            <>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  Melee Weapon Parameters
                </h3>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setMelee(DEFAULT_G3_MELEE)}
                    className="px-2 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    Longsword
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setMelee({
                        name: 'Heavy Battleaxe',
                        tl: 5,
                        lenCm: 115,
                        massKg: 2.6,
                        kind: 'unbalanced_cut',
                        dmgClass: 'I',
                        hands: '2H',
                        skill: 'Melee Weapon',
                      })
                    }
                    className="px-2 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    Battleaxe
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="col-span-2">
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Weapon Name</label>
                  <input
                    type="text"
                    value={melee.name}
                    onChange={(e) => setMelee({ ...melee, name: e.target.value })}
                    className="w-full px-2 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Primary Attack Profile (K Factor)</label>
                  <select
                    value={melee.kind}
                    onChange={(e) => {
                      const k = e.target.value as G3MeleeKind;
                      setMelee({
                        ...melee,
                        kind: k,
                        dmgClass: G3_MELEE_K[k].defaultClass,
                        skill: G3_MELEE_K[k].defaultSkill,
                      });
                    }}
                    className="w-full px-2 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  >
                    {(Object.keys(G3_MELEE_K) as G3MeleeKind[]).map((k) => (
                      <option key={k} value={k}>
                        {G3_MELEE_K[k].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Primary Damage Type</label>
                  <select
                    value={melee.primaryDmgType || 'auto'}
                    onChange={(e) => setMelee({ ...melee, primaryDmgType: e.target.value as G3MeleeDamageModeType })}
                    className="w-full px-2 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  >
                    <option value="auto">Auto ({G3_MELEE_K[melee.kind].defaultDmgType})</option>
                    <option value="cut">Cut (×20 Init)</option>
                    <option value="puncture">Puncture / Thrust (×10 Init)</option>
                    <option value="blunt">Blunt (×20 Init)</option>
                    <option value="entangle">Entangle (×20 Init)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Primary Class</label>
                  <select
                    value={melee.dmgClass}
                    onChange={(e) => setMelee({ ...melee, dmgClass: e.target.value as STDamageClass })}
                    className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  >
                    {DMG_CLASSES.map((c) => (
                      <option key={c} value={c}>
                        Type {c}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Secondary Attack Mode Toggle */}
                <div className="col-span-2 p-2 border border-[var(--border-line)] bg-[var(--bg-surface)] space-y-2">
                  <label className="flex items-center gap-2 cursor-pointer font-semibold text-[var(--ink-main)]">
                    <input
                      type="checkbox"
                      checked={Boolean(melee.secondaryEnabled)}
                      onChange={(e) => setMelee({ ...melee, secondaryEnabled: e.target.checked })}
                    />
                    <span>Enable Secondary Attack Mode (e.g. Thrust / Puncture)</span>
                  </label>
                  {melee.secondaryEnabled && (
                    <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[var(--border-line)]">
                      <div className="col-span-2">
                        <label className="block text-[10.5px] text-[var(--ink-muted)] mb-0.5">Secondary Profile (K Factor)</label>
                        <select
                          value={melee.secondaryKind || 'thrust'}
                          onChange={(e) => {
                            const k = e.target.value as G3MeleeKind;
                            setMelee({
                              ...melee,
                              secondaryKind: k,
                              secondaryDmgClass: G3_MELEE_K[k].defaultClass,
                            });
                          }}
                          className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                        >
                          {(Object.keys(G3_MELEE_K) as G3MeleeKind[]).map((k) => (
                            <option key={k} value={k}>
                              {G3_MELEE_K[k].label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10.5px] text-[var(--ink-muted)] mb-0.5">Secondary Damage Type</label>
                        <select
                          value={melee.secondaryDmgType || 'auto'}
                          onChange={(e) => setMelee({ ...melee, secondaryDmgType: e.target.value as G3MeleeDamageModeType })}
                          className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                        >
                          <option value="auto">Auto ({G3_MELEE_K[melee.secondaryKind || 'thrust'].defaultDmgType})</option>
                          <option value="cut">Cut (×20 Init)</option>
                          <option value="puncture">Puncture / Thrust (×10 Init)</option>
                          <option value="blunt">Blunt (×20 Init)</option>
                          <option value="entangle">Entangle (×20 Init)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10.5px] text-[var(--ink-muted)] mb-0.5">Secondary Class</label>
                        <select
                          value={melee.secondaryDmgClass || 'I'}
                          onChange={(e) => setMelee({ ...melee, secondaryDmgClass: e.target.value as STDamageClass })}
                          className="w-full px-2 py-1 font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                        >
                          {DMG_CLASSES.map((c) => (
                            <option key={c} value={c}>
                              Type {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Length (cm)</label>
                  <CompactNumInput
                    min={10}
                    value={melee.lenCm}
                    onChange={(v) => setMelee({ ...melee, lenCm: v })}
                    className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Mass (kg)</label>
                  <CompactNumInput
                    allowFloat
                    step={0.1}
                    min={0.1}
                    value={melee.massKg}
                    onChange={(v) => setMelee({ ...melee, massKg: v })}
                    className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Balance (-Init)</label>
                  <select
                    value={melee.balance ?? 1}
                    onChange={(e) => setMelee({ ...melee, balance: Number(e.target.value) })}
                    className="w-full px-2 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  >
                    <option value={0}>Handle (+0 Init)</option>
                    <option value={1}>Even (−1 Init)</option>
                    <option value={2}>Toward End (−2 Init)</option>
                    <option value={3}>Very End (−3 Init)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Tech Level (1–15)</label>
                  <CompactNumInput
                    min={1}
                    max={15}
                    value={melee.tl}
                    onChange={(v) => setMelee({ ...melee, tl: v })}
                    className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Default Grip</label>
                  <select
                    value={melee.hands}
                    onChange={(e) => setMelee({ ...melee, hands: e.target.value as '1H' | '1/2H' | '2H' })}
                    className="w-full px-2 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  >
                    <option value="1H">1-Handed (1H)</option>
                    <option value="1/2H">Hand-and-a-Half (1/2H)</option>
                    <option value="2H">2-Handed (2H)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Skill</label>
                  <input
                    type="text"
                    value={melee.skill || ''}
                    onChange={(e) => setMelee({ ...melee, skill: e.target.value })}
                    className="w-full px-2 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                </div>

                {/* Character STR Handedness Checker (3G3 p. 67) */}
                <div className="col-span-2 p-2 border border-[var(--border-line)] bg-[var(--bg-surface)] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[var(--ink-main)]">
                      Character STR Check ({meleeRes.baseHandedness})
                    </span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => setMelee({ ...melee, strSystem: 'spacetime', charStr: spaceTimeStr })}
                        className={`px-1.5 py-0.5 text-[10px] border cursor-pointer ${
                          meleeRes.strSystem === 'spacetime'
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                            : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)]'
                        }`}
                      >
                        ST ({spaceTimeStr})
                      </button>
                      <button
                        type="button"
                        onClick={() => setMelee({ ...melee, strSystem: 'corps', charStr: corpsStr })}
                        className={`px-1.5 py-0.5 text-[10px] border cursor-pointer ${
                          meleeRes.strSystem === 'corps'
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                            : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)]'
                        }`}
                      >
                        CORPS ({corpsStr})
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-[10.5px] text-[var(--ink-muted)] shrink-0">Test STR:</label>
                    <CompactNumInput
                      min={1}
                      value={meleeRes.checkStr}
                      onChange={(v) => setMelee({ ...melee, charStr: v })}
                      className="w-16 px-1.5 py-1 font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                    />
                    <span className="text-[10.5px] font-mono-num text-[var(--ink-muted)]">
                      M×Loc {meleeRes.massXLocs} · STR limit {meleeRes.strLimit} · Req STR {meleeRes.reqStr1H} for 1H
                    </span>
                  </div>
                  {meleeRes.baseHandedness === '2H (Normal)' ? (
                    meleeRes.oneHUnlocked ? (
                      <div className="space-y-1">
                        <div className="text-[10.5px] font-semibold text-[var(--ok)]">
                          1H Unlocked at STR {meleeRes.checkStr} (limit {meleeRes.strLimit.toFixed(1)})
                        </div>
                        <label className="flex items-center gap-1.5 cursor-pointer text-[11px]">
                          <input
                            type="checkbox"
                            checked={Boolean(melee.useOneHanded)}
                            onChange={(e) => setMelee({ ...melee, useOneHanded: e.target.checked })}
                          />
                          <span>Equip 1-Handed (unlocked by character STR)</span>
                        </label>
                      </div>
                    ) : (
                      <div className="text-[10.5px] text-[var(--ink-muted)]">
                        <strong>2H Only</strong> — Requires {meleeRes.strSystem === 'spacetime' ? 'SpaceTime' : 'CORPS'} STR {meleeRes.reqStr1H} to wield 1-handed.
                      </div>
                    )
                  ) : (
                    <div className="space-y-1">
                      {meleeRes.weakRequires2H ? (
                        <div className="text-[10.5px] font-semibold text-[var(--danger)]">
                          Requires 2H for STR {meleeRes.checkStr} (Needs STR {meleeRes.reqStr1H} for 1H)
                        </div>
                      ) : (
                        <label className="flex items-center gap-1.5 cursor-pointer text-[11px]">
                          <input
                            type="checkbox"
                            checked={Boolean(melee.useTwoHandedBonus)}
                            onChange={(e) => setMelee({ ...melee, useTwoHandedBonus: e.target.checked })}
                          />
                          <span>Wield 1H weapon 2-Handed (×1.5 DV &amp; +1 3G3 Init)</span>
                        </label>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* RIGHT: LIVE STAT BLOCK + PHYSICS BREAKDOWN */}
        <div className="lg:col-span-7 min-w-0 max-w-full space-y-4">
          <div className="border border-[var(--border-line)] bg-[var(--bg-card)] p-3 sm:p-4 space-y-4 min-w-0 max-w-full">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border-line)] pb-3">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[var(--accent)] font-bold">
                  Ready-to-Equip SpaceTime / TimeLords Stat Block
                </div>
                <h3 className="text-lg font-bold text-[var(--ink-main)] mt-0.5">
                  {builderTab === 'conventional'
                    ? conv.name
                    : builderTab === 'energy'
                      ? energy.name
                      : builderTab === 'railgun'
                        ? rail.name
                        : melee.name}
                </h3>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={handleEquipSpaceTime}
                  className={`px-3 py-1.5 text-xs font-semibold border flex items-center gap-1.5 cursor-pointer ${
                    spaceTimeLocked
                      ? 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
                      : 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Equip to {spaceTimeCharName || 'SpaceTime'}
                </button>
                <button
                  type="button"
                  onClick={handleConvertCorps}
                  className={`px-3 py-1.5 text-xs font-medium border flex items-center gap-1.5 cursor-pointer ${
                    corpsLocked
                      ? 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
                      : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Convert → {corpsCharName || 'CORPS'}
                </button>
                <button
                  type="button"
                  onClick={() => setCopyModalOpen(true)}
                  className="px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy / Export
                </button>
              </div>
            </div>

            {/* Primary Stat Grid */}
            {builderTab === 'conventional' && (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { k: 'Damage (DV)', v: `${convRes.dv}${conv.dmgClass}`, hi: true },
                    { k: 'Aim / Dmg RC', v: `${convRes.aimRc} / ${convRes.dmgRc}` },
                    { k: 'IA / Init', v: `${convRes.ia >= 0 ? `+${convRes.ia}` : convRes.ia} / ${convRes.init >= 0 ? `+${convRes.init}` : convRes.init}` },
                    { k: 'Cost', v: `${convRes.costCr.toLocaleString()} Cr`, hi: true },
                    { k: 'Loaded Mass', v: `${convRes.loadedMassKg} kg` },
                    { k: 'Clip Mass', v: `${convRes.clipMassKg} kg (${conv.rounds} rds)` },
                    { k: 'Bulk / Size', v: convRes.bulkLabel },
                    { k: 'AV / BP', v: `${convRes.av} / ${convRes.bp}` },
                    { k: 'Practical ROF', v: `${convRes.practicalRof} (Max ${convRes.maxRof})` },
                    { k: 'Skill / Hands', v: `${convRes.skill} (${convRes.hands})` },
                    { k: 'Total Length', v: `${convRes.totalLenCm} cm` },
                    { k: 'Reliability', v: convRes.malfClass },
                  ].map((cell) => (
                    <div key={cell.k} className="p-2 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                      <div className="text-[10px] text-[var(--ink-muted)]">{cell.k}</div>
                      <div className={`text-xs sm:text-sm font-bold font-mono-num ${cell.hi ? 'text-[var(--accent)]' : 'text-[var(--ink-main)]'}`}>
                        {cell.v}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 text-xs space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                    3G3 Ballistic Physics Breakdown
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1 font-mono-num text-[11px]">
                    <div>Propellant: <span className="text-[var(--ink-main)] font-semibold">{convRes.propEnergyPerG} J/g</span></div>
                    <div>Base Energy: <span className="text-[var(--ink-main)] font-semibold">{convRes.basePropEnergyJ} J</span></div>
                    <div>Muzzle Energy: <span className="text-[var(--accent)] font-semibold">{convRes.muzzleEnergyJ} J</span></div>
                    <div>Muzzle Velocity: <span className="text-[var(--ink-main)] font-semibold">{convRes.velocityMs} m/s</span></div>
                    <div>Base Barrel: <span className="text-[var(--ink-main)] font-semibold">{convRes.baseBarrelCm} cm</span></div>
                    <div>Actual Barrel: <span className="text-[var(--ink-main)] font-semibold">{convRes.actualBarrelCm} cm ({convRes.barrelPctDiff >= 0 ? '+' : ''}{convRes.barrelPctDiff}%)</span></div>
                    <div>Receiver Mass: <span className="text-[var(--ink-main)] font-semibold">{convRes.receiverMassG} g</span></div>
                    <div>Barrel Mass: <span className="text-[var(--ink-main)] font-semibold">{convRes.barrelMassG} g</span></div>
                    <div>Round Mass: <span className="text-[var(--ink-main)] font-semibold">{convRes.roundMassG} g</span></div>
                  </div>
                </div>
              </>
            )}

            {builderTab === 'energy' && (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { k: 'Lethal DV', v: `${energyRes.dv}I`, hi: true },
                    { k: 'Stun DV', v: `${energyRes.stunDv}V` },
                    { k: 'Aim / Dmg RC', v: `${energyRes.aimRc} / ${energyRes.dmgRc}` },
                    { k: 'Cost', v: `${energyRes.costCr.toLocaleString()} Cr`, hi: true },
                    { k: 'Loaded Mass', v: `${energyRes.loadedMassKg} kg` },
                    { k: 'Power Cell', v: `${energyRes.cellMassKg} kg (${energy.shots} shots)` },
                    { k: 'Bulk / Size', v: energyRes.bulkLabel },
                    { k: 'AV / BP', v: `${energyRes.av} / ${energyRes.bp}` },
                    { k: 'IA / Init', v: `+${energyRes.ia} / ${energyRes.init >= 0 ? `+${energyRes.init}` : energyRes.init}` },
                    { k: 'Aperture', v: `${energyRes.actualDiamMm} mm (Min ${energyRes.minDiamMm})` },
                    { k: 'Total Length', v: `${energyRes.totalLenCm} cm` },
                    { k: 'Efficiency', v: `${energyRes.efficiencyPct}%` },
                  ].map((cell) => (
                    <div key={cell.k} className="p-2 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                      <div className="text-[10px] text-[var(--ink-muted)]">{cell.k}</div>
                      <div className={`text-xs sm:text-sm font-bold font-mono-num ${cell.hi ? 'text-[var(--accent)]' : 'text-[var(--ink-main)]'}`}>
                        {cell.v}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 text-xs space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                    3G3 Directed Energy &amp; Storage Breakdown
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1 font-mono-num text-[11px]">
                    <div>Storage / Shot: <span className="text-[var(--ink-main)] font-semibold">{energyRes.storagePerShotJ.toLocaleString()} J</span></div>
                    <div>Storage Density: <span className="text-[var(--accent)] font-semibold">{energyRes.storageDensityJg} J/g</span></div>
                    <div>Mass / Shot: <span className="text-[var(--ink-main)] font-semibold">{energyRes.storageMassPerShotG} g</span></div>
                    <div>Emitter Mass: <span className="text-[var(--ink-main)] font-semibold">{energyRes.emitterMassKg} kg</span></div>
                    <div>Fold Multiplier: <span className="text-[var(--ink-main)] font-semibold">×{Math.pow(1.1, energy.folds).toFixed(2)} ({energy.folds} folds)</span></div>
                    <div>Min Diameter: <span className="text-[var(--ink-main)] font-semibold">{energyRes.minDiamMm} mm</span></div>
                  </div>
                </div>
              </>
            )}

            {builderTab === 'railgun' && (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { k: 'Damage (DV)', v: `${railRes.dv}I`, hi: true },
                    { k: 'Velocity', v: `${railRes.velocityMs} m/s` },
                    { k: 'Aim / Dmg RC', v: `${railRes.aimRc} / ${railRes.dmgRc}` },
                    { k: 'Cost', v: `${railRes.costCr.toLocaleString()} Cr`, hi: true },
                    { k: 'Loaded Mass', v: `${railRes.loadedMassKg} kg` },
                    { k: 'Accelerator', v: `${railRes.accelMassKg} kg` },
                    { k: 'Cell + Ammo', v: `${railRes.powerCellMassKg} + ${railRes.ammoMassKg} kg` },
                    { k: 'AV / BP', v: `${railRes.av} / ${railRes.bp}` },
                    { k: 'IA / Init', v: `+${railRes.ia} / ${railRes.init}` },
                    { k: 'Bore', v: `${railRes.actualDiamMm} mm (Min ${railRes.minDiamMm})` },
                    { k: 'Bulk / Size', v: railRes.bulkLabel },
                    { k: 'Efficiency', v: `${railRes.efficiencyPct}%` },
                  ].map((cell) => (
                    <div key={cell.k} className="p-2 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                      <div className="text-[10px] text-[var(--ink-muted)]">{cell.k}</div>
                      <div className={`text-xs sm:text-sm font-bold font-mono-num ${cell.hi ? 'text-[var(--accent)]' : 'text-[var(--ink-main)]'}`}>
                        {cell.v}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            {builderTab === 'melee' && (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    {
                      k: `Damage (${meleeRes.combinedDmgType})`,
                      v:
                        meleeRes.dvSecondary !== undefined
                          ? `${meleeRes.dv}${melee.dmgClass} / ${meleeRes.dvSecondary}${melee.secondaryDmgClass || 'I'}`
                          : `${meleeRes.dv}${melee.dmgClass}`,
                      hi: true,
                    },
                    {
                      k: 'CORPS DV Bonus',
                      v:
                        meleeRes.corpsDv2 !== undefined
                          ? `${meleeRes.corpsDv1 >= 0 ? `+${meleeRes.corpsDv1}` : meleeRes.corpsDv1} / ${meleeRes.corpsDv2 >= 0 ? `+${meleeRes.corpsDv2}` : meleeRes.corpsDv2}`
                          : `${meleeRes.corpsDv1 >= 0 ? `+${meleeRes.corpsDv1}` : meleeRes.corpsDv1}`,
                      hi: true,
                    },
                    {
                      k: 'IA / 3G3 Init',
                      v: `${meleeRes.ia >= 0 ? `+${meleeRes.ia}` : meleeRes.ia} / ${meleeRes.init >= 0 ? `+${meleeRes.init}` : meleeRes.init}${meleeRes.initSecondary !== undefined ? `/${meleeRes.initSecondary >= 0 ? `+${meleeRes.initSecondary}` : meleeRes.initSecondary}` : ''}`,
                    },
                    { k: 'Cost (max DV²)', v: `${meleeRes.costCr.toLocaleString()} Cr`, hi: true },
                    { k: 'Base / Active Grip', v: `${meleeRes.baseHandedness} → ${meleeRes.effectiveHands}` },
                    { k: 'K Factor', v: `K=${meleeRes.kFactor}${meleeRes.kFactorSecondary ? ` / ${meleeRes.kFactorSecondary}` : ''}` },
                    { k: 'AV / BP', v: `${meleeRes.av} / ${meleeRes.bp}` },
                    { k: 'Mass / Len', v: `${melee.massKg}kg / ${meleeRes.lengthM}m` },
                    { k: 'Bulk / Size', v: meleeRes.bulkLabel },
                    { k: 'Skill', v: meleeRes.skill },
                    {
                      k: 'CORPS Init',
                      v: `${meleeRes.corpsInit1 >= 0 ? `+${meleeRes.corpsInit1}` : meleeRes.corpsInit1}${meleeRes.corpsInit2 !== undefined ? `/${meleeRes.corpsInit2 >= 0 ? `+${meleeRes.corpsInit2}` : meleeRes.corpsInit2}` : ''}`,
                    },
                    { k: 'STR Check', v: `STR ${meleeRes.checkStr} (Req ${meleeRes.reqStr1H} for 1H)` },
                  ].map((cell) => (
                    <div key={cell.k} className="p-2 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                      <div className="text-[10px] text-[var(--ink-muted)]">{cell.k}</div>
                      <div className={`text-xs sm:text-sm font-bold font-mono-num ${cell.hi ? 'text-[var(--accent)]' : 'text-[var(--ink-main)]'}`}>
                        {cell.v}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
      <ForgeCopyModal
        open={copyModalOpen}
        onClose={() => setCopyModalOpen(false)}
        title={activeWeaponName || '3G3 Custom Weapon'}
        options={copyOptions}
        onNotify={onNotify}
      />
    </div>
  );
};
