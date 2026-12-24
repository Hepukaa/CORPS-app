import { buildDiscordMultipartBody } from './oauthHelpers.ts';
import {
  getDiscordSlashCommandDefinitions,
  handleDiscordInteraction,
  type DiscordInteractionHttpResult,
  type DiscordInteractionPayload,
} from './discordCommandEngine.ts';

// GUILDS (1<<0) only — all bot commands use Slash Commands (INTERACTION_CREATE), so no privileged Message Content Intent is required.
const DISCORD_GATEWAY_INTENTS = 1 << 0;
const DEFAULT_GATEWAY_URL = 'wss://gateway.discord.gg/?v=10&encoding=json';

interface GatewayStatus {
  started: boolean;
  connected: boolean;
  botTag: string | null;
  guildCount: number;
  commandsRegistered: boolean;
  lastRegisterError: string | null;
  lastError: string | null;
  lastReplyError: string | null;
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
    guildCount: 0,
    commandsRegistered: false,
    lastRegisterError: null,
    lastError: null,
    lastReplyError: null,
  });

export function getDiscordGatewayStatus(): GatewayStatus {
  return { ...gatewayStatus };
}

export async function autoRegisterDiscordSlashCommands(guildId?: string): Promise<{
  ok: boolean;
  count?: number;
  error?: string;
}> {
  const botToken = (process.env.DISCORD_BOT_TOKEN || '').trim();
  const clientId = (process.env.DISCORD_CLIENT_ID || '').trim();
  if (!botToken || !clientId) {
    return { ok: false, error: 'Missing DISCORD_BOT_TOKEN or DISCORD_CLIENT_ID.' };
  }
  const cleanGuild = guildId && /^\d{15,22}$/.test(guildId.trim()) ? guildId.trim() : '';
  const endpoint = cleanGuild
    ? `https://discord.com/api/v10/applications/${clientId}/guilds/${cleanGuild}/commands`
    : `https://discord.com/api/v10/applications/${clientId}/commands`;
  const definitions = getDiscordSlashCommandDefinitions(!cleanGuild);

  try {
    const resp = await fetch(endpoint, {
      method: 'PUT',
      headers: {
        Authorization: `Bot ${botToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(definitions),
    });
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      const msg = `Discord command registration failed (${resp.status}): ${errText.slice(0, 140)}`;
      gatewayStatus.lastRegisterError = msg;
      console.warn(`[Discord Bot] ${msg}`);
      return { ok: false, error: msg };
    }
    const created = (await resp.json().catch(() => [])) as unknown[];
    const count = Array.isArray(created) ? created.length : definitions.length;
    gatewayStatus.commandsRegistered = true;
    gatewayStatus.lastRegisterError = null;
    console.log(
      `[Discord Bot] Registered ${count} slash commands (/corps, /co, /combat, /randomchar)${
        cleanGuild ? ` in server ${cleanGuild}` : ' globally (User + Server Install)'
      }`,
    );
    return { ok: true, count };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to contact Discord API.';
    gatewayStatus.lastRegisterError = msg;
    return { ok: false, error: msg };
  }
}

async function sendDiscordInteractionCallback(
  interactionId: string,
  interactionToken: string,
  result: DiscordInteractionHttpResult,
): Promise<void> {
  if (!/^\d{15,25}$/.test(interactionId) || !interactionToken) return;
  const endpoint = `https://discord.com/api/v10/interactions/${interactionId}/${encodeURIComponent(
    interactionToken,
  )}/callback`;

  let resp: Response;
  if (result.fileAttachment) {
    const { body, contentType } = buildDiscordMultipartBody(result.payload, result.fileAttachment);
    resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': contentType },
      body: new Uint8Array(body),
    });
  } else {
    resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(result.payload),
    });
  }

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    console.warn(`[Discord Bot] Interaction callback failed (${resp.status}): ${errText.slice(0, 140)}`);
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
  const knownGuildIds = new Set<string>();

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
            guilds?: Array<{ id?: string }>;
          };
          sessionId = d.session_id || null;
          resumeGatewayUrl = d.resume_gateway_url || null;
          knownGuildIds.clear();
          if (Array.isArray(d.guilds)) {
            for (const g of d.guilds) {
              if (typeof g?.id === 'string' && g.id) knownGuildIds.add(g.id);
            }
          }
          gatewayStatus.connected = true;
          gatewayStatus.lastError = null;
          gatewayStatus.botTag = d.user?.username || 'CORPS Bot';
          gatewayStatus.guildCount = knownGuildIds.size;
          backoffMs = 2000;
          console.log(
            `[Discord Bot] Gateway READY as ${gatewayStatus.botTag} (${gatewayStatus.guildCount} servers; /corps, /co, /combat & /randomchar slash commands active)`,
          );
          return;
        }

        if (payload.t === 'GUILD_CREATE' && payload.d && typeof payload.d === 'object') {
          const gid = (payload.d as { id?: unknown }).id;
          if (typeof gid === 'string' && gid) {
            knownGuildIds.add(gid);
            gatewayStatus.guildCount = knownGuildIds.size;
          }
          return;
        }

        if (payload.t === 'GUILD_DELETE' && payload.d && typeof payload.d === 'object') {
          const gid = (payload.d as { id?: unknown }).id;
          if (typeof gid === 'string' && gid) {
            knownGuildIds.delete(gid);
            gatewayStatus.guildCount = knownGuildIds.size;
          }
          return;
        }

        if (payload.t === 'RESUMED') {
          gatewayStatus.connected = true;
          gatewayStatus.lastError = null;
          backoffMs = 2000;
          return;
        }

        if (payload.t === 'INTERACTION_CREATE' && payload.d && typeof payload.d === 'object') {
          const raw = payload.d as DiscordInteractionPayload & { id?: string; token?: string };
          const interactionId = typeof raw.id === 'string' ? raw.id : '';
          const interactionToken = typeof raw.token === 'string' ? raw.token : '';
          if (!interactionId || !interactionToken) return;

          void handleDiscordInteraction(raw)
            .then((result) => sendDiscordInteractionCallback(interactionId, interactionToken, result))
            .catch((err) => {
              console.warn('[Discord Bot] Interaction error:', err instanceof Error ? err.message : err);
            });
          return;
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
        gatewayStatus.lastError = 'Disallowed Discord Gateway intent (close 4014).';
        console.warn('[Discord Bot] Disallowed intent (4014).');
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
