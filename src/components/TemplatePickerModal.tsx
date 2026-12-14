import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Layers, Search, X, ArrowRight } from 'lucide-react';
import {
  BUILD_TEMPLATES,
  BuildTemplate,
  TEMPLATE_GROUP_LABELS,
  TemplateGroup,
} from '../data/templates';
import { backdropDismissProps } from '../utils/modalBackdrop';

interface TemplatePickerModalProps {
  open: boolean;
  onClose: () => void;
  onApplyTemplate: (tpl: BuildTemplate) => void;
  onStartTutorialWithTemplate: (tpl: BuildTemplate) => void;
  onStartBlankTutorial: () => void;
}

export const TemplatePickerModal: React.FC<TemplatePickerModalProps> = ({
  open,
  onClose,
  onApplyTemplate,
  onStartTutorialWithTemplate,
  onStartBlankTutorial,
}) => {
  const [group, setGroup] = useState<'all' | TemplateGroup>('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return BUILD_TEMPLATES.filter((t) => {
      if (group !== 'all' && t.group !== group) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.tagline.toLowerCase().includes(q) ||
        t.highlights.toLowerCase().includes(q)
      );
    });
  }, [group, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="templates-modal-title"
      {...backdropDismissProps(onClose)}
    >
      <div className="w-full sm:max-w-4xl max-h-[92vh] sm:max-h-[86vh] flex flex-col bg-[var(--bg-surface)] text-[var(--ink-main)] border-2 border-[var(--border-strong)] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-4 py-3.5 border-b border-[var(--border-line)] bg-[var(--bg-well)] shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <h2 id="templates-modal-title" className="text-base font-bold font-display text-[var(--ink-main)]">
                Optional Starter Templates
              </h2>
            </div>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">
              Pick a ready-made starting point to build faster, customize it step-by-step in the tutorial, or close this to keep building on your own.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close templates"
            className="min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search & Category Filter */}
        <div className="px-4 py-3 border-b border-[var(--border-line)] bg-[var(--bg-well)] space-y-2.5 shrink-0">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search templates (e.g. pistol, racing car, sniper, kevlar, spaceship)..."
                className="w-full min-h-[40px] sm:min-h-0 pl-8 pr-3 py-1.5 text-base sm:text-xs bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartBlankTutorial();
              }}
              className="min-h-[40px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold border border-[var(--accent)] text-[var(--accent)] bg-[var(--bg-surface)] hover:bg-[var(--accent-soft)] flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer touch-manipulation"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Skip Templates · Build from Scratch
            </button>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap">
            {TEMPLATE_GROUP_LABELS.map((g) => {
              const active = group === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGroup(g.id)}
                  className={`min-h-[36px] sm:min-h-0 px-2.5 py-1 text-xs border whitespace-nowrap shrink-0 cursor-pointer touch-manipulation transition-colors ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                      : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                  }`}
                >
                  {g.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Template Grid */}
        <div className="flex-1 overflow-y-auto p-4 bg-[var(--bg-canvas)]">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-xs text-[var(--ink-muted)]">
              No starter templates match "{query}". Try clearing your search or choose another category.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filtered.map((tpl) => (
                <div
                  key={tpl.id}
                  className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3.5 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-sm font-bold text-[var(--ink-main)] leading-snug">
                        {tpl.name}
                      </h3>
                      <span className="font-mono-num text-[11px] text-[var(--ink-muted)] shrink-0">
                        TL {tpl.tl}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--ink-muted)] mt-1 leading-relaxed">
                      {tpl.tagline}
                    </p>
                    <p className="font-mono-num text-[11px] text-[var(--accent)] mt-2">
                      {tpl.highlights}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-line)]">
                    <button
                      type="button"
                      onClick={() => {
                        onApplyTemplate(tpl);
                        onClose();
                      }}
                      className="flex-1 min-h-[40px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
                    >
                      Use Template
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onStartTutorialWithTemplate(tpl);
                      }}
                      className="min-h-[40px] sm:min-h-0 px-3 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      Tutorial
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
