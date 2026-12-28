import {
  CharEquipmentItem,
  CorpsCharacter,
  calcCharacter,
  calcItemTotalMassKg,
} from '../engine/characterMath';
import {
  STArmorItem,
  STGearItem,
  STHthWeapon,
  STRangedWeapon,
  SpaceTimeCharacter,
  calcSpaceTimeCharacter,
  getSTCarryState,
  normalizeSpaceTimeCharacter,
} from '../engine/spacetimeMath';
import {
  PartySplitPurchase,
  PartyStashItem,
  SharedCharacterSnapshot,
  SplitContribution,
  SplitFundingSource,
  getPayloadSystem,
  makeSafeId,
} from './storage';
import { parseSharedCharacterPayload } from '../components/LiveCharacterViewerModal';

export interface PartyMonthlyShareEntry {
  uid: string;
  charId: string;
  charName: string;
  source: SplitFundingSource;
  amountCr: number;
  /** Matches meta.monthlyCycle when this member paid the current month (for manual pay sources like Bank/Wallet/Pool) */
  paidCycle?: number;
}

export interface PartySharedItemMeta {
  sharedAcrossParty: boolean;
  holderCharId?: string;
  holderCharName?: string;
  holderUid?: string;
  holderSystem?: 'corps' | 'spacetime';
  splitPurchaseId?: string;
  /** Unit monthly maintenance / rent cost (Cr/month) */
  monthlyCr?: number;
  /** Current monthly billing cycle index (1, 2, 3...) for manual-payment monthly bills */
  monthlyCycle?: number;
  /** Flexible per-member monthly upkeep shares */
  monthlyShares?: PartyMonthlyShareEntry[];
  sourceSystem?: 'corps' | 'spacetime';
  itemKind?: 'equipment' | 'ranged_weapon' | 'hth_weapon' | 'armor' | 'gear';
  originOwnerCharId?: string;
  originOwnerCharName?: string;
}

export interface ParsedPartyStashStats {
  summary: string;
  monthlyCr: number;
  dvSummary: string;
  av: number;
  soak: number;
  bt: number;
  rmM: number;
  rof: string;
  rawPayload: Record<string, unknown>;
}

export interface UnifiedPartyGearRow {
  rowKey: string;
  system: 'corps' | 'spacetime';
  ownerSnap: SharedCharacterSnapshot;
  ownerCorpsChar: CorpsCharacter | null;
  ownerStChar: SpaceTimeCharacter | null;
  itemId: string;
  name: string;
  kind: 'weapon' | 'armor' | 'gear';
  stSubtype?: 'ranged_weapon' | 'hth_weapon' | 'armor' | 'gear';
  isEquipped: boolean;
  readinessLabel: string;
  massKg: number;
  costCr: number;
  monthlyCr: number;
  summary: string;
  notes: string;
  corpsItem: CharEquipmentItem | null;
  stRanged?: STRangedWeapon;
  stHth?: STHthWeapon;
  stArmor?: STArmorItem;
  stGear?: STGearItem;
}

export interface ActiveSheetOverlay {
  corpsCharId?: string | null;
  corpsChar?: CorpsCharacter | null;
  stCharId?: string | null;
  stChar?: SpaceTimeCharacter | null;
}

export interface UnifiedMemberBalance {
  snap: SharedCharacterSnapshot;
  system: 'corps' | 'spacetime';
  corpsCh: CorpsCharacter | null;
  stCh: SpaceTimeCharacter | null;
  bank: number;
  goods: number;
  income: number;
  stWallet: number;
}

function sanitizeMonthlyShares(raw: unknown): PartyMonthlyShareEntry[] {
  if (!Array.isArray(raw)) return [];
  const validSources: SplitFundingSource[] = [
    'bank',
    'goods',
    'loan',
    'income',
    'party_credits',
    'st_wallet',
  ];
  const out: PartyMonthlyShareEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const charId = typeof r.charId === 'string' ? r.charId.trim() : '';
    const uid = typeof r.uid === 'string' ? r.uid.trim() : '';
    const amountCr = Math.max(0, Math.round(Number(r.amountCr) || 0));
    if (!charId || !uid || amountCr <= 0) continue;
    const rawSrc = typeof r.source === 'string' ? (r.source as SplitFundingSource) : 'income';
    const source: SplitFundingSource = validSources.includes(rawSrc) ? rawSrc : 'income';
    const paidCycle =
      Number.isFinite(Number(r.paidCycle)) && Number(r.paidCycle) > 0
        ? Math.floor(Number(r.paidCycle))
        : undefined;
    out.push({
      uid,
      charId,
      charName: typeof r.charName === 'string' && r.charName.trim() ? r.charName.trim() : 'Member',
      source,
      amountCr,
      paidCycle,
    });
  }
  return out;
}

export function parsePartySharedMeta(st: PartyStashItem): PartySharedItemMeta {
  try {
    const raw = JSON.parse(st.itemJson || '{}') as Record<string, unknown>;
    const meta = raw.__partyShared;
    const fallbackMonthly = Number(raw.monthlyCostCr ?? raw.monthlyCr);
    if (meta && typeof meta === 'object') {
      const m = meta as Record<string, unknown>;
      const hasExplicitMonthly = m.monthlyCr !== undefined && m.monthlyCr !== null;
      const parsedMonthly = hasExplicitMonthly ? Number(m.monthlyCr) : fallbackMonthly;
      const cycleRaw = Number(m.monthlyCycle);
      const monthlyShares = sanitizeMonthlyShares(m.monthlyShares);
      return {
        sharedAcrossParty: m.sharedAcrossParty === true,
        holderCharId: typeof m.holderCharId === 'string' && m.holderCharId ? m.holderCharId : undefined,
        holderCharName:
          typeof m.holderCharName === 'string' && m.holderCharName ? m.holderCharName : undefined,
        holderUid: typeof m.holderUid === 'string' && m.holderUid ? m.holderUid : undefined,
        holderSystem:
          m.holderSystem === 'spacetime'
            ? 'spacetime'
            : m.holderSystem === 'corps'
              ? 'corps'
              : undefined,
        splitPurchaseId:
          typeof m.splitPurchaseId === 'string' && m.splitPurchaseId ? m.splitPurchaseId : undefined,
        monthlyCr:
          Number.isFinite(parsedMonthly) && parsedMonthly > 0
            ? Math.round(parsedMonthly)
            : undefined,
        monthlyCycle: Number.isFinite(cycleRaw) && cycleRaw >= 1 ? Math.floor(cycleRaw) : 1,
        monthlyShares: monthlyShares.length > 0 ? monthlyShares : undefined,
        sourceSystem:
          m.sourceSystem === 'spacetime'
            ? 'spacetime'
            : m.sourceSystem === 'corps'
              ? 'corps'
              : undefined,
        itemKind:
          m.itemKind === 'ranged_weapon' ||
          m.itemKind === 'hth_weapon' ||
          m.itemKind === 'armor' ||
          m.itemKind === 'gear' ||
          m.itemKind === 'equipment'
            ? m.itemKind
            : undefined,
        originOwnerCharId:
          typeof m.originOwnerCharId === 'string' && m.originOwnerCharId
            ? m.originOwnerCharId
            : undefined,
        originOwnerCharName:
          typeof m.originOwnerCharName === 'string' && m.originOwnerCharName
            ? m.originOwnerCharName
            : undefined,
      };
    }
    return {
      sharedAcrossParty: false,
      monthlyCr:
        Number.isFinite(fallbackMonthly) && fallbackMonthly > 0
          ? Math.round(fallbackMonthly)
          : undefined,
      monthlyCycle: 1,
    };
  } catch {
    return { sharedAcrossParty: false, monthlyCycle: 1 };
  }
}

export function withPartySharedMeta(
  itemJson: string,
  patch: Partial<PartySharedItemMeta>
): string {
  let obj: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(itemJson || '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      obj = { ...(parsed as Record<string, unknown>) };
    }
  } catch {
    obj = {};
  }
  const existing =
    obj.__partyShared && typeof obj.__partyShared === 'object'
      ? { ...(obj.__partyShared as Record<string, unknown>) }
      : {};
  const merged: Record<string, unknown> = { ...existing, ...patch };
  // Keep raw.monthlyCostCr synchronized when monthlyCr is explicitly patched
  if ('monthlyCr' in patch) {
    const cleanMo = Math.max(0, Math.round(Number(patch.monthlyCr) || 0));
    obj.monthlyCostCr = cleanMo;
    if (cleanMo <= 0) {
      merged.monthlyCr = 0;
    } else {
      merged.monthlyCr = cleanMo;
    }
  }
  // Strip undefined / empty string keys to keep Firestore payload compact
  for (const k of Object.keys(merged)) {
    if (merged[k] === undefined || merged[k] === '') {
      delete merged[k];
    }
  }
  obj.__partyShared = merged;
  return JSON.stringify(obj);
}

export function parsePartyStashEquipStats(st: PartyStashItem): ParsedPartyStashStats {
  let raw: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(st.itemJson || '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      raw = parsed as Record<string, unknown>;
    }
  } catch {
    raw = {};
  }
  const meta = parsePartySharedMeta(st);
  const dvSummary = typeof raw.dvSummary === 'string' ? raw.dvSummary.trim() : '';
  const av = Number(raw.av) || 0;
  const soak = Number(raw.soak) || 0;
  const bt = Number(raw.bt) || 0;
  const rmM = Number(raw.rmM) || 0;
  const rof = typeof raw.rof === 'string' ? raw.rof.trim() : '';
  const monthlyCr = Math.max(0, Math.round(Number(meta.monthlyCr ?? raw.monthlyCostCr ?? raw.monthlyCr) || 0));

  const parts: string[] = [];
  if (dvSummary) parts.push(`DV ${dvSummary}`);
  if (rmM > 0) parts.push(`RM ${rmM}m`);
  if (rof) parts.push(`ROF ${rof}`);
  if (av > 0 || soak > 0) {
    parts.push(`AV ${av}${soak > 0 ? ` / Soak ${soak}` : ''}${bt > 0 ? ` / BT ${bt}` : ''}`);
  }
  const summaryText =
    typeof raw.summaryText === 'string' && raw.summaryText.trim()
      ? raw.summaryText.trim()
      : st.notes?.trim() || '';
  if (parts.length === 0 && summaryText) {
    parts.push(summaryText);
  }

  return {
    summary: parts.join(' · '),
    monthlyCr,
    dvSummary,
    av,
    soak,
    bt,
    rmM,
    rof,
    rawPayload: raw,
  };
}

export function getStashItemTotalMonthlyCr(
  st: PartyStashItem,
  meta?: PartySharedItemMeta,
  stats?: ParsedPartyStashStats
): number {
  const m = meta ?? parsePartySharedMeta(st);
  const s = stats ?? parsePartyStashEquipStats(st);
  const unitMo = Math.max(0, Math.round(Number(m.monthlyCr ?? s.monthlyCr) || 0));
  const qty = Math.max(1, Math.round(Number(st.qty) || 1));
  return unitMo * qty;
}

/**
 * Total automatic CORPS Monthly Income deduction (Cr/month) for a character across all
 * Shared Party Stash items where their monthly share is funded from Monthly Income.
 */
export function getSharedMonthlyIncomeUpkeepCr(
  stash: PartyStashItem[] | undefined | null,
  charId: string | null | undefined
): number {
  if (!stash || stash.length === 0 || !charId) return 0;
  let total = 0;
  for (const st of stash) {
    const meta = parsePartySharedMeta(st);
    if (!meta.sharedAcrossParty) continue;
    const itemTotalMo = getStashItemTotalMonthlyCr(st, meta);
    if (itemTotalMo <= 0) continue;
    for (const sh of meta.monthlyShares || []) {
      if (sh.charId === charId && sh.source === 'income' && sh.amountCr > 0) {
        total += Math.round(sh.amountCr);
      }
    }
  }
  return Math.round(total);
}

export interface PartyMonthlyUpkeepSummary {
  totalMonthlyCr: number;
  incomeAutoCr: number;
  manualPaidCr: number;
  manualDueCr: number;
  unallocatedCr: number;
  itemCount: number;
  hasManualShares: boolean;
}

export function getPartyMonthlyUpkeepSummary(
  stash: PartyStashItem[] | undefined | null
): PartyMonthlyUpkeepSummary {
  let totalMonthlyCr = 0;
  let incomeAutoCr = 0;
  let manualPaidCr = 0;
  let manualDueCr = 0;
  let unallocatedCr = 0;
  let itemCount = 0;
  let hasManualShares = false;

  for (const st of stash || []) {
    const meta = parsePartySharedMeta(st);
    if (!meta.sharedAcrossParty) continue;
    const itemMo = getStashItemTotalMonthlyCr(st, meta);
    if (itemMo <= 0) continue;
    itemCount += 1;
    totalMonthlyCr += itemMo;
    const cycle = meta.monthlyCycle || 1;
    let allocated = 0;
    for (const sh of meta.monthlyShares || []) {
      if (sh.amountCr <= 0) continue;
      allocated += sh.amountCr;
      if (sh.source === 'income') {
        incomeAutoCr += sh.amountCr;
      } else {
        hasManualShares = true;
        if ((sh.paidCycle || 0) >= cycle) {
          manualPaidCr += sh.amountCr;
        } else {
          manualDueCr += sh.amountCr;
        }
      }
    }
    if (itemMo > allocated) {
      unallocatedCr += itemMo - allocated;
    }
  }

  return {
    totalMonthlyCr,
    incomeAutoCr,
    manualPaidCr,
    manualDueCr,
    unallocatedCr,
    itemCount,
    hasManualShares,
  };
}

export function getSharedPartyStashItems(stash: PartyStashItem[]): Array<{
  stash: PartyStashItem;
  meta: PartySharedItemMeta;
  stats: ParsedPartyStashStats;
}> {
  return (stash || [])
    .map((st) => ({
      stash: st,
      meta: parsePartySharedMeta(st),
      stats: parsePartyStashEquipStats(st),
    }))
    .filter((entry) => entry.meta.sharedAcrossParty);
}

/**
 * Total physical mass (kg) of Shared-Across-Party stash items currently held
 * by the specified character. Only the Current Holder bears the physical weight
 * so party encumbrance is never double-counted across multiple sheets.
 */
export function getSharedHeldMassKg(
  stash: PartyStashItem[] | undefined | null,
  charId: string | null | undefined
): number {
  if (!stash || stash.length === 0 || !charId) return 0;
  let total = 0;
  for (const st of stash) {
    const meta = parsePartySharedMeta(st);
    if (!meta.sharedAcrossParty) continue;
    if (meta.holderCharId !== charId) continue;
    const qty = Math.max(1, Math.round(Number(st.qty) || 1));
    const unitMass = Math.max(0, Number(st.unitMassKg) || 0);
    total += unitMass * qty;
  }
  return Math.round(total * 100) / 100;
}

export function parseSplitContributions(sp: PartySplitPurchase | undefined | null): SplitContribution[] {
  if (!sp) return [];
  try {
    const parsed = JSON.parse(sp.contributionsJson || '[]');
    return Array.isArray(parsed) ? (parsed as SplitContribution[]) : [];
  } catch {
    return [];
  }
}

export function findLinkedSplitPurchase(
  st: PartyStashItem,
  splitPurchases: PartySplitPurchase[]
): PartySplitPurchase | null {
  const meta = parsePartySharedMeta(st);
  if (meta.splitPurchaseId) {
    const direct = splitPurchases.find((p) => p.id === meta.splitPurchaseId);
    if (direct) return direct;
  }
  // Fallback match by stashItemId stored inside split purchase itemJson
  for (const sp of splitPurchases) {
    try {
      const raw = JSON.parse(sp.itemJson || '{}') as Record<string, unknown>;
      const spMeta = raw.__partyShared as Record<string, unknown> | undefined;
      if (spMeta?.stashItemId === st.id) return sp;
    } catch {
      // ignore
    }
  }
  return null;
}

export function buildStashPayloadFromUnifiedGear(
  row: UnifiedPartyGearRow,
  sharedMeta: Partial<PartySharedItemMeta>
): {
  name: string;
  unitCostCr: number;
  unitMassKg: number;
  category: string;
  notes: string;
  itemJson: string;
} {
  if (row.corpsItem) {
    const copy: CharEquipmentItem = {
      ...row.corpsItem,
      chargeTo: 'free',
      imageData: '',
    };
    const itemJson = withPartySharedMeta(JSON.stringify(copy), {
      sourceSystem: 'corps',
      itemKind: 'equipment',
      monthlyCr: row.monthlyCr > 0 ? row.monthlyCr : undefined,
      ...sharedMeta,
    });
    return {
      name: row.name,
      unitCostCr: row.costCr,
      unitMassKg: row.massKg,
      category: row.corpsItem.slot || row.kind,
      notes: (row.notes || row.summary || '').slice(0, 480),
      itemJson,
    };
  }

  // SpaceTime weapon / armor / gear normalized into a dual-compatible stash payload
  const baseEquip: CharEquipmentItem = {
    id: makeSafeId('eq'),
    name: row.name,
    summaryText: row.summary || row.notes || '',
    size: 1,
    massKg: row.massKg,
    costCr: row.costCr,
    equipped: row.isEquipped,
    slot: row.kind === 'weapon' ? 'weapon_hand' : row.kind === 'armor' ? 'torso' : 'carried',
    av: row.stArmor ? Number(row.stArmor.avTotal) || 0 : 0,
    soak: 0,
    bt: 0,
    avPer10mm: 0,
    avPer1mm: 0,
    armorMm: 0,
    volMult: 1,
    dvSummary: row.stRanged
      ? `${row.stRanged.dv} ${row.stRanged.dmgClass || ''}`.trim()
      : row.stHth
        ? `${row.stHth.dv} ${row.stHth.dmgClass || ''}`.trim()
        : '',
    rmM: 0,
    rof: row.stRanged?.act || '',
    initMod: row.stRanged ? Number(row.stRanged.init) || 0 : row.stHth ? Number(row.stHth.init) || 0 : 0,
    imageData: '',
    notes: row.notes || row.summary || '',
    chargeTo: 'free',
  };

  const payloadWithSt = {
    ...baseEquip,
    __stSource: row.stRanged || row.stHth || row.stArmor || row.stGear || null,
  };
  const itemJson = withPartySharedMeta(JSON.stringify(payloadWithSt), {
    sourceSystem: 'spacetime',
    itemKind: row.stSubtype || 'gear',
    ...sharedMeta,
  });

  return {
    name: row.name,
    unitCostCr: row.costCr,
    unitMassKg: row.massKg,
    category: row.kind,
    notes: (row.notes || row.summary || '').slice(0, 480),
    itemJson,
  };
}

/**
 * Extracts EVERY equipped, carried, and stowed gear item across ALL linked
 * CORPS and SpaceTime party members, optionally overlaying the current user's
 * live unsaved sheet edits so newly added/stowed gear shows up immediately.
 */
export function extractUnifiedPartyMemberGear(
  members: SharedCharacterSnapshot[],
  overlay?: ActiveSheetOverlay
): UnifiedPartyGearRow[] {
  const rows: UnifiedPartyGearRow[] = [];

  for (const snap of members) {
    const sys = getPayloadSystem(snap.payloadJson);
    if (sys === 'spacetime') {
      let stCh: SpaceTimeCharacter;
      if (overlay?.stCharId && overlay.stChar && snap.id === overlay.stCharId) {
        stCh = overlay.stChar;
      } else {
        try {
          stCh = normalizeSpaceTimeCharacter(JSON.parse(snap.payloadJson || '{}'));
        } catch {
          stCh = normalizeSpaceTimeCharacter({});
        }
      }

      for (const w of stCh.rangedWeapons || []) {
        const carry = getSTCarryState(w);
        const isEq = carry !== 'stowed';
        const spareMags = Math.max(0, Math.round(Number(w.spareMags) || 0));
        const massKg =
          Math.round(((Number(w.massKg) || 0) + spareMags * (Number(w.clipMassKg) || 0)) * 100) /
          100;
        const summary = [
          w.caliber ? `${w.caliber}` : '',
          `DV ${w.dv}${w.dmgClass ? ` ${w.dmgClass}` : ''}`,
          w.shots > 0 ? `${w.loaded}/${w.shots} rds` : '',
          `TL ${w.tl}`,
        ]
          .filter(Boolean)
          .join(' · ');
        rows.push({
          rowKey: `${snap.id}:st_rng:${w.id}`,
          system: 'spacetime',
          ownerSnap: snap,
          ownerCorpsChar: null,
          ownerStChar: stCh,
          itemId: w.id,
          name: w.name || 'Unnamed Ranged Weapon',
          kind: 'weapon',
          stSubtype: 'ranged_weapon',
          isEquipped: isEq,
          readinessLabel: carry === 'equipped' ? 'ready' : carry,
          massKg,
          costCr: Math.max(0, Number(w.costCr) || 0),
          monthlyCr: 0,
          summary,
          notes: w.notes || '',
          corpsItem: null,
          stRanged: w,
        });
      }

      for (const w of stCh.hthWeapons || []) {
        const carry = getSTCarryState(w);
        const isEq = carry !== 'stowed';
        const summary = [
          `DV ${w.dv}${w.dmgClass ? ` ${w.dmgClass}` : ''}`,
          w.init ? `Init ${w.init >= 0 ? `+${w.init}` : w.init}` : '',
          `TL ${w.tl}`,
        ]
          .filter(Boolean)
          .join(' · ');
        rows.push({
          rowKey: `${snap.id}:st_hth:${w.id}`,
          system: 'spacetime',
          ownerSnap: snap,
          ownerCorpsChar: null,
          ownerStChar: stCh,
          itemId: w.id,
          name: w.name || 'Unnamed Melee Weapon',
          kind: 'weapon',
          stSubtype: 'hth_weapon',
          isEquipped: isEq,
          readinessLabel: carry === 'equipped' ? 'ready' : carry,
          massKg: Math.round((Number(w.massKg) || 0) * 100) / 100,
          costCr: Math.max(0, Number(w.costCr) || 0),
          monthlyCr: 0,
          summary,
          notes: w.notes || '',
          corpsItem: null,
          stHth: w,
        });
      }

      for (const a of stCh.armors || []) {
        const carry = getSTCarryState(a);
        const isEq = carry !== 'stowed';
        const summary = [
          `AV ${a.avTotal}/${a.avBlunt}`,
          a.locations ? a.locations : '',
          `TL ${a.tl}`,
        ]
          .filter(Boolean)
          .join(' · ');
        rows.push({
          rowKey: `${snap.id}:st_arm:${a.id}`,
          system: 'spacetime',
          ownerSnap: snap,
          ownerCorpsChar: null,
          ownerStChar: stCh,
          itemId: a.id,
          name: a.name || 'Unnamed Armor',
          kind: 'armor',
          stSubtype: 'armor',
          isEquipped: isEq,
          readinessLabel: carry === 'equipped' ? 'worn' : carry,
          massKg: Math.round((Number(a.massKg) || 0) * 100) / 100,
          costCr: Math.max(0, Number(a.costCr) || 0),
          monthlyCr: 0,
          summary,
          notes: a.notes || '',
          corpsItem: null,
          stArmor: a,
        });
      }

      for (const g of stCh.equipment || []) {
        const carry = getSTCarryState(g);
        const isEq = carry !== 'stowed';
        const summary = [g.tl ? `TL ${g.tl}` : '', g.notes || ''].filter(Boolean).join(' · ');
        rows.push({
          rowKey: `${snap.id}:st_gear:${g.id}`,
          system: 'spacetime',
          ownerSnap: snap,
          ownerCorpsChar: null,
          ownerStChar: stCh,
          itemId: g.id,
          name: g.name || 'Unnamed Gear',
          kind: 'gear',
          stSubtype: 'gear',
          isEquipped: isEq,
          readinessLabel: carry === 'equipped' ? 'carried' : carry,
          massKg: Math.round((Number(g.massKg) || 0) * 100) / 100,
          costCr: Math.max(0, Number(g.costCr) || 0),
          monthlyCr: 0,
          summary,
          notes: g.notes || '',
          corpsItem: null,
          stGear: g,
        });
      }
      continue;
    }

    // CORPS character
    const corpsCh =
      overlay?.corpsCharId && overlay.corpsChar && snap.id === overlay.corpsCharId
        ? overlay.corpsChar
        : parseSharedCharacterPayload(snap);

    for (const item of corpsCh.equipment || []) {
      const isEq = Boolean(item.equipped && item.slot !== 'stowed');
      const kind: 'weapon' | 'armor' | 'gear' =
        item.slot === 'weapon_hand' || Boolean(item.dvSummary || item.dvFormula)
          ? 'weapon'
          : item.slot === 'torso' ||
              item.slot === 'full_suit' ||
              item.slot === 'head' ||
              (Number(item.av) || 0) > 0 ||
              (Number(item.soak) || 0) > 0
            ? 'armor'
            : 'gear';
      const monthlyCr = Math.max(
        0,
        Math.round(Number(item.monthlyCostCr ?? (item as { monthlyCr?: number }).monthlyCr) || 0)
      );
      const summaryParts: string[] = [];
      if (item.dvSummary) summaryParts.push(`DV ${item.dvSummary}`);
      if ((Number(item.rmM) || 0) > 0) summaryParts.push(`RM ${item.rmM}m`);
      if ((Number(item.av) || 0) > 0 || (Number(item.soak) || 0) > 0) {
        summaryParts.push(
          `AV ${item.av || 0}${item.soak ? ` / Soak ${item.soak}` : ''}${item.bt ? ` / BT ${item.bt}` : ''}`
        );
      }
      if (monthlyCr > 0) summaryParts.push(`${monthlyCr.toLocaleString()} Cr/mo`);
      if (summaryParts.length === 0 && item.summaryText) summaryParts.push(item.summaryText);

      rows.push({
        rowKey: `${snap.id}:corps:${item.id}`,
        system: 'corps',
        ownerSnap: snap,
        ownerCorpsChar: corpsCh,
        ownerStChar: null,
        itemId: item.id,
        name: item.name || 'Unnamed Item',
        kind,
        isEquipped: isEq,
        readinessLabel: isEq ? item.slot || 'carried' : 'stowed',
        massKg: Math.round(calcItemTotalMassKg(item) * 100) / 100,
        costCr: Math.max(0, Number(item.costCr) || 0),
        monthlyCr,
        summary: summaryParts.join(' · '),
        notes: item.notes || '',
        corpsItem: item,
      });
    }
  }

  return rows;
}

/**
 * Computes financial balances for every party member across BOTH CORPS and SpaceTime
 * so players from either system can split-pay for shared items.
 */
export function getUnifiedPartyMemberBalances(
  members: SharedCharacterSnapshot[],
  overlay?: ActiveSheetOverlay
): UnifiedMemberBalance[] {
  return members.map((snap) => {
    const sys = getPayloadSystem(snap.payloadJson);
    if (sys === 'spacetime') {
      let stCh: SpaceTimeCharacter;
      if (overlay?.stCharId && overlay.stChar && snap.id === overlay.stCharId) {
        stCh = overlay.stChar;
      } else {
        try {
          stCh = normalizeSpaceTimeCharacter(JSON.parse(snap.payloadJson || '{}'));
        } catch {
          stCh = normalizeSpaceTimeCharacter({});
        }
      }
      const d = calcSpaceTimeCharacter(stCh);
      return {
        snap,
        system: 'spacetime',
        corpsCh: null,
        stCh,
        bank: 0,
        goods: 0,
        income: 0,
        stWallet: Math.round(d.remainingCreditsCr || 0),
      };
    }
    const corpsCh =
      overlay?.corpsCharId && overlay.corpsChar && snap.id === overlay.corpsCharId
        ? overlay.corpsChar
        : parseSharedCharacterPayload(snap);
    const d = calcCharacter(corpsCh);
    return {
      snap,
      system: 'corps',
      corpsCh,
      stCh: null,
      bank: d.inTheBankCr,
      goods: d.materialGoodsCr,
      income: d.monthlyIncomeCr,
      stWallet: 0,
    };
  });
}
