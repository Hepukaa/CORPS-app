import dns from 'node:dns/promises';
import net from 'node:net';

export interface ImportedExternalMedia {
  buffer: Buffer;
  contentType: string;
  filename: string;
  mediaType: 'image' | 'video';
}

export interface SafeFetchMediaOptions {
  maxBytes?: number;
  maxVideoBytes?: number;
  allowVideo?: boolean;
  timeoutMs?: number;
}

const DEFAULT_MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB download ceiling before browser compression
const DEFAULT_MAX_VIDEO_BYTES = 560 * 1024; // 560 KB cloud-safe ceiling for short clips
const DEFAULT_TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 3;

// Simple sliding-window per-IP rate limiter for /api/media/import-url
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 30;
const RATE_MAP_CAP = 2000;
const importRateHits = new Map<string, number[]>();

export function checkMediaImportRateLimit(ipKey: string): boolean {
  const now = Date.now();
  const key = (ipKey || 'unknown').slice(0, 80);
  if (!importRateHits.has(key) && importRateHits.size >= RATE_MAP_CAP) {
    const first = importRateHits.keys().next().value;
    if (first) importRateHits.delete(first);
  }
  const recent = (importRateHits.get(key) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_REQUESTS) {
    importRateHits.set(key, recent);
    return false;
  }
  recent.push(now);
  importRateHits.set(key, recent);
  return true;
}

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 0 && parts[2] === 2) return true; // 192.0.2.0/24 (TEST-NET-1)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15
  if (a === 198 && b === 51 && parts[2] === 100) return true; // 198.51.100.0/24
  if (a === 203 && b === 0 && parts[2] === 113) return true; // 203.0.113.0/24
  if (a >= 224) return true; // multicast & reserved (224.0.0.0/4, 240.0.0.0/4)
  return false;
}

function isPrivateIPv6(rawIp: string): boolean {
  const ip = rawIp.toLowerCase().split('%')[0];
  if (ip === '::' || ip === '::1') return true;
  // IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1 or ::ffff:7f00:1
  if (ip.startsWith('::ffff:')) {
    const tail = ip.slice(7);
    if (net.isIP(tail) === 4) {
      return isPrivateIPv4(tail);
    }
    const hexMatch = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(tail);
    if (hexMatch) {
      const hi = parseInt(hexMatch[1], 16);
      const lo = parseInt(hexMatch[2], 16);
      const v4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      return isPrivateIPv4(v4);
    }
    return true;
  }
  const firstHextet = parseInt(ip.split(':')[0] || '0', 16);
  if (Number.isNaN(firstHextet)) return true;
  // Unique local fc00::/7
  if ((firstHextet & 0xfe00) === 0xfc00) return true;
  // Link-local fe80::/10
  if ((firstHextet & 0xffc0) === 0xfe80) return true;
  // Site-local fec0::/10 (deprecated)
  if ((firstHextet & 0xffc0) === 0xfec0) return true;
  // Multicast ff00::/8
  if ((firstHextet & 0xff00) === 0xff00) return true;
  // Documentation 2001:db8::/32
  if (ip.startsWith('2001:db8:') || ip.startsWith('2001:0db8:')) return true;
  return false;
}

function isPublicIpAddress(ip: string): boolean {
  const kind = net.isIP(ip);
  if (kind === 4) return !isPrivateIPv4(ip);
  if (kind === 6) return !isPrivateIPv6(ip);
  return false;
}

function isBlockedHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.+$/, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.home.arpa') ||
    host === 'metadata.google.internal' ||
    host === 'metadata' ||
    host === '169.254.169.254'
  ) {
    return true;
  }
  return false;
}

async function assertPublicExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Please enter a valid http:// or https:// image link.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only http:// and https:// links are supported.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Image links with embedded credentials are not allowed.');
  }
  if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
    throw new Error('Only standard web ports (80/443) are allowed.');
  }

  const host = parsed.hostname.replace(/^\[|\]$/g, '');
  if (isBlockedHostname(host)) {
    throw new Error('Links pointing to local or private addresses are not allowed.');
  }

  if (net.isIP(host)) {
    if (!isPublicIpAddress(host)) {
      throw new Error('Links pointing to private or internal IP addresses are not allowed.');
    }
    return parsed;
  }

  let records: Array<{ address: string; family: number }>;
  try {
    records = await dns.lookup(host, { all: true, verbatim: true });
  } catch {
    throw new Error('Could not resolve that link hostname.');
  }

  if (!records || records.length === 0) {
    throw new Error('Could not resolve that link hostname.');
  }
  for (const rec of records) {
    if (!isPublicIpAddress(rec.address)) {
      throw new Error('Links resolving to private or internal addresses are not allowed.');
    }
  }

  return parsed;
}

function detectMediaTypeFromMagicBytes(
  buf: Buffer,
  allowVideo: boolean,
): { contentType: string; ext: string; mediaType: 'image' | 'video' } | null {
  if (buf.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { contentType: 'image/png', ext: 'png', mediaType: 'image' };
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { contentType: 'image/jpeg', ext: 'jpg', mediaType: 'image' };
  }

  // GIF: GIF87a or GIF89a
  const head6 = buf.subarray(0, 6).toString('ascii');
  if (head6 === 'GIF87a' || head6 === 'GIF89a') {
    return { contentType: 'image/gif', ext: 'gif', mediaType: 'image' };
  }

  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { contentType: 'image/webp', ext: 'webp', mediaType: 'image' };
  }

  // BMP: BM
  if (buf[0] === 0x42 && buf[1] === 0x4d) {
    return { contentType: 'image/bmp', ext: 'bmp', mediaType: 'image' };
  }

  // ISO BMFF (AVIF or MP4): ....ftyp
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buf.subarray(8, 12).toString('ascii').toLowerCase();
    if (brand === 'avif' || brand === 'avis' || brand === 'mif1') {
      return { contentType: 'image/avif', ext: 'avif', mediaType: 'image' };
    }
    if (allowVideo) {
      return { contentType: 'video/mp4', ext: 'mp4', mediaType: 'video' };
    }
  }

  // WebM / Matroska EBML header: 1A 45 DF A3
  if (
    allowVideo &&
    buf[0] === 0x1a &&
    buf[1] === 0x45 &&
    buf[2] === 0xdf &&
    buf[3] === 0xa3
  ) {
    return { contentType: 'video/webm', ext: 'webm', mediaType: 'video' };
  }

  return null;
}

function buildSafeFilename(url: URL, ext: string): string {
  const rawSegment = url.pathname.split('/').filter(Boolean).pop() || 'portrait';
  let decoded = rawSegment;
  try {
    decoded = decodeURIComponent(rawSegment);
  } catch {
    // keep raw
  }
  const stem = decoded
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return `${stem || 'portrait'}.${ext}`;
}

async function readResponseUpToLimit(resp: Response, maxBytes: number): Promise<Buffer> {
  const contentLengthHeader = resp.headers.get('content-length');
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new Error(`File is too large (${Math.round(declared / (1024 * 1024) * 10) / 10} MB; max ${Math.round(maxBytes / (1024 * 1024))} MB).`);
    }
  }

  if (!resp.body) {
    const arr = Buffer.from(await resp.arrayBuffer());
    if (arr.length > maxBytes) {
      throw new Error(`File exceeds maximum size limit (${Math.round(maxBytes / (1024 * 1024))} MB).`);
    }
    return arr;
  }

  const reader = resp.body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => {});
          throw new Error(`File exceeds maximum size limit (${Math.round(maxBytes / (1024 * 1024))} MB).`);
        }
        chunks.push(Buffer.from(value));
      }
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, total);
}

/**
 * Safely fetches an external image (or short video) from a public HTTP(S) URL,
 * enforcing SSRF protection (public IP verification across redirects), byte limits,
 * and magic-byte media verification (never permitting SVGs/HTML/scripts).
 */
export async function safeFetchExternalMedia(
  rawUrl: string,
  options: SafeFetchMediaOptions = {},
): Promise<ImportedExternalMedia> {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_IMAGE_BYTES;
  const maxVideoBytes = options.maxVideoBytes ?? DEFAULT_MAX_VIDEO_BYTES;
  const allowVideo = options.allowVideo ?? false;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  let currentUrl = await assertPublicExternalUrl(rawUrl.trim());
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let resp: Response | null = null;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      resp = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': '3G3-Corps-Workbench/1.0',
          Accept: allowVideo
            ? 'image/png,image/jpeg,image/webp,image/gif,image/avif,video/mp4,video/webm,*/*;q=0.5'
            : 'image/png,image/jpeg,image/webp,image/gif,image/avif,*/*;q=0.5',
        },
      });

      if (resp.status >= 300 && resp.status < 400) {
        const location = resp.headers.get('location');
        if (!location) {
          throw new Error('Remote host returned an empty redirect.');
        }
        if (hop === MAX_REDIRECTS) {
          throw new Error('Too many redirects while downloading image.');
        }
        const nextUrl = new URL(location, currentUrl).toString();
        currentUrl = await assertPublicExternalUrl(nextUrl);
        continue;
      }
      break;
    }

    if (!resp) {
      throw new Error('No response received from image link.');
    }
    if (!resp.ok) {
      if (resp.status === 404 || resp.status === 403 || resp.status === 410) {
        throw new Error(
          `Could not download that link (HTTP ${resp.status} — the Discord or external link may have expired or blocked access).`,
        );
      }
      throw new Error(`Could not download image from link (HTTP ${resp.status}).`);
    }

    const rawCt = (resp.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (rawCt === 'image/svg+xml' || rawCt === 'text/html' || rawCt === 'application/xhtml+xml') {
      throw new Error('Link did not return a supported raster image (PNG, JPG, WebP, or GIF).');
    }

    const buffer = await readResponseUpToLimit(resp, maxBytes);
    const detected = detectMediaTypeFromMagicBytes(buffer, allowVideo);
    if (!detected) {
      throw new Error(
        allowVideo
          ? 'Link did not point to a valid PNG, JPG, WebP, GIF, MP4, or WebM file.'
          : 'Link did not point to a valid PNG, JPG, WebP, or GIF image.',
      );
    }

    if (detected.mediaType === 'video' && buffer.length > maxVideoBytes) {
      throw new Error(
        `Video is ${Math.round(buffer.length / 1024)} KB (max ${Math.round(maxVideoBytes / 1024)} KB for permanent storage).`,
      );
    }

    return {
      buffer,
      contentType: detected.contentType,
      filename: buildSafeFilename(currentUrl, detected.ext),
      mediaType: detected.mediaType,
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Timed out while downloading image from link.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
