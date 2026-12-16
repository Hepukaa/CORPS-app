import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Dices, Send, Trash2, X } from 'lucide-react';
import {
  CHAR_ATTR_KEYS,
  CharAttrKey,
  CorpsCharacter,
  HIT_LOCATION_META,
  HitLocKey,
  calcCharacter,
  corpsRollTarget,
} from '../engine/characterMath';
import { signed } from '../engine/weaponMath';
import { makeSafeId } from '../lib/storage';
import { CompactNumInput } from './FormFields';
import { backdropDismissProps } from '../utils/modalBackdrop';

export interface DiceRollPresetRequest {
  label: string;
  mode: 'corps_test' | 'vs_target' | 'flat';
  skillKey?: string;
  level?: number;
  difficulty?: number;
  target?: number;
  sides?: number;
  count?: number;
  modifier?: number;
}

export interface DiceRollRecord {
  id: string;
  timestampMs: number;
  characterName: string;
  label: string;
  formula: string;
  rolls: number[];
  modifier: number;
  total: number;
  target?: number | null;
  outcome?: 'auto_success' | 'success' | 'failure' | 'impossible' | 'flat';
  detail: string;
}

interface DiceRollerModalProps {
  open: boolean;
  onClose: () => void;
  character: CorpsCharacter;
  initialRequest?: DiceRollPresetRequest | null;
  canShareToParty?: boolean;
  onShareRollToParty?: (summaryText: string, roll: DiceRollRecord) => Promise<void>;
  onRollCompleted?: (roll: DiceRollRecord) => void;
}

const POLY_DICE = [4, 6, 8, 10, 12, 20, 100];

function rollDie(sides: number): number {
  const s = Math.max(2, Math.min(10000, Math.round(sides)));
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return (arr[0] % s) + 1;
  }
  return Math.floor(Math.random() * s) + 1;
}

function parseCustomExpression(raw: string): { count: number; sides: number; mod: number } | null {
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, '');
  const m = cleaned.match(/^(\d*)d(\d+)([+-]\d+)?$/);
  if (!m) return null;
  const count = Math.max(1, Math.min(50, Number(m[1] || '1') || 1));
  const sides = Math.max(2, Math.min(10000, Number(m[2]) || 10));
  const mod = m[3] ? Number(m[3]) || 0 : 0;
  return { count, sides, mod };
}

export const DiceRollerModal: React.FC<DiceRollerModalProps> = ({
  open,
  onClose,
  character,
  initialRequest,
  canShareToParty,
  onShareRollToParty,
  onRollCompleted,
}) => {
  const derived = useMemo(() => calcCharacter(character), [character]);
  const [mode, setMode] = useState<'corps_test' | 'vs_target' | 'poly'>('corps_test');
  const [selectedSkillKey, setSelectedSkillKey] = useState<string>('attr:AGL');
  const [difficulty, setDifficulty] = useState<number>(4);
  const [situationalMod, setSituationalMod] = useState<number>(0);
  const [includeEncumbrance, setIncludeEncumbrance] = useState<boolean>(false);
  const [includeWholeImp, setIncludeWholeImp] = useState<boolean>(false);
  const [includeExertionPen, setIncludeExertionPen] = useState<boolean>(false);
  const [includeSleepPen, setIncludeSleepPen] = useState<boolean>(false);
  const [damagedLocKey, setDamagedLocKey] = useState<'' | HitLocKey>('');
  const [useAttrAptitude, setUseAttrAptitude] = useState<boolean>(false);

  // 1d10 vs X state
  const [vsTarget, setVsTarget] = useState<number>(5);
  const [vsSides, setVsSides] = useState<number>(10);
  const [vsLabel, setVsLabel] = useState<string>('Custom Target Check');

  // Polyhedral / custom dice state
  const [diceCount, setDiceCount] = useState<number>(1);
  const [diceSides, setDiceSides] = useState<number>(10);
  const [diceMod, setDiceMod] = useState<number>(0);
  const [exprInput, setExprInput] = useState<string>('1d10');
  const [customRollLabel, setCustomRollLabel] = useState<string>('Flat Roll');

  const [history, setHistory] = useState<DiceRollRecord[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sharingId, setSharingId] = useState<string | null>(null);

  const skillOptions = useMemo(() => {
    const opts: {
      key: string;
      label: string;
      level: number;
      aptitude?: number;
      group: string;
      checkDiffPenalty?: boolean;
    }[] = [];
    for (const k of CHAR_ATTR_KEYS) {
      const eff = derived.effectiveAttrs[k];
      const apt = derived.attrApt[k];
      opts.push({
        key: `attr:${k}`,
        label: `${k} Attribute (${eff} · Apt ${apt})`,
        level: eff,
        aptitude: apt,
        group: 'Attributes',
      });
      for (const att of derived.attrAttachments[k] || []) {
        opts.push({
          key: `att:${att.id}`,
          label: `${k}: ${att.label} (${att.effectiveValue}, Apt ${att.effectiveApt}, ${att.delta >= 0 ? `+${att.delta}` : att.delta} ${att.sourceName})`,
          level: att.effectiveValue,
          aptitude: att.effectiveApt,
          group: 'Attributes',
        });
      }
    }
    for (const sk of derived.skillsComputed) {
      const pName = sk.name.trim() || 'Unnamed Skill';
      const pEff = sk.effectiveLevel;
      const pBoostTag = sk.powerSkillBoost !== 0 ? ` [${sk.powerSkillBoost > 0 ? `+${sk.powerSkillBoost}` : sk.powerSkillBoost} Pwr]` : '';
      const pDebTag = sk.checkDiffPenalty ? ' [+4 Diff]' : '';
      opts.push({
        key: `sk:${sk.id}`,
        label: `${pName} (${sk.activeAttrMod ? `${sk.attr}:${sk.activeAttrMod.label}` : sk.attr}) — Lv ${pEff}${pBoostTag}${pDebTag}`,
        level: pEff,
        group: 'Skills',
        checkDiffPenalty: Boolean(sk.checkDiffPenalty),
      });
      for (const sec of sk.secondaryComputed) {
        const sName = sec.name.trim() || 'Secondary';
        const secEff = sec.totalLevel;
        const secDeb = Boolean(sec.checkDiffPenalty || sk.checkDiffPenalty);
        opts.push({
          key: `sec:${sk.id}:${sec.id}`,
          label: `${pName} ↳ ${sName} — Lv ${secEff} (${pEff}+${sec.level})${secDeb ? ' [+4 Diff]' : ''}`,
          level: secEff,
          group: 'Skills',
          checkDiffPenalty: secDeb,
        });
        for (const ter of sec.tertiaryComputed) {
          const tName = ter.name.trim() || 'Tertiary';
          const terEff = ter.totalLevel;
          const terDeb = Boolean(ter.checkDiffPenalty || sec.checkDiffPenalty || sk.checkDiffPenalty);
          opts.push({
            key: `ter:${sk.id}:${sec.id}:${ter.id}`,
            label: `${pName} ↳ ${sName} ↳ ${tName} — Lv ${terEff}${terDeb ? ' [+4 Diff]' : ''}`,
            level: terEff,
            group: 'Skills',
            checkDiffPenalty: terDeb,
          });
        }
      }
    }
    return opts;
  }, [derived.effectiveAttrs, derived.attrAttachments, derived.skillsComputed]);

  const [customCorpsLabel, setCustomCorpsLabel] = useState<string>('');
  const [customCorpsLevel, setCustomCorpsLevel] = useState<number | null>(null);

  useEffect(() => {
    if (!open || !initialRequest) return;
    if (initialRequest.mode === 'corps_test') {
      setMode('corps_test');
      setCustomCorpsLabel(initialRequest.label);
      setCustomCorpsLevel(initialRequest.level ?? null);
      if (initialRequest.difficulty !== undefined) setDifficulty(initialRequest.difficulty);
      const norm = (s: string) =>
        s
          .toLowerCase()
          .replace(/[↳/>]+/g, ' / ')
          .replace(/\s+/g, ' ')
          .trim();
      const reqNorm = norm(initialRequest.label);
      const matched =
        (initialRequest.skillKey
          ? skillOptions.find((o) => o.key === initialRequest.skillKey)
          : undefined) ||
        skillOptions.find((o) => norm(o.label.split(' — ')[0]) === reqNorm) ||
        skillOptions.find((o) => norm(o.label).startsWith(reqNorm)) ||
        skillOptions.find((o) => o.label.toLowerCase().startsWith(initialRequest.label.toLowerCase()));
      if (matched) {
        setSelectedSkillKey(matched.key);
        setCustomCorpsLevel(null);
        if (matched.group !== 'Attributes') setUseAttrAptitude(false);
      }
    } else if (initialRequest.mode === 'vs_target') {
      setMode('vs_target');
      setVsLabel(initialRequest.label || 'Target Check');
      setVsTarget(initialRequest.target ?? 5);
      setVsSides(initialRequest.sides ?? 10);
    } else {
      setMode('poly');
      setCustomRollLabel(initialRequest.label || 'Flat Roll');
      setDiceCount(initialRequest.count ?? 1);
      setDiceSides(initialRequest.sides ?? 10);
      setDiceMod(initialRequest.modifier ?? 0);
      setExprInput(
        `${initialRequest.count ?? 1}d${initialRequest.sides ?? 10}${
          initialRequest.modifier ? signed(initialRequest.modifier) : ''
        }`
      );
    }
  }, [open, initialRequest, skillOptions]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const activeSkillOpt = skillOptions.find((o) => o.key === selectedSkillKey) || skillOptions[0];
  const isAttrSelected =
    customCorpsLevel === null &&
    activeSkillOpt?.group === 'Attributes' &&
    typeof activeSkillOpt.aptitude === 'number';
  const rollingAptitude = isAttrSelected && useAttrAptitude;
  const baseLevel =
    customCorpsLevel !== null
      ? customCorpsLevel
      : rollingAptitude
        ? activeSkillOpt!.aptitude!
        : activeSkillOpt?.level ?? 4;
  const activeLabel =
    customCorpsLevel !== null && customCorpsLabel
      ? customCorpsLabel
      : rollingAptitude && activeSkillOpt
        ? `${activeSkillOpt.label.split(' (')[0]} Aptitude (${activeSkillOpt.aptitude})`
        : activeSkillOpt?.label ?? 'Skill Test';
  const rawWholeImp = character.disableAutoDamageEffects
    ? 0
    : Math.max(0, Number(character.hitLocs?.wholeBody?.imp) || 0);
  const wholeImpPen = includeWholeImp ? rawWholeImp : 0;
  const locImpPen =
    !character.disableAutoDamageEffects && damagedLocKey
      ? Math.max(0, Number(character.hitLocs?.[damagedLocKey]?.imp) || 0)
      : 0;
  const exertPen = includeExertionPen ? Math.max(0, derived.exertionPenalty) : 0;
  const sleepPen = includeSleepPen ? Math.max(0, derived.sleepPenalty) : 0;
  const encPen = includeEncumbrance ? Math.abs(derived.encumbrancePenalty) : 0;
  const totalMod = situationalMod - wholeImpPen - locImpPen - encPen - exertPen - sleepPen;
  const effectiveLevel = baseLevel + totalMod;
  const skillDebilityDiffPen = customCorpsLevel === null && activeSkillOpt?.checkDiffPenalty ? 4 : 0;
  const effectiveDifficulty = difficulty + skillDebilityDiffPen;
  const rawCorpsCalc = corpsRollTarget(effectiveLevel, effectiveDifficulty);
  // CORPS Basic p. 37: Unskilled Aptitude-only rolls NEVER auto-succeed; must always roll 1d10 and 10 always fails
  const aptitudeForcedRoll = rollingAptitude && rawCorpsCalc.diffDelta <= 0;
  const corpsCalc = aptitudeForcedRoll
    ? {
        ...rawCorpsCalc,
        label: '9 or less on 1d10 (90% · Apt — 10 fails)',
        target: 9,
        oddsPct: 90,
      }
    : rawCorpsCalc;
  const isLongShot = corpsCalc.target === 1 && corpsCalc.diffDelta >= 6 && corpsCalc.diffDelta <= 10;
  const longShotSecondTarget = isLongShot ? 11 - 2 * (corpsCalc.diffDelta - 5) : null;

  const pushRecord = (rec: DiceRollRecord) => {
    setHistory((prev) => [rec, ...prev].slice(0, 40));
    onRollCompleted?.(rec);
  };

  const handleRollCorpsTest = () => {
    const r1 = rollDie(10);
    let rolls: number[] = [r1];
    let outcome: DiceRollRecord['outcome'] = 'failure';
    let detail = '';
    const diffLabel = skillDebilityDiffPen > 0 ? `${effectiveDifficulty} (${difficulty}+4 Deb)` : `${effectiveDifficulty}`;

    if (corpsCalc.oddsPct >= 100 && !aptitudeForcedRoll) {
      outcome = 'auto_success';
      detail = `Lv ${effectiveLevel} vs Diff ${diffLabel} → AUTO SUCCESS (1d10 rolled ${r1})`;
    } else if (corpsCalc.oddsPct <= 0 || corpsCalc.target === null) {
      outcome = 'impossible';
      detail = `Lv ${effectiveLevel} vs Diff ${diffLabel} → IMPOSSIBLE (0% — 1d10 rolled ${r1})`;
    } else if (isLongShot && longShotSecondTarget !== null) {
      // CORPS Basic p. 39: Long Shot requires rolling a 1 on first 1d10, then confirming <= secondTarget on second 1d10
      if (r1 !== 1) {
        outcome = 'failure';
        detail = `Long Shot Lv ${effectiveLevel} vs Diff ${diffLabel} (1, then ≤${longShotSecondTarget}, ${corpsCalc.oddsPct}%) → Die 1 rolled ${r1} (FAIL — needed 1)`;
      } else {
        const r2 = rollDie(10);
        rolls = [r1, r2];
        const ok = r2 <= longShotSecondTarget;
        outcome = ok ? 'success' : 'failure';
        const margin = longShotSecondTarget - r2;
        detail = `Long Shot Lv ${effectiveLevel} vs Diff ${diffLabel} (1, then ≤${longShotSecondTarget}, ${corpsCalc.oddsPct}%) → Rolled [1, ${r2}] (${
          ok ? `LONG SHOT SUCCESS by ${margin}` : `CONFIRM FAIL by ${Math.abs(margin)}`
        })`;
      }
    } else {
      const ok = r1 <= corpsCalc.target;
      outcome = ok ? 'success' : 'failure';
      const margin = corpsCalc.target - r1;
      const aptTag = aptitudeForcedRoll ? ' [Aptitude — 10 fails]' : '';
      detail = `Lv ${effectiveLevel} vs Diff ${diffLabel} (Target ≤ ${corpsCalc.target}, ${corpsCalc.oddsPct}%)${aptTag} → Rolled ${r1} (${
        ok ? `SUCCESS by ${margin}` : `FAIL by ${Math.abs(margin)}`
      })`;
    }

    pushRecord({
      id: makeSafeId('roll'),
      timestampMs: Date.now(),
      characterName: character.name || 'Operative',
      label: activeLabel.split(' — ')[0],
      formula: isLongShot
        ? `Long Shot 1d10→1d10 (Lv ${effectiveLevel} vs Diff ${diffLabel})`
        : `1d10 (CORPS Lv ${effectiveLevel} vs Diff ${diffLabel})`,
      rolls,
      modifier: totalMod,
      total: rolls[rolls.length - 1],
      target: corpsCalc.target,
      outcome,
      detail,
    });
  };

  const handleRollVsTarget = () => {
    const r = rollDie(vsSides);
    const ok = r <= vsTarget;
    pushRecord({
      id: makeSafeId('roll'),
      timestampMs: Date.now(),
      characterName: character.name || 'Operative',
      label: vsLabel.trim() || `1d${vsSides} vs ${vsTarget}`,
      formula: `1d${vsSides} ≤ ${vsTarget}`,
      rolls: [r],
      modifier: 0,
      total: r,
      target: vsTarget,
      outcome: ok ? 'success' : 'failure',
      detail: `1d${vsSides} vs ≤${vsTarget} → Rolled ${r} (${ok ? `SUCCESS by ${vsTarget - r}` : `FAIL by ${r - vsTarget}`})`,
    });
  };

  const handleRollPoly = (override?: { count: number; sides: number; mod: number; label?: string }) => {
    const cnt = Math.max(1, Math.min(50, override?.count ?? diceCount));
    const sds = Math.max(2, Math.min(10000, override?.sides ?? diceSides));
    const mod = override?.mod ?? diceMod;
    const rolls: number[] = [];
    for (let i = 0; i < cnt; i++) rolls.push(rollDie(sds));
    const sum = rolls.reduce((a, b) => a + b, 0);
    const total = sum + mod;
    const modStr = mod !== 0 ? ` ${mod > 0 ? '+' : '−'} ${Math.abs(mod)}` : '';
    const formula = `${cnt}d${sds}${modStr}`;
    pushRecord({
      id: makeSafeId('roll'),
      timestampMs: Date.now(),
      characterName: character.name || 'Operative',
      label: override?.label || customRollLabel.trim() || formula,
      formula,
      rolls,
      modifier: mod,
      total,
      outcome: 'flat',
      detail: `${formula} → [${rolls.join(', ')}]${modStr} = ${total}`,
    });
  };

  const handleRollExpression = () => {
    const parsed = parseCustomExpression(exprInput);
    if (!parsed) return;
    setDiceCount(parsed.count);
    setDiceSides(parsed.sides);
    setDiceMod(parsed.mod);
    handleRollPoly({ ...parsed, label: exprInput.trim() });
  };

  const formatForCopy = (rec: DiceRollRecord) => {
    const badge =
      rec.outcome === 'auto_success'
        ? 'AUTO SUCCESS'
        : rec.outcome === 'success'
          ? 'SUCCESS'
          : rec.outcome === 'failure'
            ? 'FAILURE'
            : rec.outcome === 'impossible'
              ? 'IMPOSSIBLE'
              : `TOTAL ${rec.total}`;
    return `🎲 **${rec.characterName}** — **${rec.label}** | ${rec.detail} **[${badge}]**`;
  };

  const handleCopy = async (rec: DiceRollRecord) => {
    try {
      await navigator.clipboard.writeText(formatForCopy(rec));
      setCopiedId(rec.id);
      window.setTimeout(() => setCopiedId((cur) => (cur === rec.id ? null : cur)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleShare = async (rec: DiceRollRecord) => {
    if (!onShareRollToParty) return;
    setSharingId(rec.id);
    try {
      await onShareRollToParty(formatForCopy(rec), rec);
    } finally {
      setSharingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label="CORPS & Polyhedral Dice Roller"
      {...backdropDismissProps(onClose)}
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] shadow-xl">
        {/* Header */}
        <div className="px-3.5 py-2.5 border-b border-[var(--border-strong)] bg-[var(--bg-well)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Dices className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="text-sm font-bold">Dice &amp; CORPS Test Roller</h2>
            <span className="text-[11px] text-[var(--ink-muted)] hidden sm:inline">
              · {character.name || 'Active Operative'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dice roller"
            className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-3.5 py-2 border-b border-[var(--border-line)] bg-[var(--bg-canvas)] flex flex-wrap gap-1.5 text-xs">
          {(
            [
              ['corps_test', 'CORPS Skill / Attr Test (1d10)'],
              ['vs_target', '1d10 vs Target (≤ X)'],
              ['poly', 'Polyhedral & Custom (d4–d100)'],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setMode(k)}
              className={`px-2.5 py-1 border cursor-pointer ${
                mode === k
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                  : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)]'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="p-3.5 overflow-y-auto space-y-3.5 flex-1">
          {/* Mode 1: CORPS Skill / Attribute Test */}
          {mode === 'corps_test' && (
            <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 space-y-2.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <label className="sm:col-span-7">
                  <span className="text-[11px] text-[var(--ink-muted)] block mb-0.5">Character Skill or Attribute</span>
                  <select
                    value={selectedSkillKey}
                    onChange={(e) => {
                      const nextKey = e.target.value;
                      setSelectedSkillKey(nextKey);
                      setCustomCorpsLevel(null);
                      const nextOpt = skillOptions.find((o) => o.key === nextKey);
                      if (nextOpt?.group !== 'Attributes') {
                        setUseAttrAptitude(false);
                      }
                    }}
                    className="w-full px-2 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-xs"
                  >
                    <optgroup label="Attributes">
                      {skillOptions.filter((o) => o.group === 'Attributes').map((o) => (
                        <option key={o.key} value={o.key}>
                          {o.label}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Character Skills (1° / 2° / 3°)">
                      {skillOptions.filter((o) => o.group === 'Skills').map((o) => (
                        <option key={o.key} value={o.key}>
                          {o.label}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </label>

                <label className="sm:col-span-2">
                  <span className="text-[11px] text-[var(--ink-muted)] block mb-0.5">
                    Difficulty{skillDebilityDiffPen > 0 ? <strong className="text-[var(--danger)] ml-1">+4</strong> : null}
                  </span>
                  <CompactNumInput
                    min={0}
                    value={difficulty}
                    onChange={(n) => setDifficulty(Math.max(0, n))}
                    className="w-full px-2 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-right"
                  />
                </label>

                <label className="sm:col-span-3">
                  <span className="text-[11px] text-[var(--ink-muted)] block mb-0.5">Situational Mod</span>
                  <CompactNumInput
                    value={situationalMod}
                    onChange={(n) => setSituationalMod(n)}
                    className="w-full px-2 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-right"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-[11px]">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeEncumbrance}
                    onChange={(e) => setIncludeEncumbrance(e.target.checked)}
                    className="accent-[var(--accent)]"
                  />
                  <span>Apply Encumbrance ({derived.encumbrancePenalty})</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeExertionPen}
                    onChange={(e) => setIncludeExertionPen(e.target.checked)}
                    className="accent-[var(--accent)]"
                  />
                  <span>Apply Lost HLT Penalty (−{derived.exertionPenalty})</span>
                </label>
                {derived.sleepPenalty > 0 && (
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeSleepPen}
                      onChange={(e) => setIncludeSleepPen(e.target.checked)}
                      className="accent-[var(--accent)]"
                    />
                    <span className="text-[var(--warn)] font-semibold">
                      Apply Sleep Penalty (−{derived.sleepPenalty})
                    </span>
                  </label>
                )}
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeWholeImp && !character.disableAutoDamageEffects}
                    disabled={Boolean(character.disableAutoDamageEffects)}
                    onChange={(e) => setIncludeWholeImp(e.target.checked)}
                    className="accent-[var(--accent)] disabled:opacity-50"
                  />
                  <span className={character.disableAutoDamageEffects ? 'text-[var(--ink-muted)]' : ''}>
                    Apply Whole Body Imp (
                    {character.disableAutoDamageEffects ? 'Auto Off' : `−${rawWholeImp}`})
                  </span>
                </label>
                <label className="flex items-center gap-1.5">
                  <span className="text-[var(--ink-muted)]">Injured Loc:</span>
                  <select
                    value={character.disableAutoDamageEffects ? '' : damagedLocKey}
                    disabled={Boolean(character.disableAutoDamageEffects)}
                    onChange={(e) => setDamagedLocKey(e.target.value as '' | HitLocKey)}
                    className="px-1.5 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[11px] disabled:opacity-50"
                  >
                    <option value="">None (0)</option>
                    {HIT_LOCATION_META.filter((m) => m.key !== 'wholeBody').map((m) => {
                      const imp = Math.max(0, Number(character.hitLocs?.[m.key]?.imp) || 0);
                      return (
                        <option key={m.key} value={m.key}>
                          {m.label} (−{imp})
                        </option>
                      );
                    })}
                  </select>
                </label>
                {isAttrSelected && activeSkillOpt && (
                  <label className="flex items-center gap-1.5 cursor-pointer text-[var(--accent)] font-semibold">
                    <input
                      type="checkbox"
                      checked={useAttrAptitude}
                      onChange={(e) => setUseAttrAptitude(e.target.checked)}
                      className="accent-[var(--accent)]"
                    />
                    <span>
                      Roll Aptitude against test (Apt {activeSkillOpt.aptitude} · Basic p.37: 10 always fails)
                    </span>
                  </label>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-line)]">
                <div className="font-mono-num">
                  <span className="text-[var(--ink-muted)]">Effective Lv </span>
                  <strong className="text-sm">{effectiveLevel}</strong>
                  <span className="text-[var(--ink-muted)]"> vs Diff </span>
                  <strong className="text-sm">{effectiveDifficulty}</strong>
                  <span className="text-[var(--ink-muted)]"> → </span>
                  <span
                    className={`font-bold ${
                      corpsCalc.oddsPct >= 100
                        ? 'text-[var(--ok)]'
                        : corpsCalc.oddsPct <= 0
                          ? 'text-[var(--danger)]'
                          : 'text-[var(--accent)]'
                    }`}
                  >
                    {corpsCalc.label}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleRollCorpsTest}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer hover:opacity-90"
                >
                  <Dices className="w-4 h-4" />
                  Roll 1d10 Test
                </button>
              </div>
            </div>
          )}

          {/* Mode 2: 1d10 (or 1dN) vs X */}
          {mode === 'vs_target' && (
            <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 space-y-2.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <label className="sm:col-span-6">
                  <span className="text-[11px] text-[var(--ink-muted)] block mb-0.5">Roll Label</span>
                  <input
                    type="text"
                    value={vsLabel}
                    onChange={(e) => setVsLabel(e.target.value)}
                    placeholder="e.g. Luck Check, Ev. Fatal..."
                    className="w-full px-2 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-line)]"
                  />
                </label>
                <label className="sm:col-span-3">
                  <span className="text-[11px] text-[var(--ink-muted)] block mb-0.5">Die (1dN)</span>
                  <select
                    value={vsSides}
                    onChange={(e) => setVsSides(Number(e.target.value) || 10)}
                    className="w-full px-2 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num"
                  >
                    {POLY_DICE.map((d) => (
                      <option key={d} value={d}>
                        1d{d}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="sm:col-span-3">
                  <span className="text-[11px] text-[var(--ink-muted)] block mb-0.5">Target (Roll ≤ X)</span>
                  <CompactNumInput
                    min={1}
                    max={vsSides}
                    fallback={1}
                    value={vsTarget}
                    onChange={(n) => setVsTarget(Math.max(1, Math.min(vsSides, n)))}
                    className="w-full px-2 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-right"
                  />
                </label>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-line)]">
                <span className="font-mono-num text-[var(--ink-muted)]">
                  Chance of rolling ≤ {vsTarget} on 1d{vsSides}:{' '}
                  <strong className="text-[var(--accent)]">
                    {Math.round((Math.min(vsTarget, vsSides) / vsSides) * 100)}%
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={handleRollVsTarget}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer hover:opacity-90"
                >
                  <Dices className="w-4 h-4" />
                  Roll 1d{vsSides} vs {vsTarget}
                </button>
              </div>
            </div>
          )}

          {/* Mode 3: Polyhedral & Custom Formula */}
          {mode === 'poly' && (
            <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 space-y-2.5 text-xs">
              <div>
                <div className="text-[11px] text-[var(--ink-muted)] mb-1">Quick Single Die (Flat)</div>
                <div className="flex flex-wrap gap-1.5">
                  {POLY_DICE.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => handleRollPoly({ count: 1, sides: d, mod: 0, label: `1d${d} flat` })}
                      className="px-2.5 py-1 font-mono-num font-bold border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                    >
                      1d{d}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 pt-2 border-t border-[var(--border-line)]">
                <label className="col-span-2 sm:col-span-4">
                  <span className="text-[11px] text-[var(--ink-muted)] block mb-0.5">Formula (NdM±K)</span>
                  <input
                    type="text"
                    value={exprInput}
                    onChange={(e) => setExprInput(e.target.value)}
                    placeholder="e.g. 2d10+3, 3d6, 1d8-1"
                    className="w-full px-2 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num"
                  />
                </label>
                <label className="sm:col-span-2">
                  <span className="text-[11px] text-[var(--ink-muted)] block mb-0.5">Count</span>
                  <CompactNumInput
                    min={1}
                    max={50}
                    fallback={1}
                    value={diceCount}
                    onChange={(n) => {
                      const c = Math.max(1, Math.min(50, n));
                      setDiceCount(c);
                      setExprInput(`${c}d${diceSides}${diceMod ? signed(diceMod) : ''}`);
                    }}
                    className="w-full px-2 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-right"
                  />
                </label>
                <label className="sm:col-span-3">
                  <span className="text-[11px] text-[var(--ink-muted)] block mb-0.5">Sides</span>
                  <CompactNumInput
                    min={2}
                    max={10000}
                    fallback={10}
                    value={diceSides}
                    onChange={(n) => {
                      const s = Math.max(2, Math.min(10000, n));
                      setDiceSides(s);
                      setExprInput(`${diceCount}d${s}${diceMod ? signed(diceMod) : ''}`);
                    }}
                    className="w-full px-2 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-right"
                  />
                </label>
                <label className="sm:col-span-3">
                  <span className="text-[11px] text-[var(--ink-muted)] block mb-0.5">Modifier</span>
                  <CompactNumInput
                    min={-500}
                    max={500}
                    value={diceMod}
                    onChange={(n) => {
                      const m = Math.max(-500, Math.min(500, n));
                      setDiceMod(m);
                      setExprInput(`${diceCount}d${diceSides}${m ? signed(m) : ''}`);
                    }}
                    className="w-full px-2 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-right"
                  />
                </label>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  type="text"
                  value={customRollLabel}
                  onChange={(e) => setCustomRollLabel(e.target.value)}
                  placeholder="Optional roll note..."
                  className="flex-1 min-w-[160px] px-2 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-xs"
                />
                <button
                  type="button"
                  onClick={handleRollExpression}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer hover:opacity-90"
                >
                  <Dices className="w-4 h-4" />
                  Roll {exprInput.trim() || `${diceCount}d${diceSides}`}
                </button>
              </div>
            </div>
          )}

          {/* Roll History Log */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[var(--ink-main)]">Roll History ({history.length})</span>
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={() => setHistory([])}
                  className="inline-flex items-center gap-1 text-[11px] text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear Log
                </button>
              )}
            </div>

            {history.length === 0 ? (
              <div className="border border-dashed border-[var(--border-line)] bg-[var(--bg-canvas)] p-4 text-center text-xs text-[var(--ink-muted)]">
                Roll a CORPS skill test or custom die above to record results here.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                {history.map((rec) => {
                  const outcomeColor =
                    rec.outcome === 'auto_success' || rec.outcome === 'success'
                      ? 'border-[var(--ok)] bg-[var(--ok-soft)] text-[var(--ok)]'
                      : rec.outcome === 'failure' || rec.outcome === 'impossible'
                        ? 'border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]'
                        : 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]';
                  const outcomeLabel =
                    rec.outcome === 'auto_success'
                      ? 'AUTO SUCCESS'
                      : rec.outcome === 'success'
                        ? 'SUCCESS'
                        : rec.outcome === 'failure'
                          ? 'FAILURE'
                          : rec.outcome === 'impossible'
                            ? 'IMPOSSIBLE'
                            : `TOTAL ${rec.total}`;
                  return (
                    <div
                      key={rec.id}
                      className="border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-[var(--ink-main)]">{rec.label}</span>
                          <span className={`px-1.5 py-0.5 text-[10px] font-mono-num font-bold border ${outcomeColor}`}>
                            {outcomeLabel}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono-num text-[var(--ink-muted)] mt-0.5">
                          {rec.detail}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleCopy(rec)}
                          title="Copy roll result for Discord"
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
                        >
                          {copiedId === rec.id ? <Check className="w-3 h-3 text-[var(--ok)]" /> : <Copy className="w-3 h-3" />}
                          {copiedId === rec.id ? 'Copied' : 'Copy'}
                        </button>
                        {canShareToParty && onShareRollToParty && (
                          <button
                            type="button"
                            disabled={sharingId === rec.id}
                            onClick={() => void handleShare(rec)}
                            title="Post roll to live Party Chat"
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] cursor-pointer disabled:opacity-50"
                          >
                            <Send className="w-3 h-3" />
                            Party
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
