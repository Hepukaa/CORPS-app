import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Lock, MessageSquare, Send, ShieldCheck, User as UserIcon, X } from 'lucide-react';
import type { User } from 'firebase/auth';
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
  UserPublicKeyRecord,
  getUserPublicKey,
  makeDmThreadId,
  publishUserPublicKey,
  sendEncryptedDmMessage,
  subscribeDmMessages,
  subscribeMyDmThreads,
} from '../lib/storage';

export interface DmPeerContact {
  uid: string;
  displayName: string;
  subtitle?: string;
}

interface DirectMessagesModalProps {
  open: boolean;
  user: User | null;
  knownPeers: DmPeerContact[];
  initialPeerUid?: string | null;
  onClose: () => void;
  onSignIn: () => Promise<void>;
}

interface DecryptedMessageItem {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  ok: boolean;
  createdAtMs: number;
}

export const DirectMessagesModal: React.FC<DirectMessagesModalProps> = ({
  open,
  user,
  knownPeers,
  initialPeerUid,
  onClose,
  onSignIn,
}) => {
  const myUid = user?.uid || '';
  const myName = user?.displayName || user?.email?.split('@')[0] || 'Player';

  const [identity, setIdentity] = useState<LocalE2EIdentity | null>(null);
  const [cryptoError, setCryptoError] = useState<string | null>(null);
  const [threads, setThreads] = useState<DmThreadRecord[]>([]);
  const [selectedPeerUid, setSelectedPeerUid] = useState<string>('');
  const [peerKey, setPeerKey] = useState<UserPublicKeyRecord | null>(null);
  const [peerKeyLoading, setPeerKeyLoading] = useState(false);

  const [rawMessages, setRawMessages] = useState<DmMessageRecord[]>([]);
  const [decryptedMessages, setDecryptedMessages] = useState<DecryptedMessageItem[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);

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

  // Merge known party/share peers + existing thread peers into a unified deduplicated contact list
  const contacts = useMemo<DmPeerContact[]>(() => {
    const map = new Map<string, DmPeerContact>();
    for (const p of knownPeers) {
      if (!p.uid || p.uid === myUid) continue;
      if (!map.has(p.uid)) {
        map.set(p.uid, p);
      }
    }
    for (const t of threads) {
      const otherUid = t.p0Uid === myUid ? t.p1Uid : t.p0Uid;
      const otherName = t.p0Uid === myUid ? t.p1Name : t.p0Name;
      if (!otherUid || otherUid === myUid) continue;
      if (!map.has(otherUid)) {
        map.set(otherUid, { uid: otherUid, displayName: otherName || 'Player', subtitle: 'Recent chat' });
      }
    }
    return Array.from(map.values());
  }, [knownPeers, threads, myUid]);

  // Honor initialPeerUid when opening
  useEffect(() => {
    if (!open) return;
    if (initialPeerUid && initialPeerUid !== myUid) {
      setSelectedPeerUid(initialPeerUid);
    } else if (!selectedPeerUid && contacts.length > 0) {
      setSelectedPeerUid(contacts[0].uid);
    }
  }, [open, initialPeerUid, myUid, contacts, selectedPeerUid]);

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
        const res = await decryptDirectMessage(identity, m);
        return {
          id: m.id,
          senderId: m.senderId,
          senderName: m.senderName,
          text: res.text,
          ok: res.ok,
          createdAtMs: m.createdAtMs,
        };
      })
    ).then((items) => {
      if (!cancelled) {
        setDecryptedMessages(items);
        window.setTimeout(() => {
          if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
          }
        }, 20);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [identity, rawMessages]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !myUid || !identity || !selectedPeerUid || !peerKey) return;
    setSending(true);
    setSendError(null);
    try {
      const enc = await encryptDirectMessage(identity, peerKey.publicKeyJwk, text);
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
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Failed to send encrypted message.');
    } finally {
      setSending(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="End-to-End Encrypted Direct Messages"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl h-[82vh] max-h-[680px] flex flex-col border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[var(--border-strong)] bg-[var(--bg-canvas)] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[var(--accent)]" />
              <h2 className="text-sm font-bold text-[var(--ink-main)]">
                Encrypted Direct Messages
              </h2>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono-num border border-[var(--ok)]/50 bg-[var(--ok)]/10 text-[var(--ok)]">
                <Lock className="w-2.5 h-2.5" /> ECDH P-256 · AES-GCM
              </span>
            </div>
            {identity && (
              <div className="text-[10px] font-mono-num text-[var(--ink-muted)] mt-0.5 truncate">
                Your Key Fingerprint: {identity.fingerprint} (private key stays on this device)
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Direct Messages"
            className="p-1.5 border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!user ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3">
            <Lock className="w-8 h-8 text-[var(--accent)] opacity-80" />
            <p className="text-xs text-[var(--ink-muted)] max-w-sm">
              Sign in with Google to exchange end-to-end encrypted direct messages with your Party members.
            </p>
            <button
              type="button"
              onClick={() => void onSignIn()}
              className="px-4 py-2 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
            >
              Sign In with Google
            </button>
          </div>
        ) : cryptoError ? (
          <div className="p-6 text-xs text-[var(--danger)]">{cryptoError}</div>
        ) : (
          <div className="flex-1 min-h-0 grid grid-cols-1 sm:grid-cols-12">
            {/* Contacts / Threads sidebar */}
            <div className="sm:col-span-4 border-b sm:border-b-0 sm:border-r border-[var(--border-line)] bg-[var(--bg-canvas)] overflow-y-auto p-2 space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)] px-1.5 py-1">
                Party &amp; Recent Contacts ({contacts.length})
              </div>
              {contacts.length === 0 ? (
                <p className="text-[11px] text-[var(--ink-muted)] px-1.5 py-4">
                  Join a Party with linked operatives to message teammates directly.
                </p>
              ) : (
                contacts.map((c) => {
                  const active = c.uid === selectedPeerUid;
                  return (
                    <button
                      key={c.uid}
                      type="button"
                      onClick={() => setSelectedPeerUid(c.uid)}
                      className={`w-full text-left px-2.5 py-2 border transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <UserIcon className="w-3 h-3 text-[var(--accent)] shrink-0" />
                        <span className="text-xs font-semibold text-[var(--ink-main)] truncate">
                          {c.displayName}
                        </span>
                      </div>
                      {c.subtitle && (
                        <div className="text-[10px] text-[var(--ink-muted)] truncate mt-0.5">
                          {c.subtitle}
                        </div>
                      )}
                    </button>
                  );
                })
              )}
            </div>

            {/* Active Encrypted Conversation */}
            <div className="sm:col-span-8 flex flex-col min-h-0 bg-[var(--bg-surface)]">
              {!selectedPeerUid ? (
                <div className="flex-1 flex items-center justify-center text-xs text-[var(--ink-muted)] p-4">
                  Select a contact on the left to start an encrypted conversation.
                </div>
              ) : (
                <>
                  {/* Peer Encryption Status Bar */}
                  <div className="px-3 py-2 border-b border-[var(--border-line)] bg-[var(--bg-well)] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="font-semibold text-[var(--ink-main)]">
                      {activePeer?.displayName || peerKey?.displayName || 'Teammate'}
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

                  {/* Message Feed */}
                  <div
                    ref={scrollRef}
                    className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2 text-xs"
                  >
                    {decryptedMessages.length === 0 ? (
                      <div className="text-center text-[11px] text-[var(--ink-muted)] py-8">
                        No messages yet. Messages are encrypted in your browser before leaving your device.
                      </div>
                    ) : (
                      decryptedMessages.map((m) => {
                        const mine = m.senderId === myUid;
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
                              className={`max-w-[82%] px-3 py-2 border ${
                                mine
                                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink-main)]'
                                  : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]'
                              }`}
                            >
                              <div className="text-[10px] font-mono-num text-[var(--ink-muted)] mb-0.5 flex items-center gap-1.5">
                                <span>{mine ? 'You' : m.senderName}</span>
                                {timeLabel && <span>· {timeLabel}</span>}
                              </div>
                              <div
                                className={`whitespace-pre-wrap break-words ${
                                  !m.ok ? 'italic text-[var(--ink-muted)] text-[11px]' : ''
                                }`}
                              >
                                {m.text}
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Composer */}
                  <form
                    onSubmit={(e) => void handleSend(e)}
                    className="p-2.5 border-t border-[var(--border-line)] bg-[var(--bg-canvas)] space-y-1.5"
                  >
                    {sendError && (
                      <div className="text-[11px] text-[var(--danger)]">{sendError}</div>
                    )}
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        maxLength={2000}
                        disabled={!peerKey || sending}
                        placeholder={
                          peerKey
                            ? 'Write an encrypted message…'
                            : 'Recipient must open the app once to generate their encryption key'
                        }
                        className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] disabled:opacity-50"
                      />
                      <button
                        type="submit"
                        disabled={!peerKey || sending || !draft.trim()}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer disabled:opacity-40"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{sending ? 'Sending…' : 'Send'}</span>
                      </button>
                    </div>
                  </form>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
