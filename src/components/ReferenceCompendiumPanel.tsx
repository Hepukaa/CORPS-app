import React, { useMemo, useState } from 'react';
import {
  BESTIARY_CATEGORY_LABELS,
  BestiaryCategory,
  BestiaryCreature,
  CORPS_BESTIARY,
} from '../data/corpsBestiary';
import {
  APOCALYPSE_RACES_REF,
  APOCALYPSE_RULES_SUMMARY,
  APOCALYPSE_WEATHER_AREA,
  BLOWTHROUGH_BLOWOFF_NOTE,
  BLOWTHROUGH_BLOWOFF_RULES,
  CALLED_SHOT_SPECIAL_EFFECTS,
  CALLED_SHOTS_TABLE,
  COMBAT_ACTION_NOTE,
  COMBAT_ACTION_PENALTIES,
  CONCEALMENT_LEVELS,
  COVER_AV_TABLE,
  COVER_MATERIAL_THICKNESS,
  CREATURE_FEAR_WORLD_MODS,
  CYBERWARE_REF,
  DREAMTIME_CLAN_RULES,
  DREAMTIME_HERBS_REF,
  DREAMTIME_POETIC_DIFF,
  DREAMTIME_TALISMANS_REF,
  FACING_MODIFIERS,
  FALSE_ID_COSTS,
  FOOT_TURN_MODE,
  FOOT_TURN_MODE_NOTE,
  LAW_CRIME_REF,
  MELEE_MANEUVERS,
  MOUNT_RIDING_RULES,
  PARANORMAL_POWERS_REF,
  SAMPLE_TASK_DIFFICULTIES,
  SPOTTING_MODIFIERS,
  TASK_DIFFICULTY_CHART,
  TIMELORDS_BUYING_POWER,
  TIMELORDS_DIVERGENCE,
  TIMELORDS_JUMP_STABILITY,
  TIMELORDS_MATRIX_MODS,
  TIMELORDS_MATRIX_SCATTER,
  TIMELORDS_SELF_STR_CALIBRATION,
  TIME_MULTIPLIERS,
  TRAVEL_FARES_REF,
} from '../data/corpsReference';
import {
  CharCompanion,
  CharDerived,
  CorpsCharacter,
  calcPhysicalLimits,
  corpsRollTarget,
} from '../engine/characterMath';
import { CompactNumInput } from './FormFields';
import { useSessionState } from '../utils/useSessionState';
import { Calculator } from 'lucide-react';
import { calcConcealmentSizeCheck } from '../engine/itemSizeMath';
import { ItemSizeCalcModal } from './ItemSizeCalcModal';

interface ReferenceCompendiumPanelProps {
  mode: 'bestiary' | 'reference';
  character: CorpsCharacter;
  derived: CharDerived;
  onAddCompanion: (comp: CharCompanion) => void;
  /** Optional multi-sheet attachment picker when Bestiary is rendered in its own standalone tab */
  attachTargets?: Array<{
    tabId: string;
    label: string;
    locked?: boolean;
    wil: number;
  }>;
  selectedTargetTabId?: string;
  onSelectTargetTabId?: (tabId: string) => void;
  onOpenTargetSheet?: (tabId: string) => void;
  onSendCreatureToHexMap?: (creature: BestiaryCreature) => void;
}

export const ReferenceCompendiumPanel: React.FC<ReferenceCompendiumPanelProps> = ({
  mode,
  character,
  derived,
  onAddCompanion,
  attachTargets,
  selectedTargetTabId,
  onSelectTargetTabId,
  onOpenTargetSheet,
  onSendCreatureToHexMap,
}) => {
  // Bestiary state (session-persisted across tabs until browser tab/app closes)
  const [search, setSearch] = useSessionState<string>('corps_bestiary_search', '');
  const [catFilter, setCatFilter] = useSessionState<BestiaryCategory | 'all'>('corps_bestiary_cat', 'all');
  const [habitatFilter, setHabitatFilter] = useSessionState<string>('corps_bestiary_habitat', '');
  const [fearWorld, setFearWorld] = useSessionState<'real_world' | 'standard' | 'high_magic'>('corps_bestiary_fear_world', 'standard');
  const [liveStatus, setLiveStatus] = useState('');

  // Reference state (session-persisted across tabs until browser tab/app closes)
  const [refSection, setRefSection] = useSessionState<
    'limits_tasks' | 'combat' | 'conceal_spot' | 'law_travel' | 'powers_cyber' | 'supplements'
  >('corps_ref_section', 'limits_tasks');
  const [supBookFilter, setSupBookFilter] = useSessionState<'all' | 'timelords' | 'dreamtime' | 'apocalypse'>(
    'corps_ref_sup_book',
    'all'
  );
  const [concealAttireIdx, setConcealAttireIdx] = useSessionState<number>('corps_ref_conceal_attire', 7);
  const [concealItemSize, setConcealItemSize] = useSessionState<number>('corps_ref_conceal_size', 3);
  const [concealRangeM, setConcealRangeM] = useSessionState<number>('corps_ref_conceal_range', 2);
  const [concealPlasticFirearm, setConcealPlasticFirearm] = useSessionState<boolean>('corps_ref_conceal_plastic', false);
  const [concealRigidItem, setConcealRigidItem] = useSessionState<boolean>('corps_ref_conceal_rigid', false);
  const [concealRigidLenCm, setConcealRigidLenCm] = useSessionState<number>('corps_ref_conceal_rigid_len', 25);
  const [concealGarmentMaxCm, setConcealGarmentMaxCm] = useSessionState<number>('corps_ref_conceal_garment_max', 40);
  const [sizeCalcOpen, setSizeCalcOpen] = useState(false);
  const [spotDistM, setSpotDistM] = useSessionState<number>('corps_ref_spot_dist', 16);
  const [spotCondMod, setSpotCondMod] = useSessionState<number>('corps_ref_spot_cond', 0);
  const [spotOutOfCombat, setSpotOutOfCombat] = useSessionState<boolean>('corps_ref_spot_ooc', false);
  const [weaponFearDv, setWeaponFearDv] = useSessionState<number>('corps_ref_wf_dv', 8);
  const [weaponFearSens, setWeaponFearSens] = useSessionState<'desensitized' | 'normal' | 'sensitive'>('corps_ref_wf_sens', 'normal');

  const limits = useMemo(() => calcPhysicalLimits(character, derived), [character, derived]);

  const filteredCreatures = useMemo(() => {
    const q = search.trim().toLowerCase();
    const h = habitatFilter.trim().toLowerCase();
    return CORPS_BESTIARY.filter((c) => {
      if (catFilter !== 'all' && c.category !== catFilter && !(catFilter === 'mounts_pets' && c.isMountOrPet)) {
        return false;
      }
      if (h && !c.habitat.toLowerCase().includes(h)) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.habitat.toLowerCase().includes(q) ||
        c.attacks.some((a) => a.toLowerCase().includes(q)) ||
        c.specialAbilities.some((s) => s.toLowerCase().includes(q)) ||
        c.notes.toLowerCase().includes(q)
      );
    });
  }, [search, catFilter, habitatFilter]);

  const fearWorldObj = CREATURE_FEAR_WORLD_MODS.find((w) => w.id === fearWorld) || CREATURE_FEAR_WORLD_MODS[1];

  const handleReactionRoll = (c: BestiaryCreature) => {
    const roll = Math.floor(Math.random() * 10) + 1;
    // CORPS Exp p. 59: 1d10 vs Instinct WIL — >= WIL is Good, WIL-2..WIL-1 is Neutral, <= WIL-3 is Bad
    let outcome: 'GOOD' | 'NEUTRAL' | 'BAD' = 'NEUTRAL';
    let text = c.neutralReaction;
    if (roll >= c.instinctWil) {
      outcome = 'GOOD';
      text = c.goodReaction;
    } else if (roll <= c.instinctWil - 3) {
      outcome = 'BAD';
      text = c.badReaction;
    }
    setLiveStatus(
      `Reaction (${c.name} · Instinct WIL ${c.instinctWil}): Rolled ${roll} (Good ≥${c.instinctWil}, Neutral ${c.instinctWil - 2}–${c.instinctWil - 1}, Bad ≤${c.instinctWil - 3}) → ${outcome}: "${text}"`
    );
  };

  const handleFearCheck = (c: BestiaryCreature) => {
    const effFear = Math.max(0, c.fearRating + fearWorldObj.mod);
    const res = corpsRollTarget(character.attrs.WIL, effFear);
    const roll = Math.floor(Math.random() * 10) + 1;
    const pass = res.target !== null && res.target > 0 && roll <= res.target;
    setLiveStatus(
      `Fear Check vs ${c.name} (Fear ${c.fearRating}${fearWorldObj.mod >= 0 ? `+${fearWorldObj.mod}` : fearWorldObj.mod} = Diff ${effFear}, WIL ${character.attrs.WIL} → ${res.label}): Rolled ${roll} → ${pass ? 'STEADY (PASS)' : 'SHAKEN / FEAR (FAIL)'}`
    );
  };

  const selectedAttachTarget = useMemo(
    () =>
      attachTargets?.find((t) => t.tabId === selectedTargetTabId) ||
      attachTargets?.[0] ||
      null,
    [attachTargets, selectedTargetTabId]
  );

  const handleAddAsCompanion = (c: BestiaryCreature) => {
    const comp: CharCompanion = {
      id: `comp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      creatureId: c.id,
      name: c.name,
      species: c.name,
      str: c.str,
      agl: c.agl,
      awr: c.awr,
      wil: c.wil,
      hlt: c.hlt,
      av: c.av,
      movement: c.movement,
      attacks: c.attacks.join('; '),
      nlDamage: 0,
      ltDamage: 0,
      carriedKg: 0,
      monthlyUpkeepCr: c.monthlyUpkeepCr || 0,
      chargeMonthlyTo: 'none',
      notes: `${c.toughness} · ${c.specialAbilities[0] || c.notes}`,
    };
    onAddCompanion(comp);
    setLiveStatus(
      `Attached ${c.name} to ${selectedAttachTarget ? `"${selectedAttachTarget.label}"` : character.name || 'Character'} Companions / Mounts.`
    );
  };

  // Concealment & Spotting calculations (CORPS pp. 89-90)
  const selAttire = CONCEALMENT_LEVELS[concealAttireIdx] || CONCEALMENT_LEVELS[7] || CONCEALMENT_LEVELS[0];
  const concealExcess = Math.max(0, concealItemSize - selAttire.maxSize);
  const concealSurplus = Math.max(0, selAttire.maxSize - concealItemSize);
  const concealRangeBand = concealRangeM <= 0 ? 0 : Math.ceil(Math.sqrt(concealRangeM));
  const concealRangeDiff = Math.floor((concealRangeBand + 2) / 2);
  const spotConcealedDiff = concealRangeDiff + concealSurplus;
  const concealSizeCheck = calcConcealmentSizeCheck({
    size: concealItemSize,
    isPlasticFirearm: concealPlasticFirearm,
    isRigidItem: concealRigidItem,
    itemLengthCm: concealRigidLenCm,
    maxGarmentDimCm: concealGarmentMaxCm,
  });

  const spotRangeBand = spotDistM <= 0 ? 0 : Math.ceil(Math.sqrt(spotDistM));
  const spotBaseDiff = Math.floor((spotRangeBand + 2) / 2);
  const spotTotalDiff = Math.max(0, spotBaseDiff + (spotOutOfCombat ? -2 : 0) + spotCondMod);
  const spotRoll = corpsRollTarget(character.attrs.AWR, spotTotalDiff);

  // Weapon Fear (CORPS Exp pp. 29-30): 7 + (ceil(sqrt(DV)) - sensitivity offset [3/2/1]) + world mod
  const sensOffset = weaponFearSens === 'desensitized' ? 3 : weaponFearSens === 'normal' ? 2 : 1;
  const weaponFearDiff = Math.max(
    1,
    7 + (Math.ceil(Math.sqrt(Math.max(1, weaponFearDv))) - sensOffset) + fearWorldObj.mod
  );
  const weaponFearRoll = corpsRollTarget(character.attrs.WIL, weaponFearDiff);

  if (mode === 'bestiary') {
    return (
      <div className="space-y-3 text-xs">
        <div
          aria-live="polite"
          className={
            liveStatus
              ? 'px-3 py-2 bg-[var(--accent-soft)] border border-[var(--accent)] font-mono-num text-xs flex items-center justify-between gap-2'
              : 'sr-only'
          }
        >
          <span>{liveStatus}</span>
          {liveStatus && (
            <button
              type="button"
              onClick={() => setLiveStatus('')}
              aria-label="Dismiss bestiary roll result"
              className="text-[11px] text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer px-1"
            >
              Dismiss
            </button>
          )}
        </div>

        {/* Header & Filters */}
        <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] pb-2">
            <div>
              <h2 className="font-bold text-sm text-[var(--ink-main)]">
                CORPS Rules Expansion Bestiary ({filteredCreatures.length} / {CORPS_BESTIARY.length} Creatures)
              </h2>
              <p className="text-[11px] text-[var(--ink-muted)]">
                pp. 57–210 · Standalone Creature Compendium with 1d10 Reaction Rolls, Fear Checks (vs WIL {character.attrs.WIL}), Hex Map tokens, and optional Companion / Mount attachment to any open CORPS sheet.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {attachTargets && attachTargets.length > 0 && onSelectTargetTabId && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] border border-[var(--border-line)] bg-[var(--bg-well)] px-2 py-1">
                  <span className="text-[var(--ink-muted)] font-semibold">Attach / Fear Target:</span>
                  <select
                    aria-label="Target character sheet for attaching creatures"
                    value={selectedAttachTarget?.tabId || ''}
                    onChange={(e) => onSelectTargetTabId(e.target.value)}
                    className="px-1.5 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-xs text-[var(--ink-main)] max-w-[190px]"
                  >
                    {attachTargets.map((t) => (
                      <option key={t.tabId} value={t.tabId}>
                        {t.label}{t.locked ? ' (Locked)' : ''} · WIL {t.wil}
                      </option>
                    ))}
                  </select>
                  {selectedAttachTarget && onOpenTargetSheet && (
                    <button
                      type="button"
                      onClick={() => onOpenTargetSheet(selectedAttachTarget.tabId)}
                      className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--accent)] font-semibold hover:border-[var(--accent)] cursor-pointer"
                    >
                      Open Sheet →
                    </button>
                  )}
                </div>
              )}
              <label className="flex items-center gap-1.5 text-[11px]">
                <span className="text-[var(--ink-muted)] font-semibold">Fear World:</span>
                <select
                  aria-label="Campaign fear rating world modifier"
                  value={fearWorld}
                  onChange={(e) => setFearWorld(e.target.value as typeof fearWorld)}
                  className="px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs text-[var(--ink-main)]"
                >
                  {CREATURE_FEAR_WORLD_MODS.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap gap-1">
            {(Object.keys(BESTIARY_CATEGORY_LABELS) as (BestiaryCategory | 'all')[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCatFilter(cat)}
                className={`px-2.5 py-1 min-h-[30px] text-[11px] border cursor-pointer ${
                  catFilter === cat
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)] font-semibold'
                    : 'bg-[var(--bg-well)] text-[var(--ink-main)] border-[var(--border-line)] hover:border-[var(--accent)]'
                }`}
              >
                {BESTIARY_CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              aria-label="Search creatures by name, attack, or ability"
              placeholder="Search creature, attack, ability (e.g. Horse, Dragon, Venom)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="sm:col-span-2 px-2.5 py-1.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs text-[var(--ink-main)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent)]"
            />
            <input
              type="text"
              aria-label="Filter creatures by habitat"
              placeholder="Filter habitat (e.g. Ocean, Arctic, Urban)..."
              value={habitatFilter}
              onChange={(e) => setHabitatFilter(e.target.value)}
              className="px-2.5 py-1.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs text-[var(--ink-main)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          {catFilter === 'mounts_pets' && (
            <div className="bg-[var(--bg-well)] border border-[var(--border-line)] p-2 text-[11px] space-y-0.5">
              <div className="font-bold text-[var(--ink-main)]">Riding, Saddling &amp; Upkeep Rules (CORPS Exp p. 109)</div>
              {MOUNT_RIDING_RULES.map((rule) => (
                <div key={rule} className="text-[var(--ink-muted)]">• {rule}</div>
              ))}
            </div>
          )}
        </div>

        {/* Creature Statblock Cards */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
          {filteredCreatures.map((c) => {
            const effFear = Math.max(0, c.fearRating + fearWorldObj.mod);
            const fearTarget = corpsRollTarget(character.attrs.WIL, effFear);
            return (
              <div
                key={c.id}
                className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 space-y-2 flex flex-col justify-between"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border-line)] pb-1.5">
                    <div>
                      <div className="font-bold text-sm text-[var(--ink-main)]">{c.name}</div>
                      <div className="text-[11px] text-[var(--ink-muted)]">
                        {BESTIARY_CATEGORY_LABELS[c.category]} · Habitat: {c.habitat}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        onClick={() => handleReactionRoll(c)}
                        aria-label={`Roll reaction for ${c.name}`}
                        title="Roll 1d10 Reaction vs Instinct WIL"
                        className="px-2 py-1 min-h-[30px] text-[11px] font-semibold border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                      >
                        Roll Reaction
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFearCheck(c)}
                        aria-label={`Roll fear check against ${c.name}`}
                        title={`Fear Diff ${effFear} vs WIL ${character.attrs.WIL} (${fearTarget.label})`}
                        className="px-2 py-1 min-h-[30px] text-[11px] font-semibold border border-[var(--warn)] text-[var(--warn)] hover:bg-[var(--bg-well)] cursor-pointer"
                      >
                        Fear {effFear}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddAsCompanion(c)}
                        disabled={Boolean(selectedAttachTarget?.locked)}
                        title={
                          selectedAttachTarget?.locked
                            ? `"${selectedAttachTarget.label}" is locked/read-only — pick another sheet above to attach`
                            : `Attach ${c.name} to ${selectedAttachTarget ? selectedAttachTarget.label : character.name || 'Character'} as Companion / Mount`
                        }
                        aria-label={`Attach ${c.name} as companion or mount`}
                        className="px-2 py-1 min-h-[30px] text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        {selectedAttachTarget
                          ? `+ Attach to ${selectedAttachTarget.label.slice(0, 14)}`
                          : '+ Companion'}
                      </button>
                      {onSendCreatureToHexMap && (
                        <button
                          type="button"
                          onClick={() => onSendCreatureToHexMap(c)}
                          title={`Send ${c.name} token directly to the Tactical Hex Map`}
                          className="px-2 py-1 min-h-[30px] text-[11px] font-semibold border border-[var(--border-strong)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                        >
                          + Hex Map
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Primary 6 Stats Strip */}
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 text-center font-mono-num bg-[var(--bg-well)] border border-[var(--border-line)] p-1.5 text-[11px]">
                    <div><div className="text-[var(--ink-muted)]">STR</div><div className="font-bold">{c.str}</div></div>
                    <div><div className="text-[var(--ink-muted)]">AGL</div><div className="font-bold">{c.agl}</div></div>
                    <div><div className="text-[var(--ink-muted)]">AWR</div><div className="font-bold">{c.awr}</div></div>
                    <div><div className="text-[var(--ink-muted)]">WIL</div><div className="font-bold">{c.wil}({c.instinctWil})</div></div>
                    <div><div className="text-[var(--ink-muted)]">HLT</div><div className="font-bold">{c.hlt}</div></div>
                    <div><div className="text-[var(--ink-muted)]">POW</div><div className="font-bold">{c.pow}</div></div>
                  </div>

                  {/* Physical & Combat Row */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 font-mono-num text-[11px]">
                    <div><span className="text-[var(--ink-muted)]">Mass:</span> <strong>{c.massLabel}</strong></div>
                    <div><span className="text-[var(--ink-muted)]">Len/Size:</span> <strong>{c.lengthLabel} ({c.sizeMod})</strong></div>
                    <div><span className="text-[var(--ink-muted)]">Tough:</span> <strong>{c.toughness}</strong></div>
                    <div><span className="text-[var(--ink-muted)]">AV:</span> <strong>{c.av}</strong></div>
                  </div>
                  <div className="font-mono-num text-[11px]">
                    <span className="text-[var(--ink-muted)]">Move:</span> <strong>{c.movement}</strong> ·{' '}
                    <span className="text-[var(--ink-muted)]">Fear Check:</span>{' '}
                    <strong className="text-[var(--accent)]">{fearTarget.label}</strong>
                    {c.monthlyUpkeepCr ? ` · Upkeep ~${c.monthlyUpkeepCr} Cr/mo` : ''}
                  </div>

                  {/* Attacks & Skills */}
                  <div className="text-[11px] space-y-0.5">
                    <div>
                      <strong className="text-[var(--ink-main)]">Attacks:</strong>{' '}
                      <span className="font-mono-num text-[var(--ink-main)]">{c.attacks.join(' · ')}</span>
                    </div>
                    <div>
                      <strong className="text-[var(--ink-main)]">Skills:</strong>{' '}
                      <span className="text-[var(--ink-muted)]">{c.skills.join(', ')}</span>
                    </div>
                    <div>
                      <strong className="text-[var(--ink-main)]">Special:</strong>{' '}
                      <span className="text-[var(--ink-muted)]">{c.specialAbilities.join(' · ')}</span>
                    </div>
                  </div>

                  {/* Reactions */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 text-[11px] bg-[var(--bg-canvas)] border border-[var(--border-line)] p-1.5">
                    <div><strong className="text-[var(--ok)]">Good:</strong> {c.goodReaction}</div>
                    <div><strong className="text-[var(--ink-muted)]">Neutral:</strong> {c.neutralReaction}</div>
                    <div><strong className="text-[var(--danger)]">Bad:</strong> {c.badReaction}</div>
                  </div>
                </div>

                {c.notes && (
                  <div className="text-[11px] text-[var(--ink-muted)] border-t border-[var(--border-line)] pt-1">
                    {c.notes}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // REFERENCE & HAZARDS COMPENDIUM MODE
  // ═══════════════════════════════════════════════════════════════════════════
  return (
    <div className="space-y-3 text-xs">
      {/* Sub-navigation bar */}
      <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-bold text-sm text-[var(--ink-main)]">
              CORPS Player Quick-Reference &amp; Hazards Compendium
            </h2>
            <p className="text-[11px] text-[var(--ink-muted)]">
              Zero book-flipping: Auto-computed physical limits, 1d10 odds, melee maneuvers, called shots, concealment/spotting, law/fares, paranormal &amp; cyberware.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1">
          {(
            [
              ['limits_tasks', 'Physical Limits & Task Diff'],
              ['combat', 'Combat, Maneuvers, Called Shots & Cover'],
              ['conceal_spot', 'Concealing, Spotting & Weapon Fear'],
              ['law_travel', 'Law, Crime, False ID & Travel Fares'],
              ['powers_cyber', 'Paranormal Powers & Cyberware'],
              ['supplements', 'Supplements (TL / DT / Apoc)'],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setRefSection(k)}
              className={`px-2.5 py-1 min-h-[30px] text-[11px] border cursor-pointer ${
                refSection === k
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)] font-semibold'
                  : 'bg-[var(--bg-well)] text-[var(--ink-main)] border-[var(--border-line)] hover:border-[var(--accent)]'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {/* SECTION A: AUTO-COMPUTED PHYSICAL LIMITS & TASK DIFFICULTY CHART */}
      {refSection === 'limits_tasks' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {/* Auto-Computed Physical Limits */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2.5">
            <h3 className="font-bold text-sm text-[var(--ink-main)] border-b border-[var(--border-line)] pb-1">
              Auto-Computed Character Physical Limits (CORPS p. 5, 93–94)
            </h3>
            <div className="grid grid-cols-2 gap-2 font-mono-num text-xs">
              <div className="p-2 bg-[var(--bg-well)] border border-[var(--border-line)]">
                <div className="text-[11px] text-[var(--ink-muted)]">Max Run Speed</div>
                <div className="font-bold text-sm text-[var(--accent)]">{limits.maxRunMs} m/s ({limits.maxRunKph} km/h)</div>
                <div className="text-[11px] text-[var(--ink-muted)]">
                  9{limits.sizeMoveMod !== 0 ? ` ${limits.sizeMoveMod >= 0 ? '+' : ''}${limits.sizeMoveMod} Size` : ''}
                  {limits.customMoveBonus + limits.traitMoveBonus !== 0
                    ? ` ${limits.customMoveBonus + limits.traitMoveBonus >= 0 ? '+' : ''}${limits.customMoveBonus + limits.traitMoveBonus} Mod`
                    : ''}
                  {derived.exertionPenalty > 0 ? ` − ${derived.exertionPenalty} Exert` : ''}
                  {limits.encSpeedDrop + limits.lamePenalty > 0 ? ` − ${limits.encSpeedDrop + limits.lamePenalty} Enc/Lame` : ''}
                  {limits.legInjuryMovePenalty > 0 ? ` − ${limits.legInjuryMovePenalty} Legs` : ''}
                  {limits.wholeBodyMovePenalty > 0 ? ` − ${limits.wholeBodyMovePenalty} Body` : ''}
                </div>
              </div>
              <div className="p-2 bg-[var(--bg-well)] border border-[var(--border-line)]">
                <div className="text-[11px] text-[var(--ink-muted)]">Jump (H / V)</div>
                <div className="font-bold text-xs text-[var(--ink-main)] leading-snug">
                  <div>Stand: {limits.standingHorizJumpM}m H / {limits.standingVertJumpM}m V</div>
                  <div>Run: {limits.runningHorizJumpM}m H / {limits.runningVertJumpM}m V</div>
                </div>
                <div className="text-[11px] text-[var(--ink-muted)]">
                  Eff Jump STR {limits.jumpStr} (Apt {limits.jumpStrApt}×2) · +Move/2 · Vert = H÷4
                </div>
              </div>
              <div className="p-2 bg-[var(--bg-well)] border border-[var(--border-line)]">
                <div className="text-[11px] text-[var(--ink-muted)]">Normal Carry (+2 / +0)</div>
                <div className="font-bold text-sm text-[var(--ink-main)]">
                  {limits.fullLoadKg} kg / {limits.unencumberedKg} kg
                </div>
                <div className="text-[11px] text-[var(--ink-muted)]">Max Cap (+10 enc.): {limits.maxCapKg} kg (5×STR²)</div>
              </div>
              <div className="p-2 bg-[var(--bg-well)] border border-[var(--border-line)]">
                <div className="text-[11px] text-[var(--ink-muted)]">Max Throw (min(100, STR²/2m))</div>
                <div className="font-bold text-sm text-[var(--ink-main)]">{limits.maxThrow1KgM}m (1kg) · {limits.maxThrow5KgM}m (5kg)</div>
                <div className="text-[11px] text-[var(--ink-muted)]">STR {derived.effectiveAttrs.STR} (STR² = {limits.fullLoadKg})</div>
              </div>
              <div className="p-2 bg-[var(--bg-well)] border border-[var(--border-line)] col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <div className="text-[10px] text-[var(--ink-muted)]">Hold/Pull/Deadlift (2H / 1H)</div>
                  <div className="font-bold text-[var(--ink-main)]">{limits.holdPullDeadlift2ArmKg.toLocaleString()} / {limits.holdPullDeadlift1ArmKg.toLocaleString()} kg</div>
                </div>
                <div>
                  <div className="text-[10px] text-[var(--ink-muted)]">Arm Push/Press (2H / 1H)</div>
                  <div className="font-bold text-[var(--ink-main)]">{limits.armPushPress2ArmKg.toLocaleString()} / {limits.armPushPress1ArmKg.toLocaleString()} kg</div>
                </div>
                <div>
                  <div className="text-[10px] text-[var(--ink-muted)]">Leg Push, Braced (2L / 1L)</div>
                  <div className="font-bold text-[var(--ink-main)]">{limits.legPush2LegKg.toLocaleString()} / {limits.legPush1LegKg.toLocaleString()} kg</div>
                </div>
              </div>
              <div className="p-2 bg-[var(--bg-well)] border border-[var(--border-line)] col-span-2 flex flex-wrap justify-between gap-2">
                <span>
                  Swim: <strong>1 m/s = Diff 3 vs {limits.swimSkillSource}</strong> ({limits.swimStatusLabel})
                </span>
                <span>
                  Exertion Pool: <strong className="text-[var(--accent)]">{limits.exertionPool}</strong> (Σ1..HLT {derived.exertionBaseHlt}
                  {derived.exertionBaseHlt !== derived.effectiveAttrs.HLT ? ` [Base ${derived.effectiveAttrs.HLT}]` : ''})
                </span>
              </div>
              <div className="p-2 bg-[var(--bg-well)] border border-[var(--border-line)] col-span-2 flex flex-wrap justify-between gap-2">
                <span>Daily Needs: <strong>{limits.dailyFoodKg} kg food</strong> · <strong>{limits.dailyWaterL} L water</strong></span>
                <span>Required Sleep: <strong className="text-[var(--accent)]">{limits.sleepHours} hrs/night</strong> (12 − HLT {derived.effectiveAttrs.HLT})</span>
              </div>
            </div>

            <div className="pt-1">
              <div className="font-bold text-xs text-[var(--ink-main)] mb-1">Time Multipliers &amp; Out-of-Combat (CORPS p. 38)</div>
              <div className="grid grid-cols-2 gap-1 font-mono-num text-[11px]">
                {TIME_MULTIPLIERS.map((tm) => (
                  <div key={tm.mult} className="px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] flex justify-between gap-1">
                    <span>{tm.mult}</span>
                    <strong className="text-[var(--accent)]">{tm.diff}</strong>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Task Difficulty & 1d10 Probability Chart */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2.5">
            <h3 className="font-bold text-sm text-[var(--ink-main)] border-b border-[var(--border-line)] pb-1">
              Task Difficulty &amp; 1d10 Probability (11 − 2×(Diff − Skill))
            </h3>
            <div className="w-full overflow-x-auto">
              <table className="w-full border-collapse font-mono-num text-[11px]">
                <thead>
                  <tr className="bg-[var(--bg-well)] border-b border-[var(--border-line)] text-left">
                    <th className="p-1.5">Diff − Skill</th>
                    <th className="p-1.5">1d10 Target</th>
                    <th className="p-1.5">Odds</th>
                    <th className="p-1.5 font-sans">Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {TASK_DIFFICULTY_CHART.map((row) => (
                    <tr key={row.delta} className="border-b border-[var(--border-line)]">
                      <td className="p-1.5 font-bold">{row.delta}</td>
                      <td className="p-1.5 text-[var(--accent)] font-semibold">{row.roll}</td>
                      <td className="p-1.5">{row.pct}</td>
                      <td className="p-1.5 font-sans text-[var(--ink-muted)]">{row.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="space-y-1">
              <div className="font-bold text-xs text-[var(--ink-main)]">Sample Task Difficulties (p. 41)</div>
              {SAMPLE_TASK_DIFFICULTIES.map((s) => (
                <div key={s.diff} className="text-[11px] flex gap-2">
                  <span className="font-mono-num font-bold text-[var(--accent)] w-14 shrink-0">Diff {s.diff}</span>
                  <span className="font-semibold w-24 shrink-0">{s.label}</span>
                  <span className="text-[var(--ink-muted)]">{s.ex}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION B: COMBAT QUICK REFERENCE */}
      {refSection === 'combat' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 space-y-1.5">
              <h3 className="font-bold text-xs text-[var(--ink-main)] border-b border-[var(--border-line)] pb-1">
                Action Penalties (CORPS pp. 43, 54)
              </h3>
              {COMBAT_ACTION_PENALTIES.map((a) => (
                <div key={a.actions} className="flex justify-between gap-2 text-[11px]">
                  <strong>{a.actions}</strong>
                  <span className="font-mono-num text-[var(--accent)] font-bold">{a.pen}</span>
                </div>
              ))}
              <div className="pt-1.5 mt-1 border-t border-[var(--border-line)] text-[11px] text-[var(--ink-muted)] leading-snug">
                {COMBAT_ACTION_NOTE}
              </div>
            </div>
            <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 space-y-1.5">
              <h3 className="font-bold text-xs text-[var(--ink-main)] border-b border-[var(--border-line)] pb-1">
                Facing Modifiers (CORPS pp. 42, 44–45)
              </h3>
              {FACING_MODIFIERS.map((f) => (
                <div key={f.arc} className="text-[11px]">
                  <div className="flex justify-between gap-2">
                    <strong>{f.arc}</strong>
                    <span className="font-mono-num text-[var(--accent)] font-bold">{f.defMod}</span>
                  </div>
                  <div className="text-[var(--ink-muted)] leading-snug">{f.note}</div>
                </div>
              ))}
            </div>
            <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 space-y-1">
              <h3 className="font-bold text-xs text-[var(--ink-main)] border-b border-[var(--border-line)] pb-1">
                Foot Turn Mode (CORPS p. 44)
              </h3>
              <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px]">
                {FOOT_TURN_MODE.map((m) => (
                  <div key={m.speed} className="flex justify-between gap-1 border-b border-[var(--border-line)]/50 py-0.5">
                    <strong className="font-mono-num">{m.speed}</strong>
                    <span className="font-mono-num text-[var(--accent)] font-semibold">{m.turn}</span>
                  </div>
                ))}
              </div>
              <div className="pt-1 text-[11px] text-[var(--ink-muted)] leading-snug">
                {FOOT_TURN_MODE_NOTE}
              </div>
            </div>
          </div>

          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2">
            <h3 className="font-bold text-sm text-[var(--ink-main)] border-b border-[var(--border-line)] pb-1">
              All Melee Maneuvers (CORPS pp. 54–57 &amp; Rules Expansion pp. 10–12)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="bg-[var(--bg-well)] border-b border-[var(--border-line)] text-left">
                    <th className="p-1.5">Maneuver</th>
                    <th className="p-1.5">Reference</th>
                    <th className="p-1.5">Diff / Type</th>
                    <th className="p-1.5">Official Rule &amp; Effect</th>
                  </tr>
                </thead>
                <tbody>
                  {MELEE_MANEUVERS.map((m) => (
                    <tr key={m.name} className="border-b border-[var(--border-line)] align-top">
                      <td className="p-1.5 font-bold whitespace-nowrap">{m.name}</td>
                      <td className="p-1.5 font-mono-num text-[var(--ink-muted)] whitespace-nowrap">{m.source}</td>
                      <td className="p-1.5 font-mono-num text-[var(--accent)] font-semibold whitespace-nowrap">{m.diff}</td>
                      <td className="p-1.5 leading-snug">{m.effect}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2.5">
              <h3 className="font-bold text-sm text-[var(--ink-main)] border-b border-[var(--border-line)] pb-1">
                Called Shots &amp; Blowthrough / Blowoff (CORPS pp. 48, 62 &amp; Exp pp. 9, 12–13)
              </h3>
              <div className="space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  Hit Location Size Tiers
                </div>
                {CALLED_SHOTS_TABLE.map((cs) => (
                  <div key={cs.id} className="p-1.5 bg-[var(--bg-well)] border border-[var(--border-line)] text-[11px]">
                    <div className="flex justify-between font-semibold">
                      <span>{cs.tier}</span>
                      <span className="font-mono-num text-[var(--accent)] font-bold">+{cs.toHitMod} Diff</span>
                    </div>
                    <div className="text-[var(--ink-muted)] leading-snug">{cs.locations}</div>
                  </div>
                ))}
              </div>
              <div className="space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  Special Injury Effects (Exp pp. 12–13)
                </div>
                {CALLED_SHOT_SPECIAL_EFFECTS.map((sp) => (
                  <div key={sp.location} className="p-1.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px] leading-snug">
                    <strong className="text-[var(--ink-main)]">{sp.location}</strong>{' '}
                    <span className="font-mono-num text-[var(--accent)] font-semibold">({sp.mod}):</span>{' '}
                    <span className="text-[var(--ink-muted)]">{sp.effect}</span>
                  </div>
                ))}
              </div>
              <div className="space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--danger)]">
                  Blowthrough &amp; Blowoff Single-Blow DV Thresholds (Exp p. 9)
                </div>
                {BLOWTHROUGH_BLOWOFF_RULES.map((b) => (
                  <div key={b.type} className="text-[11px] p-1.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] leading-snug">
                    <strong className="text-[var(--danger)]">{b.type}:</strong>{' '}
                    <span className="font-mono-num font-semibold">{b.threshold}</span> — {b.effect}
                  </div>
                ))}
                <div className="text-[11px] text-[var(--ink-muted)] italic leading-snug pt-0.5">
                  {BLOWTHROUGH_BLOWOFF_NOTE}
                </div>
              </div>
            </div>

            <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2.5">
              <h3 className="font-bold text-sm text-[var(--ink-main)] border-b border-[var(--border-line)] pb-1">
                Cover Armor Values (CORPS p. 47 &amp; p. 72)
              </h3>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Single AV subtracted directly from incoming DV (NOT Soak/BT).
              </p>
              <div className="w-full overflow-x-auto">
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-[var(--bg-well)] border-b border-[var(--border-line)] text-left">
                      <th className="p-1.5">Cover / Structure</th>
                      <th className="p-1.5">AV</th>
                      <th className="p-1.5">Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {COVER_AV_TABLE.map((c) => (
                      <tr key={c.cover} className="border-b border-[var(--border-line)]">
                        <td className="p-1.5 font-semibold">{c.cover}</td>
                        <td className="p-1.5 font-mono-num font-bold text-[var(--accent)] whitespace-nowrap">{c.av}</td>
                        <td className="p-1.5 text-[var(--ink-muted)]">{c.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="pt-1 space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  Material Thickness Reference (CORPS p. 47)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 font-mono-num text-[11px]">
                  {COVER_MATERIAL_THICKNESS.map((mt) => (
                    <div
                      key={mt.material}
                      className="px-2 py-1 bg-[var(--bg-well)] border border-[var(--border-line)] flex justify-between gap-2"
                    >
                      <span className="font-sans text-[var(--ink-main)]">{mt.material}</span>
                      <strong className="text-[var(--accent)] text-right">{mt.av}</strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION C: CONCEALING / SPOTTING & WEAPON FEAR */}
      {refSection === 'conceal_spot' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-line)] pb-1">
              <h3 className="font-bold text-sm text-[var(--ink-main)]">
                Concealing Items Mini-Calculator (CORPS pp. 89–90)
              </h3>
              <button
                type="button"
                onClick={() => setSizeCalcOpen(true)}
                className="px-2 py-0.5 text-[11px] font-medium bg-[var(--bg-well)] hover:bg-[var(--accent-soft)] border border-[var(--border-strong)] text-[var(--accent)] inline-flex items-center gap-1 cursor-pointer"
                title="Open CORPS Item Size Calculator to compute Size and apply here"
              >
                <Calculator className="w-3 h-3" /> Size Calc
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <label className="sm:col-span-1">
                <span className="text-[11px] text-[var(--ink-muted)]">Clothing / Concealment Attire</span>
                <select
                  value={concealAttireIdx}
                  onChange={(e) => setConcealAttireIdx(Number(e.target.value))}
                  className="w-full px-2 py-1.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs text-[var(--ink-main)]"
                >
                  {CONCEALMENT_LEVELS.map((cl, i) => (
                    <option key={cl.attire} value={i}>
                      {cl.attire} (Max {cl.maxSize})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Carried Item Size</span>
                <CompactNumInput
                  ariaLabel="Carried item size for concealment check"
                  value={concealItemSize}
                  min={0}
                  max={50}
                  onChange={setConcealItemSize}
                  className="w-full px-2 py-1.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-xs text-[var(--ink-main)]"
                />
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Observer Range (m)</span>
                <CompactNumInput
                  ariaLabel="Observer distance in meters for concealment check"
                  value={concealRangeM}
                  min={0}
                  max={500}
                  onChange={setConcealRangeM}
                  className="w-full px-2 py-1.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-xs text-[var(--ink-main)]"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[var(--ink-main)]">
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={concealPlasticFirearm}
                  onChange={(e) => setConcealPlasticFirearm(e.target.checked)}
                />
                <span>Plastic-framed firearm (×0.5 Metal Detector Size)</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={concealRigidItem}
                  onChange={(e) => setConcealRigidItem(e.target.checked)}
                />
                <span>Rigid item length check</span>
              </label>
            </div>

            {concealRigidItem && (
              <div className="grid grid-cols-2 gap-2">
                <label>
                  <span className="text-[11px] text-[var(--ink-muted)]">Rigid Item Length (cm)</span>
                  <CompactNumInput
                    ariaLabel="Rigid item length in centimeters"
                    value={concealRigidLenCm}
                    min={0}
                    max={500}
                    onChange={setConcealRigidLenCm}
                    className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-xs text-[var(--ink-main)]"
                  />
                </label>
                <label>
                  <span className="text-[11px] text-[var(--ink-muted)]">Garment / Bag Max Dim (cm)</span>
                  <CompactNumInput
                    ariaLabel="Garment or container maximum concealable dimension in centimeters"
                    value={concealGarmentMaxCm}
                    min={0}
                    max={500}
                    onChange={setConcealGarmentMaxCm}
                    className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-xs text-[var(--ink-main)]"
                  />
                </label>
              </div>
            )}

            <div className="p-2.5 bg-[var(--bg-well)] border border-[var(--border-line)] font-mono-num text-xs space-y-1">
              {concealExcess > 0 ? (
                <div className="text-[var(--danger)] font-bold">
                  Cannot conceal! Item Size {concealItemSize} exceeds {selAttire.attire} max ({selAttire.maxSize}) by +{concealExcess}.
                </div>
              ) : (
                <div>
                  Observer AWR Spot Difficulty: <strong className="text-[var(--accent)]">Diff {spotConcealedDiff}</strong> (Range Diff {concealRangeDiff} + Surplus {concealSurplus})
                </div>
              )}
              <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] text-[var(--ink-main)]">
                <span>
                  Visual Size: <strong>{concealSizeCheck.visualSize}</strong>
                </span>
                <span>
                  Metal Detector Size: <strong className="text-[var(--accent)]">{concealSizeCheck.metalDetectorSize}</strong>
                  {concealPlasticFirearm ? ' (⌊Size × 0.5⌋)' : ''}
                </span>
                <span>
                  Packed Size: <strong>{concealSizeCheck.packedSizeContribution}</strong>
                  {concealSizeCheck.visualSize === 0 ? ' (5 Size 0 items = 1 Size)' : ''}
                </span>
              </div>
              {concealSizeCheck.rigidExceedsLimit && (
                <div className="text-[var(--danger)] font-sans text-[11px] font-semibold">
                  ⚠ {concealSizeCheck.warningText}
                </div>
              )}
              <div className="text-[11px] text-[var(--ink-muted)] font-sans">{selAttire.note}</div>
            </div>
            <ItemSizeCalcModal
              open={sizeCalcOpen}
              onClose={() => setSizeCalcOpen(false)}
              itemLabel="Concealment Check Item"
              onApplySize={(res) => {
                setConcealItemSize(res.size);
              }}
            />

            <div className="pt-1 border-t border-[var(--border-line)] space-y-2">
              <h4 className="font-bold text-xs text-[var(--ink-main)]">Weapon Fear Check (CORPS Exp pp. 29–30)</h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <label>
                  <span className="text-[11px] text-[var(--ink-muted)]">Threatening Weapon DV</span>
                  <CompactNumInput
                    ariaLabel="Threatening weapon DV for fear check"
                    value={weaponFearDv}
                    min={1}
                    max={100}
                    onChange={setWeaponFearDv}
                    className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-xs text-[var(--ink-main)]"
                  />
                </label>
                <label>
                  <span className="text-[11px] text-[var(--ink-muted)]">Sensitivity</span>
                  <select
                    aria-label="Character fear sensitivity"
                    value={weaponFearSens}
                    onChange={(e) => setWeaponFearSens(e.target.value as typeof weaponFearSens)}
                    className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs text-[var(--ink-main)]"
                  >
                    <option value="desensitized">Desensitized (−3)</option>
                    <option value="normal">Normal (−2)</option>
                    <option value="sensitive">Sensitive (−1)</option>
                  </select>
                </label>
                <label>
                  <span className="text-[11px] text-[var(--ink-muted)]">Campaign Setting</span>
                  <select
                    value={fearWorld}
                    onChange={(e) => setFearWorld(e.target.value as typeof fearWorld)}
                    className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs text-[var(--ink-main)]"
                  >
                    {CREATURE_FEAR_WORLD_MODS.map((w) => (
                      <option key={w.id} value={w.id}>{w.label}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="p-2 bg-[var(--bg-well)] border border-[var(--border-line)] font-mono-num text-[11px]">
                7 + (⌈√{Math.max(1, weaponFearDv)}⌉ − {sensOffset}){fearWorldObj.mod !== 0 ? ` ${fearWorldObj.mod > 0 ? `+ ${fearWorldObj.mod}` : `− ${Math.abs(fearWorldObj.mod)}`}` : ''} = Fear Diff <strong>{weaponFearDiff}</strong> vs WIL ({character.attrs.WIL}) →{' '}
                <strong className="text-[var(--accent)]">{weaponFearRoll.label} ({weaponFearRoll.oddsPct}%)</strong>
              </div>
            </div>
          </div>

          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2.5">
            <h3 className="font-bold text-sm text-[var(--ink-main)] border-b border-[var(--border-line)] pb-1">
              Spotting &amp; Listening Mini-Calc (CORPS p. 90)
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Distance (m)</span>
                <CompactNumInput
                  ariaLabel="Spotting distance in meters"
                  value={spotDistM}
                  min={0}
                  onChange={setSpotDistM}
                  className="w-full px-2 py-1.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-xs text-[var(--ink-main)]"
                />
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Camo / Light / Noise Mod</span>
                <CompactNumInput
                  ariaLabel="Spotting condition modifier"
                  value={spotCondMod}
                  min={-4}
                  max={12}
                  onChange={setSpotCondMod}
                  className="w-full px-2 py-1.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-xs text-[var(--ink-main)]"
                />
              </label>
            </div>
            <label className="flex items-center gap-1.5 text-[11px] text-[var(--ink-main)] cursor-pointer">
              <input
                type="checkbox"
                checked={spotOutOfCombat}
                onChange={(e) => setSpotOutOfCombat(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>Out of Combat (−2 Diff, CORPS p. 38)</span>
            </label>
            <div className="p-2.5 bg-[var(--bg-well)] border border-[var(--border-line)] font-mono-num text-xs">
              Spot Diff <strong>{spotTotalDiff}</strong> (Base {spotBaseDiff} from Band {spotRangeBand}{spotOutOfCombat ? ' − 2 OOC' : ''}{spotCondMod !== 0 ? ` ${spotCondMod > 0 ? `+ ${spotCondMod}` : `− ${Math.abs(spotCondMod)}`}` : ''}) vs AWR <strong>{character.attrs.AWR}</strong> →{' '}
              <strong className="text-[var(--accent)]">{spotRoll.label} ({spotRoll.oddsPct}%)</strong>
            </div>
            <div className="space-y-1">
              {SPOTTING_MODIFIERS.map((sm) => (
                <div key={sm.factor} className="text-[11px] flex justify-between gap-2 border-b border-[var(--border-line)] py-1">
                  <span><strong>{sm.factor}</strong> — <span className="text-[var(--ink-muted)]">{sm.note}</span></span>
                  <span className="font-mono-num font-bold text-[var(--accent)] shrink-0">{sm.diff}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION D: LAW, CRIME, FALSE ID & TRAVEL FARES */}
      {refSection === 'law_travel' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2">
            <h3 className="font-bold text-sm text-[var(--ink-main)] border-b border-[var(--border-line)] pb-1">
              Law, Crime &amp; Influence (CORPS pp. 84–87)
            </h3>
            <div className="w-full overflow-x-auto">
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="bg-[var(--bg-well)] border-b border-[var(--border-line)] text-left">
                    <th className="p-1.5">Offense</th>
                    <th className="p-1.5">Bail</th>
                    <th className="p-1.5">Sentence</th>
                    <th className="p-1.5">Influence</th>
                  </tr>
                </thead>
                <tbody>
                  {LAW_CRIME_REF.map((r) => (
                    <tr key={r.offense} className="border-b border-[var(--border-line)]">
                      <td className="p-1.5 font-semibold">{r.offense}</td>
                      <td className="p-1.5 font-mono-num">{r.bail}</td>
                      <td className="p-1.5">{r.sentence}</td>
                      <td className="p-1.5 font-mono-num text-[var(--accent)]">{r.influence}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <h4 className="font-bold text-xs text-[var(--ink-main)] pt-2">False IDs &amp; Forged Papers (CORPS p. 87)</h4>
            <div className="space-y-1">
              {FALSE_ID_COSTS.map((f) => (
                <div key={f.quality} className="p-1.5 bg-[var(--bg-well)] border border-[var(--border-line)] text-[11px] flex flex-wrap justify-between gap-1">
                  <strong>{f.quality}</strong>
                  <span className="font-mono-num text-[var(--accent)]">{f.cost} · {f.sp} · {f.spotDiff}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2">
            <h3 className="font-bold text-sm text-[var(--ink-main)] border-b border-[var(--border-line)] pb-1">
              Travel Fares &amp; Transit Reference (CORPS p. 92)
            </h3>
            <div className="w-full overflow-x-auto">
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="bg-[var(--bg-well)] border-b border-[var(--border-line)] text-left">
                    <th className="p-1.5">Mode</th>
                    <th className="p-1.5">Fare</th>
                    <th className="p-1.5">Speed</th>
                    <th className="p-1.5">Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {TRAVEL_FARES_REF.map((t) => (
                    <tr key={t.mode} className="border-b border-[var(--border-line)]">
                      <td className="p-1.5 font-semibold">{t.mode}</td>
                      <td className="p-1.5 font-mono-num text-[var(--accent)] font-semibold">{t.cost}</td>
                      <td className="p-1.5 font-mono-num">{t.speed}</td>
                      <td className="p-1.5 text-[var(--ink-muted)]">{t.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SECTION E: PARANORMAL POWERS & CYBERWARE */}
      {refSection === 'powers_cyber' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2">
            <div className="flex items-center justify-between border-b border-[var(--border-line)] pb-1">
              <h3 className="font-bold text-sm text-[var(--ink-main)]">
                Paranormal Powers &amp; Miracles (CORPS pp. 95–113, Exp p. 22–39)
              </h3>
              <span className="font-mono-num text-xs font-bold text-[var(--accent)]">
                Character POW: {character.attrs.POW} (Apt {derived.attrApt.POW})
              </span>
            </div>
            <div className="space-y-1.5">
              {PARANORMAL_POWERS_REF.map((p) => (
                <div key={p.name} className="p-2 bg-[var(--bg-well)] border border-[var(--border-line)] text-[11px]">
                  <div className="flex justify-between font-semibold">
                    <span>{p.name}</span>
                    <span className="font-mono-num text-[var(--accent)]">{p.range} · {p.cost}</span>
                  </div>
                  <div className="text-[var(--ink-muted)]">{p.note}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2">
            <h3 className="font-bold text-sm text-[var(--ink-main)] border-b border-[var(--border-line)] pb-1">
              Cyberware &amp; Bioware Reference (Core pp. 112–113 &amp; Exp pp. 36–49)
            </h3>
            <div className="space-y-1.5">
              {CYBERWARE_REF.map((c) => (
                <div key={c.name} className="p-2 bg-[var(--bg-well)] border border-[var(--border-line)] text-[11px]">
                  <div className="flex justify-between font-semibold">
                    <span>{c.name}</span>
                    <span className="font-mono-num text-[var(--accent)]">{c.cost}</span>
                  </div>
                  <div className="text-[var(--ink-muted)]">{c.effect}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION F: OFFICIAL BTRC SUPPLEMENTS (TimeLords / Dreamtime / Apocalypse) */}
      {refSection === 'supplements' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2">
            <div className="text-[11px] text-[var(--ink-muted)]">
              Official supplement rules tables from <strong className="text-[var(--ink-main)]">TimeLords</strong> (BTRC #7106),{' '}
              <strong className="text-[var(--ink-main)]">Dreamtime</strong>, and{' '}
              <strong className="text-[var(--ink-main)]">Apocalypse</strong> (BTRC #7104).
            </div>
            <div className="flex flex-wrap gap-1">
              {(
                [
                  ['all', 'All Supplements'],
                  ['timelords', 'TimeLords'],
                  ['dreamtime', 'Dreamtime'],
                  ['apocalypse', 'Apocalypse'],
                ] as const
              ).map(([bk, lbl]) => (
                <button
                  key={bk}
                  type="button"
                  onClick={() => setSupBookFilter(bk)}
                  className={`px-2 py-1 text-[11px] border cursor-pointer ${
                    supBookFilter === bk
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)] font-semibold'
                      : 'bg-[var(--bg-well)] text-[var(--ink-main)] border-[var(--border-line)] hover:border-[var(--accent)]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {/* TIMELORDS */}
          {(supBookFilter === 'all' || supBookFilter === 'timelords') && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2">
                <h3 className="font-bold text-sm text-[var(--ink-main)] border-b border-[var(--border-line)] pb-1">
                  TimeLords — Jump Stability &amp; Matrix Modifiers (pp. 38, 130)
                </h3>
                <div className="space-y-1">
                  {TIMELORDS_JUMP_STABILITY.map((row) => (
                    <div key={row.rating} className="p-1.5 bg-[var(--bg-well)] border border-[var(--border-line)] text-[11px]">
                      <span className="font-mono-num font-bold text-[var(--accent)]">{row.rating}</span>{' '}
                      <span className="font-semibold text-[var(--ink-main)]">({row.status}):</span>{' '}
                      <span className="text-[var(--ink-muted)]">{row.effect}</span>
                    </div>
                  ))}
                </div>
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-[var(--bg-well)] border-b border-[var(--border-line)]">
                        <th className="p-1">Matrix Jump Modifier</th>
                        <th className="p-1">Diff</th>
                        <th className="p-1">Notes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {TIMELORDS_MATRIX_MODS.map((m) => (
                        <tr key={m.mod} className="border-b border-[var(--border-line)]">
                          <td className="p-1 font-semibold">{m.mod}</td>
                          <td className="p-1 font-mono-num text-[var(--accent)] font-semibold whitespace-nowrap">{m.value}</td>
                          <td className="p-1 text-[var(--ink-muted)]">{m.note}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2">
                <h3 className="font-bold text-sm text-[var(--ink-main)] border-b border-[var(--border-line)] pb-1">
                  TimeLords — Matrix Jump Miss / Scatter Table (p. 38)
                </h3>
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-[var(--bg-well)] border-b border-[var(--border-line)]">
                        <th className="p-1">Miss</th>
                        <th className="p-1">Time Error</th>
                        <th className="p-1">Space Error</th>
                        <th className="p-1">Timelines</th>
                      </tr>
                    </thead>
                    <tbody>
                      {TIMELORDS_MATRIX_SCATTER.map((s) => (
                        <tr key={s.miss} className="border-b border-[var(--border-line)]">
                          <td className="p-1 font-mono-num font-bold text-[var(--accent)]">{s.miss}</td>
                          <td className="p-1 font-mono-num">{s.time}</td>
                          <td className="p-1 font-mono-num">{s.space}</td>
                          <td className="p-1 font-mono-num">{s.timeline}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2">
                <h3 className="font-bold text-sm text-[var(--ink-main)] border-b border-[var(--border-line)] pb-1">
                  TimeLords — Temporal Divergence (p. 41) &amp; Self-STR Calibration (p. 15)
                </h3>
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-[var(--bg-well)] border-b border-[var(--border-line)]">
                        <th className="p-1">Effect</th>
                        <th className="p-1">Div. Pts</th>
                        <th className="p-1">Window</th>
                        <th className="p-1">Outcome</th>
                      </tr>
                    </thead>
                    <tbody>
                      {TIMELORDS_DIVERGENCE.map((d) => (
                        <tr key={d.effect} className="border-b border-[var(--border-line)]">
                          <td className="p-1 font-mono-num font-bold">{d.effect}</td>
                          <td className="p-1 font-mono-num text-[var(--accent)] font-semibold">{d.points}</td>
                          <td className="p-1 font-mono-num">{d.timeframe}</td>
                          <td className="p-1 text-[var(--ink-muted)]">{d.note}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="pt-1 border-t border-[var(--border-line)]">
                  <div className="text-[11px] font-semibold text-[var(--ink-main)] mb-1">
                    Optional “Playing Yourself” STR Calibration (p. 15 — Core STR remains canonical)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px]">
                    {TIMELORDS_SELF_STR_CALIBRATION.map((c) => (
                      <div key={c.test} className="p-1 bg-[var(--bg-well)] border border-[var(--border-line)]">
                        <div className="flex justify-between font-semibold">
                          <span>{c.test}</span>
                          <span className="font-mono-num text-[var(--accent)]">{c.formula}</span>
                        </div>
                        <div className="text-[10.5px] text-[var(--ink-muted)]">{c.note}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2">
                <h3 className="font-bold text-sm text-[var(--ink-main)] border-b border-[var(--border-line)] pb-1">
                  TimeLords — Historical Buying Power &amp; Haggling (p. 131)
                </h3>
                <p className="text-[11px] text-[var(--ink-muted)]">
                  Quick Haggling: Roll 1d10 (+1 if stranger, +1 if visibly wealthy); price shifts ±10% per point above/below 5.
                </p>
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-[var(--bg-well)] border-b border-[var(--border-line)]">
                        <th className="p-1">Era / Year</th>
                        <th className="p-1">2000 Cr Buying Power</th>
                        <th className="p-1">Avg Wage</th>
                      </tr>
                    </thead>
                    <tbody>
                      {TIMELORDS_BUYING_POWER.map((b) => (
                        <tr key={b.year} className="border-b border-[var(--border-line)]">
                          <td className="p-1 font-semibold">{b.year}</td>
                          <td className="p-1 font-mono-num text-[var(--accent)] font-semibold">{b.mult}</td>
                          <td className="p-1 font-mono-num">{b.wage}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* DREAMTIME */}
          {(supBookFilter === 'all' || supBookFilter === 'dreamtime') && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2">
                <h3 className="font-bold text-sm text-[var(--ink-main)] border-b border-[var(--border-line)] pb-1">
                  Dreamtime — Poetic Magic, Aspecting &amp; Clan Rules (pp. 20–25, 35–36)
                </h3>
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  {DREAMTIME_POETIC_DIFF.map((p) => (
                    <div
                      key={p.duration}
                      className="px-2 py-1 bg-[var(--bg-well)] border border-[var(--border-line)] font-mono-num"
                    >
                      <span className="text-[var(--ink-muted)]">{p.duration}:</span>{' '}
                      <strong className="text-[var(--accent)]">Diff {p.diff}</strong>
                    </div>
                  ))}
                </div>
                <div className="space-y-1.5">
                  {DREAMTIME_CLAN_RULES.map((r) => (
                    <div key={r.title} className="p-2 bg-[var(--bg-well)] border border-[var(--border-line)] text-[11px]">
                      <div className="font-semibold text-[var(--ink-main)]">{r.title}</div>
                      <div className="text-[var(--ink-muted)]">{r.note}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2">
                <h3 className="font-bold text-sm text-[var(--ink-main)] border-b border-[var(--border-line)] pb-1">
                  Dreamtime — Herbalism (pp. 11–12) &amp; Talismans (p. 22)
                </h3>
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-[var(--bg-well)] border-b border-[var(--border-line)]">
                        <th className="p-1">Herb</th>
                        <th className="p-1">Find / Time</th>
                        <th className="p-1">Effect</th>
                      </tr>
                    </thead>
                    <tbody>
                      {DREAMTIME_HERBS_REF.map((h) => (
                        <tr key={h.name} className="border-b border-[var(--border-line)]">
                          <td className="p-1 font-semibold whitespace-nowrap">{h.name}</td>
                          <td className="p-1 font-mono-num text-[var(--accent)] whitespace-nowrap">
                            {h.diff} · {h.time}
                          </td>
                          <td className="p-1 text-[var(--ink-muted)]">{h.effect}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="pt-1 border-t border-[var(--border-line)] space-y-1">
                  <div className="text-[11px] font-semibold text-[var(--ink-main)]">Sacred Talismans (p. 22)</div>
                  {DREAMTIME_TALISMANS_REF.map((t) => (
                    <div key={t.name} className="p-1.5 bg-[var(--bg-well)] border border-[var(--border-line)] text-[11px]">
                      <strong className="text-[var(--accent)]">{t.name}:</strong>{' '}
                      <span className="text-[var(--ink-muted)]">{t.effect}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* APOCALYPSE */}
          {(supBookFilter === 'all' || supBookFilter === 'apocalypse') && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2">
                <h3 className="font-bold text-sm text-[var(--ink-main)] border-b border-[var(--border-line)] pb-1">
                  Apocalypse — Playable Races &amp; Point Budgets (pp. 8–14)
                </h3>
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-[var(--bg-well)] border-b border-[var(--border-line)]">
                        <th className="p-1">Race / Origin</th>
                        <th className="p-1">Budget</th>
                        <th className="p-1">Framework / Notes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {APOCALYPSE_RACES_REF.map((r) => (
                        <tr key={r.race} className="border-b border-[var(--border-line)]">
                          <td className="p-1 font-semibold">
                            <div>{r.race}</div>
                            <div className="text-[10px] text-[var(--ink-muted)]">{r.lifespan}</div>
                          </td>
                          <td className="p-1 font-mono-num text-[var(--accent)] font-semibold whitespace-nowrap">{r.budget}</td>
                          <td className="p-1 text-[var(--ink-muted)]">
                            <span className="font-semibold text-[var(--ink-main)]">{r.magic}.</span> {r.notes}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2">
                <h3 className="font-bold text-sm text-[var(--ink-main)] border-b border-[var(--border-line)] pb-1">
                  Apocalypse — Frameworks, Undead, Necrology &amp; Weather Area (pp. 15–46)
                </h3>
                <div className="space-y-1.5">
                  {APOCALYPSE_RULES_SUMMARY.map((item) => (
                    <div key={item.title} className="p-1.5 bg-[var(--bg-well)] border border-[var(--border-line)] text-[11px]">
                      <div className="font-semibold text-[var(--ink-main)]">{item.title}</div>
                      <div className="text-[var(--ink-muted)]">{item.note}</div>
                    </div>
                  ))}
                </div>
                <div className="pt-1 border-t border-[var(--border-line)]">
                  <div className="text-[11px] font-semibold text-[var(--ink-main)] mb-1">
                    Weather Control Area Multiples (Apocalypse p. 41)
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-1 text-[10.5px] font-mono-num">
                    {APOCALYPSE_WEATHER_AREA.map((w) => (
                      <div key={w.mult} className="px-1.5 py-0.5 bg-[var(--bg-well)] border border-[var(--border-line)] flex justify-between">
                        <span className="text-[var(--ink-muted)]">×{w.mult}</span>
                        <strong className="text-[var(--accent)]">{w.radius}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
