import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  Copy,
  HardDrive,
  Layers,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  CASTING_ROLL_OPTIONS,
  CONC_TIME_OPTIONS,
  CORPS_FRAMEWORK_PRESETS,
  CORPS_POWER_CATEGORIES,
  CORPS_POWER_TYPES,
  CORPS_SAMPLE_POWER_PRESETS,
  CastingRollDiff,
  ConcTimeOption,
  CorpsPowerType,
  CustomPowerEnhancement,
  CustomPowerLimitation,
  DEFAULT_POWER_INPUT,
  DelayedReleaseOption,
  GesturesVocalOption,
  LIMITED_USES_OPTIONS,
  LimitedUsesOption,
  PowerAreaMode,
  PowerAttrSource,
  PowerBuilderInput,
  PowerBuilderResult,
  PowerModifierBlock,
  PowerMultipleDependencyMode,
  PowerMultipleEntry,
  PowerMultipleType,
  SixCategories,
  TARGET_RESIST_OPTIONS,
  TargetResistLevel,
  WEAKNESS_OPTIONS,
  WeaknessRollOption,
  calcCorpsPower,
  calcCovenCultSacrifice,
  charEntryToPowerInput,
  cloneModifierBlock,
  createDefaultMultiple,
  formatPowerAttrLabel,
  normalizePowerAttrSource,
  normalizePowerInput,
  powerToCharEntry,
} from '../engine/powerMath';
import {
  CharAttrKey,
  CharPowerEntry,
  TRAIT_MOD_TARGET_META,
  TraitModTarget,
  TraitStatModifier,
  formatTraitModChip,
  getParentAttrForTarget,
} from '../engine/characterMath';
import { CompactNumInput } from './FormFields';
import { AttributeAspectPicker } from './AttributeAspectPicker';
import { ForgeCopyModal, ForgeCopyOption } from './ForgeCopyModal';

export interface PowerSheetSkillOption {
  key: string;
  label: string;
  level: number;
}

interface PowerBuilderPanelProps {
  /** Character's current POW attribute (used as fallback rating) */
  characterPow?: number;
  /** Character's effective attributes (STR, AGL, AWR, WIL, HLT, POW) */
  characterAttrs?: Record<CharAttrKey, number>;
  /** Optional list of skills on the active character sheet for Casting / Combat Roll dropdowns */
  sheetSkillOptions?: PowerSheetSkillOption[];
  /** Optional existing entry being edited (local character variant) */
  editingEntry?: CharPowerEntry | null;
  /** Optional loaded power input from Powers Library */
  loadedLibraryInput?: { key: string; input: PowerBuilderInput; buildId?: string; buildName?: string } | null;
  /** Incrementing this counter resets the builder to a clean detached blank power */
  blankResetSeq?: number;
  /** Optional sessionStorage key to cache unsaved forge drafts across tab switches */
  draftStorageKey?: string;
  /** Called when user clicks Add/Save Power to Character */
  onSaveToCharacter?: (entry: CharPowerEntry, isEdit: boolean) => void;
  /** Optional label for the character save button */
  saveToCharacterLabel?: string;
  /** Called when user saves power to Powers Library (Powers Forge mode or Local Variant -> Library) */
  onSaveToLibrary?: (
    input: PowerBuilderInput,
    result: PowerBuilderResult,
    mode: 'new' | 'update',
    storageTarget: 'local' | 'cloud'
  ) => void;
  /** Whether a library power is currently loaded for update */
  editingLibraryBuildName?: string | null;
  /** Storage location of currently loaded library power ('local' | 'cloud' | null) */
  loadedBuildStorage?: 'local' | 'cloud' | null;
  /** Whether cloud save is available */
  isCloudSignedIn?: boolean;
  /** Optional banner message when editing a local character variant */
  localVariantBanner?: string;
  /** Optional cancel callback */
  onCancel?: () => void;
  /** Optional toast notification callback */
  onNotify?: (msg: string) => void;
  /** Optional modal wrapper flag */
  isModal?: boolean;
}

const SixCategoryEditor: React.FC<{
  categories: SixCategories;
  lockedByOmni?: boolean;
  compareToBase?: SixCategories;
  combatRollOverride?: { type: 'ranged' | 'melee'; extraRm: number } | null;
  onChange: (next: SixCategories) => void;
}> = ({ categories, lockedByOmni = false, compareToBase, combatRollOverride, onChange }) => {
  const effective = lockedByOmni
    ? { ranged: true, others: true, invisible: true, constant: true, conscious: true, inherent: true }
    : categories;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
      {CORPS_POWER_CATEGORIES.map((cat) => {
        const isHigh = effective[cat.id];
        const differs = Boolean(compareToBase && compareToBase[cat.id] !== isHigh);
        const highLabel =
          cat.id === 'ranged' && combatRollOverride
            ? combatRollOverride.type === 'ranged'
              ? `Ranged (RM ${Math.max(0, Math.round(combatRollOverride.extraRm || 0))})`
              : 'Melee (Combat Roll)'
            : cat.highLabel;
        const highDesc =
          cat.id === 'ranged' && combatRollOverride
            ? combatRollOverride.type === 'ranged'
              ? `Uses Ranged Combat Skill Roll with Range Mod ${Math.max(0, Math.round(combatRollOverride.extraRm || 0))} (not Line of Sight)`
              : 'Uses Melee Combat Skill Roll (not Line of Sight)'
            : cat.highDesc;
        return (
          <div
            key={cat.id}
            className={`border p-1.5 space-y-1 ${
              differs
                ? 'border-[var(--accent)] bg-[var(--accent-soft)]/30'
                : 'border-[var(--border-line)] bg-[var(--bg-well)]'
            }`}
          >
            <div className="flex items-center justify-between gap-1 text-[10.5px] font-bold text-[var(--ink-main)]">
              <span>{cat.label}</span>
              {differs && (
                <span className="text-[9.5px] font-mono-num uppercase text-[var(--accent)]">
                  Differs from Base
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                disabled={lockedByOmni}
                onClick={() => onChange({ ...categories, [cat.id]: true })}
                className={`px-1.5 py-1 text-left border transition-colors ${
                  lockedByOmni ? 'cursor-not-allowed opacity-85' : 'cursor-pointer'
                } ${
                  isHigh
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                    : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[10.5px]">
                  <span className="truncate">{highLabel}</span>
                  <span className="font-mono-num shrink-0">+5</span>
                </div>
                <div className={`text-[9.5px] mt-0.5 leading-tight ${isHigh ? 'opacity-90' : 'text-[var(--ink-muted)]'}`}>
                  {highDesc}
                </div>
              </button>
              <button
                type="button"
                disabled={lockedByOmni}
                onClick={() => onChange({ ...categories, [cat.id]: false })}
                className={`px-1.5 py-1 text-left border transition-colors ${
                  lockedByOmni ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
                } ${
                  !isHigh
                    ? 'border-[var(--accent-sec)] bg-[var(--accent-sec)] text-white font-semibold'
                    : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[10.5px]">
                  <span className="truncate">{cat.lowLabel}</span>
                  <span className="font-mono-num shrink-0">+2</span>
                </div>
                <div className={`text-[9.5px] mt-0.5 leading-tight ${!isHigh ? 'opacity-90' : 'text-[var(--ink-muted)]'}`}>
                  {cat.lowDesc}
                </div>
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};

const ModifierBlockEditor: React.FC<{
  mods: PowerModifierBlock;
  isBase: boolean;
  usableOnOthers: boolean;
  sheetSkillOptions?: PowerSheetSkillOption[];
  onChange: (next: PowerModifierBlock) => void;
}> = ({ mods, isBase, usableOnOthers, sheetSkillOptions, onChange }) => {
  const [subTab, setSubTab] = useState<'prep' | 'general' | 'focus' | 'custom'>('prep');
  const [newCause, setNewCause] = useState('');
  const [newPrevent, setNewPrevent] = useState('');

  const patch = (p: Partial<PowerModifierBlock>) => onChange({ ...mods, ...p });

  const concDef = CONC_TIME_OPTIONS.find((c) => c.id === mods.concTime) || CONC_TIME_OPTIONS[0];

  const addCustomEnhancement = () => {
    const item: CustomPowerEnhancement = {
      id: `cenh_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      label: '',
      spAddition: 2,
      valueText: '',
    };
    patch({ customEnhancements: [...(mods.customEnhancements || []), item] });
  };

  const addCustomLimitation = () => {
    const item: CustomPowerLimitation = {
      id: `clim_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      label: '',
      spReduction: 2,
      valueText: '',
    };
    patch({ customLimitations: [...(mods.customLimitations || []), item] });
  };

  const customModCount = (mods.customEnhancements?.length || 0) + (mods.customLimitations?.length || 0);

  return (
    <div className="space-y-2">
      {/* Compact Sub-tab Switcher */}
      <div className="flex flex-wrap border-b border-[var(--border-line)] gap-1 text-[11px]">
        {(
          [
            ['prep', 'Threshold, Prep & Rolls'],
            ['general', 'General Modifiers'],
            ['focus', 'Focus & Object'],
            ['custom', `Custom Enh. / Limits (${customModCount})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`px-2 py-1 border-t border-x cursor-pointer ${
              subTab === id
                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:border-[var(--accent)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: Threshold, Prep, Target Resistance & Skill/Combat Rolls */}
      {subTab === 'prep' && (
        <div className="space-y-2.5 text-[11px]">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {/* Concentration Time */}
            <label className="block">
              <span className="text-[10px] font-semibold uppercase text-[var(--ink-muted)] block mb-0.5">
                Concentration Time (Init 0 last s)
              </span>
              <select
                value={mods.concTime}
                onChange={(e) => {
                  const val = e.target.value as ConcTimeOption;
                  patch({ concTime: val, ...(val === 'none' ? { delayedRelease: 'none' } : {}) });
                }}
                className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
              >
                {CONC_TIME_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>

            {/* Delayed Release (Basic p. 97) */}
            <label className="block">
              <span className="text-[10px] font-semibold uppercase text-[var(--ink-muted)] block mb-0.5">
                Delayed Release (Basic p. 97)
              </span>
              <select
                value={mods.delayedRelease}
                disabled={mods.concTime === 'none'}
                onChange={(e) => patch({ delayedRelease: e.target.value as DelayedReleaseOption })}
                className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px] disabled:opacity-45"
              >
                <option value="none">None (+0 SP)</option>
                <option value="fixed">
                  Fixed Delay (+{Math.ceil(concDef.discount / 2)} SP)
                </option>
                <option value="variable">
                  Variable Delay (+{concDef.discount} SP)
                </option>
              </select>
            </label>

            {/* Gestures / Vocalization */}
            <label className="block">
              <span className="text-[10px] font-semibold uppercase text-[var(--ink-muted)] block mb-0.5">
                Gestures / Vocalization
              </span>
              <select
                value={mods.gesturesOrVocal}
                onChange={(e) => patch({ gesturesOrVocal: e.target.value as GesturesVocalOption })}
                className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
              >
                <option value="none">None (0 SP)</option>
                <option value="one">Gestures OR Vocalization (−1 SP)</option>
                <option value="both">Gestures AND Vocalization (−2 SP)</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {/* Min POW/HLT Threshold */}
            <div className="p-2 border border-[var(--border-line)] bg-[var(--bg-well)] flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mods.minAttrRequired}
                  onChange={(e) => patch({ minAttrRequired: e.target.checked })}
                />
                <span className="font-semibold">Min POW/HLT Required (−1 SP)</span>
              </label>
              {mods.minAttrRequired && (
                <div className="flex items-center gap-1">
                  <span className="text-[10px] text-[var(--ink-muted)]">Min ≥</span>
                  <CompactNumInput
                    ariaLabel="Minimum attribute rating required"
                    value={mods.minAttrThreshold}
                    min={1}
                    onChange={(v) => patch({ minAttrThreshold: v })}
                    className="w-12 px-1 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-center"
                  />
                </div>
              )}
            </div>

            {/* Conc Each Use */}
            <label className="p-2 border border-[var(--border-line)] bg-[var(--bg-well)] flex items-center justify-between gap-2 cursor-pointer">
              <span className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={mods.concEachUse}
                  onChange={(e) => patch({ concEachUse: e.target.checked })}
                />
                <span className="font-semibold">Concentration Time for EACH Use</span>
              </span>
              <span className="font-mono-num text-[var(--ok)] font-bold">−2 SP</span>
            </label>
          </div>

          {/* Target Resistance & Skill / Combat Rolls */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 border-t border-[var(--border-line)]">
            <div className="space-y-1">
              <span className="text-[10px] font-semibold uppercase text-[var(--ink-muted)] block">
                Target Resistance {!usableOnOthers && '(Others only)'}
              </span>
              <div className="flex gap-1">
                <select
                  value={mods.targetResistLevel}
                  disabled={!usableOnOthers}
                  onChange={(e) => patch({ targetResistLevel: Number(e.target.value) as TargetResistLevel })}
                  className="flex-1 min-w-0 px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px] disabled:opacity-45"
                >
                  {TARGET_RESIST_OPTIONS.map((o) => (
                    <option key={o.level} value={o.level}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Resistance stat"
                  value={mods.targetResistStat}
                  disabled={!usableOnOthers || mods.targetResistLevel === 0}
                  onChange={(e) => patch({ targetResistStat: e.target.value as 'POW' | 'STR' | 'WIL' })}
                  className="w-16 px-1 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px] font-mono-num disabled:opacity-45"
                >
                  <option value="POW">POW</option>
                  <option value="WIL">WIL</option>
                  <option value="STR">STR</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-[10px] font-semibold uppercase text-[var(--ink-muted)] block">
                Knowledge / Casting Skill Roll
              </span>
              <div className="flex flex-wrap gap-1">
                <select
                  value={mods.castingRollDiff}
                  onChange={(e) => patch({ castingRollDiff: Number(e.target.value) as CastingRollDiff })}
                  className="w-32 px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
                >
                  {CASTING_ROLL_OPTIONS.map((o) => (
                    <option key={o.diff} value={o.diff}>
                      {o.label}
                    </option>
                  ))}
                </select>
                {mods.castingRollDiff > 0 && (
                  <input
                    type="text"
                    value={mods.castingSkillName}
                    onChange={(e) => patch({ castingSkillName: e.target.value, castingSkillKey: '' })}
                    placeholder="Skill name…"
                    className="flex-1 min-w-[90px] px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
                  />
                )}
              </div>
              {mods.castingRollDiff > 0 && sheetSkillOptions && sheetSkillOptions.length > 0 && (
                <select
                  aria-label="Bind character sheet skill for casting or skill roll"
                  value={mods.castingSkillKey || ''}
                  onChange={(e) => {
                    const key = e.target.value;
                    const found = sheetSkillOptions.find((s) => s.key === key);
                    patch({
                      castingSkillKey: key,
                      ...(found ? { castingSkillName: found.label.replace(/\s*\(Lvl.*\)$/i, '') } : {}),
                    });
                  }}
                  className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px] text-[var(--ink-main)]"
                >
                  <option value="">Use sheet skill for roll (optional)…</option>
                  {sheetSkillOptions.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="space-y-1">
              <label className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase text-[var(--ink-muted)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={mods.combatRollEnabled}
                  onChange={(e) => patch({ combatRollEnabled: e.target.checked })}
                />
                <span>Combat Skill Roll (−3 SP)</span>
              </label>
              {mods.combatRollEnabled && (
                <>
                  <div className="flex items-center gap-1">
                    <select
                      value={mods.combatRollType}
                      onChange={(e) =>
                        patch({
                          combatRollType: e.target.value as 'melee' | 'ranged',
                          ...(e.target.value === 'melee' ? { combatRollExtraRm: 0 } : {}),
                        })
                      }
                      className="flex-1 px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
                    >
                      <option value="ranged">Ranged (RM 0)</option>
                      <option value="melee">Melee</option>
                    </select>
                    {mods.combatRollType === 'ranged' && (
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-[var(--ink-muted)]">+RM</span>
                        <CompactNumInput
                          ariaLabel="Extra Range Mod (+1 SP each)"
                          value={mods.combatRollExtraRm}
                          min={0}
                          onChange={(v) => patch({ combatRollExtraRm: v })}
                          className="w-11 px-1 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-center"
                        />
                      </div>
                    )}
                  </div>
                  {sheetSkillOptions && sheetSkillOptions.length > 0 && (
                    <select
                      aria-label="Bind character sheet skill for combat roll"
                      value={mods.combatSkillKey || ''}
                      onChange={(e) => {
                        const key = e.target.value;
                        const found = sheetSkillOptions.find((s) => s.key === key);
                        patch({
                          combatSkillKey: key,
                          combatSkillName: found ? found.label.replace(/\s*\(Lvl.*\)$/i, '') : '',
                        });
                      }}
                      className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px] text-[var(--ink-main)]"
                    >
                      <option value="">Use sheet skill for combat roll (optional)…</option>
                      {sheetSkillOptions.map((s) => (
                        <option key={s.key} value={s.key}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: General Modifiers */}
      {subTab === 'general' && (
        <div className="space-y-2.5 text-[11px]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {isBase && (
              <label className="p-2 border border-[var(--border-line)] bg-[var(--bg-well)] flex items-start justify-between gap-2 cursor-pointer">
                <span className="flex items-start gap-1.5">
                  <input
                    type="checkbox"
                    checked={mods.omniPower}
                    onChange={(e) => patch({ omniPower: e.target.checked })}
                    className="mt-0.5"
                  />
                  <span>
                    <strong className="block">Omni-Power (Basic pp. 96–97)</strong>
                    <span className="text-[10px] text-[var(--ink-muted)]">
                      Buys full 30 SP base + 10 SP (40 SP); any shifted in-play config must total ≤ 30 SP
                    </span>
                  </span>
                </span>
                <span className="font-mono-num text-[var(--accent)] font-bold shrink-0">+10 SP</span>
              </label>
            )}
            <label className="p-2 border border-[var(--border-line)] bg-[var(--bg-well)] flex items-start justify-between gap-2 cursor-pointer">
              <span className="flex items-start gap-1.5">
                <input
                  type="checkbox"
                  checked={mods.preparedTripwire}
                  onChange={(e) => patch({ preparedTripwire: e.target.checked })}
                  className="mt-0.5"
                />
                <span>
                  <strong className="block">Prepared / Tripwire</strong>
                  <span className="text-[10px] text-[var(--ink-muted)]">
                    −1 current POW per active trap until triggered/released
                  </span>
                </span>
              </span>
              <span className="font-mono-num text-[var(--accent)] font-bold shrink-0">+5 SP</span>
            </label>
            <label className="p-2 border border-[var(--border-line)] bg-[var(--bg-well)] flex items-start justify-between gap-2 cursor-pointer">
              <span className="flex items-start gap-1.5">
                <input
                  type="checkbox"
                  checked={mods.backfiresOnFail}
                  onChange={(e) => patch({ backfiresOnFail: e.target.checked })}
                  className="mt-0.5"
                />
                <span>
                  <strong className="block">Backfires on Roll Failure</strong>
                  <span className="text-[10px] text-[var(--ink-muted)]">
                    Must require a roll that can fail (Casting, Combat, Ranged, Weakness)
                  </span>
                </span>
              </span>
              <span className="font-mono-num text-[var(--ok)] font-bold shrink-0">−3 SP</span>
            </label>
            <label className="p-2 border border-[var(--border-line)] bg-[var(--bg-well)] flex items-start justify-between gap-2 cursor-pointer">
              <span className="flex items-start gap-1.5">
                <input
                  type="checkbox"
                  checked={mods.aptitudeOnly}
                  onChange={(e) => patch({ aptitudeOnly: e.target.checked })}
                  className="mt-0.5"
                />
                <span>
                  <strong className="block">Aptitude Only</strong>
                  <span className="text-[10px] text-[var(--ink-muted)]">
                    Usable only at POW/HLT Aptitude; disallows Power Multiples
                  </span>
                </span>
              </span>
              <span className="font-mono-num text-[var(--ok)] font-bold shrink-0">−3 SP</span>
            </label>
            <label className="p-2 border border-[var(--border-line)] bg-[var(--bg-well)] flex items-start justify-between gap-2 cursor-pointer">
              <span className="flex items-start gap-1.5">
                <input
                  type="checkbox"
                  checked={mods.psychLimRequired}
                  onChange={(e) => patch({ psychLimRequired: e.target.checked })}
                  className="mt-0.5"
                />
                <span>
                  <strong className="block">Requires Psych Lim (= Max Base POW)</strong>
                  <span className="text-[10px] text-[var(--ink-muted)]">
                    Character must maintain matching Psychological Limitation
                  </span>
                </span>
              </span>
              <span className="font-mono-num text-[var(--ok)] font-bold shrink-0">−3 SP</span>
            </label>
            <label className="p-2 border border-[var(--border-line)] bg-[var(--bg-well)] flex items-start justify-between gap-2 cursor-pointer">
              <span className="flex items-start gap-1.5">
                <input
                  type="checkbox"
                  checked={mods.immutable}
                  onChange={(e) => patch({ immutable: e.target.checked })}
                  className="mt-0.5"
                />
                <span>
                  <strong className="block">Immutable Power</strong>
                  <span className="text-[10px] text-[var(--ink-muted)]">
                    Modifiers &amp; structure can never be changed later
                  </span>
                </span>
              </span>
              <span className="font-mono-num text-[var(--ok)] font-bold shrink-0">−5 SP</span>
            </label>
          </div>

          {/* Side Effect, Limited Effect, Weakness, Similar Power */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <div className="p-2 border border-[var(--border-line)] bg-[var(--bg-well)] space-y-1">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <input
                    type="checkbox"
                    checked={mods.sideEffect}
                    onChange={(e) => patch({ sideEffect: e.target.checked })}
                  />
                  <span>Side Effect (1 POW per 5 POW diverted)</span>
                </span>
                <span className="font-mono-num text-[var(--ok)] font-bold">−1 SP</span>
              </label>
              {mods.sideEffect && (
                <input
                  type="text"
                  value={mods.sideEffectNote}
                  onChange={(e) => patch({ sideEffectNote: e.target.value })}
                  placeholder="Describe detrimental side effect…"
                  className="w-full px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
                />
              )}
            </div>

            <div className="p-2 border border-[var(--border-line)] bg-[var(--bg-well)] space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">Weakness / Only Works on Roll</span>
                <select
                  aria-label="Weakness roll discount"
                  value={mods.weaknessRoll}
                  onChange={(e) => patch({ weaknessRoll: e.target.value as WeaknessRollOption })}
                  className="px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
                >
                  {WEAKNESS_OPTIONS.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.label}
                    </option>
                  ))}
                </select>
              </div>
              {mods.weaknessRoll !== 'none' && (
                <input
                  type="text"
                  value={mods.weaknessNote}
                  onChange={(e) => patch({ weaknessNote: e.target.value })}
                  placeholder="e.g. Cold iron, running water, darkness…"
                  className="w-full px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
                />
              )}
            </div>

            <div className="p-2 border border-[var(--border-line)] bg-[var(--bg-well)] space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">One Purpose / Limited Effect (0 to −5 SP)</span>
                <select
                  aria-label="Limited effect SP discount"
                  value={mods.limitedEffectSp}
                  onChange={(e) => patch({ limitedEffectSp: Number(e.target.value) })}
                  className="px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px] font-mono-num"
                >
                  {[0, 1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n === 0 ? 'None (0 SP)' : `−${n} SP`}
                    </option>
                  ))}
                </select>
              </div>
              {mods.limitedEffectSp > 0 && (
                <input
                  type="text"
                  value={mods.limitedEffectNote}
                  onChange={(e) => patch({ limitedEffectNote: e.target.value })}
                  placeholder="Scope limitation (e.g. Only affects ferrous metal)…"
                  className="w-full px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
                />
              )}
            </div>

            <div className="p-2 border border-[var(--border-line)] bg-[var(--bg-well)] space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">Similar Power School Bonus (0 to −5 SP)</span>
                <select
                  aria-label="Similar power school bonus"
                  value={mods.similarPowerSp}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    patch({
                      similarPowerSp: next,
                      ...(next > 0 ? { similarSchoolPenaltySp: 0 } : {}),
                    });
                  }}
                  className="px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px] font-mono-num"
                >
                  {[0, 1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n === 0 ? 'None (0 SP)' : `−${n} SP`}
                    </option>
                  ))}
                </select>
              </div>
              {mods.similarPowerSp > 0 && (
                <input
                  type="text"
                  value={mods.similarPowerSphere}
                  onChange={(e) => patch({ similarPowerSphere: e.target.value })}
                  placeholder="School / Element (e.g. Fire, Healing)…"
                  className="w-full px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
                />
              )}
            </div>

            <div className="p-2 border border-[var(--border-line)] bg-[var(--bg-well)] space-y-1 md:col-span-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="font-semibold">Similar School Penalty (0 to +5 SP)</span>
                  <span className="ml-1.5 text-[10px] text-[var(--ink-muted)]">
                    Reverse of School Bonus for powers that do not fit
                  </span>
                </div>
                <select
                  aria-label="Similar school penalty"
                  value={mods.similarSchoolPenaltySp}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    patch({
                      similarSchoolPenaltySp: next,
                      ...(next > 0 ? { similarPowerSp: 0 } : {}),
                    });
                  }}
                  className="px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px] font-mono-num"
                >
                  {[0, 1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n === 0 ? 'None (0 SP)' : `+${n} SP`}
                    </option>
                  ))}
                </select>
              </div>
              {mods.similarSchoolPenaltySp > 0 && (
                <input
                  type="text"
                  value={mods.similarSchoolPenaltySphere}
                  onChange={(e) => patch({ similarSchoolPenaltySphere: e.target.value })}
                  placeholder="School / Element this power falls outside of (e.g. Non-Fire, Outside Healing)…"
                  className="w-full px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
                />
              )}
            </div>
          </div>

          {/* Causes (+5 SP each) & Prevents (+1 SP each) Special Effects */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <div className="p-2 border border-[var(--border-line)] bg-[var(--bg-well)] space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Causes Special Effect (+5 SP each)</span>
                <span className="font-mono-num text-[var(--accent)] font-bold">
                  +{mods.causesSpecialEffects.length * 5} SP
                </span>
              </div>
              <div className="flex gap-1">
                <input
                  type="text"
                  value={newCause}
                  onChange={(e) => setNewCause(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newCause.trim()) {
                      e.preventDefault();
                      patch({ causesSpecialEffects: [...mods.causesSpecialEffects, newCause.trim()] });
                      setNewCause('');
                    }
                  }}
                  placeholder="e.g. Armor-Piercing Blast, Detect targeting…"
                  className="flex-1 min-w-0 px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newCause.trim()) return;
                    patch({ causesSpecialEffects: [...mods.causesSpecialEffects, newCause.trim()] });
                    setNewCause('');
                  }}
                  className="px-2 py-0.5 border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold cursor-pointer"
                >
                  + Add
                </button>
              </div>
              {mods.causesSpecialEffects.length > 0 && (
                <div className="space-y-1">
                  {mods.causesSpecialEffects.map((eff, i) => (
                    <div
                      key={`${eff}_${i}`}
                      className="flex items-center justify-between gap-1 px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)]"
                    >
                      <span className="truncate">{eff}</span>
                      <button
                        type="button"
                        onClick={() =>
                          patch({ causesSpecialEffects: mods.causesSpecialEffects.filter((_, idx) => idx !== i) })
                        }
                        className="text-[var(--danger)] cursor-pointer font-bold px-1"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-2 border border-[var(--border-line)] bg-[var(--bg-well)] space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Prevents Special Effect (+1 SP each)</span>
                <span className="font-mono-num text-[var(--accent)] font-bold">
                  +{mods.preventsSpecialEffects.length} SP
                </span>
              </div>
              <div className="flex gap-1">
                <input
                  type="text"
                  value={newPrevent}
                  onChange={(e) => setNewPrevent(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newPrevent.trim()) {
                      e.preventDefault();
                      patch({ preventsSpecialEffects: [...mods.preventsSpecialEffects, newPrevent.trim()] });
                      setNewPrevent('');
                    }
                  }}
                  placeholder="e.g. No knockback, no collateral fire…"
                  className="flex-1 min-w-0 px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newPrevent.trim()) return;
                    patch({ preventsSpecialEffects: [...mods.preventsSpecialEffects, newPrevent.trim()] });
                    setNewPrevent('');
                  }}
                  className="px-2 py-0.5 border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold cursor-pointer"
                >
                  + Add
                </button>
              </div>
              {mods.preventsSpecialEffects.length > 0 && (
                <div className="space-y-1">
                  {mods.preventsSpecialEffects.map((eff, i) => (
                    <div
                      key={`${eff}_${i}`}
                      className="flex items-center justify-between gap-1 px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)]"
                    >
                      <span className="truncate">{eff}</span>
                      <button
                        type="button"
                        onClick={() =>
                          patch({ preventsSpecialEffects: mods.preventsSpecialEffects.filter((_, idx) => idx !== i) })
                        }
                        className="text-[var(--danger)] cursor-pointer font-bold px-1"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Focus / Object Modifiers (pp. 96, 99–101) */}
      {subTab === 'focus' && (
        <div className="space-y-2 text-[11px]">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label className="p-2 border border-[var(--border-line)] bg-[var(--bg-well)] flex items-start justify-between gap-1.5 cursor-pointer">
              <span className="flex items-start gap-1.5">
                <input
                  type="checkbox"
                  checked={mods.inObject}
                  onChange={(e) => patch({ inObject: e.target.checked })}
                  className="mt-0.5"
                />
                <span>
                  <strong className="block">Power is in an Object</strong>
                  <span className="text-[10px] text-[var(--ink-muted)]">
                    SP lost if stolen/destroyed; computes Enchanting Diff, Item AV &amp; Cr
                  </span>
                </span>
              </span>
              <span className="font-mono-num text-[var(--ink-muted)] shrink-0">+0 SP</span>
            </label>
            <label className="p-2 border border-[var(--border-line)] bg-[var(--bg-well)] flex items-start justify-between gap-1.5 cursor-pointer">
              <span className="flex items-start gap-1.5">
                <input
                  type="checkbox"
                  checked={mods.bulkyOver5kg}
                  onChange={(e) => patch({ bulkyOver5kg: e.target.checked })}
                  className="mt-0.5"
                />
                <span>
                  <strong className="block">Bulky / Not Concealable</strong>
                  <span className="text-[10px] text-[var(--ink-muted)]">&gt;5 kg obvious device/focus</span>
                </span>
              </span>
              <span className="font-mono-num text-[var(--ok)] font-bold shrink-0">−2 SP</span>
            </label>
            <label className="p-2 border border-[var(--border-line)] bg-[var(--bg-well)] flex items-start justify-between gap-1.5 cursor-pointer">
              <span className="flex items-start gap-1.5">
                <input
                  type="checkbox"
                  checked={mods.immovableOver100kg}
                  onChange={(e) => patch({ immovableOver100kg: e.target.checked })}
                  className="mt-0.5"
                />
                <span>
                  <strong className="block">Not Movable</strong>
                  <span className="text-[10px] text-[var(--ink-muted)]">&gt;100 kg fixed shrine/rig</span>
                </span>
              </span>
              <span className="font-mono-num text-[var(--ok)] font-bold shrink-0">−5 SP</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label className="p-2 border border-[var(--border-line)] bg-[var(--bg-well)] flex items-center justify-between gap-2">
              <span className="font-semibold">Limited Uses</span>
              <select
                value={mods.limitedUses}
                onChange={(e) => patch({ limitedUses: e.target.value as LimitedUsesOption })}
                className="px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
              >
                {LIMITED_USES_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="p-2 border border-[var(--border-line)] bg-[var(--bg-well)] flex items-center justify-between gap-2 cursor-pointer">
              <span className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  disabled={mods.limitedUses === 'unlimited'}
                  checked={mods.rechargeable}
                  onChange={(e) => patch({ rechargeable: e.target.checked })}
                />
                <span className="font-semibold">Rechargeable (1 hr per SP per charge)</span>
              </span>
            </label>
          </div>
        </div>
      )}

      {/* TAB 4: Custom Enhancements (+SP) & Custom Limitations (−SP) */}
      {subTab === 'custom' && (
        <div className="space-y-3 text-[11px]">
          {/* Custom Enhancements (+SP) */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-bold text-[var(--accent)] block">Custom Enhancements (+SP)</span>
                <span className="text-[10px] text-[var(--ink-muted)]">
                  Add custom GM-approved enhancements with any custom effect/value and +SP cost.
                </span>
              </div>
              <button
                type="button"
                onClick={addCustomEnhancement}
                className="px-2 py-1 text-[11px] font-semibold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3 h-3" /> Add Enhancement
              </button>
            </div>
            {(mods.customEnhancements || []).length === 0 ? (
              <div className="p-2 border border-dashed border-[var(--border-line)] text-[var(--ink-muted)] italic text-center">
                No custom enhancements added yet.
              </div>
            ) : (
              <div className="space-y-1.5">
                {(mods.customEnhancements || []).map((cenh, idx) => (
                  <div
                    key={cenh.id}
                    className="grid grid-cols-2 sm:grid-cols-12 gap-1.5 items-center p-1.5 bg-[var(--bg-well)] border border-[var(--border-line)]"
                  >
                    <input
                      type="text"
                      value={cenh.label}
                      onChange={(e) =>
                        patch({
                          customEnhancements: (mods.customEnhancements || []).map((c) =>
                            c.id === cenh.id ? { ...c, label: e.target.value } : c
                          ),
                        })
                      }
                      placeholder={`Enhancement #${idx + 1} (e.g. Armor Piercing)…`}
                      className="col-span-2 sm:col-span-5 px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
                    />
                    <input
                      type="text"
                      value={cenh.valueText || ''}
                      onChange={(e) =>
                        patch({
                          customEnhancements: (mods.customEnhancements || []).map((c) =>
                            c.id === cenh.id ? { ...c, valueText: e.target.value } : c
                          ),
                        })
                      }
                      placeholder="Custom value (e.g. ½ AV, +2 DV)…"
                      className="col-span-2 sm:col-span-3 px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
                    />
                    <div className="col-span-1 sm:col-span-3 flex items-center gap-1">
                      <span className="text-[10px] text-[var(--accent)] font-mono-num font-bold shrink-0">+SP</span>
                      <CompactNumInput
                        ariaLabel={`Custom enhancement ${idx + 1} SP cost`}
                        value={cenh.spAddition}
                        min={-30}
                        max={100}
                        onChange={(v) =>
                          patch({
                            customEnhancements: (mods.customEnhancements || []).map((c) =>
                              c.id === cenh.id ? { ...c, spAddition: v } : c
                            ),
                          })
                        }
                        className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-[11px]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        patch({
                          customEnhancements: (mods.customEnhancements || []).filter((c) => c.id !== cenh.id),
                        })
                      }
                      className="col-span-1 flex justify-end sm:justify-center text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer p-1"
                      title="Remove custom enhancement"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Custom Limitations (−SP) */}
          <div className="space-y-1.5 pt-2 border-t border-[var(--border-line)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-bold text-[var(--ok)] block">Custom Limitations (−SP)</span>
                <span className="text-[10px] text-[var(--ink-muted)]">
                  Add custom GM-approved limitations with optional value/condition and −SP discount.
                </span>
              </div>
              <button
                type="button"
                onClick={addCustomLimitation}
                className="px-2 py-1 text-[11px] font-semibold border border-[var(--ok)] bg-[var(--bg-well)] text-[var(--ok)] hover:bg-[var(--ok)] hover:text-white inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3 h-3" /> Add Limitation
              </button>
            </div>
            {(mods.customLimitations || []).length === 0 ? (
              <div className="p-2 border border-dashed border-[var(--border-line)] text-[var(--ink-muted)] italic text-center">
                No custom limitations added yet.
              </div>
            ) : (
              <div className="space-y-1.5">
                {(mods.customLimitations || []).map((clim, idx) => (
                  <div
                    key={clim.id}
                    className="grid grid-cols-2 sm:grid-cols-12 gap-1.5 items-center p-1.5 bg-[var(--bg-well)] border border-[var(--border-line)]"
                  >
                    <input
                      type="text"
                      value={clim.label}
                      onChange={(e) =>
                        patch({
                          customLimitations: (mods.customLimitations || []).map((c) =>
                            c.id === clim.id ? { ...c, label: e.target.value } : c
                          ),
                        })
                      }
                      placeholder={`Limitation #${idx + 1} (e.g. Only at Night)…`}
                      className="col-span-2 sm:col-span-5 px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
                    />
                    <input
                      type="text"
                      value={clim.valueText || ''}
                      onChange={(e) =>
                        patch({
                          customLimitations: (mods.customLimitations || []).map((c) =>
                            c.id === clim.id ? { ...c, valueText: e.target.value } : c
                          ),
                        })
                      }
                      placeholder="Custom value / condition…"
                      className="col-span-2 sm:col-span-3 px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
                    />
                    <div className="col-span-1 sm:col-span-3 flex items-center gap-1">
                      <span className="text-[10px] text-[var(--ok)] font-mono-num font-bold shrink-0">−SP</span>
                      <CompactNumInput
                        ariaLabel={`Custom limitation ${idx + 1} SP discount`}
                        value={clim.spReduction}
                        min={-30}
                        max={100}
                        onChange={(v) =>
                          patch({
                            customLimitations: (mods.customLimitations || []).map((c) =>
                              c.id === clim.id ? { ...c, spReduction: v } : c
                            ),
                          })
                        }
                        className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-[11px]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        patch({
                          customLimitations: (mods.customLimitations || []).filter((c) => c.id !== clim.id),
                        })
                      }
                      className="col-span-1 flex justify-end sm:justify-center text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer p-1"
                      title="Remove custom limitation"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const PowerBuilderPanel: React.FC<PowerBuilderPanelProps> = ({
  characterPow,
  characterAttrs,
  sheetSkillOptions,
  editingEntry,
  loadedLibraryInput,
  blankResetSeq = 0,
  draftStorageKey,
  onSaveToCharacter,
  saveToCharacterLabel,
  onSaveToLibrary,
  editingLibraryBuildName,
  loadedBuildStorage = null,
  isCloudSignedIn = false,
  localVariantBanner,
  onCancel,
  onNotify,
  isModal = false,
}) => {
  const resolveCharAttr = (src: PowerAttrSource): number | null => {
    const norm = normalizePowerAttrSource(src);
    if (norm === 'item_pow') return null;
    if (characterAttrs && typeof characterAttrs[norm] === 'number' && Number.isFinite(characterAttrs[norm])) {
      return Math.max(1, Math.round(characterAttrs[norm]));
    }
    if (norm === 'POW' && typeof characterPow === 'number' && Number.isFinite(characterPow)) {
      return Math.max(1, Math.round(characterPow));
    }
    return null;
  };

  const makeBlankInput = (): PowerBuilderInput => {
    const defaultPow = resolveCharAttr('POW') ?? DEFAULT_POWER_INPUT.powLevel;
    return normalizePowerInput({
      ...DEFAULT_POWER_INPUT,
      attrSource: 'POW',
      powLevel: Math.max(1, defaultPow),
    });
  };

  const [input, setInput] = useState<PowerBuilderInput>(() => {
    if (editingEntry) {
      const parsed = charEntryToPowerInput(editingEntry);
      if (parsed) return parsed;
      return normalizePowerInput({
        ...DEFAULT_POWER_INPUT,
        name: editingEntry.name,
        attrSource: normalizePowerAttrSource(editingEntry.attrSource),
        powLevel: Math.max(1, editingEntry.powerLevel || resolveCharAttr(editingEntry.attrSource || 'POW') || 5),
        baseDifficulty: editingEntry.difficulty || 4,
        notes: editingEntry.notes || '',
        statModifiers: editingEntry.statModifiers,
        highlightColor: editingEntry.highlightColor,
      });
    }
    if (loadedLibraryInput) {
      const norm = normalizePowerInput(loadedLibraryInput.input);
      const synced = resolveCharAttr(norm.attrSource);
      return synced !== null ? { ...norm, powLevel: synced } : norm;
    }
    if (draftStorageKey) {
      try {
        const raw = sessionStorage.getItem(draftStorageKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            const norm = normalizePowerInput(parsed as Partial<PowerBuilderInput>);
            const synced = resolveCharAttr(norm.attrSource);
            return synced !== null ? { ...norm, powLevel: synced } : norm;
          }
        }
      } catch {
        // ignore corrupted cache
      }
    }
    return makeBlankInput();
  });

  // Paranormal Expansion: Covens, Cults & Sacrifice (Exp. pp. 22–24)
  const [ritualOpen, setRitualOpen] = useState(false);
  const [covenMembers, setCovenMembers] = useState(1);
  const [covenAvgPow, setCovenAvgPow] = useState(5);
  const [cultBelievers, setCultBelievers] = useState(0);
  const [cultUnbelievers, setCultUnbelievers] = useState(0);
  const [sacrificeVictimPow, setSacrificeVictimPow] = useState(0);

  const [expandedMultIds, setExpandedMultIds] = useState<Record<string, boolean>>({});
  const [copyModalOpen, setCopyModalOpen] = useState(false);

  // Persist Powers Forge draft across tab switches
  useEffect(() => {
    if (!draftStorageKey || editingEntry) return;
    try {
      sessionStorage.setItem(draftStorageKey, JSON.stringify(input));
    } catch {
      // ignore storage quota errors
    }
  }, [draftStorageKey, editingEntry, input]);

  // Explicit clean reset when parent clicks "+ New Blank Power"
  useEffect(() => {
    if (blankResetSeq <= 0) return;
    setInput(makeBlankInput());
    setExpandedMultIds({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blankResetSeq]);

  useEffect(() => {
    if (!editingEntry) return;
    const parsed = charEntryToPowerInput(editingEntry);
    if (parsed) {
      setInput(parsed);
    } else {
      setInput(
        normalizePowerInput({
          ...DEFAULT_POWER_INPUT,
          name: editingEntry.name,
          attrSource: normalizePowerAttrSource(editingEntry.attrSource),
          powLevel: Math.max(1, editingEntry.powerLevel || resolveCharAttr(editingEntry.attrSource || 'POW') || 5),
          baseDifficulty: editingEntry.difficulty || 4,
          notes: editingEntry.notes || '',
          statModifiers: editingEntry.statModifiers,
          highlightColor: editingEntry.highlightColor,
        })
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingEntry]);

  useEffect(() => {
    if (!loadedLibraryInput) return;
    const norm = normalizePowerInput(loadedLibraryInput.input);
    const synced = resolveCharAttr(norm.attrSource);
    setInput(synced !== null ? { ...norm, powLevel: synced } : norm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadedLibraryInput]);

  // Follow the selected character's chosen attribute (STR/AGL/AWR/WIL/HLT/POW), never overwriting standalone item_pow
  useEffect(() => {
    if (editingEntry) return;
    setInput((prev) => {
      const norm = normalizePowerAttrSource(prev.attrSource);
      if (norm === 'item_pow') return prev;
      const synced = resolveCharAttr(norm);
      if (synced === null || synced === prev.powLevel) return prev;
      return { ...prev, powLevel: synced };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    characterPow,
    characterAttrs?.STR,
    characterAttrs?.AGL,
    characterAttrs?.AWR,
    characterAttrs?.WIL,
    characterAttrs?.HLT,
    characterAttrs?.POW,
    editingEntry,
  ]);

  const result = useMemo(() => calcCorpsPower(input), [input]);

  const setField = <K extends keyof PowerBuilderInput>(key: K, val: PowerBuilderInput[K]) => {
    setInput((prev) => ({ ...prev, [key]: val }));
  };

  const handleAttrSourceChange = (nextSrc: PowerAttrSource) => {
    const norm = normalizePowerAttrSource(nextSrc);
    const synced = resolveCharAttr(norm);
    setInput((prev) => ({
      ...prev,
      attrSource: norm,
      ...(norm !== 'item_pow' && synced !== null ? { powLevel: synced } : {}),
    }));
  };

  const activeLinkedCharVal = resolveCharAttr(input.attrSource);

  const addMultiple = (type: PowerMultipleType) => {
    const countOfType = input.multiples.filter((m) => m.type === type).length + 1;
    const created = createDefaultMultiple(type, input.categories, input.modifiers, countOfType);
    setInput((prev) => ({ ...prev, multiples: [...prev.multiples, created] }));
    setExpandedMultIds((prev) => ({ ...prev, [created.id]: true }));
  };

  const updateMultiple = (id: string, patch: Partial<PowerMultipleEntry>) => {
    setInput((prev) => ({
      ...prev,
      multiples: prev.multiples.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    }));
  };

  const removeMultiple = (id: string) => {
    setInput((prev) => ({
      ...prev,
      multiples: prev.multiples.filter((m) => m.id !== id),
    }));
  };

  const handleApplyToCharacter = () => {
    if (!onSaveToCharacter) return;
    const entry = powerToCharEntry(input, result, editingEntry?.id, {
      sourceBuildId: editingEntry?.sourceBuildId || loadedLibraryInput?.buildId,
      sourceBuildName: editingEntry?.sourceBuildName || loadedLibraryInput?.buildName,
    });
    onSaveToCharacter(entry, Boolean(editingEntry));
  };

  const powerCopyOptions = useMemo<ForgeCopyOption[]>(() => {
    const buildFullLines = () => {
      const statModsLine = (input.statModifiers || [])
        .filter((m) => m && m.target && (Number(m.delta) || 0) !== 0)
        .map((m) => formatTraitModChip(m))
        .join(', ');
      const castSkillOpt = input.modifiers.castingSkillKey
        ? sheetSkillOptions?.find((s) => s.key === input.modifiers.castingSkillKey)
        : undefined;
      const combatSkillOpt = input.modifiers.combatSkillKey
        ? sheetSkillOptions?.find((s) => s.key === input.modifiers.combatSkillKey)
        : undefined;
      return [
        `CORPS 2E POWER: ${input.name.trim() || result.typeDef.shortLabel} (${result.typeDef.label}, ${result.typeDef.refPage}) [${result.visibleLabel}]`,
        `Attribute: ${result.attrLabel} ${result.basePow} → Eff. ${result.effectivePow}${
          result.maxEffectivePow !== result.effectivePow ? ` (Max ${result.maxEffectivePow})` : ''
        } · Cost: ${
          result.finalApCost > 0 ? `${result.finalApCost} AP / ` : ''
        }${result.finalSpCost} SP (Base ${result.baseFinalSp} + Multiples ${result.multiplesTotalSp}, Campaign ×${result.campaignCostMultiplier})`,
        `Categories: ${result.categoryBreakdown}`,
        ...(castSkillOpt ? [`Skill Roll: ${castSkillOpt.label} (Lv ${castSkillOpt.level})`] : []),
        ...(combatSkillOpt
          ? [`Combat Roll: ${combatSkillOpt.label} (Lv ${combatSkillOpt.level})`]
          : input.modifiers.combatSkillName?.trim()
            ? [`Combat Roll: ${input.modifiers.combatSkillName.trim()}`]
            : []),
        ...(statModsLine ? [`Attached Stat Modifiers: ${statModsLine}`] : []),
        ...(result.religiousMagicDiff !== null ? [`Religious Magic Difficulty (Exp p.23): Diff ${result.religiousMagicDiff}`] : []),
        ...(result.objectEnchantment.enabled
          ? [
              `Focus Object: Enchant Diff ${result.objectEnchantment.enchantDiff ?? '—'} · Item AV +${result.objectEnchantment.itemAvBonus} · ${result.objectEnchantment.creationHours} hrs / ${result.objectEnchantment.creationCostCr.toLocaleString()} Cr`,
            ]
          : []),
        `Drain / Profile: ${result.activationLabel} · ${result.drainRuleText}`,
        `Conditional States:`,
        ...result.conditionalStates.map((s) => `  • ${s.label}: ${s.effectSummary} [${s.rollHint || s.rangeLabel}]`),
        `Base Modifiers: ${result.limitationsSummary}`,
        input.notes.trim() ? `Notes: ${input.notes.trim()}` : '',
      ].filter(Boolean);
    };

    return [
      {
        id: 'corps_full',
        label: 'CORPS Power Statblock',
        desc: 'Complete CORPS 2nd Ed power breakdown with costs, categories, modifiers, drain, and conditional states.',
        getText: () => buildFullLines().join('\n'),
      },
      {
        id: 'discord_code',
        label: 'Discord Code Block',
        desc: 'Formatted in a monospace Discord code block for clean pasting in campaign channels.',
        getText: () => `\`\`\`text\n${buildFullLines().join('\n')}\n\`\`\``,
      },
      {
        id: 'compact',
        label: 'Base / Compact Summary',
        desc: 'Short summary with core attribute, SP/AP cost, drain, and primary effect.',
        getText: () => {
          const primary = result.conditionalStates[0];
          return [
            `**${input.name.trim() || result.typeDef.shortLabel}** (${result.typeDef.label}) — ${result.attrLabel} ${result.basePow} → Eff ${result.effectivePow} · ${result.finalApCost > 0 ? `${result.finalApCost} AP / ` : ''}${result.finalSpCost} SP`,
            `Profile: ${result.activationLabel} · ${result.drainRuleText}`,
            primary ? `Primary Effect: ${primary.effectSummary} [${primary.rollHint || primary.rangeLabel}]` : '',
            result.limitationsSummary ? `Modifiers: ${result.limitationsSummary}` : '',
          ]
            .filter(Boolean)
            .join('\n');
        },
      },
      {
        id: 'debug_json',
        label: 'Debug JSON',
        desc: 'Full JSON of power builder inputs and computed result.',
        getText: () => JSON.stringify({ input, result }, null, 2),
      },
    ];
  }, [input, result, sheetSkillOptions]);

  const basicPowers = CORPS_POWER_TYPES.filter((t) => t.sourceBook === 'Basic');
  const expPowers = CORPS_POWER_TYPES.filter((t) => t.sourceBook === 'Expansion');
  const customPowers = CORPS_POWER_TYPES.filter((t) => t.sourceBook === 'Custom');

  return (
    <div className="space-y-3 text-xs text-[var(--ink-main)]">
      {localVariantBanner && (
        <div className="px-3 py-2 border border-[var(--accent)] bg-[var(--accent-soft)] text-[11px] text-[var(--ink-main)] font-medium">
          {localVariantBanner}
        </div>
      )}

      {/* Header & Framework Presets Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border-line)]">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <div className="min-w-0">
            <h3 className="font-bold text-sm text-[var(--ink-main)] truncate">
              {editingEntry
                ? `Edit Local Power Variant — ${editingEntry.name}`
                : editingLibraryBuildName
                  ? `Powers Forge — Editing "${editingLibraryBuildName}"`
                  : 'CORPS 2nd Ed + Rules Expansion Paranormal Power Builder'}
            </h3>
            <p className="text-[11px] text-[var(--ink-muted)]">
              Basic pp. 95–114 &amp; Expansion pp. 23–25 · 6 Categories (12–30 SP) + Full Modifiers + Independent / Fractional Multiples (min 5 SP each).
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            aria-label="Apply CORPS Framework Preset"
            value=""
            onChange={(e) => {
              const preset = CORPS_FRAMEWORK_PRESETS.find((p) => p.id === e.target.value);
              if (preset) {
                setInput((prev) => preset.apply(prev));
                onNotify?.(`Applied "${preset.label}" framework preset (${preset.refPage}).`);
              }
            }}
            className="px-2 py-1 text-xs bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)] cursor-pointer"
          >
            <option value="">Framework Preset (pp. 102–103)…</option>
            {CORPS_FRAMEWORK_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} ({p.refPage})
              </option>
            ))}
          </select>
          <select
            aria-label="Load Official Supplement Sample Power"
            value=""
            onChange={(e) => {
              const sample = CORPS_SAMPLE_POWER_PRESETS.find((s) => s.id === e.target.value);
              if (sample) {
                setInput((prev) => sample.apply(prev));
                setExpandedMultIds({});
                onNotify?.(`Loaded "${sample.name}" (${sample.refPage}, book ${sample.bookSp} SP).`);
              }
            }}
            className="px-2 py-1 text-xs bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)] cursor-pointer max-w-[230px]"
          >
            <option value="">Sample Power ({CORPS_SAMPLE_POWER_PRESETS.length})…</option>
            {(['TimeLords', 'Dreamtime', 'Apocalypse'] as const).map((src) => (
              <optgroup key={src} label={src}>
                {CORPS_SAMPLE_POWER_PRESETS.filter((s) => s.source === src).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} — {s.bookSp} SP ({s.categoryLabel})
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              if (draftStorageKey) {
                try {
                  sessionStorage.removeItem(draftStorageKey);
                } catch {
                  // ignore
                }
              }
              setInput(makeBlankInput());
              setExpandedMultIds({});
            }}
            className="px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] inline-flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" /> Reset
          </button>
          <button
            type="button"
            onClick={() => setCopyModalOpen(true)}
            className="px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] inline-flex items-center gap-1 cursor-pointer"
          >
            <Copy className="w-3 h-3" />
            Copy / Export
          </button>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--danger)] text-[var(--ink-muted)] hover:text-[var(--danger)] inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3 h-3" /> {isModal ? 'Close' : 'Cancel'}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 min-w-0 max-w-full">
        {/* LEFT COLUMN: Configuration */}
        <div className="xl:col-span-8 min-w-0 max-w-full space-y-3">
          {/* 1. Core Power Selection & Campaign Multipliers */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <label className="sm:col-span-4">
                <span className="text-[10.5px] font-semibold uppercase text-[var(--ink-muted)] block">Power Name</span>
                <input
                  type="text"
                  value={input.name}
                  onChange={(e) => setField('name', e.target.value)}
                  placeholder="e.g. Pyro Blast, Psi Shield…"
                  className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs font-semibold"
                />
              </label>
              <label className="sm:col-span-4">
                <span className="text-[10.5px] font-semibold uppercase text-[var(--ink-muted)] block">
                  Core Power (Basic 17 / Exp 2 / Custom)
                </span>
                <select
                  value={input.powerType}
                  onChange={(e) => setField('powerType', e.target.value as CorpsPowerType)}
                  className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs"
                >
                  <optgroup label="CORPS Basic Powers (pp. 104–110)">
                    {basicPowers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label} ({t.refPage})
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Rules Expansion Powers (pp. 24–25)">
                    {expPowers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label} ({t.refPage})
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Custom">
                    {customPowers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </label>
              <label className="sm:col-span-2">
                <span className="text-[10.5px] font-semibold uppercase text-[var(--ink-muted)] block">Attr Source</span>
                <select
                  value={normalizePowerAttrSource(input.attrSource)}
                  onChange={(e) => handleAttrSourceChange(e.target.value as PowerAttrSource)}
                  className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs"
                >
                  <option value="POW">POW (Std){characterAttrs ? ` · ${characterAttrs.POW}` : ''}</option>
                  <option value="HLT">HLT (Natural p.114){characterAttrs ? ` · ${characterAttrs.HLT}` : ''}</option>
                  <option value="STR">STR{characterAttrs ? ` · ${characterAttrs.STR}` : ''}</option>
                  <option value="AGL">AGL{characterAttrs ? ` · ${characterAttrs.AGL}` : ''}</option>
                  <option value="AWR">AWR{characterAttrs ? ` · ${characterAttrs.AWR}` : ''}</option>
                  <option value="WIL">WIL{characterAttrs ? ` · ${characterAttrs.WIL}` : ''}</option>
                  <option value="item_pow">Item/Cyber POW (Standalone)</option>
                </select>
              </label>
              <label className="sm:col-span-2">
                <span className="text-[10.5px] font-semibold uppercase text-[var(--ink-muted)] flex items-center justify-between gap-1">
                  <span className="truncate">
                    {formatPowerAttrLabel(input.attrSource)}
                    {normalizePowerAttrSource(input.attrSource) === 'item_pow'
                      ? ' (Item)'
                      : activeLinkedCharVal !== null
                        ? ` (Char ${activeLinkedCharVal})`
                        : ''}
                  </span>
                  {activeLinkedCharVal !== null && input.powLevel !== activeLinkedCharVal && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        setField('powLevel', activeLinkedCharVal);
                      }}
                      className="text-[9px] px-1 border border-[var(--accent)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] cursor-pointer shrink-0"
                      title={`Sync to character's ${formatPowerAttrLabel(input.attrSource)} (${activeLinkedCharVal})`}
                    >
                      Sync
                    </button>
                  )}
                </span>
                <CompactNumInput
                  ariaLabel="Base power attribute rating"
                  value={input.powLevel}
                  min={1}
                  onChange={(v) => setField('powLevel', v)}
                  className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-xs"
                />
              </label>
            </div>

            {input.powerType === 'custom' && (
              <input
                type="text"
                value={input.customPowerLabel || ''}
                onChange={(e) => setField('customPowerLabel', e.target.value)}
                placeholder="Describe Custom Power core effect (e.g. Phase Walk, Gravity Well)…"
                className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs"
              />
            )}

            <div className="p-2 bg-[var(--bg-well)] border border-[var(--border-line)] text-[11px] text-[var(--ink-muted)] flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong className="text-[var(--ink-main)]">{result.typeDef.label} ({result.typeDef.refPage}):</strong>{' '}
                {result.typeDef.summary}
              </span>
              <span className="font-mono-num text-[var(--accent)] font-semibold">{result.typeDef.effectFormulaHint}</span>
            </div>

            {(input.powerType === 'add' || input.powerType === 'subtract') && (
              <div className="border border-[var(--accent)] bg-[var(--accent-soft)]/25 p-2.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[var(--ink-main)]">
                    {input.powerType === 'add'
                      ? 'Add Power Target — Full Attribute or Specific Aspect'
                      : 'Subtract Power Target — Full Attribute or Specific Aspect'}
                  </span>
                  <span className="text-[10px] font-mono-num text-[var(--ink-muted)]">
                    Attached Targets: {(input.statModifiers || []).length}
                  </span>
                </div>
                {(input.statModifiers || []).length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {(input.statModifiers || []).map((mod) => (
                      <span
                        key={mod.id}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] font-mono-num font-bold border border-[var(--accent)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                      >
                        <span>{formatTraitModChip(mod)}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setField(
                              'statModifiers',
                              (input.statModifiers || []).filter((m) => m.id !== mod.id)
                            )
                          }
                          title="Remove attached target"
                          className="text-[var(--danger)] hover:opacity-80 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <AttributeAspectPicker
                  system="corps"
                  compact
                  defaultDelta={
                    input.powerType === 'subtract'
                      ? -Math.max(1, Math.round(result.effectivePow))
                      : Math.max(1, Math.round(result.effectivePow))
                  }
                  title={
                    input.powerType === 'add'
                      ? 'Pick Attribute or Aspect to Boost'
                      : 'Pick Attribute or Aspect to Reduce'
                  }
                  onAdd={(payload) => {
                    const nextMod: TraitStatModifier = {
                      id: `pmod_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
                      target: payload.target as TraitModTarget,
                      delta: payload.delta,
                      customLabel: payload.customLabel,
                      allowForSkills: payload.allowForSkills,
                    };
                    setField('statModifiers', [...(input.statModifiers || []), nextMod]);
                  }}
                />
              </div>
            )}

            {/* Campaign Cost Multiplier, Min 5 SP Order, Damage Mode & Religious Magic */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1 border-t border-[var(--border-line)] items-end">
              <div className="sm:col-span-4 space-y-1">
                <span className="text-[10px] font-semibold uppercase text-[var(--ink-muted)] block">
                  Campaign Cost Multiplier (p. 95)
                </span>
                <div className="flex items-center gap-1">
                  {[1.0, 0.5, 0.25, 0.1].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setField('campaignCostMultiplier', m)}
                      className={`px-1.5 py-1 text-[10.5px] font-mono-num border cursor-pointer ${
                        Math.abs(input.campaignCostMultiplier - m) < 0.001
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-bold'
                          : 'border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)]'
                      }`}
                    >
                      ×{m}
                    </button>
                  ))}
                  <CompactNumInput
                    ariaLabel="Custom campaign cost multiplier"
                    allowFloat
                    min={0.05}
                    max={10}
                    fallback={1}
                    value={input.campaignCostMultiplier}
                    onChange={(v) => setField('campaignCostMultiplier', v > 0 ? v : 1)}
                    className="w-14 px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-[11px] text-center"
                  />
                </div>
              </div>

              <label className="sm:col-span-3">
                <span className="text-[10px] font-semibold uppercase text-[var(--ink-muted)] block mb-0.5">
                  Min 5 SP Rule (p. 99)
                </span>
                <select
                  value={input.minCostOrder}
                  onChange={(e) => setField('minCostOrder', e.target.value as 'before_multiplier' | 'after_multiplier')}
                  className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
                >
                  <option value="before_multiplier">Floor 5 SP BEFORE ×Mult</option>
                  <option value="after_multiplier">Floor 5 SP AFTER ×Mult</option>
                </select>
              </label>

              {(input.powerType === 'blast' || input.powerType === 'thermokinesis') ? (
                <label className="sm:col-span-2">
                  <span className="text-[10px] font-semibold uppercase text-[var(--ink-muted)] block mb-0.5">
                    Damage Type
                  </span>
                  <select
                    value={input.damageMode}
                    onChange={(e) => setField('damageMode', e.target.value as 'lethal' | 'nonlethal')}
                    className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
                  >
                    <option value="lethal">Lethal</option>
                    <option value="nonlethal">Non-Lethal</option>
                  </select>
                </label>
              ) : (
                <label className="sm:col-span-2">
                  <span className="text-[10px] font-semibold uppercase text-[var(--ink-muted)] block mb-0.5">
                    Base Roll Diff
                  </span>
                  <CompactNumInput
                    ariaLabel="Base roll difficulty"
                    value={input.baseDifficulty}
                    min={1}
                    max={25}
                    onChange={(v) => setField('baseDifficulty', v)}
                    className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-[11px]"
                  />
                </label>
              )}

              <div className="sm:col-span-3 space-y-1">
                <label className="inline-flex items-center gap-1.5 text-[10.5px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={input.showReligiousDifficulty}
                    onChange={(e) => setField('showReligiousDifficulty', e.target.checked)}
                  />
                  <span>Religious Magic Diff (Exp p.23)</span>
                </label>
                <label className="inline-flex items-center gap-1.5 text-[10.5px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={input.allowFractionalBelow5Sp}
                    onChange={(e) => setField('allowFractionalBelow5Sp', e.target.checked)}
                  />
                  <span>GM: Allow Frac. Mult &lt; 5 SP</span>
                </label>
              </div>
            </div>
          </div>

          {/* 2. Mandatory 6-Category Framework (Base Power) */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] pb-1">
              <span className="font-bold text-xs uppercase tracking-wide">
                2. Mandatory 6-Category Framework — Base Power (Basic pp. 95–96)
              </span>
              <span className="font-mono-num text-xs font-bold text-[var(--accent)]">
                Categories: {result.baseEval.baseCategorySp} SP {input.modifiers.omniPower ? '(Omni Locked 30)' : '(12–30)'}
              </span>
            </div>
            <SixCategoryEditor
              categories={input.categories}
              lockedByOmni={input.modifiers.omniPower}
              combatRollOverride={
                input.modifiers.combatRollEnabled
                  ? { type: input.modifiers.combatRollType, extraRm: input.modifiers.combatRollExtraRm }
                  : null
              }
              onChange={(cats) => setField('categories', cats)}
            />
          </div>

          {/* 3. Base Power Modifiers & Limitations (Basic pp. 96–101) */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] pb-1">
              <span className="font-bold text-xs uppercase tracking-wide">
                3. Base Power Modifiers &amp; Limitations (Basic pp. 96–101)
              </span>
              <span className="font-mono-num text-[11px] font-bold">
                <span className="text-[var(--accent)]">+{result.baseEval.positiveModSp}</span>
                {' / '}
                <span className="text-[var(--ok)]">−{result.baseEval.negativeModSp}</span>
                {' SP → Raw '}
                <span className="text-[var(--ink-main)]">{result.baseRawSp} SP</span>
              </span>
            </div>
            <ModifierBlockEditor
              mods={input.modifiers}
              isBase
              usableOnOthers={result.baseEval.effectiveCategories.others}
              sheetSkillOptions={sheetSkillOptions}
              onChange={(mods) => setField('modifiers', mods)}
            />
          </div>

          {/* 4. Multiples Builder — Independent / Conditional & Fractional Support (Basic pp. 106–108) */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] pb-1.5">
              <div className="flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-[var(--accent)]" />
                <div>
                  <span className="font-bold text-xs uppercase tracking-wide block">
                    4. Multiples Builder (CORPS pp. 106–108 · Each Multiple Adds +1× Base Cost)
                  </span>
                  <span className="text-[10.5px] text-[var(--ink-muted)]">
                    1× multiple = 2× Base Cost · 2× multiples = 3× Base Cost · 3× multiples = 4× Base Cost (override Categories/Modifiers per multiple for conditional boosts!)
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1 text-[10px] text-[var(--ink-muted)]">
                  <span>Time Frac:</span>
                  <select
                    value={input.timeFractionalFormula}
                    onChange={(e) => setField('timeFractionalFormula', e.target.value as 'linear' | 'log4')}
                    className="px-1 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[10px] text-[var(--ink-main)]"
                  >
                    <option value="linear">Linear (f−1)/3</option>
                    <option value="log4">Log₄(f)</option>
                  </select>
                </label>
                <span className="font-mono-num text-xs font-bold text-[var(--accent)]">
                  +{result.multiplesTotalSp} SP
                </span>
              </div>
            </div>

            {/* Add Multiple Buttons */}
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['power', '+ Power Multiple (×2)', 'Doubles Effective POW per multiple (+1× Base Cost each)'],
                  ['area', '+ Area Multiple (×2)', 'Doubles radius/hexes, Surround→Fill, or Explosion (+1× Base Cost each)'],
                  ['time', '+ Time Multiple (×4)', '1=4s, 2=15s (perm if cum.), 3=1m, 4=5m, 5=20m, 6=1h… (+1× Base Cost each)'],
                  ['target', '+ Target Multiple (×2)', 'Doubles targets or Teleport mass/planar steps (+1× Base Cost each)'],
                ] as const
              ).map(([mType, label, tip]) => (
                <button
                  key={mType}
                  type="button"
                  title={tip}
                  onClick={() => addMultiple(mType)}
                  className="px-2.5 py-1 text-[11px] font-semibold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] cursor-pointer"
                >
                  {label}
                </button>
              ))}
            </div>

            {result.multiplesEval.length === 0 ? (
              <div className="p-3 border border-dashed border-[var(--border-line)] text-[11px] text-[var(--ink-muted)] text-center">
                No Multiples attached (1× Base Cost). Click any button above to add Multiples — each multiple adds +1× Base Cost (1× = 2× Base, 3× = 4× Base).
              </div>
            ) : (
              <div className="space-y-2">
                {result.multiplesEval.map((me, idx) => {
                  const m = me.entry;
                  const isOpen = expandedMultIds[m.id] ?? true;
                  const isTime = m.type === 'time';
                  const factorPresets = isTime ? [1.5, 2.0, 3.0, 4.0] : [1.25, 1.5, 1.75, 2.0];
                  return (
                    <div
                      key={m.id}
                      className={`border ${
                        me.disallowedByAptitudeOnly
                          ? 'border-[var(--danger)] bg-[var(--danger-soft)]/30'
                          : 'border-[var(--border-strong)] bg-[var(--bg-well)]'
                      }`}
                    >
                      {/* Multiple Header */}
                      <div className="px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 bg-[var(--bg-canvas)] border-b border-[var(--border-line)]">
                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedMultIds((prev) => ({ ...prev, [m.id]: !isOpen }))
                            }
                            className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
                          >
                            {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                          <span className="text-[10px] font-mono-num uppercase px-1.5 py-0.5 bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/40 font-bold shrink-0">
                            {m.type} #{idx + 1}
                          </span>
                          <input
                            type="text"
                            value={m.label}
                            onChange={(e) => updateMultiple(m.id, { label: e.target.value })}
                            className="px-1.5 py-0.5 text-xs font-semibold bg-[var(--bg-surface)] border border-[var(--border-line)] min-w-[120px] flex-1 max-w-[240px]"
                          />
                          <span
                            className="font-mono-num text-[11px] font-bold text-[var(--ink-main)] shrink-0"
                            title={`${me.multipleUnits} multiple(s) → ×${Number(me.totalEffectFactor.toFixed(2))} total effect`}
                          >
                            {Number(me.multipleUnits.toFixed(2))}× Mult (×{Number(me.totalEffectFactor.toFixed(2))})
                          </span>
                          {me.contextDiffs.length > 0 && (
                            <span className="text-[10px] px-1.5 py-0.5 bg-[var(--bg-well)] border border-[var(--accent)]/50 text-[var(--accent)] truncate max-w-[200px]">
                              {me.contextDiffs.join(' · ')}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono-num text-xs font-bold text-[var(--accent)]">
                            +{me.finalMultipleSp} SP
                            {me.count > 1 && !me.isFractional && (
                              <span className="text-[10px] text-[var(--ink-muted)] font-normal ml-1">
                                ({me.count} × {me.singleUnitFinalSp})
                              </span>
                            )}
                            {me.isFractional && (
                              <span className="text-[10px] text-[var(--ink-muted)] font-normal ml-1">
                                (unit {me.singleUnitFinalSp})
                              </span>
                            )}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeMultiple(m.id)}
                            title="Remove multiple"
                            className="p-1 text-[var(--danger)] hover:bg-[var(--danger-soft)] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {isOpen && (
                        <div className="p-2.5 space-y-2.5 text-[11px]">
                          {/* Row 1: Multiples Count (1x..10x), Per-Step Factor, Dependency Mode, Area Mode */}
                          <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
                            <div className="md:col-span-3 space-y-1">
                              <span className="text-[10px] font-semibold uppercase text-[var(--ink-muted)] block">
                                Multiples Qty (+1× Base ea.)
                              </span>
                              <div className="flex flex-wrap items-center gap-1">
                                {[1, 2, 3, 4].map((q) => (
                                  <button
                                    key={q}
                                    type="button"
                                    onClick={() => updateMultiple(m.id, { count: q })}
                                    className={`px-1.5 py-0.5 text-[10.5px] font-mono-num border cursor-pointer ${
                                      me.count === q
                                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-bold'
                                        : 'border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)]'
                                    }`}
                                  >
                                    {q}×
                                  </button>
                                ))}
                                <CompactNumInput
                                  ariaLabel="Custom multiples count"
                                  min={1}
                                  max={10}
                                  fallback={1}
                                  value={me.count}
                                  onChange={(v) =>
                                    updateMultiple(m.id, {
                                      count: Math.max(1, Math.min(10, Math.round(v || 1))),
                                    })
                                  }
                                  className="w-11 px-1 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-center"
                                />
                              </div>
                            </div>

                            <div className="md:col-span-4 space-y-1">
                              <span className="text-[10px] font-semibold uppercase text-[var(--ink-muted)] block">
                                Step Factor ({isTime ? '×4 Full' : '×2 Full'} · Frac OK)
                              </span>
                              <div className="flex flex-wrap items-center gap-1">
                                {factorPresets.map((fp) => (
                                  <button
                                    key={fp}
                                    type="button"
                                    onClick={() => updateMultiple(m.id, { factor: fp })}
                                    className={`px-1.5 py-0.5 text-[10.5px] font-mono-num border cursor-pointer ${
                                      Math.abs(m.factor - fp) < 0.001
                                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-bold'
                                        : 'border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)]'
                                    }`}
                                  >
                                    ×{fp}
                                  </button>
                                ))}
                                <CompactNumInput
                                  ariaLabel="Custom multiple factor"
                                  allowFloat
                                  min={1.05}
                                  max={isTime ? 4 : 2}
                                  fallback={isTime ? 4 : 2}
                                  value={m.factor}
                                  onChange={(v) =>
                                    updateMultiple(m.id, {
                                      factor: Math.max(1.05, Math.min(isTime ? 4 : 2, v || (isTime ? 4 : 2))),
                                    })
                                  }
                                  className="w-12 px-1 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-center"
                                />
                              </div>
                            </div>

                            <label className="md:col-span-2">
                              <span className="text-[10px] font-semibold uppercase text-[var(--ink-muted)] block mb-0.5">
                                Mode
                              </span>
                              <select
                                value={m.dependencyMode}
                                onChange={(e) =>
                                  updateMultiple(m.id, {
                                    dependencyMode: e.target.value as PowerMultipleDependencyMode,
                                  })
                                }
                                className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
                              >
                                <option value="stacked">Stacked</option>
                                <option value="independent">Independent</option>
                              </select>
                            </label>

                            {m.type === 'area' ? (
                              <label className="md:col-span-3">
                                <span className="text-[10px] font-semibold uppercase text-[var(--ink-muted)] block mb-0.5">
                                  Area Pattern
                                </span>
                                <select
                                  value={m.areaMode || 'radius'}
                                  onChange={(e) =>
                                    updateMultiple(m.id, { areaMode: e.target.value as PowerAreaMode })
                                  }
                                  className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
                                >
                                  <option value="radius">Double Radius / Hexes</option>
                                  <option value="surround_to_fill">Surround → Fill</option>
                                  <option value="explosion">Explosion (2× / 1× / 0.5×)</option>
                                  <option value="custom">Custom Area Shape</option>
                                </select>
                              </label>
                            ) : (
                              <label className="md:col-span-3">
                                <span className="text-[10px] font-semibold uppercase text-[var(--ink-muted)] block mb-0.5">
                                  Condition Label (optional)
                                </span>
                                <input
                                  type="text"
                                  value={m.conditionNote || ''}
                                  onChange={(e) => updateMultiple(m.id, { conditionNote: e.target.value })}
                                  placeholder="e.g. Point-Blank, Full Moon…"
                                  className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
                                />
                              </label>
                            )}
                          </div>

                          {m.type === 'area' && m.areaMode === 'custom' && (
                            <input
                              type="text"
                              value={m.areaCustomNote || ''}
                              onChange={(e) => updateMultiple(m.id, { areaCustomNote: e.target.value })}
                              placeholder="Custom area shape (e.g. 60° cone, wall, line)…"
                              className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
                            />
                          )}

                          {/* Inherit vs Override Toggles */}
                          <div className="flex flex-wrap items-center gap-4 pt-1.5 border-t border-[var(--border-line)]">
                            <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold">
                              <input
                                type="checkbox"
                                checked={m.inheritCategories}
                                onChange={(e) =>
                                  updateMultiple(m.id, {
                                    inheritCategories: e.target.checked,
                                    categories: { ...input.categories },
                                  })
                                }
                              />
                              <span>Inherit Base 6 Categories</span>
                            </label>
                            <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold">
                              <input
                                type="checkbox"
                                checked={m.inheritModifiers}
                                onChange={(e) =>
                                  updateMultiple(m.id, {
                                    inheritModifiers: e.target.checked,
                                    modifiers: cloneModifierBlock(input.modifiers),
                                  })
                                }
                              />
                              <span>Inherit Base Modifiers &amp; Limits</span>
                            </label>
                            <span className="ml-auto font-mono-num text-[10.5px] text-[var(--ink-muted)]">
                              Built: {me.fullStepBuiltSp} SP
                              {me.isFractional ? ` → Frac: ${me.fractionalRawSp} SP` : ''}
                              {me.minFloorApplied ? ' (Min 5 SP Floor)' : ''} →{' '}
                              <strong className="text-[var(--accent)]">{me.finalMultipleSp} SP</strong>
                            </span>
                          </div>

                          {!m.inheritCategories && (
                            <div className="pt-1">
                              <div className="text-[10px] font-bold uppercase text-[var(--accent)] mb-1">
                                Override 6 Categories for {m.label} (e.g. Non-Ranged Touch for close-range boost)
                              </div>
                              <SixCategoryEditor
                                categories={m.categories}
                                compareToBase={result.baseEval.effectiveCategories}
                                combatRollOverride={
                                  m.modifiers.combatRollEnabled
                                    ? { type: m.modifiers.combatRollType, extraRm: m.modifiers.combatRollExtraRm }
                                    : input.modifiers.combatRollEnabled
                                      ? { type: input.modifiers.combatRollType, extraRm: input.modifiers.combatRollExtraRm }
                                      : null
                                }
                                onChange={(cats) => updateMultiple(m.id, { categories: cats })}
                              />
                            </div>
                          )}

                          {!m.inheritModifiers && (
                            <div className="pt-1 border-t border-[var(--border-line)]">
                              <div className="text-[10px] font-bold uppercase text-[var(--accent)] mb-1">
                                Override Modifiers &amp; Limitations for {m.label}
                              </div>
                              <ModifierBlockEditor
                                mods={m.modifiers}
                                isBase={false}
                                usableOnOthers={me.effectiveCategories.others}
                                onChange={(mods) => updateMultiple(m.id, { modifiers: mods })}
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 5. Attached Characteristic / Stat Modifiers (Optional — works like Traits) */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] pb-1">
              <div>
                <span className="font-bold text-xs uppercase tracking-wide block">
                  5. Attached Characteristic / Stat Modifiers ({(input.statModifiers || []).length})
                </span>
                <span className="text-[10.5px] text-[var(--ink-muted)]">
                  Attach full Attribute boosts or specific Attribute Aspects (e.g. +2 AWR (Sight), -1 STR (Left Arm)). Specific Aspects never change base Attribute totals or Aptitudes.
                </span>
              </div>
            </div>
            <AttributeAspectPicker
              system="corps"
              defaultDelta={input.powerType === 'subtract' ? -1 : 1}
              title="Pick Attribute, Named Aspect, or Stat Modifier"
              onAdd={(payload) => {
                const nextMod: TraitStatModifier = {
                  id: `pmod_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
                  target: payload.target as TraitModTarget,
                  delta: payload.delta,
                  customLabel: payload.customLabel,
                  allowForSkills: payload.allowForSkills,
                };
                setField('statModifiers', [...(input.statModifiers || []), nextMod]);
              }}
            />
            {(input.statModifiers || []).length === 0 ? (
              <div className="text-[11px] text-[var(--ink-muted)] italic">
                No attached stat modifiers yet. Click any Attribute above to expand Full Attribute, named Aspects, or Custom Aspect.
              </div>
            ) : (
              <div className="space-y-1.5">
                {(input.statModifiers || []).map((mod) => {
                  const isAspect = Boolean(getParentAttrForTarget(mod.target));
                  return (
                    <div
                      key={mod.id}
                      className="p-2 border border-[var(--border-line)] bg-[var(--bg-well)] space-y-1.5"
                    >
                      <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5">
                        <span className="px-1.5 py-0.5 text-[10.5px] font-mono-num font-bold border border-[var(--accent)] bg-[var(--bg-surface)] text-[var(--accent)] shrink-0">
                          {formatTraitModChip(mod)}
                        </span>
                        <select
                          aria-label="Power stat modifier target"
                          value={mod.target}
                          onChange={(e) => {
                            const nextTarget = e.target.value as TraitModTarget;
                            setField(
                              'statModifiers',
                              (input.statModifiers || []).map((m) =>
                                m.id === mod.id
                                  ? {
                                      ...m,
                                      target: nextTarget,
                                      allowForSkills: m.allowForSkills ?? Boolean(getParentAttrForTarget(nextTarget)),
                                    }
                                  : m
                              )
                            );
                          }}
                          className="flex-1 min-w-[140px] px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
                        >
                          {TRAIT_MOD_TARGET_META.map((t) => (
                            <option key={t.target} value={t.target}>
                              {t.group}: {t.label}
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="text-[10px] text-[var(--ink-muted)]">±</span>
                          <CompactNumInput
                            ariaLabel="Power stat modifier delta"
                            allowFloat
                            min={-50}
                            max={50}
                            value={mod.delta}
                            onChange={(v) =>
                              setField(
                                'statModifiers',
                                (input.statModifiers || []).map((m) => (m.id === mod.id ? { ...m, delta: v } : m))
                              )
                            }
                            className="w-16 px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-[11px] text-center"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setField(
                              'statModifiers',
                              (input.statModifiers || []).filter((m) => m.id !== mod.id)
                            )
                          }
                          className="px-1.5 py-1 text-[11px] border border-[var(--border-line)] text-[var(--danger)] hover:border-[var(--danger)] cursor-pointer inline-flex items-center justify-center shrink-0"
                          title="Remove stat modifier"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {isAspect && (
                        <div className="flex flex-wrap items-center gap-2 text-[10.5px]">
                          <input
                            type="text"
                            value={mod.customLabel || ''}
                            onChange={(e) =>
                              setField(
                                'statModifiers',
                                (input.statModifiers || []).map((m) =>
                                  m.id === mod.id ? { ...m, customLabel: e.target.value } : m
                                )
                              )
                            }
                            placeholder="Custom label in Attributes panel (optional)…"
                            className="flex-1 min-w-[150px] px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
                          />
                          <label className="inline-flex items-center gap-1 cursor-pointer text-[var(--ink-muted)]">
                            <input
                              type="checkbox"
                              checked={mod.allowForSkills !== false}
                              onChange={(e) =>
                                setField(
                                  'statModifiers',
                                  (input.statModifiers || []).map((m) =>
                                    m.id === mod.id ? { ...m, allowForSkills: e.target.checked } : m
                                  )
                                )
                              }
                            />
                            <span>Usable for Skills</span>
                          </label>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 6. Power Notes */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3">
            <label className="block">
              <span className="text-[10.5px] font-semibold uppercase text-[var(--ink-muted)] block mb-1">
                Power Trappings, Special Effects &amp; GM Rulings
              </span>
              <textarea
                rows={2}
                value={input.notes}
                onChange={(e) => setField('notes', e.target.value)}
                placeholder="Visual trappings, focus object description, special rulings…"
                className="w-full px-2 py-1.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs"
              />
            </label>
          </div>
        </div>

        {/* RIGHT COLUMN: Live Ledger & Conditional States Summary */}
        <div className="xl:col-span-4 min-w-0 max-w-full space-y-3">
          <div className="border-2 border-[var(--accent)] bg-[var(--bg-surface)] p-3 space-y-2.5 sticky top-2">
            <div className="border-b border-[var(--border-line)] pb-2">
              <div className="text-[10px] uppercase tracking-wider font-semibold text-[var(--accent)]">
                {result.typeDef.label} · {result.typeDef.refPage}
              </div>
              <div className="font-bold text-base text-[var(--ink-main)] truncate">
                {input.name.trim() || result.typeDef.shortLabel}
              </div>
            </div>

            {/* Big Cost & POW Readout */}
            <div className="grid grid-cols-3 gap-1.5 font-mono-num text-center">
              <div className="p-2 bg-[var(--bg-well)] border border-[var(--border-line)]">
                <div className="text-[9.5px] uppercase text-[var(--ink-muted)] font-sans">
                  {result.aptitudeOnly ? `${result.attrLabel} Apt` : result.attrLabel}
                </div>
                <div className="text-base font-bold text-[var(--ink-main)]">
                  {result.aptitudeOnly
                    ? result.effectivePow
                    : `${result.basePow}${result.maxEffectivePow !== result.basePow ? `→${result.maxEffectivePow}` : ''}`}
                </div>
              </div>
              <div className="p-2 bg-[var(--bg-well)] border border-[var(--border-line)]">
                <div className="text-[9.5px] uppercase text-[var(--ink-muted)] font-sans">Total SP</div>
                <div className="text-lg font-bold text-[var(--accent)]">{result.finalSpCost}</div>
              </div>
              <div className="p-2 bg-[var(--bg-well)] border border-[var(--border-line)]">
                <div className="text-[9.5px] uppercase text-[var(--ink-muted)] font-sans">AP Cost</div>
                <div className="text-lg font-bold text-[var(--ink-main)]">{result.finalApCost}</div>
              </div>
            </div>

            {/* Warnings */}
            {result.warnings.length > 0 && (
              <div className="p-2 border border-[var(--danger)] bg-[var(--danger-soft)]/50 text-[11px] text-[var(--danger)] space-y-1">
                {result.warnings.map((w, i) => (
                  <div key={i} className="flex items-start gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Religious Magic Difficulty Readout (Exp p. 23) */}
            {result.religiousMagicDiff !== null && (
              <div className="px-2 py-1.5 bg-[var(--accent-soft)] border border-[var(--accent)] text-[11px] flex items-center justify-between gap-2">
                <span className="font-semibold">Religious Magic Diff (Exp p.23)</span>
                <span className="font-mono-num font-bold text-[var(--accent)]">
                  Diff {result.religiousMagicDiff}
                </span>
              </div>
            )}

            {/* Object / Focus Enchantment Readout (Basic pp. 99–101) */}
            {result.objectEnchantment.enabled && (
              <div className="p-2 bg-[var(--bg-well)] border border-[var(--border-strong)] space-y-1 text-[11px]">
                <div className="font-bold text-[10px] uppercase tracking-wider text-[var(--accent)]">
                  Object / Focus Enchanting (pp. 99–101)
                </div>
                <div className="flex justify-between font-mono-num">
                  <span className="font-sans text-[var(--ink-muted)]">Enchanting Diff</span>
                  <strong>
                    Diff {result.objectEnchantment.enchantDiff ?? '—'}
                  </strong>
                </div>
                <div className="flex justify-between font-mono-num">
                  <span className="font-sans text-[var(--ink-muted)]">Item AV Bonus</span>
                  <strong>+{result.objectEnchantment.itemAvBonus} AV</strong>
                </div>
                <div className="flex justify-between font-mono-num">
                  <span className="font-sans text-[var(--ink-muted)]">Creation Labor / Cost</span>
                  <strong>
                    {result.objectEnchantment.creationHours}h · {result.objectEnchantment.creationCostCr.toLocaleString()} Cr
                  </strong>
                </div>
                {result.objectEnchantment.rechargeHoursPerCharge !== null && (
                  <div className="flex justify-between font-mono-num">
                    <span className="font-sans text-[var(--ink-muted)]">Recharge Time</span>
                    <strong>{result.objectEnchantment.rechargeHoursPerCharge}h / charge</strong>
                  </div>
                )}
              </div>
            )}

            {/* Paranormal Expansion: Covens, Cults & Sacrifice (Exp. pp. 22–24) */}
            {(() => {
              const ritual = calcCovenCultSacrifice({
                highPriestPow: result.basePow,
                covenMembers,
                covenAvgMemberPow: covenAvgPow,
                cultBelievers,
                cultUnbelievers,
                sacrificeVictimPow,
              });
              return (
                <div className="border border-[var(--border-line)] bg-[var(--bg-well)] text-[11px]">
                  <button
                    type="button"
                    onClick={() => setRitualOpen((o) => !o)}
                    className="w-full px-2 py-1.5 flex items-center justify-between font-bold text-[10px] uppercase tracking-wider text-[var(--accent)] cursor-pointer hover:bg-[var(--bg-surface)]"
                  >
                    <span>Covens, Cults &amp; Sacrifice (Exp pp. 22–24)</span>
                    {ritualOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                  {ritualOpen && (
                    <div className="p-2 border-t border-[var(--border-line)] space-y-2">
                      <div className="grid grid-cols-2 gap-1.5 text-[10.5px]">
                        <label>
                          <span className="text-[var(--ink-muted)] block">Coven Members (same power)</span>
                          <CompactNumInput
                            value={covenMembers}
                            min={1}
                            fallback={1}
                            onChange={setCovenMembers}
                            className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-right"
                          />
                        </label>
                        <label>
                          <span className="text-[var(--ink-muted)] block">Avg Member POW (≤ {result.basePow})</span>
                          <CompactNumInput
                            value={covenAvgPow}
                            min={0}
                            fallback={0}
                            onChange={setCovenAvgPow}
                            className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-right"
                          />
                        </label>
                        <label>
                          <span className="text-[var(--ink-muted)] block">Cult Believers</span>
                          <CompactNumInput
                            value={cultBelievers}
                            min={0}
                            fallback={0}
                            onChange={setCultBelievers}
                            className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-right"
                          />
                        </label>
                        <label>
                          <span className="text-[var(--ink-muted)] block">Unbelievers Present</span>
                          <CompactNumInput
                            value={cultUnbelievers}
                            min={0}
                            fallback={0}
                            onChange={setCultUnbelievers}
                            className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-right"
                          />
                        </label>
                        <label className="col-span-2">
                          <span className="text-[var(--ink-muted)] block">Sacrifice Victim POW (releases POW × 2 spare energy)</span>
                          <CompactNumInput
                            value={sacrificeVictimPow}
                            min={0}
                            fallback={0}
                            onChange={setSacrificeVictimPow}
                            className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-right"
                          />
                        </label>
                      </div>
                      <div className="p-1.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num space-y-0.5 text-[10.5px]">
                        <div className="flex justify-between">
                          <span className="text-[var(--ink-muted)]">Coven Bonus:</span>
                          <strong>
                            +{ritual.covenExtraPowerMultiples} Power Mult (×{ritual.covenPowerFactor.toLocaleString()}) · +{ritual.covenExtraPooledPow} POW
                          </strong>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[var(--ink-muted)]">Cult Bonus ({ritual.cultNetBelievers} net):</span>
                          <strong>+{ritual.cultExtraPow} POW</strong>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[var(--ink-muted)]">Sacrifice Spare Energy:</span>
                          <strong>+{ritual.sacrificeSpareEnergy} POW</strong>
                        </div>
                        <div className="flex justify-between pt-1 border-t border-[var(--border-line)] text-[var(--accent)] font-bold">
                          <span>Combined Ritual Pool:</span>
                          <span>
                            {ritual.combinedTotalPow} POW (×{ritual.covenPowerFactor.toLocaleString()} eff.)
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Live Conditional States Summary Table */}
            <div className="border-t border-[var(--border-line)] pt-2 space-y-1.5">
              <div className="font-bold text-[10px] uppercase tracking-wider text-[var(--accent)]">
                Live Conditional States ({result.conditionalStates.length})
              </div>
              <div className="space-y-1">
                {result.conditionalStates.map((st, i) => (
                  <div
                    key={`${st.label}_${i}`}
                    className="p-1.5 border border-[var(--border-line)] bg-[var(--bg-well)] space-y-0.5 text-[11px]"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold text-[var(--ink-main)]">{st.label}</span>
                      <span className="font-mono-num text-[10px] text-[var(--accent)] font-bold shrink-0">
                        {result.aptitudeOnly ? `Apt ${st.effectivePow}` : `Eff ${st.effectivePow}`}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono-num text-[var(--ink-main)]">
                      {st.effectSummary}
                    </div>
                    {st.rollHint && (
                      <div className="text-[10px] text-[var(--ink-muted)]">
                        Roll: {st.rollHint}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Drain, Visibility & Roll Profile */}
            <div className="border-t border-[var(--border-line)] pt-2 space-y-1 text-[10.5px]">
              <div className="text-[var(--ink-muted)]">
                <strong className="text-[var(--ink-main)]">Drain:</strong> {result.drainRuleText}
              </div>
              <div className="text-[var(--ink-muted)]">
                <strong className="text-[var(--ink-main)]">Roll:</strong> {result.rollHint} ({result.rollAttr} · Diff {result.difficulty})
              </div>
              <div className="text-[var(--ink-muted)]">
                <strong className="text-[var(--ink-main)]">Visibility:</strong>{' '}
                <span className={result.visibleLabel === 'Invisible' ? 'text-[var(--ok)] font-semibold' : 'text-[var(--warn)] font-semibold'}>
                  {result.visibleLabel}
                </span>
                {result.visibleLabel === 'Visible' ? ` (AWR spot bonus = ${result.attrLabel} used)` : ' (No overt signature)'}
              </div>
              <div className="text-[10px] text-[var(--ink-muted)] font-mono-num leading-snug pt-0.5">
                {result.categoryBreakdown}
              </div>
            </div>

            {/* Detailed SP Cost Ledger */}
            <div className="border-t border-[var(--border-line)] pt-2 space-y-1 text-[11px]">
              <div className="font-bold text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                SP Cost Ledger
              </div>
              <div className="flex justify-between font-mono-num">
                <span className="font-sans text-[var(--ink-muted)]">Base 6 Categories</span>
                <span>+{result.baseEval.baseCategorySp}</span>
              </div>
              {result.baseEval.positiveModSp > 0 && (
                <div className="flex justify-between font-mono-num text-[var(--accent)]">
                  <span className="font-sans">Base Additions</span>
                  <span>+{result.baseEval.positiveModSp}</span>
                </div>
              )}
              {result.baseEval.negativeModSp > 0 && (
                <div className="flex justify-between font-mono-num text-[var(--ok)]">
                  <span className="font-sans">Base Limitations</span>
                  <span>−{result.baseEval.negativeModSp}</span>
                </div>
              )}
              <div className="flex justify-between font-mono-num font-semibold border-t border-dashed border-[var(--border-line)] pt-0.5">
                <span className="font-sans">
                  Base Power{result.baseMinFloorApplied ? ' (Min 5 Floor)' : ''}
                </span>
                <span>{result.baseFinalSp} SP</span>
              </div>
              {result.multiplesEval.map((me) => (
                <div key={me.entry.id} className="flex justify-between font-mono-num text-[10.5px]">
                  <span className="font-sans text-[var(--ink-muted)] truncate pr-2">
                    {me.entry.label} ({Number(me.multipleUnits.toFixed(2))}× Mult → ×{Number(me.totalEffectFactor.toFixed(2))}
                    {me.minFloorApplied ? ', min 5' : ''})
                  </span>
                  <span className="shrink-0">+{me.finalMultipleSp} SP</span>
                </div>
              ))}
              {result.totalMultipleUnits > 0 && (
                <div className="flex justify-between font-mono-num text-[10px] text-[var(--accent)] bg-[var(--bg-well)] px-1.5 py-0.5 border border-[var(--border-line)]">
                  <span className="font-sans">CORPS Multiple Scale</span>
                  <span>
                    1 + {Number(result.totalMultipleUnits.toFixed(2))} = {Number((1 + result.totalMultipleUnits).toFixed(2))}× Base
                  </span>
                </div>
              )}
              {Math.abs(result.campaignCostMultiplier - 1) > 0.001 && (
                <div className="text-[10px] text-[var(--accent)] font-mono-num">
                  Campaign Multiplier ×{result.campaignCostMultiplier} applied ({input.minCostOrder === 'before_multiplier' ? 'after 5 SP floor' : 'before 5 SP floor'}).
                </div>
              )}
              <div className="flex justify-between font-mono-num font-bold border-t border-[var(--border-line)] pt-1 text-xs">
                <span className="font-sans">Final Total Cost</span>
                <span className="text-[var(--accent)]">
                  {result.finalApCost > 0 ? `${result.finalApCost} AP / ` : ''}
                  {result.finalSpCost} SP
                </span>
              </div>
            </div>

            {/* Library Save Buttons */}
            {onSaveToLibrary && (
              <div className="space-y-1.5 pt-2 border-t border-[var(--border-line)]">
                {editingLibraryBuildName && (
                  <button
                    type="button"
                    onClick={() =>
                      onSaveToLibrary(
                        input,
                        result,
                        'update',
                        loadedBuildStorage || (isCloudSignedIn ? 'cloud' : 'local')
                      )
                    }
                    className="w-full py-2 px-3 bg-[var(--accent)] text-[var(--accent-fg)] font-semibold text-xs hover:opacity-90 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    Update &ldquo;{editingLibraryBuildName}&rdquo; (
                    {(loadedBuildStorage || (isCloudSignedIn ? 'cloud' : 'local')) === 'cloud'
                      ? 'Cloud'
                      : 'Local'}
                    )
                  </button>
                )}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onSaveToLibrary(
                        input,
                        result,
                        editingLibraryBuildName ? 'update' : 'new',
                        'local'
                      )
                    }
                    title={
                      editingLibraryBuildName
                        ? `Save / overwrite "${editingLibraryBuildName}" locally`
                        : 'Save new power to Local Browser storage'
                    }
                    className={`py-2 px-2 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer border ${
                      !editingLibraryBuildName && !isCloudSignedIn
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                        : 'bg-[var(--bg-well)] text-[var(--ink-main)] border-[var(--border-strong)] hover:border-[var(--accent)]'
                    }`}
                  >
                    <HardDrive className="w-3.5 h-3.5" /> Save Local
                  </button>
                  <button
                    type="button"
                    disabled={!isCloudSignedIn}
                    onClick={() =>
                      onSaveToLibrary(
                        input,
                        result,
                        editingLibraryBuildName ? 'update' : 'new',
                        'cloud'
                      )
                    }
                    title={
                      !isCloudSignedIn
                        ? 'Sign in to save to Cloud Library'
                        : editingLibraryBuildName && loadedBuildStorage === 'local'
                          ? `Upgrade "${editingLibraryBuildName}" from Local to Cloud without creating a duplicate`
                          : editingLibraryBuildName
                            ? `Update "${editingLibraryBuildName}" in Cloud Library`
                            : 'Save new power to Cloud Library'
                    }
                    className={`py-2 px-2 text-xs font-semibold flex items-center justify-center gap-1 border ${
                      !isCloudSignedIn
                        ? 'bg-[var(--bg-well)] text-[var(--ink-muted)] border-[var(--border-line)] opacity-50 cursor-not-allowed'
                        : !editingLibraryBuildName
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)] hover:opacity-90 cursor-pointer'
                          : 'bg-[var(--bg-well)] text-[var(--accent)] border-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer'
                    }`}
                  >
                    <Cloud className="w-3.5 h-3.5" />{' '}
                    {editingLibraryBuildName && loadedBuildStorage === 'local'
                      ? 'Save to Cloud'
                      : 'Save Cloud'}
                  </button>
                </div>
                {editingLibraryBuildName && (
                  <button
                    type="button"
                    onClick={() =>
                      onSaveToLibrary(input, result, 'new', isCloudSignedIn ? 'cloud' : 'local')
                    }
                    title="Create a brand-new duplicate power entry in Library instead of overwriting"
                    className="w-full py-1.5 px-2 text-[11px] font-semibold border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)] hover:border-[var(--accent)] hover:text-[var(--ink-main)] flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" /> Save as New Copy
                  </button>
                )}
              </div>
            )}

            {/* Character Sheet Apply Button */}
            {onSaveToCharacter && (
              <button
                type="button"
                onClick={handleApplyToCharacter}
                className={`w-full py-2 px-3 font-semibold text-xs hover:opacity-90 flex items-center justify-center gap-1.5 cursor-pointer ${
                  onSaveToLibrary
                    ? 'border border-[var(--accent-sec)] bg-[var(--accent-sec)] text-white'
                    : 'bg-[var(--accent)] text-[var(--accent-fg)]'
                }`}
              >
                {editingEntry ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                {saveToCharacterLabel || (editingEntry ? 'Save Local Variant to Character' : 'Add Power to Character')}
              </button>
            )}
          </div>
        </div>
      </div>
      <ForgeCopyModal
        open={copyModalOpen}
        onClose={() => setCopyModalOpen(false)}
        title={input.name.trim() || result.typeDef.shortLabel}
        options={powerCopyOptions}
        onNotify={onNotify}
      />
    </div>
  );
};
