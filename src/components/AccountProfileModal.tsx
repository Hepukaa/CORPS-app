import React, { useEffect, useMemo, useRef, useState } from 'react';
import { backdropDismissProps } from '../utils/modalBackdrop';
import {
  Ban,
  Bot,
  Check,
  Copy,
  ExternalLink,
  LogOut,
  Mail,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { User } from '../lib/firebase';
import {
  BlockedUserRecord,
  FriendRequestRecord,
  PartyCollection,
  PartyInviteRecord,
  SavedCharacterRecord,
  SavedSubscription,
  SharedCharacterSnapshot,
  UserProfileRecord,
  blockUser,
  deleteFriendLink,
  deletePartyInvite,
  getUserProfile,
  readImagePreservingGif,
  respondFriendRequest,
  respondPartyInvite,
  saveUserProfile,
  sendFriendRequest,
  sendPartyInvite,
  unblockUser,
} from '../lib/storage';
import { CorpsCharacter } from '../engine/characterMath';
import { SpaceTimeCharacter } from '../engine/spacetimeMath';
import { SavedBuild, SavedSpaceTimeRecord, loadLocalSpaceTimeChars } from '../lib/storage';
import {
  buildSyncedDiscordBuildsPayload,
  buildSyncedDiscordCharactersPayload,
} from '../lib/discordFoundation';
import {
  DISCORD_SYNC_UPDATED_EVENT,
  UserDiscordConfigRecord,
  loadUserDiscordConfig,
  saveDiscordLinkAndSyncCharacters,
  unlinkDiscordAccount,
} from '../lib/discordLinkStore';
import { importImageUrlAsStoredMedia } from '../lib/mediaImport';

interface DiscordStatusResponse {
  botConfigured?: boolean;
  interactionsConfigured?: boolean;
  publicAppUrl?: string;
  installUrl?: string | null;
  botInviteUrl?: string | null;
  interactionsEndpointUrl?: string;
  gateway?: {
    started: boolean;
    connected: boolean;
    botTag: string | null;
    guildCount?: number;
    commandsRegistered?: boolean;
    lastRegisterError?: string | null;
    lastError: string | null;
    lastReplyError?: string | null;
  };
}

interface AccountProfileModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: 'profile' | 'friends' | 'requests' | 'discord' | 'blocked';
  user: User | null;
  myProfile: UserProfileRecord | null;
  friendRequests: FriendRequestRecord[];
  blockedUsers: BlockedUserRecord[];
  partyInvites: PartyInviteRecord[];
  myParties: PartyCollection[];
  subscriptions: SavedSubscription[];
  activePartyMembers?: SharedCharacterSnapshot[];
  savedCharacters: SavedCharacterRecord[];
  activeCharacter?: CorpsCharacter;
  savedSpaceTimeCharacters?: SavedSpaceTimeRecord[];
  activeSpaceTimeCharacter?: SpaceTimeCharacter;
  savedBuilds?: SavedBuild[];
  onOpenDmWithUser: (uid: string, displayName: string) => void;
  onAcceptPartyInvite: (partyCode: string, partyName: string) => Promise<void>;
  onSignIn: () => Promise<void>;
  onSignOut?: () => Promise<void>;
  onSwitchAccount?: () => Promise<void>;
  onNotify: (msg: string) => void;
  pendingDiscordLinkToken?: string | null;
  onClearPendingDiscordLinkToken?: () => void;
}

export const AccountProfileModal: React.FC<AccountProfileModalProps> = ({
  open,
  onClose,
  initialTab = 'profile',
  user,
  myProfile,
  friendRequests,
  blockedUsers,
  partyInvites,
  myParties,
  subscriptions,
  activePartyMembers = [],
  savedCharacters,
  activeCharacter,
  savedSpaceTimeCharacters = [],
  activeSpaceTimeCharacter,
  savedBuilds = [],
  onOpenDmWithUser,
  onAcceptPartyInvite,
  onSignIn,
  onSignOut,
  onSwitchAccount,
  onNotify,
  pendingDiscordLinkToken = null,
  onClearPendingDiscordLinkToken,
}) => {
  const [tab, setTab] = useState<'profile' | 'friends' | 'requests' | 'discord' | 'blocked'>(initialTab);
  const [displayName, setDisplayName] = useState('');
  const [about, setAbout] = useState('');
  const [avatarData, setAvatarData] = useState('');
  const [avatarUrlInput, setAvatarUrlInput] = useState('');
  const [avatarUrlBusy, setAvatarUrlBusy] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Interactive Profile Picture Resize / Crop state
  const [resizeOpen, setResizeOpen] = useState(false);
  const [avatarCropSource, setAvatarCropSource] = useState('');
  const [avatarSourceFile, setAvatarSourceFile] = useState<File | null>(null);
  const [cropImgDims, setCropImgDims] = useState<{ w: number; h: number } | null>(null);
  const [avatarZoom, setAvatarZoom] = useState(100); // percentage (dynamic min..300)
  const [avatarPanX, setAvatarPanX] = useState(0);   // -100..100 %
  const [avatarPanY, setAvatarPanY] = useState(0);   // -100..100 %
  const [avatarOutputPx, setAvatarOutputPx] = useState<128 | 256 | 384>(256);
  const [resizingBusy, setResizingBusy] = useState(false);
  const [dragOrigin, setDragOrigin] = useState<{
    x: number;
    y: number;
    panX: number;
    panY: number;
    maxPanX: number;
    maxPanY: number;
  } | null>(null);

  // Friends & Requests state
  const [addFriendUid, setAddFriendUid] = useState('');
  const [addFriendName, setAddFriendName] = useState('');
  const [friendProfiles, setFriendProfiles] = useState<Record<string, UserProfileRecord | null>>({});
  const [viewingProfileUid, setViewingProfileUid] = useState<string | null>(null);
  const [invitePartyTargetUid, setInvitePartyTargetUid] = useState<string | null>(null);
  const [selectedPartyCodeForInvite, setSelectedPartyCodeForInvite] = useState<string>('');
  const [blockUidInput, setBlockUidInput] = useState('');

  // Discord Bot & Firestore Link state (zero Discord OAuth)
  const [discordStatus, setDiscordStatus] = useState<DiscordStatusResponse | null>(null);
  const [discordLinkConfig, setDiscordLinkConfig] = useState<UserDiscordConfigRecord | null>(null);
  const [discordLinkLoading, setDiscordLinkLoading] = useState(false);
  const [discordLinkCodeInput, setDiscordLinkCodeInput] = useState('');
  const [discordBusy, setDiscordBusy] = useState(false);
  const [discordGuildId, setDiscordGuildId] = useState('');
  const [discordChannelId, setDiscordChannelId] = useState('');
  const [discordPreviewText, setDiscordPreviewText] = useState('');
  const [discordMsg, setDiscordMsg] = useState('');
  const [discordCmdInput, setDiscordCmdInput] = useState('/corps roll 5');
  const [discordCmdOutput, setDiscordCmdOutput] = useState('');
  const [discordCmdBusy, setDiscordCmdBusy] = useState(false);
  const [copiedEndpointUrl, setCopiedEndpointUrl] = useState(false);
  const autoLinkedTokenRef = useRef<string | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!user) return;
    setDisplayName(myProfile?.displayName || user.displayName || user.email?.split('@')[0] || '');
    setAbout(myProfile?.about || '');
    setAvatarData(myProfile?.avatarData || user.photoURL || '');
    setAvatarCropSource('');
    setAvatarSourceFile(null);
    setCropImgDims(null);
    setResizeOpen(false);
    setAvatarZoom(100);
    setAvatarPanX(0);
    setAvatarPanY(0);
  }, [myProfile, user]);

  const activeCropSrc = avatarCropSource || avatarData;

  // Measure natural dimensions of the active crop source whenever cropper opens or source changes
  useEffect(() => {
    if (!resizeOpen || !activeCropSrc) return;
    let cancelled = false;
    const el = new Image();
    el.onload = () => {
      if (!cancelled) {
        setCropImgDims({
          w: Math.max(1, el.naturalWidth),
          h: Math.max(1, el.naturalHeight),
        });
      }
    };
    el.src = activeCropSrc;
    return () => {
      cancelled = true;
    };
  }, [resizeOpen, activeCropSrc]);

  const CROP_PREVIEW_PX = 160;
  const computeCropLayout = (boxSize: number, dims: { w: number; h: number } | null) => {
    const nw = dims?.w || boxSize;
    const nh = dims?.h || boxSize;
    const coverScale = Math.max(boxSize / nw, boxSize / nh);
    const containScale = Math.min(boxSize / nw, boxSize / nh);
    const fitZoomPct = Math.max(15, Math.min(100, Math.floor((containScale / coverScale) * 100)));
    const scale = coverScale * (avatarZoom / 100);
    const drawW = nw * scale;
    const drawH = nh * scale;
    const maxPanX = Math.max(boxSize * 0.5, Math.abs(drawW - boxSize) / 2 + boxSize * 0.25);
    const maxPanY = Math.max(boxSize * 0.5, Math.abs(drawH - boxSize) / 2 + boxSize * 0.25);
    const dx = (boxSize - drawW) / 2 + (avatarPanX / 100) * maxPanX;
    const dy = (boxSize - drawH) / 2 + (avatarPanY / 100) * maxPanY;
    return { drawW, drawH, dx, dy, maxPanX, maxPanY, fitZoomPct };
  };

  const previewLayout = computeCropLayout(CROP_PREVIEW_PX, cropImgDims);

  async function handleUseFullUncroppedImage() {
    if (!activeCropSrc) return;
    setResizingBusy(true);
    try {
      if (avatarSourceFile) {
        // Preserves full uncropped aspect ratio (and preserves animated GIFs cleanly within 210 KB)
        const data = await readImagePreservingGif(avatarSourceFile, 210_000, 512);
        setAvatarData(data);
        setResizeOpen(false);
        onNotify(
          avatarSourceFile.type === 'image/gif'
            ? 'Loaded full animated GIF without cropping! Click "Save Profile" to publish.'
            : 'Saved full uncropped image! Click "Save Profile" to publish.'
        );
        return;
      }
      if (activeCropSrc.startsWith('data:image/gif') && activeCropSrc.length <= 210_000) {
        setAvatarData(activeCropSrc);
        setResizeOpen(false);
        onNotify('Kept full animated GIF without cropping! Click "Save Profile" to publish.');
        return;
      }
      // Re-compress full uncropped image keeping exact aspect ratio
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.crossOrigin = 'anonymous';
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Could not decode full image.'));
        el.src = activeCropSrc;
      });
      const maxDim = 512;
      const scale = Math.min(1, maxDim / Math.max(1, img.naturalWidth), maxDim / Math.max(1, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas not supported.');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, w, h);
      let dataUrl = canvas.toDataURL('image/webp', 0.88);
      if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 205_000) {
        dataUrl = canvas.toDataURL('image/jpeg', 0.84);
      }
      if (dataUrl.length > 205_000) {
        dataUrl = canvas.toDataURL('image/jpeg', 0.68);
      }
      setAvatarData(dataUrl);
      setResizeOpen(false);
      onNotify(`Saved full uncropped image (${w}×${h}px)! Click "Save Profile" to publish.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save full image.');
    } finally {
      setResizingBusy(false);
    }
  }

  async function handleApplyAvatarResize() {
    if (!activeCropSrc) return;
    setResizingBusy(true);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.crossOrigin = 'anonymous';
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Could not load image for cropping (external URLs may block canvas CORS — try uploading the image file directly).'));
        el.src = activeCropSrc;
      });

      const outSize = avatarOutputPx;
      const canvas = document.createElement('canvas');
      canvas.width = outSize;
      canvas.height = outSize;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas not supported.');

      ctx.fillStyle = '#111827';
      ctx.fillRect(0, 0, outSize, outSize);

      const layout = computeCropLayout(outSize, { w: Math.max(1, img.naturalWidth), h: Math.max(1, img.naturalHeight) });

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, layout.dx, layout.dy, layout.drawW, layout.drawH);

      let dataUrl = canvas.toDataURL('image/webp', 0.88);
      if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 180_000) {
        dataUrl = canvas.toDataURL('image/jpeg', 0.84);
      }
      if (dataUrl.length > 180_000) {
        dataUrl = canvas.toDataURL('image/jpeg', 0.68);
      }
      setAvatarData(dataUrl);
      setResizeOpen(false);
      onNotify(`Applied ${outSize}×${outSize}px crop! Click "Save Profile" to publish.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not crop profile picture.');
    } finally {
      setResizingBusy(false);
    }
  }

  // Load Discord server status and user's Firestore link config when opening modal
  const refreshDiscordStatus = async () => {
    try {
      const resp = await fetch('/api/discord/status');
      if (resp.ok) {
        const data = (await resp.json()) as DiscordStatusResponse;
        setDiscordStatus(data);
        return data;
      }
    } catch {
      // ignore if dev server restarting
    }
    return null;
  };

  const refreshDiscordLinkConfig = async (uid: string) => {
    setDiscordLinkLoading(true);
    try {
      const cfg = await loadUserDiscordConfig(uid, true);
      setDiscordLinkConfig(cfg);
      return cfg;
    } catch {
      return null;
    } finally {
      setDiscordLinkLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    void refreshDiscordStatus();
    if (user?.uid) {
      void refreshDiscordLinkConfig(user.uid);
    } else {
      setDiscordLinkConfig(null);
    }
  }, [open, user?.uid]);

  useEffect(() => {
    const onSyncUpdated = (evt: Event) => {
      const cfg = (evt as CustomEvent<UserDiscordConfigRecord | null>).detail;
      setDiscordLinkConfig(cfg ?? null);
    };
    window.addEventListener(DISCORD_SYNC_UPDATED_EVENT, onSyncUpdated);
    return () => window.removeEventListener(DISCORD_SYNC_UPDATED_EVENT, onSyncUpdated);
  }, []);

  const readyRosterCount = useMemo(() => {
    const corpsIds = new Set<string>(savedCharacters.map((c) => c.id));
    const stIds = new Set<string>(savedSpaceTimeCharacters.map((c) => c.id));
    for (const l of loadLocalSpaceTimeChars()) stIds.add(l.id);
    return corpsIds.size + stIds.size;
  }, [savedCharacters, savedSpaceTimeCharacters, open]);

  // Auto-complete 1-click /corps link URL handoff once user is signed in with Google
  useEffect(() => {
    if (!open || !pendingDiscordLinkToken || !user) return;
    if (autoLinkedTokenRef.current === pendingDiscordLinkToken) return;
    autoLinkedTokenRef.current = pendingDiscordLinkToken;
    setTab('discord');
    void handleCompleteDiscordLink(pendingDiscordLinkToken);
  }, [open, pendingDiscordLinkToken, user]);

  const blockedSet = useMemo(() => new Set(blockedUsers.map((b) => b.blockedUid)), [blockedUsers]);

  const acceptedFriends = useMemo(() => {
    if (!user) return [];
    return friendRequests
      .filter((r) => r.status === 'accepted')
      .map((r) => {
        const isFromMe = r.fromUid === user.uid;
        return {
          reqId: r.id,
          uid: isFromMe ? r.toUid : r.fromUid,
          fallbackName: isFromMe ? r.toName : r.fromName,
          sinceMs: r.updatedAtMs,
        };
      })
      .filter((f) => !blockedSet.has(f.uid));
  }, [friendRequests, user, blockedSet]);

  const incomingFriendReqs = useMemo(
    () =>
      user
        ? friendRequests.filter(
            (r) => r.status === 'pending' && r.toUid === user.uid && !blockedSet.has(r.fromUid)
          )
        : [],
    [friendRequests, user, blockedSet]
  );

  const outgoingFriendReqs = useMemo(
    () =>
      user ? friendRequests.filter((r) => r.status === 'pending' && r.fromUid === user.uid) : [],
    [friendRequests, user]
  );

  const incomingPartyInvites = useMemo(
    () =>
      user
        ? partyInvites.filter(
            (inv) =>
              inv.status === 'pending' && inv.toUid === user.uid && !blockedSet.has(inv.fromUid)
          )
        : [],
    [partyInvites, user, blockedSet]
  );

  const invitableParties = useMemo(() => {
    const map = new Map<string, { code: string; name: string }>();
    for (const p of myParties) map.set(p.id, { code: p.id, name: p.name || p.id });
    for (const s of subscriptions) {
      if (s.kind === 'party' && s.code && !map.has(s.code)) {
        map.set(s.code, { code: s.code, name: s.title || s.code });
      }
    }
    return Array.from(map.values());
  }, [myParties, subscriptions]);

  // Fetch public profiles for accepted friends so avatars/GIFs & bios show up live
  useEffect(() => {
    if (!open || acceptedFriends.length === 0) return;
    let cancelled = false;
    (async () => {
      for (const f of acceptedFriends) {
        if (friendProfiles[f.uid] !== undefined) continue;
        try {
          const prof = await getUserProfile(f.uid);
          if (!cancelled) {
            setFriendProfiles((prev) => ({ ...prev, [f.uid]: prof }));
          }
        } catch {
          // ignore
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, acceptedFriends]);

  // Teammates in current party who aren't already friends
  const suggestedTeammates = useMemo(() => {
    if (!user) return [];
    const friendUids = new Set(acceptedFriends.map((f) => f.uid));
    const pendingUids = new Set(
      friendRequests
        .filter((r) => r.status === 'pending')
        .flatMap((r) => [r.fromUid, r.toUid])
    );
    const seen = new Map<string, string>();
    for (const m of activePartyMembers) {
      if (!m.ownerId || m.ownerId === user.uid) continue;
      if (friendUids.has(m.ownerId) || pendingUids.has(m.ownerId) || blockedSet.has(m.ownerId)) continue;
      if (!seen.has(m.ownerId)) seen.set(m.ownerId, m.ownerName || 'Teammate');
    }
    return Array.from(seen.entries()).map(([uid, name]) => ({ uid, name }));
  }, [activePartyMembers, user, acceptedFriends, friendRequests, blockedSet]);

  if (!open) return null;

  const myName = displayName.trim() || user?.displayName || user?.email?.split('@')[0] || 'Player';
  const pendingCount = incomingFriendReqs.length + incomingPartyInvites.length;

  async function handleSaveProfile() {
    if (!user) return;
    setSavingProfile(true);
    try {
      await saveUserProfile(user.uid, {
        displayName: myName,
        avatarData,
        about,
        discordId: discordLinkConfig?.discordId || myProfile?.discordId || '',
        discordUsername: discordLinkConfig?.discordUsername || myProfile?.discordUsername || '',
      });
      onNotify('Saved account profile & avatar!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function buildDiscordCharacterPayloads() {
    const localSt = loadLocalSpaceTimeChars();
    const stMap = new Map<string, SavedSpaceTimeRecord>();
    for (const c of savedSpaceTimeCharacters) stMap.set(c.id, c);
    for (const l of localSt) if (!stMap.has(l.id)) stMap.set(l.id, l);
    return buildSyncedDiscordCharactersPayload({
      userUid: user?.uid,
      corpsRecords: savedCharacters,
      spaceTimeRecords: Array.from(stMap.values()),
      includeUnsavedActive: false,
    });
  }

  async function getFirebaseAuthHeaders(): Promise<Record<string, string>> {
    if (!user) throw new Error('Sign in with Google first.');
    const idToken = await user.getIdToken();
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    };
  }

  async function invalidateDiscordServerCache(discordId: string, linkKey: string) {
    if (!user) return;
    try {
      const headers = await getFirebaseAuthHeaders();
      await fetch('/api/discord/cache/invalidate', {
        method: 'POST',
        headers,
        body: JSON.stringify({ discordId, linkKey }),
      });
    } catch {
      // non-fatal
    }
  }

  async function handleCompleteDiscordLink(rawCode?: string) {
    if (!user) {
      setDiscordMsg('Sign in with your Google account first to link Discord.');
      return;
    }
    const token = (rawCode ?? discordLinkCodeInput).trim();
    if (!token) {
      setDiscordMsg('Run /corps link in Discord first, then click the link or paste the code here.');
      return;
    }
    setDiscordBusy(true);
    setDiscordMsg('Verifying your Discord link code…');
    try {
      const headers = await getFirebaseAuthHeaders();
      const resp = await fetch('/api/discord/link/verify', {
        method: 'POST',
        headers,
        body: JSON.stringify({ token }),
      });
      const data = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        discordId?: string;
        discordUsername?: string;
        linkKey?: string;
        error?: string;
      } | null;
      if (!resp.ok || !data?.ok || !data.discordId || !data.linkKey) {
        setDiscordMsg(data?.error || `Link verification failed (HTTP ${resp.status}).`);
        onClearPendingDiscordLinkToken?.();
        return;
      }

      const discordUsername = data.discordUsername || 'DiscordUser';
      setDiscordMsg(`Linked @${discordUsername}! Syncing your characters to Firestore…`);

      const chars = await buildDiscordCharacterPayloads();
      const buildsPayload = buildSyncedDiscordBuildsPayload(savedBuilds);
      const { syncedCount } = await saveDiscordLinkAndSyncCharacters({
        uid: user.uid,
        linkKey: data.linkKey,
        discordId: data.discordId,
        discordUsername,
        characters: chars,
        builds: buildsPayload,
      });

      await invalidateDiscordServerCache(data.discordId, data.linkKey);

      await saveUserProfile(user.uid, {
        displayName: myName,
        avatarData,
        about,
        discordId: data.discordId,
        discordUsername,
      }).catch(() => {});

      setDiscordLinkConfig({
        linkKey: data.linkKey,
        discordId: data.discordId,
        discordUsername,
        syncedCount,
        updatedAtMs: Date.now(),
      });
      setDiscordLinkCodeInput('');
      onClearPendingDiscordLinkToken?.();
      const msg = `Linked Discord @${discordUsername} and synced ${syncedCount} character${syncedCount === 1 ? '' : 's'}! You can now run /corps, /combat, and /randomchar in Discord.`;
      setDiscordMsg(msg);
      onNotify(`Linked Discord @${discordUsername}!`);
    } catch (err) {
      setDiscordMsg(err instanceof Error ? err.message : 'Failed to link Discord account.');
      onClearPendingDiscordLinkToken?.();
    } finally {
      setDiscordBusy(false);
    }
  }

  async function handleUnlinkDiscord() {
    if (!user || !discordLinkConfig) return;
    setDiscordBusy(true);
    setDiscordMsg('');
    try {
      const prev = discordLinkConfig;
      await unlinkDiscordAccount(user.uid, prev.linkKey);
      await invalidateDiscordServerCache(prev.discordId, prev.linkKey);
      setDiscordLinkConfig(null);
      await saveUserProfile(user.uid, {
        displayName: myName,
        avatarData,
        about,
        discordId: '',
        discordUsername: '',
      }).catch(() => {});
      setDiscordMsg('Unlinked Discord account and cleared synced Discord roster.');
      onNotify('Unlinked Discord account.');
    } catch (err) {
      setDiscordMsg(err instanceof Error ? err.message : 'Could not unlink Discord account.');
    } finally {
      setDiscordBusy(false);
    }
  }

  async function handleSyncCharactersToDiscord(silent = false) {
    if (!user || !discordLinkConfig) {
      if (!silent) setDiscordMsg('Link your Discord account via /corps link first.');
      return;
    }
    setDiscordBusy(true);
    if (!silent) setDiscordMsg('');
    try {
      const chars = await buildDiscordCharacterPayloads();
      const buildsPayload = buildSyncedDiscordBuildsPayload(savedBuilds);
      const { syncedCount } = await saveDiscordLinkAndSyncCharacters({
        uid: user.uid,
        linkKey: discordLinkConfig.linkKey,
        discordId: discordLinkConfig.discordId,
        discordUsername: discordLinkConfig.discordUsername,
        characters: chars,
        builds: buildsPayload,
        force: !silent,
      });
      await invalidateDiscordServerCache(discordLinkConfig.discordId, discordLinkConfig.linkKey);
      setDiscordLinkConfig((prev) =>
        prev ? { ...prev, syncedCount, updatedAtMs: Date.now() } : prev
      );
      if (!silent) {
        setDiscordMsg(
          `Synced ${syncedCount} character${syncedCount === 1 ? '' : 's'} to Cloud Firestore for /corps, /combat, and /randomchar.`
        );
      }
    } catch (err) {
      if (!silent) setDiscordMsg(err instanceof Error ? err.message : 'Sync failed.');
    } finally {
      setDiscordBusy(false);
    }
  }

  async function handleRegisterSlashCommand() {
    if (!user) {
      setDiscordMsg('Sign in with Google first.');
      return;
    }
    setDiscordBusy(true);
    setDiscordMsg('');
    try {
      const headers = await getFirebaseAuthHeaders();
      const resp = await fetch('/api/discord/register-commands', {
        method: 'POST',
        headers,
        body: JSON.stringify({ guildId: discordGuildId.trim() || undefined }),
      });
      const data = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        scope?: string;
        count?: number;
        error?: string;
      } | null;
      if (!resp.ok) {
        setDiscordMsg(data?.error || 'Could not register Discord commands.');
        return;
      }
      await refreshDiscordStatus();
      setDiscordMsg(
        `Registered ${data?.count ?? 3} commands (/corps, /combat, /randomchar) — ${data?.scope || 'global (User + Server Install)'}!`,
      );
    } catch (err) {
      setDiscordMsg(err instanceof Error ? err.message : 'Command registration failed.');
    } finally {
      setDiscordBusy(false);
    }
  }

  async function handleSendRandomToDiscord() {
    if (!user || !discordLinkConfig) {
      setDiscordMsg('Link your Discord account via /corps link first.');
      return;
    }
    if (!discordChannelId.trim()) {
      setDiscordMsg('Enter a Discord Channel ID first.');
      return;
    }
    setDiscordBusy(true);
    setDiscordMsg('');
    try {
      const headers = await getFirebaseAuthHeaders();
      const resp = await fetch('/api/discord/send-random', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          channelId: discordChannelId.trim(),
          discordId: discordLinkConfig.discordId,
          linkKey: discordLinkConfig.linkKey,
        }),
      });
      const data = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        characterName?: string;
        error?: string;
      } | null;
      if (!resp.ok) {
        setDiscordMsg(data?.error || 'Failed to post random character to Discord.');
        return;
      }
      setDiscordMsg(`Posted "${data?.characterName || 'character'}" (+ portrait) to Discord channel ${discordChannelId.trim()}!`);
    } catch (err) {
      setDiscordMsg(err instanceof Error ? err.message : 'Could not send message.');
    } finally {
      setDiscordBusy(false);
    }
  }

  async function handleRunDiscordTestCommand(customCmd?: string) {
    if (!user || !discordLinkConfig) {
      setDiscordCmdOutput('Link your Discord account via /corps link first.');
      return;
    }
    const cmd = (customCmd ?? discordCmdInput).trim();
    if (!cmd) return;
    setDiscordCmdBusy(true);
    try {
      const headers = await getFirebaseAuthHeaders();
      const resp = await fetch('/api/discord/test-command', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          command: cmd,
          channelId: discordChannelId.trim() || undefined,
          discordId: discordLinkConfig.discordId,
          linkKey: discordLinkConfig.linkKey,
        }),
      });
      const data = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        matched?: boolean;
        error?: string;
        reply?: {
          content?: string | null;
          embeds?: Array<{
            title?: string;
            description?: string;
            fields?: Array<{ name?: string; value?: string }>;
          }>;
          hasPortraitAttachment?: boolean;
        } | null;
      } | null;
      if (!resp.ok) {
        setDiscordCmdOutput(data?.error || `Command failed (HTTP ${resp.status}).`);
        return;
      }
      if (!data?.matched || !data.reply) {
        setDiscordCmdOutput('(No bot reply — start with /corps, /combat, or /randomchar, or reply with a number when prompted.)');
        return;
      }
      const parts: string[] = [];
      if (data.reply.content) parts.push(data.reply.content);
      for (const emb of data.reply.embeds || []) {
        if (emb.title) parts.push(`[Embed] ${emb.title}`);
        if (emb.description) parts.push(emb.description);
        for (const f of emb.fields || []) {
          if (f.name || f.value) parts.push(`• ${f.name || ''}: ${f.value || ''}`);
        }
      }
      if (data.reply.hasPortraitAttachment) {
        parts.push('[Portrait image attached]');
      }
      setDiscordCmdOutput(parts.join('\n'));
    } catch (err) {
      setDiscordCmdOutput(err instanceof Error ? err.message : 'Command failed.');
    } finally {
      setDiscordCmdBusy(false);
    }
  }

  const viewingProfile = viewingProfileUid ? friendProfiles[viewingProfileUid] : null;
  const viewingFriendEntry = viewingProfileUid
    ? acceptedFriends.find((f) => f.uid === viewingProfileUid) || null
    : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Account Profile, Friends and Discord"
      {...backdropDismissProps(onClose)}
    >
      <div className="w-full max-w-3xl bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-[var(--border-line)] bg-[var(--bg-well)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {avatarData ? (
              <img
                src={avatarData}
                alt={myName}
                className="w-8 h-8 rounded-full object-cover border border-[var(--border-strong)] shrink-0 bg-[var(--bg-canvas)]"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] flex items-center justify-center font-bold text-xs shrink-0">
                {myName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="font-bold text-sm text-[var(--ink-main)] truncate">
                Account Profile, Friends &amp; Discord
              </div>
              <div className="text-[11px] text-[var(--ink-muted)] truncate">
                {user ? `${myName} · Signed In` : 'Sign in to sync profile, friends, invites & Discord'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {user && onSignOut && (
              <button
                type="button"
                onClick={() => void onSignOut()}
                title="Sign out of your Google account"
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--danger)] hover:text-[var(--danger)] cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close account profile modal"
              className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tab Strip */}
        <div className="flex flex-wrap border-b border-[var(--border-line)] bg-[var(--bg-canvas)] text-xs">
          {(
            [
              ['profile', 'My Profile', UserCheck, 0],
              ['friends', `Friends (${acceptedFriends.length})`, Users, 0],
              ['requests', 'Requests & Invites', Mail, pendingCount],
              ['discord', 'Discord Bot', Bot, 0],
              ['blocked', `Blocked (${blockedUsers.length})`, Ban, 0],
            ] as const
          ).map(([id, label, Icon, badge]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 border-r border-[var(--border-line)] cursor-pointer ${
                tab === id
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                  : 'text-[var(--ink-main)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
              {badge > 0 && (
                <span className="px-1.5 py-0.2 bg-[var(--danger)] text-white text-[10px] font-bold rounded-sm">
                  {badge}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto overscroll-contain flex-1 space-y-4 text-xs">
          {!user && tab !== 'discord' ? (
            <div className="border border-[var(--border-line)] bg-[var(--bg-well)] p-6 text-center space-y-3">
              <div className="font-semibold text-sm text-[var(--ink-main)]">
                Sign in with Google to use Profiles, Friends, Direct Party Invites &amp; Blocking
              </div>
              <button
                type="button"
                onClick={() => void onSignIn()}
                className="px-4 py-2 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
              >
                Sign In with Google
              </button>
            </div>
          ) : (
            <>
              {/* ── TAB 1: MY PROFILE ── */}
              {tab === 'profile' && user && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-[150px_minmax(0,1fr)] gap-4 items-start">
                    <div className="space-y-2 text-center">
                      <div className="w-32 h-32 mx-auto rounded-full overflow-hidden border-2 border-[var(--accent)] bg-[var(--bg-well)] flex items-center justify-center">
                        {avatarData ? (
                          <img
                            src={avatarData}
                            alt={myName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-2xl font-bold text-[var(--ink-muted)]">
                            {myName.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <label className="inline-flex items-center justify-center gap-1 w-full px-2 py-1.5 border border-[var(--border-strong)] bg-[var(--bg-well)] hover:border-[var(--accent)] cursor-pointer font-semibold">
                        <Upload className="w-3.5 h-3.5" /> Upload Pic / GIF
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (!f) return;
                            if (!f.type.startsWith('image/')) {
                              onNotify('Please choose a valid image file (PNG, JPG, WebP, or GIF).');
                              return;
                            }
                            try {
                              // Read FULL uncropped original image into the manual cropper immediately
                              const rawDataUrl = await new Promise<string>((resolve, reject) => {
                                const reader = new FileReader();
                                reader.onload = () => resolve(String(reader.result || ''));
                                reader.onerror = () => reject(new Error('Could not read image file.'));
                                reader.readAsDataURL(f);
                              });
                              const img = await new Promise<HTMLImageElement>((resolve, reject) => {
                                const el = new Image();
                                el.onload = () => resolve(el);
                                el.onerror = () => reject(new Error('Could not decode image file.'));
                                el.src = rawDataUrl;
                              });
                              setAvatarCropSource(rawDataUrl);
                              setAvatarSourceFile(f);
                              setCropImgDims({
                                w: Math.max(1, img.naturalWidth),
                                h: Math.max(1, img.naturalHeight),
                              });
                              setAvatarZoom(100);
                              setAvatarPanX(0);
                              setAvatarPanY(0);
                              setResizeOpen(true);
                              onNotify('Image loaded at full resolution — drag/zoom to crop manually, or click "Use Full Image".');
                            } catch (err) {
                              onNotify(err instanceof Error ? err.message : 'Could not load image.');
                            }
                          }}
                        />
                      </label>
                      {(avatarData || avatarCropSource) && (
                        <div className="flex flex-col items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setResizeOpen((v) => !v);
                              setAvatarZoom(100);
                              setAvatarPanX(0);
                              setAvatarPanY(0);
                            }}
                            className="w-full px-2 py-1 text-[11px] font-semibold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] cursor-pointer"
                          >
                            {resizeOpen ? 'Close Cropper' : 'Resize / Crop Pic'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAvatarData('');
                              setAvatarCropSource('');
                              setAvatarSourceFile(null);
                              setCropImgDims(null);
                              setResizeOpen(false);
                            }}
                            className="text-[11px] text-[var(--danger)] hover:underline cursor-pointer"
                          >
                            Remove Picture
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="space-y-3">
                      {resizeOpen && activeCropSrc && (
                        <div className="border-2 border-[var(--accent)] bg-[var(--bg-well)] p-3 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-xs text-[var(--ink-main)]">
                              Crop &amp; Frame Profile Picture
                              {cropImgDims && (
                                <span className="ml-1.5 font-mono-num font-normal text-[10px] text-[var(--ink-muted)]">
                                  ({cropImgDims.w}×{cropImgDims.h})
                                </span>
                              )}
                            </span>
                            <div className="flex items-center gap-2 text-[10.5px]">
                              <button
                                type="button"
                                onClick={() => {
                                  setAvatarZoom(previewLayout.fitZoomPct);
                                  setAvatarPanX(0);
                                  setAvatarPanY(0);
                                }}
                                className="text-[var(--accent)] hover:underline cursor-pointer font-semibold"
                                title="Zoom out so the entire uncropped image fits inside the square"
                              >
                                Fit Full Image
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setAvatarZoom(100);
                                  setAvatarPanX(0);
                                  setAvatarPanY(0);
                                }}
                                className="text-[var(--accent)] hover:underline cursor-pointer"
                                title="Fill 1:1 square frame"
                              >
                                Fill 1:1
                              </button>
                            </div>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-[168px_minmax(0,1fr)] gap-3 items-center">
                            <div
                              className="w-[160px] h-[160px] mx-auto border-2 border-[var(--accent)] bg-black/90 relative overflow-hidden select-none cursor-grab active:cursor-grabbing touch-none"
                              title="Drag to pan across the full uncropped image"
                              onPointerDown={(e) => {
                                e.preventDefault();
                                (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
                                setDragOrigin({
                                  x: e.clientX,
                                  y: e.clientY,
                                  panX: avatarPanX,
                                  panY: avatarPanY,
                                  maxPanX: previewLayout.maxPanX,
                                  maxPanY: previewLayout.maxPanY,
                                });
                              }}
                              onPointerMove={(e) => {
                                if (!dragOrigin) return;
                                const dxPct = ((e.clientX - dragOrigin.x) / Math.max(1, dragOrigin.maxPanX)) * 100;
                                const dyPct = ((e.clientY - dragOrigin.y) / Math.max(1, dragOrigin.maxPanY)) * 100;
                                setAvatarPanX(Math.max(-100, Math.min(100, Math.round(dragOrigin.panX + dxPct))));
                                setAvatarPanY(Math.max(-100, Math.min(100, Math.round(dragOrigin.panY + dyPct))));
                              }}
                              onPointerUp={() => setDragOrigin(null)}
                              onPointerCancel={() => setDragOrigin(null)}
                            >
                              <img
                                src={activeCropSrc}
                                alt="Crop preview"
                                draggable={false}
                                className="pointer-events-none select-none"
                                style={{
                                  position: 'absolute',
                                  maxWidth: 'none',
                                  maxHeight: 'none',
                                  width: `${previewLayout.drawW}px`,
                                  height: `${previewLayout.drawH}px`,
                                  left: `${previewLayout.dx}px`,
                                  top: `${previewLayout.dy}px`,
                                }}
                              />
                              <div className="pointer-events-none absolute inset-0 rounded-full border border-white/70 shadow-[0_0_0_9999px_rgba(0,0,0,0.4)]" />
                            </div>
                            <div className="space-y-2 text-[11px]">
                              <label className="block">
                                <div className="flex justify-between text-[10.5px] text-[var(--ink-muted)]">
                                  <span>Zoom / Scale</span>
                                  <span className="font-mono-num text-[var(--ink-main)]">{avatarZoom}%</span>
                                </div>
                                <input
                                  type="range"
                                  min={Math.min(25, previewLayout.fitZoomPct)}
                                  max={300}
                                  value={avatarZoom}
                                  onChange={(e) => setAvatarZoom(Number(e.target.value))}
                                  className="w-full accent-[var(--accent)]"
                                />
                              </label>
                              <div className="grid grid-cols-2 gap-2">
                                <label className="block">
                                  <div className="flex justify-between text-[10px] text-[var(--ink-muted)]">
                                    <span>Pan X</span>
                                    <span className="font-mono-num">{avatarPanX}%</span>
                                  </div>
                                  <input
                                    type="range"
                                    min={-100}
                                    max={100}
                                    value={avatarPanX}
                                    onChange={(e) => setAvatarPanX(Number(e.target.value))}
                                    className="w-full accent-[var(--accent)]"
                                  />
                                </label>
                                <label className="block">
                                  <div className="flex justify-between text-[10px] text-[var(--ink-muted)]">
                                    <span>Pan Y</span>
                                    <span className="font-mono-num">{avatarPanY}%</span>
                                  </div>
                                  <input
                                    type="range"
                                    min={-100}
                                    max={100}
                                    value={avatarPanY}
                                    onChange={(e) => setAvatarPanY(Number(e.target.value))}
                                    className="w-full accent-[var(--accent)]"
                                  />
                                </label>
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                <div className="flex items-center gap-1">
                                  <span className="text-[10px] text-[var(--ink-muted)]">Crop Size:</span>
                                  {([128, 256, 384] as const).map((px) => (
                                    <button
                                      key={px}
                                      type="button"
                                      onClick={() => setAvatarOutputPx(px)}
                                      className={`px-1.5 py-0.5 text-[10px] font-mono-num border cursor-pointer ${
                                        avatarOutputPx === px
                                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-bold'
                                          : 'border-[var(--border-line)] bg-[var(--bg-surface)]'
                                      }`}
                                    >
                                      {px}px
                                    </button>
                                  ))}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={resizingBusy}
                                    onClick={() => void handleUseFullUncroppedImage()}
                                    className="px-2 py-1 text-[11px] font-semibold border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer disabled:opacity-50"
                                    title="Save the entire uncropped image (preserves animated GIFs)"
                                  >
                                    {activeCropSrc.startsWith('data:image/gif') ? 'Use Full GIF' : 'Use Full Image'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={resizingBusy}
                                    onClick={() => void handleApplyAvatarResize()}
                                    className="px-2.5 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer disabled:opacity-50"
                                  >
                                    {resizingBusy ? 'Cropping…' : 'Apply Crop'}
                                  </button>
                                </div>
                              </div>
                              {activeCropSrc.startsWith('data:image/gif') && (
                                <p className="text-[10px] text-[var(--ink-muted)]">
                                  Animated GIF: Click <strong>Use Full GIF</strong> to preserve animation, or <strong>Apply Crop</strong> to save a static cropped frame.
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                      <label className="block">
                        <span className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                          Display Name
                        </span>
                        <input
                          type="text"
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          maxLength={60}
                          className="w-full px-2.5 py-1.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
                        />
                      </label>

                      <label className="block">
                        <span className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                          Avatar / Animated GIF URL (optional)
                        </span>
                        <div className="flex gap-1.5">
                          <input
                            type="url"
                            value={avatarUrlInput}
                            onChange={(e) => setAvatarUrlInput(e.target.value)}
                            disabled={avatarUrlBusy}
                            placeholder="https://… (.png, .jpg, .webp, .gif — saved as copy)"
                            className="flex-1 min-w-0 px-2 py-1.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] disabled:opacity-60"
                          />
                          <button
                            type="button"
                            disabled={avatarUrlBusy}
                            onClick={async () => {
                              const u = avatarUrlInput.trim();
                              if (!/^https?:\/\//i.test(u)) {
                                onNotify('Enter a valid http:// or https:// image URL.');
                                return;
                              }
                              setAvatarUrlBusy(true);
                              try {
                                const imported = await importImageUrlAsStoredMedia(u, {
                                  maxImageBytes: 210_000,
                                  maxGifBytes: 210_000,
                                  maxDim: 512,
                                  allowVideo: false,
                                });
                                setAvatarData(imported.dataUrl);
                                setAvatarCropSource('');
                                setAvatarSourceFile(null);
                                setCropImgDims(null);
                                setAvatarUrlInput('');
                                onNotify(imported.notice || 'Saved a permanent copy of your avatar.');
                              } catch (err) {
                                onNotify(
                                  err instanceof Error
                                    ? err.message
                                    : 'Could not copy avatar from that link.',
                                );
                              } finally {
                                setAvatarUrlBusy(false);
                              }
                            }}
                            className="px-2.5 py-1.5 border border-[var(--border-line)] bg-[var(--bg-well)] hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-50"
                          >
                            {avatarUrlBusy ? 'Saving…' : 'Apply'}
                          </button>
                        </div>
                      </label>

                      <label className="block">
                        <span className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                          About / Bio (Visible to Friends &amp; Party)
                        </span>
                        <textarea
                          value={about}
                          onChange={(e) => setAbout(e.target.value)}
                          maxLength={500}
                          rows={3}
                          placeholder="Tell friends about your tabletop playstyle, timezone, or favorite CORPS campaigns…"
                          className="w-full px-2.5 py-1.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] resize-y"
                        />
                      </label>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-1.5 text-[11px] text-[var(--ink-muted)]">
                          <span>Your User ID:</span>
                          <code className="px-1.5 py-0.5 bg-[var(--bg-well)] border border-[var(--border-line)] font-mono-num text-[var(--ink-main)]">
                            {user.uid.slice(0, 12)}…
                          </code>
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard.writeText(user.uid);
                              onNotify('Copied your User ID to clipboard!');
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] cursor-pointer"
                          >
                            <Copy className="w-3 h-3" /> Copy ID
                          </button>
                        </div>
                        <button
                          type="button"
                          disabled={savingProfile}
                          onClick={() => void handleSaveProfile()}
                          className="px-4 py-1.5 font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer disabled:opacity-50"
                        >
                          {savingProfile ? 'Saving…' : 'Save Profile'}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Google Account Session (Switch / Sign Out) */}
                  {(onSignOut || onSwitchAccount) && (
                    <div className="border border-[var(--border-line)] bg-[var(--bg-well)] p-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--ink-main)]">Google Account</div>
                        <div className="text-[11px] text-[var(--ink-muted)] truncate">
                          {user.email || 'Signed in with Google'}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {onSwitchAccount && (
                          <button
                            type="button"
                            onClick={() => void onSwitchAccount()}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Switch Account</span>
                          </button>
                        )}
                        {onSignOut && (
                          <button
                            type="button"
                            onClick={() => void onSignOut()}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium border border-[var(--danger)]/50 bg-[var(--bg-surface)] text-[var(--danger)] hover:bg-[var(--danger)] hover:text-white cursor-pointer"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                            <span>Sign Out</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ── TAB 2: FRIENDS ── */}
              {tab === 'friends' && user && (
                <div className="space-y-4">
                  {/* Add Friend Form */}
                  <div className="border border-[var(--border-line)] bg-[var(--bg-well)] p-3 space-y-2">
                    <div className="font-semibold text-[var(--ink-main)] flex items-center gap-1.5">
                      <UserPlus className="w-3.5 h-3.5 text-[var(--accent)]" /> Add Friend by User ID
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <input
                        type="text"
                        value={addFriendUid}
                        onChange={(e) => setAddFriendUid(e.target.value)}
                        placeholder="Paste friend's User ID…"
                        className="flex-1 min-w-[180px] px-2 py-1.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] font-mono-num"
                      />
                      <input
                        type="text"
                        value={addFriendName}
                        onChange={(e) => setAddFriendName(e.target.value)}
                        placeholder="Nickname (optional)"
                        className="w-36 px-2 py-1.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const targetUid = addFriendUid.trim();
                          if (!targetUid || targetUid === user.uid) {
                            onNotify('Enter a valid User ID (not your own).');
                            return;
                          }
                          try {
                            const prof = await getUserProfile(targetUid);
                            await sendFriendRequest(
                              user.uid,
                              myName,
                              targetUid,
                              prof?.displayName || addFriendName.trim() || 'Player'
                            );
                            setAddFriendUid('');
                            setAddFriendName('');
                            onNotify('Friend request sent!');
                          } catch (err) {
                            onNotify(err instanceof Error ? err.message : 'Failed to send request.');
                          }
                        }}
                        className="px-3 py-1.5 font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
                      >
                        Send Request
                      </button>
                    </div>

                    {suggestedTeammates.length > 0 && (
                      <div className="pt-1.5 border-t border-[var(--border-line)] flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-[var(--ink-muted)]">Party Teammates:</span>
                        {suggestedTeammates.map((tm) => (
                          <button
                            key={tm.uid}
                            type="button"
                            onClick={async () => {
                              try {
                                await sendFriendRequest(user.uid, myName, tm.uid, tm.name);
                                onNotify(`Sent friend request to ${tm.name}!`);
                              } catch (err) {
                                onNotify(err instanceof Error ? err.message : 'Could not send request.');
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] cursor-pointer"
                          >
                            <UserPlus className="w-3 h-3 text-[var(--accent)]" /> {tm.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Selected Friend Profile Dossier Preview */}
                  {viewingFriendEntry && (
                    <div className="border-2 border-[var(--accent)] bg-[var(--bg-canvas)] p-3 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3">
                          {viewingProfile?.avatarData ? (
                            <img
                              src={viewingProfile.avatarData}
                              alt={viewingProfile.displayName}
                              className="w-16 h-16 rounded-full object-cover border border-[var(--border-strong)]"
                            />
                          ) : (
                            <div className="w-16 h-16 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] flex items-center justify-center font-bold text-lg">
                              {(viewingProfile?.displayName || viewingFriendEntry.fallbackName).slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <div className="font-bold text-sm text-[var(--ink-main)]">
                              {viewingProfile?.displayName || viewingFriendEntry.fallbackName}
                            </div>
                            {viewingProfile?.discordUsername && (
                              <div className="text-[11px] text-indigo-400 font-mono-num">
                                Discord: @{viewingProfile.discordUsername}
                              </div>
                            )}
                            <div className="text-[10px] font-mono-num text-[var(--ink-muted)]">
                              ID: {viewingFriendEntry.uid}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setViewingProfileUid(null)}
                          className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="text-xs text-[var(--ink-main)] whitespace-pre-wrap bg-[var(--bg-well)] p-2 border border-[var(--border-line)]">
                        {viewingProfile?.about?.trim() || 'No bio written yet.'}
                      </p>
                    </div>
                  )}

                  {/* Friends List */}
                  {acceptedFriends.length === 0 ? (
                    <div className="text-center py-6 text-[var(--ink-muted)] border border-dashed border-[var(--border-line)]">
                      No friends added yet. Paste a User ID above or add a Party teammate!
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {acceptedFriends.map((f) => {
                        const prof = friendProfiles[f.uid];
                        const name = prof?.displayName || f.fallbackName;
                        const invitingThis = invitePartyTargetUid === f.uid;
                        return (
                          <div
                            key={f.reqId}
                            className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2.5 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                {prof?.avatarData ? (
                                  <img
                                    src={prof.avatarData}
                                    alt={name}
                                    className="w-10 h-10 rounded-full object-cover border border-[var(--border-line)] shrink-0"
                                  />
                                ) : (
                                  <div className="w-10 h-10 rounded-full bg-[var(--bg-well)] border border-[var(--border-line)] flex items-center justify-center font-bold text-xs shrink-0">
                                    {name.slice(0, 2).toUpperCase()}
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <div className="font-semibold text-[var(--ink-main)] truncate">{name}</div>
                                  <div className="text-[11px] text-[var(--ink-muted)] truncate">
                                    {prof?.about ? prof.about.slice(0, 56) : prof?.discordUsername ? `Discord @${prof.discordUsername}` : 'Friend'}
                                  </div>
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setViewingProfileUid(f.uid)}
                                  className="px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] cursor-pointer"
                                >
                                  Profile
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    onOpenDmWithUser(f.uid, name);
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-1 border border-[var(--accent)] text-[var(--accent)] bg-[var(--bg-surface)] hover:bg-[var(--accent-soft)] cursor-pointer"
                                >
                                  <MessageSquare className="w-3 h-3" /> DM
                                </button>
                                {invitableParties.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setInvitePartyTargetUid(invitingThis ? null : f.uid);
                                      setSelectedPartyCodeForInvite(invitableParties[0]?.code || '');
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-1 border border-[var(--accent-sec)] text-[var(--accent-sec)] bg-[var(--bg-surface)] hover:bg-[var(--accent-sec-soft)] cursor-pointer"
                                  >
                                    <Users className="w-3 h-3" /> Invite to Party
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await deleteFriendLink(f.reqId);
                                    onNotify(`Removed ${name} from friends.`);
                                  }}
                                  className="px-2 py-1 border border-[var(--border-line)] text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                                >
                                  Unfriend
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await blockUser(user.uid, f.uid, name);
                                    await deleteFriendLink(f.reqId).catch(() => {});
                                    onNotify(`Blocked ${name}.`);
                                  }}
                                  className="px-2 py-1 border border-[var(--danger)] text-[var(--danger)] hover:bg-[var(--danger)]/10 cursor-pointer"
                                  title="Block user"
                                >
                                  <Ban className="w-3 h-3" />
                                </button>
                              </div>
                            </div>

                            {invitingThis && (
                              <div className="pt-2 border-t border-[var(--border-line)] flex flex-wrap items-center gap-1.5">
                                <select
                                  value={selectedPartyCodeForInvite}
                                  onChange={(e) => setSelectedPartyCodeForInvite(e.target.value)}
                                  className="flex-1 min-w-[180px] px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                                >
                                  {invitableParties.map((p) => (
                                    <option key={p.code} value={p.code}>
                                      {p.name} ({p.code})
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const chosen = invitableParties.find(
                                      (p) => p.code === selectedPartyCodeForInvite
                                    );
                                    if (!chosen) return;
                                    try {
                                      await sendPartyInvite({
                                        partyCode: chosen.code,
                                        partyName: chosen.name,
                                        fromUid: user.uid,
                                        fromName: myName,
                                        toUid: f.uid,
                                        toName: name,
                                      });
                                      setInvitePartyTargetUid(null);
                                      onNotify(`Sent party invite to ${name} for "${chosen.name}"!`);
                                    } catch (err) {
                                      onNotify(err instanceof Error ? err.message : 'Invite failed.');
                                    }
                                  }}
                                  className="px-2.5 py-1 font-semibold bg-[var(--accent-sec)] text-white cursor-pointer"
                                >
                                  Send Invite
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* ── TAB 3: REQUESTS & DIRECT PARTY INVITES ── */}
              {tab === 'requests' && user && (
                <div className="space-y-4">
                  {/* Direct Party Invites */}
                  <div className="space-y-2">
                    <div className="font-semibold uppercase tracking-wider text-[11px] text-[var(--accent-sec)]">
                      Incoming Party Invites ({incomingPartyInvites.length})
                    </div>
                    {incomingPartyInvites.length === 0 ? (
                      <div className="p-3 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]">
                        No pending direct party invites.
                      </div>
                    ) : (
                      incomingPartyInvites.map((inv) => (
                        <div
                          key={inv.id}
                          className="p-3 border border-[var(--accent-sec)] bg-[var(--accent-sec-soft)] flex flex-wrap items-center justify-between gap-2"
                        >
                          <div>
                            <div className="font-bold text-[var(--ink-main)]">
                              Party: {inv.partyName} ({inv.partyCode})
                            </div>
                            <div className="text-[11px] text-[var(--ink-muted)]">
                              Invited by {inv.fromName}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={async () => {
                                await respondPartyInvite(inv.id, 'accepted', myName);
                                await onAcceptPartyInvite(inv.partyCode, inv.partyName);
                                onNotify(`Joined party "${inv.partyName}"!`);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 font-semibold bg-[var(--ok)] text-white cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" /> Accept &amp; Join
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await respondPartyInvite(inv.id, 'declined', myName);
                                await deletePartyInvite(inv.id).catch(() => {});
                              }}
                              className="px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] cursor-pointer"
                            >
                              Decline
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Incoming Friend Requests */}
                  <div className="space-y-2">
                    <div className="font-semibold uppercase tracking-wider text-[11px] text-[var(--accent)]">
                      Incoming Friend Requests ({incomingFriendReqs.length})
                    </div>
                    {incomingFriendReqs.length === 0 ? (
                      <div className="p-3 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]">
                        No pending friend requests.
                      </div>
                    ) : (
                      incomingFriendReqs.map((req) => (
                        <div
                          key={req.id}
                          className="p-3 border border-[var(--accent)] bg-[var(--accent-soft)] flex flex-wrap items-center justify-between gap-2"
                        >
                          <div>
                            <div className="font-bold text-[var(--ink-main)]">{req.fromName}</div>
                            <div className="text-[11px] text-[var(--ink-muted)]">
                              Wants to add you as a friend
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={async () => {
                                await respondFriendRequest(req.id, 'accepted', myName);
                                onNotify(`You and ${req.fromName} are now friends!`);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 font-semibold bg-[var(--ok)] text-white cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" /> Accept
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteFriendLink(req.id);
                              }}
                              className="px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] cursor-pointer"
                            >
                              Decline
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Outgoing Requests */}
                  {outgoingFriendReqs.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="font-semibold uppercase tracking-wider text-[11px] text-[var(--ink-muted)]">
                        Sent Friend Requests ({outgoingFriendReqs.length})
                      </div>
                      {outgoingFriendReqs.map((req) => (
                        <div
                          key={req.id}
                          className="p-2 border border-[var(--border-line)] bg-[var(--bg-canvas)] flex items-center justify-between gap-2"
                        >
                          <span>
                            Waiting on <strong>{req.toName}</strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => void deleteFriendLink(req.id)}
                            className="text-[11px] text-[var(--danger)] hover:underline cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ── TAB 4: DISCORD BOT (GOOGLE SIGN-IN + /corps link, ZERO OAUTH) ── */}
              {tab === 'discord' && (
                <div className="space-y-4">
                  <div className="border border-indigo-500/40 bg-indigo-500/10 p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Bot className="w-5 h-5 text-indigo-400 shrink-0" />
                        <div>
                          <div className="font-bold text-sm text-[var(--ink-main)]">
                            Discord Bot Link (via Google Account)
                          </div>
                          <div className="text-[11px] text-[var(--ink-muted)]">
                            No Discord OAuth required. Run <code>/corps link</code> in Discord to link your Discord ID directly to your Google account in Cloud Firestore.
                          </div>
                        </div>
                      </div>
                      {user && discordLinkConfig && (
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-indigo-300">
                            @{discordLinkConfig.discordUsername}
                          </span>
                          <button
                            type="button"
                            disabled={discordBusy}
                            onClick={() => void handleUnlinkDiscord()}
                            className="px-2 py-1 text-[11px] border border-[var(--danger)] text-[var(--danger)] hover:bg-[var(--danger)]/10 cursor-pointer disabled:opacity-50"
                          >
                            Unlink
                          </button>
                        </div>
                      )}
                    </div>

                    {!user ? (
                      <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="text-[11px] text-[var(--ink-main)]">
                          {pendingDiscordLinkToken ? (
                            <span>
                              <strong>Link code ready!</strong> Sign in with your Google account to finish linking Discord automatically.
                            </span>
                          ) : (
                            <span>Sign in with Google to link your Discord account and sync characters to the bot.</span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => void onSignIn()}
                          className="px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
                        >
                          Sign In with Google
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {!discordLinkConfig && !discordLinkLoading && (
                          <div className="text-[11px] text-[var(--ink-main)] bg-[var(--bg-canvas)] border border-[var(--border-line)] p-2.5 space-y-1">
                            <div className="font-semibold">How to link (takes 10 seconds):</div>
                            <div>1. Click <strong>Add App (User / Server)</strong> below to install the app on your Discord account.</div>
                            <div>2. Run <code>/corps link</code> in any Discord channel or DM — Discord sends you a private 1-click link &amp; code.</div>
                            <div>3. Click that link (or paste the code below) while signed into Google here.</div>
                          </div>
                        )}
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void handleCompleteDiscordLink();
                          }}
                          className="flex flex-wrap gap-1.5"
                        >
                          <input
                            type="text"
                            value={discordLinkCodeInput}
                            onChange={(e) => setDiscordLinkCodeInput(e.target.value)}
                            placeholder={
                              discordLinkConfig
                                ? 'Paste a new /corps link code to relink or switch Discord accounts…'
                                : 'Paste your /corps link code (or full link URL) here…'
                            }
                            className="flex-1 min-w-[200px] px-2.5 py-1.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] font-mono-num"
                          />
                          <button
                            type="submit"
                            disabled={discordBusy || !discordLinkCodeInput.trim()}
                            className="px-3 py-1.5 font-semibold bg-indigo-600 text-white hover:bg-indigo-500 cursor-pointer disabled:opacity-45"
                          >
                            {discordBusy ? 'Linking…' : discordLinkConfig ? 'Relink Discord' : 'Link Discord'}
                          </button>
                        </form>
                      </div>
                    )}

                    {discordMsg && (
                      <div className="px-2.5 py-1.5 border border-indigo-400/50 bg-[var(--bg-canvas)] text-[var(--ink-main)] text-[11px]">
                        {discordMsg}
                      </div>
                    )}
                  </div>

                  {/* Character Sync + Slash Command Controls */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 space-y-2">
                      <div className="font-semibold text-[var(--ink-main)] flex items-center gap-1.5">
                        <RefreshCw className="w-3.5 h-3.5 text-[var(--accent)]" />
                        Sync Roster to Cloud Firestore
                      </div>
                      <p className="text-[11px] text-[var(--ink-muted)]">
                        Synced characters: <strong>{discordLinkConfig?.syncedCount ?? 0}</strong> · Saved CORPS + SpaceTime:{' '}
                        <strong>{readyRosterCount}</strong>
                        . Syncs automatically in real time whenever you save, edit, or delete characters.
                      </p>
                      <button
                        type="button"
                        disabled={!user || !discordLinkConfig || discordBusy}
                        onClick={() => void handleSyncCharactersToDiscord(false)}
                        className="w-full px-3 py-1.5 font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer disabled:opacity-45"
                      >
                        Sync My Characters Now
                      </button>
                    </div>

                    <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 space-y-2">
                      <div className="font-semibold text-[var(--ink-main)] flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                        Slash Commands (/corps, /combat, /randomchar)
                      </div>
                      <p className="text-[11px] text-[var(--ink-muted)]">
                        Auto-registered on startup for User Install &amp; Server Install. Leave blank to refresh globally, or enter a Server ID to push immediately to one server.
                      </p>
                      <input
                        type="text"
                        value={discordGuildId}
                        onChange={(e) => setDiscordGuildId(e.target.value)}
                        placeholder="Optional Server (Guild) ID for instant push…"
                        className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] font-mono-num"
                      />
                      <button
                        type="button"
                        disabled={!user || discordBusy}
                        onClick={() => void handleRegisterSlashCommand()}
                        className="w-full px-3 py-1.5 font-semibold border border-indigo-500 text-indigo-400 hover:bg-indigo-500/10 cursor-pointer disabled:opacity-45"
                      >
                        Re-Register Slash Commands
                      </button>
                    </div>
                  </div>

                  {/* Install App Anywhere & Published Interactions Endpoint URL */}
                  {(discordStatus?.installUrl || discordStatus?.interactionsEndpointUrl) && (
                    <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-[var(--ink-main)]">
                            Install &amp; Share Discord App
                          </div>
                          <div className="text-[11px] text-[var(--ink-muted)]">
                            Anyone who adds the app to their Discord account can type <code>/corps</code>, <code>/combat</code>, or <code>/randomchar</code> in any server or DM to see and use every command directly from Discord&apos;s slash menu.
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {discordStatus?.installUrl && (
                            <a
                              href={discordStatus.installUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold bg-indigo-600 text-white hover:bg-indigo-500 text-[11px]"
                            >
                              <ExternalLink className="w-3 h-3" /> Add App (User / Server)
                            </a>
                          )}
                          {discordStatus?.botInviteUrl && (
                            <a
                              href={discordStatus.botInviteUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] text-[var(--ink-main)] text-[11px]"
                            >
                              <Bot className="w-3 h-3" /> Invite Bot to Server
                            </a>
                          )}
                        </div>
                      </div>
                      {discordStatus?.interactionsEndpointUrl && (
                        <div className="pt-2 border-t border-[var(--border-line)] space-y-1.5 text-[11px] text-[var(--ink-muted)]">
                          <div>
                            <strong className="text-[var(--ink-main)]">24/7 Slash Command Endpoint (Published App):</strong> Paste this into Discord Developer Portal → <em>General Information → Interactions Endpoint URL</em> (with <em>User Install</em> enabled under <em>Installation</em>):
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <code className="flex-1 min-w-[200px] px-2 py-1 bg-[var(--bg-well)] border border-[var(--border-line)] text-[var(--ink-main)] font-mono-num text-[11px] break-all">
                              {discordStatus.interactionsEndpointUrl}
                            </code>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(discordStatus.interactionsEndpointUrl || '');
                                  setCopiedEndpointUrl(true);
                                  window.setTimeout(() => setCopiedEndpointUrl(false), 1800);
                                } catch {
                                  onNotify('Could not copy URL to clipboard.');
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] text-[var(--ink-main)] cursor-pointer font-semibold"
                            >
                              {copiedEndpointUrl ? <Check className="w-3 h-3 text-[var(--ok)]" /> : <Copy className="w-3 h-3" />}
                              {copiedEndpointUrl ? 'Copied' : 'Copy URL'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Direct Bot Post & Local Output Preview */}
                  <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 space-y-2">
                    <div className="font-semibold text-[var(--ink-main)]">
                      Test &amp; Post Random Character
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <input
                        type="text"
                        value={discordChannelId}
                        onChange={(e) => setDiscordChannelId(e.target.value)}
                        placeholder="Discord Channel ID (for direct Bot post)…"
                        className="flex-1 min-w-[200px] px-2 py-1.5 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] font-mono-num"
                      />
                      <button
                        type="button"
                        disabled={!user || !discordLinkConfig || discordBusy}
                        onClick={() => void handleSendRandomToDiscord()}
                        className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold bg-indigo-600 text-white hover:bg-indigo-500 cursor-pointer disabled:opacity-45"
                      >
                        <Send className="w-3.5 h-3.5" /> Post Random Char
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const list = await buildDiscordCharacterPayloads();
                          if (!list.length) {
                            setDiscordPreviewText('Save a CORPS or SpaceTime character first to preview /randomchar output.');
                            return;
                          }
                          const pick = list[Math.floor(Math.random() * list.length)];
                          setDiscordPreviewText(
                            `[${pick.system}] ${pick.embed.title}\n${pick.embed.description || ''}\n\n${pick.discordText}`
                          );
                        }}
                        className="px-2.5 py-1.5 border border-[var(--border-line)] bg-[var(--bg-well)] hover:bg-[var(--bg-hover)] cursor-pointer"
                      >
                        Preview Output
                      </button>
                    </div>
                    {discordPreviewText && (
                      <pre className="p-2.5 bg-neutral-950 text-neutral-100 border border-[var(--border-line)] text-[11px] font-mono overflow-x-auto max-h-44 whitespace-pre-wrap">
                        {discordPreviewText}
                      </pre>
                    )}
                  </div>

                  {/* Slash Commands Reference + Live Tester */}
                  <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-semibold text-[var(--ink-main)]">
                        Slash Commands (/corps, /combat &amp; /randomchar)
                      </div>
                      {(discordStatus?.gateway?.lastError || discordStatus?.gateway?.lastReplyError) && (
                        <span className="text-[11px] text-[var(--warn)]">
                          {discordStatus.gateway.lastError || discordStatus.gateway.lastReplyError}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)] space-y-1 font-mono-num">
                      <div>
                        <strong className="text-[var(--ink-main)]">/corps help</strong> &amp; <strong className="text-[var(--ink-main)]">/corps link</strong> — Show command guide or get a private 1-click link to tie Discord to your workbench account
                      </div>
                      <div>
                        <strong className="text-[var(--ink-main)]">/corps search</strong> · <strong className="text-[var(--ink-main)]">/corps select</strong> · <strong className="text-[var(--ink-main)]">/corps sheet</strong> · <strong className="text-[var(--ink-main)]">/corps stats</strong> — Find, select default character, post sheet + portrait, or inspect live combat stats
                      </div>
                      <div>
                        <strong className="text-[var(--ink-main)]">/corps roll</strong> — Roll raw <code>1d10 ≤ x</code>, or test an Attribute/Skill against CORPS Difficulty <code>x</code>
                      </div>
                      <div>
                        <strong className="text-[var(--ink-main)]">/corps damage</strong> · <strong className="text-[var(--ink-main)]">/corps heal</strong> · <strong className="text-[var(--ink-main)]">/corps exertion</strong> · <strong className="text-[var(--ink-main)]">/corps broken</strong> — Apply damage (with location &amp; AP/HP dropdowns), rest/heal, track exertion, and toggle broken bones
                      </div>
                      <div>
                        <strong className="text-[var(--ink-main)]">/corps inventory</strong> · <strong className="text-[var(--ink-main)]">/corps forge</strong> — List, search, equip, carry, or stow inventory items and Forge/Core catalog gear
                      </div>
                      <div>
                        <strong className="text-[var(--ink-main)]">/corps init</strong> · <strong className="text-[var(--ink-main)]">/corps combat</strong> — Lock opening skill &amp; initiative, run segments/seconds, Ki, Dodge/Retreat, Block/Parry, Hold, Aim, Stance, Conditions &amp; GM Private Mode
                      </div>
                      <div>
                        <strong className="text-[var(--ink-main)]">/corps cmd</strong> · <strong className="text-[var(--ink-main)]">/randomchar</strong> — Run shorthand syntax or post a random synced character
                      </div>
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleRunDiscordTestCommand();
                      }}
                      className="flex flex-wrap gap-1.5 pt-1"
                    >
                      <input
                        type="text"
                        value={discordCmdInput}
                        onChange={(e) => setDiscordCmdInput(e.target.value)}
                        placeholder='Try /corps help  or  /corps "Mandy" select  or  /corps roll 5 "Punch"'
                        className="flex-1 min-w-[200px] px-2 py-1.5 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] font-mono-num"
                      />
                      <button
                        type="submit"
                        disabled={!user || !discordLinkConfig || discordCmdBusy}
                        className="px-3 py-1.5 font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer disabled:opacity-45"
                      >
                        {discordCmdBusy ? 'Running…' : 'Test Command'}
                      </button>
                    </form>
                    {discordCmdOutput && (
                      <pre className="p-2.5 bg-neutral-950 text-neutral-100 border border-[var(--border-line)] text-[11px] font-mono overflow-x-auto max-h-52 whitespace-pre-wrap">
                        {discordCmdOutput}
                      </pre>
                    )}
                  </div>
                </div>
              )}

              {/* ── TAB 5: BLOCKED USERS ── */}
              {tab === 'blocked' && user && (
                <div className="space-y-3">
                  <div className="border border-[var(--border-line)] bg-[var(--bg-well)] p-3 space-y-2">
                    <div className="font-semibold text-[var(--ink-main)] flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5 text-[var(--danger)]" /> Block a User by ID
                    </div>
                    <p className="text-[11px] text-[var(--ink-muted)]">
                      Blocked users cannot send you friend requests, direct party invites, or appear in your DM threads.
                    </p>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={blockUidInput}
                        onChange={(e) => setBlockUidInput(e.target.value)}
                        placeholder="User ID to block…"
                        className="flex-1 px-2 py-1.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] font-mono-num"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const target = blockUidInput.trim();
                          if (!target || target === user.uid) return;
                          await blockUser(user.uid, target, target.slice(0, 10));
                          setBlockUidInput('');
                          onNotify('User blocked.');
                        }}
                        className="px-3 py-1.5 font-semibold bg-[var(--danger)] text-white cursor-pointer"
                      >
                        Block
                      </button>
                    </div>
                  </div>

                  {blockedUsers.length === 0 ? (
                    <div className="p-4 text-center text-[var(--ink-muted)] border border-dashed border-[var(--border-line)]">
                      No blocked users.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {blockedUsers.map((b) => (
                        <div
                          key={b.blockedUid}
                          className="p-2.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="font-semibold text-[var(--ink-main)]">{b.blockedName}</div>
                            <div className="text-[10px] font-mono-num text-[var(--ink-muted)]">
                              ID: {b.blockedUid}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              await unblockUser(user.uid, b.blockedUid);
                              onNotify(`Unblocked ${b.blockedName}.`);
                            }}
                            className="px-2.5 py-1 border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] cursor-pointer"
                          >
                            Unblock
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
