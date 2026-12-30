import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';

export interface SearchableSelectOption {
  value: string;
  label: string;
  group?: string;
  badge?: string;
  sublabel?: string;
  keywords?: string;
  disabled?: boolean;
}

export interface SearchableSelectProps {
  value: string;
  options: SearchableSelectOption[];
  onChange: (value: string, option?: SearchableSelectOption) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  compact?: boolean;
  className?: string;
  menuMinWidth?: number;
  ariaLabel?: string;
  showSearch?: boolean;
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  value,
  options,
  onChange,
  placeholder = 'Select an option…',
  searchPlaceholder = 'Type to search…',
  emptyText = 'No matching options',
  disabled = false,
  compact = false,
  className = '',
  menuMinWidth = 260,
  ariaLabel,
  showSearch = true,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const [coords, setCoords] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value) || null,
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    const tokens = q.split(/\s+/).filter(Boolean);
    return options.filter((o) => {
      const hay = `${o.label} ${o.group || ''} ${o.badge || ''} ${o.sublabel || ''} ${o.keywords || ''}`.toLowerCase();
      return tokens.every((tk) => hay.includes(tk));
    });
  }, [options, query]);

  // Group filtered options while preserving order
  const grouped = useMemo(() => {
    const groups: Array<{ group: string; items: Array<{ opt: SearchableSelectOption; flatIndex: number }> }> = [];
    const byName = new Map<string, { group: string; items: Array<{ opt: SearchableSelectOption; flatIndex: number }> }>();
    filtered.forEach((opt, flatIndex) => {
      const g = opt.group || '';
      let bucket = byName.get(g);
      if (!bucket) {
        bucket = { group: g, items: [] };
        byName.set(g, bucket);
        groups.push(bucket);
      }
      bucket.items.push({ opt, flatIndex });
    });
    return groups;
  }, [filtered]);

  const computeCoords = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;
    const width = Math.min(Math.max(rect.width, menuMinWidth), vw - margin * 2);

    let left = rect.left;
    if (left + width > vw - margin) {
      left = Math.max(margin, vw - margin - width);
    }
    if (left < margin) left = margin;

    const spaceBelow = vh - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const preferUp = spaceBelow < 220 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(160, Math.min(340, (preferUp ? spaceAbove : spaceBelow) - 8));
    const top = preferUp ? Math.max(margin, rect.top - maxHeight - 4) : rect.bottom + 3;

    setCoords({ top, left, width, maxHeight });
  };

  useEffect(() => {
    if (!open) return;
    computeCoords();
    const onScrollOrResize = () => computeCoords();
    const onMouseDown = (e: MouseEvent) => {
      const t = e.target as Node | null;
      if (triggerRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setOpen(false);
    };
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [open, menuMinWidth]);

  useEffect(() => {
    if (open) {
      setQuery('');
      const idx = Math.max(0, options.findIndex((o) => o.value === value));
      setActiveIdx(idx);
      if (showSearch) {
        window.requestAnimationFrame(() => searchInputRef.current?.focus());
      }
    }
  }, [open]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  const handleSelect = (opt: SearchableSelectOption) => {
    if (opt.disabled) return;
    onChange(opt.value, opt);
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault();
        if (!disabled) setOpen(true);
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((prev) => Math.min(filtered.length - 1, prev + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((prev) => Math.max(0, prev - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filtered[activeIdx];
      if (target) handleSelect(target);
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((v) => !v)}
        onKeyDown={handleKeyDown}
        className={`inline-flex items-center justify-between gap-1.5 text-left border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] focus:outline-none focus:border-[var(--accent)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer min-w-0 ${
          compact ? 'px-1.5 py-0.5 text-[11px]' : 'px-2 py-1 text-[11.5px]'
        } ${className}`}
      >
        <span className="truncate flex-1 min-w-0">
          {selectedOption ? (
            <span className="inline-flex items-center gap-1.5 min-w-0 max-w-full">
              <span className="truncate font-medium">{selectedOption.label}</span>
              {selectedOption.badge && (
                <span className="text-[10px] font-mono-num text-[var(--accent)] shrink-0">
                  {selectedOption.badge}
                </span>
              )}
            </span>
          ) : (
            <span className="text-[var(--ink-muted)] truncate">{value || placeholder}</span>
          )}
        </span>
        <ChevronDown className={`w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            data-prevent-scroll-chain="true"
            onKeyDown={handleKeyDown}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: coords.width,
              maxHeight: coords.maxHeight,
              zIndex: 130,
            }}
            className="flex flex-col border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] shadow-2xl overflow-hidden"
          >
            {showSearch && (
              <div className="flex items-center gap-1.5 px-2 py-1.5 border-b border-[var(--border-line)] bg-[var(--bg-well)] shrink-0">
                <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="flex-1 min-w-0 bg-transparent text-xs text-[var(--ink-main)] placeholder:text-[var(--ink-muted)] focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}

            <div className="overflow-y-auto flex-1 divide-y divide-[var(--border-line)]/50">
              {filtered.length === 0 ? (
                <div className="px-3 py-4 text-center text-[11px] text-[var(--ink-muted)]">
                  {emptyText}
                </div>
              ) : (
                grouped.map((grp) => (
                  <div key={grp.group || '_default'}>
                    {grp.group && (
                      <div className="sticky top-0 z-10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider bg-[var(--bg-well)] text-[var(--ink-muted)] border-b border-[var(--border-line)]">
                        {grp.group}
                      </div>
                    )}
                    <div className="py-0.5">
                      {grp.items.map(({ opt, flatIndex }) => {
                        const isSelected = opt.value === value;
                        const isActive = flatIndex === activeIdx;
                        return (
                          <button
                            key={`${grp.group}_${opt.value}_${flatIndex}`}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            disabled={opt.disabled}
                            onMouseEnter={() => setActiveIdx(flatIndex)}
                            onClick={() => handleSelect(opt)}
                            className={`w-full text-left px-2.5 py-1.5 flex items-start justify-between gap-2 text-xs transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                              isSelected
                                ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                                : isActive
                                  ? 'bg-[var(--bg-well)] text-[var(--ink-main)]'
                                  : 'bg-[var(--bg-surface)] text-[var(--ink-main)] hover:bg-[var(--bg-well)]'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                {isSelected && <Check className="w-3 h-3 text-[var(--accent)] shrink-0" />}
                                <span className="truncate">{opt.label}</span>
                              </div>
                              {opt.sublabel && (
                                <div className="text-[10px] text-[var(--ink-muted)] truncate mt-0.5 font-normal">
                                  {opt.sublabel}
                                </div>
                              )}
                            </div>
                            {opt.badge && (
                              <span className="shrink-0 px-1.5 py-0.5 text-[10px] font-mono-num border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]">
                                {opt.badge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
