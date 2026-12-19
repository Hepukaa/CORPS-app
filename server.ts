import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import {
  SHARE_CODE_RE,
  fetchCharShareEmbed,
  injectCharShareOgMeta,
} from './server/shareEmbedHelpers.ts';
import {
  registerAccountClient,
  removeSheetPresence,
  summarizeSheetPresence,
  upsertSheetPresence,
} from './server/presenceHelpers.ts';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  buildDiscordMultipartBody,
  createOAuthSession,
  createOAuthState,
  discordCharStore,
  getAppBaseUrl,
  getAppUrl,
  getExpectedOrigin,
  getOAuthSession,
  getRedirectUri,
  getSessionCookieOptions,
  getStateCookieOptions,
  isAllowedOAuthOrigin,
  isTrustedOrigin,
  oauthSessionStore,
  renderOAuthCallbackHtml,
  resolveCharacterAttachment,
  saveSyncedCharacters,
  verifyAndConsumeState,
  verifyDiscordSignature,
  type DiscordOAuthUser,
  type SyncedDiscordCharacter,
  type SyncedDiscordRollable,
} from './server/oauthHelpers.ts';
import {
  buildDiscordCharacterMessageData,
  getDiscordSlashCommandDefinitions,
  handleDiscordBotMessage,
  handleDiscordInteraction,
  type DiscordInteractionPayload,
} from './server/discordCommandEngine.ts';
import {
  getDiscordGatewayStatus,
  startDiscordBotGateway,
} from './server/discordBotGateway.ts';
import {
  checkMediaImportRateLimit,
  safeFetchExternalMedia,
} from './server/mediaImportHelpers.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

type RawBodyRequest = Request & { rawBody?: Buffer };

function getDiscordConfig() {
  return {
    clientId: (process.env.DISCORD_CLIENT_ID || '').trim(),
    clientSecret: (process.env.DISCORD_CLIENT_SECRET || '').trim(),
    botToken: (process.env.DISCORD_BOT_TOKEN || '').trim(),
    publicKey: (process.env.DISCORD_PUBLIC_KEY || '').trim(),
  };
}

function buildDiscordMessageData(
  char: SyncedDiscordCharacter,
  attachment: { filename: string } | null,
) {
  return buildDiscordCharacterMessageData(char, attachment, '/randomchar');
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(cookieParser());
  app.use(
    express.json({
      limit: '8mb',
      verify: (req, _res, buf) => {
        (req as RawBodyRequest).rawBody = Buffer.from(buf);
      },
    }),
  );

  // ── Discord OAuth2: Get authorization URL (returns Discord URL for direct popup) ─
  const handleGetAuthUrl = (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const cfg = getDiscordConfig();
    if (!cfg.clientId || !cfg.clientSecret) {
      res.status(503).json({
        configured: false,
        error:
          'Discord OAuth is not configured yet. Add DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET in Settings > Secrets.',
      });
      return;
    }
    const { state, nonce } = createOAuthState();
    res.cookie(STATE_COOKIE_NAME, nonce, {
      ...getStateCookieOptions(),
      maxAge: 10 * 60 * 1000,
    });

    const redirectUri = getRedirectUri('/auth/callback');
    const params = new URLSearchParams({
      client_id: cfg.clientId,
      response_type: 'code',
      redirect_uri: redirectUri,
      scope: 'identify',
      state,
      prompt: 'consent',
    });
    const url = `https://discord.com/oauth2/authorize?${params.toString()}`;
    res.json({
      configured: true,
      url,
      appUrl: getAppUrl(),
      expectedOrigin: getExpectedOrigin(),
      redirectUri,
    });
  };

  app.get(['/api/auth/url', '/api/auth/discord/url'], handleGetAuthUrl);

  // ── Discord OAuth2: Callback (both with and without trailing slash) ────────
  const handleOAuthCallback = async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const cfg = getDiscordConfig();
    const sendPopupResult = (ok: boolean, message: string, statusCode?: number) => {
      // Never return 502/503/504 from /auth/callback (Nginx intercepts them with warmup.html)
      const code = statusCode ?? (ok ? 200 : 400);
      res
        .status(code)
        .setHeader('Content-Type', 'text/html; charset=utf-8')
        .send(renderOAuthCallbackHtml(ok, message));
    };

    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const oauthErr = typeof req.query.error === 'string' ? req.query.error : '';
    const cookieNonce =
      typeof req.cookies?.[STATE_COOKIE_NAME] === 'string'
        ? req.cookies[STATE_COOKIE_NAME]
        : undefined;

    res.clearCookie(STATE_COOKIE_NAME, getStateCookieOptions());

    if (!cfg.clientId || !cfg.clientSecret) {
      sendPopupResult(false, 'Server is missing DISCORD_CLIENT_ID or DISCORD_CLIENT_SECRET.', 500);
      return;
    }

    if (oauthErr) {
      sendPopupResult(false, `Discord returned: ${oauthErr}`, 400);
      return;
    }

    if (!code || !state) {
      sendPopupResult(false, 'Discord callback is missing a code or OAuth state. Start a fresh login.', 400);
      return;
    }

    if (!cookieNonce) {
      sendPopupResult(
        false,
        `Your browser did not send the OAuth login cookie. Open the app directly at ${getAppUrl()} (not a custom domain or Incognito blocking third-party cookies) and click Connect Discord again.`,
        400,
      );
      return;
    }

    if (!verifyAndConsumeState(state, cookieNonce)) {
      sendPopupResult(false, 'Invalid or expired OAuth state. Please try connecting again.', 400);
      return;
    }

    try {
      const redirectUri = getRedirectUri('/auth/callback');
      const body = new URLSearchParams({
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
      });

      const tokenResp = await fetch('https://discord.com/api/v10/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      });

      if (!tokenResp.ok) {
        sendPopupResult(false, `Discord token exchange failed (${tokenResp.status}).`, 500);
        return;
      }

      const tokenJson = (await tokenResp.json()) as { access_token?: string };
      if (!tokenJson.access_token) {
        sendPopupResult(false, 'Discord did not return an access token.', 500);
        return;
      }

      const meResp = await fetch('https://discord.com/api/v10/users/@me', {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      });
      if (!meResp.ok) {
        sendPopupResult(false, `Failed to load Discord profile (${meResp.status}).`, 500);
        return;
      }

      const me = (await meResp.json()) as {
        id: string;
        username: string;
        global_name?: string | null;
        avatar?: string | null;
      };
      const avatarExt = me.avatar?.startsWith('a_') ? 'gif' : 'png';
      const avatarUrl = me.avatar
        ? `https://cdn.discordapp.com/avatars/${me.id}/${me.avatar}.${avatarExt}?size=128`
        : null;

      const discordUser: DiscordOAuthUser = {
        id: me.id,
        username: me.username,
        globalName: me.global_name ?? null,
        avatar: me.avatar ?? null,
        avatarUrl,
      };

      const sessionId = createOAuthSession(discordUser, tokenJson.access_token);
      res.cookie(SESSION_COOKIE_NAME, sessionId, {
        ...getSessionCookieOptions(),
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
      sendPopupResult(true, 'You can close this window and return to 3G3 & CORPS Workbench.', 200);
    } catch {
      sendPopupResult(false, 'Unexpected error completing Discord sign-in.', 500);
    }
  };

  app.get(['/auth/callback', '/auth/callback/'], handleOAuthCallback);

  // ── Discord OAuth2: Session status & logout ────────────────────────────────
  const handleStatus = (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const cfg = getDiscordConfig();
    const session = getOAuthSession(req);
    const syncedCount = session ? (discordCharStore.get(session.discordUser.id)?.length ?? 0) : 0;
    const appUrl = getAppUrl();
    const installUrl = cfg.clientId
      ? `https://discord.com/oauth2/authorize?client_id=${encodeURIComponent(cfg.clientId)}`
      : null;
    const botInviteUrl = cfg.clientId
      ? `https://discord.com/oauth2/authorize?client_id=${encodeURIComponent(
          cfg.clientId,
        )}&scope=bot%20applications.commands&permissions=117760`
      : null;
    res.json({
      configured: Boolean(cfg.clientId && cfg.clientSecret),
      botConfigured: Boolean(cfg.botToken && cfg.clientId),
      interactionsConfigured: Boolean(cfg.publicKey),
      connected: Boolean(session),
      discordUser: session ? session.discordUser : null,
      syncedCount,
      appUrl,
      expectedOrigin: getExpectedOrigin(),
      redirectUri: getRedirectUri('/auth/callback'),
      installUrl,
      botInviteUrl,
      interactionsEndpointUrl: `${appUrl}/api/discord/interactions`,
      gateway: getDiscordGatewayStatus(),
    });
  };
  app.get('/api/auth/status', handleStatus);
  app.get('/api/auth/discord/status', handleStatus);
  app.get('/api/discord/status', handleStatus);

  const handleLogout = (req: Request, res: Response) => {
    if (!isAllowedOAuthOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Untrusted origin.' });
      return;
    }
    const sid =
      typeof req.cookies?.[SESSION_COOKIE_NAME] === 'string'
        ? req.cookies[SESSION_COOKIE_NAME]
        : '';
    if (sid) oauthSessionStore.delete(sid);
    res.clearCookie(SESSION_COOKIE_NAME, getSessionCookieOptions());
    res.json({ ok: true });
  };
  app.post('/api/auth/logout', handleLogout);
  app.post('/api/auth/discord/logout', handleLogout);

  // ── Discord Bot: Sync authenticated user's characters for /randomchar ──────
  app.post('/api/discord/sync-characters', (req: Request, res: Response) => {
    if (!isAllowedOAuthOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Untrusted origin.' });
      return;
    }
    const session = getOAuthSession(req);
    if (!session) {
      res.status(401).json({ error: 'Connect Discord first to sync characters.' });
      return;
    }
    const rawList = Array.isArray(req.body?.characters) ? req.body.characters : [];
    const sanitized: SyncedDiscordCharacter[] = [];
    for (const item of rawList.slice(0, 100)) {
      if (!item || typeof item !== 'object') continue;
      const id = String(item.id || '').slice(0, 80).trim();
      const name = String(item.name || 'Unnamed Character').slice(0, 120).trim();
      const system =
        item.system === 'SpaceTime' || item.system === 'TimeLords' ? item.system : 'CORPS';
      const concept = String(item.concept || '').slice(0, 200).trim();
      const discordText = String(item.discordText || '').slice(0, 8192);
      const photoDataUrl =
        typeof item.photoDataUrl === 'string' &&
        item.photoDataUrl.startsWith('data:image/') &&
        item.photoDataUrl.length <= 2_500_000
          ? item.photoDataUrl
          : undefined;
      const photoUrl =
        typeof item.photoUrl === 'string' &&
        /^https:\/\//i.test(item.photoUrl) &&
        item.photoUrl.length <= 2000
          ? item.photoUrl
          : undefined;
      const photoCaption =
        typeof item.photoCaption === 'string' ? item.photoCaption.slice(0, 200) : undefined;

      let sanitizedEmbed: Record<string, unknown> | undefined;
      if (item.embed && typeof item.embed === 'object' && !Array.isArray(item.embed)) {
        const rawEmbed = item.embed as Record<string, unknown>;
        const rawFields = Array.isArray(rawEmbed.fields) ? rawEmbed.fields : [];
        const cleanFields = rawFields
          .filter((f): f is Record<string, unknown> => Boolean(f && typeof f === 'object'))
          .slice(0, 20)
          .map((f) => ({
            name: String(f.name || 'Info').slice(0, 250) || 'Info',
            value: String(f.value || '—').slice(0, 1000) || '—',
            inline: Boolean(f.inline),
          }));
        sanitizedEmbed = {
          title: String(rawEmbed.title || name).slice(0, 250),
          description:
            typeof rawEmbed.description === 'string'
              ? rawEmbed.description.slice(0, 4000)
              : undefined,
          color:
            typeof rawEmbed.color === 'number' && Number.isFinite(rawEmbed.color)
              ? rawEmbed.color
              : 0x0284c7,
          fields: cleanFields,
          footer:
            rawEmbed.footer && typeof rawEmbed.footer === 'object'
              ? { text: String((rawEmbed.footer as { text?: unknown }).text || '').slice(0, 200) }
              : undefined,
          timestamp:
            typeof rawEmbed.timestamp === 'string'
              ? rawEmbed.timestamp.slice(0, 40)
              : undefined,
        };
      }

      const sanitizedRollables: SyncedDiscordRollable[] = [];
      if (Array.isArray(item.rollables)) {
        for (const r of item.rollables.slice(0, 220)) {
          if (!r || typeof r !== 'object') continue;
          const rec = r as Record<string, unknown>;
          const rKey = String(rec.key || '').slice(0, 80).trim();
          const rName = String(rec.name || '').slice(0, 120).trim();
          const rShort = String(rec.shortName || rName).slice(0, 80).trim();
          const rLevel = Number(rec.level);
          if (!rKey || !rName || !Number.isFinite(rLevel)) continue;
          const rKind =
            rec.kind === 'attr' || rec.kind === 'aspect' || rec.kind === 'skill' || rec.kind === 'subskill'
              ? rec.kind
              : 'skill';
          const rAliases = Array.isArray(rec.aliases)
            ? rec.aliases
                .filter((a): a is string => typeof a === 'string' && a.trim().length > 0)
                .slice(0, 8)
                .map((a) => a.trim().slice(0, 80))
            : [rShort];
          const rApt =
            typeof rec.aptitude === 'number' && Number.isFinite(rec.aptitude)
              ? Math.round(rec.aptitude)
              : undefined;
          const rAttrKey =
            typeof rec.attrKey === 'string' ? rec.attrKey.slice(0, 12).trim() : undefined;
          const rDiffPen =
            typeof rec.diffPenalty === 'number' && Number.isFinite(rec.diffPenalty) && rec.diffPenalty > 0
              ? Math.min(20, Math.round(rec.diffPenalty))
              : undefined;
          sanitizedRollables.push({
            key: rKey,
            name: rName,
            shortName: rShort,
            aliases: rAliases,
            kind: rKind,
            level: Math.max(-50, Math.min(200, Math.round(rLevel))),
            aptitude: rApt,
            attrKey: rAttrKey,
            diffPenalty: rDiffPen,
          });
        }
      }

      if (!id || !discordText) continue;
      sanitized.push({
        id,
        name,
        system,
        concept,
        discordText,
        embed: sanitizedEmbed,
        rollables: sanitizedRollables,
        photoDataUrl,
        photoUrl,
        photoCaption,
        updatedAt: Date.now(),
      });
    }
    saveSyncedCharacters(session.discordUser.id, sanitized);
    res.json({ ok: true, syncedCount: sanitized.length });
  });

  // ── Discord Bot: Authenticated local tester for !corps / !co commands ──────
  app.post('/api/discord/test-command', async (req: Request, res: Response) => {
    if (!isAllowedOAuthOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Untrusted origin.' });
      return;
    }
    const session = getOAuthSession(req);
    if (!session) {
      res.status(401).json({ error: 'Connect Discord first to test !corps commands.' });
      return;
    }
    const command = typeof req.body?.command === 'string' ? req.body.command.slice(0, 500) : '';
    const rawChan = typeof req.body?.channelId === 'string' ? req.body.channelId.trim() : '';
    const channelId = /^\d{15,25}$/.test(rawChan) ? rawChan : 'workbench_preview';
    if (!command.trim()) {
      res.status(400).json({ error: 'Enter a !corps command or number reply.' });
      return;
    }
    try {
      const reply = await handleDiscordBotMessage({
        channelId,
        discordUserId: session.discordUser.id,
        content: command,
      });
      if (!reply) {
        res.json({ ok: true, matched: false, reply: null });
        return;
      }
      res.json({
        ok: true,
        matched: true,
        reply: {
          content: reply.content || null,
          embeds: reply.embeds || [],
          hasPortraitAttachment: Boolean(reply.fileAttachment),
        },
      });
    } catch {
      res.status(500).json({ error: 'Failed to execute !corps command.' });
    }
  });

  // ── Discord Bot: Register /corps, /co, and /randomchar slash commands ──────
  app.post('/api/discord/register-commands', async (req: Request, res: Response) => {
    if (!isAllowedOAuthOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Untrusted origin.' });
      return;
    }
    const session = getOAuthSession(req);
    if (!session) {
      res.status(401).json({ error: 'Connect Discord first.' });
      return;
    }
    const cfg = getDiscordConfig();
    if (!cfg.botToken || !cfg.clientId) {
      res.status(503).json({
        error: 'Server is missing DISCORD_BOT_TOKEN or DISCORD_CLIENT_ID.',
      });
      return;
    }
    try {
      const guildId =
        typeof req.body?.guildId === 'string' && /^\d{15,22}$/.test(req.body.guildId.trim())
          ? req.body.guildId.trim()
          : '';
      const endpoint = guildId
        ? `https://discord.com/api/v10/applications/${cfg.clientId}/guilds/${guildId}/commands`
        : `https://discord.com/api/v10/applications/${cfg.clientId}/commands`;
      const definitions = getDiscordSlashCommandDefinitions(!guildId);
      const resp = await fetch(endpoint, {
        method: 'PUT',
        headers: {
          Authorization: `Bot ${cfg.botToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(definitions),
      });
      if (!resp.ok) {
        const text = await resp.text().catch(() => '');
        res.status(resp.status).json({
          error: `Discord rejected command registration (${resp.status}). ${text.slice(0, 180)}`,
        });
        return;
      }
      const created = await resp.json();
      res.json({
        ok: true,
        scope: guildId ? `server ${guildId}` : 'global (User + Server Install)',
        count: Array.isArray(created) ? created.length : definitions.length,
        commands: created,
      });
    } catch {
      res.status(500).json({ error: 'Failed to contact Discord API.' });
    }
  });

  // ── Discord Bot: Post or preview a random character from connected user ────
  app.post('/api/discord/send-random', async (req: Request, res: Response) => {
    if (!isAllowedOAuthOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Untrusted origin.' });
      return;
    }
    const session = getOAuthSession(req);
    if (!session) {
      res.status(401).json({ error: 'Connect Discord first.' });
      return;
    }
    const chars = discordCharStore.get(session.discordUser.id) || [];
    if (chars.length === 0) {
      res.status(400).json({
        error: 'No characters are synced yet. Click Sync Characters first.',
      });
      return;
    }
    const picked = chars[crypto.randomInt(chars.length)];
    const mode = req.body?.mode === 'preview' ? 'preview' : 'send';
    if (mode === 'preview') {
      res.json({
        ok: true,
        character: {
          id: picked.id,
          name: picked.name,
          discordText: picked.discordText,
          hasAttachment: Boolean(picked.photoDataUrl || picked.photoUrl),
        },
      });
      return;
    }

    const cfg = getDiscordConfig();
    if (!cfg.botToken) {
      res.status(503).json({ error: 'Server is missing DISCORD_BOT_TOKEN.' });
      return;
    }
    const channelId =
      typeof req.body?.channelId === 'string' ? req.body.channelId.trim() : '';
    if (!/^\d{15,22}$/.test(channelId)) {
      res.status(400).json({ error: 'Enter a valid numeric Discord Channel ID.' });
      return;
    }

    try {
      const attachment = await resolveCharacterAttachment(picked);
      const messagePayload = buildDiscordMessageData(picked, attachment);
      const { body, contentType } = buildDiscordMultipartBody(messagePayload, attachment);
      const resp = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bot ${cfg.botToken}`,
          'Content-Type': contentType,
        },
        body: new Uint8Array(body),
      });
      if (!resp.ok) {
        const text = await resp.text().catch(() => '');
        res.status(resp.status).json({
          error: `Discord refused message (${resp.status}). Ensure the bot is in that server with Send Messages & Attach Files permission. ${text.slice(0, 140)}`,
        });
        return;
      }
      res.json({ ok: true, characterName: picked.name });
    } catch {
      res.status(500).json({ error: 'Failed to send random character to Discord.' });
    }
  });

  // ── Discord Bot: Official Ed25519-verified Interactions Endpoint ───────────
  app.post('/api/discord/interactions', async (req: RawBodyRequest, res: Response) => {
    const cfg = getDiscordConfig();
    const signature = req.header('X-Signature-Ed25519');
    const timestamp = req.header('X-Signature-Timestamp');
    const rawBody = req.rawBody;

    if (!rawBody || !verifyDiscordSignature(rawBody, signature, timestamp, cfg.publicKey)) {
      res.status(401).send('Invalid request signature');
      return;
    }

    try {
      const result = await handleDiscordInteraction(req.body as DiscordInteractionPayload);
      if (result.fileAttachment) {
        const { body, contentType } = buildDiscordMultipartBody(
          result.payload,
          result.fileAttachment,
        );
        res.status(200).setHeader('Content-Type', contentType).send(body);
        return;
      }
      res.json(result.payload);
    } catch {
      res.json({
        type: 4,
        data: { flags: 64, content: 'Failed to process that Discord command. Please try again.' },
      });
    }
  });

  // ── Public Share Embed Portrait Endpoint (for Discord/OpenGraph link previews) ─
  app.get('/api/share-embed/portrait/:code', async (req: Request, res: Response) => {
    const rawCode = typeof req.params.code === 'string' ? req.params.code.trim() : '';
    if (!SHARE_CODE_RE.test(rawCode)) {
      res.status(400).send('Invalid share code');
      return;
    }
    const embed = await fetchCharShareEmbed(rawCode);
    if (!embed?.portrait) {
      if (embed?.externalPortraitUrl && /^https:\/\//i.test(embed.externalPortraitUrl)) {
        res.redirect(302, embed.externalPortraitUrl);
        return;
      }
      res.status(404).send('Portrait not found');
      return;
    }
    res.setHeader('Content-Type', embed.portrait.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', 'inline');
    res.status(200).send(embed.portrait.buffer);
  });

  // ── Server-side Image Link Copier (prevents expiring Discord CDN links) ────
  app.post('/api/media/import-url', async (req: Request, res: Response) => {
    if (!isTrustedOrigin(req)) {
      res.status(403).json({ error: 'Untrusted origin.' });
      return;
    }
    const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';
    if (!checkMediaImportRateLimit(clientIp)) {
      res.status(429).json({ error: 'Too many image link imports. Please wait a moment and try again.' });
      return;
    }
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    const allowVideo = req.body?.allowVideo === true;
    if (!rawUrl || rawUrl.length > 2048) {
      res.status(400).json({ error: 'Please paste a valid http:// or https:// image link.' });
      return;
    }
    try {
      const imported = await safeFetchExternalMedia(rawUrl, {
        maxBytes: 10 * 1024 * 1024,
        maxVideoBytes: 560 * 1024,
        allowVideo,
        timeoutMs: 8000,
      });
      res.setHeader('Content-Type', imported.contentType);
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Media-Filename', imported.filename);
      res.setHeader('X-Media-Type', imported.mediaType);
      res.status(200).send(imported.buffer);
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Could not copy image from that link.';
      res.status(422).json({ error: message });
    }
  });

  // ── Live Character Dossier Viewer Presence (Accounts + Guest Counter) ──────
  app.post('/api/sheet-presence/identify', (req, res) => {
    if (!isTrustedOrigin(req)) {
      res.status(403).json({ error: 'Untrusted origin' });
      return;
    }
    const { clientId, uid } = (req.body || {}) as Record<string, unknown>;
    registerAccountClient(clientId, uid);
    res.json({ ok: true });
  });

  app.post('/api/sheet-presence/heartbeat', (req, res) => {
    if (!isTrustedOrigin(req)) {
      res.status(403).json({ error: 'Untrusted origin' });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const saved = upsertSheetPresence(body);
    if (!saved) {
      res.status(400).json({ error: 'Missing sessionId or targetCharId' });
      return;
    }
    res.json({ ok: true, updatedAtMs: saved.updatedAtMs });
  });

  app.post(
    '/api/sheet-presence/leave',
    express.text({ type: 'text/plain', limit: '32kb' }),
    (req, res) => {
      if (!isTrustedOrigin(req)) {
        res.status(403).json({ error: 'Untrusted origin' });
        return;
      }
      let body: Record<string, unknown> = {};
      if (typeof req.body === 'string') {
        try {
          body = JSON.parse(req.body) as Record<string, unknown>;
        } catch {
          body = {};
        }
      } else if (req.body && typeof req.body === 'object') {
        body = req.body as Record<string, unknown>;
      }
      removeSheetPresence(body.sessionId, body.targetCharId);
      res.json({ ok: true });
    }
  );

  app.get('/api/sheet-presence/summary', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const charId = typeof req.query.charId === 'string' ? req.query.charId : '';
    const viewerUid = typeof req.query.viewerUid === 'string' ? req.query.viewerUid : '';
    const viewerClientId =
      typeof req.query.viewerClientId === 'string' ? req.query.viewerClientId : '';
    const summary = summarizeSheetPresence(charId, viewerUid, viewerClientId);
    res.json(summary);
  });

  const httpServer = http.createServer(app);

  // ── Frontend Vite middleware (dev) or dist/ static assets (prod) ───────────
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
        hmr: hmrDisabled ? false : true,
        watch: hmrDisabled ? null : undefined,
      },
      appType: 'spa',
    });

    app.get('/', async (req, res, next) => {
      const shareCode = typeof req.query.charShare === 'string' ? req.query.charShare.trim() : '';
      if (!shareCode || !SHARE_CODE_RE.test(shareCode)) {
        next();
        return;
      }
      try {
        const embed = await fetchCharShareEmbed(shareCode);
        if (!embed) {
          next();
          return;
        }
        const rawHtml = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        const withOg = injectCharShareOgMeta(transformed, embed, getAppBaseUrl(req));
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(withOg);
      } catch {
        next();
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    const distIndexPath = path.join(distDir, 'index.html');
    app.use(express.static(distDir, { index: false }));
    app.get('*', async (req, res) => {
      const shareCode = typeof req.query.charShare === 'string' ? req.query.charShare.trim() : '';
      if (shareCode && SHARE_CODE_RE.test(shareCode)) {
        try {
          const embed = await fetchCharShareEmbed(shareCode);
          if (embed) {
            const rawHtml = fs.readFileSync(distIndexPath, 'utf8');
            const withOg = injectCharShareOgMeta(rawHtml, embed, getAppBaseUrl(req));
            res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(withOg);
            return;
          }
        } catch {
          // Fall back to default SPA shell
        }
      }
      res.sendFile(distIndexPath);
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`3G3 & CORPS Workbench server listening on http://0.0.0.0:${PORT}`);
    startDiscordBotGateway();
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
