import React, { useMemo, useState } from 'react';
import {
  CORPS_CORE_ITEMS,
  CORE_ITEM_CATEGORY_LABELS,
  CORE_ITEM_SOURCE_LABELS,
  CoreItemCategory,
  CoreItemSource,
  CorpsCoreItem,
  coreItemToEquipment,
  getCoreItemSource,
} from '../data/corpsCoreItems';
import {
  CHARGE_SOURCE_LABELS,
  CharEquipmentItem,
  ChargeSource,
} from '../engine/characterMath';

interface CoreItemsCatalogPanelProps {
  onAddItem: (item: CharEquipmentItem) => void;
}

const QUALITY_MULTS = [
  { id: 'cheap', label: 'Cheap (×0.75)', mult: 0.75 },
  { id: 'avg', label: 'Average (×1.0)', mult: 1.0 },
  { id: 'lux', label: 'Luxury (×1.5)', mult: 1.5 },
];

const LOCATION_MULTS = [
  { id: 'bad', label: 'Bad Area (×0.5)', mult: 0.5 },
  { id: 'avg', label: 'Average (×1.0)', mult: 1.0 },
  { id: 'good', label: 'Good Area (×2.0)', mult: 2.0 },
  { id: 'city', label: 'Major City (×2.0)', mult: 2.0 },
  { id: 'prime', label: 'Prime Real Estate (×5.0)', mult: 5.0 },
];

export const CoreItemsCatalogPanel: React.FC<CoreItemsCatalogPanelProps> = ({ onAddItem }) => {
  const [cat, setCat] = useState<CoreItemCategory | 'all'>('pistol');
  const [sourceFilter, setSourceFilter] = useState<CoreItemSource | 'all'>('all');
  const [search, setSearch] = useState('');
  const [chargeTo, setChargeTo] = useState<ChargeSource>('free');
  const [chargeMonthly, setChargeMonthly] = useState<boolean>(true);
  const [qualityMult, setQualityMult] = useState<number>(1.0);
  const [locationMult, setLocationMult] = useState<number>(1.0);
  const [carInsuranceOnly, setCarInsuranceOnly] = useState<boolean>(false);
  const [carRiskMult, setCarRiskMult] = useState<number>(1.0);

  const sourcePool = useMemo(
    () =>
      sourceFilter === 'all'
        ? CORPS_CORE_ITEMS
        : CORPS_CORE_ITEMS.filter((it) => getCoreItemSource(it) === sourceFilter),
    [sourceFilter]
  );

  const catCounts = useMemo(() => {
    const counts: Partial<Record<CoreItemCategory, number>> = {};
    for (const it of sourcePool) {
      counts[it.category] = (counts[it.category] || 0) + 1;
    }
    return counts;
  }, [sourcePool]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sourcePool.filter((it) => {
      if (cat !== 'all' && it.category !== cat) return false;
      if (!q) return true;
      return (
        it.name.toLowerCase().includes(q) ||
        (it.caliber || '').toLowerCase().includes(q) ||
        it.notes.toLowerCase().includes(q) ||
        it.category.toLowerCase().includes(q) ||
        getCoreItemSource(it).toLowerCase().includes(q)
      );
    });
  }, [sourcePool, cat, search]);

  const computeEffectiveCosts = (it: CorpsCoreItem): { costCr: number; monthlyCr: number } => {
    let costCr = it.costCr;
    let monthlyCr = it.monthlyCostCr || 0;
    if (it.category === 'vehicle_lifestyle') {
      const isHousing = /apartment|townhouse|house|mansion|building/i.test(it.name);
      const isCar = /car|vehicle|sedan/i.test(it.name);
      if (isHousing) {
        const mult = qualityMult * locationMult;
        costCr = Math.round(costCr * mult);
        monthlyCr = Math.round(monthlyCr * mult);
      } else if (isCar) {
        const insMult = carInsuranceOnly ? 0.25 : 1.0;
        monthlyCr = Math.round(monthlyCr * insMult * carRiskMult);
      }
    }
    return { costCr, monthlyCr };
  };

  const handleAdd = (it: CorpsCoreItem, equipNow: boolean) => {
    const { costCr, monthlyCr } = computeEffectiveCosts(it);
    const eq = coreItemToEquipment(
      it,
      equipNow,
      chargeTo,
      monthlyCr > 0 && chargeMonthly,
      monthlyCr,
      costCr
    );
    onAddItem(eq);
  };

  const showLifestyleMods = cat === 'vehicle_lifestyle';

  return (
    <div className="space-y-2 text-xs">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
        <select
          value={cat}
          onChange={(e) => setCat(e.target.value as CoreItemCategory | 'all')}
          className="w-full px-2 py-1 text-xs bg-[var(--bg-canvas)] border border-[var(--border-line)] font-semibold"
        >
          <option value="all">All Categories ({sourcePool.length})</option>
          {(Object.entries(CORE_ITEM_CATEGORY_LABELS) as [CoreItemCategory, string][]).map(([k, lbl]) => (
            <option key={k} value={k}>
              {lbl} ({catCounts[k] || 0})
            </option>
          ))}
        </select>
        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value as CoreItemSource | 'all')}
          className="w-full px-2 py-1 text-xs bg-[var(--bg-canvas)] border border-[var(--border-line)]"
          title="Filter by official CORPS book"
        >
          {(Object.entries(CORE_ITEM_SOURCE_LABELS) as [CoreItemSource | 'all', string][]).map(([k, lbl]) => (
            <option key={k} value={k}>
              {lbl}
            </option>
          ))}
        </select>
        <input
          type="text"
          placeholder="Search weapon, armor, caliber, gear..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full px-2 py-1 text-xs bg-[var(--bg-canvas)] border border-[var(--border-line)]"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 items-center">
        <select
          value={chargeTo}
          onChange={(e) => setChargeTo(e.target.value as ChargeSource)}
          className="w-full px-2 py-1 text-xs bg-[var(--bg-canvas)] border border-[var(--border-line)]"
          title="Upfront purchase payment pool"
        >
          {Object.entries(CHARGE_SOURCE_LABELS).map(([k, lbl]) => (
            <option key={k} value={k}>
              {lbl}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-1.5 text-[11px] px-1 cursor-pointer">
          <input
            type="checkbox"
            checked={chargeMonthly}
            onChange={(e) => setChargeMonthly(e.target.checked)}
            className="accent-[var(--accent)]"
          />
          <span>Deduct monthly upkeep from Income</span>
        </label>
      </div>

      {showLifestyleMods && (
        <div className="border border-[var(--border-line)] bg-[var(--bg-well)] p-2 space-y-1.5 text-[11px]">
          <div className="font-semibold text-[var(--ink-main)]">
            Housing &amp; Vehicle Modifiers (CORPS p. 29)
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <label>
              <span className="text-[10px] text-[var(--ink-muted)] block">Housing Quality</span>
              <select
                value={qualityMult}
                onChange={(e) => setQualityMult(Number(e.target.value))}
                className="w-full px-1.5 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)]"
              >
                {QUALITY_MULTS.map((q) => (
                  <option key={q.id} value={q.mult}>
                    {q.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="text-[10px] text-[var(--ink-muted)] block">Housing Location</span>
              <select
                value={locationMult}
                onChange={(e) => setLocationMult(Number(e.target.value))}
                className="w-full px-1.5 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)]"
              >
                {LOCATION_MULTS.map((l) => (
                  <option key={l.id} value={l.mult}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-0.5">
            <label className="flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={carInsuranceOnly}
                onChange={(e) => setCarInsuranceOnly(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>Car Paid Off (Insurance ×0.25)</span>
            </label>
            <label className="flex items-center gap-1">
              <span className="text-[10px] text-[var(--ink-muted)]">Car Risk:</span>
              <select
                value={carRiskMult}
                onChange={(e) => setCarRiskMult(Number(e.target.value))}
                className="px-1 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[10.5px]"
              >
                <option value={1.0}>Normal (×1.0)</option>
                <option value={1.5}>Sports / Bad Record (×1.5)</option>
                <option value={2.25}>Sports + Bad Record (×2.25)</option>
              </select>
            </label>
          </div>
        </div>
      )}

      <div className="text-[10.5px] font-mono-num text-[var(--ink-muted)] flex justify-between">
        <span>Showing {filtered.length} official CORPS items</span>
        <span>Core · Exp · TL · DT · DiF · Apoc</span>
      </div>

      <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
        {filtered.length === 0 ? (
          <div className="p-4 border border-dashed border-[var(--border-line)] text-center text-[var(--ink-muted)]">
            No catalog items match your filter.
          </div>
        ) : (
          filtered.map((it) => {
            const { costCr, monthlyCr } = computeEffectiveCosts(it);
            const itemSource = getCoreItemSource(it);
            const statTokens: string[] = [];
            if (it.caliber) statTokens.push(it.caliber);
            if (it.dv) statTokens.push(`DV ${it.dv}`);
            if (it.rm !== undefined) statTokens.push(`RM ${it.rm}`);
            if (it.initMod !== undefined) statTokens.push(`Init ${it.initMod >= 0 ? `+${it.initMod}` : it.initMod}`);
            if (it.rof) statTokens.push(`ROF ${it.rof}`);
            if (it.clip) statTokens.push(`Clip ${it.clip}`);
            if (it.meleeLength !== undefined) statTokens.push(`Len ${it.meleeLength}`);
            if (it.meleeSkillMod !== undefined) statTokens.push(`Sk ${it.meleeSkillMod >= 0 ? `+${it.meleeSkillMod}` : it.meleeSkillMod}`);
            if (it.damageType) statTokens.push(it.damageType);
            if (it.soak !== undefined || it.bt !== undefined) {
              statTokens.push(`AV ${it.soak ?? 0}/${it.bt ?? 0}${it.hardened ? 'H' : ''}`);
            } else if (it.weaponAv !== undefined) {
              statTokens.push(`Item AV ${it.weaponAv}`);
            }

            return (
              <div
                key={it.id}
                className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2 flex items-start justify-between gap-2 hover:border-[var(--accent)]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="font-bold text-[var(--ink-main)] truncate">{it.name}</span>
                    <span className="text-[10px] font-mono-num px-1 bg-[var(--bg-well)] border border-[var(--border-line)] text-[var(--ink-muted)] shrink-0">
                      TL{it.tl}
                    </span>
                    {itemSource !== 'Core' && (
                      <span className="text-[9.5px] font-mono-num px-1 bg-[var(--bg-well)] border border-[var(--border-line)] text-[var(--accent-sec)] shrink-0">
                        {itemSource}
                      </span>
                    )}
                    {it.jumpStability !== undefined && (
                      <span
                        className="text-[9.5px] font-mono-num px-1 bg-[var(--bg-well)] border border-[var(--border-line)] text-[var(--ink-muted)] shrink-0"
                        title="TimeLords Temporal Jump Stability Rating (1=Destroyed, 2=Minor dmg/ignites, 3=Safe if unloaded, 4=Unaffected)"
                      >
                        JS {it.jumpStability}
                      </span>
                    )}
                  </div>
                  <div className="text-[10.5px] font-mono-num text-[var(--accent)] mt-0.5 leading-snug">
                    {statTokens.join(' · ')}
                  </div>
                  <div className="text-[10px] font-mono-num text-[var(--ink-muted)] mt-0.5">
                    Sz {it.size} · {it.massKg}kg ·{' '}
                    <strong>{costCr.toLocaleString()}Cr</strong>
                    {monthlyCr > 0 ? ` + ${monthlyCr.toLocaleString()}Cr/mo` : ''}
                  </div>
                  {it.notes && (
                    <div className="text-[10px] text-[var(--ink-muted)] truncate mt-0.5" title={it.notes}>
                      {it.notes}
                    </div>
                  )}
                </div>
                <div className="flex flex-col gap-1 shrink-0">
                  {it.slot !== 'stowed' && (
                    <button
                      type="button"
                      onClick={() => handleAdd(it, true)}
                      className="px-2 py-0.5 text-[10.5px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                    >
                      + Equip
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleAdd(it, false)}
                    className="px-2 py-0.5 text-[10.5px] border border-[var(--border-line)] bg-[var(--bg-surface)] cursor-pointer hover:border-[var(--accent)]"
                  >
                    + Own
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
