import React from 'react';
import {
  CHARGE_SOURCE_LABELS,
  CharDerived,
  ChargeSource,
  FundableAssetFields,
  calcItemFundingSplit,
  calcLoanMonthlyPayment,
} from '../engine/characterMath';
import { CompactNumInput } from './FormFields';

interface MultiPoolFundingBarProps {
  asset: FundableAssetFields;
  onUpdate: (patch: Partial<FundableAssetFields>) => void;
  locked?: boolean;
  derived?: CharDerived;
  /** Optional extra trailing controls (e.g. armor soak/BT or weapon DV on equipment rows) */
  trailing?: React.ReactNode;
}

export const MultiPoolFundingBar: React.FC<MultiPoolFundingBarProps> = ({
  asset,
  onUpdate,
  locked = false,
  derived,
  trailing,
}) => {
  const cost = Math.max(0, Math.round(Number(asset.costCr) || 0));
  const chargeTo: ChargeSource = asset.chargeTo || 'free';
  const sp = calcItemFundingSplit(asset);

  if (locked) {
    if (cost <= 0 && !(asset.monthlyCostCr && asset.monthlyCostCr > 0)) return null;
    const parts: string[] = [];
    if (sp.goodsCr > 0) parts.push(`Goods ${sp.goodsCr.toLocaleString()} Cr`);
    if (sp.bankCr > 0) parts.push(`Bank ${sp.bankCr.toLocaleString()} Cr`);
    if (sp.loanCr > 0) parts.push(`Loan ${sp.loanCr.toLocaleString()} Cr`);
    if (sp.incomeCr > 0) parts.push(`Income ${sp.incomeCr.toLocaleString()} Cr`);
    return (
      <div className="pt-1 border-t border-[var(--border-line)] flex flex-wrap items-center gap-2 text-[11px] font-mono-num text-[var(--ink-muted)]">
        {cost > 0 && (
          <span>
            Cost: <strong className="text-[var(--ink-main)]">{cost.toLocaleString()} Cr</strong>
            {parts.length > 0 ? ` (${parts.join(' + ')})` : ' (Owned)'}
          </span>
        )}
        {asset.monthlyCostCr && asset.monthlyCostCr > 0 ? (
          <span>
            · Upkeep: <strong className="text-[var(--ink-main)]">{asset.monthlyCostCr.toLocaleString()} Cr/mo</strong>
            {asset.chargeMonthlyTo === 'income' ? ' (Income)' : ' (Off)'}
          </span>
        ) : null}
      </div>
    );
  }

  const allocatedSplit = sp.goodsCr + sp.bankCr + sp.loanCr;
  const splitDelta = cost - allocatedSplit; // >0 means unallocated, <0 means over-allocated

  const handleSourceChange = (nextSrc: ChargeSource) => {
    if (nextSrc === 'split') {
      const prevSp = calcItemFundingSplit(asset);
      const hasPrev = prevSp.goodsCr + prevSp.bankCr + prevSp.loanCr > 0;
      if (hasPrev) {
        onUpdate({
          chargeTo: 'split',
          splitGoodsCr: prevSp.goodsCr,
          splitBankCr: prevSp.bankCr,
          splitLoanCr: prevSp.loanCr,
        });
      } else {
        const half = Math.floor(cost / 2);
        onUpdate({
          chargeTo: 'split',
          splitGoodsCr: half,
          splitBankCr: Math.max(0, cost - half),
          splitLoanCr: 0,
        });
      }
    } else if (nextSrc === 'loan') {
      const downBank = Math.max(0, Math.round(Number(asset.loanDownPaymentCr ?? sp.bankCr) || 0));
      const downGoods = Math.max(0, Math.round(Number(asset.loanDownGoodsCr ?? sp.goodsCr) || 0));
      const clampedBank = Math.min(cost, downBank);
      const clampedGoods = Math.min(Math.max(0, cost - clampedBank), downGoods);
      const financed = Math.max(0, cost - clampedBank - clampedGoods);
      const estMonthly = asset.monthlyCostCr || calcLoanMonthlyPayment(financed);
      onUpdate({
        chargeTo: 'loan',
        loanDownPaymentCr: clampedBank,
        loanDownGoodsCr: clampedGoods,
        monthlyCostCr: estMonthly,
        chargeMonthlyTo: 'income',
      });
    } else {
      onUpdate({ chargeTo: nextSrc });
    }
  };

  const handleCostChange = (v: number) => {
    const nextCost = Math.max(0, Math.round(v));
    if (chargeTo === 'split') {
      const curGoods = Math.min(nextCost, sp.goodsCr);
      const curLoan = Math.min(Math.max(0, nextCost - curGoods), sp.loanCr);
      const nextBank = Math.max(0, nextCost - curGoods - curLoan);
      onUpdate({
        costCr: nextCost,
        splitGoodsCr: curGoods,
        splitBankCr: nextBank,
        splitLoanCr: curLoan,
      });
    } else {
      onUpdate({ costCr: nextCost });
    }
  };

  const fillRemainderInto = (pool: 'goods' | 'bank' | 'loan') => {
    if (pool === 'goods') {
      const nextG = Math.max(0, cost - sp.bankCr - sp.loanCr);
      onUpdate({ splitGoodsCr: nextG, splitBankCr: sp.bankCr, splitLoanCr: sp.loanCr });
    } else if (pool === 'bank') {
      const nextB = Math.max(0, cost - sp.goodsCr - sp.loanCr);
      onUpdate({ splitGoodsCr: sp.goodsCr, splitBankCr: nextB, splitLoanCr: sp.loanCr });
    } else {
      const nextL = Math.max(0, cost - sp.goodsCr - sp.bankCr);
      onUpdate({ splitGoodsCr: sp.goodsCr, splitBankCr: sp.bankCr, splitLoanCr: nextL });
    }
  };

  const remainingGoodsHint = derived ? `Material Goods left: ${derived.materialGoodsCr.toLocaleString()} Cr` : 'Amount paid from Material Goods';
  const remainingBankHint = derived ? `In the Bank left: ${derived.inTheBankCr.toLocaleString()} Cr` : 'Amount paid from In the Bank';
  const remainingLoanHint = derived
    ? `Loan Cap left: ${Math.max(0, derived.loanCapacityRemainingCr).toLocaleString()} Cr (Cap ${derived.maxLoanedGoodsCr.toLocaleString()} Cr)`
    : 'Amount financed via CORPS 10× Loan Cap';

  return (
    <div className="pt-1 border-t border-[var(--border-line)] space-y-1.5 text-[11px]">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1">
          <span className="text-[var(--ink-muted)]">Upfront:</span>
          <select
            value={chargeTo}
            onChange={(e) => handleSourceChange(e.target.value as ChargeSource)}
            className="px-1.5 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[11px]"
          >
            {Object.entries(CHARGE_SOURCE_LABELS).map(([k, lbl]) => (
              <option key={k} value={k}>
                {lbl}
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center gap-1">
          <CompactNumInput
            value={cost}
            min={0}
            fallback={0}
            onChange={handleCostChange}
            className="w-20 px-1 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-right"
          />
          <span className="text-[var(--ink-muted)]">Cr</span>
        </label>

        <label
          className="flex items-center gap-1"
          title="Recurring monthly upkeep (mortgage, loan installment, insurance, rent, docking, maintenance)"
        >
          <span className="text-[var(--ink-muted)]">Upkeep:</span>
          <CompactNumInput
            value={asset.monthlyCostCr ?? 0}
            min={0}
            fallback={0}
            onChange={(v) => onUpdate({ monthlyCostCr: Math.max(0, Math.round(v)) })}
            className="w-16 px-1 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-right"
          />
          <span className="text-[var(--ink-muted)]">/mo</span>
          <select
            value={asset.chargeMonthlyTo || 'none'}
            onChange={(e) =>
              onUpdate({ chargeMonthlyTo: e.target.value as 'none' | 'income' })
            }
            className="px-1 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[10.5px]"
          >
            <option value="none">Off</option>
            <option value="income">Income</option>
          </select>
        </label>

        {trailing}
      </div>

      {/* Multi-Pool Split Editor: Material Goods + In the Bank + Loan simultaneously */}
      {chargeTo === 'split' && (
        <div className="flex flex-wrap items-center gap-2 px-2 py-1.5 border border-[var(--accent)]/50 bg-[var(--accent-soft)]/35 text-[10.5px]">
          <div className="flex items-center gap-1" title={remainingGoodsHint}>
            <span className="text-[var(--ink-muted)] font-semibold">Goods:</span>
            <CompactNumInput
              value={sp.goodsCr}
              min={0}
              fallback={0}
              onChange={(v) =>
                onUpdate({
                  splitGoodsCr: Math.max(0, Math.round(v)),
                  splitBankCr: sp.bankCr,
                  splitLoanCr: sp.loanCr,
                })
              }
              className="w-16 px-1 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-right"
            />
            <button
              type="button"
              onClick={() => fillRemainderInto('goods')}
              title="Put remaining cost into Material Goods"
              className="px-1 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[9.5px] text-[var(--ink-muted)] hover:text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer"
            >
              Rest
            </button>
          </div>

          <div className="flex items-center gap-1" title={remainingBankHint}>
            <span className="text-[var(--ink-muted)] font-semibold">Bank:</span>
            <CompactNumInput
              value={sp.bankCr}
              min={0}
              fallback={0}
              onChange={(v) =>
                onUpdate({
                  splitGoodsCr: sp.goodsCr,
                  splitBankCr: Math.max(0, Math.round(v)),
                  splitLoanCr: sp.loanCr,
                })
              }
              className="w-16 px-1 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-right"
            />
            <button
              type="button"
              onClick={() => fillRemainderInto('bank')}
              title="Put remaining cost into In the Bank"
              className="px-1 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[9.5px] text-[var(--ink-muted)] hover:text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer"
            >
              Rest
            </button>
          </div>

          <div className="flex items-center gap-1" title={remainingLoanHint}>
            <span className="text-[var(--accent-sec)] font-semibold">Loan:</span>
            <CompactNumInput
              value={sp.loanCr}
              min={0}
              fallback={0}
              onChange={(v) =>
                onUpdate({
                  splitGoodsCr: sp.goodsCr,
                  splitBankCr: sp.bankCr,
                  splitLoanCr: Math.max(0, Math.round(v)),
                })
              }
              className="w-16 px-1 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-right"
            />
            <button
              type="button"
              onClick={() => fillRemainderInto('loan')}
              title="Finance remaining cost via Loan"
              className="px-1 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[9.5px] text-[var(--ink-muted)] hover:text-[var(--accent-sec)] hover:border-[var(--accent-sec)] cursor-pointer"
            >
              Rest
            </button>
          </div>

          <div className="flex items-center gap-1.5 ml-auto flex-wrap">
            <span
              className={`font-mono-num font-semibold ${
                splitDelta === 0
                  ? 'text-[var(--ok)]'
                  : splitDelta > 0
                    ? 'text-[var(--warn)]'
                    : 'text-[var(--danger)]'
              }`}
            >
              {splitDelta === 0
                ? 'Balanced'
                : splitDelta > 0
                  ? `${splitDelta.toLocaleString()} Cr left`
                  : `Over by ${Math.abs(splitDelta).toLocaleString()} Cr`}
            </span>
            <button
              type="button"
              onClick={() => {
                const half = Math.floor(cost / 2);
                onUpdate({ splitGoodsCr: half, splitBankCr: Math.max(0, cost - half), splitLoanCr: 0 });
              }}
              className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--accent)] font-semibold cursor-pointer hover:border-[var(--accent)] whitespace-nowrap"
              title="Split 50/50 between Material Goods and Bank"
            >
              50/50
            </button>
            {sp.loanCr > 0 && (
              <button
                type="button"
                onClick={() =>
                  onUpdate({
                    monthlyCostCr: calcLoanMonthlyPayment(sp.loanCr),
                    chargeMonthlyTo: 'income',
                  })
                }
                title={`Set CORPS p. 29 standard 2.5%/mo financing payment (${calcLoanMonthlyPayment(sp.loanCr).toLocaleString()} Cr/mo)`}
                className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--accent-sec)] font-semibold cursor-pointer hover:border-[var(--accent-sec)] whitespace-nowrap"
              >
                2.5%/mo
              </button>
            )}
          </div>
        </div>
      )}

      {/* Loan Mode with Dual Down Payment (Material Goods + Bank) */}
      {chargeTo === 'loan' && (
        <div className="flex flex-wrap items-center gap-2 px-2 py-1.5 border border-[var(--accent-sec)]/60 bg-[var(--accent-sec-soft)]/35 text-[10.5px]">
          <label className="flex items-center gap-1" title={remainingGoodsHint}>
            <span className="text-[var(--ink-muted)] font-semibold">Down (Goods):</span>
            <CompactNumInput
              value={asset.loanDownGoodsCr ?? 0}
              min={0}
              max={cost}
              fallback={0}
              onChange={(v) => {
                const g = Math.max(0, Math.min(cost, Math.round(v)));
                const b = Math.min(Math.max(0, cost - g), Math.max(0, Math.round(Number(asset.loanDownPaymentCr) || 0)));
                onUpdate({ loanDownGoodsCr: g, loanDownPaymentCr: b });
              }}
              className="w-16 px-1 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-right"
            />
          </label>
          <label className="flex items-center gap-1" title={remainingBankHint}>
            <span className="text-[var(--ink-muted)] font-semibold">Down (Bank):</span>
            <CompactNumInput
              value={asset.loanDownPaymentCr ?? 0}
              min={0}
              max={cost}
              fallback={0}
              onChange={(v) => {
                const b = Math.max(0, Math.min(cost, Math.round(v)));
                const g = Math.min(Math.max(0, cost - b), Math.max(0, Math.round(Number(asset.loanDownGoodsCr) || 0)));
                onUpdate({ loanDownPaymentCr: b, loanDownGoodsCr: g });
              }}
              className="w-16 px-1 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-right"
            />
          </label>
          <span className="font-mono-num text-[var(--accent-sec)] font-semibold" title={remainingLoanHint}>
            Financed: {sp.loanCr.toLocaleString()} Cr
          </span>
          <button
            type="button"
            onClick={() =>
              onUpdate({
                monthlyCostCr: calcLoanMonthlyPayment(sp.loanCr),
                chargeMonthlyTo: 'income',
              })
            }
            title={`Set CORPS p. 29 standard 2.5%/mo financing payment (${calcLoanMonthlyPayment(sp.loanCr).toLocaleString()} Cr/mo)`}
            className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--accent-sec)] font-semibold cursor-pointer hover:border-[var(--accent-sec)] whitespace-nowrap ml-auto"
          >
            2.5%/mo
          </button>
        </div>
      )}
    </div>
  );
};
