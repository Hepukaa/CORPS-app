import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Check,
  Cloud,
  Copy,
  Download,
  Info,
  Save,
  Sparkles,
  X,
} from 'lucide-react';
import { CorpsCharacter } from '../engine/characterMath';
import { SpaceTimeCharacter, calcSpaceTimeCharacter } from '../engine/spacetimeMath';
import {
  EABA_ATTR_LABELS,
  EabaAttrKey,
  EabaCharacter,
  convertCorpsToEaba,
  convertSpaceTimeTimeLordsMode,
  convertSpaceTimeToEaba,
} from '../engine/eabaConverter';

export type ConverterTargetMode = 'eaba' | 'timelords_2e' | 'spacetime_raw';

interface SystemConverterModalProps {
  open: boolean;
  onClose: () => void;
  sourceSystem: 'spacetime' | 'corps';
  spaceTimeCharacter?: SpaceTimeCharacter | null;
  corpsCharacter?: CorpsCharacter | null;
  isSignedIn?: boolean;
  onApplySpaceTimeMode?: (nextChar: SpaceTimeCharacter, summaryMsg: string) => void;
  onSaveEabaCharacter: (eabaChar: EabaCharacter, saveToCloud: boolean) => Promise<void> | void;
  onNotify?: (msg: string) => void;
}

export const SystemConverterModal: React.FC<SystemConverterModalProps> = ({
  open,
  onClose,
  sourceSystem,
  spaceTimeCharacter,
  corpsCharacter,
  isSignedIn = false,
  onApplySpaceTimeMode,
  onSaveEabaCharacter,
  onNotify,
}) => {
  const [target, setTarget] = useState<ConverterTargetMode>('eaba');
  const [preferredHighKeys, setPreferredHighKeys] = useState<EabaAttrKey[]>([]);
  const [saving, setSaving] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  const eabaPreview = useMemo(() => {
    if (sourceSystem === 'spacetime' && spaceTimeCharacter) {
      return convertSpaceTimeToEaba(spaceTimeCharacter);
    }
    if (sourceSystem === 'corps' && corpsCharacter) {
      return convertCorpsToEaba(corpsCharacter, preferredHighKeys);
    }
    return null;
  }, [sourceSystem, spaceTimeCharacter, corpsCharacter, preferredHighKeys]);

  const stModePreview = useMemo(() => {
    if (sourceSystem !== 'spacetime' || !spaceTimeCharacter || target === 'eaba') return null;
    const before = calcSpaceTimeCharacter(spaceTimeCharacter);
    const { converted, changes } = convertSpaceTimeTimeLordsMode(spaceTimeCharacter, target);
    const after = calcSpaceTimeCharacter(converted);
    return { before, after, converted, changes };
  }, [sourceSystem, spaceTimeCharacter, target]);

  if (!open) return null;

  const toggleCorpsHighSlot = (
    attrKey: EabaAttrKey,
    groupKeys: EabaAttrKey[],
    highQuota: number
  ) => {
    if (highQuota <= 0 || !eabaPreview) return;
    const currentlyHigh = eabaPreview.eabaCharacter.attributeRows
      .filter((r) => groupKeys.includes(r.eabaKey) && r.isUsingHigherSlot)
      .map((r) => r.eabaKey);
    const otherPreferred = preferredHighKeys.filter((k) => !groupKeys.includes(k));
    if (currentlyHigh.includes(attrKey)) {
      const nextGroupHigh = currentlyHigh.filter((k) => k !== attrKey);
      setPreferredHighKeys([...otherPreferred, ...nextGroupHigh]);
    } else {
      // Keep most recent highQuota items with newly clicked attrKey prioritized first
      const nextGroupHigh = [attrKey, ...currentlyHigh.filter((k) => k !== attrKey)].slice(0, highQuota);
      setPreferredHighKeys([...otherPreferred, ...nextGroupHigh]);
    }
  };

  const handleSaveEaba = async (toCloud: boolean) => {
    if (!eabaPreview) return;
    setSaving(true);
    try {
      await onSaveEabaCharacter(eabaPreview.eabaCharacter, toCloud);
      onNotify?.(
        `Saved converted EABA character "${eabaPreview.eabaCharacter.name}"${toCloud ? ' to Cloud & Local' : ' locally'}.`
      );
    } finally {
      setSaving(false);
    }
  };

  const handleExportEabaJson = () => {
    if (!eabaPreview) return;
    const blob = new Blob([JSON.stringify(eabaPreview.eabaCharacter, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = (eabaPreview.eabaCharacter.name || 'character')
      .replace(/[^a-z0-9_-]+/gi, '_')
      .toLowerCase();
    a.download = `${safeName}_eaba.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.('Exported EABA character JSON.');
  };

  const handleCopyEabaJson = async () => {
    if (!eabaPreview) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(eabaPreview.eabaCharacter, null, 2));
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 1800);
      onNotify?.('Copied EABA character JSON to clipboard.');
    } catch {
      onNotify?.('Clipboard write failed — use Export JSON instead.');
    }
  };

  const sourceTitle =
    sourceSystem === 'spacetime'
      ? `${spaceTimeCharacter?.name || 'Character'} (${spaceTimeCharacter?.skillCostMode === 'timelords_2e' ? 'TimeLords' : 'SpaceTime'})`
      : `${corpsCharacter?.name || 'Character'} (CORPS)`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="System Converter"
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5"
    >
      <div className="w-full max-w-5xl max-h-[92vh] bg-[var(--bg-surface)] text-[var(--ink-main)] border-2 border-[var(--border-strong)] shadow-2xl flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-4 py-3 border-b border-[var(--border-line)] bg-[var(--bg-well)] flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold flex items-center gap-2 text-[var(--ink-main)]">
              <ArrowRightLeft className="w-4 h-4 text-[var(--accent)] shrink-0" />
              Character System Converter (Conversions 1, p. 1.1)
            </h2>
            <p className="text-[11px] text-[var(--ink-muted)] mt-0.5 truncate">
              Source: <strong className="text-[var(--ink-main)]">{sourceTitle}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 border border-[var(--border-line)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-[var(--ink-main)] cursor-pointer"
            title="Close converter"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Target Selector Tabs */}
        <div className="px-4 py-2.5 border-b border-[var(--border-line)] bg-[var(--bg-surface)] flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)] mr-1">
            Target System:
          </span>
          <button
            type="button"
            onClick={() => setTarget('eaba')}
            className={`px-3 py-1 text-xs font-bold border cursor-pointer transition-colors ${
              target === 'eaba'
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                : 'bg-[var(--bg-well)] text-[var(--ink-main)] border-[var(--border-line)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            → EABA (Conversions 1, p. 1.1)
          </button>
          {sourceSystem === 'spacetime' && (
            <>
              <button
                type="button"
                onClick={() => setTarget('timelords_2e')}
                className={`px-3 py-1 text-xs font-bold border cursor-pointer transition-colors ${
                  target === 'timelords_2e'
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                    : 'bg-[var(--bg-well)] text-[var(--ink-main)] border-[var(--border-line)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                → TimeLords 2E Mode
              </button>
              <button
                type="button"
                onClick={() => setTarget('spacetime_raw')}
                className={`px-3 py-1 text-xs font-bold border cursor-pointer transition-colors ${
                  target === 'spacetime_raw'
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                    : 'bg-[var(--bg-well)] text-[var(--ink-main)] border-[var(--border-line)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                → SpaceTime (1988) Mode
              </button>
            </>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {target === 'eaba' && eabaPreview ? (
            <>
              {/* Special Case Notices */}
              {eabaPreview.specialBadges.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {eabaPreview.specialBadges.map((badge, idx) => (
                    <div
                      key={idx}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink-main)]"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                      {badge}
                    </div>
                  ))}
                </div>
              )}

              {/* CORPS Repeated-Level Tie-Breaker Interactive Selector */}
              {eabaPreview.corpsTieGroups.some((g) => g.highQuota > 0) && (
                <div className="border border-[var(--warn)] bg-[var(--bg-well)] p-3 space-y-2">
                  <div className="text-xs font-bold text-[var(--ink-main)]">
                    CORPS Repeated-Level Tie-Breaker (p. 1.1)
                  </div>
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    When multiple CORPS attributes share a two-value level, ⌊k/2⌋ take the higher EABA value and ⌈k/2⌉ take the lower value. Pick which attribute(s) receive the higher slot:
                  </p>
                  <div className="space-y-2">
                    {eabaPreview.corpsTieGroups
                      .filter((g) => g.highQuota > 0)
                      .map((grp) => (
                        <div
                          key={grp.corpsLevel}
                          className="flex flex-wrap items-center gap-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-line)] px-2.5 py-1.5"
                        >
                          <span className="font-mono-num font-bold text-[var(--ink-main)]">
                            CORPS {grp.corpsLevel} → [{grp.lowVal} / {grp.highVal}] (Pick {grp.highQuota} high):
                          </span>
                          {grp.attrKeys.map((ak) => {
                            const row = eabaPreview.eabaCharacter.attributeRows.find((r) => r.eabaKey === ak);
                            const activeHigh = Boolean(row?.isUsingHigherSlot);
                            return (
                              <button
                                key={ak}
                                type="button"
                                onClick={() => toggleCorpsHighSlot(ak, grp.attrKeys, grp.highQuota)}
                                className={`px-2 py-0.5 text-[11px] font-bold border cursor-pointer ${
                                  activeHigh
                                    ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                                    : 'bg-[var(--bg-well)] text-[var(--ink-main)] border-[var(--border-line)] hover:bg-[var(--bg-hover)]'
                                }`}
                              >
                                {EABA_ATTR_LABELS[ak]}: {activeHigh ? `${grp.highVal} (High)` : `${grp.lowVal} (Low)`}
                              </button>
                            );
                          })}
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* Side-by-Side Attributes Table */}
              <div className="border border-[var(--border-line)] bg-[var(--bg-surface)]">
                <div className="px-3 py-2 border-b border-[var(--border-line)] bg-[var(--bg-well)] flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--ink-main)]">
                    Attributes Conversion (Round Down to Lookup Table)
                  </span>
                  <span className="text-[11px] text-[var(--ink-muted)] font-mono-num">
                    6 Core EABA Attributes
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-[var(--border-line)] bg-[var(--bg-well)]/60 text-[10.5px] uppercase text-[var(--ink-muted)]">
                        <th className="py-1.5 px-3 text-left font-bold">Original</th>
                        <th className="py-1.5 px-3 text-left font-bold">Averaged / Source</th>
                        <th className="py-1.5 px-3 text-left font-bold">EABA Attribute</th>
                        <th className="py-1.5 px-3 text-right font-bold">EABA Level</th>
                        <th className="py-1.5 px-3 text-right font-bold">EABA Dice</th>
                        <th className="py-1.5 px-3 text-left font-bold">Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-line)]">
                      {eabaPreview.eabaCharacter.attributeRows.map((row) => (
                        <tr key={row.eabaKey} className="hover:bg-[var(--bg-hover)]/50">
                          <td className="py-1.5 px-3 font-semibold text-[var(--ink-main)]">
                            {row.sourceLabel}
                          </td>
                          <td className="py-1.5 px-3 font-mono-num text-[var(--ink-muted)]">
                            {row.sourceRawFormula}
                          </td>
                          <td className="py-1.5 px-3 font-bold text-[var(--ink-main)]">
                            {row.eabaLabel}
                          </td>
                          <td className="py-1.5 px-3 text-right font-mono-num font-bold text-[var(--accent)]">
                            {row.eabaLevel}
                          </td>
                          <td className="py-1.5 px-3 text-right font-mono-num font-bold text-[var(--ink-main)]">
                            {row.diceLabel}
                          </td>
                          <td className="py-1.5 px-3 text-[11px] text-[var(--ink-muted)]">
                            {row.specialNote || '—'}
                          </td>
                        </tr>
                      ))}
                      {eabaPreview.eabaCharacter.appearanceSpecial && (
                        <tr className="bg-[var(--bg-well)]/40">
                          <td className="py-1.5 px-3 font-semibold text-[var(--ink-main)]">
                            Appearance (*)
                          </td>
                          <td className="py-1.5 px-3 font-mono-num text-[var(--ink-muted)]">
                            APP {eabaPreview.eabaCharacter.appearanceSpecial.sourceApp}
                          </td>
                          <td className="py-1.5 px-3 font-bold text-[var(--ink-main)]">
                            Social Will Check
                          </td>
                          <td className="py-1.5 px-3 text-right font-mono-num font-bold text-[var(--ink-main)]">
                            {eabaPreview.eabaCharacter.appearanceSpecial.eabaAppLevel}
                          </td>
                          <td className="py-1.5 px-3 text-right font-mono-num text-[var(--ink-muted)]">
                            {eabaPreview.eabaCharacter.appearanceSpecial.status.toUpperCase()}
                          </td>
                          <td className="py-1.5 px-3 text-[11px] text-[var(--ink-muted)]">
                            {eabaPreview.eabaCharacter.appearanceSpecial.generatedTrait
                              ? eabaPreview.eabaCharacter.appearanceSpecial.generatedTrait.effect
                              : 'EABA 6–9 = Normal (no Forte/Weakness)'}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Skills Conversion Table */}
              <div className="border border-[var(--border-line)] bg-[var(--bg-surface)]">
                <div className="px-3 py-2 border-b border-[var(--border-line)] bg-[var(--bg-well)] flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--ink-main)]">
                    Converted EABA Skills ({eabaPreview.eabaCharacter.skills.length})
                  </span>
                  <span className="text-[11px] text-[var(--ink-muted)]">
                    Target Dice − Governing Attr Dice · Languages within 1d of Awareness = +0d
                  </span>
                </div>
                {eabaPreview.eabaCharacter.skills.length === 0 ? (
                  <p className="p-3 text-xs text-[var(--ink-muted)] italic">
                    No rated skills found on the source character.
                  </p>
                ) : (
                  <div className="overflow-x-auto max-h-64 overflow-y-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead className="sticky top-0 bg-[var(--bg-well)] border-b border-[var(--border-line)] text-[10.5px] uppercase text-[var(--ink-muted)]">
                        <tr>
                          <th className="py-1.5 px-3 text-left font-bold">Skill</th>
                          <th className="py-1.5 px-2 text-right font-bold">Src Lvl</th>
                          <th className="py-1.5 px-2 text-center font-bold">Target</th>
                          <th className="py-1.5 px-2 text-left font-bold">EABA Attr</th>
                          <th className="py-1.5 px-2 text-right font-bold">EABA Skill</th>
                          <th className="py-1.5 px-3 text-right font-bold">Total Roll</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-line)]">
                        {eabaPreview.eabaCharacter.skills.map((sk) => (
                          <tr key={sk.id} className="hover:bg-[var(--bg-hover)]/50">
                            <td className="py-1.5 px-3">
                              <div className="font-semibold text-[var(--ink-main)]">{sk.name}</div>
                              {sk.note && (
                                <div className="text-[10px] text-[var(--ink-muted)]">{sk.note}</div>
                              )}
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono-num text-[var(--ink-muted)]">
                              {sk.sourceLevel}
                            </td>
                            <td className="py-1.5 px-2 text-center font-mono-num text-[var(--ink-main)]">
                              {sk.targetTotalDice}d+
                            </td>
                            <td className="py-1.5 px-2 font-mono-num text-[var(--ink-muted)]">
                              {EABA_ATTR_LABELS[sk.eabaAttr]} ({sk.eabaAttrDice}d+{sk.eabaAttrPip})
                            </td>
                            <td
                              className={`py-1.5 px-2 text-right font-mono-num font-bold ${
                                sk.unskilled
                                  ? 'text-[var(--warn)]'
                                  : sk.languageExceptionApplied
                                    ? 'text-[var(--ok)]'
                                    : 'text-[var(--accent)]'
                              }`}
                            >
                              {sk.skillBonusLabel}
                            </td>
                            <td className="py-1.5 px-3 text-right font-mono-num font-bold text-[var(--ink-main)]">
                              {sk.finalRollLabel}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Traits Conversion (2:1) */}
              <div className="border border-[var(--border-line)] bg-[var(--bg-surface)]">
                <div className="px-3 py-2 border-b border-[var(--border-line)] bg-[var(--bg-well)] flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--ink-main)]">
                    Converted Traits (2:1 Basis, p. 1.1) — {eabaPreview.eabaCharacter.traits.length}
                  </span>
                </div>
                {eabaPreview.eabaCharacter.traits.length === 0 ? (
                  <p className="p-3 text-xs text-[var(--ink-muted)] italic">
                    No traits or advantages/disadvantages to convert.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border-line)]">
                    {eabaPreview.eabaCharacter.traits.map((tr) => (
                      <div
                        key={tr.id}
                        className="px-3 py-1.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[var(--ink-main)]">{tr.name}</div>
                          <div className="text-[10.5px] text-[var(--ink-muted)]">{tr.note}</div>
                        </div>
                        <span
                          className={`shrink-0 font-mono-num font-bold px-2 py-0.5 border ${
                            tr.kind === 'disadvantage' || tr.kind === 'weakness'
                              ? 'border-[var(--danger)] text-[var(--danger)] bg-[var(--bg-well)]'
                              : 'border-[var(--ok)] text-[var(--ok)] bg-[var(--bg-well)]'
                          }`}
                        >
                          {tr.eabaModifierLabel}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 3G3-to-EABA Combat Reminder */}
              <div className="border border-[var(--border-line)] bg-[var(--bg-well)] px-3 py-2.5 flex items-start gap-2 text-xs text-[var(--ink-muted)]">
                <Info className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
                <div>
                  <strong className="text-[var(--ink-main)]">Combat &amp; Equipment Note:</strong>{' '}
                  {eabaPreview.eabaCharacter.combatConversionReminder}
                  {eabaPreview.eabaCharacter.equipmentSummary.length > 0 && (
                    <span>
                      {' '}({eabaPreview.eabaCharacter.equipmentSummary.length} carried/stowed gear items will be listed in the exported EABA character.)
                    </span>
                  )}
                </div>
              </div>
            </>
          ) : stModePreview ? (
            /* SpaceTime <-> TimeLords Mode Preview */
            <div className="space-y-4">
              <div className="border border-[var(--border-line)] bg-[var(--bg-well)] p-3 space-y-2">
                <div className="text-xs font-bold text-[var(--ink-main)]">
                  {target === 'timelords_2e'
                    ? 'Convert to TimeLords 2E Mode'
                    : 'Convert to SpaceTime (1988) Mode'}
                </div>
                <ul className="list-disc pl-5 text-xs text-[var(--ink-muted)] space-y-1">
                  {stModePreview.changes.map((c, i) => (
                    <li key={i} className="text-[var(--ink-main)]">
                      {c}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 space-y-1">
                  <div className="font-bold text-[var(--ink-muted)] uppercase text-[10.5px]">
                    Before ({spaceTimeCharacter?.skillCostMode})
                  </div>
                  <div className="font-mono-num">
                    SP Spent: <strong>{stModePreview.before.spSpentTotal}</strong> · Available:{' '}
                    <strong>{stModePreview.before.spAvailable}</strong>
                  </div>
                </div>
                <div className="border border-[var(--accent)] bg-[var(--accent-soft)] p-3 space-y-1">
                  <div className="font-bold text-[var(--accent)] uppercase text-[10.5px]">
                    After ({target})
                  </div>
                  <div className="font-mono-num">
                    SP Spent: <strong>{stModePreview.after.spSpentTotal}</strong> · Available:{' '}
                    <strong>{stModePreview.after.spAvailable}</strong>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {/* Footer Actions */}
        <div className="px-4 py-3 border-t border-[var(--border-line)] bg-[var(--bg-well)] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs font-semibold border border-[var(--border-line)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-[var(--ink-main)] cursor-pointer"
          >
            Close
          </button>

          {target === 'eaba' && eabaPreview ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyEabaJson}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[var(--border-line)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-[var(--ink-main)] cursor-pointer"
              >
                {copiedJson ? <Check className="w-3.5 h-3.5 text-[var(--ok)]" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedJson ? 'Copied JSON' : 'Copy EABA JSON'}
              </button>
              <button
                type="button"
                onClick={handleExportEabaJson}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[var(--border-line)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-[var(--ink-main)] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export EABA JSON
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveEaba(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold border border-[var(--accent)] bg-[var(--accent-soft)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] text-[var(--accent)] cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                Save Converted EABA (Local)
              </button>
              {isSignedIn && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveEaba(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer disabled:opacity-50"
                >
                  <Cloud className="w-3.5 h-3.5" />
                  Create &amp; Save to Cloud
                </button>
              )}
            </div>
          ) : stModePreview && onApplySpaceTimeMode ? (
            <button
              type="button"
              onClick={() => {
                onApplySpaceTimeMode(
                  stModePreview.converted,
                  `Switched "${stModePreview.converted.name}" to ${
                    target === 'timelords_2e' ? 'TimeLords 2E' : 'SpaceTime (1988)'
                  } ruleset.`
                );
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              Apply {target === 'timelords_2e' ? 'TimeLords 2E' : 'SpaceTime (1988)'} Conversion
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
};
