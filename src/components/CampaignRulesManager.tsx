import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  Check,
  Cloud,
  FolderOpen,
  HardDrive,
  Plus,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { CharAttrKey as AttrKey } from '../engine/characterMath';
import { CORPS_SKILL_CATALOG } from '../data/corpsSkills';
import {
  CULTURAL_LEGAL_OPTIONS,
  CULTURAL_LIMIT_PRESETS,
  CULTURAL_RISK_OPTIONS,
  CULTURAL_SOCIAL_OPTIONS,
  CULTURAL_TRAIT_KIND_LABELS,
  DUTY_EQUALIZATION_TEMPLATES,
  DUTY_PACKAGE_PRESETS,
  calcCulturalBaseLimit,
  calcCulturalRequiredExemptions,
  calcDutyPackageBalance,
  calcExemptionItemPoints,
  formatDutyPackageTraitNote,
  formatExemptionItemLabel,
  sanitizeRuleFolder,
  type CulturalExemptionItem,
  type CulturalExemptionKind,
  type CulturalLegalRestriction,
  type CulturalLimitPack,
  type CulturalOptionPackage,
  type CulturalRiskRestriction,
  type CulturalSkillLimitRule,
  type CulturalSocialRestriction,
  type CulturalTraitKind,
  type DutyEntryKind,
  type DutyPackage,
  type DutyPackageEntry,
} from '../data/campaignRules';
import type { StoredCulturalLimitPack, StoredDutyPackage } from '../lib/storage';
import { makeSafeId } from '../lib/storage';

const ATTRS: AttrKey[] = ['STR', 'AGL', 'AWR', 'WIL', 'HLT', 'POW'];

export interface CampaignRulesManagerProps {
  userUid: string | null;
  activePartyCode: string | null;
  activePartyName?: string | null;
  isPartyOwner?: boolean;
  activeCharacterName?: string;
  // Cultural Limits
  localCulturalLimits: StoredCulturalLimitPack[];
  cloudCulturalLimits: StoredCulturalLimitPack[];
  partyCulturalLimits: StoredCulturalLimitPack[];
  onSaveLocalCulturalLimit: (pack: CulturalLimitPack) => void;
  onDeleteLocalCulturalLimit: (packId: string) => void;
  onSaveCloudCulturalLimit?: (pack: CulturalLimitPack) => Promise<void>;
  onDeleteCloudCulturalLimit?: (packId: string) => Promise<void>;
  onApplyCulturalLimitToParty?: (pack: CulturalLimitPack) => Promise<void>;
  onRemoveCulturalLimitFromParty?: (packId: string) => Promise<void>;
  // Duty Packages
  localDutyPackages: StoredDutyPackage[];
  cloudDutyPackages: StoredDutyPackage[];
  partyDutyPackages: StoredDutyPackage[];
  onSaveLocalDutyPackage: (pkg: DutyPackage) => void;
  onDeleteLocalDutyPackage: (pkgId: string) => void;
  onSaveCloudDutyPackage?: (pkg: DutyPackage) => Promise<void>;
  onDeleteCloudDutyPackage?: (pkgId: string) => Promise<void>;
  onPublishDutyPackageToParty?: (pkg: DutyPackage) => Promise<void>;
  onRemoveDutyPackageFromParty?: (pkgId: string) => Promise<void>;
  onAddDutyPackageToSheet?: (pkg: DutyPackage) => void;
  compact?: boolean;
}

function makeEmptyCulturalRule(): CulturalSkillLimitRule {
  return {
    id: makeSafeId('crule'),
    skillName: '',
    scope: 'primary',
    parentSkillName: '',
    legalRestriction: 'slightly_restricted',
    customBaseLimit: 6,
    socialRestriction: 'neutral',
    riskRestriction: 'none',
    excludedSubSkills: [],
    allOrNothing: false,
    governingAttr: 'AGL',
    note: '',
    options: [
      {
        id: makeSafeId('copt'),
        name: 'Option 1',
        items: [
          {
            id: makeSafeId('cex'),
            kind: 'attribute',
            attr: 'AWR',
            minLevel: 6,
          },
        ],
      },
    ],
  };
}

function makeEmptyCulturalPack(folder = 'General'): CulturalLimitPack {
  return {
    id: makeSafeId('clim'),
    name: '',
    folder,
    description: '',
    rules: [makeEmptyCulturalRule()],
  };
}

function makeEmptyDutyPackage(folder = 'General'): DutyPackage {
  return {
    id: makeSafeId('duty'),
    name: '',
    organization: '',
    folder,
    description: '',
    apCost: 0,
    spCost: 0,
    entries: [
      {
        id: makeSafeId('dpen'),
        kind: 'detriment',
        label: 'Minimum age of 20+',
        points: 2,
      },
      {
        id: makeSafeId('dpen'),
        kind: 'benefit',
        label: 'Level 1 Contact (Organization Support)',
        points: -5,
      },
    ],
    extraNotes: '',
  };
}

function cloneCulturalPack(pack: CulturalLimitPack, preserveId: boolean): CulturalLimitPack {
  return {
    ...pack,
    id: preserveId ? pack.id : makeSafeId('clim'),
    folder: sanitizeRuleFolder(pack.folder),
    rules: (pack.rules || []).map((r) => ({
      ...r,
      id: preserveId ? r.id : makeSafeId('crule'),
      excludedSubSkills: [...(r.excludedSubSkills || [])],
      options: (r.options || []).map((o) => ({
        ...o,
        id: preserveId ? o.id : makeSafeId('copt'),
        items: (o.items || []).map((it) => ({
          ...it,
          id: preserveId ? it.id : makeSafeId('cex'),
        })),
      })),
    })),
  };
}

function cloneDutyPackage(pkg: DutyPackage, preserveId: boolean): DutyPackage {
  return {
    ...pkg,
    id: preserveId ? pkg.id : makeSafeId('duty'),
    folder: sanitizeRuleFolder(pkg.folder),
    entries: (pkg.entries || []).map((e) => ({
      ...e,
      id: preserveId ? e.id : makeSafeId('dpen'),
    })),
  };
}

export const CampaignRulesManager: React.FC<CampaignRulesManagerProps> = ({
  userUid,
  activePartyCode,
  activePartyName,
  isPartyOwner,
  activeCharacterName,
  localCulturalLimits,
  cloudCulturalLimits,
  partyCulturalLimits,
  onSaveLocalCulturalLimit,
  onDeleteLocalCulturalLimit,
  onSaveCloudCulturalLimit,
  onDeleteCloudCulturalLimit,
  onApplyCulturalLimitToParty,
  onRemoveCulturalLimitFromParty,
  localDutyPackages,
  cloudDutyPackages,
  partyDutyPackages,
  onSaveLocalDutyPackage,
  onDeleteLocalDutyPackage,
  onSaveCloudDutyPackage,
  onDeleteCloudDutyPackage,
  onPublishDutyPackageToParty,
  onRemoveDutyPackageFromParty,
  onAddDutyPackageToSheet,
  compact = false,
}) => {
  const [section, setSection] = useState<'cultural' | 'duty'>('cultural');
  const [busyMsg, setBusyMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [statusErr, setStatusErr] = useState('');

  // Cultural Limit editor & folder filter state
  const [cultFolderFilter, setCultFolderFilter] = useState<string>('ALL');
  const [cultDraft, setCultDraft] = useState<CulturalLimitPack>(() => makeEmptyCulturalPack());
  const [cultExcludedInputs, setCultExcludedInputs] = useState<Record<string, string>>({});

  // Duty Package editor & folder filter state
  const [dutyFolderFilter, setDutyFolderFilter] = useState<string>('ALL');
  const [dutyDraft, setDutyDraft] = useState<DutyPackage>(() => makeEmptyDutyPackage());
  const [justAddedDutyId, setJustAddedDutyId] = useState<string | null>(null);

  const flashStatus = (msg: string, isErr = false) => {
    if (isErr) {
      setStatusErr(msg);
      setStatusMsg('');
    } else {
      setStatusMsg(msg);
      setStatusErr('');
    }
    window.setTimeout(() => {
      setStatusMsg((cur) => (cur === msg ? '' : cur));
      setStatusErr((cur) => (cur === msg ? '' : cur));
    }, 3600);
  };

  // All CORPS Primary & Secondary skill names for datalist autocomplete
  const skillSuggestions = useMemo(() => {
    const set = new Set<string>();
    for (const sk of CORPS_SKILL_CATALOG) {
      set.add(sk.name);
      for (const sec of sk.secondary || []) {
        set.add(sec.name);
        for (const ter of sec.tertiary || []) set.add(ter.name);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, []);

  // Combined saved cultural limit packs (cloud + local, deduped with storage markers)
  const savedCulturalPacks = useMemo(() => {
    const merged: StoredCulturalLimitPack[] = [...cloudCulturalLimits, ...localCulturalLimits];
    return merged.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }, [cloudCulturalLimits, localCulturalLimits]);

  const culturalFolders = useMemo(() => {
    const s = new Set<string>(['General']);
    for (const p of savedCulturalPacks) s.add(sanitizeRuleFolder(p.folder));
    for (const p of partyCulturalLimits) s.add(sanitizeRuleFolder(p.folder));
    return Array.from(s).sort((a, b) => a.localeCompare(b));
  }, [savedCulturalPacks, partyCulturalLimits]);

  const filteredCulturalPacks = useMemo(() => {
    if (cultFolderFilter === 'ALL') return savedCulturalPacks;
    return savedCulturalPacks.filter((p) => sanitizeRuleFolder(p.folder) === cultFolderFilter);
  }, [savedCulturalPacks, cultFolderFilter]);

  const partyCulturalIds = useMemo(
    () => new Set(partyCulturalLimits.map((p) => p.id)),
    [partyCulturalLimits]
  );

  // Combined saved duty packages
  const savedDutyPackages = useMemo(() => {
    const merged: StoredDutyPackage[] = [...cloudDutyPackages, ...localDutyPackages];
    return merged.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }, [cloudDutyPackages, localDutyPackages]);

  const dutyFolders = useMemo(() => {
    const s = new Set<string>(['General']);
    for (const p of savedDutyPackages) s.add(sanitizeRuleFolder(p.folder));
    for (const p of partyDutyPackages) s.add(sanitizeRuleFolder(p.folder));
    return Array.from(s).sort((a, b) => a.localeCompare(b));
  }, [savedDutyPackages, partyDutyPackages]);

  const filteredDutyPackages = useMemo(() => {
    if (dutyFolderFilter === 'ALL') return savedDutyPackages;
    return savedDutyPackages.filter((p) => sanitizeRuleFolder(p.folder) === dutyFolderFilter);
  }, [savedDutyPackages, dutyFolderFilter]);

  const partyDutyIds = useMemo(
    () => new Set(partyDutyPackages.map((p) => p.id)),
    [partyDutyPackages]
  );

  // ── Cultural Limit Draft Updaters ──
  const updateRule = (ruleId: string, patch: Partial<CulturalSkillLimitRule>) => {
    setCultDraft((prev) => ({
      ...prev,
      rules: prev.rules.map((r) => (r.id === ruleId ? { ...r, ...patch } : r)),
    }));
  };

  const removeRule = (ruleId: string) => {
    setCultDraft((prev) => ({
      ...prev,
      rules: prev.rules.filter((r) => r.id !== ruleId),
    }));
  };

  const addOptionToRule = (ruleId: string) => {
    setCultDraft((prev) => ({
      ...prev,
      rules: prev.rules.map((r) =>
        r.id === ruleId
          ? {
              ...r,
              options: [
                ...r.options,
                {
                  id: makeSafeId('copt'),
                  name: `Option ${r.options.length + 1}`,
                  items: [{ id: makeSafeId('cex'), kind: 'attribute', attr: 'AWR', minLevel: 6 }],
                },
              ],
            }
          : r
      ),
    }));
  };

  const updateOption = (ruleId: string, optId: string, patch: Partial<CulturalOptionPackage>) => {
    setCultDraft((prev) => ({
      ...prev,
      rules: prev.rules.map((r) =>
        r.id === ruleId
          ? {
              ...r,
              options: r.options.map((o) => (o.id === optId ? { ...o, ...patch } : o)),
            }
          : r
      ),
    }));
  };

  const removeOption = (ruleId: string, optId: string) => {
    setCultDraft((prev) => ({
      ...prev,
      rules: prev.rules.map((r) =>
        r.id === ruleId ? { ...r, options: r.options.filter((o) => o.id !== optId) } : r
      ),
    }));
  };

  const addExemptionItem = (ruleId: string, optId: string, kind: CulturalExemptionKind) => {
    const newItem: CulturalExemptionItem =
      kind === 'attribute'
        ? { id: makeSafeId('cex'), kind: 'attribute', attr: 'AWR', minLevel: 6 }
        : kind === 'skill'
          ? { id: makeSafeId('cex'), kind: 'skill', skillName: 'Tactics', minLevel: 3 }
          : kind === 'trait'
            ? { id: makeSafeId('cex'), kind: 'trait', traitKind: 'contact', label: '', traitLevels: 1 }
            : { id: makeSafeId('cex'), kind: 'custom', label: 'Background / License', customPoints: 1 };

    setCultDraft((prev) => ({
      ...prev,
      rules: prev.rules.map((r) =>
        r.id === ruleId
          ? {
              ...r,
              options: r.options.map((o) =>
                o.id === optId ? { ...o, items: [...o.items, newItem] } : o
              ),
            }
          : r
      ),
    }));
  };

  const updateExemptionItem = (
    ruleId: string,
    optId: string,
    itemId: string,
    patch: Partial<CulturalExemptionItem>
  ) => {
    setCultDraft((prev) => ({
      ...prev,
      rules: prev.rules.map((r) =>
        r.id === ruleId
          ? {
              ...r,
              options: r.options.map((o) =>
                o.id === optId
                  ? {
                      ...o,
                      items: o.items.map((it) => (it.id === itemId ? { ...it, ...patch } : it)),
                    }
                  : o
              ),
            }
          : r
      ),
    }));
  };

  const removeExemptionItem = (ruleId: string, optId: string, itemId: string) => {
    setCultDraft((prev) => ({
      ...prev,
      rules: prev.rules.map((r) =>
        r.id === ruleId
          ? {
              ...r,
              options: r.options.map((o) =>
                o.id === optId ? { ...o, items: o.items.filter((it) => it.id !== itemId) } : o
              ),
            }
          : r
      ),
    }));
  };

  const validateCulturalDraft = (): CulturalLimitPack | null => {
    const cleanName = cultDraft.name.trim();
    if (!cleanName) {
      flashStatus('Please give this Cultural Limit pack a name first.', true);
      return null;
    }
    const validRules = cultDraft.rules.filter((r) => r.skillName.trim().length > 0);
    if (validRules.length === 0) {
      flashStatus('Add at least one culturally limited skill name before saving.', true);
      return null;
    }
    return {
      ...cultDraft,
      name: cleanName,
      folder: sanitizeRuleFolder(cultDraft.folder),
      rules: validRules,
    };
  };

  const handleSaveCulturalLocal = () => {
    const ready = validateCulturalDraft();
    if (!ready) return;
    onSaveLocalCulturalLimit(ready);
    flashStatus(`Saved "${ready.name}" locally in folder "${ready.folder}".`);
  };

  const handleSaveCulturalCloud = async () => {
    const ready = validateCulturalDraft();
    if (!ready || !onSaveCloudCulturalLimit) return;
    setBusyMsg('Saving Cultural Limit pack to cloud…');
    try {
      await onSaveCloudCulturalLimit(ready);
      flashStatus(`Saved "${ready.name}" to Cloud in folder "${ready.folder}".`);
    } catch (e) {
      flashStatus(e instanceof Error ? e.message : 'Failed to save to cloud.', true);
    } finally {
      setBusyMsg('');
    }
  };

  const handleApplyCulturalPack = async (pack: CulturalLimitPack) => {
    if (!onApplyCulturalLimitToParty || !activePartyCode) return;
    setBusyMsg(`Applying "${pack.name}" to party…`);
    try {
      await onApplyCulturalLimitToParty(pack);
      flashStatus(`Applied "${pack.name}" to Party ${activePartyName || activePartyCode}!`);
    } catch (e) {
      flashStatus(e instanceof Error ? e.message : 'Failed to apply pack to party.', true);
    } finally {
      setBusyMsg('');
    }
  };

  const handleApplyCulturalFolderToParty = async (folderName: string) => {
    if (!onApplyCulturalLimitToParty || !activePartyCode) return;
    const packsInFolder = savedCulturalPacks.filter(
      (p) => sanitizeRuleFolder(p.folder) === folderName
    );
    if (packsInFolder.length === 0) {
      flashStatus(`No saved cultural limit packs found in folder "${folderName}".`, true);
      return;
    }
    setBusyMsg(`Applying folder "${folderName}" (${packsInFolder.length} pack${packsInFolder.length === 1 ? '' : 's'}) to party…`);
    try {
      // Deduplicate by id so cloud+local copies don't double-write
      const byId = new Map<string, StoredCulturalLimitPack>();
      for (const p of packsInFolder) {
        if (!byId.has(p.id) || p.storage === 'cloud') byId.set(p.id, p);
      }
      for (const p of byId.values()) {
        await onApplyCulturalLimitToParty(p);
      }
      flashStatus(
        `Applied ${byId.size} pack${byId.size === 1 ? '' : 's'} from folder "${folderName}" to Party ${activePartyName || activePartyCode}!`
      );
    } catch (e) {
      flashStatus(e instanceof Error ? e.message : 'Failed to apply folder to party.', true);
    } finally {
      setBusyMsg('');
    }
  };

  // ── Duty Package Draft Handlers ──
  const dutyBalance = useMemo(() => calcDutyPackageBalance(dutyDraft), [dutyDraft]);

  const addDutyEntry = (kind: DutyEntryKind, label = '', points?: number) => {
    const defaultPts = points ?? (kind === 'detriment' ? 2 : -1);
    setDutyDraft((prev) => ({
      ...prev,
      entries: [
        ...prev.entries,
        {
          id: makeSafeId('dpen'),
          kind,
          label,
          points: kind === 'detriment' ? Math.abs(defaultPts) : -Math.abs(defaultPts),
        },
      ],
    }));
  };

  const updateDutyEntry = (entryId: string, patch: Partial<DutyPackageEntry>) => {
    setDutyDraft((prev) => ({
      ...prev,
      entries: prev.entries.map((e) => (e.id === entryId ? { ...e, ...patch } : e)),
    }));
  };

  const removeDutyEntry = (entryId: string) => {
    setDutyDraft((prev) => ({
      ...prev,
      entries: prev.entries.filter((e) => e.id !== entryId),
    }));
  };

  const validateDutyDraft = (): DutyPackage | null => {
    const cleanName = dutyDraft.name.trim();
    if (!cleanName) {
      flashStatus('Please give this Duty Package a name first.', true);
      return null;
    }
    const cleanEntries = dutyDraft.entries.filter((e) => e.label.trim().length > 0);
    return {
      ...dutyDraft,
      name: cleanName,
      folder: sanitizeRuleFolder(dutyDraft.folder),
      entries: cleanEntries,
    };
  };

  const handleSaveDutyLocal = () => {
    const ready = validateDutyDraft();
    if (!ready) return;
    onSaveLocalDutyPackage(ready);
    flashStatus(`Saved Duty Package "${ready.name}" locally in folder "${ready.folder}".`);
  };

  const handleSaveDutyCloud = async () => {
    const ready = validateDutyDraft();
    if (!ready || !onSaveCloudDutyPackage) return;
    setBusyMsg('Saving Duty Package to cloud…');
    try {
      await onSaveCloudDutyPackage(ready);
      flashStatus(`Saved "${ready.name}" to Cloud in folder "${ready.folder}".`);
    } catch (e) {
      flashStatus(e instanceof Error ? e.message : 'Failed to save Duty Package to cloud.', true);
    } finally {
      setBusyMsg('');
    }
  };

  const handlePublishDuty = async (pkg: DutyPackage) => {
    if (!onPublishDutyPackageToParty || !activePartyCode) return;
    setBusyMsg(`Publishing "${pkg.name}" to party…`);
    try {
      await onPublishDutyPackageToParty(pkg);
      flashStatus(`Published "${pkg.name}" to Party ${activePartyName || activePartyCode}!`);
    } catch (e) {
      flashStatus(e instanceof Error ? e.message : 'Failed to publish Duty Package.', true);
    } finally {
      setBusyMsg('');
    }
  };

  const handlePublishDutyFolderToParty = async (folderName: string) => {
    if (!onPublishDutyPackageToParty || !activePartyCode) return;
    const inFolder = savedDutyPackages.filter((p) => sanitizeRuleFolder(p.folder) === folderName);
    if (inFolder.length === 0) {
      flashStatus(`No saved Duty Packages in folder "${folderName}".`, true);
      return;
    }
    setBusyMsg(`Publishing folder "${folderName}" to party…`);
    try {
      const byId = new Map<string, StoredDutyPackage>();
      for (const p of inFolder) {
        if (!byId.has(p.id) || p.storage === 'cloud') byId.set(p.id, p);
      }
      for (const p of byId.values()) {
        await onPublishDutyPackageToParty(p);
      }
      flashStatus(
        `Published ${byId.size} Duty Package${byId.size === 1 ? '' : 's'} from "${folderName}" to Party!`
      );
    } catch (e) {
      flashStatus(e instanceof Error ? e.message : 'Failed to publish folder.', true);
    } finally {
      setBusyMsg('');
    }
  };

  const handleAddDuty = (pkg: DutyPackage) => {
    if (!onAddDutyPackageToSheet) return;
    onAddDutyPackageToSheet(pkg);
    setJustAddedDutyId(pkg.id);
    flashStatus(
      `Added "${pkg.name}" as a trait to ${activeCharacterName || 'active character'} with full benefits & detriments in Notes!`
    );
    window.setTimeout(() => {
      setJustAddedDutyId((cur) => (cur === pkg.id ? null : cur));
    }, 1800);
  };

  return (
    <div className="space-y-3 min-w-0">
      <datalist id="corps-cultural-skill-suggestions">
        {skillSuggestions.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      {/* Top Sub-Mode Segmented Switch */}
      <div className="flex flex-wrap items-center justify-between gap-2 border border-[var(--border-strong)] bg-[var(--bg-well)] px-2.5 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSection('cultural')}
            className={`px-2.5 py-1 text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer ${
              section === 'cultural'
                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)]'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Cultural Skill Limits (pp. 13–15)</span>
            {partyCulturalLimits.length > 0 && (
              <span className="px-1 text-[10px] font-mono-num bg-black/15">
                {partyCulturalLimits.length} live
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSection('duty')}
            className={`px-2.5 py-1 text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer ${
              section === 'duty'
                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)]'
            }`}
          >
            <Briefcase className="w-3.5 h-3.5" />
            <span>Duty Packages (p. 20)</span>
            {partyDutyPackages.length > 0 && (
              <span className="px-1 text-[10px] font-mono-num bg-black/15">
                {partyDutyPackages.length} live
              </span>
            )}
          </button>
        </div>

        <div className="text-[11px] text-[var(--ink-muted)]">
          {activePartyCode ? (
            <span>
              Active Party:{' '}
              <strong className="text-[var(--ink-main)]">{activePartyName || activePartyCode}</strong>
            </span>
          ) : (
            <span>Join or create a Party to push limits &amp; packages to players live.</span>
          )}
        </div>
      </div>

      {busyMsg && (
        <div className="px-2.5 py-1.5 text-xs border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-medium">
          {busyMsg}
        </div>
      )}
      {statusMsg && (
        <div className="px-2.5 py-1.5 text-xs border border-[var(--ok)] bg-[var(--bg-surface)] text-[var(--ok)] font-medium">
          {statusMsg}
        </div>
      )}
      {statusErr && (
        <div className="px-2.5 py-1.5 text-xs border border-[var(--danger)] bg-[var(--bg-surface)] text-[var(--danger)] font-medium">
          {statusErr}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* SECTION 1: CULTURAL SKILL LIMITS (CORPS v1.0 pp. 13–15)                 */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {section === 'cultural' && (
        <div className="space-y-3">
          {/* Active Party Applied Limits */}
          {activePartyCode && (
            <div className="border-2 border-[var(--warn)] bg-[var(--bg-surface)] p-2.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--ink-main)]">
                  <AlertTriangle className="w-3.5 h-3.5 text-[var(--warn)]" />
                  <span>
                    Active Cultural Limits in Party ({partyCulturalLimits.length})
                  </span>
                </div>
                <span className="text-[11px] text-[var(--ink-muted)]">
                  All party members see automatic sheet warnings when skills exceed these limits.
                </span>
              </div>
              {partyCulturalLimits.length === 0 ? (
                <div className="text-[11px] text-[var(--ink-muted)] italic">
                  No cultural skill limits are currently applied to this party. Load a preset, build a pack, or apply a folder below.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {partyCulturalLimits.map((pack) => {
                    const canManage = isPartyOwner || (userUid && pack.ownerId === userUid);
                    return (
                      <div
                        key={pack.id}
                        className="border border-[var(--border-line)] bg-[var(--bg-well)] p-2 space-y-1 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-[var(--ink-main)] truncate">{pack.name}</div>
                            <div className="text-[10.5px] text-[var(--ink-muted)] flex flex-wrap items-center gap-1.5">
                              <span className="inline-flex items-center gap-0.5 px-1 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                                <FolderOpen className="w-2.5 h-2.5" /> {pack.folder}
                              </span>
                              <span>{pack.rules.length} skill rule{pack.rules.length === 1 ? '' : 's'}</span>
                              {pack.ownerName && <span>· by {pack.ownerName}</span>}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => setCultDraft(cloneCulturalPack(pack, true))}
                              className="px-1.5 py-0.5 text-[10.5px] border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
                            >
                              Edit
                            </button>
                            {canManage && onRemoveCulturalLimitFromParty && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await onRemoveCulturalLimitFromParty(pack.id);
                                  flashStatus(`Removed "${pack.name}" from party.`);
                                }}
                                className="px-1.5 py-0.5 text-[10.5px] border border-[var(--danger)] text-[var(--danger)] hover:bg-[var(--danger)] hover:text-white cursor-pointer"
                                title="Remove from Party"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {pack.rules.map((r) => {
                            const sampleBase = calcCulturalBaseLimit(r, 1);
                            return (
                              <span
                                key={r.id}
                                className="px-1.5 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] font-mono-num"
                                title={r.note || undefined}
                              >
                                {r.skillName}: max {r.legalRestriction === 'totally_banned' ? 'Apt' : sampleBase}{' '}
                                ({r.allOrNothing ? 'All-or-Nothing' : 'Gradual'})
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Built-in Presets Bar */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
                CORPS v1.0 Cultural Limit Presets (pp. 13–15)
              </span>
              <span className="text-[11px] text-[var(--ink-muted)]">
                Click a preset to load into the editor or apply directly to your party.
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
              {CULTURAL_LIMIT_PRESETS.map((preset) => (
                <div
                  key={preset.id}
                  className="border border-[var(--border-line)] bg-[var(--bg-well)] p-2 flex flex-col justify-between gap-1.5 text-xs"
                >
                  <div>
                    <div className="font-bold text-[var(--ink-main)]">{preset.name}</div>
                    <div className="text-[10.5px] text-[var(--ink-muted)] mt-0.5 leading-snug">
                      {preset.description}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-[var(--border-line)]">
                    <button
                      type="button"
                      onClick={() => {
                        setCultDraft(cloneCulturalPack(preset, false));
                        flashStatus(`Loaded preset "${preset.name}" into editor.`);
                      }}
                      className="px-2 py-0.5 text-[10.5px] font-semibold border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
                    >
                      Load &amp; Customize
                    </button>
                    {activePartyCode && onApplyCulturalLimitToParty && (
                      <button
                        type="button"
                        onClick={() => void handleApplyCulturalPack(cloneCulturalPack(preset, false))}
                        className="px-2 py-0.5 text-[10.5px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer hover:opacity-90 inline-flex items-center gap-1"
                      >
                        <Send className="w-2.5 h-2.5" /> Apply to Party
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Saved Packs Library by Folder */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold flex items-center gap-1.5">
                <FolderOpen className="w-3.5 h-3.5 text-[var(--accent)]" />
                Saved Cultural Limit Packs ({savedCulturalPacks.length})
              </span>
              {activePartyCode && cultFolderFilter !== 'ALL' && onApplyCulturalLimitToParty && (
                <button
                  type="button"
                  onClick={() => void handleApplyCulturalFolderToParty(cultFolderFilter)}
                  className="px-2 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer hover:opacity-90 inline-flex items-center gap-1"
                >
                  <Send className="w-3 h-3" /> Apply Folder &ldquo;{cultFolderFilter}&rdquo; to Party
                </button>
              )}
            </div>

            {/* Folder Filter Chips */}
            <div className="flex flex-wrap items-center gap-1 text-[11px]">
              <button
                type="button"
                onClick={() => setCultFolderFilter('ALL')}
                className={`px-2 py-0.5 border cursor-pointer ${
                  cultFolderFilter === 'ALL'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                    : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]'
                }`}
              >
                All Folders ({savedCulturalPacks.length})
              </button>
              {culturalFolders.map((f) => {
                const cnt = savedCulturalPacks.filter((p) => sanitizeRuleFolder(p.folder) === f).length;
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setCultFolderFilter(f)}
                    className={`px-2 py-0.5 border cursor-pointer ${
                      cultFolderFilter === f
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                        : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]'
                    }`}
                  >
                    {f} ({cnt})
                  </button>
                );
              })}
            </div>

            {filteredCulturalPacks.length === 0 ? (
              <div className="text-[11px] text-[var(--ink-muted)] italic py-1">
                No saved Cultural Limit packs in this folder yet. Create or customize one below and save it to a folder.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {filteredCulturalPacks.map((pack) => {
                  const isLiveInParty = partyCulturalIds.has(pack.id);
                  return (
                    <div
                      key={`${pack.storage}:${pack.id}`}
                      className="border border-[var(--border-line)] bg-[var(--bg-well)] p-2 space-y-1.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-[var(--ink-main)] truncate">{pack.name}</div>
                          <div className="text-[10.5px] text-[var(--ink-muted)] flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-0.5 px-1 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                              <FolderOpen className="w-2.5 h-2.5" /> {pack.folder}
                            </span>
                            <span className="inline-flex items-center gap-0.5 uppercase font-mono-num">
                              {pack.storage === 'cloud' ? (
                                <Cloud className="w-2.5 h-2.5 text-[var(--accent)]" />
                              ) : (
                                <HardDrive className="w-2.5 h-2.5" />
                              )}
                              {pack.storage}
                            </span>
                            <span>· {pack.rules.length} rule{pack.rules.length === 1 ? '' : 's'}</span>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setCultDraft(cloneCulturalPack(pack, true))}
                            className="px-1.5 py-0.5 text-[10.5px] border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
                          >
                            Edit
                          </button>
                          {activePartyCode && onApplyCulturalLimitToParty && (
                            <button
                              type="button"
                              onClick={() => void handleApplyCulturalPack(pack)}
                              className={`px-1.5 py-0.5 text-[10.5px] font-semibold cursor-pointer ${
                                isLiveInParty
                                  ? 'border border-[var(--ok)] bg-[var(--bg-surface)] text-[var(--ok)]'
                                  : 'bg-[var(--accent)] text-[var(--accent-fg)]'
                              }`}
                            >
                              {isLiveInParty ? 'Re-Sync Party' : 'Apply to Party'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              if (pack.storage === 'cloud' && onDeleteCloudCulturalLimit) {
                                await onDeleteCloudCulturalLimit(pack.id);
                              } else {
                                onDeleteLocalCulturalLimit(pack.id);
                              }
                              flashStatus(`Deleted "${pack.name}".`);
                            }}
                            className="p-1 text-[var(--danger)] hover:opacity-75 cursor-pointer"
                            title="Delete saved pack"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      {pack.description && (
                        <div className="text-[11px] text-[var(--ink-muted)] line-clamp-2">
                          {pack.description}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Cultural Limit Pack Builder / Editor */}
          <div className="border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] pb-2">
              <div className="text-xs font-bold uppercase tracking-wide text-[var(--ink-main)]">
                Cultural Limit Pack Editor
              </div>
              <button
                type="button"
                onClick={() => setCultDraft(makeEmptyCulturalPack(cultFolderFilter === 'ALL' ? 'General' : cultFolderFilter))}
                className="px-2 py-0.5 text-[11px] border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] cursor-pointer"
              >
                + New Blank Pack
              </button>
            </div>

            {/* Pack Metadata */}
            <div className={`grid grid-cols-1 ${compact ? '' : 'sm:grid-cols-3'} gap-2 text-xs`}>
              <label className="space-y-0.5">
                <span className="text-[11px] font-semibold uppercase text-[var(--ink-muted)]">Pack Name</span>
                <input
                  type="text"
                  value={cultDraft.name}
                  onChange={(e) => setCultDraft((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Modern USA Setting Limits"
                  className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-xs"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] font-semibold uppercase text-[var(--ink-muted)]">Folder</span>
                <input
                  type="text"
                  list="cultural-folder-datalist"
                  value={cultDraft.folder}
                  onChange={(e) => setCultDraft((p) => ({ ...p, folder: e.target.value }))}
                  placeholder="General"
                  className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-xs"
                />
                <datalist id="cultural-folder-datalist">
                  {culturalFolders.map((f) => (
                    <option key={f} value={f} />
                  ))}
                </datalist>
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] font-semibold uppercase text-[var(--ink-muted)]">Description</span>
                <input
                  type="text"
                  value={cultDraft.description}
                  onChange={(e) => setCultDraft((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Setting context or GM rationale..."
                  className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-xs"
                />
              </label>
            </div>

            {/* Rules List */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--ink-main)]">
                  Skill Limit Rules ({cultDraft.rules.length})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setCultDraft((p) => ({ ...p, rules: [...p.rules, makeEmptyCulturalRule()] }))
                  }
                  className="px-2 py-0.5 text-[11px] font-semibold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] cursor-pointer inline-flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" /> Add Skill Rule
                </button>
              </div>

              {cultDraft.rules.map((rule, rIdx) => {
                const sampleBase = calcCulturalBaseLimit(rule, 1);
                const reqExempts = calcCulturalRequiredExemptions(rule, sampleBase);
                return (
                  <div
                    key={rule.id}
                    className="border border-[var(--border-strong)] bg-[var(--bg-well)] p-2.5 space-y-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] pb-1.5">
                      <div className="flex flex-wrap items-center gap-1.5 font-bold">
                        <span>Rule #{rIdx + 1}: {rule.skillName || 'Unnamed Skill'}</span>
                        <span className="px-1.5 py-0.5 text-[10px] font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)]">
                          Base Max: {rule.legalRestriction === 'totally_banned' ? 'Aptitude' : sampleBase}
                        </span>
                        <span className="px-1.5 py-0.5 text-[10px] font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)]">
                          Exemptions Needed: {reqExempts} pt{reqExempts === 1 ? '' : 's'}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 text-[10px] font-semibold border ${
                            rule.allOrNothing
                              ? 'border-[var(--warn)] bg-[var(--warn-soft)] text-[var(--warn)]'
                              : 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          }`}
                        >
                          {rule.allOrNothing ? 'All-or-Nothing' : 'Gradual (+1/pt)'}
                        </span>
                      </div>
                      {cultDraft.rules.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeRule(rule.id)}
                          className="text-[11px] text-[var(--danger)] hover:underline cursor-pointer"
                        >
                          Remove Rule
                        </button>
                      )}
                    </div>

                    {/* Skill Name, Scope, Governing Attribute */}
                    <div className={`grid grid-cols-1 ${compact ? '' : 'sm:grid-cols-4'} gap-2`}>
                      <label className="space-y-0.5 sm:col-span-2">
                        <span className="text-[10.5px] font-semibold uppercase text-[var(--ink-muted)]">
                          Skill Name
                        </span>
                        <input
                          type="text"
                          list="corps-cultural-skill-suggestions"
                          value={rule.skillName}
                          onChange={(e) => updateRule(rule.id, { skillName: e.target.value })}
                          placeholder="e.g. Martial Arts, Projectile, Sculpting..."
                          className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-xs"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-[10.5px] font-semibold uppercase text-[var(--ink-muted)]">
                          Applies To
                        </span>
                        <select
                          value={rule.scope}
                          onChange={(e) =>
                            updateRule(rule.id, {
                              scope: e.target.value as 'primary' | 'subskill',
                            })
                          }
                          className="w-full px-1.5 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-xs"
                        >
                          <option value="primary">Primary Skill (+ all 2°/3°)</option>
                          <option value="subskill">Specific 2°/3° Sub-Skill</option>
                        </select>
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-[10.5px] font-semibold uppercase text-[var(--ink-muted)]">
                          Aptitude Floor Attr
                        </span>
                        <select
                          value={rule.governingAttr || 'AGL'}
                          onChange={(e) =>
                            updateRule(rule.id, { governingAttr: e.target.value as AttrKey })
                          }
                          className="w-full px-1.5 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-xs"
                        >
                          {ATTRS.map((a) => (
                            <option key={a} value={a}>
                              {a}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    {rule.scope === 'subskill' && (
                      <label className="block space-y-0.5">
                        <span className="text-[10.5px] font-semibold uppercase text-[var(--ink-muted)]">
                          Parent Primary Skill (optional filter)
                        </span>
                        <input
                          type="text"
                          list="corps-cultural-skill-suggestions"
                          value={rule.parentSkillName || ''}
                          onChange={(e) => updateRule(rule.id, { parentSkillName: e.target.value })}
                          placeholder="e.g. Projectile or Fine Art (leave blank to match any Primary)"
                          className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-xs"
                        />
                      </label>
                    )}

                    {/* CORPS p. 13 Legal / Social / Risk Restrictions */}
                    <div className={`grid grid-cols-1 ${compact ? '' : 'sm:grid-cols-3'} gap-2`}>
                      <label className="space-y-0.5">
                        <span className="text-[10.5px] font-semibold uppercase text-[var(--ink-muted)]">
                          Legal Restriction (p. 13)
                        </span>
                        <select
                          value={rule.legalRestriction}
                          onChange={(e) =>
                            updateRule(rule.id, {
                              legalRestriction: e.target.value as CulturalLegalRestriction,
                            })
                          }
                          className="w-full px-1.5 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-xs"
                        >
                          {CULTURAL_LEGAL_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                        {rule.legalRestriction === 'custom' && (
                          <div className="flex items-center gap-1.5 pt-1">
                            <span className="text-[10.5px] text-[var(--ink-muted)]">Custom Max (0–10):</span>
                            <input
                              type="number"
                              min={0}
                              max={10}
                              value={rule.customBaseLimit ?? 5}
                              onChange={(e) =>
                                updateRule(rule.id, {
                                  customBaseLimit: Math.max(0, Math.min(10, Number(e.target.value) || 0)),
                                })
                              }
                              className="w-16 px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] font-mono-num text-xs"
                            />
                          </div>
                        )}
                      </label>

                      <label className="space-y-0.5">
                        <span className="text-[10.5px] font-semibold uppercase text-[var(--ink-muted)]">
                          Social Restriction (p. 13)
                        </span>
                        <select
                          value={rule.socialRestriction}
                          onChange={(e) =>
                            updateRule(rule.id, {
                              socialRestriction: e.target.value as CulturalSocialRestriction,
                            })
                          }
                          className="w-full px-1.5 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-xs"
                        >
                          {CULTURAL_SOCIAL_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="space-y-0.5">
                        <span className="text-[10.5px] font-semibold uppercase text-[var(--ink-muted)]">
                          Personal Risk (p. 13)
                        </span>
                        <select
                          value={rule.riskRestriction}
                          onChange={(e) =>
                            updateRule(rule.id, {
                              riskRestriction: e.target.value as CulturalRiskRestriction,
                            })
                          }
                          className="w-full px-1.5 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-xs"
                        >
                          {CULTURAL_RISK_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    {/* All-or-Nothing Toggle + Excluded Sub-Skills */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                      <label className="flex items-start gap-2 border border-[var(--border-line)] bg-[var(--bg-surface)] p-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rule.allOrNothing}
                          onChange={(e) => updateRule(rule.id, { allOrNothing: e.target.checked })}
                          className="mt-0.5"
                        />
                        <div>
                          <div className="font-semibold text-xs text-[var(--ink-main)]">
                            All-or-Nothing Requirement
                          </div>
                          <div className="text-[10.5px] text-[var(--ink-muted)] leading-snug">
                            {rule.allOrNothing
                              ? 'ON: Character can ONLY raise this skill past its base limit if ALL items in an Option Package are fully satisfied.'
                              : 'OFF (Gradual): Each requirement point earned raises the skill limit by +1 (e.g., AWR 5 toward AWR 6+ raises cap 8 → 9).'}
                          </div>
                        </div>
                      </label>

                      <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2 space-y-1">
                        <div className="text-[10.5px] font-semibold uppercase text-[var(--ink-muted)]">
                          Excluded / Unrestricted Sub-Skills (−1 exemption each, p. 14)
                        </div>
                        <div className="flex gap-1">
                          <input
                            type="text"
                            list="corps-cultural-skill-suggestions"
                            value={cultExcludedInputs[rule.id] || ''}
                            onChange={(e) =>
                              setCultExcludedInputs((prev) => ({
                                ...prev,
                                [rule.id]: e.target.value,
                              }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                const v = (cultExcludedInputs[rule.id] || '').trim();
                                if (!v) return;
                                updateRule(rule.id, {
                                  excludedSubSkills: Array.from(
                                    new Set([...(rule.excludedSubSkills || []), v])
                                  ),
                                });
                                setCultExcludedInputs((prev) => ({ ...prev, [rule.id]: '' }));
                              }
                            }}
                            placeholder="e.g. Bows, State Monuments..."
                            className="flex-1 min-w-0 px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[11px]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const v = (cultExcludedInputs[rule.id] || '').trim();
                              if (!v) return;
                              updateRule(rule.id, {
                                excludedSubSkills: Array.from(
                                  new Set([...(rule.excludedSubSkills || []), v])
                                ),
                              });
                              setCultExcludedInputs((prev) => ({ ...prev, [rule.id]: '' }));
                            }}
                            className="px-2 py-0.5 text-[11px] border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] cursor-pointer"
                          >
                            + Exclude
                          </button>
                        </div>
                        {(rule.excludedSubSkills || []).length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {rule.excludedSubSkills.map((ex) => (
                              <span
                                key={ex}
                                className="inline-flex items-center gap-1 px-1.5 py-0 text-[10.5px] border border-[var(--border-line)] bg-[var(--bg-well)]"
                              >
                                {ex}
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateRule(rule.id, {
                                      excludedSubSkills: rule.excludedSubSkills.filter((x) => x !== ex),
                                    })
                                  }
                                  className="text-[var(--danger)] font-bold cursor-pointer"
                                >
                                  ×
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Option Packages (CORPS p. 14) */}
                    <div className="space-y-2 pt-1 border-t border-[var(--border-line)]">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="text-[11px] font-bold uppercase text-[var(--ink-main)]">
                          Exemption Option Packages (p. 14) — Character picks best matching option
                        </span>
                        <button
                          type="button"
                          onClick={() => addOptionToRule(rule.id)}
                          className="px-2 py-0.5 text-[10.5px] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
                        >
                          + Add Option Package
                        </button>
                      </div>

                      {rule.options.map((opt) => {
                        const optPts = opt.items.reduce(
                          (sum, it) => sum + calcExemptionItemPoints(it),
                          0
                        );
                        return (
                          <div
                            key={opt.id}
                            className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2 space-y-1.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <input
                                type="text"
                                value={opt.name}
                                onChange={(e) =>
                                  updateOption(rule.id, opt.id, { name: e.target.value })
                                }
                                placeholder="Option package name..."
                                className="flex-1 min-w-[140px] px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-xs font-semibold"
                              />
                              <span
                                className={`px-1.5 py-0.5 text-[10.5px] font-mono-num border ${
                                  optPts >= reqExempts
                                    ? 'border-[var(--ok)] text-[var(--ok)]'
                                    : 'border-[var(--warn)] text-[var(--warn)]'
                                }`}
                              >
                                {optPts} / {reqExempts} pts
                              </span>
                              {rule.options.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => removeOption(rule.id, opt.id)}
                                  className="text-[10.5px] text-[var(--danger)] hover:underline cursor-pointer"
                                >
                                  Remove Option
                                </button>
                              )}
                            </div>

                            {/* Exemption Items */}
                            <div className="space-y-1">
                              {opt.items.map((item) => (
                                <div
                                  key={item.id}
                                  className="flex flex-wrap items-center gap-1.5 bg-[var(--bg-well)] border border-[var(--border-line)] px-1.5 py-1 text-[11px]"
                                >
                                  <select
                                    value={item.kind}
                                    onChange={(e) => {
                                      const k = e.target.value as CulturalExemptionKind;
                                      updateExemptionItem(rule.id, opt.id, item.id, {
                                        kind: k,
                                        ...(k === 'attribute'
                                          ? { attr: item.attr || 'AWR', minLevel: Math.max(5, item.minLevel || 6) }
                                          : k === 'skill'
                                            ? { skillName: item.skillName || 'Tactics', minLevel: Math.max(3, item.minLevel || 3) }
                                            : k === 'trait'
                                              ? { traitKind: item.traitKind || 'contact', traitLevels: item.traitLevels || 1 }
                                              : { label: item.label || 'Background', customPoints: item.customPoints || 1 }),
                                      });
                                    }}
                                    className="px-1 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[11px]"
                                  >
                                    <option value="attribute">Attribute 5+</option>
                                    <option value="skill">Skill 3+</option>
                                    <option value="trait">Contact/Enemy/Psych/Duty</option>
                                    <option value="custom">Custom / Background</option>
                                  </select>

                                  {item.kind === 'attribute' && (
                                    <>
                                      <select
                                        value={item.attr || 'AWR'}
                                        onChange={(e) =>
                                          updateExemptionItem(rule.id, opt.id, item.id, {
                                            attr: e.target.value as AttrKey,
                                          })
                                        }
                                        className="px-1 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] font-mono-num"
                                      >
                                        {ATTRS.map((a) => (
                                          <option key={a} value={a}>
                                            {a}
                                          </option>
                                        ))}
                                      </select>
                                      <span>Min:</span>
                                      <input
                                        type="number"
                                        min={5}
                                        max={15}
                                        value={item.minLevel ?? 6}
                                        onChange={(e) =>
                                          updateExemptionItem(rule.id, opt.id, item.id, {
                                            minLevel: Math.max(5, Number(e.target.value) || 5),
                                          })
                                        }
                                        className="w-12 px-1 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] font-mono-num text-center"
                                      />
                                    </>
                                  )}

                                  {item.kind === 'skill' && (
                                    <>
                                      <input
                                        type="text"
                                        list="corps-cultural-skill-suggestions"
                                        value={item.skillName || ''}
                                        onChange={(e) =>
                                          updateExemptionItem(rule.id, opt.id, item.id, {
                                            skillName: e.target.value,
                                          })
                                        }
                                        placeholder="Required skill..."
                                        className="flex-1 min-w-[110px] px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)]"
                                      />
                                      <span>Min:</span>
                                      <input
                                        type="number"
                                        min={3}
                                        max={15}
                                        value={item.minLevel ?? 3}
                                        onChange={(e) =>
                                          updateExemptionItem(rule.id, opt.id, item.id, {
                                            minLevel: Math.max(3, Number(e.target.value) || 3),
                                          })
                                        }
                                        className="w-12 px-1 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] font-mono-num text-center"
                                      />
                                    </>
                                  )}

                                  {item.kind === 'trait' && (
                                    <>
                                      <select
                                        value={item.traitKind || 'contact'}
                                        onChange={(e) =>
                                          updateExemptionItem(rule.id, opt.id, item.id, {
                                            traitKind: e.target.value as CulturalTraitKind,
                                          })
                                        }
                                        className="px-1 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)]"
                                      >
                                        {(Object.keys(CULTURAL_TRAIT_KIND_LABELS) as CulturalTraitKind[]).map((tk) => (
                                          <option key={tk} value={tk}>
                                            {CULTURAL_TRAIT_KIND_LABELS[tk]}
                                          </option>
                                        ))}
                                      </select>
                                      <input
                                        type="text"
                                        value={item.label || ''}
                                        onChange={(e) =>
                                          updateExemptionItem(rule.id, opt.id, item.id, {
                                            label: e.target.value,
                                          })
                                        }
                                        placeholder="Keyword (optional, e.g. Police)"
                                        className="flex-1 min-w-[100px] px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)]"
                                      />
                                      <span>Lvls:</span>
                                      <input
                                        type="number"
                                        min={1}
                                        max={10}
                                        value={item.traitLevels ?? 1}
                                        onChange={(e) =>
                                          updateExemptionItem(rule.id, opt.id, item.id, {
                                            traitLevels: Math.max(1, Number(e.target.value) || 1),
                                          })
                                        }
                                        className="w-12 px-1 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] font-mono-num text-center"
                                      />
                                    </>
                                  )}

                                  {item.kind === 'custom' && (
                                    <>
                                      <input
                                        type="text"
                                        value={item.label || ''}
                                        onChange={(e) =>
                                          updateExemptionItem(rule.id, opt.id, item.id, {
                                            label: e.target.value,
                                          })
                                        }
                                        placeholder="Keyword in Traits / Background..."
                                        className="flex-1 min-w-[120px] px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)]"
                                      />
                                      <span>Pts:</span>
                                      <input
                                        type="number"
                                        min={1}
                                        max={10}
                                        value={item.customPoints ?? 1}
                                        onChange={(e) =>
                                          updateExemptionItem(rule.id, opt.id, item.id, {
                                            customPoints: Math.max(1, Number(e.target.value) || 1),
                                          })
                                        }
                                        className="w-12 px-1 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] font-mono-num text-center"
                                      />
                                    </>
                                  )}

                                  <span className="ml-auto font-mono-num font-bold text-[var(--accent)] shrink-0">
                                    {calcExemptionItemPoints(item)} pt{calcExemptionItemPoints(item) === 1 ? '' : 's'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => removeExemptionItem(rule.id, opt.id, item.id)}
                                    className="text-[var(--danger)] font-bold px-1 cursor-pointer"
                                    title="Remove requirement"
                                  >
                                    ×
                                  </button>
                                </div>
                              ))}
                            </div>

                            <div className="flex flex-wrap items-center gap-1 pt-0.5 text-[10.5px]">
                              <span className="text-[var(--ink-muted)]">Add req:</span>
                              <button
                                type="button"
                                onClick={() => addExemptionItem(rule.id, opt.id, 'attribute')}
                                className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] cursor-pointer"
                              >
                                + Attribute 5+
                              </button>
                              <button
                                type="button"
                                onClick={() => addExemptionItem(rule.id, opt.id, 'skill')}
                                className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] cursor-pointer"
                              >
                                + Skill 3+
                              </button>
                              <button
                                type="button"
                                onClick={() => addExemptionItem(rule.id, opt.id, 'trait')}
                                className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] cursor-pointer"
                              >
                                + Contact/Enemy/Psych/Duty
                              </button>
                              <button
                                type="button"
                                onClick={() => addExemptionItem(rule.id, opt.id, 'custom')}
                                className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] cursor-pointer"
                              >
                                + Custom
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <label className="block space-y-0.5">
                      <span className="text-[10.5px] font-semibold uppercase text-[var(--ink-muted)]">
                        Player Warning Note (optional)
                      </span>
                      <input
                        type="text"
                        value={rule.note || ''}
                        onChange={(e) => updateRule(rule.id, { note: e.target.value })}
                        placeholder="Short GM explanation shown in the sheet warning..."
                        className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-xs"
                      />
                    </label>
                  </div>
                );
              })}
            </div>

            {/* Save / Apply Buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-line)]">
              <button
                type="button"
                onClick={handleSaveCulturalLocal}
                className="px-3 py-1.5 text-xs font-semibold border border-[var(--border-strong)] bg-[var(--bg-well)] hover:border-[var(--accent)] cursor-pointer inline-flex items-center gap-1"
              >
                <HardDrive className="w-3.5 h-3.5" /> Save Local
              </button>
              {userUid && onSaveCloudCulturalLimit && (
                <button
                  type="button"
                  onClick={() => void handleSaveCulturalCloud()}
                  className="px-3 py-1.5 text-xs font-semibold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-90 cursor-pointer inline-flex items-center gap-1"
                >
                  <Cloud className="w-3.5 h-3.5" /> Save to Cloud
                </button>
              )}
              {activePartyCode && onApplyCulturalLimitToParty && (
                <button
                  type="button"
                  onClick={async () => {
                    const ready = validateCulturalDraft();
                    if (!ready) return;
                    onSaveLocalCulturalLimit(ready);
                    if (userUid && onSaveCloudCulturalLimit) {
                      try {
                        await onSaveCloudCulturalLimit(ready);
                      } catch {
                        // still apply to party
                      }
                    }
                    await handleApplyCulturalPack(ready);
                  }}
                  className="px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer inline-flex items-center gap-1"
                >
                  <Send className="w-3.5 h-3.5" /> Save &amp; Apply to Party
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* SECTION 2: DUTY PACKAGES (CORPS v1.0 p. 20)                             */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {section === 'duty' && (
        <div className="space-y-3">
          {/* Active Party Published Duty Packages */}
          {activePartyCode && (
            <div className="border-2 border-[var(--accent)] bg-[var(--bg-surface)] p-2.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--ink-main)]">
                  <Briefcase className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>Party Duty Packages ({partyDutyPackages.length})</span>
                </div>
                <span className="text-[11px] text-[var(--ink-muted)]">
                  Players can add any package to their sheet as a normal trait with full benefits &amp; detriments in Notes.
                </span>
              </div>
              {partyDutyPackages.length === 0 ? (
                <div className="text-[11px] text-[var(--ink-muted)] italic">
                  No Duty Packages published to this party yet. Publish a preset, custom package, or folder below.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {partyDutyPackages.map((pkg) => {
                    const bal = calcDutyPackageBalance(pkg);
                    const canManage = isPartyOwner || (userUid && pkg.ownerId === userUid);
                    return (
                      <div
                        key={pkg.id}
                        className="border border-[var(--border-line)] bg-[var(--bg-well)] p-2 space-y-1.5 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-[var(--ink-main)] truncate">{pkg.name}</div>
                            <div className="text-[10.5px] text-[var(--ink-muted)] flex flex-wrap items-center gap-1.5">
                              {pkg.organization && <span>{pkg.organization}</span>}
                              <span className="font-mono-num">
                                {pkg.apCost} AP / {pkg.spCost} SP
                              </span>
                              <span className="font-mono-num">
                                (Eq: +{bal.detrimentPoints} / {bal.benefitPoints})
                              </span>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1 shrink-0">
                            {onAddDutyPackageToSheet && (
                              <button
                                type="button"
                                onClick={() => handleAddDuty(pkg)}
                                className="px-2 py-0.5 text-[10.5px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer hover:opacity-90 inline-flex items-center gap-1"
                              >
                                {justAddedDutyId === pkg.id ? (
                                  <>
                                    <Check className="w-3 h-3" /> Added!
                                  </>
                                ) : (
                                  <>
                                    <Plus className="w-3 h-3" /> Add to Sheet
                                  </>
                                )}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDutyDraft(cloneDutyPackage(pkg, true))}
                              className="px-1.5 py-0.5 text-[10.5px] border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
                            >
                              Edit
                            </button>
                            {canManage && onRemoveDutyPackageFromParty && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await onRemoveDutyPackageFromParty(pkg.id);
                                  flashStatus(`Removed "${pkg.name}" from party.`);
                                }}
                                className="px-1.5 py-0.5 text-[10.5px] border border-[var(--danger)] text-[var(--danger)] hover:bg-[var(--danger)] hover:text-white cursor-pointer"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="text-[10.5px] text-[var(--ink-muted)] bg-[var(--bg-surface)] border border-[var(--border-line)] px-1.5 py-1 leading-snug">
                          {formatDutyPackageTraitNote(pkg)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Built-in Duty Package Presets */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
                CORPS v1.0 Duty Package Presets (p. 20)
              </span>
              <span className="text-[11px] text-[var(--ink-muted)]">
                Add directly to your character sheet, customize, or publish to your party.
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {DUTY_PACKAGE_PRESETS.map((preset) => {
                const bal = calcDutyPackageBalance(preset);
                return (
                  <div
                    key={preset.id}
                    className="border border-[var(--border-line)] bg-[var(--bg-well)] p-2 flex flex-col justify-between gap-1.5 text-xs"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-[var(--ink-main)]">{preset.name}</span>
                        <span className="text-[10px] font-mono-num text-[var(--ink-muted)] shrink-0">
                          +{bal.detrimentPoints}/{bal.benefitPoints} · {preset.apCost}AP/{preset.spCost}SP
                        </span>
                      </div>
                      <div className="text-[10.5px] text-[var(--ink-muted)] mt-0.5 leading-snug">
                        {preset.description}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-[var(--border-line)]">
                      {onAddDutyPackageToSheet && (
                        <button
                          type="button"
                          onClick={() => handleAddDuty(preset)}
                          className="px-2 py-0.5 text-[10.5px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer hover:opacity-90 inline-flex items-center gap-1"
                        >
                          {justAddedDutyId === preset.id ? (
                            <>
                              <Check className="w-2.5 h-2.5" /> Added!
                            </>
                          ) : (
                            <>
                              <Plus className="w-2.5 h-2.5" /> Add to Sheet
                            </>
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setDutyDraft(cloneDutyPackage(preset, false));
                          flashStatus(`Loaded "${preset.name}" into Duty editor.`);
                        }}
                        className="px-2 py-0.5 text-[10.5px] font-semibold border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
                      >
                        Customize
                      </button>
                      {activePartyCode && onPublishDutyPackageToParty && (
                        <button
                          type="button"
                          onClick={() => void handlePublishDuty(cloneDutyPackage(preset, false))}
                          className="px-2 py-0.5 text-[10.5px] border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold cursor-pointer inline-flex items-center gap-1"
                        >
                          <Send className="w-2.5 h-2.5" /> Publish to Party
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Saved Duty Packages by Folder */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold flex items-center gap-1.5">
                <FolderOpen className="w-3.5 h-3.5 text-[var(--accent)]" />
                Saved Duty Packages ({savedDutyPackages.length})
              </span>
              {activePartyCode && dutyFolderFilter !== 'ALL' && onPublishDutyPackageToParty && (
                <button
                  type="button"
                  onClick={() => void handlePublishDutyFolderToParty(dutyFolderFilter)}
                  className="px-2 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer hover:opacity-90 inline-flex items-center gap-1"
                >
                  <Send className="w-3 h-3" /> Publish Folder &ldquo;{dutyFolderFilter}&rdquo; to Party
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1 text-[11px]">
              <button
                type="button"
                onClick={() => setDutyFolderFilter('ALL')}
                className={`px-2 py-0.5 border cursor-pointer ${
                  dutyFolderFilter === 'ALL'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                    : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]'
                }`}
              >
                All Folders ({savedDutyPackages.length})
              </button>
              {dutyFolders.map((f) => {
                const cnt = savedDutyPackages.filter((p) => sanitizeRuleFolder(p.folder) === f).length;
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setDutyFolderFilter(f)}
                    className={`px-2 py-0.5 border cursor-pointer ${
                      dutyFolderFilter === f
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                        : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]'
                    }`}
                  >
                    {f} ({cnt})
                  </button>
                );
              })}
            </div>

            {filteredDutyPackages.length === 0 ? (
              <div className="text-[11px] text-[var(--ink-muted)] italic py-1">
                No saved Duty Packages in this folder yet. Build one below and save it locally, to Cloud, or to your Party.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {filteredDutyPackages.map((pkg) => {
                  const isLive = partyDutyIds.has(pkg.id);
                  return (
                    <div
                      key={`${pkg.storage}:${pkg.id}`}
                      className="border border-[var(--border-line)] bg-[var(--bg-well)] p-2 space-y-1.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-[var(--ink-main)] truncate">{pkg.name}</div>
                          <div className="text-[10.5px] text-[var(--ink-muted)] flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-0.5 px-1 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                              <FolderOpen className="w-2.5 h-2.5" /> {pkg.folder}
                            </span>
                            <span className="uppercase font-mono-num">{pkg.storage}</span>
                            <span className="font-mono-num">
                              {pkg.apCost} AP / {pkg.spCost} SP
                            </span>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1 shrink-0">
                          {onAddDutyPackageToSheet && (
                            <button
                              type="button"
                              onClick={() => handleAddDuty(pkg)}
                              className="px-1.5 py-0.5 text-[10.5px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                            >
                              + Sheet
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setDutyDraft(cloneDutyPackage(pkg, true))}
                            className="px-1.5 py-0.5 text-[10.5px] border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
                          >
                            Edit
                          </button>
                          {activePartyCode && onPublishDutyPackageToParty && (
                            <button
                              type="button"
                              onClick={() => void handlePublishDuty(pkg)}
                              className={`px-1.5 py-0.5 text-[10.5px] font-semibold cursor-pointer ${
                                isLive
                                  ? 'border border-[var(--ok)] bg-[var(--bg-surface)] text-[var(--ok)]'
                                  : 'border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                              }`}
                            >
                              {isLive ? 'Re-Sync' : 'Publish'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              if (pkg.storage === 'cloud' && onDeleteCloudDutyPackage) {
                                await onDeleteCloudDutyPackage(pkg.id);
                              } else {
                                onDeleteLocalDutyPackage(pkg.id);
                              }
                              flashStatus(`Deleted "${pkg.name}".`);
                            }}
                            className="p-1 text-[var(--danger)] hover:opacity-75 cursor-pointer"
                            title="Delete saved Duty Package"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Duty Package Builder / Editor */}
          <div className="border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] pb-2">
              <div className="text-xs font-bold uppercase tracking-wide text-[var(--ink-main)]">
                Duty Package Editor (CORPS p. 20)
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`px-2 py-0.5 text-[11px] font-mono-num font-bold border ${
                    dutyBalance.netBalance === 0
                      ? 'border-[var(--ok)] text-[var(--ok)] bg-[var(--bg-well)]'
                      : 'border-[var(--warn)] text-[var(--warn)] bg-[var(--warn-soft)]'
                  }`}
                  title="CORPS p. 20: Equalize Detriments (+) and Benefits (−) toward 0 for a 0 AP / 0 SP Duty Package"
                >
                  Equalization: +{dutyBalance.detrimentPoints} / {dutyBalance.benefitPoints} ={' '}
                  {dutyBalance.netBalance >= 0 ? `+${dutyBalance.netBalance}` : dutyBalance.netBalance}{' '}
                  {dutyBalance.netBalance === 0 ? '(Balanced!)' : ''}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setDutyDraft(
                      makeEmptyDutyPackage(dutyFolderFilter === 'ALL' ? 'General' : dutyFolderFilter)
                    )
                  }
                  className="px-2 py-0.5 text-[11px] border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] cursor-pointer"
                >
                  + New Blank Package
                </button>
              </div>
            </div>

            <div className={`grid grid-cols-1 ${compact ? '' : 'sm:grid-cols-4'} gap-2 text-xs`}>
              <label className="space-y-0.5 sm:col-span-2">
                <span className="text-[10.5px] font-semibold uppercase text-[var(--ink-muted)]">
                  Duty Package Name
                </span>
                <input
                  type="text"
                  value={dutyDraft.name}
                  onChange={(e) => setDutyDraft((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Duty: City Detective, Duty: Starfleet Officer"
                  className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-xs"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[10.5px] font-semibold uppercase text-[var(--ink-muted)]">
                  Organization
                </span>
                <input
                  type="text"
                  value={dutyDraft.organization}
                  onChange={(e) => setDutyDraft((p) => ({ ...p, organization: e.target.value }))}
                  placeholder="e.g. Metro PD, Guild..."
                  className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-xs"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[10.5px] font-semibold uppercase text-[var(--ink-muted)]">
                  Folder
                </span>
                <input
                  type="text"
                  list="duty-folder-datalist"
                  value={dutyDraft.folder}
                  onChange={(e) => setDutyDraft((p) => ({ ...p, folder: e.target.value }))}
                  placeholder="General"
                  className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-xs"
                />
                <datalist id="duty-folder-datalist">
                  {dutyFolders.map((f) => (
                    <option key={f} value={f} />
                  ))}
                </datalist>
              </label>
            </div>

            <div className={`grid grid-cols-1 ${compact ? '' : 'sm:grid-cols-4'} gap-2 text-xs`}>
              <label className="space-y-0.5 sm:col-span-2">
                <span className="text-[10.5px] font-semibold uppercase text-[var(--ink-muted)]">
                  Summary / Description
                </span>
                <input
                  type="text"
                  value={dutyDraft.description}
                  onChange={(e) => setDutyDraft((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Role summary..."
                  className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-xs"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[10.5px] font-semibold uppercase text-[var(--ink-muted)]">
                  Trait AP Cost (0 = equalized)
                </span>
                <input
                  type="number"
                  min={-50}
                  max={50}
                  value={dutyDraft.apCost}
                  onChange={(e) =>
                    setDutyDraft((p) => ({
                      ...p,
                      apCost: Math.max(-50, Math.min(50, Math.round(Number(e.target.value) || 0))),
                    }))
                  }
                  className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] font-mono-num text-xs"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[10.5px] font-semibold uppercase text-[var(--ink-muted)]">
                  Trait SP Cost (0 = equalized)
                </span>
                <input
                  type="number"
                  min={-50}
                  max={50}
                  value={dutyDraft.spCost}
                  onChange={(e) =>
                    setDutyDraft((p) => ({
                      ...p,
                      spCost: Math.max(-50, Math.min(50, Math.round(Number(e.target.value) || 0))),
                    }))
                  }
                  className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] font-mono-num text-xs"
                />
              </label>
            </div>

            {/* Quick-Add CORPS p. 20 Equalization Items */}
            <div className="border border-[var(--border-line)] bg-[var(--bg-well)] p-2 space-y-1.5">
              <div className="text-[10.5px] font-semibold uppercase text-[var(--ink-muted)]">
                Quick-Add CORPS p. 20 Equalization Guidelines
              </div>
              <div className="flex flex-wrap gap-1">
                {DUTY_EQUALIZATION_TEMPLATES.map((tpl) => (
                  <button
                    key={`${tpl.kind}:${tpl.label}`}
                    type="button"
                    onClick={() => addDutyEntry(tpl.kind, tpl.label, tpl.points)}
                    title={tpl.hint}
                    className={`px-1.5 py-0.5 text-[10.5px] border cursor-pointer ${
                      tpl.kind === 'benefit'
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                    }`}
                  >
                    {tpl.kind === 'benefit' ? '−' : '+'} {tpl.label} ({tpl.points > 0 ? `+${tpl.points}` : tpl.points})
                  </button>
                ))}
              </div>
            </div>

            {/* Two-column Benefits vs Requirements/Detriments Lists */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
              {/* Benefits (Positives / Negative Equalization Points) */}
              <div className="border border-[var(--border-line)] bg-[var(--bg-well)] p-2 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[var(--accent)]">
                    Benefits / Authorities ({dutyBalance.benefitPoints} pts)
                  </span>
                  <button
                    type="button"
                    onClick={() => addDutyEntry('benefit', '', -1)}
                    className="px-1.5 py-0.5 text-[10.5px] border border-[var(--accent)] bg-[var(--bg-surface)] text-[var(--accent)] cursor-pointer"
                  >
                    + Benefit
                  </button>
                </div>
                {dutyDraft.entries.filter((e) => e.kind === 'benefit').length === 0 ? (
                  <div className="text-[11px] text-[var(--ink-muted)] italic">No benefits added yet.</div>
                ) : (
                  dutyDraft.entries
                    .filter((e) => e.kind === 'benefit')
                    .map((entry) => (
                      <div key={entry.id} className="flex items-center gap-1">
                        <input
                          type="text"
                          value={entry.label}
                          onChange={(e) => updateDutyEntry(entry.id, { label: e.target.value })}
                          placeholder="Benefit, permit, authority, contact..."
                          className="flex-1 min-w-0 px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[11px]"
                        />
                        <input
                          type="number"
                          max={0}
                          min={-30}
                          value={entry.points > 0 ? -entry.points : entry.points}
                          onChange={(e) => {
                            const v = Math.round(Number(e.target.value) || 0);
                            updateDutyEntry(entry.id, { points: v > 0 ? -v : v });
                          }}
                          className="w-12 px-1 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] font-mono-num text-center text-[11px]"
                          title="CORPS p. 20 Benefit points (negative)"
                        />
                        <button
                          type="button"
                          onClick={() => removeDutyEntry(entry.id)}
                          className="text-[var(--danger)] font-bold px-1 cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    ))
                )}
              </div>

              {/* Requirements & Detriments (Negatives / Positive Equalization Points) */}
              <div className="border border-[var(--border-line)] bg-[var(--bg-well)] p-2 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[var(--ink-main)]">
                    Requirements &amp; Detriments (+{dutyBalance.detrimentPoints} pts)
                  </span>
                  <button
                    type="button"
                    onClick={() => addDutyEntry('detriment', '', 2)}
                    className="px-1.5 py-0.5 text-[10.5px] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] cursor-pointer"
                  >
                    + Requirement / Detriment
                  </button>
                </div>
                {dutyDraft.entries.filter((e) => e.kind === 'detriment').length === 0 ? (
                  <div className="text-[11px] text-[var(--ink-muted)] italic">
                    No requirements or detriments added yet.
                  </div>
                ) : (
                  dutyDraft.entries
                    .filter((e) => e.kind === 'detriment')
                    .map((entry) => (
                      <div key={entry.id} className="flex items-center gap-1">
                        <input
                          type="text"
                          value={entry.label}
                          onChange={(e) => updateDutyEntry(entry.id, { label: e.target.value })}
                          placeholder="Min attr/skill, Enemy, Can't/Must have..."
                          className="flex-1 min-w-0 px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[11px]"
                        />
                        <input
                          type="number"
                          min={0}
                          max={30}
                          value={Math.abs(entry.points)}
                          onChange={(e) => {
                            const v = Math.abs(Math.round(Number(e.target.value) || 0));
                            updateDutyEntry(entry.id, { points: v });
                          }}
                          className="w-12 px-1 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] font-mono-num text-center text-[11px]"
                          title="CORPS p. 20 Detriment/Requirement points (positive)"
                        />
                        <button
                          type="button"
                          onClick={() => removeDutyEntry(entry.id)}
                          className="text-[var(--danger)] font-bold px-1 cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    ))
                )}
              </div>
            </div>

            <label className="block space-y-0.5 text-xs">
              <span className="text-[10.5px] font-semibold uppercase text-[var(--ink-muted)]">
                Extra Notes (optional, appended to Trait note)
              </span>
              <input
                type="text"
                value={dutyDraft.extraNotes || ''}
                onChange={(e) => setDutyDraft((p) => ({ ...p, extraNotes: e.target.value }))}
                placeholder="Additional GM rulings or jurisdiction details..."
                className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-xs"
              />
            </label>

            {/* Live Trait Preview */}
            <div className="border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] p-2 space-y-0.5 text-[11px]">
              <div className="font-semibold text-[var(--ink-muted)] uppercase text-[10px]">
                Character Sheet Trait Preview (Added to Advantages &amp; Disadvantages)
              </div>
              <div className="font-bold text-[var(--ink-main)]">
                {dutyDraft.name.trim()
                  ? /^duty\b/i.test(dutyDraft.name.trim())
                    ? dutyDraft.name.trim()
                    : `Duty: ${dutyDraft.name.trim()}`
                  : 'Duty: (Unnamed)'}{' '}
                <span className="font-mono-num font-normal text-[var(--ink-muted)]">
                  [{dutyDraft.apCost} AP / {dutyDraft.spCost} SP]
                </span>
              </div>
              <div className="text-[var(--ink-muted)] leading-snug">
                {formatDutyPackageTraitNote(dutyDraft) || 'Add benefits or detriments to populate the trait note.'}
              </div>
            </div>

            {/* Save / Publish / Add to Sheet Buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-line)]">
              <button
                type="button"
                onClick={handleSaveDutyLocal}
                className="px-3 py-1.5 text-xs font-semibold border border-[var(--border-strong)] bg-[var(--bg-well)] hover:border-[var(--accent)] cursor-pointer inline-flex items-center gap-1"
              >
                <HardDrive className="w-3.5 h-3.5" /> Save Local
              </button>
              {userUid && onSaveCloudDutyPackage && (
                <button
                  type="button"
                  onClick={() => void handleSaveDutyCloud()}
                  className="px-3 py-1.5 text-xs font-semibold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-90 cursor-pointer inline-flex items-center gap-1"
                >
                  <Cloud className="w-3.5 h-3.5" /> Save to Cloud
                </button>
              )}
              {activePartyCode && onPublishDutyPackageToParty && (
                <button
                  type="button"
                  onClick={async () => {
                    const ready = validateDutyDraft();
                    if (!ready) return;
                    onSaveLocalDutyPackage(ready);
                    if (userUid && onSaveCloudDutyPackage) {
                      try {
                        await onSaveCloudDutyPackage(ready);
                      } catch {
                        // still publish to party
                      }
                    }
                    await handlePublishDuty(ready);
                  }}
                  className="px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer inline-flex items-center gap-1"
                >
                  <Send className="w-3.5 h-3.5" /> Save &amp; Publish to Party
                </button>
              )}
              {onAddDutyPackageToSheet && (
                <button
                  type="button"
                  onClick={() => {
                    const ready = validateDutyDraft();
                    if (!ready) return;
                    handleAddDuty(ready);
                  }}
                  className="px-3 py-1.5 text-xs font-semibold border border-[var(--ok)] bg-[var(--bg-surface)] text-[var(--ok)] hover:opacity-90 cursor-pointer inline-flex items-center gap-1 ml-auto"
                >
                  <Plus className="w-3.5 h-3.5" /> Add to {activeCharacterName || 'Active Sheet'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
