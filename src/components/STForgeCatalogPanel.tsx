import React, { useMemo, useState } from 'react';
import {
  Copy,
  Cpu,
  Filter,
  Plus,
  Search,
  Shield,
  Crosshair,
  BookOpen,
} from 'lucide-react';
import {
  ST_AMMO_CALIBER_TABLES,
  ST_ARMOR_MATERIALS,
  ST_FORGE_CATALOG,
  ST_FORGE_CATEGORY_LABELS,
  ST_FORGE_SOURCE_LABELS,
  STCyberEnhanceKind,
  STForgeCategory,
  STForgeItem,
  STForgeSource,
  STSheetItemTarget,
  calcEnhancedCyberCost,
  forgeItemToCorpsEquipment,
  forgeItemToSpaceTimeEntry,
  formatSTForgeItemSpec,
} from '../data/stForgeCatalog';
import { CharEquipmentItem } from '../engine/characterMath';
import { makeStId } from '../engine/spacetimeMath';

interface STForgeCatalogPanelProps {
  spaceTimeCharName: string;
  spaceTimeLocked: boolean;
  corpsCharName: string;
  corpsLocked: boolean;
  onAddToSpaceTime: (target: STSheetItemTarget, label: string) => void;
  onAddToCorps: (item: CharEquipmentItem) => void;
  onNotify: (msg: string) => void;
}

type CatalogSubView = 'inventory' | 'ammo' | 'armor_materials' | 'cyber_custom';

const SOURCE_OPTIONS: (STForgeSource | 'ALL')[] = [
  'ALL',
  'SpaceTime',
  'Renegade Dreams',
  'TimeLords 2e',
];

const CATEGORY_OPTIONS: (STForgeCategory | 'ALL')[] = [
  'ALL',
  'firearm_prewar',
  'firearm_postwar',
  'firearm_tl_pistol',
  'firearm_tl_smg',
  'firearm_tl_civ_rifle',
  'firearm_tl_mil_rifle',
  'firearm_tl_shotgun',
  'firearm_tl_mg',
  'firearm_tl_bp',
  'firearm_tl_archaic',
  'heavy_weapon',
  'artillery',
  'grenade_explosive',
  'melee',
  'armor',
  'equipment',
  'cybernetics',
  'drug_disease',
  'vehicle',
];

export const STForgeCatalogPanel: React.FC<STForgeCatalogPanelProps> = ({
  spaceTimeCharName,
  spaceTimeLocked,
  corpsCharName,
  corpsLocked,
  onAddToSpaceTime,
  onAddToCorps,
  onNotify,
}) => {
  const [subView, setSubView] = useState<CatalogSubView>('inventory');
  const [sourceFilter, setSourceFilter] = useState<STForgeSource | 'ALL'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<STForgeCategory | 'ALL'>('ALL');
  const [search, setSearch] = useState('');
  const [minTl, setMinTl] = useState<number>(1);
  const [maxTl, setMaxTl] = useState<number>(15);
  const [ammoEraFilter, setAmmoEraFilter] = useState<'ALL' | 'Pre-War' | 'Post-War' | 'Renegade Dreams'>('ALL');

  // Cybernetic Enhanced Senses / Attributes customizer (SpaceTime p. 18)
  const [cyberTargetName, setCyberTargetName] = useState('Strength (STR)');
  const [cyberKind, setCyberKind] = useState<STCyberEnhanceKind>('attribute');
  const [cyberDelta, setCyberDelta] = useState<number>(2);
  const [cyberPastLimit, setCyberPastLimit] = useState<boolean>(false);

  const cyberResult = useMemo(
    () =>
      calcEnhancedCyberCost({
        targetName: cyberTargetName,
        kind: cyberKind,
        delta: cyberDelta,
        pastHumanLimit: cyberPastLimit,
      }),
    [cyberTargetName, cyberKind, cyberDelta, cyberPastLimit]
  );

  const sourceCounts = useMemo(() => {
    const counts: Record<STForgeSource | 'ALL', number> = {
      ALL: ST_FORGE_CATALOG.length,
      SpaceTime: 0,
      'Renegade Dreams': 0,
      'TimeLords 2e': 0,
    };
    for (const it of ST_FORGE_CATALOG) {
      counts[it.source] = (counts[it.source] || 0) + 1;
    }
    return counts;
  }, []);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ST_FORGE_CATALOG.filter((it) => {
      if (sourceFilter !== 'ALL' && it.source !== sourceFilter) return false;
      if (categoryFilter !== 'ALL' && it.category !== categoryFilter) return false;
      if (it.tl < minTl || it.tl > maxTl) return false;
      if (!q) return true;
      const hay = `${it.code} ${it.name} ${it.source} ${it.pageRef} ${it.caliber || ''} ${it.skill || ''} ${it.locations || ''} ${it.notes}`.toLowerCase();
      return hay.includes(q);
    });
  }, [sourceFilter, categoryFilter, minTl, maxTl, search]);

  const filteredAmmo = useMemo(() => {
    if (ammoEraFilter === 'ALL') return ST_AMMO_CALIBER_TABLES;
    return ST_AMMO_CALIBER_TABLES.filter((a) => a.era === ammoEraFilter);
  }, [ammoEraFilter]);

  const handleCopySpec = (it: STForgeItem) => {
    const txt = formatSTForgeItemSpec(it);
    navigator.clipboard?.writeText(txt).catch(() => {});
    onNotify(`Copied "${it.name}" stat block to clipboard.`);
  };

  const handleAddEnhancedCyber = () => {
    const cleanTarget = cyberTargetName.trim() || 'Enhanced Attribute';
    const label = `${cleanTarget} +${cyberDelta}${cyberPastLimit ? ' (Past Human Limit)' : ''}`;
    onAddToSpaceTime(
      {
        kind: 'enhancement',
        item: {
          id: makeStId('enh'),
          name: `Cybernetic: ${label}`,
          type: cyberKind === 'attribute' ? 'Enhanced Attribute' : 'Enhanced Sense',
          costCr: cyberResult.totalCostCr,
          apCost: 0,
          spCost: 0,
          notes: `SpaceTime p. 18 · ${cyberResult.formulaLabel}`,
        },
      },
      `Cybernetic: ${label}`
    );
  };

  const renderStatChips = (it: STForgeItem) => {
    const chips: { k: string; v: string }[] = [];
    if (it.caliber) chips.push({ k: 'Cal', v: it.caliber });
    if (it.dvText || it.dv !== undefined) {
      chips.push({ k: 'DV', v: it.dvText || `${it.dv}${it.dmgClass || ''}` });
    }
    if (it.rcText || it.aimRc !== undefined || it.dmgRc !== undefined) {
      chips.push({ k: 'RC', v: it.rcText || `${it.aimRc ?? '—'}/${it.dmgRc ?? '—'}` });
    }
    if (it.ia !== undefined) chips.push({ k: 'IA', v: it.ia >= 0 ? `+${it.ia}` : `${it.ia}` });
    if (it.init !== undefined) chips.push({ k: 'Init', v: it.init >= 0 ? `+${it.init}` : `${it.init}` });
    if (it.skill) chips.push({ k: 'Skill', v: it.skill });
    if (it.clip) chips.push({ k: 'Clip', v: it.clip });
    if (it.action) chips.push({ k: 'Act', v: it.action });
    if (it.rof) chips.push({ k: 'ROF', v: it.rof });
    if (it.hands) chips.push({ k: 'Hands', v: it.hands });
    if (it.avText) {
      chips.push({ k: 'AV', v: it.avText });
    } else if (it.avTotal !== undefined) {
      chips.push({
        k: 'AV',
        v: `${it.avTotal}/${it.avBlunt ?? 0}${it.isBallisticCloth ? ' (BC)' : ''}`,
      });
    } else if (it.av !== undefined) {
      chips.push({ k: 'AV', v: `${it.av}` });
    }
    if (it.bp !== undefined) chips.push({ k: 'BP', v: `${it.bp}` });
    if (it.locations) chips.push({ k: 'Loc', v: it.locations });
    if (it.speedText) chips.push({ k: 'Speed', v: it.speedText });
    if (it.capacity) chips.push({ k: 'Cap', v: it.capacity });
    if (it.rangeText) chips.push({ k: 'Range', v: it.rangeText });
    if (it.lifeText) chips.push({ k: 'Life', v: it.lifeText });
    chips.push({ k: 'Mass', v: `${it.massKg} kg` });
    chips.push({ k: 'Bulk', v: it.bulkSize });
    chips.push({ k: 'TL', v: `${it.tl}` });
    chips.push({ k: 'Cost', v: it.costText || `${it.costCr.toLocaleString()} Cr` });
    return chips;
  };

  return (
    <div className="space-y-4">
      {/* Header & Sub-View Navigation */}
      <div className="border border-[var(--border-line)] bg-[var(--bg-card)] p-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[var(--ink-main)] flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[var(--accent)]" />
              SpaceTime / TimeLords / Renegade Dreams Complete Forge Catalog
            </h2>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">
              {ST_FORGE_CATALOG.length} cataloged firearms, heavy weapons, artillery, melee, armor, gear, cybernetics, drugs, and vehicles — ready to equip on{' '}
              <span className="font-semibold text-[var(--ink-main)]">{spaceTimeCharName || 'SpaceTime Sheet'}</span> or convert to{' '}
              <span className="font-semibold text-[var(--ink-main)]">{corpsCharName || 'CORPS Sheet'}</span>.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { key: 'inventory', label: `Catalog (${ST_FORGE_CATALOG.length})`, icon: Filter },
                { key: 'ammo', label: `Ammo Caliber DV (${ST_AMMO_CALIBER_TABLES.length})`, icon: Crosshair },
                { key: 'armor_materials', label: `Armor Materials (${ST_ARMOR_MATERIALS.length})`, icon: Shield },
                { key: 'cyber_custom', label: 'Enhanced Cyber Customizer', icon: Cpu },
              ] as { key: CatalogSubView; label: string; icon: React.ComponentType<{ className?: string }> }[]
            ).map((btn) => {
              const Icon = btn.icon;
              const active = subView === btn.key;
              return (
                <button
                  key={btn.key}
                  type="button"
                  onClick={() => setSubView(btn.key)}
                  className={`px-3 py-1.5 text-xs font-medium border flex items-center gap-1.5 transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                      : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {btn.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* SUBVIEW 1: COMPLETE INVENTORY */}
      {subView === 'inventory' && (
        <div className="space-y-3">
          {/* Filters */}
          <div className="border border-[var(--border-line)] bg-[var(--bg-card)] p-3 space-y-2.5">
            <div className="flex flex-wrap gap-1.5">
              {SOURCE_OPTIONS.map((src) => {
                const active = sourceFilter === src;
                return (
                  <button
                    key={src}
                    type="button"
                    onClick={() => setSourceFilter(src)}
                    className={`px-2.5 py-1 text-xs border transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                        : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                    }`}
                  >
                    {src === 'ALL' ? 'All Books' : src} ({sourceCounts[src]})
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
              <div className="md:col-span-5 relative">
                <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, code (1M, 12F, TL-42), caliber, skill, notes..."
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div className="md:col-span-4">
                <select
                  aria-label="Category Filter"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as STForgeCategory | 'ALL')}
                  className="w-full px-2.5 py-1.5 text-xs bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
                >
                  {CATEGORY_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {ST_FORGE_CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-3 flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
                <span className="shrink-0">TL:</span>
                <input
                  type="number"
                  min={1}
                  max={15}
                  value={minTl}
                  onChange={(e) => setMinTl(Math.max(1, Math.min(15, Number(e.target.value) || 1)))}
                  className="w-14 px-1.5 py-1 text-xs font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                />
                <span>–</span>
                <input
                  type="number"
                  min={1}
                  max={15}
                  value={maxTl}
                  onChange={(e) => setMaxTl(Math.max(1, Math.min(15, Number(e.target.value) || 15)))}
                  className="w-14 px-1.5 py-1 text-xs font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                />
                <span className="ml-auto font-mono-num text-[11px] font-semibold text-[var(--ink-main)]">
                  {filteredItems.length} items
                </span>
              </div>
            </div>
          </div>

          {/* Item Cards Grid */}
          {filteredItems.length === 0 ? (
            <div className="border border-[var(--border-line)] bg-[var(--bg-card)] p-8 text-center text-xs text-[var(--ink-muted)]">
              No catalog entries match the current filters.
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-2.5">
              {filteredItems.map((it) => {
                const chips = renderStatChips(it);
                return (
                  <div
                    key={it.id}
                    className="border border-[var(--border-line)] bg-[var(--bg-card)] p-3 flex flex-col justify-between gap-2 hover:border-[var(--accent)] transition-colors"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono-num text-[10px] font-bold px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--accent)]">
                              {it.code}
                            </span>
                            <h3 className="text-xs sm:text-sm font-bold text-[var(--ink-main)] truncate">
                              {it.name}
                            </h3>
                          </div>
                          <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                            {it.source} · {it.pageRef} · {ST_FORGE_CATEGORY_LABELS[it.category]}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopySpec(it)}
                            title="Copy full stat block"
                            className="p-1.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-2 flex flex-wrap gap-1">
                        {chips.map((c, idx) => (
                          <span
                            key={`${it.id}_c_${idx}`}
                            className="inline-flex items-baseline gap-1 px-1.5 py-0.5 text-[11px] bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num"
                          >
                            <span className="text-[var(--ink-muted)] text-[10px]">{c.k}:</span>
                            <span className="text-[var(--ink-main)] font-semibold">{c.v}</span>
                          </span>
                        ))}
                      </div>

                      {it.notes && (
                        <p className="mt-2 text-[11px] text-[var(--ink-muted)] leading-snug">
                          {it.notes}
                        </p>
                      )}
                    </div>

                    <div className="pt-2 border-t border-[var(--border-line)] flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onAddToSpaceTime(forgeItemToSpaceTimeEntry(it), it.name)}
                        title={
                          spaceTimeLocked
                            ? 'SpaceTime sheet is locked — unlock to add'
                            : `Add to ${spaceTimeCharName || 'SpaceTime Sheet'}`
                        }
                        className={`px-2.5 py-1 text-[11px] font-semibold border flex items-center gap-1 cursor-pointer transition-colors ${
                          spaceTimeLocked
                            ? 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] opacity-75'
                            : 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90'
                        }`}
                      >
                        <Plus className="w-3 h-3" />
                        Add to SpaceTime / TL
                      </button>
                      <button
                        type="button"
                        onClick={() => onAddToCorps(forgeItemToCorpsEquipment(it))}
                        title={
                          corpsLocked
                            ? 'Active CORPS character sheet is locked'
                            : `Convert & add to ${corpsCharName || 'CORPS Sheet'}`
                        }
                        className={`px-2.5 py-1 text-[11px] font-medium border flex items-center gap-1 cursor-pointer transition-colors ${
                          corpsLocked
                            ? 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] opacity-75'
                            : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                        }`}
                      >
                        <Plus className="w-3 h-3" />
                        Convert → CORPS
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUBVIEW 2: PRE-WAR & POST-WAR AMMO CALIBER DV TABLES */}
      {subView === 'ammo' && (
        <div className="border border-[var(--border-line)] bg-[var(--bg-card)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[var(--ink-main)]">
                Pre-War, Post-War &amp; Renegade Dreams Ammo Caliber DV Tables (SpaceTime p. 118)
              </h3>
              <p className="text-xs text-[var(--ink-muted)]">
                Exact damage values by barrel class (Pistol, SMG/Carbine, Rifle), Damage Class, Damage RC, round mass, and cost per 100 rounds.
              </p>
            </div>
            <div className="flex flex-wrap gap-1">
              {(['ALL', 'Pre-War', 'Post-War', 'Renegade Dreams'] as const).map((era) => (
                <button
                  key={era}
                  type="button"
                  onClick={() => setAmmoEraFilter(era)}
                  className={`px-2.5 py-1 text-xs border cursor-pointer ${
                    ammoEraFilter === era
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                      : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]'
                  }`}
                >
                  {era}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-[var(--bg-surface)] text-[var(--ink-muted)] border-b border-[var(--border-line)] text-left">
                  <th className="py-2 px-2">Era</th>
                  <th className="py-2 px-2">Caliber</th>
                  <th className="py-2 px-2">Pistol DV</th>
                  <th className="py-2 px-2">SMG / Carbine DV</th>
                  <th className="py-2 px-2">Rifle DV</th>
                  <th className="py-2 px-2">Class</th>
                  <th className="py-2 px-2">Dmg RC</th>
                  <th className="py-2 px-2">Mass/Rd</th>
                  <th className="py-2 px-2">Cost / 100</th>
                  <th className="py-2 px-2">Notes</th>
                </tr>
              </thead>
              <tbody>
                {filteredAmmo.map((row, idx) => (
                  <tr
                    key={`${row.era}_${row.caliber}_${idx}`}
                    className="border-b border-[var(--border-line)] hover:bg-[var(--bg-hover)]"
                  >
                    <td className="py-1.5 px-2 text-[var(--ink-muted)] whitespace-nowrap">{row.era}</td>
                    <td className="py-1.5 px-2 font-semibold text-[var(--ink-main)] whitespace-nowrap">{row.caliber}</td>
                    <td className="py-1.5 px-2 font-mono-num">{row.pistolDv}</td>
                    <td className="py-1.5 px-2 font-mono-num">{row.smgCarbineDv}</td>
                    <td className="py-1.5 px-2 font-mono-num">{row.rifleDv}</td>
                    <td className="py-1.5 px-2 font-mono-num font-bold text-[var(--accent)]">{row.dmgClass}</td>
                    <td className="py-1.5 px-2 font-mono-num">RC{row.dmgRc}</td>
                    <td className="py-1.5 px-2 font-mono-num">{row.roundMassG} g</td>
                    <td className="py-1.5 px-2 font-mono-num">{row.costPer100Cr} Cr</td>
                    <td className="py-1.5 px-2 text-[var(--ink-muted)]">{row.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBVIEW 3: ARMOR MATERIALS TABLE */}
      {subView === 'armor_materials' && (
        <div className="border border-[var(--border-line)] bg-[var(--bg-card)] p-4 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-[var(--ink-main)]">
              Armor Materials Reference (SpaceTime p. 69)
            </h3>
            <p className="text-xs text-[var(--ink-muted)]">
              Includes Devastator, Mongo II, Cargomat, Ballistic Cloth (1/4 AV vs sharp thrust/puncture), Ceramic Plate, and Power-Armor Alloys.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-[var(--bg-surface)] text-[var(--ink-muted)] border-b border-[var(--border-line)] text-left">
                  <th className="py-2 px-2">Material</th>
                  <th className="py-2 px-2">TL</th>
                  <th className="py-2 px-2">AV / Thickness</th>
                  <th className="py-2 px-2">Blunt Ratio</th>
                  <th className="py-2 px-2">Mass / m²</th>
                  <th className="py-2 px-2">Cost / m²</th>
                  <th className="py-2 px-2">Ballistic Cloth?</th>
                  <th className="py-2 px-2">Notes</th>
                </tr>
              </thead>
              <tbody>
                {ST_ARMOR_MATERIALS.map((mat) => (
                  <tr
                    key={mat.name}
                    className="border-b border-[var(--border-line)] hover:bg-[var(--bg-hover)]"
                  >
                    <td className="py-1.5 px-2 font-semibold text-[var(--ink-main)] whitespace-nowrap">{mat.name}</td>
                    <td className="py-1.5 px-2 font-mono-num">TL{mat.tl}</td>
                    <td className="py-1.5 px-2 font-mono-num font-bold text-[var(--accent)]">
                      {mat.avPerMm}
                    </td>
                    <td className="py-1.5 px-2 font-mono-num">{mat.bluntRatio}</td>
                    <td className="py-1.5 px-2 font-mono-num">{mat.massPerM2Kg} kg</td>
                    <td className="py-1.5 px-2 font-mono-num">{mat.costPerM2Cr.toLocaleString()} Cr</td>
                    <td className="py-1.5 px-2">
                      {mat.isBallisticCloth ? (
                        <span className="text-[var(--warn)] font-semibold">Yes (¼ AV vs thrust)</span>
                      ) : (
                        <span className="text-[var(--ink-muted)]">No (Rigid/Layered)</span>
                      )}
                    </td>
                    <td className="py-1.5 px-2 text-[var(--ink-muted)]">{mat.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBVIEW 4: ENHANCED SENSES / ATTRIBUTES CYBERNETIC CUSTOMIZER */}
      {subView === 'cyber_custom' && (
        <div className="border border-[var(--border-line)] bg-[var(--bg-card)] p-4 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-[var(--ink-main)]">
              Enhanced Senses &amp; Attributes Cybernetic Customizer (SpaceTime p. 18)
            </h3>
            <p className="text-xs text-[var(--ink-muted)]">
              Formula: <span className="font-mono-num text-[var(--ink-main)]">10 KCr × Δ²</span> · Sight Perception <span className="font-mono-num">×0.5</span> · Other Senses (Hearing, Smell, Touch) <span className="font-mono-num">×0.25</span> · Pushing past normal human limits <span className="font-mono-num">×2</span>.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[var(--ink-muted)] mb-1">
                  Target Attribute or Sense
                </label>
                <input
                  type="text"
                  value={cyberTargetName}
                  onChange={(e) => setCyberTargetName(e.target.value)}
                  placeholder="e.g. Strength (STR), Sight Perception, Hearing"
                  className="w-full px-2.5 py-1.5 text-xs bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
                />
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {[
                    { label: 'STR', kind: 'attribute' as STCyberEnhanceKind, name: 'Strength (STR)' },
                    { label: 'DEX', kind: 'attribute' as STCyberEnhanceKind, name: 'Dexterity (DEX)' },
                    { label: 'CON', kind: 'attribute' as STCyberEnhanceKind, name: 'Constitution (CON)' },
                    { label: 'Sight PER', kind: 'sight_perception' as STCyberEnhanceKind, name: 'Sight Perception' },
                    { label: 'Hearing', kind: 'other_sense' as STCyberEnhanceKind, name: 'Hearing Perception' },
                    { label: 'Smell/Taste', kind: 'other_sense' as STCyberEnhanceKind, name: 'Smell/Taste Perception' },
                  ].map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        setCyberTargetName(p.name);
                        setCyberKind(p.kind);
                      }}
                      className="px-2 py-0.5 text-[11px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--ink-muted)] mb-1">
                  Enhancement Category
                </label>
                <select
                  value={cyberKind}
                  onChange={(e) => setCyberKind(e.target.value as STCyberEnhanceKind)}
                  className="w-full px-2.5 py-1.5 text-xs bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                >
                  <option value="attribute">Full Primary Attribute (×1.0)</option>
                  <option value="sight_perception">Sight Perception Only (×0.5)</option>
                  <option value="other_sense">Other Single Sense — Hearing/Smell/Touch (×0.25)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-muted)] mb-1">
                    Attribute / Sense Delta (+Δ)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    value={cyberDelta}
                    onChange={(e) => setCyberDelta(Math.max(1, Math.min(15, Number(e.target.value) || 1)))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                </div>
                <div className="flex items-end pb-1.5">
                  <label className="inline-flex items-center gap-2 text-xs text-[var(--ink-main)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cyberPastLimit}
                      onChange={(e) => setCyberPastLimit(e.target.checked)}
                    />
                    Exceeds Human Limit (×2 Cost)
                  </label>
                </div>
              </div>
            </div>

            <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold">
                  Calculated Implant Cost
                </div>
                <div className="text-2xl font-bold font-mono-num text-[var(--accent)] mt-1">
                  {cyberResult.totalCostCr.toLocaleString()} Cr
                </div>
                <div className="text-xs font-mono-num text-[var(--ink-muted)] mt-1">
                  {cyberResult.formulaLabel}
                </div>
                <div className="mt-3 text-xs text-[var(--ink-muted)] space-y-1">
                  <div>
                    Base Formula: <span className="font-mono-num text-[var(--ink-main)]">{cyberResult.baseCostCr.toLocaleString()} Cr</span>
                  </div>
                  <div>
                    Sense Multiplier: <span className="font-mono-num text-[var(--ink-main)]">×{cyberResult.kindMult}</span>
                  </div>
                  <div>
                    Human Limit Multiplier: <span className="font-mono-num text-[var(--ink-main)]">×{cyberResult.limitMult}</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleAddEnhancedCyber}
                  className="px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Cybernetic to {spaceTimeCharName || 'SpaceTime Sheet'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const txt = `**Cybernetic: ${cyberTargetName} +${cyberDelta}** (SpaceTime p. 18) · ${cyberResult.formulaLabel}`;
                    navigator.clipboard?.writeText(txt).catch(() => {});
                    onNotify('Copied cybernetic specification to clipboard.');
                  }}
                  className="px-3 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-card)] text-[var(--ink-main)] hover:border-[var(--accent)] flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy Spec
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
