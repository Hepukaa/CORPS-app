import { parseClipToAmmoState, type ChargeSource, type CharEquipmentItem, type EquipSlot } from '../engine/characterMath';
import type { CorpsCoreItem } from './corpsCoreItemsData';

export {
  CORE_ITEM_SOURCE_LABELS,
  CORE_ITEM_CATEGORY_LABELS,
  CORPS_CORE_ITEMS,
  getCoreItemSource,
  type CoreHitLocKey,
  type CoreEquipSlot,
  type CoreItemCategory,
  type CoreItemSource,
  type CorpsCoreItem,
} from './corpsCoreItemsData';

export function coreItemToEquipment(
  item: CorpsCoreItem,
  equipNow: boolean,
  chargeTo: ChargeSource = 'free',
  chargeMonthly: boolean = Boolean(item.monthlyCostCr && item.monthlyCostCr > 0),
  customMonthlyCr?: number,
  customUpfrontCr?: number
): CharEquipmentItem {
  const soak = item.soak ?? 0;
  const bt = item.bt ?? 0;
  const isArmor = item.category === 'armor';
  const rm = item.rm;
  const effRangeM = rm !== undefined ? Math.pow(Math.max(0, rm) + 8, 2) : 0;
  const monthlyVal = customMonthlyCr !== undefined ? Math.max(0, Math.round(customMonthlyCr)) : Math.max(0, item.monthlyCostCr || 0);
  const upfrontVal = customUpfrontCr !== undefined ? Math.max(0, Math.round(customUpfrontCr)) : Math.max(0, item.costCr || 0);

  const summaryParts: string[] = [];
  if (item.caliber) summaryParts.push(item.caliber);
  if (item.dv) summaryParts.push(`DV ${item.dv}`);
  if (rm !== undefined) summaryParts.push(`RM ${rm}`);
  if (item.initMod !== undefined) summaryParts.push(`Init ${item.initMod >= 0 ? `+${item.initMod}` : item.initMod}`);
  if (item.rof) summaryParts.push(`ROF ${item.rof}`);
  if (item.clip) summaryParts.push(`Clip ${item.clip}`);
  if (item.meleeLength !== undefined) summaryParts.push(`Len ${item.meleeLength}`);
  if (item.meleeSkillMod !== undefined) summaryParts.push(`Skill ${item.meleeSkillMod >= 0 ? `+${item.meleeSkillMod}` : item.meleeSkillMod}`);
  if (item.damageType) summaryParts.push(item.damageType);
  if (isArmor) summaryParts.push(`AV ${soak}/${bt}${item.hardened ? 'H' : ''}`);
  else if (item.weaponAv !== undefined) summaryParts.push(`Item AV ${item.weaponAv}`);

  const resolvedSlot: EquipSlot =
    equipNow && item.slot !== 'stowed'
      ? item.slot
      : !equipNow
        ? 'stowed'
        : item.slot;

  // Estimate cartridge mass (g) for internal/revolver Core Book weapons lacking an external clip column
  const estimateCoreRoundMassG = (): number | undefined => {
    if (item.extraClipKg && item.extraClipKg > 0 && item.clip) {
      const m = item.clip.match(/(\d+)/);
      const cap = m ? Math.max(1, parseInt(m[1], 10)) : 1;
      // Single-shot / arrows / rockets: extraClipKg IS the single round/projectile weight
      if (cap === 1) return Math.round(item.extraClipKg * 1000 * 10) / 10;
      return Math.round(((item.extraClipKg * 1000 * 0.85) / cap) * 10) / 10;
    }
    const cal = (item.caliber || '').toLowerCase();
    if (!cal) return undefined;
    if (cal.includes('10ga')) return 52;
    if (cal.includes('12ga')) return 45;
    if (cal.includes('.460')) return 55;
    if (cal.includes('.50-70')) return 44;
    if (cal.includes('.45')) return 21;
    if (cal.includes('.357')) return 16;
    if (cal.includes('9mm short') || cal.includes('.380')) return 9.5;
    if (cal.includes('9mm')) return 12;
    if (cal.includes('6mm')) return 22;
    if (cal.includes('16mm')) return 35;
    if (cal.includes('12mm')) return 25;
    if (cal.includes('11mm')) return 18;
    return undefined;
  };

  return {
    id: `eq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    sourceCategory: `core:${item.category}`,
    name: item.name,
    tl: item.tl,
    summaryText: summaryParts.join(' · ') || item.notes,
    size: item.size,
    massKg: item.massKg,
    costCr: upfrontVal,
    chargeTo,
    monthlyCostCr: monthlyVal,
    chargeMonthlyTo: monthlyVal > 0 && chargeMonthly ? 'income' : 'none',
    equipped: equipNow && resolvedSlot !== 'stowed',
    slot: resolvedSlot,
    av: isArmor ? soak + bt : 0,
    soak: isArmor ? soak : 0,
    bt: isArmor ? bt : 0,
    hardened: item.hardened,
    locArmor: item.locArmor ? { ...item.locArmor } : undefined,
    thermalShiftC: item.thermalShiftC,
    weaponAv: !isArmor ? (item.weaponAv ?? 0) : 0,
    avPer10mm: 0,
    avPer1mm: 0,
    armorMm: 0,
    volMult: 0,
    dvSummary: item.dv ? `DV ${item.dv}` : '',
    rm,
    rmM: effRangeM,
    rof: item.rof || '',
    clip: item.clip || '',
    initMod: item.initMod ?? 0,
    meleeLength: item.meleeLength,
    meleeHands: item.meleeHands,
    meleeSkillMod: item.meleeSkillMod,
    damageType: item.damageType,
    ammo: parseClipToAmmoState(
      item.clip,
      item.extraClipKg,
      item.category === 'shotgun' ? 'Buckshot' : item.category === 'archaic' ? 'Arrow/Bolt' : 'Ball',
      estimateCoreRoundMassG(),
      item.massKg
    ),
    imageData: '',
    notes: `${item.notes}${item.jumpStability ? ` · Jump Stability ${item.jumpStability}` : ''}${item.extraClipKg ? ` · Extra clip ${item.extraClipKg}kg` : ''}${item.skillPath ? ` · Skill: ${item.skillPath}` : ''}${item.origin && item.origin !== '-' ? ` · ${item.origin}` : ''}`,
  };
}
