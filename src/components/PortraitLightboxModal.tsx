import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Film,
  Share2,
  Star,
  X,
} from 'lucide-react';
import { isRenderableMediaUrl } from '../lib/localMediaStore';

export interface LightboxMediaItem {
  id: string;
  imageData: string;
  caption?: string;
  mediaType?: 'image' | 'video';
}

interface PortraitLightboxModalProps {
  open: boolean;
  photos: LightboxMediaItem[];
  initialIndex: number;
  characterName?: string;
  onClose: () => void;
  onSelectAsActive?: (index: number) => void;
  onCopyPhoto?: (photo: LightboxMediaItem, index: number) => void | Promise<void>;
  onDownloadPhoto?: (photo: LightboxMediaItem, index: number) => void | Promise<void>;
  onSharePhoto?: (photo: LightboxMediaItem, index: number) => void | Promise<void>;
}

function isVideoItem(ph?: LightboxMediaItem | null): boolean {
  if (!ph) return false;
  if (ph.mediaType === 'video') return true;
  const src = (ph.imageData || '').toLowerCase();
  return (
    src.startsWith('data:video/') ||
    /\.(mp4|webm|mov|m4v|ogv)(\?.*)?$/i.test(src)
  );
}

export const PortraitLightboxModal: React.FC<PortraitLightboxModalProps> = ({
  open,
  photos,
  initialIndex,
  characterName,
  onClose,
  onSelectAsActive,
  onCopyPhoto,
  onDownloadPhoto,
  onSharePhoto,
}) => {
  const [index, setIndex] = useState(0);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const stripRef = useRef<HTMLDivElement | null>(null);
  const thumbRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const backdropPressRef = useRef<{ x: number; y: number } | null>(null);

  const isBackdropTarget = (target: EventTarget | null) =>
    target instanceof HTMLElement && target.dataset.lightboxBackdrop === 'true';

  const handleBackdropPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    const isPrimary = e.pointerType !== 'mouse' || e.button === 0;
    if (isPrimary && isBackdropTarget(e.target)) {
      backdropPressRef.current = { x: e.clientX, y: e.clientY };
    } else {
      backdropPressRef.current = null;
    }
  };

  const handleBackdropPointerCancel = () => {
    backdropPressRef.current = null;
  };

  const handleBackdropClick = (e: React.MouseEvent<HTMLElement>) => {
    const start = backdropPressRef.current;
    backdropPressRef.current = null;
    if (!start || !isBackdropTarget(e.target)) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) return;
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const clamped = Math.max(0, Math.min(initialIndex, Math.max(0, photos.length - 1)));
    setIndex(clamped);
    setActionFeedback(null);
  }, [open, initialIndex, photos.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowLeft' && photos.length > 1) {
        e.preventDefault();
        setIndex((prev) => (prev - 1 + photos.length) % photos.length);
      } else if (e.key === 'ArrowRight' && photos.length > 1) {
        e.preventDefault();
        setIndex((prev) => (prev + 1) % photos.length);
      } else if (e.key === 'Home' && photos.length > 1) {
        e.preventDefault();
        setIndex(0);
      } else if (e.key === 'End' && photos.length > 1) {
        e.preventDefault();
        setIndex(photos.length - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, photos.length, onClose]);

  useEffect(() => {
    if (!open) return;
    const btn = thumbRefs.current[index];
    if (btn) {
      btn.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [open, index]);

  if (!open || photos.length === 0) return null;

  const safeIdx = Math.max(0, Math.min(index, photos.length - 1));
  const current = photos[safeIdx];
  const currentReady = isRenderableMediaUrl(current?.imageData);
  const currentIsVideo = isVideoItem(current);

  const flashAction = (key: string) => {
    setActionFeedback(key);
    window.setTimeout(() => {
      setActionFeedback((cur) => (cur === key ? null : cur));
    }, 1500);
  };

  return (
    <div
      data-lightbox-backdrop="true"
      className="fixed inset-0 z-[90] bg-black/92 backdrop-blur-sm flex flex-col select-none"
      role="dialog"
      aria-modal="true"
      aria-label={`${characterName || 'Character'} Fullscreen Portrait Gallery`}
      onPointerDown={handleBackdropPointerDown}
      onPointerCancel={handleBackdropPointerCancel}
      onClick={handleBackdropClick}
    >
      {/* Top Bar */}
      <div
        data-lightbox-backdrop="true"
        className="px-4 py-2.5 flex items-center justify-between gap-3 bg-gradient-to-b from-black/75 to-transparent text-white shrink-0"
      >
        <div className="min-w-0 flex items-center gap-2.5">
          <div className="min-w-0">
            <div className="text-sm font-bold truncate">
              {current?.caption || characterName || `Media ${safeIdx + 1}`}
            </div>
            <div className="text-[11px] font-mono-num text-white/65 truncate">
              {characterName ? `${characterName} · ` : ''}
              {safeIdx + 1} of {photos.length}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onSelectAsActive && (
            <button
              type="button"
              onClick={() => {
                onSelectAsActive(safeIdx);
                flashAction('active');
              }}
              title="Set as active sheet portrait"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white/10 hover:bg-white/20 border border-white/15 text-white cursor-pointer"
            >
              {actionFeedback === 'active' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Star className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">Set Active</span>
            </button>
          )}
          {currentReady && onCopyPhoto && (
            <button
              type="button"
              onClick={() => {
                void onCopyPhoto(current, safeIdx);
                flashAction('copy');
              }}
              title="Copy picture"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white/10 hover:bg-white/20 border border-white/15 text-white cursor-pointer"
            >
              {actionFeedback === 'copy' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">Copy</span>
            </button>
          )}
          {currentReady && onDownloadPhoto && (
            <button
              type="button"
              onClick={() => {
                void onDownloadPhoto(current, safeIdx);
                flashAction('dl');
              }}
              title="Download picture"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white/10 hover:bg-white/20 border border-white/15 text-white cursor-pointer"
            >
              {actionFeedback === 'dl' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">Save</span>
            </button>
          )}
          {currentReady && onSharePhoto && (
            <button
              type="button"
              onClick={() => {
                void onSharePhoto(current, safeIdx);
                flashAction('share');
              }}
              title="Share picture"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white/10 hover:bg-white/20 border border-white/15 text-white cursor-pointer"
            >
              {actionFeedback === 'share' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Share2 className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">Share</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close fullscreen gallery"
            title="Close (Esc)"
            className="p-1.5 bg-white/10 hover:bg-white/25 border border-white/20 text-white cursor-pointer ml-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Media Stage */}
      <div
        data-lightbox-backdrop="true"
        className="flex-1 min-h-0 relative flex items-center justify-center px-10 sm:px-16 py-2 cursor-zoom-out"
      >
        {photos.length > 1 && (
          <button
            type="button"
            aria-label="Previous picture"
            onClick={(e) => {
              e.stopPropagation();
              setIndex((prev) => (prev - 1 + photos.length) % photos.length);
            }}
            className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 p-2.5 bg-black/65 hover:bg-black/90 border border-white/20 text-white cursor-pointer transition-colors z-10"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}

        <div className="max-w-full max-h-full flex items-center justify-center cursor-default">
          {!currentReady ? (
            <div className="px-6 py-4 bg-white/10 border border-white/20 text-xs text-white/75 animate-pulse">
              Loading media…
            </div>
          ) : currentIsVideo ? (
            <video
              key={current.id}
              src={current.imageData}
              controls
              autoPlay
              playsInline
              loop
              className="max-w-[90vw] max-h-[calc(100vh-175px)] object-contain bg-black shadow-2xl"
            />
          ) : (
            <img
              key={current.id}
              src={current.imageData}
              alt={current.caption || characterName || `Media ${safeIdx + 1}`}
              draggable={false}
              className="max-w-[90vw] max-h-[calc(100vh-175px)] object-contain shadow-2xl"
            />
          )}
        </div>

        {photos.length > 1 && (
          <button
            type="button"
            aria-label="Next picture"
            onClick={(e) => {
              e.stopPropagation();
              setIndex((prev) => (prev + 1) % photos.length);
            }}
            className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 p-2.5 bg-black/65 hover:bg-black/90 border border-white/20 text-white cursor-pointer transition-colors z-10"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}
      </div>

      {/* Discord-style Bottom Horizontal Scroller Thumbnail Strip */}
      {photos.length > 0 && (
        <div
          data-lightbox-backdrop="true"
          className="px-4 py-3 bg-gradient-to-t from-black/85 via-black/70 to-transparent shrink-0 flex justify-center"
        >
          <div
            ref={stripRef}
            onWheel={(e) => {
              if (stripRef.current && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                stripRef.current.scrollLeft += e.deltaY;
              }
            }}
            className="flex items-center gap-2 overflow-x-auto max-w-full px-2 py-1"
          >
            {photos.map((ph, i) => {
              const ready = isRenderableMediaUrl(ph.imageData);
              const vid = isVideoItem(ph);
              const active = i === safeIdx;
              return (
                <button
                  key={ph.id || i}
                  ref={(el) => {
                    thumbRefs.current[i] = el;
                  }}
                  type="button"
                  onClick={() => setIndex(i)}
                  title={ph.caption || `Media ${i + 1}`}
                  className={`relative w-14 h-14 sm:w-16 sm:h-16 shrink-0 overflow-hidden bg-neutral-900 cursor-pointer transition-all ${
                    active
                      ? 'ring-2 ring-white border border-white opacity-100 scale-105'
                      : 'border border-white/20 opacity-50 hover:opacity-90'
                  }`}
                >
                  {!ready ? (
                    <div className="w-full h-full flex items-center justify-center text-[10px] text-white/60">
                      …
                    </div>
                  ) : vid ? (
                    <div className="w-full h-full flex items-center justify-center bg-neutral-900 text-white">
                      <Film className="w-5 h-5" />
                    </div>
                  ) : (
                    <img
                      src={ph.imageData}
                      alt={ph.caption || `Thumbnail ${i + 1}`}
                      loading="lazy"
                      draggable={false}
                      className="w-full h-full object-cover"
                    />
                  )}
                  <span className="absolute bottom-0.5 right-0.5 px-1 text-[9px] font-mono-num bg-black/75 text-white/90">
                    {i + 1}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
