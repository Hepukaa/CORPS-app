import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Plus, Sliders } from 'lucide-react';
import {
  CHAR_ATTR_KEYS,
  CORPS_ATTR_ASPECT_GROUPS,
  CharAttrKey,
  TRAIT_MOD_TARGET_META,
  TraitModTarget,
  getParentAttrForTarget,
  isCustomCorpsAspectTarget,
} from '../engine/characterMath';
import {
  ST_ATTR_ASPECT_GROUPS,
  ST_ATTR_KEYS,
  STAttrKey,
  getSTParentAttrForTarget,
} from '../engine/spacetimeMath';
import { CompactNumInput } from './FormFields';

interface AttributeAspectPickerProps {
  system?: 'corps' | 'spacetime';
  defaultDelta?: number;
  accentColor?: string;
  title?: string;
  compact?: boolean;
  onAdd: (payload: {
    target: string;
    delta: number;
    customLabel?: string;
    allowForSkills?: boolean;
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
  accentColor,
  title = 'Pick Attribute, Aspect, or Stat Modifier',
  compact = false,
  onAdd,
}) => {
  const [selectedPanel, setSelectedPanel] = useState<string>('STR');
  const [selectedTarget, setSelectedTarget] = useState<string>('STR');
  const [delta, setDelta] = useState<number>(defaultDelta);
  const [customLabel, setCustomLabel] = useState<string>('');
  const [allowForSkills, setAllowForSkills] = useState<boolean>(true);
  const [expanded, setExpanded] = useState<boolean>(true);

  useEffect(() => {
    setDelta(defaultDelta);
  }, [defaultDelta]);

  const otherTargetsByGroup = useMemo(() => {
    const groups = new Map<string, typeof TRAIT_MOD_TARGET_META>();
    for (const grpName of OTHER_CORPS_GROUPS) {
      const items = TRAIT_MOD_TARGET_META.filter((m) => m.group === grpName);
      if (items.length > 0) groups.set(grpName, items);
    }
    return Array.from(groups.entries());
  }, []);

  const currentCorpsGroup = useMemo(() => {
    if (system !== 'corps' || selectedPanel === 'OTHER') return null;
    return (
      CORPS_ATTR_ASPECT_GROUPS.find((g) => g.attr === (selectedPanel as CharAttrKey)) ||
      CORPS_ATTR_ASPECT_GROUPS[0]
    );
  }, [system, selectedPanel]);

  const currentStGroup = useMemo(() => {
    if (system !== 'spacetime') return null;
    return (
      ST_ATTR_ASPECT_GROUPS.find((g) => g.attr === (selectedPanel as STAttrKey)) ||
      ST_ATTR_ASPECT_GROUPS[0]
    );
  }, [system, selectedPanel]);

  const isCustomSelected = useMemo(() => {
    return selectedTarget.endsWith('_custom');
  }, [selectedTarget]);

  const activeParentAttr = useMemo(() => {
    if (system === 'spacetime') {
      if (ST_ATTR_KEYS.includes(selectedTarget as STAttrKey)) return selectedTarget;
      return getSTParentAttrForTarget(selectedTarget);
    }
    if (CHAR_ATTR_KEYS.includes(selectedTarget as CharAttrKey)) return selectedTarget;
    return getParentAttrForTarget(selectedTarget as TraitModTarget);
  }, [system, selectedTarget]);

  const isSpecificAspect = useMemo(() => {
    if (system === 'spacetime') {
      return Boolean(getSTParentAttrForTarget(selectedTarget));
    }
    return Boolean(getParentAttrForTarget(selectedTarget as TraitModTarget));
  }, [system, selectedTarget]);

  const previewLabel = useMemo(() => {
    const signStr = delta >= 0 ? `+${delta}` : `${delta}`;
    if (system === 'spacetime') {
      const group = ST_ATTR_ASPECT_GROUPS.find(
        (g) => g.attr === (activeParentAttr as STAttrKey)
      );
      const opt = group?.options.find((o) => o.target === selectedTarget);
      if (opt && !opt.isFull) {
        const lbl = customLabel.trim() || (opt.isCustom ? 'Custom Aspect' : opt.label);
        return `${signStr} ${opt.parentAttr} (${lbl})`;
      }
      return `${signStr} ${selectedTarget}`;
    }
    const meta = TRAIT_MOD_TARGET_META.find((t) => t.target === selectedTarget);
    if (meta?.parentAttr) {
      const lbl =
        customLabel.trim() ||
        (isCustomCorpsAspectTarget(meta.target) ? 'Custom Aspect' : meta.shortLabel || meta.label);
      return `${signStr} ${meta.parentAttr} (${lbl})`;
    }
    const unit = meta?.unit ? ` ${meta.unit}` : '';
    return `${signStr}${unit} ${customLabel.trim() || meta?.shortLabel || meta?.label || selectedTarget}`;
  }, [system, delta, activeParentAttr, selectedTarget, customLabel]);

  const handleSelectAttrTab = (attrKey: string) => {
    setSelectedPanel(attrKey);
    setExpanded(true);
    if (attrKey === 'OTHER') {
      setSelectedTarget('movement');
    } else {
      setSelectedTarget(attrKey);
    }
  };

  const handleAddClick = () => {
    const d = Number(delta);
    if (!Number.isFinite(d) || d === 0) return;
    if (isCustomSelected && !customLabel.trim()) return;
    onAdd({
      target: selectedTarget,
      delta: d,
      customLabel: customLabel.trim() || undefined,
      allowForSkills: isSpecificAspect ? allowForSkills : undefined,
    });
    setCustomLabel('');
  };

  const attrTabKeys: string[] =
    system === 'spacetime' ? [...ST_ATTR_KEYS] : [...CHAR_ATTR_KEYS];

  return (
    <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2.5 space-y-2 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
        >
          <Sliders className="w-3.5 h-3.5 text-[var(--accent)]" />
          <span>{title}</span>
          {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>
        <span
          className="px-1.5 py-0.5 text-[10.5px] font-mono-num font-bold border bg-[var(--bg-surface)]"
          style={
            accentColor
              ? { borderColor: accentColor, color: accentColor }
              : { borderColor: 'var(--accent)', color: 'var(--accent)' }
          }
        >
          Preview: {previewLabel}
        </span>
      </div>

      {/* Attribute / Category Selector Tabs */}
      <div className="flex flex-wrap gap-1">
        {attrTabKeys.map((ak) => {
          const isSelected = selectedPanel === ak;
          return (
            <button
              key={ak}
              type="button"
              onClick={() => handleSelectAttrTab(ak)}
              className={`px-2 py-1 text-[11px] font-mono-num font-bold border transition-colors cursor-pointer ${
                isSelected
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)]'
              }`}
            >
              {ak}
            </button>
          );
        })}
        {system === 'corps' && (
          <button
            type="button"
            onClick={() => handleSelectAttrTab('OTHER')}
            className={`px-2 py-1 text-[11px] font-semibold border transition-colors cursor-pointer ${
              selectedPanel === 'OTHER'
                ? 'border-[var(--accent-sec)] bg-[var(--accent-sec)] text-white'
                : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:border-[var(--accent-sec)] hover:text-[var(--ink-main)]'
            }`}
          >
            Other Stats (Move / Soak / Combat)
          </button>
        )}
      </div>

      {/* Expandable Nested Sub-Options */}
      {expanded && (
        <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2 space-y-2">
          {selectedPanel === 'OTHER' && system === 'corps' ? (
            <div className="space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                Non-Attribute Body, Combat, Armor &amp; Wealth Stats
              </div>
              <select
                aria-label="Select non-attribute stat target"
                value={selectedTarget}
                onChange={(e) => setSelectedTarget(e.target.value)}
                className="w-full px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
              >
                {otherTargetsByGroup.map(([grp, items]) => (
                  <optgroup key={grp} label={grp}>
                    {items.map((it) => (
                      <option key={it.target} value={it.target}>
                        {it.label}
                        {it.unit ? ` (${it.unit})` : ''}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-1 text-[10px]">
                <span className="font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  {currentCorpsGroup?.title || currentStGroup?.title} — Sub-Options &amp; Aspects
                </span>
                <span className="text-[var(--ink-muted)]">
                  {isSpecificAspect
                    ? 'Aspect only — base Attribute & Aptitude stay unchanged'
                    : 'Full Attribute — updates base Attribute & Aptitude'}
                </span>
              </div>
              <div className={`grid gap-1 ${compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3'}`}>
                {(currentCorpsGroup?.options || currentStGroup?.options || []).map((opt) => {
                  const active = selectedTarget === opt.target;
                  return (
                    <button
                      key={opt.target}
                      type="button"
                      onClick={() => setSelectedTarget(opt.target)}
                      className={`px-2 py-1 text-left text-[11px] border transition-colors cursor-pointer truncate ${
                        active
                          ? opt.isFull
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-bold'
                            : 'border-[var(--accent-sec)] bg-[var(--accent-sec)] text-white font-semibold'
                          : opt.isFull
                            ? 'border-[var(--border-strong)] bg-[var(--bg-well)] text-[var(--ink-main)] font-semibold hover:border-[var(--accent)]'
                            : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                      }`}
                      title={opt.label}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Custom Aspect Name (always shown for Custom Aspect..., or optional custom rename for any aspect) */}
          {(isSpecificAspect || isCustomSelected) && (
            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--border-line)]">
              <input
                type="text"
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddClick();
                  }
                }}
                placeholder={
                  isCustomSelected
                    ? `Enter custom ${activeParentAttr} aspect name (required, e.g. Left Arm, Night Vision, Cyber Grip)...`
                    : `Optional custom aspect name override in ${activeParentAttr} panel...`
                }
                className={`flex-1 min-w-[200px] px-2 py-1 text-[11px] border bg-[var(--bg-canvas)] text-[var(--ink-main)] ${
                  isCustomSelected && !customLabel.trim()
                    ? 'border-[var(--accent)]'
                    : 'border-[var(--border-line)]'
                }`}
              />
              {system === 'corps' && (
                <label className="inline-flex items-center gap-1 text-[10.5px] text-[var(--ink-muted)] cursor-pointer select-none shrink-0">
                  <input
                    type="checkbox"
                    checked={allowForSkills}
                    onChange={(e) => setAllowForSkills(e.target.checked)}
                    className="accent-[var(--accent)]"
                  />
                  <span>Selectable for Skills</span>
                </label>
              )}
            </div>
          )}

          {/* Delta + Add Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-line)]">
            <div className="flex items-center gap-1.5">
              <span className="text-[10.5px] font-semibold text-[var(--ink-muted)]">Modifier (+/-):</span>
              <div className="flex items-center gap-1">
                {[-2, -1, 1, 2, 3].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDelta(preset)}
                    className={`px-1.5 py-0.5 text-[10.5px] font-mono-num border cursor-pointer ${
                      delta === preset
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-bold'
                        : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                    }`}
                  >
                    {preset > 0 ? `+${preset}` : preset}
                  </button>
                ))}
              </div>
              <CompactNumInput
                allowFloat
                ariaLabel="Attribute aspect modifier value"
                value={delta}
                onChange={(n) => setDelta(n)}
                className="w-16 px-1.5 py-1 text-xs font-mono-num text-center border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
              />
            </div>

            <button
              type="button"
              onClick={handleAddClick}
              disabled={!Number.isFinite(delta) || delta === 0 || (isCustomSelected && !customLabel.trim())}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Attach {previewLabel}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
