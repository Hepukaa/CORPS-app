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
  getPayloadSystem,
  makeSafeId,
} from './storage';
import { parseSharedCharacterPayload } from '../components/LiveCharacterViewerModal';

export interface PartySharedItemMeta {
  sharedAcrossParty: boolean;
  holderCharId?: string;
  holderCharName?: string;
  holderUid?: string;
  holderSystem?: 'corps' | 'spacetime';
  splitPurchaseId?: string;
  monthlyCr?: number;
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

export function parsePartySharedMeta(st: PartyStashItem): PartySharedItemMeta {
  try {
    const raw = JSON.parse(st.itemJson || '{}') as Record<string, unknown>;
    const meta = raw.__partyShared;
    if (meta && typeof meta === 'object') {
      const m = meta as Record<string, unknown>;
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
          Number.isFinite(Number(m.monthlyCr)) && Number(m.monthlyCr) > 0
            ? Number(m.monthlyCr)
            : Number.isFinite(Number(raw.monthlyCr)) && Number(raw.monthlyCr) > 0
              ? Number(raw.monthlyCr)
              : undefined,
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
    const monthly = Number(raw.monthlyCr);
    return {
      sharedAcrossParty: false,
      monthlyCr: Number.isFinite(monthly) && monthly > 0 ? monthly : undefined,
    };
  } catch {
    return { sharedAcrossParty: false };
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
  const monthlyCr = Math.max(0, Number(meta.monthlyCr ?? raw.monthlyCr) || 0);

  const parts: string[] = [];
  if (dvSummary) parts.push(`DV ${dvSummary}`);
  if (rmM > 0) parts.push(`RM ${rmM}m`);
  if (rof) parts.push(`ROF ${rof}`);
  if (av > 0 || soak > 0) {
    parts.push(`AV ${av}${soak > 0 ? ` / Soak ${soak}` : ''}${bt > 0 ? ` / BT ${bt}` : ''}`);
  }
  if (monthlyCr > 0) parts.push(`${monthlyCr.toLocaleString()} Cr/mo`);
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
      const monthlyCr = Math.max(0, Number((item as { monthlyCr?: number }).monthlyCr) || 0);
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
