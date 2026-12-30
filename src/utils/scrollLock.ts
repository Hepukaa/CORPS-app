import { useEffect } from 'react';

const OVERLAY_SELECTOR = '[role="dialog"][aria-modal="true"], [data-scroll-lock-overlay="true"]';
const CHAIN_GUARD_SELECTOR = '[data-prevent-scroll-chain="true"]';

let lockCount = 0;
let savedHtmlOverflow = '';
let savedBodyOverflow = '';
let savedHtmlOverscroll = '';
let savedBodyOverscroll = '';
let savedBodyPaddingRight = '';

function applyBodyScrollLock() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const html = document.documentElement;
  const body = document.body;
  savedHtmlOverflow = html.style.overflow;
  savedBodyOverflow = body.style.overflow;
  savedHtmlOverscroll = html.style.overscrollBehavior;
  savedBodyOverscroll = body.style.overscrollBehavior;
  savedBodyPaddingRight = body.style.paddingRight;

  const scrollbarWidth = Math.max(0, window.innerWidth - html.clientWidth);
  html.style.overflow = 'hidden';
  body.style.overflow = 'hidden';
  html.style.overscrollBehavior = 'none';
  body.style.overscrollBehavior = 'none';
  if (scrollbarWidth > 0) {
    const computedPadRight = parseFloat(window.getComputedStyle(body).paddingRight) || 0;
    body.style.paddingRight = `${computedPadRight + scrollbarWidth}px`;
  }
}

function releaseBodyScrollLock() {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  const body = document.body;
  html.style.overflow = savedHtmlOverflow;
  body.style.overflow = savedBodyOverflow;
  html.style.overscrollBehavior = savedHtmlOverscroll;
  body.style.overscrollBehavior = savedBodyOverscroll;
  body.style.paddingRight = savedBodyPaddingRight;
}

/**
 * Reference-counted lock that prevents the background document/sheet from scrolling
 * while an overlay, modal, or non-docked sidebar is open.
 */
export function lockBodyScroll(): () => void {
  if (typeof document === 'undefined') return () => {};
  lockCount += 1;
  if (lockCount === 1) {
    applyBodyScrollLock();
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    lockCount = Math.max(0, lockCount - 1);
    if (lockCount === 0) {
      releaseBodyScrollLock();
    }
  };
}

/**
 * React hook to lock background document scrolling while `active` is true.
 */
export function useScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    return lockBodyScroll();
  }, [active]);
}

function isElementVisible(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  return el.getClientRects().length > 0;
}

function parseZIndex(el: HTMLElement): number {
  const raw = window.getComputedStyle(el).zIndex;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) ? n : 0;
}

function getVisibleTopmostOverlay(): HTMLElement | null {
  const nodes = Array.from(document.querySelectorAll<HTMLElement>(OVERLAY_SELECTOR));
  let best: HTMLElement | null = null;
  let bestZ = -Infinity;
  for (const el of nodes) {
    if (!isElementVisible(el)) continue;
    const z = parseZIndex(el);
    if (best === null || z >= bestZ) {
      best = el;
      bestZ = z;
    }
  }
  return best;
}

function canScrollInDirection(
  target: EventTarget | null,
  boundary: HTMLElement,
  deltaX: number,
  deltaY: number
): boolean {
  if (!(target instanceof Element)) return false;

  // Never block native range sliders, selects, or editable scroll inside textareas
  if (target instanceof HTMLInputElement && target.type === 'range') return true;
  if (target instanceof HTMLSelectElement) return true;

  let cur: Element | null = target;
  const preferHorizontal = Math.abs(deltaX) > Math.abs(deltaY);

  while (cur) {
    if (cur instanceof HTMLElement) {
      const style = window.getComputedStyle(cur);
      const oy = style.overflowY;
      const ox = style.overflowX;

      if (preferHorizontal) {
        const scrollableX =
          (ox === 'auto' || ox === 'scroll' || ox === 'overlay') &&
          cur.scrollWidth > cur.clientWidth + 1;
        if (scrollableX) {
          if (deltaX < 0 && cur.scrollLeft > 0) return true;
          if (deltaX > 0 && cur.scrollLeft + cur.clientWidth < cur.scrollWidth - 1) return true;
        }
      } else {
        const isTextarea = cur instanceof HTMLTextAreaElement;
        const scrollableY =
          (isTextarea || oy === 'auto' || oy === 'scroll' || oy === 'overlay') &&
          cur.scrollHeight > cur.clientHeight + 1;
        if (scrollableY) {
          if (deltaY < 0 && cur.scrollTop > 0) return true;
          if (deltaY > 0 && cur.scrollTop + cur.clientHeight < cur.scrollHeight - 1) return true;
        }
      }
    }
    if (cur === boundary) break;
    cur = cur.parentElement;
  }

  return false;
}

/**
 * Installs a single global guard that:
 * 1) Automatically locks page/sheet scroll whenever any visible modal/dialog
 *    (`[role="dialog"][aria-modal="true"]` or `[data-scroll-lock-overlay="true"]`)
 *    is mounted (handling stacked/nested modals safely).
 * 2) Prevents wheel/touch scroll chaining from escaping overlays or
 *    `[data-prevent-scroll-chain="true"]` containers (such as the docked sidebar)
 *    onto the character sheet behind/beside them on desktop and iOS/Android mobile.
 */
export function installGlobalOverlayScrollGuard(): () => void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return () => {};
  }

  let releaseObserverLock: (() => void) | null = null;
  let lastTouchX = 0;
  let lastTouchY = 0;
  let rafId = 0;

  const syncOverlayLock = () => {
    const hasOverlay = getVisibleTopmostOverlay() !== null;
    if (hasOverlay && !releaseObserverLock) {
      releaseObserverLock = lockBodyScroll();
    } else if (!hasOverlay && releaseObserverLock) {
      releaseObserverLock();
      releaseObserverLock = null;
    }
  };

  const scheduleSync = () => {
    if (rafId) return;
    rafId = window.requestAnimationFrame(() => {
      rafId = 0;
      syncOverlayLock();
    });
  };

  const observer = new MutationObserver(scheduleSync);
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['role', 'aria-modal', 'data-scroll-lock-overlay', 'class', 'style', 'hidden'],
  });

  const onWheel = (e: WheelEvent) => {
    if (e.ctrlKey || e.metaKey) return; // allow browser zoom
    const target = e.target as Element | null;
    const topmost = getVisibleTopmostOverlay();
    const chainGuard = target?.closest(CHAIN_GUARD_SELECTOR) as HTMLElement | null;
    if (topmost) {
      if (target && topmost.contains(target)) {
        if (!canScrollInDirection(target, topmost, e.deltaX, e.deltaY)) {
          e.preventDefault();
        }
        return;
      }
      if (chainGuard && parseZIndex(chainGuard) >= parseZIndex(topmost)) {
        if (!canScrollInDirection(target, chainGuard, e.deltaX, e.deltaY)) {
          e.preventDefault();
        }
        return;
      }
      e.preventDefault();
      return;
    }
    if (chainGuard && !canScrollInDirection(target, chainGuard, e.deltaX, e.deltaY)) {
      e.preventDefault();
    }
  };

  const onTouchStart = (e: TouchEvent) => {
    if (e.touches.length === 1) {
      lastTouchX = e.touches[0].clientX;
      lastTouchY = e.touches[0].clientY;
    }
  };

  const onTouchMove = (e: TouchEvent) => {
    if (e.touches.length !== 1) return; // allow pinch-zoom
    const touch = e.touches[0];
    const deltaX = lastTouchX - touch.clientX;
    const deltaY = lastTouchY - touch.clientY;
    lastTouchX = touch.clientX;
    lastTouchY = touch.clientY;

    const target = e.target as Element | null;
    const topmost = getVisibleTopmostOverlay();
    const chainGuard = target?.closest(CHAIN_GUARD_SELECTOR) as HTMLElement | null;
    if (topmost) {
      if (target && topmost.contains(target)) {
        if (!canScrollInDirection(target, topmost, deltaX, deltaY)) {
          if (e.cancelable) e.preventDefault();
        }
        return;
      }
      if (chainGuard && parseZIndex(chainGuard) >= parseZIndex(topmost)) {
        if (!canScrollInDirection(target, chainGuard, deltaX, deltaY)) {
          if (e.cancelable) e.preventDefault();
        }
        return;
      }
      if (e.cancelable) e.preventDefault();
      return;
    }
    if (chainGuard && !canScrollInDirection(target, chainGuard, deltaX, deltaY)) {
      if (e.cancelable) e.preventDefault();
    }
  };

  syncOverlayLock();
  window.addEventListener('wheel', onWheel, { passive: false, capture: true });
  window.addEventListener('touchstart', onTouchStart, { passive: true, capture: true });
  window.addEventListener('touchmove', onTouchMove, { passive: false, capture: true });

  return () => {
    observer.disconnect();
    if (rafId) window.cancelAnimationFrame(rafId);
    window.removeEventListener('wheel', onWheel, { capture: true });
    window.removeEventListener('touchstart', onTouchStart, { capture: true });
    window.removeEventListener('touchmove', onTouchMove, { capture: true });
    if (releaseObserverLock) {
      releaseObserverLock();
      releaseObserverLock = null;
    }
  };
}
