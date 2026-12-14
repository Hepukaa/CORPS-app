import React, { useEffect, useMemo, useState } from 'react';
import { Sparkles, Check, RotateCcw, Plus, Copy, X, Search, Trash2, Save, Cloud, HardDrive } from 'lucide-react';
import {
  AREA_MULTIPLE_LABELS,
  CORPS_POWER_CATEGORIES,
  CORPS_POWER_ENHANCEMENTS,
  CORPS_POWER_LIMITATIONS,
  CORPS_POWER_PRESETS,
  CORPS_POWER_TYPES,
  CorpsPowerType,
  CustomPowerLimitation,
  DEFAULT_POWER_INPUT,
  POWER_LIMITATION_GROUPS,
  PowerBuilderInput,
  PowerBuilderResult,
  PowerFundingMode,
  PowerLimitationGroup,
  TIME_MULTIPLE_LABELS,
  calcCorpsPower,
  charEntryToPowerInput,
  normalizePowerInput,
  powerToCharEntry,
} from '../engine/powerMath';
import { CharPowerEntry } from '../engine/characterMath';
import { CompactNumInput } from './FormFields';

interface PowerBuilderPanelProps {
  /** Character's current POW attribute (used as default POW rating) */
  characterPow?: number;
  /** Optional existing entry being edited (local character variant) */
  editingEntry?: CharPowerEntry | null;
  /** Optional loaded power input from Powers Library */
  loadedLibraryInput?: { key: string; input: PowerBuilderInput; buildId?: string; buildName?: string } | null;
  /** Called when user clicks Add/Save Power to Character */
  onSaveToCharacter?: (entry: CharPowerEntry, isEdit: boolean) => void;
  /** Optional label for the character save button */
  saveToCharacterLabel?: string;
  /** Called when user saves power to Powers Library (Powers Forge mode) */
  onSaveToLibrary?: (
    input: PowerBuilderInput,
    result: PowerBuilderResult,
    mode: 'new' | 'update',
    storageTarget: 'local' | 'cloud'
  ) => void;
  /** Whether a library power is currently loaded for update */
  editingLibraryBuildName?: string | null;
  /** Whether cloud save is available */
  isCloudSignedIn?: boolean;
  /** Optional banner message when editing a local character variant */
  localVariantBanner?: string;
  /** Optional cancel callback (e.g. when inside a modal or edit mode) */
  onCancel?: () => void;
  /** Optional toast notification callback */
  onNotify?: (msg: string) => void;
  /** Optional modal wrapper flag */
  isModal?: boolean;
}

export const PowerBuilderPanel: React.FC<PowerBuilderPanelProps> = ({
  characterPow,
  editingEntry,
  loadedLibraryInput,
  onSaveToCharacter,
  saveToCharacterLabel,
  onSaveToLibrary,
  editingLibraryBuildName,
  isCloudSignedIn = false,
  localVariantBanner,
  onCancel,
  onNotify,
  isModal = false,
}) => {
  const [input, setInput] = useState<PowerBuilderInput>(() => {
    if (editingEntry) {
      const parsed = charEntryToPowerInput(editingEntry);
      if (parsed) return parsed;
      return normalizePowerInput({
        ...DEFAULT_POWER_INPUT,
        name: editingEntry.name,
        powLevel: Math.max(1, editingEntry.powerLevel || characterPow || 6),
        baseDifficulty: editingEntry.difficulty || 4,
        notes: editingEntry.notes || '',
      });
    }
    if (loadedLibraryInput) {
      return normalizePowerInput(loadedLibraryInput.input);
    }
    return normalizePowerInput({
      ...DEFAULT_POWER_INPUT,
      powLevel: Math.max(1, characterPow || DEFAULT_POWER_INPUT.powLevel),
    });
  });
  const [copied, setCopied] = useState(false);
  const [limSearch, setLimSearch] = useState('');
  const [limGroupFilter, setLimGroupFilter] = useState<'ALL' | 'SELECTED' | PowerLimitationGroup>('ALL');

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
          powLevel: Math.max(1, editingEntry.powerLevel || characterPow || 6),
          baseDifficulty: editingEntry.difficulty || 4,
          notes: editingEntry.notes || '',
        })
      );
    }
  }, [editingEntry, characterPow]);

  useEffect(() => {
    if (!loadedLibraryInput) return;
    setInput(normalizePowerInput(loadedLibraryInput.input));
  }, [loadedLibraryInput]);

  const result = useMemo(() => calcCorpsPower(input), [input]);

  const setField = <K extends keyof PowerBuilderInput>(key: K, val: PowerBuilderInput[K]) => {
    setInput((prev) => ({ ...prev, [key]: val }));
  };

  const toggleCategory = (
    catId: 'range' | 'target' | 'visibility' | 'energy' | 'control' | 'source',
    high: boolean
  ) => {
    const map: Record<typeof catId, keyof PowerBuilderInput> = {
      range: 'ranged',
      target: 'others',
      visibility: 'invisible',
      energy: 'constant',
      control: 'conscious',
      source: 'inherent',
    };
    setField(map[catId], high as never);
  };

  const getCategoryValue = (catId: 'range' | 'target' | 'visibility' | 'energy' | 'control' | 'source'): boolean => {
    if (catId === 'range') return input.ranged;
    if (catId === 'target') return input.others;
    if (catId === 'visibility') return input.invisible;
    if (catId === 'energy') return input.constant;
    if (catId === 'control') return input.conscious;
    return input.inherent;
  };

  const toggleArrayItem = (key: 'enhancements' | 'limitations', id: string) => {
    setInput((prev) => {
      const list = prev[key];
      return {
        ...prev,
        [key]: list.includes(id) ? list.filter((x) => x !== id) : [...list, id],
      };
    });
  };

  const addCustomLimitation = () => {
    const newItem: CustomPowerLimitation = {
      id: `clim_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      label: '',
      spReduction: 1,
    };
    setInput((prev) => ({
      ...prev,
      customLimitations: [...prev.customLimitations, newItem],
    }));
  };

  const updateCustomLimitation = (id: string, patch: Partial<CustomPowerLimitation>) => {
    setInput((prev) => ({
      ...prev,
      customLimitations: prev.customLimitations.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  };

  const removeCustomLimitation = (id: string) => {
    setInput((prev) => ({
      ...prev,
      customLimitations: prev.customLimitations.filter((c) => c.id !== id),
    }));
  };

  const filteredLimitationsByGroup = useMemo(() => {
    const q = limSearch.trim().toLowerCase();
    const groups = POWER_LIMITATION_GROUPS.filter(
      (g) => limGroupFilter === 'ALL' || limGroupFilter === 'SELECTED' || limGroupFilter === g
    );
    return groups
      .map((group) => {
        const items = CORPS_POWER_LIMITATIONS.filter((l) => {
          if (l.group !== group) return false;
          if (limGroupFilter === 'SELECTED' && !input.limitations.includes(l.id)) return false;
          if (!q) return true;
          return (
            l.label.toLowerCase().includes(q) ||
            l.note.toLowerCase().includes(q) ||
            l.group.toLowerCase().includes(q)
          );
        });
        return { group, items };
      })
      .filter((g) => g.items.length > 0);
  }, [limSearch, limGroupFilter, input.limitations]);

  const handleApplyToCharacter = () => {
    if (!onSaveToCharacter) return;
    const entry = powerToCharEntry(input, result, editingEntry?.id, {
      sourceBuildId: editingEntry?.sourceBuildId || loadedLibraryInput?.buildId,
      sourceBuildName: editingEntry?.sourceBuildName || loadedLibraryInput?.buildName,
    });
    onSaveToCharacter(entry, Boolean(editingEntry));
  };

  const handleCopySummary = () => {
    const lines = [
      `CORPS POWER: ${input.name.trim() || result.typeDef.shortLabel} (${result.typeDef.label})`,
      `Effective POW: ${result.effectivePow} · Cost: ${result.finalApCost > 0 ? `${result.finalApCost} AP / ` : ''}${result.finalSpCost} SP`,
      `Effect: ${result.effectSummary}`,
      `Range: ${result.rangeLabel} · Area: ${result.areaLabel} · Duration: ${result.durationLabel}`,
      `Profile: ${result.activationLabel} · Base Diff: ${result.difficulty}`,
      `Categories (${result.baseCategorySp} SP): ${result.categorySpBreakdown.map((c) => `${c.choice} (${c.sp})`).join(', ')}`,
      `Enhancements: ${result.enhancementsSummary}`,
      `Limitations: ${result.limitationsSummary}`,
      input.notes.trim() ? `Notes: ${input.notes.trim()}` : '',
    ].filter(Boolean);
    navigator.clipboard?.writeText(lines.join('\n')).then(() => {
      setCopied(true);
      onNotify?.('Copied CORPS Power statblock to clipboard.');
      setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div className="space-y-3 text-xs text-[var(--ink-main)]">
      {/* Optional Local Character Variant Notice */}
      {localVariantBanner && (
        <div className="px-3 py-2 border border-[var(--accent)] bg-[var(--accent-soft)] text-[11px] text-[var(--ink-main)] font-medium">
          {localVariantBanner}
        </div>
      )}

      {/* Header & Presets Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border-line)]">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <div className="min-w-0">
            <h3 className="font-bold text-sm text-[var(--ink-main)] truncate">
              {editingEntry
                ? `Edit Local Power Variant — ${editingEntry.name}`
                : editingLibraryBuildName
                  ? `Powers Forge — Editing "${editingLibraryBuildName}"`
                  : 'CORPS Paranormal Powers Forge (Core pp. 95–98)'}
            </h3>
            <p className="text-[11px] text-[var(--ink-muted)]">
              6 mandatory categories (5 SP / 2 SP each → 12–30 SP base) + Multiples − Limitations (min 5 SP).
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            aria-label="Load CORPS power preset"
            value=""
            onChange={(e) => {
              const idx = Number(e.target.value);
              if (!Number.isNaN(idx) && CORPS_POWER_PRESETS[idx]) {
                const p = CORPS_POWER_PRESETS[idx].input;
                setInput(
                  normalizePowerInput({
                    ...p,
                    powLevel:
                      characterPow && characterPow > 0 && p.fundingMode === 'character_pow'
                        ? characterPow
                        : p.powLevel,
                  })
                );
              }
            }}
            className="px-2 py-1 text-xs bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)] cursor-pointer"
          >
            <option value="">Load Preset…</option>
            {CORPS_POWER_PRESETS.map((p, i) => (
              <option key={p.label} value={i}>
                {p.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() =>
              setInput(
                normalizePowerInput({
                  ...DEFAULT_POWER_INPUT,
                  powLevel: Math.max(1, characterPow || DEFAULT_POWER_INPUT.powLevel),
                })
              )
            }
            className="px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] inline-flex items-center gap-1 cursor-pointer"
            title="Reset Power Builder to defaults"
          >
            <RotateCcw className="w-3 h-3" /> Reset
          </button>
          <button
            type="button"
            onClick={handleCopySummary}
            className="px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] inline-flex items-center gap-1 cursor-pointer"
          >
            {copied ? <Check className="w-3 h-3 text-[var(--ok)]" /> : <Copy className="w-3 h-3" />}
            {copied ? 'Copied' : 'Copy'}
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

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        {/* LEFT COLUMN: Configuration Controls */}
        <div className="xl:col-span-8 space-y-3">
          {/* Identity, Type & POW Funding */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <label className="sm:col-span-5">
                <span className="text-[11px] font-semibold uppercase text-[var(--ink-muted)] block">Power Name</span>
                <input
                  type="text"
                  value={input.name}
                  onChange={(e) => setField('name', e.target.value)}
                  placeholder="e.g. Telekinetic Push, Force Barrier..."
                  className="w-full px-2 py-1.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs text-[var(--ink-main)] font-semibold"
                />
              </label>
              <label className="sm:col-span-5">
                <span className="text-[11px] font-semibold uppercase text-[var(--ink-muted)] block">CORPS Power Type</span>
                <select
                  value={input.powerType}
                  onChange={(e) => {
                    const nextType = e.target.value as CorpsPowerType;
                    setInput((prev) => ({
                      ...prev,
                      powerType: nextType,
                      fundingMode:
                        nextType === 'divine_miracle'
                          ? 'divine_skill'
                          : prev.fundingMode === 'divine_skill'
                            ? 'character_pow'
                            : prev.fundingMode,
                    }));
                  }}
                  className="w-full px-2 py-1.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs text-[var(--ink-main)]"
                >
                  {CORPS_POWER_TYPES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label} ({t.refPage})
                    </option>
                  ))}
                </select>
              </label>
              <label className="sm:col-span-2">
                <span className="text-[11px] font-semibold uppercase text-[var(--ink-muted)] block">
                  Base POW{characterPow ? ` (Char ${characterPow})` : ''}
                </span>
                <CompactNumInput
                  ariaLabel="Base POW rating"
                  value={input.powLevel}
                  min={1}
                  max={30}
                  onChange={(v) => setField('powLevel', v)}
                  className="w-full px-2 py-1.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-xs text-[var(--ink-main)]"
                />
              </label>
            </div>

            <div className="p-2 bg-[var(--bg-well)] border border-[var(--border-line)] text-[11px] text-[var(--ink-muted)] flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong className="text-[var(--ink-main)]">{result.typeDef.shortLabel}:</strong> {result.typeDef.summary}
              </span>
              <span className="font-mono-num text-[var(--accent)] font-semibold">{result.typeDef.effectFormulaHint}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <label>
                <span className="text-[11px] text-[var(--ink-muted)] block">POW Source / AP Cost</span>
                <select
                  value={input.fundingMode}
                  onChange={(e) => setField('fundingMode', e.target.value as PowerFundingMode)}
                  className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs text-[var(--ink-main)]"
                >
                  <option value="character_pow">Use Character POW (0 extra AP)</option>
                  <option value="dedicated_pow">Buy Dedicated POW / Cyber-Battery (POW² AP)</option>
                  <option value="divine_skill">Divine Miracle (Religion Skill SP · Exp p.23)</option>
                </select>
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)] block">Base Activation Diff</span>
                <CompactNumInput
                  ariaLabel="Base activation difficulty"
                  value={input.baseDifficulty}
                  min={1}
                  max={20}
                  onChange={(v) => setField('baseDifficulty', v)}
                  className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-xs text-[var(--ink-main)]"
                />
              </label>
              {input.powerType === 'blast' ? (
                <label>
                  <span className="text-[11px] text-[var(--ink-muted)] block">Blast Damage Mode</span>
                  <select
                    value={input.damageMode}
                    onChange={(e) => setField('damageMode', e.target.value as 'lethal' | 'nonlethal')}
                    className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs text-[var(--ink-main)]"
                  >
                    <option value="lethal">Lethal (LT)</option>
                    <option value="nonlethal">Non-Lethal (NL)</option>
                  </select>
                </label>
              ) : (
                <div className="flex items-end">
                  <div className="w-full px-2 py-1 bg-[var(--bg-well)] border border-[var(--border-line)] text-[11px] font-mono-num text-[var(--ink-muted)]">
                    Default Roll Attr: <strong className="text-[var(--ink-main)]">{result.typeDef.defaultAttr}</strong>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 6 Mandatory CORPS Construction Categories */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2">
            <div className="flex items-center justify-between border-b border-[var(--border-line)] pb-1">
              <span className="font-bold text-xs uppercase tracking-wide text-[var(--ink-main)]">
                6 Mandatory Power Categories (Core pp. 95–96)
              </span>
              <span className="font-mono-num text-xs font-bold text-[var(--accent)]">
                Base: {result.baseCategorySp} SP (12–30)
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {CORPS_POWER_CATEGORIES.map((cat) => {
                const isHigh = getCategoryValue(cat.id);
                return (
                  <div
                    key={cat.id}
                    className="border border-[var(--border-line)] bg-[var(--bg-well)] p-2 space-y-1.5"
                  >
                    <div className="text-[11px] font-bold text-[var(--ink-main)]">{cat.label}</div>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() => toggleCategory(cat.id, true)}
                        className={`px-2 py-1.5 text-left border transition-colors cursor-pointer ${
                          isHigh
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                            : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 text-[11px]">
                          <span>{cat.highLabel}</span>
                          <span className="font-mono-num">{cat.highSp} SP</span>
                        </div>
                        <div className={`text-[10px] mt-0.5 leading-tight ${isHigh ? 'opacity-90' : 'text-[var(--ink-muted)]'}`}>
                          {cat.highDesc}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleCategory(cat.id, false)}
                        className={`px-2 py-1.5 text-left border transition-colors cursor-pointer ${
                          !isHigh
                            ? 'border-[var(--accent-sec)] bg-[var(--accent-sec)] text-white font-semibold'
                            : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 text-[11px]">
                          <span>{cat.lowLabel}</span>
                          <span className="font-mono-num">{cat.lowSp} SP</span>
                        </div>
                        <div className={`text-[10px] mt-0.5 leading-tight ${!isHigh ? 'opacity-90' : 'text-[var(--ink-muted)]'}`}>
                          {cat.lowDesc}
                        </div>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Multiples (Area, Power, Time, Range) */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2">
            <div className="flex items-center justify-between border-b border-[var(--border-line)] pb-1">
              <span className="font-bold text-xs uppercase tracking-wide text-[var(--ink-main)]">
                Multiples (Area / Power / Time / Range)
              </span>
              <span className="font-mono-num text-xs font-bold text-[var(--accent)]">
                +{result.multiplesSp} SP
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              <label>
                <span className="text-[11px] text-[var(--ink-muted)] block">Area Multiple (+2 SP/step)</span>
                <select
                  value={input.areaMultiple}
                  onChange={(e) => setField('areaMultiple', Number(e.target.value))}
                  className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs text-[var(--ink-main)]"
                >
                  {AREA_MULTIPLE_LABELS.map((lbl, idx) => (
                    <option key={lbl} value={idx}>
                      {idx === 0 ? '0 — Single Target' : `+${idx} — ${lbl} (+${idx * 2} SP)`}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)] block">Power Multiple (+2 POW / +3 SP)</span>
                <CompactNumInput
                  ariaLabel="Power multiple steps"
                  value={input.powerMultiple}
                  min={0}
                  max={10}
                  onChange={(v) => setField('powerMultiple', v)}
                  className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-xs text-[var(--ink-main)]"
                />
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)] block">Time Multiple (+2 SP/step)</span>
                <select
                  value={input.timeMultiple}
                  onChange={(e) => setField('timeMultiple', Number(e.target.value))}
                  className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs text-[var(--ink-main)]"
                >
                  {TIME_MULTIPLE_LABELS.map((lbl, idx) => (
                    <option key={lbl} value={idx}>
                      {idx === 0 ? `0 — ${lbl}` : `+${idx} — ${lbl} (+${idx * 2} SP)`}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)] block">Range Multiple (−1 Diff / +2 SP)</span>
                <CompactNumInput
                  ariaLabel="Range multiple steps"
                  value={input.rangeMultiple}
                  min={0}
                  max={6}
                  onChange={(v) => setField('rangeMultiple', v)}
                  className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-xs text-[var(--ink-main)]"
                />
              </label>
            </div>
          </div>

          {/* Enhancements */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2">
            <div className="flex items-center justify-between border-b border-[var(--border-line)] pb-1">
              <span className="font-bold text-xs uppercase text-[var(--ink-main)]">Enhancements</span>
              <span className="font-mono-num text-xs font-bold text-[var(--accent)]">+{result.enhancementsSp} SP</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
              {CORPS_POWER_ENHANCEMENTS.map((enh) => {
                const active = input.enhancements.includes(enh.id);
                return (
                  <label
                    key={enh.id}
                    className={`flex items-start gap-2 p-1.5 border cursor-pointer ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-line)] bg-[var(--bg-well)]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={() => toggleArrayItem('enhancements', enh.id)}
                      className="mt-0.5"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1 font-semibold text-[11px]">
                        <span>{enh.label}</span>
                        <span className="font-mono-num text-[var(--accent)]">+{enh.spAdd} SP</span>
                      </div>
                      <div className="text-[10px] text-[var(--ink-muted)] leading-tight">{enh.note}</div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Full CORPS 2nd Ed Core Book Limitations + Multiple Custom Limitations */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] pb-1.5">
              <div>
                <span className="font-bold text-xs uppercase text-[var(--ink-main)]">
                  CORPS Core Book Limitations (pp. 96–98 · Min 5 SP Floor)
                </span>
                <span className="ml-2 text-[10px] text-[var(--ink-muted)] font-mono-num">
                  {input.limitations.length} core + {input.customLimitations.length} custom selected
                </span>
              </div>
              <span className="font-mono-num text-xs font-bold text-[var(--ok)]">−{result.limitationsSp} SP</span>
            </div>

            {/* Search & Group Filter */}
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={limSearch}
                  onChange={(e) => setLimSearch(e.target.value)}
                  placeholder="Filter limitations (e.g. 1/day, focus, exertion, time, backlash)..."
                  className="w-full pl-7 pr-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px] text-[var(--ink-main)]"
                />
              </div>
              <select
                aria-label="Filter limitation category"
                value={limGroupFilter}
                onChange={(e) => setLimGroupFilter(e.target.value as 'ALL' | 'SELECTED' | PowerLimitationGroup)}
                className="px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px] text-[var(--ink-main)] cursor-pointer"
              >
                <option value="ALL">All Categories ({CORPS_POWER_LIMITATIONS.length})</option>
                <option value="SELECTED">Selected Only ({input.limitations.length})</option>
                {POWER_LIMITATION_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            {/* Grouped Core Book Limitations */}
            <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
              {filteredLimitationsByGroup.length === 0 ? (
                <div className="p-3 text-center text-[11px] text-[var(--ink-muted)] border border-dashed border-[var(--border-line)]">
                  No limitations match that filter.
                </div>
              ) : (
                filteredLimitationsByGroup.map(({ group, items }) => (
                  <div key={group} className="space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent)] px-1 sticky top-0 bg-[var(--bg-surface)] py-0.5 z-10 border-b border-[var(--border-line)]">
                      {group}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-1">
                      {items.map((lim) => {
                        const active = input.limitations.includes(lim.id);
                        return (
                          <label
                            key={lim.id}
                            className={`flex items-start gap-2 p-1.5 border cursor-pointer ${
                              active
                                ? 'border-[var(--ok)] bg-[var(--bg-canvas)]'
                                : 'border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--border-strong)]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={active}
                              onChange={() => toggleArrayItem('limitations', lim.id)}
                              className="mt-0.5 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1 font-semibold text-[11px]">
                                <span className="truncate">{lim.label}</span>
                                <span className="font-mono-num text-[var(--ok)] shrink-0">−{lim.spReduction} SP</span>
                              </div>
                              <div className="text-[10px] text-[var(--ink-muted)] leading-tight">{lim.note}</div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Multiple Custom Limitations Section */}
            <div className="pt-2 border-t border-[var(--border-line)] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase text-[var(--ink-main)]">
                  Custom Limitations ({input.customLimitations.length})
                </span>
                <button
                  type="button"
                  onClick={addCustomLimitation}
                  className="px-2 py-1 text-[11px] font-semibold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Add Custom Limitation
                </button>
              </div>
              {input.customLimitations.length === 0 ? (
                <div className="text-[11px] text-[var(--ink-muted)] italic">
                  No custom limitations added. Click &ldquo;Add Custom Limitation&rdquo; to add one or more custom SP reductions.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {input.customLimitations.map((clim, idx) => (
                    <div
                      key={clim.id}
                      className="grid grid-cols-12 gap-1.5 items-center p-1.5 bg-[var(--bg-well)] border border-[var(--border-line)]"
                    >
                      <input
                        type="text"
                        value={clim.label}
                        onChange={(e) => updateCustomLimitation(clim.id, { label: e.target.value })}
                        placeholder={`Custom limitation #${idx + 1} (e.g. Only under moonlight)...`}
                        className="col-span-7 px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px] text-[var(--ink-main)]"
                      />
                      <div className="col-span-4 flex items-center gap-1">
                        <span className="text-[10px] text-[var(--ok)] font-mono-num font-bold shrink-0">−SP</span>
                        <CompactNumInput
                          ariaLabel={`Custom limitation ${idx + 1} SP reduction`}
                          value={clim.spReduction}
                          min={0}
                          max={20}
                          onChange={(v) => updateCustomLimitation(clim.id, { spReduction: v })}
                          className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-[11px]"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => removeCustomLimitation(clim.id)}
                        title="Remove custom limitation"
                        className="col-span-1 flex items-center justify-center p-1 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Notes */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3">
            <label className="block">
              <span className="text-[11px] font-semibold uppercase text-[var(--ink-muted)] block mb-1">
                Power Description / Special Effects Notes
              </span>
              <textarea
                rows={2}
                value={input.notes}
                onChange={(e) => setField('notes', e.target.value)}
                placeholder="Visual trappings, focus details, special GM rulings..."
                className="w-full px-2 py-1.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs text-[var(--ink-main)]"
              />
            </label>
          </div>
        </div>

        {/* RIGHT COLUMN: Live Statblock & Cost Ledger */}
        <div className="xl:col-span-4 space-y-3">
          <div className="border-2 border-[var(--accent)] bg-[var(--bg-surface)] p-3 space-y-2.5 sticky top-2">
            <div className="border-b border-[var(--border-line)] pb-2">
              <div className="text-[10px] uppercase tracking-wider font-semibold text-[var(--accent)]">
                {result.typeDef.label}
              </div>
              <div className="font-bold text-base text-[var(--ink-main)] truncate">
                {input.name.trim() || result.typeDef.shortLabel}
              </div>
            </div>

            {/* Big Cost & Effective POW Readout */}
            <div className="grid grid-cols-3 gap-1.5 font-mono-num text-center">
              <div className="p-2 bg-[var(--bg-well)] border border-[var(--border-line)]">
                <div className="text-[10px] uppercase text-[var(--ink-muted)] font-sans">Eff. POW</div>
                <div className="text-lg font-bold text-[var(--ink-main)]">{result.effectivePow}</div>
              </div>
              <div className="p-2 bg-[var(--bg-well)] border border-[var(--border-line)]">
                <div className="text-[10px] uppercase text-[var(--ink-muted)] font-sans">SP Cost</div>
                <div className="text-lg font-bold text-[var(--accent)]">{result.finalSpCost}</div>
              </div>
              <div className="p-2 bg-[var(--bg-well)] border border-[var(--border-line)]">
                <div className="text-[10px] uppercase text-[var(--ink-muted)] font-sans">AP Cost</div>
                <div className="text-lg font-bold text-[var(--ink-main)]">{result.finalApCost}</div>
              </div>
            </div>

            {result.minFloorApplied && (
              <div className="px-2 py-1 bg-[var(--accent-soft)] border border-[var(--accent)] text-[11px] text-[var(--accent)] font-medium">
                CORPS Core p. 96 minimum 5 SP floor applied (raw {result.rawSpCost} SP → 5 SP).
              </div>
            )}

            {/* Effect & Combat Profile */}
            <div className="space-y-1.5 text-[11px] border-t border-[var(--border-line)] pt-2">
              <div className="flex justify-between gap-2">
                <span className="text-[var(--ink-muted)]">Effect</span>
                <strong className="text-right text-[var(--ink-main)]">{result.effectSummary}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--ink-muted)]">Range</span>
                <span className="text-right font-mono-num">{result.rangeLabel}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--ink-muted)]">Area</span>
                <span className="text-right font-mono-num">{result.areaLabel}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--ink-muted)]">Duration</span>
                <span className="text-right font-mono-num">{result.durationLabel}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--ink-muted)]">Exertion / Use</span>
                <span className="text-right font-mono-num">
                  {result.exertionCost === 0 ? '0 (Constant)' : `${result.exertionCost} Exert`}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--ink-muted)]">Base Diff</span>
                <span className="text-right font-mono-num">
                  Diff {result.difficulty} ({result.typeDef.defaultAttr})
                </span>
              </div>
            </div>

            {/* SP Breakdown Ledger */}
            <div className="border-t border-[var(--border-line)] pt-2 space-y-1 text-[11px]">
              <div className="font-semibold text-[var(--ink-muted)] uppercase text-[10px]">SP Ledger</div>
              {result.categorySpBreakdown.map((c) => (
                <div key={c.label} className="flex justify-between gap-2 font-mono-num">
                  <span className="font-sans text-[var(--ink-muted)]">
                    {c.label}: {c.choice}
                  </span>
                  <span>+{c.sp}</span>
                </div>
              ))}
              {result.multiplesSp > 0 && (
                <div className="flex justify-between gap-2 font-mono-num text-[var(--accent)]">
                  <span className="font-sans">Multiples</span>
                  <span>+{result.multiplesSp}</span>
                </div>
              )}
              {result.enhancementsSp > 0 && (
                <div className="flex justify-between gap-2 font-mono-num text-[var(--accent)]">
                  <span className="font-sans">Enhancements</span>
                  <span>+{result.enhancementsSp}</span>
                </div>
              )}
              {result.limitationsSp > 0 && (
                <div className="flex justify-between gap-2 font-mono-num text-[var(--ok)]">
                  <span className="font-sans">Limitations</span>
                  <span>−{result.limitationsSp}</span>
                </div>
              )}
              <div className="flex justify-between gap-2 font-mono-num font-bold border-t border-[var(--border-line)] pt-1 text-xs">
                <span className="font-sans">Final Power Cost</span>
                <span className="text-[var(--accent)]">
                  {result.finalApCost > 0 ? `${result.finalApCost} AP / ` : ''}
                  {result.finalSpCost} SP
                </span>
              </div>
            </div>

            {/* Library Save Buttons (Powers Forge Mode) */}
            {onSaveToLibrary && (
              <div className="space-y-1.5 pt-2 border-t border-[var(--border-line)]">
                {editingLibraryBuildName && (
                  <button
                    type="button"
                    onClick={() => onSaveToLibrary(input, result, 'update', isCloudSignedIn ? 'cloud' : 'local')}
                    className="w-full py-2 px-3 bg-[var(--accent)] text-[var(--accent-fg)] font-semibold text-xs hover:opacity-90 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    Update &ldquo;{editingLibraryBuildName}&rdquo; in Library
                  </button>
                )}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSaveToLibrary(input, result, 'new', 'local')}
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
                    onClick={() => onSaveToLibrary(input, result, 'new', 'cloud')}
                    title={isCloudSignedIn ? 'Save new power to Cloud Library' : 'Sign in to save to Cloud Library'}
                    className={`py-2 px-2 text-xs font-semibold flex items-center justify-center gap-1 border ${
                      !isCloudSignedIn
                        ? 'bg-[var(--bg-well)] text-[var(--ink-muted)] border-[var(--border-line)] opacity-50 cursor-not-allowed'
                        : !editingLibraryBuildName
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)] hover:opacity-90 cursor-pointer'
                          : 'bg-[var(--bg-well)] text-[var(--accent)] border-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer'
                    }`}
                  >
                    <Cloud className="w-3.5 h-3.5" /> Save Cloud
                  </button>
                </div>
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
    </div>
  );
};
