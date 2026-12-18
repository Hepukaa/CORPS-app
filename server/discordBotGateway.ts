import { buildDiscordMultipartBody } from './oauthHelpers.ts';
import { handleDiscordBotMessage, type DiscordBotReply } from './discordCommandEngine.ts';

// GUILDS (1<<0) | GUILD_MESSAGES (1<<9) | DIRECT_MESSAGES (1<<12) | MESSAGE_CONTENT (1<<15)
const DISCORD_GATEWAY_INTENTS = (1 << 0) | (1 << 9) | (1 << 12) | (1 << 15);
const DEFAULT_GATEWAY_URL = 'wss://gateway.discord.gg/?v=10&encoding=json';

interface GatewayStatus {
  started: boolean;
  connected: boolean;
  botTag: string | null;
  lastError: string | null;
}

interface GatewayPayload {
  op: number;
  t?: string | null;
  s?: number | null;
  d?: Record<string, unknown> | number | boolean | null;
}

declare global {
  // eslint-disable-next-line no-var
  var __corpsDiscordGatewayStarted: boolean | undefined;
  // eslint-disable-next-line no-var
  var __corpsDiscordGatewayStatus: GatewayStatus | undefined;
}

const gatewayStatus: GatewayStatus =
  globalThis.__corpsDiscordGatewayStatus ??
  (globalThis.__corpsDiscordGatewayStatus = {
    started: false,
    connected: false,
    botTag: null,
    lastError: null,
  });

export function getDiscordGatewayStatus(): GatewayStatus {
  return { ...gatewayStatus };
}

async function sendDiscordChannelReply(
  botToken: string,
  channelId: string,
  replyToMessageId: string | undefined,
  reply: DiscordBotReply,
): Promise<void> {
  if (!/^\d{15,25}$/.test(channelId)) return;

  const payload: Record<string, unknown> = {};
  if (reply.content) payload.content = reply.content.slice(0, 2000);
  if (reply.embeds && reply.embeds.length > 0) payload.embeds = reply.embeds;
  if (reply.attachments && reply.attachments.length > 0) payload.attachments = reply.attachments;
  if (replyToMessageId && /^\d{15,25}$/.test(replyToMessageId)) {
    payload.message_reference = {
      message_id: replyToMessageId,
      fail_if_not_exists: false,
    };
    payload.allowed_mentions = { replied_user: false };
  }

  const endpoint = `https://discord.com/api/v10/channels/${channelId}/messages`;

  if (reply.fileAttachment) {
    const { body, contentType } = buildDiscordMultipartBody(payload, reply.fileAttachment);
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bot ${botToken}`,
        'Content-Type': contentType,
      },
      body: new Uint8Array(body),
    });
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      console.warn(`[Discord Bot] Failed multipart reply (${resp.status}): ${errText.slice(0, 140)}`);
    }
    return;
  }

  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bot ${botToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    console.warn(`[Discord Bot] Failed reply (${resp.status}): ${errText.slice(0, 140)}`);
  }
}

export function startDiscordBotGateway(): void {
  if (globalThis.__corpsDiscordGatewayStarted) return;
  const botToken = (process.env.DISCORD_BOT_TOKEN || '').trim();
  if (!botToken) {
    gatewayStatus.started = false;
    gatewayStatus.connected = false;
    gatewayStatus.lastError = null;
    return;
  }
  if (typeof WebSocket === 'undefined') {
    gatewayStatus.started = false;
    gatewayStatus.connected = false;
    gatewayStatus.lastError = 'Runtime WebSocket unavailable.';
    return;
  }

  globalThis.__corpsDiscordGatewayStarted = true;
  gatewayStatus.started = true;

  let ws: WebSocket | null = null;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let lastSeq: number | null = null;
  let sessionId: string | null = null;
  let resumeGatewayUrl: string | null = null;
  let backoffMs = 2000;
  let fatalStop = false;

  const stopHeartbeat = () => {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  };

  const sendPayload = (data: Record<string, unknown>) => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(data));
    }
  };

  const scheduleReconnect = (allowResume: boolean) => {
    if (fatalStop) return;
    if (!allowResume) {
      sessionId = null;
      resumeGatewayUrl = null;
      lastSeq = null;
    }
    if (reconnectTimer) clearTimeout(reconnectTimer);
    const delay = backoffMs;
    backoffMs = Math.min(60_000, Math.round(backoffMs * 1.8));
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      void connect(allowResume);
    }, delay);
  };

  const isAllowedGatewayUrl = (raw: string): boolean =>
    /^wss:\/\/([a-z0-9-]+\.)*discord(?:app)?\.gg(?:[:/?]|$)/i.test(raw);

  const resolveGatewayUrl = async (): Promise<string> => {
    if (resumeGatewayUrl && sessionId && isAllowedGatewayUrl(resumeGatewayUrl)) {
      const base = resumeGatewayUrl.replace(/\/+$/, '');
      return `${base}/?v=10&encoding=json`;
    }
    try {
      const resp = await fetch('https://discord.com/api/v10/gateway/bot', {
        headers: { Authorization: `Bot ${botToken}` },
      });
      if (resp.ok) {
        const json = (await resp.json()) as { url?: string };
        if (json.url && isAllowedGatewayUrl(json.url)) {
          return `${json.url.replace(/\/+$/, '')}/?v=10&encoding=json`;
        }
      } else if (resp.status === 401) {
        fatalStop = true;
        gatewayStatus.lastError = 'DISCORD_BOT_TOKEN was rejected by Discord (401 Unauthorized).';
      }
    } catch {
      // fallback to default URL
    }
    return DEFAULT_GATEWAY_URL;
  };

  const connect = async (shouldResume: boolean) => {
    if (fatalStop) return;
    stopHeartbeat();
    const url = await resolveGatewayUrl();
    if (fatalStop) return;

    try {
      ws = new WebSocket(url);
    } catch (err) {
      gatewayStatus.connected = false;
      gatewayStatus.lastError = err instanceof Error ? err.message : 'Failed to open Gateway WebSocket.';
      scheduleReconnect(false);
      return;
    }

    ws.addEventListener('message', (event) => {
      let payload: GatewayPayload;
      try {
        payload = JSON.parse(String(event.data)) as GatewayPayload;
      } catch {
        return;
      }

      if (typeof payload.s === 'number') {
        lastSeq = payload.s;
      }

      // Op 10: HELLO
      if (payload.op === 10 && payload.d && typeof payload.d === 'object') {
        const interval = Number((payload.d as { heartbeat_interval?: unknown }).heartbeat_interval) || 41250;
        stopHeartbeat();
        heartbeatTimer = setInterval(() => {
          sendPayload({ op: 1, d: lastSeq });
        }, Math.max(5000, interval));

        if (shouldResume && sessionId) {
          sendPayload({
            op: 6,
            d: {
              token: botToken,
              session_id: sessionId,
              seq: lastSeq,
            },
          });
        } else {
          sendPayload({
            op: 2,
            d: {
              token: botToken,
              intents: DISCORD_GATEWAY_INTENTS,
              properties: {
                os: 'linux',
                browser: 'corps-workbench',
                device: 'corps-workbench',
              },
            },
          });
        }
        return;
      }

      // Op 1: HEARTBEAT request
      if (payload.op === 1) {
        sendPayload({ op: 1, d: lastSeq });
        return;
      }

      // Op 7: RECONNECT
      if (payload.op === 7) {
        try {
          ws?.close(4000, 'Reconnect requested');
        } catch {
          // ignore
        }
        return;
      }

      // Op 9: INVALID SESSION
      if (payload.op === 9) {
        const canResume = payload.d === true;
        try {
          ws?.close(4000, 'Invalid session');
        } catch {
          // ignore
        }
        scheduleReconnect(canResume);
        return;
      }

      // Op 0: DISPATCH
      if (payload.op === 0 && payload.t) {
        if (payload.t === 'READY' && payload.d && typeof payload.d === 'object') {
          const d = payload.d as {
            session_id?: string;
            resume_gateway_url?: string;
            user?: { username?: string; discriminator?: string };
          };
          sessionId = d.session_id || null;
          resumeGatewayUrl = d.resume_gateway_url || null;
          gatewayStatus.connected = true;
          gatewayStatus.lastError = null;
          gatewayStatus.botTag = d.user?.username || 'CORPS Bot';
          backoffMs = 2000;
          console.log(`[Discord Bot] Gateway READY as ${gatewayStatus.botTag} (!corps / !co active)`);
          return;
        }

        if (payload.t === 'RESUMED') {
          gatewayStatus.connected = true;
          gatewayStatus.lastError = null;
          backoffMs = 2000;
          return;
        }

        if (payload.t === 'MESSAGE_CREATE' && payload.d && typeof payload.d === 'object') {
          const msg = payload.d as {
            id?: string;
            channel_id?: string;
            content?: string;
            author?: { id?: string; bot?: boolean };
          };
          if (msg.author?.bot) return;
          const channelId = typeof msg.channel_id === 'string' ? msg.channel_id : '';
          const authorId = typeof msg.author?.id === 'string' ? msg.author.id : '';
          const content = typeof msg.content === 'string' ? msg.content : '';
          if (!channelId || !authorId || !content) return;

          void handleDiscordBotMessage({
            channelId,
            discordUserId: authorId,
            content,
          })
            .then((reply) => {
              if (!reply) return;
              return sendDiscordChannelReply(botToken, channelId, msg.id, reply);
            })
            .catch((err) => {
              console.warn('[Discord Bot] Command error:', err instanceof Error ? err.message : err);
            });
        }
      }
    });

    ws.addEventListener('close', (ev) => {
      stopHeartbeat();
      gatewayStatus.connected = false;
      const code = ev.code;
      // Non-recoverable close codes
      if (code === 4004) {
        fatalStop = true;
        gatewayStatus.lastError = 'Invalid DISCORD_BOT_TOKEN (close 4004).';
        console.warn('[Discord Bot] Authentication failed (4004).');
        return;
      }
      if (code === 4014) {
        fatalStop = true;
        gatewayStatus.lastError =
          'Enable "Message Content Intent" under Bot -> Privileged Gateway Intents in the Discord Developer Portal, then restart the server.';
        console.warn('[Discord Bot] Disallowed intent (4014): Enable Message Content Intent in Discord Developer Portal.');
        return;
      }
      if (code === 4013) {
        fatalStop = true;
        gatewayStatus.lastError = 'Invalid Gateway intents (4013).';
        return;
      }
      const allowResume = code !== 1000 && code !== 4007 && code !== 4009 && Boolean(sessionId);
      scheduleReconnect(allowResume);
    });

    ws.addEventListener('error', () => {
      gatewayStatus.connected = false;
    });
  };

  void connect(false);
}
