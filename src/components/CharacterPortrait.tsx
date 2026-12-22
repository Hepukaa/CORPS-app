import React, { useEffect, useMemo, useState } from 'react';
import {
  CLOUD_MEDIA_PREFIX,
  IDB_MEDIA_PREFIX,
  getLocalMediaBlobs,
  isRenderableMediaUrl,
} from '../lib/localMediaStore';
import { CloudMediaScope, resolveCloudMediaThumbnail } from '../lib/storage';

export interface PortraitPhotoLike {
  imageData?: string;
  mediaType?: 'image' | 'video';
}

/**
 * Extracts the selected photo's raw `imageData` (which may be a direct data/https URL,
 * `cloudmedia://...`, or `idbmedia://...`). Skips videos when possible.
 */
export function extractRawPortraitSrc(
  ch?: { photos?: PortraitPhotoLike[]; activePhotoIdx?: number } | null
): string {
  if (!ch || !Array.isArray(ch.photos) || ch.photos.length === 0) return '';
  const idx = Math.max(0, Math.min(Math.round(Number(ch.activePhotoIdx) || 0), ch.photos.length - 1));
  const selected = ch.photos[idx];
  const isImageCandidate = (p?: PortraitPhotoLike) => {
    if (!p || typeof p.imageData !== 'string') return false;
    const s = p.imageData.trim();
    if (!s) return false;
    if (p.mediaType === 'video' || s.startsWith('data:video/')) return false;
    return true;
  };
  if (isImageCandidate(selected)) return selected!.imageData!.trim();
  const fallback = ch.photos.find((p) => isImageCandidate(p));
  return fallback?.imageData?.trim() || '';
}

function scopeCacheKey(scope?: CloudMediaScope | null): string {
  if (!scope) return '';
  if (scope.kind === 'user') return `u:${scope.uid}:${scope.charId}`;
  if (scope.kind === 'char_share') return `cs:${scope.shareCode}:${scope.charId}`;
  return `pm:${scope.partyCode}:${scope.charId}`;
}

/**
 * Resolves a character portrait raw string (`data:`, `https:`, `cloudmedia://`, or `idbmedia://`)
 * into a renderable `<img>` URL using memory + IndexedDB + Firestore media subcollection lookup.
 */
export function useResolvedPortraitUrl(
  rawSrc: string,
  cloudScope?: CloudMediaScope | null,
  fallbackScope?: CloudMediaScope | null
): string {
  const [resolved, setResolved] = useState<string>(() =>
    isRenderableMediaUrl(rawSrc) ? rawSrc : ''
  );

  const primaryKey = scopeCacheKey(cloudScope);
  const fallbackKey = scopeCacheKey(fallbackScope);

  useEffect(() => {
    const clean = (rawSrc || '').trim();
    if (!clean) {
      setResolved('');
      return;
    }

    let cancelled = false;

    if (clean.startsWith(IDB_MEDIA_PREFIX)) {
      const idbKey = clean.slice(IDB_MEDIA_PREFIX.length);
      if (!idbKey) {
        setResolved('');
        return;
      }
      void getLocalMediaBlobs([idbKey]).then((blobs) => {
        if (cancelled) return;
        const url = blobs[idbKey] || '';
        setResolved(isRenderableMediaUrl(url) ? url : '');
      });
      return () => {
        cancelled = true;
      };
    }

    if (clean.startsWith(CLOUD_MEDIA_PREFIX)) {
      const mediaId = clean.slice(CLOUD_MEDIA_PREFIX.length);
      if (!mediaId) {
        setResolved('');
        return;
      }
      const run = async () => {
        let url = '';
        if (cloudScope) {
          url = await resolveCloudMediaThumbnail(cloudScope, mediaId);
        }
        if (!url && fallbackScope) {
          url = await resolveCloudMediaThumbnail(fallbackScope, mediaId);
        }
        if (!cancelled) {
          setResolved(isRenderableMediaUrl(url) ? url : '');
        }
      };
      void run();
      return () => {
        cancelled = true;
      };
    }

    if (isRenderableMediaUrl(clean)) {
      setResolved(clean);
      return;
    }

    setResolved('');
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawSrc, primaryKey, fallbackKey]);

  return resolved;
}

interface CharacterPortraitProps {
  character?: { photos?: PortraitPhotoLike[]; activePhotoIdx?: number } | null;
  rawSrc?: string;
  cloudScope?: CloudMediaScope | null;
  fallbackScope?: CloudMediaScope | null;
  alt: string;
  className?: string;
  fallback?: React.ReactNode;
}

export const CharacterPortrait: React.FC<CharacterPortraitProps> = ({
  character,
  rawSrc,
  cloudScope,
  fallbackScope,
  alt,
  className = 'w-full h-full object-contain bg-[var(--bg-well)]',
  fallback = null,
}) => {
  const effectiveRaw = useMemo(
    () => (rawSrc !== undefined ? rawSrc : extractRawPortraitSrc(character)),
    [rawSrc, character]
  );
  const url = useResolvedPortraitUrl(effectiveRaw, cloudScope, fallbackScope);
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setBroken(false);
  }, [url]);

  if (!url || broken) {
    return <>{fallback}</>;
  }

  return (
    <img
      src={url}
      alt={alt}
      className={className}
      onError={() => setBroken(true)}
    />
  );
};
