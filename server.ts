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
  buildDiscordMultipartBody,
  getAppBaseUrl,
  isTrustedOrigin,
  resolveCharacterAttachment,
  verifyDiscordSignature,
  type SyncedDiscordCharacter,
} from './server/oauthHelpers.ts';
import {
  buildDiscordCharacterMessageData,
  handleDiscordBotMessage,
  handleDiscordInteraction,
  type DiscordInteractionPayload,
} from './server/discordCommandEngine.ts';
import {
  autoRegisterDiscordSlashCommands,
  getDiscordGatewayStatus,
  startDiscordBotGateway,
} from './server/discordBotGateway.ts';
import {
  computeDiscordLinkKey,
  fetchDiscordCharactersFromFirestore,
  getPublicAppUrl,
  invalidateDiscordFirestoreCache,
  isValidLinkKey,
  verifyDiscordLinkToken,
  verifyFirebaseIdToken,
  type VerifiedFirebaseUser,
} from './server/discordFirestoreHelpers.ts';
import {
  ackPendingChannelDefaultsForLinkKey,
  ackPendingCombatSyncsForLinkKey,
  ackPendingCorpsUpdatesForLinkKey,
  getPendingChannelDefaultsForLinkKey,
  getPendingCombatSyncsForLinkKey,
  getPendingCorpsUpdatesForLinkKey,
  setDiscordPartyContextForLinkKey,
  subscribeDiscordUpdates,
} from './server/discordCorpsActions.ts';
import {
  checkMediaImportRateLimit,
  safeFetchExternalMedia,
} from './server/mediaImportHelpers.ts';
import {
  isIamPermissionError,
  listAllFirebaseAuthUsers,
  verifyAdminStaffCaller,
} from './server/firebaseAdminHelpers.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

type RawBodyRequest = Request & { rawBody?: Buffer };

function getDiscordConfig() {
  return {
    clientId: (process.env.DISCORD_CLIENT_ID || '').trim(),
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

async function requireFirebaseUser(req: Request, res: Response): Promise<VerifiedFirebaseUser | null> {
  const authHeader = req.header('Authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  if (!match || !match[1]) {
    res.status(401).json({ error: 'Sign in with Google first.' });
    return null;
  }
  const fbUser = await verifyFirebaseIdToken(match[1].trim());
  if (!fbUser) {
    res.status(401).json({ error: 'Invalid or expired Google sign-in token. Please refresh and try again.' });
    return null;
  }
  if (!fbUser.emailVerified) {
    res.status(403).json({ error: 'Please use a verified Google email account.' });
    return null;
  }
  return fbUser;
}

function verifyLinkKeyMatchesDiscordId(
  discordId: string,
  linkKey: string,
  botToken: string,
): boolean {
  if (!/^\d{15,25}$/.test(discordId) || !isValidLinkKey(linkKey) || !botToken) {
    return false;
  }
  try {
    const expected = computeDiscordLinkKey(discordId, botToken);
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(linkKey, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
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

  // ── Discord Bot: Public status & install links (no Discord OAuth required) ─
  const handleStatus = (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const cfg = getDiscordConfig();
    const publicAppUrl = getPublicAppUrl();
    const installUrl = cfg.clientId
      ? `https://discord.com/oauth2/authorize?client_id=${encodeURIComponent(cfg.clientId)}`
      : null;
    const botInviteUrl = cfg.clientId
      ? `https://discord.com/oauth2/authorize?client_id=${encodeURIComponent(
          cfg.clientId,
        )}&scope=bot%20applications.commands&permissions=125952`
      : null;
    res.json({
      botConfigured: Boolean(cfg.botToken && cfg.clientId),
      interactionsConfigured: Boolean(cfg.publicKey),
      publicAppUrl,
      installUrl,
      botInviteUrl,
      interactionsEndpointUrl: `${publicAppUrl}/api/discord/interactions`,
      gateway: getDiscordGatewayStatus(),
    });
  };
  app.get('/api/discord/status', handleStatus);
  app.get('/api/auth/discord/status', handleStatus);

  // ── Admin Console: List all Firebase Authentication users (verified staff only) ─
  app.get('/api/admin/auth-users', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const authHeader = req.header('Authorization') || '';
    const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (!match || !match[1]) {
      res.status(401).json({ ok: false, error: 'Sign in with Google first.' });
      return;
    }
    try {
      const caller = await verifyAdminStaffCaller(match[1].trim());
      if (!caller) {
        res.status(403).json({ ok: false, error: 'Staff permissions are required.' });
        return;
      }
      const users = await listAllFirebaseAuthUsers();
      res.json({ ok: true, users, total: users.length });
    } catch (err) {
      if (isIamPermissionError(err)) {
        res.status(503).json({
          ok: false,
          iamRequired: true,
          requiredRoles: ['roles/firebaseauth.viewer', 'roles/datastore.viewer'],
          error:
            'Firebase Auth user listing needs IAM roles/firebaseauth.viewer (and roles/datastore.viewer for non-super-admin staff checks) granted to the preview service account. Showing Firestore-discovered users meanwhile.',
        });
        return;
      }
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to list Firebase Auth users.',
      });
    }
  });

  // ── Discord Bot: Verify signed /corps link token with Google Sign-In ───────
  app.post('/api/discord/link/verify', async (req: Request, res: Response) => {
    if (!isTrustedOrigin(req)) {
      res.status(403).json({ error: 'Untrusted origin.' });
      return;
    }
    const fbUser = await requireFirebaseUser(req, res);
    if (!fbUser) return;

    const cfg = getDiscordConfig();
    if (!cfg.botToken) {
      res.status(503).json({ error: 'Server is missing DISCORD_BOT_TOKEN.' });
      return;
    }

    const rawToken = typeof req.body?.token === 'string' ? req.body.token : '';
    const verified = verifyDiscordLinkToken(rawToken, cfg.botToken);
    if (!verified) {
      res.status(400).json({
        error: 'Invalid or expired link code. Run /corps link in Discord to get a fresh 15-minute link.',
      });
      return;
    }

    const linkKey = computeDiscordLinkKey(verified.discordUserId, cfg.botToken);
    invalidateDiscordFirestoreCache(verified.discordUserId);
    res.json({
      ok: true,
      discordId: verified.discordUserId,
      discordUsername: verified.discordUsername,
      linkKey,
    });
  });

  // ── Discord Bot: Clear short-lived Firestore cache after client sync/unlink ─
  app.post('/api/discord/cache/invalidate', async (req: Request, res: Response) => {
    if (!isTrustedOrigin(req)) {
      res.status(403).json({ error: 'Untrusted origin.' });
      return;
    }
    const fbUser = await requireFirebaseUser(req, res);
    if (!fbUser) return;

    const cfg = getDiscordConfig();
    const discordId = typeof req.body?.discordId === 'string' ? req.body.discordId.trim() : '';
    const linkKey = typeof req.body?.linkKey === 'string' ? req.body.linkKey.trim() : '';
    if (!verifyLinkKeyMatchesDiscordId(discordId, linkKey, cfg.botToken)) {
      res.status(403).json({ error: 'Link key verification failed.' });
      return;
    }
    invalidateDiscordFirestoreCache(discordId);
    res.json({ ok: true });
  });

  // ── Discord Bot: Pull & Ack live CORPS character mutations from Discord ───
  app.get('/api/discord/pending-updates', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const fbUser = await requireFirebaseUser(req, res);
    if (!fbUser) return;

    const cfg = getDiscordConfig();
    const discordId = typeof req.query.discordId === 'string' ? req.query.discordId.trim() : '';
    const linkKey = typeof req.query.linkKey === 'string' ? req.query.linkKey.trim() : '';
    if (!verifyLinkKeyMatchesDiscordId(discordId, linkKey, cfg.botToken)) {
      res.status(403).json({ error: 'Link key verification failed.' });
      return;
    }

    const roster = await fetchDiscordCharactersFromFirestore(discordId, cfg.botToken, true);
    if (roster.linked && roster.ownerId && roster.ownerId !== fbUser.uid) {
      res.status(403).json({ error: 'This Discord link belongs to another account.' });
      return;
    }

    const updates = getPendingCorpsUpdatesForLinkKey(linkKey);
    const channelDefaults = getPendingChannelDefaultsForLinkKey(linkKey);
    const combatUpdates = getPendingCombatSyncsForLinkKey(linkKey);
    res.json({ ok: true, updates, channelDefaults, combatUpdates });
  });

  // Real-time Server-Sent Events stream: notifies open web sheets immediately (<100ms) on Discord actions
  app.get('/api/discord/stream', async (req: Request, res: Response) => {
    const fbUser = await requireFirebaseUser(req, res);
    if (!fbUser) return;

    const cfg = getDiscordConfig();
    const discordId = typeof req.query.discordId === 'string' ? req.query.discordId.trim() : '';
    const linkKey = typeof req.query.linkKey === 'string' ? req.query.linkKey.trim() : '';
    if (!verifyLinkKeyMatchesDiscordId(discordId, linkKey, cfg.botToken)) {
      res.status(403).json({ error: 'Link key verification failed.' });
      return;
    }

    const roster = await fetchDiscordCharactersFromFirestore(discordId, cfg.botToken, true);
    if (roster.linked && roster.ownerId && roster.ownerId !== fbUser.uid) {
      res.status(403).json({ error: 'This Discord link belongs to another account.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const sendEvent = (payload: Record<string, unknown>) => {
      try {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      } catch {
        // ignore write errors on closed socket
      }
    };

    sendEvent({ type: 'ready' });
    // Immediately signal if anything is already queued
    if (
      getPendingCorpsUpdatesForLinkKey(linkKey).length > 0 ||
      getPendingCombatSyncsForLinkKey(linkKey).length > 0 ||
      getPendingChannelDefaultsForLinkKey(linkKey).length > 0
    ) {
      sendEvent({ type: 'update', kind: 'initial' });
    }

    const unsubscribe = subscribeDiscordUpdates(linkKey, (kind) => {
      sendEvent({ type: 'update', kind });
    });

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        // ignore
      }
    }, 25_000);

    req.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  });

  app.post('/api/discord/party-context', async (req: Request, res: Response) => {
    if (!isTrustedOrigin(req)) {
      res.status(403).json({ error: 'Untrusted origin.' });
      return;
    }
    const fbUser = await requireFirebaseUser(req, res);
    if (!fbUser) return;

    const cfg = getDiscordConfig();
    const discordId = typeof req.body?.discordId === 'string' ? req.body.discordId.trim() : '';
    const linkKey = typeof req.body?.linkKey === 'string' ? req.body.linkKey.trim() : '';
    if (!verifyLinkKeyMatchesDiscordId(discordId, linkKey, cfg.botToken)) {
      res.status(403).json({ error: 'Link key verification failed.' });
      return;
    }

    const roster = await fetchDiscordCharactersFromFirestore(discordId, cfg.botToken, true);
    if (roster.linked && roster.ownerId && roster.ownerId !== fbUser.uid) {
      res.status(403).json({ error: 'This Discord link belongs to another account.' });
      return;
    }

    const rawParties = Array.isArray(req.body?.parties) ? req.body.parties : [];
    const sanitized: Array<{
      partyCode: string;
      partyName: string;
      charIds: string[];
      isOwner: boolean;
    }> = [];
    for (const p of rawParties.slice(0, 30)) {
      if (!p || typeof p !== 'object') continue;
      const rec = p as Record<string, unknown>;
      const partyCode = typeof rec.partyCode === 'string' ? rec.partyCode.trim().toUpperCase() : '';
      if (!/^[A-Z0-9-]{4,32}$/.test(partyCode)) continue;
      const partyName =
        typeof rec.partyName === 'string' && rec.partyName.trim()
          ? rec.partyName.trim().slice(0, 80)
          : partyCode;
      const charIds = Array.isArray(rec.charIds)
        ? rec.charIds
            .filter((id): id is string => typeof id === 'string' && id.trim().length > 0 && id.length <= 80)
            .slice(0, 40)
        : [];
      sanitized.push({
        partyCode,
        partyName,
        charIds,
        isOwner: rec.isOwner === true,
      });
    }

    setDiscordPartyContextForLinkKey(linkKey, sanitized);
    res.json({ ok: true, count: sanitized.length });
  });

  app.post('/api/discord/pending-updates/ack', async (req: Request, res: Response) => {
    if (!isTrustedOrigin(req)) {
      res.status(403).json({ error: 'Untrusted origin.' });
      return;
    }
    const fbUser = await requireFirebaseUser(req, res);
    if (!fbUser) return;

    const cfg = getDiscordConfig();
    const discordId = typeof req.body?.discordId === 'string' ? req.body.discordId.trim() : '';
    const linkKey = typeof req.body?.linkKey === 'string' ? req.body.linkKey.trim() : '';
    if (!verifyLinkKeyMatchesDiscordId(discordId, linkKey, cfg.botToken)) {
      res.status(403).json({ error: 'Link key verification failed.' });
      return;
    }

    const roster = await fetchDiscordCharactersFromFirestore(discordId, cfg.botToken, true);
    if (roster.linked && roster.ownerId && roster.ownerId !== fbUser.uid) {
      res.status(403).json({ error: 'This Discord link belongs to another account.' });
      return;
    }

    const rawIds = Array.isArray(req.body?.mutationIds) ? req.body.mutationIds : [];
    const mutationIds = rawIds
      .filter((id: unknown): id is string => typeof id === 'string' && id.length > 0 && id.length <= 80)
      .slice(0, 100);
    const rawChannelIds = Array.isArray(req.body?.channelIds) ? req.body.channelIds : [];
    const channelIds = rawChannelIds
      .filter((id: unknown): id is string => typeof id === 'string' && id.length > 0 && id.length <= 64)
      .slice(0, 100);
    const rawCombatSyncIds = Array.isArray(req.body?.combatSyncIds) ? req.body.combatSyncIds : [];
    const combatSyncIds = rawCombatSyncIds
      .filter((id: unknown): id is string => typeof id === 'string' && id.length > 0 && id.length <= 80)
      .slice(0, 100);
    const cleared = ackPendingCorpsUpdatesForLinkKey(linkKey, mutationIds);
    const clearedDefaults = ackPendingChannelDefaultsForLinkKey(linkKey, channelIds);
    const clearedCombat = ackPendingCombatSyncsForLinkKey(linkKey, combatSyncIds);
    res.json({ ok: true, cleared, clearedDefaults, clearedCombat });
  });

  // ── Discord Bot: Authenticated local tester for /corps / /co commands ──────
  app.post('/api/discord/test-command', async (req: Request, res: Response) => {
    if (!isTrustedOrigin(req)) {
      res.status(403).json({ error: 'Untrusted origin.' });
      return;
    }
    const fbUser = await requireFirebaseUser(req, res);
    if (!fbUser) return;

    const cfg = getDiscordConfig();
    const discordId = typeof req.body?.discordId === 'string' ? req.body.discordId.trim() : '';
    const linkKey = typeof req.body?.linkKey === 'string' ? req.body.linkKey.trim() : '';
    if (!verifyLinkKeyMatchesDiscordId(discordId, linkKey, cfg.botToken)) {
      res.status(400).json({ error: 'Link your Discord account via /corps link first.' });
      return;
    }

    const roster = await fetchDiscordCharactersFromFirestore(discordId, cfg.botToken, true);
    if (roster.linked && roster.ownerId && roster.ownerId !== fbUser.uid) {
      res.status(403).json({ error: 'This Discord link belongs to another account.' });
      return;
    }

    const command = typeof req.body?.command === 'string' ? req.body.command.slice(0, 500) : '';
    const rawChan = typeof req.body?.channelId === 'string' ? req.body.channelId.trim() : '';
    const channelId = /^\d{15,25}$/.test(rawChan) ? rawChan : 'workbench_preview';
    if (!command.trim()) {
      res.status(400).json({ error: 'Enter a /corps or /co slash command.' });
      return;
    }
    try {
      if (/^\/randomchar(?:\s|$)/i.test(command.trim())) {
        const result = await handleDiscordInteraction({
          type: 2,
          channel_id: channelId,
          user: { id: discordId },
          data: { name: 'randomchar' },
        });
        const data = (result.payload.data || {}) as {
          content?: string;
          embeds?: Array<Record<string, unknown>>;
        };
        res.json({
          ok: true,
          matched: true,
          reply: {
            content: data.content || null,
            embeds: data.embeds || [],
            hasPortraitAttachment: Boolean(result.fileAttachment),
          },
        });
        return;
      }
      const reply = await handleDiscordBotMessage({
        channelId,
        discordUserId: discordId,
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
      res.status(500).json({ error: 'Failed to execute /corps command.' });
    }
  });

  // ── Discord Bot: Register /corps, /co, and /randomchar slash commands ──────
  app.post('/api/discord/register-commands', async (req: Request, res: Response) => {
    if (!isTrustedOrigin(req)) {
      res.status(403).json({ error: 'Untrusted origin.' });
      return;
    }
    const fbUser = await requireFirebaseUser(req, res);
    if (!fbUser) return;

    const guildId =
      typeof req.body?.guildId === 'string' && /^\d{15,22}$/.test(req.body.guildId.trim())
        ? req.body.guildId.trim()
        : '';

    const result = await autoRegisterDiscordSlashCommands(guildId || undefined);
    if (!result.ok) {
      res.status(502).json({ error: result.error || 'Could not register Discord commands.' });
      return;
    }
    res.json({
      ok: true,
      scope: guildId ? `server ${guildId}` : 'global (User + Server Install)',
      count: result.count ?? 3,
    });
  });

  // ── Discord Bot: Post or preview a random character from linked user ───────
  app.post('/api/discord/send-random', async (req: Request, res: Response) => {
    if (!isTrustedOrigin(req)) {
      res.status(403).json({ error: 'Untrusted origin.' });
      return;
    }
    const fbUser = await requireFirebaseUser(req, res);
    if (!fbUser) return;

    const cfg = getDiscordConfig();
    if (!cfg.botToken) {
      res.status(503).json({ error: 'Server is missing DISCORD_BOT_TOKEN.' });
      return;
    }

    const discordId = typeof req.body?.discordId === 'string' ? req.body.discordId.trim() : '';
    const linkKey = typeof req.body?.linkKey === 'string' ? req.body.linkKey.trim() : '';
    if (!verifyLinkKeyMatchesDiscordId(discordId, linkKey, cfg.botToken)) {
      res.status(400).json({ error: 'Link your Discord account via /corps link first.' });
      return;
    }

    const roster = await fetchDiscordCharactersFromFirestore(discordId, cfg.botToken, true);
    if (!roster.linked || (roster.ownerId && roster.ownerId !== fbUser.uid)) {
      res.status(403).json({ error: 'Your Discord account is not linked to this Google account.' });
      return;
    }

    const chars = roster.characters;
    if (chars.length === 0) {
      res.status(400).json({
        error: 'No characters are synced yet. Click Sync My Characters Now first.',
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
    void autoRegisterDiscordSlashCommands();
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
