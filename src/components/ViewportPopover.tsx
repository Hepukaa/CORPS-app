import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const SIDEBAR_SELECTOR = '[aria-label="Workbench Comms and Party Sidebar"]';

export interface AnchoredPopoverPosition {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
}

export interface AnchoredPopoverOptions {
  /** Desired popover width in px before viewport/sidebar clamping. */
  preferredWidth: number;
  /** Minimum usable width before falling back to full viewport width on tiny screens. */
  minWidth?: number;
  /** Preferred horizontal alignment relative to anchor. */
  align?: 'left' | 'right' | 'auto';
  /** Preferred vertical side relative to anchor. */
  preferVertical?: 'below' | 'above';
  /** Minimum vertical room (px) required on preferred side before flipping. */
  minPreferredHeight?: number;
  /** Maximum height cap (px) for the popover. Defaults to 82% of viewport height. */
  maxHeightCap?: number;
  /** Gap (px) between trigger anchor and popover. */
  gap?: number;
  /** Safe margin (px) from viewport edges and the right sidebar boundary. */
  margin?: number;
}

/**
 * Returns the usable right-edge X coordinate for floating popovers anchored inside the
 * main workspace so they never bleed into or get clipped behind the Right Workbench Sidebar
 * (whether collapsed to its pull-tabs, open as an overlay, or stickied wide/compact).
 *
 * If the anchor itself lives inside the sidebar, or if the remaining horizontal space left
 * of the sidebar is too narrow (e.g. mobile drawer open), falls back to window.innerWidth.
 */
export function getSheetRightBound(
  anchorEl: HTMLElement | null,
  margin = 8,
  minUsableWidth = 220
): number {
  if (typeof window === 'undefined') return 1024;
  const vw = window.innerWidth;
  if (typeof document === 'undefined') return vw;
  const sidebarEl = document.querySelector<HTMLElement>(SIDEBAR_SELECTOR);
  if (!sidebarEl) return vw;
  if (anchorEl && sidebarEl.contains(anchorEl)) return vw;
  const sidebarRect = sidebarEl.getBoundingClientRect();
  if (sidebarRect.width <= 0 || sidebarRect.left >= vw) return vw;
  const clampedRight = Math.min(vw, sidebarRect.left);
  // If an overlay drawer covers almost the whole screen on narrow viewports, don't crush the popover.
  if (clampedRight - margin * 2 < minUsableWidth) return vw;
  return clampedRight;
}

export function computeAnchoredPopoverPosition(
  anchorEl: HTMLElement,
  opts: AnchoredPopoverOptions
): AnchoredPopoverPosition {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const margin = opts.margin ?? 8;
  const gap = opts.gap ?? 4;
  const minWidth = opts.minWidth ?? 200;
  const align = opts.align ?? 'auto';
  const preferVertical = opts.preferVertical ?? 'below';
  const minPreferredHeight = opts.minPreferredHeight ?? (preferVertical === 'below' ? 220 : 160);
  const maxHeightCap = opts.maxHeightCap ?? Math.floor(vh * 0.82);

  const rect = anchorEl.getBoundingClientRect();
  const rightBound = getSheetRightBound(anchorEl, margin, Math.min(220, opts.preferredWidth));
  const availableWidth = Math.max(160, rightBound - margin * 2);
  const width = Math.min(opts.preferredWidth, availableWidth);
  const effectiveWidth = Math.max(Math.min(minWidth, availableWidth), width);

  let rawLeft: number;
  if (align === 'left') {
    rawLeft = rect.left;
  } else if (align === 'right') {
    rawLeft = rect.right - effectiveWidth;
  } else {
    const fitsLeftAligned = rect.left + effectiveWidth <= rightBound - margin;
    rawLeft = fitsLeftAligned ? rect.left : rect.right - effectiveWidth;
  }

  const maxLeft = Math.max(margin, rightBound - margin - effectiveWidth);
  const left = Math.max(margin, Math.min(rawLeft, maxLeft));

  const spaceBelow = Math.max(80, vh - rect.bottom - gap - margin);
  const spaceAbove = Math.max(80, rect.top - gap - margin);

  const placeBelow =
    preferVertical === 'below'
      ? spaceBelow >= minPreferredHeight || spaceBelow >= spaceAbove
      : !(spaceAbove >= minPreferredHeight || spaceAbove >= spaceBelow);

  if (placeBelow) {
    return {
      left: Math.round(left),
      width: Math.round(effectiveWidth),
      top: Math.round(Math.max(margin, rect.bottom + gap)),
      maxHeight: Math.round(Math.min(maxHeightCap, spaceBelow)),
    };
  }

  return {
    left: Math.round(left),
    width: Math.round(effectiveWidth),
    bottom: Math.round(Math.max(margin, vh - rect.top + gap)),
    maxHeight: Math.round(Math.min(maxHeightCap, spaceAbove)),
  };
}

/**
 * Tracks live viewport, scroll, and right-sidebar geometry so an anchored popover
 * stays clear of the sidebar even as it opens, closes, pins, or toggles Compact/Wide.
 */
export function useAnchoredPopoverPosition(
  open: boolean,
  anchorRef: React.RefObject<HTMLElement | null>,
  opts: AnchoredPopoverOptions
): AnchoredPopoverPosition | null {
  const [pos, setPos] = useState<AnchoredPopoverPosition | null>(null);
  const optsRef = useRef(opts);
  optsRef.current = opts;

  useLayoutEffect(() => {
    if (!open || typeof window === 'undefined') {
      setPos(null);
      return;
    }

    let rafId: number | null = null;
    const update = () => {
      const anchor = anchorRef.current;
      if (!anchor) return;
      const next = computeAnchoredPopoverPosition(anchor, optsRef.current);
      setPos((prev) =>
        prev &&
        prev.left === next.left &&
        prev.width === next.width &&
        prev.top === next.top &&
        prev.bottom === next.bottom &&
        prev.maxHeight === next.maxHeight
          ? prev
          : next
      );
    };

    const scheduleUpdate = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        update();
      });
    };

    update();

    window.addEventListener('resize', scheduleUpdate);
    window.addEventListener('scroll', scheduleUpdate, true);
    window.addEventListener('transitionend', scheduleUpdate, true);

    const ro =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => scheduleUpdate()) : null;
    if (ro) {
      const sidebarEl = document.querySelector<HTMLElement>(SIDEBAR_SELECTOR);
      if (sidebarEl) ro.observe(sidebarEl);
      const mainEl = anchorRef.current?.closest('main');
      if (mainEl) ro.observe(mainEl);
      if (anchorRef.current) ro.observe(anchorRef.current);
    }

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', scheduleUpdate);
      window.removeEventListener('scroll', scheduleUpdate, true);
      window.removeEventListener('transitionend', scheduleUpdate, true);
      ro?.disconnect();
    };
  }, [
    open,
    anchorRef,
    opts.preferredWidth,
    opts.align,
    opts.preferVertical,
    opts.gap,
    opts.margin,
    opts.maxHeightCap,
  ]);

  return pos;
}

interface ViewportPopoverProps extends AnchoredPopoverOptions {
  open: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  onClose?: () => void;
  className?: string;
  role?: React.AriaRole;
  ariaLabel?: string;
  children: React.ReactNode;
}

/**
 * Portals an anchored popover into document.body with fixed positioning clamped away from
 * viewport edges and the Right Workbench Sidebar. Marked with data-keep-sidebar-open="true"
 * so interacting inside the popover never collapses an unpinned sidebar.
 */
export const ViewportPopover: React.FC<ViewportPopoverProps> = ({
  open,
  anchorRef,
  onClose,
  className = '',
  role,
  ariaLabel,
  children,
  preferredWidth,
  minWidth,
  align,
  preferVertical,
  minPreferredHeight,
  maxHeightCap,
  gap,
  margin,
}) => {
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const pos = useAnchoredPopoverPosition(open, anchorRef, {
    preferredWidth,
    minWidth,
    align,
    preferVertical,
    minPreferredHeight,
    maxHeightCap,
    gap,
    margin,
  });

  useEffect(() => {
    if (!open || !onClose) return;
    const onDocDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (anchorRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onDocDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose, anchorRef]);

  if (!open || typeof document === 'undefined') return null;

  const style: React.CSSProperties = pos
    ? {
        position: 'fixed',
        left: pos.left,
        width: pos.width,
        maxHeight: pos.maxHeight,
        ...(pos.top !== undefined ? { top: pos.top } : { bottom: pos.bottom }),
      }
    : {
        position: 'fixed',
        visibility: 'hidden',
        left: 0,
        top: 0,
        width: preferredWidth,
      };

  return createPortal(
    <div
      ref={popoverRef}
      role={role}
      aria-label={ariaLabel}
      data-keep-sidebar-open="true"
      data-prevent-scroll-chain="true"
      style={style}
      className={className}
      onClick={(e) => e.stopPropagation()}
    >
      {children}
    </div>,
    document.body
  );
};
