import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Plus, Sliders } from 'lucide-react';
import {
  CHAR_ATTR_KEYS,
  CORPS_ATTR_ASPECT_GROUPS,
  CharAttrKey,
  TRAIT_MOD_TARGET_META,
  TraitModDamageType,
  TraitModEvalContext,
  TraitModTarget,
  TraitModValueMode,
  TraitStatModifier,
  formatTraitModChip,
  getParentAttrForTarget,
  isCustomCorpsAspectTarget,
  resolveTraitModifierDelta,
} from '../engine/characterMath';
import {
  ST_ATTR_ASPECT_GROUPS,
  ST_ATTR_KEYS,
  getSTParentAttrForTarget,
} from '../engine/spacetimeMath';
import { CompactNumInput } from './FormFields';

interface AttributeAspectPickerProps {
  system?: 'corps' | 'spacetime';
  defaultDelta?: number;
  accentColor?: string;
  title?: string;
  compact?: boolean;
  charAttrs?: Partial<Record<CharAttrKey, number>>;
  powerEffectivePow?: number;
  showEffectivePowOption?: boolean;
  onAdd: (payload: {
    target: string;
    delta: number;
    customLabel?: string;
    allowForSkills?: boolean;
    valueMode?: TraitModValueMode;
    sign?: 1 | -1;
    attrRef?: CharAttrKey;
    offset?: number;
    damageType?: TraitModDamageType;
    customUnit?: string;
  }) => void;
}

const OTHER_CORPS_GROUPS = [
  'Body & Mobility',
  'Combat & Defense',
  'Armor & Soak',
  'Points & Wealth',
] as const;

export const AttributeAspectPicker: React.FC<AttributeAspectPickerProps> = ({
  system = 'corps',
  defaultDelta = 1,
  accentColor = 'var(--accent)',
  title,
  compact = false,
  charAttrs,
  powerEffectivePow,
  showEffectivePowOption = false,
  onAdd,
}) => {
  const isSt = system === 'spacetime';
  const [selectedAttr, setSelectedAttr] = useState<string>(isSt ? ST_ATTR_KEYS[0] : 'STR');
  const [selectedTarget, setSelectedTarget] = useState<string>(isSt ? ST_ATTR_KEYS[0] : 'STR');
  const [delta, setDelta] = useState<number>(defaultDelta);
  const [customLabel, setCustomLabel] = useState<string>('');
  const [customUnit, setCustomUnit] = useState<string>('');
  const [damageType, setDamageType] = useState<TraitModDamageType>('LT');
  const [allowForSkills, setAllowForSkills] = useState<boolean>(true);
  const [showOther, setShowOther] = useState<boolean>(false);

  // Dynamic formula state (CORPS only)
  const [valueMode, setValueMode] = useState<TraitModValueMode>('fixed');
  const [sign, setSign] = useState<1 | -1>(defaultDelta < 0 ? -1 : 1);
  const [attrRef, setAttrRef] = useState<CharAttrKey>('POW');
  const [offset, setOffset] = useState<number>(0);

  useEffect(() => {
    setDelta(defaultDelta);
    setSign(defaultDelta < 0 ? -1 : 1);
  }, [defaultDelta]);

  const evalCtx = useMemo<TraitModEvalContext>(
    () => ({ attrs: charAttrs, powerEffectivePow }),
    [charAttrs, powerEffectivePow],
  );

  const attrKeys = isSt ? (ST_ATTR_KEYS as readonly string[]) : (CHAR_ATTR_KEYS as readonly string[]);

  const activeGroup = useMemo(() => {
    if (isSt) {
      return ST_ATTR_ASPECT_GROUPS.find((g) => g.attr === selectedAttr) || ST_ATTR_ASPECT_GROUPS[0];
    }
    return CORPS_ATTR_ASPECT_GROUPS.find((g) => g.attr === selectedAttr) || null;
  }, [isSt, selectedAttr]);

  const otherCorpsEntries = useMemo(() => {
    if (isSt) return [];
    const grouped: { group: string; items: { key: TraitModTarget; label: string; shortLabel: string }[] }[] = [];
    for (const grp of OTHER_CORPS_GROUPS) {
      const items = TRAIT_MOD_TARGET_META
        .filter((m) => m.group === grp)
        .map((m) => ({
          key: m.target,
          label: m.label,
          shortLabel: m.shortLabel || m.label,
        }));
      if (items.length > 0) grouped.push({ group: grp, items });
    }
    return grouped;
  }, [isSt]);

  const handleSelectAttrTab = (tab: string) => {
    setSelectedAttr(tab);
    if (tab === 'OTHER') {
      setShowOther(true);
      setSelectedTarget('movement');
    } else if (tab === 'CUSTOM') {
      setShowOther(false);
      setSelectedTarget('custom_attack');
    } else {
      setShowOther(false);
      setSelectedTarget(tab);
    }
  };

  const isCustomAspect = isSt
    ? selectedTarget.endsWith('_custom')
    : isCustomCorpsAspectTarget(selectedTarget as TraitModTarget);

  const isCustomAttack = !isSt && selectedTarget === 'custom_attack';
  const isCustomStat = !isSt && selectedTarget === 'custom_stat';
  const isCustomEntry = isCustomAttack || isCustomStat;

  const isAspectOfAttr = isSt
    ? Boolean(getSTParentAttrForTarget(selectedTarget as any))
    : Boolean(getParentAttrForTarget(selectedTarget as TraitModTarget));

  const draftMod = useMemo<TraitStatModifier>(() => {
    const base: TraitStatModifier = {
      id: 'draft',
      target: selectedTarget as TraitModTarget,
      delta,
      customLabel: customLabel.trim() || undefined,
      allowForSkills: isAspectOfAttr ? allowForSkills : undefined,
      valueMode: isSt ? 'fixed' : valueMode,
      sign: !isSt && valueMode !== 'fixed' ? sign : undefined,
      attrRef: !isSt && (valueMode === 'attr' || valueMode === 'apt') ? attrRef : undefined,
      offset: !isSt && valueMode !== 'fixed' ? offset : undefined,
      damageType: isCustomAttack ? damageType : undefined,
      customUnit: isCustomStat && customUnit.trim() ? customUnit.trim() : undefined,
    };
    return base;
  }, [
    selectedTarget,
    delta,
    customLabel,
    isAspectOfAttr,
    allowForSkills,
    isSt,
    valueMode,
    sign,
    attrRef,
    offset,
    isCustomAttack,
    damageType,
    isCustomStat,
    customUnit,
  ]);

  const resolvedDynamicVal = useMemo(() => {
    if (isSt || valueMode === 'fixed') return delta;
    return resolveTraitModifierDelta(draftMod, evalCtx);
  }, [isSt, valueMode, delta, draftMod, evalCtx]);

  const canAdd = useMemo(() => {
    if ((isCustomAspect || isCustomEntry) && !customLabel.trim()) return false;
    if (!isSt && valueMode !== 'fixed') return true;
    if (isCustomEntry) return Number.isFinite(delta);
    return Number.isFinite(delta) && delta !== 0;
  }, [isCustomAspect, isCustomEntry, customLabel, isSt, valueMode, delta]);

  const previewText = useMemo(() => {
    if (isSt) {
      const signStr = delta >= 0 ? `+${delta}` : `${delta}`;
      const lbl = customLabel.trim()
        ? customLabel.trim()
        : activeGroup?.options.find((a) => a.target === selectedTarget)?.label || selectedTarget;
      return `${signStr} ${lbl}`;
    }
    return formatTraitModChip(draftMod, evalCtx);
  }, [isSt, delta, customLabel, activeGroup, selectedTarget, draftMod, evalCtx]);

  const handleAdd = () => {
    if (!canAdd) return;
    const isDynamic = !isSt && valueMode !== 'fixed';
    onAdd({
      target: selectedTarget,
      delta: isDynamic ? resolvedDynamicVal : delta,
      customLabel: customLabel.trim() || undefined,
      allowForSkills: isAspectOfAttr ? allowForSkills : undefined,
      valueMode: isDynamic ? valueMode : undefined,
      sign: isDynamic ? sign : undefined,
      attrRef: isDynamic && (valueMode === 'attr' || valueMode === 'apt') ? attrRef : undefined,
      offset: isDynamic ? offset : undefined,
      damageType: isCustomAttack ? damageType : undefined,
      customUnit: isCustomStat && customUnit.trim() ? customUnit.trim() : undefined,
    });
    setCustomLabel('');
    setCustomUnit('');
  };

  return (
    <div
      className="rounded border p-2.5 space-y-2.5"
      style={{
        borderColor: 'var(--border-line)',
        background: 'var(--bg-well)',
      }}
    >
      {title && (
        <div className="flex items-center justify-between gap-2">
          <span
            className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5"
            style={{ color: 'var(--ink-muted)' }}
          >
            <Sliders size={12} style={{ color: accentColor }} />
            {title}
          </span>
          <span className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
            Select attribute, aspect, or custom stat
          </span>
        </div>
      )}

      {/* Attribute / Category Tab Strip */}
      <div className="flex flex-wrap items-center gap-1">
        {attrKeys.map((ak) => {
          const isActive = selectedAttr === ak;
          const displayAk = ak;
          return (
            <button
              key={ak}
              type="button"
              onClick={() => handleSelectAttrTab(ak)}
              className="px-2 py-1 text-[11px] font-bold rounded border transition-colors"
              style={{
                background: isActive ? accentColor : 'var(--bg-surface)',
                color: isActive ? '#ffffff' : 'var(--ink-main)',
                borderColor: isActive ? accentColor : 'var(--border-line)',
              }}
            >
              {displayAk}
            </button>
          );
        })}
        {!isSt && (
          <>
            <button
              type="button"
              onClick={() => handleSelectAttrTab('OTHER')}
              className="px-2 py-1 text-[11px] font-semibold rounded border transition-colors flex items-center gap-1"
              style={{
                background: selectedAttr === 'OTHER' ? accentColor : 'var(--bg-surface)',
                color: selectedAttr === 'OTHER' ? '#ffffff' : 'var(--ink-muted)',
                borderColor: selectedAttr === 'OTHER' ? accentColor : 'var(--border-line)',
              }}
            >
              Other Stats (Move / Soak / Combat)
              {showOther ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
            </button>
            <button
              type="button"
              onClick={() => handleSelectAttrTab('CUSTOM')}
              className="px-2 py-1 text-[11px] font-semibold rounded border transition-colors"
              style={{
                background: selectedAttr === 'CUSTOM' ? accentColor : 'var(--bg-surface)',
                color: selectedAttr === 'CUSTOM' ? '#ffffff' : 'var(--ink-muted)',
                borderColor: selectedAttr === 'CUSTOM' ? accentColor : 'var(--border-line)',
              }}
            >
              Custom Attack / Stat
            </button>
          </>
        )}
      </div>

      {/* Aspect / Target Selector Area */}
      {selectedAttr === 'CUSTOM' && !isSt ? (
        <div
          className="rounded border p-2.5 space-y-2"
          style={{ borderColor: 'var(--border-line)', background: 'var(--bg-surface)' }}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedTarget('custom_attack')}
              className="px-2.5 py-1 text-[11px] font-semibold rounded border transition-colors"
              style={{
                background: isCustomAttack ? accentColor : 'var(--bg-well)',
                color: isCustomAttack ? '#ffffff' : 'var(--ink-main)',
                borderColor: isCustomAttack ? accentColor : 'var(--border-line)',
              }}
            >
              Custom Attack (DV)
            </button>
            <button
              type="button"
              onClick={() => setSelectedTarget('custom_stat')}
              className="px-2.5 py-1 text-[11px] font-semibold rounded border transition-colors"
              style={{
                background: isCustomStat ? accentColor : 'var(--bg-well)',
                color: isCustomStat ? '#ffffff' : 'var(--ink-main)',
                borderColor: isCustomStat ? accentColor : 'var(--border-line)',
              }}
            >
              Custom Stat / Ability
            </button>
          </div>

          {isCustomAttack ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-semibold uppercase tracking-wide mb-0.5" style={{ color: 'var(--ink-muted)' }}>
                  Attack Name *
                </label>
                <input
                  type="text"
                  value={customLabel}
                  onChange={(e) => setCustomLabel(e.target.value)}
                  placeholder="e.g. Claws, Flame Breath, Tail Swipe"
                  className="w-full px-2 py-1 text-xs rounded border"
                  style={{
                    background: 'var(--bg-surface)',
                    borderColor: 'var(--border-line)',
                    color: 'var(--ink-main)',
                  }}
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wide mb-0.5" style={{ color: 'var(--ink-muted)' }}>
                  Damage Type
                </label>
                <select
                  value={damageType}
                  onChange={(e) => setDamageType(e.target.value as TraitModDamageType)}
                  className="w-full px-2 py-1 text-xs rounded border"
                  style={{
                    background: 'var(--bg-surface)',
                    borderColor: 'var(--border-line)',
                    color: 'var(--ink-main)',
                  }}
                >
                  <option value="LT">Lethal (LT)</option>
                  <option value="NL">Non-Lethal (NL)</option>
                  <option value="Comb">Combination (Comb)</option>
                </select>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-semibold uppercase tracking-wide mb-0.5" style={{ color: 'var(--ink-muted)' }}>
                  Stat / Ability Name *
                </label>
                <input
                  type="text"
                  value={customLabel}
                  onChange={(e) => setCustomLabel(e.target.value)}
                  placeholder="e.g. Flight Speed, Darkvision, Swim"
                  className="w-full px-2 py-1 text-xs rounded border"
                  style={{
                    background: 'var(--bg-surface)',
                    borderColor: 'var(--border-line)',
                    color: 'var(--ink-main)',
                  }}
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wide mb-0.5" style={{ color: 'var(--ink-muted)' }}>
                  Unit (optional)
                </label>
                <input
                  type="text"
                  value={customUnit}
                  onChange={(e) => setCustomUnit(e.target.value)}
                  placeholder="e.g. m/s, AV, km"
                  className="w-full px-2 py-1 text-xs rounded border"
                  style={{
                    background: 'var(--bg-surface)',
                    borderColor: 'var(--border-line)',
                    color: 'var(--ink-main)',
                  }}
                />
              </div>
            </div>
          )}
        </div>
      ) : selectedAttr === 'OTHER' && !isSt ? (
        <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
          {otherCorpsEntries.map((grp) => (
            <div key={grp.group} className="space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
                {grp.group}
              </div>
              <div className="flex flex-wrap gap-1">
                {grp.items.map((item) => {
                  const active = selectedTarget === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setSelectedTarget(item.key)}
                      className="px-2 py-0.5 text-[11px] rounded border transition-colors"
                      style={{
                        background: active ? accentColor : 'var(--bg-surface)',
                        color: active ? '#ffffff' : 'var(--ink-main)',
                        borderColor: active ? accentColor : 'var(--border-line)',
                      }}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        activeGroup && (
          <div className="space-y-1.5">
            <div className="flex flex-wrap gap-1">
              {activeGroup.options.map((opt) => {
                const active = selectedTarget === opt.target;
                const isWhole = Boolean(opt.isFull || opt.target === activeGroup.attr);
                return (
                  <button
                    key={opt.target}
                    type="button"
                    onClick={() => setSelectedTarget(opt.target)}
                    className={`px-2 py-0.5 text-[11px] rounded border transition-colors ${isWhole ? 'font-bold' : 'font-medium'}`}
                    style={{
                      background: active ? accentColor : 'var(--bg-surface)',
                      color: active ? '#ffffff' : 'var(--ink-main)',
                      borderColor: active ? accentColor : 'var(--border-line)',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )
      )}

      {/* Custom Aspect Name / Skill-Link Controls (when targeting an aspect of an attribute) */}
      {!isCustomEntry && (isCustomAspect || isAspectOfAttr) && (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          {isCustomAspect && (
            <input
              type="text"
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              placeholder="Custom aspect name (e.g. Night Vision, Grip STR)..."
              className="flex-1 min-w-[180px] px-2 py-1 text-xs rounded border"
              style={{
                background: 'var(--bg-surface)',
                borderColor: 'var(--border-line)',
                color: 'var(--ink-main)',
              }}
            />
          )}
          {isAspectOfAttr && (
            <label
              className="flex items-center gap-1.5 text-[11px] cursor-pointer select-none"
              style={{ color: 'var(--ink-muted)' }}
              title="When checked, skills tied to this attribute can select this aspect bonus on the sheet."
            >
              <input
                type="checkbox"
                checked={allowForSkills}
                onChange={(e) => setAllowForSkills(e.target.checked)}
                className="rounded"
              />
              Selectable for Skills
            </label>
          )}
        </div>
      )}

      {/* Value Mode Selector (CORPS only) */}
      {!isSt && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="text-[10px] font-bold uppercase tracking-wider mr-0.5" style={{ color: 'var(--ink-muted)' }}>
            Value:
          </span>
          {(
            [
              { id: 'fixed', label: 'Fixed' },
              { id: 'attr', label: 'Attribute' },
              { id: 'apt', label: 'Aptitude' },
              ...(showEffectivePowOption ? [{ id: 'power_pow', label: 'Eff. POW' }] : []),
            ] as { id: TraitModValueMode; label: string }[]
          ).map((modeOpt) => {
            const active = valueMode === modeOpt.id;
            return (
              <button
                key={modeOpt.id}
                type="button"
                onClick={() => setValueMode(modeOpt.id)}
                className="px-2 py-0.5 text-[11px] font-semibold rounded border transition-colors"
                style={{
                  background: active ? accentColor : 'var(--bg-surface)',
                  color: active ? '#ffffff' : 'var(--ink-muted)',
                  borderColor: active ? accentColor : 'var(--border-line)',
                }}
              >
                {modeOpt.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Value Input Row + Add Button */}
      <div className={`flex flex-wrap items-center justify-between gap-2 ${compact ? 'pt-0.5' : 'pt-1'}`}>
        {isSt || valueMode === 'fixed' ? (
          <div className="flex flex-wrap items-center gap-1">
            {[-2, -1, 1, 2, 3].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setDelta(preset)}
                className="px-1.5 py-0.5 text-[11px] font-mono-num rounded border transition-colors"
                style={{
                  background: delta === preset ? accentColor : 'var(--bg-surface)',
                  color: delta === preset ? '#ffffff' : 'var(--ink-main)',
                  borderColor: delta === preset ? accentColor : 'var(--border-line)',
                }}
              >
                {preset > 0 ? `+${preset}` : preset}
              </button>
            ))}
            <CompactNumInput
              value={delta}
              onChange={(v) => setDelta(v)}
              allowFloat
              ariaLabel="Attribute aspect modifier value"
              className="w-16 text-center text-xs font-mono-num px-1.5 py-0.5 rounded border"
            />
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSign((s) => (s === 1 ? -1 : 1))}
              className="w-7 h-6 flex items-center justify-center text-xs font-bold font-mono-num rounded border transition-colors"
              style={{
                background: 'var(--bg-surface)',
                borderColor: 'var(--border-line)',
                color: sign === 1 ? 'var(--accent)' : 'var(--danger)',
              }}
              title="Toggle add (+) or subtract (−)"
            >
              {sign === 1 ? '+' : '−'}
            </button>

            {valueMode !== 'power_pow' ? (
              <select
                value={attrRef}
                onChange={(e) => setAttrRef(e.target.value as CharAttrKey)}
                className="px-2 py-0.5 text-xs font-semibold rounded border"
                style={{
                  background: 'var(--bg-surface)',
                  borderColor: 'var(--border-line)',
                  color: 'var(--ink-main)',
                }}
              >
                {CHAR_ATTR_KEYS.map((ak) => {
                  const val = charAttrs?.[ak];
                  const shown =
                    val !== undefined
                      ? valueMode === 'apt'
                        ? ` (${Math.round(val / 4)})`
                        : ` (${val})`
                      : '';
                  return (
                    <option key={ak} value={ak}>
                      {valueMode === 'apt' ? `${ak} Apt${shown}` : `${ak}${shown}`}
                    </option>
                  );
                })}
              </select>
            ) : (
              <span
                className="px-2 py-0.5 text-xs font-semibold rounded border font-mono-num"
                style={{
                  background: 'var(--bg-surface)',
                  borderColor: 'var(--border-line)',
                  color: 'var(--ink-main)',
                }}
              >
                Eff. POW{powerEffectivePow !== undefined ? ` (${powerEffectivePow})` : ''}
              </span>
            )}

            <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              Offset
            </span>
            <CompactNumInput
              value={offset}
              onChange={(v) => setOffset(v)}
              allowFloat
              ariaLabel="Formula offset"
              className="w-14 text-center text-xs font-mono-num px-1.5 py-0.5 rounded border"
            />
            <span
              className="text-xs font-bold font-mono-num px-1.5 py-0.5 rounded border"
              style={{
                background: 'var(--bg-surface)',
                borderColor: 'var(--border-line)',
                color: 'var(--ink-main)',
              }}
            >
              = {resolvedDynamicVal >= 0 ? `+${resolvedDynamicVal}` : resolvedDynamicVal}
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={handleAdd}
          disabled={!canAdd}
          className="px-2.5 py-1 text-xs font-semibold rounded flex items-center gap-1 transition-opacity disabled:opacity-40"
          style={{
            background: accentColor,
            color: '#ffffff',
          }}
        >
          <Plus size={13} />
          Add ({previewText})
        </button>
      </div>
    </div>
  );
};
