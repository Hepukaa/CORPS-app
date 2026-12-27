import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  Hand,
  Package,
  Plus,
  RotateCcw,
  Search,
  Share2,
  Split,
  Trash2,
  Users,
} from 'lucide-react';
import {
  CharEquipmentItem,
  CharJournalEntry,
  CorpsCharacter,
  calcItemTotalMassKg,
  savedBuildToEquipment,
} from '../engine/characterMath';
import {
  SpaceTimeCharacter,
  STWalletTx,
  getSTCarryState,
} from '../engine/spacetimeMath';
import { CORPS_CORE_ITEMS, coreItemToEquipment } from '../data/corpsCoreItems';
import {
  PartyCarryRecord,
  PartyCollection,
  PartySplitPurchase,
  PartyStashItem,
  SavedBuild,
  SharedCharacterSnapshot,
  SplitContribution,
  SplitFundingSource,
  addPartyStashItem,
  claimPartyStashItem,
  createPartyActionRequest,
  createPartySplitPurchase,
  deletePartySplitPurchase,
  deletePartyStashItem,
  makeSafeId,
  resolveMemberBlockedUids,
  resolveMemberCarryPolicy,
  updatePartyCredits,
  updatePartySplitPurchase,
  updatePartyStashItem,
  upsertPartyCarry,
} from '../lib/storage';
import {
  ActiveSheetOverlay,
  UnifiedMemberBalance,
  UnifiedPartyGearRow,
  buildStashPayloadFromUnifiedGear,
  extractUnifiedPartyMemberGear,
  findLinkedSplitPurchase,
  getUnifiedPartyMemberBalances,
  parsePartySharedMeta,
  parsePartyStashEquipStats,
  parseSplitContributions,
  withPartySharedMeta,
} from '../lib/partySharedGear';
import {
  ParsedPartyMember,
  PartySplitPurchasePanel,
} from './PartyCollaborationPanels';
import { SplitBillPrefillDraft } from './PartyVehiclesTab';

type HubSubView = 'stash' | 'player_gear' | 'split_bills';

export interface PartyStashGearHubProps {
  user: User | null;
  displayName: string;
  partyMeta: PartyCollection;
  partyMembers: SharedCharacterSnapshot[];
  parsedPartyMembers: ParsedPartyMember[];
  partyStash: PartyStashItem[];
  partyCarries: PartyCarryRecord[];
  partySplitPurchases: PartySplitPurchase[];
  allBuilds: SavedBuild[];
  activeCharacter: CorpsCharacter;
  activeCharRecordId: string | null;
  activeSpaceTimeCharacter?: SpaceTimeCharacter;
  activeSpaceTimeRecordId?: string | null;
  myCarrierChar: ParsedPartyMember | null;
  splitBillPrefill?: SplitBillPrefillDraft | null;
  onClearSplitBillPrefill?: () => void;
  onClaimItemToActiveCharacter: (item: CharEquipmentItem) => void;
  onDepositItemFromActiveCharacter: (itemId: string, qtyToRemove: number) => void;
  onDepositItemFromActiveSpaceTime?: (
    subtype: 'ranged_weapon' | 'hth_weapon' | 'armor' | 'gear',
    itemId: string
  ) => void;
  onApplyJournalEntry?: (entry: CharJournalEntry) => void;
  onApplySpaceTimeWalletTx?: (tx: STWalletTx) => void;
  onLogActivity?: (kind: 'stash' | 'purchase' | 'carry', summary: string, detail?: string) => void;
  onNotify: (msg: string) => void;
}

function makeDeductionJournalEntry(
  partyName: string,
  purchaseName: string,
  c: SplitContribution,
  isRefund = false
): CharJournalEntry {
  const today = new Date().toISOString().slice(0, 10);
  const srcLabel =
    c.source === 'goods'
      ? 'Material Goods'
      : c.source === 'income'
        ? 'Monthly Income'
        : 'Bank';
  const sign = isRefund ? 1 : -1;
  return {
    id: makeSafeId('jrn'),
    date: today,
    title: isRefund ? `Split Refund: ${purchaseName}` : `Shared Gear: ${purchaseName}`,
    notes: isRefund
      ? `Refunded ${c.amountCr.toLocaleString()} Cr to ${srcLabel} in Party "${partyName}".`
      : `Paid ${c.amountCr.toLocaleString()} Cr from ${srcLabel} in Party "${partyName}".`,
    apDelta: 0,
    spDelta: 0,
    aspDelta: 0,
    bankDelta: c.source === 'bank' ? sign * c.amountCr : 0,
    goodsDelta: c.source === 'goods' ? sign * c.amountCr : 0,
    incomeDelta: c.source === 'income' ? sign * c.amountCr : 0,
  };
}

function makeStWalletSplitTx(
  partyName: string,
  purchaseName: string,
  amountCr: number,
  isRefund = false
): STWalletTx {
  const today = new Date().toISOString().slice(0, 10);
  return {
    id: makeSafeId('tx'),
    date: today,
    kind: isRefund ? 'income' : 'spend',
    account: 'debit_card',
    amountCr,
    netCr: amountCr,
    lossCr: 0,
    note: isRefund
      ? `Shared Gear Refund: ${purchaseName} (${partyName})`
      : `Shared Gear Share: ${purchaseName} (${partyName})`,
  };
}

/** Inline flexible split-cost editor & individual Pay My Share panel attached directly to a Party Stash item */
const InlineStashSplitPanel: React.FC<{
  user: User | null;
  partyMeta: PartyCollection;
  stashItem: PartyStashItem;
  linkedSplit: PartySplitPurchase | null;
  memberBalances: UnifiedMemberBalance[];
  activeCharRecordId: string | null;
  activeSpaceTimeRecordId?: string | null;
  onCreateLinkedSplit: (
    stashItem: PartyStashItem,
    totalCostCr: number,
    contributions: SplitContribution[]
  ) => Promise<void>;
  onApplyJournalEntry?: (entry: CharJournalEntry) => void;
  onApplySpaceTimeWalletTx?: (tx: STWalletTx) => void;
  onLogActivity?: (kind: 'stash' | 'purchase' | 'carry', summary: string, detail?: string) => void;
  onNotify: (msg: string) => void;
}> = ({
  user,
  partyMeta,
  stashItem,
  linkedSplit,
  memberBalances,
  activeCharRecordId,
  activeSpaceTimeRecordId,
  onCreateLinkedSplit,
  onApplyJournalEntry,
  onApplySpaceTimeWalletTx,
  onLogActivity,
  onNotify,
}) => {
  const defaultTotal = Math.max(
    0,
    Math.round(
      linkedSplit?.totalCostCr ??
        Math.max(0, Number(stashItem.unitCostCr) || 0) * Math.max(1, Math.round(stashItem.qty || 1))
    )
  );
  const [totalCostInput, setTotalCostInput] = useState(String(defaultTotal));
  const [draftAmounts, setDraftAmounts] = useState<Record<string, string>>({});
  const [draftSources, setDraftSources] = useState<Record<string, SplitFundingSource>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const contributions = useMemo(
    () => parseSplitContributions(linkedSplit),
    [linkedSplit]
  );

  const totalCostCr = linkedSplit
    ? Math.max(0, Math.round(linkedSplit.totalCostCr || 0))
    : Math.max(0, Math.round(Number(totalCostInput) || 0));

  const pledgedCr = contributions.reduce((s, c) => s + Math.max(0, Math.round(c.amountCr || 0)), 0);
  const paidCr = contributions
    .filter((c) => c.applied)
    .reduce((s, c) => s + Math.max(0, Math.round(c.amountCr || 0)), 0);
  const remainingToPledge = totalCostCr - pledgedCr;
  const remainingToPay = Math.max(0, totalCostCr - paidCr);

  const getContribFor = (key: string) => contributions.find((c) => c.charId === key) || null;

  const getDraftAmount = (key: string): string => {
    if (draftAmounts[key] !== undefined) return draftAmounts[key];
    const ex = getContribFor(key);
    return ex ? String(ex.amountCr) : '';
  };

  const getDraftSource = (mem: UnifiedMemberBalance): SplitFundingSource => {
    const key = mem.snap.id;
    if (draftSources[key]) return draftSources[key];
    const ex = getContribFor(key);
    if (ex) return ex.source;
    return mem.system === 'spacetime' ? 'st_wallet' : 'bank';
  };

  const handleAutoSplitEqual = async () => {
    if (!user || memberBalances.length === 0) {
      onNotify('Link at least one party member before splitting costs.');
      return;
    }
    const total = Math.max(0, Math.round(totalCostCr));
    if (total <= 0) {
      onNotify('Set a total cost greater than 0 Cr to split.');
      return;
    }
    const count = memberBalances.length;
    const base = Math.floor(total / count);
    let remainder = total - base * count;

    const nextContribs: SplitContribution[] = memberBalances.map((mem) => {
      const existing = getContribFor(mem.snap.id);
      const amt = base + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder -= 1;
      // Preserve already-paid entries if they already exist
      if (existing?.applied) return existing;
      return {
        uid: mem.snap.ownerId,
        charId: mem.snap.id,
        charName: mem.snap.name,
        source: existing?.source || (mem.system === 'spacetime' ? 'st_wallet' : 'bank'),
        amountCr: amt,
        applied: false,
      };
    });

    setBusyKey('split_equal');
    try {
      if (!linkedSplit) {
        await onCreateLinkedSplit(stashItem, total, nextContribs);
      } else {
        await updatePartySplitPurchase(partyMeta.id, linkedSplit.id, {
          contributions: nextContribs,
          status: linkedSplit.status === 'settled' ? 'purchased' : linkedSplit.status,
        });
      }
      setDraftAmounts({});
      onNotify(`Split ${total.toLocaleString()} Cr equally across ${count} party members.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update split shares.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveRowShare = async (
    targetKey: string,
    mem: UnifiedMemberBalance | null,
    amountCr: number,
    source: SplitFundingSource,
    payNow: boolean
  ) => {
    if (!user) {
      onNotify('Sign in with Google first.');
      return;
    }
    const cleanAmt = Math.max(0, Math.round(amountCr || 0));
    const existing = getContribFor(targetKey);
    if (existing?.applied && !payNow) {
      onNotify('This share is already Paid. Click Refund / Edit first to change it.');
      return;
    }

    if (payNow && targetKey === '__party_pool__') {
      if (cleanAmt <= 0) return;
      if (partyMeta.partyCreditsCr < cleanAmt) {
        onNotify(`Party Credits Pool only has ${partyMeta.partyCreditsCr.toLocaleString()} Cr.`);
        return;
      }
    }

    let nextList = contributions.filter((c) => c.charId !== targetKey);
    let createdEntry: SplitContribution | null = null;

    if (cleanAmt > 0) {
      if (targetKey === '__party_pool__') {
        createdEntry = {
          uid: '__party_pool__',
          charId: '__party_pool__',
          charName: 'Party Credits Pool',
          source: 'party_credits',
          amountCr: cleanAmt,
          applied: payNow,
        };
      } else if (mem) {
        const canPaySelf = payNow && mem.snap.ownerId === user.uid;
        createdEntry = {
          uid: mem.snap.ownerId,
          charId: mem.snap.id,
          charName: mem.snap.name,
          source,
          amountCr: cleanAmt,
          applied: canPaySelf,
        };
      }
      if (createdEntry) nextList = [...nextList, createdEntry];
    }

    setBusyKey(targetKey);
    try {
      if (payNow && targetKey === '__party_pool__' && cleanAmt > 0) {
        await updatePartyCredits(partyMeta.id, partyMeta.partyCreditsCr - cleanAmt);
      }

      const nextPaidSum = nextList
        .filter((c) => c.applied)
        .reduce((s, c) => s + Math.max(0, Math.round(c.amountCr || 0)), 0);
      const nextStatus: 'open' | 'purchased' | 'settled' =
        totalCostCr > 0 && nextPaidSum >= totalCostCr && nextList.length > 0 && nextList.every((c) => c.applied)
          ? 'settled'
          : linkedSplit?.status === 'purchased'
            ? 'purchased'
            : 'open';

      if (!linkedSplit) {
        await onCreateLinkedSplit(stashItem, Math.max(totalCostCr, cleanAmt), nextList);
      } else {
        await updatePartySplitPurchase(partyMeta.id, linkedSplit.id, {
          contributions: nextList,
          status: nextStatus,
        });
      }

      if (createdEntry && createdEntry.applied && mem && createdEntry.uid === user.uid) {
        if (mem.system === 'spacetime') {
          if (onApplySpaceTimeWalletTx) {
            onApplySpaceTimeWalletTx(
              makeStWalletSplitTx(partyMeta.name, stashItem.name, createdEntry.amountCr, false)
            );
          } else {
            onNotify(
              `Marked ${createdEntry.amountCr.toLocaleString()} Cr Paid for ${mem.snap.name} (open SpaceTime sheet to log wallet spend).`
            );
          }
        } else if (onApplyJournalEntry) {
          if (activeCharRecordId && activeCharRecordId !== mem.snap.id) {
            onNotify(
              `Paid ${createdEntry.amountCr.toLocaleString()} Cr for ${mem.snap.name}. Switch to ${mem.snap.name}'s sheet if you want the Wealth Journal entry on that sheet.`
            );
          }
          onApplyJournalEntry(makeDeductionJournalEntry(partyMeta.name, stashItem.name, createdEntry, false));
        }
        onLogActivity?.(
          'purchase',
          `${mem.snap.name} paid ${createdEntry.amountCr.toLocaleString()} Cr share for "${stashItem.name}"`
        );
      } else if (payNow && targetKey === '__party_pool__' && cleanAmt > 0) {
        onLogActivity?.(
          'purchase',
          `Party Credits Pool contributed ${cleanAmt.toLocaleString()} Cr toward "${stashItem.name}"`
        );
        onNotify(`Deducted ${cleanAmt.toLocaleString()} Cr from Party Credits Pool.`);
      } else if (cleanAmt === 0) {
        onNotify(`Cleared share on "${stashItem.name}".`);
      } else {
        onNotify(`Updated share (${cleanAmt.toLocaleString()} Cr) on "${stashItem.name}".`);
      }

      setDraftAmounts((prev) => {
        const next = { ...prev };
        delete next[targetKey];
        return next;
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save split share.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRefundRow = async (
    entry: SplitContribution,
    mem: UnifiedMemberBalance | null
  ) => {
    if (!user || !linkedSplit) return;
    if (entry.charId === '__party_pool__') {
      setBusyKey('__party_pool__');
      try {
        await updatePartyCredits(partyMeta.id, partyMeta.partyCreditsCr + entry.amountCr);
        const nextList = contributions.map((c) =>
          c.charId === '__party_pool__' ? { ...c, applied: false } : c
        );
        await updatePartySplitPurchase(partyMeta.id, linkedSplit.id, {
          contributions: nextList,
          status: 'open',
        });
        onNotify(`Refunded ${entry.amountCr.toLocaleString()} Cr to Party Credits Pool.`);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Refund failed.');
      } finally {
        setBusyKey(null);
      }
      return;
    }

    if (entry.uid !== user.uid) return;
    setBusyKey(entry.charId);
    try {
      const nextList = contributions.map((c) =>
        c.charId === entry.charId ? { ...c, applied: false } : c
      );
      await updatePartySplitPurchase(partyMeta.id, linkedSplit.id, {
        contributions: nextList,
        status: 'open',
      });
      if (mem?.system === 'spacetime') {
        onApplySpaceTimeWalletTx?.(
          makeStWalletSplitTx(partyMeta.name, stashItem.name, entry.amountCr, true)
        );
      } else {
        onApplyJournalEntry?.(
          makeDeductionJournalEntry(partyMeta.name, stashItem.name, entry, true)
        );
      }
      onNotify(`Refunded ${entry.amountCr.toLocaleString()} Cr share for "${stashItem.name}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not refund share.');
    } finally {
      setBusyKey(null);
    }
  };

  const poolEntry = getContribFor('__party_pool__');
  const poolDraftVal = getDraftAmount('__party_pool__');

  return (
    <div className="mt-2 pt-2.5 border-t border-[var(--border-line)] space-y-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-num">
          <span className="font-semibold text-[var(--ink-main)]">Split Cost</span>
          <span className="text-[var(--ink-muted)]" aria-hidden="true">·</span>
          {!linkedSplit ? (
            <label className="inline-flex items-center gap-1">
              <span className="text-[var(--ink-muted)]">Total Cr</span>
              <input
                type="text"
                inputMode="numeric"
                value={totalCostInput}
                onChange={(e) => setTotalCostInput(e.target.value)}
                className="w-24 px-1.5 py-0.5 text-[11px] font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)]"
              />
            </label>
          ) : (
            <span>
              Total <strong className="text-[var(--ink-main)]">{totalCostCr.toLocaleString()} Cr</strong>
            </span>
          )}
          <span className="text-[var(--ink-muted)]" aria-hidden="true">·</span>
          <span className="text-[var(--ok)]">
            Paid {paidCr.toLocaleString()} Cr
          </span>
          <span className="text-[var(--ink-muted)]" aria-hidden="true">·</span>
          <span className={remainingToPay === 0 && totalCostCr > 0 ? 'text-[var(--ok)] font-semibold' : 'text-[var(--warn)]'}>
            {remainingToPay === 0 && totalCostCr > 0
              ? 'Fully Paid'
              : `${remainingToPay.toLocaleString()} Cr left to pay`}
          </span>
          {remainingToPledge !== 0 && (
            <>
              <span className="text-[var(--ink-muted)]" aria-hidden="true">·</span>
              <span className={remainingToPledge > 0 ? 'text-[var(--ink-muted)]' : 'text-[var(--danger)]'}>
                {remainingToPledge > 0
                  ? `${remainingToPledge.toLocaleString()} Cr unallocated`
                  : `${Math.abs(remainingToPledge).toLocaleString()} Cr over-allocated`}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {user && linkedSplit?.status !== 'settled' && (
            <button
              type="button"
              disabled={busyKey === 'split_equal' || memberBalances.length === 0}
              onClick={() => void handleAutoSplitEqual()}
              className="px-2.5 py-1 text-[11px] font-medium border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] text-[var(--ink-main)] cursor-pointer whitespace-nowrap disabled:opacity-40"
            >
              Split Equally ({memberBalances.length})
            </button>
          )}
          {user && linkedSplit && (linkedSplit.createdByUid === user.uid || partyMeta.ownerId === user.uid) && (
            <button
              type="button"
              onClick={() => void deletePartySplitPurchase(partyMeta.id, linkedSplit.id)}
              title="Remove split bill"
              className="px-2 py-1 text-[11px] border border-[var(--border-line)] text-[var(--danger)] hover:border-[var(--danger)] cursor-pointer whitespace-nowrap"
            >
              Clear Bill
            </button>
          )}
        </div>
      </div>

      {/* Party Credits Pool Row */}
      <div className="divide-y divide-[var(--border-line)] border border-[var(--border-line)] bg-[var(--bg-surface)]">
        <div className="px-2.5 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="font-medium text-[var(--ink-main)]">Party Credits Pool</div>
            <div className="text-[10.5px] font-mono-num text-[var(--ink-muted)]">
              Available: {partyMeta.partyCreditsCr.toLocaleString()} Cr
              {poolEntry && (
                <>
                  {' '}· {poolEntry.applied ? 'Paid' : 'Pledged'} {poolEntry.amountCr.toLocaleString()} Cr
                </>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {poolEntry?.applied ? (
              <>
                <span className="text-[11px] font-mono-num font-semibold text-[var(--ok)]">
                  Paid {poolEntry.amountCr.toLocaleString()} Cr
                </span>
                {user && linkedSplit?.status !== 'settled' && (
                  <button
                    type="button"
                    disabled={busyKey === '__party_pool__'}
                    onClick={() => void handleRefundRow(poolEntry, null)}
                    className="px-2 py-1 text-[10.5px] border border-[var(--border-line)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer whitespace-nowrap"
                  >
                    Refund
                  </button>
                )}
              </>
            ) : (
              user &&
              linkedSplit?.status !== 'settled' && (
                <>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={poolDraftVal}
                    onChange={(e) =>
                      setDraftAmounts((prev) => ({ ...prev, __party_pool__: e.target.value }))
                    }
                    placeholder="0 Cr"
                    className="w-20 px-1.5 py-1 text-[11px] font-mono-num border border-[var(--border-line)] bg-[var(--bg-canvas)] text-right"
                  />
                  <button
                    type="button"
                    disabled={busyKey === '__party_pool__' || (Number(poolDraftVal) || 0) <= 0}
                    onClick={() =>
                      void handleSaveRowShare(
                        '__party_pool__',
                        null,
                        Number(poolDraftVal) || 0,
                        'party_credits',
                        true
                      )
                    }
                    className="px-2.5 py-1 text-[11px] font-semibold border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] text-[var(--ink-main)] cursor-pointer whitespace-nowrap disabled:opacity-40"
                  >
                    Pay from Pool
                  </button>
                </>
              )
            )}
          </div>
        </div>

        {/* Per-Member Flexible Share Rows (CORPS + SpaceTime) */}
        {memberBalances.length === 0 ? (
          <div className="px-2.5 py-3 text-[11px] text-[var(--ink-muted)]">
            No characters are linked to this Party yet. Link characters in the Roster tab to split costs individually.
          </div>
        ) : (
          memberBalances.map((mem) => {
            const key = mem.snap.id;
            const entry = getContribFor(key);
            const isOwn = Boolean(user && mem.snap.ownerId === user.uid);
            const isActiveChar =
              (mem.system === 'corps' && activeCharRecordId === key) ||
              (mem.system === 'spacetime' && activeSpaceTimeRecordId === key);
            const draftVal = getDraftAmount(key);
            const src = getDraftSource(mem);
            const numVal = Math.max(0, Math.round(Number(draftVal) || 0));
            const isPaid = Boolean(entry?.applied);

            return (
              <div
                key={key}
                className="px-2.5 py-2 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="font-semibold text-[var(--ink-main)] truncate">
                      {mem.snap.name}
                    </span>
                    <span className="text-[10.5px] text-[var(--ink-muted)] whitespace-nowrap">
                      · {mem.snap.ownerName}
                    </span>
                    <span className="text-[10.5px] text-[var(--ink-muted)] whitespace-nowrap">
                      · {mem.system === 'spacetime' ? 'SpaceTime' : 'CORPS'}
                    </span>
                    {isActiveChar && (
                      <span className="text-[10.5px] text-[var(--accent)] font-medium whitespace-nowrap">
                        · Active Sheet
                      </span>
                    )}
                  </div>
                  <div className="text-[10.5px] font-mono-num text-[var(--ink-muted)]">
                    {mem.system === 'spacetime' ? (
                      <>Wallet: {mem.stWallet.toLocaleString()} Cr</>
                    ) : (
                      <>
                        Bank {mem.bank.toLocaleString()} Cr · Goods {mem.goods.toLocaleString()} Cr ·
                        Inc {mem.income.toLocaleString()} Cr/mo
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {isPaid && entry ? (
                    <>
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono-num font-semibold text-[var(--ok)] whitespace-nowrap">
                        <Check className="w-3.5 h-3.5" />
                        <span>
                          Paid {entry.amountCr.toLocaleString()} Cr (
                          {entry.source === 'st_wallet'
                            ? 'Wallet'
                            : entry.source === 'goods'
                              ? 'Goods'
                              : entry.source === 'income'
                                ? 'Income'
                                : 'Bank'}
                          )
                        </span>
                      </span>
                      {isOwn && linkedSplit?.status !== 'settled' && (
                        <button
                          type="button"
                          disabled={busyKey === key}
                          onClick={() => void handleRefundRow(entry, mem)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[10.5px] border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer whitespace-nowrap disabled:opacity-40"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Refund / Edit</span>
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      {mem.system === 'corps' ? (
                        <select
                          value={src}
                          disabled={!user || linkedSplit?.status === 'settled'}
                          onChange={(e) =>
                            setDraftSources((prev) => ({
                              ...prev,
                              [key]: e.target.value as SplitFundingSource,
                            }))
                          }
                          className="px-1.5 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                        >
                          <option value="bank">Bank</option>
                          <option value="goods">Material Goods</option>
                          <option value="income">Monthly Income</option>
                        </select>
                      ) : (
                        <span className="text-[10.5px] font-mono-num text-[var(--ink-muted)] px-1">
                          Wallet
                        </span>
                      )}
                      <input
                        type="text"
                        inputMode="numeric"
                        value={draftVal}
                        disabled={!user || linkedSplit?.status === 'settled'}
                        onChange={(e) =>
                          setDraftAmounts((prev) => ({ ...prev, [key]: e.target.value }))
                        }
                        placeholder="0 Cr"
                        className="w-20 px-1.5 py-1 text-[11px] font-mono-num border border-[var(--border-line)] bg-[var(--bg-canvas)] text-right"
                      />
                      {user && linkedSplit?.status !== 'settled' && (
                        <button
                          type="button"
                          disabled={busyKey === key}
                          onClick={() =>
                            void handleSaveRowShare(key, mem, numVal, src, false)
                          }
                          className="px-2 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] text-[var(--ink-main)] cursor-pointer whitespace-nowrap disabled:opacity-40"
                        >
                          Set
                        </button>
                      )}
                      {isOwn && linkedSplit?.status !== 'settled' && (
                        <button
                          type="button"
                          disabled={busyKey === key || numVal <= 0}
                          onClick={() =>
                            void handleSaveRowShare(key, mem, numVal, src, true)
                          }
                          className="px-2.5 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer whitespace-nowrap disabled:opacity-40"
                        >
                          Pay My Share
                        </button>
                      )}
                      {!isOwn && entry && entry.amountCr > 0 && (
                        <span className="text-[10.5px] font-mono-num text-[var(--warn)] whitespace-nowrap">
                          Unpaid
                        </span>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export const PartyStashGearHub: React.FC<PartyStashGearHubProps> = ({
  user,
  displayName,
  partyMeta,
  partyMembers,
  parsedPartyMembers,
  partyStash,
  partyCarries,
  partySplitPurchases,
  allBuilds,
  activeCharacter,
  activeCharRecordId,
  activeSpaceTimeCharacter,
  activeSpaceTimeRecordId,
  myCarrierChar,
  splitBillPrefill,
  onClearSplitBillPrefill,
  onClaimItemToActiveCharacter,
  onDepositItemFromActiveCharacter,
  onDepositItemFromActiveSpaceTime,
  onApplyJournalEntry,
  onApplySpaceTimeWalletTx,
  onLogActivity,
  onNotify,
}) => {
  const [subView, setSubView] = useState<HubSubView>('stash');
  const [creditsDeltaInput, setCreditsDeltaInput] = useState('');
  const [addDrawerOpen, setAddDrawerOpen] = useState(false);

  // Add item form state
  const [addMode, setAddMode] = useState<'custom' | 'core' | 'build' | 'deposit'>('custom');
  const [addAsShared, setAddAsShared] = useState(true);
  const [customName, setCustomName] = useState('');
  const [customQty, setCustomQty] = useState('1');
  const [customCost, setCustomCost] = useState('0');
  const [customMonthlyCr, setCustomMonthlyCr] = useState('0');
  const [customMass, setCustomMass] = useState('0');
  const [customNotes, setCustomNotes] = useState('');
  const [coreSearch, setCoreSearch] = useState('');
  const [selectedBuildId, setSelectedBuildId] = useState('');
  const [depositKey, setDepositKey] = useState('');
  const [removeFromSheetOnDeposit, setRemoveFromSheetOnDeposit] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expandedSplitIds, setExpandedSplitIds] = useState<Record<string, boolean>>({});

  // All Player Gear filters
  const [gearSearch, setGearSearch] = useState('');
  const [gearOwnerFilter, setGearOwnerFilter] = useState<string>('all');
  const [gearSystemFilter, setGearSystemFilter] = useState<'all' | 'corps' | 'spacetime'>('all');
  const [gearStatusFilter, setGearStatusFilter] = useState<'all' | 'equipped' | 'stowed'>('all');
  const [gearKindFilter, setGearKindFilter] = useState<'all' | 'weapon' | 'armor' | 'gear'>('all');

  // If a Split Bill prefill arrives (e.g. from Group Vehicles), jump to Split Bills view automatically
  useEffect(() => {
    if (splitBillPrefill) {
      setSubView('split_bills');
    }
  }, [splitBillPrefill]);

  const activeOverlay = useMemo<ActiveSheetOverlay>(
    () => ({
      corpsCharId: activeCharRecordId,
      corpsChar: activeCharacter,
      stCharId: activeSpaceTimeRecordId,
      stChar: activeSpaceTimeCharacter,
    }),
    [activeCharRecordId, activeCharacter, activeSpaceTimeRecordId, activeSpaceTimeCharacter]
  );

  // All equipped + stowed gear across ALL CORPS & SpaceTime linked members (with live active-sheet overlay)
  const unifiedPlayerGear = useMemo(
    () => extractUnifiedPartyMemberGear(partyMembers, activeOverlay),
    [partyMembers, activeOverlay]
  );

  // Unified financial balances across CORPS + SpaceTime linked members
  const memberBalances = useMemo(
    () => getUnifiedPartyMemberBalances(partyMembers, activeOverlay),
    [partyMembers, activeOverlay]
  );

  // Determine the signed-in user's preferred character in this party for "Hold / Carry"
  const myHoldingMember = useMemo(() => {
    if (!user) return null;
    const myMembers = memberBalances.filter((m) => m.snap.ownerId === user.uid);
    if (myMembers.length === 0) return null;
    return (
      myMembers.find(
        (m) =>
          (m.system === 'corps' && activeCharRecordId && m.snap.id === activeCharRecordId) ||
          (m.system === 'spacetime' &&
            activeSpaceTimeRecordId &&
            m.snap.id === activeSpaceTimeRecordId)
      ) || myMembers[0]
    );
  }, [user, memberBalances, activeCharRecordId, activeSpaceTimeRecordId]);

  const equipBuilds = useMemo(
    () => allBuilds.filter((b) => b.category !== 'power'),
    [allBuilds]
  );

  const filteredCoreItems = useMemo(() => {
    const q = coreSearch.trim().toLowerCase();
    return CORPS_CORE_ITEMS.filter(
      (i) =>
        !q ||
        i.name.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q) ||
        (i.notes || '').toLowerCase().includes(q)
    ).slice(0, 40);
  }, [coreSearch]);

  // Combined depositable items from BOTH active CORPS and active SpaceTime sheets
  const depositableSheetOptions = useMemo(() => {
    const opts: Array<{
      key: string;
      system: 'corps' | 'spacetime';
      label: string;
      name: string;
      costCr: number;
      monthlyCr: number;
      massKg: number;
      isEquipped: boolean;
      corpsItem?: CharEquipmentItem;
      stSubtype?: 'ranged_weapon' | 'hth_weapon' | 'armor' | 'gear';
      stItemId?: string;
      stRow?: UnifiedPartyGearRow;
    }> = [];

    for (const eq of activeCharacter.equipment || []) {
      const isEq = Boolean(eq.equipped && eq.slot !== 'stowed');
      opts.push({
        key: `corps:${eq.id}`,
        system: 'corps',
        label: `[CORPS · ${isEq ? eq.slot : 'stowed'}] ${eq.name} (${calcItemTotalMassKg(eq).toFixed(1)} kg · ${(eq.costCr || 0).toLocaleString()} Cr)`,
        name: eq.name,
        costCr: Math.max(0, Number(eq.costCr) || 0),
        monthlyCr: Math.max(0, Number((eq as { monthlyCr?: number }).monthlyCr) || 0),
        massKg: Math.round(calcItemTotalMassKg(eq) * 100) / 100,
        isEquipped: isEq,
        corpsItem: eq,
      });
    }

    if (activeSpaceTimeCharacter) {
      const stSnapStub: SharedCharacterSnapshot = {
        id: activeSpaceTimeRecordId || activeSpaceTimeCharacter.id,
        parentId: partyMeta.id,
        ownerId: user?.uid || '',
        ownerName: displayName,
        name: activeSpaceTimeCharacter.name || 'SpaceTime Operative',
        occupation: activeSpaceTimeCharacter.background || '',
        age: Number(activeSpaceTimeCharacter.age) || 20,
        folder: activeSpaceTimeCharacter.folder || 'General',
        presencePrivacy: 'public',
        payloadJson: JSON.stringify(activeSpaceTimeCharacter),
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      };
      const stRows = extractUnifiedPartyMemberGear([stSnapStub], {
        stCharId: stSnapStub.id,
        stChar: activeSpaceTimeCharacter,
      });
      for (const r of stRows) {
        opts.push({
          key: `st:${r.stSubtype}:${r.itemId}`,
          system: 'spacetime',
          label: `[SpaceTime · ${r.readinessLabel}] ${r.name} (${r.massKg} kg · ${r.costCr.toLocaleString()} Cr)`,
          name: r.name,
          costCr: r.costCr,
          monthlyCr: 0,
          massKg: r.massKg,
          isEquipped: r.isEquipped,
          stSubtype: r.stSubtype,
          stItemId: r.itemId,
          stRow: r,
        });
      }
    }

    return opts;
  }, [activeCharacter, activeSpaceTimeCharacter, activeSpaceTimeRecordId, user?.uid, displayName]);

  // Split stash into Shared-Across-Party items vs Standard Claimable Loot
  const { sharedStashItems, regularStashItems } = useMemo(() => {
    const shared: PartyStashItem[] = [];
    const regular: PartyStashItem[] = [];
    for (const st of partyStash) {
      if (parsePartySharedMeta(st).sharedAcrossParty) shared.push(st);
      else regular.push(st);
    }
    return { sharedStashItems: shared, regularStashItems: regular };
  }, [partyStash]);

  const openSplitCount = useMemo(
    () => partySplitPurchases.filter((sp) => sp.status !== 'settled').length,
    [partySplitPurchases]
  );

  // Carry map for All Player Gear
  const carriedByMap = useMemo(() => {
    const map = new Map<string, PartyCarryRecord>();
    for (const c of partyCarries) {
      for (const itemId of c.itemIds || []) {
        map.set(`${c.targetCharId}:${itemId}`, c);
      }
    }
    return map;
  }, [partyCarries]);

  const filteredPlayerGear = useMemo(() => {
    const q = gearSearch.trim().toLowerCase();
    return unifiedPlayerGear.filter((row) => {
      if (gearOwnerFilter !== 'all' && row.ownerSnap.id !== gearOwnerFilter) return false;
      if (gearSystemFilter !== 'all' && row.system !== gearSystemFilter) return false;
      if (gearStatusFilter === 'equipped' && !row.isEquipped) return false;
      if (gearStatusFilter === 'stowed' && row.isEquipped) return false;
      if (gearKindFilter !== 'all' && row.kind !== gearKindFilter) return false;
      if (
        q &&
        !row.name.toLowerCase().includes(q) &&
        !row.summary.toLowerCase().includes(q) &&
        !row.notes.toLowerCase().includes(q) &&
        !row.ownerSnap.name.toLowerCase().includes(q) &&
        !row.ownerSnap.ownerName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [
    unifiedPlayerGear,
    gearSearch,
    gearOwnerFilter,
    gearSystemFilter,
    gearStatusFilter,
    gearKindFilter,
  ]);

  // Count items per linked member for the member dropdown
  const gearCountByMemberId = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of unifiedPlayerGear) {
      counts.set(r.ownerSnap.id, (counts.get(r.ownerSnap.id) || 0) + 1);
    }
    return counts;
  }, [unifiedPlayerGear]);

  const activeCharLinked = useMemo(() => {
    if (!activeCharRecordId && !activeSpaceTimeRecordId) return false;
    return partyMembers.some(
      (m) => m.id === activeCharRecordId || m.id === activeSpaceTimeRecordId
    );
  }, [partyMembers, activeCharRecordId, activeSpaceTimeRecordId]);

  const handleAdjustCredits = async (delta: number) => {
    if (!user) return;
    try {
      await updatePartyCredits(partyMeta.id, partyMeta.partyCreditsCr + delta);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update Party Credits.');
    }
  };

  /** Creates a linked Split Purchase for a Party Stash item and stores splitPurchaseId inside itemJson */
  const handleCreateLinkedSplitForStash = async (
    st: PartyStashItem,
    totalCostCr: number,
    contributions: SplitContribution[]
  ) => {
    if (!user) return;
    const spPayload = withPartySharedMeta(st.itemJson, {
      sharedAcrossParty: true,
    });
    let spObj: Record<string, unknown> = {};
    try {
      spObj = JSON.parse(spPayload) as Record<string, unknown>;
    } catch {
      spObj = {};
    }
    spObj.__partyShared = {
      ...(typeof spObj.__partyShared === 'object' && spObj.__partyShared
        ? (spObj.__partyShared as Record<string, unknown>)
        : {}),
      stashItemId: st.id,
      sharedAcrossParty: true,
    };

    const purchaseId = await createPartySplitPurchase(user.uid, displayName, partyMeta.id, {
      itemName: st.name,
      totalCostCr: Math.max(0, Math.round(totalCostCr)),
      unitMassKg: st.unitMassKg,
      category: st.category || 'shared',
      notes: st.notes || '',
      itemJson: JSON.stringify(spObj),
      deliveryTarget: 'stash',
      recipientCharId: '',
      recipientCharName: '',
      contributions,
      status: 'open',
    });

    const updatedStashJson = withPartySharedMeta(st.itemJson, {
      sharedAcrossParty: true,
      splitPurchaseId: purchaseId,
    });
    await updatePartyStashItem(partyMeta.id, st.id, { itemJson: updatedStashJson });
    setExpandedSplitIds((prev) => ({ ...prev, [st.id]: true }));
  };

  const makeEqualContributions = (totalCostCr: number): SplitContribution[] => {
    const total = Math.max(0, Math.round(totalCostCr));
    if (total <= 0 || memberBalances.length === 0) return [];
    const base = Math.floor(total / memberBalances.length);
    let rem = total - base * memberBalances.length;
    return memberBalances.map((mem) => {
      const amt = base + (rem > 0 ? 1 : 0);
      if (rem > 0) rem -= 1;
      return {
        uid: mem.snap.ownerId,
        charId: mem.snap.id,
        charName: mem.snap.name,
        source: mem.system === 'spacetime' ? 'st_wallet' : 'bank',
        amountCr: amt,
        applied: false,
      };
    });
  };

  const handleToggleSharedFlag = async (st: PartyStashItem, nextShared: boolean) => {
    if (!user) {
      onNotify('Sign in with Google first.');
      return;
    }
    setBusyId(`share:${st.id}`);
    try {
      const nextJson = withPartySharedMeta(st.itemJson, {
        sharedAcrossParty: nextShared,
        holderCharId: nextShared ? parsePartySharedMeta(st).holderCharId : '',
        holderCharName: nextShared ? parsePartySharedMeta(st).holderCharName : '',
        holderUid: nextShared ? parsePartySharedMeta(st).holderUid : '',
      });
      await updatePartyStashItem(partyMeta.id, st.id, { itemJson: nextJson });
      onLogActivity?.(
        'stash',
        nextShared
          ? `${displayName} marked "${st.name}" as Shared Across Party`
          : `${displayName} moved "${st.name}" back to standard Party Stash`
      );
      onNotify(
        nextShared
          ? `"${st.name}" is now Shared Across Party — it appears on every member's sheet!`
          : `"${st.name}" moved back to standard claimable loot.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update shared status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleHolder = async (st: PartyStashItem) => {
    if (!user) {
      onNotify('Sign in with Google first.');
      return;
    }
    if (!myHoldingMember) {
      onNotify('Link one of your Cloud characters to this Party first so you can hold shared gear.');
      return;
    }
    const meta = parsePartySharedMeta(st);
    const isMeHolding = meta.holderCharId === myHoldingMember.snap.id;
    setBusyId(`hold:${st.id}`);
    try {
      const nextJson = withPartySharedMeta(st.itemJson, {
        sharedAcrossParty: true,
        holderCharId: isMeHolding ? '' : myHoldingMember.snap.id,
        holderCharName: isMeHolding ? '' : myHoldingMember.snap.name,
        holderUid: isMeHolding ? '' : user.uid,
        holderSystem: isMeHolding ? undefined : myHoldingMember.system,
      });
      await updatePartyStashItem(partyMeta.id, st.id, { itemJson: nextJson });
      const totalKg = Math.round(st.unitMassKg * Math.max(1, st.qty) * 100) / 100;
      onLogActivity?.(
        'stash',
        isMeHolding
          ? `${myHoldingMember.snap.name} returned shared "${st.name}" to Party Stash`
          : `${myHoldingMember.snap.name} took shared "${st.name}" (${totalKg} kg)`
      );
      onNotify(
        isMeHolding
          ? `Returned "${st.name}" to Party Stash (−${totalKg} kg from ${myHoldingMember.snap.name}).`
          : `${myHoldingMember.snap.name} is now holding "${st.name}" (+${totalKg} kg encumbrance synced).`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update holder.');
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenOrStartSplitOnStash = async (st: PartyStashItem) => {
    const existing = findLinkedSplitPurchase(st, partySplitPurchases);
    if (existing) {
      setExpandedSplitIds((prev) => ({ ...prev, [st.id]: !prev[st.id] }));
      return;
    }
    const meta = parsePartySharedMeta(st);
    setBusyId(`split:${st.id}`);
    try {
      const total = Math.round(
        Math.max(0, Number(st.unitCostCr) || 0) * Math.max(1, Math.round(st.qty || 1))
      );
      if (!meta.sharedAcrossParty) {
        await updatePartyStashItem(partyMeta.id, st.id, {
          itemJson: withPartySharedMeta(st.itemJson, { sharedAcrossParty: true }),
        });
      }
      if (total > 0 && memberBalances.length > 0) {
        await handleCreateLinkedSplitForStash(st, total, makeEqualContributions(total));
        onNotify(
          `Opened flexible split payment for "${st.name}" (${total.toLocaleString()} Cr). Each player can adjust or click Pay My Share.`
        );
      } else {
        setExpandedSplitIds((prev) => ({ ...prev, [st.id]: true }));
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not start split payment.');
    } finally {
      setBusyId(null);
    }
  };

  const handleClaimStashItem = async (st: PartyStashItem, claimQty: number) => {
    if (!user) {
      onNotify('Sign in with Google first to claim items.');
      return;
    }
    try {
      const safeQty = Math.max(1, Math.round(claimQty));
      const baseDefaults: CharEquipmentItem = {
        id: makeSafeId('eq'),
        name: st.name,
        summaryText: st.notes || '',
        size: 1,
        massKg: st.unitMassKg,
        costCr: st.unitCostCr,
        equipped: true,
        slot: 'carried',
        av: 0,
        soak: 0,
        bt: 0,
        avPer10mm: 0,
        avPer1mm: 0,
        armorMm: 0,
        volMult: 1,
        dvSummary: '',
        rmM: 0,
        rof: '',
        initMod: 0,
        imageData: '',
        notes: st.notes || '',
        chargeTo: 'free',
      };
      let parsedEquip: CharEquipmentItem;
      try {
        const raw = JSON.parse(st.itemJson || '{}') as Partial<CharEquipmentItem>;
        parsedEquip = {
          ...baseDefaults,
          ...raw,
          id: makeSafeId('eq'),
          name: safeQty > 1 ? `${raw.name || st.name} (×${safeQty})` : raw.name || st.name,
          massKg: Math.round((Number(raw.massKg ?? st.unitMassKg) || 0) * safeQty * 1000) / 1000,
          costCr: Math.round((Number(raw.costCr ?? st.unitCostCr) || 0) * safeQty),
          chargeTo: 'free',
        };
      } catch {
        parsedEquip = {
          ...baseDefaults,
          name: safeQty > 1 ? `${st.name} (×${safeQty})` : st.name,
          massKg: Math.round(st.unitMassKg * safeQty * 1000) / 1000,
          costCr: Math.round(st.unitCostCr * safeQty),
        };
      }
      await claimPartyStashItem(partyMeta.id, st, safeQty);
      onClaimItemToActiveCharacter(parsedEquip);
      onNotify(`Claimed ${safeQty}× "${st.name}" onto ${activeCharacter.name || 'active sheet'}!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not claim item.');
    }
  };

  /** Adds a new item to Party Stash (optionally shared across party and/or with immediate split-cost bill) */
  const handleAddItemToStash = async (
    payload: {
      name: string;
      qty: number;
      unitCostCr: number;
      unitMassKg: number;
      monthlyCr?: number;
      category: string;
      notes: string;
      itemJson: string;
      sourceSystem?: 'corps' | 'spacetime';
      initialHolder?: boolean;
    },
    startSplitNow: boolean
  ) => {
    if (!user) {
      onNotify('Sign in with Google first.');
      return;
    }
    const isShared = addAsShared || startSplitNow;
    setBusyId('add_stash');
    try {
      const enrichedJson = withPartySharedMeta(payload.itemJson, {
        sharedAcrossParty: isShared,
        monthlyCr: payload.monthlyCr && payload.monthlyCr > 0 ? payload.monthlyCr : undefined,
        sourceSystem: payload.sourceSystem || 'corps',
        holderCharId: isShared && payload.initialHolder && myHoldingMember ? myHoldingMember.snap.id : undefined,
        holderCharName: isShared && payload.initialHolder && myHoldingMember ? myHoldingMember.snap.name : undefined,
        holderUid: isShared && payload.initialHolder && myHoldingMember ? user.uid : undefined,
        holderSystem: isShared && payload.initialHolder && myHoldingMember ? myHoldingMember.system : undefined,
      });

      const newId = await addPartyStashItem(user.uid, displayName, partyMeta.id, {
        name: payload.name,
        qty: payload.qty,
        unitCostCr: payload.unitCostCr,
        unitMassKg: payload.unitMassKg,
        category: payload.category,
        notes: payload.notes,
        itemJson: enrichedJson,
      });

      if (startSplitNow) {
        const total = Math.round(
          Math.max(0, payload.unitCostCr) * Math.max(1, Math.round(payload.qty))
        );
        const stubItem: PartyStashItem = {
          id: newId,
          partyId: partyMeta.id,
          addedByUid: user.uid,
          addedByName: displayName,
          name: payload.name,
          qty: payload.qty,
          unitCostCr: payload.unitCostCr,
          unitMassKg: payload.unitMassKg,
          category: payload.category,
          notes: payload.notes,
          itemJson: enrichedJson,
          createdAtMs: Date.now(),
          updatedAtMs: Date.now(),
        };
        await handleCreateLinkedSplitForStash(
          stubItem,
          total,
          makeEqualContributions(total)
        );
        onNotify(
          `Added "${payload.name}" as Shared Party Gear and opened a split bill (${total.toLocaleString()} Cr).`
        );
      } else {
        onNotify(
          isShared
            ? `Added "${payload.name}" as Shared Across Party — synced to every member's sheet!`
            : `Added "${payload.name}" to Party Stash.`
        );
      }
      onLogActivity?.(
        'stash',
        `${displayName} added "${payload.name}" to ${isShared ? 'Shared Party Gear' : 'Party Stash'}`
      );
      setAddDrawerOpen(false);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not add item to Party Stash.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitCustomAdd = async (startSplit: boolean) => {
    if (!customName.trim()) {
      onNotify('Enter an item name first.');
      return;
    }
    const qty = Math.max(1, Math.round(Number(customQty) || 1));
    const unitCost = Math.max(0, Number(customCost) || 0);
    const unitMass = Math.max(0, Number(customMass) || 0);
    const monthlyCr = Math.max(0, Number(customMonthlyCr) || 0);
    const eq: CharEquipmentItem = {
      id: makeSafeId('eq'),
      name: customName.trim(),
      summaryText: customNotes.trim(),
      size: 1,
      massKg: unitMass,
      costCr: unitCost,
      equipped: true,
      slot: 'carried',
      av: 0,
      soak: 0,
      bt: 0,
      avPer10mm: 0,
      avPer1mm: 0,
      armorMm: 0,
      volMult: 1,
      dvSummary: '',
      rmM: 0,
      rof: '',
      initMod: 0,
      imageData: '',
      notes: customNotes.trim(),
      chargeTo: 'free',
    };
    await handleAddItemToStash(
      {
        name: eq.name,
        qty,
        unitCostCr: unitCost,
        unitMassKg: unitMass,
        monthlyCr,
        category: 'custom',
        notes: eq.notes,
        itemJson: JSON.stringify(eq),
      },
      startSplit
    );
    setCustomName('');
    setCustomQty('1');
    setCustomCost('0');
    setCustomMonthlyCr('0');
    setCustomMass('0');
    setCustomNotes('');
  };

  const handleAddCoreItem = async (coreId: string, startSplit: boolean) => {
    const core = CORPS_CORE_ITEMS.find((c) => c.id === coreId);
    if (!core) return;
    const eq = coreItemToEquipment(core, false, 'free', false);
    await handleAddItemToStash(
      {
        name: core.name,
        qty: 1,
        unitCostCr: core.costCr || 0,
        unitMassKg: core.massKg || 0,
        monthlyCr: Number((eq as { monthlyCr?: number }).monthlyCr) || 0,
        category: core.category,
        notes: core.notes || '',
        itemJson: JSON.stringify(eq),
      },
      startSplit
    );
  };

  const handleAddForgeBuild = async (startSplit: boolean) => {
    const b = equipBuilds.find((x) => x.id === (selectedBuildId || equipBuilds[0]?.id));
    if (!b) return;
    const eq = savedBuildToEquipment(b, false);
    eq.chargeTo = 'free';
    eq.imageData = '';
    await handleAddItemToStash(
      {
        name: b.name,
        qty: 1,
        unitCostCr: b.summary.costCr || 0,
        unitMassKg: b.summary.massKg || 0,
        category: b.category,
        notes: b.summary.primaryStat || b.notes || '',
        itemJson: JSON.stringify(eq),
      },
      startSplit
    );
  };

  const handleDepositSelected = async (startSplit: boolean) => {
    const pick =
      depositableSheetOptions.find((o) => o.key === depositKey) || depositableSheetOptions[0];
    if (!pick) return;

    if (pick.system === 'corps' && pick.corpsItem) {
      const copy: CharEquipmentItem = { ...pick.corpsItem, chargeTo: 'free', imageData: '' };
      await handleAddItemToStash(
        {
          name: pick.name,
          qty: 1,
          unitCostCr: pick.costCr,
          unitMassKg: pick.massKg,
          monthlyCr: pick.monthlyCr,
          category: pick.corpsItem.slot || 'gear',
          notes: pick.corpsItem.notes || pick.corpsItem.summaryText || '',
          itemJson: JSON.stringify(copy),
          sourceSystem: 'corps',
          initialHolder: pick.isEquipped,
        },
        startSplit
      );
      if (removeFromSheetOnDeposit) {
        onDepositItemFromActiveCharacter(pick.corpsItem.id, 1);
      }
    } else if (pick.system === 'spacetime' && pick.stRow && pick.stSubtype && pick.stItemId) {
      const built = buildStashPayloadFromUnifiedGear(pick.stRow, {
        sharedAcrossParty: addAsShared || startSplit,
      });
      await handleAddItemToStash(
        {
          name: built.name,
          qty: 1,
          unitCostCr: built.unitCostCr,
          unitMassKg: built.unitMassKg,
          category: built.category,
          notes: built.notes,
          itemJson: built.itemJson,
          sourceSystem: 'spacetime',
          initialHolder: pick.isEquipped,
        },
        startSplit
      );
      if (removeFromSheetOnDeposit) {
        onDepositItemFromActiveSpaceTime?.(pick.stSubtype, pick.stItemId);
      }
    }
  };

  /** Promotes an item from All Player Gear directly into Shared Party Stash (optionally with split payment) */
  const handlePromotePlayerGearToShared = async (
    row: UnifiedPartyGearRow,
    startSplit: boolean
  ) => {
    if (!user) return;
    setBusyId(`promote:${row.rowKey}`);
    try {
      const built = buildStashPayloadFromUnifiedGear(row, {
        sharedAcrossParty: true,
        holderCharId: row.isEquipped ? row.ownerSnap.id : undefined,
        holderCharName: row.isEquipped ? row.ownerSnap.name : undefined,
        holderUid: row.isEquipped ? row.ownerSnap.ownerId : undefined,
        holderSystem: row.isEquipped ? row.system : undefined,
        originOwnerCharId: row.ownerSnap.id,
        originOwnerCharName: row.ownerSnap.name,
      });

      const newId = await addPartyStashItem(user.uid, displayName, partyMeta.id, {
        name: built.name,
        qty: 1,
        unitCostCr: built.unitCostCr,
        unitMassKg: built.unitMassKg,
        category: built.category,
        notes: built.notes,
        itemJson: built.itemJson,
      });

      // Remove personal duplicate if this item belongs to the currently open active sheet so mass/cost aren't double-counted
      if (row.system === 'corps' && row.ownerSnap.id === activeCharRecordId) {
        onDepositItemFromActiveCharacter(row.itemId, 1);
      } else if (
        row.system === 'spacetime' &&
        row.ownerSnap.id === activeSpaceTimeRecordId &&
        row.stSubtype
      ) {
        onDepositItemFromActiveSpaceTime?.(row.stSubtype, row.itemId);
      }

      if (startSplit) {
        const stubItem: PartyStashItem = {
          id: newId,
          partyId: partyMeta.id,
          addedByUid: user.uid,
          addedByName: displayName,
          name: built.name,
          qty: 1,
          unitCostCr: built.unitCostCr,
          unitMassKg: built.unitMassKg,
          category: built.category,
          notes: built.notes,
          itemJson: built.itemJson,
          createdAtMs: Date.now(),
          updatedAtMs: Date.now(),
        };
        await handleCreateLinkedSplitForStash(
          stubItem,
          built.unitCostCr,
          makeEqualContributions(built.unitCostCr)
        );
      }

      setSubView('stash');
      setExpandedSplitIds((prev) => ({ ...prev, [newId]: startSplit }));
      onLogActivity?.(
        'stash',
        `${row.ownerSnap.name} shared "${row.name}" across the party${startSplit ? ' with split cost' : ''}`
      );
      onNotify(
        startSplit
          ? `Shared "${row.name}" across the party and opened split payment!`
          : `Shared "${row.name}" across the party — every member can now see it on their sheet!`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not share item.');
    } finally {
      setBusyId(null);
    }
  };

  /** Carry / Return teammate CORPS gear directly from All Player Gear */
  const handleToggleCarryTeammateGear = async (
    row: UnifiedPartyGearRow,
    currentlyCarriedByMe: boolean
  ) => {
    if (!user || !myCarrierChar || !row.corpsItem || !row.ownerCorpsChar) {
      onNotify('Link your CORPS Cloud character to this Party first to carry teammate gear.');
      return;
    }
    if (row.ownerSnap.id === myCarrierChar.snap.id) return;
    const carryPolicy = resolveMemberCarryPolicy(row.ownerSnap);
    const isBlocked = resolveMemberBlockedUids(row.ownerSnap).includes(user.uid);
    if (carryPolicy === 'deny' || isBlocked) {
      onNotify(`${row.ownerSnap.name} has disabled carrying for your account.`);
      return;
    }
    setBusyId(`carry:${row.rowKey}`);
    try {
      const existing = partyCarries.find(
        (c) => c.carrierCharId === myCarrierChar.snap.id && c.targetCharId === row.ownerSnap.id
      );
      const nextIds = new Set(existing?.itemIds || []);
      if (currentlyCarriedByMe) nextIds.delete(row.itemId);
      else nextIds.add(row.itemId);

      const nextItems = (row.ownerCorpsChar.equipment || []).filter((e) => nextIds.has(e.id));
      const compactItems = nextItems.map((e) => ({ ...e, imageData: '' }));
      const itemsMass = compactItems.reduce((s, e) => s + calcItemTotalMassKg(e), 0);
      const bodyMass = existing?.carryBody
        ? Math.max(0, Number(row.ownerCorpsChar.weightKg) || 0)
        : 0;
      const totalCarriedMassKg = Math.round((bodyMass + itemsMass) * 100) / 100;

      if (!currentlyCarriedByMe && carryPolicy === 'ask') {
        await createPartyActionRequest(partyMeta.id, {
          actionType: 'carry',
          requesterUid: user.uid,
          requesterName: displayName,
          requesterCharId: myCarrierChar.snap.id,
          requesterCharName: myCarrierChar.snap.name,
          targetUid: row.ownerSnap.ownerId,
          targetCharId: row.ownerSnap.id,
          targetCharName: row.ownerSnap.name,
          skillName: 'STR',
          skillLevel: Math.round(Number(myCarrierChar.ch.attrs.STR) || 0),
          customMessage: `Requesting to carry "${row.name}" (${row.massKg} kg).`,
          payloadJson: JSON.stringify({
            carryBody: Boolean(existing?.carryBody),
            bodyMassKg: bodyMass,
            itemIds: Array.from(nextIds),
            itemsJson: JSON.stringify(compactItems),
            totalCarriedMassKg,
          }),
          status: 'pending',
        });
        onNotify(`Sent carry request for "${row.name}" to ${row.ownerSnap.ownerName}.`);
      } else {
        await upsertPartyCarry(partyMeta.id, {
          carrierUid: user.uid,
          carrierName: displayName,
          carrierCharId: myCarrierChar.snap.id,
          carrierCharName: myCarrierChar.snap.name,
          targetUid: row.ownerSnap.ownerId,
          targetCharId: row.ownerSnap.id,
          targetCharName: row.ownerSnap.name,
          carryBody: Boolean(existing?.carryBody),
          bodyMassKg: bodyMass,
          itemIds: Array.from(nextIds),
          itemsJson: JSON.stringify(compactItems),
          totalCarriedMassKg,
        });
        onNotify(
          currentlyCarriedByMe
            ? `Returned "${row.name}" to ${row.ownerSnap.name}.`
            : `Now carrying "${row.name}" for ${row.ownerSnap.name} (+${row.massKg} kg).`
        );
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update carry state.');
    } finally {
      setBusyId(null);
    }
  };

  const renderStashItemRow = (st: PartyStashItem, isShared: boolean) => {
    const meta = parsePartySharedMeta(st);
    const stats = parsePartyStashEquipStats(st);
    const linkedSplit = findLinkedSplitPurchase(st, partySplitPurchases);
    const splitContribs = parseSplitContributions(linkedSplit);
    const myUnpaidContrib = user
      ? splitContribs.find((c) => c.uid === user.uid && !c.applied && c.amountCr > 0) || null
      : null;
    const paidSum = splitContribs
      .filter((c) => c.applied)
      .reduce((s, c) => s + Math.max(0, Math.round(c.amountCr || 0)), 0);
    const totalCost = Math.round(
      linkedSplit?.totalCostCr ?? Math.max(0, Number(st.unitCostCr) || 0) * Math.max(1, st.qty || 1)
    );
    const totalMass = Math.round(Math.max(0, Number(st.unitMassKg) || 0) * Math.max(1, st.qty || 1) * 100) / 100;
    const isMeHolding = Boolean(myHoldingMember && meta.holderCharId === myHoldingMember.snap.id);
    const isSplitExpanded = Boolean(expandedSplitIds[st.id]);
    const monthlyPerMember =
      stats.monthlyCr > 0 && memberBalances.length > 0
        ? Math.round(stats.monthlyCr / memberBalances.length)
        : 0;

    return (
      <div
        key={st.id}
        className="px-3 py-2.5 bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)]/35 transition-colors"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="font-semibold text-[var(--ink-main)] text-xs">
                {st.name}
                {st.qty > 1 && (
                  <span className="font-mono-num text-[var(--accent)] ml-1">×{st.qty}</span>
                )}
              </span>
              {isShared && (
                <span className="text-[11px] font-medium text-[var(--accent)]">
                  Shared across party
                </span>
              )}
              {isShared && (
                <span className="text-[11px] text-[var(--ink-muted)]">
                  ·{' '}
                  {meta.holderCharName ? (
                    <span className={isMeHolding ? 'text-[var(--ok)] font-medium' : 'text-[var(--ink-main)]'}>
                      Held by {meta.holderCharName}
                    </span>
                  ) : (
                    <span>In Party Stash (unheld)</span>
                  )}
                </span>
              )}
            </div>

            <div className="text-[11px] font-mono-num text-[var(--ink-muted)] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span>{totalMass} kg</span>
              <span aria-hidden="true">·</span>
              <span>{totalCost.toLocaleString()} Cr</span>
              {stats.monthlyCr > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {stats.monthlyCr.toLocaleString()} Cr/mo
                    {monthlyPerMember > 0 ? ` (~${monthlyPerMember.toLocaleString()} Cr/ea)` : ''}
                  </span>
                </>
              )}
              {linkedSplit && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      linkedSplit.status === 'settled' || (totalCost > 0 && paidSum >= totalCost)
                        ? 'text-[var(--ok)] font-medium'
                        : 'text-[var(--warn)] font-medium'
                    }
                  >
                    Split: {paidSum.toLocaleString()} / {totalCost.toLocaleString()} Cr paid
                  </span>
                </>
              )}
              {stats.summary && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-sans truncate max-w-[360px]">{stats.summary}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {isShared && (
              <button
                type="button"
                disabled={busyId === `hold:${st.id}` || !user}
                onClick={() => void handleToggleHolder(st)}
                className={`px-2.5 py-1 min-h-[30px] text-[11px] font-medium border cursor-pointer whitespace-nowrap disabled:opacity-40 ${
                  isMeHolding
                    ? 'border-[var(--ok)] text-[var(--ok)] bg-[var(--bg-surface)]'
                    : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                }`}
              >
                {isMeHolding ? 'Return to Stash' : meta.holderCharName ? 'Take / Hold' : 'Hold / Carry'}
              </button>
            )}

            <button
              type="button"
              disabled={busyId === `split:${st.id}` || !user}
              onClick={() => void handleOpenOrStartSplitOnStash(st)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 min-h-[30px] text-[11px] font-semibold border cursor-pointer whitespace-nowrap disabled:opacity-40 ${
                myUnpaidContrib
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                  : linkedSplit
                    ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--bg-surface)]'
                    : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)]'
              }`}
            >
              <Split className="w-3 h-3" />
              <span>
                {myUnpaidContrib
                  ? `Pay ${myUnpaidContrib.amountCr.toLocaleString()} Cr`
                  : linkedSplit
                    ? isSplitExpanded
                      ? 'Hide Split'
                      : 'Split Shares'
                    : 'Split Cost'}
              </span>
              {linkedSplit &&
                (isSplitExpanded ? (
                  <ChevronUp className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                ))}
            </button>

            <button
              type="button"
              disabled={busyId === `share:${st.id}` || !user}
              onClick={() => void handleToggleSharedFlag(st, !isShared)}
              title={
                isShared
                  ? 'Move back to standard claimable Party Stash loot'
                  : 'Sync this item as Shared Across Party on every member sheet'
              }
              className="px-2 py-1 min-h-[30px] text-[11px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap disabled:opacity-40"
            >
              {isShared ? 'Unshare' : 'Mark Shared'}
            </button>

            {!isShared && (
              <>
                <button
                  type="button"
                  onClick={() => void handleClaimStashItem(st, 1)}
                  className="px-2.5 py-1 min-h-[30px] text-[11px] font-semibold bg-[var(--ok)] text-white hover:opacity-90 cursor-pointer whitespace-nowrap"
                >
                  Claim {st.qty > 1 ? '1' : ''} → Sheet
                </button>
                {st.qty > 1 && (
                  <button
                    type="button"
                    onClick={() => void handleClaimStashItem(st, st.qty)}
                    className="px-2 py-1 min-h-[30px] text-[11px] border border-[var(--ok)] text-[var(--ok)] cursor-pointer whitespace-nowrap"
                  >
                    All ({st.qty})
                  </button>
                )}
              </>
            )}

            {user && (
              <button
                type="button"
                onClick={() => void deletePartyStashItem(partyMeta.id, st.id)}
                title="Delete from Party Stash"
                className="p-1.5 min-h-[30px] border border-[var(--border-line)] text-[var(--danger)] hover:border-[var(--danger)] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {isSplitExpanded && (
          <InlineStashSplitPanel
            user={user}
            partyMeta={partyMeta}
            stashItem={st}
            linkedSplit={linkedSplit}
            memberBalances={memberBalances}
            activeCharRecordId={activeCharRecordId}
            activeSpaceTimeRecordId={activeSpaceTimeRecordId}
            onCreateLinkedSplit={handleCreateLinkedSplitForStash}
            onApplyJournalEntry={onApplyJournalEntry}
            onApplySpaceTimeWalletTx={onApplySpaceTimeWalletTx}
            onLogActivity={onLogActivity}
            onNotify={onNotify}
          />
        )}
      </div>
    );
  };

  return (
    <div className="space-y-3 text-xs">
      {/* Top Strip: Party Credits Pool + Segmented Sub-View Switcher */}
      <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Coins className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <div>
              <div className="text-[11px] text-[var(--ink-muted)]">Shared Party Credits Pool</div>
              <div className="text-base font-bold font-mono-num text-[var(--ink-main)]">
                {partyMeta.partyCreditsCr.toLocaleString()} Cr
              </div>
            </div>
          </div>

          {user && (
            <div className="flex flex-wrap items-center gap-1">
              {[-1000, -100, 100, 1000].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => void handleAdjustCredits(d)}
                  className="px-2 py-1 text-[11px] font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap"
                >
                  {d > 0 ? `+${d}` : d}
                </button>
              ))}
              <input
                type="text"
                inputMode="numeric"
                value={creditsDeltaInput}
                onChange={(e) => setCreditsDeltaInput(e.target.value)}
                placeholder="±Cr"
                className="w-20 px-1.5 py-1 text-[11px] font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)]"
              />
              <button
                type="button"
                onClick={() => {
                  const n = Math.round(Number(creditsDeltaInput) || 0);
                  if (n !== 0) {
                    void handleAdjustCredits(n);
                    setCreditsDeltaInput('');
                  }
                }}
                className="px-2.5 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer whitespace-nowrap"
              >
                Apply
              </button>
            </div>
          )}
        </div>

        {/* Unified Segmented Control */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-line)]">
          <div className="flex flex-wrap border border-[var(--border-line)] bg-[var(--bg-well)]">
            {(
              [
                ['stash', `Shared & Stash (${partyStash.length})`],
                ['player_gear', `All Player Gear (${unifiedPlayerGear.length})`],
                ['split_bills', `Split Bills (${openSplitCount}/${partySplitPurchases.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSubView(id)}
                className={`px-3 py-1.5 min-h-[34px] text-xs font-medium border-r last:border-r-0 border-[var(--border-line)] cursor-pointer whitespace-nowrap transition-colors ${
                  subView === id
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                    : 'text-[var(--ink-main)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {subView === 'stash' && user && (
            <button
              type="button"
              onClick={() => setAddDrawerOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{addDrawerOpen ? 'Close Add Item' : 'Add / Share Item'}</span>
            </button>
          )}
        </div>
      </div>

      {/* VIEW 1: SHARED ACROSS PARTY & STASH LOOT */}
      {subView === 'stash' && (
        <div className="space-y-3">
          {/* Collapsible Add / Deposit / Buy Drawer */}
          {addDrawerOpen && user && (
            <div className="border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border-line)]">
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      ['custom', 'Custom Item'],
                      ['core', 'Core Book'],
                      ['build', `Forge (${equipBuilds.length})`],
                      ['deposit', `From Sheet (${depositableSheetOptions.length})`],
                    ] as const
                  ).map(([m, lbl]) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setAddMode(m)}
                      className={`px-2.5 py-1 text-[11px] font-medium border cursor-pointer whitespace-nowrap ${
                        addMode === m
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                          : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                <label className="inline-flex items-center gap-2 text-[11px] font-medium text-[var(--ink-main)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={addAsShared}
                    onChange={(e) => setAddAsShared(e.target.checked)}
                  />
                  <span>Shared across party (syncs onto every member&rsquo;s sheet)</span>
                </label>
              </div>

              {addMode === 'custom' && (
                <div className="grid grid-cols-2 sm:grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Item name (e.g., Safehouse Rent, Trauma Kit, Satphone)"
                    className="col-span-2 sm:col-span-5 px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    value={customQty}
                    onChange={(e) => setCustomQty(e.target.value)}
                    placeholder="Qty"
                    title="Quantity"
                    className="sm:col-span-1 px-2 py-1.5 text-xs font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)]"
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    value={customCost}
                    onChange={(e) => setCustomCost(e.target.value)}
                    placeholder="Cost Cr"
                    title="Unit Cost (Cr)"
                    className="sm:col-span-2 px-2 py-1.5 text-xs font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)]"
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    value={customMonthlyCr}
                    onChange={(e) => setCustomMonthlyCr(e.target.value)}
                    placeholder="Cr / mo"
                    title="Monthly Upkeep (Cr/mo, optional)"
                    className="sm:col-span-2 px-2 py-1.5 text-xs font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)]"
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    value={customMass}
                    onChange={(e) => setCustomMass(e.target.value)}
                    placeholder="Mass kg"
                    title="Unit Mass (kg)"
                    className="sm:col-span-2 px-2 py-1.5 text-xs font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)]"
                  />
                  <input
                    type="text"
                    value={customNotes}
                    onChange={(e) => setCustomNotes(e.target.value)}
                    placeholder="Stats or notes (optional)"
                    className="col-span-2 sm:col-span-8 px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
                  />
                  <div className="col-span-2 sm:col-span-4 flex gap-1.5">
                    <button
                      type="button"
                      disabled={busyId === 'add_stash'}
                      onClick={() => void handleSubmitCustomAdd(false)}
                      className="flex-1 px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer whitespace-nowrap disabled:opacity-40"
                    >
                      {addAsShared ? 'Add Shared' : 'Add to Stash'}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === 'add_stash'}
                      onClick={() => void handleSubmitCustomAdd(true)}
                      className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-semibold border border-[var(--accent)] text-[var(--accent)] bg-[var(--bg-surface)] hover:bg-[var(--accent-soft)] cursor-pointer whitespace-nowrap disabled:opacity-40"
                    >
                      <Split className="w-3.5 h-3.5" />
                      <span>Add &amp; Split Cost</span>
                    </button>
                  </div>
                </div>
              )}

              {addMode === 'core' && (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={coreSearch}
                    onChange={(e) => setCoreSearch(e.target.value)}
                    placeholder="Search CORPS Core Book items..."
                    className="w-full px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
                  />
                  <div className="max-h-48 overflow-y-auto divide-y divide-[var(--border-line)] border border-[var(--border-line)] bg-[var(--bg-surface)]">
                    {filteredCoreItems.map((ci) => (
                      <div
                        key={ci.id}
                        className="px-2.5 py-1.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <span className="font-medium text-[var(--ink-main)]">{ci.name}</span>
                          <span className="text-[10.5px] font-mono-num text-[var(--ink-muted)] ml-2">
                            {ci.costCr.toLocaleString()} Cr · {ci.massKg} kg
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={busyId === 'add_stash'}
                            onClick={() => void handleAddCoreItem(ci.id, false)}
                            className="px-2 py-1 text-[11px] font-medium border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap"
                          >
                            {addAsShared ? 'Add Shared' : 'Add'}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === 'add_stash'}
                            onClick={() => void handleAddCoreItem(ci.id, true)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold border border-[var(--accent)] text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer whitespace-nowrap"
                          >
                            <Split className="w-3 h-3" />
                            <span>Split</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {addMode === 'build' && (
                <div className="flex flex-wrap gap-2">
                  <select
                    value={selectedBuildId || equipBuilds[0]?.id || ''}
                    onChange={(e) => setSelectedBuildId(e.target.value)}
                    className="flex-1 min-w-[200px] px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
                  >
                    {equipBuilds.length === 0 ? (
                      <option value="">No saved Forge equipment builds</option>
                    ) : (
                      equipBuilds.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.category} · {b.summary.costCr.toLocaleString()} Cr)
                        </option>
                      ))
                    )}
                  </select>
                  <button
                    type="button"
                    disabled={busyId === 'add_stash' || equipBuilds.length === 0}
                    onClick={() => void handleAddForgeBuild(false)}
                    className="px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer whitespace-nowrap disabled:opacity-40"
                  >
                    {addAsShared ? 'Add Shared Build' : 'Add to Stash'}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === 'add_stash' || equipBuilds.length === 0}
                    onClick={() => void handleAddForgeBuild(true)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold border border-[var(--accent)] text-[var(--accent)] bg-[var(--bg-surface)] cursor-pointer whitespace-nowrap disabled:opacity-40"
                  >
                    <Split className="w-3.5 h-3.5" />
                    <span>Add &amp; Split Cost</span>
                  </button>
                </div>
              )}

              {addMode === 'deposit' && (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2">
                    <select
                      value={depositKey || depositableSheetOptions[0]?.key || ''}
                      onChange={(e) => setDepositKey(e.target.value)}
                      className="flex-1 min-w-[220px] px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
                    >
                      {depositableSheetOptions.length === 0 ? (
                        <option value="">No items on your open CORPS or SpaceTime sheet</option>
                      ) : (
                        depositableSheetOptions.map((o) => (
                          <option key={o.key} value={o.key}>
                            {o.label}
                          </option>
                        ))
                      )}
                    </select>
                    <button
                      type="button"
                      disabled={busyId === 'add_stash' || depositableSheetOptions.length === 0}
                      onClick={() => void handleDepositSelected(false)}
                      className="px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer whitespace-nowrap disabled:opacity-40"
                    >
                      {addAsShared ? 'Share to Party' : 'Deposit to Stash'}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === 'add_stash' || depositableSheetOptions.length === 0}
                      onClick={() => void handleDepositSelected(true)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold border border-[var(--accent)] text-[var(--accent)] bg-[var(--bg-surface)] cursor-pointer whitespace-nowrap disabled:opacity-40"
                    >
                      <Split className="w-3.5 h-3.5" />
                      <span>Share &amp; Split Cost</span>
                    </button>
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--ink-muted)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={removeFromSheetOnDeposit}
                      onChange={(e) => setRemoveFromSheetOnDeposit(e.target.checked)}
                    />
                    <span>Remove personal copy from active sheet (prevents double weight/cost)</span>
                  </label>
                </div>
              )}
            </div>
          )}

          {/* Section A: Shared Across Party Items */}
          <div className="border border-[var(--border-line)] bg-[var(--bg-surface)]">
            <div className="px-3 py-2 border-b border-[var(--border-line)] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span className="font-semibold text-[var(--ink-main)]">
                  Shared Across Party ({sharedStashItems.length})
                </span>
              </div>
              <span className="text-[11px] text-[var(--ink-muted)]">
                Synced to every member&rsquo;s sheet · Only the current holder carries the mass
              </span>
            </div>

            {sharedStashItems.length === 0 ? (
              <div className="px-3 py-5 text-center text-[11px] text-[var(--ink-muted)]">
                No shared party items yet. Click <strong>Add / Share Item</strong> above, mark any stash loot as <strong>Shared</strong>, or share an item from <strong>All Player Gear</strong>.
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-line)]">
                {sharedStashItems.map((st) => renderStashItemRow(st, true))}
              </div>
            )}
          </div>

          {/* Section B: Standard Claimable Party Stash Loot */}
          <div className="border border-[var(--border-line)] bg-[var(--bg-surface)]">
            <div className="px-3 py-2 border-b border-[var(--border-line)] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Package className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                <span className="font-semibold text-[var(--ink-main)]">
                  Unclaimed Party Stash Loot ({regularStashItems.length})
                </span>
              </div>
              <span className="text-[11px] text-[var(--ink-muted)]">
                Claim directly onto a sheet or promote to Shared Across Party
              </span>
            </div>

            {regularStashItems.length === 0 ? (
              <div className="px-3 py-4 text-center text-[11px] text-[var(--ink-muted)]">
                No unclaimed loot in stash.
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-line)]">
                {regularStashItems.map((st) => renderStashItemRow(st, false))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW 2: ALL PLAYER GEAR (CORPS + SPACETIME, EQUIPPED & STOWED) */}
      {subView === 'player_gear' && (
        <div className="space-y-2.5">
          {!activeCharLinked &&
            (activeCharacter.equipment.length > 0 ||
              (activeSpaceTimeCharacter &&
                (activeSpaceTimeCharacter.rangedWeapons.length > 0 ||
                  activeSpaceTimeCharacter.hthWeapons.length > 0 ||
                  activeSpaceTimeCharacter.armors.length > 0 ||
                  activeSpaceTimeCharacter.equipment.length > 0))) && (
              <div className="border border-[var(--warn)]/60 bg-[var(--warn)]/10 px-3 py-2 text-[11px] text-[var(--ink-main)]">
                Your currently open sheet is not linked to this Party yet, so its items aren&rsquo;t listed below. Link your saved Cloud character in the <strong>Roster</strong> tab to show all of its equipped and stowed gear here.
              </div>
            )}

          <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2.5 flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={gearSearch}
                onChange={(e) => setGearSearch(e.target.value)}
                placeholder="Search weapons, armor, stowed gear, or owner..."
                className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
              />
            </div>
            <select
              value={gearOwnerFilter}
              onChange={(e) => setGearOwnerFilter(e.target.value)}
              className="px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
            >
              <option value="all">All Members ({partyMembers.length})</option>
              {partyMembers.map((snap) => (
                <option key={snap.id} value={snap.id}>
                  {snap.name} ({gearCountByMemberId.get(snap.id) || 0})
                </option>
              ))}
            </select>
            <select
              value={gearStatusFilter}
              onChange={(e) =>
                setGearStatusFilter(e.target.value as 'all' | 'equipped' | 'stowed')
              }
              className="px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
            >
              <option value="all">Equipped &amp; Stowed</option>
              <option value="equipped">Equipped / Carried Only</option>
              <option value="stowed">Stowed Only</option>
            </select>
            <select
              value={gearKindFilter}
              onChange={(e) =>
                setGearKindFilter(e.target.value as 'all' | 'weapon' | 'armor' | 'gear')
              }
              className="px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
            >
              <option value="all">All Categories</option>
              <option value="weapon">Weapons</option>
              <option value="armor">Armor</option>
              <option value="gear">General Gear</option>
            </select>
            <select
              value={gearSystemFilter}
              onChange={(e) =>
                setGearSystemFilter(e.target.value as 'all' | 'corps' | 'spacetime')
              }
              className="px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
            >
              <option value="all">CORPS &amp; SpaceTime</option>
              <option value="corps">CORPS Only</option>
              <option value="spacetime">SpaceTime Only</option>
            </select>
          </div>

          {filteredPlayerGear.length === 0 ? (
            <div className="border border-dashed border-[var(--border-line)] bg-[var(--bg-canvas)] p-6 text-center text-[11px] text-[var(--ink-muted)]">
              {partyMembers.length === 0
                ? 'No characters are linked to this Party yet. Link characters in the Roster tab to view their equipped and stowed gear.'
                : unifiedPlayerGear.length === 0
                  ? 'Linked party characters currently have no equipment items on their sheets.'
                  : 'No player gear matches your current search or filters.'}
            </div>
          ) : (
            <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] divide-y divide-[var(--border-line)] max-h-[560px] overflow-y-auto">
              {filteredPlayerGear.map((row) => {
                const isOwn = Boolean(user && row.ownerSnap.ownerId === user.uid);
                const carriedBy =
                  row.system === 'corps'
                    ? carriedByMap.get(`${row.ownerSnap.id}:${row.itemId}`) || null
                    : null;
                const carriedByMe = Boolean(
                  myCarrierChar && carriedBy && carriedBy.carrierCharId === myCarrierChar.snap.id
                );
                const carryPolicy = resolveMemberCarryPolicy(row.ownerSnap);
                const permitted =
                  carryPolicy !== 'deny' &&
                  !(user && resolveMemberBlockedUids(row.ownerSnap).includes(user.uid));

                return (
                  <div
                    key={row.rowKey}
                    className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)]/35 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                        <span className="font-semibold text-[var(--ink-main)]">{row.name}</span>
                        <span className="text-[11px] text-[var(--accent)]">
                          · {row.ownerSnap.name} ({row.ownerSnap.ownerName})
                        </span>
                        <span className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                          · {row.system === 'spacetime' ? 'SpaceTime' : 'CORPS'}
                        </span>
                        <span
                          className={`text-[11px] font-mono-num ${
                            row.isEquipped ? 'text-[var(--ok)]' : 'text-[var(--ink-muted)]'
                          }`}
                        >
                          · {row.readinessLabel}
                        </span>
                        {carriedBy && (
                          <span className="text-[11px] font-medium text-[var(--warn)]">
                            · Carried by {carriedBy.carrierCharName}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono-num text-[var(--ink-muted)] truncate">
                        {row.massKg} kg · {row.costCr.toLocaleString()} Cr
                        {row.summary ? ` · ${row.summary}` : row.notes ? ` · ${row.notes}` : ''}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {isOwn && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === `promote:${row.rowKey}`}
                            onClick={() => void handlePromotePlayerGearToShared(row, false)}
                            title="Move into Shared Party Stash so everyone sees it on their sheet"
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] text-[var(--ink-main)] cursor-pointer whitespace-nowrap disabled:opacity-40"
                          >
                            <Share2 className="w-3 h-3" />
                            <span>Share to Party</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyId === `promote:${row.rowKey}`}
                            onClick={() => void handlePromotePlayerGearToShared(row, true)}
                            title="Share across the party and let players pay their split shares"
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold border border-[var(--accent)] text-[var(--accent)] bg-[var(--bg-surface)] hover:bg-[var(--accent-soft)] cursor-pointer whitespace-nowrap disabled:opacity-40"
                          >
                            <Split className="w-3 h-3" />
                            <span>Share &amp; Split</span>
                          </button>
                        </>
                      )}

                      {!isOwn &&
                        row.system === 'corps' &&
                        myCarrierChar &&
                        permitted &&
                        (!carriedBy || carriedByMe) && (
                          <button
                            type="button"
                            disabled={busyId === `carry:${row.rowKey}`}
                            onClick={() => void handleToggleCarryTeammateGear(row, carriedByMe)}
                            className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium border cursor-pointer whitespace-nowrap disabled:opacity-40 ${
                              carriedByMe
                                ? 'border-[var(--warn)] text-[var(--warn)] bg-[var(--bg-surface)]'
                                : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                            }`}
                          >
                            <Hand className="w-3 h-3" />
                            <span>
                              {carriedByMe
                                ? 'Return Item'
                                : carryPolicy === 'ask'
                                  ? 'Request Carry'
                                  : 'Carry For Them'}
                            </span>
                          </button>
                        )}
                      {!isOwn && row.system === 'corps' && !permitted && (
                        <span className="text-[10.5px] font-mono-num text-[var(--ink-muted)]">
                          Carry Locked
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: STANDALONE & ALL SPLIT BILLS LEDGER */}
      {subView === 'split_bills' && (
        <PartySplitPurchasePanel
          user={user}
          partyMeta={partyMeta}
          members={parsedPartyMembers}
          allBuilds={allBuilds}
          splitPurchases={partySplitPurchases}
          activeCharacter={activeCharacter}
          activeCharRecordId={activeCharRecordId}
          prefillDraft={splitBillPrefill}
          onClearPrefillDraft={onClearSplitBillPrefill}
          onApplyJournalEntry={(entry) => onApplyJournalEntry?.(entry)}
          onDeliverItemToActiveCharacter={onClaimItemToActiveCharacter}
          onLogActivity={(summary, detail) => onLogActivity?.('purchase', summary, detail)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};

// Keep unused SpaceTime helper reference clean if future callers inspect carry state directly
export { getSTCarryState };
