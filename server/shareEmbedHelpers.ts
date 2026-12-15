import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const SHARE_CODE_RE = /^[A-Za-z0-9_-]{4,32}$/;
const DOC_ID_RE = /^[A-Za-z0-9_-]{1,80}$/;
const DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=\s]+)$/i;
const MAX_PORTRAIT_BYTES = 4 * 1024 * 1024; // 4 MB guard
const CACHE_TTL_MS = 60_000;
const MAX_CACHE_ENTRIES = 100;

export interface DecodedPortrait {
  buffer: Buffer;
  mimeType: string;
}

export interface CharShareEmbedData {
  code: string;
  title: string;
  description: string;
  charName: string;
  portrait: DecodedPortrait | null;
  fetchedAt: number;
}

interface FirestoreConfig {
  projectId: string;
  firestoreDatabaseId: string;
}

let cachedFsConfig: FirestoreConfig | null | undefined;

function getFirestoreConfig(): FirestoreConfig | null {
  if (cachedFsConfig !== undefined) return cachedFsConfig;
  try {
    const cfgPath = path.resolve(__dirname, '..', 'firebase-applet-config.json');
    const raw = fs.readFileSync(cfgPath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<FirestoreConfig>;
    if (parsed.projectId && parsed.firestoreDatabaseId) {
      cachedFsConfig = {
        projectId: String(parsed.projectId),
        firestoreDatabaseId: String(parsed.firestoreDatabaseId),
      };
      return cachedFsConfig;
    }
  } catch {
    // Firebase config unavailable
  }
  cachedFsConfig = null;
  return null;
}

export function escapeHtml(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function readFsString(fields: Record<string, unknown> | undefined, key: string): string {
  const val = fields?.[key] as { stringValue?: unknown } | undefined;
  return typeof val?.stringValue === 'string' ? val.stringValue : '';
}

function readFsBoolean(fields: Record<string, unknown> | undefined, key: string): boolean {
  const val = fields?.[key] as { booleanValue?: unknown } | undefined;
  return val?.booleanValue === true;
}

function readFsInt(fields: Record<string, unknown> | undefined, key: string): number {
  const val = fields?.[key] as { integerValue?: unknown; doubleValue?: unknown } | undefined;
  if (val?.integerValue !== undefined) return Number(val.integerValue) || 0;
  if (val?.doubleValue !== undefined) return Number(val.doubleValue) || 0;
  return 0;
}

function decodeSafeRasterDataUrl(rawUrl: unknown): DecodedPortrait | null {
  if (typeof rawUrl !== 'string' || !rawUrl.startsWith('data:image/')) return null;
  const match = DATA_IMAGE_RE.exec(rawUrl.trim());
  if (!match) return null;
  const subtype = match[1].toLowerCase() === 'jpg' ? 'jpeg' : match[1].toLowerCase();
  const base64Body = match[2].replace(/\s+/g, '');
  const estimatedBytes = Math.floor((base64Body.length * 3) / 4);
  if (estimatedBytes <= 0 || estimatedBytes > MAX_PORTRAIT_BYTES) return null;
  try {
    const buffer = Buffer.from(base64Body, 'base64');
    if (buffer.length === 0 || buffer.length > MAX_PORTRAIT_BYTES) return null;
    return {
      buffer,
      mimeType: `image/${subtype}`,
    };
  } catch {
    return null;
  }
}

function extractPortraitFromCharPayload(charObj: Record<string, unknown>): DecodedPortrait | null {
  const photos = Array.isArray(charObj.photos) ? charObj.photos : [];
  const activeIdx = typeof charObj.activePhotoIdx === 'number' ? Math.floor(charObj.activePhotoIdx) : 0;
  const ordered =
    activeIdx >= 0 && activeIdx < photos.length
      ? [photos[activeIdx], ...photos.filter((_, i) => i !== activeIdx)]
      : photos;

  for (const entry of ordered) {
    if (entry && typeof entry === 'object') {
      const rec = entry as Record<string, unknown>;
      const decoded =
        decodeSafeRasterDataUrl(rec.imageData) ||
        decodeSafeRasterDataUrl(rec.dataUrl) ||
        decodeSafeRasterDataUrl(rec.url);
      if (decoded) return decoded;
    }
  }

  return (
    decodeSafeRasterDataUrl(charObj.portraitDataUrl) ||
    decodeSafeRasterDataUrl(charObj.photoDataUrl) ||
    decodeSafeRasterDataUrl(charObj.avatarDataUrl) ||
    null
  );
}

function summarizeCharacterPayload(
  docFields: Record<string, unknown>,
  ownerName: string,
): { charName: string; occupation: string; descLine: string; portrait: DecodedPortrait | null } {
  const docName = readFsString(docFields, 'name').trim();
  const docOcc = readFsString(docFields, 'occupation').trim();
  const docAge = readFsInt(docFields, 'age');
  const payloadStr = readFsString(docFields, 'payloadJson');

  let parsed: Record<string, unknown> = {};
  if (payloadStr) {
    try {
      const raw = JSON.parse(payloadStr);
      if (raw && typeof raw === 'object') parsed = raw as Record<string, unknown>;
    } catch {
      // ignore malformed payload
    }
  }

  const charName =
    (typeof parsed.name === 'string' && parsed.name.trim()) ||
    docName ||
    'Unnamed Operative';
  const occupation =
    (typeof parsed.occupation === 'string' && parsed.occupation.trim()) ||
    docOcc;
  const age = typeof parsed.age === 'number' && parsed.age > 0 ? Math.round(parsed.age) : docAge;

  const parts: string[] = [];
  if (parsed.attrs && typeof parsed.attrs === 'object') {
    const a = parsed.attrs as Record<string, unknown>;
    const attrKeys = ['STR', 'AGL', 'AWR', 'WIL', 'HLT', 'POW'] as const;
    const attrPairs = attrKeys
      .map((k) => (typeof a[k] === 'number' && Number.isFinite(a[k]) ? `${k} ${a[k]}` : ''))
      .filter(Boolean);
    if (attrPairs.length > 0) {
      parts.push(attrPairs.join(' · '));
    }
  }

  const metaBits: string[] = [];
  if (occupation) metaBits.push(occupation);
  if (age > 0) metaBits.push(`Age ${age}`);
  const skillsCount = Array.isArray(parsed.skills) ? parsed.skills.length : 0;
  const powersCount = Array.isArray(parsed.powers) ? parsed.powers.length : 0;
  if (skillsCount > 0) metaBits.push(`${skillsCount} Skills`);
  if (powersCount > 0) metaBits.push(`${powersCount} Powers`);
  if (metaBits.length > 0) parts.push(metaBits.join(' • '));

  const bgRaw =
    (typeof parsed.background === 'string' && parsed.background.trim()) ||
    (typeof parsed.notes === 'string' && parsed.notes.trim()) ||
    '';
  if (bgRaw) {
    const cleaned = bgRaw.replace(/\s+/g, ' ').slice(0, 120);
    parts.push(bgRaw.length > 120 ? `${cleaned}…` : cleaned);
  }
  if (ownerName) parts.push(`Shared by ${ownerName}`);

  const portrait = extractPortraitFromCharPayload(parsed);
  return {
    charName,
    occupation,
    descLine: parts.join('\n').slice(0, 320),
    portrait,
  };
}

const embedCache = new Map<string, CharShareEmbedData | null>();

function setCachedEmbed(code: string, data: CharShareEmbedData | null) {
  if (embedCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = embedCache.keys().next().value;
    if (oldestKey) embedCache.delete(oldestKey);
  }
  embedCache.set(code, data);
}

export async function fetchCharShareEmbed(rawCode: string): Promise<CharShareEmbedData | null> {
  const code = rawCode.trim();
  if (!SHARE_CODE_RE.test(code)) return null;

  const cached = embedCache.get(code);
  if (cached !== undefined) {
    if (cached === null || Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
      return cached;
    }
    embedCache.delete(code);
  }

  const fsCfg = getFirestoreConfig();
  if (!fsCfg) return null;

  const docsBase = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    fsCfg.projectId,
  )}/databases/${encodeURIComponent(fsCfg.firestoreDatabaseId)}/documents`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const shareResp = await fetch(`${docsBase}/char_shares/${encodeURIComponent(code)}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (!shareResp.ok) {
        setCachedEmbed(code, null);
        return null;
      }
      const shareDoc = (await shareResp.json()) as { fields?: Record<string, unknown> };
      const fields = shareDoc.fields;
      if (!fields || !readFsBoolean(fields, 'active')) {
        setCachedEmbed(code, null);
        return null;
      }

      const shareTitle = readFsString(fields, 'title').trim();
      const shareDesc = readFsString(fields, 'description').trim();
      const ownerName = readFsString(fields, 'ownerName').trim();
      const scope = readFsString(fields, 'scope').trim();
      const targetCharId = readFsString(fields, 'targetCharId').trim();

      let itemFieldList: Array<Record<string, unknown>> = [];

      if (scope === 'single' && targetCharId && DOC_ID_RE.test(targetCharId)) {
        const itemResp = await fetch(
          `${docsBase}/char_shares/${encodeURIComponent(code)}/items/${encodeURIComponent(targetCharId)}`,
          {
            signal: controller.signal,
            headers: { Accept: 'application/json' },
          },
        );
        if (itemResp.ok) {
          const itemDoc = (await itemResp.json()) as { fields?: Record<string, unknown> };
          if (itemDoc.fields) itemFieldList = [itemDoc.fields];
        }
      }

      if (itemFieldList.length === 0) {
        const queryResp = await fetch(`${docsBase}/char_shares/${encodeURIComponent(code)}:runQuery`, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            structuredQuery: {
              from: [{ collectionId: 'items' }],
              where: {
                fieldFilter: {
                  field: { fieldPath: 'shareId' },
                  op: 'EQUAL',
                  value: { stringValue: code },
                },
              },
              limit: 8,
            },
          }),
        });
        if (queryResp.ok) {
          const rows = (await queryResp.json()) as Array<{
            document?: { fields?: Record<string, unknown> };
          }>;
          if (Array.isArray(rows)) {
            itemFieldList = rows
              .map((r) => r.document?.fields)
              .filter((f): f is Record<string, unknown> => Boolean(f));
          }
        }
      }

      let result: CharShareEmbedData;

      if (itemFieldList.length === 1) {
        const summary = summarizeCharacterPayload(itemFieldList[0], ownerName);
        const title = `${summary.charName}${summary.occupation ? ` — ${summary.occupation}` : ''}`;
        result = {
          code,
          title,
          description: summary.descLine || shareDesc || 'CORPS 2nd Edition Character Dossier',
          charName: summary.charName,
          portrait: summary.portrait,
          fetchedAt: Date.now(),
        };
      } else if (itemFieldList.length > 1) {
        const summaries = itemFieldList.map((f) => summarizeCharacterPayload(f, ownerName));
        const names = summaries.map((s) => s.charName).slice(0, 6);
        const firstPortrait = summaries.find((s) => s.portrait)?.portrait || null;
        const title = shareTitle || `Shared CORPS Characters (${summaries.length})`;
        const descParts = [
          `Characters: ${names.join(', ')}${summaries.length > 6 ? '…' : ''}`,
          shareDesc,
          ownerName ? `Shared by ${ownerName}` : '',
        ].filter(Boolean);
        result = {
          code,
          title,
          description: descParts.join(' · ').slice(0, 320),
          charName: title,
          portrait: firstPortrait,
          fetchedAt: Date.now(),
        };
      } else {
        const title = shareTitle || 'Shared CORPS Character Dossier';
        const desc = [shareDesc || 'Open in 3G3 & CORPS Workbench to view live character sheet.', ownerName ? `Shared by ${ownerName}` : '']
          .filter(Boolean)
          .join(' · ');
        result = {
          code,
          title,
          description: desc.slice(0, 320),
          charName: title,
          portrait: null,
          fetchedAt: Date.now(),
        };
      }

      setCachedEmbed(code, result);
      return result;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

export function injectCharShareOgMeta(
  html: string,
  embed: CharShareEmbedData,
  baseUrl: string,
): string {
  const safeTitle = escapeHtml(`${embed.title} · 3G3 & CORPS`);
  const safeOgTitle = escapeHtml(embed.title);
  const safeDesc = escapeHtml(embed.description);
  const shareUrl = `${baseUrl.replace(/\/+$/, '')}/?charShare=${encodeURIComponent(embed.code)}`;
  const safeUrl = escapeHtml(shareUrl);
  const imageUrl = embed.portrait
    ? `${baseUrl.replace(/\/+$/, '')}/api/share-embed/portrait/${encodeURIComponent(embed.code)}`
    : null;

  const extraTags = [
    `<meta property="og:site_name" content="3G3 &amp; CORPS Workbench" />`,
    `<meta property="og:url" content="${safeUrl}" />`,
    ...(imageUrl
      ? [
          `<meta property="og:image" content="${escapeHtml(imageUrl)}" />`,
          `<meta property="og:image:type" content="${escapeHtml(embed.portrait!.mimeType)}" />`,
          `<meta property="og:image:alt" content="${escapeHtml(embed.charName)}" />`,
          `<meta name="twitter:image" content="${escapeHtml(imageUrl)}" />`,
        ]
      : []),
  ].join('\n    ');

  let out = html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${safeDesc}" />`,
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${safeOgTitle}" />`,
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${safeDesc}" />`,
    )
    .replace(
      /<meta\s+name="theme-color"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="theme-color" content="#f59e0b" />`,
    )
    .replace(
      /<meta\s+name="twitter:card"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:card" content="${imageUrl ? 'summary_large_image' : 'summary'}" />`,
    );

  out = out.replace('</head>', `    ${extraTags}\n  </head>`);
  return out;
}
