import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Car,
  Check,
  Coins,
  Edit3,
  Fuel,
  Package,
  Plus,
  RotateCcw,
  Search,
  Split,
  Trash2,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  CharJournalEntry,
  CharLinkedVehicle,
  CharLoanEntry,
  CorpsCharacter,
  VEHICLE_HIT_LOC_META,
} from '../engine/characterMath';
import type { SpaceTimeCharacter, STWalletTx } from '../engine/spacetimeMath';
import { CORPS_CORE_ITEMS, CorpsCoreItem } from '../data/corpsCoreItems';
import {
  PartyCollection,
  PartySharedItem,
  PartySplitPurchase,
  PartyVehicleCargoEntry,
  PartyVehicleExtraData,
  PartyVehicleKind,
  PartyVehicleRecord,
  SavedBuild,
  SharedCharacterSnapshot,
  SplitContribution,
  SplitDeliveryTarget,
  addPartyVehicle,
  createPartySplitPurchase,
  defaultPartyVehicleComponentDamage,
  deletePartySplitPurchase,
  deletePartyVehicle,
  makeSafeId,
  parsePartyVehicleExtraData,
  partySharedItemToBuild,
  updatePartyCredits,
  updatePartyVehicle,
} from '../lib/storage';
import {
  getUnifiedPartyMemberBalances,
  parseSplitContributions,
} from '../lib/partySharedGear';
import type { ParsedPartyMember } from './PartyCollaborationPanels';
import { EditableSplitFundingPanel } from './PartyStashGearHub';

/** Shared payload shape for pre-filling Split-Bill purchases from Group Vehicles or Party Stash */
export interface SplitBillPrefillDraft {
  id: string;
  itemName: string;
  totalCostCr: number;
  unitMassKg: number;
  category: string;
  notes: string;
  deliveryTarget: SplitDeliveryTarget;
  itemJson: string;
}

/** Structured vehicle draft used for direct add, Party Pool buy, or Split Bill handoff */
export interface GroupVehicleDraftPayload {
  name: string;
  kind: PartyVehicleKind;
  tl: number;
  costCr: number;
  massKg: number;
  speedSummary: string;
  armorSummary: string;
  passengers: string;
  cargoCapacityKg: number;
  fuelCurrent: number;
  fuelMax: number;
  fuelUnit: string;
  mountedWeapons: string;
  notes: string;
  sourceBuildId: string;
  sourceLabel?: string;
}

/** Returns true for CORPS Core/Expansion catalog entries that are actual vehicles or mounts (not housing/food) */
export function isCoreVehicleItem(ci: CorpsCoreItem): boolean {
  if (ci.category !== 'vehicle_lifestyle') return false;
  const lower = ci.name.toLowerCase();
  if (lower.includes('(housing)') || lower.startsWith('food:')) return false;
  return true;
}

/** Extracts rich Group Vehicle specs from a saved Vehicle Forge (VDS) build */
export function extractVehicleFromSavedBuild(build: SavedBuild): GroupVehicleDraftPayload {
  const payload = (build.payload || {}) as Record<string, unknown>;
  const speedMs =
    build.summary?.speedMs && build.summary.speedMs > 0
      ? build.summary.speedMs
      : Math.max(
          1,
          Math.round(
            (Number(payload.topSpeedKph ?? payload.maxSpeedKph ?? 100) || 100) / 3.6
          )
        );
  const topSpeedKph = Math.round(speedMs * 3.6);
  const cargoKg = Math.max(
    0,
    Math.round(Number(payload.cargoKg ?? payload.payloadKg ?? 300) || 300)
  );
  const fuelL = Math.max(
    0,
    Math.round(Number(payload.fuelL ?? payload.fuelCapacity ?? 60) || 60)
  );
  const armorSummary =
    build.summary?.avSummary ||
    build.summary?.primaryStat ||
    `VDS TL ${build.tl} Hull`;
  return {
    name: build.name || 'VDS Vehicle',
    kind: 'vehicle',
    tl: Number(build.tl) || 10,
    costCr: Math.max(0, Math.round(Number(build.summary?.costCr) || 0)),
    massKg: Math.max(0, Math.round(Number(build.summary?.massKg) || 0)),
    speedSummary: `${speedMs} m/s (${topSpeedKph} kph)`,
    armorSummary,
    passengers: String(payload.crewSummary || 'Crew'),
    cargoCapacityKg: cargoKg,
    fuelCurrent: fuelL,
    fuelMax: fuelL,
    fuelUnit: 'L',
    mountedWeapons: build.summary?.secondaryStat || build.summary?.dvSummary || '',
    notes: build.notes || `Linked from VDS build "${build.name}"`,
    sourceBuildId: build.id,
    sourceLabel: 'Vehicle Forge (VDS)',
  };
}

/** Extracts Group Vehicle specs from a CORPS Core / Expansion catalog vehicle */
export function extractVehicleFromCoreItem(ci: CorpsCoreItem): GroupVehicleDraftPayload {
  const notes = ci.notes || '';
  const isHorse = /horse/i.test(ci.name);
  const parsedTl = parseInt(String(ci.tl || '10').replace(/[^\d]/g, ''), 10) || 10;

  const speedMatch = notes.match(/Max\s+([^;,.]+(?:\([^)]+\))?)/i);
  const armorMatch = notes.match(/Armor\s+([^;]+)/i) || notes.match(/Body AV\s+([^.;]+)/i);
  const passMatch = notes.match(/(?:Pass|Crew)\s+([^;,]+)/i);
  const fuelMatch = notes.match(/Fuel\s+(\d+)\s*([a-zA-Z]+)/i);
  const cargoKgMatch = notes.match(/Cargo\s+\d+\s*\((\d+(?:\.\d+)?)\s*(kg|t)\)/i);

  let cargoCapacityKg = isHorse ? 120 : 250;
  if (cargoKgMatch) {
    const val = Number(cargoKgMatch[1]) || 0;
    cargoCapacityKg = cargoKgMatch[2].toLowerCase() === 't' ? Math.round(val * 1000) : Math.round(val);
  }
  const fuelMax = fuelMatch ? Math.max(0, parseInt(fuelMatch[1], 10) || 60) : isHorse ? 14 : 60;
  const fuelUnit = fuelMatch ? fuelMatch[2] : isHorse ? 'rations' : 'L';

  return {
    name: ci.name,
    kind: isHorse ? 'mount' : 'vehicle',
    tl: parsedTl,
    costCr: Math.max(0, Math.round(Number(ci.costCr) || 0)),
    massKg: Math.max(0, Number(ci.massKg) || 0),
    speedSummary: speedMatch ? speedMatch[1].trim() : isHorse ? '14 m/s (50 kph)' : '35 m/s (126 kph)',
    armorSummary: armorMatch
      ? armorMatch[1].trim().slice(0, 140)
      : ci.weaponAv
        ? `AV ${ci.weaponAv}`
        : 'Standard Body',
    passengers: passMatch ? passMatch[1].trim().slice(0, 100) : isHorse ? '1 Rider' : 'Driver + 3',
    cargoCapacityKg,
    fuelCurrent: fuelMax,
    fuelMax,
    fuelUnit,
    mountedWeapons: '',
    notes,
    sourceBuildId: '',
    sourceLabel: ci.source || 'CORPS Core Book',
  };
}

/** Converts a character's personal CharLinkedVehicle into a Group Vehicle draft */
export function extractVehicleFromLinkedVehicle(veh: CharLinkedVehicle): GroupVehicleDraftPayload {
  return {
    name: veh.name || 'Vehicle',
    kind: veh.kind || 'vehicle',
    tl: Number(veh.tl) || 10,
    costCr: 0,
    massKg: 0,
    speedSummary: veh.speedSummary || '',
    armorSummary: veh.armorSummary || '',
    passengers: veh.passengers || '',
    cargoCapacityKg: Math.max(0, Number(veh.cargoCapacityKg) || 0),
    fuelCurrent: Math.max(0, Number(veh.fuelCurrent) || 0),
    fuelMax: Math.max(0, Number(veh.fuelMax) || 0),
    fuelUnit: veh.fuelUnit || 'L',
    mountedWeapons: veh.mountedWeapons || '',
    notes: veh.notes || '',
    sourceBuildId: veh.sourceBuildId || '',
    sourceLabel: 'Personal Sheet Transfer',
  };
}

/** Serializes a GroupVehicleDraftPayload into SplitPurchase itemJson so deliveryTarget='vehicle' restores all specs */
export function serializeVehicleDraftForSplit(draft: GroupVehicleDraftPayload): string {
  return JSON.stringify({
    __kind: 'group_vehicle_draft',
    ...draft,
  });
}

/** Parses a SplitPurchase itemJson back into addPartyVehicle options */
export function parseVehicleDraftFromSplit(
  itemName: string,
  totalCostCr: number,
  unitMassKg: number,
  notes: string,
  itemJson: string
): GroupVehicleDraftPayload {
  try {
    const raw = JSON.parse(itemJson || '{}') as Partial<GroupVehicleDraftPayload> & {
      __kind?: string;
      summaryText?: string;
      dvSummary?: string;
    };
    if (raw.__kind === 'group_vehicle_draft') {
      return {
        name: raw.name || itemName,
        kind: raw.kind === 'mount' ? 'mount' : raw.kind === 'drone' ? 'drone' : 'vehicle',
        tl: Number(raw.tl ?? 10) || 10,
        costCr: Math.max(0, Math.round(totalCostCr || Number(raw.costCr) || 0)),
        massKg: Math.max(0, Number(unitMassKg || raw.massKg) || 0),
        speedSummary: String(raw.speedSummary || ''),
        armorSummary: String(raw.armorSummary || ''),
        passengers: String(raw.passengers || ''),
        cargoCapacityKg: Math.max(0, Number(raw.cargoCapacityKg) || 0),
        fuelCurrent: Math.max(0, Number(raw.fuelCurrent ?? raw.fuelMax ?? 60) || 0),
        fuelMax: Math.max(0, Number(raw.fuelMax ?? 60) || 0),
        fuelUnit: String(raw.fuelUnit || 'L'),
        mountedWeapons: String(raw.mountedWeapons || ''),
        notes: notes || String(raw.notes || ''),
        sourceBuildId: String(raw.sourceBuildId || ''),
        sourceLabel: String(raw.sourceLabel || 'Split Purchase'),
      };
    }
    return {
      name: itemName,
      kind: 'vehicle',
      tl: 10,
      costCr: Math.max(0, Math.round(totalCostCr || 0)),
      massKg: Math.max(0, Number(unitMassKg) || 0),
      speedSummary: '',
      armorSummary: String(raw.summaryText || ''),
      passengers: '',
      cargoCapacityKg: 250,
      fuelCurrent: 60,
      fuelMax: 60,
      fuelUnit: 'L',
      mountedWeapons: String(raw.dvSummary || ''),
      notes: notes || String(raw.notes || ''),
      sourceBuildId: '',
      sourceLabel: 'Split Purchase',
    };
  } catch {
    return {
      name: itemName,
      kind: 'vehicle',
      tl: 10,
      costCr: Math.max(0, Math.round(totalCostCr || 0)),
      massKg: Math.max(0, Number(unitMassKg) || 0),
      speedSummary: '',
      armorSummary: '',
      passengers: '',
      cargoCapacityKg: 250,
      fuelCurrent: 60,
      fuelMax: 60,
      fuelUnit: 'L',
      mountedWeapons: '',
      notes,
      sourceBuildId: '',
      sourceLabel: 'Split Purchase',
    };
  }
}

interface PartyVehiclesTabProps {
  user: User | null;
  partyMeta: PartyCollection;
  vehicles: PartyVehicleRecord[];
  members: ParsedPartyMember[];
  partyMembers?: SharedCharacterSnapshot[];
  partySplitPurchases?: PartySplitPurchase[];
  allBuilds: SavedBuild[];
  partySharedItems: PartySharedItem[];
  activeCharacter: CorpsCharacter;
  activeCharRecordId?: string | null;
  activeSpaceTimeCharacter?: SpaceTimeCharacter | null;
  activeSpaceTimeRecordId?: string | null;
  onStartSplitBill: (draft: SplitBillPrefillDraft) => void;
  onApplyJournalEntry?: (entry: CharJournalEntry) => void;
  onAddLoanToActiveCharacter?: (loan: CharLoanEntry) => void;
  onApplySpaceTimeWalletTx?: (tx: STWalletTx) => void;
  onNotify: (msg: string) => void;
  onLogActivity?: (summary: string, detail?: string) => void;
}

export const PartyVehiclesTab: React.FC<PartyVehiclesTabProps> = ({
  user,
  partyMeta,
  vehicles,
  members,
  partyMembers,
  partySplitPurchases = [],
  allBuilds,
  partySharedItems,
  activeCharacter,
  activeCharRecordId = null,
  activeSpaceTimeCharacter = null,
  activeSpaceTimeRecordId = null,
  onStartSplitBill,
  onApplyJournalEntry,
  onAddLoanToActiveCharacter,
  onApplySpaceTimeWalletTx,
  onNotify,
  onLogActivity,
}) => {
  const displayName = user?.displayName || user?.email?.split('@')[0] || 'Player';
  const [addMode, setAddMode] = useState<'vds' | 'core' | 'custom' | 'personal'>('vds');
  const [busy, setBusy] = useState(false);

  // VDS build selector
  const [selectedVdsId, setSelectedVdsId] = useState('');
  // Core vehicles search
  const [coreQuery, setCoreQuery] = useState('');
  // Personal sheet vehicle selector
  const [selectedPersonalVehId, setSelectedPersonalVehId] = useState('');

  // Custom vehicle form fields
  const [customName, setCustomName] = useState('');
  const [customKind, setCustomKind] = useState<PartyVehicleKind>('vehicle');
  const [customTl, setCustomTl] = useState('11');
  const [customCostCr, setCustomCostCr] = useState('25000');
  const [customMassKg, setCustomMassKg] = useState('1800');
  const [customSpeed, setCustomSpeed] = useState('35 m/s (126 kph)');
  const [customArmor, setCustomArmor] = useState('Body AV 6 / Glass AV 2');
  const [customPassengers, setCustomPassengers] = useState('Driver + 4');
  const [customCargoMax, setCustomCargoMax] = useState('500');
  const [customFuelMax, setCustomFuelMax] = useState('80');
  const [customFuelUnit, setCustomFuelUnit] = useState('L');
  const [customWeapons, setCustomWeapons] = useState('');
  const [customNotes, setCustomNotes] = useState('');

  // Per-vehicle inline edit, funding editor & cargo add state
  const [editingVehicleId, setEditingVehicleId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<GroupVehicleDraftPayload | null>(null);
  const [expandedFundingIds, setExpandedFundingIds] = useState<Record<string, boolean>>({});
  const [cargoInputs, setCargoInputs] = useState<
    Record<string, { name: string; qty: string; massKg: string; notes: string }>
  >({});

  const memberBalances = useMemo(() => {
    const rawSnaps = partyMembers && partyMembers.length > 0 ? partyMembers : members.map((m) => m.snap);
    return getUnifiedPartyMemberBalances(rawSnaps, {
      corpsCharId: activeCharRecordId,
      corpsChar: activeCharacter,
      stCharId: activeSpaceTimeRecordId,
      stChar: activeSpaceTimeCharacter,
    });
  }, [
    partyMembers,
    members,
    activeCharRecordId,
    activeCharacter,
    activeSpaceTimeRecordId,
    activeSpaceTimeCharacter,
  ]);

  const findLinkedVehicleSplit = (
    v: PartyVehicleRecord,
    extra: PartyVehicleExtraData
  ): PartySplitPurchase | null => {
    if (extra.splitPurchaseId) {
      const byId = partySplitPurchases.find((sp) => sp.id === extra.splitPurchaseId);
      if (byId) return byId;
    }
    const normName = v.name.trim().toLowerCase();
    return (
      partySplitPurchases.find(
        (sp) => sp.deliveryTarget === 'vehicle' && sp.itemName.trim().toLowerCase() === normName
      ) || null
    );
  };

  // Combine user's saved VDS builds + vehicle builds shared in party folders
  const vdsBuilds = useMemo(() => {
    const byId = new Map<string, { build: SavedBuild; origin: string }>();
    for (const b of allBuilds) {
      if (b.category === 'vehicle') {
        byId.set(b.id, { build: b, origin: 'My Library' });
      }
    }
    for (const it of partySharedItems) {
      if (it.kind === 'item' && it.category === 'vehicle') {
        const b = partySharedItemToBuild(it);
        if (!byId.has(b.id)) {
          byId.set(b.id, { build: b, origin: `Shared by ${it.ownerName}` });
        }
      }
    }
    return Array.from(byId.values());
  }, [allBuilds, partySharedItems]);

  const coreVehicles = useMemo(() => {
    const all = CORPS_CORE_ITEMS.filter(isCoreVehicleItem);
    const q = coreQuery.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (ci) =>
        ci.name.toLowerCase().includes(q) ||
        (ci.source || '').toLowerCase().includes(q) ||
        (ci.notes || '').toLowerCase().includes(q)
    );
  }, [coreQuery]);

  const personalVehicles = activeCharacter.linkedVehicles || [];

  const fleetStats = useMemo(() => {
    let totalCostCr = 0;
    let totalCargoCapKg = 0;
    let totalDamagedPts = 0;
    for (const v of vehicles) {
      totalCostCr += v.costCr || 0;
      totalCargoCapKg += v.cargoCapacityKg || 0;
      const extra = parsePartyVehicleExtraData(v.vehicleJson);
      totalDamagedPts += VEHICLE_HIT_LOC_META.reduce(
        (acc, m) => acc + (extra.componentDamage?.[m.key] || 0),
        0
      );
    }
    return { totalCostCr, totalCargoCapKg, totalDamagedPts };
  }, [vehicles]);

  const createVehicleDirectly = async (
    draft: GroupVehicleDraftPayload,
    paymentMode: 'free' | 'party_pool'
  ) => {
    if (!user) {
      onNotify('Sign in with Google first to add group vehicles.');
      return;
    }
    if (!draft.name.trim()) {
      onNotify('Enter a vehicle name.');
      return;
    }
    if (paymentMode === 'party_pool') {
      if (draft.costCr <= 0) {
        onNotify('Set a positive Credits cost to buy from the Party Pool, or use Add Free.');
        return;
      }
      if (partyMeta.partyCreditsCr < draft.costCr) {
        onNotify(
          `Not enough Party Credits Pool (${partyMeta.partyCreditsCr.toLocaleString()} Cr available vs ${draft.costCr.toLocaleString()} Cr needed). Try "Split Bill" so members can pool their credits!`
        );
        return;
      }
    }
    setBusy(true);
    try {
      let splitPurchaseId: string | undefined;
      if (paymentMode === 'party_pool' && draft.costCr > 0) {
        await updatePartyCredits(partyMeta.id, partyMeta.partyCreditsCr - draft.costCr);
        splitPurchaseId = await createPartySplitPurchase(user.uid, displayName, partyMeta.id, {
          itemName: draft.name.trim(),
          totalCostCr: draft.costCr,
          unitMassKg: draft.massKg,
          category: 'vehicle',
          notes: draft.notes,
          itemJson: serializeVehicleDraftForSplit(draft),
          deliveryTarget: 'vehicle',
          recipientCharId: '',
          recipientCharName: '',
          contributions: [
            {
              uid: '__party_pool__',
              charId: '__party_pool__',
              charName: 'Party Credits Pool',
              source: 'party_credits',
              amountCr: draft.costCr,
              applied: true,
            },
          ],
          status: 'settled',
        });
      }
      const extra: PartyVehicleExtraData = {
        componentDamage: defaultPartyVehicleComponentDamage(),
        assignedDriver: '',
        cargoManifest: [],
        sourceLabel: draft.sourceLabel || 'Group Fleet',
        ...(splitPurchaseId ? { splitPurchaseId } : {}),
      };
      await addPartyVehicle(user.uid, displayName, partyMeta.id, {
        ...draft,
        vehicleJson: JSON.stringify(extra),
      });
      onLogActivity?.(
        paymentMode === 'party_pool'
          ? `${displayName} bought group vehicle "${draft.name}" (${draft.costCr.toLocaleString()} Cr from Party Pool)`
          : `${displayName} added group vehicle "${draft.name}"`,
        [draft.speedSummary, draft.armorSummary].filter(Boolean).join(' · ') || undefined
      );
      onNotify(
        paymentMode === 'party_pool'
          ? `Purchased "${draft.name}" for ${draft.costCr.toLocaleString()} Cr from Party Pool and added to Group Vehicles!`
          : `Added "${draft.name}" to Group Vehicles.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not add group vehicle.');
    } finally {
      setBusy(false);
    }
  };

  const launchSplitBillForVehicle = (draft: GroupVehicleDraftPayload) => {
    if (!draft.name.trim()) {
      onNotify('Enter a vehicle name before splitting the bill.');
      return;
    }
    onStartSplitBill({
      id: makeSafeId('prefill'),
      itemName: draft.name.trim(),
      totalCostCr: Math.max(0, Math.round(draft.costCr || 0)),
      unitMassKg: Math.max(0, Number(draft.massKg) || 0),
      category: 'vehicle',
      notes: [draft.speedSummary, draft.armorSummary, draft.notes].filter(Boolean).join(' · ').slice(0, 480),
      deliveryTarget: 'vehicle',
      itemJson: serializeVehicleDraftForSplit(draft),
    });
  };

  const buildCustomDraft = (): GroupVehicleDraftPayload => ({
    name: customName.trim(),
    kind: customKind,
    tl: Math.max(0, Math.min(30, parseInt(customTl, 10) || 10)),
    costCr: Math.max(0, Math.round(Number(customCostCr) || 0)),
    massKg: Math.max(0, Number(customMassKg) || 0),
    speedSummary: customSpeed.trim(),
    armorSummary: customArmor.trim(),
    passengers: customPassengers.trim(),
    cargoCapacityKg: Math.max(0, Number(customCargoMax) || 0),
    fuelCurrent: Math.max(0, Number(customFuelMax) || 0),
    fuelMax: Math.max(0, Number(customFuelMax) || 0),
    fuelUnit: customFuelUnit.trim() || (customKind === 'mount' ? 'rations' : customKind === 'drone' ? 'hrs' : 'L'),
    mountedWeapons: customWeapons.trim(),
    notes: customNotes.trim(),
    sourceBuildId: '',
    sourceLabel: 'Custom Vehicle',
  });

  const handlePatchFuel = async (v: PartyVehicleRecord, nextFuel: number) => {
    if (!user) return;
    const clamped = Math.max(0, Math.min(v.fuelMax > 0 ? v.fuelMax : 10_000_000, Math.round(nextFuel)));
    try {
      await updatePartyVehicle(partyMeta.id, v.id, { fuelCurrent: clamped });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update fuel.');
    }
  };

  const handlePatchExtra = async (
    v: PartyVehicleRecord,
    updater: (prev: PartyVehicleExtraData) => PartyVehicleExtraData
  ) => {
    if (!user) return;
    const nextExtra = updater(parsePartyVehicleExtraData(v.vehicleJson));
    try {
      await updatePartyVehicle(partyMeta.id, v.id, {
        vehicleJson: JSON.stringify(nextExtra),
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update vehicle.');
    }
  };

  const handleAddCargoItem = async (v: PartyVehicleRecord) => {
    const inp = cargoInputs[v.id] || { name: '', qty: '1', massKg: '0', notes: '' };
    if (!inp.name.trim()) return;
    const entry: PartyVehicleCargoEntry = {
      id: makeSafeId('cg'),
      name: inp.name.trim().slice(0, 80),
      qty: Math.max(1, Math.round(Number(inp.qty) || 1)),
      massKg: Math.max(0, Number(inp.massKg) || 0),
      notes: inp.notes.trim().slice(0, 120),
    };
    await handlePatchExtra(v, (prev) => ({
      ...prev,
      cargoManifest: [...(prev.cargoManifest || []), entry],
    }));
    setCargoInputs((prev) => ({
      ...prev,
      [v.id]: { name: '', qty: '1', massKg: '0', notes: '' },
    }));
  };

  const handleRemoveCargoItem = async (v: PartyVehicleRecord, cargoId: string) => {
    await handlePatchExtra(v, (prev) => ({
      ...prev,
      cargoManifest: (prev.cargoManifest || []).filter((c) => c.id !== cargoId),
    }));
  };

  const startEditing = (v: PartyVehicleRecord) => {
    setEditingVehicleId(v.id);
    setEditDraft({
      name: v.name,
      kind: v.kind,
      tl: v.tl,
      costCr: v.costCr,
      massKg: v.massKg,
      speedSummary: v.speedSummary,
      armorSummary: v.armorSummary,
      passengers: v.passengers,
      cargoCapacityKg: v.cargoCapacityKg,
      fuelCurrent: v.fuelCurrent,
      fuelMax: v.fuelMax,
      fuelUnit: v.fuelUnit,
      mountedWeapons: v.mountedWeapons,
      notes: v.notes,
      sourceBuildId: v.sourceBuildId,
    });
  };

  const handleSaveEdit = async (v: PartyVehicleRecord) => {
    if (!editDraft || !user) return;
    setBusy(true);
    try {
      await updatePartyVehicle(partyMeta.id, v.id, {
        name: editDraft.name,
        kind: editDraft.kind,
        tl: editDraft.tl,
        costCr: editDraft.costCr,
        massKg: editDraft.massKg,
        speedSummary: editDraft.speedSummary,
        armorSummary: editDraft.armorSummary,
        passengers: editDraft.passengers,
        cargoCapacityKg: editDraft.cargoCapacityKg,
        fuelMax: editDraft.fuelMax,
        fuelCurrent: Math.min(editDraft.fuelCurrent, editDraft.fuelMax > 0 ? editDraft.fuelMax : editDraft.fuelCurrent),
        fuelUnit: editDraft.fuelUnit,
        mountedWeapons: editDraft.mountedWeapons,
        notes: editDraft.notes,
      });
      setEditingVehicleId(null);
      setEditDraft(null);
      onNotify(`Updated group vehicle "${editDraft.name}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update vehicle.');
    } finally {
      setBusy(false);
    }
  };

  const activeVdsEntry =
    vdsBuilds.find((x) => x.build.id === (selectedVdsId || vdsBuilds[0]?.build.id)) || null;
  const activeVdsDraft = activeVdsEntry ? extractVehicleFromSavedBuild(activeVdsEntry.build) : null;

  const activePersonalVeh =
    personalVehicles.find((v) => v.id === (selectedPersonalVehId || personalVehicles[0]?.id)) || null;

  return (
    <div className="space-y-3">
      {/* Fleet Summary Bar */}
      <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Car className="w-4 h-4 text-[var(--accent)]" />
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-main)]">
              Group Vehicles &amp; Party Fleet ({vehicles.length})
            </div>
            <div className="text-[10.5px] font-mono-num text-[var(--ink-muted)]">
              Fleet Value: <strong className="text-[var(--ink-main)]">{fleetStats.totalCostCr.toLocaleString()} Cr</strong>
              {' · '}Total Cargo Cap: <strong className="text-[var(--ink-main)]">{fleetStats.totalCargoCapKg.toLocaleString()} kg</strong>
              {fleetStats.totalDamagedPts > 0 && (
                <>
                  {' · '}
                  <span className="text-[var(--danger)] font-semibold">
                    {fleetStats.totalDamagedPts} Component Damage Pts
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
        <div className="text-[10.5px] font-mono-num text-[var(--ink-muted)] flex items-center gap-1.5">
          <Coins className="w-3.5 h-3.5 text-[var(--accent)]" />
          <span>
            Party Pool: <strong className="text-[var(--ink-main)]">{partyMeta.partyCreditsCr.toLocaleString()} Cr</strong>
          </span>
        </div>
      </div>

      {/* Add / Buy Group Vehicle Panel */}
      {user && (
        <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] pb-2">
            <div className="flex flex-wrap gap-1">
              {(
                [
                  ['vds', `Vehicle Forge (${vdsBuilds.length})`],
                  ['core', 'Core & Books'],
                  ['custom', 'Custom Vehicle'],
                  ['personal', `From My Sheet (${personalVehicles.length})`],
                ] as const
              ).map(([m, lbl]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setAddMode(m)}
                  className={`px-2.5 py-1 text-[11px] font-medium border cursor-pointer ${
                    addMode === m
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                      : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <span className="text-[10px] text-[var(--ink-muted)]">
              Add owned, buy from Party Pool, or Split Bill among members
            </span>
          </div>

          {/* MODE 1: VEHICLE FORGE (VDS) */}
          {addMode === 'vds' && (
            <div className="space-y-2">
              {vdsBuilds.length === 0 ? (
                <p className="text-xs text-[var(--ink-muted)]">
                  No saved Vehicle Forge builds found yet. Build one in Vehicle Forge (VDS), or use Core &amp; Books / Custom Vehicle above.
                </p>
              ) : (
                <>
                  <select
                    value={selectedVdsId || vdsBuilds[0]?.build.id || ''}
                    onChange={(e) => setSelectedVdsId(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
                  >
                    {vdsBuilds.map(({ build, origin }) => (
                      <option key={build.id} value={build.id}>
                        {build.name} (TL {build.tl} · {(build.summary?.costCr || 0).toLocaleString()} Cr · {origin})
                      </option>
                    ))}
                  </select>
                  {activeVdsDraft && (
                    <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="font-mono-num text-[var(--ink-muted)]">
                        <strong className="text-[var(--ink-main)]">{activeVdsDraft.name}</strong> ·{' '}
                        {activeVdsDraft.costCr.toLocaleString()} Cr · {activeVdsDraft.speedSummary} ·{' '}
                        {activeVdsDraft.armorSummary}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void createVehicleDirectly(activeVdsDraft, 'free')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] cursor-pointer disabled:opacity-40"
                        >
                          <Plus className="w-3 h-3" /> Add Free
                        </button>
                        {activeVdsDraft.costCr > 0 && (
                          <button
                            type="button"
                            disabled={busy || partyMeta.partyCreditsCr < activeVdsDraft.costCr}
                            onClick={() => void createVehicleDirectly(activeVdsDraft, 'party_pool')}
                            title={
                              partyMeta.partyCreditsCr < activeVdsDraft.costCr
                                ? 'Party Credits Pool has insufficient Cr — use Split Bill!'
                                : 'Deduct full price from Party Credits Pool'
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold border border-[var(--ok)]/60 bg-[var(--ok)]/10 text-[var(--ok)] cursor-pointer disabled:opacity-40"
                          >
                            <Coins className="w-3 h-3" /> Buy (Party Pool)
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => launchSplitBillForVehicle(activeVdsDraft)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer disabled:opacity-40"
                        >
                          <Split className="w-3 h-3" /> Split Bill
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* MODE 2: CORPS CORE & EXPANSION VEHICLES */}
          {addMode === 'core' && (
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={coreQuery}
                  onChange={(e) => setCoreQuery(e.target.value)}
                  placeholder="Search Core Book, Down in Flames, & Apocalypse vehicles…"
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
                />
              </div>
              <div className="max-h-56 overflow-y-auto space-y-1.5">
                {coreVehicles.map((ci) => {
                  const draft = extractVehicleFromCoreItem(ci);
                  const canAffordPool = draft.costCr > 0 && partyMeta.partyCreditsCr >= draft.costCr;
                  return (
                    <div
                      key={ci.id}
                      className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-xs text-[var(--ink-main)]">{ci.name}</span>
                          <span className="text-[10px] font-mono-num px-1.5 py-0.25 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]">
                            TL {ci.tl} · {ci.source || 'CORPS Core'}
                          </span>
                          <span className="text-[10.5px] font-mono-num font-semibold text-[var(--accent)]">
                            {draft.costCr.toLocaleString()} Cr
                          </span>
                        </div>
                        <div className="text-[10px] text-[var(--ink-muted)] truncate mt-0.5">
                          {ci.notes}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void createVehicleDirectly(draft, 'free')}
                          className="px-2 py-1 text-[10.5px] border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] cursor-pointer disabled:opacity-40"
                        >
                          + Add Free
                        </button>
                        {draft.costCr > 0 && (
                          <button
                            type="button"
                            disabled={busy || !canAffordPool}
                            onClick={() => void createVehicleDirectly(draft, 'party_pool')}
                            title={canAffordPool ? 'Buy from Party Credits Pool' : 'Insufficient Party Pool Cr'}
                            className="px-2 py-1 text-[10.5px] border border-[var(--ok)]/60 bg-[var(--ok)]/10 text-[var(--ok)] cursor-pointer disabled:opacity-40"
                          >
                            Pool Buy
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => launchSplitBillForVehicle(draft)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer disabled:opacity-40"
                        >
                          <Split className="w-3 h-3" /> Split Bill
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* MODE 3: CUSTOM VEHICLE / MOUNT / DRONE */}
          {addMode === 'custom' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="Vehicle name (e.g. Armored Van, Dropship, Patrol Boat)"
                  className="col-span-2 sm:col-span-5 px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
                />
                <select
                  value={customKind}
                  onChange={(e) => {
                    const next = e.target.value as PartyVehicleKind;
                    setCustomKind(next);
                    setCustomFuelUnit(next === 'mount' ? 'rations' : next === 'drone' ? 'hrs' : 'L');
                  }}
                  className="sm:col-span-2 px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
                >
                  <option value="vehicle">Vehicle</option>
                  <option value="mount">Mount / Beast</option>
                  <option value="drone">Drone / Robot</option>
                </select>
                <input
                  type="text"
                  inputMode="numeric"
                  value={customCostCr}
                  onChange={(e) => setCustomCostCr(e.target.value)}
                  placeholder="Cost (Cr)"
                  title="Purchase cost in Credits"
                  className="sm:col-span-2 px-2 py-1.5 text-xs font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)]"
                />
                <input
                  type="text"
                  inputMode="decimal"
                  value={customMassKg}
                  onChange={(e) => setCustomMassKg(e.target.value)}
                  placeholder="Mass (kg)"
                  title="Vehicle mass in kg"
                  className="sm:col-span-2 px-2 py-1.5 text-xs font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)]"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  value={customTl}
                  onChange={(e) => setCustomTl(e.target.value)}
                  placeholder="TL"
                  title="Tech Level"
                  className="sm:col-span-1 px-2 py-1.5 text-xs font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)]"
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  value={customSpeed}
                  onChange={(e) => setCustomSpeed(e.target.value)}
                  placeholder="Speed (e.g. 35 m/s / 126 kph)"
                  className="sm:col-span-3 px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
                />
                <input
                  type="text"
                  value={customArmor}
                  onChange={(e) => setCustomArmor(e.target.value)}
                  placeholder="Armor (e.g. Body AV 6 / Win 2)"
                  className="sm:col-span-3 px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
                />
                <input
                  type="text"
                  value={customPassengers}
                  onChange={(e) => setCustomPassengers(e.target.value)}
                  placeholder="Crew / Passengers"
                  className="sm:col-span-2 px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  value={customCargoMax}
                  onChange={(e) => setCustomCargoMax(e.target.value)}
                  placeholder="Cargo kg"
                  title="Cargo capacity (kg)"
                  className="sm:col-span-2 px-2 py-1 text-xs font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)]"
                />
                <div className="sm:col-span-2 flex gap-1">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={customFuelMax}
                    onChange={(e) => setCustomFuelMax(e.target.value)}
                    placeholder="Fuel"
                    title="Max Fuel"
                    className="w-full px-2 py-1 text-xs font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)]"
                  />
                  <input
                    type="text"
                    value={customFuelUnit}
                    onChange={(e) => setCustomFuelUnit(e.target.value)}
                    placeholder="L"
                    title="Fuel unit"
                    className="w-12 px-1.5 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={customWeapons}
                  onChange={(e) => setCustomWeapons(e.target.value)}
                  placeholder="Mounted Weapons / Hardpoints (optional)"
                  className="px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
                />
                <input
                  type="text"
                  value={customNotes}
                  onChange={(e) => setCustomNotes(e.target.value)}
                  placeholder="Notes / Handling / Comms / Sensors (optional)"
                  className="px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
                />
              </div>
              <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                <button
                  type="button"
                  disabled={busy || !customName.trim()}
                  onClick={() => {
                    const draft = buildCustomDraft();
                    void createVehicleDirectly(draft, 'free').then(() => {
                      setCustomName('');
                      setCustomWeapons('');
                      setCustomNotes('');
                    });
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer disabled:opacity-40"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Free / Owned
                </button>
                <button
                  type="button"
                  disabled={
                    busy ||
                    !customName.trim() ||
                    (Number(customCostCr) || 0) <= 0 ||
                    partyMeta.partyCreditsCr < (Number(customCostCr) || 0)
                  }
                  onClick={() => {
                    const draft = buildCustomDraft();
                    void createVehicleDirectly(draft, 'party_pool').then(() => {
                      setCustomName('');
                      setCustomWeapons('');
                      setCustomNotes('');
                    });
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border border-[var(--ok)]/60 bg-[var(--ok)]/10 text-[var(--ok)] cursor-pointer disabled:opacity-40"
                >
                  <Coins className="w-3.5 h-3.5" /> Buy (Party Pool)
                </button>
                <button
                  type="button"
                  disabled={busy || !customName.trim()}
                  onClick={() => launchSplitBillForVehicle(buildCustomDraft())}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer disabled:opacity-40"
                >
                  <Split className="w-3.5 h-3.5" /> Buy &amp; Split Bill
                </button>
              </div>
            </div>
          )}

          {/* MODE 4: FROM ACTIVE CHARACTER'S PERSONAL VEHICLES */}
          {addMode === 'personal' && (
            <div className="flex flex-wrap gap-2 items-center">
              <select
                value={selectedPersonalVehId || personalVehicles[0]?.id || ''}
                onChange={(e) => setSelectedPersonalVehId(e.target.value)}
                className="flex-1 min-w-[200px] px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
              >
                {personalVehicles.length === 0 ? (
                  <option value="">No vehicles on {activeCharacter.name || 'active sheet'}</option>
                ) : (
                  personalVehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.kind} · {v.speedSummary || 'No speed'})
                    </option>
                  ))
                )}
              </select>
              <button
                type="button"
                disabled={busy || !activePersonalVeh}
                onClick={() => {
                  if (!activePersonalVeh) return;
                  void createVehicleDirectly(extractVehicleFromLinkedVehicle(activePersonalVeh), 'free');
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" /> Share to Group Vehicles
              </button>
            </div>
          )}
        </div>
      )}

      {/* Group Vehicles Fleet List */}
      {vehicles.length === 0 ? (
        <div className="text-center text-[var(--ink-muted)] py-8 px-4 border border-dashed border-[var(--border-line)] space-y-1">
          <Car className="w-6 h-6 mx-auto opacity-50" />
          <p className="font-semibold text-[var(--ink-main)]">No Group Vehicles yet.</p>
          <p className="text-[11px]">
            Add a vehicle from Vehicle Forge, CORPS Core/Expansion books, or Custom above — or click{' '}
            <strong>Split Bill</strong> so each party member can dedicate their own Cr to buy one together.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {vehicles.map((v) => {
            const extra = parsePartyVehicleExtraData(v.vehicleJson);
            const cargoList = extra.cargoManifest || [];
            const cargoMassUsed = cargoList.reduce(
              (sum, c) => sum + Math.max(0, Number(c.massKg) || 0) * Math.max(1, Number(c.qty) || 1),
              0
            );
            const cargoOver = v.cargoCapacityKg > 0 && cargoMassUsed > v.cargoCapacityKg;
            const totalDmg = VEHICLE_HIT_LOC_META.reduce(
              (acc, m) => acc + (extra.componentDamage?.[m.key] || 0),
              0
            );
            const isEditing = editingVehicleId === v.id && editDraft !== null;
            const cargoInp = cargoInputs[v.id] || { name: '', qty: '1', massKg: '0', notes: '' };
            const linkedSplit = findLinkedVehicleSplit(v, extra);
            const splitContribs = parseSplitContributions(linkedSplit);
            const splitPaidCr = splitContribs
              .filter((c) => c.applied)
              .reduce((s, c) => s + Math.max(0, Math.round(Number(c.amountCr) || 0)), 0);
            const splitTotalCr = linkedSplit ? linkedSplit.totalCostCr : v.costCr;
            const isFundingOpen = Boolean(expandedFundingIds[v.id]);
            const paidNames = Array.from(
              new Set(splitContribs.filter((c) => c.applied).map((c) => c.charName))
            );

            return (
              <div
                key={v.id}
                className="border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3 space-y-2.5"
              >
                {/* Header Row */}
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Car className="w-4 h-4 text-[var(--accent)] shrink-0" />
                      <span className="font-bold text-sm text-[var(--ink-main)]">{v.name}</span>
                      <span className="px-1.5 py-0.5 text-[10px] uppercase font-bold border border-[var(--border-line)] bg-[var(--bg-surface)]">
                        {v.kind}
                      </span>
                      <span className="px-1.5 py-0.5 text-[10px] font-mono-num border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]">
                        TL {v.tl}
                      </span>
                      {extra.sourceLabel && (
                        <span className="px-1.5 py-0.5 text-[10px] border border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]">
                          {extra.sourceLabel}
                        </span>
                      )}
                      {v.costCr > 0 && (
                        <span className="text-[11px] font-mono-num font-semibold text-[var(--accent)]">
                          {v.costCr.toLocaleString()} Cr
                        </span>
                      )}
                      {v.massKg > 0 && (
                        <span className="text-[10.5px] font-mono-num text-[var(--ink-muted)]">
                          {v.massKg.toLocaleString()} kg
                        </span>
                      )}
                      {linkedSplit && (
                        <span
                          className={`px-1.5 py-0.5 text-[10px] font-mono-num border ${
                            splitTotalCr > 0 && splitPaidCr >= splitTotalCr
                              ? 'border-[var(--ok)]/60 bg-[var(--ok)]/10 text-[var(--ok)]'
                              : 'border-[var(--warn)]/60 bg-[var(--warn)]/10 text-[var(--warn)]'
                          }`}
                        >
                          Paid {splitPaidCr.toLocaleString()} / {splitTotalCr.toLocaleString()} Cr
                          {paidNames.length > 0 ? ` (${paidNames.join(', ')})` : ''}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-mono-num text-[var(--ink-muted)] mt-0.5">
                      {v.speedSummary || 'Speed —'} · {v.armorSummary || 'Armor —'}
                      {v.passengers ? ` · ${v.passengers}` : ''}
                      {' · '}Added by {v.addedByName}
                    </div>
                    {v.mountedWeapons && (
                      <div className="text-[11px] text-[var(--ink-main)] mt-0.5">
                        <strong>Mounts / Weapons:</strong> {v.mountedWeapons}
                      </div>
                    )}
                    {v.notes && (
                      <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">{v.notes}</div>
                    )}
                  </div>

                  {user && (
                    <div className="flex flex-wrap items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedFundingIds((prev) => ({ ...prev, [v.id]: !prev[v.id] }))
                        }
                        className={`inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-semibold border cursor-pointer ${
                          isFundingOpen
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                            : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                        }`}
                        title="Edit who paid for this vehicle, switch funding pools, refund shares, or split its cost"
                      >
                        <Split className="w-3 h-3" />
                        <span>
                          {isFundingOpen
                            ? 'Hide Funding'
                            : linkedSplit
                              ? 'Edit Funding'
                              : 'Funding / Split'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => (isEditing ? setEditingVehicleId(null) : startEditing(v))}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[10.5px] border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
                        title="Edit vehicle specs"
                      >
                        {isEditing ? <X className="w-3 h-3" /> : <Edit3 className="w-3 h-3" />}
                        <span>{isEditing ? 'Close' : 'Edit'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void deletePartyVehicle(partyMeta.id, v.id).then(() => {
                            onLogActivity?.(`${displayName} removed group vehicle "${v.name}"`);
                            onNotify(`Removed "${v.name}" from Group Vehicles.`);
                          })
                        }
                        className="p-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--danger)] hover:border-[var(--danger)] cursor-pointer"
                        title="Delete group vehicle"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Inline Editable Funding & Split Panel */}
                {isFundingOpen && (
                  <EditableSplitFundingPanel
                    user={user}
                    partyMeta={partyMeta}
                    assetName={v.name}
                    defaultTotalCostCr={v.costCr}
                    linkedSplit={linkedSplit}
                    memberBalances={memberBalances}
                    activeCharRecordId={activeCharRecordId}
                    activeSpaceTimeRecordId={activeSpaceTimeRecordId}
                    onCreateLinkedSplit={async (totalCostCr, contributions: SplitContribution[]) => {
                      if (!user) return;
                      const paidSum = contributions
                        .filter((c) => c.applied)
                        .reduce((s, c) => s + Math.max(0, Math.round(Number(c.amountCr) || 0)), 0);
                      const allPaid =
                        totalCostCr > 0 &&
                        paidSum >= totalCostCr &&
                        contributions.length > 0 &&
                        contributions.every((c) => c.applied);
                      const createdId = await createPartySplitPurchase(
                        user.uid,
                        displayName,
                        partyMeta.id,
                        {
                          itemName: v.name,
                          totalCostCr,
                          unitMassKg: v.massKg,
                          category: 'vehicle',
                          notes: v.notes,
                          itemJson: serializeVehicleDraftForSplit({
                            name: v.name,
                            kind: v.kind,
                            tl: v.tl,
                            costCr: totalCostCr,
                            massKg: v.massKg,
                            speedSummary: v.speedSummary,
                            armorSummary: v.armorSummary,
                            passengers: v.passengers,
                            cargoCapacityKg: v.cargoCapacityKg,
                            fuelCurrent: v.fuelCurrent,
                            fuelMax: v.fuelMax,
                            fuelUnit: v.fuelUnit,
                            mountedWeapons: v.mountedWeapons,
                            notes: v.notes,
                            sourceBuildId: v.sourceBuildId,
                            sourceLabel: extra.sourceLabel || 'Group Fleet',
                          }),
                          deliveryTarget: 'vehicle',
                          recipientCharId: '',
                          recipientCharName: '',
                          contributions,
                          status: allPaid ? 'settled' : 'purchased',
                        }
                      );
                      const nextExtra: PartyVehicleExtraData = {
                        ...extra,
                        splitPurchaseId: createdId,
                      };
                      await updatePartyVehicle(partyMeta.id, v.id, {
                        costCr: totalCostCr,
                        vehicleJson: JSON.stringify(nextExtra),
                      });
                    }}
                    onClearLinkedSplit={async () => {
                      if (linkedSplit) {
                        await deletePartySplitPurchase(partyMeta.id, linkedSplit.id);
                      }
                      if (extra.splitPurchaseId) {
                        const nextExtra: PartyVehicleExtraData = { ...extra };
                        delete nextExtra.splitPurchaseId;
                        await updatePartyVehicle(partyMeta.id, v.id, {
                          vehicleJson: JSON.stringify(nextExtra),
                        });
                      }
                      setExpandedFundingIds((prev) => ({ ...prev, [v.id]: false }));
                    }}
                    onApplyJournalEntry={onApplyJournalEntry}
                    onAddLoanToActiveCharacter={onAddLoanToActiveCharacter}
                    onApplySpaceTimeWalletTx={onApplySpaceTimeWalletTx}
                    onLogActivity={(_, summary, detail) => onLogActivity?.(summary, detail)}
                    onClose={() =>
                      setExpandedFundingIds((prev) => ({ ...prev, [v.id]: false }))
                    }
                    onNotify={onNotify}
                  />
                )}

                {/* Inline Specs Editor */}
                {isEditing && editDraft && (
                  <div className="border border-[var(--accent)]/50 bg-[var(--bg-surface)] p-2.5 space-y-2">
                    <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
                      <input
                        type="text"
                        value={editDraft.name}
                        onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
                        placeholder="Name"
                        className="col-span-2 px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                      />
                      <select
                        value={editDraft.kind}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, kind: e.target.value as PartyVehicleKind })
                        }
                        className="px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                      >
                        <option value="vehicle">Vehicle</option>
                        <option value="mount">Mount</option>
                        <option value="drone">Drone</option>
                      </select>
                      <input
                        type="number"
                        value={editDraft.costCr}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, costCr: Math.max(0, Number(e.target.value) || 0) })
                        }
                        placeholder="Cost Cr"
                        className="px-2 py-1 font-mono-num border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                      />
                      <input
                        type="number"
                        value={editDraft.cargoCapacityKg}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            cargoCapacityKg: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        placeholder="Cargo kg"
                        className="px-2 py-1 font-mono-num border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                      />
                      <input
                        type="number"
                        value={editDraft.fuelMax}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            fuelMax: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        placeholder="Fuel Max"
                        className="px-2 py-1 font-mono-num border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <input
                        type="text"
                        value={editDraft.speedSummary}
                        onChange={(e) => setEditDraft({ ...editDraft, speedSummary: e.target.value })}
                        placeholder="Speed"
                        className="px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                      />
                      <input
                        type="text"
                        value={editDraft.armorSummary}
                        onChange={(e) => setEditDraft({ ...editDraft, armorSummary: e.target.value })}
                        placeholder="Armor"
                        className="px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                      />
                      <input
                        type="text"
                        value={editDraft.passengers}
                        onChange={(e) => setEditDraft({ ...editDraft, passengers: e.target.value })}
                        placeholder="Crew / Passengers"
                        className="px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <input
                        type="text"
                        value={editDraft.mountedWeapons}
                        onChange={(e) => setEditDraft({ ...editDraft, mountedWeapons: e.target.value })}
                        placeholder="Mounted Weapons"
                        className="px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                      />
                      <input
                        type="text"
                        value={editDraft.notes}
                        onChange={(e) => setEditDraft({ ...editDraft, notes: e.target.value })}
                        placeholder="Notes"
                        className="px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                      />
                    </div>
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingVehicleId(null);
                          setEditDraft(null);
                        }}
                        className="px-2.5 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSaveEdit(v)}
                        className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer disabled:opacity-40"
                      >
                        <Check className="w-3 h-3" /> Save Specs
                      </button>
                    </div>
                  </div>
                )}

                {/* Driver, Fuel & Cargo Status Row */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] font-mono-num">
                  {/* Assigned Driver / Pilot */}
                  <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-1.5 flex items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[var(--ink-muted)] shrink-0">
                      <UserCheck className="w-3 h-3 text-[var(--accent)]" />
                      Pilot:
                    </span>
                    <select
                      disabled={!user}
                      value={extra.assignedDriver || ''}
                      onChange={(e) =>
                        void handlePatchExtra(v, (prev) => ({
                          ...prev,
                          assignedDriver: e.target.value,
                        }))
                      }
                      className="flex-1 min-w-0 px-1.5 py-0.5 text-[11px] border border-[var(--border-line)] bg-[var(--bg-canvas)] font-sans"
                    >
                      <option value="">Unassigned</option>
                      {members.map((m) => (
                        <option key={m.snap.id} value={m.snap.name}>
                          {m.snap.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Fuel Tracker */}
                  <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-1.5 flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1 text-[var(--ink-muted)]">
                      <Fuel className="w-3 h-3 text-amber-500" />
                      Fuel:{' '}
                      <strong className="text-[var(--ink-main)]">
                        {v.fuelCurrent}/{v.fuelMax}
                        {v.fuelUnit}
                      </strong>
                    </span>
                    {user && (
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => void handlePatchFuel(v, v.fuelCurrent - 5)}
                          className="px-1 py-0.5 text-[10px] border border-[var(--border-line)] hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          -5
                        </button>
                        <button
                          type="button"
                          onClick={() => void handlePatchFuel(v, v.fuelCurrent - 1)}
                          className="px-1 py-0.5 text-[10px] border border-[var(--border-line)] hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          -1
                        </button>
                        <button
                          type="button"
                          onClick={() => void handlePatchFuel(v, v.fuelCurrent + 1)}
                          className="px-1 py-0.5 text-[10px] border border-[var(--border-line)] hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          +1
                        </button>
                        <button
                          type="button"
                          onClick={() => void handlePatchFuel(v, v.fuelMax)}
                          className="px-1 py-0.5 text-[9px] border border-[var(--border-line)] hover:bg-[var(--bg-hover)] cursor-pointer"
                          title="Refuel to max"
                        >
                          Max
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Cargo Load Indicator */}
                  <div
                    className={`border p-1.5 flex items-center justify-between ${
                      cargoOver
                        ? 'border-red-500/60 bg-red-500/10 text-red-700 dark:text-red-300'
                        : 'border-[var(--border-line)] bg-[var(--bg-surface)]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1">
                      <Package className="w-3 h-3 text-[var(--accent)]" />
                      Cargo ({cargoList.length}):{' '}
                      <strong>{cargoMassUsed.toFixed(1)}</strong> / {v.cargoCapacityKg} kg
                    </span>
                    {cargoOver && <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
                  </div>
                </div>

                {/* CORPS pp. 71-73 Component Damage Grid */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-bold uppercase tracking-wider text-[var(--ink-muted)] flex items-center gap-1">
                      <Wrench className="w-3 h-3" />
                      Component Damage (CORPS pp. 71–73)
                    </span>
                    {totalDmg > 0 && user && (
                      <button
                        type="button"
                        onClick={() =>
                          void handlePatchExtra(v, (prev) => ({
                            ...prev,
                            componentDamage: defaultPartyVehicleComponentDamage(),
                          }))
                        }
                        className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        <RotateCcw className="w-2.5 h-2.5" /> Repair All
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1 text-[10px] font-mono-num">
                    {VEHICLE_HIT_LOC_META.map((meta) => {
                      const dmg = extra.componentDamage?.[meta.key] || 0;
                      return (
                        <div
                          key={meta.key}
                          title={`Hit Roll ${meta.roll}: ${meta.note}`}
                          className={`flex items-center justify-between px-1.5 py-1 border ${
                            dmg > 0
                              ? 'border-red-500/50 bg-red-500/10 text-red-700 dark:text-red-300'
                              : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]'
                          }`}
                        >
                          <span className="truncate">{meta.label}</span>
                          <div className="flex items-center gap-1 shrink-0">
                            {user && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handlePatchExtra(v, (prev) => ({
                                    ...prev,
                                    componentDamage: {
                                      ...defaultPartyVehicleComponentDamage(),
                                      ...(prev.componentDamage || {}),
                                      [meta.key]: Math.max(0, dmg - 1),
                                    },
                                  }))
                                }
                                className="px-1 border border-[var(--border-line)] hover:bg-[var(--bg-hover)] cursor-pointer"
                              >
                                -
                              </button>
                            )}
                            <strong className="w-4 text-center">{dmg}</strong>
                            {user && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handlePatchExtra(v, (prev) => ({
                                    ...prev,
                                    componentDamage: {
                                      ...defaultPartyVehicleComponentDamage(),
                                      ...(prev.componentDamage || {}),
                                      [meta.key]: Math.min(999, dmg + 1),
                                    },
                                  }))
                                }
                                className="px-1 border border-[var(--border-line)] hover:bg-[var(--bg-hover)] cursor-pointer"
                              >
                                +
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Vehicle Cargo Hold Manifest */}
                <div className="border-t border-[var(--border-line)] pt-2 space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                    Stowed Cargo Manifest
                  </div>
                  {cargoList.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {cargoList.map((c) => (
                        <div
                          key={c.id}
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] border border-[var(--border-line)] bg-[var(--bg-surface)]"
                        >
                          <span className="font-medium text-[var(--ink-main)]">
                            {c.name}
                            {c.qty > 1 ? ` ×${c.qty}` : ''}
                          </span>
                          <span className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                            ({(c.massKg * c.qty).toFixed(1)} kg)
                          </span>
                          {user && (
                            <button
                              type="button"
                              onClick={() => void handleRemoveCargoItem(v, c.id)}
                              className="text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                              title="Remove cargo entry"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  {user && (
                    <div className="grid grid-cols-2 sm:grid-cols-12 gap-1.5">
                      <input
                        type="text"
                        value={cargoInp.name}
                        onChange={(e) =>
                          setCargoInputs((prev) => ({
                            ...prev,
                            [v.id]: { ...cargoInp, name: e.target.value },
                          }))
                        }
                        placeholder="Stow cargo item (e.g. Ammo Crates, Medkits, Rations)"
                        className="col-span-2 sm:col-span-6 px-2 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-surface)]"
                      />
                      <input
                        type="text"
                        inputMode="numeric"
                        value={cargoInp.qty}
                        onChange={(e) =>
                          setCargoInputs((prev) => ({
                            ...prev,
                            [v.id]: { ...cargoInp, qty: e.target.value },
                          }))
                        }
                        placeholder="Qty"
                        className="sm:col-span-2 px-2 py-1 text-[11px] font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)]"
                      />
                      <input
                        type="text"
                        inputMode="decimal"
                        value={cargoInp.massKg}
                        onChange={(e) =>
                          setCargoInputs((prev) => ({
                            ...prev,
                            [v.id]: { ...cargoInp, massKg: e.target.value },
                          }))
                        }
                        placeholder="kg ea"
                        className="sm:col-span-2 px-2 py-1 text-[11px] font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)]"
                      />
                      <button
                        type="button"
                        disabled={!cargoInp.name.trim()}
                        onClick={() => void handleAddCargoItem(v)}
                        className="col-span-2 sm:col-span-2 px-2 py-1 text-[11px] font-semibold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] cursor-pointer disabled:opacity-40"
                      >
                        + Stow
                      </button>
                    </div>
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
