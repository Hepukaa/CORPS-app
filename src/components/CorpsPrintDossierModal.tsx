import React from 'react';
import { Printer, X } from 'lucide-react';
import {
  CHAR_ATTR_KEYS,
  CharDerived,
  CorpsCharacter,
  HitLocKey,
} from '../engine/characterMath';
import { CharacterPortrait } from './CharacterPortrait';
import type { CloudMediaScope } from '../lib/storage';

interface CorpsPrintDossierModalProps {
  open: boolean;
  onClose: () => void;
  character: CorpsCharacter;
  derived: CharDerived;
  portraitCloudScope?: CloudMediaScope | null;
}

export const CorpsPrintDossierModal: React.FC<CorpsPrintDossierModalProps> = ({
  open,
  onClose,
  character,
  derived,
  portraitCloudScope,
}) => {
  if (!open) return null;

  const handleTriggerPrint = () => {
    document.body.classList.add('corps-printing-dossier');
    window.print();
    window.setTimeout(() => {
      document.body.classList.remove('corps-printing-dossier');
    }, 350);
  };

  const totalNl = (Object.keys(character.hitLocs) as HitLocKey[]).reduce(
    (s, k) => s + Math.max(0, character.hitLocs[k]?.nl || 0),
    0
  );
  const totalLt = (Object.keys(character.hitLocs) as HitLocKey[]).reduce(
    (s, k) => s + Math.max(0, character.hitLocs[k]?.lt || 0),
    0
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Printable CORPS Character Sheet"
      className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-2 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="corps-print-dossier-sheet w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-white text-black border-2 border-slate-800 shadow-2xl p-4 sm:p-6 space-y-4 text-xs">
        {/* Screen-only toolbar */}
        <div className="corps-no-print flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-300">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Printable CORPS Dossier (PDF / Tabletop)</h2>
            <p className="text-[11px] text-slate-600">
              High-contrast 2-page layout ready for printing or Save as PDF.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTriggerPrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border border-slate-400 text-slate-800 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Close
            </button>
          </div>
        </div>

        {/* PAGE 1: IDENTITY, STATS, LOCATIONS & IMPAIRMENT, TRAITS */}
        <div className="space-y-3">
          {/* Header Banner */}
          <div className="flex items-start justify-between gap-4 border-b-2 border-slate-900 pb-2.5">
            <div className="flex items-start gap-3 min-w-0 flex-1">
              <div className="w-16 h-16 border border-slate-700 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
                <CharacterPortrait
                  character={character}
                  cloudScope={portraitCloudScope}
                  alt={character.name || 'Operative'}
                  className="w-full h-full object-contain"
                  fallback={
                    <span className="font-mono font-bold text-sm text-slate-500">
                      {(character.name || 'OP').slice(0, 2).toUpperCase()}
                    </span>
                  }
                />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <h1 className="text-xl font-black uppercase tracking-tight leading-tight text-slate-950 truncate">
                  {character.name || 'Unnamed Operative'}
                </h1>
                <div className="text-[11px] font-semibold text-slate-700">
                  {character.occupation || 'No Occupation'}
                  {character.folder ? ` · ${character.folder}` : ''}
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[10.5px] font-mono text-slate-800 pt-0.5">
                  <span>Age: <strong>{character.age}</strong></span>
                  <span>Height: <strong>{Math.round(derived.effectiveHeightCm)} cm</strong></span>
                  <span>Mass: <strong>{Math.round(derived.effectiveWeightKg)} kg</strong></span>
                  <span>Size: <strong>{derived.sizeLevel}</strong></span>
                  <span>AP: <strong>{derived.remainingAp}/{derived.totalApBudget}</strong></span>
                  <span>SP: <strong>{derived.remainingSp}/{derived.totalSpBudget}</strong></span>
                </div>
              </div>
            </div>
            <div className="text-right font-mono text-[10.5px] shrink-0 space-y-0.5">
              <div className="font-black text-xs tracking-wider uppercase text-slate-900">CORPS v1.0</div>
              <div>Bank: <strong>{derived.inTheBankCr.toLocaleString()} Cr</strong></div>
              <div>Income: <strong>{derived.monthlyIncomeCr.toLocaleString()} Cr/mo</strong></div>
              <div>Load: <strong>{derived.carriedMassKg.toFixed(1)} kg</strong></div>
            </div>
          </div>

          {/* Primary & Derived Attributes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="border border-slate-800 p-2">
              <div className="text-[10px] font-black uppercase tracking-wider border-b border-slate-300 pb-1 mb-1.5">
                Primary Attributes
              </div>
              <table className="w-full text-[11px] font-mono border-collapse">
                <thead>
                  <tr className="border-b border-slate-300 text-slate-600 text-left">
                    <th className="py-0.5">Attr</th>
                    <th className="py-0.5 text-center">Base</th>
                    <th className="py-0.5 text-center">Eff</th>
                    <th className="py-0.5 text-center">Apt</th>
                    <th className="py-0.5 text-center">Roll (2×)</th>
                  </tr>
                </thead>
                <tbody>
                  {CHAR_ATTR_KEYS.map((k) => {
                    const base = character.attrs[k];
                    const cur = derived.effectiveAttrs[k];
                    const apt = derived.attrApt[k];
                    return (
                      <tr key={k} className="border-b border-slate-200 last:border-b-0">
                        <td className="py-0.5 font-bold">{k}</td>
                        <td className="py-0.5 text-center">{base}</td>
                        <td className="py-0.5 text-center font-bold">{cur}</td>
                        <td className="py-0.5 text-center">{apt}</td>
                        <td className="py-0.5 text-center">{Math.round(cur * 2)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="border border-slate-800 p-2 space-y-1.5">
              <div className="text-[10px] font-black uppercase tracking-wider border-b border-slate-300 pb-1">
                Combat, Defense &amp; Health
              </div>
              <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                <div className="border border-slate-300 px-1.5 py-1">
                  <div className="text-[9.5px] text-slate-600">Current HLT</div>
                  <div className="font-bold">{derived.currentHlt} / {derived.effectiveAttrs.HLT}</div>
                </div>
                <div className="border border-slate-300 px-1.5 py-1">
                  <div className="text-[9.5px] text-slate-600">Exertion Used</div>
                  <div className="font-bold">{derived.totalExertionUsed} (Pen {derived.exertionPenalty})</div>
                </div>
                <div className="border border-slate-300 px-1.5 py-1">
                  <div className="text-[9.5px] text-slate-600">Defense (Base / Dodge)</div>
                  <div className="font-bold">{derived.baseDefense} / {derived.plusDodge}</div>
                </div>
                <div className="border border-slate-300 px-1.5 py-1">
                  <div className="text-[9.5px] text-slate-600">Punch / Kick</div>
                  <div className="font-bold">{derived.punchDamageDisplay} / {derived.kickDamageDisplay}</div>
                </div>
                <div className="border border-slate-300 px-1.5 py-1">
                  <div className="text-[9.5px] text-slate-600">Damage Totals</div>
                  <div className="font-bold">NL {totalNl} · LT {totalLt}</div>
                </div>
                <div className="border border-slate-300 px-1.5 py-1">
                  <div className="text-[9.5px] text-slate-600">Encumbrance / Bleed</div>
                  <div className="font-bold">{derived.encumbrancePenalty} / {derived.activeBleedersCount} bleed</div>
                </div>
              </div>
            </div>
          </div>

          {/* Hit Locations & Impairment */}
          <div className="border border-slate-800 p-2">
            <div className="text-[10px] font-black uppercase tracking-wider border-b border-slate-300 pb-1 mb-1">
              Hit Locations, Armor &amp; Impairment
            </div>
            <table className="w-full text-[10.5px] font-mono border-collapse">
              <thead>
                <tr className="border-b border-slate-300 text-slate-600 text-left">
                  <th className="py-0.5">Location</th>
                  <th className="py-0.5 text-center">AV</th>
                  <th className="py-0.5 text-center">NL</th>
                  <th className="py-0.5 text-center">LT</th>
                  <th className="py-0.5 text-center">Imp</th>
                  <th className="py-0.5 text-center">BT / Status</th>
                </tr>
              </thead>
              <tbody>
                {derived.hitLocRows.map((row) => {
                  const rawLoc = character.hitLocs[row.key];
                  return (
                    <tr key={row.key} className="border-b border-slate-200 last:border-b-0">
                      <td className="py-0.5 font-sans font-semibold">{row.label}</td>
                      <td className="py-0.5 text-center">{row.armorAv}</td>
                      <td className="py-0.5 text-center">{row.nl}</td>
                      <td className="py-0.5 text-center font-bold">{row.lt}</td>
                      <td className="py-0.5 text-center">{row.imp > 0 ? `+${row.imp}` : '0'}</td>
                      <td className="py-0.5 text-center font-sans text-[9.5px]">
                        BT {row.bt}
                        {rawLoc?.brokenBone ? ` · Broken (${rawLoc.ltHealProgress || 0}/4)` : ''}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Advantages / Disadvantages & Powers */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="border border-slate-800 p-2">
              <div className="text-[10px] font-black uppercase tracking-wider border-b border-slate-300 pb-1 mb-1">
                Advantages &amp; Disadvantages ({character.advDisads.length})
              </div>
              {character.advDisads.length === 0 ? (
                <div className="text-[10.5px] text-slate-500">None recorded.</div>
              ) : (
                <ul className="space-y-0.5 text-[10.5px]">
                  {character.advDisads.map((t) => (
                    <li key={t.id} className="flex justify-between gap-2 border-b border-slate-100 pb-0.5">
                      <span className="truncate">
                        <strong>{t.name}</strong>
                        {t.note ? <span className="text-slate-600"> — {t.note}</span> : null}
                      </span>
                      <span className="font-mono shrink-0">
                        {t.ap !== 0 ? `${t.ap > 0 ? `+${t.ap}` : t.ap} AP` : ''}
                        {t.ap !== 0 && t.sp !== 0 ? ' / ' : ''}
                        {t.sp !== 0 ? `${t.sp > 0 ? `+${t.sp}` : t.sp} SP` : ''}
                        {t.ap === 0 && t.sp === 0 ? '0' : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="border border-slate-800 p-2">
              <div className="text-[10px] font-black uppercase tracking-wider border-b border-slate-300 pb-1 mb-1">
                Powers &amp; Notes
              </div>
              {(character.powers || []).length > 0 && (
                <ul className="space-y-0.5 text-[10.5px] mb-1.5">
                  {(character.powers || []).map((p) => (
                    <li key={p.id} className="flex justify-between gap-2 border-b border-slate-100 pb-0.5">
                      <span className="font-semibold truncate">{p.name}</span>
                      <span className="font-mono shrink-0">
                        Lvl {p.powerLevel} ({p.apCost} AP{p.spCost ? ` / ${p.spCost} SP` : ''})
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {character.notes ? (
                <div className="text-[10.5px] whitespace-pre-wrap text-slate-800">{character.notes}</div>
              ) : (character.powers || []).length === 0 ? (
                <div className="text-[10.5px] text-slate-500">No powers or notes.</div>
              ) : null}
            </div>
          </div>
        </div>

        {/* PAGE 2: SKILLS & EQUIPMENT */}
        <div className="space-y-3 pt-2 border-t-2 border-slate-900" style={{ breakBefore: 'page' }}>
          {/* Skills */}
          <div className="border border-slate-800 p-2">
            <div className="text-[10px] font-black uppercase tracking-wider border-b border-slate-300 pb-1 mb-1">
              Skills ({derived.skillsComputed.length})
            </div>
            {derived.skillsComputed.length === 0 ? (
              <div className="text-[10.5px] text-slate-500">No skills recorded.</div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
                {derived.skillsComputed.map((row) => (
                  <React.Fragment key={row.id}>
                    <div className="flex items-center justify-between gap-1 py-0.5 border-b border-slate-200 text-[10.5px]">
                      <span className="truncate">
                        <strong>{row.name}</strong>{' '}
                        <span className="text-[9.5px] font-mono text-slate-600">({row.attr})</span>
                      </span>
                      <span className="font-mono shrink-0">
                        Lvl <strong>{row.effectiveLevel}</strong> · {row.totalSp} SP
                      </span>
                    </div>
                    {row.secondaryComputed.map((sec) => (
                      <React.Fragment key={sec.id}>
                        <div className="flex items-center justify-between gap-1 py-0.5 pl-3 border-b border-slate-100 text-[10px]">
                          <span className="truncate">
                            ↳ <span className="font-semibold">{sec.name}</span>
                          </span>
                          <span className="font-mono shrink-0">
                            Lvl <strong>{sec.totalLevel}</strong> · {sec.cost} SP
                          </span>
                        </div>
                        {sec.tertiaryComputed.map((ter) => (
                          <div
                            key={ter.id}
                            className="flex items-center justify-between gap-1 py-0.5 pl-6 border-b border-slate-100 text-[9.5px]"
                          >
                            <span className="truncate">↳↳ {ter.name}</span>
                            <span className="font-mono shrink-0">
                              Lvl <strong>{ter.totalLevel}</strong> · {ter.cost} SP
                            </span>
                          </div>
                        ))}
                      </React.Fragment>
                    ))}
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>

          {/* Equipment & Gear */}
          <div className="border border-slate-800 p-2">
            <div className="text-[10px] font-black uppercase tracking-wider border-b border-slate-300 pb-1 mb-1">
              Equipment, Weapons &amp; Armor ({character.equipment.length})
            </div>
            {character.equipment.length === 0 ? (
              <div className="text-[10.5px] text-slate-500">No equipment recorded.</div>
            ) : (
              <table className="w-full text-[10.5px] border-collapse">
                <thead>
                  <tr className="border-b border-slate-300 text-slate-600 text-left font-mono">
                    <th className="py-0.5">Item</th>
                    <th className="py-0.5 text-center">Mass</th>
                    <th className="py-0.5 text-center">Cost</th>
                    <th className="py-0.5">Summary / Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {character.equipment.map((eq) => (
                    <tr key={eq.id} className="border-b border-slate-200 last:border-b-0">
                      <td className="py-0.5 font-semibold">
                        {eq.name}
                        {eq.readiness === 'stowed' ? ' [Stowed]' : eq.equipped ? ' [Eq]' : ''}
                      </td>
                      <td className="py-0.5 text-center font-mono">{eq.massKg.toFixed(1)}kg</td>
                      <td className="py-0.5 text-center font-mono">{eq.costCr.toLocaleString()}Cr</td>
                      <td className="py-0.5 text-slate-700">{eq.summaryText || eq.notes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
