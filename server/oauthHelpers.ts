import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Request, Response } from 'express';
import { safeFetchExternalMedia } from './mediaImportHelpers.ts';

export interface DiscordOAuthUser {
  id: string;
  username: string;
  globalName: string | null;
  avatar: string | null;
  avatarUrl: string | null;
}

export interface OAuthStateEntry {
  nonce: string;
  createdAt: number;
}

export interface OAuthSessionEntry {
  discordUser: DiscordOAuthUser;
  accessToken: string;
  createdAt: number;
}

export interface SyncedDiscordRollable {
  key: string;
  name: string;
  shortName: string;
  aliases: string[];
  kind: 'attr' | 'aspect' | 'skill' | 'subskill';
  level: number;
  aptitude?: number;
  attrKey?: string;
  diffPenalty?: number;
}

export interface SyncedDiscordCharacter {
  id: string;
  name: string;
  system?: 'CORPS' | 'SpaceTime' | 'TimeLords';
  concept: string;
  discordText: string;
  embed?: Record<string, unknown>;
  rollables?: SyncedDiscordRollable[];
  photoDataUrl?: string;
  photoUrl?: string;
  photoCaption?: string;
  corpsStateJson?: string;
  ownerId?: string;
  updatedAt: number;
}

const STATE_TTL_MS = 10 * 60 * 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_STATE_ENTRIES = 500;
const MAX_SESSION_ENTRIES = 2000;
const MAX_SYNCED_USERS = 1000;
const MAX_CHANNEL_DEFAULTS = 5000;
const DISCORD_STATE_FILE = path.join(os.tmpdir(), 'corps-workbench-discord-state.json');

declare global {
  // eslint-disable-next-line no-var
  var __corpsOAuthStateStore: Map<string, OAuthStateEntry> | undefined;
  // eslint-disable-next-line no-var
  var __corpsOAuthSessionStore: Map<string, OAuthSessionEntry> | undefined;
  // eslint-disable-next-line no-var
  var __corpsDiscordCharStore: Map<string, SyncedDiscordCharacter[]> | undefined;
  // eslint-disable-next-line no-var
  var __corpsDiscordChannelDefaults: Map<string, string> | undefined;
  // eslint-disable-next-line no-var
  var __corpsDiscordChannelDefaultMeta: Map<string, number> | undefined;
  // eslint-disable-next-line no-var
  var __corpsDiscordStateHydrated: boolean | undefined;
}

export const oauthStateStore: Map<string, OAuthStateEntry> =
  globalThis.__corpsOAuthStateStore ?? (globalThis.__corpsOAuthStateStore = new Map());

export const oauthSessionStore: Map<string, OAuthSessionEntry> =
  globalThis.__corpsOAuthSessionStore ?? (globalThis.__corpsOAuthSessionStore = new Map());

export const discordCharStore: Map<string, SyncedDiscordCharacter[]> =
  globalThis.__corpsDiscordCharStore ?? (globalThis.__corpsDiscordCharStore = new Map());

// Keyed by `${channelId}:${discordUserId}` -> character id
export const discordChannelDefaultStore: Map<string, string> =
  globalThis.__corpsDiscordChannelDefaults ?? (globalThis.__corpsDiscordChannelDefaults = new Map());

export const discordChannelDefaultMetaStore: Map<string, number> =
  globalThis.__corpsDiscordChannelDefaultMeta ?? (globalThis.__corpsDiscordChannelDefaultMeta = new Map());

function hydrateDiscordBotStateOnce(): void {
  if (globalThis.__corpsDiscordStateHydrated) return;
  globalThis.__corpsDiscordStateHydrated = true;
  try {
    if (!fs.existsSync(DISCORD_STATE_FILE)) return;
    const raw = fs.readFileSync(DISCORD_STATE_FILE, 'utf8');
    if (!raw || raw.length > 32 * 1024 * 1024) return;
    const parsed = JSON.parse(raw) as {
      chars?: Record<string, SyncedDiscordCharacter[]>;
      channelDefaults?: Record<string, string>;
      channelDefaultMeta?: Record<string, number>;
    };
    if (parsed.chars && typeof parsed.chars === 'object') {
      for (const [uid, list] of Object.entries(parsed.chars).slice(0, MAX_SYNCED_USERS)) {
        if (/^\d{15,25}$/.test(uid) && Array.isArray(list)) {
          discordCharStore.set(uid, list.slice(0, 100));
        }
      }
    }
    if (parsed.channelDefaults && typeof parsed.channelDefaults === 'object') {
      for (const [key, charId] of Object.entries(parsed.channelDefaults).slice(0, MAX_CHANNEL_DEFAULTS)) {
        if (typeof charId === 'string' && charId.length > 0 && charId.length <= 80) {
          discordChannelDefaultStore.set(key, charId);
          const ts = Number(parsed.channelDefaultMeta?.[key]);
          discordChannelDefaultMetaStore.set(key, Number.isFinite(ts) && ts > 0 ? ts : 0);
        }
      }
    }
  } catch {
    // Ignore corrupted cache
  }
}

function persistDiscordBotState(): void {
  try {
    const charsObj: Record<string, SyncedDiscordCharacter[]> = {};
    for (const [uid, list] of discordCharStore.entries()) {
      charsObj[uid] = list;
    }
    const defaultsObj: Record<string, string> = {};
    const defaultMetaObj: Record<string, number> = {};
    for (const [key, charId] of discordChannelDefaultStore.entries()) {
      defaultsObj[key] = charId;
      const ts = discordChannelDefaultMetaStore.get(key);
      if (typeof ts === 'number' && Number.isFinite(ts) && ts > 0) {
        defaultMetaObj[key] = ts;
      }
    }
    const payload = JSON.stringify({
      chars: charsObj,
      channelDefaults: defaultsObj,
      channelDefaultMeta: defaultMetaObj,
    });
    const tmpFile = `${DISCORD_STATE_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmpFile, payload, { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpFile, DISCORD_STATE_FILE);
  } catch {
    // Non-fatal persistence failure
  }
}

hydrateDiscordBotStateOnce();

export const STATE_COOKIE_NAME = 'oauth_state_nonce';
export const SESSION_COOKIE_NAME = 'oauth_session';

export function getAppUrl(): string {
  const configured = (process.env['APP_URL'] || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  return 'http://localhost:3000';
}

export function getAppBaseUrl(req?: Request): string {
  const configured = (process.env['APP_URL'] || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  if (!req) return 'http://localhost:3000';
  const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() || req.get('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

export function getRedirectUri(callbackPath = '/auth/callback'): string {
  return `${getAppUrl()}${callbackPath}`;
}

export function getExpectedOrigin(req?: Request): string {
  try {
    return new URL(getAppBaseUrl(req)).origin;
  } catch {
    return `http://${req?.get('host') || 'localhost:3000'}`;
  }
}

export function isAllowedOAuthOrigin(originHeader: string | undefined): boolean {
  if (!originHeader) return false;
  return originHeader === getExpectedOrigin();
}

export function isTrustedOrigin(req: Request): boolean {
  const origin = req.headers.origin;
  if (!origin) return true; // Same-origin requests without Origin header or server tools
  const expected = getExpectedOrigin(req);
  if (origin === expected) return true;

  // Trust same-origin requests matching the incoming Host / X-Forwarded-Host header (e.g., custom published domains)
  const reqHost = (
    (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() ||
    req.get('host') ||
    ''
  ).toLowerCase();
  const publicUrl = (process.env.PUBLIC_APP_URL || 'https://corpscalculator.ai.studio').trim();
  try {
    const parsed = new URL(origin);
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
      return true;
    }
    if (reqHost && parsed.host.toLowerCase() === reqHost) {
      return true;
    }
    if (publicUrl && origin === new URL(publicUrl).origin) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function getStateCookieOptions() {
  const isHttps = getAppUrl().startsWith('https://');
  // Never add Partitioned; SameSite=None requires Secure on HTTPS (use Lax on plain http localhost).
  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: (isHttps ? 'none' : 'lax') as 'none' | 'lax',
    path: '/auth/callback',
  };
}

export function getSessionCookieOptions() {
  const isHttps = getAppUrl().startsWith('https://');
  // Never add Partitioned; SameSite=None requires Secure on HTTPS (use Lax on plain http localhost).
  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: (isHttps ? 'none' : 'lax') as 'none' | 'lax',
    path: '/',
  };
}

export function setOAuthCookie(res: Response, name: string, value: string, maxAgeSec: number, req: Request): void {
  const isHttps = getAppBaseUrl(req).startsWith('https://');
  res.cookie(name, value, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    path: '/',
    maxAge: maxAgeSec * 1000,
  });
}

export function clearOAuthCookie(res: Response, name: string, req: Request): void {
  const isHttps = getAppBaseUrl(req).startsWith('https://');
  res.clearCookie(name, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    path: '/',
  });
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function pruneStateStore(): void {
  const now = Date.now();
  for (const [k, v] of oauthStateStore.entries()) {
    if (now - v.createdAt > STATE_TTL_MS) oauthStateStore.delete(k);
  }
  while (oauthStateStore.size > MAX_STATE_ENTRIES) {
    const first = oauthStateStore.keys().next().value;
    if (!first) break;
    oauthStateStore.delete(first);
  }
}

export function pruneSessionStore(): void {
  const now = Date.now();
  for (const [k, v] of oauthSessionStore.entries()) {
    if (now - v.createdAt > SESSION_TTL_MS) oauthSessionStore.delete(k);
  }
  while (oauthSessionStore.size > MAX_SESSION_ENTRIES) {
    const first = oauthSessionStore.keys().next().value;
    if (!first) break;
    oauthSessionStore.delete(first);
  }
}

export function createOAuthState(): { state: string; nonce: string } {
  pruneStateStore();
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  oauthStateStore.set(state, { nonce: sha256Hex(nonce), createdAt: Date.now() });
  return { state, nonce };
}

export function verifyAndConsumeState(state: string, cookieNonce: string | undefined): boolean {
  pruneStateStore();
  if (!state || !cookieNonce) return false;
  const entry = oauthStateStore.get(state);
  if (!entry) return false;
  oauthStateStore.delete(state); // Single-use
  const a = Buffer.from(entry.nonce, 'utf8');
  const b = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function renderOAuthCallbackHtml(success: boolean, message: string): string {
  const safeMsg = String(message || (success ? 'Connected.' : 'Authentication failed.'))
    .replace(/[<>&"'`]/g, '');
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS', provider: 'discord', message: safeMsg }
    : { type: 'OAUTH_AUTH_ERROR', provider: 'discord', error: safeMsg, message: safeMsg };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><title>Discord Sign-In</title></head>
<body style="font-family:system-ui,sans-serif;background:#0a0b0d;color:#e4e4e7;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center;">
  <div style="max-width:440px;">
    <h2 style="margin:0 0 8px 0;font-size:16px;">${success ? 'Discord Connected' : 'Discord Connection Failed'}</h2>
    <p style="margin:0;font-size:13px;color:#a1a1aa;line-height:1.5;">${safeMsg}</p>
  </div>
  <script>
    (function () {
      var msg = ${safeJson};
      try {
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(msg, window.location.origin);
          setTimeout(function () { window.close(); }, ${success ? 300 : 2500});
          return;
        }
      } catch (e) {}
      if (${success ? 'true' : 'false'}) {
        window.location.href = '/';
      }
    })();
  </script>
</body>
</html>`;
}

export function createOAuthSession(discordUser: DiscordOAuthUser, accessToken: string): string {
  pruneSessionStore();
  const sessionId = crypto.randomBytes(32).toString('hex');
  oauthSessionStore.set(sessionId, {
    discordUser,
    accessToken,
    createdAt: Date.now(),
  });
  return sessionId;
}

export function getOAuthSession(req: Request): OAuthSessionEntry | null {
  pruneSessionStore();
  const sid = typeof req.cookies?.[SESSION_COOKIE_NAME] === 'string' ? req.cookies[SESSION_COOKIE_NAME] : '';
  if (!sid) return null;
  const entry = oauthSessionStore.get(sid);
  if (!entry) return null;
  return entry;
}

export function saveSyncedCharacters(discordUserId: string, chars: SyncedDiscordCharacter[]): void {
  if (!discordCharStore.has(discordUserId) && discordCharStore.size >= MAX_SYNCED_USERS) {
    const first = discordCharStore.keys().next().value;
    if (first) discordCharStore.delete(first);
  }
  discordCharStore.set(discordUserId, chars);
  persistDiscordBotState();
}

export interface ChannelDefaultRecord {
  channelId: string;
  discordUserId: string;
  charId: string;
  selectedAtMs: number;
}

export function setChannelDefaultCharacter(
  channelId: string,
  discordUserId: string,
  charId: string,
  selectedAtMs = Date.now(),
): ChannelDefaultRecord {
  const key = `${channelId}:${discordUserId}`;
  if (!discordChannelDefaultStore.has(key) && discordChannelDefaultStore.size >= MAX_CHANNEL_DEFAULTS) {
    const first = discordChannelDefaultStore.keys().next().value;
    if (first) {
      discordChannelDefaultStore.delete(first);
      discordChannelDefaultMetaStore.delete(first);
    }
  }
  discordChannelDefaultStore.set(key, charId);
  discordChannelDefaultMetaStore.set(key, selectedAtMs);
  persistDiscordBotState();
  return { channelId, discordUserId, charId, selectedAtMs };
}

export function hydrateChannelDefaultFromFirestore(
  channelId: string,
  discordUserId: string,
  charId: string,
  selectedAtMs: number,
): boolean {
  if (!channelId || !discordUserId || !charId) return false;
  const key = `${channelId}:${discordUserId}`;
  const existingCharId = discordChannelDefaultStore.get(key);
  const existingTs = discordChannelDefaultMetaStore.get(key) ?? 0;
  if (existingCharId && existingTs >= selectedAtMs) {
    return false;
  }
  if (!discordChannelDefaultStore.has(key) && discordChannelDefaultStore.size >= MAX_CHANNEL_DEFAULTS) {
    const first = discordChannelDefaultStore.keys().next().value;
    if (first) {
      discordChannelDefaultStore.delete(first);
      discordChannelDefaultMetaStore.delete(first);
    }
  }
  discordChannelDefaultStore.set(key, charId);
  discordChannelDefaultMetaStore.set(key, selectedAtMs);
  persistDiscordBotState();
  return true;
}

export function deleteChannelDefaultCharacter(channelId: string, discordUserId: string): void {
  const key = `${channelId}:${discordUserId}`;
  const had = discordChannelDefaultStore.delete(key);
  discordChannelDefaultMetaStore.delete(key);
  if (had) persistDiscordBotState();
}

export function getChannelDefaultCharacter(
  channelId: string,
  discordUserId: string,
): SyncedDiscordCharacter | null {
  const key = `${channelId}:${discordUserId}`;
  const charId = discordChannelDefaultStore.get(key);
  if (!charId) return null;
  const chars = discordCharStore.get(discordUserId) || [];
  return chars.find((c) => c.id === charId) || null;
}

export function verifyDiscordSignature(
  rawBody: Buffer,
  signatureHex: string | undefined,
  timestamp: string | undefined,
  publicKeyHex: string | undefined,
): boolean {
  if (!rawBody || !signatureHex || !timestamp || !publicKeyHex) return false;
  try {
    const cleanKey = publicKeyHex.trim();
    const cleanSig = signatureHex.trim();
    if (!/^[0-9a-fA-F]{64}$/.test(cleanKey) || !/^[0-9a-fA-F]{128}$/.test(cleanSig)) {
      return false;
    }
    // ASN.1 SPKI DER header for raw 32-byte Ed25519 public key
    const spkiPrefix = Buffer.from('302a300506032b6570032100', 'hex');
    const derKey = Buffer.concat([spkiPrefix, Buffer.from(cleanKey, 'hex')]);
    const keyObj = crypto.createPublicKey({ key: derKey, format: 'der', type: 'spki' });
    const message = Buffer.concat([Buffer.from(timestamp, 'utf8'), rawBody]);
    const signature = Buffer.from(cleanSig, 'hex');
    return crypto.verify(null, message, keyObj, signature);
  } catch {
    return false;
  }
}

export interface ResolvedImageAttachment {
  buffer: Buffer;
  filename: string;
  contentType: string;
}

export async function resolveCharacterAttachment(
  char: SyncedDiscordCharacter,
): Promise<ResolvedImageAttachment | null> {
  if (char.photoDataUrl && char.photoDataUrl.startsWith('data:image/')) {
    const match = /^data:(image\/(png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/.exec(
      char.photoDataUrl.trim(),
    );
    if (match) {
      const contentType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
      const ext = match[2] === 'jpeg' ? 'jpg' : match[2];
      const buf = Buffer.from(match[3].replace(/\s+/g, ''), 'base64');
      if (buf.length > 0 && buf.length <= 6 * 1024 * 1024) {
        return { buffer: buf, filename: `portrait.${ext}`, contentType };
      }
    }
  }
  if (char.photoUrl && /^https:\/\//i.test(char.photoUrl)) {
    try {
      const media = await safeFetchExternalMedia(char.photoUrl, {
        maxBytes: 6 * 1024 * 1024,
        allowVideo: false,
        timeoutMs: 4500,
      });
      return {
        buffer: media.buffer,
        filename: media.filename,
        contentType: media.contentType,
      };
    } catch {
      // Fallback gracefully to embed.image.url
    }
  }
  return null;
}

export function buildDiscordMultipartBody(
  payloadJson: Record<string, unknown>,
  attachment: ResolvedImageAttachment | null,
): { body: Buffer; contentType: string } {
  const boundary = `----CorpsDiscordBoundary${crypto.randomBytes(12).toString('hex')}`;
  const chunks: Buffer[] = [];
  const pushStr = (s: string) => chunks.push(Buffer.from(s, 'utf8'));

  pushStr(`--${boundary}\r\n`);
  pushStr('Content-Disposition: form-data; name="payload_json"\r\n');
  pushStr('Content-Type: application/json\r\n\r\n');
  pushStr(JSON.stringify(payloadJson));
  pushStr('\r\n');

  if (attachment) {
    pushStr(`--${boundary}\r\n`);
    pushStr(
      `Content-Disposition: form-data; name="files[0]"; filename="${attachment.filename}"\r\n`,
    );
    pushStr(`Content-Type: ${attachment.contentType}\r\n\r\n`);
    chunks.push(attachment.buffer);
    pushStr('\r\n');
  }

  pushStr(`--${boundary}--\r\n`);
  return {
    body: Buffer.concat(chunks),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}
