import React, { useEffect, useMemo, useState } from 'react';
import { backdropDismissProps } from '../utils/modalBackdrop';
import {
  AlertTriangle,
  Backpack,
  Car,
  Check,
  Coins,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  Hand,
  HeartPulse,
  Lock,
  MessageSquarePlus,
  Package,
  Search,
  Send,
  Shield,
  ShieldAlert,
  Split,
  StickyNote,
  Trash2,
  Undo2,
  UserCheck,
  UserX,
  Wallet,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { CompactNumInput } from './FormFields';
import {
  CHAR_ATTR_KEYS,
  CharEquipmentItem,
  CharJournalEntry,
  CharLoanEntry,
  CorpsCharacter,
  calcCharacter,
  calcItemTotalMassKg,
  calcLoanMonthlyPayment,
  savedBuildToEquipment,
} from '../engine/characterMath';
import { CORPS_CORE_ITEMS, coreItemToEquipment } from '../data/corpsCoreItems';
import { withPartySharedMeta } from '../lib/partySharedGear';
import {
  InteractionPolicy,
  PartyActionRequest,
  PartyCarryRecord,
  PartyCharacterNote,
  PartyCollection,
  PartyNoteVisibility,
  PartySplitPurchase,
  SavedBuild,
  SharedCharacterSnapshot,
  SplitContribution,
  SplitDeliveryTarget,
  SplitFundingSource,
  addPartyStashItem,
  addPartyVehicle,
  createPartyActionRequest,
  createPartySplitPurchase,
  defaultPartyVehicleComponentDamage,
  deletePartyCarry,
  deletePartyCharacterNote,
  deletePartySplitPurchase,
  makeSafeId,
  resolveMemberBlockedUids,
  resolveMemberCarryPolicy,
  resolveMemberMedicalPolicy,
  updatePartyCredits,
  updatePartyMemberCarryPolicy,
  updatePartySplitPurchase,
  upsertPartyCarry,
  upsertPartyCharacterNote,
} from '../lib/storage';
import {
  SplitBillPrefillDraft,
  extractVehicleFromCoreItem,
  extractVehicleFromSavedBuild,
  isCoreVehicleItem,
  parseVehicleDraftFromSplit,
  serializeVehicleDraftForSplit,
} from './PartyVehiclesTab';

export interface ParsedPartyMember {
  snap: SharedCharacterSnapshot;
  ch: CorpsCharacter;
}

export function getMemberCarryAdjustment(
  charId: string,
  carries: PartyCarryRecord[]
): {
  extraMassKg: number;
  excludedItemIds: string[];
  carryingRecords: PartyCarryRecord[];
  carriedByRecords: PartyCarryRecord[];
} {
  const carryingRecords = carries.filter((c) => c.carrierCharId === charId);
  const carriedByRecords = carries.filter((c) => c.targetCharId === charId);
  const extraMassKg = carryingRecords.reduce((s, c) => s + Math.max(0, Number(c.totalCarriedMassKg) || 0), 0);
  const excludedSet = new Set<string>();
  for (const c of carriedByRecords) {
    for (const id of c.itemIds || []) excludedSet.add(id);
  }
  return {
    extraMassKg: Math.round(extraMassKg * 100) / 100,
    excludedItemIds: Array.from(excludedSet),
    carryingRecords,
    carriedByRecords,
  };
}

export function parseCarryItemsJson(itemsJson: string): CharEquipmentItem[] {
  try {
    const parsed = JSON.parse(itemsJson || '[]');
    return Array.isArray(parsed) ? (parsed as CharEquipmentItem[]) : [];
  } catch {
    return [];
  }
}

export function computeMemberDamageSummary(ch: CorpsCharacter) {
  const locs = Object.values(ch.hitLocs || {});
  const totalNl = locs.reduce((s, l) => s + Math.max(0, Number(l?.nl) || 0), 0);
  const totalLt = locs.reduce((s, l) => s + Math.max(0, Number(l?.lt) || 0), 0);
  const maxImp = locs.reduce((mx, l) => Math.max(mx, Math.max(0, Number(l?.imp) || 0)), 0);
  const wholeImp = Math.max(0, Number(ch.hitLocs?.wholeBody?.imp) || 0);
  const activeBleeders = (ch.bleedingWounds || []).filter((w) => w.status === 'bleeding').length;
  return { totalNl, totalLt, maxImp, wholeImp, activeBleeders };
}

// ── 1. COMBINED PARTY FINANCES BANNER ────────────────────────────────────────

export const PartyCombinedWealthBanner: React.FC<{
  partyMeta: PartyCollection;
  members: ParsedPartyMember[];
}> = ({ partyMeta, members }) => {
  const totals = useMemo(() => {
    let bank = 0;
    let goods = 0;
    let income = 0;
    let maxLoaned = 0;
    for (const { ch } of members) {
      const d = calcCharacter(ch);
      bank += d.inTheBankCr;
      goods += d.materialGoodsCr;
      income += d.monthlyIncomeCr;
      maxLoaned += d.maxLoanedGoodsCr;
    }
    const partyPool = Number(partyMeta.partyCreditsCr) || 0;
    return {
      memberBank: bank,
      partyPool,
      totalBankAndPool: bank + partyPool,
      goods,
      income,
      maxLoaned,
      totalLiquidAndGoods: bank + partyPool + goods,
    };
  }, [partyMeta.partyCreditsCr, members]);

  return (
    <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2.5 space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
          <Wallet className="w-3.5 h-3.5" />
          <span>Combined Party Wealth ({members.length} Operative{members.length === 1 ? '' : 's'} + Pool)</span>
        </div>
        <div className="text-[10px] font-mono-num text-[var(--ink-muted)]">
          Total Purchasing Power (Bank + Pool + Goods):{' '}
          <strong className="text-[var(--ink-main)]">
            {totals.totalLiquidAndGoods.toLocaleString()} Cr
          </strong>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 font-mono-num">
        <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] px-2 py-1.5">
          <div className="text-[10px] text-[var(--ink-muted)]">Combined Bank + Pool</div>
          <div className="text-xs font-bold text-[var(--ink-main)]">
            {totals.totalBankAndPool.toLocaleString()} Cr
          </div>
          <div className="text-[9px] text-[var(--ink-muted)]">
            Members {totals.memberBank.toLocaleString()} · Pool {totals.partyPool.toLocaleString()}
          </div>
        </div>
        <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] px-2 py-1.5">
          <div className="text-[10px] text-[var(--ink-muted)]">Combined Material Goods</div>
          <div className="text-xs font-bold text-[var(--ink-main)]">
            {totals.goods.toLocaleString()} Cr
          </div>
          <div className="text-[9px] text-[var(--ink-muted)]">Across all party sheets</div>
        </div>
        <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] px-2 py-1.5">
          <div className="text-[10px] text-[var(--ink-muted)]">Combined Monthly Income</div>
          <div className="text-xs font-bold text-[var(--ok)]">
            {totals.income.toLocaleString()} Cr/mo
          </div>
          <div className="text-[9px] text-[var(--ink-muted)]">Net after upkeep</div>
        </div>
        <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] px-2 py-1.5">
          <div className="text-[10px] text-[var(--ink-muted)]">Combined Max Loaned</div>
          <div className="text-xs font-bold text-[var(--ink-main)]">
            {totals.maxLoaned.toLocaleString()} Cr
          </div>
          <div className="text-[9px] text-[var(--ink-muted)]">10× base goods ceiling</div>
        </div>
      </div>
    </div>
  );
};

// ── 2. SIMPLIFIED INLINE CHARACTER SHEET PREVIEW ─────────────────────────────

export const PartyMemberSimplifiedSheet: React.FC<{
  ch: CorpsCharacter;
  carryAdj: ReturnType<typeof getMemberCarryAdjustment>;
}> = ({ ch, carryAdj }) => {
  const d = useMemo(() => calcCharacter(ch, carryAdj), [ch, carryAdj]);
  const topSkills = useMemo(() => {
    return [...d.skillsComputed]
      .sort((a, b) => b.effectiveLevel - a.effectiveLevel)
      .slice(0, 8);
  }, [d.skillsComputed]);
  const equippedGear = useMemo(
    () => (ch.equipment || []).filter((it) => it.equipped && it.slot !== 'stowed').slice(0, 8),
    [ch.equipment]
  );
  const damagedLocs = useMemo(
    () => d.hitLocRows.filter((row) => row.nl > 0 || row.lt > 0 || row.imp > 0 || row.soak > 0 || row.bt > 0),
    [d.hitLocRows]
  );

  return (
    <div className="mt-2 pt-2 border-t border-[var(--border-line)] space-y-2 text-[11px]">
      {/* Attributes Strip */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 font-mono-num">
        {CHAR_ATTR_KEYS.map((k) => (
          <div
            key={k}
            className="border border-[var(--border-line)] bg-[var(--bg-surface)] px-1.5 py-1 flex items-center justify-between"
          >
            <span className="font-bold text-[var(--ink-muted)]">{k}</span>
            <span className="text-[var(--ink-main)]">
              <strong>{ch.attrs[k]}</strong>
              <span className="text-[9px] text-[var(--ink-muted)]">/{d.attrApt[k]}</span>
            </span>
          </div>
        ))}
      </div>

      {/* Vitals, Defense & Wealth Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 font-mono-num text-[10px]">
        <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] px-1.5 py-1">
          <span className="text-[var(--ink-muted)]">Def/Dodge:</span>{' '}
          <strong>{d.baseDefense} / {d.plusDodge}</strong>
        </div>
        <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] px-1.5 py-1">
          <span className="text-[var(--ink-muted)]">Carry:</span>{' '}
          <strong>{d.carriedMassKg} kg</strong> ({d.encumbrancePenalty === 0 ? 'OK' : d.encumbrancePenalty})
        </div>
        <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] px-1.5 py-1">
          <span className="text-[var(--ink-muted)]">Bank:</span>{' '}
          <strong>{d.inTheBankCr.toLocaleString()} Cr</strong>
        </div>
        <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] px-1.5 py-1">
          <span className="text-[var(--ink-muted)]">Goods/Inc:</span>{' '}
          <strong>{d.materialGoodsCr.toLocaleString()}</strong> / {d.monthlyIncomeCr.toLocaleString()}
        </div>
      </div>

      {/* Hit Locations Damage / Impairment / Armor */}
      {damagedLocs.length > 0 && (
        <div className="space-y-1">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)] flex items-center gap-1">
            <HeartPulse className="w-3 h-3 text-[var(--danger)]" />
            <span>Hit Locations (Soak/BT · NL / LT / Imp)</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 font-mono-num text-[10px]">
            {damagedLocs.map((row) => {
              const hurt = row.nl > 0 || row.lt > 0 || row.imp > 0;
              return (
                <div
                  key={row.key}
                  className={`border px-1.5 py-1 ${
                    hurt
                      ? 'border-[var(--danger)]/60 bg-[var(--danger)]/8'
                      : 'border-[var(--border-line)] bg-[var(--bg-surface)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold truncate">{row.label}</span>
                    <span className="text-[9px] text-[var(--ink-muted)]">
                      AV {row.soak}/{row.bt}
                    </span>
                  </div>
                  <div className={hurt ? 'text-[var(--danger)] font-semibold' : 'text-[var(--ink-muted)]'}>
                    NL {row.nl} · LT {row.lt} · Imp {row.imp}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Top Skills & Equipped Gear */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-1.5">
          <div className="text-[10px] font-bold uppercase text-[var(--ink-muted)] mb-1">
            Top Skills ({d.skillsComputed.length})
          </div>
          {topSkills.length === 0 ? (
            <div className="text-[10px] text-[var(--ink-muted)]">No trained skills yet.</div>
          ) : (
            <div className="flex flex-wrap gap-1 font-mono-num text-[10px]">
              {topSkills.map((sk) => (
                <span
                  key={sk.id}
                  className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                >
                  {sk.name} <strong>{sk.effectiveLevel}</strong>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-1.5">
          <div className="text-[10px] font-bold uppercase text-[var(--ink-muted)] mb-1">
            Equipped Gear ({equippedGear.length}/{(ch.equipment || []).length})
          </div>
          {equippedGear.length === 0 ? (
            <div className="text-[10px] text-[var(--ink-muted)]">No equipped gear.</div>
          ) : (
            <div className="space-y-0.5 text-[10px]">
              {equippedGear.map((it) => (
                <div key={it.id} className="flex items-center justify-between gap-1 truncate">
                  <span className="truncate font-medium">{it.name}</span>
                  <span className="font-mono-num text-[var(--ink-muted)] shrink-0">
                    {calcItemTotalMassKg(it).toFixed(1)} kg
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ── 3. PARTY-WIDE EQUIPMENT DIRECTORY TAB ────────────────────────────────────

export const PartyEquipmentDirectoryTab: React.FC<{
  user: User | null;
  partyCode: string;
  members: ParsedPartyMember[];
  carries: PartyCarryRecord[];
  myCarrierChar: ParsedPartyMember | null;
  onNotify: (msg: string) => void;
}> = ({ user, partyCode, members, carries, myCarrierChar, onNotify }) => {
  const [search, setSearch] = useState('');
  const [ownerFilter, setOwnerFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'equipped' | 'stowed'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Build map: `${targetCharId}:${itemId}` -> carrier carry record
  const carriedByMap = useMemo(() => {
    const map = new Map<string, PartyCarryRecord>();
    for (const c of carries) {
      for (const itemId of c.itemIds || []) {
        map.set(`${c.targetCharId}:${itemId}`, c);
      }
    }
    return map;
  }, [carries]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const out: Array<{
      ownerSnap: SharedCharacterSnapshot;
      ownerCh: CorpsCharacter;
      item: CharEquipmentItem;
      massKg: number;
      carriedBy: PartyCarryRecord | null;
    }> = [];
    for (const { snap, ch } of members) {
      if (ownerFilter !== 'all' && snap.id !== ownerFilter) continue;
      for (const item of ch.equipment || []) {
        const isEq = Boolean(item.equipped && item.slot !== 'stowed');
        if (statusFilter === 'equipped' && !isEq) continue;
        if (statusFilter === 'stowed' && isEq) continue;
        if (
          q &&
          !item.name.toLowerCase().includes(q) &&
          !(item.notes || '').toLowerCase().includes(q) &&
          !(item.summaryText || '').toLowerCase().includes(q) &&
          !snap.name.toLowerCase().includes(q) &&
          !snap.ownerName.toLowerCase().includes(q)
        ) {
          continue;
        }
        out.push({
          ownerSnap: snap,
          ownerCh: ch,
          item,
          massKg: Math.round(calcItemTotalMassKg(item) * 100) / 100,
          carriedBy: carriedByMap.get(`${snap.id}:${item.id}`) || null,
        });
      }
    }
    return out;
  }, [members, ownerFilter, statusFilter, search, carriedByMap]);

  const handleToggleCarrySingleItem = async (
    ownerSnap: SharedCharacterSnapshot,
    ownerCh: CorpsCharacter,
    item: CharEquipmentItem,
    currentlyCarriedByMe: boolean
  ) => {
    if (!user || !myCarrierChar) {
      onNotify('Link your Cloud character to this Party first so you can carry teammate gear.');
      return;
    }
    if (ownerSnap.id === myCarrierChar.snap.id) return;
    const carryPolicy = resolveMemberCarryPolicy(ownerSnap);
    const isBlocked = resolveMemberBlockedUids(ownerSnap).includes(user.uid);
    if (carryPolicy === 'deny' || isBlocked) {
      onNotify(`${ownerSnap.name} has disabled carrying for your account.`);
      return;
    }
    setBusyId(`${ownerSnap.id}:${item.id}`);
    try {
      const existing = carries.find(
        (c) => c.carrierCharId === myCarrierChar.snap.id && c.targetCharId === ownerSnap.id
      );
      const nextIds = new Set(existing?.itemIds || []);
      if (currentlyCarriedByMe) nextIds.delete(item.id);
      else nextIds.add(item.id);

      const nextItems = (ownerCh.equipment || []).filter((e) => nextIds.has(e.id));
      const compactItems = nextItems.map((e) => ({ ...e, imageData: '' }));
      const itemsMass = compactItems.reduce((s, e) => s + calcItemTotalMassKg(e), 0);
      const bodyMass = existing?.carryBody ? Math.max(0, Number(ownerCh.weightKg) || 0) : 0;
      const totalCarriedMassKg = Math.round((bodyMass + itemsMass) * 100) / 100;

      if (!currentlyCarriedByMe && carryPolicy === 'ask') {
        await createPartyActionRequest(partyCode, {
          actionType: 'carry',
          requesterUid: user.uid,
          requesterName: user.displayName || user.email?.split('@')[0] || 'Player',
          requesterCharId: myCarrierChar.snap.id,
          requesterCharName: myCarrierChar.snap.name,
          targetUid: ownerSnap.ownerId,
          targetCharId: ownerSnap.id,
          targetCharName: ownerSnap.name,
          skillName: 'STR',
          skillLevel: Math.round(Number(myCarrierChar.ch.attrs.STR) || 0),
          customMessage: `Requesting to carry "${item.name}" (${calcItemTotalMassKg(item).toFixed(1)} kg).`,
          payloadJson: JSON.stringify({
            carryBody: Boolean(existing?.carryBody),
            bodyMassKg: bodyMass,
            itemIds: Array.from(nextIds),
            itemsJson: JSON.stringify(compactItems),
            totalCarriedMassKg,
          }),
          status: 'pending',
        });
        onNotify(`Sent carry permission request for "${item.name}" to ${ownerSnap.ownerName}.`);
      } else {
        await upsertPartyCarry(partyCode, {
          carrierUid: user.uid,
          carrierName: user.displayName || user.email?.split('@')[0] || 'Player',
          carrierCharId: myCarrierChar.snap.id,
          carrierCharName: myCarrierChar.snap.name,
          targetUid: ownerSnap.ownerId,
          targetCharId: ownerSnap.id,
          targetCharName: ownerSnap.name,
          carryBody: Boolean(existing?.carryBody),
          bodyMassKg: bodyMass,
          itemIds: Array.from(nextIds),
          itemsJson: JSON.stringify(compactItems),
          totalCarriedMassKg,
        });
        onNotify(
          currentlyCarriedByMe
            ? `Stopped carrying "${item.name}" for ${ownerSnap.name}.`
            : `Now carrying "${item.name}" for ${ownerSnap.name} (+${calcItemTotalMassKg(item).toFixed(1)} kg).`
        );
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update carry state.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-3">
      {/* Filter Bar */}
      <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2.5 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search all party gear, weapons, armor, or owner…"
            className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
          />
        </div>
        <select
          value={ownerFilter}
          onChange={(e) => setOwnerFilter(e.target.value)}
          className="px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
        >
          <option value="all">All Party Members ({members.length})</option>
          {members.map(({ snap, ch }) => (
            <option key={snap.id} value={snap.id}>
              {snap.name} ({(ch.equipment || []).length})
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'equipped' | 'stowed')}
          className="px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
        >
          <option value="all">Equipped &amp; Stowed</option>
          <option value="equipped">Equipped / Carried Only</option>
          <option value="stowed">Stowed Only</option>
        </select>
      </div>

      {rows.length === 0 ? (
        <p className="text-center text-[var(--ink-muted)] py-6 border border-dashed border-[var(--border-line)]">
          No party equipment matches your filter.
        </p>
      ) : (
        <div className="space-y-1.5 max-h-[520px] overflow-y-auto pr-0.5">
          {rows.map(({ ownerSnap, ownerCh, item, massKg, carriedBy }) => {
            const isOwn = Boolean(user && ownerSnap.ownerId === user.uid);
            const carriedByMe = Boolean(
              myCarrierChar && carriedBy && carriedBy.carrierCharId === myCarrierChar.snap.id
            );
            const carryPolicy = resolveMemberCarryPolicy(ownerSnap);
            const permitted =
              carryPolicy !== 'deny' &&
              !(user && resolveMemberBlockedUids(ownerSnap).includes(user.uid));
            const rowKey = `${ownerSnap.id}:${item.id}`;
            return (
              <div
                key={rowKey}
                className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-[var(--ink-main)]">{item.name}</span>
                    <span className="text-[10px] font-mono-num px-1.5 py-0.5 border border-[var(--accent)]/50 bg-[var(--accent-soft)] text-[var(--accent)]">
                      {ownerSnap.name} ({ownerSnap.ownerName})
                    </span>
                    <span className="text-[10px] font-mono-num px-1 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)]">
                      {item.equipped && item.slot !== 'stowed' ? item.slot : 'stowed'}
                    </span>
                    {carriedBy && (
                      <span className="text-[10px] font-mono-num px-1.5 py-0.5 border border-[var(--warn)] bg-[var(--warn)]/12 text-[var(--warn)] font-semibold">
                        Carried by {carriedBy.carrierCharName}
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] font-mono-num text-[var(--ink-muted)] mt-0.5 truncate">
                    {massKg} kg · {(item.costCr || 0).toLocaleString()} Cr
                    {item.summaryText ? ` · ${item.summaryText}` : item.notes ? ` · ${item.notes}` : ''}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {!isOwn && myCarrierChar && permitted && (!carriedBy || carriedByMe) && (
                    <button
                      type="button"
                      disabled={busyId === rowKey}
                      onClick={() => void handleToggleCarrySingleItem(ownerSnap, ownerCh, item, carriedByMe)}
                      className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold border cursor-pointer disabled:opacity-40 ${
                        carriedByMe
                          ? 'border-[var(--warn)] bg-[var(--warn)]/15 text-[var(--warn)]'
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
                  {!isOwn && !permitted && (
                    <span className="text-[10px] font-mono-num text-[var(--ink-muted)]">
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
  );
};

// ── 4. SPLIT-COST PURCHASING PANEL ───────────────────────────────────────────

export const PartySplitPurchasePanel: React.FC<{
  user: User | null;
  partyMeta: PartyCollection;
  members: ParsedPartyMember[];
  allBuilds: SavedBuild[];
  splitPurchases: PartySplitPurchase[];
  activeCharacter: CorpsCharacter;
  activeCharRecordId: string | null;
  prefillDraft?: SplitBillPrefillDraft | null;
  onClearPrefillDraft?: () => void;
  onApplyJournalEntry: (entry: CharJournalEntry) => void;
  onAddLoanToActiveCharacter?: (loan: CharLoanEntry) => void;
  onDeliverItemToActiveCharacter: (item: CharEquipmentItem) => void;
  onLogActivity?: (summary: string, detail?: string) => void;
  onNotify: (msg: string) => void;
}> = ({
  user,
  partyMeta,
  members,
  allBuilds,
  splitPurchases,
  activeCharacter,
  activeCharRecordId,
  prefillDraft,
  onClearPrefillDraft,
  onApplyJournalEntry,
  onAddLoanToActiveCharacter,
  onDeliverItemToActiveCharacter,
  onLogActivity,
  onNotify,
}) => {
  const displayName = user?.displayName || user?.email?.split('@')[0] || 'Player';
  const [sourceMode, setSourceMode] = useState<'custom' | 'vehicle' | 'build' | 'core'>('custom');
  const [itemName, setItemName] = useState('');
  const [totalCostCr, setTotalCostCr] = useState('10000');
  const [unitMassKg, setUnitMassKg] = useState('0');
  const [itemNotes, setItemNotes] = useState('');
  const [selectedBuildId, setSelectedBuildId] = useState('');
  const [coreQuery, setCoreQuery] = useState('');
  const [selectedCoreId, setSelectedCoreId] = useState('');
  const [deliveryTarget, setDeliveryTarget] = useState<SplitDeliveryTarget>('stash');
  const [recipientCharId, setRecipientCharId] = useState('');
  const [prefilledPayload, setPrefilledPayload] = useState<{
    category: string;
    itemJson: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  // Composer per-contributor inputs: keyed by member charId OR '__party_pool__'
  const [contribAmounts, setContribAmounts] = useState<Record<string, string>>({});
  const [contribSources, setContribSources] = useState<Record<string, SplitFundingSource | 'multi'>>({});
  const [contribMulti, setContribMulti] = useState<
    Record<string, { goods: string; bank: string; loan: string }>
  >({});

  // Live per-bill pledge draft inputs for OPEN bills: [purchaseId][charId | '__party_pool__']
  const [openPledgeDrafts, setOpenPledgeDrafts] = useState<Record<string, Record<string, string>>>({});
  const [openSourceDrafts, setOpenSourceDrafts] = useState<
    Record<string, Record<string, SplitFundingSource | 'multi'>>
  >({});
  const [openMultiDrafts, setOpenMultiDrafts] = useState<
    Record<string, Record<string, { goods: string; bank: string; loan: string }>>
  >({});
  // Toggleable funding editor & total cost drafts for already-purchased / settled bills
  const [editingBillIds, setEditingBillIds] = useState<Record<string, boolean>>({});
  const [billCostDrafts, setBillCostDrafts] = useState<Record<string, string>>({});

  // Apply incoming prefill draft from Group Vehicles or Party Stash
  useEffect(() => {
    if (!prefillDraft) return;
    setSourceMode('custom');
    setItemName(prefillDraft.itemName);
    setTotalCostCr(String(Math.max(0, Math.round(prefillDraft.totalCostCr || 0))));
    setUnitMassKg(String(prefillDraft.unitMassKg || 0));
    setItemNotes(prefillDraft.notes || '');
    setDeliveryTarget(prefillDraft.deliveryTarget);
    setPrefilledPayload({
      category: prefillDraft.category,
      itemJson: prefillDraft.itemJson,
    });
    setContribAmounts({});
    onClearPrefillDraft?.();
  }, [prefillDraft, onClearPrefillDraft]);

  const memberBalances = useMemo(() => {
    return members.map(({ snap, ch }) => {
      const d = calcCharacter(ch);
      return {
        snap,
        ch,
        bank: d.inTheBankCr,
        goods: d.materialGoodsCr,
        income: d.monthlyIncomeCr,
      };
    });
  }, [members]);

  const vehicleBuilds = useMemo(
    () => allBuilds.filter((b) => b.category === 'vehicle'),
    [allBuilds]
  );

  const coreVehicles = useMemo(
    () => CORPS_CORE_ITEMS.filter(isCoreVehicleItem),
    []
  );

  const numericTotalCost = Math.max(0, Math.round(Number(totalCostCr) || 0));

  const builtContributions = useMemo<SplitContribution[]>(() => {
    const list: SplitContribution[] = [];
    const poolAmt = Math.max(0, Math.round(Number(contribAmounts['__party_pool__']) || 0));
    if (poolAmt > 0) {
      list.push({
        uid: '__party_pool__',
        charId: '__party_pool__',
        charName: 'Party Credits Pool',
        source: 'party_credits',
        amountCr: poolAmt,
        applied: false,
      });
    }
    for (const m of memberBalances) {
      const src = contribSources[m.snap.id] || 'bank';
      if (src === 'multi') {
        const md = contribMulti[m.snap.id] || { goods: '', bank: '', loan: '' };
        const g = Math.max(0, Math.round(Number(md.goods) || 0));
        const b = Math.max(0, Math.round(Number(md.bank) || 0));
        const l = Math.max(0, Math.round(Number(md.loan) || 0));
        if (g > 0) {
          list.push({
            uid: m.snap.ownerId,
            charId: m.snap.id,
            charName: m.snap.name,
            source: 'goods',
            amountCr: g,
            applied: false,
          });
        }
        if (b > 0) {
          list.push({
            uid: m.snap.ownerId,
            charId: m.snap.id,
            charName: m.snap.name,
            source: 'bank',
            amountCr: b,
            applied: false,
          });
        }
        if (l > 0) {
          list.push({
            uid: m.snap.ownerId,
            charId: m.snap.id,
            charName: m.snap.name,
            source: 'loan',
            amountCr: l,
            applied: false,
          });
        }
      } else {
        const amt = Math.max(0, Math.round(Number(contribAmounts[m.snap.id]) || 0));
        if (amt > 0) {
          list.push({
            uid: m.snap.ownerId,
            charId: m.snap.id,
            charName: m.snap.name,
            source: src,
            amountCr: amt,
            applied: false,
          });
        }
      }
    }
    return list;
  }, [contribAmounts, contribMulti, contribSources, memberBalances]);

  const totalAllocated = useMemo(
    () => builtContributions.reduce((s, c) => s + c.amountCr, 0),
    [builtContributions]
  );
  const remainingCr = numericTotalCost - totalAllocated;

  const filteredCore = useMemo(() => {
    const q = coreQuery.trim().toLowerCase();
    const arr = q
      ? CORPS_CORE_ITEMS.filter(
          (i) => i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q)
        )
      : CORPS_CORE_ITEMS;
    return arr.slice(0, 16);
  }, [coreQuery]);

  const pickForgeBuild = (buildId: string) => {
    setSelectedBuildId(buildId);
    setPrefilledPayload(null);
    const b = allBuilds.find((x) => x.id === buildId);
    if (b) {
      setItemName(b.name);
      setTotalCostCr(String(Math.round(b.summary.costCr || 0)));
      setUnitMassKg(String(b.summary.massKg || 0));
      setItemNotes(b.summary.primaryStat || b.notes || '');
      if (b.category === 'vehicle') {
        setDeliveryTarget('vehicle');
      }
    }
  };

  const pickCoreItem = (coreId: string) => {
    setSelectedCoreId(coreId);
    setPrefilledPayload(null);
    const ci = CORPS_CORE_ITEMS.find((x) => x.id === coreId);
    if (ci) {
      setItemName(ci.name);
      setTotalCostCr(String(Math.round(ci.costCr || 0)));
      setUnitMassKg(String(ci.massKg || 0));
      setItemNotes(ci.notes || '');
      if (isCoreVehicleItem(ci)) {
        setDeliveryTarget('vehicle');
      }
    }
  };

  const handleSplitEvenly = () => {
    if (memberBalances.length === 0 || numericTotalCost <= 0) return;
    const each = Math.floor(numericTotalCost / memberBalances.length);
    let rem = numericTotalCost - each * memberBalances.length;
    const next: Record<string, string> = {};
    for (const m of memberBalances) {
      const share = each + (rem > 0 ? 1 : 0);
      if (rem > 0) rem -= 1;
      next[m.snap.id] = String(share);
    }
    setContribAmounts(next);
  };

  const buildPayloadForSplit = (): {
    itemJson: string;
    category: string;
    massKg: number;
    equip?: CharEquipmentItem;
  } => {
    if (prefilledPayload) {
      return {
        itemJson: prefilledPayload.itemJson,
        category: prefilledPayload.category,
        massKg: Math.max(0, Number(unitMassKg) || 0),
      };
    }
    if (sourceMode === 'vehicle') {
      const vBuild = vehicleBuilds.find((x) => x.id === selectedBuildId);
      if (vBuild) {
        const draft = extractVehicleFromSavedBuild(vBuild);
        draft.name = itemName.trim() || draft.name;
        draft.costCr = numericTotalCost;
        draft.massKg = Math.max(0, Number(unitMassKg) || draft.massKg);
        if (itemNotes.trim()) draft.notes = itemNotes.trim();
        return {
          itemJson: serializeVehicleDraftForSplit(draft),
          category: 'vehicle',
          massKg: draft.massKg,
        };
      }
      const vCore = coreVehicles.find((x) => x.id === selectedCoreId);
      if (vCore) {
        const draft = extractVehicleFromCoreItem(vCore);
        draft.name = itemName.trim() || draft.name;
        draft.costCr = numericTotalCost;
        draft.massKg = Math.max(0, Number(unitMassKg) || draft.massKg);
        if (itemNotes.trim()) draft.notes = itemNotes.trim();
        return {
          itemJson: serializeVehicleDraftForSplit(draft),
          category: 'vehicle',
          massKg: draft.massKg,
        };
      }
    }
    if (sourceMode === 'build') {
      const b = allBuilds.find((x) => x.id === selectedBuildId);
      if (b) {
        if (b.category === 'vehicle' || deliveryTarget === 'vehicle') {
          const draft = extractVehicleFromSavedBuild(b);
          draft.name = itemName.trim() || draft.name;
          draft.costCr = numericTotalCost;
          return {
            itemJson: serializeVehicleDraftForSplit(draft),
            category: 'vehicle',
            massKg: draft.massKg,
          };
        }
        const eq = savedBuildToEquipment(b, false, 'free');
        eq.imageData = '';
        return { itemJson: JSON.stringify(eq), category: b.category, massKg: eq.massKg || 0, equip: eq };
      }
    }
    if (sourceMode === 'core') {
      const ci = CORPS_CORE_ITEMS.find((x) => x.id === selectedCoreId);
      if (ci) {
        if (isCoreVehicleItem(ci) || deliveryTarget === 'vehicle') {
          const draft = extractVehicleFromCoreItem(ci);
          draft.name = itemName.trim() || draft.name;
          draft.costCr = numericTotalCost;
          return {
            itemJson: serializeVehicleDraftForSplit(draft),
            category: 'vehicle',
            massKg: draft.massKg,
          };
        }
        const eq = coreItemToEquipment(ci, false, 'free', false);
        return { itemJson: JSON.stringify(eq), category: ci.category, massKg: eq.massKg || 0, equip: eq };
      }
    }
    if (deliveryTarget === 'vehicle') {
      const draft = {
        name: itemName.trim() || 'Group Vehicle',
        kind: 'vehicle' as const,
        tl: 10,
        costCr: numericTotalCost,
        massKg: Math.max(0, Number(unitMassKg) || 0),
        speedSummary: '',
        armorSummary: '',
        passengers: '',
        cargoCapacityKg: 250,
        fuelCurrent: 60,
        fuelMax: 60,
        fuelUnit: 'L',
        mountedWeapons: '',
        notes: itemNotes.trim(),
        sourceBuildId: '',
        sourceLabel: 'Split Purchase',
      };
      return {
        itemJson: serializeVehicleDraftForSplit(draft),
        category: 'vehicle',
        massKg: draft.massKg,
      };
    }
    const eq: CharEquipmentItem = {
      id: makeSafeId('eq'),
      name: itemName.trim() || 'Shared Purchase',
      summaryText: itemNotes.trim(),
      size: 1,
      massKg: Math.max(0, Number(unitMassKg) || 0),
      costCr: numericTotalCost,
      equipped: false,
      slot: 'stowed',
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
      notes: itemNotes.trim(),
      chargeTo: 'free',
    };
    return { itemJson: JSON.stringify(eq), category: 'split', massKg: eq.massKg || 0, equip: eq };
  };

  const makeDeductionJournalEntry = (
    purchaseName: string,
    c: SplitContribution,
    isRefund = false
  ): CharJournalEntry => {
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
      title: isRefund ? `Split Refund: ${purchaseName}` : `Split Purchase: ${purchaseName}`,
      notes: isRefund
        ? `Refunded ${c.amountCr.toLocaleString()} Cr to ${srcLabel} in Party "${partyMeta.name}".`
        : `Paid ${c.amountCr.toLocaleString()} Cr from ${srcLabel} in Party "${partyMeta.name}".`,
      apDelta: 0,
      spDelta: 0,
      aspDelta: 0,
      bankDelta: c.source === 'bank' ? sign * c.amountCr : 0,
      goodsDelta: c.source === 'goods' ? sign * c.amountCr : 0,
      incomeDelta: c.source === 'income' ? sign * c.amountCr : 0,
    };
  };

  const applyContributionToSheet = (
    purchaseName: string,
    c: SplitContribution,
    isRefund = false
  ) => {
    if (c.source === 'loan') {
      if (!isRefund && onAddLoanToActiveCharacter) {
        onAddLoanToActiveCharacter({
          id: makeSafeId('loan'),
          name: `Party Split: ${purchaseName}`,
          lender: partyMeta.name || 'Party Split Financing',
          loanType: 'goods',
          principalCr: c.amountCr,
          paidPrincipalCr: 0,
          monthlyPaymentCr: calcLoanMonthlyPayment(c.amountCr),
          deductFromIncome: true,
          note: `Financed ${c.amountCr.toLocaleString()} Cr share in Party "${partyMeta.name}" (2.5%/mo standard CORPS terms).`,
        });
      }
      return;
    }
    onApplyJournalEntry(makeDeductionJournalEntry(purchaseName, c, isRefund));
  };

  /** Computes next split status without ever reverting a purchased/settled bill back to 'open' */
  const nextBillStatus = (
    existingStatus: PartySplitPurchase['status'],
    billTotalCostCr: number,
    nextList: SplitContribution[]
  ): PartySplitPurchase['status'] => {
    if (existingStatus === 'open') return 'open';
    const paidSum = nextList
      .filter((c) => c.applied)
      .reduce((s, c) => s + Math.max(0, Math.round(Number(c.amountCr) || 0)), 0);
    const allApplied = nextList.length > 0 && nextList.every((c) => c.applied);
    if (billTotalCostCr > 0 && paidSum >= billTotalCostCr && allApplied) {
      return 'settled';
    }
    return 'purchased';
  };

  /** Delivers a completed split purchase to Group Vehicles, Party Stash, or the active recipient character */
  const deliverSplitPurchaseItem = async (opts: {
    itemName: string;
    totalCostCr: number;
    unitMassKg: number;
    category: string;
    notes: string;
    itemJson: string;
    deliveryTarget: SplitDeliveryTarget;
    recipientCharId: string;
    recipientCharName: string;
    equipFallback?: CharEquipmentItem;
    splitPurchaseId?: string;
  }) => {
    if (!user) return;
    if (opts.deliveryTarget === 'vehicle') {
      const draft = parseVehicleDraftFromSplit(
        opts.itemName,
        opts.totalCostCr,
        opts.unitMassKg,
        opts.notes,
        opts.itemJson
      );
      await addPartyVehicle(user.uid, displayName, partyMeta.id, {
        ...draft,
        vehicleJson: JSON.stringify({
          componentDamage: defaultPartyVehicleComponentDamage(),
          assignedDriver: '',
          cargoManifest: [],
          sourceLabel: draft.sourceLabel || 'Split Purchase',
          ...(opts.splitPurchaseId ? { splitPurchaseId: opts.splitPurchaseId } : {}),
        }),
      });
      return 'Group Vehicles';
    }

    if (
      opts.deliveryTarget === 'member' &&
      opts.recipientCharId &&
      activeCharRecordId &&
      opts.recipientCharId === activeCharRecordId
    ) {
      let eq: CharEquipmentItem | null = opts.equipFallback || null;
      if (!eq) {
        try {
          eq = JSON.parse(opts.itemJson || '{}') as CharEquipmentItem;
        } catch {
          eq = null;
        }
      }
      if (eq && eq.name) {
        onDeliverItemToActiveCharacter({ ...eq, id: makeSafeId('eq'), chargeTo: 'free' });
        return activeCharacter.name || opts.recipientCharName || 'Active Sheet';
      }
    }

    const stashItemJson =
      opts.deliveryTarget === 'stash'
        ? withPartySharedMeta(opts.itemJson, {
            sharedAcrossParty: true,
            sourceSystem: 'corps',
            ...(opts.splitPurchaseId ? { splitPurchaseId: opts.splitPurchaseId } : {}),
          })
        : opts.splitPurchaseId
          ? withPartySharedMeta(opts.itemJson, { splitPurchaseId: opts.splitPurchaseId })
          : opts.itemJson;

    await addPartyStashItem(user.uid, displayName, partyMeta.id, {
      name: opts.itemName,
      qty: 1,
      unitCostCr: opts.totalCostCr,
      unitMassKg: opts.unitMassKg,
      category: opts.category || 'split',
      notes:
        opts.deliveryTarget === 'member' && opts.recipientCharName
          ? `Split Purchase for ${opts.recipientCharName}${opts.notes ? ` · ${opts.notes}` : ''}`
          : `Split Purchase${opts.notes ? ` · ${opts.notes}` : ''}`,
      itemJson: stashItemJson,
    });
    return opts.deliveryTarget === 'member' && opts.recipientCharName
      ? `Party Stash (for ${opts.recipientCharName})`
      : 'Party Stash (Shared)';
  };

  const handleSubmitSplit = async (executeNow: boolean) => {
    if (!user) {
      onNotify('Sign in with Google first.');
      return;
    }
    if (!itemName.trim()) {
      onNotify('Enter an item or vehicle name for the split bill.');
      return;
    }
    if (executeNow && remainingCr !== 0) {
      onNotify(
        `Allocated contributions must match the total cost (${
          remainingCr > 0
            ? `${remainingCr.toLocaleString()} Cr short`
            : `${Math.abs(remainingCr).toLocaleString()} Cr over`
        }).`
      );
      return;
    }
    setBusy(true);
    try {
      const { itemJson, category, massKg, equip } = buildPayloadForSplit();
      const targetMember =
        deliveryTarget === 'member'
          ? members.find((m) => m.snap.id === (recipientCharId || members[0]?.snap.id))
          : null;

      let finalContribs = [...builtContributions];

      if (executeNow) {
        // Deduct party credits pool contribution immediately
        const poolContrib = finalContribs.find((c) => c.source === 'party_credits');
        if (poolContrib && poolContrib.amountCr > 0) {
          if (partyMeta.partyCreditsCr < poolContrib.amountCr) {
            onNotify(
              `Party Credits Pool only has ${partyMeta.partyCreditsCr.toLocaleString()} Cr available.`
            );
            setBusy(false);
            return;
          }
          await updatePartyCredits(partyMeta.id, partyMeta.partyCreditsCr - poolContrib.amountCr);
          finalContribs = finalContribs.map((c) =>
            c.source === 'party_credits' ? { ...c, applied: true } : c
          );
        }

        // Apply active user's own character contribution right away if their active character matches
        let appliedMine = false;
        finalContribs = finalContribs.map((c) => {
          if (
            c.uid === user.uid &&
            c.source !== 'party_credits' &&
            activeCharRecordId &&
            c.charId === activeCharRecordId
          ) {
            applyContributionToSheet(itemName.trim(), c);
            appliedMine = true;
            return { ...c, applied: true };
          }
          return c;
        });

        const paidSum = finalContribs
          .filter((c) => c.applied)
          .reduce((s, c) => s + c.amountCr, 0);
        const allApplied =
          finalContribs.length > 0 &&
          finalContribs.every((c) => c.applied) &&
          (numericTotalCost === 0 || paidSum >= numericTotalCost);

        const createdSplitId = await createPartySplitPurchase(user.uid, displayName, partyMeta.id, {
          itemName: itemName.trim(),
          totalCostCr: numericTotalCost,
          unitMassKg: massKg,
          category,
          notes: itemNotes.trim(),
          itemJson,
          deliveryTarget,
          recipientCharId: targetMember?.snap.id || '',
          recipientCharName: targetMember?.snap.name || '',
          contributions: finalContribs,
          status: allApplied ? 'settled' : 'purchased',
        });

        const destinationLabel = await deliverSplitPurchaseItem({
          itemName: itemName.trim(),
          totalCostCr: numericTotalCost,
          unitMassKg: massKg,
          category,
          notes: itemNotes.trim(),
          itemJson,
          deliveryTarget,
          recipientCharId: targetMember?.snap.id || '',
          recipientCharName: targetMember?.snap.name || '',
          equipFallback: equip,
          splitPurchaseId: createdSplitId,
        });

        onLogActivity?.(
          `${displayName} completed split purchase "${itemName.trim()}" (${numericTotalCost.toLocaleString()} Cr → ${destinationLabel})`
        );
        onNotify(
          `Split purchase "${itemName.trim()}" delivered to ${destinationLabel}!${
            appliedMine ? ' Your share was deducted on your sheet.' : ''
          }${allApplied ? '' : ' Other contributors can click "Pay My Share" below.'}`
        );
      } else {
        await createPartySplitPurchase(user.uid, displayName, partyMeta.id, {
          itemName: itemName.trim(),
          totalCostCr: numericTotalCost,
          unitMassKg: massKg,
          category,
          notes: itemNotes.trim(),
          itemJson,
          deliveryTarget,
          recipientCharId: targetMember?.snap.id || '',
          recipientCharName: targetMember?.snap.name || '',
          contributions: finalContribs,
          status: 'open',
        });
        onLogActivity?.(
          `${displayName} opened a split bill for "${itemName.trim()}" (${numericTotalCost.toLocaleString()} Cr)`
        );
        onNotify(
          `Opened live split bill for "${itemName.trim()}" — every member can now dedicate & pay their own amount below!`
        );
      }

      setItemName('');
      setItemNotes('');
      setContribAmounts({});
      setContribMulti({});
      setPrefilledPayload(null);
      setSelectedBuildId('');
      setSelectedCoreId('');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Split purchase failed.');
    } finally {
      setBusy(false);
    }
  };

  /** Updates a single contributor's dedicated Cr pledge or payment (single or multi-pool) on ANY split bill (open, purchased, or settled) */
  const handleSaveMemberPledgeOnOpenBill = async (
    sp: PartySplitPurchase,
    targetKey: string, // charId OR '__party_pool__'
    amountCr: number,
    source: SplitFundingSource,
    payNow: boolean,
    multiPools?: { goods: number; bank: number; loan: number }
  ) => {
    if (!user) return;
    let list: SplitContribution[] = [];
    try {
      list = JSON.parse(sp.contributionsJson || '[]') as SplitContribution[];
    } catch {
      list = [];
    }
    const existingEntries = list.filter((c) => c.charId === targetKey);
    if (existingEntries.some((e) => e.applied) && !payNow) {
      onNotify('This share is already marked Paid. Refund or Reassign it first to change it.');
      return;
    }

    let nextList = list.filter((c) => c.charId !== targetKey);
    const createdEntries: SplitContribution[] = [];
    let poolDeductCr = 0;

    if (multiPools && targetKey !== '__party_pool__') {
      const mem = memberBalances.find((m) => m.snap.id === targetKey);
      if (!mem) return;
      const canPaySelf = payNow && mem.snap.ownerId === user.uid;
      const g = Math.max(0, Math.round(multiPools.goods || 0));
      const b = Math.max(0, Math.round(multiPools.bank || 0));
      const l = Math.max(0, Math.round(multiPools.loan || 0));
      if (g > 0) {
        createdEntries.push({
          uid: mem.snap.ownerId,
          charId: mem.snap.id,
          charName: mem.snap.name,
          source: 'goods',
          amountCr: g,
          applied: canPaySelf,
        });
      }
      if (b > 0) {
        createdEntries.push({
          uid: mem.snap.ownerId,
          charId: mem.snap.id,
          charName: mem.snap.name,
          source: 'bank',
          amountCr: b,
          applied: canPaySelf,
        });
      }
      if (l > 0) {
        createdEntries.push({
          uid: mem.snap.ownerId,
          charId: mem.snap.id,
          charName: mem.snap.name,
          source: 'loan',
          amountCr: l,
          applied: canPaySelf,
        });
      }
      nextList = [...nextList, ...createdEntries];
    } else {
      const cleanAmt = Math.max(0, Math.round(amountCr || 0));
      if (cleanAmt > 0) {
        if (targetKey === '__party_pool__') {
          if (payNow && sp.status !== 'open') {
            if (partyMeta.partyCreditsCr < cleanAmt) {
              onNotify(
                `Party Credits Pool only has ${partyMeta.partyCreditsCr.toLocaleString()} Cr available.`
              );
              return;
            }
            poolDeductCr = cleanAmt;
          }
          createdEntries.push({
            uid: '__party_pool__',
            charId: '__party_pool__',
            charName: 'Party Credits Pool',
            source: 'party_credits',
            amountCr: cleanAmt,
            applied: poolDeductCr > 0,
          });
        } else {
          const mem = memberBalances.find((m) => m.snap.id === targetKey);
          if (!mem) return;
          const canPaySelf = payNow && mem.snap.ownerId === user.uid;
          createdEntries.push({
            uid: mem.snap.ownerId,
            charId: mem.snap.id,
            charName: mem.snap.name,
            source,
            amountCr: cleanAmt,
            applied: canPaySelf,
          });
        }
        nextList = [...nextList, ...createdEntries];
      }
    }

    const totalCleanAmt = createdEntries.reduce((s, c) => s + c.amountCr, 0);

    setBusy(true);
    try {
      if (poolDeductCr > 0) {
        await updatePartyCredits(partyMeta.id, partyMeta.partyCreditsCr - poolDeductCr);
      }
      await updatePartySplitPurchase(partyMeta.id, sp.id, {
        contributions: nextList,
        status: nextBillStatus(sp.status, sp.totalCostCr, nextList),
      });
      const paidMine = createdEntries.filter((c) => c.applied && c.uid === user.uid);
      if (poolDeductCr > 0) {
        onLogActivity?.(
          `${displayName} paid ${poolDeductCr.toLocaleString()} Cr from Party Credits Pool toward "${sp.itemName}"`
        );
        onNotify(`Paid ${poolDeductCr.toLocaleString()} Cr from Party Credits Pool toward "${sp.itemName}".`);
      } else if (paidMine.length > 0) {
        for (const c of paidMine) {
          applyContributionToSheet(sp.itemName, c);
        }
        onLogActivity?.(
          `${displayName} paid ${totalCleanAmt.toLocaleString()} Cr toward "${sp.itemName}"`
        );
        onNotify(
          `Paid your ${totalCleanAmt.toLocaleString()} Cr share for "${sp.itemName}" onto ${
            activeCharacter.name || paidMine[0].charName
          }'s sheet!`
        );
      } else if (totalCleanAmt === 0) {
        onNotify(`Cleared dedication on "${sp.itemName}".`);
      } else {
        onNotify(
          `Dedicated ${totalCleanAmt.toLocaleString()} Cr toward "${sp.itemName}".`
        );
      }
      // Clear local draft for this key so live snapshot shows cleanly
      setOpenPledgeDrafts((prev) => {
        const billMap = { ...(prev[sp.id] || {}) };
        delete billMap[targetKey];
        return { ...prev, [sp.id]: billMap };
      });
      setOpenMultiDrafts((prev) => {
        const billMap = { ...(prev[sp.id] || {}) };
        delete billMap[targetKey];
        return { ...prev, [sp.id]: billMap };
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update pledge.');
    } finally {
      setBusy(false);
    }
  };

  /** Refunds a player's already-paid share(s) on ANY split bill (open, purchased, or settled) so they can edit or reassign */
  const handleRefundMyOpenShare = async (sp: PartySplitPurchase, entries: SplitContribution[]) => {
    if (!user || entries.length === 0) return;
    const first = entries[0];
    if (first.uid !== user.uid) return;
    let list: SplitContribution[] = [];
    try {
      list = JSON.parse(sp.contributionsJson || '[]') as SplitContribution[];
    } catch {
      return;
    }
    const nextList = list.map((c) =>
      c.charId === first.charId ? { ...c, applied: false } : c
    );
    setBusy(true);
    try {
      await updatePartySplitPurchase(partyMeta.id, sp.id, {
        contributions: nextList,
        status: nextBillStatus(sp.status, sp.totalCostCr, nextList),
      });
      let hadLoan = false;
      let totalRefund = 0;
      for (const e of entries) {
        if (!e.applied) continue;
        totalRefund += e.amountCr;
        if (e.source === 'loan') {
          hadLoan = true;
        } else {
          applyContributionToSheet(sp.itemName, e, true);
        }
      }
      onLogActivity?.(
        `${displayName} refunded ${totalRefund.toLocaleString()} Cr on "${sp.itemName}" to edit funding`
      );
      onNotify(
        `Unlocked ${totalRefund.toLocaleString()} Cr share on "${sp.itemName}".${
          hadLoan ? ' Remove the financed Loan entry on your Loans panel if cancelling it.' : ''
        }`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not refund share.');
    } finally {
      setBusy(false);
    }
  };

  /** Refunds an already-paid Party Credits Pool share back into the Party Credits Pool */
  const handleRefundPoolOnBill = async (sp: PartySplitPurchase, poolEntry: SplitContribution) => {
    if (!user || !poolEntry.applied || poolEntry.amountCr <= 0) return;
    let list: SplitContribution[] = [];
    try {
      list = JSON.parse(sp.contributionsJson || '[]') as SplitContribution[];
    } catch {
      return;
    }
    const nextList = list.filter((c) => c.charId !== '__party_pool__');
    setBusy(true);
    try {
      await updatePartyCredits(partyMeta.id, partyMeta.partyCreditsCr + poolEntry.amountCr);
      await updatePartySplitPurchase(partyMeta.id, sp.id, {
        contributions: nextList,
        status: nextBillStatus(sp.status, sp.totalCostCr, nextList),
      });
      onLogActivity?.(
        `${displayName} refunded ${poolEntry.amountCr.toLocaleString()} Cr back to Party Credits Pool from "${sp.itemName}"`
      );
      onNotify(
        `Refunded ${poolEntry.amountCr.toLocaleString()} Cr back to the Party Credits Pool on "${sp.itemName}".`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not refund Party Pool share.');
    } finally {
      setBusy(false);
    }
  };

  /** Clears another player's paid share so someone else can take over paying for an already-purchased bill */
  const handleReassignMemberOnBill = async (sp: PartySplitPurchase, entries: SplitContribution[]) => {
    if (!user || entries.length === 0) return;
    const first = entries[0];
    let list: SplitContribution[] = [];
    try {
      list = JSON.parse(sp.contributionsJson || '[]') as SplitContribution[];
    } catch {
      return;
    }
    const nextList = list.filter((c) => c.charId !== first.charId);
    const totalAmt = entries.reduce((s, e) => s + (Number(e.amountCr) || 0), 0);
    setBusy(true);
    try {
      await updatePartySplitPurchase(partyMeta.id, sp.id, {
        contributions: nextList,
        status: nextBillStatus(sp.status, sp.totalCostCr, nextList),
      });
      onLogActivity?.(
        `${displayName} cleared ${first.charName}'s ${totalAmt.toLocaleString()} Cr share on "${sp.itemName}" for reassignment`
      );
      onNotify(
        `Cleared ${first.charName}'s ${totalAmt.toLocaleString()} Cr share so another player can pay it. Ask ${first.charName} to remove or reverse their earlier journal/loan entry on their sheet.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not reassign share.');
    } finally {
      setBusy(false);
    }
  };

  /** Updates the total Cr cost of a split bill (open, purchased, or settled) */
  const handleSaveBillTotalCost = async (sp: PartySplitPurchase) => {
    if (!user) return;
    const raw = billCostDrafts[sp.id];
    const nextTotal = Math.max(0, Math.round(Number(raw ?? sp.totalCostCr) || 0));
    let list: SplitContribution[] = [];
    try {
      list = JSON.parse(sp.contributionsJson || '[]') as SplitContribution[];
    } catch {
      list = [];
    }
    setBusy(true);
    try {
      await updatePartySplitPurchase(partyMeta.id, sp.id, {
        totalCostCr: nextTotal,
        status: nextBillStatus(sp.status, nextTotal, list),
      });
      setBillCostDrafts((prev) => {
        const next = { ...prev };
        delete next[sp.id];
        return next;
      });
      onNotify(`Updated "${sp.itemName}" total cost to ${nextTotal.toLocaleString()} Cr.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update total cost.');
    } finally {
      setBusy(false);
    }
  };

  /** Splits remaining unpaid cost evenly among members on ANY split bill */
  const handleSplitOpenBillEvenly = async (sp: PartySplitPurchase) => {
    if (!user || memberBalances.length === 0) return;
    let existingList: SplitContribution[] = [];
    try {
      existingList = JSON.parse(sp.contributionsJson || '[]') as SplitContribution[];
    } catch {
      existingList = [];
    }
    // Preserve already-paid shares and party pool shares
    const lockedEntries = existingList.filter((c) => c.applied || c.source === 'party_credits');
    const lockedSum = lockedEntries.reduce((s, c) => s + (Number(c.amountCr) || 0), 0);
    const lockedCharIds = new Set(lockedEntries.map((c) => c.charId));
    const eligibleMembers = memberBalances.filter((m) => !lockedCharIds.has(m.snap.id));
    const remCost = Math.max(0, sp.totalCostCr - lockedSum);
    if (eligibleMembers.length === 0) {
      onNotify('All party members already have locked paid shares on this bill.');
      return;
    }
    const each = Math.floor(remCost / eligibleMembers.length);
    let rem = remCost - each * eligibleMembers.length;
    const generated: SplitContribution[] = eligibleMembers
      .map((m) => {
        const share = each + (rem > 0 ? 1 : 0);
        if (rem > 0) rem -= 1;
        const prev = existingList.find((c) => c.charId === m.snap.id);
        return {
          uid: m.snap.ownerId,
          charId: m.snap.id,
          charName: m.snap.name,
          source: prev?.source || 'bank',
          amountCr: share,
          applied: false,
        };
      })
      .filter((c) => c.amountCr > 0);

    const nextList = [...lockedEntries, ...generated];
    setBusy(true);
    try {
      await updatePartySplitPurchase(partyMeta.id, sp.id, {
        contributions: nextList,
        status: nextBillStatus(sp.status, sp.totalCostCr, nextList),
      });
      setOpenPledgeDrafts((prev) => {
        const next = { ...prev };
        delete next[sp.id];
        return next;
      });
      onNotify(`Split remaining ${remCost.toLocaleString()} Cr evenly across ${eligibleMembers.length} member(s).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not split bill evenly.');
    } finally {
      setBusy(false);
    }
  };

  const handleApplyMyShare = async (sp: PartySplitPurchase, specificCharId?: string) => {
    if (!user) return;
    let list: SplitContribution[] = [];
    try {
      list = JSON.parse(sp.contributionsJson || '[]') as SplitContribution[];
    } catch {
      return;
    }
    const mine = list.filter(
      (c) =>
        c.uid === user.uid &&
        !c.applied &&
        c.source !== 'party_credits' &&
        (!specificCharId || c.charId === specificCharId)
    );
    if (mine.length === 0) return;

    const matchingActive = mine.filter(
      (c) => !activeCharRecordId || c.charId === activeCharRecordId
    );
    const toApply = specificCharId
      ? mine
      : matchingActive.length > 0
        ? matchingActive
        : [mine[0]];
    for (const c of toApply) {
      applyContributionToSheet(sp.itemName, c);
    }

    const updated = list.map((c) =>
      toApply.some((a) => a.charId === c.charId && a.source === c.source && a.amountCr === c.amountCr)
        ? { ...c, applied: true }
        : c
    );
    try {
      await updatePartySplitPurchase(partyMeta.id, sp.id, {
        contributions: updated,
        status: nextBillStatus(sp.status, sp.totalCostCr, updated),
      });
      onNotify(
        `Paid your split share onto ${activeCharacter.name || 'active sheet'}'s Wealth Journal! Remember to save your character.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update split ledger.');
    }
  };

  const handleExecuteOpenProposal = async (sp: PartySplitPurchase) => {
    if (!user) return;
    let list: SplitContribution[] = [];
    try {
      list = JSON.parse(sp.contributionsJson || '[]') as SplitContribution[];
    } catch {
      return;
    }
    const sum = list.reduce((s, c) => s + (Number(c.amountCr) || 0), 0);
    if (sum !== sp.totalCostCr) {
      onNotify(
        `Dedicated total (${sum.toLocaleString()} Cr) must match item cost (${sp.totalCostCr.toLocaleString()} Cr).`
      );
      return;
    }
    setBusy(true);
    try {
      const poolShare = list.find((c) => c.source === 'party_credits' && !c.applied);
      if (poolShare && poolShare.amountCr > 0) {
        if (partyMeta.partyCreditsCr < poolShare.amountCr) {
          onNotify(
            `Party Credits Pool only has ${partyMeta.partyCreditsCr.toLocaleString()} Cr available.`
          );
          setBusy(false);
          return;
        }
        await updatePartyCredits(partyMeta.id, partyMeta.partyCreditsCr - poolShare.amountCr);
        list = list.map((c) => (c.source === 'party_credits' ? { ...c, applied: true } : c));
      }

      // Automatically deduct active user's own unpaid share if their active character matches
      let appliedMine = false;
      list = list.map((c) => {
        if (
          c.uid === user.uid &&
          !c.applied &&
          c.source !== 'party_credits' &&
          activeCharRecordId &&
          c.charId === activeCharRecordId
        ) {
          applyContributionToSheet(sp.itemName, c);
          appliedMine = true;
          return { ...c, applied: true };
        }
        return c;
      });

      const destinationLabel = await deliverSplitPurchaseItem({
        itemName: sp.itemName,
        totalCostCr: sp.totalCostCr,
        unitMassKg: sp.unitMassKg,
        category: sp.category,
        notes: sp.notes,
        itemJson: sp.itemJson,
        deliveryTarget: sp.deliveryTarget,
        recipientCharId: sp.recipientCharId,
        recipientCharName: sp.recipientCharName,
        splitPurchaseId: sp.id,
      });

      const allDone = list.length > 0 && list.every((c) => c.applied);
      await updatePartySplitPurchase(partyMeta.id, sp.id, {
        contributions: list,
        status: allDone ? 'settled' : 'purchased',
      });
      onLogActivity?.(
        `${displayName} completed split purchase "${sp.itemName}" (${sp.totalCostCr.toLocaleString()} Cr → ${destinationLabel})`
      );
      onNotify(
        `Purchased "${sp.itemName}" and delivered to ${destinationLabel}!${
          appliedMine ? ' Your share was deducted on your sheet.' : ''
        }`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to execute split purchase.');
    } finally {
      setBusy(false);
    }
  };

  const targetBadgeLabel = (sp: PartySplitPurchase) =>
    sp.deliveryTarget === 'vehicle'
      ? '→ Group Vehicles'
      : sp.deliveryTarget === 'member' && sp.recipientCharName
        ? `→ ${sp.recipientCharName}`
        : '→ Party Stash';

  return (
    <div className="space-y-3">
      {/* Split Purchase Composer */}
      <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
            <Split className="w-3.5 h-3.5" />
            <span>Split-Bill Group Purchase (Group Vehicles &amp; Any Party Item)</span>
          </div>
          <div className="flex flex-wrap gap-1">
            {(
              [
                ['custom', 'Custom Item'],
                ['vehicle', `Vehicles (${vehicleBuilds.length + coreVehicles.length})`],
                ['build', `Forge Build (${allBuilds.length})`],
                ['core', 'Core Book'],
              ] as const
            ).map(([m, lbl]) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setSourceMode(m);
                  if (m === 'vehicle') setDeliveryTarget('vehicle');
                }}
                className={`px-2 py-0.5 text-[10px] border cursor-pointer ${
                  sourceMode === m
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                    : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {prefilledPayload && (
          <div className="border border-[var(--accent)]/50 bg-[var(--accent-soft)] px-2.5 py-1.5 text-[11px] flex items-center justify-between gap-2">
            <span className="text-[var(--ink-main)]">
              Pre-loaded <strong>{itemName}</strong> ({deliveryTarget === 'vehicle' ? 'Group Vehicle' : 'Party Item'}). Dedicate shares below or open the bill so teammates can pledge their own amounts!
            </span>
            <button
              type="button"
              onClick={() => setPrefilledPayload(null)}
              className="text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
              title="Clear pre-loaded payload"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {sourceMode === 'vehicle' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              value={selectedBuildId}
              onChange={(e) => {
                setSelectedCoreId('');
                pickForgeBuild(e.target.value);
              }}
              className="w-full px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
            >
              <option value="">Pick from Vehicle Forge (VDS) ({vehicleBuilds.length})…</option>
              {vehicleBuilds.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} (TL {b.tl} · {(b.summary.costCr || 0).toLocaleString()} Cr)
                </option>
              ))}
            </select>
            <select
              value={selectedCoreId}
              onChange={(e) => {
                setSelectedBuildId('');
                pickCoreItem(e.target.value);
              }}
              className="w-full px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
            >
              <option value="">Or pick from Core &amp; Expansion Vehicles ({coreVehicles.length})…</option>
              {coreVehicles.map((ci) => (
                <option key={ci.id} value={ci.id}>
                  {ci.name} ({ci.costCr.toLocaleString()} Cr · {ci.source || 'Core'})
                </option>
              ))}
            </select>
          </div>
        )}

        {sourceMode === 'build' && (
          <select
            value={selectedBuildId}
            onChange={(e) => pickForgeBuild(e.target.value)}
            className="w-full px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
          >
            <option value="">Select a saved Forge build (vehicle, ship, weapon, armor)…</option>
            {allBuilds.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.category} · {(b.summary.costCr || 0).toLocaleString()} Cr)
              </option>
            ))}
          </select>
        )}

        {sourceMode === 'core' && (
          <div className="space-y-1.5">
            <input
              type="text"
              value={coreQuery}
              onChange={(e) => setCoreQuery(e.target.value)}
              placeholder="Search Core Book item…"
              className="w-full px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
            />
            <div className="max-h-28 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1">
              {filteredCore.map((ci) => (
                <button
                  key={ci.id}
                  type="button"
                  onClick={() => pickCoreItem(ci.id)}
                  className={`text-left px-2 py-1 text-[11px] border flex justify-between gap-2 cursor-pointer ${
                    selectedCoreId === ci.id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-line)] bg-[var(--bg-surface)]'
                  }`}
                >
                  <span className="truncate">{ci.name}</span>
                  <span className="font-mono-num text-[var(--ink-muted)] shrink-0">
                    {ci.costCr.toLocaleString()} Cr
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-12 gap-2">
          <input
            type="text"
            value={itemName}
            onChange={(e) => setItemName(e.target.value)}
            placeholder="Item / Ship / Vehicle Name"
            className="col-span-2 sm:col-span-5 px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
          />
          <input
            type="text"
            inputMode="decimal"
            value={totalCostCr}
            onChange={(e) => setTotalCostCr(e.target.value)}
            placeholder="Total Cost (Cr)"
            className="sm:col-span-3 px-2 py-1.5 text-xs font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)]"
          />
          <input
            type="text"
            inputMode="decimal"
            value={unitMassKg}
            onChange={(e) => setUnitMassKg(e.target.value)}
            placeholder="Mass (kg)"
            className="sm:col-span-2 px-2 py-1.5 text-xs font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)]"
          />
          <select
            value={deliveryTarget}
            onChange={(e) => setDeliveryTarget(e.target.value as SplitDeliveryTarget)}
            className="col-span-2 sm:col-span-2 px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
          >
            <option value="stash">→ Party Stash</option>
            <option value="vehicle">→ Group Vehicles</option>
            <option value="member">→ Member</option>
          </select>
        </div>

        {deliveryTarget === 'member' && members.length > 0 && (
          <select
            value={recipientCharId || members[0]?.snap.id || ''}
            onChange={(e) => setRecipientCharId(e.target.value)}
            className="w-full px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
          >
            {members.map((m) => (
              <option key={m.snap.id} value={m.snap.id}>
                Deliver to: {m.snap.name} ({m.snap.ownerName})
              </option>
            ))}
          </select>
        )}

        {/* Per-Player Split Rows */}
        <div className="space-y-1.5 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
              Initial Member Pledges (Optional — or Open Bill so each player dedicates their own amount)
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleSplitEvenly}
                className="px-2 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
              >
                Split Evenly
              </button>
              <button
                type="button"
                onClick={() => setContribAmounts({})}
                className="px-2 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>

          {/* Party Pool Row */}
          <div className="grid grid-cols-2 sm:grid-cols-12 gap-1.5 items-center border border-[var(--border-line)] bg-[var(--bg-surface)] px-2 py-1.5">
            <div className="col-span-2 sm:col-span-5 min-w-0">
              <div className="font-semibold truncate flex items-center gap-1">
                <Coins className="w-3 h-3 text-[var(--accent)] shrink-0" />
                <span className="truncate">Party Credits Pool</span>
              </div>
              <div className="text-[10px] font-mono-num text-[var(--ink-muted)]">
                Avail: {partyMeta.partyCreditsCr.toLocaleString()} Cr
              </div>
            </div>
            <div className="col-span-1 sm:col-span-3 text-[10px] font-mono-num text-[var(--ink-muted)]">
              Shared Pool
            </div>
            <div className="col-span-1 sm:col-span-4 flex items-center gap-1">
              <input
                type="text"
                inputMode="decimal"
                value={contribAmounts['__party_pool__'] || ''}
                onChange={(e) =>
                  setContribAmounts((prev) => ({ ...prev, __party_pool__: e.target.value }))
                }
                placeholder="0 Cr"
                className="w-full px-2 py-1 text-xs font-mono-num text-right border border-[var(--border-line)] bg-[var(--bg-canvas)]"
              />
              {remainingCr > 0 && partyMeta.partyCreditsCr > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const current = Math.max(0, Math.round(Number(contribAmounts['__party_pool__']) || 0));
                    const addable = Math.min(remainingCr, Math.max(0, partyMeta.partyCreditsCr - current));
                    setContribAmounts((prev) => ({
                      ...prev,
                      __party_pool__: String(current + addable),
                    }));
                  }}
                  title="Dedicate remaining cost from Party Pool"
                  className="px-1.5 py-1 text-[9.5px] border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] cursor-pointer shrink-0"
                >
                  +Rem
                </button>
              )}
            </div>
          </div>

          {/* Member Rows */}
          {memberBalances.map((m) => {
            const src = contribSources[m.snap.id] || 'bank';
            const isMulti = src === 'multi';
            const md = contribMulti[m.snap.id] || { goods: '', bank: '', loan: '' };
            const mGoods = Math.max(0, Math.round(Number(md.goods) || 0));
            const mBank = Math.max(0, Math.round(Number(md.bank) || 0));
            const mLoan = Math.max(0, Math.round(Number(md.loan) || 0));
            const avail =
              src === 'goods'
                ? m.goods
                : src === 'income'
                  ? m.income
                  : src === 'loan'
                    ? Number.POSITIVE_INFINITY
                    : m.bank;
            const amt = isMulti ? mGoods + mBank + mLoan : Number(contribAmounts[m.snap.id]) || 0;
            const overBudget = isMulti
              ? mGoods > m.goods || mBank > m.bank
              : src !== 'loan' && amt > avail;
            return (
              <div
                key={m.snap.id}
                className="border border-[var(--border-line)] bg-[var(--bg-surface)] px-2 py-1.5 space-y-1.5"
              >
                <div className="grid grid-cols-2 sm:grid-cols-12 gap-1.5 items-center">
                  <div className="col-span-2 sm:col-span-4 min-w-0">
                    <div className="font-semibold truncate">{m.snap.name}</div>
                    <div
                      className={`text-[10px] font-mono-num ${
                        overBudget ? 'text-[var(--danger)] font-bold' : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      {isMulti
                        ? `Goods ${m.goods.toLocaleString()} · Bank ${m.bank.toLocaleString()}`
                        : src === 'loan'
                          ? `Loan (2.5%/mo = ${calcLoanMonthlyPayment(amt).toLocaleString()} Cr/mo)`
                          : `Avail: ${avail.toLocaleString()} Cr`}
                    </div>
                  </div>
                  <div className="col-span-1 sm:col-span-4 min-w-0">
                    <select
                      value={src}
                      onChange={(e) => {
                        const nextSrc = e.target.value as SplitFundingSource | 'multi';
                        setContribSources((prev) => ({
                          ...prev,
                          [m.snap.id]: nextSrc,
                        }));
                        if (nextSrc === 'multi' && !contribMulti[m.snap.id]) {
                          const cur = Number(contribAmounts[m.snap.id]) || 0;
                          setContribMulti((prev) => ({
                            ...prev,
                            [m.snap.id]: { goods: '', bank: cur > 0 ? String(cur) : '', loan: '' },
                          }));
                        }
                      }}
                      className="w-full px-1.5 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                    >
                      <option value="bank">Bank ({m.bank.toLocaleString()})</option>
                      <option value="goods">Material Goods ({m.goods.toLocaleString()})</option>
                      <option value="loan">Loan (2.5%/mo)</option>
                      <option value="income">Monthly Income ({m.income.toLocaleString()})</option>
                      <option value="multi">Multi-Pool (Goods + Bank + Loan)</option>
                    </select>
                  </div>
                  <div className="col-span-1 sm:col-span-4 flex items-center gap-1">
                    {!isMulti ? (
                      <>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={contribAmounts[m.snap.id] || ''}
                          onChange={(e) =>
                            setContribAmounts((prev) => ({ ...prev, [m.snap.id]: e.target.value }))
                          }
                          placeholder="0 Cr"
                          className="w-full px-2 py-1 text-xs font-mono-num text-right border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                        />
                        {remainingCr > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const cur = Math.max(0, Math.round(Number(contribAmounts[m.snap.id]) || 0));
                              setContribAmounts((prev) => ({
                                ...prev,
                                [m.snap.id]: String(cur + remainingCr),
                              }));
                            }}
                            title="Fill remaining balance"
                            className="px-1.5 py-1 text-[9.5px] border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] cursor-pointer shrink-0"
                          >
                            +Rem
                          </button>
                        )}
                      </>
                    ) : (
                      <div className="w-full flex items-center justify-end gap-1.5 text-[11px] font-mono-num">
                        <span className="font-semibold">{amt.toLocaleString()} Cr</span>
                        {remainingCr > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setContribMulti((prev) => ({
                                ...prev,
                                [m.snap.id]: { ...md, loan: String(mLoan + remainingCr) },
                              }))
                            }
                            title="Put remaining balance on Loan"
                            className="px-1.5 py-1 text-[9.5px] border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] cursor-pointer shrink-0"
                          >
                            +Rem→Loan
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                {isMulti && (
                  <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-dashed border-[var(--border-line)] text-[10.5px] font-mono-num">
                    <label className="flex items-center gap-1">
                      <span className="text-[var(--ink-muted)] shrink-0">Goods</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={md.goods}
                        onChange={(e) =>
                          setContribMulti((prev) => ({
                            ...prev,
                            [m.snap.id]: { ...md, goods: e.target.value },
                          }))
                        }
                        placeholder="0"
                        className="w-full px-1.5 py-0.5 text-right border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                      />
                    </label>
                    <label className="flex items-center gap-1">
                      <span className="text-[var(--ink-muted)] shrink-0">Bank</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={md.bank}
                        onChange={(e) =>
                          setContribMulti((prev) => ({
                            ...prev,
                            [m.snap.id]: { ...md, bank: e.target.value },
                          }))
                        }
                        placeholder="0"
                        className="w-full px-1.5 py-0.5 text-right border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                      />
                    </label>
                    <label className="flex items-center gap-1">
                      <span className="text-[var(--ink-muted)] shrink-0">Loan</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={md.loan}
                        onChange={(e) =>
                          setContribMulti((prev) => ({
                            ...prev,
                            [m.snap.id]: { ...md, loan: e.target.value },
                          }))
                        }
                        placeholder="0"
                        className="w-full px-1.5 py-0.5 text-right border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                      />
                    </label>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Summary & Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[var(--border-line)]">
          <div className="font-mono-num text-[11px]">
            Dedicated: <strong>{totalAllocated.toLocaleString()} Cr</strong> /{' '}
            {numericTotalCost.toLocaleString()} Cr ·{' '}
            <span
              className={
                remainingCr === 0
                  ? 'text-[var(--ok)] font-bold'
                  : 'text-[var(--warn)] font-bold'
              }
            >
              {remainingCr === 0
                ? 'Fully Covered!'
                : remainingCr > 0
                  ? `${remainingCr.toLocaleString()} Cr Remaining`
                  : `${Math.abs(remainingCr).toLocaleString()} Cr Over`}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={busy || !user || !itemName.trim()}
              onClick={() => void handleSubmitSplit(false)}
              className="px-2.5 py-1.5 text-[11px] font-semibold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-90 cursor-pointer disabled:opacity-40"
            >
              Open Split Bill (Let Members Pledge)
            </button>
            <button
              type="button"
              disabled={busy || !user || !itemName.trim() || remainingCr !== 0}
              onClick={() => void handleSubmitSplit(true)}
              className="px-3 py-1.5 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer disabled:opacity-40"
            >
              Buy Now →{' '}
              {deliveryTarget === 'vehicle'
                ? 'Group Vehicles'
                : deliveryTarget === 'member'
                  ? 'Member'
                  : 'Stash'}
            </button>
          </div>
        </div>
      </div>

      {/* Active & Past Split Purchases Ledger */}
      {splitPurchases.length > 0 && (
        <div className="space-y-2.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
            Party Split Bills &amp; Payment Ledger ({splitPurchases.length})
          </div>
          {splitPurchases.map((sp) => {
            let contribs: SplitContribution[] = [];
            try {
              contribs = JSON.parse(sp.contributionsJson || '[]') as SplitContribution[];
            } catch {
              contribs = [];
            }
            const dedicatedSum = contribs.reduce((s, c) => s + (Number(c.amountCr) || 0), 0);
            const paidSum = contribs
              .filter((c) => c.applied)
              .reduce((s, c) => s + (Number(c.amountCr) || 0), 0);
            const billRemaining = sp.totalCostCr - dedicatedSum;
            const pctCovered =
              sp.totalCostCr > 0
                ? Math.min(100, Math.round((dedicatedSum / sp.totalCostCr) * 100))
                : 100;

            const hasMyPending = Boolean(
              user &&
                sp.status === 'purchased' &&
                contribs.some((c) => c.uid === user.uid && !c.applied && c.source !== 'party_credits')
            );
            const canDelete = Boolean(
              user && (user.uid === sp.createdByUid || user.uid === partyMeta.ownerId)
            );
            const isOwnerOrCreator = canDelete;
            const isEditingFunding = Boolean(editingBillIds[sp.id]);
            const showFundingEditor = Boolean(user && (sp.status === 'open' || isEditingFunding));
            const costDraftVal = billCostDrafts[sp.id] ?? String(sp.totalCostCr);
            const costDirty =
              billCostDrafts[sp.id] !== undefined &&
              Math.max(0, Math.round(Number(costDraftVal) || 0)) !== sp.totalCostCr;
            const poolContrib = contribs.find((c) => c.charId === '__party_pool__');
            const poolDraftVal =
              openPledgeDrafts[sp.id]?.['__party_pool__'] ??
              (poolContrib ? String(poolContrib.amountCr) : '');

            return (
              <div
                key={sp.id}
                className="border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3 space-y-2"
              >
                {/* Bill Header */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {sp.deliveryTarget === 'vehicle' ? (
                      <Car className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                    ) : (
                      <Package className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                    )}
                    <span className="font-bold text-xs text-[var(--ink-main)]">{sp.itemName}</span>
                    <span className="font-mono-num text-xs text-[var(--accent)] font-bold">
                      {sp.totalCostCr.toLocaleString()} Cr
                    </span>
                    <span className="text-[10px] font-mono-num px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)]">
                      {targetBadgeLabel(sp)}
                    </span>
                    <span
                      className={`text-[10px] font-mono-num uppercase px-1.5 py-0.5 border ${
                        sp.status === 'settled'
                          ? 'border-[var(--ok)] text-[var(--ok)]'
                          : sp.status === 'purchased'
                            ? 'border-[var(--accent)] text-[var(--accent)]'
                            : 'border-[var(--warn)] text-[var(--warn)]'
                      }`}
                    >
                      {sp.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {sp.status === 'open' && user && (
                      <>
                        {memberBalances.length > 0 && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleSplitOpenBillEvenly(sp)}
                            className="px-2 py-1 text-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer disabled:opacity-40"
                          >
                            Split Remaining Evenly
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy || billRemaining !== 0}
                          onClick={() => void handleExecuteOpenProposal(sp)}
                          title={
                            billRemaining !== 0
                              ? 'Dedicated member amounts must equal total cost before completing'
                              : 'Complete purchase and deliver item'
                          }
                          className="px-2.5 py-1 text-[10.5px] font-semibold bg-[var(--ok)] text-white cursor-pointer disabled:opacity-40"
                        >
                          Complete Purchase {targetBadgeLabel(sp)}
                        </button>
                      </>
                    )}
                    {sp.status !== 'open' && user && (
                      <button
                        type="button"
                        onClick={() =>
                          setEditingBillIds((prev) => ({ ...prev, [sp.id]: !prev[sp.id] }))
                        }
                        className={`inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-semibold border cursor-pointer ${
                          isEditingFunding
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                            : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                        }`}
                        title="Switch who paid, refund shares, change funding pools, or adjust total cost without re-delivering the item"
                      >
                        {isEditingFunding ? (
                          <>
                            <X className="w-3 h-3" /> Done Editing
                          </>
                        ) : (
                          <>
                            <Edit3 className="w-3 h-3" /> Edit Funding
                          </>
                        )}
                      </button>
                    )}
                    {hasMyPending && (
                      <button
                        type="button"
                        onClick={() => void handleApplyMyShare(sp)}
                        className="px-2.5 py-1 text-[10.5px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                      >
                        Pay My Share on Sheet
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => void deletePartySplitPurchase(partyMeta.id, sp.id)}
                        title="Delete split bill"
                        className="p-1 border border-[var(--border-line)] text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Progress Bar & Funding Status */}
                <div className="space-y-1">
                  <div className="w-full h-1.5 bg-[var(--bg-well)] border border-[var(--border-line)] overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        billRemaining === 0
                          ? 'bg-[var(--ok)]'
                          : billRemaining < 0
                            ? 'bg-[var(--danger)]'
                            : 'bg-[var(--accent)]'
                      }`}
                      style={{ width: `${pctCovered}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-mono-num text-[var(--ink-muted)]">
                    <span>
                      Dedicated: <strong className="text-[var(--ink-main)]">{dedicatedSum.toLocaleString()} Cr</strong> /{' '}
                      {sp.totalCostCr.toLocaleString()} Cr ({pctCovered}%) · Already Paid:{' '}
                      <strong className="text-[var(--ok)]">{paidSum.toLocaleString()} Cr</strong>
                    </span>
                    <span
                      className={
                        billRemaining === 0
                          ? 'text-[var(--ok)] font-bold'
                          : billRemaining < 0
                            ? 'text-[var(--danger)] font-bold'
                            : 'text-[var(--warn)] font-bold'
                      }
                    >
                      {billRemaining === 0
                        ? 'Fully Funded!'
                        : billRemaining > 0
                          ? `${billRemaining.toLocaleString()} Cr Still Needed`
                          : `${Math.abs(billRemaining).toLocaleString()} Cr Over-Allocated`}
                    </span>
                  </div>
                </div>

                {/* INTERACTIVE PER-MEMBER FUNDING EDITOR (OPEN BILLS OR POST-PAYMENT EDIT MODE) */}
                {showFundingEditor && user && (
                  <div className="space-y-1.5 pt-1.5 border-t border-[var(--border-line)]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                        {sp.status === 'open'
                          ? 'Each Member Dedicates & Pays Their Own Amount'
                          : 'Edit Funding — Switch Payers, Refund Shares, or Change Pools (Already Delivered)'}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <label className="inline-flex items-center gap-1 text-[10px] font-mono-num text-[var(--ink-muted)]">
                          <span>Total Cr:</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={costDraftVal}
                            onChange={(e) =>
                              setBillCostDrafts((prev) => ({ ...prev, [sp.id]: e.target.value }))
                            }
                            className="w-24 px-1.5 py-0.5 text-[11px] font-mono-num text-right border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                          />
                        </label>
                        {costDirty && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleSaveBillTotalCost(sp)}
                            className="px-2 py-0.5 text-[10px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer disabled:opacity-40"
                          >
                            Save Cost
                          </button>
                        )}
                        {sp.status !== 'open' && memberBalances.length > 0 && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleSplitOpenBillEvenly(sp)}
                            className="px-2 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer disabled:opacity-40"
                          >
                            Split Remaining Evenly
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Party Credits Pool Pledge / Payment Row */}
                    <div
                      className={`grid grid-cols-2 sm:grid-cols-12 gap-1.5 items-center border px-2 py-1.5 text-[11px] ${
                        poolContrib?.applied
                          ? 'border-[var(--ok)]/50 bg-[var(--ok)]/5'
                          : 'border-[var(--border-line)] bg-[var(--bg-surface)]'
                      }`}
                    >
                      <div className="col-span-2 sm:col-span-4 min-w-0">
                        <div className="font-semibold flex items-center gap-1">
                          <Coins className="w-3 h-3 text-[var(--accent)] shrink-0" />
                          <span className="truncate">Party Credits Pool</span>
                        </div>
                        <div className="text-[10px] font-mono-num text-[var(--ink-muted)]">
                          Avail: {partyMeta.partyCreditsCr.toLocaleString()} Cr
                        </div>
                      </div>
                      <div className="col-span-1 sm:col-span-3 flex items-center gap-1">
                        {poolContrib?.applied ? (
                          <span className="font-mono-num font-bold text-xs text-[var(--ok)]">
                            {poolContrib.amountCr.toLocaleString()} Cr
                          </span>
                        ) : (
                          <input
                            type="text"
                            inputMode="numeric"
                            value={poolDraftVal}
                            onChange={(e) =>
                              setOpenPledgeDrafts((prev) => ({
                                ...prev,
                                [sp.id]: { ...(prev[sp.id] || {}), __party_pool__: e.target.value },
                              }))
                            }
                            placeholder="0 Cr"
                            className="w-full px-2 py-1 text-xs font-mono-num text-right border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                          />
                        )}
                      </div>
                      <div className="col-span-1 sm:col-span-5 flex flex-wrap justify-end items-center gap-1">
                        {poolContrib?.applied ? (
                          <>
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold text-[var(--ok)]">
                              <Check className="w-3 h-3" /> Paid from Pool
                            </span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleRefundPoolOnBill(sp, poolContrib)}
                              title="Refund this amount back to the Party Credits Pool"
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--warn)] text-[var(--ink-muted)] cursor-pointer disabled:opacity-40"
                            >
                              <Undo2 className="w-2.5 h-2.5" /> Refund to Pool
                            </button>
                          </>
                        ) : (
                          <>
                            {billRemaining > 0 && partyMeta.partyCreditsCr > 0 && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                  const cur = poolContrib?.amountCr || 0;
                                  const addable = Math.min(
                                    billRemaining,
                                    Math.max(0, partyMeta.partyCreditsCr - cur)
                                  );
                                  setOpenPledgeDrafts((prev) => ({
                                    ...prev,
                                    [sp.id]: {
                                      ...(prev[sp.id] || {}),
                                      __party_pool__: String(cur + addable),
                                    },
                                  }));
                                }}
                                className="px-1.5 py-1 text-[10px] border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] cursor-pointer"
                              >
                                +Rem
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void handleSaveMemberPledgeOnOpenBill(
                                  sp,
                                  '__party_pool__',
                                  Number(poolDraftVal) || 0,
                                  'party_credits',
                                  false
                                )
                              }
                              className="px-2 py-1 text-[10px] font-semibold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] cursor-pointer"
                            >
                              Set Pool
                            </button>
                            {sp.status !== 'open' && (Number(poolDraftVal) || 0) > 0 && (
                              <button
                                type="button"
                                disabled={
                                  busy || partyMeta.partyCreditsCr < Math.round(Number(poolDraftVal) || 0)
                                }
                                onClick={() =>
                                  void handleSaveMemberPledgeOnOpenBill(
                                    sp,
                                    '__party_pool__',
                                    Number(poolDraftVal) || 0,
                                    'party_credits',
                                    true
                                  )
                                }
                                className="px-2 py-1 text-[10px] font-semibold bg-[var(--ok)] text-white cursor-pointer disabled:opacity-40"
                              >
                                Pay from Pool
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    {/* Each Party Member Row */}
                    {memberBalances.map((m) => {
                      const existingEntries = contribs.filter((c) => c.charId === m.snap.id);
                      const existingTotal = existingEntries.reduce((s, c) => s + c.amountCr, 0);
                      const isMine = m.snap.ownerId === user.uid;
                      const canEditRow = Boolean(user) && (isMine || isOwnerOrCreator || sp.status !== 'open');
                      const isLockedPaid =
                        existingEntries.length > 0 && existingEntries.every((c) => c.applied);
                      const src: SplitFundingSource | 'multi' =
                        openSourceDrafts[sp.id]?.[m.snap.id] ||
                        (existingEntries.length > 1
                          ? 'multi'
                          : existingEntries[0]?.source || 'bank');
                      const isMulti = src === 'multi';
                      const savedMulti = {
                        goods: (() => {
                          const v = existingEntries
                            .filter((c) => c.source === 'goods')
                            .reduce((s, c) => s + c.amountCr, 0);
                          return v > 0 ? String(v) : '';
                        })(),
                        bank: (() => {
                          const v = existingEntries
                            .filter((c) => c.source === 'bank')
                            .reduce((s, c) => s + c.amountCr, 0);
                          return v > 0 ? String(v) : '';
                        })(),
                        loan: (() => {
                          const v = existingEntries
                            .filter((c) => c.source === 'loan')
                            .reduce((s, c) => s + c.amountCr, 0);
                          return v > 0 ? String(v) : '';
                        })(),
                      };
                      const md = openMultiDrafts[sp.id]?.[m.snap.id] || savedMulti;
                      const mGoods = Math.max(0, Math.round(Number(md.goods) || 0));
                      const mBank = Math.max(0, Math.round(Number(md.bank) || 0));
                      const mLoan = Math.max(0, Math.round(Number(md.loan) || 0));
                      const mMultiTotal = mGoods + mBank + mLoan;

                      const avail =
                        src === 'goods'
                          ? m.goods
                          : src === 'income'
                            ? m.income
                            : src === 'loan'
                              ? Number.POSITIVE_INFINITY
                              : m.bank;
                      const draftVal =
                        openPledgeDrafts[sp.id]?.[m.snap.id] !== undefined
                          ? openPledgeDrafts[sp.id][m.snap.id]
                          : existingTotal > 0
                            ? String(existingTotal)
                            : '';
                      const numericDraft = isMulti
                        ? mMultiTotal
                        : Math.max(0, Math.round(Number(draftVal) || 0));
                      const overBudget = isMulti
                        ? mGoods > m.goods || mBank > m.bank
                        : src !== 'loan' && numericDraft > avail;

                      return (
                        <div
                          key={m.snap.id}
                          className={`border px-2 py-1.5 text-[11px] space-y-1.5 ${
                            isLockedPaid
                              ? 'border-[var(--ok)]/50 bg-[var(--ok)]/5'
                              : isMine
                                ? 'border-[var(--accent)]/50 bg-[var(--bg-surface)]'
                                : 'border-[var(--border-line)] bg-[var(--bg-surface)]'
                          }`}
                        >
                          <div className="grid grid-cols-2 sm:grid-cols-12 gap-1.5 items-center">
                            <div className="col-span-2 sm:col-span-3 min-w-0">
                              <div className="font-semibold truncate flex items-center gap-1">
                                <span className="truncate">{m.snap.name}</span>
                                {isMine && (
                                  <span className="text-[9px] px-1 border border-[var(--accent)]/50 bg-[var(--accent-soft)] text-[var(--accent)] shrink-0">
                                    YOU
                                  </span>
                                )}
                              </div>
                              <div
                                className={`text-[10px] font-mono-num ${
                                  overBudget ? 'text-[var(--danger)] font-bold' : 'text-[var(--ink-muted)]'
                                }`}
                              >
                                {isMulti
                                  ? `Goods ${m.goods.toLocaleString()} · Bank ${m.bank.toLocaleString()}`
                                  : src === 'loan'
                                    ? `Loan (${calcLoanMonthlyPayment(numericDraft).toLocaleString()} Cr/mo)`
                                    : `Avail: ${avail.toLocaleString()} Cr`}
                              </div>
                            </div>

                            <div className="col-span-1 sm:col-span-3 min-w-0">
                              <select
                                disabled={!canEditRow || isLockedPaid}
                                value={src}
                                onChange={(e) => {
                                  const nextSrc = e.target.value as SplitFundingSource | 'multi';
                                  setOpenSourceDrafts((prev) => ({
                                    ...prev,
                                    [sp.id]: {
                                      ...(prev[sp.id] || {}),
                                      [m.snap.id]: nextSrc,
                                    },
                                  }));
                                  if (nextSrc === 'multi' && !openMultiDrafts[sp.id]?.[m.snap.id]) {
                                    setOpenMultiDrafts((prev) => ({
                                      ...prev,
                                      [sp.id]: {
                                        ...(prev[sp.id] || {}),
                                        [m.snap.id]: {
                                          goods: savedMulti.goods,
                                          bank:
                                            savedMulti.bank ||
                                            (numericDraft > 0 && !savedMulti.goods && !savedMulti.loan
                                              ? String(numericDraft)
                                              : ''),
                                          loan: savedMulti.loan,
                                        },
                                      },
                                    }));
                                  }
                                }}
                                className="w-full px-1.5 py-1 text-[10.5px] border border-[var(--border-line)] bg-[var(--bg-canvas)] disabled:opacity-60"
                              >
                                <option value="bank">Bank ({m.bank.toLocaleString()})</option>
                                <option value="goods">Goods ({m.goods.toLocaleString()})</option>
                                <option value="loan">Loan (2.5%/mo)</option>
                                <option value="income">Income ({m.income.toLocaleString()})</option>
                                <option value="multi">Multi-Pool (G+B+L)</option>
                              </select>
                            </div>

                            <div className="col-span-1 sm:col-span-2">
                              {!isMulti ? (
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  disabled={!canEditRow || isLockedPaid}
                                  value={draftVal}
                                  onChange={(e) =>
                                    setOpenPledgeDrafts((prev) => ({
                                      ...prev,
                                      [sp.id]: { ...(prev[sp.id] || {}), [m.snap.id]: e.target.value },
                                    }))
                                  }
                                  placeholder="0 Cr"
                                  className="w-full px-2 py-1 text-xs font-mono-num text-right border border-[var(--border-line)] bg-[var(--bg-canvas)] disabled:opacity-60"
                                />
                              ) : (
                                <div className="text-right font-mono-num font-semibold text-xs">
                                  {mMultiTotal.toLocaleString()} Cr
                                </div>
                              )}
                            </div>

                            <div className="col-span-2 sm:col-span-4 flex flex-wrap items-center justify-end gap-1">
                              {isLockedPaid ? (
                                <>
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold text-[var(--ok)]">
                                    <Check className="w-3 h-3" /> Paid{' '}
                                    {existingTotal.toLocaleString()} Cr
                                  </span>
                                  {isMine ? (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handleRefundMyOpenShare(sp, existingEntries)}
                                      className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--warn)] text-[var(--ink-muted)] cursor-pointer"
                                      title="Refund onto your sheet to switch pool or amount"
                                    >
                                      <Undo2 className="w-2.5 h-2.5" /> Refund / Edit
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handleReassignMemberOnBill(sp, existingEntries)}
                                      className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--warn)] text-[var(--ink-muted)] cursor-pointer"
                                      title="Clear this player's share so someone else can pay for it"
                                    >
                                      <Undo2 className="w-2.5 h-2.5" /> Reassign
                                    </button>
                                  )}
                                </>
                              ) : canEditRow ? (
                                <>
                                  {billRemaining > 0 && !isMulti && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => {
                                        const cur = existingTotal || 0;
                                        setOpenPledgeDrafts((prev) => ({
                                          ...prev,
                                          [sp.id]: {
                                            ...(prev[sp.id] || {}),
                                            [m.snap.id]: String(cur + billRemaining),
                                          },
                                        }));
                                      }}
                                      title="Fill remaining needed Cr"
                                      className="px-1.5 py-1 text-[10px] border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] cursor-pointer"
                                    >
                                      +Rem
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void handleSaveMemberPledgeOnOpenBill(
                                        sp,
                                        m.snap.id,
                                        numericDraft,
                                        isMulti ? 'bank' : (src as SplitFundingSource),
                                        false,
                                        isMulti ? { goods: mGoods, bank: mBank, loan: mLoan } : undefined
                                      )
                                    }
                                    className="px-2 py-1 text-[10px] font-semibold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] cursor-pointer"
                                  >
                                    {sp.status === 'open' ? 'Dedicate' : 'Set'}
                                  </button>
                                  {isMine && numericDraft > 0 && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        void handleSaveMemberPledgeOnOpenBill(
                                          sp,
                                          m.snap.id,
                                          numericDraft,
                                          isMulti ? 'bank' : (src as SplitFundingSource),
                                          true,
                                          isMulti ? { goods: mGoods, bank: mBank, loan: mLoan } : undefined
                                        )
                                      }
                                      title="Deduct this amount from your active character sheet right now"
                                      className="px-2 py-1 text-[10px] font-semibold bg-[var(--ok)] text-white cursor-pointer"
                                    >
                                      Pay Now
                                    </button>
                                  )}
                                </>
                              ) : (
                                <span className="text-[10px] font-mono-num text-[var(--ink-muted)]">
                                  {existingTotal > 0 ? `${existingTotal.toLocaleString()} Cr pledged` : '—'}
                                </span>
                              )}
                            </div>
                          </div>

                          {!isLockedPaid && isMulti && canEditRow && (
                            <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-dashed border-[var(--border-line)] text-[10.5px] font-mono-num">
                              <label className="flex items-center gap-1">
                                <span className="text-[var(--ink-muted)] shrink-0">Goods</span>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={md.goods}
                                  onChange={(e) =>
                                    setOpenMultiDrafts((prev) => ({
                                      ...prev,
                                      [sp.id]: {
                                        ...(prev[sp.id] || {}),
                                        [m.snap.id]: { ...md, goods: e.target.value },
                                      },
                                    }))
                                  }
                                  placeholder="0"
                                  className="w-full px-1.5 py-0.5 text-right border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                                />
                              </label>
                              <label className="flex items-center gap-1">
                                <span className="text-[var(--ink-muted)] shrink-0">Bank</span>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={md.bank}
                                  onChange={(e) =>
                                    setOpenMultiDrafts((prev) => ({
                                      ...prev,
                                      [sp.id]: {
                                        ...(prev[sp.id] || {}),
                                        [m.snap.id]: { ...md, bank: e.target.value },
                                      },
                                    }))
                                  }
                                  placeholder="0"
                                  className="w-full px-1.5 py-0.5 text-right border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                                />
                              </label>
                              <label className="flex items-center gap-1">
                                <span className="text-[var(--ink-muted)] shrink-0">Loan</span>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={md.loan}
                                  onChange={(e) =>
                                    setOpenMultiDrafts((prev) => ({
                                      ...prev,
                                      [sp.id]: {
                                        ...(prev[sp.id] || {}),
                                        [m.snap.id]: { ...md, loan: e.target.value },
                                      },
                                    }))
                                  }
                                  placeholder="0"
                                  className="w-full px-1.5 py-0.5 text-right border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                                />
                              </label>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Contribution Summary Chips (for purchased / settled or quick overview) */}
                {contribs.length > 0 && (
                  <div className="flex flex-wrap gap-1 font-mono-num text-[10px]">
                    {contribs.map((c, idx) => (
                      <span
                        key={`${c.charId}-${c.source}-${idx}`}
                        className={`px-1.5 py-0.5 border inline-flex items-center gap-1 ${
                          c.applied
                            ? 'border-[var(--ok)]/50 bg-[var(--ok)]/10 text-[var(--ok)]'
                            : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]'
                        }`}
                      >
                        <span>
                          {c.charName}: {c.amountCr.toLocaleString()} Cr ({c.source.replace('_', ' ')})
                          {c.applied ? ' ✓ Paid' : ' (unpaid)'}
                        </span>
                        {sp.status === 'purchased' &&
                          user &&
                          c.uid === user.uid &&
                          !c.applied &&
                          c.source !== 'party_credits' && (
                            <button
                              type="button"
                              onClick={() => void handleApplyMyShare(sp, c.charId)}
                              className="ml-1 px-1 py-0.25 text-[9.5px] font-bold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                            >
                              Pay
                            </button>
                          )}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

// ── 5. UNIFIED OWNER INTERACTION PERMISSIONS (CARRY + MEDICAL + BLOCKLIST) ───

const POLICY_OPTIONS: { id: InteractionPolicy; label: string }[] = [
  { id: 'allow', label: 'Allow' },
  { id: 'ask', label: 'Require Permission' },
  { id: 'deny', label: 'Disallow' },
];

export const OwnerCarryPolicyPanel: React.FC<{
  partyCode: string;
  myMember: ParsedPartyMember;
  otherMembers: ParsedPartyMember[];
  carriesTargetingMe: PartyCarryRecord[];
  recentMedicalActions?: PartyActionRequest[];
  onUndoMedicalAction?: (req: PartyActionRequest) => Promise<void>;
  onNotify: (msg: string) => void;
}> = ({
  partyCode,
  myMember,
  otherMembers,
  carriesTargetingMe,
  recentMedicalActions = [],
  onUndoMedicalAction,
  onNotify,
}) => {
  const [busy, setBusy] = useState(false);
  const carryPolicy = resolveMemberCarryPolicy(myMember.snap);
  const medicalPolicy = resolveMemberMedicalPolicy(myMember.snap);
  const blockedUids = resolveMemberBlockedUids(myMember.snap);

  const uniqueOtherPlayers = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of otherMembers) {
      if (m.snap.ownerId !== myMember.snap.ownerId && !map.has(m.snap.ownerId)) {
        map.set(m.snap.ownerId, `${m.snap.ownerName} (${m.snap.name})`);
      }
    }
    return Array.from(map.entries());
  }, [otherMembers, myMember.snap.ownerId]);

  const handleSetPolicies = async (nextCarry: InteractionPolicy, nextMed: InteractionPolicy) => {
    setBusy(true);
    try {
      await updatePartyMemberCarryPolicy(partyCode, myMember.snap.id, {
        carryPolicy: nextCarry,
        medicalPolicy: nextMed,
        blockedActionUids: blockedUids,
      });
      if (nextCarry === 'deny') {
        for (const c of carriesTargetingMe) {
          await deletePartyCarry(partyCode, c.id).catch(() => {});
        }
      }
      onNotify(
        `Updated permissions for ${myMember.snap.name}: Carry=${nextCarry}, Medical=${nextMed}.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update permissions.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleBlockUid = async (targetUid: string, label: string) => {
    setBusy(true);
    try {
      const isBlocked = blockedUids.includes(targetUid);
      const nextBlocked = isBlocked
        ? blockedUids.filter((u) => u !== targetUid)
        : [...blockedUids, targetUid];
      await updatePartyMemberCarryPolicy(partyCode, myMember.snap.id, {
        carryPolicy,
        medicalPolicy,
        blockedActionUids: nextBlocked,
      });
      if (!isBlocked) {
        for (const c of carriesTargetingMe.filter((x) => x.carrierUid === targetUid)) {
          await deletePartyCarry(partyCode, c.id).catch(() => {});
        }
      }
      onNotify(
        isBlocked
          ? `Unblocked ${label} for Carry & Medical actions.`
          : `Blocked ${label} from Carry & Medical actions on ${myMember.snap.name}.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update blocklist.');
    } finally {
      setBusy(false);
    }
  };

  const activeMedicalToUndo = recentMedicalActions.filter(
    (r) =>
      r.targetCharId === myMember.snap.id &&
      r.actionType !== 'carry' &&
      (r.status === 'applied' || r.status === 'approved')
  );

  return (
    <div className="mt-2 pt-2 border-t border-[var(--border-line)] space-y-2 text-[11px]">
      <div className="font-semibold text-[var(--ink-main)] flex items-center gap-1">
        <Shield className="w-3.5 h-3.5 text-[var(--accent)]" />
        <span>Interaction Permissions for {myMember.snap.name}</span>
      </div>

      {/* Carry Policy + Medical Policy 3-state selectors */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2 space-y-1">
          <div className="text-[10px] font-bold uppercase text-[var(--ink-muted)] flex items-center gap-1">
            <Hand className="w-3 h-3 text-[var(--accent)]" />
            <span>Carry / Lift Gear &amp; Body</span>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {POLICY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={busy}
                onClick={() => void handleSetPolicies(opt.id, medicalPolicy)}
                className={`px-1.5 py-1 text-[10px] border cursor-pointer transition-colors ${
                  carryPolicy === opt.id
                    ? opt.id === 'allow'
                      ? 'border-[var(--ok)] bg-[var(--ok)]/15 text-[var(--ok)] font-bold'
                      : opt.id === 'ask'
                        ? 'border-[var(--warn)] bg-[var(--warn)]/15 text-[var(--warn)] font-bold'
                        : 'border-[var(--danger)] bg-[var(--danger)]/15 text-[var(--danger)] font-bold'
                    : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2 space-y-1">
          <div className="text-[10px] font-bold uppercase text-[var(--ink-muted)] flex items-center gap-1">
            <HeartPulse className="w-3 h-3 text-[var(--danger)]" />
            <span>Medical / Bandage / First Aid</span>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {POLICY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={busy}
                onClick={() => void handleSetPolicies(carryPolicy, opt.id)}
                className={`px-1.5 py-1 text-[10px] border cursor-pointer transition-colors ${
                  medicalPolicy === opt.id
                    ? opt.id === 'allow'
                      ? 'border-[var(--ok)] bg-[var(--ok)]/15 text-[var(--ok)] font-bold'
                      : opt.id === 'ask'
                        ? 'border-[var(--warn)] bg-[var(--warn)]/15 text-[var(--warn)] font-bold'
                        : 'border-[var(--danger)] bg-[var(--danger)]/15 text-[var(--danger)] font-bold'
                    : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Active carries targeting this character — 1-click Undo / Reclaim */}
      {carriesTargetingMe.length > 0 && (
        <div className="space-y-1">
          {carriesTargetingMe.map((c) => (
            <div
              key={c.id}
              className="flex flex-wrap items-center justify-between gap-2 border border-[var(--warn)]/60 bg-[var(--warn)]/10 px-2 py-1"
            >
              <span className="text-[10px]">
                <strong>{c.carrierCharName}</strong> ({c.carrierName}) is carrying{' '}
                {c.carryBody ? `your body (${c.bodyMassKg} kg)` : ''}
                {c.carryBody && c.itemIds.length > 0 ? ' + ' : ''}
                {c.itemIds.length > 0 ? `${c.itemIds.length} item${c.itemIds.length === 1 ? '' : 's'}` : ''}
              </span>
              <button
                type="button"
                onClick={() =>
                  void deletePartyCarry(partyCode, c.id).then(() =>
                    onNotify(`Reclaimed from ${c.carrierCharName}. Weights restored!`)
                  )
                }
                className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold bg-[var(--danger)] text-white cursor-pointer"
              >
                <Undo2 className="w-3 h-3" /> Undo / Reclaim
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Active medical actions targeting this character — 1-click Undo */}
      {activeMedicalToUndo.length > 0 && onUndoMedicalAction && (
        <div className="space-y-1">
          {activeMedicalToUndo.slice(0, 5).map((m) => (
            <div
              key={m.id}
              className="flex flex-wrap items-center justify-between gap-2 border border-[var(--ok)]/60 bg-[var(--ok)]/10 px-2 py-1"
            >
              <span className="text-[10px]">
                <strong>{m.requesterCharName || m.requesterName}</strong> applied{' '}
                <strong>{m.actionType.replace('_', ' ')}</strong>
                {m.skillName ? ` (${m.skillName} Lvl ${m.skillLevel})` : ''}
              </span>
              <button
                type="button"
                onClick={() => void onUndoMedicalAction(m)}
                className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold border border-[var(--danger)] bg-[var(--bg-surface)] text-[var(--danger)] cursor-pointer"
              >
                <Undo2 className="w-3 h-3" /> Undo
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Per-Player Unified Blocklist */}
      {uniqueOtherPlayers.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-[10px] text-[var(--ink-muted)] mr-1">Block specific player:</span>
          {uniqueOtherPlayers.map(([uid, lbl]) => {
            const blocked = blockedUids.includes(uid);
            return (
              <button
                key={uid}
                type="button"
                disabled={busy}
                onClick={() => void handleToggleBlockUid(uid, lbl)}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] border cursor-pointer ${
                  blocked
                    ? 'border-[var(--danger)] bg-[var(--danger)]/15 text-[var(--danger)] font-semibold'
                    : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                }`}
              >
                {blocked ? <UserX className="w-2.5 h-2.5" /> : <UserCheck className="w-2.5 h-2.5" />}
                <span>{blocked ? `Blocked: ${lbl}` : `Block ${lbl}`}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

// ── 6. CARRY TEAMMATE / GEAR MODAL (ALLOW + REQUIRE PERMISSION) ──────────────

export const PartyCarryManagerModal: React.FC<{
  open: boolean;
  partyCode: string;
  user: User | null;
  carrier: ParsedPartyMember | null;
  target: ParsedPartyMember | null;
  existingCarry: PartyCarryRecord | null;
  otherCarriesByMe: PartyCarryRecord[];
  onClose: () => void;
  onNotify: (msg: string) => void;
}> = ({
  open,
  partyCode,
  user,
  carrier,
  target,
  existingCarry,
  otherCarriesByMe,
  onClose,
  onNotify,
}) => {
  const [carryBody, setCarryBody] = useState(Boolean(existingCarry?.carryBody));
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>(existingCarry?.itemIds || []);
  const [requestMsg, setRequestMsg] = useState('');
  const [saving, setSaving] = useState(false);

  React.useEffect(() => {
    if (open) {
      setCarryBody(Boolean(existingCarry?.carryBody));
      setSelectedItemIds(existingCarry?.itemIds || []);
      setRequestMsg('');
    }
  }, [open, existingCarry, target?.snap.id]);

  if (!open || !user || !carrier || !target) return null;

  const carryPolicy = resolveMemberCarryPolicy(target.snap);
  const isBlocked = resolveMemberBlockedUids(target.snap).includes(user.uid);
  const isDenied = carryPolicy === 'deny' || isBlocked;
  const requiresPermission = carryPolicy === 'ask';

  const targetBodyKg = Math.max(0, Number(target.ch.weightKg) || 70);
  const targetItems = target.ch.equipment || [];
  const selectedSet = new Set(selectedItemIds);

  const selectedItemsMass = targetItems
    .filter((it) => selectedSet.has(it.id))
    .reduce((s, it) => s + calcItemTotalMassKg(it), 0);
  const thisCarryTotalKg = Math.round(((carryBody ? targetBodyKg : 0) + selectedItemsMass) * 100) / 100;

  const otherExtraKg = otherCarriesByMe
    .filter((c) => c.targetCharId !== target.snap.id)
    .reduce((s, c) => s + (Number(c.totalCarriedMassKg) || 0), 0);

  const previewDerived = calcCharacter(carrier.ch, {
    extraMassKg: otherExtraKg + thisCarryTotalKg,
  });

  const toggleItem = (id: string) => {
    setSelectedItemIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCarryWholePerson = () => {
    setCarryBody(true);
    setSelectedItemIds(
      targetItems.filter((it) => it.equipped && it.slot !== 'stowed').map((it) => it.id)
    );
  };

  const handleSave = async () => {
    if (isDenied && thisCarryTotalKg > 0) {
      onNotify(`${target.snap.name} has disallowed carrying for your account.`);
      return;
    }
    setSaving(true);
    try {
      const pickedItems = targetItems
        .filter((it) => selectedSet.has(it.id))
        .map((it) => ({ ...it, imageData: '' }));

      // If releasing everything, carrier can always delete their own existing carry
      if (thisCarryTotalKg <= 0) {
        if (existingCarry) {
          await deletePartyCarry(partyCode, existingCarry.id);
        }
        onNotify(`${carrier.snap.name} put down everything from ${target.snap.name}.`);
        onClose();
        return;
      }

      if (requiresPermission) {
        await createPartyActionRequest(partyCode, {
          actionType: 'carry',
          requesterUid: user.uid,
          requesterName: user.displayName || user.email?.split('@')[0] || 'Player',
          requesterCharId: carrier.snap.id,
          requesterCharName: carrier.snap.name,
          targetUid: target.snap.ownerId,
          targetCharId: target.snap.id,
          targetCharName: target.snap.name,
          skillName: 'STR',
          skillLevel: Math.round(Number(carrier.ch.attrs.STR) || 0),
          customMessage:
            requestMsg.trim() ||
            `Requesting to carry ${carryBody ? 'your body' : ''}${carryBody && selectedItemIds.length > 0 ? ' + ' : ''}${selectedItemIds.length > 0 ? `${selectedItemIds.length} item(s)` : ''} (${thisCarryTotalKg} kg).`,
          payloadJson: JSON.stringify({
            carryBody,
            bodyMassKg: carryBody ? targetBodyKg : 0,
            itemIds: selectedItemIds,
            itemsJson: JSON.stringify(pickedItems),
            totalCarriedMassKg: thisCarryTotalKg,
          }),
          status: 'pending',
        });
        onNotify(`Sent Carry permission request to ${target.snap.ownerName}!`);
        onClose();
        return;
      }

      await upsertPartyCarry(partyCode, {
        carrierUid: user.uid,
        carrierName: user.displayName || user.email?.split('@')[0] || 'Player',
        carrierCharId: carrier.snap.id,
        carrierCharName: carrier.snap.name,
        targetUid: target.snap.ownerId,
        targetCharId: target.snap.id,
        targetCharName: target.snap.name,
        carryBody,
        bodyMassKg: carryBody ? targetBodyKg : 0,
        itemIds: selectedItemIds,
        itemsJson: JSON.stringify(pickedItems),
        totalCarriedMassKg: thisCarryTotalKg,
      });
      onNotify(`${carrier.snap.name} is now carrying ${thisCarryTotalKg} kg from ${target.snap.name}.`);
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update carry state.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label={`Carry Teammate or Gear: ${target.snap.name}`}
      {...backdropDismissProps(onClose)}
    >
      <div
        className="w-full max-w-xl max-h-[86vh] flex flex-col border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[var(--border-strong)] bg-[var(--bg-canvas)] flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <Hand className="w-4 h-4 text-[var(--accent)]" />
              <span>Carry {target.snap.name} / Their Gear</span>
            </h3>
            <div className="text-[11px] text-[var(--ink-muted)]">
              Carrier: <strong>{carrier.snap.name}</strong> (STR {carrier.ch.attrs.STR}) ·{' '}
              {requiresPermission
                ? 'Requires owner approval'
                : isDenied
                  ? 'Disallowed by owner'
                  : 'Owner can undo/reclaim anytime'}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 border border-[var(--border-line)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3 text-xs">
          {isDenied ? (
            <div className="border border-[var(--danger)] bg-[var(--danger)]/10 p-3 text-[var(--danger)]">
              {target.snap.ownerName} has disallowed carrying for {target.snap.name}.
            </div>
          ) : (
            <>
              {requiresPermission && (
                <div className="border border-[var(--warn)] bg-[var(--warn)]/10 p-2.5 text-[11px] text-[var(--ink-main)]">
                  <strong>Permission Required:</strong> {target.snap.ownerName} will receive a live request in <strong>Messages → Requests</strong> before weights transfer.
                </div>
              )}

              {/* Quick Presets */}
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={handleCarryWholePerson}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                >
                  Lift/Drag Person + All Worn Gear
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCarryBody(false);
                    setSelectedItemIds([]);
                  }}
                  className="px-2.5 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-canvas)] cursor-pointer"
                >
                  Release All
                </button>
              </div>

              {/* Carry Body Checkbox */}
              <label className="flex items-center justify-between gap-2 border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2.5 cursor-pointer">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={carryBody}
                    onChange={(e) => setCarryBody(e.target.checked)}
                  />
                  <div>
                    <div className="font-bold">Carry / Drag {target.snap.name}&apos;s Body</div>
                    <div className="text-[10px] text-[var(--ink-muted)]">
                      Adds their body weight to your character&apos;s carried load
                    </div>
                  </div>
                </div>
                <span className="font-mono-num font-bold text-[var(--accent)]">{targetBodyKg} kg</span>
              </label>

              {/* Individual Items List */}
              <div className="space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  Select Items to Carry For {target.snap.name} ({selectedItemIds.length}/{targetItems.length})
                </div>
                {targetItems.length === 0 ? (
                  <p className="text-[11px] text-[var(--ink-muted)] py-3 text-center border border-dashed border-[var(--border-line)]">
                    {target.snap.name} has no equipment items listed.
                  </p>
                ) : (
                  <div className="max-h-52 overflow-y-auto space-y-1 pr-0.5">
                    {targetItems.map((it) => {
                      const checked = selectedSet.has(it.id);
                      const mass = Math.round(calcItemTotalMassKg(it) * 100) / 100;
                      return (
                        <label
                          key={it.id}
                          className={`flex items-center justify-between gap-2 border px-2.5 py-1.5 cursor-pointer ${
                            checked
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                              : 'border-[var(--border-line)] bg-[var(--bg-canvas)]'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleItem(it.id)}
                            />
                            <div className="min-w-0">
                              <div className="font-medium truncate">{it.name}</div>
                              <div className="text-[10px] text-[var(--ink-muted)]">
                                {it.equipped && it.slot !== 'stowed' ? `Equipped (${it.slot})` : 'Stowed'}
                                {it.sourceBuildSnapshot ? ' · Forge Build' : ''}
                              </div>
                            </div>
                          </div>
                          <span className="font-mono-num text-[11px] shrink-0">{mass} kg</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              {requiresPermission && thisCarryTotalKg > 0 && (
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                    Message to {target.snap.ownerName} (Optional)
                  </label>
                  <input
                    type="text"
                    value={requestMsg}
                    onChange={(e) => setRequestMsg(e.target.value)}
                    maxLength={400}
                    placeholder="e.g. Grabbing your rifle and pack while you climb!"
                    className="w-full px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                  />
                </div>
              )}

              {/* Live Encumbrance Preview */}
              <div className="border border-[var(--border-line)] bg-[var(--bg-well)] p-2.5 flex flex-wrap items-center justify-between gap-2 font-mono-num text-[11px]">
                <span>
                  Adding: <strong>+{thisCarryTotalKg} kg</strong> → New Load:{' '}
                  <strong>{previewDerived.carriedMassKg} kg</strong>
                </span>
                <span
                  className={
                    previewDerived.encumbrancePenalty < -4
                      ? 'text-[var(--danger)] font-bold'
                      : previewDerived.encumbrancePenalty < 0
                        ? 'text-[var(--warn)] font-semibold'
                        : 'text-[var(--ok)] font-semibold'
                  }
                >
                  {previewDerived.encumbranceLabel} ({previewDerived.encumbrancePenalty})
                </span>
              </div>
            </>
          )}
        </div>

        <div className="px-4 py-3 border-t border-[var(--border-line)] bg-[var(--bg-canvas)] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] cursor-pointer"
          >
            Cancel
          </button>
          {(!isDenied || existingCarry) && (
            <button
              type="button"
              disabled={saving || (isDenied && thisCarryTotalKg > 0)}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1 px-4 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer disabled:opacity-40"
            >
              {requiresPermission && thisCarryTotalKg > 0 && <Send className="w-3.5 h-3.5" />}
              <span>
                {saving
                  ? 'Sending…'
                  : thisCarryTotalKg <= 0
                    ? 'Put Down / Clear'
                    : requiresPermission
                      ? 'Send Carry Request'
                      : 'Save Carry State'}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

// ── 6B. CROSS-PLAYER MEDICAL / FIRST AID MODAL ───────────────────────────────

function detectBestMedicalSkill(ch: CorpsCharacter): { name: string; level: number } {
  const derived = calcCharacter(ch);
  let best = { name: 'AWR Aptitude (Untrained First Aid)', level: derived.attrApt.AWR };
  const medRegex = /first\s*aid|med|surg|trauma|paramed|doctor|heal|treat|triage/i;
  for (const sk of derived.skillsComputed) {
    if (medRegex.test(sk.name) && sk.effectiveLevel >= best.level) {
      best = { name: sk.name, level: sk.effectiveLevel };
    }
    for (const sec of sk.secondaryComputed) {
      const secLvl = sec.totalLevel;
      if ((medRegex.test(sec.name) || medRegex.test(sk.name)) && secLvl >= best.level) {
        best = { name: `${sk.name} → ${sec.name}`, level: secLvl };
      }
      for (const ter of sec.tertiaryComputed) {
        const terLvl = ter.totalLevel;
        if ((medRegex.test(ter.name) || medRegex.test(sec.name)) && terLvl >= best.level) {
          best = { name: `${sk.name} → ${sec.name} → ${ter.name}`, level: terLvl };
        }
      }
    }
  }
  return best;
}

export const PartyMedicalAidModal: React.FC<{
  open: boolean;
  partyCode: string;
  user: User | null;
  medic: ParsedPartyMember | null;
  target: ParsedPartyMember | null;
  onClose: () => void;
  onNotify: (msg: string) => void;
}> = ({ open, partyCode, user, medic, target, onClose, onNotify }) => {
  const detected = useMemo(
    () => (medic ? detectBestMedicalSkill(medic.ch) : { name: 'First Aid', level: 4 }),
    [medic]
  );

  const [actionType, setActionType] = useState<'bandage' | 'stitch' | 'first_aid'>('bandage');
  const [selectedWoundId, setSelectedWoundId] = useState<string>('');
  const [skillName, setSkillName] = useState(detected.name);
  const [skillLevel, setSkillLevel] = useState(detected.level);
  const [customMessage, setCustomMessage] = useState('');
  const [sending, setSending] = useState(false);

  const wounds = useMemo(() => target?.ch.bleedingWounds || [], [target]);

  React.useEffect(() => {
    if (!open) return;
    setSkillName(detected.name);
    setSkillLevel(detected.level);
    setCustomMessage('');
    const firstActive = wounds.find((w) => w.status === 'bleeding') || wounds[0];
    setSelectedWoundId(firstActive ? firstActive.id : '');
    setActionType(firstActive ? 'bandage' : 'first_aid');
  }, [open, detected.name, detected.level, wounds]);

  if (!open || !user || !medic || !target) return null;

  const medicalPolicy = resolveMemberMedicalPolicy(target.snap);
  const isBlocked = resolveMemberBlockedUids(target.snap).includes(user.uid);
  const isDenied = medicalPolicy === 'deny' || isBlocked;
  const requiresPermission = medicalPolicy === 'ask';

  const pickedWound = wounds.find((w) => w.id === selectedWoundId) || null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDenied) return;
    setSending(true);
    try {
      const payload = {
        woundId: pickedWound?.id || '',
        woundLocation: pickedWound?.location || '',
        previousStatus: pickedWound?.status || '',
        nextStatus:
          actionType === 'stitch'
            ? 'stitched'
            : actionType === 'bandage'
              ? 'bandaged'
              : pickedWound
                ? 'bandaged'
                : 'treated',
        note: customMessage.trim(),
      };
      await createPartyActionRequest(partyCode, {
        actionType,
        requesterUid: user.uid,
        requesterName: user.displayName || user.email?.split('@')[0] || 'Player',
        requesterCharId: medic.snap.id,
        requesterCharName: medic.snap.name,
        targetUid: target.snap.ownerId,
        targetCharId: target.snap.id,
        targetCharName: target.snap.name,
        skillName: skillName.trim() || 'First Aid',
        skillLevel: Math.max(0, Math.min(50, Math.round(Number(skillLevel) || 0))),
        customMessage:
          customMessage.trim() ||
          `Applying ${actionType.replace('_', ' ')}${pickedWound ? ` to ${pickedWound.location}` : ''} (${skillName} Lvl ${skillLevel}).`,
        payloadJson: JSON.stringify(payload),
        status: requiresPermission ? 'pending' : 'applied',
      });
      onNotify(
        requiresPermission
          ? `Sent ${actionType.replace('_', ' ')} permission request to ${target.snap.ownerName}!`
          : `Applied ${actionType.replace('_', ' ')} to ${target.snap.name}! (${target.snap.ownerName}'s sheet will update automatically and can Undo anytime.)`
      );
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not send medical aid action.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label={`Medical / First Aid for ${target.snap.name}`}
      {...backdropDismissProps(onClose)}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-lg max-h-[86vh] flex flex-col border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[var(--border-strong)] bg-[var(--bg-canvas)] flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <HeartPulse className="w-4 h-4 text-[var(--danger)]" />
              <span>Medical / First Aid → {target.snap.name}</span>
            </h3>
            <div className="text-[11px] text-[var(--ink-muted)]">
              Treating as <strong>{medic.snap.name}</strong> · Policy:{' '}
              <strong>
                {medicalPolicy === 'allow'
                  ? 'Direct Apply (Undoable)'
                  : medicalPolicy === 'ask'
                    ? 'Requires Owner Approval'
                    : 'Disallowed'}
              </strong>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 border border-[var(--border-line)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3 text-xs">
          {isDenied ? (
            <div className="border border-[var(--danger)] bg-[var(--danger)]/10 p-3 text-[var(--danger)]">
              {target.snap.ownerName} has disallowed cross-player medical actions on {target.snap.name}.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['bandage', 'Bandage Wound'],
                    ['stitch', 'Stitch / Surgery'],
                    ['first_aid', 'General First Aid'],
                  ] as const
                ).map(([id, lbl]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActionType(id)}
                    className={`py-1.5 px-2 text-[11px] font-semibold border cursor-pointer ${
                      actionType === id
                        ? 'border-[var(--danger)] bg-[var(--danger)]/15 text-[var(--danger)]'
                        : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              {/* Target Bleeding Wounds */}
              <div className="space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  Target Bleeding Wound ({wounds.filter((w) => w.status === 'bleeding').length} active)
                </div>
                {wounds.length === 0 ? (
                  <div className="border border-dashed border-[var(--border-line)] p-2.5 text-[11px] text-[var(--ink-muted)]">
                    No active bleeding wounds logged on {target.snap.name}. You can still send a General First Aid note/treatment.
                  </div>
                ) : (
                  <div className="space-y-1 max-h-40 overflow-y-auto">
                    {wounds.map((w) => (
                      <label
                        key={w.id}
                        className={`flex items-center justify-between gap-2 border px-2.5 py-1.5 cursor-pointer ${
                          selectedWoundId === w.id
                            ? 'border-[var(--danger)] bg-[var(--danger)]/10'
                            : 'border-[var(--border-line)] bg-[var(--bg-canvas)]'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="radio"
                            name="medical-wound"
                            checked={selectedWoundId === w.id}
                            onChange={() => setSelectedWoundId(w.id)}
                          />
                          <div className="min-w-0">
                            <div className="font-semibold truncate">
                              {w.location} ({w.status})
                            </div>
                            <div className="text-[10px] font-mono-num text-[var(--ink-muted)]">
                              LT {w.damage} · −{w.hltLost} HLT · 1st Aid Diff {w.evFatalTarget} · Next {w.nextTickMin}m
                            </div>
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              {/* Medic Skill & Level */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <div className="sm:col-span-8">
                  <label className="block text-[10px] font-bold uppercase text-[var(--ink-muted)] mb-0.5">
                    Medical / First Aid Skill
                  </label>
                  <input
                    type="text"
                    value={skillName}
                    onChange={(e) => setSkillName(e.target.value)}
                    maxLength={64}
                    className="w-full px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-[10px] font-bold uppercase text-[var(--ink-muted)] mb-0.5">
                    Skill Level
                  </label>
                  <CompactNumInput
                    min={0}
                    max={50}
                    value={skillLevel}
                    onChange={(n) => setSkillLevel(Math.max(0, Math.min(50, Math.round(n))))}
                    className="w-full px-2 py-1.5 text-xs font-mono-num border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                  />
                </div>
              </div>

              {/* Custom Message */}
              <div>
                <label className="block text-[10px] font-bold uppercase text-[var(--ink-muted)] mb-0.5">
                  Message / Roll Result (Optional)
                </label>
                <input
                  type="text"
                  value={customMessage}
                  onChange={(e) => setCustomMessage(e.target.value)}
                  maxLength={400}
                  placeholder="e.g. Rolled 3 on 1d10 — bleeding stopped with pressure bandage!"
                  className="w-full px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                />
              </div>
            </>
          )}
        </div>

        <div className="px-4 py-3 border-t border-[var(--border-line)] bg-[var(--bg-canvas)] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] cursor-pointer"
          >
            Cancel
          </button>
          {!isDenied && (
            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-1 px-4 py-1.5 text-xs font-semibold bg-[var(--danger)] text-white cursor-pointer disabled:opacity-40"
            >
              <HeartPulse className="w-3.5 h-3.5" />
              <span>
                {sending
                  ? 'Sending…'
                  : requiresPermission
                    ? 'Request Permission to Treat'
                    : 'Apply Treatment'}
              </span>
            </button>
          )}
        </div>
      </form>
    </div>
  );
};

// ── 6C. PARTY CHARACTER NOTES PANEL (PRIVATE OR PARTY-SHARED) ────────────────

export const PartyCharacterNotesPanel: React.FC<{
  partyCode: string;
  targetCharId: string;
  targetCharName: string;
  user: User | null;
  partyOwnerId: string;
  notes: PartyCharacterNote[];
  onNotify: (msg: string) => void;
}> = ({ partyCode, targetCharId, targetCharName, user, partyOwnerId, notes, onNotify }) => {
  const [draft, setDraft] = useState('');
  const [visibility, setVisibility] = useState<PartyNoteVisibility>('party');
  const [saving, setSaving] = useState(false);

  const charNotes = useMemo(
    () => notes.filter((n) => n.targetCharId === targetCharId),
    [notes, targetCharId]
  );

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !draft.trim()) return;
    setSaving(true);
    try {
      await upsertPartyCharacterNote(partyCode, {
        targetCharId,
        authorUid: user.uid,
        authorName: user.displayName || user.email?.split('@')[0] || 'Player',
        visibility,
        text: draft.trim(),
      });
      setDraft('');
      onNotify(
        visibility === 'private'
          ? `Saved private note on ${targetCharName}.`
          : `Saved party note on ${targetCharName}.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save note.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-2 pt-2 border-t border-[var(--border-line)] space-y-2 text-[11px]">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-[var(--ink-main)] flex items-center gap-1">
          <StickyNote className="w-3.5 h-3.5 text-[var(--accent)]" />
          <span>Notes on {targetCharName} ({charNotes.length})</span>
        </span>
      </div>

      {charNotes.length === 0 ? (
        <div className="text-[10.5px] text-[var(--ink-muted)] italic">
          No notes yet. Add private reminders or shared party intel below.
        </div>
      ) : (
        <div className="space-y-1.5">
          {charNotes.map((n) => {
            const canDelete = Boolean(
              user && (user.uid === n.authorUid || (n.visibility === 'party' && user.uid === partyOwnerId))
            );
            return (
              <div
                key={n.id}
                className="border border-[var(--border-line)] bg-[var(--bg-surface)] px-2.5 py-1.5 flex items-start justify-between gap-2"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 text-[10px] font-mono-num text-[var(--ink-muted)]">
                    <strong className="text-[var(--ink-main)]">{n.authorName}</strong>
                    <span
                      className={`inline-flex items-center gap-0.5 px-1 py-0 border ${
                        n.visibility === 'private'
                          ? 'border-[var(--warn)]/60 bg-[var(--warn)]/10 text-[var(--warn)]'
                          : 'border-[var(--accent)]/50 bg-[var(--accent-soft)] text-[var(--accent)]'
                      }`}
                    >
                      {n.visibility === 'private' ? (
                        <>
                          <Lock className="w-2.5 h-2.5" /> Private
                        </>
                      ) : (
                        <>
                          <Eye className="w-2.5 h-2.5" /> Party
                        </>
                      )}
                    </span>
                  </div>
                  <div className="whitespace-pre-wrap break-words text-[11px] text-[var(--ink-main)]">
                    {n.text}
                  </div>
                </div>
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => void deletePartyCharacterNote(partyCode, n.id)}
                    title="Delete note"
                    className="p-1 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {user && (
        <form onSubmit={(e) => void handleAdd(e)} className="flex flex-wrap items-center gap-1.5">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={1000}
            placeholder={`Add note about ${targetCharName}…`}
            className="flex-1 min-w-[160px] px-2 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-surface)]"
          />
          <button
            type="button"
            onClick={() => setVisibility((v) => (v === 'party' ? 'private' : 'party'))}
            title={
              visibility === 'private'
                ? 'Private note (only visible to you)'
                : 'Shared note (visible to everyone in the Party)'
            }
            className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold border cursor-pointer ${
              visibility === 'private'
                ? 'border-[var(--warn)] bg-[var(--warn)]/12 text-[var(--warn)]'
                : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]'
            }`}
          >
            {visibility === 'private' ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
            <span>{visibility === 'private' ? 'Private' : 'Party'}</span>
          </button>
          <button
            type="submit"
            disabled={saving || !draft.trim()}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer disabled:opacity-40"
          >
            <MessageSquarePlus className="w-3 h-3" />
            <span>{saving ? '…' : 'Add'}</span>
          </button>
        </form>
      )}
    </div>
  );
};

// ── 7. LEAVE PARTY SAFEGUARD MODAL (REVERT WEIGHTS + OPTIONAL COPY + FORGE DESIGN) ──

export const LeavePartySafeguardModal: React.FC<{
  open: boolean;
  partyName: string;
  actionLabel: string;
  borrowedItems: Array<{
    carryId: string;
    ownerName: string;
    ownerCharName: string;
    item: CharEquipmentItem;
  }>;
  onCancel: () => void;
  onConfirmLeave: (itemsToCopyPermanently: CharEquipmentItem[]) => Promise<void>;
}> = ({ open, partyName, actionLabel, borrowedItems, onCancel, onConfirmLeave }) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  React.useEffect(() => {
    if (open) setSelectedIds([]);
  }, [open]);

  if (!open) return null;

  const toggle = (key: string) => {
    setSelectedIds((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleConfirm = async () => {
    setBusy(true);
    try {
      const picked = borrowedItems
        .filter((b) => selectedIds.includes(`${b.carryId}:${b.item.id}`))
        .map((b) => b.item);
      await onConfirmLeave(picked);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[1px] flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Leave Party Safeguard"
      {...backdropDismissProps(onCancel)}
    >
      <div
        className="w-full max-w-lg border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[var(--border-strong)] bg-[var(--bg-canvas)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-sm">
            <ShieldAlert className="w-4 h-4 text-[var(--warn)]" />
            <span>{actionLabel}: {partyName}</span>
          </div>
          <button type="button" onClick={onCancel} className="p-1 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          <div className="border border-[var(--warn)]/60 bg-[var(--warn)]/10 p-2.5 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-[var(--warn)] shrink-0 mt-0.5" />
            <p className="text-[11px] leading-relaxed">
              Leaving or unlinking from <strong>{partyName}</strong> will automatically release all
              teammate carries and revert your carried weight &amp; stats back to your individual
              character baseline.
            </p>
          </div>

          {borrowedItems.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-[var(--ink-main)] flex items-center gap-1.5">
                <Copy className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>Optional: Copy Carried Teammate Items Permanently Before Leaving?</span>
              </div>
              <p className="text-[10px] text-[var(--ink-muted)]">
                Checked items will be copied onto your character sheet. If an item is a custom Forge
                design, its Forge blueprint will also be copied to your Forge Library!
              </p>
              <div className="max-h-52 overflow-y-auto space-y-1">
                {borrowedItems.map((b) => {
                  const key = `${b.carryId}:${b.item.id}`;
                  const checked = selectedIds.includes(key);
                  return (
                    <label
                      key={key}
                      className={`flex items-center justify-between gap-2 border px-2.5 py-1.5 cursor-pointer ${
                        checked
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border-line)] bg-[var(--bg-canvas)]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggle(key)}
                        />
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{b.item.name}</div>
                          <div className="text-[10px] text-[var(--ink-muted)]">
                            From {b.ownerCharName} ({b.ownerName}) · {b.item.massKg} kg
                            {b.item.sourceBuildSnapshot && (
                              <span className="ml-1 text-[var(--accent)] font-semibold">
                                · + Forge Design
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      {checked && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t border-[var(--border-line)] bg-[var(--bg-canvas)] flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] cursor-pointer"
          >
            Stay in Party
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleConfirm()}
            className="px-3.5 py-1.5 text-xs font-semibold bg-[var(--danger)] text-white cursor-pointer disabled:opacity-40"
          >
            {busy
              ? 'Cleaning Up…'
              : selectedIds.length > 0
                ? `Copy ${selectedIds.length} Item${selectedIds.length === 1 ? '' : 's'} & Leave`
                : actionLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
