import React, { useEffect, useState } from 'react';
import { Calculator, RotateCcw, X } from 'lucide-react';
import {
  AttackFormulaConfig,
  CHAR_ATTR_KEYS,
  CharAttrKey,
  evalAttackFormula,
} from '../engine/characterMath';

interface AttackFormulaModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  initialConfig: AttackFormulaConfig;
  defaultConfig?: AttackFormulaConfig;
  attrs: Record<CharAttrKey, number>;
  /** Optional extra automatic bonus added before multiply/divide (e.g., Martial Arts skill level for Punch/Kick) */
  autoPreBonus?: number;
  autoPreBonusLabel?: string;
  allowLabelEdit?: boolean;
  onSave: (cfg: AttackFormulaConfig) => void;
  onResetToDefault?: () => void;
  onClose: () => void;
}

export const AttackFormulaModal: React.FC<AttackFormulaModalProps> = ({
  open,
  title,
  subtitle,
  initialConfig,
  defaultConfig,
  attrs,
  autoPreBonus = 0,
  autoPreBonusLabel,
  allowLabelEdit = false,
  onSave,
  onResetToDefault,
  onClose,
}) => {
  const [cfg, setCfg] = useState<AttackFormulaConfig>(initialConfig);

  useEffect(() => {
    if (open) {
      setCfg({
        label: initialConfig.label || '',
        baseMode: initialConfig.baseMode || 'attr',
        attr: initialConfig.attr || 'STR',
        flatBase: Number(initialConfig.flatBase) || 0,
        preAdd: Number(initialConfig.preAdd) || 0,
        op: initialConfig.op || 'none',
        factor: Number(initialConfig.factor) || 1,
        roundMode: initialConfig.roundMode || 'nearest',
        postAdd: Number(initialConfig.postAdd) || 0,
        unit: initialConfig.unit ?? 'DV',
      });
    }
  }, [open, initialConfig]);

  if (!open) return null;

  const evalRes = evalAttackFormula(cfg, attrs, autoPreBonus);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...cfg,
      factor: Math.max(0.01, Number(cfg.factor) || 1),
      preAdd: Number(cfg.preAdd) || 0,
      postAdd: Number(cfg.postAdd) || 0,
      flatBase: Number(cfg.flatBase) || 0,
      unit: (cfg.unit || '').trim(),
      label: (cfg.label || '').trim(),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-2.5 border-b border-[var(--border-strong)] bg-[var(--bg-canvas)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Calculator className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[var(--ink-main)] truncate">{title}</h3>
              {subtitle && (
                <p className="text-[11px] text-[var(--ink-muted)] truncate">{subtitle}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close formula calculator"
            className="p-1 border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3.5 text-xs">
          {allowLabelEdit && (
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                Stat / Attack Name
              </label>
              <input
                type="text"
                value={cfg.label || ''}
                onChange={(e) => setCfg({ ...cfg, label: e.target.value })}
                placeholder="e.g., Bite, Tail Slam, Psi Bolt"
                maxLength={60}
                className="w-full px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
              />
            </div>
          )}

          {/* Step 1: Base Value */}
          <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                1. Base Value
              </span>
              <div className="inline-flex border border-[var(--border-line)] bg-[var(--bg-surface)]">
                <button
                  type="button"
                  onClick={() => setCfg({ ...cfg, baseMode: 'attr' })}
                  className={`px-2 py-0.5 text-[11px] font-semibold cursor-pointer ${
                    cfg.baseMode === 'attr'
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                  }`}
                >
                  Attribute
                </button>
                <button
                  type="button"
                  onClick={() => setCfg({ ...cfg, baseMode: 'flat' })}
                  className={`px-2 py-0.5 text-[11px] font-semibold cursor-pointer ${
                    cfg.baseMode === 'flat'
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                  }`}
                >
                  Flat Value
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {cfg.baseMode === 'attr' ? (
                <div>
                  <label className="block text-[10px] font-semibold text-[var(--ink-muted)] mb-1">
                    Source Attribute
                  </label>
                  <select
                    value={cfg.attr || 'STR'}
                    onChange={(e) => setCfg({ ...cfg, attr: e.target.value as CharAttrKey })}
                    className="w-full px-2 py-1.5 text-xs font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                  >
                    {CHAR_ATTR_KEYS.map((k) => (
                      <option key={k} value={k}>
                        {k} (Effective {attrs[k]})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-[10px] font-semibold text-[var(--ink-muted)] mb-1">
                    Flat Base Number
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={cfg.flatBase ?? 0}
                    onChange={(e) => setCfg({ ...cfg, flatBase: parseFloat(e.target.value) || 0 })}
                    className="w-full px-2 py-1.5 text-xs font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                  />
                </div>
              )}

              <div>
                <label className="block text-[10px] font-semibold text-[var(--ink-muted)] mb-1">
                  Flat Increase BEFORE Multiply/Divide
                </label>
                <input
                  type="number"
                  step="any"
                  value={cfg.preAdd}
                  onChange={(e) => setCfg({ ...cfg, preAdd: parseFloat(e.target.value) || 0 })}
                  className="w-full px-2 py-1.5 text-xs font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                />
                {autoPreBonus !== 0 && (
                  <div className="text-[10px] font-mono-num text-[var(--accent)] mt-0.5">
                    + {autoPreBonus} auto ({autoPreBonusLabel || 'Martial Arts'}) also added before op
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Step 2: Multiply / Divide & Rounding */}
          <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 space-y-2.5">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
              2. Operation &amp; Rounding
            </span>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] font-semibold text-[var(--ink-muted)] mb-1">
                  Operation
                </label>
                <select
                  value={cfg.op}
                  onChange={(e) =>
                    setCfg({ ...cfg, op: e.target.value as AttackFormulaConfig['op'] })
                  }
                  className="w-full px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                >
                  <option value="none">None (×1)</option>
                  <option value="divide">Divide (÷)</option>
                  <option value="multiply">Multiply (×)</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-[var(--ink-muted)] mb-1">
                  Factor
                </label>
                <input
                  type="number"
                  step="any"
                  min={0.01}
                  disabled={cfg.op === 'none'}
                  value={cfg.factor}
                  onChange={(e) =>
                    setCfg({ ...cfg, factor: Math.max(0.01, parseFloat(e.target.value) || 1) })
                  }
                  className="w-full px-2 py-1.5 text-xs font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] disabled:opacity-40"
                />
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-[var(--ink-muted)] mb-1">
                  Rounding
                </label>
                <select
                  value={cfg.roundMode}
                  onChange={(e) =>
                    setCfg({
                      ...cfg,
                      roundMode: e.target.value as AttackFormulaConfig['roundMode'],
                    })
                  }
                  className="w-full px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                >
                  <option value="nearest">Nearest</option>
                  <option value="floor">Round Down</option>
                  <option value="ceil">Round Up</option>
                </select>
              </div>
            </div>
          </div>

          {/* Step 3: Post-Op Bonus & Unit */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                3. Flat Bonus AFTER Op
              </label>
              <input
                type="number"
                step="any"
                value={cfg.postAdd}
                onChange={(e) => setCfg({ ...cfg, postAdd: parseFloat(e.target.value) || 0 })}
                className="w-full px-2.5 py-1.5 text-xs font-mono-num border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                Unit Label
              </label>
              <input
                type="text"
                value={cfg.unit}
                onChange={(e) => setCfg({ ...cfg, unit: e.target.value })}
                placeholder="DV, m/s, AV, etc."
                maxLength={16}
                className="w-full px-2.5 py-1.5 text-xs font-mono-num border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
              />
            </div>
          </div>

          {/* Live Calculation Preview */}
          <div className="border-2 border-[var(--accent)] bg-[var(--accent-soft)] p-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent)]">
                Live Formula Preview
              </div>
              <div className="text-xs font-mono-num text-[var(--ink-main)] mt-0.5 break-words">
                {evalRes.formulaText}
              </div>
              {cfg.op !== 'none' && Math.abs(evalRes.rawAfterOp - evalRes.rounded) > 0.0001 && (
                <div className="text-[10px] font-mono-num text-[var(--ink-muted)] mt-0.5">
                  Raw before rounding: {evalRes.rawAfterOp.toFixed(2)} → {evalRes.rounded}
                </div>
              )}
            </div>
            <div className="text-right shrink-0">
              <div className="text-xl font-bold font-mono-num text-[var(--accent)] leading-none">
                {evalRes.total}
              </div>
              {cfg.unit && (
                <div className="text-[10px] font-mono-num text-[var(--ink-muted)] uppercase mt-0.5">
                  {cfg.unit}
                </div>
              )}
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-between gap-2 pt-1">
            {defaultConfig ? (
              <button
                type="button"
                onClick={() => {
                  if (onResetToDefault) {
                    onResetToDefault();
                    onClose();
                  } else {
                    setCfg(defaultConfig);
                  }
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset to Default</span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
              >
                Save Formula
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
