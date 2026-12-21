import React, { useMemo, useState } from 'react';
import { Calculator, Check, Shield, X } from 'lucide-react';
import {
  ARMOR_AREA_PRESETS,
  ARMOR_THICKNESS_PRESETS,
  BreakingConstructionType,
  calcArmorClothingSize,
  calcBoxGearSize,
  calcBreakingEffectiveSize,
  calcConcealmentSizeCheck,
  calcContainerSize,
  calcCylinderGearSize,
  calcDirectVolumeSize,
  calcShieldDualSize,
  calcWeaponCorpsSize,
} from '../engine/itemSizeMath';
import { CompactNumInput } from './FormFields';
import { backdropDismissProps } from '../utils/modalBackdrop';

type SizeCalcTab = 'gear' | 'container' | 'armor' | 'shield' | 'weapon';

interface ItemSizeCalcModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: SizeCalcTab;
  initialMassKg?: number;
  initialLengthCm?: number;
  itemLabel?: string;
  onApplySize?: (result: {
    size: number;
    internalCapacitySize?: number;
    materialSize?: number;
    note?: string;
  }) => void;
}

export const ItemSizeCalcModal: React.FC<ItemSizeCalcModalProps> = ({
  open,
  onClose,
  initialTab = 'gear',
  initialMassKg,
  initialLengthCm,
  itemLabel,
  onApplySize,
}) => {
  const [tab, setTab] = useState<SizeCalcTab>(initialTab);

  // Route 1A: General Gear
  const [gearShape, setGearShape] = useState<'box' | 'cylinder' | 'direct'>('box');
  const [boxL, setBoxL] = useState<number>(initialLengthCm || 25);
  const [boxW, setBoxW] = useState<number>(15);
  const [boxH, setBoxH] = useState<number>(10);
  const [cylR, setCylR] = useState<number>(5);
  const [cylH, setCylH] = useState<number>(22);
  const [directLiters, setDirectLiters] = useState<number>(2);

  // Route 1B: Container
  const [contMode, setContMode] = useState<'box' | 'direct'>('direct');
  const [contL, setContL] = useState<number>(50);
  const [contW, setContW] = useState<number>(30);
  const [contH, setContH] = useState<number>(20);
  const [contLiters, setContLiters] = useState<number>(30);

  // Route 1C: Armor & Clothing
  const [armorMode, setArmorMode] = useState<'area_thickness' | 'folded_density'>('area_thickness');
  const [armorAreaM2, setArmorAreaM2] = useState<number>(0.6);
  const [armorThickMm, setArmorThickMm] = useState<number>(10);
  const [clothMassKg, setClothMassKg] = useState<number>(initialMassKg || 1.2);
  const [clothDensity, setClothDensity] = useState<number>(0.175);

  // Route 1D: Shield
  const [shieldAreaM2, setShieldAreaM2] = useState<number>(0.55);
  const [shieldThickMm, setShieldThickMm] = useState<number>(12);
  const [shieldL, setShieldL] = useState<number>(90);
  const [shieldW, setShieldW] = useState<number>(60);
  const [shieldD, setShieldD] = useState<number>(8);
  const [shieldApplyMode, setShieldApplyMode] = useState<'packing' | 'material'>('packing');

  // Route 2: Weapon (3G3 -> CORPS)
  const [wpnLenCm, setWpnLenCm] = useState<number>(initialLengthCm || 20);
  const [wpnMassKg, setWpnMassKg] = useState<number>(initialMassKg || 1.0);
  const [extMag, setExtMag] = useState(false);
  const [drumMag, setDrumMag] = useState(false);
  const [fold2H, setFold2H] = useState(false);
  const [unfold1H, setUnfold1H] = useState(false);

  // Route 3: Derived Rules (Breaking Things + Concealment)
  const [construction, setConstruction] = useState<BreakingConstructionType>('normal');
  const [isPlasticFirearm, setIsPlasticFirearm] = useState(false);
  const [isRigidItem, setIsRigidItem] = useState(true);
  const [maxGarmentDimCm, setMaxGarmentDimCm] = useState<number>(45);

  const gearRes = useMemo(() => {
    if (gearShape === 'box') return calcBoxGearSize(boxL, boxW, boxH);
    if (gearShape === 'cylinder') return calcCylinderGearSize(cylR, cylH);
    return calcDirectVolumeSize(directLiters);
  }, [gearShape, boxL, boxW, boxH, cylR, cylH, directLiters]);

  const containerRes = useMemo(() => {
    const volL = contMode === 'box' ? (contL * contW * contH) / 1000 : contLiters;
    return calcContainerSize(volL);
  }, [contMode, contL, contW, contH, contLiters]);

  const armorRes = useMemo(
    () =>
      calcArmorClothingSize({
        mode: armorMode,
        areaM2: armorAreaM2,
        thicknessMm: armorThickMm,
        massKg: clothMassKg,
        packingDensityKgPerL: clothDensity,
      }),
    [armorMode, armorAreaM2, armorThickMm, clothMassKg, clothDensity]
  );

  const shieldRes = useMemo(
    () =>
      calcShieldDualSize({
        areaM2: shieldAreaM2,
        thicknessMm: shieldThickMm,
        lengthCm: shieldL,
        widthCm: shieldW,
        depthCm: shieldD,
      }),
    [shieldAreaM2, shieldThickMm, shieldL, shieldW, shieldD]
  );

  const weaponRes = useMemo(
    () =>
      calcWeaponCorpsSize({
        lengthCm: wpnLenCm,
        massKg: wpnMassKg,
        extendedMagOver20Cm: extMag,
        drumOrBoxMag: drumMag,
        foldingStockFolded2H: fold2H,
        foldingStockUnfolded1H: unfold1H,
      }),
    [wpnLenCm, wpnMassKg, extMag, drumMag, fold2H, unfold1H]
  );

  if (!open) return null;

  const activeSize =
    tab === 'gear'
      ? gearRes.size
      : tab === 'container'
        ? containerRes.exteriorSize
        : tab === 'armor'
          ? armorRes.size
          : tab === 'shield'
            ? shieldApplyMode === 'material'
              ? shieldRes.materialSize
              : shieldRes.packingSize
            : weaponRes.size;

  const activeLengthForConceal =
    tab === 'weapon'
      ? wpnLenCm
      : tab === 'shield'
        ? Math.max(shieldL, shieldW)
        : tab === 'gear' && gearShape === 'box'
          ? Math.max(boxL, boxW, boxH)
          : tab === 'gear' && gearShape === 'cylinder'
            ? Math.max(cylH, cylR * 2)
            : 20;

  const breakingSizeInput = tab === 'shield' ? shieldRes.materialSize : activeSize;
  const breakingRes = calcBreakingEffectiveSize(breakingSizeInput, construction);
  const concealRes = calcConcealmentSizeCheck({
    size: activeSize,
    isPlasticFirearm,
    isRigidItem,
    itemLengthCm: activeLengthForConceal,
    maxGarmentDimCm,
  });

  const activeFormulaNote =
    tab === 'gear'
      ? gearRes.formulaNote
      : tab === 'container'
        ? containerRes.formulaNote
        : tab === 'armor'
          ? armorRes.formulaNote
          : tab === 'shield'
            ? shieldRes.formulaNote
            : weaponRes.formulaNote;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Item Size Calculator"
      data-keep-sidebar-open="true"
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-3"
      {...backdropDismissProps(onClose)}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-3.5 py-2.5 border-b border-[var(--border-strong)] bg-[var(--bg-well)] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Calculator className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <div className="min-w-0">
              <h3 className="text-xs sm:text-sm font-bold truncate">
                CORPS Item Size Calculator{itemLabel ? ` — ${itemLabel}` : ''}
              </h3>
              <p className="text-[10.5px] text-[var(--ink-muted)] truncate">
                1 Size = 1 L (1,000 cm³) · Weapons use exact 3G3 → CORPS tiered formula
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Size Calculator"
            className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Route Tabs */}
        <div className="px-2.5 pt-2 border-b border-[var(--border-line)] bg-[var(--bg-canvas)] flex flex-wrap gap-1 shrink-0">
          {(
            [
              ['gear', 'General Gear'],
              ['container', 'Container / Pack'],
              ['armor', 'Armor & Clothing'],
              ['shield', 'Shield (Dual Size)'],
              ['weapon', 'Weapon (Guns / Melee)'],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-2.5 py-1.5 text-[11px] font-semibold border-t border-l border-r cursor-pointer ${
                tab === id
                  ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--accent)] -mb-px'
                  : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
          {/* ROUTE 1A: GENERAL GEAR */}
          {tab === 'gear' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['box', 'Box (L × W × H cm)'],
                    ['cylinder', 'Cylinder (r × h cm)'],
                    ['direct', 'Direct Volume (Liters)'],
                  ] as const
                ).map(([s, lbl]) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setGearShape(s)}
                    className={`px-2 py-1 text-[11px] border cursor-pointer font-semibold ${
                      gearShape === s
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              {gearShape === 'box' && (
                <div className="grid grid-cols-3 gap-2">
                  <label className="space-y-0.5">
                    <span className="text-[11px] text-[var(--ink-muted)]">Length (cm)</span>
                    <CompactNumInput
                      value={boxL}
                      min={0}
                      onChange={setBoxL}
                      className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] font-mono-num"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[11px] text-[var(--ink-muted)]">Width (cm)</span>
                    <CompactNumInput
                      value={boxW}
                      min={0}
                      onChange={setBoxW}
                      className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] font-mono-num"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[11px] text-[var(--ink-muted)]">Height (cm)</span>
                    <CompactNumInput
                      value={boxH}
                      min={0}
                      onChange={setBoxH}
                      className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] font-mono-num"
                    />
                  </label>
                </div>
              )}
              {gearShape === 'cylinder' && (
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-0.5">
                    <span className="text-[11px] text-[var(--ink-muted)]">Radius r (cm)</span>
                    <CompactNumInput
                      value={cylR}
                      min={0}
                      onChange={setCylR}
                      className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] font-mono-num"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[11px] text-[var(--ink-muted)]">Height h (cm)</span>
                    <CompactNumInput
                      value={cylH}
                      min={0}
                      onChange={setCylH}
                      className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] font-mono-num"
                    />
                  </label>
                </div>
              )}
              {gearShape === 'direct' && (
                <label className="block space-y-0.5 max-w-xs">
                  <span className="text-[11px] text-[var(--ink-muted)]">Direct Volume (Liters)</span>
                  <CompactNumInput
                    value={directLiters}
                    min={0}
                    onChange={setDirectLiters}
                    className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] font-mono-num"
                  />
                </label>
              )}
              {gearRes.isTinySizeZero && (
                <div className="text-[11px] px-2.5 py-1.5 border border-[var(--accent)]/50 bg-[var(--accent-soft)] text-[var(--ink-main)]">
                  Items under 0.5 L round to <strong>Size 0</strong> and count as <strong>0.2 Size</strong> each when summing packed or concealed items.
                </div>
              )}
            </div>
          )}

          {/* ROUTE 1B: CONTAINER / PACK */}
          {tab === 'container' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setContMode('direct')}
                  className={`px-2 py-1 text-[11px] border cursor-pointer font-semibold ${
                    contMode === 'direct'
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)]'
                  }`}
                >
                  Outer Volume (L)
                </button>
                <button
                  type="button"
                  onClick={() => setContMode('box')}
                  className={`px-2 py-1 text-[11px] border cursor-pointer font-semibold ${
                    contMode === 'box'
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)]'
                  }`}
                >
                  Outer Dimensions (cm)
                </button>
              </div>
              {contMode === 'direct' ? (
                <label className="block space-y-0.5 max-w-xs">
                  <span className="text-[11px] text-[var(--ink-muted)]">Exterior Volume (Liters)</span>
                  <CompactNumInput
                    value={contLiters}
                    min={0}
                    onChange={setContLiters}
                    className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] font-mono-num"
                  />
                </label>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  <label className="space-y-0.5">
                    <span className="text-[11px] text-[var(--ink-muted)]">Length (cm)</span>
                    <CompactNumInput value={contL} min={0} onChange={setContL} className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] font-mono-num" />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[11px] text-[var(--ink-muted)]">Width (cm)</span>
                    <CompactNumInput value={contW} min={0} onChange={setContW} className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] font-mono-num" />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[11px] text-[var(--ink-muted)]">Height (cm)</span>
                    <CompactNumInput value={contH} min={0} onChange={setContH} className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] font-mono-num" />
                  </label>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2 font-mono-num">
                <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2">
                  <div className="text-[10px] uppercase text-[var(--ink-muted)]">Exterior Size</div>
                  <div className="text-base font-bold text-[var(--ink-main)]">Size {containerRes.exteriorSize}</div>
                </div>
                <div className="border border-[var(--accent-sec)] bg-[var(--accent-sec-soft)] p-2">
                  <div className="text-[10px] uppercase text-[var(--ink-muted)]">Default Internal Capacity (90%)</div>
                  <div className="text-base font-bold text-[var(--accent-sec)]">{containerRes.internalCapacitySize} Size</div>
                </div>
              </div>
            </div>
          )}

          {/* ROUTE 1C: ARMOR & CLOTHING */}
          {tab === 'armor' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setArmorMode('area_thickness')}
                  className={`px-2 py-1 text-[11px] border cursor-pointer font-semibold ${
                    armorMode === 'area_thickness'
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)]'
                  }`}
                >
                  Area (m²) × Effective Thickness (mm)
                </button>
                <button
                  type="button"
                  onClick={() => setArmorMode('folded_density')}
                  className={`px-2 py-1 text-[11px] border cursor-pointer font-semibold ${
                    armorMode === 'folded_density'
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)]'
                  }`}
                >
                  Folded-Cloth Density Fallback (Mass / Density)
                </button>
              </div>
              {armorMode === 'area_thickness' ? (
                <>
                  <div className="space-y-1">
                    <div className="text-[10.5px] font-semibold text-[var(--ink-muted)]">Coverage Presets</div>
                    <div className="flex flex-wrap gap-1">
                      {ARMOR_AREA_PRESETS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setArmorAreaM2(p.areaM2)}
                          className="px-2 py-0.5 text-[10.5px] border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] cursor-pointer"
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-[10.5px] font-semibold text-[var(--ink-muted)]">Thickness Presets</div>
                    <div className="flex flex-wrap gap-1">
                      {ARMOR_THICKNESS_PRESETS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setArmorThickMm(p.thicknessMm)}
                          className="px-2 py-0.5 text-[10.5px] border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] cursor-pointer"
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-0.5">
                      <span className="text-[11px] text-[var(--ink-muted)]">Surface Area (m²)</span>
                      <CompactNumInput value={armorAreaM2} min={0} onChange={setArmorAreaM2} className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] font-mono-num" />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[11px] text-[var(--ink-muted)]">Effective Thickness (mm)</span>
                      <CompactNumInput value={armorThickMm} min={0} onChange={setArmorThickMm} className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] font-mono-num" />
                    </label>
                  </div>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-0.5">
                    <span className="text-[11px] text-[var(--ink-muted)]">Clothing Mass (kg)</span>
                    <CompactNumInput value={clothMassKg} min={0} onChange={setClothMassKg} className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] font-mono-num" />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[11px] text-[var(--ink-muted)]">Packing Density (kg/L, ~0.15–0.20)</span>
                    <CompactNumInput value={clothDensity} min={0.05} onChange={setClothDensity} className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] font-mono-num" />
                  </label>
                </div>
              )}
            </div>
          )}

          {/* ROUTE 1D: SHIELD DUAL SIZE */}
          {tab === 'shield' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-0.5">
                  <span className="text-[11px] text-[var(--ink-muted)]">Shield Face Area (m²)</span>
                  <CompactNumInput value={shieldAreaM2} min={0} onChange={setShieldAreaM2} className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] font-mono-num" />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[11px] text-[var(--ink-muted)]">Material Thickness (mm)</span>
                  <CompactNumInput value={shieldThickMm} min={0} onChange={setShieldThickMm} className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] font-mono-num" />
                </label>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-0.5">
                  <span className="text-[11px] text-[var(--ink-muted)]">Bounding Length (cm)</span>
                  <CompactNumInput value={shieldL} min={0} onChange={setShieldL} className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] font-mono-num" />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[11px] text-[var(--ink-muted)]">Bounding Width (cm)</span>
                  <CompactNumInput value={shieldW} min={0} onChange={setShieldW} className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] font-mono-num" />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[11px] text-[var(--ink-muted)]">Curve / Boss Depth (cm)</span>
                  <CompactNumInput value={shieldD} min={0} onChange={setShieldD} className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] font-mono-num" />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2 font-mono-num">
                <button
                  type="button"
                  onClick={() => setShieldApplyMode('material')}
                  className={`text-left border p-2 cursor-pointer ${
                    shieldApplyMode === 'material'
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-line)] bg-[var(--bg-canvas)]'
                  }`}
                >
                  <div className="text-[10px] uppercase text-[var(--ink-muted)] flex items-center gap-1">
                    <Shield className="w-3 h-3" /> Material Size (Breaking Things)
                  </div>
                  <div className="text-base font-bold text-[var(--ink-main)]">Size {shieldRes.materialSize}</div>
                </button>
                <button
                  type="button"
                  onClick={() => setShieldApplyMode('packing')}
                  className={`text-left border p-2 cursor-pointer ${
                    shieldApplyMode === 'packing'
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-line)] bg-[var(--bg-canvas)]'
                  }`}
                >
                  <div className="text-[10px] uppercase text-[var(--ink-muted)]">Packing / Bounding Size (Storage)</div>
                  <div className="text-base font-bold text-[var(--ink-main)]">Size {shieldRes.packingSize}</div>
                </button>
              </div>
            </div>
          )}

          {/* ROUTE 2: WEAPON (3G3 -> CORPS) */}
          {tab === 'weapon' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-0.5">
                  <span className="text-[11px] text-[var(--ink-muted)]">Overall Length (cm)</span>
                  <CompactNumInput value={wpnLenCm} min={1} onChange={setWpnLenCm} className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] font-mono-num" />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[11px] text-[var(--ink-muted)]">Loaded Mass (kg)</span>
                  <CompactNumInput value={wpnMassKg} min={0.01} onChange={setWpnMassKg} className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] font-mono-num" />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <label className="flex items-center gap-1.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1.5 cursor-pointer">
                  <input type="checkbox" checked={extMag} onChange={(e) => setExtMag(e.target.checked)} className="accent-[var(--accent)]" />
                  <span>Extended Magazine (&gt;20 cm) <strong>+1</strong></span>
                </label>
                <label className="flex items-center gap-1.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1.5 cursor-pointer">
                  <input type="checkbox" checked={drumMag} onChange={(e) => setDrumMag(e.target.checked)} className="accent-[var(--accent)]" />
                  <span>Drum / External Box Mag <strong>+2</strong></span>
                </label>
                <label className="flex items-center gap-1.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fold2H}
                    onChange={(e) => {
                      setFold2H(e.target.checked);
                      if (e.target.checked) setUnfold1H(false);
                    }}
                    className="accent-[var(--accent)]"
                  />
                  <span>Folding Stock Folded (2H) <strong>−3</strong></span>
                </label>
                <label className="flex items-center gap-1.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={unfold1H}
                    onChange={(e) => {
                      setUnfold1H(e.target.checked);
                      if (e.target.checked) setFold2H(false);
                    }}
                    className="accent-[var(--accent)]"
                  />
                  <span>Folding Stock Unfolded (1H) <strong>+3</strong></span>
                </label>
              </div>
              <div className="text-[11px] font-mono-num px-2.5 py-1.5 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]">
                Locations: <strong className="text-[var(--ink-main)]">{weaponRes.locations}</strong> (ceil(cm/15)) · Mass/Loc:{' '}
                <strong className="text-[var(--ink-main)]">{weaponRes.massPerLocKg} kg</strong> · Tier:{' '}
                <strong className="text-[var(--ink-main)]">{weaponRes.tierLabel}</strong>
              </div>
            </div>
          )}

          {/* PRIMARY RESULT BANNER */}
          <div className="border-2 border-[var(--accent)] bg-[var(--accent-soft)] p-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[10.5px] uppercase tracking-wider font-bold text-[var(--accent)]">
                Computed CORPS Size
              </div>
              <div className="text-[11px] font-mono-num text-[var(--ink-main)] mt-0.5">{activeFormulaNote}</div>
            </div>
            <div className="text-2xl font-mono-num font-bold text-[var(--accent)]">Size {activeSize}</div>
          </div>

          {/* ROUTE 3: DERIVED SIZE RULES (BREAKING THINGS + CONCEALMENT) */}
          <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2.5 space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
              Derived Rules Integration (Breaking Things &amp; Concealment)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {/* Breaking Things Effective Size */}
              <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold">Breaking Things Construction</span>
                  <span className="font-mono-num font-bold text-[var(--accent-sec)]">
                    Eff. Size {breakingRes.effectiveSize}
                  </span>
                </div>
                <select
                  value={construction}
                  onChange={(e) => setConstruction(e.target.value as BreakingConstructionType)}
                  className="w-full px-1.5 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                >
                  <option value="delicate">Delicate — min(Size, 5)</option>
                  <option value="normal">Normal — min(Size, 10)</option>
                  <option value="tough">Tough — min(Size, 20)</option>
                  <option value="homogeneous">Homogeneous — Uncapped</option>
                </select>
                <div className="text-[10px] text-[var(--ink-muted)]">
                  Cap: {breakingRes.capLabel}
                  {tab === 'shield' ? ` (uses Material Size ${shieldRes.materialSize})` : ''}
                </div>
              </div>

              {/* Concealment Checks */}
              <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold">Concealment Check</span>
                  <span className="font-mono-num font-bold text-[var(--accent)]">
                    Metal Det. Sz {concealRes.metalDetectorSize}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[10.5px]">
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isPlasticFirearm}
                      onChange={(e) => setIsPlasticFirearm(e.target.checked)}
                      className="accent-[var(--accent)]"
                    />
                    <span>Plastic-framed gun (×0.5)</span>
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isRigidItem}
                      onChange={(e) => setIsRigidItem(e.target.checked)}
                      className="accent-[var(--accent)]"
                    />
                    <span>Rigid</span>
                  </label>
                </div>
                {isRigidItem && (
                  <label className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="text-[var(--ink-muted)]">Garment / Bag Max Dim (cm):</span>
                    <CompactNumInput
                      value={maxGarmentDimCm}
                      min={0}
                      onChange={setMaxGarmentDimCm}
                      className="w-16 px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] font-mono-num text-right"
                    />
                  </label>
                )}
                {concealRes.rigidExceedsLimit && (
                  <div className="text-[10.5px] font-semibold text-[var(--danger)] border border-[var(--danger)]/50 bg-[var(--danger)]/10 px-1.5 py-1">
                    {concealRes.warningText}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-3.5 py-2 border-t border-[var(--border-line)] bg-[var(--bg-well)] flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] cursor-pointer hover:border-[var(--accent)]"
          >
            Close
          </button>
          {onApplySize && (
            <button
              type="button"
              onClick={() => {
                onApplySize({
                  size: activeSize,
                  internalCapacitySize: tab === 'container' ? containerRes.internalCapacitySize : undefined,
                  materialSize: tab === 'shield' ? shieldRes.materialSize : undefined,
                  note: activeFormulaNote,
                });
                onClose();
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer hover:opacity-90"
            >
              <Check className="w-3.5 h-3.5" />
              <span>
                Apply Size {activeSize}
                {tab === 'container' ? ` (Cap ${containerRes.internalCapacitySize})` : ''}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
