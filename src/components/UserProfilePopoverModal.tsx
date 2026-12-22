import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  MessageSquare,
  User as UserIcon,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  FriendRequestRecord,
  SharedCharacterSnapshot,
  UserProfileRecord,
  getCachedUserProfile,
  peekCachedUserProfile,
  respondFriendRequest,
  sendFriendRequest,
} from '../lib/storage';
import { isRenderableMediaUrl } from '../lib/localMediaStore';
import { CharacterPortrait } from './CharacterPortrait';
import { parseSharedCharacterPayload } from './LiveCharacterViewerModal';
import { backdropDismissProps } from '../utils/modalBackdrop';

export interface UserProfileTarget {
  uid: string;
  displayName: string;
}

interface UserProfilePopoverModalProps {
  target: UserProfileTarget | null;
  currentUid: string | null;
  currentDisplayName: string;
  friendRequests?: FriendRequestRecord[];
  partyCode?: string | null;
  partyMembers?: SharedCharacterSnapshot[];
  onClose: () => void;
  onOpenDm?: (uid: string, displayName: string) => void;
  onOpenMemberSheet?: (snap: SharedCharacterSnapshot) => void;
  onNotify?: (msg: string) => void;
}

export function getInitials(name?: string | null): string {
  const parts = String(name || 'Player')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'PL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

export const UserAvatarBadge: React.FC<{
  uid: string;
  displayName: string;
  size?: 'xs' | 'sm' | 'md';
  onClick?: () => void;
  title?: string;
}> = ({ uid, displayName, size = 'xs', onClick, title }) => {
  const [profile, setProfile] = useState<UserProfileRecord | null | undefined>(() =>
    uid ? peekCachedUserProfile(uid) : undefined
  );
  const [imgBroken, setImgBroken] = useState(false);

  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    const cached = peekCachedUserProfile(uid);
    if (cached !== undefined) {
      setProfile(cached);
      return;
    }
    void getCachedUserProfile(uid).then((p) => {
      if (!cancelled) setProfile(p);
    });
    return () => {
      cancelled = true;
    };
  }, [uid]);

  const avatarUrl =
    !imgBroken && profile?.avatarData && isRenderableMediaUrl(profile.avatarData)
      ? profile.avatarData
      : '';

  const dimCls =
    size === 'md'
      ? 'w-10 h-10 text-xs'
      : size === 'sm'
        ? 'w-6 h-6 text-[9.5px]'
        : 'w-5 h-5 text-[8.5px]';

  const content = avatarUrl ? (
    <img
      src={avatarUrl}
      alt={profile?.displayName || displayName}
      onError={() => setImgBroken(true)}
      className="w-full h-full object-cover"
    />
  ) : (
    <span className="font-mono-num font-bold leading-none text-[var(--ink-muted)]">
      {getInitials(profile?.displayName || displayName)}
    </span>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={title || `View ${profile?.displayName || displayName}'s profile & characters`}
        className={`${dimCls} rounded-full border border-[var(--border-strong)] bg-[var(--bg-well)] overflow-hidden flex items-center justify-center shrink-0 cursor-pointer hover:border-[var(--accent)] transition-colors`}
      >
        {content}
      </button>
    );
  }

  return (
    <span
      className={`${dimCls} rounded-full border border-[var(--border-line)] bg-[var(--bg-well)] overflow-hidden inline-flex items-center justify-center shrink-0`}
    >
      {content}
    </span>
  );
};

export const UserProfilePopoverModal: React.FC<UserProfilePopoverModalProps> = ({
  target,
  currentUid,
  currentDisplayName,
  friendRequests = [],
  partyCode,
  partyMembers = [],
  onClose,
  onOpenDm,
  onOpenMemberSheet,
  onNotify,
}) => {
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [busyFriend, setBusyFriend] = useState(false);
  const [friendStatusMsg, setFriendStatusMsg] = useState('');
  const [avatarBroken, setAvatarBroken] = useState(false);

  useEffect(() => {
    if (!target?.uid) return;
    let cancelled = false;
    setAvatarBroken(false);
    setFriendStatusMsg('');
    setCopiedId(false);
    const cached = peekCachedUserProfile(target.uid);
    if (cached !== undefined) {
      setProfile(cached);
    }
    setLoading(cached === undefined);
    void getCachedUserProfile(target.uid, 30_000).then((p) => {
      if (cancelled) return;
      setProfile(p);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [target?.uid]);

  const isSelf = Boolean(target && currentUid && target.uid === currentUid);

  const existingReq = useMemo(() => {
    if (!target || !currentUid || isSelf) return null;
    return (
      friendRequests.find(
        (r) =>
          (r.fromUid === currentUid && r.toUid === target.uid) ||
          (r.fromUid === target.uid && r.toUid === currentUid)
      ) || null
    );
  }, [friendRequests, target, currentUid, isSelf]);

  const userPartyChars = useMemo(() => {
    if (!target?.uid) return [];
    return partyMembers
      .filter((m) => m.ownerId === target.uid)
      .map((snap) => ({ snap, ch: parseSharedCharacterPayload(snap) }));
  }, [partyMembers, target?.uid]);

  if (!target) return null;

  const resolvedName = profile?.displayName || target.displayName || 'Player';
  const avatarUrl =
    !avatarBroken && profile?.avatarData && isRenderableMediaUrl(profile.avatarData)
      ? profile.avatarData
      : '';

  const handleCopyUid = async () => {
    try {
      await navigator.clipboard.writeText(target.uid);
      setCopiedId(true);
      onNotify?.(`Copied User ID for ${resolvedName}.`);
      window.setTimeout(() => setCopiedId(false), 2000);
    } catch {
      onNotify?.(`User ID: ${target.uid}`);
    }
  };

  const handleSendFriend = async () => {
    if (!currentUid || isSelf) return;
    setBusyFriend(true);
    setFriendStatusMsg('');
    try {
      await sendFriendRequest(currentUid, currentDisplayName || 'Player', target.uid, resolvedName);
      setFriendStatusMsg(`Friend request sent to ${resolvedName}!`);
      onNotify?.(`Friend request sent to ${resolvedName}!`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not send friend request.';
      setFriendStatusMsg(msg);
      onNotify?.(msg);
    } finally {
      setBusyFriend(false);
    }
  };

  const handleAcceptFriend = async () => {
    if (!existingReq || !currentUid) return;
    setBusyFriend(true);
    setFriendStatusMsg('');
    try {
      await respondFriendRequest(existingReq.id, 'accepted', currentDisplayName || 'Player');
      setFriendStatusMsg(`You are now friends with ${resolvedName}!`);
      onNotify?.(`Accepted friend request from ${resolvedName}!`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not accept friend request.';
      setFriendStatusMsg(msg);
      onNotify?.(msg);
    } finally {
      setBusyFriend(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Player profile for ${resolvedName}`}
      data-keep-sidebar-open="true"
      className="fixed inset-0 z-[70] bg-black/65 backdrop-blur-[1px] flex items-center justify-center p-3"
      {...backdropDismissProps(onClose)}
    >
      <div
        className="w-full max-w-md border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-3.5 py-2.5 border-b border-[var(--border-strong)] bg-[var(--bg-well)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <UserIcon className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span className="text-xs font-bold uppercase tracking-wider truncate">
              Player Profile
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close player profile"
            className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-4 overflow-y-auto text-xs">
          {/* Identity Row */}
          <div className="flex items-start gap-3">
            <div className="w-16 h-16 rounded-full border-2 border-[var(--border-strong)] bg-[var(--bg-well)] overflow-hidden flex items-center justify-center shrink-0">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={resolvedName}
                  onError={() => setAvatarBroken(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-lg font-mono-num font-bold text-[var(--ink-muted)]">
                  {getInitials(resolvedName)}
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="text-base font-bold text-[var(--ink-main)] truncate">
                {resolvedName}
                {isSelf && (
                  <span className="ml-1.5 text-[10px] font-mono-num font-semibold px-1.5 py-0.5 border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]">
                    You
                  </span>
                )}
              </div>
              {profile?.discordUsername && (
                <div className="text-[11px] text-[var(--ink-muted)] font-mono-num truncate">
                  Discord: {profile.discordUsername}
                </div>
              )}
              <div className="flex items-center gap-1.5 flex-wrap">
                <code className="text-[10px] font-mono-num px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)] truncate max-w-[210px]">
                  {target.uid}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyUid()}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                >
                  {copiedId ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedId ? 'Copied ID' : 'Copy ID'}</span>
                </button>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="text-[11px] text-[var(--ink-muted)] italic">Loading player profile…</div>
          ) : profile?.about ? (
            <div className="p-2.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[11.5px] whitespace-pre-wrap leading-relaxed">
              {profile.about}
            </div>
          ) : null}

          {/* Quick Actions: Add Friend & Direct Message */}
          {!isSelf && currentUid && (
            <div className="flex flex-wrap items-center gap-2">
              {existingReq?.status === 'accepted' ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold border border-emerald-600/50 bg-emerald-600/15 text-emerald-700 dark:text-emerald-300">
                  <UserCheck className="w-3.5 h-3.5" />
                  Friends
                </span>
              ) : existingReq?.status === 'pending' && existingReq.toUid === currentUid ? (
                <button
                  type="button"
                  disabled={busyFriend}
                  onClick={() => void handleAcceptFriend()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer disabled:opacity-50"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>{busyFriend ? 'Accepting…' : 'Accept Friend Request'}</span>
                </button>
              ) : existingReq?.status === 'pending' && existingReq.fromUid === currentUid ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]">
                  <UserPlus className="w-3.5 h-3.5" />
                  Request Pending
                </span>
              ) : (
                <button
                  type="button"
                  disabled={busyFriend}
                  onClick={() => void handleSendFriend()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer disabled:opacity-50"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{busyFriend ? 'Sending…' : 'Send Friend Request'}</span>
                </button>
              )}

              {onOpenDm && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenDm(target.uid, resolvedName);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Direct Message</span>
                </button>
              )}
            </div>
          )}

          {friendStatusMsg && (
            <div className="text-[11px] px-2.5 py-1.5 border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink-main)]">
              {friendStatusMsg}
            </div>
          )}

          {/* Shared Characters in Active Party */}
          <div className="space-y-2 border-t border-[var(--border-line)] pt-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                Characters in Party ({userPartyChars.length})
              </span>
            </div>
            {userPartyChars.length === 0 ? (
              <div className="text-[11px] text-[var(--ink-muted)] italic py-2 border border-dashed border-[var(--border-line)] text-center">
                No characters currently linked in the active party.
              </div>
            ) : (
              <div className="space-y-1.5">
                {userPartyChars.map(({ snap, ch }) => (
                  <div
                    key={snap.id}
                    className="p-2 border border-[var(--border-line)] bg-[var(--bg-canvas)] flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-10 h-10 border border-[var(--border-line)] bg-[var(--bg-well)] shrink-0 overflow-hidden flex items-center justify-center">
                        <CharacterPortrait
                          character={ch}
                          cloudScope={
                            partyCode
                              ? { kind: 'party_member', partyCode, uid: snap.ownerId, charId: snap.id }
                              : undefined
                          }
                          fallbackScope={
                            currentUid && snap.ownerId === currentUid
                              ? { kind: 'user', uid: currentUid, charId: snap.id }
                              : undefined
                          }
                          alt={snap.name}
                          fallback={<Users className="w-4 h-4 text-[var(--ink-muted)]" />}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-[var(--ink-main)] truncate">
                          {snap.name}
                        </div>
                        <div className="text-[10.5px] text-[var(--ink-muted)] truncate">
                          {snap.occupation || 'Operative'} · Age {snap.age}
                        </div>
                      </div>
                    </div>
                    {onOpenMemberSheet && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenMemberSheet(snap);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-semibold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] cursor-pointer shrink-0"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>View Sheet</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
