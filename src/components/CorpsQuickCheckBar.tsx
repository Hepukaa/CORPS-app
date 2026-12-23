import React, { useMemo, useState } from 'react';
import { Crosshair, Dices, Flame, RotateCcw, Send, ShieldAlert, X } from 'lucide-react';
import {
  CharDerived,
  CharEquipmentItem,
  CorpsCharacter,
  HitLocKey,
} from '../engine/characterMath';
import {
  CorpsCheckResult,
  CorpsCombatantState,
  computeAimBonus,
  computeCombatantDefenses,
  computeMultiActionDiffPenalty,
  evaluateCorpsCheck,
} from '../engine/corpsCombatEngine';

export interface QuickCheckRequest {
  label: string;
  baseLevel: number;
  kind: 'attribute' | 'skill' | 'weapon' | 'power';
  isPhysical?: boolean;
  weaponItem?: CharEquipmentItem;
  weaponDv?: string;
}

interface CorpsQuickCheckBarProps {
  request: QuickCheckRequest | null;
  character: CorpsCharacter;
  derived: CharDerived;
  activeCombatant?: CorpsCombatantState | null;
  onClose: () => void;
  onConsumeWeaponAmmo?: (itemId: string) => void;
  onShareRollToParty?: (summaryText: string) => Promise<void> | void;
  onNotify?: (msg: string) => void;
}

export const CorpsQuickCheckBar: React.FC<CorpsQuickCheckBarProps> = ({
  request,
  character,
  derived,
  activeCombatant = null,
  onClose,
  onConsumeWeaponAmmo,
  onShareRollToParty,
  onNotify,
}) => {
  const [baseDifficulty, setBaseDifficulty] = useState<number>(6);
  const [extraDiffMod, setExtraDiffMod] = useState<number>(0);
  const [extraSkillMod, setExtraSkillMod] = useState<number>(0);
  const [woundLocMode, setWoundLocMode] = useState<'worst' | 'none' | HitLocKey>('worst');
  const [applyEncumbrance, setApplyEncumbrance] = useState<boolean>(true);
  const [applySleep, setApplySleep] = useState<boolean>(true);
  const [applyExertion, setApplyExertion] = useState<boolean>(true);
  const [applyDebility, setApplyDebility] = useState<boolean>(true);
  const [applyCombatMods, setApplyCombatMods] = useState<boolean>(true);
  const [lastResult, setLastResult] = useState<CorpsCheckResult | null>(null);
  const [posting, setPosting] = useState(false);

  const worstWound = useMemo(() => {
    let worst = 0;
    let worstLabel = 'None';
    for (const row of derived.hitLocRows || []) {
      const pen = Math.max(0, row.totalSkillPenalty || row.imp || 0);
      if (pen > worst) {
        worst = pen;
        worstLabel = row.label;
      }
    }
    return { worst, worstLabel };
  }, [derived.hitLocRows]);

  const hasNaturalDebility = useMemo(
    () =>
      derived.currentHlt <= 0 ||
      (derived.hitLocRows || []).some((r) => r.lt >= 10 || r.imp >= 5),
    [derived.currentHlt, derived.hitLocRows]
  );

  const woundPenalty = useMemo(() => {
    if (woundLocMode === 'none') return 0;
    if (woundLocMode === 'worst') return worstWound.worst;
    const row = (derived.hitLocRows || []).find((r) => r.key === woundLocMode);
    return Math.max(0, row?.totalSkillPenalty || row?.imp || 0);
  }, [woundLocMode, worstWound.worst, derived.hitLocRows]);

  const encPenaltyNeg = useMemo(() => {
    if (!applyEncumbrance || !request?.isPhysical) return 0;
    return -Math.abs(derived.encumbrancePenalty || 0);
  }, [applyEncumbrance, request?.isPhysical, derived.encumbrancePenalty]);

  const sleepPenalty = useMemo(() => {
    if (!applySleep) return 0;
    return Math.abs(derived.sleepPenalty || 0);
  }, [applySleep, derived.sleepPenalty]);

  const exertionPenalty = useMemo(() => {
    if (!applyExertion) return 0;
    return Math.abs(derived.exertionPenalty || 0);
  }, [applyExertion, derived.exertionPenalty]);

  const combatMultiPen = useMemo(() => {
    if (!applyCombatMods || !activeCombatant) return 0;
    return computeMultiActionDiffPenalty(activeCombatant.actionsTakenThisTurn || 0);
  }, [applyCombatMods, activeCombatant]);

  const combatDefAtkPen = useMemo(() => {
    if (!applyCombatMods || !activeCombatant) return 0;
    return computeCombatantDefenses(activeCombatant).attackPenaltyFromDefense;
  }, [applyCombatMods, activeCombatant]);

  const combatAimBonus = useMemo(() => {
    if (!applyCombatMods || !activeCombatant || request?.kind !== 'weapon') return 0;
    return computeAimBonus(activeCombatant.aimSeconds || 0, request.weaponItem?.rm);
  }, [applyCombatMods, activeCombatant, request?.kind, request?.weaponItem?.rm]);

  if (!request) return null;

  const checkInput = {
    label: request.label,
    baseSkill: request.baseLevel,
    difficulty: baseDifficulty,
    woundPenalty,
    encumbrancePenalty: encPenaltyNeg,
    sleepPenalty,
    exertionPenalty,
    naturalDebility: Boolean(applyDebility && hasNaturalDebility),
    multiActionPenalty: combatMultiPen,
    defenseAttackPenalty: combatDefAtkPen,
    aimBonus: combatAimBonus,
    miscSkillMod: extraSkillMod,
    miscDiffMod: extraDiffMod,
    isAttack: request.kind === 'weapon',
  };

  const preview = evaluateCorpsCheck({ ...checkInput, forcedRoll: 1 });

  const runRoll = () => {
    const res = evaluateCorpsCheck(checkInput);
    setLastResult(res);
    return res;
  };

  const handleFireAndRoll = () => {
    const res = runRoll();
    if (request.weaponItem && onConsumeWeaponAmmo) {
      onConsumeWeaponAmmo(request.weaponItem.id);
    }
    onNotify?.(res.summaryText);
  };

  const handleShare = async () => {
    if (!onShareRollToParty || !lastResult) return;
    setPosting(true);
    try {
      const wpnNote = request.weaponDv ? ` | DV ${request.weaponDv}` : '';
      const detail =
        lastResult.breakdown.length > 2
          ? ` [${lastResult.breakdown.slice(2).join(', ')}]`
          : '';
      await onShareRollToParty(`${lastResult.summaryText}${wpnNote}${detail}`);
    } finally {
      setPosting(false);
    }
  };

  const ammoCur = request.weaponItem?.ammo?.enabled ? request.weaponItem.ammo.loaded : undefined;
  const ammoMax = request.weaponItem?.ammo?.enabled ? request.weaponItem.ammo.capacity : undefined;

  return (
    <div className="fixed bottom-4 right-4 z-[85] w-[min(430px,calc(100vw-2rem))] border-2 border-[var(--accent)] bg-[var(--bg-surface)] shadow-2xl text-xs">
      <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[var(--accent)] text-[var(--accent-fg)]">
        <div className="flex items-center gap-1.5 min-w-0">
          {request.kind === 'weapon' ? (
            <Crosshair className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <Dices className="w-3.5 h-3.5 shrink-0" />
          )}
          <span className="font-bold truncate">CORPS Check · {request.label}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-0.5 hover:opacity-80 cursor-pointer"
          aria-label="Close quick check"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-3 space-y-2.5">
        <div className="grid grid-cols-3 gap-1.5 text-center font-mono-num">
          <div className="border border-[var(--border-line)] bg-[var(--bg-well)] p-1.5">
            <div className="text-[10px] uppercase text-[var(--ink-muted)]">Eff. Skill</div>
            <div className="text-sm font-bold text-[var(--accent)]">
              {preview.effectiveSkill}
              <span className="text-[10px] text-[var(--ink-muted)] font-normal ml-1">
                (base {request.baseLevel})
              </span>
            </div>
          </div>
          <div className="border border-[var(--border-line)] bg-[var(--bg-well)] p-1.5">
            <div className="text-[10px] uppercase text-[var(--ink-muted)]">Eff. Diff</div>
            <div className="text-sm font-bold text-[var(--ink-main)]">{preview.effectiveDifficulty}</div>
          </div>
          <div className="border border-[var(--border-line)] bg-[var(--bg-well)] p-1.5">
            <div className="text-[10px] uppercase text-[var(--ink-muted)]">Target</div>
            <div className="text-sm font-bold text-[var(--ok)]">
              {preview.outcome === 'auto_success'
                ? 'AUTO'
                : preview.outcome === 'impossible'
                  ? 'Long Shot'
                  : `≤ ${preview.targetRoll}`}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <label className="space-y-0.5">
            <span className="text-[10px] uppercase font-semibold text-[var(--ink-muted)]">
              Difficulty
            </span>
            <input
              type="number"
              min={1}
              max={30}
              value={baseDifficulty}
              onChange={(e) => setBaseDifficulty(Math.max(1, parseInt(e.target.value, 10) || 1))}
              className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-well)] font-mono-num text-xs"
            />
          </label>
          <label className="space-y-0.5">
            <span className="text-[10px] uppercase font-semibold text-[var(--ink-muted)]">
              ±Skill Mod
            </span>
            <input
              type="number"
              min={-20}
              max={20}
              value={extraSkillMod}
              onChange={(e) => setExtraSkillMod(parseInt(e.target.value, 10) || 0)}
              className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-well)] font-mono-num text-xs"
            />
          </label>
          <label className="space-y-0.5">
            <span className="text-[10px] uppercase font-semibold text-[var(--ink-muted)]">
              ±Diff Mod
            </span>
            <input
              type="number"
              min={-20}
              max={20}
              value={extraDiffMod}
              onChange={(e) => setExtraDiffMod(parseInt(e.target.value, 10) || 0)}
              className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-well)] font-mono-num text-xs"
            />
          </label>
        </div>

        <div className="border border-[var(--border-line)] bg-[var(--bg-well)] p-2 space-y-1.5 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[var(--ink-muted)] flex items-center gap-1">
              <ShieldAlert className="w-3 h-3 text-amber-500" />
              Auto-Pulled Sheet Penalties
            </span>
            <select
              value={woundLocMode}
              onChange={(e) => setWoundLocMode(e.target.value as 'worst' | 'none' | HitLocKey)}
              className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[10px]"
            >
              <option value="worst">
                Worst Wound ({worstWound.worst > 0 ? `-${worstWound.worst} ${worstWound.worstLabel}` : '0'})
              </option>
              <option value="none">Ignore Wounds (0)</option>
              {(derived.hitLocRows || []).map((row) => (
                <option key={row.key} value={row.key}>
                  {row.label} ({row.totalSkillPenalty > 0 ? `-${row.totalSkillPenalty}` : '0'})
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[10px]">
            {request.isPhysical && (
              <label className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyEncumbrance}
                  onChange={(e) => setApplyEncumbrance(e.target.checked)}
                />
                <span>Enc {derived.encumbrancePenalty ? `-${Math.abs(derived.encumbrancePenalty)}` : '0'}</span>
              </label>
            )}
            <label className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] cursor-pointer">
              <input
                type="checkbox"
                checked={applySleep}
                onChange={(e) => setApplySleep(e.target.checked)}
              />
              <span>Sleep {derived.sleepPenalty ? `-${Math.abs(derived.sleepPenalty)}` : '0'}</span>
            </label>
            <label className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] cursor-pointer">
              <input
                type="checkbox"
                checked={applyExertion}
                onChange={(e) => setApplyExertion(e.target.checked)}
              />
              <span>Exert {derived.exertionPenalty ? `-${Math.abs(derived.exertionPenalty)}` : '0'}</span>
            </label>
            {hasNaturalDebility && (
              <label className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyDebility}
                  onChange={(e) => setApplyDebility(e.target.checked)}
                />
                <span>Debility +4 Diff</span>
              </label>
            )}
            {activeCombatant && (
              <label className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-[var(--accent)]/40 bg-[var(--accent)]/10 text-[var(--accent)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyCombatMods}
                  onChange={(e) => setApplyCombatMods(e.target.checked)}
                />
                <span>
                  Combat{combatMultiPen > 0 ? ` +${combatMultiPen}D` : ''}
                  {combatDefAtkPen > 0 ? ` -${combatDefAtkPen}Sk` : ''}
                  {combatAimBonus > 0 ? ` -${combatAimBonus}Aim` : ''}
                </span>
              </label>
            )}
          </div>
          {request.weaponDv && (
            <div className="text-[10px] font-mono-num text-[var(--ink-muted)] pt-0.5 border-t border-[var(--border-line)] flex items-center justify-between">
              <span>Weapon DV: <strong className="text-[var(--ink-main)]">{request.weaponDv}</strong></span>
              {typeof ammoMax === 'number' && ammoMax > 0 && (
                <span>
                  Ammo: <strong className={ammoCur === 0 ? 'text-[var(--danger)]' : 'text-[var(--ink-main)]'}>{ammoCur ?? 0}/{ammoMax}</strong>
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => runRoll()}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 font-bold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
          >
            <Dices className="w-3.5 h-3.5" />
            <span>Roll 1d10</span>
          </button>
          {request.weaponItem &&
            onConsumeWeaponAmmo &&
            typeof ammoMax === 'number' &&
            ammoMax > 0 && (
              <button
                type="button"
                disabled={(ammoCur ?? 0) <= 0}
                onClick={handleFireAndRoll}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold border border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 disabled:opacity-40 cursor-pointer"
                title="Roll attack and spend 1 round of ammo from this weapon"
              >
                <Flame className="w-3.5 h-3.5" />
                <span>Fire (−1)</span>
              </button>
            )}
          <button
            type="button"
            onClick={() => {
              setExtraDiffMod(0);
              setExtraSkillMod(0);
              setLastResult(null);
            }}
            className="p-1.5 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
            title="Reset modifiers"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {lastResult && (
          <div
            className={`p-2 border font-mono-num text-[11px] space-y-1 ${
              lastResult.outcome === 'auto_success' || lastResult.outcome === 'success'
                ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : lastResult.outcome === 'graze'
                  ? 'border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                  : 'border-red-500/50 bg-red-500/10 text-red-700 dark:text-red-300'
            }`}
          >
            <div className="flex items-center justify-between gap-2 font-bold">
              <span>{lastResult.summaryText}</span>
              {onShareRollToParty && (
                <button
                  type="button"
                  disabled={posting}
                  onClick={() => void handleShare()}
                  className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] border border-current hover:opacity-80 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-2.5 h-2.5" />
                  <span>Party</span>
                </button>
              )}
            </div>
            {character.name && (
              <div className="text-[10px] opacity-80">
                Operative: {character.name} · {lastResult.breakdown.join(' · ')}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
