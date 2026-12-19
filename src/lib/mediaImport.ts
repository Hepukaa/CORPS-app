import { compressCharImage, readImagePreservingGif } from './storage';

export interface ImportedMediaResult {
  dataUrl: string;
  mediaType: 'image' | 'video';
  filename: string;
  notice?: string;
}

export interface ImportMediaUrlOptions {
  /** Max size in data-URL characters for static compressed images (default 420 KB) */
  maxImageBytes?: number;
  /** Max size in data-URL characters for animated GIFs (default 740 KB, under Firestore 770 KB media doc limit) */
  maxGifBytes?: number;
  /** Max pixel dimension (width or height) for compressed static images (default 960 px) */
  maxDim?: number;
  /** Allow short video clips (<= 550 KB) */
  allowVideo?: boolean;
}

/**
 * Fetches an external image/GIF/video URL through the server (`/api/media/import-url`)
 * and converts it into a permanent stored data URL so expiring links (such as Discord CDN URLs)
 * never break or vanish over time.
 */
export async function importImageUrlAsStoredMedia(
  rawUrl: string,
  options: ImportMediaUrlOptions = {},
): Promise<ImportedMediaResult> {
  const url = (rawUrl || '').trim();
  if (!/^https?:\/\//i.test(url)) {
    throw new Error('Please enter a valid http:// or https:// image link.');
  }

  const maxImageBytes = options.maxImageBytes ?? 420_000;
  const maxGifBytes = options.maxGifBytes ?? 740_000;
  const maxDim = options.maxDim ?? 960;
  const allowVideo = options.allowVideo ?? false;

  const resp = await fetch('/api/media/import-url', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, allowVideo }),
  });

  if (!resp.ok) {
    let message = `Could not copy image from link (${resp.status}).`;
    try {
      const errJson = (await resp.json()) as { error?: string };
      if (errJson?.error) message = errJson.error;
    } catch {
      // ignore non-JSON error
    }
    throw new Error(message);
  }

  const contentType = (resp.headers.get('content-type') || 'image/png').split(';')[0].trim().toLowerCase();
  const filename = resp.headers.get('x-media-filename') || 'portrait.png';
  const blob = await resp.blob();
  const file = new File([blob], filename, { type: contentType });

  if (contentType.startsWith('video/')) {
    if (!allowVideo) {
      throw new Error('Video links are not supported here. Please paste an image or GIF link.');
    }
    if (file.size > 560_000) {
      throw new Error('Video clip is over 550 KB and cannot be saved permanently.');
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => reject(new Error('Could not read downloaded video.'));
      reader.readAsDataURL(file);
    });
    if (!dataUrl) throw new Error('Could not encode downloaded video.');
    return { dataUrl, mediaType: 'video', filename };
  }

  if (contentType === 'image/gif') {
    try {
      const gifData = await readImagePreservingGif(file, maxGifBytes, maxDim);
      return { dataUrl: gifData, mediaType: 'image', filename };
    } catch {
      // Animated GIF exceeded cloud size cap — save a permanent static copy instead of keeping an expiring link
      const staticData = await compressCharImage(file, maxImageBytes, maxDim);
      return {
        dataUrl: staticData,
        mediaType: 'image',
        filename,
        notice: 'Animated GIF was over 540 KB, so a permanent static copy was saved instead of the expiring link.',
      };
    }
  }

  const imageData = await readImagePreservingGif(file, maxImageBytes, maxDim);
  return { dataUrl: imageData, mediaType: 'image', filename };
}
