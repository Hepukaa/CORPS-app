import React, { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Compass,
  Crosshair,
  Dices,
  Footprints,
  Gauge,
  Globe,
  Shield,
  Sparkles,
  Swords,
  Thermometer,
  Wind,
} from 'lucide-react';
import {
  ST_ATTR_KEYS,
  ST_ATTR_LABELS,
  STAttrKey,
  STDerived,
  SpaceTimeCharacter,
  getSTCarryState,
  getSkillGovAttrs,
} from '../engine/spacetimeMath';
import {
  STCombatSector,
  STEnvironmentInput,
  ST_AREA_KNOWLEDGE_TABLE,
  ST_CLOSE_GROUP_LABELS,
  ST_COMBAT_MODIFIERS_REF,
  ST_EXERTION_INTERVALS,
  ST_RANGE_CLASSES,
  ST_SECTOR_MODS,
  calcAttrNextLevelCost,
  calcConsecutiveRecoilPenalty,
  calcMovementAndEnvironment,
  calcSkillNextLevelCost,
  calcUnboughtSkillDefault,
  calcWeaponInitiative,
  rollImprovementCheck,
  stCalcUmcTaskTarget,
  stCompetenceTier,
} from '../engine/spacetimeRulesEngine';
import { ST_SKILL_CATALOG, lookupCatalogCloseGroup } from '../data/spacetimeCatalog';

interface SpaceTimePlayHelpersPanelProps {
  character: SpaceTimeCharacter;
  derived: STDerived;
  onUpdateInPlay: (updater: (prev: SpaceTimeCharacter) => SpaceTimeCharacter) => void;
  onNotify: (msg: string) => void;
}

type HelperSubSection = 'combat' | 'movement' | 'skills_umc' | 'xp';

export const SpaceTimePlayHelpersPanel: React.FC<SpaceTimePlayHelpersPanelProps> = ({
  character,
  derived,
  onUpdateInPlay,
  onNotify,
}) => {
  const [section, setSection] = useState<HelperSubSection>('combat');

  // Combat Initiative toggles
  const [initHolding, setInitHolding] = useState(false);
  const [initNonCombat, setInitNonCombat] = useState(false);
  const [initHipfire, setInitHipfire] = useState(false);
  const [initLengthAdv, setInitLengthAdv] = useState(false);
  const [initSector, setInitSector] = useState<STCombatSector>('front');

  // Environment controls
  const [env, setEnv] = useState<STEnvironmentInput>({
    tempC: 20,
    gravityG: 1.0,
    atmosphere: 'standard',
  });
  const [breathRoll, setBreathRoll] = useState<number | null>(null);

  // UMC & Task Roller + Skill Relations Browser
  const [umcMode, setUmcMode] = useState<'owned_skill' | 'unbought_default' | 'attr'>('owned_skill');
  const [selectedOwnedId, setSelectedOwnedId] = useState<string>(character.skills[0]?.id || '');
  const [selectedCatalogName, setSelectedCatalogName] = useState<string>(ST_SKILL_CATALOG[0]?.name || 'Pistol');
  const [selectedAttr, setSelectedAttr] = useState<STAttrKey>('DEX');
  const [umcMod, setUmcMod] = useState<number>(0);
  const [nonCombat2x, setNonCombat2x] = useState<boolean>(false);
  const [applySheetPenalties, setApplySheetPenalties] = useState<boolean>(true);
  const [relationsSearch, setRelationsSearch] = useState<string>('');
  const [relationsCategory, setRelationsCategory] = useState<string>('ALL');
  const [umcRollHistory, setUmcRollHistory] = useState<
    { id: string; time: string; label: string; roll: number; target: number; ok: boolean; detail: string }[]
  >([]);

  // XP / Improvement Helper state
  const [xpDiceTier, setXpDiceTier] = useState<1 | 2 | 3>(2);
  const [xpLogs, setXpLogs] = useState<string[]>([]);

  // Per-weapon Initiative list
  const weaponInits = useMemo(() => {
    const findSkillForWeapon = (skillName: string, isFirearm: boolean) => {
      const clean = (skillName || '').replace(/\([^)]*\)/g, '').trim().toLowerCase();
      const owned = (character.skills || []).find(
        (s) => !s.isSpecific && s.name.replace(/\([^)]*\)/g, '').trim().toLowerCase().includes(clean)
      );
      if (owned && owned.level > 0) {
        return { level: owned.level, source: owned.name };
      }
      const grp = lookupCatalogCloseGroup(skillName || (isFirearm ? 'Pistol' : 'Melee Weapon'));
      const def = calcUnboughtSkillDefault(
        skillName || 'Weapon',
        ['DEX'],
        grp,
        character.skills,
        derived.effectiveAttrs,
        lookupCatalogCloseGroup
      );
      return { level: def.defaultLevel, source: `Default (${def.basis.replace('_', ' ')})` };
    };

    const rows: {
      id: string;
      name: string;
      type: 'Ranged' | 'HTH' | 'Unarmed';
      skillUsed: string;
      skillLevel: number;
      dvLabel: string;
      recoilPenalty: number | null;
      initRes: ReturnType<typeof calcWeaponInitiative>;
    }[] = [];

    for (const w of character.rangedWeapons || []) {
      if (getSTCarryState(w) !== 'equipped') continue;
      const isFirearm = !/bow|crossbow|sling|throw/i.test(`${w.name} ${w.skill}`);
      const sk = findSkillForWeapon(w.skill || 'Pistol', isFirearm);
      rows.push({
        id: w.id,
        name: w.name,
        type: 'Ranged',
        skillUsed: sk.source,
        skillLevel: sk.level,
        dvLabel: `${w.dv} ${w.dmgClass} (RC ${w.aimRc}/${w.dmgRc})`,
        recoilPenalty: isFirearm ? calcConsecutiveRecoilPenalty(w.dv, derived.effectiveAttrs.STR) : null,
        initRes: calcWeaponInitiative({
          weaponName: w.name,
          weaponSkillName: w.skill,
          skillLevel: sk.level,
          weaponInit: w.init || 0,
          isFirearm,
          physicalSpeedEff: derived.physicalSpeedEff,
          charInitMod: character.initiativeMod || 0,
          holding: initHolding,
          nonCombat: initNonCombat,
          hipfire: initHipfire,
          lengthAdvantage: false,
          sector: initSector,
        }),
      });
    }

    for (const w of character.hthWeapons || []) {
      if (getSTCarryState(w) !== 'equipped') continue;
      const sk = findSkillForWeapon(w.skill || 'Melee Weapon', false);
      rows.push({
        id: w.id,
        name: w.name,
        type: 'HTH',
        skillUsed: sk.source,
        skillLevel: sk.level,
        dvLabel: `${w.dv} ${w.dmgClass} (${w.lengthM}m)`,
        recoilPenalty: null,
        initRes: calcWeaponInitiative({
          weaponName: w.name,
          weaponSkillName: w.skill,
          skillLevel: sk.level,
          weaponInit: w.init || 0,
          isFirearm: false,
          physicalSpeedEff: derived.physicalSpeedEff,
          charInitMod: character.initiativeMod || 0,
          holding: initHolding,
          nonCombat: initNonCombat,
          hipfire: false,
          lengthAdvantage: initLengthAdv,
          sector: initSector,
        }),
      });
    }

    // Always include Unarmed HTH
    const unarmedSkill = findSkillForWeapon(
      derived.martialArtsLevel > 0 ? 'Martial Arts' : 'Brawling / HTH',
      false
    );
    rows.push({
      id: 'unarmed_hth',
      name: derived.martialArtsLevel > 0 ? 'Unarmed (Martial Arts)' : 'Unarmed (Brawling / HTH)',
      type: 'Unarmed',
      skillUsed: unarmedSkill.source,
      skillLevel: unarmedSkill.level,
      dvLabel: `Punch ${derived.punchDv}${derived.punchClass} / Kick ${derived.kickDv}${derived.kickClass}`,
      recoilPenalty: null,
      initRes: calcWeaponInitiative({
        weaponName: 'Unarmed',
        weaponSkillName: unarmedSkill.source,
        skillLevel: unarmedSkill.level,
        weaponInit: 0,
        isFirearm: false,
        physicalSpeedEff: derived.physicalSpeedEff,
        charInitMod: character.initiativeMod || 0,
        holding: initHolding,
        nonCombat: initNonCombat,
        hipfire: false,
        lengthAdvantage: initLengthAdv,
        sector: initSector,
      }),
    });

    return rows;
  }, [
    character.rangedWeapons,
    character.hthWeapons,
    character.skills,
    character.initiativeMod,
    derived,
    initHolding,
    initNonCombat,
    initHipfire,
    initLengthAdv,
    initSector,
  ]);

  const moveEnv = useMemo(() => calcMovementAndEnvironment(derived, env), [derived, env]);

  // Skill Relations computed defaults across full catalog
  const catalogDefaults = useMemo(() => {
    const q = relationsSearch.trim().toLowerCase();
    return ST_SKILL_CATALOG.filter((e) => {
      if (relationsCategory !== 'ALL' && e.category !== relationsCategory) return false;
      if (q && !e.name.toLowerCase().includes(q) && !e.category.toLowerCase().includes(q)) return false;
      return true;
    }).map((entry) => ({
      entry,
      def: calcUnboughtSkillDefault(
        entry.name,
        entry.attrs && entry.attrs.length > 0 ? entry.attrs : [entry.attr],
        entry.closeGroup,
        character.skills,
        derived.effectiveAttrs,
        lookupCatalogCloseGroup
      ),
    }));
  }, [character.skills, derived.effectiveAttrs, relationsSearch, relationsCategory]);

  // Active UMC Roller base calculation
  const umcSelection = useMemo(() => {
    let label = '';
    let baseLevel = 0;
    let penalty = 0;
    if (umcMode === 'owned_skill') {
      const sk = character.skills.find((s) => s.id === selectedOwnedId) || character.skills[0];
      if (sk) {
        label = sk.name;
        baseLevel = sk.level;
        penalty = applySheetPenalties ? derived.totalSkillPenalty : 0;
      }
    } else if (umcMode === 'unbought_default') {
      const cat = ST_SKILL_CATALOG.find((c) => c.name === selectedCatalogName) || ST_SKILL_CATALOG[0];
      if (cat) {
        const d = calcUnboughtSkillDefault(
          cat.name,
          cat.attrs || [cat.attr],
          cat.closeGroup,
          character.skills,
          derived.effectiveAttrs,
          lookupCatalogCloseGroup
        );
        label = `${cat.name} [${d.basis.replace('_', ' ')}]`;
        baseLevel = d.defaultLevel;
        penalty = applySheetPenalties ? derived.totalSkillPenalty : 0;
      }
    } else {
      label = `${selectedAttr} (${ST_ATTR_LABELS[selectedAttr]})`;
      baseLevel = derived.effectiveAttrs[selectedAttr] ?? 10;
      penalty = 0; // already included in effectiveAttrs
    }
    const netBase = Math.max(0, baseLevel + penalty);
    const res = stCalcUmcTaskTarget(netBase, umcMod, nonCombat2x);
    return { label, rawBase: baseLevel, penalty, netBase, res };
  }, [
    umcMode,
    selectedOwnedId,
    selectedCatalogName,
    selectedAttr,
    character.skills,
    derived,
    applySheetPenalties,
    umcMod,
    nonCombat2x,
  ]);

  const handleRollUmc = () => {
    const roll = Math.floor(Math.random() * 20) + 1;
    const target = umcSelection.res.target;
    const ok = roll === 1 || (roll !== 20 && roll <= target);
    const margin = target - roll;
    const entry = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      label: umcSelection.label,
      roll,
      target,
      ok,
      detail: `${roll === 1 ? 'NAT 1 CRIT!' : roll === 20 ? 'NAT 20 FUMBLE!' : ok ? `Made by ${margin}` : `Missed by ${Math.abs(margin)}`} · Base ${umcSelection.netBase}${nonCombat2x ? ' ×2' : ''} · UMC ${umcMod >= 0 ? `+${umcMod}` : umcMod}`,
    };
    setUmcRollHistory((prev) => [entry, ...prev].slice(0, 14));
    onNotify(`${entry.label}: Rolled ${roll} vs ${target} → ${ok ? 'SUCCESS' : 'FAIL'}`);
  };

  const handleRollAttrImprovement = (k: STAttrKey) => {
    const cur = character.attrs[k]?.base ?? 10;
    const res = rollImprovementCheck(cur, xpDiceTier);
    if (res.succeeded && res.pointsGained > 0) {
      onUpdateInPlay((prev) => ({
        ...prev,
        attrs: {
          ...prev.attrs,
          [k]: {
            ...prev.attrs[k],
            bank: (prev.attrs[k]?.bank || 0) + res.pointsGained,
          },
        },
      }));
    }
    setXpLogs((prev) => [`[${ST_ATTR_LABELS[k]}] ${res.note}`, ...prev].slice(0, 12));
    onNotify(`${ST_ATTR_LABELS[k]} XP Check: ${res.note}`);
  };

  const handleLevelUpAttrFromBank = (k: STAttrKey) => {
    const entry = character.attrs[k];
    if (!entry) return;
    const cost = calcAttrNextLevelCost(entry.base);
    if ((entry.bank || 0) < cost) {
      onNotify(`Need ${cost} banked AP to raise ${ST_ATTR_LABELS[k]} to ${entry.base + 1} (have ${entry.bank || 0}).`);
      return;
    }
    onUpdateInPlay((prev) => ({
      ...prev,
      attrs: {
        ...prev.attrs,
        [k]: {
          ...prev.attrs[k],
          base: prev.attrs[k].base + 1,
          bank: prev.attrs[k].bank - cost,
        },
      },
    }));
    onNotify(`Raised ${ST_ATTR_LABELS[k]} to ${entry.base + 1} using ${cost} banked AP!`);
  };

  const handleRollSkillImprovement = (skillId: string) => {
    const sk = character.skills.find((s) => s.id === skillId);
    if (!sk) return;
    const res = rollImprovementCheck(sk.level, xpDiceTier);
    if (res.succeeded && res.pointsGained > 0) {
      onUpdateInPlay((prev) => ({
        ...prev,
        skills: prev.skills.map((s) =>
          s.id === skillId ? { ...s, bank: (s.bank || 0) + res.pointsGained } : s
        ),
      }));
    }
    setXpLogs((prev) => [`[${sk.name}] ${res.note}`, ...prev].slice(0, 12));
    onNotify(`${sk.name} XP Check: ${res.note}`);
  };

  const handleLevelUpSkillFromBank = (skillId: string) => {
    const sk = character.skills.find((s) => s.id === skillId);
    if (!sk) return;
    const cost = calcSkillNextLevelCost(character, sk);
    if ((sk.bank || 0) < cost) {
      onNotify(`Need ${cost} banked SP to raise ${sk.name} to ${sk.level + 1} (have ${sk.bank || 0}).`);
      return;
    }
    onUpdateInPlay((prev) => ({
      ...prev,
      skills: prev.skills.map((s) =>
        s.id === skillId ? { ...s, level: s.level + 1, bank: s.bank - cost } : s
      ),
    }));
    onNotify(`Raised ${sk.name} to ${sk.level + 1} using ${cost} banked SP!`);
  };

  const categories = useMemo(
    () => ['ALL', ...Array.from(new Set(ST_SKILL_CATALOG.map((c) => c.category)))],
    []
  );

  return (
    <div className="space-y-4">
      {/* Sub-navigation bar */}
      <div className="flex flex-wrap items-center gap-1.5 bg-slate-900/90 border border-slate-700/80 rounded-xl p-2">
        {[
          { id: 'combat' as const, label: 'Weapon Init & Combat Ref (pp. 42–56)', icon: Swords },
          { id: 'movement' as const, label: 'Encumbrance, Movement & Env (pp. 70–89)', icon: Footprints },
          { id: 'skills_umc' as const, label: 'UMC Roller & Skill Relations (pp. 29–40)', icon: BookOpen },
          { id: 'xp' as const, label: 'Improvement & XP Banks (p. 99)', icon: Award },
        ].map((t) => {
          const Icon = t.icon;
          const active = section === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
                active
                  ? 'bg-amber-600/30 border-amber-400/70 text-amber-200'
                  : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* ── SECTION 1: PER-WEAPON INITIATIVE & COMBAT MODIFIERS REF ── */}
      {section === 'combat' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-700/80 bg-slate-900/85 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
              <div>
                <h3 className="text-sm font-bold text-amber-300 flex items-center gap-2">
                  <Crosshair className="w-4 h-4" />
                  Per-Weapon Initiative Calculator (SpaceTime p. 42)
                </h3>
                <p className="text-[11px] text-slate-400">
                  Base = ⌊(Weapon Skill + Phys Speed {derived.physicalSpeedEff}) / 2⌋ (minimum 12 for firearms before modifiers) + Weapon Init.
                </p>
              </div>
              <div className="text-xs font-mono text-cyan-300 bg-slate-950 border border-slate-800 rounded px-2.5 py-1">
                Phases: [{derived.activePhases.join(', ')}] · Off-Phase {derived.offPhaseMod}
              </div>
            </div>

            {/* Situational Toggles */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="flex items-center gap-1.5 bg-slate-950 border border-slate-700 rounded px-2.5 py-1 cursor-pointer">
                <input type="checkbox" checked={initHolding} onChange={(e) => setInitHolding(e.target.checked)} className="accent-emerald-500" />
                <span className="text-emerald-300">Holding (+5)</span>
              </label>
              <label className="flex items-center gap-1.5 bg-slate-950 border border-slate-700 rounded px-2.5 py-1 cursor-pointer">
                <input type="checkbox" checked={initNonCombat} onChange={(e) => setInitNonCombat(e.target.checked)} className="accent-rose-500" />
                <span className="text-rose-300">Non-Combat (-3)</span>
              </label>
              <label className="flex items-center gap-1.5 bg-slate-950 border border-slate-700 rounded px-2.5 py-1 cursor-pointer">
                <input type="checkbox" checked={initHipfire} onChange={(e) => setInitHipfire(e.target.checked)} className="accent-amber-500" />
                <span className="text-amber-300">Hipfire (-3)</span>
              </label>
              <label className="flex items-center gap-1.5 bg-slate-950 border border-slate-700 rounded px-2.5 py-1 cursor-pointer">
                <input type="checkbox" checked={initLengthAdv} onChange={(e) => setInitLengthAdv(e.target.checked)} className="accent-cyan-500" />
                <span className="text-cyan-300">HTH Length Adv (+5)</span>
              </label>
              <label className="flex items-center gap-1.5 bg-slate-950 border border-slate-700 rounded px-2 py-1">
                <span className="text-slate-400">Sector:</span>
                <select
                  value={initSector}
                  onChange={(e) => setInitSector(e.target.value as STCombatSector)}
                  className="bg-slate-900 text-slate-100 text-xs rounded px-1"
                >
                  {(Object.keys(ST_SECTOR_MODS) as STCombatSector[]).map((s) => (
                    <option key={s} value={s}>{ST_SECTOR_MODS[s].label}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-700 text-[10px] uppercase text-slate-400">
                    <th className="text-left py-1.5 px-2">Equipped Weapon</th>
                    <th className="text-left py-1.5 px-2">Skill Used</th>
                    <th className="text-center py-1.5 px-1">DV / RC</th>
                    <th className="text-center py-1.5 px-1">Consec. Recoil</th>
                    <th className="text-center py-1.5 px-2">Final Init</th>
                    <th className="text-left py-1.5 px-2">Formula Breakdown</th>
                  </tr>
                </thead>
                <tbody>
                  {weaponInits.map((r) => (
                    <tr key={r.id} className="border-b border-slate-800/70">
                      <td className="py-1.5 px-2 font-semibold text-slate-100">
                        {r.name}{' '}
                        <span className="text-[10px] text-slate-500">({r.type})</span>
                      </td>
                      <td className="py-1.5 px-2 text-slate-300">
                        {r.skillUsed} <span className="font-mono text-cyan-300">({r.skillLevel})</span>
                      </td>
                      <td className="py-1.5 px-1 text-center font-mono text-rose-200">{r.dvLabel}</td>
                      <td className="py-1.5 px-1 text-center font-mono text-amber-300">
                        {r.recoilPenalty !== null ? `${r.recoilPenalty} / shot` : '—'}
                      </td>
                      <td className="py-1.5 px-2 text-center">
                        <span className="inline-block px-2 py-0.5 rounded bg-amber-900/50 border border-amber-500/50 font-mono font-bold text-amber-200">
                          {r.initRes.finalInit}
                        </span>
                      </td>
                      <td className="py-1.5 px-2 text-[11px] text-slate-400 font-mono">
                        {r.initRes.breakdown}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Compact Combat Modifiers Reference */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-6 rounded-xl border border-slate-700/80 bg-slate-900/85 p-4 space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                Range Classes Reference (RC1–RC7, p. 48)
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-[11px] border-collapse font-mono">
                  <thead>
                    <tr className="border-b border-slate-700 text-slate-400 text-[10px]">
                      <th className="text-left py-1">Class</th>
                      <th className="text-center py-1">Short (0)</th>
                      <th className="text-center py-1">Med (-2)</th>
                      <th className="text-center py-1">Long (-5)</th>
                      <th className="text-center py-1">Ext (-10)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ST_RANGE_CLASSES.map((rc) => (
                      <tr key={rc.rc} className="border-b border-slate-800/70 text-slate-200">
                        <td className="py-1 font-bold text-amber-200">{rc.rc}</td>
                        <td className="py-1 text-center">{rc.short}</td>
                        <td className="py-1 text-center">{rc.med}</td>
                        <td className="py-1 text-center">{rc.long}</td>
                        <td className="py-1 text-center">{rc.extreme}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-xl border border-slate-700/80 bg-slate-900/85 p-4 space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Combat Modifiers Quick Reference (pp. 44–56, 120)
              </h4>
              <div className="space-y-2">
                {ST_COMBAT_MODIFIERS_REF.map((grp) => (
                  <div key={grp.category} className="rounded bg-slate-950/75 border border-slate-800 p-2">
                    <div className="text-[11px] font-bold text-cyan-300 mb-1">{grp.category}</div>
                    <ul className="space-y-0.5 text-[11px] text-slate-300 list-disc pl-4">
                      {grp.items.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── SECTION 2: ENCUMBRANCE, MOVEMENT & ENVIRONMENT ── */}
      {section === 'movement' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          {/* Encumbrance & Movement Rates */}
          <div className="xl:col-span-7 rounded-xl border border-slate-700/80 bg-slate-900/85 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
              <div>
                <h3 className="text-sm font-bold text-emerald-300 flex items-center gap-2">
                  <Gauge className="w-4 h-4" />
                  Encumbrance &amp; Movement Rates (SpaceTime pp. 69–74)
                </h3>
                <p className="text-[11px] text-slate-400">
                  Every 10%(u) over free carry ({derived.freeCarryKg} kg) gives -2 Physical Speed &amp; -2 Run.
                </p>
              </div>
              <label className="flex items-center gap-2 bg-slate-950 border border-slate-700 rounded px-2.5 py-1 text-[11px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(character.armorVsSpeedRule)}
                  onChange={(e) =>
                    onUpdateInPlay((p) => ({ ...p, armorVsSpeedRule: e.target.checked }))
                  }
                  className="accent-amber-500"
                />
                <span className="text-amber-200">Optional Armor vs Speed (-4 / 10%)</span>
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
              <div className="bg-slate-950/80 border border-slate-800 rounded p-2">
                <div className="text-[10px] text-slate-400 font-sans">Carried + Perm Mass</div>
                <div className="text-sm font-bold text-slate-100">{derived.carriedMassKg} kg</div>
                <div className="text-[10px] text-slate-500">Gear {derived.gearCarriedMassKg} + Wgt {derived.permanentWeightEncumbranceKg}</div>
              </div>
              <div className="bg-slate-950/80 border border-slate-800 rounded p-2">
                <div className="text-[10px] text-slate-400 font-sans">Free / Max Lift (STR²)</div>
                <div className="text-sm font-bold text-emerald-300">{derived.freeCarryKg} / {derived.maxLiftKg} kg</div>
                <div className="text-[10px] text-slate-500">Worn Armor: {derived.wornArmorMassKg} kg</div>
              </div>
              <div className="bg-slate-950/80 border border-slate-800 rounded p-2">
                <div className="text-[10px] text-slate-400 font-sans">Encumbrance Penalty</div>
                <div className={`text-sm font-bold ${derived.encumbranceSpeedPenalty > 0 ? 'text-rose-300' : 'text-emerald-300'}`}>
                  -{derived.encumbranceSpeedPenalty} Spd/Run
                </div>
                <div className="text-[10px] text-slate-500">
                  {derived.encumbranceSteps}×(-2){derived.armorSpeedExtraPenalty > 0 ? ` + Armor(-${derived.armorSpeedExtraPenalty})` : ''}
                </div>
              </div>
              <div className="bg-slate-950/80 border border-slate-800 rounded p-2">
                <div className="text-[10px] text-slate-400 font-sans">Eff Phys Speed / Run</div>
                <div className="text-sm font-bold text-cyan-300">
                  {derived.physicalSpeedEff} / {derived.runningSpeedMs} m/s
                </div>
                <div className="text-[10px] text-slate-500">Base Spd {derived.physicalSpeedBase}</div>
              </div>
            </div>

            {/* Live Movement Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {[
                { label: 'Walk', val: `${moveEnv.walkMs} m/s`, sub: '1 hr STA check' },
                { label: 'Type I (Jog)', val: `${moveEnv.type1JogMs} m/s`, sub: '10 min STA check' },
                { label: 'Type II (Run)', val: `${moveEnv.type2RunMs} m/s`, sub: '2 min STA check' },
                { label: 'Type III (Sprint)', val: `${moveEnv.type3SprintMs} m/s`, sub: '15 sec STA check' },
                { label: 'Crawl', val: `${moveEnv.crawlMs} m/s`, sub: 'Prone / cover' },
                { label: 'Swim', val: `${moveEnv.swimMs} m/s`, sub: 'Unencumbered' },
                { label: 'Jump (Horiz)', val: `${moveEnv.jumpHorizStandingM}m / ${moveEnv.jumpHorizRunningM}m`, sub: 'Stand / Running' },
                { label: 'Jump (Vert)', val: `${moveEnv.jumpVertM} m`, sub: `At ${env.gravityG}G` },
              ].map((m) => (
                <div key={m.label} className="bg-slate-950/75 border border-slate-800 rounded p-2">
                  <div className="text-[10px] uppercase text-slate-400">{m.label}</div>
                  <div className="font-mono font-bold text-amber-200 text-sm">{m.val}</div>
                  <div className="text-[10px] text-slate-500">{m.sub}</div>
                </div>
              ))}
            </div>

            {/* Breath Hold */}
            <div className="rounded-lg bg-cyan-950/25 border border-cyan-500/40 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-bold text-cyan-200 flex items-center gap-1.5">
                  <Wind className="w-3.5 h-3.5" /> Breath Hold Duration
                </div>
                <div className="font-mono text-[11px] text-slate-300">
                  {moveEnv.breathHoldFormula}
                  {breathRoll !== null && (
                    <span className="ml-2 text-cyan-300 font-bold">
                      → Rolled +{breathRoll}s = {moveEnv.breathHoldBaseSec + breathRoll}s ({((moveEnv.breathHoldBaseSec + breathRoll) / 60).toFixed(2)} min)
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const r = Math.floor(Math.random() * 10) + 1;
                  setBreathRoll(r);
                  onNotify(`Breath Hold: ${moveEnv.breathHoldBaseSec} + ${r} = ${moveEnv.breathHoldBaseSec + r} seconds`);
                }}
                className="px-2.5 py-1 rounded bg-cyan-800/50 hover:bg-cyan-700/60 border border-cyan-400/50 text-cyan-100 text-[11px] font-semibold flex items-center gap-1"
              >
                <Dices className="w-3.5 h-3.5" /> Roll +1d10s
              </button>
            </div>

            {/* Stamina Exertion Interval Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-[11px] border-collapse">
                <thead>
                  <tr className="border-b border-slate-700 text-slate-400 text-[10px] uppercase">
                    <th className="text-left py-1">Activity / Effort</th>
                    <th className="text-center py-1">Rate</th>
                    <th className="text-center py-1">Stamina Roll Interval</th>
                    <th className="text-left py-1">Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {ST_EXERTION_INTERVALS.map((row) => (
                    <tr key={row.effort} className="border-b border-slate-800/60 text-slate-300">
                      <td className="py-1 font-semibold text-slate-200">{row.effort}</td>
                      <td className="py-1 text-center font-mono text-amber-200">{row.speedRef}</td>
                      <td className="py-1 text-center font-mono text-cyan-300">{row.interval}</td>
                      <td className="py-1 text-slate-400">{row.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Environment Modifiers Panel */}
          <div className="xl:col-span-5 rounded-xl border border-slate-700/80 bg-slate-900/85 p-4 space-y-3">
            <div className="border-b border-slate-800 pb-2">
              <h3 className="text-sm font-bold text-cyan-300 flex items-center gap-2">
                <Globe className="w-4 h-4" />
                Environment Modifiers (SpaceTime pp. 87–89)
              </h3>
              <p className="text-[11px] text-slate-400">
                Adjust local temperature, gravity, and atmosphere to preview active hazards &amp; jump/mass scaling.
              </p>
            </div>

            <div className="space-y-2.5 text-xs">
              <label className="flex flex-col gap-1">
                <span className="text-[10px] uppercase text-slate-400 flex items-center gap-1">
                  <Thermometer className="w-3 h-3 text-amber-400" /> Ambient Temperature (°C): <strong className="text-amber-200 font-mono">{env.tempC}°C</strong>
                </span>
                <input
                  type="range"
                  min={-60}
                  max={65}
                  value={env.tempC}
                  onChange={(e) => setEnv((p) => ({ ...p, tempC: parseInt(e.target.value, 10) || 20 }))}
                  className="accent-amber-500"
                />
                <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                  <span>-60°C</span>
                  <span>0°C</span>
                  <span>20°C</span>
                  <span>45°C</span>
                  <span>65°C</span>
                </div>
              </label>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] uppercase text-slate-400">
                  <span>Local Gravity (G)</span>
                  <span className="font-mono text-cyan-300">{env.gravityG} G (Eff Mass {moveEnv.effectiveGravityMassKg} kg)</span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {[
                    { label: '0.05G Zero-G', g: 0.05 },
                    { label: '0.16G Moon', g: 0.16 },
                    { label: '0.38G Mars', g: 0.38 },
                    { label: '1.0G Earth', g: 1.0 },
                    { label: '1.5G Heavy', g: 1.5 },
                    { label: '2.0G Crushing', g: 2.0 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setEnv((p) => ({ ...p, gravityG: preset.g }))}
                      className={`px-2 py-1 rounded text-[10px] border ${
                        Math.abs(env.gravityG - preset.g) < 0.02
                          ? 'bg-cyan-900/60 border-cyan-400 text-cyan-100 font-bold'
                          : 'bg-slate-950 border-slate-700 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-[10px] uppercase text-slate-400">Atmosphere &amp; Altitude</span>
                <select
                  value={env.atmosphere}
                  onChange={(e) => setEnv((p) => ({ ...p, atmosphere: e.target.value as STEnvironmentInput['atmosphere'] }))}
                  className="bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-100"
                >
                  <option value="standard">Standard Breathable (1 atm / Sea Level)</option>
                  <option value="high_altitude">High Altitude (3,000–5,500m · -2 STA)</option>
                  <option value="thin">Thin / Trace (Mars / Respirator Required)</option>
                  <option value="vacuum">Hard Vacuum (Pressure Suit Mandatory)</option>
                  <option value="toxic">Toxic / Corrosive (Sealed Suit / Filter)</option>
                </select>
              </label>

              <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-3 space-y-1.5">
                <div className="text-[10px] uppercase font-bold text-amber-300">Active Environmental Effects</div>
                {moveEnv.envPenalties.length === 0 ? (
                  <p className="text-xs text-emerald-300">Shirt-sleeve standard environment — no environmental penalties.</p>
                ) : (
                  <ul className="space-y-1 text-xs text-amber-100 list-disc pl-4">
                    {moveEnv.envPenalties.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── SECTION 3: UMC TASK ROLLER & SKILL RELATIONS DEFAULTS (pp. 29–40) ── */}
      {section === 'skills_umc' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* UMC Task Roller */}
            <div className="xl:col-span-6 rounded-xl border border-slate-700/80 bg-slate-900/85 p-4 space-y-3">
              <div className="border-b border-slate-800 pb-2">
                <h3 className="text-sm font-bold text-amber-300 flex items-center gap-2">
                  <Dices className="w-4 h-4" />
                  UMC &amp; Task Roller (SpaceTime pp. 29–31)
                </h3>
                <p className="text-[11px] text-slate-400">
                  Modifiers -30 to +30 via Universal Modifier Chart · Non-Combat 2× toggle · Competence Tier.
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5 text-xs">
                {[
                  { id: 'owned_skill' as const, label: 'Owned Skill' },
                  { id: 'unbought_default' as const, label: 'Unbought Default (p. 32)' },
                  { id: 'attr' as const, label: 'Primary Attribute' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setUmcMode(m.id)}
                    className={`px-2.5 py-1 rounded border text-[11px] font-semibold ${
                      umcMode === m.id
                        ? 'bg-amber-900/50 border-amber-400 text-amber-100'
                        : 'bg-slate-950 border-slate-700 text-slate-400'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                {umcMode === 'owned_skill' && (
                  <label className="flex flex-col gap-1 sm:col-span-2">
                    <span className="text-[10px] text-slate-400">Select Owned Skill</span>
                    <select
                      value={selectedOwnedId}
                      onChange={(e) => setSelectedOwnedId(e.target.value)}
                      className="bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-slate-100"
                    >
                      {character.skills.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} — Level {s.level} ({stCompetenceTier(s.level)})
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {umcMode === 'unbought_default' && (
                  <label className="flex flex-col gap-1 sm:col-span-2">
                    <span className="text-[10px] text-slate-400">Select Any Catalog Skill (auto-applies Skill Relations p. 32)</span>
                    <select
                      value={selectedCatalogName}
                      onChange={(e) => setSelectedCatalogName(e.target.value)}
                      className="bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-slate-100"
                    >
                      {ST_SKILL_CATALOG.map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.name} [{c.category} · {(c.attrs || [c.attr]).join('/')}]
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {umcMode === 'attr' && (
                  <label className="flex flex-col gap-1 sm:col-span-2">
                    <span className="text-[10px] text-slate-400">Select Attribute</span>
                    <select
                      value={selectedAttr}
                      onChange={(e) => setSelectedAttr(e.target.value as STAttrKey)}
                      className="bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-slate-100"
                    >
                      {ST_ATTR_KEYS.map((k) => (
                        <option key={k} value={k}>
                          {ST_ATTR_LABELS[k]} ({k}) — Eff {derived.effectiveAttrs[k]}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <label className="flex flex-col gap-1 sm:col-span-2">
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>UMC Modifier (-30 to +30)</span>
                    <span className="font-mono text-amber-200">
                      {umcMod >= 0 ? `+${umcMod}` : umcMod} ({Math.round(umcSelection.res.multiplier * 100)}%)
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-30}
                    max={30}
                    value={umcMod}
                    onChange={(e) => setUmcMod(parseInt(e.target.value, 10) || 0)}
                    className="accent-amber-500"
                  />
                </label>

                <label className="flex items-center gap-2 bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 cursor-pointer text-[11px]">
                  <input
                    type="checkbox"
                    checked={nonCombat2x}
                    onChange={(e) => setNonCombat2x(e.target.checked)}
                    className="accent-emerald-500"
                  />
                  <span className="text-emerald-300">Non-Combat 2× Base (p. 29)</span>
                </label>

                <label className="flex items-center gap-2 bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 cursor-pointer text-[11px]">
                  <input
                    type="checkbox"
                    checked={applySheetPenalties}
                    onChange={(e) => setApplySheetPenalties(e.target.checked)}
                    className="accent-rose-500"
                  />
                  <span className="text-rose-200">Include Sheet Penalties ({derived.totalSkillPenalty})</span>
                </label>
              </div>

              {/* Target Display & Roll Button */}
              <div className="rounded-lg bg-slate-950/90 border border-amber-500/40 p-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] text-slate-400">
                    {umcSelection.label} · Tier: <strong className="text-cyan-300">{umcSelection.res.competenceTier}</strong>
                  </div>
                  <div className="text-lg font-mono font-bold text-amber-200">
                    1d20 Target: ≤ {umcSelection.res.target}
                  </div>
                  <div className="text-[10px] text-slate-500 font-mono">
                    Base {umcSelection.rawBase}{umcSelection.penalty ? ` (${umcSelection.penalty} pen)` : ''}{nonCombat2x ? ' × 2' : ''} × {umcSelection.res.multiplier}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleRollUmc}
                  className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold flex items-center gap-1.5 shadow"
                >
                  <Dices className="w-4 h-4" /> Roll 1d20
                </button>
              </div>

              {umcRollHistory.length > 0 && (
                <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
                  {umcRollHistory.map((h) => (
                    <div
                      key={h.id}
                      className={`flex items-center justify-between gap-2 px-2 py-1 rounded text-[11px] border ${
                        h.ok ? 'bg-emerald-950/25 border-emerald-500/30 text-emerald-200' : 'bg-rose-950/25 border-rose-500/30 text-rose-200'
                      }`}
                    >
                      <span className="truncate font-semibold">{h.label}</span>
                      <span className="font-mono shrink-0">
                        <strong>{h.roll}</strong> / {h.target} · {h.detail}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Area Knowledge Multiplier Table (p. 35) */}
            <div className="xl:col-span-6 rounded-xl border border-slate-700/80 bg-slate-900/85 p-4 space-y-3">
              <div className="border-b border-slate-800 pb-2">
                <h3 className="text-sm font-bold text-cyan-300 flex items-center gap-2">
                  <Compass className="w-4 h-4" />
                  Area Knowledge Table (p. 35) &amp; Skill Relations Rules (p. 32)
                </h3>
                <p className="text-[11px] text-slate-400">
                  Closely Related (same box): max(Apt+1, ⌈best/2⌉) · Related (rounded box): Apt+1 if best ≥ 2×Apt · Unrelated: Apt.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-[11px] border-collapse">
                  <thead>
                    <tr className="border-b border-slate-700 text-slate-400 text-[10px] uppercase">
                      <th className="text-left py-1">Area Scope</th>
                      <th className="text-center py-1">Area</th>
                      <th className="text-center py-1">Population</th>
                      <th className="text-right py-1">Skill Diff Mod</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ST_AREA_KNOWLEDGE_TABLE.map((row) => (
                      <tr key={row.scope} className="border-b border-slate-800/70 text-slate-300">
                        <td className="py-1 font-semibold text-slate-200">{row.scope}</td>
                        <td className="py-1 text-center font-mono text-slate-400">{row.areaSqKm}</td>
                        <td className="py-1 text-center font-mono text-slate-400">{row.popRange}</td>
                        <td className="py-1 text-right font-mono text-amber-200">{row.diffMod}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Skill Relations Unbought Defaults Browser */}
          <div className="rounded-xl border border-slate-700/80 bg-slate-900/85 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
              <h4 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <Shield className="w-4 h-4 text-emerald-400" />
                Live Skill Relations Chart — All Unbought Defaults ({catalogDefaults.length} skills)
              </h4>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={relationsCategory}
                  onChange={(e) => setRelationsCategory(e.target.value)}
                  className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Filter skills..."
                  value={relationsSearch}
                  onChange={(e) => setRelationsSearch(e.target.value)}
                  className="bg-slate-950 border border-slate-700 rounded px-2.5 py-1 text-xs text-slate-100 w-44"
                />
              </div>
            </div>

            <div className="max-h-72 overflow-y-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="sticky top-0 bg-slate-900">
                  <tr className="border-b border-slate-700 text-[10px] uppercase text-slate-400">
                    <th className="text-left py-1.5 px-2">Skill</th>
                    <th className="text-left py-1.5 px-2">Category / Relations Box</th>
                    <th className="text-center py-1.5 px-1">Attrs</th>
                    <th className="text-center py-1.5 px-1">Apt</th>
                    <th className="text-center py-1.5 px-1">Eff Default</th>
                    <th className="text-left py-1.5 px-2">Relation Basis</th>
                  </tr>
                </thead>
                <tbody>
                  {catalogDefaults.map(({ entry, def }) => (
                    <tr key={`${entry.category}_${entry.name}`} className="border-b border-slate-800/60 hover:bg-slate-800/35">
                      <td className="py-1 px-2 font-semibold text-slate-100">{entry.name}</td>
                      <td className="py-1 px-2 text-[11px] text-slate-400">
                        {entry.category} · <span className="text-slate-500">{ST_CLOSE_GROUP_LABELS[entry.closeGroup]}</span>
                      </td>
                      <td className="py-1 px-1 text-center font-mono text-slate-300">
                        {(entry.attrs || [entry.attr]).join('/')}
                      </td>
                      <td className="py-1 px-1 text-center font-mono text-slate-400">{def.apt}</td>
                      <td className="py-1 px-1 text-center font-mono font-bold text-amber-200">
                        {def.defaultLevel}
                      </td>
                      <td className="py-1 px-2 text-[11px]">
                        {def.basis === 'owned' ? (
                          <span className="text-emerald-300 font-semibold">Owned ({def.sourceSkillLevel})</span>
                        ) : def.basis === 'closely_related' ? (
                          <span className="text-cyan-300">
                            Closely Related ← {def.sourceSkillName} ({def.sourceSkillLevel})
                          </span>
                        ) : def.basis === 'related' ? (
                          <span className="text-amber-300">
                            Related (Apt+1) ← {def.sourceSkillName} ({def.sourceSkillLevel})
                          </span>
                        ) : (
                          <span className="text-slate-500">Unrelated (Apt)</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── SECTION 4: CHARACTER IMPROVEMENT / XP HELPER (p. 99) ── */}
      {section === 'xp' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-700/80 bg-slate-900/85 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
              <div>
                <h3 className="text-sm font-bold text-emerald-300 flex items-center gap-2">
                  <Sparkles className="w-4 h-4" />
                  Character Improvement &amp; XP Banks (SpaceTime p. 99)
                </h3>
                <p className="text-[11px] text-slate-400">
                  Roll 1d20 &gt; current level (or Natural 20) to earn 1d3 / 2d3 / 3d3 bank points. Spend banked points to level up directly!
                </p>
              </div>
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-slate-400">Improvement Gain:</span>
                {([1, 2, 3] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setXpDiceTier(d)}
                    className={`px-2.5 py-1 rounded border font-mono text-xs ${
                      xpDiceTier === d
                        ? 'bg-emerald-800/60 border-emerald-400 text-emerald-100 font-bold'
                        : 'bg-slate-950 border-slate-700 text-slate-400'
                    }`}
                  >
                    {d}d3
                  </button>
                ))}
              </div>
            </div>

            {xpLogs.length > 0 && (
              <div className="rounded bg-slate-950/80 border border-emerald-500/30 p-2 max-h-28 overflow-y-auto space-y-0.5 text-[11px] font-mono text-emerald-200">
                {xpLogs.map((l, idx) => (
                  <div key={idx}>{l}</div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Attribute Banks */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  Primary Attributes (Attribute Bank — AB)
                </h4>
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-700 text-[10px] uppercase text-slate-400">
                      <th className="text-left py-1">Attribute</th>
                      <th className="text-center py-1">Base</th>
                      <th className="text-center py-1">Next Cost</th>
                      <th className="text-center py-1">Bank</th>
                      <th className="text-right py-1">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ST_ATTR_KEYS.map((k) => {
                      const entry = character.attrs[k];
                      const nextCost = calcAttrNextLevelCost(entry.base);
                      const canLevel = (entry.bank || 0) >= nextCost;
                      return (
                        <tr key={k} className="border-b border-slate-800/60">
                          <td className="py-1 font-semibold text-slate-200">{ST_ATTR_LABELS[k]}</td>
                          <td className="py-1 text-center font-mono text-slate-100">{entry.base}</td>
                          <td className="py-1 text-center font-mono text-amber-300">{nextCost} AP</td>
                          <td className="py-1 text-center">
                            <input
                              type="number"
                              min={0}
                              value={entry.bank || 0}
                              onChange={(e) => {
                                const v = Math.max(0, parseInt(e.target.value, 10) || 0);
                                onUpdateInPlay((p) => ({
                                  ...p,
                                  attrs: { ...p.attrs, [k]: { ...p.attrs[k], bank: v } },
                                }));
                              }}
                              className="w-14 bg-slate-950 border border-slate-700 rounded px-1 py-0.5 text-center font-mono text-emerald-200"
                            />
                          </td>
                          <td className="py-1 text-right space-x-1 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleRollAttrImprovement(k)}
                              className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-cyan-200 text-[10px]"
                            >
                              Roll {xpDiceTier}d3
                            </button>
                            <button
                              type="button"
                              disabled={!canLevel}
                              onClick={() => handleLevelUpAttrFromBank(k)}
                              className="px-2 py-0.5 rounded bg-emerald-700 hover:bg-emerald-600 disabled:opacity-35 text-white text-[10px] font-semibold"
                            >
                              +1 Lvl
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Skill Banks */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                  Skills (Skill Bank)
                </h4>
                <div className="max-h-80 overflow-y-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead className="sticky top-0 bg-slate-900">
                      <tr className="border-b border-slate-700 text-[10px] uppercase text-slate-400">
                        <th className="text-left py-1">Skill</th>
                        <th className="text-center py-1">Lvl</th>
                        <th className="text-center py-1">Next</th>
                        <th className="text-center py-1">Bank</th>
                        <th className="text-right py-1">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {character.skills.map((sk) => {
                        const nextCost = calcSkillNextLevelCost(character, sk);
                        const canLevel = (sk.bank || 0) >= nextCost;
                        const gov = getSkillGovAttrs(sk).join('/');
                        return (
                          <tr key={sk.id} className="border-b border-slate-800/60">
                            <td className="py-1 pr-1 font-semibold text-slate-200">
                              <div className="truncate max-w-[160px]" title={`${sk.name} (${gov})`}>{sk.name}</div>
                            </td>
                            <td className="py-1 text-center font-mono text-slate-100">{sk.level}</td>
                            <td className="py-1 text-center font-mono text-amber-300">{nextCost}</td>
                            <td className="py-1 text-center">
                              <input
                                type="number"
                                min={0}
                                value={sk.bank || 0}
                                onChange={(e) => {
                                  const v = Math.max(0, parseInt(e.target.value, 10) || 0);
                                  onUpdateInPlay((p) => ({
                                    ...p,
                                    skills: p.skills.map((s) => (s.id === sk.id ? { ...s, bank: v } : s)),
                                  }));
                                }}
                                className="w-14 bg-slate-950 border border-slate-700 rounded px-1 py-0.5 text-center font-mono text-emerald-200"
                              />
                            </td>
                            <td className="py-1 text-right space-x-1 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handleRollSkillImprovement(sk.id)}
                                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-cyan-200 text-[10px]"
                              >
                                Roll {xpDiceTier}d3
                              </button>
                              <button
                                type="button"
                                disabled={!canLevel}
                                onClick={() => handleLevelUpSkillFromBank(sk.id)}
                                className="px-2 py-0.5 rounded bg-emerald-700 hover:bg-emerald-600 disabled:opacity-35 text-white text-[10px] font-semibold"
                              >
                                +1 Lvl
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
