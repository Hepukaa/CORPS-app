import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const SHARE_CODE_RE = /^[A-Za-z0-9_-]{4,32}$/;
const DOC_ID_RE = /^[A-Za-z0-9_-]{1,80}$/;
const DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=\s]+)$/i;
const CLOUD_MEDIA_PREFIX = 'cloudmedia://';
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
  externalPortraitUrl?: string | null;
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

async function fetchExternalImageAsPortrait(
  rawUrl: string,
  signal?: AbortSignal,
): Promise<DecodedPortrait | null> {
  if (!/^https:\/\//i.test(rawUrl)) return null;
  try {
    const resp = await fetch(rawUrl, {
      signal,
      headers: {
        'User-Agent': '3G3-Corps-Workbench/1.0 (+https://discord.com)',
        Accept: 'image/png,image/jpeg,image/webp,image/gif,image/*,*/*;q=0.8',
      },
    });
    if (!resp.ok) return null;
    const rawCt = (resp.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const urlExtMatch = /\.(png|jpe?g|webp|gif)(?:[?#]|$)/i.exec(rawUrl);
    const mimeType =
      rawCt.startsWith('image/')
        ? rawCt === 'image/jpg'
          ? 'image/jpeg'
          : rawCt
        : urlExtMatch
          ? `image/${urlExtMatch[1].toLowerCase() === 'jpg' ? 'jpeg' : urlExtMatch[1].toLowerCase()}`
          : '';
    if (!mimeType.startsWith('image/')) return null;
    const arr = new Uint8Array(await resp.arrayBuffer());
    if (arr.byteLength === 0 || arr.byteLength > MAX_PORTRAIT_BYTES) return null;
    return { buffer: Buffer.from(arr), mimeType };
  } catch {
    return null;
  }
}

function collectOrderedPhotoCandidates(charObj: Record<string, unknown>): string[] {
  const candidates: string[] = [];
  const photos = Array.isArray(charObj.photos) ? charObj.photos : [];
  const activeIdx = typeof charObj.activePhotoIdx === 'number' ? Math.floor(charObj.activePhotoIdx) : 0;
  const ordered =
    activeIdx >= 0 && activeIdx < photos.length
      ? [photos[activeIdx], ...photos.filter((_, i) => i !== activeIdx)]
      : photos;

  for (const entry of ordered) {
    if (entry && typeof entry === 'object') {
      const rec = entry as Record<string, unknown>;
      if (rec.mediaType === 'video') continue;
      for (const field of [rec.imageData, rec.dataUrl, rec.url]) {
        if (typeof field === 'string' && field.trim() && !field.trim().startsWith('data:video/')) {
          candidates.push(field.trim());
        }
      }
    }
  }
  for (const field of [charObj.portraitDataUrl, charObj.photoDataUrl, charObj.avatarDataUrl]) {
    if (typeof field === 'string' && field.trim()) candidates.push(field.trim());
  }
  return candidates;
}

async function resolvePortraitForItem(
  charObj: Record<string, unknown>,
  docsBase: string,
  code: string,
  itemDocId: string,
  signal: AbortSignal,
): Promise<{ portrait: DecodedPortrait | null; externalPortraitUrl: string | null }> {
  const candidates = collectOrderedPhotoCandidates(charObj);

  for (const src of candidates) {
    const inline = decodeSafeRasterDataUrl(src);
    if (inline) {
      return { portrait: inline, externalPortraitUrl: null };
    }
    if (src.startsWith(CLOUD_MEDIA_PREFIX) && itemDocId && DOC_ID_RE.test(itemDocId)) {
      const mediaId = src.slice(CLOUD_MEDIA_PREFIX.length).trim();
      if (DOC_ID_RE.test(mediaId)) {
        try {
          const mediaResp = await fetch(
            `${docsBase}/char_shares/${encodeURIComponent(code)}/items/${encodeURIComponent(itemDocId)}/media/${encodeURIComponent(mediaId)}`,
            { signal, headers: { Accept: 'application/json' } },
          );
          if (mediaResp.ok) {
            const mediaDoc = (await mediaResp.json()) as { fields?: Record<string, unknown> };
            const resolvedData = readFsString(mediaDoc.fields, 'imageData');
            const decoded = decodeSafeRasterDataUrl(resolvedData);
            if (decoded) return { portrait: decoded, externalPortraitUrl: null };
            if (/^https:\/\//i.test(resolvedData)) {
              const downloaded = await fetchExternalImageAsPortrait(resolvedData, signal);
              return { portrait: downloaded, externalPortraitUrl: resolvedData };
            }
          }
        } catch {
          // continue checking remaining photos
        }
      }
    }
    if (/^https:\/\//i.test(src)) {
      const downloaded = await fetchExternalImageAsPortrait(src, signal);
      return { portrait: downloaded, externalPortraitUrl: src };
    }
  }
  return { portrait: null, externalPortraitUrl: null };
}

function formatAttrSummary(parsed: Record<string, unknown>): { system: 'CORPS' | 'SpaceTime'; attrLine: string } {
  const isSpaceTime = parsed.system === 'spacetime' || Boolean(parsed.skillCostMode);
  const a = parsed.attrs && typeof parsed.attrs === 'object' ? (parsed.attrs as Record<string, unknown>) : null;
  if (!a) return { system: isSpaceTime ? 'SpaceTime' : 'CORPS', attrLine: '' };

  // Detect SpaceTime object attributes { base, adj, bank } vs CORPS numeric attributes
  const stKeys = ['STR', 'DEX', 'CON', 'INT', 'WIL', 'BRV', 'PER', 'APP', 'STA', 'PWR'] as const;
  const stPairs: string[] = [];
  for (const k of stKeys) {
    const val = a[k];
    if (val && typeof val === 'object') {
      const obj = val as { base?: unknown; adj?: unknown };
      const tot = (Number(obj.base) || 0) + (Number(obj.adj) || 0);
      if (tot > 0 || k !== 'PWR') stPairs.push(`${k} ${tot}`);
    } else if (typeof val === 'number' && Number.isFinite(val)) {
      stPairs.push(`${k} ${val}`);
    }
  }
  if (isSpaceTime || (a.DEX !== undefined || a.BRV !== undefined)) {
    return {
      system: 'SpaceTime',
      attrLine: stPairs.join(' · '),
    };
  }

  const corpsKeys = ['STR', 'AGL', 'AWR', 'WIL', 'HLT', 'POW'] as const;
  const corpsPairs = corpsKeys
    .map((k) => (typeof a[k] === 'number' && Number.isFinite(a[k]) ? `${k} ${a[k]}` : ''))
    .filter(Boolean);
  return {
    system: 'CORPS',
    attrLine: corpsPairs.join(' · '),
  };
}

async function summarizeCharacterPayload(
  itemDocId: string,
  docFields: Record<string, unknown>,
  ownerName: string,
  docsBase: string,
  code: string,
  signal: AbortSignal,
): Promise<{
  charName: string;
  occupation: string;
  system: 'CORPS' | 'SpaceTime';
  descLine: string;
  portrait: DecodedPortrait | null;
  externalPortraitUrl: string | null;
}> {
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

  const { system, attrLine } = formatAttrSummary(parsed);
  const charName =
    (typeof parsed.name === 'string' && parsed.name.trim()) ||
    docName ||
    'Unnamed Operative';
  const occupation =
    (typeof parsed.occupation === 'string' && parsed.occupation.trim()) ||
    (typeof parsed.background === 'string' && parsed.background.trim()) ||
    docOcc;
  const rawAge = parsed.age;
  const ageStr =
    typeof rawAge === 'number' && rawAge > 0
      ? `Age ${Math.round(rawAge)}`
      : typeof rawAge === 'string' && rawAge.trim()
        ? rawAge.trim()
        : docAge > 0
          ? `Age ${docAge}`
          : '';

  const parts: string[] = [];
  if (attrLine) parts.push(attrLine);

  const metaBits: string[] = [];
  if (system === 'SpaceTime') {
    metaBits.push(parsed.skillCostMode === 'timelords_2e' ? 'TimeLords 2E' : 'SpaceTime');
  }
  if (occupation) metaBits.push(occupation);
  if (ageStr) metaBits.push(ageStr);
  const skillsCount = Array.isArray(parsed.skills) ? parsed.skills.length : 0;
  const powersCount = Array.isArray(parsed.powers)
    ? parsed.powers.length
    : Array.isArray(parsed.psionics)
      ? parsed.psionics.length
      : 0;
  if (skillsCount > 0) metaBits.push(`${skillsCount} Skills`);
  if (powersCount > 0) metaBits.push(`${powersCount} ${system === 'SpaceTime' ? 'Psionics' : 'Powers'}`);
  if (metaBits.length > 0) parts.push(metaBits.join(' • '));

  const bgRaw =
    (typeof parsed.background === 'string' && parsed.background.trim()) ||
    (typeof parsed.notes === 'string' && parsed.notes.trim()) ||
    '';
  if (bgRaw && bgRaw !== occupation) {
    const cleaned = bgRaw.replace(/\s+/g, ' ').slice(0, 110);
    parts.push(bgRaw.length > 110 ? `${cleaned}…` : cleaned);
  }
  if (ownerName) parts.push(`Shared by ${ownerName}`);

  const { portrait, externalPortraitUrl } = await resolvePortraitForItem(
    parsed,
    docsBase,
    code,
    itemDocId,
    signal,
  );
  return {
    charName,
    occupation,
    system,
    descLine: parts.join('\n').slice(0, 320),
    portrait,
    externalPortraitUrl,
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
    const timer = setTimeout(() => controller.abort(), 5500);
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

      let itemDocs: Array<{ id: string; fields: Record<string, unknown> }> = [];

      if (scope === 'single' && targetCharId && DOC_ID_RE.test(targetCharId)) {
        const itemResp = await fetch(
          `${docsBase}/char_shares/${encodeURIComponent(code)}/items/${encodeURIComponent(targetCharId)}`,
          {
            signal: controller.signal,
            headers: { Accept: 'application/json' },
          },
        );
        if (itemResp.ok) {
          const itemDoc = (await itemResp.json()) as { name?: string; fields?: Record<string, unknown> };
          if (itemDoc.fields) {
            itemDocs = [{ id: targetCharId, fields: itemDoc.fields }];
          }
        }
      }

      if (itemDocs.length === 0) {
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
            document?: { name?: string; fields?: Record<string, unknown> };
          }>;
          if (Array.isArray(rows)) {
            itemDocs = rows
              .filter((r): r is { document: { name?: string; fields: Record<string, unknown> } } =>
                Boolean(r.document?.fields),
              )
              .map((r) => ({
                id: r.document.name ? r.document.name.split('/').pop() || '' : '',
                fields: r.document.fields,
              }));
          }
        }
      }

      let result: CharShareEmbedData;

      if (itemDocs.length === 1) {
        const summary = await summarizeCharacterPayload(
          itemDocs[0].id,
          itemDocs[0].fields,
          ownerName,
          docsBase,
          code,
          controller.signal,
        );
        const title = `${summary.charName}${summary.occupation ? ` — ${summary.occupation}` : ''}`;
        result = {
          code,
          title,
          description:
            summary.descLine ||
            shareDesc ||
            (summary.system === 'SpaceTime' ? 'SpaceTime / TimeLords Character Dossier' : 'CORPS 2nd Edition Character Dossier'),
          charName: summary.charName,
          portrait: summary.portrait,
          externalPortraitUrl: summary.externalPortraitUrl,
          fetchedAt: Date.now(),
        };
      } else if (itemDocs.length > 1) {
        const summaries = await Promise.all(
          itemDocs.map((item) =>
            summarizeCharacterPayload(
              item.id,
              item.fields,
              ownerName,
              docsBase,
              code,
              controller.signal,
            ),
          ),
        );
        const names = summaries.map((s) => s.charName).slice(0, 6);
        const withPortrait = summaries.find((s) => s.portrait || s.externalPortraitUrl) || null;
        const title = shareTitle || `Shared Character Dossiers (${summaries.length})`;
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
          portrait: withPortrait?.portrait || null,
          externalPortraitUrl: withPortrait?.externalPortraitUrl || null,
          fetchedAt: Date.now(),
        };
      } else {
        const title = shareTitle || 'Shared Character Dossier';
        const desc = [shareDesc || 'Open in 3G3 & CORPS Workbench to view live character sheet.', ownerName ? `Shared by ${ownerName}` : '']
          .filter(Boolean)
          .join(' · ');
        result = {
          code,
          title,
          description: desc.slice(0, 320),
          charName: title,
          portrait: null,
          externalPortraitUrl: null,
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
    : embed.externalPortraitUrl
      ? embed.externalPortraitUrl
      : null;

  const extraTags = [
    `<meta property="og:site_name" content="3G3 &amp; CORPS Workbench" />`,
    `<meta property="og:url" content="${safeUrl}" />`,
    ...(imageUrl
      ? [
          `<meta property="og:image" content="${escapeHtml(imageUrl)}" />`,
          ...(embed.portrait?.mimeType
            ? [`<meta property="og:image:type" content="${escapeHtml(embed.portrait.mimeType)}" />`]
            : []),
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
