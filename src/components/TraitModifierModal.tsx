import React, { useEffect, useMemo, useState } from 'react';
import { Palette, Plus, Sliders, Trash2, X } from 'lucide-react';
import {
  DEFAULT_TRAIT_HIGHLIGHT_COLOR,
  TRAIT_MOD_TARGET_META,
  TraitModTarget,
  TraitStatModifier,
  getParentAttrForTarget,
} from '../engine/characterMath';
import { CompactNumInput } from './FormFields';
import { backdropDismissProps } from '../utils/modalBackdrop';

export interface ModifiableTraitLike {
  id: string;
  name: string;
  modifiers?: TraitStatModifier[];
  highlightColor?: string;
}

interface TraitModifierModalProps {
  open: boolean;
  trait: ModifiableTraitLike | null;
  kindLabel: 'Advantage' | 'Disadvantage' | 'Power';
  onSave: (modifiers: TraitStatModifier[], highlightColor: string) => void;
  onClose: () => void;
}

const HIGH_CONTRAST_SWATCHES: { hex: string; name: string }[] = [
  { hex: '#16a34a', name: 'Emerald Green (Default)' },
  { hex: '#22c55e', name: 'Bright Green' },
  { hex: '#0ea5e9', name: 'Sky Blue' },
  { hex: '#8b5cf6', name: 'Violet' },
  { hex: '#d97706', name: 'Amber Gold' },
  { hex: '#dc2626', name: 'Crimson Red' },
  { hex: '#db2777', name: 'Magenta' },
  { hex: '#0d9488', name: 'Teal' },
];

export const TraitModifierModal: React.FC<TraitModifierModalProps> = ({
  open,
  trait,
  kindLabel,
  onSave,
  onClose,
}) => {
  const [modifiers, setModifiers] = useState<TraitStatModifier[]>([]);
  const [color, setColor] = useState<string>(DEFAULT_TRAIT_HIGHLIGHT_COLOR);
  const [newTarget, setNewTarget] = useState<TraitModTarget>('STR');
  const [newDelta, setNewDelta] = useState<number>(1);
  const [newCustomLabel, setNewCustomLabel] = useState<string>('');

  useEffect(() => {
    if (open && trait) {
      setModifiers(
        Array.isArray(trait.modifiers)
          ? trait.modifiers.map((m) => ({
              ...m,
              target: (m.target as string) === 'HLT_movement' ? ('HLT_exertion' as TraitModTarget) : m.target,
            }))
          : []
      );
      setColor(
        trait.highlightColor ||
          (kindLabel === 'Power' ? '#8b5cf6' : DEFAULT_TRAIT_HIGHLIGHT_COLOR)
      );
      setNewTarget('STR');
      setNewDelta(kindLabel === 'Disadvantage' ? -1 : 1);
      setNewCustomLabel('');
    }
  }, [open, trait, kindLabel]);

  const groupedTargets = useMemo(() => {
    const groups = new Map<string, typeof TRAIT_MOD_TARGET_META>();
    for (const item of TRAIT_MOD_TARGET_META) {
      const list = groups.get(item.group) || [];
      list.push(item);
      groups.set(item.group, list);
    }
    return Array.from(groups.entries());
  }, []);

  if (!open || !trait) return null;

  const newTargetParentAttr = getParentAttrForTarget(newTarget);

  const addModifier = () => {
    const d = Number(newDelta);
    if (!Number.isFinite(d) || d === 0) return;
    setModifiers((prev) => [
      ...prev,
      {
        id: `tm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        target: newTarget,
        delta: d,
        customLabel: newCustomLabel.trim() || undefined,
        allowForSkills: newTargetParentAttr ? true : undefined,
      },
    ]);
    setNewCustomLabel('');
  };

  const updateModifier = (id: string, patch: Partial<TraitStatModifier>) => {
    setModifiers((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  };

  const removeModifier = (id: string) => {
    setModifiers((prev) => prev.filter((m) => m.id !== id));
  };

  const handleSave = () => {
    const clean = modifiers
      .filter((m) => Number.isFinite(m.delta) && m.delta !== 0)
      .map((m) => ({
        ...m,
        customLabel: m.customLabel?.trim() || undefined,
      }));
    onSave(clean, color || DEFAULT_TRAIT_HIGHLIGHT_COLOR);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label={`Stat Modifiers for ${trait.name}`}
      {...backdropDismissProps(onClose)}
    >
      <div
        className="w-full max-w-xl border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] shadow-2xl flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-2.5 border-b border-[var(--border-strong)] bg-[var(--bg-canvas)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Sliders className="w-4 h-4 shrink-0" style={{ color }} />
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[var(--ink-main)] truncate">
                {trait.name || `Unnamed ${kindLabel}`}
              </h3>
              <p className="text-[11px] text-[var(--ink-muted)]">
                {kindLabel === 'Power'
                  ? 'Attach attribute, aspect, armor, or movement boosts from this Power (raising Aptitude automatically boosts linked skills)'
                  : 'Attach stat & named attribute aspect modifiers shown in the Attributes window & across the sheet'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close trait modifiers"
            className="p-1 border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto text-xs">
          {/* Highlight Color Picker */}
          <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                <Palette className="w-3.5 h-3.5" /> Sheet Highlight Color
              </span>
              <span
                className="px-2 py-0.5 text-[11px] font-mono-num font-bold border"
                style={{
                  color,
                  borderColor: color,
                  backgroundColor: `${color}1a`,
                }}
              >
                Sample Modified Stat (+2)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {HIGH_CONTRAST_SWATCHES.map((s) => {
                const selected = color.toLowerCase() === s.hex.toLowerCase();
                return (
                  <button
                    key={s.hex}
                    type="button"
                    title={s.name}
                    onClick={() => setColor(s.hex)}
                    className={`w-6 h-6 border-2 cursor-pointer transition-transform ${
                      selected ? 'scale-110 border-[var(--ink-main)]' : 'border-[var(--border-line)]'
                    }`}
                    style={{ backgroundColor: s.hex }}
                  />
                );
              })}
              <label className="inline-flex items-center gap-1.5 px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[11px] text-[var(--ink-muted)] cursor-pointer ml-auto">
                <span>Custom</span>
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="w-5 h-5 border-0 bg-transparent cursor-pointer p-0"
                />
              </label>
            </div>
          </div>

          {/* Add New Modifier Row */}
          <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
              Add Stat or Named Attribute Attachment
            </div>
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
              <select
                value={newTarget}
                onChange={(e) => setNewTarget(e.target.value as TraitModTarget)}
                className="flex-1 min-w-[180px] px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
              >
                {groupedTargets.map(([group, items]) => (
                  <optgroup key={group} label={group}>
                    {items.map((it) => (
                      <option key={it.target} value={it.target}>
                        {it.label}
                        {it.unit ? ` (${it.unit})` : ''}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <CompactNumInput
                allowFloat
                value={newDelta}
                onChange={(n) => setNewDelta(n)}
                placeholder="+/-"
                className="w-20 px-2 py-1.5 text-xs font-mono-num text-center border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
              />
              <button
                type="button"
                onClick={addModifier}
                disabled={!Number.isFinite(newDelta) || newDelta === 0}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer disabled:opacity-40 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
            {newTargetParentAttr && (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newCustomLabel}
                  onChange={(e) => setNewCustomLabel(e.target.value)}
                  placeholder={`Custom name in ${newTargetParentAttr} window (e.g. "Sprint Legs", "Cyber Arms", "Deduction")`}
                  className="flex-1 px-2 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                />
              </div>
            )}
          </div>

          {/* Active Modifiers List */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
              Active Modifiers ({modifiers.length})
            </div>
            {modifiers.length === 0 ? (
              <div className="border border-dashed border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 text-center text-[11px] text-[var(--ink-muted)]">
                No stat modifiers attached yet. Pick a full Attribute, a named Attribute Aspect (e.g. Lifting, Arms Only, Damage Only, Cognitive AWR, Movement HLT), Movement, Soak/B.T., or Combat stat above and click Add.
              </div>
            ) : (
              <div className="space-y-1.5">
                {modifiers.map((mod) => {
                  const meta = TRAIT_MOD_TARGET_META.find((t) => t.target === mod.target);
                  const parentAttr = getParentAttrForTarget(mod.target);
                  return (
                    <div
                      key={mod.id}
                      className="px-2.5 py-2 border border-[var(--border-line)] bg-[var(--bg-canvas)] space-y-1.5"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2 h-2 shrink-0"
                          style={{ backgroundColor: color }}
                        />
                        <select
                          value={mod.target}
                          onChange={(e) =>
                            updateModifier(mod.id, { target: e.target.value as TraitModTarget })
                          }
                          className="flex-1 min-w-0 px-1.5 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                        >
                          {groupedTargets.map(([group, items]) => (
                            <optgroup key={group} label={group}>
                              {items.map((it) => (
                                <option key={it.target} value={it.target}>
                                  {it.label}
                                </option>
                              ))}
                            </optgroup>
                          ))}
                        </select>
                        <CompactNumInput
                          allowFloat
                          value={mod.delta}
                          onChange={(n) => updateModifier(mod.id, { delta: n })}
                          className="w-20 px-1.5 py-1 text-xs font-mono-num text-center border border-[var(--border-line)] bg-[var(--bg-surface)]"
                          style={{ color, fontWeight: 700 }}
                        />
                        {meta?.unit && (
                          <span className="text-[10px] font-mono-num text-[var(--ink-muted)] w-8">
                            {meta.unit}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => removeModifier(mod.id)}
                          title="Remove modifier"
                          className="p-1 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {parentAttr && (
                        <div className="flex flex-wrap items-center gap-2 pl-4">
                          <input
                            type="text"
                            value={mod.customLabel || ''}
                            onChange={(e) => updateModifier(mod.id, { customLabel: e.target.value })}
                            placeholder={`Custom label (default: ${meta?.shortLabel || meta?.label})`}
                            className="flex-1 min-w-[160px] px-2 py-0.5 text-[11px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                          />
                          <label className="inline-flex items-center gap-1 text-[10.5px] text-[var(--ink-muted)] cursor-pointer select-none shrink-0">
                            <input
                              type="checkbox"
                              checked={mod.allowForSkills !== false}
                              onChange={(e) => updateModifier(mod.id, { allowForSkills: e.target.checked })}
                              className="accent-[var(--accent)]"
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
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 border-t border-[var(--border-line)] bg-[var(--bg-canvas)] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-3.5 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
          >
            Apply Modifiers
          </button>
        </div>
      </div>
    </div>
  );
};
