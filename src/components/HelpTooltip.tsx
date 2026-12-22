import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle, X } from 'lucide-react';
import { lookupFieldTooltip, FieldTip } from '../data/fieldTooltips';
import { backdropDismissProps } from '../utils/modalBackdrop';
import { useAnchoredPopoverPosition } from './ViewportPopover';

interface HelpTooltipProps {
  label: string;
  tipKey?: string;
  customTip?: FieldTip;
  children: React.ReactNode;
}

/**
 * Desktop (pointer: fine): Displays a technical rulebook formula popover after hovering 1.0s (1000ms).
 * Mobile / touch (< sm): Provides a compact tap-to-open info trigger and viewport-safe bottom card
 * so tooltips never clip offscreen and remain easy to read on phones.
 */
export const HelpTooltip: React.FC<HelpTooltipProps> = ({ label, tipKey, customTip, children }) => {
  const tip = customTip || lookupFieldTooltip(label, tipKey);
  const [hoverOpen, setHoverOpen] = useState(false);
  const [tapOpen, setTapOpen] = useState(false);
  const timerRef = useRef<number | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const hoverPos = useAnchoredPopoverPosition(hoverOpen, wrapRef, {
    preferredWidth: 320,
    minWidth: 220,
    align: 'auto',
    preferVertical: 'above',
    minPreferredHeight: 190,
    gap: 6,
  });

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!tapOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTapOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tapOpen]);

  if (!tip) return <>{children}</>;

  const isTouchOnly = () =>
    typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(hover: none)').matches;

  const handleEnter = () => {
    if (isTouchOnly()) return;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setHoverOpen(true);
    }, 1000);
  };

  const handleLeave = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setHoverOpen(false);
  };

  return (
    <div
      ref={wrapRef}
      className="relative"
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
    >
      <div className="flex items-center gap-1.5">
        <div className="flex-1 min-w-0">{children}</div>
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setTapOpen((o) => !o);
          }}
          aria-label={`Rulebook explanation for ${label}`}
          className="sm:hidden shrink-0 w-9 h-9 flex items-center justify-center border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--accent)] active:text-[var(--accent)] touch-manipulation cursor-pointer"
        >
          <HelpCircle className="w-4 h-4" />
        </button>
      </div>

      {/* Desktop 1-second hover popover (portaled to stay clear of overflow clipping and sidebar) */}
      {hoverOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            style={
              hoverPos
                ? {
                    position: 'fixed',
                    left: hoverPos.left,
                    width: hoverPos.width,
                    maxHeight: hoverPos.maxHeight,
                    ...(hoverPos.top !== undefined
                      ? { top: hoverPos.top }
                      : { bottom: hoverPos.bottom }),
                  }
                : { position: 'fixed', visibility: 'hidden', left: 0, top: 0, width: 320 }
            }
            className="hidden sm:block pointer-events-none z-[55] overflow-y-auto border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] shadow-lg p-3 text-[11px] leading-snug"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-line)] pb-1.5 mb-2">
              <span className="font-mono font-bold text-[11px] text-[var(--accent)]">{label}</span>
              <span className="text-[9px] uppercase tracking-wider text-[var(--ink-muted)] shrink-0">CORPS / VDS Rule</span>
            </div>
            <div className="mb-2">
              <div className="text-[9px] uppercase tracking-wider font-semibold text-[var(--ink-muted)] mb-0.5">The Rule</div>
              <p className="text-[var(--ink-main)]">{tip.rule || tip.summary}</p>
              {tip.rule && tip.summary !== tip.rule && (
                <p className="text-[var(--ink-muted)] mt-1 text-[10.5px]">{tip.summary}</p>
              )}
            </div>
            {tip.formula && (
              <div className="mb-2">
                <div className="text-[9px] uppercase tracking-wider font-semibold text-[var(--ink-muted)] mb-0.5">Formula</div>
                <div className="font-mono text-[10px] bg-[var(--bg-well)] border border-[var(--border-line)] px-2 py-1 text-[var(--ink-main)] break-words">
                  {tip.formula}
                </div>
              </div>
            )}
            <div>
              <div className="text-[9px] uppercase tracking-wider font-semibold text-[var(--ink-muted)] mb-0.5">Gameplay Effect</div>
              <p className="text-[var(--ink-muted)] text-[10.5px]">{tip.effect}</p>
            </div>
          </div>,
          document.body
        )}

      {/* Mobile tap-to-open bottom sheet card */}
      {tapOpen && (
        <div
          data-scroll-lock-overlay="true"
          className="fixed inset-0 z-50 bg-black/40 flex items-end justify-center p-3 pb-[calc(4.25rem+env(safe-area-inset-bottom,0px))] sm:hidden"
          {...backdropDismissProps(() => setTapOpen(false))}
        >
          <div
            role="dialog"
            aria-label={label}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] shadow-xl p-3.5 text-xs leading-relaxed"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border-line)] pb-2 mb-2.5">
              <div>
                <div className="font-mono font-bold text-xs text-[var(--accent)]">{label}</div>
                <div className="text-[10px] text-[var(--ink-muted)]">CORPS / VDS Rulebook &amp; Formula</div>
              </div>
              <button
                type="button"
                onClick={() => setTapOpen(false)}
                aria-label="Close formula info"
                className="w-10 h-10 -mr-1 -mt-1 flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mb-2.5">
              <div className="text-[10px] uppercase tracking-wider font-semibold text-[var(--ink-muted)] mb-0.5">The Rule</div>
              <p className="text-[var(--ink-main)]">{tip.rule || tip.summary}</p>
              {tip.rule && tip.summary !== tip.rule && (
                <p className="text-[var(--ink-muted)] mt-1 text-[11px]">{tip.summary}</p>
              )}
            </div>
            {tip.formula && (
              <div className="mb-2.5">
                <div className="text-[10px] uppercase tracking-wider font-semibold text-[var(--ink-muted)] mb-0.5">Formula</div>
                <div className="font-mono text-[11px] bg-[var(--bg-well)] border border-[var(--border-line)] px-2 py-1.5 text-[var(--ink-main)] break-words">
                  {tip.formula}
                </div>
              </div>
            )}
            <div>
              <div className="text-[10px] uppercase tracking-wider font-semibold text-[var(--ink-muted)] mb-0.5">Gameplay Effect</div>
              <p className="text-[var(--ink-muted)]">{tip.effect}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
