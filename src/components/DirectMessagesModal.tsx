import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  Check,
  Dices,
  HeartPulse,
  Lock,
  MessageSquare,
  Package,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  User as UserIcon,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ChatMentionSuggestion, MarkdownChatComposer, MarkdownMessage } from './MarkdownChat';
import type { User } from 'firebase/auth';
import { backdropDismissProps } from '../utils/modalBackdrop';
import {
  LocalE2EIdentity,
  decryptDirectMessage,
  encryptDirectMessage,
  getOrCreateLocalIdentity,
  isWebCryptoAvailable,
} from '../lib/e2eCrypto';
import {
  DmMessageRecord,
  DmThreadRecord,
  FriendRequestRecord,
  PartyActionRequest,
  PartyChatMessage,
  PartyInviteRecord,
  SharedCharacterSnapshot,
  UserPublicKeyRecord,
  deleteDmMessage,
  deletePartyChatMessage,
  getUserPublicKey,
  makeDmThreadId,
  publishUserPublicKey,
  readImagePreservingGif,
  respondFriendRequest,
  respondPartyInvite,
  sendEncryptedDmMessage,
  sendPartyChatMessage,
  subscribeDmMessages,
  subscribeMyDmThreads,
  subscribeToPartyChat,
} from '../lib/storage';
import { isMessagePingMuted, playNotificationPing, setMessagePingMuted } from '../lib/audioNotify';
import {
  UserAvatarBadge,
  UserProfilePopoverModal,
  UserProfileTarget,
} from './UserProfilePopoverModal';

export interface DmPeerContact {
  uid: string;
  displayName: string;
  subtitle?: string;
}

export type CommsTab = 'dm' | 'party' | 'requests';

interface DirectMessagesModalProps {
  open: boolean;
  embedded?: boolean;
  user: User | null;
  knownPeers: DmPeerContact[];
  initialPeerUid?: string | null;
  initialTab?: CommsTab;
  onTabChange?: (tab: CommsTab) => void;
  activePartyCode?: string | null;
  activePartyName?: string;
  activePartyOwnerId?: string | null;
  availableParties?: { code: string; name: string }[];
  onSelectPartyCode?: (code: string) => void;
  blockedUids?: string[];
  incomingFriendReqs?: FriendRequestRecord[];
  incomingPartyInvites?: PartyInviteRecord[];
  onAcceptPartyInvite?: (partyCode: string, partyName: string) => Promise<void>;
  partyChatMessages?: PartyChatMessage[];
  partyMembers?: SharedCharacterSnapshot[];
  onOpenMemberSheet?: (snap: SharedCharacterSnapshot) => void;
  actionRequests?: PartyActionRequest[];
  onApproveActionRequest?: (req: PartyActionRequest) => Promise<void>;
  onDeclineActionRequest?: (req: PartyActionRequest) => Promise<void>;
  onUndoActionRequest?: (req: PartyActionRequest) => Promise<void>;
  headerExtraControls?: React.ReactNode;
  onNotify?: (msg: string) => void;
  onClose: () => void;
  onSignIn: () => Promise<void>;
}

interface DecryptedMessageItem {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  imageData?: string;
  ok: boolean;
  deleted?: boolean;
  createdAtMs: number;
}

function encodeDmPayload(text: string, imageData?: string): string {
  if (!imageData) return text;
  return JSON.stringify({ __v: 2, t: text, img: imageData });
}

function decodeDmPayload(rawText: string): { text: string; imageData?: string } {
  if (rawText.startsWith('{"__v":2')) {
    try {
      const parsed = JSON.parse(rawText) as { __v?: number; t?: unknown; img?: unknown };
      if (parsed && parsed.__v === 2) {
        return {
          text: typeof parsed.t === 'string' ? parsed.t : '',
          imageData:
            typeof parsed.img === 'string' && parsed.img.startsWith('data:image/')
              ? parsed.img
              : undefined,
        };
      }
    } catch {
      // fall through to plain text
    }
  }
  return { text: rawText };
}

function summarizeActionRequestPayload(req: PartyActionRequest): string {
  try {
    const parsed = JSON.parse(req.payloadJson || '{}') as Record<string, unknown>;
    if (req.actionType === 'carry') {
      const carryBody = Boolean(parsed.carryBody);
      const itemIds = Array.isArray(parsed.itemIds) ? parsed.itemIds : [];
      const mass = Number(parsed.totalCarriedMassKg || 0);
      const parts: string[] = [];
      if (carryBody) parts.push('Carry Body');
      if (itemIds.length > 0) parts.push(`${itemIds.length} item(s)`);
      if (mass > 0) parts.push(`${Math.round(mass * 10) / 10} kg`);
      return parts.join(' · ') || 'Carry request';
    }
    if (req.actionType === 'damage') {
      const sys = parsed.system === 'spacetime' ? 'SpaceTime' : 'CORPS';
      const summary = typeof parsed.summaryLine === 'string' ? parsed.summaryLine : '';
      if (summary) return `[${sys}] ${summary}`;
      const loc = typeof parsed.locLabel === 'string' ? parsed.locLabel : typeof parsed.hitLocationName === 'string' ? parsed.hitLocationName : 'Hit';
      const dv = Number(parsed.rawDamage ?? parsed.rawDv ?? 0);
      return `[${sys}] ${loc} · DV ${dv}`;
    }
    if (req.actionType === 'downtime_rest') {
      const label = typeof parsed.label === 'string' ? parsed.label : `${Number(parsed.addHours || 0)}h`;
      const note = typeof parsed.note === 'string' ? parsed.note : '';
      return `Party Downtime ${label}${note ? ` · ${note}` : ''} (applies fractional recovery with your Care modifier)`;
    }
    const loc = typeof parsed.woundLocation === 'string' ? parsed.woundLocation : '';
    const woundId = typeof parsed.woundId === 'string' ? parsed.woundId : '';
    const note = typeof parsed.note === 'string' ? parsed.note : '';
    const parts: string[] = [];
    if (loc) parts.push(`Wound: ${loc}`);
    else if (woundId) parts.push(`Wound #${woundId.slice(0, 6)}`);
    if (note) parts.push(note);
    return parts.join(' · ') || 'Medical / First Aid treatment';
  } catch {
    return req.actionType === 'carry'
      ? 'Carry request'
      : req.actionType === 'damage'
        ? 'Incoming hit / damage'
        : req.actionType === 'downtime_rest'
          ? 'Party Downtime / Rest'
          : 'Medical treatment';
  }
}

function actionTypeLabel(t: PartyActionRequest['actionType']): string {
  switch (t) {
    case 'carry':
      return 'Carry / Lift';
    case 'damage':
      return 'Incoming Hit';
    case 'downtime_rest':
      return 'Party Downtime';
    case 'bandage':
      return 'Bandage Wound';
    case 'stitch':
      return 'Stitch Wound';
    case 'first_aid':
    default:
      return 'First Aid';
  }
}

export const DirectMessagesModal: React.FC<DirectMessagesModalProps> = ({
  open,
  embedded = false,
  user,
  knownPeers,
  initialPeerUid,
  initialTab,
  onTabChange,
  activePartyCode,
  activePartyName,
  activePartyOwnerId,
  availableParties = [],
  onSelectPartyCode,
  blockedUids = [],
  incomingFriendReqs = [],
  incomingPartyInvites = [],
  onAcceptPartyInvite,
  partyChatMessages,
  partyMembers = [],
  onOpenMemberSheet,
  actionRequests = [],
  onApproveActionRequest,
  onDeclineActionRequest,
  onUndoActionRequest,
  headerExtraControls,
  onNotify,
  onClose,
  onSignIn,
}) => {
  const [profileTarget, setProfileTarget] = useState<UserProfileTarget | null>(null);
  const myUid = user?.uid || '';
  const isPartyOwner = Boolean(myUid && activePartyOwnerId && activePartyOwnerId === myUid);
  const myName = user?.displayName || user?.email?.split('@')[0] || 'Player';
  const blockedSet = useMemo(() => new Set(blockedUids), [blockedUids]);

  const [tab, setTab] = useState<CommsTab>(initialTab || 'dm');
  const selectTab = (next: CommsTab) => {
    setTab(next);
    onTabChange?.(next);
  };
  const [muted, setMuted] = useState<boolean>(() => isMessagePingMuted());

  // ── Direct Messages State ──
  const [identity, setIdentity] = useState<LocalE2EIdentity | null>(null);
  const [cryptoError, setCryptoError] = useState<string | null>(null);
  const [threads, setThreads] = useState<DmThreadRecord[]>([]);
  const [selectedPeerUid, setSelectedPeerUid] = useState<string>('');
  const [peerKey, setPeerKey] = useState<UserPublicKeyRecord | null>(null);
  const [peerKeyLoading, setPeerKeyLoading] = useState(false);

  const [rawMessages, setRawMessages] = useState<DmMessageRecord[]>([]);
  const [decryptedMessages, setDecryptedMessages] = useState<DecryptedMessageItem[]>([]);
  const [draft, setDraft] = useState('');
  const [dmImageDraft, setDmImageDraft] = useState<string>('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [dmFeedDragOver, setDmFeedDragOver] = useState(false);

  // ── Party Chat State ──
  const [localPartyMessages, setLocalPartyMessages] = useState<PartyChatMessage[]>([]);
  const [partyDraft, setPartyDraft] = useState('');
  const [partyImageDraft, setPartyImageDraft] = useState<string>('');
  const [partySending, setPartySending] = useState(false);
  const [partyError, setPartyError] = useState<string | null>(null);
  const [partyFeedDragOver, setPartyFeedDragOver] = useState(false);

  // ── Requests Busy State ──
  const [busyReqId, setBusyReqId] = useState<string | null>(null);

  // ── Image Lightbox ──
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);

  const dmScrollRef = useRef<HTMLDivElement | null>(null);
  const partyScrollRef = useRef<HTMLDivElement | null>(null);
  const dmFileRef = useRef<HTMLInputElement | null>(null);
  const partyFileRef = useRef<HTMLInputElement | null>(null);

  const effectivePartyMessages = useMemo(() => {
    const raw = partyChatMessages ?? localPartyMessages;
    return blockedSet.size > 0 ? raw.filter((m) => !blockedSet.has(m.senderId)) : raw;
  }, [partyChatMessages, localPartyMessages, blockedSet]);

  const mentionSuggestions = useMemo<ChatMentionSuggestion[]>(() => {
    const out: ChatMentionSuggestion[] = [
      { label: 'Everyone', insert: 'everyone', sublabel: 'All party members' },
      { label: 'GM', insert: 'GM', sublabel: 'Game Master' },
    ];
    const seen = new Set<string>(['everyone', 'gm']);
    const toHandle = (raw: string) =>
      raw
        .trim()
        .replace(/[^A-Za-z0-9_.\s-]/g, '')
        .replace(/\s+/g, '_')
        .slice(0, 24);
    for (const m of partyMembers) {
      const charHandle = toHandle(m.name || '');
      if (charHandle && !seen.has(charHandle.toLowerCase())) {
        seen.add(charHandle.toLowerCase());
        out.push({
          label: m.name || charHandle,
          insert: charHandle,
          sublabel: m.ownerName ? `PC · ${m.ownerName}` : 'PC',
        });
      }
      const ownerHandle = toHandle(m.ownerName || '');
      if (ownerHandle && !seen.has(ownerHandle.toLowerCase())) {
        seen.add(ownerHandle.toLowerCase());
        out.push({
          label: m.ownerName || ownerHandle,
          insert: ownerHandle,
          sublabel: 'Player',
        });
      }
    }
    return out;
  }, [partyMembers]);

  const myMentionTerms = useMemo<string[]>(() => {
    const terms: string[] = [];
    const add = (raw?: string | null) => {
      if (!raw) return;
      const clean = raw
        .trim()
        .replace(/[^A-Za-z0-9_.\s-]/g, '')
        .replace(/\s+/g, '_')
        .toLowerCase();
      if (clean.length >= 2) terms.push(clean);
      const first = raw.trim().split(/\s+/)[0]?.replace(/[^A-Za-z0-9_.-]/g, '').toLowerCase();
      if (first && first.length >= 2 && first !== clean) terms.push(first);
    };
    add(myName);
    add(user?.displayName);
    add(user?.email?.split('@')[0]);
    if (isPartyOwner) terms.push('gm');
    for (const m of partyMembers) {
      if (m.ownerId === myUid) add(m.name);
    }
    return Array.from(new Set(terms));
  }, [myName, user?.displayName, user?.email, isPartyOwner, partyMembers, myUid]);

  const scrollFeedToBottom = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    window.requestAnimationFrame(() => {
      if (el) el.scrollTop = el.scrollHeight;
    });
  }, []);

  // Sync initial tab when modal opens or embedded panel changes
  useEffect(() => {
    if (!open) return;
    setMuted(isMessagePingMuted());
    if (initialTab) {
      setTab(initialTab);
    } else if (initialPeerUid) {
      setTab('dm');
    }
  }, [open, initialTab, initialPeerUid]);

  // Fallback party chat subscription only if parent did not provide partyChatMessages
  useEffect(() => {
    if (!open || !myUid || !activePartyCode || partyChatMessages !== undefined) {
      setLocalPartyMessages([]);
      return;
    }
    return subscribeToPartyChat(activePartyCode, (msgs) => setLocalPartyMessages(msgs));
  }, [open, myUid, activePartyCode, partyChatMessages]);

  // Scroll Party Chat to newest (bottom) on open, tab switch, party switch, or new messages
  useLayoutEffect(() => {
    if (!open || tab !== 'party') return;
    scrollFeedToBottom(partyScrollRef.current);
    const t = window.setTimeout(() => scrollFeedToBottom(partyScrollRef.current), 60);
    return () => window.clearTimeout(t);
  }, [open, tab, activePartyCode, effectivePartyMessages.length, scrollFeedToBottom]);

  // Scroll DM Chat to newest (bottom) on open, tab switch, peer switch, or decrypted messages
  useLayoutEffect(() => {
    if (!open || tab !== 'dm') return;
    scrollFeedToBottom(dmScrollRef.current);
    const t = window.setTimeout(() => scrollFeedToBottom(dmScrollRef.current), 60);
    return () => window.clearTimeout(t);
  }, [open, tab, selectedPeerUid, decryptedMessages.length, scrollFeedToBottom]);

  // Initialize local ECDH P-256 identity & publish public key
  useEffect(() => {
    if (!open || !myUid) return;
    if (!isWebCryptoAvailable()) {
      setCryptoError('End-to-end encryption requires Web Crypto API (HTTPS or localhost).');
      return;
    }
    let cancelled = false;
    setCryptoError(null);
    void getOrCreateLocalIdentity(myUid)
      .then((id) => {
        if (cancelled) return;
        setIdentity(id);
        return publishUserPublicKey(myUid, myName, id.publicKeyJwk, id.fingerprint);
      })
      .catch((err) => {
        if (!cancelled) {
          setCryptoError(err instanceof Error ? err.message : 'Failed to initialize encryption key.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, myUid, myName]);

  // Subscribe to my existing DM threads
  useEffect(() => {
    if (!open || !myUid) {
      setThreads([]);
      return;
    }
    return subscribeMyDmThreads(myUid, (list) => setThreads(list));
  }, [open, myUid]);

  // Merge known party/share peers + existing thread peers into a unified deduplicated contact list (excluding blocked users)
  const contacts = useMemo<DmPeerContact[]>(() => {
    const map = new Map<string, DmPeerContact>();
    for (const t of threads) {
      const otherUid = t.p0Uid === myUid ? t.p1Uid : t.p0Uid;
      const otherName = t.p0Uid === myUid ? t.p1Name : t.p0Name;
      if (!otherUid || otherUid === myUid || blockedSet.has(otherUid)) continue;
      if (!map.has(otherUid)) {
        map.set(otherUid, { uid: otherUid, displayName: otherName || 'Player', subtitle: 'Recent chat' });
      }
    }
    for (const p of knownPeers) {
      if (!p.uid || p.uid === myUid || blockedSet.has(p.uid)) continue;
      if (!map.has(p.uid)) {
        map.set(p.uid, p);
      } else {
        const existing = map.get(p.uid)!;
        map.set(p.uid, { ...existing, displayName: p.displayName || existing.displayName, subtitle: p.subtitle || existing.subtitle });
      }
    }
    return Array.from(map.values());
  }, [knownPeers, threads, myUid, blockedSet]);

  // Honor initialPeerUid when opening
  useEffect(() => {
    if (!open) return;
    if (initialPeerUid && initialPeerUid !== myUid && !blockedSet.has(initialPeerUid)) {
      setSelectedPeerUid(initialPeerUid);
    } else if ((!selectedPeerUid || blockedSet.has(selectedPeerUid)) && contacts.length > 0) {
      setSelectedPeerUid(contacts[0].uid);
    }
  }, [open, initialPeerUid, myUid, contacts, selectedPeerUid, blockedSet]);

  const activePeer = useMemo(
    () => contacts.find((c) => c.uid === selectedPeerUid) || null,
    [contacts, selectedPeerUid]
  );

  // Fetch selected peer's public ECDH key
  useEffect(() => {
    if (!open || !myUid || !selectedPeerUid) {
      setPeerKey(null);
      return;
    }
    let cancelled = false;
    setPeerKeyLoading(true);
    void getUserPublicKey(selectedPeerUid)
      .then((rec) => {
        if (!cancelled) setPeerKey(rec);
      })
      .finally(() => {
        if (!cancelled) setPeerKeyLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, myUid, selectedPeerUid]);

  // Subscribe to messages for the active thread
  const activeThreadId = useMemo(
    () => (myUid && selectedPeerUid && myUid !== selectedPeerUid ? makeDmThreadId(myUid, selectedPeerUid) : ''),
    [myUid, selectedPeerUid]
  );

  useEffect(() => {
    if (!open || !myUid || !activeThreadId) {
      setRawMessages([]);
      return;
    }
    return subscribeDmMessages(activeThreadId, myUid, (msgs) => setRawMessages(msgs));
  }, [open, myUid, activeThreadId]);

  // Decrypt incoming messages locally with Web Crypto AES-GCM 256
  useEffect(() => {
    if (!identity || rawMessages.length === 0) {
      setDecryptedMessages([]);
      return;
    }
    let cancelled = false;
    void Promise.all(
      rawMessages.map(async (m) => {
        if (m.deleted) {
          return {
            id: m.id,
            senderId: m.senderId,
            senderName: m.senderName,
            text: '',
            ok: true,
            deleted: true,
            createdAtMs: m.createdAtMs,
          };
        }
        const res = await decryptDirectMessage(identity, m);
        const decoded = res.ok ? decodeDmPayload(res.text) : { text: res.text };
        return {
          id: m.id,
          senderId: m.senderId,
          senderName: m.senderName,
          text: decoded.text,
          imageData: decoded.imageData,
          ok: res.ok,
          deleted: false,
          createdAtMs: m.createdAtMs,
        };
      })
    ).then((items) => {
      if (!cancelled) {
        setDecryptedMessages(items);
        window.setTimeout(() => {
          if (dmScrollRef.current) {
            dmScrollRef.current.scrollTop = dmScrollRef.current.scrollHeight;
          }
        }, 20);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [identity, rawMessages]);

  const pendingIncomingRequests = useMemo(
    () => actionRequests.filter((r) => r.targetUid === myUid && r.status === 'pending'),
    [actionRequests, myUid]
  );

  const recentActivityRequests = useMemo(
    () => actionRequests.filter((r) => !(r.targetUid === myUid && r.status === 'pending')).slice(0, 30),
    [actionRequests, myUid]
  );

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    setMessagePingMuted(next);
    if (!next) {
      playNotificationPing('message');
    }
  };

  const attachDmImageFile = useCallback(async (file: File) => {
    setSendError(null);
    try {
      const dataUrl = await readImagePreservingGif(file, 70000, 480);
      setDmImageDraft(dataUrl);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Could not process image.');
    }
  }, []);

  const attachPartyImageFile = useCallback(async (file: File) => {
    setPartyError(null);
    try {
      const dataUrl = await readImagePreservingGif(file, 90000, 560);
      setPartyImageDraft(dataUrl);
    } catch (err) {
      setPartyError(err instanceof Error ? err.message : 'Could not process image.');
    }
  }, []);

  const handlePickDmImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await attachDmImageFile(file);
  };

  const handlePickPartyImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await attachPartyImageFile(file);
  };

  const sendDmNow = async () => {
    const text = draft.trim();
    if ((!text && !dmImageDraft) || !myUid || !identity || !selectedPeerUid || !peerKey) return;
    setSending(true);
    setSendError(null);
    try {
      const payload = encodeDmPayload(text, dmImageDraft || undefined);
      const enc = await encryptDirectMessage(identity, peerKey.publicKeyJwk, payload);
      if (enc.ciphertext.length > 158000) {
        throw new Error('Encrypted attachment is too large. Please pick a smaller image.');
      }
      await sendEncryptedDmMessage({
        senderUid: myUid,
        senderName: myName,
        recipientUid: selectedPeerUid,
        recipientName: activePeer?.displayName || peerKey.displayName || 'Player',
        ciphertext: enc.ciphertext,
        iv: enc.iv,
        senderPubKeyJwk: enc.senderPubKeyJwk,
        recipientPubKeyJwk: enc.recipientPubKeyJwk,
      });
      setDraft('');
      setDmImageDraft('');
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Failed to send encrypted message.');
    } finally {
      setSending(false);
    }
  };

  const handleSendDm = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendDmNow();
  };

  const sendPartyNow = async () => {
    const text = partyDraft.trim();
    if ((!text && !partyImageDraft) || !myUid || !activePartyCode) return;
    setPartySending(true);
    setPartyError(null);
    try {
      await sendPartyChatMessage(activePartyCode, {
        senderUid: myUid,
        senderName: myName,
        text,
        imageData: partyImageDraft || undefined,
        kind: 'text',
      });
      setPartyDraft('');
      setPartyImageDraft('');
    } catch (err) {
      setPartyError(err instanceof Error ? err.message : 'Failed to send party message.');
    } finally {
      setPartySending(false);
    }
  };

  const handleSendParty = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendPartyNow();
  };

  const handleDeletePartyMsg = async (msgId: string) => {
    if (!activePartyCode) return;
    try {
      await deletePartyChatMessage(activePartyCode, msgId);
    } catch (err) {
      setPartyError(err instanceof Error ? err.message : 'Could not delete message.');
    }
  };

  const handleDeleteDmMsg = async (msgId: string) => {
    if (!activeThreadId) return;
    try {
      await deleteDmMessage(activeThreadId, msgId);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Could not delete message.');
    }
  };

  const handleActionDecision = async (
    req: PartyActionRequest,
    mode: 'approve' | 'decline' | 'undo'
  ) => {
    setBusyReqId(req.id);
    try {
      if (mode === 'approve' && onApproveActionRequest) {
        await onApproveActionRequest(req);
      } else if (mode === 'decline' && onDeclineActionRequest) {
        await onDeclineActionRequest(req);
      } else if (mode === 'undo' && onUndoActionRequest) {
        await onUndoActionRequest(req);
      }
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyReqId(null);
    }
  };

  if (!open) return null;

  const panelBody = (
      <div
        className={
          embedded
            ? 'w-full h-full flex flex-col bg-[var(--bg-surface)] text-[var(--ink-main)] min-h-0'
            : 'w-full max-w-4xl h-[85vh] max-h-[720px] flex flex-col border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] shadow-2xl'
        }
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-3 py-2 border-b border-[var(--border-strong)] bg-[var(--bg-canvas)] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <MessageSquare className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <h2 className="text-xs sm:text-sm font-bold text-[var(--ink-main)]">
                {embedded
                  ? tab === 'dm'
                    ? 'Direct Messages'
                    : tab === 'party'
                      ? 'Party Chat'
                      : 'Requests & Invites'
                  : 'Comms & Requests'}
              </h2>
              {tab === 'dm' && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono-num border border-[var(--ok)]/50 bg-[var(--ok)]/10 text-[var(--ok)]">
                  <Lock className="w-2.5 h-2.5" /> E2E
                </span>
              )}
              {tab === 'party' && activePartyCode && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono-num border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] max-w-[150px] truncate">
                  <Users className="w-2.5 h-2.5 shrink-0" /> {activePartyName || activePartyCode}
                </span>
              )}
            </div>
            {!embedded && tab === 'dm' && identity && (
              <div className="text-[10px] font-mono-num text-[var(--ink-muted)] mt-0.5 truncate">
                Your Key Fingerprint: {identity.fingerprint} (private key stays on this device)
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleToggleMute}
              title={muted ? 'Unmute message notification ping' : 'Mute message notification ping'}
              className={`inline-flex items-center gap-1 px-1.5 py-1 text-[11px] border cursor-pointer ${
                muted
                  ? 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]'
                  : 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
              }`}
            >
              {muted ? <BellOff className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
              {!embedded && <span className="hidden sm:inline">{muted ? 'Ping Muted' : 'Ping On'}</span>}
            </button>
            {headerExtraControls}
            {!embedded && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Messages"
                className="p-1.5 border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* 3-Tab Strip (Standalone Modal Only — Embedded Sidebar uses outer edge pull-tabs) */}
        {!embedded && (
          <div className="px-2 pt-1.5 border-b border-[var(--border-line)] bg-[var(--bg-well)] flex items-center gap-1 overflow-x-auto shrink-0">
            <button
              type="button"
              onClick={() => selectTab('dm')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold border-t border-l border-r cursor-pointer transition-colors whitespace-nowrap ${
                tab === 'dm'
                  ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--accent)] -mb-px'
                  : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
              }`}
            >
              <Lock className="w-3 h-3" />
              <span>Direct Messages (E2E)</span>
            </button>

            <button
              type="button"
              onClick={() => selectTab('party')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold border-t border-l border-r cursor-pointer transition-colors whitespace-nowrap ${
                tab === 'party'
                  ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--accent)] -mb-px'
                  : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
              }`}
            >
              <Users className="w-3 h-3" />
              <span>Party Chat</span>
              {activePartyCode && effectivePartyMessages.length > 0 && (
                <span className="font-mono-num text-[10px] px-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-muted)]">
                  {effectivePartyMessages.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => selectTab('requests')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold border-t border-l border-r cursor-pointer transition-colors whitespace-nowrap ${
                tab === 'requests'
                  ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--accent)] -mb-px'
                  : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
              }`}
            >
              <ShieldAlert className="w-3 h-3" />
              <span>Requests</span>
              {pendingIncomingRequests.length +
                incomingFriendReqs.filter((r) => r.toUid === myUid && r.status === 'pending').length +
                incomingPartyInvites.filter((i) => i.toUid === myUid && i.status === 'pending').length >
                0 && (
                <span className="font-mono-num text-[10px] font-bold px-1.5 py-0 bg-[var(--danger)] text-white">
                  {pendingIncomingRequests.length +
                    incomingFriendReqs.filter((r) => r.toUid === myUid && r.status === 'pending').length +
                    incomingPartyInvites.filter((i) => i.toUid === myUid && i.status === 'pending').length}
                </span>
              )}
            </button>
          </div>
        )}

        {/* Body */}
        {!user ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3">
            <Lock className="w-8 h-8 text-[var(--accent)] opacity-80" />
            <p className="text-xs text-[var(--ink-muted)] max-w-sm">
              Sign in with Google to exchange encrypted direct messages, chat with your Party, and approve teammate carry or medical aid requests.
            </p>
            <button
              type="button"
              onClick={() => void onSignIn()}
              className="px-4 py-2 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
            >
              Sign In with Google
            </button>
          </div>
        ) : tab === 'dm' ? (
          cryptoError ? (
            <div className="p-6 text-xs text-[var(--danger)]">{cryptoError}</div>
          ) : (
            <div
              className={
                embedded
                  ? 'flex-1 min-h-0 flex flex-col'
                  : 'flex-1 min-h-0 grid grid-cols-1 sm:grid-cols-12'
              }
            >
              {/* Contacts / Threads sidebar or horizontal strip when embedded */}
              <div
                className={
                  embedded
                    ? 'border-b border-[var(--border-line)] bg-[var(--bg-canvas)] p-2 space-y-1.5 shrink-0 min-w-0'
                    : 'sm:col-span-4 border-b sm:border-b-0 sm:border-r border-[var(--border-line)] bg-[var(--bg-canvas)] overflow-y-auto overscroll-contain p-2 space-y-1'
                }
              >
                <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)] px-1">
                  Contacts ({contacts.length})
                </div>
                {contacts.length === 0 ? (
                  <p className="text-[11px] text-[var(--ink-muted)] px-1 py-1">
                    Join a Party with linked operatives to message teammates directly.
                  </p>
                ) : (
                  <div className={embedded ? 'flex items-center gap-1.5 overflow-x-auto pb-0.5' : 'space-y-1'}>
                    {contacts.map((c) => {
                      const active = c.uid === selectedPeerUid;
                      return (
                        <div
                          key={c.uid}
                          className={`flex items-center gap-1.5 border transition-colors ${
                            embedded ? 'px-2 py-1 shrink-0 max-w-[170px]' : 'w-full px-2 py-1.5'
                          } ${
                            active
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                              : 'border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)]'
                          }`}
                        >
                          <UserAvatarBadge
                            uid={c.uid}
                            displayName={c.displayName}
                            size="xs"
                            onClick={() => setProfileTarget({ uid: c.uid, displayName: c.displayName })}
                          />
                          <button
                            type="button"
                            onClick={() => setSelectedPeerUid(c.uid)}
                            className="flex-1 min-w-0 text-left cursor-pointer"
                          >
                            <div className="text-xs font-semibold text-[var(--ink-main)] truncate">
                              {c.displayName}
                            </div>
                            {!embedded && c.subtitle && (
                              <div className="text-[10px] text-[var(--ink-muted)] truncate">
                                {c.subtitle}
                              </div>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Active Encrypted Conversation */}
              <div className={embedded ? 'flex-1 flex flex-col min-h-0 bg-[var(--bg-surface)]' : 'sm:col-span-8 flex flex-col min-h-0 bg-[var(--bg-surface)]'}>
                {!selectedPeerUid ? (
                  <div className="flex-1 flex items-center justify-center text-xs text-[var(--ink-muted)] p-4">
                    Select a contact on the left to start an encrypted conversation.
                  </div>
                ) : (
                  <>
                    {/* Peer Encryption Status Bar */}
                    <div className="px-3 py-2 border-b border-[var(--border-line)] bg-[var(--bg-well)] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-2 min-w-0">
                        <UserAvatarBadge
                          uid={selectedPeerUid}
                          displayName={activePeer?.displayName || peerKey?.displayName || 'Teammate'}
                          size="sm"
                          onClick={() =>
                            setProfileTarget({
                              uid: selectedPeerUid,
                              displayName: activePeer?.displayName || peerKey?.displayName || 'Teammate',
                            })
                          }
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setProfileTarget({
                              uid: selectedPeerUid,
                              displayName: activePeer?.displayName || peerKey?.displayName || 'Teammate',
                            })
                          }
                          title="Click to view player profile, copy ID, or send friend request"
                          className="font-semibold text-[var(--ink-main)] hover:text-[var(--accent)] hover:underline cursor-pointer truncate"
                        >
                          {activePeer?.displayName || peerKey?.displayName || 'Teammate'}
                        </button>
                      </div>
                      {peerKeyLoading ? (
                        <span className="text-[10px] font-mono-num text-[var(--ink-muted)]">
                          Checking encryption key…
                        </span>
                      ) : peerKey ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono-num text-[var(--ok)]">
                          <ShieldCheck className="w-3 h-3" /> Key: {peerKey.fingerprint}
                        </span>
                      ) : (
                        <span className="text-[10px] font-mono-num text-[var(--warn)]">
                          Waiting for recipient to open app once to publish their E2E key
                        </span>
                      )}
                    </div>

                    {/* Message Feed (supports image drag-and-drop) */}
                    <div
                      ref={dmScrollRef}
                      onDragOver={(e) => {
                        if (!peerKey) return;
                        if (e.dataTransfer.types.includes('Files')) {
                          e.preventDefault();
                          setDmFeedDragOver(true);
                        }
                      }}
                      onDragLeave={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                          setDmFeedDragOver(false);
                        }
                      }}
                      onDrop={(e) => {
                        setDmFeedDragOver(false);
                        if (!peerKey) return;
                        const file = Array.from(e.dataTransfer.files || []).find((f) =>
                          f.type.startsWith('image/')
                        );
                        if (file) {
                          e.preventDefault();
                          void attachDmImageFile(file);
                        }
                      }}
                      className={`relative flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden overscroll-contain p-3 space-y-2 text-xs ${
                        dmFeedDragOver ? 'ring-2 ring-inset ring-[var(--accent)] bg-[var(--accent-soft)]/30' : ''
                      }`}
                    >
                      {dmFeedDragOver && (
                        <div className="sticky top-2 z-10 mx-auto w-fit px-3 py-1.5 border-2 border-dashed border-[var(--accent)] bg-[var(--bg-surface)] text-[11px] font-bold text-[var(--accent)] shadow">
                          Drop image to attach to encrypted DM
                        </div>
                      )}
                      {decryptedMessages.length === 0 ? (
                        <div className="text-center text-[11px] text-[var(--ink-muted)] py-8">
                          No messages yet. Text and attached images (click attach or drag &amp; drop) are encrypted in your browser before leaving your device.
                        </div>
                      ) : (
                        decryptedMessages.map((m) => {
                          const mine = m.senderId === myUid;
                          const isDeleted = Boolean(m.deleted);
                          const timeLabel = m.createdAtMs
                            ? new Date(m.createdAtMs).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : '';
                          return (
                            <div
                              key={m.id}
                              className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                            >
                              <div
                                className={`max-w-[82%] px-3 py-2 border space-y-1.5 ${
                                  isDeleted
                                    ? 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]'
                                    : mine
                                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink-main)]'
                                      : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]'
                                }`}
                              >
                                <div className="text-[10px] font-mono-num text-[var(--ink-muted)] flex items-center justify-between gap-3">
                                  <span className="inline-flex items-center gap-1.5">
                                    {m.senderId && (
                                      <UserAvatarBadge
                                        uid={m.senderId}
                                        displayName={mine ? myName : m.senderName}
                                        size="xs"
                                        onClick={() =>
                                          setProfileTarget({
                                            uid: m.senderId,
                                            displayName: mine ? myName : m.senderName,
                                          })
                                        }
                                      />
                                    )}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        m.senderId &&
                                        setProfileTarget({
                                          uid: m.senderId,
                                          displayName: mine ? myName : m.senderName,
                                        })
                                      }
                                      title="View player profile & characters"
                                      className="font-semibold hover:text-[var(--accent)] hover:underline cursor-pointer"
                                    >
                                      {mine ? 'You' : m.senderName}
                                    </button>
                                    {timeLabel && <span>· {timeLabel}</span>}
                                  </span>
                                  {mine && !isDeleted && (
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteDmMsg(m.id)}
                                      className="text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                                      title="Delete message"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                                {isDeleted ? (
                                  <div className="italic text-[11px] text-[var(--ink-muted)] select-none">
                                    User deleted message.
                                  </div>
                                ) : (
                                  <>
                                    {m.imageData && (
                                      <button
                                        type="button"
                                        onClick={() => setLightboxImg(m.imageData!)}
                                        className="block border border-[var(--border-line)] bg-[var(--bg-well)] overflow-hidden cursor-pointer"
                                        title="Click to inspect full image"
                                      >
                                        <img
                                          src={m.imageData}
                                          alt="Encrypted attachment"
                                          onLoad={() => scrollFeedToBottom(dmScrollRef.current)}
                                          className="max-h-56 max-w-full object-contain bg-[var(--bg-well)]"
                                        />
                                      </button>
                                    )}
                                    {m.text && (
                                      m.ok ? (
                                        <MarkdownMessage text={m.text} />
                                      ) : (
                                        <div className="whitespace-pre-wrap break-words italic text-[var(--ink-muted)] text-[11px]">
                                          {m.text}
                                        </div>
                                      )
                                    )}
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    {/* Composer */}
                    <form
                      onSubmit={(e) => void handleSendDm(e)}
                      className="p-2 border-t border-[var(--border-line)] bg-[var(--bg-canvas)] space-y-1.5 shrink-0"
                    >
                      {sendError && (
                        <div className="text-[11px] text-[var(--danger)]">{sendError}</div>
                      )}
                      {dmImageDraft && (
                        <div className="flex items-center gap-2 p-1.5 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                          <img
                            src={dmImageDraft}
                            alt="Attachment preview"
                            className="w-12 h-12 object-contain bg-[var(--bg-well)] border border-[var(--border-line)]"
                          />
                          <span className="text-[11px] text-[var(--ink-muted)] flex-1">
                            Encrypted image ready to send
                          </span>
                          <button
                            type="button"
                            onClick={() => setDmImageDraft('')}
                            className="p-1 text-[var(--danger)] hover:bg-[var(--bg-well)] cursor-pointer"
                            title="Remove image"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                      <input
                        ref={dmFileRef}
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handlePickDmImage(e)}
                        className="hidden"
                      />
                      <MarkdownChatComposer
                        value={draft}
                        onChange={setDraft}
                        onSubmit={() => void sendDmNow()}
                        onPickImageClick={() => dmFileRef.current?.click()}
                        onDropImageFile={(file) => void attachDmImageFile(file)}
                        disabled={!peerKey}
                        sending={sending}
                        hasAttachment={Boolean(dmImageDraft)}
                        placeholder={
                          peerKey
                            ? 'Write an encrypted message or drop an image…'
                            : 'Recipient must open the app once to generate their encryption key'
                        }
                      />
                    </form>
                  </>
                )}
              </div>
            </div>
          )
        ) : tab === 'party' ? (
          <div className="flex-1 min-h-0 flex flex-col bg-[var(--bg-surface)]">
            {/* Multi-Party Quick Switch Tab Strip */}
            {availableParties.length > 0 && onSelectPartyCode && (
              <div className="border-b border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1.5 flex items-center gap-1.5 overflow-x-auto shrink-0">
                <span className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--ink-muted)] shrink-0">
                  Parties:
                </span>
                {availableParties.map((p) => {
                  const active = p.code === activePartyCode;
                  return (
                    <button
                      key={p.code}
                      type="button"
                      onClick={() => onSelectPartyCode(p.code)}
                      className={`px-2 py-1 text-[11px] border whitespace-nowrap cursor-pointer transition-colors shrink-0 ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-bold'
                          : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:border-[var(--accent)]'
                      }`}
                    >
                      {p.name || p.code}
                    </button>
                  );
                })}
              </div>
            )}

            {!activePartyCode ? (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-2">
                <Users className="w-8 h-8 text-[var(--ink-muted)] opacity-60" />
                <p className="text-xs text-[var(--ink-muted)] max-w-sm">
                  Open or join a Party in the <strong>Campaign / GM</strong> panel to chat with everyone in the group at once and share dice rolls or images.
                </p>
              </div>
            ) : (
              <>
                <div
                  ref={partyScrollRef}
                  onDragOver={(e) => {
                    if (e.dataTransfer.types.includes('Files')) {
                      e.preventDefault();
                      setPartyFeedDragOver(true);
                    }
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                      setPartyFeedDragOver(false);
                    }
                  }}
                  onDrop={(e) => {
                    setPartyFeedDragOver(false);
                    const file = Array.from(e.dataTransfer.files || []).find((f) =>
                      f.type.startsWith('image/')
                    );
                    if (file) {
                      e.preventDefault();
                      void attachPartyImageFile(file);
                    }
                  }}
                  className={`relative flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden overscroll-contain p-3 space-y-2 text-xs ${
                    partyFeedDragOver ? 'ring-2 ring-inset ring-[var(--accent)] bg-[var(--accent-soft)]/30' : ''
                  }`}
                >
                  {partyFeedDragOver && (
                    <div className="sticky top-2 z-10 mx-auto w-fit px-3 py-1.5 border-2 border-dashed border-[var(--accent)] bg-[var(--bg-surface)] text-[11px] font-bold text-[var(--accent)] shadow">
                      Drop image to attach to Party Chat
                    </div>
                  )}
                  {effectivePartyMessages.length === 0 ? (
                    <div className="text-center text-[11px] text-[var(--ink-muted)] py-10">
                      No messages in <strong>{activePartyName || activePartyCode}</strong> yet. Say hello, drop an image, or share a dice roll!
                    </div>
                  ) : (
                    effectivePartyMessages.map((m) => {
                      const mine = m.senderId === myUid;
                      const isDeleted = Boolean(m.deleted);
                      const isRoll = m.kind === 'roll';
                      const isSystem = m.kind === 'system';
                      const timeLabel = m.createdAtMs
                        ? new Date(m.createdAtMs).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '';
                      return (
                        <div
                          key={m.id}
                          className={`flex flex-col ${
                            isSystem ? 'items-center' : mine ? 'items-end' : 'items-start'
                          }`}
                        >
                          <div
                            className={`max-w-[84%] px-3 py-2 border space-y-1.5 ${
                              isDeleted
                                ? 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]'
                                : isSystem
                                  ? 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)] text-[11px] italic'
                                  : isRoll
                                    ? 'border-[var(--accent-sec)] bg-[var(--accent-sec-soft)] text-[var(--ink-main)]'
                                    : mine
                                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink-main)]'
                                      : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-3 text-[10px] font-mono-num text-[var(--ink-muted)]">
                              <span className="inline-flex items-center gap-1.5">
                                {!isSystem && m.senderId && (
                                  <UserAvatarBadge
                                    uid={m.senderId}
                                    displayName={mine ? myName : m.senderName}
                                    size="xs"
                                    onClick={() =>
                                      setProfileTarget({
                                        uid: m.senderId,
                                        displayName: mine ? myName : m.senderName,
                                      })
                                    }
                                  />
                                )}
                                {!isDeleted && isRoll && <Dices className="w-3 h-3 text-[var(--accent-sec)]" />}
                                {!isSystem && m.senderId ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setProfileTarget({
                                        uid: m.senderId,
                                        displayName: mine ? myName : m.senderName,
                                      })
                                    }
                                    title="View player profile, add friend, or inspect characters"
                                    className="font-bold text-[var(--ink-main)] hover:text-[var(--accent)] hover:underline cursor-pointer"
                                  >
                                    {mine ? 'You' : m.senderName}
                                  </button>
                                ) : (
                                  <strong>{mine ? 'You' : m.senderName}</strong>
                                )}
                                {timeLabel && <span>· {timeLabel}</span>}
                              </span>
                              {(mine || isPartyOwner) && !isDeleted && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeletePartyMsg(m.id)}
                                  className="text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                                  title={mine ? 'Delete message' : 'Delete message (Party Owner)'}
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                            {isDeleted ? (
                              <div className="italic text-[11px] text-[var(--ink-muted)] select-none">
                                User deleted message.
                              </div>
                            ) : (
                              <>
                                {m.imageData && (
                                  <button
                                    type="button"
                                    onClick={() => setLightboxImg(m.imageData)}
                                    className="block border border-[var(--border-line)] bg-[var(--bg-well)] overflow-hidden cursor-pointer"
                                    title="Click to inspect full image"
                                  >
                                    <img
                                      src={m.imageData}
                                      alt="Party chat attachment"
                                      onLoad={() => scrollFeedToBottom(partyScrollRef.current)}
                                      className="max-h-60 max-w-full object-contain bg-[var(--bg-well)]"
                                    />
                                  </button>
                                )}
                                {m.text && (
                                  <MarkdownMessage
                                    text={m.text}
                                    highlightMentionTerms={myMentionTerms}
                                    className={isRoll ? 'font-mono-num text-[11.5px]' : ''}
                                  />
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Party Composer */}
                <form
                  onSubmit={(e) => void handleSendParty(e)}
                  className="p-2 border-t border-[var(--border-line)] bg-[var(--bg-canvas)] space-y-1.5 shrink-0"
                >
                  {partyError && <div className="text-[11px] text-[var(--danger)]">{partyError}</div>}
                  {partyImageDraft && (
                    <div className="flex items-center gap-2 p-1.5 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                      <img
                        src={partyImageDraft}
                        alt="Party attachment preview"
                        className="w-12 h-12 object-contain bg-[var(--bg-well)] border border-[var(--border-line)]"
                      />
                      <span className="text-[11px] text-[var(--ink-muted)] flex-1">
                        Image ready for Party Chat
                      </span>
                      <button
                        type="button"
                        onClick={() => setPartyImageDraft('')}
                        className="p-1 text-[var(--danger)] hover:bg-[var(--bg-well)] cursor-pointer"
                        title="Remove image"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                  <input
                    ref={partyFileRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handlePickPartyImage(e)}
                    className="hidden"
                  />
                  <MarkdownChatComposer
                    value={partyDraft}
                    onChange={setPartyDraft}
                    onSubmit={() => void sendPartyNow()}
                    onPickImageClick={() => partyFileRef.current?.click()}
                    onDropImageFile={(file) => void attachPartyImageFile(file)}
                    mentionSuggestions={mentionSuggestions}
                    sending={partySending}
                    hasAttachment={Boolean(partyImageDraft)}
                    placeholder={`Message ${activePartyName || 'Party'} (type @ to mention) or drop an image…`}
                  />
                </form>
              </>
            )}
          </div>
        ) : (
          /* Requests, Invites & Cross-Player Actions Tab */
          <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden overscroll-contain p-3 sm:p-4 space-y-4 text-xs bg-[var(--bg-surface)]">
            {/* Incoming Friend Requests */}
            {incomingFriendReqs.filter((r) => r.toUid === myUid && r.status === 'pending').length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>
                    Friend Requests (
                    {incomingFriendReqs.filter((r) => r.toUid === myUid && r.status === 'pending').length})
                  </span>
                </div>
                {incomingFriendReqs
                  .filter((r) => r.toUid === myUid && r.status === 'pending')
                  .map((req) => (
                    <div
                      key={req.id}
                      className="border-2 border-[var(--accent)]/70 bg-[var(--accent-soft)] p-2.5 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[var(--ink-main)] truncate">{req.fromName}</div>
                        <div className="text-[10.5px] text-[var(--ink-muted)]">Wants to add you as a Friend</div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyReqId === req.id}
                          onClick={async () => {
                            setBusyReqId(req.id);
                            try {
                              await respondFriendRequest(req.id, 'accepted', myName);
                              onNotify?.(`You and ${req.fromName} are now friends!`);
                            } catch (err) {
                              onNotify?.(err instanceof Error ? err.message : 'Could not accept friend request.');
                            } finally {
                              setBusyReqId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[var(--ok)] text-white cursor-pointer disabled:opacity-40"
                        >
                          <Check className="w-3 h-3" /> Accept
                        </button>
                        <button
                          type="button"
                          disabled={busyReqId === req.id}
                          onClick={async () => {
                            setBusyReqId(req.id);
                            try {
                              await respondFriendRequest(req.id, 'declined', myName);
                            } finally {
                              setBusyReqId(null);
                            }
                          }}
                          className="px-2 py-1 text-[11px] border border-[var(--danger)] text-[var(--danger)] bg-[var(--bg-surface)] cursor-pointer disabled:opacity-40"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            )}

            {/* Incoming Direct Party Invites */}
            {incomingPartyInvites.filter((i) => i.toUid === myUid && i.status === 'pending').length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  <span>
                    Direct Party Invites (
                    {incomingPartyInvites.filter((i) => i.toUid === myUid && i.status === 'pending').length})
                  </span>
                </div>
                {incomingPartyInvites
                  .filter((i) => i.toUid === myUid && i.status === 'pending')
                  .map((inv) => (
                    <div
                      key={inv.id}
                      className="border-2 border-emerald-600/70 bg-emerald-600/10 p-2.5 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[var(--ink-main)] truncate">
                          {inv.partyName || inv.partyCode}
                        </div>
                        <div className="text-[10.5px] text-[var(--ink-muted)]">
                          Invited by <strong>{inv.fromName}</strong> · Code{' '}
                          <span className="font-mono-num">{inv.partyCode}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyReqId === inv.id}
                          onClick={async () => {
                            setBusyReqId(inv.id);
                            try {
                              await respondPartyInvite(inv.id, 'accepted', myName);
                              if (onAcceptPartyInvite) {
                                await onAcceptPartyInvite(inv.partyCode, inv.partyName);
                              }
                            } catch (err) {
                              onNotify?.(err instanceof Error ? err.message : 'Could not accept party invite.');
                            } finally {
                              setBusyReqId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-emerald-600 text-white cursor-pointer disabled:opacity-40"
                        >
                          <Check className="w-3 h-3" /> Accept &amp; Join
                        </button>
                        <button
                          type="button"
                          disabled={busyReqId === inv.id}
                          onClick={async () => {
                            setBusyReqId(inv.id);
                            try {
                              await respondPartyInvite(inv.id, 'declined', myName);
                            } finally {
                              setBusyReqId(null);
                            }
                          }}
                          className="px-2 py-1 text-[11px] border border-[var(--danger)] text-[var(--danger)] bg-[var(--bg-surface)] cursor-pointer disabled:opacity-40"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            )}

            {!activePartyCode ? (
              <div className="text-center text-[var(--ink-muted)] py-6 border border-dashed border-[var(--border-line)] bg-[var(--bg-canvas)]">
                Join or open a Party to manage Carry and Medical / First Aid permission requests.
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>Pending Permission Requests ({pendingIncomingRequests.length})</span>
                  </div>
                  {pendingIncomingRequests.length === 0 ? (
                    <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 text-[11px] text-[var(--ink-muted)]">
                      No pending requests waiting for your approval.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {pendingIncomingRequests.map((req) => {
                        const busy = busyReqId === req.id;
                        const isCarry = req.actionType === 'carry';
                        return (
                          <div
                            key={req.id}
                            className="border-2 border-[var(--warn)] bg-[var(--warn)]/10 p-3 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                {isCarry ? (
                                  <Package className="w-4 h-4 text-[var(--accent)]" />
                                ) : (
                                  <HeartPulse className="w-4 h-4 text-[var(--danger)]" />
                                )}
                                <span className="font-bold text-[var(--ink-main)]">
                                  {req.requesterCharName || req.requesterName}
                                </span>
                                <span className="text-[10px] font-mono-num text-[var(--ink-muted)]">
                                  ({req.requesterName})
                                </span>
                                <span className="px-1.5 py-0.5 text-[10px] font-mono-num font-bold uppercase border border-[var(--accent)] bg-[var(--bg-surface)] text-[var(--accent)]">
                                  {actionTypeLabel(req.actionType)}
                                </span>
                              </div>
                              <span className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                                Target: <strong>{req.targetCharName}</strong>
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-num text-[var(--ink-main)]">
                              {req.skillName && (
                                <span className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                                  {req.skillName} Lvl <strong>{req.skillLevel}</strong>
                                </span>
                              )}
                              <span className="text-[var(--ink-muted)]">
                                {summarizeActionRequestPayload(req)}
                              </span>
                            </div>

                            {req.customMessage && (
                              <div className="border-l-2 border-[var(--accent)] pl-2 py-0.5 text-[11.5px] italic text-[var(--ink-main)] bg-[var(--bg-surface)]/70">
                                “{req.customMessage}”
                              </div>
                            )}

                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <button
                                type="button"
                                disabled={busy || !onApproveActionRequest}
                                onClick={() => void handleActionDecision(req, 'approve')}
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[var(--ok)] text-white cursor-pointer disabled:opacity-40"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>{busy ? 'Applying…' : 'Approve & Apply'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={busy || !onDeclineActionRequest}
                                onClick={() => void handleActionDecision(req, 'decline')}
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold border border-[var(--danger)] bg-[var(--bg-surface)] text-[var(--danger)] hover:bg-[var(--danger-soft)] cursor-pointer disabled:opacity-40"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>Decline</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                    Recent Actions &amp; Undo Log ({recentActivityRequests.length})
                  </div>
                  {recentActivityRequests.length === 0 ? (
                    <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 text-[11px] text-[var(--ink-muted)]">
                      No recent cross-player carry or medical actions yet.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {recentActivityRequests.map((req) => {
                        const busy = busyReqId === req.id;
                        const canUndo =
                          (req.status === 'approved' || req.status === 'applied') &&
                          (req.targetUid === myUid || req.requesterUid === myUid) &&
                          Boolean(onUndoActionRequest);
                        const statusColor =
                          req.status === 'approved' || req.status === 'applied'
                            ? 'text-[var(--ok)] border-[var(--ok)]/50 bg-[var(--ok)]/10'
                            : req.status === 'declined'
                              ? 'text-[var(--danger)] border-[var(--danger)]/50 bg-[var(--danger)]/10'
                              : req.status === 'undone'
                                ? 'text-[var(--ink-muted)] border-[var(--border-line)] bg-[var(--bg-well)]'
                                : 'text-[var(--warn)] border-[var(--warn)]/50 bg-[var(--warn)]/10';

                        return (
                          <div
                            key={req.id}
                            className="border border-[var(--border-line)] bg-[var(--bg-canvas)] px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className={`px-1.5 py-0 text-[10px] font-mono-num uppercase border ${statusColor}`}>
                                  {req.status}
                                </span>
                                <span className="font-semibold text-[var(--ink-main)]">
                                  {actionTypeLabel(req.actionType)}
                                </span>
                                <span className="text-[11px] text-[var(--ink-muted)]">
                                  {req.requesterCharName || req.requesterName} → {req.targetCharName}
                                </span>
                              </div>
                              <div className="text-[10.5px] font-mono-num text-[var(--ink-muted)]">
                                {req.skillName ? `${req.skillName} Lvl ${req.skillLevel} · ` : ''}
                                {summarizeActionRequestPayload(req)}
                                {req.customMessage ? ` · "${req.customMessage}"` : ''}
                              </div>
                            </div>

                            {canUndo && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleActionDecision(req, 'undo')}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--danger)] hover:text-[var(--danger)] cursor-pointer disabled:opacity-40"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>{busy ? 'Undoing…' : 'Undo'}</span>
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
  );

  const lightbox = lightboxImg ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Image preview"
          data-keep-sidebar-open="true"
          className="fixed inset-0 z-[60] bg-black/85 flex items-center justify-center p-4"
          {...backdropDismissProps(() => setLightboxImg(null))}
        >
          <div className="relative max-w-[92vw] max-h-[90vh]" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxImg(null)}
              className="absolute -top-3 -right-3 p-1.5 bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[var(--ink-main)] cursor-pointer"
              aria-label="Close image preview"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={lightboxImg}
              alt="Full size attachment"
              className="max-w-[90vw] max-h-[85vh] object-contain bg-[var(--bg-well)] border border-[var(--border-strong)]"
            />
          </div>
        </div>
      ) : null;

  const profileModal = (
    <UserProfilePopoverModal
      target={profileTarget}
      currentUid={myUid || null}
      currentDisplayName={myName}
      friendRequests={incomingFriendReqs}
      partyCode={activePartyCode}
      partyMembers={partyMembers}
      onClose={() => setProfileTarget(null)}
      onOpenDm={(uid) => {
        setSelectedPeerUid(uid);
        setTab('dm');
        onTabChange?.('dm');
      }}
      onOpenMemberSheet={onOpenMemberSheet}
      onNotify={onNotify}
    />
  );

  if (embedded) {
    return (
      <>
        {panelBody}
        {lightbox}
        {profileModal}
      </>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Messages, Party Chat, and Permission Requests"
      {...backdropDismissProps(onClose)}
    >
      {panelBody}
      {lightbox}
      {profileModal}
    </div>
  );
};
