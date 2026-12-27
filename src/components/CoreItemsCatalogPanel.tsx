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

const HOUSING_QUALITY_MULTS = [
  { id: 'cheap', label: 'Cheap (×0.75)', short: 'Cheap', mult: 0.75 },
  { id: 'avg', label: 'Average (×1.0)', short: '', mult: 1.0 },
  { id: 'lux', label: 'Luxury (×1.5)', short: 'Luxury', mult: 1.5 },
];

const HOUSING_LOCATION_MULTS = [
  { id: 'bad', label: 'Bad Location (×0.5)', short: 'Bad Loc', mult: 0.5 },
  { id: 'avg', label: 'Average Location (×1.0)', short: '', mult: 1.0 },
  { id: 'good', label: 'Good Location (×2.0)', short: 'Good Loc', mult: 2.0 },
  { id: 'prime', label: 'Prime Location (×5.0)', short: 'Prime Loc', mult: 5.0 },
];

const FOOD_QUALITY_MULTS = [
  { id: 'cheap', label: 'Cheap (×0.75)', short: 'Cheap', mult: 0.75 },
  { id: 'avg', label: 'Average (×1.0)', short: '', mult: 1.0 },
  { id: 'lux', label: 'Luxury (×2.0)', short: 'Luxury', mult: 2.0 },
];

export const CoreItemsCatalogPanel: React.FC<CoreItemsCatalogPanelProps> = ({ onAddItem }) => {
  const [cat, setCat] = useState<CoreItemCategory | 'all'>('pistol');
  const [sourceFilter, setSourceFilter] = useState<CoreItemSource | 'all'>('all');
  const [search, setSearch] = useState('');
  const [chargeTo, setChargeTo] = useState<ChargeSource>('free');
  const [chargeMonthly, setChargeMonthly] = useState<boolean>(true);
  const [housingQualityMult, setHousingQualityMult] = useState<number>(1.0);
  const [housingLocationMult, setHousingLocationMult] = useState<number>(1.0);
  const [housingMajorCity, setHousingMajorCity] = useState<boolean>(false);
  const [foodQualityMult, setFoodQualityMult] = useState<number>(1.0);
  const [carInsuranceOnly, setCarInsuranceOnly] = useState<boolean>(false);
  const [carSports, setCarSports] = useState<boolean>(false);
  const [carBadRecord, setCarBadRecord] = useState<boolean>(false);
  const [carHighAccidentCity, setCarHighAccidentCity] = useState<boolean>(false);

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

  const computeEffectiveCosts = (
    it: CorpsCoreItem
  ): { costCr: number; monthlyCr: number; modTags: string[] } => {
    let costCr = it.costCr;
    let monthlyCr = it.monthlyCostCr || 0;
    const modTags: string[] = [];
    if (it.category === 'vehicle_lifestyle') {
      const isHousing = /apartment|townhouse|house|mansion|building/i.test(it.name);
      const isFood = /^food:/i.test(it.name) || /\bfood\b/i.test(it.name);
      const isCar = /car|vehicle|sedan/i.test(it.name);
      if (isHousing) {
        const cityMult = housingMajorCity ? 2.0 : 1.0;
        const mult = housingQualityMult * housingLocationMult * cityMult;
        costCr = Math.round(costCr * mult);
        monthlyCr = Math.round(monthlyCr * mult);
        const qTag = HOUSING_QUALITY_MULTS.find((q) => q.mult === housingQualityMult)?.short;
        const lTag = HOUSING_LOCATION_MULTS.find((l) => l.mult === housingLocationMult)?.short;
        if (qTag) modTags.push(qTag);
        if (lTag) modTags.push(lTag);
        if (housingMajorCity) modTags.push('Major City');
      } else if (isFood) {
        costCr = Math.round(costCr * foodQualityMult);
        monthlyCr = Math.round(monthlyCr * foodQualityMult);
        const fTag = FOOD_QUALITY_MULTS.find((f) => f.mult === foodQualityMult)?.short;
        if (fTag) modTags.push(fTag);
      } else if (isCar) {
        const insMult = carInsuranceOnly ? 0.25 : 1.0;
        const riskMult =
          (carSports ? 1.5 : 1.0) *
          (carBadRecord ? 1.5 : 1.0) *
          (carHighAccidentCity ? 1.5 : 1.0);
        monthlyCr = Math.round(monthlyCr * insMult * riskMult);
        if (carInsuranceOnly) modTags.push('Ins. Only');
        if (carSports) modTags.push('Sports');
        if (carBadRecord) modTags.push('Bad Record');
        if (carHighAccidentCity) modTags.push('High-Acc. City');
      }
    }
    return { costCr, monthlyCr, modTags };
  };

  const handleAdd = (it: CorpsCoreItem, equipNow: boolean) => {
    const { costCr, monthlyCr, modTags } = computeEffectiveCosts(it);
    const taggedItem: CorpsCoreItem =
      modTags.length > 0 ? { ...it, name: `${it.name} [${modTags.join(', ')}]` } : it;
    const eq = coreItemToEquipment(
      taggedItem,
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
        <div className="border border-[var(--border-line)] bg-[var(--bg-well)] p-2 space-y-2 text-[11px]">
          <div className="font-semibold text-[var(--ink-main)]">
            Housing, Food &amp; Vehicle Modifiers (CORPS p. 29)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
            <label>
              <span className="text-[10px] text-[var(--ink-muted)] block">Food Quality</span>
              <select
                value={foodQualityMult}
                onChange={(e) => setFoodQualityMult(Number(e.target.value))}
                className="w-full px-1.5 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)]"
              >
                {FOOD_QUALITY_MULTS.map((f) => (
                  <option key={f.id} value={f.mult}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="text-[10px] text-[var(--ink-muted)] block">Housing Quality</span>
              <select
                value={housingQualityMult}
                onChange={(e) => setHousingQualityMult(Number(e.target.value))}
                className="w-full px-1.5 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)]"
              >
                {HOUSING_QUALITY_MULTS.map((q) => (
                  <option key={q.id} value={q.mult}>
                    {q.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="text-[10px] text-[var(--ink-muted)] block">Housing Location</span>
              <select
                value={housingLocationMult}
                onChange={(e) => setHousingLocationMult(Number(e.target.value))}
                className="w-full px-1.5 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)]"
              >
                {HOUSING_LOCATION_MULTS.map((l) => (
                  <option key={l.id} value={l.mult}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 border-t border-[var(--border-line)]/60">
            <label className="flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={housingMajorCity}
                onChange={(e) => setHousingMajorCity(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>In/Near Major City (Housing ×2.0)</span>
            </label>
            <label className="flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={carInsuranceOnly}
                onChange={(e) => setCarInsuranceOnly(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>Car Paid Off (×0.25)</span>
            </label>
            <label className="flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={carSports}
                onChange={(e) => setCarSports(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>Sports Car (×1.5)</span>
            </label>
            <label className="flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={carBadRecord}
                onChange={(e) => setCarBadRecord(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>Bad Record (×1.5)</span>
            </label>
            <label className="flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={carHighAccidentCity}
                onChange={(e) => setCarHighAccidentCity(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>High-Acc. City (×1.5)</span>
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
            const { costCr, monthlyCr, modTags } = computeEffectiveCosts(it);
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
                    {modTags.length > 0 && (
                      <span className="text-[9.5px] font-mono-num px-1 bg-[var(--accent)]/15 border border-[var(--accent)]/40 text-[var(--accent)] font-semibold shrink-0">
                        {modTags.join(', ')}
                      </span>
                    )}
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
