import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Palette, Trash2, X, Sliders } from 'lucide-react';
import {
  CHAR_ATTR_KEYS,
  CharAttrKey,
  DEFAULT_TRAIT_HIGHLIGHT_COLOR,
  TRAIT_MOD_TARGET_META,
  TraitModDamageType,
  TraitModEvalContext,
  TraitModTarget,
  TraitModValueMode,
  TraitStatModifier,
  formatTraitModChip,
  getParentAttrForTarget,
  resolveTraitModifierDelta,
} from '../engine/characterMath';
import {
  ST_ATTR_ASPECT_GROUPS,
  STTraitStatModifier,
  formatSTTraitModChip,
  getSTParentAttrForTarget,
} from '../engine/spacetimeMath';
import { CompactNumInput } from './FormFields';
import { AttributeAspectPicker } from './AttributeAspectPicker';
import { backdropDismissProps } from '../utils/modalBackdrop';

export interface ModifiableTraitLike {
  id: string;
  name: string;
  modifiers?: (TraitStatModifier | STTraitStatModifier)[];
  highlightColor?: string;
}

interface TraitModifierModalProps {
  open: boolean;
  trait: ModifiableTraitLike | null;
  kindLabel: 'Advantage' | 'Disadvantage' | 'Power';
  system?: 'corps' | 'spacetime';
  charAttrs?: Partial<Record<CharAttrKey, number>>;
  powerEffectivePow?: number;
  onSave: (modifiers: TraitStatModifier[], highlightColor: string) => void;
  onClose: () => void;
}

const HIGH_CONTRAST_SWATCHES: { color: string; label: string }[] = [
  { color: '#0369a1', label: 'Deep Sky' },
  { color: '#1d4ed8', label: 'Royal Blue' },
  { color: '#6d28d9', label: 'Deep Violet' },
  { color: '#be185d', label: 'Crimson Rose' },
  { color: '#b91c1c', label: 'Signal Red' },
  { color: '#c2410c', label: 'Burnt Orange' },
  { color: '#a16207', label: 'Ochre Gold' },
  { color: '#15803d', label: 'Forest Green' },
  { color: '#0f766e', label: 'Deep Teal' },
  { color: '#334155', label: 'Slate Ink' },
];

const makeModId = () => `tmod_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

type EditableMod = STTraitStatModifier & Partial<Omit<TraitStatModifier, 'id' | 'target' | 'delta'>>;

export const TraitModifierModal: React.FC<TraitModifierModalProps> = ({
  open,
  trait,
  kindLabel,
  system = 'corps',
  charAttrs,
  powerEffectivePow,
  onSave,
  onClose,
}) => {
  const isSt = system === 'spacetime';
  const [mods, setMods] = useState<EditableMod[]>([]);
  const [color, setColor] = useState<string>(DEFAULT_TRAIT_HIGHLIGHT_COLOR);

  const evalCtx = useMemo<TraitModEvalContext>(
    () => ({ attrs: charAttrs, powerEffectivePow }),
    [charAttrs, powerEffectivePow],
  );

  const initSessionKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open || !trait) {
      initSessionKeyRef.current = null;
      return;
    }
    const sessionKey = `${trait.id}:${isSt ? 'st' : 'corps'}`;
    if (initSessionKeyRef.current === sessionKey) return;
    initSessionKeyRef.current = sessionKey;
    const loaded: EditableMod[] = (trait.modifiers || []).map((m) => {
      const migratedTarget =
        !isSt && (m.target as string) === 'HLT_movement' ? 'HLT_exertion' : m.target;
      return {
        ...m,
        id: m.id || makeModId(),
        target: migratedTarget as any,
      };
    });
    setMods(loaded);
    setColor(trait.highlightColor || DEFAULT_TRAIT_HIGHLIGHT_COLOR);
  }, [open, trait, isSt]);

  if (!open || !trait) return null;

  const handleAddModifier = (payload: {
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
  }) => {
    setMods((prev) => [
      ...prev,
      {
        id: makeModId(),
        target: payload.target as any,
        delta: payload.delta,
        customLabel: payload.customLabel,
        allowForSkills: payload.allowForSkills,
        valueMode: payload.valueMode,
        sign: payload.sign,
        attrRef: payload.attrRef,
        offset: payload.offset,
        damageType: payload.damageType,
        customUnit: payload.customUnit,
      },
    ]);
  };

  const updateMod = (index: number, patch: Partial<EditableMod>) => {
    setMods((prev) => prev.map((m, i) => (i === index ? { ...m, ...patch } : m)));
  };

  const removeMod = (index: number) => {
    setMods((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSave = () => {
    if (isSt) {
      const cleaned: STTraitStatModifier[] = mods
        .filter((m) => Number.isFinite(m.delta) && m.delta !== 0)
        .map((m) => ({
          id: m.id || makeModId(),
          target: m.target,
          delta: m.delta,
          ...(m.customLabel?.trim() ? { customLabel: m.customLabel.trim() } : {}),
          ...(m.allowForSkills !== undefined ? { allowForSkills: m.allowForSkills } : {}),
        }));
      onSave(cleaned as unknown as TraitStatModifier[], color);
      onClose();
      return;
    }

    const cleaned: TraitStatModifier[] = mods
      .filter((m) => {
        const isDynamic = Boolean(m.valueMode && m.valueMode !== 'fixed');
        const isCustom = m.target === 'custom_attack' || m.target === 'custom_stat';
        if (isCustom && !m.customLabel?.trim()) return false;
        if (isDynamic) return true;
        if (isCustom) return Number.isFinite(m.delta);
        return Number.isFinite(m.delta) && m.delta !== 0;
      })
      .map((m) => {
        const isDynamic = Boolean(m.valueMode && m.valueMode !== 'fixed');
        const out: TraitStatModifier = {
          id: m.id || makeModId(),
          target: m.target as TraitModTarget,
          delta: isDynamic ? resolveTraitModifierDelta(m as TraitStatModifier, evalCtx) : m.delta,
        };
        if (m.customLabel?.trim()) out.customLabel = m.customLabel.trim();
        if (m.allowForSkills !== undefined) out.allowForSkills = m.allowForSkills;
        if (isDynamic) {
          out.valueMode = m.valueMode;
          out.sign = m.sign ?? (m.delta < 0 ? -1 : 1);
          if (m.valueMode === 'attr' || m.valueMode === 'apt') {
            out.attrRef = m.attrRef || 'POW';
          }
          if (m.offset !== undefined && m.offset !== 0) {
            out.offset = m.offset;
          }
        }
        if (m.target === 'custom_attack') {
          out.damageType = m.damageType || 'LT';
        }
        if (m.target === 'custom_stat' && m.customUnit?.trim()) {
          out.customUnit = m.customUnit.trim();
        }
        return out;
      });

    onSave(cleaned, color);
    onClose();
  };

  const getModDisplayLabel = (mod: EditableMod): string => {
    if (isSt) {
      for (const grp of ST_ATTR_ASPECT_GROUPS) {
        const found = grp.options.find((a) => a.target === mod.target);
        if (found) return found.label;
      }
      return String(mod.target);
    }
    const meta = TRAIT_MOD_TARGET_META.find((m) => m.target === mod.target);
    return meta ? meta.label : String(mod.target);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Attach Characteristics — ${trait.name || `Unnamed ${kindLabel}`}`}
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(15, 23, 42, 0.55)' }}
      {...backdropDismissProps(onClose)}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-lg border shadow-xl overflow-hidden"
        style={{
          background: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-3"
          style={{ borderColor: 'var(--border-line)', background: 'var(--bg-well)' }}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Sliders size={15} style={{ color }} />
              <h3 className="text-sm font-bold truncate" style={{ color: 'var(--ink-main)' }}>
                Attach Characteristics — {trait.name || `Unnamed ${kindLabel}`}
              </h3>
            </div>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--ink-muted)' }}>
              {isSt
                ? `Link ${kindLabel.toLowerCase()} bonuses or penalties to character attributes and aspects.`
                : `Link fixed bonuses, Attribute/Aptitude formulas${kindLabel === 'Power' ? ', Effective POW' : ''}, custom attacks, movement, or custom stats directly to your sheet.`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded hover:bg-black/5 transition-colors shrink-0"
            style={{ color: 'var(--ink-muted)' }}
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Highlight Color */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border-line)' }}>
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
              <Palette size={13} style={{ color }} />
              Highlight Color
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {HIGH_CONTRAST_SWATCHES.map((sw) => {
                const selected = color.toLowerCase() === sw.color.toLowerCase();
                return (
                  <button
                    key={sw.color}
                    type="button"
                    onClick={() => setColor(sw.color)}
                    title={sw.label}
                    className="w-5 h-5 rounded-full border transition-transform"
                    style={{
                      background: sw.color,
                      borderColor: selected ? 'var(--ink-main)' : 'rgba(255,255,255,0.4)',
                      transform: selected ? 'scale(1.18)' : undefined,
                      boxShadow: selected ? `0 0 0 2px var(--bg-surface), 0 0 0 3.5px ${sw.color}` : undefined,
                    }}
                  />
                );
              })}
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                aria-label="Custom highlight color"
                className="w-6 h-5 rounded border cursor-pointer p-0 bg-transparent"
                style={{ borderColor: 'var(--border-line)' }}
              />
            </div>
          </div>

          {/* Active Attached Modifiers */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
                Attached Modifiers ({mods.length})
              </span>
              {mods.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMods([])}
                  className="text-[11px] hover:underline"
                  style={{ color: 'var(--danger)' }}
                >
                  Clear all
                </button>
              )}
            </div>

            {mods.length === 0 ? (
              <div
                className="rounded border border-dashed px-3 py-3 text-xs text-center"
                style={{ borderColor: 'var(--border-line)', color: 'var(--ink-muted)' }}
              >
                No characteristics attached yet. Use the picker below to add bonuses, formulas, custom attacks, or stats.
              </div>
            ) : (
              <div className="space-y-1.5">
                {mods.map((mod, idx) => {
                  const chipText = isSt
                    ? formatSTTraitModChip(mod as STTraitStatModifier)
                    : formatTraitModChip(mod as TraitStatModifier, evalCtx);
                  const parentAttr = isSt
                    ? getSTParentAttrForTarget(mod.target as any)
                    : getParentAttrForTarget(mod.target as TraitModTarget);
                  const mode: TraitModValueMode = !isSt && mod.valueMode ? mod.valueMode : 'fixed';
                  const isDynamic = !isSt && mode !== 'fixed';
                  const resolvedVal = isDynamic
                    ? resolveTraitModifierDelta(mod as TraitStatModifier, evalCtx)
                    : mod.delta;

                  return (
                    <div
                      key={mod.id || `${mod.target}-${idx}`}
                      className="rounded border p-2 space-y-1.5"
                      style={{
                        borderColor: 'var(--border-line)',
                        background: 'var(--bg-well)',
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span
                            className="text-xs font-bold font-mono-num px-1.5 py-0.5 rounded border"
                            style={{
                              borderColor: color,
                              color,
                              background: 'var(--bg-surface)',
                            }}
                          >
                            {chipText}
                          </span>
                          <span className="text-[11px] truncate" style={{ color: 'var(--ink-muted)' }}>
                            {getModDisplayLabel(mod)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {!isSt && (
                            <select
                              value={mode}
                              onChange={(e) => {
                                const nextMode = e.target.value as TraitModValueMode;
                                if (nextMode === 'fixed') {
                                  updateMod(idx, {
                                    valueMode: 'fixed',
                                    delta: resolvedVal,
                                    sign: undefined,
                                    attrRef: undefined,
                                    offset: undefined,
                                  });
                                } else {
                                  updateMod(idx, {
                                    valueMode: nextMode,
                                    sign: mod.sign ?? (mod.delta < 0 ? -1 : 1),
                                    attrRef: mod.attrRef || 'POW',
                                    offset: mod.offset ?? 0,
                                  });
                                }
                              }}
                              className="px-1.5 py-0.5 text-[11px] rounded border"
                              style={{
                                background: 'var(--bg-surface)',
                                borderColor: 'var(--border-line)',
                                color: 'var(--ink-main)',
                              }}
                              aria-label="Modifier value mode"
                            >
                              <option value="fixed">Fixed</option>
                              <option value="attr">Attribute</option>
                              <option value="apt">Aptitude</option>
                              {kindLabel === 'Power' && <option value="power_pow">Eff. POW</option>}
                            </select>
                          )}

                          {!isDynamic ? (
                            <CompactNumInput
                              value={mod.delta}
                              onChange={(v) => updateMod(idx, { delta: v })}
                              allowFloat
                              ariaLabel={`Modifier value for ${mod.target}`}
                              className="w-16 text-center text-xs font-mono-num px-1.5 py-0.5 rounded border"
                            />
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  updateMod(idx, { sign: (mod.sign ?? 1) === 1 ? -1 : 1 })
                                }
                                className="w-6 h-6 flex items-center justify-center text-xs font-bold font-mono-num rounded border"
                                style={{
                                  background: 'var(--bg-surface)',
                                  borderColor: 'var(--border-line)',
                                  color: (mod.sign ?? 1) === 1 ? color : 'var(--danger)',
                                }}
                                title="Toggle add (+) or subtract (−)"
                              >
                                {(mod.sign ?? 1) === 1 ? '+' : '−'}
                              </button>

                              {mode !== 'power_pow' ? (
                                <select
                                  value={mod.attrRef || 'POW'}
                                  onChange={(e) =>
                                    updateMod(idx, { attrRef: e.target.value as CharAttrKey })
                                  }
                                  className="px-1.5 py-0.5 text-[11px] font-semibold rounded border"
                                  style={{
                                    background: 'var(--bg-surface)',
                                    borderColor: 'var(--border-line)',
                                    color: 'var(--ink-main)',
                                  }}
                                  aria-label="Reference attribute"
                                >
                                  {CHAR_ATTR_KEYS.map((ak) => {
                                    const v = charAttrs?.[ak];
                                    const shown =
                                      v !== undefined
                                        ? mode === 'apt'
                                          ? ` (${Math.round(v / 4)})`
                                          : ` (${v})`
                                        : '';
                                    return (
                                      <option key={ak} value={ak}>
                                        {mode === 'apt' ? `${ak} Apt${shown}` : `${ak}${shown}`}
                                      </option>
                                    );
                                  })}
                                </select>
                              ) : (
                                <span
                                  className="px-1.5 py-0.5 text-[11px] font-semibold font-mono-num rounded border"
                                  style={{
                                    background: 'var(--bg-surface)',
                                    borderColor: 'var(--border-line)',
                                    color: 'var(--ink-main)',
                                  }}
                                >
                                  Eff. POW
                                </span>
                              )}

                              <CompactNumInput
                                value={mod.offset ?? 0}
                                onChange={(v) => updateMod(idx, { offset: v })}
                                allowFloat
                                ariaLabel={`Formula offset for ${mod.target}`}
                                className="w-14 text-center text-xs font-mono-num px-1 py-0.5 rounded border"
                              />
                              <span
                                className="text-[11px] font-bold font-mono-num"
                                style={{ color: 'var(--ink-muted)' }}
                              >
                                = {resolvedVal >= 0 ? `+${resolvedVal}` : resolvedVal}
                              </span>
                            </>
                          )}

                          <button
                            type="button"
                            onClick={() => removeMod(idx)}
                            className="p-1 rounded hover:bg-[var(--danger)]/10 transition-colors"
                            style={{ color: 'var(--danger)' }}
                            aria-label="Remove modifier"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>

                      {/* Secondary row for custom_attack */}
                      {!isSt && mod.target === 'custom_attack' && (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <input
                            type="text"
                            value={mod.customLabel || ''}
                            onChange={(e) => updateMod(idx, { customLabel: e.target.value })}
                            placeholder="Attack name..."
                            className="flex-1 min-w-[160px] px-2 py-0.5 text-xs rounded border"
                            style={{
                              background: 'var(--bg-surface)',
                              borderColor: 'var(--border-line)',
                              color: 'var(--ink-main)',
                            }}
                          />
                          <select
                            value={mod.damageType || 'LT'}
                            onChange={(e) =>
                              updateMod(idx, { damageType: e.target.value as TraitModDamageType })
                            }
                            className="px-2 py-0.5 text-xs rounded border"
                            style={{
                              background: 'var(--bg-surface)',
                              borderColor: 'var(--border-line)',
                              color: 'var(--ink-main)',
                            }}
                            aria-label="Custom attack damage type"
                          >
                            <option value="LT">Lethal (LT)</option>
                            <option value="NL">Non-Lethal (NL)</option>
                            <option value="Comb">Combination (Comb)</option>
                          </select>
                        </div>
                      )}

                      {/* Secondary row for custom_stat */}
                      {!isSt && mod.target === 'custom_stat' && (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <input
                            type="text"
                            value={mod.customLabel || ''}
                            onChange={(e) => updateMod(idx, { customLabel: e.target.value })}
                            placeholder="Stat / ability name..."
                            className="flex-1 min-w-[160px] px-2 py-0.5 text-xs rounded border"
                            style={{
                              background: 'var(--bg-surface)',
                              borderColor: 'var(--border-line)',
                              color: 'var(--ink-main)',
                            }}
                          />
                          <input
                            type="text"
                            value={mod.customUnit || ''}
                            onChange={(e) => updateMod(idx, { customUnit: e.target.value })}
                            placeholder="Unit (e.g. m/s)"
                            className="w-28 px-2 py-0.5 text-xs rounded border"
                            style={{
                              background: 'var(--bg-surface)',
                              borderColor: 'var(--border-line)',
                              color: 'var(--ink-main)',
                            }}
                          />
                        </div>
                      )}

                      {/* Secondary row for attribute aspect custom label & skill linking */}
                      {parentAttr && (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {String(mod.target).endsWith('_custom') && (
                            <input
                              type="text"
                              value={mod.customLabel || ''}
                              onChange={(e) => updateMod(idx, { customLabel: e.target.value })}
                              placeholder="Custom aspect name..."
                              className="flex-1 min-w-[160px] px-2 py-0.5 text-xs rounded border"
                              style={{
                                background: 'var(--bg-surface)',
                                borderColor: 'var(--border-line)',
                                color: 'var(--ink-main)',
                              }}
                            />
                          )}
                          <label
                            className="flex items-center gap-1.5 text-[11px] cursor-pointer select-none"
                            style={{ color: 'var(--ink-muted)' }}
                          >
                            <input
                              type="checkbox"
                              checked={mod.allowForSkills !== false}
                              onChange={(e) => updateMod(idx, { allowForSkills: e.target.checked })}
                              className="rounded"
                            />
                            Selectable for Skills
                          </label>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Add New Modifier Picker */}
          <AttributeAspectPicker
            system={system}
            accentColor={color}
            title="Add Characteristic / Custom Stat"
            charAttrs={charAttrs}
            powerEffectivePow={powerEffectivePow}
            showEffectivePowOption={!isSt && kindLabel === 'Power'}
            onAdd={handleAddModifier}
          />
        </div>

        {/* Footer */}
        <div
          className="px-4 py-3 border-t flex items-center justify-end gap-2"
          style={{ borderColor: 'var(--border-line)', background: 'var(--bg-well)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs font-semibold rounded border transition-colors"
            style={{
              borderColor: 'var(--border-line)',
              color: 'var(--ink-muted)',
              background: 'var(--bg-surface)',
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-4 py-1.5 text-xs font-bold rounded text-white transition-opacity hover:opacity-90"
            style={{ background: color }}
          >
            Save Characteristics
          </button>
        </div>
      </div>
    </div>
  );
};
